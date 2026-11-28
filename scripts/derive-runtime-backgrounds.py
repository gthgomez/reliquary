#!/usr/bin/env python3
"""Derive compact runtime WebP backgrounds from the repository's source JPEGs.

Usage: python scripts/derive-runtime-backgrounds.py
Requires Pillow. Inputs remain untouched; generated files are public/game/bg/*.webp.
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
BACKGROUND_NAMES = ("bg_cave", "bg_forest", "bg_grass", "bg_keep", "bg_marsh", "title")
QUALITY = 85
METHOD = 6


def main() -> None:
    source_dir = ROOT / "public/game/bg"
    for name in BACKGROUND_NAMES:
        source = source_dir / f"{name}.jpg"
        target = source_dir / f"{name}.webp"
        if not source.is_file():
            raise SystemExit(f"Missing source image: {source}")
        with Image.open(source) as image:
            if image.format != "JPEG" or image.mode != "RGB":
                raise SystemExit(f"Expected RGB JPEG source: {source}")
            image.save(target, "WEBP", quality=QUALITY, method=METHOD)
            with Image.open(target) as derived:
                if derived.size != image.size or derived.mode != "RGB":
                    raise SystemExit(f"Unexpected WebP output: {target}")
        print(f"{target.relative_to(ROOT)} {target.stat().st_size} bytes")


if __name__ == "__main__":
    main()
