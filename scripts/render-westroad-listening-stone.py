#!/usr/bin/env python3
"""Rasterize the authored Westroad vector master into the runtime prop atlas."""
from pathlib import Path

import cairosvg

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "assets/living-world/westroad-listening-stone.svg"
OUTPUT = ROOT / "public/game/props/westroad-listening-stone.png"

cairosvg.svg2png(url=str(SOURCE), write_to=str(OUTPUT), output_width=48, output_height=48)
print(f"[westroad] rendered 48×48 {OUTPUT.relative_to(ROOT)} with CairoSVG {cairosvg.__version__}")
