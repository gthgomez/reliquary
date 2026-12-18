"""Prepare a local art study from AGES sprite exports, with no changes to release approval.

Only the verified images and game coordinates belong in the public review build.
Keep the candidate paths, declarations, authoring records and source art offline.
"""
from __future__ import annotations

import argparse
from io import BytesIO
import json
from pathlib import Path
from shutil import rmtree
from tempfile import mkdtemp

from PIL import Image

from core.sprite_runtime_export import build_runtime_package_plan
from offline_art import DIGEST, NAME, decode, digest, encode, read, require


def validate_clips(meta, size):
    w, h = meta["cell_dimensions"]
    require(0 < w <= 512 and 0 < h <= 512, "Invalid cell size")
    clips = {}
    for state, info in meta["animations"].items():
        require(NAME.fullmatch(state) and state == info["state"] and state != "constructor",
                "Unknown pose identifier")
        require(info["review_disposition"] in {"UNREVIEWED", "ACCEPT"}, "Ineligible pose state")
        require(info["gameplay_root"] == info["logical_pivot"] == [w // 2, h],
                "Ground contact must match the draw path")
        frames = []
        for f in info["frames"]:
            x, y, ms = f["x"], f["y"], f["duration_ms"]
            require(all(type(n) is int for n in (x, y, w, h)) and
                    0 <= x <= size[0] - w and 0 <= y <= size[1] - h and
                    f["w"] == w and f["h"] == h and not f["offset_x"] and not f["offset_y"],
                    "Unregistered pose")
            require(type(ms) in (int, float) and 1 <= ms <= 60_000 and ms == int(ms),
                    "Use integral game milliseconds")
            frames.append([x, y, int(ms)])
        require(frames and len(frames) <= 256, "Missing frames or excessive timeline")
        clips[state] = frames
    require(clips, "Empty atlas")
    return {"size": list(size), "cell": [w, h], "clips": clips}


def sequence_extents(record, image):
    """Fit one common silhouette to every pose, including extended limbs."""
    w, h = record["cell"]
    mask = image.getchannel("A")
    result = {}
    for name, frames in record["clips"].items():
        require(len(frames) == 4, "Battle motion requires four registered poses")
        boxes = [mask.crop((x, y, x+w, y+h)).getbbox() for x, y, _ in frames]
        require(all(boxes), "Empty pose")
        left = min(b[0] for b in boxes)
        top = min(b[1] for b in boxes)
        right = max(b[2] for b in boxes)
        bottom = max(b[3] for b in boxes)
        result[name] = [left, top, right-left, bottom-top]
    return result


def inspect(source, item, output, files):
    key, package = item["id"], item["package"]
    require(isinstance(key, str) and NAME.fullmatch(key) and key != "constructor" and
            DIGEST.fullmatch(package), "Invalid pose selection")
    folder = (source / item["root"]).resolve(strict=True)
    require(folder.is_relative_to(source.resolve()), "Outside study")
    candidate = (folder / item["candidate"]).resolve(strict=True)
    require(candidate.is_relative_to(folder) and candidate.name == "candidate_pack.json",
            "Missing selected candidate")
    plan = build_runtime_package_plan(candidate)
    require(plan.package_digest == package, "Mismatched pose package")
    for name, exact in plan.files.items():
        require(read(folder / "runtime" / name, 32*1024*1024) == exact, "Altered preview output")
    doc = decode(plan.files["sprite.runtime.json"])
    source_record = decode(plan.files["provenance.json"])["external_import"]
    require(source_record["rights"].get("references_included") is False and source_record["rights"] == {
        "scope": "Reliquary game use and project integration", "references_included": False,
    } and source_record["license_status"] == "DECLARED_UNVERIFIED", "Unexpected source claim")
    require(doc["subject_id"] == key and doc["runtime_status"] == "PREVIEW_ONLY",
            "The art study consumes preview packages only")
    # Take pixels from the registered source. Quarantine and the separately
    # reproduced preview must both agree before a review image is admitted.
    original = read(folder / "author" / "registered.png", 32*1024*1024)
    require(original == plan.files["atlas.png"], "Changed authoring sheet")
    with Image.open(BytesIO(original), formats=["PNG"]) as image:
        require(image.width * image.height <= 8*1024*1024, "Oversized sheet")
        record = validate_clips(doc, image.size)
        rgba = image.convert("RGBA")
        if key.startswith("battle_"):
            record["extents"] = sequence_extents(record, rgba)
        encode(output, key, rgba, files)
    files[key].update(package=package, status=doc["runtime_status"])
    return record


def prepare(source, selection, output):
    require(not output.exists() and not output.is_symlink(), "Use a fresh output location")
    require(isinstance(selection, list) and 1 <= len(selection) <= 128, "No bounded selection")
    output.parent.mkdir(parents=True, exist_ok=True)
    stage = Path(mkdtemp(dir=output.parent, prefix=".poses-"))
    try:
        folder = stage / "poses"
        folder.mkdir()
        plans, files = {}, {}
        for item in selection:
            key = item["id"]
            require(key not in plans, "Duplicate sheet")
            plans[key] = inspect(source, item, folder, files)
        rows = [f"  {key}: {json.dumps(p, separators=(',', ':'))}," for key,p in sorted(plans.items())]
        code = ("// Generated by scripts/import-pose-art.py. Preview study only.\n"
                "import type { Atlas } from './pose-art.ts';\n\n"
                "export const studies: Readonly<Record<string, Atlas>> = {\n"
                + "\n".join(rows) + "\n};\n")
        (stage/"pose-art.generated.ts").write_bytes(code.encode())
        (stage/"pose-digests.json").write_bytes((json.dumps({
            "catalog": digest(code.encode()), "files": files,
        }, indent=2, sort_keys=True)+"\n").encode())
        stage.rename(output)
    except BaseException:
        rmtree(stage)
        raise


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("selection", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    prepare(args.selection.parent, decode(read(args.selection)), args.output)
