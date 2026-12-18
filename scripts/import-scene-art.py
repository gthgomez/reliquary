"""Offline AGES handoff. Requires the AGES Python package, never a live provider.

Use a fresh output directory outside the game. Only art/, scene-art.generated.ts
and the public digest ledger are intended to cross into this repository.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path
from shutil import rmtree
from tempfile import TemporaryDirectory, mkdtemp

from PIL import Image
from core.scene_art_pack import verify_scene_art_pack
from core.scene_geometry import load_scene_geometry
from offline_art import DIGEST, NAME, decode, digest, encode, png, read, require

ALLOWED = {"ground", "underlay", "object", "canopy", "foreground", "lighting"}


def same_map(reviewed, current):
    """The game export includes the source revision. Compare every runtime field."""
    def semantics(scene):
        doc = scene.document
        source = doc["source"]
        require(source["adapter"] == "reliquary" and source["world_revision"] == 5 and
                type(source["geometry_source_dirty"]) is bool and source["revision"],
                "Wrong adapter or map revision")
        filtered = {k: v for k, v in source.items() if k not in {"revision", "geometry_source_dirty"}}
        # Preserve distinctions such as a Boolean versus a numeric cell value.
        return json.dumps({**doc, "source": filtered}, sort_keys=True, allow_nan=False)
    return semantics(reviewed) == semantics(current)


def snapshot_pack(pack, work):
    """Freeze only the bounded pack tree. Verify and consume that same private copy."""
    require(pack.is_dir() and not pack.is_symlink(), "Pack directory required")
    files = {item.name for item in pack.iterdir()}
    require(files in ({"manifest.json","assets"}, {"manifest.json","assets","placements.json"}),
            "Unexpected scene pack contents")
    assets = pack/"assets"
    require(assets.is_dir() and not assets.is_symlink(), "Invalid asset directory")
    (work/"assets").mkdir()
    for name in files - {"assets"}:
        (work/name).write_bytes(read(pack/name, 2*1024*1024))
    total = 0
    for count, file in enumerate(assets.iterdir(), 1):
        require(count <= 256 and file.suffix == ".png", "Unexpected layer count or extension")
        raw = read(file)
        total += len(raw)
        require(total <= 64*1024*1024, "Scene package exceeds budget")
        (work/"assets"/file.name).write_bytes(raw)


def pack_sheet(entries):
    """One optional request per set of overlays. Respect the original draw order."""
    width = max(512, max(art.width for _, art in entries))
    require(width <= 2048, "Overlay exceeds native sheet width")
    x = y = row = used = 0
    for item, art in entries:
        if x + art.width > width:
            x, y, row = 0, y + row, 0
        item["source"] = [x, y, art.width, art.height]
        x += art.width
        row = max(row, art.height)
        used = max(used, x)
    require(y + row <= 2048, "Overlay sheet exceeds budget")
    image = Image.new("RGBA", (used, y + row))
    for item, art in entries:
        image.paste(art, tuple(item["source"][:2]))
    return image


def compile_scene(inputs, current_dir, selected, out):
    scene = selected["id"]
    require(isinstance(scene, str) and NAME.fullmatch(scene) and scene != "constructor", "Bad map ID")
    for key in ("geometry", "pack", "review"):
        require(DIGEST.fullmatch(selected[key]), f"Missing selection hash for {key}")
    root = (inputs / selected["root"]).resolve(strict=True)
    require(root.is_relative_to(inputs.resolve()), "Study outside selected directory")
    geometry_path = inputs / "geometry" / f"{scene}.json"
    geometry = load_scene_geometry(geometry_path)
    current = load_scene_geometry(current_dir / f"{scene}.json")
    require(geometry.map_id == scene and geometry.sha256 == selected["geometry"] and
            same_map(geometry, current), "Stale or mismatched map")
    require(geometry.tile_size == (32, 32), "Unsupported tile size")
    # A pinned digest covers the source record as well as image bytes.
    with TemporaryDirectory(prefix="reliquary-scene-") as temp:
        work = Path(temp)
        snapshot_pack(root/"pack", work)
        proof = verify_scene_art_pack(geometry_path, root/"review.json", work)
        require(proof["ok"] and all(proof[k+"_sha256"] == selected[k] for k in ("pack","geometry","review")),
                "Unselected review or pack")
        manifest = decode(read(work/"manifest.json"))
        bindings = decode(read(work/"placements.json")) if (work/"placements.json").exists() else []
        placements = {p["asset_id"]: p for p in bindings}
        require(len(placements) == len(bindings), "Duplicate layer placement")
        return make_surfaces(scene, out, selected, geometry, manifest, placements, work)


def check_replacement(claim, kind, info, at, geometry, removed):
    """A whole group of repeated dressing is claimed by name and exact count.

    The pinned map includes every decoration coordinate. The game never hides a
    gameplay object or a single arbitrary member of a repeated group.
    """
    expected = {claim: 1} if isinstance(claim, str) else claim
    require(isinstance(expected, dict) and expected, "Missing decoration group")
    for sprite, count in expected.items():
        matches = [d for d in geometry.document["decorations"] if d["sprite"] == sprite]
        require(type(count) is int and count > 0 and len(matches) == count and sprite not in removed,
                "Unknown or duplicate decoration claim")
        layer = "canopy" if kind in ("object", "canopy") else "ground"
        require(all(d["layer"] == layer for d in matches), "Conflicting decoration depth")
        if kind == "underlay":
            require(count == 1 and info["anchor"] == [0, 0] and
                    [*at, *info["render_size_tiles"]] == matches[0]["bounds"],
                    "Wrong replacement footprint")
        elif kind == "object":
            require(count == 1, "Ambiguous integrated decoration")
            x, y, w, h = matches[0]["bounds"]
            left, top = [a-b/32 for a, b in zip(at, info["anchor"])]
            width, height = info["render_size_tiles"]
            require(left < x+w and x < left+width and top < y+h and y < top+height,
                    "Detached facade decoration")
        else:
            require(kind in ("ground", "canopy"), "Incompatible decoration replacement")
        removed.append(sprite)


def make_surfaces(scene, out, selected, geometry, manifest, placements, work):
    objects = {o["id"]: o["ground_anchor"] for o in geometry.document["objects"]}
    replacements = dict(selected.get("replace", {}))
    claims, overlays, removed = set(), [], []
    ledger = {key: selected[key] for key in ("geometry","review","pack")}
    ledger["files"] = {}
    ground = None
    for info in manifest["assets"]:
        kind = info["kind"]
        key = info["id"]
        require(kind in ALLOWED and key.startswith(scene+"."), "Unknown layer")
        name = key[len(scene)+1:]
        require(info["file"] == f"assets/{key}.png", "Unexpected layer path")
        rights = info["provenance"]
        holder = "Reliquary project"
        if rights["source_type"] == "external":
            holder += ", subject to applicable generation terms"
            require(rights.get("license_evidence"), "Missing external license evidence")
        require(rights["source_type"] in ("original_programmatic", "native_recipe", "external")
                and rights["rights_holder"] == holder
                and rights["license"] == "Original Reliquary game art. No third-party reference pixels."
                and rights["authorization"] == ("Owner-commissioned Hollowmere visual campaign, "
                                                 "2026-12-11. Project use and source integration."),
                "Source is outside the selected game-use grant")
        art = png(work/info["file"], info)
        size = [v * 32 for v in info["render_size_tiles"]]
        require(size == list(art.size), "Export at the final pixel grid before admission")
        if scene == "grove" and name in replacements:
            require(kind == "underlay" and replacements[name] == "grove-ritual",
                    "Only the fitted underlay may replace the ritual")
        if kind == "ground":
            require(ground is None and tuple(size) == geometry.pixel_size and
                    art.getchannel("A").getextrema() == (255, 255), "Bad floor")
            ground = art
        else:
            p = placements.pop(key)
            at = p["position_tiles"]
            entry = {"kind": kind, "at": at, "anchor": info["anchor"]}
            if kind == "lighting":
                entry["effect"] = name
            if kind == "object":
                obj = p["object_id"]
                require(obj not in claims and objects.get(obj) == at, "Duplicate or stale object")
                claims.add(obj)
                entry["object"] = obj
            overlays.append((entry, art))
        if name in replacements:
            check_replacement(replacements.pop(name), kind, info, None if kind == "ground" else at,
                              geometry, removed)
    require(ground is not None and not placements and not replacements, "Incomplete bindings")
    if scene == "grove":
        require(removed == ["grove-ritual"], "Missing ritual replacement")
    encode(out, scene, ground, ledger["files"])
    record = {"size": list(ground.size), "replaces": removed, "layers": [r for r,_ in overlays]}
    if overlays:
        # Elderhall has a full-map light pass. A first departure from
        # home is in daylight. Keep buildings and canopy together, and
        # fetch the light separately without changing its registration.
        if scene == "elderhall":
            lamps = [(r, art) for r, art in overlays if r["kind"] == "lighting"]
            require(len(lamps) == 1 and lamps[0][0].get("effect") == "hearthlight"
                    and lamps[0][1].size == ground.size, "Expected the village window light")
            overlays = [(r, art) for r, art in overlays if r["kind"] != "lighting"]
            require(overlays, "Missing village buildings")
            night = pack_sheet(lamps)
            record["lightSheet"] = list(night.size)
            encode(out, scene+"-lights", night, ledger["files"])
        sheet = pack_sheet(overlays)
        record["sheet"] = list(sheet.size)
        encode(out, scene+"-layers", sheet, ledger["files"])
    ledger["layout"] = digest(json.dumps(record, separators=(",", ":")).encode())
    return record, ledger

def import_art(inputs, current, selection, output):
    require(not output.exists() and not output.is_symlink(), "Choose a new output directory")
    require(isinstance(selection, list) and 1 <= len(selection) <= 128, "No bounded selection")
    output.parent.mkdir(parents=True, exist_ok=True)
    stage = Path(mkdtemp(dir=output.parent, prefix=".import-"))
    try:
        art = stage / "art"
        art.mkdir()
        scenes, ledger = {}, {}
        for entry in selection:
            scene = entry["id"]
            require(scene not in scenes, "Duplicate map")
            scenes[scene], ledger[scene] = compile_scene(inputs, current, entry, art)
        rows = [f"  {scene}: {json.dumps(scenes[scene], separators=(',', ':'))}," for scene in sorted(scenes)]
        code = ("// Generated by scripts/import-scene-art.py. Source records stay offline.\n"
                "import type { SceneDrawing } from './scene-art.ts';\n\n"
                "export const drawings: Readonly<Record<string, SceneDrawing>> = {\n"
                + "\n".join(rows) + "\n};\n")
        (stage/"scene-art.generated.ts").write_bytes(code.encode())
        (stage/"art-digests.json").write_bytes((json.dumps({
            "catalog": digest(code.encode()), "scenes": ledger,
        }, indent=2, sort_keys=True)+"\n").encode())
        stage.rename(output)
    except BaseException:
        rmtree(stage)
        raise


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("selection", type=Path, help="Pinned selections beside geometry/ and study folders")
    parser.add_argument("current", type=Path, help="Fresh game geometry exports at matching world states")
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    import_art(args.selection.parent, args.current, decode(read(args.selection)), args.output)
