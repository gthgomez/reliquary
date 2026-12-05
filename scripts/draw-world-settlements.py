"""Draw Elderhall and Thornkeep settlement art from blank canvases.

The registry provides road symbols and fixture positions. All drawing geometry
and colours are defined here. Run with Pillow 13 and Node 24, or add --check to
verify the packaged PNGs.
"""

from argparse import ArgumentParser
from io import BytesIO
from json import loads
from math import atan2, cos, hypot, pi, sin
from os import environ
from pathlib import Path
from random import Random
from subprocess import check_output

from PIL import Image, ImageChops, ImageDraw, ImageFilter


ROOT = Path(__file__).resolve().parents[1]
TILE = 16
MAP_IDS = ("elderhall", "thornkeep")
OUT = ROOT / "public/game/props"

ELDER = {
    "grass": ("263b31", "304833", "3b5138", "475d3c", "526542", "5a6d46", "687749"),
    "shade": ("253b33", "314735", "405638", "566540", "6e7d4c", "899353"),
    "dirt": ("79573e", "806144", "8c6849", "94734f", "9d7a53", "a58257"),
    "road": ("7a715d", "827a65", "8c846d", "908873", "979279", "a09a80"),
    "leaf": ("243e33", "344a30", "495b33", "576f3a", "74884c", "93a361"),
    "bloom": ("c6ac79", "d5be83", "bac1a4", "b58c83"),
}
THORN = {
    "grass": ("293b39", "304440", "3c5045", "4c5f4d", "596852", "656e56", "72795c"),
    "shade": ("263b3b", "2f4341", "43544a", "57654f", "727e5e", "859067"),
    "dirt": ("625d51", "6c6757", "776e5a", "817762", "8a806b", "938871"),
    "road": ("6d7470", "777e74", "7e847a", "848978", "8b8f83", "9b9e8a"),
    "leaf": ("283e3a", "374b3e", "435949", "506851", "687b5d", "87976b"),
    "bloom": ("a9b79b", "b69e80", "a8acbc"),
}


def rgb(hexdigits):
    return tuple(bytes.fromhex(hexdigits))


def pigments(palette):
    return {material: tuple(map(rgb, values)) for material, values in palette.items()}


def adjust(color, amount):
    return tuple(max(0, min(255, channel + amount)) for channel in color)


def pick(palette, index):
    return palette[max(0, min(len(palette) - 1, int(index)))]


def registry_maps():
    command = [
        "node", "--input-type=module", "-e", """
        import { MAPS } from './src/game/maps/registry.ts';
        const scene = ({ ground, objects }) => ({ ground, objects });
        console.log(JSON.stringify({
          elderhall: scene(MAPS.elderhall), thornkeep: scene(MAPS.thornkeep),
        }));
        """,
    ]
    return loads(check_output(command, cwd=ROOT, text=True,
                              env={**environ, "VITE_ELDERHALL_CANDIDATE": "1"}))


def tile_mask(rows, chars):
    mask = Image.new("L", (len(rows[0]) * TILE, len(rows) * TILE))
    draw = ImageDraw.Draw(mask)
    for y, row in enumerate(rows):
        for x, symbol in enumerate(row):
            if symbol in chars:
                draw.rectangle((x * TILE, y * TILE, (x + 1) * TILE - 1, (y + 1) * TILE - 1), fill=255)
    return mask


def smooth_edges(mask, rng, reach=2.25):
    """Round tile corners, then give the verge a short uneven shoulder."""
    blur = mask.filter(ImageFilter.GaussianBlur(3))
    pix = blur.load()
    output = Image.new("L", blur.size)
    pixels = output.load()
    width, height = blur.size
    for y in range(height):
        for x in range(width):
            shift_x = round(sin(y / 8 + x / 27) * reach + cos(y / 17))
            shift_y = round(cos(x / 7 + y / 49) * reach + sin(x / 13))
            val = pix[max(0, min(width - 1, x + shift_x)), max(0, min(height - 1, y + shift_y))]
            pixels[x, y] = 255 if val > 127 + rng.randint(-7, 7) else 0
    return output


def foliage_light(x, y, mode):
    """Broad patches of open sunlight and cooler compressed edge shade."""
    if mode == "elderhall":
        trees = [(1, 3, 5, 6), (5, 1, 6, 4), (21, 2, 6, 8),
                 (23, 11, 6, 8), (2, 15, 6, 6), (20, 17, 6, 4), (8.7, 12.3, 3, 2)]
    else:
        trees = [(1.5, 2.5, 6, 7), (21, 2, 8, 7), (0, 15, 7, 8),
                 (21, 15, 7, 8), (18, 6, 5, 4)]
    shade = max(max(0, 1 - hypot((x / TILE - tx) / rx, (y / TILE - ty) / ry))
                for tx, ty, rx, ry in trees)
    ripple = sin(x / 25 - y / 29) * .43 + sin((x + y) / 14) * .27 + cos(x / 9 - y / 13) * .14
    return 4.3 + ripple - 4.8 * shade


