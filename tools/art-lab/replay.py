"""Rebuild historical art from pinned scripts in a disposable working directory."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import zipfile

from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]


def digest(data):
    return hashlib.sha256(data).hexdigest()


def recipe(archive, group, commit, name, expected):
    if archive:
        with zipfile.ZipFile(archive) as bundle:
            with bundle.open(f"{group}/scripts/{name}") as source:
                data = source.read(100_001)
    else:
        # Read the original LF blob, regardless of Windows checkout settings.
        data = subprocess.check_output(
            ["git", "show", f"{commit}:scripts/{name}"], cwd=ROOT,
            env={**os.environ, "GIT_NO_LAZY_FETCH": "1", "GIT_NO_REPLACE_OBJECTS": "1"},
        )
    if digest(data) != expected:
        raise ValueError(f"Recipe identity changed: #{group} {name}")
    return data


def inspect(path, expected, exact=False):
    width, height, rgba, original = expected
    with Image.open(path, formats=["PNG"]) as image:
        if (image.size != (width, height) or image.n_frames != 1 or
                digest(image.convert("RGBA").tobytes()) != rgba):
            raise ValueError(f"Pixel or size mismatch: {path.name}")
    actual = digest(path.read_bytes())
    if exact and actual != original:
        raise ValueError(f"PNG encoding mismatch: {path.name}")
    return {"sha256": actual, "original_bytes": actual == original}


def run(*args):
    subprocess.run(args, cwd=ROOT, check=True, stdout=subprocess.DEVNULL)


def render(folder, spec, geometry):
    game = folder / "public/game"
    (game / "props").mkdir(parents=True)
    if any(name.startswith(("draw-world-", "draw-supplemental-")) for name in spec["scripts"]):
        # Old scripts resolve both their inputs and their destination from __file__.
        shutil.copytree(ROOT / "src/game", folder / "src/game")
    for name in spec["scripts"]:
        script = folder / "scripts" / name
        if name != "draw-ages-ground.py":
            run(sys.executable, "-I", "-X", "utf8", script)
            continue
        for asset in spec["outputs"]:
            if asset.startswith("scenes/"):
                path = game / asset
                run(sys.executable, "-I", "-X", "utf8", script, geometry / (path.stem + ".json"), path)
                # The historical AGES package expands opaque RGB to RGBA on export.
                with Image.open(path) as image:
                    raster = image.convert("RGBA")
                raster.save(path, compress_level=9)
    inventory = {p.relative_to(game).as_posix() for p in game.rglob("*") if p.is_file()}
    if inventory != set(spec["outputs"]):
        raise ValueError(f"Unexpected output inventory: {inventory ^ set(spec['outputs'])}")
    return game


def replay(work, groups, archive, exact):
    for group, spec in groups.items():
        scripts = work / group / "scripts"
        scripts.mkdir(parents=True)
        for name, expected in spec["scripts"].items():
            (scripts / name).write_bytes(recipe(archive, group, spec["commit"], name, expected))
    geometry = work / "geometry"
    if "101" in groups or "102" in groups:
        run("node", "scripts/export-ages-geometry.mjs", "--all", "--out", geometry)
    results = {}
    for group, spec in groups.items():
        game = render(work / group, spec, geometry)
        for asset, expected in spec["outputs"].items():
            results[f"{group}/{asset}"] = inspect(game / asset, expected, exact)
    return results


def main():
    groups = json.loads((HERE / "receipts.json").read_text(encoding="utf-8"))
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--recipes", type=Path, help="Pinned ZIP instead of local Git objects")
    parser.add_argument("--group", choices=groups, help="Run only the indicated PR's original additions")
    parser.add_argument("--output", type=Path, help="Keep verified images in a new folder outside the repo")
    parser.add_argument("--exact", action="store_true", help="Require PNG bytes as well as dimensions and RGBA")
    args = parser.parse_args()
    if args.group:
        groups = {args.group: groups[args.group]}
    if args.output:
        out = args.output.resolve()
        if out.is_relative_to(ROOT) or out.exists():
            parser.error("Choose a new output directory outside Reliquary")
    with tempfile.TemporaryDirectory(prefix="reliquary-art-") as directory:
        work = Path(directory)
        results = replay(work, groups, args.recipes, args.exact)
        if args.output:
            out.mkdir(parents=True)
            for group in groups:
                shutil.copytree(work / group / "public/game", out / group)
            (out / "replay.json").write_text(json.dumps(results, indent=2) + "\n", encoding="utf-8")
        matches = sum(item["original_bytes"] for item in results.values())
        print(f"{len(results)} images matched dimensions and RGBA, {matches} matched PNG bytes")


if __name__ == "__main__":
    main()
