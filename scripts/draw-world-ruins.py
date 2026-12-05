"""Paint six Reliquary route scenes and their original landmark sprites.

The recipe reads only game map geometry. It uses no source image, texture,
reference pixel, or runtime randomness.
"""

from argparse import ArgumentParser
from dataclasses import dataclass
from io import BytesIO
import json
from math import hypot, sin
from pathlib import Path
from random import Random
import subprocess

from PIL import Image, ImageDraw


ROOT = Path(__file__).resolve().parents[1]
TILE = 32
MAP_IDS = (
    "ashenbarrow", "westroad", "hollowmere_underway",
    "westroad_heart", "cairn_vault", "elderhall_cellar",
)


@dataclass(frozen=True)
class Palette:
    floor: tuple
    wall: tuple
    accent: tuple


def colors(values):
    return tuple("#" + value for value in values.split())


PALETTES = {
    "ashenbarrow": Palette(colors("303640 3a404a 464a52 515259 5b5a5c 666364 74706d"),
                           colors("171c28 222832 303541 3b404b 4d515a 62656b"),
                           colors("663d30 8b543b b37748 d29255 eeaf68")),
    "hollowmere_underway": Palette(colors("283541 32404a 3b4b55 44535c 4c5c64 5b6970 69787e"),
                                   colors("141f2a 1b2b38 253642 304350 3f5260 586e76"),
                                   colors("4a4740 6a5e47 958062 b2996f d3b988")),
    "westroad_heart": Palette(colors("313849 3a4456 455267 526074 5f6e80 6e7d88 818c96"),
                              colors("191f31 22293d 303b51 3e4b63 52617b 6a7b91"),
                              colors("475575 586b91 718aa6 8eb2c6 c1d7dd")),
    "cairn_vault": Palette(colors("342d37 403743 4c3f48 59474e 665056 735c59 85675d"),
                           colors("201a29 2b2434 39303f 483948 5c4854 765e60"),
                           colors("61464a 91634e b18463 d09c73 f0be86")),
    "elderhall_cellar": Palette(colors("332421 46312a 54392f 614238 6c493b 7b5342 8e624a"),
                                colors("211d25 2c252c 3b3034 4a3b3c 62504a 806655"),
                                colors("563a2b 6c4933 986844 bc8855 dbad75")),
    "westroad": Palette(colors("273e34 314b3a 3c5940 486545 53724b 627f4e 738c53"),
                        colors("253c38 304b3e 3c5a43 516b49 66804d 83925b"),
                        colors("4a5246 666957 7d7c60 969275 b0a482")),
}


def geometry():
    """Read the ordinary registry so the painted bound can follow the real map."""
    command = [
        "node", "--input-type=module", "-e",
        """
        import { MAPS } from "./src/game/maps/registry.ts";
        import { encounterAt } from "./src/game/world/encounters.ts";
        const maps = Object.fromEntries(JSON.parse(process.argv[1]).map(id => {
          const map = MAPS[id];
          const encounters = map.ground.map((row, y) => Array.from(row, (_, x) => {
            const encounter = encounterAt(map, x, y);
            return Boolean(encounter?.rate && encounter.encounters.length);
          }));
          return [id, { ground: map.ground, encounters }];
        }));
        console.log(JSON.stringify(maps));
        """,
        json.dumps(MAP_IDS),
    ]
    return json.loads(subprocess.check_output(command, text=True, cwd=ROOT))


def tile_point(x, y):
    return round(x * TILE), round(y * TILE)


def dapple(x, y):
    return (sin(x * .041 + y * .036) + sin(y * .064 - x * .028)
            + .55 * sin(x * .112 + y * .047) + .32 * sin(y * .151 - x * .096))


def tint(palette, level):
    return palette[max(0, min(len(palette) - 1, round(level)))]


def shape(pen, points, x, y, pigments, width=1):
    outline, face, light = pigments
    absolute = [(x + dx, y + dy) for dx, dy in points]
    pen.polygon(absolute, fill=face, outline=outline, width=width)
    pen.line(absolute[:3], fill=light, width=width)


def line_wear(pen, x, y, width, pigment, rng, amount=5):
    for _ in range(amount):
        px = x + rng.randrange(max(1, width))
        py = y + rng.randrange(-2, 3)
        pen.line((px, py, px + rng.randrange(1, 5), py), fill=pigment)


