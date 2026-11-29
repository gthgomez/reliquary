#!/usr/bin/env python3
"""Prepare the five Reliquary release creatures from a pinned imagegen atlas.

The atlas is the original image-generation source of truth. This recipe only
removes its white matte, isolates each named component, and emits atomically;
the same bytes regenerate the same runtime files. ``--check`` validates the
committed manifest and refuses silently drifted output; ``--write`` is the only
mode that updates runtime files.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import tempfile
from collections import deque
from pathlib import Path
from typing import Iterable

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public/game/sprites"
RECORD = ROOT / "assets/sprites/reliquary-creatures/manifest.json"
SOURCE_ATLAS = ROOT / "assets/sprites/reliquary-creatures/source-atlas.png"
SIZE = 256
SCALE = 3
GENERATOR = "reliquary-creature-art/1.0"
SOURCE_RANGES = {"gutterrat": (0, 345), "gravegnaw": (345, 800), "dewslime": (800, 1005),
                 "bogslime": (1005, 1575), "slime_king": (1575, 2172)}
DESCRIPTIONS = {
    "gutterrat": "small long-tailed gutter rat",
    "gravegnaw": "reinforced armored skeletal rat with burial charm",
    "dewslime": "small blue dew-droplet slime",
    "bogslime": "wide uneven mossy heap with reeds and warts",
    "slime_king": "tall tiered rose slime monarch with gold crown",
}
IDS = ("gutterrat", "gravegnaw", "dewslime", "bogslime", "slime_king")

PALETTE = {
    "gutterrat": ((226, 210, 169), (104, 88, 70), (51, 43, 40), (28, 24, 25), (201, 157, 50)),
    "gravegnaw": ((207, 198, 188), (112, 105, 101), (57, 52, 54), (27, 24, 28), (143, 108, 177)),
    "dewslime": ((61, 190, 215), (20, 107, 142), (173, 239, 235), (10, 57, 82), (247, 195, 73)),
    "bogslime": ((111, 164, 74), (45, 95, 51), (194, 215, 111), (25, 58, 39), (229, 177, 61)),
    "slime_king": ((190, 85, 125), (102, 39, 79), (247, 162, 181), (45, 24, 47), (243, 199, 67)),
}


def _xy(value: float) -> float:
    return value * SCALE


def ellipse(d: ImageDraw.ImageDraw, box: tuple[float, float, float, float], fill, outline=None, width=2):
    b = tuple(_xy(x) for x in box)
    d.ellipse(b, fill=fill, outline=outline, width=width * SCALE if outline else 1)


def polygon(d: ImageDraw.ImageDraw, points: Iterable[tuple[float, float]], fill, outline=None, width=2):
    pts = [(_xy(x), _xy(y)) for x, y in points]
    d.polygon(pts, fill=fill)
    if outline:
        d.line(pts + [pts[0]], fill=outline, width=width * SCALE, joint="curve")


def line(d: ImageDraw.ImageDraw, points: Iterable[tuple[float, float]], fill, width=2):
    d.line([(_xy(x), _xy(y)) for x, y in points], fill=fill, width=width * SCALE, joint="curve")


def rat(img: Image.Image, grave: bool) -> None:
    body, mid, light, ink, accent = PALETTE["gravegnaw" if grave else "gutterrat"]
    d = ImageDraw.Draw(img)
    # The two rat identities share a readable skeleton language, but differ in
    # scale, ear silhouette, jaw and the gravegnaw's violet burial charm.
    ox = 2 if grave else 0
    line(d, [(48 + ox, 163), (26, 177), (12, 168), (25, 159)], ink, 7)
    line(d, [(48 + ox, 163), (24, 177), (12, 168), (25, 159)], mid, 3)
    ellipse(d, (44 + ox, 103, 171 + ox, 174), ink)
    ellipse(d, (49 + ox, 108, 166 + ox, 168), mid)
    line(d, [(72, 124), (91, 146), (114, 120), (135, 149), (153, 121)], light, 5)
    # rib cage and spine
    line(d, [(77, 113), (94, 104), (118, 101), (142, 109), (158, 123)], ink, 6)
    for x, y in [(88, 111), (103, 106), (118, 105), (133, 108), (146, 114)]:
        line(d, [(x, y), (x - 7, y + 27), (x + 6, y + 28)], ink, 4)
    # four long bone legs with joint knobs
    legs = [((67, 151), (54, 192), (45, 216)), ((94, 158), (85, 201), (79, 222)),
            ((132, 155), (149, 194), (157, 218)), ((153, 148), (180, 183), (191, 208))]
    for hip, knee, foot in legs:
        line(d, [hip, knee, foot], ink, 9)
        line(d, [hip, knee, foot], light, 4)
        ellipse(d, (knee[0] - 7, knee[1] - 7, knee[0] + 7, knee[1] + 7), mid, ink, 1)
        line(d, [(foot[0] - 7, foot[1]), (foot[0] + 11, foot[1] + 2)], ink, 4)
    # skull, muzzle and jaw
    skull = (132, 60, 218, 133) if grave else (137, 68, 215, 131)
    ellipse(d, skull, ink)
    ellipse(d, (skull[0] + 5, skull[1] + 5, skull[2] - 5, skull[3] - 5), body)
    polygon(d, [(145, 70), (139, 42), (157, 55), (176, 40), (179, 73)], body, ink, 3)
    if grave:
        polygon(d, [(189, 72), (224, 92), (211, 125), (181, 116)], body, ink, 3)
        line(d, [(187, 117), (213, 130), (202, 143), (178, 127)], ink, 5)
        for x in (191, 202, 213): line(d, [(x, 105), (x + 3, 119)], light, 3)
        ellipse(d, (165, 78, 177, 90), accent, ink, 2)
    else:
        polygon(d, [(188, 91), (226, 101), (210, 126), (179, 119)], body, ink, 3)
        ellipse(d, (174, 83, 186, 95), accent, ink, 2)
    ellipse(d, (180, 84, 188, 92), ink)
    # collar/pendant is the visual hook that separates the rat family.
    line(d, [(132, 112), (158, 126), (184, 116)], accent, 3)
    polygon(d, [(159, 126), (170, 138), (160, 151), (150, 138)], accent, ink, 2)
    if grave:
        line(d, [(177, 48), (185, 30), (199, 44)], accent, 3)


def slime(img: Image.Image, king: bool, bog: bool) -> None:
    name = "slime_king" if king else "bogslime" if bog else "dewslime"
    body, dark, light, ink, accent = PALETTE[name]
    d = ImageDraw.Draw(img)
    # weighted droplet silhouette, with a crisp dark edge for battle-scale
    # readability and a unique crest/horn arrangement for each evolution.
    silhouette = [(34, 177), (38, 134), (57, 101), (87, 84), (126, 78), (166, 88),
                  (199, 113), (216, 149), (211, 183), (186, 207), (144, 219),
                  (93, 217), (56, 204)]
    polygon(d, silhouette, ink)
    inner = [(42, 175), (47, 138), (64, 108), (91, 94), (127, 89), (163, 98),
             (190, 121), (202, 151), (195, 178), (173, 196), (135, 207),
             (95, 205), (63, 194)]
    polygon(d, inner, body)
    # liquid belly and specular droplets
    ellipse(d, (70, 153, 183, 204), dark)
    ellipse(d, (79, 154, 174, 193), body)
    ellipse(d, (68, 106, 101, 143), light)
    ellipse(d, (78, 111, 91, 128), (245, 255, 242))
    line(d, [(56, 169), (53, 183), (59, 190)], light, 4)
    # expressive face
    ellipse(d, (100, 133, 116, 151), ink)
    ellipse(d, (152, 133, 168, 151), ink)
    ellipse(d, (104, 135, 110, 141), (250, 250, 220))
    ellipse(d, (156, 135, 162, 141), (250, 250, 220))
    line(d, [(120, 164), (133, 171), (148, 163)], ink, 4)
    if bog:
        # moss cap, reed tufts and amber warts
        polygon(d, [(66, 106), (72, 78), (85, 94), (102, 59), (113, 91),
                    (137, 52), (143, 91), (169, 70), (166, 105)], dark, ink, 2)
        for x, y in [(79, 111), (181, 128), (65, 151), (177, 165)]:
            ellipse(d, (x - 6, y - 5, x + 6, y + 5), accent, ink, 1)
    elif king:
        # three-point copper crown and a ruby/teardrop crest
        polygon(d, [(72, 99), (81, 47), (111, 76), (133, 33), (154, 76),
                    (185, 47), (190, 105)], accent, ink, 3)
        polygon(d, [(127, 50), (136, 62), (127, 76), (118, 62)], (216, 70, 74), ink, 2)
        for x in (92, 133, 173): ellipse(d, (x - 5, 88, x + 5, 98), light, ink, 1)
    else:
        # dewslime gets a single pearl drop and two small fins.
        polygon(d, [(94, 93), (111, 54), (127, 89), (143, 54), (159, 100)], dark, ink, 2)
        ellipse(d, (128, 58, 141, 75), accent, ink, 1)


def render(name: str) -> Image.Image:
    if SOURCE_ATLAS.is_file():
        return render_atlas(name)
    img = Image.new("RGBA", (SIZE * SCALE, SIZE * SCALE), (0, 0, 0, 0))
    if name in ("gutterrat", "gravegnaw"):
        rat(img, name == "gravegnaw")
    else:
        slime(img, name == "slime_king", name == "bogslime")
    return img.resize((SIZE, SIZE), Image.Resampling.LANCZOS)


def render_atlas(name: str) -> Image.Image:
    """Remove the generated white matte, isolate the named atlas cell, and fit it."""
    source = Image.open(SOURCE_ATLAS).convert("RGBA")
    x0, x1 = SOURCE_RANGES[name]
    crop = source.crop((x0, 0, x1, source.height))
    px = crop.load()
    for y in range(crop.height):
        for x in range(crop.width):
            r, g, b, a = px[x, y]
            minimum = min(r, g, b)
            if minimum > 238:
                px[x, y] = (r, g, b, 0)
            elif minimum > 200:
                px[x, y] = (r, g, b, max(0, int(a * (238 - minimum) / 38)))
    # Keep the largest opaque component so a few edge pixels from a neighbor
    # cannot contaminate a creature cell.
    mask = {(x, y) for y in range(crop.height) for x in range(crop.width) if px[x, y][3] >= 24}
    best: set[tuple[int, int]] = set()
    while mask:
        seed = mask.pop(); component = {seed}; queue = deque([seed])
        while queue:
            x, y = queue.popleft()
            for nx in range(max(0, x - 1), min(crop.width, x + 2)):
                for ny in range(max(0, y - 1), min(crop.height, y + 2)):
                    if (nx, ny) in mask:
                        mask.remove((nx, ny)); component.add((nx, ny)); queue.append((nx, ny))
        if len(component) > len(best): best = component
    cleaned = Image.new("RGBA", crop.size, (0, 0, 0, 0))
    for x, y in best: cleaned.putpixel((x, y), px[x, y])
    bbox = cleaned.getbbox()
    if not bbox: raise RuntimeError(f"empty generated atlas cell: {name}")
    cleaned = cleaned.crop(bbox)
    scale = min(238 / cleaned.width, 238 / cleaned.height)
    cleaned = cleaned.resize((max(1, int(cleaned.width * scale)), max(1, int(cleaned.height * scale))), Image.Resampling.LANCZOS)
    output = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    output.alpha_composite(cleaned, ((SIZE - cleaned.width) // 2, SIZE - cleaned.height - 8))
    return output


def sha(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def atomic_save(img: Image.Image, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix=f".{path.name}.", suffix=".tmp", dir=path.parent)
    os.close(fd)
    try:
        img.save(tmp, format="PNG", optimize=False, compress_level=9)
        os.replace(tmp, path)
    finally:
        if os.path.exists(tmp): os.unlink(tmp)


def expected() -> dict:
    return {"generator": GENERATOR, "source": "scripts/generate-reliquary-creature-art.py",
            "source_atlas": "assets/sprites/reliquary-creatures/source-atlas.png",
            "source_sha256": sha(SOURCE_ATLAS) if SOURCE_ATLAS.is_file() else None,
            "rights": "Original-ImageGen-Art", "generation": 2,
            "deterministic": True, "dimensions": [SIZE, SIZE], "assets": {}}


def write(force: bool = False) -> dict:
    # A stale hand-edited record must not be silently promoted to a new art
    # generation.  Intentional replacement is explicit and reviewable.
    if RECORD.is_file() and not force:
        try:
            previous = json.loads(RECORD.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            raise SystemExit(f"refusing to overwrite unreadable provenance ({exc}); use --force") from exc
        if previous.get("generator") != GENERATOR or previous.get("generation") != 2:
            raise SystemExit("refusing to overwrite a different creature-art generation; use --force")
    manifest = expected()
    for name in IDS:
        path = OUT / f"{name}.png"
        atomic_save(render(name), path)
        manifest["assets"][name] = {"path": f"public/game/sprites/{name}.png", "sha256": sha(path),
                                     "bytes": path.stat().st_size, "source_box": list(SOURCE_RANGES[name]),
                                     "description": DESCRIPTIONS[name]}
    RECORD.parent.mkdir(parents=True, exist_ok=True)
    RECORD.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    return manifest


def check() -> None:
    if not RECORD.is_file(): raise SystemExit("missing creature-art manifest; run --write")
    manifest = json.loads(RECORD.read_text(encoding="utf-8"))
    if manifest.get("generator") != GENERATOR or manifest.get("generation") != 2:
        raise SystemExit("creature-art manifest has an unsupported generator/generation")
    if manifest.get("rights") != "Original-ImageGen-Art" or manifest.get("deterministic") is not True:
        raise SystemExit("creature-art provenance is incomplete")
    if not SOURCE_ATLAS.is_file() or manifest.get("source_sha256") != sha(SOURCE_ATLAS):
        raise SystemExit("generated source atlas is missing or drifted")
    probe = expected()
    for name in IDS:
        path = OUT / f"{name}.png"
        record = manifest.get("assets", {}).get(name, {})
        if not path.is_file() or sha(path) != record.get("sha256"):
            raise SystemExit(f"drifted or missing runtime sprite: {name}")
        with Image.open(path) as actual:
            if list(actual.size) != [SIZE, SIZE] or actual.mode != "RGBA":
                raise SystemExit(f"invalid runtime sprite dimensions/mode: {name}")
        if path.stat().st_size != record.get("bytes"):
            raise SystemExit(f"runtime byte count differs from provenance: {name}")
        atomic_probe = render(name)
        fd, tmp = tempfile.mkstemp(suffix=".png"); os.close(fd)
        try:
            atomic_probe.save(tmp, format="PNG", optimize=False, compress_level=9)
            if sha(Path(tmp)) != sha(path): raise SystemExit(f"non-deterministic sprite: {name}")
        finally: os.unlink(tmp)
    print(json.dumps({"status": "PASS", "generator": GENERATOR, "assets": list(IDS)}))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true", help="write runtime sprites and provenance")
    parser.add_argument("--force", action="store_true", help="allow replacing an incompatible generation")
    parser.add_argument("--check", action="store_true", help="validate hashes and deterministic regeneration")
    args = parser.parse_args()
    if args.write:
        print(json.dumps(write(args.force), indent=2))
    elif args.check:
        check()
    else:
        parser.error("choose --write or --check")


if __name__ == "__main__":
    main()
