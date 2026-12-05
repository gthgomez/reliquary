#!/usr/bin/env python3
"""Draw Reliquary's original interior paintings and fixtures at 16 pixels per tile."""

import argparse
from dataclasses import dataclass
from io import BytesIO
from math import hypot
from pathlib import Path
from random import Random

from PIL import Image, ImageColor, ImageDraw

TILE = 16
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public/game/props"


@dataclass(frozen=True)
class Room:
    width: int
    height: int
    doors: tuple[int, ...]
    floor: str
    wall: str
    beam: str
    edge: str
    light: tuple[tuple[int, int, int, int], ...]
    seed: int


QUIET = Room(13, 10, (6,), "#79523e", "#704535", "#462c28", "#ba895c",
             ((30, 76, 51, 38), (86, 88, 53, 26), (150, 13, 44, 29)), 615)
KEEP_INN = Room(13, 10, (6,), "#655047", "#626169", "#423d41", "#aa8963",
                ((24, 76, 53, 32), (91, 32, 45, 20), (148, 14, 51, 9)), 643)
CALDERS = Room(11, 9, (5,), "#72543c", "#505541", "#37342a", "#ad895b",
               ((55, 43, 57, 26), (130, 25, 49, 25)), 712)
CHANDLER = Room(11, 9, (5,), "#6b5341", "#505662", "#373845", "#ad916b",
                ((50, 48, 55, 27), (131, 33, 62, 26)), 733)
CHAPTER = Room(13, 11, (6,), "#615346", "#575d57", "#36382e", "#b49767",
               ((102, 26, 67, 24), (168, 62, 49, 28), (46, 16, 35, 19)), 816)
WARDEN = Room(14, 12, (6, 7), "#655750", "#596066", "#333a42", "#b09872",
              ((105, 27, 73, 28), (39, 56, 37, 20), (181, 55, 41, 24)), 903)
MANOR = Room(15, 11, (7,), "#4b434e", "#55505b", "#302b3a", "#86727e",
             ((49, 46, 49, 14), (113, 89, 89, 11), (186, 30, 53, 12)), 967)


def tone(color, lift=0, warmth=0):
    """Light a pigment while retaining the hue in its deepest shadows."""
    red, green, blue = ImageColor.getrgb(color) if isinstance(color, str) else color
    return tuple(max(0, min(255, c)) for c in (
        red + lift + warmth, green + lift + warmth // 3, blue + lift - warmth // 3,
    ))