def slab(pen, x, y, width, depth, palette, rng, rise=0):
    """A chipped planar flagstone, or a rock face rising from its footprint."""
    w, h = width, depth
    inset = rng.randrange(2, 5)
    points = [(0, inset), (inset, 0), (w - 4, 0), (w - 1, 3),
              (w, h - 3), (w - 3, h), (3, h), (-1, h - 3)]
    if rise:
        foot = [(x + dx, y + dy + rise) for dx, dy in points[3:]]
        shoulder = [(x + dx, y + dy) for dx, dy in points[3:]]
        pen.polygon([*shoulder, *reversed(foot)], fill=palette[1], outline=palette[0])
        pen.polygon([(x + w - 4, y + h), (x + w, y + h - 4),
                     (x + w, y + h - 4 + rise), (x + w - 4, y + h + rise)], fill=palette[0])
        if rise >= 5:
            pen.line((x + 4, y + h + 2, x + w // 2, y + h + 2), fill=palette[2])
            pen.line((x + w // 2, y + h + 2, x + w // 2, y + h + rise - 1), fill=palette[0])
    shape(pen, points, x, y, (palette[0], palette[2], palette[3]))
    if w >= 7:
        pen.line((x + 2, y + h - 2, x + w - 3, y + h - 2), fill=palette[1])
        line_wear(pen, x + 2, y + h // 2, w - 6, palette[3], rng, amount=max(1, w // 13))


def clump(pen, x, y, palette, rng, size=7):
    """Hand-drawn tuft silhouette with a grouped, lit edge."""
    shadow, body, mid, light = palette
    pen.ellipse((x - size, y - 3, x + size, y + 3), fill=shadow)
    for span in (-1, 0, 1):
        side = x + span * size + rng.randrange(-1, 2)
        tip = y - rng.randrange(max(3, size - 3), size + 4)
        pen.polygon([(x - 2, y + 1), (side, tip), (side + 2, tip + 2), (x + 3, y)], fill=body)
        pen.line((x, y - 1, side + 1, tip + 1), fill=mid)
        pen.point((side + 1, tip + 1), fill=light)


def ledge_distance(ground, x, y, material):
    """Approximate the distance toward a real boundary from nearby tile edges."""
    col, row = x // TILE, y // TILE
    bound = ground[row][col] in material
    distance = TILE
    for cy in range(max(0, row - 1), min(len(ground), row + 2)):
        for cx in range(max(0, col - 1), min(len(ground[cy]), col + 2)):
            if (ground[cy][cx] in material) == bound:
                continue
            dx = max(cx * TILE - x, x - (cx * TILE + TILE - 1), 0)
            dy = max(cy * TILE - y, y - (cy * TILE + TILE - 1), 0)
            distance = min(distance, hypot(dx, dy))
    return distance


def organic_mask(ground, material):
    """Jitter the edge a few pixels while keeping tile centers unambiguous."""
    image = Image.new("L", tile_point(len(ground[0]), len(ground)))
    pixels = image.load()
    for row, line in enumerate(ground):
        for col, symbol in enumerate(line):
            blocked = symbol in material
            edges = tuple(
                0 <= cx < len(line) and 0 <= cy < len(ground) and
                ((ground[cy][cx] in material) != blocked)
                for cx, cy in ((col - 1, row), (col + 1, row), (col, row - 1), (col, row + 1))
            )
            x0, y0 = tile_point(col, row)
            for dy in range(TILE):
                for dx in range(TILE):
                    x, y = x0 + dx, y0 + dy
                    near = min((dist for dist, edge in zip((dx, TILE - 1 - dx, dy, TILE - 1 - dy), edges)
                                if edge), default=TILE)
                    if near > 4:
                        pixels[x, y] = 255 if blocked else 0
                        continue
                    upset = dapple(x, y) * 1.8
                    pixels[x, y] = 255 if (near + .5 if blocked else -near - .5) > upset else 0
    return image


def floor_base(map_id, geometry, rng):
    ground = geometry["ground"]
    canvas = Image.new("RGB", tile_point(len(ground[0]), len(ground)))
    pixels = canvas.load()
    palette = [tuple(bytes.fromhex(hex_color[1:])) for hex_color in PALETTES[map_id].floor]
    lights = {
        # x/y, horizontal/vertical radius, and pigment shift at full light.
        "ashenbarrow": ((9.45, 15.5, 3.8, 5.7, (26, 18, 10)),
                        (12.3, 6.8, 2.7, 3.5, (22, 9, 2))),
        "westroad": ((7.6, 4.7, 5.1, 2.9, (19, 25, 5)),
                     (14.4, 6.4, 3.8, 3.2, (13, 17, 3))),
        "hollowmere_underway": ((9.9, 4.9, 4.4, 3.2, (4, 13, 15)),
                                (4.5, 5.7, 2.8, 2.6, (16, 10, 5))),
        "westroad_heart": ((6.5, 4.3, 5.1, 5.6, (8, 18, 29)),),
        "cairn_vault": ((7.6, 4.0, 5.3, 6.2, (43, 20, 6)),),
        "elderhall_cellar": ((2.3, 1.5, 4.7, 4.2, (41, 19, 5)),
                            (11.6, 1.6, 4.3, 4.9, (34, 15, 4))),
    }
    lights = [(x * TILE, y * TILE, rx * TILE, ry * TILE, shift)
              for x, y, rx, ry, shift in lights[map_id]]
    for y in range(canvas.height):
        for x in range(canvas.width):
            tx, ty = x // TILE, y // TILE
            symbol = ground[ty][tx]
            shade = 2.9 + .27 * dapple(x, y) + .13 * dapple(x * 2, y * 2)
            shade += .34 if geometry["encounters"][ty][tx] else 0
            if map_id == "ashenbarrow":
                shade += .85 * max(0, 1 - hypot((x - 305) * .63, (y - 488) * .62) / 60)
            if map_id == "cairn_vault":
                shade += 1.4 * max(0, 1 - hypot((x - 236) * .63, y - 128) / 90)
            if map_id == "westroad_heart":
                shade += .7 * max(0, 1 - hypot(x - 205, (y - 131) * .7) / 125)
            if map_id == "westroad":
                shade -= .55 if (x < 90 and y < 133) or (x > 410 and y < 175) else 0
            if symbol == "c":
                shade += .48
            channels = list(tint(palette, shade + (rng.random() - .5) * .3))
            for lx, ly, rx, ry, pigment in lights:
                dist = hypot((x - lx) / rx, (y - ly) / ry)
                if dist < 1:
                    light = round((1 - dist) * 7) / 7
                    channels = [channel + round(shift * light) for channel, shift in zip(channels, pigment)]
            pixels[x, y] = tuple(channels)
    return canvas


def rock_face(pen, x, y, w, h, rise, palette, rng):
    """A fractured stone ledge with a west edge and a southeast face."""
    points = [(x - 2, y + h - 5), (x + 2, y + 4), (x + w // 4, y),
              (x + w // 2, y + rng.randrange(-3, 3)), (x + w - 6, y + 2),
              (x + w, y + h // 2), (x + w - 4, y + h - 4),
              (x + w * 2 // 3, y + h), (x + w // 3, y + h + 1),
              (x + 1, y + h - 2)]
    lower = [(px - (i % 3), py + rise + rng.randrange(-2, 3)) for i, (px, py) in enumerate(points[5:])]
    pen.polygon([*points[5:], *reversed(lower)], fill=palette[1], outline=palette[0])
    for i in range(len(lower) - 1):
        pen.polygon([points[i + 5], points[i + 6], lower[i + 1], lower[i]],
                    fill=palette[1 + (i + 1) % 3], outline=palette[1])
    pen.polygon(points, fill=palette[3], outline=palette[1])
    pen.line(points[:6], fill=palette[4])
    pen.line(points[5:], fill=palette[2], width=2)
    pen.line((x + 2, y + 4, x + w // 4, y + 1, x + w // 2 - 2, y + 2), fill=palette[5])
    pen.line([(x + w // 3, y + 3), (x + w // 3 + 2, y + 6),
              (x + w // 2 + 2, y + h - 3)], fill=palette[2])
    line_wear(pen, x + 4, y + h // 2, w - 8, palette[4], rng, w // 8)
    for i in range(1, len(lower) - 1):
        px, py = lower[i]
        pen.line((px - 2, py - 2, px + 1, py - 3), fill=palette[2])


def rock_wall(canvas, ground, palette, rng, worked=False):
    wall_mask = organic_mask(ground, "#")
    layer = Image.new("RGB", canvas.size, palette[0])
    pen = ImageDraw.Draw(layer)
    stride = 19 if worked else 29
    width = 38 if worked else 35
    for course, y in enumerate(range(-22, canvas.height + 5, stride)):
        x = -30 + (course % 2) * 13
        while x < canvas.width:
            w = rng.randrange(width - 12, width + 19)
            h = rng.randrange(12, 15) if worked else rng.randrange(13, 20)
            ay = y + rng.randrange(4 if worked else 11)
            shadow = palette[1]
            pen.polygon([(x - 2, ay + 5), (x + w + 2, ay), (x + w + 6, ay + stride + 2),
                         (x - 3, ay + stride + 6)], fill=shadow)
            if worked:
                slab(pen, x, ay, w, h, (palette[0], palette[2], palette[3], palette[4]),
                     rng, rise=stride - h + 4)
            else:
                rock_face(pen, x, ay, w, h, stride - h + 9, palette, rng)
            x += w + rng.randrange(0, 4)
    canvas.paste(layer, (0, 0), wall_mask)
    pen = ImageDraw.Draw(canvas)
    mask = wall_mask.load()
    for y in range(2, canvas.height - 5):
        for x in range(2, canvas.width - 2):
            if mask[x, y]:
                if not mask[x, y - 1]:
                    pen.point((x, y), fill=palette[5])
                elif not mask[x, y + 1]:
                    pen.point((x, y), fill=palette[0])
            elif mask[x, y - 1] or mask[x, y - 2]:
                pen.point((x, y), fill=palette[1])
    return wall_mask


def water(canvas, ground, rng):
    """Layer deep water, irregular shallows, banks and broken reflections."""
    water_mask = organic_mask(ground, "w")
    layer = Image.new("RGB", canvas.size)
    px = layer.load()
    mask = water_mask.load()
    pigments = [(29, 52, 64), (33, 66, 77), (42, 83, 89),
                (54, 104, 105), (71, 119, 114), (92, 140, 129)]
    for y in range(layer.height):
        for x in range(layer.width):
            if mask[x, y]:
                distance = ledge_distance(ground, x, y, "w")
                pale = 4.9 - (distance + dapple(x * 1.8, y) * 1.15) * .24
                px[x, y] = tint(pigments, max(pale, 1.0 + dapple(x, y) * .55))
    pen = ImageDraw.Draw(layer)
    for y, row in enumerate(ground):
        for x, symbol in enumerate(row):
            if symbol != "w":
                continue
            ox, oy = tile_point(x, y)
            for _ in range(rng.randrange(2, 5)):
                px, py = ox + rng.randrange(3, 23), oy + rng.randrange(2, 31)
                pen.line((px, py, px + rng.randrange(3, 11), py), fill="#57848b")
                pen.point((px + 1, py), fill="#71999a")
    canvas.paste(layer, (0, 0), water_mask)


def floor_chips(canvas, info, palette, rng, westroad=False):
    ground, encounters = info["ground"], info["encounters"]
    pen = ImageDraw.Draw(canvas)
    for y, row in enumerate(ground):
        for x, symbol in enumerate(row):
            if symbol in "#w":
                continue
            ox, oy = tile_point(x, y)
            is_border = any(0 <= cy < len(ground) and 0 <= cx < len(row) and ground[cy][cx] == "#"
                            for cx, cy in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)))
            count = (5 if is_border else 2) + (3 if encounters[y][x] else 0)
            for _ in range(rng.randrange(count)):
                px, py = ox + rng.randrange(4, 28), oy + rng.randrange(4, 28)
                if westroad:
                    clump(pen, px, py, (palette.floor[1], *palette.floor[3:5], palette.floor[6]), rng,
                          size=rng.randrange(4, 8))
                else:
                    sz = rng.randrange(2, 6 if is_border else 4)
                    shape(pen, [(0, 1), (2, 0), (sz + 1, 1), (sz, 3), (1, 3)],
                          px, py, (palette.floor[1], palette.floor[3], palette.floor[4]))
            if encounters[y][x] and not westroad:
                # Rubble or dusty chaff signals the cave's actual habitat cells.
                px, py = ox + rng.randrange(7, 22), oy + rng.randrange(10, 22)
                slab(pen, px, py, rng.randrange(5, 9), rng.randrange(3, 6),
                     (palette.floor[1], palette.floor[2], palette.floor[3], palette.floor[4]), rng)


def floor_paving(canvas, ground, palette, rng, material, cell=(29, 23)):
    """Grout lives beneath the chipped edge, with staggered irregular joints."""
    mask = organic_mask(ground, material)
    layer = Image.new("RGB", canvas.size, palette[0])
    pen = ImageDraw.Draw(layer)
    width, height = cell
    for course, y in enumerate(range(-height, canvas.height + height, height)):
        x = -width + (course % 2) * (width // 2)
        while x < canvas.width:
            w = rng.randrange(width - 6, width + 6)
            k = rng.choice((0, 0, 1))
            slab(pen, x, y + rng.randrange(-2, 2), w - 1, height - rng.randrange(1, 4),
                 palette[k:k + 4], rng)
            x += w
    canvas.paste(layer, (0, 0), mask)


def mineral(pen, x, y, palette, rng, size=13):
    for offset in range(-2, 3):
        px = x + offset * rng.randrange(3, 7)
        h = size - abs(offset) * 3 + rng.randrange(-3, 4)
        py = y + rng.randrange(-2, 4)
        spread = rng.randrange(3, 7)
        shape(pen, [(-spread, -1), (-spread // 2 - 1, -h), (2, -h - 2),
                    (spread, -h + 3), (spread, 0), (2, 3)],
              px, py, (palette[0], palette[2], palette[3]))
        pen.polygon([(px + 2, py - h - 2), (px + spread, py - h + 3),
                     (px + spread, py), (px + 1, py + 3)], fill=palette[1])
        pen.line((px, py - h + 1, px + 2, py - 5), fill=palette[4])


def engraving(pen, x, y, pigment, kind, scale=1):
    """The old road plaques use three marks: key, boot, and hearth."""
    motifs = {
        "keeper": [(0, 7), (0, 2), (3, 0), (6, 1), (6, 4), (3, 6),
                   (1, 5), (1, 9), (4, 9), (4, 7)],
        "traveler": [(2, 0), (5, 1), (4, 4), (6, 6), (6, 8), (2, 9),
                     (-1, 7), (-1, 5), (1, 4), (2, 0)],
        "stayer": [(-1, 4), (2, 0), (7, 0), (9, 4), (9, 8), (-1, 8),
                   (-1, 4), (9, 4), (5, 4), (5, 8)],
    }
    pen.line([(x + dx * scale, y + dy * scale) for dx, dy in motifs[kind]], fill=pigment, width=scale)


def draw_ashenbarrow(canvas, info, rng):
    palette = PALETTES["ashenbarrow"]
    wall_mask = rock_wall(canvas, info["ground"], palette.wall, rng)
    cliffs = canvas.copy()
    pen = ImageDraw.Draw(cliffs)
    # Each rock island has a different profile. Tall faces stay on the
    # existing blocked mass. Their talus dissolves into the surrounding path.
    for x, y, wide, high in ((3.12, 5.05, 57, 37), (3.4, 6.35, 47, 25),
                             (11.12, 5.05, 56, 31), (11.11, 6.2, 63, 26),
                             (9.02, 11.05, 68, 26), (11.16, 11.24, 55, 24)):
        px, py = tile_point(x, y)
        rock_face(pen, px, py, wide, high, rng.randrange(11, 21), palette.wall, rng)
        gouge = py + high + 6
        pen.line([(px + 2, gouge), (px + wide // 2, gouge - 2),
                  (px + wide - 8, gouge - 6)], fill=palette.accent[1], width=2)
        pen.line([(px + 3, gouge - 2), (px + wide // 2, gouge - 4)],
                 fill=palette.accent[2])
    canvas.paste(cliffs, (0, 0), wall_mask)
    pen = ImageDraw.Draw(canvas)
    # Mineral sediments are part of the wall's strata, lighter at the tips
    # and quieter than the existing props in front of them.
    deposits = colors("4b3d41 605052 766058 90715f b18a68")
    for x, y, size in ((3.4, 6.5, 19), (4.4, 7.7, 17), (11.4, 5.5, 19), (12.0, 6.6, 22),
                       (11.4, 7.4, 11), (11.8, 11.9, 14), (7.1, .7, 10), (10.5, .75, 8)):
        px, py = tile_point(x, y)
        mineral(pen, px, py, deposits, rng, size=round(size * .72))
    # Old stoneworker cuts and a broken rail mark the relic pocket.
    for x, y, w in ((1.1, 1.6, 23), (2.0, 2.5, 26), (3.0, 2.45, 24),
                    (3.65, 1.8, 16), (4.3, 1.45, 23), (2.3, 1.3, 12)):
        px, py = tile_point(x, y)
        slab(pen, px, py, w, 9, (palette.wall[1], palette.floor[1], palette.floor[3], palette.floor[5]), rng)
    for x, y, count in ((2.94, 7.75, 8), (11.71, 8.07, 12), (9.55, 13.35, 11),
                        (12.20, 13.16, 13), (3.30, 14.91, 6), (8.21, 2.72, 12)):
        px, py = tile_point(x, y)
        for _ in range(count):
            ox, oy = px + rng.randrange(-27, 27), py + rng.randrange(-9, 9)
            if info["ground"][oy // TILE][ox // TILE] == "#":
                continue
            slab(pen, ox, oy, rng.randrange(6, 15), rng.randrange(3, 8),
                 (palette.wall[1], palette.floor[2], palette.floor[4], palette.floor[5]), rng)
    # Actual south and north connections carry worn thresholds. No light is
    # placed in the other wall pockets, which remain enclosed.
    for x, y, w in ((8, 15.13, 29), (8.5, 15.58, 26), (9.5, 15.25, 29),
                    (10, 15.67, 27), (9, .98, 31), (9, 1.35, 31)):
        px, py = tile_point(x, y)
        slab(pen, px, py, w, 11, (palette.floor[1], palette.floor[3], palette.floor[4], palette.floor[6]), rng)


def draw_westroad(canvas, info, rng):
    palette = PALETTES["westroad"]
    ground = info["ground"]
    floor_paving(canvas, ground, palette.accent, rng, "p", (27, 16))
    water(canvas, ground, rng)
    pen = ImageDraw.Draw(canvas)
    for x, y, size in ((3.2, 4.55, 6), (5.2, 4.8, 8), (8.3, 5.95, 7), (10.4, 5.98, 7),
                       (14.2, 3.95, 5), (14.2, 5.92, 7), (15.9, 4.97, 6), (17.5, 5.29, 6)):
        ox, oy = tile_point(x, y)
        clump(pen, ox, oy, palette.wall[1:5], rng, size)
    # Westroad's only ford is the road tile crossing the stream.
    x, y = tile_point(12, 5)
    for i in (3, 12, 21):
        slab(pen, x, y + i, 31, 8, palette.accent[:4], rng)
    for x, y in ((12.03, 4.78), (12.72, 4.79), (12.02, 6.05), (12.75, 6.1)):
        cx, cy = tile_point(x, y)
        slab(pen, cx, cy, 8, 5, palette.accent[:4], rng)
    # Old cobbles led to the gates before their approaches grassed over.
    for x, y, w in ((14.70, 6.34, 21), (14.27, 6.72, 20), (14.48, 7.1, 16),
                    (16.07, 4.82, 15), (16.7, 4.65, 14), (17.05, 4.93, 17)):
        cx, cy = tile_point(x, y)
        slab(pen, cx, cy, w, 9, palette.accent[:4], rng)
    for x, y, width in ((10.1, 4.58, 28), (10.78, 4.76, 33), (11.52, 4.91, 17),
                        (10.05, 6.02, 26), (10.8, 5.95, 24), (11.3, 6.04, 16)):
        cx, cy = tile_point(x, y)
        slab(pen, cx, cy, width, rng.randrange(6, 11), palette.accent[:4], rng)
    # Broad fern and violets along the old ash-oak and wayhouse shoulders.
    for cx, cy, count in ((3.6, 3.0, 18), (11.5, 4.0, 14), (14.2, 4.35, 10),
                          (16.1, 8.36, 14), (5.1, 7.8, 13), (1.4, 8.9, 13),
                          (8.1, 6.79, 12), (8.6, 7.26, 19), (15.6, 1.75, 14),
                          (5.2, 2.98, 9), (8.5, 2.61, 14), (11.1, 1.05, 14)):
        ox, oy = tile_point(cx, cy)
        for _ in range(count):
            x, y = ox + rng.randrange(-23, 24), oy + rng.randrange(-15, 16)
            col, row = x // TILE, y // TILE
            if not (0 <= row < len(ground) and 0 <= col < len(ground[row]) and ground[row][col] in ".,"):
                continue
            clump(pen, x, y, ("#334e3c", "#527048", "#708b55", "#9ba465"), rng, rng.randrange(4, 11))
            if rng.random() < .22:
                pen.line((x - 2, y - 6, x + 2, y - 6), fill="#af9c81")
                pen.point((x, y - 7), fill="#d2b1a2")
    for x, y, width in ((11.74, 3.31, 9), (12.91, 3.7, 11), (12.91, 2.32, 9),
                        (11.71, 4.30, 12), (12.88, 6.75, 9), (11.52, 6.87, 10)):
        px, py = tile_point(x, y)
        slab(pen, px, py, width, 5, palette.accent[:4], rng)


def draw_gallery(canvas, info, rng):
    palette = PALETTES["hollowmere_underway"]
    floor_paving(canvas, info["ground"], palette.floor[1:6], rng, "s", (30, 18))
    rock_wall(canvas, info["ground"], palette.wall, rng, worked=True)
    water(canvas, info["ground"], rng)
    pen = ImageDraw.Draw(canvas)
    # The old road mark uses three paired strikes. Lead the eye to existing
    # interaction squares rather than adding apparent switches to empty tiles.
    strikes = [((4.5, 5.58), "keeper"), ((10.5, 5.57), "traveler"), ((7.5, 2.65), "stayer")]
    for (x, y), motif in strikes:
        px, py = tile_point(x, y)
        pen.ellipse((px - 22, py - 9, px + 22, py + 12), fill=palette.floor[1])
        pen.arc((px - 21, py - 8, px + 21, py + 10), 15, 171, fill=palette.accent[1], width=2)
        engraving(pen, px - 3, py + 2, palette.accent[2], motif)
    for y, width in ((7.9, 34), (6.7, 30), (5.52, 28)):
        cx, cy = tile_point(7.5, y)
        for shift in (-1, 1):
            x = cx + shift * width
            pen.line((x - 6, cy, x + 6, cy), fill=palette.accent[1], width=2)
            pen.point((x - 4, cy - 1), fill=palette.accent[2])
    for x, y, w in ((5, 8.5, 27), (9, 8.5, 24), (3, 6.3, 24), (11, 3, 24), (10, 4.85, 26)):
        px, py = tile_point(x, y)
        slab(pen, px, py, w, 8, (palette.wall[0], palette.wall[2], palette.floor[3], palette.floor[5]), rng)


def draw_heart(canvas, info, rng):
    palette = PALETTES["westroad_heart"]
    ground = info["ground"]
    floor_paving(canvas, ground, palette.floor[1:6], rng, "s", (32, 20))
    rock_wall(canvas, ground, palette.wall, rng)
    pen = ImageDraw.Draw(canvas)
    # Incised acoustic arcs are flush with the floor and center the real basin.
    cx, cy = tile_point(6.5, 3.8)
    for radius, spans in ((35, ((25, 141), (160, 174))), (63, ((20, 88), (95, 137))),
                          (92, ((25, 79), (84, 132))), (124, ((39, 62), (65, 123), (129, 144)))):
        rise = round(radius * .58)
        box = (cx - radius, cy - rise, cx + radius, cy + rise)
        for start, end in spans:
            pen.arc(box, start, end, fill=palette.floor[1], width=3)
            pen.arc((box[0], box[1] + 1, box[2], box[3] + 1), start, end, fill=palette.accent[2], width=1)
    for x, y, w in ((3.18, 3.1, 26), (8.63, 3.1, 22), (3.05, 4.3, 19), (9.25, 4.28, 24)):
        px, py = tile_point(x, y)
        slab(pen, px, py, w, 12, (palette.wall[0], palette.wall[2], palette.wall[3], palette.wall[5]), rng, 5)
    pen.arc((cx - 18, cy - 10, cx + 18, cy + 10), 2, 173, fill=palette.accent[3], width=2)


def draw_cairn(canvas, info, rng):
    palette = PALETTES["cairn_vault"]
    ground = info["ground"]
    floor_paving(canvas, ground, palette.floor[1:6], rng, "c", (26, 13))
    rock_wall(canvas, ground, palette.wall, rng)
    pen = ImageDraw.Draw(canvas)
    # Segmented fossil impressions are embedded in the rock by the actual
    # hearth. Two facing quarries suggest the scale of the buried cairn.
    for side in (-1, 1):
        for i in range(5):
            x0, y0 = tile_point(7.45 + side * (1.65 + i * .57), .76 + i * .49)
            k = 27 - i * 2
            rib = [(x0, y0), (x0 + side * 10, y0 + 8),
                   (x0 + side * 14, y0 + 18), (x0 + side * 12, y0 + k)]
            pen.line(rib, fill=palette.wall[1], width=8)
            pen.line(rib, fill=palette.accent[1], width=5)
            pen.line([(x - 1, y - 2) for x, y in rib[:-1]], fill=palette.accent[3], width=2)
            for xi, yi in rib[1:]:
                pen.point((xi, yi), fill=palette.accent[4])
    for x, y, w in ((5.1, 3.67, 14), (9.33, 3.72, 18), (6.30, 4.06, 14),
                    (8.01, 4.12, 12), (6.38, 4.47, 14), (8.13, 4.49, 13),
                    (4.6, 5.65, 15), (9.89, 5.2, 21)):
        px, py = tile_point(x, y)
        slab(pen, px, py, w, 7, (palette.wall[1], palette.floor[2], palette.floor[3], palette.accent[2]), rng)
    for x, y in ((5.2, 2.4), (9.83, 2.32), (4.3, 3.1), (10.43, 3.12)):
        px, py = tile_point(x, y)
        mineral(pen, px, py, palette.accent, rng, 10)


def draw_cellar(canvas, info, rng):
    palette = PALETTES["elderhall_cellar"]
    pen = ImageDraw.Draw(canvas)
    # West-to-east grain and offset joints lead through the storage room.
    for course, y in enumerate(range(30, canvas.height, 9)):
        x = 10 + ((course * 29) % 49)
        pen.line((30, y, canvas.width - 30, y), fill=palette.floor[1])
        pen.line((30, y + 1, canvas.width - 30, y + 1), fill=palette.floor[4])
        while x < canvas.width - 26:
            pen.line((x, y, x, y + 8), fill=palette.floor[1])
            line_wear(pen, x + 2, y + 4, 37, palette.floor[3], rng, 3)
            x += rng.randrange(37, 74)
    # Pale husks and damaged boards mark the actual rat habitat. Uneventful
    # comma tiles south of the habitat retain uninterrupted timber.
    for y, row in enumerate(info["encounters"]):
        for x, live in enumerate(row):
            if not live:
                continue
            ox, oy = tile_point(x, y)
            for _ in range(rng.randrange(4, 9)):
                px, py = ox + rng.randrange(2, 29), oy + rng.randrange(2, 29)
                pen.line((px, py, px + rng.randrange(2, 7), py - rng.randrange(1, 4)),
                         fill=rng.choice(palette.accent[2:5]))
            px, py = ox + rng.randrange(4, 22), oy + rng.randrange(4, 20)
            pen.line([(px, py), (px + 5, py + 1), (px + 10, py - 2)], fill=palette.floor[0], width=2)
            pen.line((px + 4, py + 2, px + 7, py + 2), fill=palette.floor[5])
    rock_wall(canvas, info["ground"], palette.wall, rng, worked=True)
    pen = ImageDraw.Draw(canvas)
    for x in (22, 118, 223, 330, canvas.width - 22):
        pen.rectangle((x - 7, 1, x + 7, 33), fill="#241f28")
        pen.rectangle((x - 5, 1, x + 4, 32), fill="#513931")
        pen.line((x - 3, 2, x - 3, 29), fill="#88644a")
        pen.rectangle((x - 6, 27, x + 6, 33), fill="#35282a")
        pen.point((x - 2, 29), fill="#9f8061")
        for y in (2, 15):
            pen.line((x - 1, y, x + 2, y + 8), fill="#664337")
    pen.rectangle((24, 31, canvas.width - 23, 37), fill="#38282b")
    pen.line((24, 32, canvas.width - 23, 32), fill="#80614e")
    for x in (73, 372):
        pen.rectangle((x - 5, 13, x + 5, 27), fill="#28262c", outline="#765746")
        pen.rectangle((x - 3, 15, x + 3, 23), fill="#ba754c")
        pen.line((x - 2, 21, x + 2, 21), fill="#eab072")
        pen.line((x, 16, x, 25), fill="#544038")
    for y in (46, 111, 179, 265, 332):
        for x in (12, canvas.width - 14):
            pen.rectangle((x - 4, y, x + 4, y + 27), fill="#221f29")
            pen.line((x - 2, y + 2, x - 2, y + 25), fill="#664a42")
            pen.line((x - 4, y + 26, x + 4, y + 26), fill="#88634d")


SCENES = {
    "ashenbarrow": draw_ashenbarrow,
    "westroad": draw_westroad,
    "hollowmere_underway": draw_gallery,
    "westroad_heart": draw_heart,
    "cairn_vault": draw_cairn,
    "elderhall_cellar": draw_cellar,
}


def wayhouse():
    image = Image.new("RGBA", (120, 106))
    pen = ImageDraw.Draw(image)
    rng = Random(171)
    # Crooked rain roof, oak framing, shuttered panes and a bell at the eave.
    pen.polygon([(6, 93), (104, 84), (118, 92), (111, 103), (23, 105), (4, 101)],
                fill="#22352980")
    pen.polygon([(18, 54), (101, 54), (108, 84), (99, 96), (13, 99), (10, 90)],
                fill="#342e31", outline="#21282c", width=2)
    pen.polygon([(15, 57), (89, 55), (89, 83), (15, 87)], fill="#8e6849")
    pen.polygon([(91, 56), (102, 59), (106, 86), (91, 91)], fill="#64493b")
    pen.polygon([(13, 88), (90, 84), (106, 81), (106, 90), (96, 95), (13, 97)], fill="#66675e")
    for x in range(14, 94, 12):
        y = 87 - x // 26
        slab(pen, x, y, 11, 4, ("#313738", "#545751", "#777969", "#9c9880"), rng)
    for y in range(58, 88, 5):
        pen.line((16, y, 89, y - 2), fill="#6b4d3e")
        pen.line((16, y + 1, 88, y - 1), fill="#9a7250")
        line_wear(pen, 18, y + 1, 66, "#bd9062", rng, 12)
    for x in (17, 42, 71, 87):
        pen.polygon([(x - 3, 59), (x + 3, 57), (x + 3, 89), (x - 3, 91)], fill="#392d2f")
        pen.line((x - 2, 62, x - 2, 87), fill="#946f4d")
        pen.point((x + 1, 82), fill="#cba16d")
    for x in (30, 58, 79):
        pen.rectangle((x - 8, 65, x + 6, 83), fill="#302b2c", outline="#453431")
        pen.rectangle((x - 6, 66, x + 4, 80), fill="#41534a")
        pen.polygon([(x - 6, 66), (x + 3, 66), (x - 4, 74), (x - 6, 74)], fill="#728a69")
        pen.line((x - 1, 67, x - 1, 82), fill="#634c41")
        pen.line((x - 6, 74, x + 4, 74), fill="#634c41")
        pen.line((x - 9, 82, x + 7, 82), fill="#b08459", width=2)
    # Slate roof: broad uninterrupted silhouette, lighter west-facing lip.
    pen.polygon([(6, 57), (12, 43), (29, 31), (48, 12), (60, 6), (70, 13),
                 (83, 28), (100, 38), (113, 55), (104, 64), (66, 64),
                 (43, 65), (16, 65)], fill="#2a3337", outline="#202930", width=2)
    pen.polygon([(10, 55), (26, 38), (48, 18), (60, 11), (64, 21), (71, 41),
                 (83, 57), (54, 60), (23, 60)], fill="#4d6662")
    pen.polygon([(61, 11), (73, 20), (90, 37), (110, 54), (83, 57),
                 (72, 41), (65, 21)], fill="#3b4f54")
    shingles = ((19, 47, 75), (25, 41, 68), (35, 33, 65), (43, 25, 62), (50, 18, 62),
                (13, 53, 79), (77, 45, 102), (72, 36, 93), (68, 27, 81))
    for start, y, end in shingles:
        pen.line((start, y, end, y - 2), fill="#283a40")
        x = start + rng.randrange(5, 10)
        while x < end - 1:
            pen.line((x, y, x + 3, y - 5), fill="#33464a")
            pen.line((x + 1, y - 2, min(x + 7, end), y - 2), fill=rng.choice(("#6c8171", "#7e9278", "#637a71")))
            x += rng.randrange(7, 12)
    pen.line([(10, 56), (24, 38), (48, 14), (60, 8), (71, 14), (88, 31), (109, 54)],
             fill="#93a37c", width=2)
    pen.line([(11, 58), (27, 61), (59, 59), (85, 58), (111, 55)], fill="#6e5e4b", width=3)
    pen.line([(12, 57), (27, 59), (59, 57), (85, 56), (109, 54)], fill="#9f8c64")
    for x, y in ((22, 48), (30, 44), (16, 55), (47, 32), (58, 50), (19, 51)):
        pen.line((x, y, x + rng.randrange(3, 8), y - 1), fill="#778754", width=2)
        pen.point((x + 1, y - 2), fill="#9e9a5e")
    # Copper rain chain and aged service bell distinguish the wayhouse.
    pen.line((99, 60, 100, 87), fill="#634b3c", width=2)
    for y in range(62, 83, 4):
        pen.point((99, y), fill="#be9962")
    pen.polygon([(94, 65), (98, 65), (100, 71), (101, 74), (92, 74), (94, 71)],
                fill="#a17850", outline="#4e3a36")
    pen.line((94, 73, 99, 73), fill="#d3a06a")
    pen.point((96, 75), fill="#8e6f50")
    pen.line((11, 98, 58, 96), fill="#4a5a4480", width=2)
    return image


def ashvale_gate():
    image = Image.new("RGBA", (48, 73))
    pen = ImageDraw.Draw(image)
    rng = Random(142)
    # A closed iron gate silhouettes against orange lichen. All posts use
    # the footprint of the existing obstruction.
    pen.ellipse((1, 59, 47, 72), fill="#24362d96")
    for x, h in ((2, 44), (34, 40)):
        pen.polygon([(x, 64), (x + 13, 64), (x + 12, 64 - h), (x + 1, 61 - h)],
                    fill="#65645b", outline="#2c3737", width=2)
        for i in range(4):
            slab(pen, x + 1, 58 - i * 10, 11, 8, ("#37413a", "#50574d", "#798068", "#a09a76"), rng)
        slab(pen, x - 1, 61 - h, 15, 8, ("#37413a", "#50574d", "#798068", "#a09a76"), rng, 4)
    for x in range(13, 38, 5):
        top = 20 + round(abs(25 - x) * .69)
        pen.line((x, top, x, 64), fill="#283337", width=3)
        pen.line((x - 1, top + 4, x - 1, 61), fill="#6d735f")
        pen.polygon([(x - 2, top + 3), (x, top - 1), (x + 2, top + 3)], fill="#887f64")
    pen.line((12, 39, 36, 39), fill="#3e4949", width=3)
    pen.line((12, 54, 36, 54), fill="#3e4949", width=2)
    pen.rectangle((22, 40, 28, 47), fill="#635b43", outline="#272f33")
    pen.line((24, 41, 26, 41), fill="#bc9a65")
    for x, y in ((9, 39), (5, 47), (9, 51), (39, 34), (36, 37), (40, 55)):
        pen.line((x, y, x + 3, y + 1), fill="#917248")
        pen.point((x + 1, y - 1), fill="#a89053")
    return image.resize((32, 73), Image.Resampling.NEAREST)


def gallery_marker(kind):
    image = Image.new("RGBA", (38, 50))
    pen = ImageDraw.Draw(image)
    rng = Random(len(kind) + 861)
    stone = ("#1f2c37", "#34464f", "#5e6f73", "#87928a")
    metals = ("#513e34", "#7c664e", "#b1996b", "#e2c58c")
    pen.ellipse((1, 36, 36, 48), fill="#1b2d397d")
    slab(pen, 3, 34, 31, 8, stone, rng, 5)
    pen.polygon([(10, 36), (11, 13), (17, 7), (25, 8), (30, 13), (31, 35),
                 (26, 42), (13, 40)], fill="#3b494f", outline=stone[0], width=2)
    pen.polygon([(11, 13), (17, 7), (25, 8), (27, 13), (25, 32), (12, 36)],
                fill=stone[2], outline=stone[1])
    pen.line([(11, 14), (17, 8), (25, 9), (28, 14)], fill=stone[3], width=2)
    pen.polygon([(13, 14), (25, 14), (25, 31), (13, 33)], fill=stone[1], outline=stone[0])
    engraving(pen, 16, 19, metals[1], kind)
    engraving(pen, 15, 18, metals[3], kind)
    pen.line((14, 32, 22, 31), fill=metals[2])
    pen.point((18, 11), fill=metals[3])
    pen.line((29, 14, 30, 28), fill=stone[0])
    for x, y in ((9, 17), (27, 31), (8, 37)):
        pen.point((x, y), fill=stone[3])
    return image


def quiet_bell():
    image = Image.new("RGBA", (56, 61))
    pen = ImageDraw.Draw(image)
    rng = Random(211)
    pen.ellipse((2, 45, 53, 60), fill="#212b4179")
    for x, top in ((13, 11), (35, 13)):
        pen.polygon([(x, 51), (x + 8, 52), (x + 8, top + 4), (x + 4, top),
                     (x, top + 3)], fill="#6f878a", outline="#24344a", width=2)
        pen.line((x + 2, top + 8, x + 2, 46), fill="#a8b5ae")
        for y in (27, 39):
            pen.line((x + 2, y, x + 6, y), fill="#3b5262")
        slab(pen, x - 3, 45, 13, 7, ("#26334a", "#40566b", "#7d9095", "#a9b6b1"), rng, 4)
    shape(pen, [(0, 7), (10, 0), (33, 0), (39, 6), (37, 13), (4, 12)], 9, 8,
          ("#25354c", "#4f6875", "#98abaa"), width=2)
    pen.rectangle((25, 15, 31, 24), fill="#7d7863", outline="#364657")
    pen.polygon([(16, 38), (21, 34), (22, 26), (25, 22), (31, 22), (37, 28),
                 (38, 35), (43, 40), (41, 44), (17, 44)], fill="#a5a080",
                outline="#303d4b", width=2)
    pen.polygon([(25, 24), (28, 23), (27, 34), (22, 39), (18, 38), (23, 33)], fill="#c5c2a1")
    pen.polygon([(30, 24), (35, 29), (36, 36), (41, 40), (37, 42), (32, 34)], fill="#687675")
    pen.line((17, 40, 41, 42), fill="#c0bba2", width=2)
    pen.rectangle((22, 43, 36, 45), fill="#303f4e")
    pen.line((28, 42, 28, 48), fill="#aab5a0", width=2)
    pen.point((29, 47), fill="#d0ceb0")
    pen.arc((15, 43, 42, 54), 25, 152, fill="#789aa6c0")
    return image


def cairn_hearth():
    image = Image.new("RGBA", (126, 92))
    pen = ImageDraw.Draw(image)
    rng = Random(140)
    dark, plum, ash, sandstone, ivory = colors("29212e 433646 66505a 9b7469 cda087")
    pen.ellipse((1, 68, 125, 89), fill="#251e2b83")
    slab(pen, 7, 68, 109, 13, (dark, plum, ash, sandstone), rng, 7)
    pen.polygon([(15, 73), (13, 55), (19, 36), (31, 20), (55, 13), (76, 13),
                 (96, 25), (107, 39), (113, 55), (111, 71), (93, 75), (30, 76)],
                fill=plum, outline=dark, width=2)
    pen.polygon([(32, 67), (29, 56), (33, 47), (39, 40), (55, 34), (74, 36),
                 (88, 41), (96, 48), (98, 61), (91, 71), (42, 72)], fill="#30242b")
    for x, y, w, h, rise in ((20, 37, 23, 13, 13), (14, 54, 20, 13, 11), (33, 24, 25, 12, 13),
                           (52, 17, 29, 15, 10), (75, 22, 22, 14, 12), (90, 35, 17, 13, 12),
                           (99, 48, 15, 14, 9), (17, 70, 19, 6, 5), (92, 69, 20, 7, 6)):
        slab(pen, x, y, w, h, (dark, plum, ash, sandstone), rng, rise)
    # Pale ribs continue from the surrounding strata into the cairn cap.
    for i in range(5):
        x, y = 37 + i * 13, 21 + abs(2 - i) * 3
        pen.line([(x - 7, y - 9), (x, y - 3), (x + 2, y + 10)], fill="#7e615c", width=5)
        pen.line([(x - 8, y - 10), (x - 1, y - 5), (x + 1, y + 6)], fill=ivory, width=2)
        pen.point((x - 7, y - 11), fill="#dcb494")
    for x, y in ((39, 58), (44, 63), (54, 61), (65, 57), (73, 62), (85, 59)):
        pen.polygon([(x - 8, y + 3), (x - 5, y - 2), (x + 3, y - 4), (x + 7, y + 3),
                     (x + 3, y + 6), (x - 4, y + 6)], fill="#713e39")
        pen.line([(x - 6, y + 3), (x - 2, y + 3), (x + 1, y), (x + 5, y + 1)], fill="#bd6140")
        pen.line((x + 1, y, x + 4, y + 1), fill="#ebac62")
    pen.line([(35, 67), (47, 69), (74, 68), (93, 66)], fill="#b27758", width=2)
    pen.line((42, 69, 80, 68), fill=ivory)
    for x, y in ((39, 47), (77, 47), (61, 45), (85, 53)):
        pen.point((x, y), fill="#b9714e")
    return image


def cellar_coffer():
    image = Image.new("RGBA", (39, 32))
    pen = ImageDraw.Draw(image)
    pen.ellipse((0, 23, 37, 30), fill="#2a252a8b")
    pen.polygon([(3, 10), (9, 4), (25, 3), (34, 8), (36, 22), (29, 28),
                 (8, 26), (3, 23)], fill="#73503c", outline="#2e2729", width=2)
    pen.polygon([(5, 10), (10, 5), (25, 4), (33, 10), (26, 15), (7, 16)], fill="#9e6c4c")
    pen.line((8, 11, 28, 9), fill="#bf8d5d")
    pen.line((8, 15, 27, 14), fill="#573d32", width=2)
    pen.polygon([(27, 15), (34, 10), (35, 22), (29, 26)], fill="#523c36")
    for x in (9, 25):
        pen.line((x, 9, x, 25), fill="#464044", width=2)
        pen.point((x, 21), fill="#ac885d")
    pen.rectangle((15, 14, 20, 20), fill="#bf975f", outline="#4f4134")
    pen.point((17, 17), fill="#322b2b")
    pen.line((11, 24, 24, 24), fill="#9b714c")
    return image


def png(image):
    output = BytesIO()
    image.save(output, format="PNG", optimize=True)
    return output.getvalue()


def paint_ground(map_id, info):
    rng = Random(1972 + MAP_IDS.index(map_id) * 61)
    canvas = floor_base(map_id, info, rng)
    floor_chips(canvas, info, PALETTES[map_id], rng, westroad=map_id == "westroad")
    SCENES[map_id](canvas, info, rng)
    return canvas


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="verify the committed pixel art")
    parser.add_argument("--output", type=Path, help="write a draft outside the runtime pack")
    options = parser.parse_args()
    directory = options.output or ROOT / "public/game/props"
    images = {map_id.replace("_", "-"): paint_ground(map_id, info) for map_id, info in geometry().items()}
    images.update({
        "westroad-wayhouse-canopy": wayhouse(), "ashvale-gate-canopy": ashvale_gate(),
        "gallery-keeper-canopy": gallery_marker("keeper"), "gallery-traveler-canopy": gallery_marker("traveler"),
        "gallery-stayer-canopy": gallery_marker("stayer"), "quiet-bell-canopy": quiet_bell(),
        "cairn-hearth-canopy": cairn_hearth(), "cellar-coffer": cellar_coffer(),
    })
    directory.mkdir(parents=True, exist_ok=True)
    for name, image in images.items():
        target = directory / f"world-ruin-{name}.png"
        expected = png(image)
        if options.check:
            if not target.exists() or target.read_bytes() != expected:
                raise SystemExit(f"{target.name} differs from the original recipe")
        else:
            target.write_bytes(expected)


if __name__ == "__main__":
    main()
