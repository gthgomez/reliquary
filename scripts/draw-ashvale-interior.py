#!/usr/bin/env python3
"""Draw the original haunted mirror and worn runner for Ashvale Manor."""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
PROPS = ROOT / "public/game/props"

def mirror() -> Image.Image:
    image = Image.new("RGBA", (48, 48), (0, 0, 0, 0))
    d = ImageDraw.Draw(image)
    d.ellipse((8, 2, 40, 35), fill=(57, 66, 57), outline=(182, 143, 82), width=3)
    d.ellipse((12, 6, 36, 31), fill=(35, 67, 67), outline=(118, 105, 75), width=2)
    d.polygon([(29, 8), (35, 12), (26, 25), (20, 27)], fill=(143, 169, 143, 180))
    d.line((24, 35, 24, 44), fill=(158, 120, 67), width=4)
    d.line((15, 44, 33, 44), fill=(158, 120, 67), width=4)
    d.ellipse((6, 1, 8, 3), fill=(221, 185, 116))
    d.ellipse((40, 1, 42, 3), fill=(221, 185, 116))
    return image

def runner() -> Image.Image:
    image = Image.new("RGBA", (224, 32), (0, 0, 0, 0))
    d = ImageDraw.Draw(image)
    d.rounded_rectangle((2, 2, 221, 29), radius=4, fill=(83, 42, 39, 230), outline=(174, 134, 83, 255), width=2)
    d.line((9, 8, 214, 8), fill=(195, 151, 90, 210), width=1)
    d.line((9, 23, 214, 23), fill=(195, 151, 90, 210), width=1)
    for x in range(24, 214, 32):
        d.polygon([(x, 15), (x + 5, 10), (x + 10, 15), (x + 5, 20)], outline=(201, 165, 103, 230), width=1)
    return image

if __name__ == "__main__":
    PROPS.mkdir(parents=True, exist_ok=True)
    mirror().save(PROPS / "ashvale-oval-mirror.png")
    runner().save(PROPS / "ashvale-runner.png")
