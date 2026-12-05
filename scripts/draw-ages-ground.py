"""Paint original Reliquary ground at two native pixels per authored art pixel.

The only inputs are AGES geometry snapshots and the palettes and marks below.
Runtime props, characters, collision and water crossing logic stay in the game.
"""
from argparse import ArgumentParser
from hashlib import sha256
import json
from pathlib import Path
from random import Random

import numpy as np
from PIL import Image, ImageDraw, ImageFilter


PIXELS = 16
PROFILES = {
    "elderhall": ("264538 385740 526b42 6a804b 819157", "5d4238 775547 906d54 ac8661 b99770", "b8bf72"),
    "grove": ("142e2b 23453a 375943 53724b 718553", "384438 4c5848 68745a 81886c a1a185", "a6b67f"),
    "briar_road": ("172f27 2a4736 3e5a40 526d45 6a8149", "4d3b35 654a3b 816047 967b58 b3926b", "c2a76e"),
    "wildwood": ("142f2d 234839 355c42 466c46 5b7a4a", "423a32 594a3a 745d47 8e7657 a28a63", "9fb377"),
    "crownpool": ("183a35 2c5548 466752 5b7754 758c5c", "3b5246 535e45 646d4d 7e7958 928868", "c0ba76"),
    "mirefen": ("183533 28473d 405849 536955 668163", "413b36 554e40 6a644d 807458 938265", "beae75"),
    "autumn_sanctuary": ("312e30 523b36 744e39 936444 ae8056", "514340 6c5347 896750 a77e5b c1946d", "c6a86c"),
    "ashvale_manor": ("3a3035 4e3b40 65464c 815a56 9c6e5f", "443638 624a49 785a56 946c60 ad876f", "c9a67e"),
    "reedcrypt_intake": ("242d32 354249 48585a 526567 6c7a73", "292f33 3d484a 526060 697777 808c82", "a5a67c"),
    "reedcrypt_reservoir": ("1e3033 2d484e 405f60 537476 6e8987", "293138 3b4a51 536468 667d80 81948f", "aeb88f"),
    "hollowmere_underway": ("26292f 323643 474655 5d596b 756a7e", "353444 474756 5e5664 766774 8e7e85", "b3a6a0"),
    "briar_camp": ("222e26 334637 49583a 667247 818654", "4d3b31 674d3b 815d47 947358 ae8960", "c8a97d"),
    "thornkeep": ("263733 35493b 4b5b42 626f4b 798656", "413a37 5b4c44 745a50 8e7161 a48c74", "c5b585"),
    "westroad": ("1d3830 324b3e 4a6250 637964 7c8d73", "444638 5b5946 747057 8f8166 a99673", "bcba8a"),
    "westroad_heart": ("27313e 39424d 4c555e 647075 818b83", "383b49 4c4d56 62616b 797982 90918f", "b0b9ac"),
    "ashenbarrow": ("2c2931 403842 534851 685a62 80706e", "443438 564348 705459 8c6968 a98076", "c5aa9c"),
    "cairn_vault": ("283332 384644 4c5a54 626d5c 788170", "373d40 4b5453 626861 797c70 939079", "bdad88"),
    "meridian_well": ("202e37 30424b 415861 556d74 708386", "353f49 46575e 597071 708483 879a92", "adc1b4"),
    "elderhall_cellar": ("302b31 433b3e 524847 685950 7f6c5b", "473739 593f41 71524b 896556 a37a66", "b2a08b"),
    "warden_hall": ("31353a 43474a 555a59 6b6f67 818678", "48393b 604849 785554 936963 ae7f73", "c9b69b"),
}
VAULT_FLOORS = {"ashenbarrow", "cairn_vault", "meridian_well", "westroad_heart"}
ROOM_WASH = {
    "home": ((4.2, 4.9, 3.7), "e5ae76", "513b50", (1.25, 1.35, 9.7, 7.3)),
    "inn_in": ((2.2, 5.1, 4.1), "e2a16c", "53364d", (1.1, 1.3, 11.8, 8.4)),
    "shop_in": ((7.7, 2.3, 3.8), "daca9f", "404d53", (1.15, 1.3, 9.75, 7.5)),
    "guild_in": ((6.7, 3.0, 4.6), "d9b689", "3f405c", (1.15, 1.3, 11.75, 9.6)),
    "keep_inn": ((2.6, 4.7, 4.6), "e4ae6d", "4f385a", (1.15, 1.3, 11.75, 8.6)),
    "keep_shop": ((6.3, 2.5, 4.1), "c9bf8e", "374956", (1.15, 1.3, 9.75, 7.5)),
}
WATER = "14323d 1a4551 28606b 367782 5c9992"
MARSH = "253b36 354f42 4d634d 5c7051 78865b"
STONE = "333f40 475657 5a6c69 71847d 93a096"
BRIDGE = "3c2e2e 594235 755641 946d50 b48d62"
WOOD = "423031 583d37 704f42 8e6450 a4775b"
WALL = "1b2d2c 253839 344849 415757 526663"
PLACE = {
    "elderhall": [(14.5, 10.6, "court"), (6.25, 10.4, "cobbles"), (11.1, 6, "cobbles")],
    "grove": [(8.0, 7.2, "clay"), (6.8, 10.5, "meadow"), (11.3, 9.5, "meadow")],
    "briar_road": [(13.55, 9.3, "meadow"), (8.2, 8.3, "meadow"), (15.6, 13.6, "meadow")],
    "wildwood": [(7.0, 9.2, "meadow"), (12.8, 12.0, "meadow"), (10.7, 10.5, "cobbles")],
    "crownpool": [(3.2, 9.6, "clay"), (6.5, 9.8, "clay"), (9.9, 9.1, "clay"),
                  (12.8, 8.4, "clay"), (14.0, 7.6, "cobbles")],
    "mirefen": [(6.8, 6.3, "meadow"), (13.0, 8.8, "meadow"), (14.1, 9.8, "meadow")],
    "autumn_sanctuary": [(6.5, 10.2, "meadow"), (12.3, 8.9, "meadow"), (15.4, 8.1, "cobbles")],
    "reedcrypt_intake": [(7.5, 9.2, "cobbles"), (10.5, 6.2, "cobbles")],
    "reedcrypt_reservoir": [(7.75, 7.9, "cobbles")],
    "hollowmere_underway": [(8.2, 7.8, "cobbles")],
    "briar_camp": [(2.9, 7.8, "clay"), (8.5, 7.4, "court"), (11.5, 5.1, "clay"), (13.8, 11.7, "meadow")],
    "thornkeep": [(5, 5.2, "cobbles"), (9.9, 6.0, "court"), (15.5, 5.3, "court"), (15.4, 11.2, "cobbles")],
    "westroad": [(6.9, 4.1, "cobbles"), (9.5, 7.5, "meadow"), (14.6, 5.7, "clay"), (4.8, 6.4, "meadow")],
    "ashenbarrow": [(4.3, 7.8, "cobbles"), (12.7, 12.5, "cobbles"), (9.2, 14.4, "clay")],
    "cairn_vault": [(7.45, 4.4, "court"), (4.65, 5.15, "cobbles"), (10.35, 5.2, "cobbles")],
    "meridian_well": [(7.6, 4.35, "court"), (7.1, 7.5, "cobbles")],
    "westroad_heart": [(6.5, 4.8, "court"), (3.5, 6.35, "cobbles")],
}
LIGHT = {
    "elderhall": [(11, 10, 5.6, .40), (17, 7, 3.4, .30)],
    "grove": [(8, 7.2, 3.7, .72), (6.4, 11.7, 3.0, .28)],
    "briar_road": [(11, 11, 5.0, .44), (10, 24, 3.6, .24)],
    "wildwood": [(10.5, 10.5, 4.3, .37), (7.5, 15, 3.2, .24)],
    "crownpool": [(9.8, 8, 5.3, .38), (14.0, 8.0, 2.7, .21)],
    "mirefen": [(9.5, 7.8, 4.7, .25), (14.6, 8, 3.0, .22)],
    "autumn_sanctuary": [(9.3, 9.1, 4.6, .45), (15.6, 7.6, 3.1, .34)],
    "ashvale_manor": [(7.5, 6.8, 5.2, .42)],
    "reedcrypt_intake": [(7.6, 9.9, 4.8, .36)],
    "reedcrypt_reservoir": [(7.7, 7.8, 4.1, .34)],
    "hollowmere_underway": [(7.0, 7.6, 4.0, .37)],
    "briar_camp": [(8.52, 7.10, 4.4, .61), (4.4, 5.9, 3.2, .32)],
    "thornkeep": [(10.9, 6, 5.9, .57), (15.5, 10.75, 3.2, .25)],
    "westroad": [(7.5, 4.9, 4.3, .42), (13.6, 6.1, 3.2, .26)],
    "ashenbarrow": [(3.75, 7.7, 3.7, .46), (12.7, 12.65, 4.0, .48), (9.3, 15.0, 3.25, .2)],
    "westroad_heart": [(6.5, 4.9, 4.2, .57), (6.5, 9.15, 2, .22)],
    "cairn_vault": [(7.5, 4.2, 3.95, .61), (7.45, 8.9, 2.8, .25)],
    "meridian_well": [(7.5, 4.2, 4.1, .56), (7.45, 8.2, 2.8, .26)],
    "elderhall_cellar": [(3.25, 4.0, 4.5, .48), (10.5, 4.5, 3.25, .38)],
    "warden_hall": [(7.1, 4.6, 5.0, .43), (7.1, 9.7, 3.2, .21)],
}


