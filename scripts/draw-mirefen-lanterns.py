#!/usr/bin/env python3
"""Draw the two original Mirefen insects on blank native pixel canvases."""

import argparse
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
INK = "#172620"
DARK = "#284438"
REED = "#416548"
MOSS = "#6a8754"
EDGE = "#a4aa62"
GLASS = "#3f8374"
PALE_GLASS = "#75b8a0"
BRASS = "#9c6941"
AMBER = "#e6a152"
HONEY = "#ffd47d"
LIGHT = "#ffedb0"


def stroke(draw, path, width=3, color=REED):
    draw.line(path, fill=INK, width=width + 2)
    draw.line(path, fill=color, width=width)


def facet(draw, path, fill):
    draw.polygon(path, fill=fill, outline=INK)


def lantern_skater():
    im = Image.new("RGBA", (64, 64))
    draw = ImageDraw.Draw(im)
    for path in [
        [(30, 33), (23, 23), (12, 18), (6, 20)],
        [(36, 31), (38, 20), (48, 14), (55, 14)],
        [(41, 33), (47, 27), (53, 26), (58, 28)],
    ]:
        stroke(draw, path, 1, DARK)
    facet(draw, [(26, 30), (34, 24), (46, 24), (52, 28), (48, 38), (38, 41), (27, 37)], DARK)
    draw.polygon([(29, 30), (34, 26), (45, 26), (49, 29), (42, 35), (31, 36)], fill=REED)
    facet(draw, [(32, 27), (39, 23), (50, 23), (55, 26), (52, 35), (44, 36), (36, 32)], GLASS)
    draw.line([(39, 25), (49, 25), (52, 27), (48, 31), (41, 30)], fill=PALE_GLASS, width=2)
    facet(draw, [(38, 34), (45, 30), (52, 30), (56, 35), (53, 41), (45, 42), (40, 39)], BRASS)
    draw.polygon([(43, 35), (48, 32), (52, 33), (54, 36), (51, 39), (45, 39)], fill=AMBER)
    draw.rectangle((46, 35, 51, 37), fill=HONEY)
    draw.rectangle((47, 35, 48, 36), fill=LIGHT)
    facet(draw, [(17, 31), (21, 27), (29, 27), (34, 30), (33, 37), (28, 40), (20, 39), (16, 36)], REED)
    draw.polygon([(18, 31), (22, 28), (28, 29), (28, 31), (21, 33)], fill=MOSS)
    draw.rectangle((20, 32, 25, 36), fill=INK)
    draw.point((21, 33), fill=LIGHT)
    stroke(draw, [(18, 31), (13, 27), (10, 27)], 1, EDGE)
    stroke(draw, [(18, 35), (12, 34), (8, 37)], 1, EDGE)
    for path in [
        [(25, 37), (21, 44), (10, 46), (7, 51)],
        [(32, 37), (29, 49), (21, 56), (14, 56)],
        [(41, 39), (43, 47), (52, 51), (58, 50)],
    ]:
        stroke(draw, path, 1, MOSS)
    return im


def lockwarden():
    im = Image.new("RGBA", (64, 64))
    draw = ImageDraw.Draw(im)
    for path in [
        [(25, 34), (19, 22), (10, 15), (5, 16)],
        [(36, 28), (42, 17), (52, 11), (57, 13)],
        [(42, 31), (48, 26), (55, 25), (60, 29)],
    ]:
        stroke(draw, path, 2, DARK)
    facet(draw, [(19, 37), (22, 25), (29, 19), (43, 18), (54, 25), (59, 35),
                 (55, 43), (43, 48), (31, 47), (26, 42)], DARK)
    facet(draw, [(25, 29), (31, 20), (42, 20), (48, 25), (42, 34), (30, 36)], MOSS)
    facet(draw, [(41, 23), (50, 24), (55, 29), (53, 32), (44, 31), (42, 34), (36, 34)], REED)
    draw.line([(28, 30), (34, 22), (43, 22), (46, 25)], fill=EDGE, width=2)
    facet(draw, [(35, 35), (43, 31), (52, 33), (57, 37), (53, 43), (44, 46), (37, 42)], BRASS)
    draw.polygon([(38, 38), (44, 33), (51, 34), (54, 37), (50, 43), (43, 43)], fill=AMBER)
    draw.polygon([(42, 37), (45, 35), (50, 36), (50, 40), (46, 42), (42, 40)], fill=HONEY)
    draw.line([(45, 36), (45, 41)], fill=LIGHT, width=1)
    draw.line([(49, 34), (49, 43)], fill="#b07645", width=2)
    facet(draw, [(13, 31), (17, 26), (24, 27), (31, 32), (30, 40), (23, 44), (15, 41), (12, 37)], GLASS)
    facet(draw, [(14, 32), (19, 28), (24, 29), (26, 33), (22, 35), (16, 37)], REED)
    draw.line([(16, 32), (20, 30), (23, 31)], fill=PALE_GLASS, width=2)
    draw.rectangle((16, 34, 22, 38), fill=INK)
    draw.rectangle((17, 35, 19, 36), fill=LIGHT)
    stroke(draw, [(15, 32), (11, 26), (7, 24)], 1, MOSS)
    stroke(draw, [(13, 36), (8, 34), (5, 36)], 1, MOSS)
    for path in [
        [(23, 41), (17, 47), (8, 48), (4, 52)],
        [(32, 43), (27, 52), (18, 56), (9, 56)],
        [(46, 46), (48, 51), (57, 53), (60, 51)],
    ]:
        stroke(draw, path, 2, MOSS)
    return im


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    for creature in [lantern_skater, lockwarden]:
        image = creature().resize((256, 256), Image.Resampling.NEAREST)
        data = BytesIO()
        image.save(data, format="PNG", optimize=True)
        output = ROOT / "public" / "game" / "sprites" / f"{creature.__name__}.png"
        if args.check:
            if output.read_bytes() != data.getvalue():
                raise SystemExit(f"Sprite drift: {output.name}")
        else:
            output.write_bytes(data.getvalue())


if __name__ == "__main__":
    main()
