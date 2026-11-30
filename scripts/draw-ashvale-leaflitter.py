#!/usr/bin/env python3
"""Draw the original Ashvale manor leaf litter as a 96x32 transparent strip."""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public/game/props/ashvale-leaflitter.png"

def draw() -> Image.Image:
    image = Image.new("RGBA", (96, 32), (0, 0, 0, 0))
    d = ImageDraw.Draw(image)
    d.polygon([(0, 25), (16, 15), (32, 25), (48, 15), (64, 25), (80, 15), (96, 25), (96, 31), (0, 31)], fill=(40, 55, 47, 200))
    for x, y, color in [(8, 20, (160, 78, 56, 255)), (29, 26, (160, 78, 56, 255)), (65, 22, (160, 78, 56, 255)), (87, 26, (160, 78, 56, 255)), (18, 28, (193, 138, 79, 255)), (56, 19, (193, 138, 79, 255)), (85, 24, (193, 138, 79, 255))]:
        d.polygon([(x, y - 8), (x + 5, y - 4), (x + 3, y), (x, y + 1), (x - 4, y - 3)], fill=color)
    for x, y in [(15, 27), (45, 25), (77, 29)]:
        d.ellipse((x - 1, y - 1, x + 1, y + 1), fill=(85, 105, 76, 255))
    return image

if __name__ == "__main__":
    OUT.parent.mkdir(parents=True, exist_ok=True)
    draw().save(OUT)