def board_floor(room, brush, palette, rng):
    width, height = room.size
    for y in range(18, height - 7, 6):
        x = 6
        length = rng.randint(11, 43)
        while x < width - 5:
            right = min(width - 5, x + length)
            board_tone = rng.choice((-8, -4, 0, 4, 8))
            grain_x = x + rng.randrange(2, max(3, right - x - 1))
            grain_y = 2 + rng.randrange(3)
            for py in range(y, min(y + 6, height)):
                for px in range(x, right):
                    shade = 5 * round(sum(
                        max(0, (1 - hypot(px - lx, (py - ly) * 1.15) / radius) * value)
                        for lx, ly, radius, value in palette.light
                    ) / 5)
                    wall = max(0, 20 - min(px - 6, width - 6 - px, 2 * (py - 17))) // 2
                    bevel = -11 if py == y else 7 if py == y + 1 else 0
                    joint = -10 if px == x else 2 if px == x + 1 else 0
                    grain = 5 if py == y + grain_y and grain_x <= px <= grain_x + 11 else 0
                    room.putpixel((px, py), tone(palette.floor, board_tone + shade - wall + bevel + joint + grain, shade // 4))
            if right - x > 20 and rng.randrange(3) == 0:
                mark = rng.randint(x + 3, right - 5)
                brush.line([(mark, y + 3), (mark + 3, y + 3), (mark + 5, y + 4)], fill=tone(palette.floor, -5))
            if right - x > 12 and rng.randrange(7) == 0:
                brush.point((x + 2, y + 3), fill=tone(palette.floor, -21))
                brush.point((right - 3, y + 3), fill=tone(palette.floor, -18))
            x = right
            length = rng.randrange(20, 48)


def timber_walls(brush, palette, masonry=False):
    width, height = palette.width * TILE, palette.height * TILE
    wall, beam, edge = palette.wall, palette.beam, palette.edge
    brush.rectangle((4, 2, width - 5, 23), fill=wall)
    brush.rectangle((0, 0, width, 3), fill=tone(beam, -11))
    brush.line((3, 3, width - 4, 3), fill=tone(edge, -34))
    rng = Random(palette.seed + 1)
    for y in (4, 9, 15, 21):
        x = 4
        while x < width - 4:
            end = min(width - 4, x + rng.randint(13, 25))
            pigment = tone(wall, rng.choice((-5, 0, 5)))
            brush.rectangle((x, y, end - 1, y + 5), fill=pigment)
            brush.line((x, y, end - 2, y), fill=tone(pigment, 9))
            brush.line((x, y + 5, end - 1, y + 5), fill=tone(pigment, -13))
            if masonry and rng.randrange(2):
                brush.line((x + 2, y + 2, x + 5, y + 2), fill=tone(pigment, 13))
            x = end
    brush.rectangle((3, 18, width - 4, 22), fill=beam)
    brush.line((4, 18, width - 5, 18), fill=tone(edge, -13))
    brush.line((4, 20, width - 5, 20), fill=tone(beam, 12))
    for x in range(7, width - 7, 27):
        brush.rectangle((x, 3, x + 3, 22), fill=beam)
        brush.line((x, 5, x, 17), fill=tone(edge, -22))
        brush.point((x + 1, 20), fill=tone(edge, 3))
    for x in (0, width - 8):
        brush.rectangle((x, 4, x + 7, height - 12), fill=tone(beam, -6))
        brush.line((x + 4, 11, x + 4, height - 19), fill=tone(beam, 21))
        brush.line((x + 7, 18, x + 7, height - 17), fill=tone(beam, 8))
        for y in range(31, height - 20, 27):
            brush.rectangle((x, y, x + 7, y + 4), fill=tone(beam, 10))
            brush.line((x + 1, y, x + 6, y), fill=tone(edge, -10))
            brush.point((x + 3, y + 2), fill=tone(beam, -9))
    brush.rectangle((0, height - 12, width - 1, height - 1), fill=tone(beam, -7))
    brush.line((0, height - 13, width - 1, height - 13), fill=tone(edge, -4))
    brush.line((1, height - 9, width - 2, height - 9), fill=tone(beam, 17))


def threshold(brush, palette, color, stone=False):
    height = palette.height * TILE
    left = palette.doors[0] * TILE
    right = (palette.doors[-1] + 1) * TILE - 1
    shadow = tone(color, -28)
    for y in range(height - 16, height):
        brush.line((left, y, right, y), fill=tone(color, 16 - 2 * (y - (height - 16))))
    for y in (height - 15, height - 10, height - 5):
        brush.line((left, y, right, y), fill=shadow)
        brush.line((left + 1, y - 1, right - 1, y - 1), fill=tone(color, 21))
    if stone:
        brush.line(((left + right) // 2, height - 15, (left + right) // 2, height - 1), fill=shadow)
    brush.rectangle((left - 3, height - 15, left - 1, height - 3), fill=palette.beam)
    brush.rectangle((right + 1, height - 15, right + 3, height - 3), fill=palette.beam)
    brush.line((left - 3, height - 15, left - 1, height - 15), fill=palette.edge)
    brush.line((right + 1, height - 15, right + 3, height - 15), fill=palette.edge)


def plank_apron(brush, box, pigment):
    """Flush, bevelled stone apron to ground a hearth or entrance."""
    x0, y0, x1, y1 = box
    brush.polygon(((x0, y0 + 4), (x0 + 5, y0), (x1 - 4, y0),
                  (x1, y0 + 5), (x1, y1), (x0, y1)), fill=tone(pigment, -20))
    brush.polygon(((x0 + 2, y0 + 5), (x0 + 6, y0 + 2), (x1 - 5, y0 + 2),
                  (x1 - 2, y0 + 5), (x1 - 2, y1 - 2), (x0 + 2, y1 - 2)), fill=pigment)
    for row, y in enumerate(range(y0 + 6, y1 - 1, 6)):
        brush.line((x0 + 3, y, x1 - 3, y), fill=tone(pigment, -13))
        brush.line((x0 + 3, y + 1, x1 - 3, y + 1), fill=tone(pigment, 8))
        for x in range(x0 + 8 + row % 2 * 4, x1 - 2, 11):
            brush.line((x, y + 1, x - 1, min(y + 5, y1 - 2)), fill=tone(pigment, -12))


def wool(brush, box, cloth, trim, *, worn=False, center=False):
    x0, y0, x1, y1 = box
    brush.rectangle((x0 + 1, y0 + 2, x1 + 1, y1 + 2), fill=tone(cloth, -27))
    brush.rectangle(box, fill=cloth)
    for y in range(y0 + 1, y1, 2):
        brush.line((x0 + y % 3, y, x1 - y % 2, y), fill=tone(cloth, 4))
    brush.rectangle((x0 + 2, y0 + 2, x1 - 2, y1 - 2), outline=tone(trim, -19))
    brush.rectangle((x0 + 4, y0 + 4, x1 - 4, y1 - 4), outline=tone(trim, 8))
    for x in range(x0 + 2, x1 - 1, 3):
        brush.line((x, y0 - 2, x, y0 + 1), fill=tone(trim, 0))
        brush.line((x, y1 - 1, x, y1 + 2), fill=tone(trim, -12))
    for y in range(y0 + 8, y1 - 5, 5):
        for x in (x0 + 6, x1 - 6):
            brush.line((x - 1, y + 1, x + 1, y - 1), fill=tone(trim, -16))
    if center:
        middle = (x0 + x1) // 2
        for y in range(y0 + 12, y1 - 8, 16):
            brush.line((middle, y - 5, middle, y + 4), fill=tone(trim, -11))
            brush.line([(middle - 4, y - 2), (middle, y + 2), (middle + 4, y - 2)], fill=tone(trim, -7))
            brush.point((middle, y - 4), fill=tone(trim, 15))
    if worn:
        for x, y in ((x0 + 2, y1 - 4), (x1 - 7, y0 + 6), (x1 - 3, y1 - 11)):
            brush.line((x, y, x + 3, y + 2), fill=tone(cloth, -19))
            brush.line((x, y + 1, x + 2, y + 3), fill=tone(trim, -26))


def banner(brush, x, y, cloth, pole):
    brush.line((x - 3, y, x + 16, y), fill=pole, width=2)
    brush.point((x - 3, y - 1), fill=tone(pole, 27))
    brush.point((x + 16, y - 1), fill=tone(pole, 27))
    brush.polygon(((x - 1, y + 1), (x + 14, y + 1), (x + 14, y + 19),
                  (x + 6, y + 24), (x - 1, y + 19)), fill=tone(cloth, -12))
    brush.polygon(((x, y + 2), (x + 12, y + 2), (x + 12, y + 18),
                  (x + 6, y + 22), (x, y + 18)), fill=cloth)
    for i in (0, 12):
        brush.line((x + i, y + 3, x + i, y + 17), fill=tone(pole, 3))
    brush.line((x + 6, y + 6, x + 6, y + 17), fill=tone(pole, 26))
    brush.line([(x + 3, y + 8), (x + 6, y + 12), (x + 9, y + 8)], fill=pole)
    brush.line([(x + 3, y + 12), (x + 6, y + 15), (x + 9, y + 12)], fill=pole)


def window(brush, x, y, width, height, day=True, arched=False):
    arch = 5 if arched else 2
    corners = [(x, y + height), (x, y + arch), (x + 4, y), (x + width - 4, y),
               (x + width, y + arch), (x + width, y + height)]
    frame = "#604333" if day else "#302a3e"
    trim = "#b79163" if day else "#686675"
    glass = "#aeb7a0" if day else "#536981"
    brush.polygon(corners, fill=frame, outline=trim)
    brush.polygon(((x + 2, y + height - 2), (x + 2, y + arch + 1), (x + 5, y + 2),
                  (x + width - 5, y + 2), (x + width - 2, y + arch + 1),
                  (x + width - 2, y + height - 2)), fill=glass)
    brush.polygon(((x + 2, y + height - 2), (x + 4, y + height - 7), (x + 7, y + height - 4),
                  (x + width - 6, y + height - 6), (x + width - 2, y + height - 3),
                  (x + width - 2, y + height - 2)), fill=tone(glass, -23))
    brush.line((x + width // 2, y + 2, x + width // 2, y + height - 1), fill=frame)
    brush.line((x + 2, y + height // 2, x + width - 2, y + height // 2), fill=frame)
    brush.line((x - 2, y + height, x + width + 2, y + height), fill=trim)
    brush.line((x - 1, y + height + 1, x + width + 1, y + height + 1), fill=frame)


def lamp(brush, x, y):
    brush.line((x, y - 4, x, y), fill="#42302c")
    brush.polygon(((x - 4, y + 1), (x, y - 2), (x + 4, y + 1),
                  (x + 3, y + 9), (x - 3, y + 9)), fill="#55392a", outline="#603f2a")
    brush.rectangle((x - 2, y + 2, x + 2, y + 7), fill="#dab76d")
    brush.line((x - 2, y + 6, x + 2, y + 6), fill="#ec9949")
    brush.line((x, y + 2, x, y + 7), fill="#9a5d37")
    brush.point((x + 1, y + 4), fill="#ffeab0")
    brush.line((x - 3, y + 9, x + 3, y + 9), fill="#b2844f")


def wall_shelf(brush, x, y, width, pigment, items):
    brush.rectangle((x, y - 9, x + width, y + 2), fill=tone(pigment, -30))
    brush.line((x + 1, y - 8, x + width - 1, y - 8), fill=tone(pigment, 14))
    for i, color in enumerate(items):
        px = x + 3 + i * 6
        if px + 3 >= x + width:
            break
        h = 3 + i % 4
        brush.rectangle((px, y - h, px + 3, y), fill=color)
        brush.line((px + 1, y - h - 1, px + 2, y - h - 1), fill="#cab382")
        brush.point((px, y - h + 1), fill=tone(color, 26))
        brush.point((px + 2, y - 1), fill=tone(color, -20))
    brush.line((x - 1, y + 1, x + width + 1, y + 1), fill=pigment)
    brush.line((x - 1, y + 2, x + width + 1, y + 2), fill=tone(pigment, -24))


def wall_chart(brush, box):
    x0, y0, x1, y1 = box
    brush.rectangle(box, fill="#634838")
    brush.polygon(((x0 + 1, y0 + 2), (x1 - 1, y0 + 1), (x1 - 2, y1 - 1), (x0 + 2, y1)),
                  fill="#bc9b72")
    brush.line([(x0 + 3, y1 - 3), (x0 + 8, y0 + 5), (x1 - 5, y0 + 4), (x1 - 7, y1 - 4)],
               fill="#827856")
    brush.line([(x0 + 2, y0 + 3), (x0 + 9, y1 - 2), (x1 - 4, y1 - 2)], fill="#907054")
    brush.point((x1 - 5, y0 + 3), fill="#e1bb82")


def interior(palette, stone=False):
    room = Image.new("RGB", (palette.width * TILE, palette.height * TILE), "#251f26")
    brush = ImageDraw.Draw(room)
    board_floor(room, brush, palette, Random(palette.seed))
    timber_walls(brush, palette, masonry=stone)
    threshold(brush, palette, "#817169" if stone else "#8d684a", stone=stone)
    return room, brush


def quiet_lantern():
    room, brush = interior(QUIET)
    window(brush, 50, 4, 20, 14)
    window(brush, 153, 4, 24, 14)
    lamp(brush, 28, 10)
    lamp(brush, 123, 9)
    wall_shelf(brush, 79, 15, 33, "#9d7152", ("#937050", "#868b75", "#986842", "#b39f68", "#91644e"))
    plank_apron(brush, (10, 66, 42, 82), "#655447")
    wool(brush, (66, 68, 117, 107), "#684141", "#bc905e", center=True)
    wool(brush, (134, 24, 166, 99), "#4e5b4f", "#a29168")
    return room


def thornkeep_inn():
    room, brush = interior(KEEP_INN, stone=True)
    wall_chart(brush, (44, 5, 65, 18))
    window(brush, 130, 4, 22, 14, day=False)
    lamp(brush, 84, 8)
    lamp(brush, 172, 9)
    plank_apron(brush, (10, 65, 43, 83), "#60616a")
    wool(brush, (68, 40, 117, 116), "#474753", "#a18164", center=True)
    wool(brush, (133, 28, 165, 62), "#6f4e46", "#ab875c")
    return room


def calders():
    room, brush = interior(CALDERS)
    wall_shelf(brush, 30, 15, 52, "#9a714f",
               ("#837553", "#975847", "#6c8972", "#a79262", "#8d594c", "#a8a76e", "#a36c51", "#607771"))
    wall_shelf(brush, 102, 15, 39, "#846148",
               ("#809b7c", "#98734a", "#9b8c61", "#a36350", "#a88e6b", "#7e997e"))
    lamp(brush, 92, 8)
    lamp(brush, 153, 8)
    wool(brush, (37, 48, 86, 82), "#54604a", "#a49061", center=True)
    plank_apron(brush, (122, 104, 147, 115), "#6e604a")
    for x in (15, 22, 154, 160):
        y = 20 if x < 40 else 27
        brush.line((x, y, x - 1, y + 5), fill="#547056")
        brush.point((x - 2, y + 3), fill="#9c8e57")
        brush.point((x + 1, y + 2), fill="#96925e")
    return room


def thornkeep_chandler():
    room, brush = interior(CHANDLER, stone=True)
    window(brush, 20, 5, 18, 13, day=False)
    for x in (62, 93, 124):
        wall_shelf(brush, x, 16, 22, "#8e6d52", ("#b6a082", "#998c6c", "#d0ad76"))
    lamp(brush, 52, 9)
    lamp(brush, 154, 7)
    wool(brush, (39, 52, 86, 87), "#64605a", "#ad8e68")
    wool(brush, (120, 29, 151, 61), "#675343", "#b28e5c", worn=True)
    return room


def reliquary_chapter():
    room, brush = interior(CHAPTER, stone=True)
    window(brush, 27, 3, 22, 15, arched=True)
    window(brush, 156, 3, 22, 15, arched=True)
    banner(brush, 90, 4, "#40564c", "#bd9d63")
    banner(brush, 114, 4, "#40564c", "#bd9d63")
    lamp(brush, 74, 10)
    lamp(brush, 139, 10)
    wall_chart(brush, (133, 8, 151, 19))
    wool(brush, (82, 44, 125, 145), "#4a514c", "#a58a62", center=True)
    plank_apron(brush, (87, 34, 116, 53), "#626359")
    plank_apron(brush, (151, 50, 177, 68), "#686155")
    return room


def warden_hall():
    room, brush = interior(WARDEN, stone=True)
    window(brush, 92, 2, 24, 17, arched=True)
    window(brush, 47, 4, 18, 15, arched=True)
    window(brush, 158, 4, 18, 15, arched=True)
    banner(brush, 75, 5, "#55464f", "#c69d6c")
    banner(brush, 135, 5, "#55464f", "#c69d6c")
    lamp(brush, 42, 10)
    lamp(brush, 183, 10)
    # The ceremonial stone square is the exact existing c-tile area.
    plank_apron(brush, (80, 46, 143, 95), "#716c65")
    brush.polygon([(111, 52), (130, 70), (111, 91), (91, 70)], outline="#998977")
    brush.polygon([(111, 59), (122, 70), (111, 83), (101, 70)], outline="#5a524e")
    brush.line((111, 60, 111, 80), fill="#8c7c6d")
    brush.line([(106, 68), (111, 74), (116, 68)], fill="#8c7c6d")
    wool(brush, (95, 98, 128, 172), "#64484d", "#ac8d66", center=True)
    return room


def footed_pier(brush, tx, top):
    x = tx * TILE
    brush.rectangle((x + 1, top, x + 14, top + 26), fill="#35303b")
    brush.polygon(((x + 1, top + 1), (x + 11, top + 1), (x + 14, top + 5),
                  (x + 14, top + 23), (x + 2, top + 23)), fill="#575260")
    brush.line((x + 2, top + 5, x + 2, top + 22), fill="#827584")
    brush.line((x + 13, top + 6, x + 13, top + 22), fill="#3e3848")
    for py in (top + 5, top + 13, top + 22):
        brush.line((x + 2, py, x + 12, py), fill="#46404f")
        brush.point((x + 4, py - 1), fill="#746b7b")
    brush.rectangle((x, top + 24, x + 15, top + 27), fill="#393542")
    brush.line((x, top + 24, x + 15, top + 24), fill="#776e7e")


def manor():
    room, brush = interior(MANOR, stone=True)
    # Leaded windows cast the only cool light. Broad planes keep the living silhouettes clear.
    lighting = Image.new("RGBA", room.size)
    light = ImageDraw.Draw(lighting)
    light.polygon(((33, 20), (47, 20), (107, 107), (86, 111)), fill=(138, 172, 211, 34))
    light.polygon(((183, 20), (195, 20), (225, 88), (207, 92)), fill=(154, 177, 210, 31))
    for x, y in ((47, 43), (63, 66), (77, 87), (194, 47), (206, 71)):
        light.polygon(((x, y), (x + 16, y - 2), (x + 19, y + 1), (x + 2, y + 3)), fill=(94, 106, 135, 26))
    room.paste(lighting, mask=lighting.getchannel("A"))
    for x in (27, 81, 145, 179):
        window(brush, x, 3, 19, 17, day=False, arched=True)
    banner(brush, 13, 4, "#4e384d", "#827371")
    banner(brush, 204, 4, "#4e384d", "#827371")
    # These three stone piers stand only on the registered wall cells.
    footed_pier(brush, 4, 33)
    footed_pier(brush, 10, 33)
    footed_pier(brush, 6, 66)
    wool(brush, (95, 111, 144, 157), "#523d54", "#8f786f", center=True, worn=True)
    plank_apron(brush, (109, 156, 130, 175), "#746576")
    plank_apron(brush, (108, 73, 131, 99), "#514b5a")
    dust = Random(MANOR.seed + 11)
    for x, y, radius in ((43, 137, 14), (177, 53, 12), (56, 66, 10), (84, 143, 9), (207, 115, 16)):
        for _ in range(17):
            px, py = x + dust.randint(-radius, radius), y + dust.randint(-5, 5)
            brush.point((px, py), fill=dust.choice(("#6f6572", "#584d5d", "#7d717c")))
    return room


def cottage_details():
    """Retain the canonical cottage painting and place a few thin domestic accents."""
    layer = Image.new("RGBA", (176, 144))
    brush = ImageDraw.Draw(layer)
    # The original central window casts two soft, pixel-stepped panes across the oak.
    brush.polygon(((77, 20), (98, 20), (129, 69), (102, 71)), fill=(236, 192, 122, 19))
    brush.polygon(((80, 21), (96, 21), (122, 65), (104, 67)), fill=(237, 201, 140, 22))
    brush.line(((87, 22), (114, 66)), fill=(237, 201, 140, 9), width=2)
    for x, y in ((92, 38), (106, 59)):
        brush.line((x - 4, y, x + 9, y - 1), fill=(237, 201, 140, 9))
    # Two peg rails hold herbs by the sill and a single copper ladle by the fire.
    brush.line((10, 9, 22, 9), fill="#573a28", width=2)
    for x, color in ((13, "#879268"), (17, "#798054"), (20, "#a18e57")):
        brush.line((x, 9, x, 16), fill="#57452f")
        brush.line(((x - 1, 12), (x, 14), (x + 1, 12)), fill=color)
        brush.point((x, 15), fill=tone(color, -13))
    brush.point((11, 8), fill="#ba8a58")
    brush.line((6, 72, 14, 72), fill="#523426", width=2)
    brush.line((10, 72, 10, 80), fill="#9a6b49")
    brush.ellipse((9, 79, 11, 82), fill="#b9835f")
    brush.point((9, 80), fill="#d29c6e")
    wall_chart(brush, (116, 5, 132, 15))
    for x in (123, 150):
        brush.point((x + 1, 37), fill="#a67c55")
    return layer


def manor_runner_wear():
    """Pick out loose wool and cool the runner beneath Ashvale's windows."""
    layer = Image.new("RGBA", (112, 16))
    brush = ImageDraw.Draw(layer)
    brush.rounded_rectangle((1, 1, 110, 14), radius=2, fill=(92, 73, 104, 117))
    for x, y in ((8, 3), (19, 11), (38, 3), (76, 12), (87, 4), (100, 11)):
        brush.line(((x, y), (x + 3, y), (x + 4, y + 1)), fill=(145, 123, 136, 142))
        brush.line((x + 4, y + 2, x + 6, y + 2), fill=(56, 43, 65, 159))
    return layer


def fixture(width, height):
    art = Image.new("RGBA", (width, height))
    return art, ImageDraw.Draw(art)


def cabinet_counter(style):
    art, brush = fixture(30, 22)
    frame, face, top, trim = {
        "inn": ("#4c3027", "#70462f", "#a16942", "#c38a55"),
        "shop": ("#483c29", "#625136", "#997047", "#be9159"),
        "wax": ("#463942", "#685449", "#8a694f", "#b79569"),
    }[style]
    brush.ellipse((1, 17, 28, 21), fill=(31, 23, 25, 125))
    brush.polygon([(2, 8), (21, 8), (27, 11), (27, 16), (24, 19), (4, 19), (2, 17)],
                  fill=frame, outline="#372b24")
    brush.rectangle((4, 11, 22, 17), fill=face)
    for x in (5, 12, 19):
        brush.rectangle((x, 12, x + 3, 16), outline=tone(face, 16))
        brush.point((x + 1, 14), fill=trim)
    brush.polygon([(1, 6), (23, 5), (28, 9), (25, 12), (4, 12), (1, 10)], fill=top, outline=frame)
    brush.line((2, 6, 23, 6), fill=trim)
    brush.line((4, 10, 25, 10), fill=tone(top, 14))
    brush.line((7, 8, 15, 8), fill=tone(top, -17))
    brush.ellipse((19, 5, 23, 8), fill=tone(frame, -9))
    if style == "wax":
        brush.line((20, 3, 20, 6), fill="#d7bb89")
        brush.line((22, 1, 22, 6), fill="#e4cfa5")
        brush.point((22, 0), fill="#c2a680")
        brush.line((24, 4, 24, 7), fill="#ba9f78")
    elif style == "shop":
        for x, color in ((19, "#8c553f"), (22, "#6f8070")):
            brush.rectangle((x, 2, x + 2, 6), fill=color)
            brush.point((x + 1, 1), fill="#cfab76")
    else:
        brush.rectangle((19, 2, 23, 6), fill="#a58e71")
        brush.point((21, 2), fill="#e2c797")
        brush.arc((21, 3, 25, 6), 260, 80, fill="#a58e71")
    return art


def bed(slate=False):
    art, brush = fixture(24, 26)
    blanket, edge, rail = ("#556270", "#a19480", "#6d5144") if slate else ("#5a7563", "#ac9b77", "#76513b")
    brush.ellipse((0, 21, 23, 25), fill=(35, 28, 29, 120))
    brush.polygon([(2, 5), (18, 4), (22, 8), (22, 20), (19, 24), (2, 23)],
                  fill="#48332d", outline="#332925")
    brush.polygon([(3, 2), (17, 2), (21, 5), (21, 12), (3, 12)], fill=rail)
    brush.line((4, 2, 16, 2), fill=tone(rail, 27))
    brush.rectangle((4, 6, 19, 20), fill="#ceb997")
    brush.rectangle((5, 7, 17, 11), fill="#dac7a5")
    brush.line((6, 8, 16, 8), fill="#f0dcb8")
    brush.polygon([(4, 12), (17, 11), (21, 13), (20, 21), (4, 21)], fill=blanket)
    brush.line((5, 12, 18, 12), fill=tone(blanket, 27))
    brush.line((6, 15, 19, 15), fill=tone(blanket, 13))
    for x in range(5, 20, 3):
        brush.line((x, 19, x + 1, 20), fill=edge)
    brush.line((3, 22, 20, 22), fill=rail)
    for x in (2, 20):
        brush.rectangle((x, 19, x + 1, 23), fill=rail)
        brush.point((x, 19), fill=tone(rail, 27))
    return art


def stock_jar():
    art, brush = fixture(15, 15)
    brush.ellipse((1, 11, 14, 14), fill=(37, 27, 24, 133))
    brush.arc((9, 3, 14, 9), 235, 120, fill="#a36844", width=2)
    brush.polygon([(4, 2), (9, 2), (10, 4), (12, 7), (11, 11), (9, 13), (4, 13),
                   (2, 11), (1, 8), (2, 5)], fill="#a36844", outline="#543931")
    brush.line([(3, 6), (3, 9), (5, 11), (8, 12)], fill="#bc8154")
    brush.line((10, 7, 10, 10), fill="#7c4e38")
    brush.ellipse((3, 1, 10, 4), fill="#774b39", outline="#c38d60")
    brush.line((5, 3, 8, 3), fill="#49332c")
    brush.point((4, 7), fill="#d29968")
    return art


def firebox(cold=False):
    art, brush = fixture(24, 28)
    stone = "#68616d" if cold else "#776458"
    brush.ellipse((2, 23, 23, 27), fill=(25, 23, 29, 145))
    brush.rectangle((5, 2, 20, 24), fill=tone(stone, -16), outline="#2c292e")
    for y in (4, 9, 14, 19):
        for x in range(6 - y % 2, 19, 5):
            brush.rectangle((x, y, min(19, x + 4), y + 3), fill=tone(stone, (x * y % 18) - 6))
            brush.point((x + 1, y), fill=tone(stone, 22))
    brush.polygon([(7, 22), (7, 15), (10, 12), (16, 12), (19, 15), (19, 22)], fill="#2b2429")
    brush.line([(7, 21), (7, 15), (10, 12), (16, 12), (19, 15), (19, 21)],
               fill=tone(stone, 18))
    brush.rectangle((2, 8, 22, 10), fill=tone(stone, 12), outline=tone(stone, -17))
    brush.line((3, 8, 21, 8), fill=tone(stone, 31))
    brush.rectangle((3, 23, 22, 25), fill=stone)
    brush.line((4, 23, 21, 23), fill=tone(stone, 21))
    if cold:
        brush.ellipse((9, 20, 17, 22), fill="#6f6574")
        brush.line((11, 21, 16, 21), fill="#a1939b")
        brush.point((12, 20), fill="#bca5a5")
    else:
        brush.polygon([(9, 21), (9, 18), (11, 16), (12, 18), (14, 14), (15, 17), (17, 19),
                       (17, 21)], fill="#bd633b")
        brush.polygon([(11, 21), (11, 18), (13, 19), (14, 17), (16, 20), (15, 21)], fill="#f6bd66")
        brush.point((14, 20), fill="#ffe3a0")
    return art


def warden_seat():
    art, brush = fixture(27, 34)
    dark, wood, bronze = "#302b2b", "#60483b", "#b49464"
    brush.ellipse((0, 28, 26, 33), fill=(29, 24, 28, 147))
    brush.polygon([(3, 28), (3, 16), (4, 7), (9, 4), (13, 1), (17, 4), (23, 7),
                   (24, 16), (24, 28), (22, 32), (5, 32)], fill=wood, outline=dark)
    brush.line([(4, 20), (5, 7), (13, 2), (22, 7), (23, 19)], fill=bronze)
    brush.polygon([(8, 20), (8, 8), (13, 5), (19, 8), (19, 20)], fill="#443a3d")
    brush.line((13, 7, 13, 18), fill="#92795b")
    brush.line([(10, 10), (13, 13), (16, 10)], fill=bronze)
    brush.line([(10, 13), (13, 16), (16, 13)], fill=bronze)
    brush.polygon([(6, 19), (20, 19), (23, 25), (20, 28), (6, 28), (4, 24)], fill="#5c3e46", outline=dark)
    brush.line((7, 20, 19, 20), fill="#976472")
    brush.line((6, 26, 21, 26), fill="#77565b")
    for x in (3, 21):
        brush.rectangle((x, 18, x + 3, 29), fill=wood)
        brush.line((x, 19, x + 2, 19), fill=bronze)
        brush.point((x + 1, 23), fill=tone(bronze, 22))
    brush.line((6, 30, 21, 30), fill="#8d6c51")
    return art


def manor_mirror():
    art, brush = fixture(23, 33)
    brush.ellipse((1, 28, 21, 32), fill=(31, 26, 35, 150))
    brush.rectangle((9, 22, 13, 30), fill="#5a4b48")
    brush.polygon([(4, 30), (10, 28), (13, 28), (18, 30), (18, 31), (4, 31)], fill="#89736a")
    brush.ellipse((2, 1, 20, 25), fill="#473a41", outline="#352e37")
    brush.ellipse((3, 2, 19, 24), fill="#a38166", outline="#bc9c7f")
    brush.ellipse((5, 4, 17, 22), fill="#596b77", outline="#5f5056")
    brush.polygon([(10, 5), (15, 8), (16, 11), (8, 17), (5, 15)], fill="#778998")
    brush.line((7, 16, 15, 9), fill="#9da8b0")
    brush.line((9, 20, 14, 16), fill="#697b88")
    brush.point((4, 5), fill="#c9a98e")
    brush.point((16, 22), fill="#c4a88d")
    brush.point((11, 0), fill="#a48b76")
    return art


def sealed_door():
    art, brush = fixture(20, 27)
    stone,wood = "#70616f", "#4d414c"
    brush.polygon([(1, 25), (1, 11), (4, 5), (9, 1), (15, 4), (18, 10), (18, 25)],
                  fill=stone, outline="#352c3a")
    brush.polygon([(3, 24), (3, 11), (6, 6), (9, 4), (14, 6), (16, 11), (16, 24)],
                  fill=wood, outline="#312a34")
    for x in (6, 10, 14):
        brush.line((x, 8, x, 23), fill=tone(wood, 14))
    brush.line((4, 13, 15, 13), fill="#71636d")
    brush.line((4, 14, 15, 14), fill="#38323d")
    brush.line((4, 20, 15, 20), fill="#71636d")
    brush.line((4, 21, 15, 21), fill="#38323d")
    brush.rectangle((8, 15, 12, 19), fill="#8b776c", outline="#382c35")
    brush.point((10, 17), fill="#453540")
    brush.line((2, 25, 17, 25), fill="#827382")
    return art


def manor_sill():
    art, brush = fixture(19, 14)
    brush.polygon([(2, 3), (16, 3), (18, 7), (17, 11), (1, 11), (0, 7)],
                  fill="#615564", outline="#382f3e")
    brush.line((2, 4, 16, 4), fill="#a091a0")
    brush.rectangle((3, 5, 15, 8), fill="#362f3e")
    for x in range(4, 16, 2):
        brush.line((x, 5, x, 8), fill="#837281")
    brush.line((2, 10, 16, 10), fill="#796978")
    return art


RECIPES = {
    "rowan-details": cottage_details,
    "quiet-lantern": quiet_lantern,
    "calders": calders,
    "chapter": reliquary_chapter,
    "keep-inn": thornkeep_inn,
    "chandler": thornkeep_chandler,
    "warden-hall": warden_hall,
    "ashvale-manor": manor,
    "ashvale-runner-wear": manor_runner_wear,
    "inn-counter": lambda: cabinet_counter("inn"),
    "shop-counter": lambda: cabinet_counter("shop"),
    "wax-counter": lambda: cabinet_counter("wax"),
    "bed-moss": bed,
    "bed-slate": lambda: bed(slate=True),
    "calders-jar": stock_jar,
    "firebox": firebox,
    "ash-grate": lambda: firebox(cold=True),
    "warden-seat": warden_seat,
    "ashvale-mirror": manor_mirror,
    "ashvale-sealed-door": sealed_door,
    "ashvale-sill": manor_sill,
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="compare recipes with checked-in PNGs")
    args = parser.parse_args()
    stale = []
    for name, recipe in RECIPES.items():
        path = OUT / f"world-interior-{name}.png"
        image = recipe()
        if args.check:
            generated = BytesIO()
            image.save(generated, format="PNG", optimize=True)
            if not path.exists() or path.read_bytes() != generated.getvalue():
                stale.append(path.name)
        else:
            image.save(path, optimize=True)
    if stale:
        parser.exit(1, f"Interior artwork differs: {', '.join(stale)}\n")


if __name__ == "__main__":
    main()
