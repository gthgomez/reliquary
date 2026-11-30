"""Draw the Reedcrypt's original stonework and brass fittings."""

from pathlib import Path

from PIL import Image, ImageDraw

OUTPUT = Path(__file__).resolve().parents[1] / "public/game/props"
OUTLINE = "#222b2c"
STONE = "#566057"
EDGE = "#89947a"
BRASS = "#a87f49"
GLINT = "#d4b078"


def surface():
    image = Image.new("RGBA", (48, 48))
    draw = ImageDraw.Draw(image)
    draw.ellipse((4, 37, 44, 46), fill=(19, 22, 22, 110))
    return image, draw


def grate():
    image, draw = surface()
    draw.polygon([(5, 29), (14, 20), (35, 20), (43, 27), (43, 37),
                  (37, 42), (10, 42), (4, 36)], fill=OUTLINE)
    draw.polygon([(6, 30), (15, 21), (34, 21), (42, 28), (36, 39),
                  (10, 39)], fill=STONE)
    draw.line([(8, 30), (15, 23), (33, 23), (39, 29)], fill=EDGE, width=2)
    draw.polygon([(13, 30), (18, 25), (31, 25), (36, 31), (32, 37),
                  (13, 36)], fill="#283b39", outline="#384838")
    for x in (17, 22, 27, 32):
        draw.line([(x, 26), (x - 2, 36)], fill="#776448", width=2)
        draw.point((x, 26), fill=BRASS)
    draw.line([(14, 32), (35, 32)], fill="#a18357")
    for x, y in [(7, 40), (9, 39), (11, 40), (36, 39), (39, 38), (40, 37)]:
        draw.line([(x, y), (x - 1, y - 4), (x, y - 5)], fill="#718253")
    return image


def wheel():
    image, draw = surface()
    draw.polygon([(13, 42), (15, 34), (17, 20), (31, 20), (33, 35),
                  (36, 42), (31, 45), (17, 45)], fill=OUTLINE)
    draw.polygon([(17, 40), (19, 20), (29, 20), (31, 39),
                  (27, 42), (18, 42)], fill=STONE)
    draw.line([(18, 37), (19, 28), (22, 26)], fill=EDGE, width=2)
    draw.line([(28, 26), (28, 39), (32, 41)], fill="#394843", width=2)
    draw.ellipse((10, 9, 37, 35), outline=OUTLINE, width=3)
    draw.ellipse((11, 9, 36, 33), outline=BRASS, width=2)
    draw.arc((11, 9, 36, 33), 180, 274, fill=GLINT, width=2)
    for end in [(17, 12), (30, 12), (35, 22), (28, 31), (17, 31), (12, 22)]:
        draw.line([(24, 21), end], fill=BRASS, width=2)
    draw.ellipse((20, 17, 27, 24), fill=GLINT, outline="#533d36")
    return image


def watch_basin():
    image, draw = surface()
    draw.polygon([(11, 31), (15, 38), (13, 43), (33, 44), (35, 39),
                  (38, 32), (34, 24), (13, 24)], fill=OUTLINE)
    draw.polygon([(13, 30), (18, 40), (15, 42), (31, 42), (31, 38),
                  (36, 30)], fill=STONE)
    draw.ellipse((8, 21, 39, 36), fill=EDGE, outline=OUTLINE)
    draw.ellipse((12, 23, 35, 33), fill="#36524e", outline="#687a64")
    draw.arc((15, 24, 33, 31), 25, 165, fill="#75a29a")
    draw.arc((18, 24, 30, 29), 210, 351, fill="#8ab7a8")
    draw.polygon([(20, 24), (20, 19), (22, 16), (22, 11), (25, 11),
                  (25, 16), (28, 19), (28, 24)], fill=BRASS, outline=OUTLINE)
    draw.line([(21, 22), (24, 22), (26, 21)], fill=GLINT)
    for x, y in [(9, 35), (11, 36), (39, 35), (38, 38), (37, 39)]:
        draw.line([(x, y), (x, y - 4), (x - 1, y - 6)], fill="#809159")
    return image


def inscription():
    image, draw = surface()
    draw.polygon([(8, 39), (11, 29), (14, 17), (19, 13), (32, 14),
                  (38, 18), (39, 39), (34, 43), (13, 43)], fill=OUTLINE)
    draw.polygon([(12, 38), (16, 19), (20, 16), (31, 16), (35, 20),
                  (36, 38), (31, 41), (15, 40)], fill=STONE)
    draw.line([(15, 33), (17, 21), (22, 17), (30, 17)], fill=EDGE, width=2)
    for y in (23, 27, 31):
        draw.line([(21, y), (31, y)], fill="#35423a")
        draw.line([(24, y + 1), (28, y + 1)], fill="#72836a")
    draw.line([(10, 39), (16, 40), (19, 39)], fill="#788752", width=2)
    return image


if __name__ == "__main__":
    for name, draw_prop in (
        ("grate", grate), ("wheel", wheel), ("watch-basin", watch_basin), ("inscription", inscription),
    ):
        draw_prop().save(OUTPUT / f"reedcrypt-{name}.png", optimize=True)