def colors(text):
    return np.asarray([tuple(bytes.fromhex(value)) for value in text.split()], dtype=np.uint8)


def rgb(value):
    return "#" + value


def texture(width, height, rng):
    ys, xs = np.indices((height, width), dtype=float)
    cloud = np.zeros((height, width), dtype=float)
    for scale, weight in ((48, 1.3), (22, 0.8), (8, 0.45), (3, 0.14)):
        coarse = Image.fromarray(rng.integers(20, 235, (height // scale + 3, width // scale + 3), dtype=np.uint8))
        cloud += (np.asarray(coarse.resize((width, height), Image.Resampling.BICUBIC)) / 255 - .5) * weight
    wave = np.sin(xs / 23 + ys / 36) * .16 + np.cos(ys / 20 - xs / 31) * .12
    return xs, ys, cloud, wave


def mask_for(grid, names, width, height):
    low = np.isin(grid, tuple(names)).astype(np.uint8) * 255
    return Image.fromarray(low).resize((width, height), Image.Resampling.NEAREST)


def select(mask, jitter, radius):
    soft = np.asarray(mask.filter(ImageFilter.GaussianBlur(radius)), dtype=float)
    return soft + jitter > 127


def scale_color(sheet, color_text, weight, *, bias=0.0):
    pigment = colors(color_text)
    bands = np.empty((9, 3), dtype=np.uint8)
    bands[::2] = pigment
    bands[1::2] = (pigment[:-1].astype(np.uint16) + pigment[1:]) // 2
    shade = ((weight + bias) * 7.0 + 4.1).clip(0, 8).astype(np.intp)
    sheet[:] = bands[shade]


def terrain(data, scene):
    grid = np.asarray([list(line) for line in data["terrain"]["rows"]])
    width, height = data["dimensions"]["width"] * PIXELS, data["dimensions"]["height"] * PIXELS
    seed = int(sha256(scene.encode()).hexdigest()[:8], 16)
    generator = np.random.default_rng(seed)
    rng = Random(seed)
    xs, ys, cloud, wave = texture(width, height, generator)
    if scene in ROOM_WASH:
        return room_wash(scene, grid, xs, ys, cloud)
    lighting = cloud * .53 + wave * .67 + (1 - xs / width) * .14 - .21
    for tx, ty, radius, power in LIGHT.get(scene, ()):
        nx, ny = (xs / PIXELS - tx) / radius, (ys / PIXELS - ty) * 1.35 / radius
        lighting += (1 - nx * nx - ny * ny).clip(0, 1) ** 2 * power
    grass, trail, accent = PROFILES[scene]
    sheet = np.empty((height, width, 3), dtype=np.uint8)
    scale_color(sheet, grass, lighting)
    other = sheet.copy()
    route_grid = grid.copy()
    for x, y in data["paths"]:
        if route_grid[y, x] not in "=w#x":
            route_grid[y, x] = "p"
    route_mask = mask_for(route_grid, "pc", width, height)
    route = select(route_mask, wave * 115 + cloud * 40, 4)
    route_halo = select(route_mask, wave * 84 + cloud * 40 + 32, 4)
    sheet[route_halo] = colors(grass)[1]
    scale_color(other, trail, lighting * .45 + wave * .22 + .08)
    sheet[route] = other[route]

    marsh = select(mask_for(grid, "m", width, height), wave * 133 + cloud * 57, 4)
    scale_color(other, MARSH, lighting * .88)
    sheet[marsh] = other[marsh]

    water_mask = mask_for(grid, "w", width, height)
    water = select(water_mask, wave * 122 + cloud * 51, 3.8)
    water_proximity = np.asarray(water_mask.filter(ImageFilter.GaussianBlur(5))) / 255
    bank = (water_proximity + wave * .18 > .17) & ~water & ~route
    scale_color(other, MARSH, cloud + .29)
    sheet[bank] = other[bank]
    shoal = (1 - water_proximity).clip(0, .68)
    band = np.sin(ys / 3.5 + np.sin(xs / 8.3)) * .11
    scale_color(other, WATER, shoal * 1.1 + cloud * .36 + band - .37)
    sheet[water] = other[water]

    rock = select(mask_for(grid, "s#x", width, height), wave * 92 + cloud * 40, 3.5)
    scale_color(other, grass if scene in VAULT_FLOORS or scene in {"reedcrypt_intake", "reedcrypt_reservoir", "hollowmere_underway"}
                else STONE, lighting - .12)
    sheet[rock] = other[rock]
    walls = np.asarray(mask_for(grid, "#x", width, height)) > 127
    scale_color(other, WALL, lighting)
    sheet[walls] = other[walls]
    cobble = select(mask_for(grid, "c", width, height), cloud * 35, 2.5)
    scale_color(other, STONE, cloud + .1)
    sheet[cobble] = other[cobble]
    wood = np.asarray(mask_for(grid, "f", width, height)) > 0
    scale_color(other, grass if scene in {"ashvale_manor", "elderhall_cellar", "warden_hall"} else WOOD,
                lighting * .7 + np.cos(xs / 6) * .17 + np.where((xs.astype(int) % 9) == 0, -.4, .05))
    sheet[wood] = other[wood]
    if scene == "elderhall_cellar":
        damp = np.asarray(mask_for(grid, ",", width, height).filter(ImageFilter.GaussianBlur(2))) > 127
        scale_color(other, "393437 4b4241 574d45 66574a 776756", lighting * .66 + wave * .4)
        sheet[damp] = other[damp]

    bridge = np.asarray(mask_for(grid, "=", width, height)) > 0
    # Decks stay aligned to the grid. Rippling water and mud can curve outside them.
    deck_grooves = np.where((xs.astype(int) % 6) == 0, -.9, .05)
    scale_color(other, BRIDGE, cloud * .36 + deck_grooves + .13)
    sheet[bridge] = other[bridge]
    img = Image.fromarray(sheet)
    draw = ImageDraw.Draw(img)
    draw_features(img, draw, data, scene, rng, accent, cloud)
    draw_surface_marks(draw, grid, rng, grass, trail, accent, lighting, route, water, marsh, rock)
    draw_decks(draw, grid, rng)
    if scene in VAULT_FLOORS:
        draw_cave_edges(draw, grid, rng, grass.split())
    if scene == "thornkeep" or scene == "warden_hall":
        draw_masonry(draw, grid, rng, interior=scene == "warden_hall")
    assembled_path = (route | bridge) & ~(water | walls) | bridge
    painted_blocking = (water | walls) & ~bridge
    return img, assembled_path, painted_blocking


def draw_features(img, draw, data, scene, rng, accent, cloud):
    cells, width, height = data["terrain"]["rows"], img.width, img.height
    for fx, fy, feature in PLACE.get(scene, ()):
        cx, cy = round(fx * PIXELS), round(fy * PIXELS)
        radius = {"court": 24, "cobbles": 12, "clay": 11, "meadow": 18}[feature]
        for y in range(max(0, cy - radius), min(height, cy + radius)):
            for x in range(max(0, cx - radius), min(width, cx + radius)):
                kind = cells[y // PIXELS][x // PIXELS]
                if kind in "w=#xf":
                    continue
                distance = ((x - cx) ** 2 + ((y - cy) * 1.3) ** 2) ** .5
                if distance > radius + cloud[y, x] * 10:
                    continue
                if feature in {"clay", "court"}:
                    original = np.asarray(img.getpixel((x, y)))
                    tint = np.asarray((118, 103, 76) if feature == "clay" else (132, 121, 94))
                    ratio = .52 * (1 - distance / (radius + 11))
                    img.putpixel((x, y), tuple((original * (1 - ratio) + tint * ratio).astype(int)))
        count = 38 if feature == "court" else 25
        for _ in range(count):
            x, y = cx + rng.randrange(-radius, radius), cy + rng.randrange(-radius, radius)
            if not (2 <= x < width - 3 and 2 <= y < height - 3):
                continue
            kind = cells[y // PIXELS][x // PIXELS]
            if (x - cx) ** 2 + ((y - cy) * 1.3) ** 2 > radius ** 2 or kind in "w=#xf":
                continue
            if feature == "meadow" and kind in ".m,":
                plant(draw, x, y, rng, ("314b38", "688753", "7e9c63"), accent)
            elif feature in {"cobbles", "court"}:
                stone(draw, x, y, rng, "626652", "969176")


def plant(draw, x, y, rng, palette, accent=None):
    a, b, c = map(rgb, palette)
    direction = rng.choice((-1, 1))
    draw.line((x - 3, y, x + 3, y), fill=a)
    draw.line((x, y, x, y - 4, x + direction, y - 6), fill=b)
    draw.line((x, y - 1, x + direction * 3, y - 4), fill=b)
    draw.line((x, y - 1, x - direction * 3, y - 3), fill=c)
    draw.point((x + direction, y - 6), fill=rgb(accent) if accent and rng.randrange(3) == 0 else c)


def stone(draw, x, y, rng, shadow, light):
    width = rng.randrange(2, 6)
    draw.polygon([(x, y - 2), (x + width - 1, y - 2), (x + width, y),
                  (x + width - 1, y + 1), (x - 1, y + 1)], fill=rgb(shadow))
    draw.line((x + 1, y - 2, x + width - 1, y - 2), fill=rgb(light))


def draw_surface_marks(draw, grid, rng, grass, trail, accent, lighting, route, water, marsh, rock):
    height, width = water.shape
    grass_colors = grass.split()
    dirt_colors = trail.split()
    for _ in range(width * height // 21):
        x, y = rng.randrange(2, width - 2), rng.randrange(3, height - 2)
        symbol = grid[y // PIXELS, x // PIXELS]
        roll = rng.random()
        if symbol == "=" or symbol in "#xf":
            continue
        if water[y, x]:
            if roll < .48:
                shade = "488c8b" if lighting[y, x] > .16 else "2c6971"
                length = rng.randrange(1, 10)
                end = x
                while end < min(x + length, width - 1) and water[y, end + 1]:
                    end += 1
                draw.line((x, y, end, y), fill=rgb(shade))
                if roll < .08:
                    draw.point((x, y), fill="#4f9690")
            continue
        if symbol in ".m," and not route[y, x] and not rock[y, x]:
            if marsh[y, x] and .02 < roll < .25:
                plant(draw, x, y, rng, ("31483b", "5d7750", "88935c"), accent if roll > .22 else None)
            elif roll < (.15 if symbol == "," else .022) and lighting[y, x] > -.16:
                plant(draw, x, y, rng, (grass_colors[0], grass_colors[3], grass_colors[4]), accent if roll < .01 else None)
            elif roll < .58:
                color = grass_colors[1] if lighting[y, x] < 0 else grass_colors[3]
                draw.line((x, y, x + (roll < .24), y), fill=rgb(color))
        if route[y, x] and roll < .5:
            color = dirt_colors[1] if roll < .25 else dirt_colors[3]
            draw.line((x, y, x + rng.randrange(3), y), fill=rgb(color))
        if rock[y, x] and roll < .09:
            stone(draw, x, y, rng, "465450", "677871")


def draw_decks(draw, grid, rng):
    for y, row in enumerate(grid):
        for x, symbol in enumerate(row):
            if symbol != "=":
                continue
            px, py = x * PIXELS, y * PIXELS
            if y == 0 or grid[y - 1, x] != "=":
                draw.line((px, py, px + PIXELS - 1, py), fill="#ae8964")
                draw.line((px, py + 1, px + PIXELS - 1, py + 1), fill="#734d39")
            if y + 1 == len(grid) or grid[y + 1, x] != "=":
                draw.line((px, py + PIXELS - 1, px + PIXELS - 1, py + PIXELS - 1), fill="#412e2a")
            for _ in range(4):
                sx, sy = px + rng.randrange(2, PIXELS - 2), py + rng.randrange(2, PIXELS - 5)
                draw.line((sx, sy, sx, sy + 3), fill="#674c3a")
                draw.point((sx, sy - 1), fill="#ca9a69")


def room_wash(scene, grid, xs, ys, cloud):
    """Add reflected light over the existing hand-painted walls and furnishings."""
    (cx, cy, radius), light, shade, (left, top, right, bottom) = ROOM_WASH[scene]
    x, y = xs / PIXELS, ys / PIXELS
    falloff = ((x - cx) / radius) ** 2 + ((y - cy) / (radius * .78)) ** 2
    brightness = (1 - falloff + cloud * .18).clip(0, 1)
    brightness = np.round(brightness * 8) / 8
    # Leave the wall lines, their face decorations and the open door untouched.
    mask = np.asarray(mask_for(grid, "f", xs.shape[1], xs.shape[0])) != 0
    coverage = np.minimum.reduce((x - left, right - x, y - top, bottom - y)).clip(0, .75) / .75
    lit = brightness > .30
    rgba = np.empty((*xs.shape, 4), dtype=np.uint8)
    for channel, (warm, cool) in enumerate(zip(bytes.fromhex(light), bytes.fromhex(shade))):
        rgba[..., channel] = np.where(lit, warm, cool)
    rgba[..., 3] = (np.where(lit, brightness * 49, (1 - brightness) * 32) * coverage * mask).astype(np.uint8)
    blocking = np.asarray(mask_for(grid, "#x", xs.shape[1], xs.shape[0])) != 0
    return Image.fromarray(rgba), np.zeros_like(blocking), blocking


def draw_cave_edges(draw, grid, rng, pigments):
    """Pick out dim fault lines and the solid edge above each walkable floor."""
    for y, row in enumerate(grid):
        for x, symbol in enumerate(row):
            px, py = x * PIXELS, y * PIXELS
            if symbol == "#" and y + 1 < len(grid) and grid[y + 1, x] in ".cs":
                ridge = py + 10 + rng.randrange(3)
                draw.line((px, ridge + 1, px + 6, ridge, px + 11, ridge + 1, px + 15, ridge), fill=rgb(pigments[2]))
                draw.line((px, ridge + 3, px + 15, ridge + 3), fill=rgb(pigments[0]))
                for dx in (2, 6, 12):
                    draw.point((px + dx, ridge + 2), fill=rgb(pigments[1]))
            if symbol == "s" and rng.randrange(4) == 0:
                fx = px + rng.randrange(2, 7)
                fy = py + rng.randrange(4, 11)
                draw.line((fx, fy, fx + 3, fy + 1, fx + 5, fy, fx + 8, fy + 2), fill=rgb(pigments[1]))
                draw.line((fx + 3, fy, fx + 5, fy - 1), fill=rgb(pigments[3]))


def draw_masonry(draw, grid, rng, *, interior):
    """Mark individual flagstone joints inside the existing cobbled surface."""
    dark, seam, light = ("4d4c57", "5a5962", "909084") if interior else ("455553", "556664", "849188")
    for y, row in enumerate(grid):
        for x, symbol in enumerate(row):
            if symbol != "c":
                continue
            px, py = x * PIXELS, y * PIXELS
            for course in (3, 8, 13):
                y0 = py + course + rng.randrange(2)
                joint = px + 3 + rng.randrange(8)
                draw.line((px + 1, y0, joint, y0, joint, y0 - 3, joint + 5, y0 - 3), fill=rgb(seam))
                draw.line((joint + 1, y0 + 1, px + 14, y0 + 1), fill=rgb(dark))
                draw.line((px + 2, y0 + 1, joint - 1, y0 + 1), fill=rgb(light))


def draft_review(data, artwork, route, blocking):
    """Report observed material centers and retained game-layer placements."""
    centers = range(PIXELS // 2, route.shape[1], PIXELS)
    rows = range(PIXELS // 2, route.shape[0], PIXELS)
    object_collision = {tuple(cell) for obj in data["objects"] for cell in obj["collision_cells"]}
    visual_blocking = [
        "".join("#" if blocking[py, px] or (x, y) in object_collision else "."
                for x, px in enumerate(centers)) for y, py in enumerate(rows)
    ]
    visual_paths = [[x, y] for y, py in enumerate(rows) for x, px in enumerate(centers)
                    if route[py, px] and visual_blocking[y][x] == "."]
    # The ground layer replaces terrain. The game still draws props and door cues
    # at their original positions. Check those separately in camera-space captures.
    return {
        "schema_version": "ages.scene-art-review/1",
        "geometry_sha256": sha256(json.dumps(data, sort_keys=True, separators=(",", ":"),
                                              ensure_ascii=False).encode()).hexdigest(),
        "artwork": {"file": artwork.name, "sha256": sha256(artwork.read_bytes()).hexdigest()},
        "assessment_method": "Authored raster material centers with retained runtime object and transition placements",
        "visual_blocking": visual_blocking,
        "visual_paths": visual_paths,
        "transition_cells": {item["id"]: item["cells"][0] for item in data["transitions"]},
        "object_anchors": {obj["id"]: obj["ground_anchor"] for obj in data["objects"]},
    }


def main():
    cli = ArgumentParser(description=__doc__)
    cli.add_argument("geometry", type=Path)
    cli.add_argument("output", type=Path)
    cli.add_argument("--draft-review", type=Path, help="Write geometry observations beside the source image")
    args = cli.parse_args()
    data = json.loads(args.geometry.read_text())
    scene = data["map"]["id"]
    if data["schema_version"] != "ages.scene-geometry/1" or (scene not in PROFILES and scene not in ROOM_WASH):
        cli.error(f"No ground art recipe for {scene}")
    if data["tile_size"] != {"width": 32, "height": 32}:
        cli.error("This artwork targets Reliquary's 32-pixel tiles")
    raster, route, blocking = terrain(data, scene)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    raster.resize((raster.width * 2, raster.height * 2), Image.Resampling.NEAREST).save(args.output, format="PNG")
    if args.draft_review:
        if args.draft_review.parent.resolve() != args.output.parent.resolve():
            cli.error("Review and source raster must use the same directory")
        report = draft_review(data, args.output, route, blocking)
        args.draft_review.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