def fill_materials(image, shade_value, path, palette, rng, mode):
    px = image.load()
    paths = path.load()
    rim = path.filter(ImageFilter.MaxFilter(7)).load()
    inside = path.filter(ImageFilter.MinFilter(7)).load()
    for y in range(image.height):
        for x in range(image.width):
            light = shade_value[y][x]
            grain = rng.choice((-.32, -.17, 0, .05, .19, .38))
            if paths[x, y]:
                highlight = sin((x + y * .38) / 19) * .5 + cos((y - x * .31) / 26) * .5
                layer = 3.3 + highlight + grain + (light - 4) * .35
                if not inside[x, y]:
                    layer -= .7
                color = pick(palette["dirt"], layer)
                if not inside[x, y]:
                    ground = pick(palette["grass"], light - .15 + grain)
                    weight = .19 + .21 * (1 + sin(x / 4 - y / 7)) / 2
                    color = tuple(round(a * (1 - weight) + b * weight) for a, b in zip(color, ground))
            elif rim[x, y]:
                color = pick(palette["grass"], light - .53 + grain)
            else:
                color = pick(palette["grass"], light + grain)
            px[x, y] = color


def pavers(size, rng, palette, kind):
    """A continuous laid field of individually shaped, staggered stones."""
    width, height = size
    surf = Image.new("RGB", size, adjust(palette[0], -17))
    draw = ImageDraw.Draw(surf)
    y = -8
    row = 0
    while y <= height:
        pitch = rng.randint(5, 9) if kind == "elderhall" else rng.randint(7, 11)
        x = -rng.randint(3, 8) - row % 2 * 5
        while x < width:
            span = rng.randint(8, 15) if kind == "elderhall" else rng.randint(10, 20)
            dx = x + span - 2
            dy = y + pitch - 1
            v = rng.randint(0, 1)
            poly = [(x + 2, y + v), (dx - rng.randint(1, 2), y + 1 - v),
                    (dx, y + 2), (dx - v, dy - 1), (dx - 2, dy),
                    (x + rng.randint(2, 3), dy), (x, dy - 2), (x, y + 2)]
            color = palette[rng.choices(range(6), (6, 20, 30, 26, 15, 3))[0]]
            draw.polygon(poly, fill=color)
            draw.line((poly[-1], poly[0], poly[1]), fill=adjust(color, rng.randint(7, 16)))
            draw.line((poly[4], poly[5]), fill=adjust(color, -11))
            if rng.random() < .32:
                crack_x = x + span * 2 // 3
                draw.line(((crack_x, dy), (crack_x - 1, dy - 2), (crack_x + 1, dy - 3)),
                          fill=adjust(color, -12))
            for spot in range(rng.randint(2, 7)):
                gx, gy = rng.randint(x + 3, dx - 2), rng.randint(y + 2, dy - 1)
                shade = adjust(color, rng.choice((-7, -4, 5, 8)))
                draw.point((gx, gy), fill=shade)
                if spot % 3 == 0:
                    draw.point((gx + 1, gy), fill=shade)
            if rng.random() < .33:
                moss = (74, 84, 58) if kind == "elderhall" else (74, 86, 67)
                mx = x + rng.randint(3, span - 3)
                draw.line(((mx - 1, dy), (mx + 2, dy)), fill=moss)
                draw.point((mx, dy - 1), fill=adjust(moss, 13))
            x += span
        y += pitch
        row += 1
    return surf


def stone_mask(road, scene, mode):
    """Lay flagstone down the middle; reserve the soft shoulders for packed dirt."""
    raw = road.filter(ImageFilter.MinFilter(7 if mode == "elderhall" else 5))
    if mode == "thornkeep":
        raw = ImageChops.multiply(raw, smooth_edges(tile_mask(scene["ground"], "c"), Random(180), reach=2))
    else:
        draw = ImageDraw.Draw(raw)
        well = next(obj for obj in scene["objects"] if obj["id"] == "well")
        wx, wy = int((well["x"] + .5) * TILE), int((well["y"] + .6) * TILE)
        draw.ellipse((wx - 17, wy - 12, wx + 23, wy + 15), fill=255)
    mask = Image.new("L", road.size)
    pixels = mask.load()
    source = raw.load()
    for y in range(mask.height):
        for x in range(mask.width):
            shift_x = round(sin(y / 5) + cos(y / 11))
            shift_y = round(sin(x / 6) + cos(x / 13))
            pixels[x, y] = source[max(0, min(mask.width - 1, x + shift_x)),
                                  max(0, min(mask.height - 1, y + shift_y))]
    return mask


