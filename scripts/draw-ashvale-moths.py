#!/usr/bin/env python3
"""Draw Reliquary's original Ashvale moths on 64-pixel canvases."""

import argparse
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
INK = "#242031"


def mirrored(draw, points, fill, outline=None):
    draw.polygon(points, fill=fill, outline=outline)
    draw.polygon([(63 - x, y) for x, y in points], fill=fill, outline=outline)


def antennae(draw, path, color):
    for points in (path, [(63 - x, y) for x, y in path]):
        draw.line(points, fill=INK, width=3)
        draw.line(points, fill=color)
        x, y = points[-1]
        draw.rectangle((x - 1, y - 1, x + 1, y + 1), fill=color)


def sootmantle():
    image = Image.new("RGBA", (64, 64))
    draw = ImageDraw.Draw(image)
    antennae(draw, [(28, 27), (24, 15), (18, 12)], "#dcaf79")
    mirrored(draw, [(30, 33), (15, 35), (12, 43), (15, 48), (22, 47), (21, 52), (29, 48), (33, 39)], "#644453", INK)
    mirrored(draw, [(31, 31), (23, 24), (6, 18), (7, 27), (4, 28), (9, 35), (7, 38), (15, 42), (25, 39)], "#b46a44", INK)
    mirrored(draw, [(8, 21), (22, 26), (26, 31), (15, 32), (10, 29)], "#e0a363")
    mirrored(draw, [(11, 36), (16, 39), (21, 38), (24, 33), (19, 34)], "#76495a")
    mirrored(draw, [(16, 45), (22, 41), (26, 41), (23, 47), (19, 47)], "#a77267")
    mirrored(draw, [(13, 24), (17, 26), (16, 29), (13, 27)], "#f8d391", "#644453")
    draw.ellipse((27, 31, 36, 52), fill="#424054", outline=INK)
    draw.line((31, 38, 31, 50), fill="#7a696a", width=2)
    draw.polygon([(27, 33), (25, 28), (28, 25), (35, 25), (38, 28), (36, 33), (32, 37)], fill="#dbc099", outline=INK)
    draw.rectangle((28, 28, 29, 30), fill=INK)
    draw.rectangle((34, 28, 35, 30), fill=INK)
    return image


def bellmantle():
    image = Image.new("RGBA", (64, 64))
    draw = ImageDraw.Draw(image)
    antennae(draw, [(28, 24), (24, 12), (17, 6)], "#ecc482")
    mirrored(draw, [(30, 33), (18, 34), (8, 48), (6, 58), (17, 54), (22, 59), (28, 49), (32, 39)], "#514469", INK)
    mirrored(draw, [(30, 29), (23, 19), (14, 11), (3, 9), (5, 25), (9, 37), (18, 42), (27, 37)], "#7370a0", INK)
    mirrored(draw, [(6, 12), (13, 14), (22, 22), (17, 26), (8, 23)], "#e6aa71", "#4d3c5e")
    mirrored(draw, [(9, 25), (17, 28), (19, 34), (15, 38), (11, 34)], "#b9dbc6", "#4d3c5e")
    mirrored(draw, [(20, 27), (24, 23), (28, 30), (25, 35), (21, 36)], "#97b3b5", "#4d3c5e")
    mirrored(draw, [(11, 48), (18, 42), (24, 40), (22, 46), (15, 51), (9, 55)], "#9cb9a8", "#4d3c5e")
    mirrored(draw, [(21, 49), (25, 45), (24, 52), (22, 55), (20, 52)], "#d58c73")
    draw.ellipse((26, 32, 37, 53), fill="#504961", outline=INK)
    draw.line((31, 35, 31, 48), fill="#c8cbb0", width=2)
    draw.polygon([(25, 31), (26, 23), (37, 23), (38, 31), (35, 36), (28, 36)], fill="#e5c68e", outline=INK)
    draw.polygon([(29, 31), (31, 26), (34, 31), (31, 35)], fill="#b17f5f")
    draw.rectangle((27, 26, 28, 28), fill=INK)
    draw.rectangle((35, 26, 36, 28), fill=INK)
    return image


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    for draw_creature in (sootmantle, bellmantle):
        sprite = draw_creature().resize((256, 256), Image.Resampling.NEAREST)
        pixels = BytesIO()
        sprite.save(pixels, format="PNG", optimize=True)
        output = ROOT / "public" / "game" / "sprites" / f"{draw_creature.__name__}.png"
        if args.check:
            if output.read_bytes() != pixels.getvalue():
                raise SystemExit(f"Sprite drift: {output.name}")
        else:
            output.write_bytes(pixels.getvalue())


if __name__ == "__main__":
    main()
