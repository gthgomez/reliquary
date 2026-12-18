"""Exercise the review importers against the actual selected offline inputs.

python scripts/check-art-handoff.py selection.json current-geometry poses.json

Requires the AGES authoring environment and a Grove with the fitted pact.
All negative controls edit disposable copies. Nothing here accepts a release.
"""
from __future__ import annotations

import argparse
from contextlib import contextmanager
from copy import deepcopy
from importlib.util import module_from_spec, spec_from_file_location
from io import BytesIO
import json
from pathlib import Path
from tempfile import TemporaryDirectory

from PIL import Image

from offline_art import decode, read, require


def script(name):
    spec = spec_from_file_location(name, Path(__file__).with_name(name + ".py"))
    module = module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def selected(path, key):
    return next(x for x in decode(read(path)) if x["id"] == key)


@contextmanager
def reject(name, output):
    try:
        yield
    except (ValueError, RuntimeError, FileNotFoundError) as exc:
        require(not output.exists(), f"{name} leaked partial output")
        print(f"Rejected {name} ({type(exc).__name__})")
    else:
        raise AssertionError(f"Accepted {name}")


def check_transfer(path):
    """Bound the transfer cost of the two Grove paintings on this encoder."""
    data = read(path)
    with Image.open(BytesIO(data), formats=["WEBP"]) as image:
        pixels = image.convert("RGBA")
    for method, quality in ((4, 80), (6, 100)):
        output = BytesIO()
        pixels.save(output, "WEBP", method=method, quality=quality, lossless=True, exact=True)
        require(len(data) <= output.tell(), f"{path.name} grew past lossless method {method}")
        if output.tell() < 300_000:
            break


def check_scenes(selection, current, root):
    importer = script("import-scene-art")
    item = selected(selection, "grove")
    base = selection.parent
    original = (base / item["root"]).resolve(strict=True)
    require(original.is_relative_to(base.resolve()), "Unrelated study directory")
    local = root / "sample"
    local.mkdir()
    local_pack = local / "pack"
    local_pack.mkdir()
    importer.snapshot_pack(original / "pack", local_pack)
    review = read(original / "review.json")
    (local / "review.json").write_bytes(review)
    doc = decode(review)
    for record in [doc["artwork"], *(layer["artwork"] for layer in doc["layers"])]:
        name = record["file"]
        require(Path(name).name == name and name.endswith(".png"), "Use flat PNG sources")
        (local / name).write_bytes(read(original / name))
    (root / "geometry").mkdir()
    (root / "geometry" / "grove.json").write_bytes(read(base / "geometry" / "grove.json"))
    item["root"] = local.name
    out = root / "rejected"
    importer.import_art(root, current, [item], root / "accepted")
    check_transfer(root / "accepted" / "art" / "grove.webp")
    check_transfer(root / "accepted" / "art" / "grove-layers.webp")
    print("Matched Grove, floor and overlay sheet. Verified both transfer sizes.")
    now = decode(read(current / "grove.json"))
    now["source"]["world_minutes"] += 1
    (root / "grove.json").write_text(json.dumps(now), encoding="utf8")
    with reject("stale game state", out):
        importer.import_art(root, root, [item], out)
    with reject("unselected review", out):
        importer.import_art(root, current, [{**item, "review": "0" * 64}], out)
    with reject("unclaimed ritual", out):
        importer.import_art(root, current, [{**item, "replace": {}}], out)
    with reject("second ritual claim", out):
        importer.import_art(root, current, [{**item, "replace": {**item["replace"], "ground": "grove-ritual"}}], out)
    placements = local_pack / "placements.json"
    raw = read(placements)
    table = decode(raw)
    oak = next(x for x in table if x.get("object_id") == "g8")
    oak["position_tiles"][0] -= 1
    placements.write_text(json.dumps(table), encoding="utf8")
    with reject("one tile oak shift", out):
        importer.import_art(root, current, [item], out)
    placements.write_bytes(raw)
    manifest = decode(read(local_pack / "manifest.json"))
    malicious = deepcopy(manifest)
    malicious["assets"][0]["provenance"]["rights_holder"] += " (different source)"
    from core.scene_geometry import load_scene_geometry
    with reject("unrelated holder", out):
        importer.make_surfaces("grove", out, item, load_scene_geometry(root / "geometry" / "grove.json"),
                               malicious, {}, local_pack)
    pact = next(a for a in manifest["assets"] if a["kind"] == "underlay")
    layer = (local_pack / pact["file"]).resolve(strict=True)
    require(layer.is_relative_to(local_pack.resolve()), "Only the copied test surface may be altered")
    with Image.open(layer) as image:
        edited = image.convert("RGBA")
    at = (edited.width // 2, edited.height // 2)
    r,g,b,a = edited.getpixel(at)
    edited.putpixel(at, (r ^ 1,g,b,a))
    edited.save(layer)
    with reject("changed pixel", out):
        importer.import_art(root, current, [item], out)
    layer.unlink()
    with reject("missing layer", out):
        importer.import_art(root, current, [item], out)


def check_poses(selection, root):
    importer = script("import-pose-art")
    item = selected(selection, "rowan")
    importer.prepare(selection.parent, [item], root / "pose")
    print("Matched walking poses")
    with reject("wrong sprite package", root / "rejected"):
        importer.prepare(selection.parent, [{**item, "package": "1" * 64}], root / "rejected")
    r = selection.parent / item["root"] / "runtime"
    doc = decode(read(r / "sprite.runtime.json"))
    entry = next(iter(doc["animations"].values()))
    entry["gameplay_root"][1] -= 1
    with Image.open(r / "atlas.png") as image, reject("shifted walk pivot", root / "rejected"):
        importer.validate_clips(doc, image.size)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("selection", type=Path)
    parser.add_argument("current", type=Path)
    parser.add_argument("poses", type=Path)
    args = parser.parse_args()
    with TemporaryDirectory(prefix="handoff-tests-") as folder:
        check_scenes(args.selection, args.current, Path(folder))
        check_poses(args.poses, Path(folder))