def terrain_grain(draw, shade_value, roads, paving, palette, rng):
    path, stone = roads.load(), paving.load()
    width, height = roads.size
    for _ in range(width * height // 16):
        x, y = rng.randrange(width), rng.randrange(height)
        if stone[x, y]:
            continue
        if path[x, y]:
            color = adjust(pick(palette["dirt"], rng.uniform(2, 4.7)), rng.choice((-10, 7)))
            if x + 1 < width and path[x + 1, y] and rng.random() < .37:
                draw.line((x, y, x + 1, y), fill=color)
            else:
                draw.point((x, y), fill=color)
        else:
            value = shade_value[y][x] + rng.uniform(-1.1, 1.45)
            color = pick(palette["shade"], value + .4)
            draw.point((x, y), fill=color)
            if y > 0 and not path[x, y - 1] and rng.random() < .27:
                draw.point((x, y - 1), fill=adjust(color, 3))


def paint_footings(draw, scene, mode, palette):
    """Small aprons under actual openings, and felt shadows below built mass."""
    for obj in scene["objects"]:
        x, y = obj["x"], obj["y"]
        name = obj["id"]
        if obj.get("autoEnter"):
            wx, wy = x * TILE, (y + obj["h"]) * TILE
            draw.polygon(((wx - 2, wy - 7), (wx + 46, wy - 8), (wx + 50, wy + 3),
                          (wx + 44, wy + 5), (wx + 2, wy + 4)), fill=(27, 31, 26, 83))
            entrance = obj["interactZone"]
            door_x = (x + entrance["x"]) * TILE
            draw.polygon(((door_x + 1, wy - 4), (door_x + 14, wy - 4),
                          (door_x + 16, wy + 2), (door_x + 13, wy + 5),
                          (door_x, wy + 5), (door_x - 1, wy + 3)),
                         fill=(*palette["road"][1], 230))
            highlight = 245 if name == "k_hall" else 190
            draw.line((door_x + 1, wy + 1, door_x + 13, wy + 1),
                      fill=(*palette["road"][5], highlight))
            if name == "k_hall":
                # A worn threshold picks up daylight between the door jambs.
                draw.line((door_x + 2, wy + 2, door_x + 12, wy + 2), fill=(166, 154, 128, 210))
                draw.line((door_x + 3, wy + 3, door_x + 9, wy + 3), fill=(132, 132, 114, 201))
            draw.line((door_x + 1, wy + 4, door_x + 14, wy + 4),
                      fill=(*palette["road"][0], 220))
        elif obj["sprite"] == "tree" and name != "green_tree":
            wx, wy = round((x + 1) * TILE), round((y + 1.88) * TILE)
            for i in range(3):
                draw.ellipse((wx - 15 + i * 2, wy - 8 + i, wx + 21 - i * 3, wy + 5 - i),
                             fill=(26, 44 if mode == "elderhall" else 42, 30, 33 + i * 19))

    if mode == "elderhall":
        # The two actual post bases have stone outwash; leave the lane open.
        for tx in (9, 12):
            x, y = tx * TILE, 7 * TILE
            draw.polygon(((x + 1, y - 9), (x + 14, y - 8), (x + 17, y - 1),
                          (x + 14, y + 1), (x + 3, y + 1), (x, y - 3)),
                         fill=(*palette["road"][0], 130))


def tuft(draw, x, y, leaves, rng, broad=False):
    lean = rng.choice((-1, 1))
    size = rng.randint(3, 5) if broad else rng.randint(2, 4)
    draw.line(((x - 2, y), (x + 3, y)), fill=leaves[1])
    draw.line(((x, y), (x - 1, y - 2), (x - 2, y - size)), fill=leaves[3])
    draw.line(((x + 1, y), (x + lean, y - 2), (x + 2 * lean, y - size)), fill=leaves[4])
    draw.point((x + 2 * lean, y - size), fill=leaves[5])
    if broad:
        draw.polygon(((x, y - 1), (x - 3, y - 3), (x - 4, y - 5),
                      (x - 1, y - 4), (x, y - 2)), fill=leaves[2])
        draw.line(((x - 4, y - 5), (x - 2, y - 4), (x, y - 2)), fill=leaves[4])
        draw.line(((x + 1, y - 1), (x + 4, y - 3), (x + 4, y - 4)), fill=leaves[3])


def trefoil(draw, x, y, leaves, bloom, rng):
    draw.line(((x, y), (x, y - 3), (x + 1, y - 4)), fill=leaves[2])
    draw.line(((x - 2, y - 1), (x - 1, y - 1), (x, y - 2), (x + 1, y - 2)), fill=leaves[4])
    shade = rng.choice(bloom)
    draw.point((x + 1, y - 4), fill=shade)
    if rng.random() < .5:
        draw.point((x + 2, y - 3), fill=adjust(shade, 10))


def paint_gardens(image, roads, palette, scene, rng, mode):
    if mode == "elderhall":
        # Small, low working plots give each verge a different purpose.
        gardens = [(3.3, 6.2, 1.7, .7), (7.7, 7.2, .9, 1.2), (14.4, 8.5, 1.5, .85),
                   (16.1, 11.75, 1.5, .85), (5.2, 16.2, 2.7, .85), (20.1, 7.6, 2.3, 1.0),
                   (20.4, 12.5, 2.0, .75), (3.4, 11.9, 1.4, 1.35), (8.9, 2.3, 1.4, 1.2),
                   (8.4, 12.5, 1.9, 1.05), (20.4, 15.1, 2.2, 1.4)]
    else:
        gardens = [(8.0, 8.0, 1.5, 1.6), (7.25, 4.2, 2, 1.05), (12.9, 4.8, 1.05, .9),
                   (14.5, 11.9, 1.8, 1.15), (18.3, 8.5, 2.1, 1.15),
                   (5.7, 9.75, 2.3, 1.1), (8.3, 13.8, 1.3, 2.1),
                   (12.3, 14.6, 2.25, 1.1), (17.4, 4.2, 1.2, 2)]
    for obj in scene["objects"]:
        if obj["sprite"] == "tree" and obj["id"] != "green_tree":
            gardens.append((obj["x"] + 1.1, obj["y"] + 1.8, 1.5, .86))
    draw = ImageDraw.Draw(image)
    protected = roads.filter(ImageFilter.MaxFilter(7)).load()
    for i, (tx, ty, rx, ry) in enumerate(gardens):
        spots = []
        for _ in range(int(24 + rx * ry * 30)):
            x = round((tx + rng.uniform(-rx, rx)) * TILE)
            y = round((ty + rng.uniform(-ry, ry)) * TILE)
            if not (2 < x < image.width - 4 and 5 < y < image.height - 2) or protected[x, y]:
                continue
            density = ((x / TILE - tx) / rx) ** 2 + ((y / TILE - ty) / ry) ** 2
            if density + .32 * sin(x / 3 + y / 4) > rng.uniform(.54, 1.15):
                continue
            spots.append((y, x, density))
        for y, x, density in sorted(spots):
            if rng.random() < .59:
                dark = pick(palette["shade"], 2.2 + density * 1.65 + rng.uniform(-.4, .2))
                draw.polygon(((x - 2, y), (x - 1, y - 1), (x + 2, y - 1), (x + 1, y + 1)),
                             fill=dark)
            elif rng.random() < .27 and i % 3 != 1:
                trefoil(draw, x, y, palette["leaf"], palette["bloom"], rng)
            else:
                tuft(draw, x, y, palette["leaf"], rng, broad=rng.random() < .4)


def wear_stones(draw, paving, palette, rng, mode):
    """Interrupted capstones follow actual lane contours, angled with the shoulder."""
    px = paving.load()
    width, height = paving.size
    for _ in range(width * height // 24):
        x, y = rng.randrange(3, width - 3), rng.randrange(3, height - 3)
        if not px[x, y]:
            continue
        dx = int(bool(px[x + 1, y])) - int(bool(px[x - 1, y]))
        dy = int(bool(px[x, y + 1])) - int(bool(px[x, y - 1]))
        if not (dx or dy):
            continue
        angle = atan2(dy, dx) + pi / 2
        length = rng.randint(2, 4 if mode == "elderhall" else 5)
        edge = (round(x + cos(angle) * length), round(y + sin(angle) * length))
        draw.line(((x, y), edge), fill=palette["road"][rng.choice((1, 2, 4))])
        draw.point((x + dx, y + dy), fill=palette["road"][4])



def scraped_verge(draw, roads, paving, palette, rng):
    path = roads.load()
    stone = paving.load()
    edge = roads.filter(ImageFilter.MinFilter(5)).load()
    width, height = roads.size
    for _ in range(width * height // 13):
        x, y = rng.randrange(3, width - 3), rng.randrange(3, height - 3)
        if not path[x, y] or stone[x, y] or edge[x, y]:
            continue
        grain = max(0, sin(x / 14 + y / 7) + cos(x / 9 - y / 19))
        if rng.random() < grain * .50:
            color = palette["shade"][rng.choice((2, 3, 4))]
            draw.line((x, y, x + 1, y), fill=color)
        else:
            draw.point((x, y), fill=palette["dirt"][rng.choice((0, 1, 3))])


def paint_basin_apron(draw, scene, palette):
    """Fit a flattened, banded apron to the existing communal well."""
    well = next(obj for obj in scene["objects"] if obj["id"] == "well")
    x = round((well["x"] + .5) * TILE)
    y = round((well["y"] + .92) * TILE)
    colors = palette["road"]
    draw.ellipse((x - 24, y - 16, x + 24, y + 14), fill=(*colors[0], 224))
    draw.ellipse((x - 21, y - 14, x + 21, y + 11), fill=(*colors[3], 215))
    for row, yy in enumerate(range(y - 10, y + 11, 4)):
        left = round(17 * (1 - ((yy - y) / 14) ** 2) ** .5)
        draw.line((x - left, yy, x + left, yy), fill=(*colors[1], 200))
        for xx in range(x - left + 3 + row % 2 * 3, x + left - 2, 7):
            draw.line((xx, yy, xx - 1, yy + 3), fill=(*colors[1], 200))
    for sector in range(16):
        arc = 2 * pi * sector / 16
        end = 2 * pi * (sector + .92) / 16
        inside_start = (round(x + cos(arc) * 18), round(y + sin(arc) * 10))
        outside_start = (round(x + cos(arc) * 23), round(y + sin(arc) * 14))
        outside_end = (round(x + cos(end) * 23), round(y + sin(end) * 14))
        inside_end = (round(x + cos(end) * 18), round(y + sin(end) * 10))
        tint = colors[(4, 3, 5, 4)[sector % 4]]
        draw.polygon([inside_start, outside_start, outside_end, inside_end], fill=(*tint, 239))
        draw.line((outside_start, outside_end), fill=(*colors[1], 239))
        if sector >= 8:
            draw.line((inside_start, inside_end), fill=(*colors[5], 239))


def paint_field_detail(image, roads, palette, rng, mode):
    d = ImageDraw.Draw(image)
    trim = roads.filter(ImageFilter.MaxFilter(9)).load()
    # Patches are deliberately placed near working buildings and solid
    # objects. Open grass folds still leave room for a white-beige silhouette.
    if mode == "elderhall":
        fields = ((8.4, 12.7, 15, 8), (7.5, 6.9, 8, 13), (17.7, 11.9, 14, 7),
                  (12.3, 6.95, 10, 7), (4.3, 13.0, 10, 8), (14.9, 3.3, 10, 6),
                  (19.3, 7.5, 12, 8), (16.5, 14.5, 13, 8), (5.9, 17.1, 14, 7))
    else:
        fields = ((8.5, 8.3, 14, 12), (4.7, 9.2, 19, 9), (7.5, 5.4, 12, 8),
                  (13.65, 7.4, 16, 9), (18.3, 6.2, 15, 8), (13.9, 12.4, 16, 8))
    for i, (tx, ty, rx, ry) in enumerate(fields):
        px, py = round(tx * TILE), round(ty * TILE)
        for h in range(15 + rx):
            x = px + rng.randrange(-rx, rx)
            y = py + rng.randrange(-ry, ry)
            edge = ((x - px) / rx) ** 2 + ((y - py) / ry) ** 2
            if not (5 <= x < image.width - 5 and 5 <= y < image.height - 5) or edge > .9 or trim[x, y]:
                continue
            if h % 6 == 0 and i % 2:
                trefoil(d, x, y, palette["leaf"], palette["bloom"], rng)
            elif h % 3:
                tuft(d, x, y, palette["leaf"], rng, broad=h % 3 == 1)
            else:
                bottom, face, top = palette["road"][0:3]
                d.polygon(((x - 3, y + 1), (x - 3, y - 1), (x - 1, y - 3),
                           (x + 2, y - 3), (x + 3, y), (x + 1, y + 2)),
                          fill=face, outline=bottom)
                d.line(((x - 2, y), (x - 1, y - 2), (x + 1, y - 2)), fill=top)


def ground(scene, mode):
    rng = Random(71023 if mode == "elderhall" else 40859)
    palette = pigments(ELDER if mode == "elderhall" else THORN)
    roads = smooth_edges(tile_mask(scene["ground"], "pc"), rng)
    image = Image.new("RGB", roads.size)
    shade = [[foliage_light(x, y, mode) for x in range(image.width)] for y in range(image.height)]
    fill_materials(image, shade, roads, palette, rng, mode)
    paving = stone_mask(roads, scene, mode)
    image.paste(pavers(image.size, rng, palette["road"], mode), (0, 0), paving)
    draw = ImageDraw.Draw(image, "RGBA")
    terrain_grain(draw, shade, roads, paving, palette, rng)
    wear_stones(draw, paving, palette, rng, mode)
    scraped_verge(draw, roads, paving, palette, rng)
    paint_footings(draw, scene, mode, palette)
    if mode == "elderhall":
        paint_basin_apron(draw, scene, palette)
    paint_gardens(image, roads, palette, scene, rng, mode)
    paint_field_detail(image, roads, palette, rng, mode)
    return image




CROWN_RAMP = (
    "#152f2a", "#1c3b30", "#264632", "#315538", "#3c6440",
    "#4e7546", "#67864b", "#819751", "#9eaa60",
)
OAK_RAMP = (
    "#26382e", "#324632", "#405434", "#4e6338", "#607041",
    "#738249", "#8d9351", "#a7a159", "#b8b56a",
)
KEEP_CROWN = (
    "#1e3030", "#263b34", "#30463b", "#3b5341", "#496447",
    "#5a7250", "#6f8258", "#829067", "#9ba478",
)


def crown_lobe(draw, rng, center, rx, ry, ramp, ink):
    """One ragged, rounded plane, with the lower face in leaf shadow."""
    x, y = center
    points = []
    for i in range(21):
        angle = 2 * pi * i / 21
        ruffle = rng.uniform(.83, 1.15)
        points.append((round(x + cos(angle) * rx * ruffle), round(y + sin(angle) * ry * ruffle)))
    draw.polygon(points, fill=ramp[ink], outline=ramp[max(0, ink - 1)])
    cx, cy = x - rx * .15, y - ry * .14
    cool_edge = [((px * .77 + cx * .23), (py * .73 + cy * .27)) for px, py in points]
    draw.polygon(cool_edge, fill=ramp[min(6, ink + 1)])
    for i in range(int(rx * ry * .23)):
        lx = round(x + rng.uniform(-rx, rx))
        ly = round(y + rng.uniform(-ry, ry))
        radius = ((lx - x) / rx) ** 2 + ((ly - y) / ry) ** 2
        if radius > .74:
            continue
        # Pigment and edge placement follow a single upper-left light.
        lit = -(lx - x) / rx * .42 - (ly - y) / ry * .67
        tone = min(8, max(1, round(ink + 1 + lit * 2.7 + rng.uniform(-1.6, 1.35))))
        dx, dy = rng.choice(((1, -2), (2, -1), (-2, -1), (1, -1)))
        length = rng.choice((1, 1, 2))
        draw.line(((lx, ly), (lx + dx * length, ly + dy)), fill=ramp[tone])
        if rng.random() < .26:
            draw.line(((lx + 1, ly), (lx + dx, ly + dy + 1)), fill=ramp[max(0, tone - 2)])
        if tone >= 6 and i % 4 == 0:
            draw.point((lx + dx * length, ly + dy - 1), fill=ramp[tone])


def canopy_tree(name):
    image = Image.new("RGBA", (112, 124))
    d = ImageDraw.Draw(image)
    rng = Random({"hedge": 148, "oak": 472, "keep": 531}[name])
    ramp = {"hedge": CROWN_RAMP, "oak": OAK_RAMP, "keep": KEEP_CROWN}[name]
    bark = {
        "hedge": ("#22302a", "#353b2e", "#434531", "#504935", "#66583b", "#766746", "#8d7b50", "#9d8b59"),
        "oak": ("#262b26", "#373427", "#4d3b2c", "#654a31", "#78583a", "#8b7043", "#a48653", "#b69b6a"),
        "keep": ("#202b28", "#343e36", "#424c3e", "#4e5745", "#5f654a", "#737557", "#838361", "#969567"),
    }[name]
    d.polygon([(23, 116), (39, 107), (46, 98), (47, 75), (37, 62), (40, 55), (52, 66),
               (53, 47), (65, 41), (64, 67), (80, 54), (88, 55), (73, 74), (66, 89),
               (67, 103), (77, 112), (87, 117), (75, 118), (65, 114), (55, 117),
               (47, 119), (44, 115), (33, 117)], fill=bark[2], outline=bark[0])
    d.polygon([(33, 114), (47, 106), (51, 93), (51, 72), (41, 58), (55, 70), (58, 53),
               (61, 53), (59, 80), (66, 74), (63, 85), (62, 98), (66, 107), (58, 108),
               (52, 114), (48, 115), (50, 110), (44, 112)], fill=bark[4])
    for points, color, weight in [
        ([(27, 116), (39, 111), (48, 103), (53, 94), (54, 80), (53, 72)], bark[5], 2),
        ([(47, 117), (54, 113), (58, 107), (58, 97), (59, 87), (64, 80)], bark[7], 2),
        ([(57, 109), (54, 103), (56, 95), (57, 83), (62, 70)], bark[2], 2),
        ([(81, 115), (74, 111), (67, 105), (65, 100), (65, 90), (68, 80), (78, 66)], bark[5], 1),
        ([(38, 112), (47, 110), (52, 104), (52, 97), (55, 91)], bark[6], 1),
        ([(45, 107), (51, 99), (51, 89), (52, 82), (48, 75)], bark[3], 1),
        ([(68, 116), (61, 113), (60, 109), (63, 105)], bark[1], 2),
    ]:
        d.line(points, fill=color, width=weight)
    for x, y, width in [(39, 111, 6), (47, 109, 4), (58, 109, 5), (67, 111, 5)]:
        d.line((x, y, x + width, y - 2), fill=ramp[4])
        d.line((x + 1, y - 1, x + width - 2, y - 2), fill=ramp[5])
    if name != "oak":
        for x, y, rx, ry in [(42, 106, 7, 3), (59, 107, 7, 3), (64, 110, 8, 3), (29, 114, 6, 2)]:
            crown_lobe(d, rng, (x, y), rx, ry, ramp, 1)
    if name == "hedge":
        lobes = [(18, 46, 16, 17, 1), (92, 53, 17, 17, 1), (74, 64, 24, 15, 1),
                 (36, 65, 24, 17, 1), (19, 48, 16, 14, 2), (82, 45, 24, 20, 2),
                 (63, 26, 25, 23, 3), (37, 33, 23, 22, 3), (24, 38, 16, 13, 4),
                 (44, 23, 16, 15, 4), (63, 26, 16, 13, 5), (86, 37, 14, 13, 4),
                 (74, 49, 20, 16, 3), (43, 51, 21, 16, 3), (47, 43, 14, 11, 4)]
    elif name == "oak":
        lobes = [(23, 53, 20, 20, 1), (46, 65, 21, 18, 2), (82, 57, 25, 21, 1),
                 (24, 39, 21, 18, 3), (46, 43, 25, 21, 3), (61, 25, 24, 21, 3),
                 (82, 38, 20, 15, 3), (30, 26, 14, 12, 4), (46, 21, 16, 14, 4),
                 (63, 24, 14, 13, 5), (49, 40, 18, 14, 4), (71, 46, 21, 17, 4),
                 (24, 47, 14, 11, 3), (39, 55, 17, 11, 3), (85, 53, 12, 11, 3)]
    else:
        lobes = [(22, 63, 19, 15, 1), (89, 66, 16, 14, 1), (51, 70, 31, 13, 1),
                 (73, 54, 28, 19, 2), (34, 52, 25, 20, 2), (51, 36, 29, 22, 2),
                 (52, 23, 20, 19, 3), (36, 44, 17, 12, 4), (69, 42, 17, 13, 3),
                 (53, 25, 13, 11, 4), (25, 62, 18, 10, 3), (56, 56, 20, 12, 4),
                 (85, 59, 15, 10, 3)]
    for x, y, rx, ry, ink in lobes:
        crown_lobe(d, rng, (x, y), rx, ry, ramp, ink)
    return image


def keep_courses(image, quad, colors, columns, rows, rng, shingles=False):
    """Draw the stone or slate on a single fixed architectural plane."""
    d = ImageDraw.Draw(image)
    d.polygon(quad, fill=colors[0])
    layer = Image.new("RGBA", image.size)
    paint = ImageDraw.Draw(layer)
    tl, tr, br, bl = quad

    def on_surface(u, v):
        return tuple(round((1 - v) * ((1 - u) * a + u * b) + v * ((1 - u) * d + u * c))
                     for a, b, c, d in zip(tl, tr, br, bl))

    for row in range(rows):
        for col in range(columns + 1):
            left, right = ((col - row % 2 * .5 + .045) / columns,
                           (col - row % 2 * .5 + .95) / columns)
            if right <= 0 or left >= 1:
                continue
            top = (row + .09) / rows
            bottom = (row + .90 + rng.uniform(-.04, .03)) / rows
            points = [on_surface(max(0, left), top), on_surface(min(1, right), top),
                      on_surface(min(1, right), bottom), on_surface(max(0, left), bottom)]
            tone = rng.choice((1, 2, 2, 3, 3, 4)) + int(row < 2 and shingles)
            paint.polygon(points, fill=colors[tone])
            if shingles:
                paint.line((points[2], points[3]), fill=colors[min(tone + 1, 5)])
            else:
                paint.line((points[0], points[1]), fill=colors[min(tone + 1, 5)])
                if rng.random() < .45:
                    x, y = on_surface((max(0, left) + min(1, right)) * .5, (bottom + top) * .5)
                    paint.point((x, y), fill=colors[max(1, tone - 1)])
                    paint.point((x + 1, y + 1), fill=colors[min(tone + 1, 5)])
    mask = Image.new("1", image.size)
    ImageDraw.Draw(mask).polygon(quad, fill=1)
    image.alpha_composite(Image.composite(layer, Image.new("RGBA", image.size), mask))
    d.line((*quad, quad[0]), fill=colors[0])


def keep_lancet(draw, x, y, width, height):
    points = [(x, y + height), (x, y + 7), (x + width // 2, y),
              (x + width, y + 7), (x + width, y + height)]
    draw.polygon(points, fill="#c5b192", outline="#5c6058")
    inner = [(x + 2, y + height - 2), (x + 2, y + 8), (x + width // 2, y + 3),
             (x + width - 2, y + 8), (x + width - 2, y + height - 2)]
    draw.polygon(inner, fill="#3d4d51", outline="#303c3d")
    draw.line(((x + 3, y + 9), (x + 3, y + height - 3)), fill="#799189")
    draw.line(((x + width // 2, y + 4), (x + width // 2, y + height - 2)), fill="#9a825e")
    draw.line(((x + 2, y + 12), (x + width - 2, y + 12)), fill="#b6a176")
    draw.rectangle((x - 1, y + height, x + width + 1, y + height + 2), fill="#ac9e7f", outline="#646b61")


def keep_hall():
    """A south-facing slate and limestone hall with its left-hand door."""
    rng = Random(75329)
    image = Image.new("RGBA", (96, 128))
    d = ImageDraw.Draw(image)
    stone = ("#3a4542", "#636a60", "#777c6c", "#898c78", "#9b9b81", "#b4b197")
    return_stone = ("#344445", "#505c58", "#606c64", "#6d7568", "#788472", "#8b8f7c")
    slate = ("#263940", "#394d55", "#455f65", "#506970", "#607b7e", "#78908c")
    return_slate = ("#293b43", "#384a53", "#455962", "#4d636b", "#566e72", "#6b7d7f")

    keep_courses(image, ((6, 68), (70, 68), (70, 123), (6, 123)), stone, 7, 9, rng)
    keep_courses(image, ((70, 68), (91, 52), (91, 109), (70, 123)), return_stone, 3, 9, rng)
    d.line(((6, 119), (69, 119), (91, 105)), fill="#555e55", width=3)
    d.line(((5, 122), (69, 122), (91, 109)), fill="#333e39", width=2)
    d.line(((6, 118), (68, 118), (90, 105)), fill="#a39a79")

    # Integrated limestone columns and a low corner plinth.
    for x in (6, 32, 67):
        d.polygon([(x, 71), (x + 5, 71), (x + 5, 117), (x + 7, 119),
                   (x + 7, 123), (x - 1, 123), (x - 1, 119), (x, 116)],
                  fill="#9f9b7e", outline="#4b5550")
        d.line(((x + 1, 73), (x + 1, 117), (x, 119), (x, 121)), fill="#c3b58e")
        for y in range(77, 118, 6):
            d.line((x + 1, y, x + 4, y), fill="#737968")

    keep_lancet(d, 42, 84, 11, 23)
    keep_lancet(d, 54, 84, 10, 23)
    d.polygon([(78, 72), (83, 65), (87, 66), (87, 89), (78, 95)], fill="#46595c", outline="#a49d83")
    d.line(((81, 73), (81, 91)), fill="#9b8969")
    d.line(((79, 82), (86, 79)), fill="#85978c")

    # The door's actual center is one half-tile from the west end.
    d.polygon([(8, 120), (8, 100), (12, 92), (19, 89), (26, 92),
               (30, 100), (30, 120)], fill="#c4b292", outline="#5f6154")
    d.polygon([(10, 119), (10, 101), (14, 95), (19, 93), (24, 95),
               (28, 101), (28, 119)], fill="#6b4a37", outline="#3b3932")
    d.polygon([(11, 117), (11, 103), (15, 97), (18, 96), (19, 117)], fill="#836044")
    for x, y in ((14, 101), (18, 97), (22, 97), (25, 101)):
        d.line((x, y, x, 117), fill="#493d32")
        d.line((x - 1, y + 2, x - 1, 116), fill="#986e4b")
    for y in (104, 113):
        d.line((21, y, 27, y), fill="#343c36", width=2)
        d.point((22, y), fill="#ba9b66")
    d.rectangle((13, 108, 15, 110), fill="#d4aa62", outline="#6c5133")
    d.polygon([(8, 119), (30, 119), (32, 122), (30, 123), (7, 123), (6, 122)],
              fill="#a59f82", outline="#424d44")
    d.line((8, 121, 29, 121), fill="#c2b38d")
    d.line((9, 120, 28, 120), fill="#777d6c")

    # Low roof planes have offset eaves and hand-pitched slate courses.
    keep_courses(image, ((21, 32), (78, 32), (74, 71), (2, 71)), slate, 11, 9, rng, True)
    keep_courses(image, ((78, 32), (91, 40), (95, 55), (74, 71)), return_slate, 5, 8, rng, True)
    d.polygon([(3, 71), (74, 71), (95, 55), (94, 59), (74, 76), (4, 76)],
              fill="#4f4838", outline="#293934")
    d.line(((4, 72), (73, 72), (93, 56)), fill="#9a8c69")
    d.line(((5, 74), (72, 74)), fill="#6c664f")
    d.line(((4, 67), (22, 32), (76, 32), (91, 40)), fill="#92a294", width=2)
    d.line(((23, 31), (77, 31), (91, 40)), fill="#403d34", width=2)

    # A narrow bell finial and angular oath pennant identify civic use.
    keep_courses(image, ((48, 35), (61, 35), (61, 59), (48, 59)), stone, 3, 4, rng)
    d.polygon([(61, 35), (65, 31), (65, 56), (61, 59)], fill=return_stone[2], outline=return_stone[0])
    d.polygon([(46, 36), (47, 24), (54, 13), (61, 22), (66, 33), (62, 37)],
              fill="#496069", outline="#263940")
    d.line(((47, 32), (49, 24), (54, 14), (60, 23), (65, 32)), fill="#81988f")
    d.line(((54, 3), (54, 16)), fill="#786446", width=2)
    d.line(((51, 7), (55, 7), (58, 5)), fill="#c3a36a")
    d.rectangle((52, 39, 57, 52), fill="#3a4744", outline="#7c7b60")
    d.ellipse((53, 42, 56, 48), fill="#a98749")
    d.line((53, 48, 57, 48), fill="#c29d59")
    d.line((48, 59, 62, 59), fill="#c7b890")
    d.polygon([(34, 77), (41, 77), (41, 101), (37, 99), (34, 101)],
              fill="#603b3c", outline="#383731")
    d.line((34, 76, 42, 76), fill="#c6a268", width=2)
    d.line(((36, 92), (36, 86), (38, 83), (40, 86), (40, 92)), fill="#c2a36a")
    d.line((36, 89, 40, 89), fill="#c2a36a")
    d.line((35, 96, 40, 96), fill="#977755")
    return image

def assets():
    maps = registry_maps()
    art = {f"world-settlement-{name}-ground.png": ground(maps[name], name) for name in MAP_IDS}
    for form in ("hedge", "oak", "keep"):
        art[f"world-settlement-{form}-canopy.png"] = canopy_tree(form)
    art["world-settlement-keep-hall-canopy.png"] = keep_hall()
    return art


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=OUT)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    for name, image in assets().items():
        stream = BytesIO()
        image.save(stream, format="PNG", optimize=True)
        path = args.out / name
        if args.check:
            if not path.is_file() or path.read_bytes() != stream.getvalue():
                raise SystemExit(f"Artwork differs from source: {path}")
        else:
            path.write_bytes(stream.getvalue())


if __name__ == "__main__":
    main()
