"""Draw Hollowmere's original wetland and waterworks terrain and landmarks.

The registry supplies material, collision and encounter masks. All color,
construction, vegetation and landmarks are authored below from blank canvases.
"""

from argparse import ArgumentParser
from dataclasses import dataclass
from io import BytesIO
from json import loads
from math import hypot, sin
from pathlib import Path
from random import Random
from subprocess import check_output

from PIL import Image, ImageDraw


ROOT = Path(__file__).resolve().parents[1]
TILE = 16


def colors(hex_codes):
    return tuple(tuple(bytes.fromhex(code)) for code in hex_codes.split())


@dataclass(frozen=True)
class Site:
    seed: int
    land: tuple
    silt: tuple
    trail: tuple
    water: tuple
    wall: tuple
    grasses: tuple


SITES = {
    "mirefen": Site(1081,
        colors("354b39 405842 4a644a 536c4d 607654 6f8058"),
        colors("3e4b3c 485540 515c43 596449 606b4c 71744f"),
        colors("61513d 716047 816b4d 937652 a1835b ac905f"),
        colors("203943 27464e 2e5559 356266 48756f 628878 77977d"),
        (),
        ("#3b4b38", "#52613d", "#768150", "#a0a875", "#ba9565")),
    "crownpool": Site(1163,
        colors("354c3e 435c46 4c674d 587254 658058 758960"),
        colors("43584a 50624a 5a6d51 677a5a 75865e 838e66"),
        colors("635945 75694d 847654 928058 a08d60 b39a68"),
        colors("1c3e53 204d65 285f75 337484 43868a 5b988e 80ab94"),
        (),
        ("#3b5241", "#526f46", "#77905b", "#a6ac71", "#bb9a69")),
    "reedcrypt_intake": Site(1301,
        colors("383d45 42474d 4b4f53 54565a 5c5d61 696765"),
        colors("383d3a 414840 4a5344 535b4c 5d6553 6a6d56"),
        colors("49505a 565a61 606365 6b6a69 75716c 877c70"),
        colors("1c2e3b 253c47 2a4550 35515a 406069 4d7175 69887e"),
        ("#1c252d", "#28333b", "#39474e", "#485459", "#5d6766", "#6c726a"),
        ("#35463c", "#455a46", "#61734f", "#849466", "#9a8e65")),
    "reedcrypt_reservoir": Site(1361,
        colors("313f49 384954 42545c 4c5b61 536467 647371"),
        colors("364947 43544c 4b6052 536958 5d735d 738064"),
        colors("44535a 4f5f65 596971 667575 73817d 829087"),
        colors("182b3c 203747 2b4653 345967 446c76 538287 729993"),
        ("#1b2833", "#263843", "#394b56", "#485e66", "#556970", "#708287"),
        ("#344a45", "#45675a", "#61856e", "#90a27a", "#b19e6d")),
    "meridian_well": Site(1381,
        colors("34394d 3e445b 484d65 51566d 62647a 686e82"),
        colors("383f4d 414854 4b525d 555c68 626b73 727982"),
        colors("4c5062 55596e 606377 696d83 747a90 848b9e"),
        colors("1c2745 263553 2c405f 385270 455e7d 586d8e 6e849c"),
        ("#1d2337", "#283047", "#3a435d", "#4a536e", "#5e677f", "#727b91"),
        ("#3a4449", "#4a5960", "#687578", "#828d8d", "#b5a981")),
}


def world_masks():
    return loads(check_output(["node", "--input-type=module", "-e", """
        import { MAPS } from "./src/game/maps/registry.ts";
        import { encounterAt } from "./src/game/world/encounters.ts";
        const ids = ["mirefen", "crownpool", "reedcrypt_intake", "reedcrypt_reservoir", "meridian_well"];
        console.log(JSON.stringify(Object.fromEntries(ids.map(id => {
            const map = MAPS[id];
            return [id, {
                ground: map.ground,
                warps: map.warps,
                encounters: map.ground.map((row, y) => Array.from(row, (_, x) => {
                    const habitat = encounterAt(map, x, y);
                    return !!habitat?.rate && habitat.encounters.length > 0;
                })),
            }];
        }))));
    """], cwd=ROOT, text=True))


def tone(x, y):
    return (sin((x + y * .36) * .073) + sin((y - x * .46) * .084)
            + sin((x + y) * .029) * .9 + sin(x * .19 + y * .15) * .26)


def pick(palette, index):
    return palette[min(len(palette) - 1, max(0, int(index)))]


def mix(a, b, ratio):
    return tuple(round(x * (1 - ratio) + y * ratio) for x, y in zip(a, b))


def dist_to_segment(x, y, ax, ay, bx, by):
    dx, dy = bx - ax, by - ay
    share = min(1, max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)))
    return hypot(x - (ax + share * dx), y - (ay + share * dy))


def paths(*chains):
    for nodes, width in chains:
        points = [(x * TILE, y * TILE) for x, y in nodes]
        yield width, [(*a, *b) for a, b in zip(points, points[1:])]


ROUTES = {
    "crownpool": tuple(paths(
        ([(0, 9.40), (2.6, 9.4), (4.8, 10.0), (7.8, 9.8), (10.4, 9.2), (12.2, 8.2), (13.8, 7.5)], 8.5),
        ([(8.0, 9.8), (7.3, 11.3), (6.5, 12.6), (4.5, 13.6), (4.5, 16.9)], 6.5),
        ([(11.6, 8.85), (12.8, 9.6), (13.9, 10.8), (15.8, 10.6)], 5.3),
    )),
}


def water_distance(ground, x, y):
    tx, ty = x // TILE, y // TILE
    water = ground[ty][tx] == "w"
    opposite = [TILE * 2]
    for ny in range(max(0, ty - 1), min(len(ground), ty + 2)):
        for nx in range(max(0, tx - 1), min(len(ground[ny]), tx + 2)):
            if (ground[ny][nx] == "w") == water:
                continue
            horizontal = max(nx * TILE - x, 0, x + 1 - (nx + 1) * TILE)
            vertical = max(ny * TILE - y, 0, y + 1 - (ny + 1) * TILE)
            opposite.append(hypot(horizontal, vertical))
    ripple = 1.8 * sin(x * .108 + y * .13) + 1.6 * sin(x * .225 - y * .162)
    return min(opposite) * (1 if water else -1) + ripple


def fen_peat(ground, site, x, y, variation, grain):
    """Lighten compacted peat around its edges. Sedge marks the habitat."""
    tx, ty = x // TILE, y // TILE
    left, top = x % TILE, y % TILE
    neighbors = ((tx - 1, ty, left), (tx + 1, ty, 15 - left),
                 (tx, ty - 1, top), (tx, ty + 1, 15 - top))
    distance = min([8] + [depth for nx, ny, depth in neighbors
                         if 0 <= ny < len(ground) and 0 <= nx < len(ground[ny]) and ground[ny][nx] != "m"])
    peat = pick(site.silt, 3 + variation * .67 + grain)
    grass = pick(site.land, 3 + variation * .63 + grain)
    return mix(grass, peat, min(.9, max(0, .09 + distance * .13 + variation * .12)))


def field_color(name, ground, site, x, y, edge, rng):
    symbol = ground[y // TILE][x // TILE]
    grain = rng.uniform(-.19, .19)
    variation = tone(x, y)
    if symbol == "#":
        return pick(tuple(tuple(bytes.fromhex(c[1:])) for c in site.wall[:3]), .96 + variation * .35)
    if edge > 0 and symbol != "=":
        tide = 1.4 + .65 * sin(x * .08 + y * .11) + .5 * sin(y * .5)
        sunk_footing = name == "mirefen" and 9 * TILE - 5 <= x < 11 * TILE + 5 and (
            3 * TILE - 6 <= y < 5 * TILE + 6 or 9 * TILE - 6 <= y < 11 * TILE + 6
        )
        shallow = 4.25 if sunk_footing else 6.2
        return pick(site.water, max(tide, shallow - edge * .53) + grain)
    if symbol == "p":
        # Let the dirt run through the grass boundary irregularly, while the
        # centerline remains a continuous approach to the genuine bridge.
        center = 7.5 * TILE
        if x < 25:
            center += (25 - x) * .36
        distance = abs(y - center)
        if distance < 6 + variation * 1.15 or y // TILE == 9:
            return pick(site.trail, 3.05 + variation * .58 + grain)
        return pick(site.silt, 2.2 + variation * .63 + grain)
    if name == "crownpool":
        distance = min(min(dist_to_segment(x, y, *segment) for segment in segments) - width
                       for width, segments in ROUTES[name])
        verge = variation * 1.7 - distance
        if edge < -4 and verge > 0:
            earth = pick(site.trail, 2.7 + variation * .8 + grain)
            return mix(pick(site.land, 3 + variation * .63), earth, min(1, verge * .25))
    if symbol == "c":
        return pick(site.trail, 2.6 + variation * .5 + grain)
    if symbol == "m" and name == "mirefen":
        return fen_peat(ground, site, x, y, variation, grain)
    if symbol == "m" or (-4 < edge <= 0 and symbol != "="):
        return pick(site.silt, 3.35 + variation * .67 + grain)
    if name == "meridian_well":
        return pick(site.land, 2.15 + variation * .58 + grain + max(0, 1 - abs(x - 120) / 70))
    dim = 0 if site.wall else max(0, 1.4 - min(x, y, len(ground[0]) * TILE - x, len(ground) * TILE - y) / 18)
    return pick(site.land, 3 + variation * .63 - dim + grain)


def sedge(pen, rng, x, y, n, shades, height=8, cat=False):
    dark, stem, blade, tip, seed = shades
    pen.polygon([(x - 5, y), (x - 3, y - 2), (x + 2, y - 2), (x + 5, y), (x + 2, y + 2),
                 (x - 4, y + 1)], fill=dark)
    for j in range(n):
        foot = x + rng.randint(-2, 2)
        lift = rng.randrange(max(3, height // 2), height + 1)
        dx = rng.randrange(-lift // 2, lift // 2 + 1)
        middle, end = (foot + dx // 3, y - lift * 2 // 3), (foot + dx, y - lift)
        pen.line([(foot, y), middle, end], fill=stem if j % 3 == 0 else blade)
        if abs(dx) > 1:
            pen.line([middle, end], fill=tip if j % 2 else blade)
        if cat and j % 3 == 0:
            pen.line((end[0], end[1] - 3, end[0], end[1] - 1), fill=seed)


def leaves(pen, rng, x, y, shades, size=8):
    dark, stem, blade, tip, _ = shades
    for side in (-1, 1, -1, 0, 1):
        lift = rng.randint(size // 2, size)
        end = x + side * rng.randrange(lift // 2 + 1, lift + 2), y - lift
        bend = (x + (end[0] - x) * 3 // 5, end[1] + 1)
        pen.line(((x, y + 1), bend, end), fill=dark, width=3)
        pen.line(((x, y), bend, end), fill=stem)
        for div in (2, 4, 6):
            lx = round(x + (end[0] - x) * div / 7)
            ly = round(y + (end[1] - y) * div / 7)
            pen.line((lx - 2, ly - 1, lx, ly, lx + 2, ly - 1), fill=blade)
            if side < 1:
                pen.point((lx - 2, ly - 1), fill=tip)


def stone(pen, rng, x, y, w, h, depth, *, moss=False, cold=False):
    if cold:
        shadow, face, side, top, shine, patina = "#223444", "#455667", "#394b5e", "#5b6d77", "#829699", "#516e66"
    else:
        shadow, face, side, top, shine, patina = "#3a4940", "#5f6459", "#55574e", "#797c66", "#a4a286", "#70835b"
    left, right = x - w // 2, x + w // 2
    a = (left, y + h // 3)
    b = (left + max(2, w // 5), y - h // 2)
    c = (right - max(2, w // 5), y - h // 2 - rng.choice((0, 1, 2)))
    d = (right, y + 1)
    e = (right - max(2, w // 4), y + h // 2)
    f = (left + max(1, w // 3), y + h // 2 + 1)
    base = (a, b, c, d, e, f)
    pen.polygon([*base, (a[0], a[1] + depth + 1), (f[0], f[1] + depth + 1),
                 (e[0], e[1] + depth + 1), (d[0], d[1] + depth + 1)], fill=shadow)
    pen.polygon([a, f, e, (e[0], e[1] + depth), (f[0], f[1] + depth), (a[0], a[1] + depth)], fill=face)
    pen.polygon([e, d, (d[0], d[1] + depth), (e[0], e[1] + depth)], fill=side)
    pen.polygon(base, fill=top)
    pen.line((a, b, c), fill=shine)
    if moss:
        pen.polygon([(left + w // 4, y), (x - 1, y - h // 3), (right - w // 5, y - h // 4),
                     (right - 3, y + 1), (x + 1, y + h // 3)], fill=patina)
        for off in range(-w // 4, w // 4, 4):
            pen.point((x + off, y + rng.choice((-2, -1, 0, 1, 2))), fill="#849162" if not cold else "#677f71")
    if depth > 3 and w > 12:
        g = x + rng.randrange(-3, 4)
        pen.line([(g, f[1]), (g + 1, f[1] + depth - 1)], fill=side)
        pen.point((g - 1, f[1] + 2), fill=top)


def mark_surfaces(img, name, ground, encounters, site, edges, rng):
    pen = ImageDraw.Draw(img)
    for ty, row in enumerate(ground):
        for tx, symbol in enumerate(row):
            bx, by = tx * TILE, ty * TILE
            if symbol == "#":
                continue
            if symbol == "w":
                for _ in range(rng.randrange(1, 5)):
                    x, y = bx + rng.randrange(1, TILE - 2), by + rng.randrange(2, TILE - 2)
                    length = rng.randrange(2, 7)
                    if x + length >= img.width:
                        continue
                    edge = min(edges[y][x], edges[y][x + length])
                    if edge > 4:
                        tint = site.water[4] if edge < 9 else site.water[3]
                        pen.line((x, y, x + length, y), fill=mix(img.getpixel((x, y)), tint, .66))
                continue
            if encounters[ty][tx]:
                for _ in range(2 if name == "crownpool" else 3):
                    x, y = bx + rng.randrange(4, 12), by + rng.randrange(6, 14)
                    if edges[y][x] < -2:
                        sedge(pen, rng, x, y, rng.randrange(3, 6), site.grasses,
                              rng.randrange(4, 8) if name == "crownpool" else rng.randrange(6, 10))
            for _ in range(rng.randrange(5, 10)):
                x, y = bx + rng.randrange(TILE), by + rng.randrange(TILE)
                if edges[y][x] < -2:
                    original = img.getpixel((x, y))
                    tint = pick(site.land if symbol not in "cp" else site.trail, rng.randrange(2, 5))
                    pen.line((x, y, min(x + rng.randrange(1, 3), img.width - 1), y), fill=mix(original, tint, .32))


def marsh_lily(pen, x, y, *, bloom=False):
    pen.polygon([(x - 4, y), (x - 3, y - 2), (x, y - 3), (x + 2, y - 2), (x, y),
                 (x + 4, y - 1), (x + 3, y + 1), (x, y + 3), (x - 3, y + 2)], fill="#365d50")
    pen.line((x - 3, y - 2, x, y - 3, x + 2, y - 2), fill="#88a277")
    pen.line((x - 2, y + 1, x + 1, y + 1), fill="#668669")
    if bloom:
        pen.point((x, y - 4), fill="#e1b4a1")
        pen.line((x - 2, y - 3, x + 2, y - 3), fill="#b88178")
        pen.point((x, y - 3), fill="#e3c18b")


def bridge(pen, rng, x, y, w, h, partial):
    pen.rectangle((x, y + 1, x + w - 1, y + h - 1), fill="#354746")
    facing = (("#485a51", "#526457", "#596658") if partial
              else ("#7c6547", "#8e7350", "#967e59", "#6d5a48"))
    for off in range(0, w, 4):
        if partial and off in (4, 24):
            continue
        end = min(x + off + 2, x + w - 1)
        top = y + (rng.randrange(2, 8) if partial else rng.randrange(0, 2))
        bottom = y + h - (rng.randrange(3, 9) if partial else rng.randrange(1, 3))
        pen.rectangle((x + off, top, end, bottom), fill=rng.choice(facing))
        pen.line((x + off, top, x + off, bottom - 1), fill="#64725c" if partial else "#a08257")
        if off % 8 == 0:
            pen.point((x + off + 1, top + 3), fill="#5a5145")
            pen.point((x + off + 1, bottom - 2), fill="#554b41")
    if partial:
        for offset, drift, length in ((1, 12, 11), (8, 18, 16), (18, 23, 10)):
            pen.line((x + offset, y + drift, x + offset + length, y + drift), fill="#48615a")
    else:
        pen.line((x, y + h - 1, x + w - 1, y + h - 1), fill="#625040")
        for off in (1, w - 5):
            for dy in (1, h - 5):
                pen.rectangle((x + off, y + dy, x + off + 3, y + dy + 3), fill="#524838")
                pen.line((x + off, y + dy, x + off + 2, y + dy), fill="#ae8458")


def mirefen_features(img, site, rng):
    p = ImageDraw.Draw(img)
    bridge(p, rng, 8 * TILE, 7 * TILE, 4 * TILE, TILE, False)
    for ty in (3, 9):
        bridge(p, rng, 9 * TILE, ty * TILE, 2 * TILE, 2 * TILE, True)
    # Roots, exposed quartz and cattails sit on existing banks. The east-bank
    # marker and feeding habitat retain a clear pocket between the clumps.
    for x, y, n in [
        (119, 30, 10), (124, 48, 10), (125, 74, 11), (127, 96, 9), (126, 144, 13),
        (129, 167, 10), (126, 190, 13), (134, 213, 11), (149, 224, 12), (177, 225, 9),
        (190, 210, 11), (194, 198, 13), (195, 177, 10), (193, 142, 9), (192, 95, 8),
        (194, 80, 9), (191, 52, 9), (193, 31, 11), (266, 178, 12), (283, 188, 9),
        (100, 228, 9), (90, 236, 7), (61, 196, 10),
    ]:
        sedge(p, rng, x, y, 8, site.grasses, n, cat=True)
    for x, y, w, h, z in [(131, 85, 10, 6, 3), (141, 89, 15, 6, 4), (147, 79, 7, 4, 2),
                           (185, 46, 9, 5, 3), (135, 194, 13, 6, 3), (138, 210, 9, 5, 3),
                           (192, 219, 10, 6, 1), (200, 218, 12, 6, 1), (197, 21, 9, 5, 1)]:
        stone(p, rng, x, y, w, h, z, moss=True)
    for x, y, b in [(155, 20, False), (165, 26, True), (173, 29, False), (169, 94, False),
                    (144, 137, False), (180, 136, False), (140, 174, True), (178, 202, False),
                    (164, 212, True), (169, 219, False)]:
        marsh_lily(p, x, y, bloom=b)
    # Stakes weathered from marked flood levels frame the working span without
    # erecting railings across a passable transition.
    for x, y in [(126, 113), (193, 113), (128, 126), (191, 126)]:
        p.line((x - 1, y, x + 3, y + 2), fill="#51483b", width=2)
        p.line((x, y + 1, x, y - 5), fill="#a68961", width=2)
        p.line((x, y - 5, x + 1, y - 5), fill="#b9a375")
        p.point((x, y - 2), fill="#614c36")
    for x, y, s in [(18, 67, 10), (34, 61, 8), (26, 170, 10), (55, 216, 11), (31, 225, 12),
                    (66, 253, 11), (78, 257, 9), (248, 212, 11), (263, 233, 9), (284, 245, 11),
                    (305, 234, 12), (299, 266, 9), (248, 40, 11), (267, 30, 10), (297, 68, 9)]:
        leaves(p, rng, x, y, site.grasses, s)


def crownpool_features(img, site, rng):
    p = ImageDraw.Draw(img)
    # Sunk stonework is part of the crown basin's retaining bank, not a route.
    for x, y, w, h, d in [
        (53, 35, 15, 9, 5), (57, 47, 17, 9, 4), (58, 56, 11, 6, 3),
        (74, 31, 16, 9, 4), (87, 29, 20, 9, 4), (107, 28, 18, 9, 4), (126, 29, 23, 9, 5),
        (146, 28, 18, 8, 5), (162, 26, 16, 7, 4), (180, 26, 17, 9, 4),
        (223, 28, 23, 9, 4), (255, 35, 16, 9, 3), (261, 45, 12, 7, 3),
        (258, 55, 15, 8, 2), (113, 85, 13, 6, 3), (128, 81, 17, 6, 4),
        (156, 87, 14, 7, 3), (111, 105, 10, 5, 1), (151, 106, 12, 7, 2),
        (62, 243, 18, 8, 2), (71, 250, 20, 8, 2), (84, 250, 17, 8, 2),
    ]:
        stone(p, rng, x, y, w, h, d, moss=True)
    for x, y, s in [(42, 63, 9), (51, 64, 9), (64, 72, 7), (92, 36, 9), (104, 38, 7),
                    (137, 32, 7), (220, 35, 9), (253, 54, 7), (250, 66, 8), (261, 68, 8),
                    (110, 112, 8), (125, 115, 8), (146, 112, 8), (160, 110, 11), (167, 102, 8)]:
        sedge(p, rng, x, y, 7, site.grasses, s, cat=True)
    for x, y, b in [(44, 44, True), (219, 22, False), (241, 48, False), (245, 56, True),
                    (119, 100, False), (144, 98, True), (147, 93, False)]:
        marsh_lily(p, x, y, bloom=b)

    # The shrine, eastern observatory stair and southwest hatch share flat
    # granite construction. Each remains approachable across its original land.
    for x, y, w, h in [(214, 109, 10, 5), (226, 112, 15, 6), (218, 118, 11, 4),
                        (231, 125, 12, 5), (219, 127, 8, 4), (213, 138, 12, 4),
                        (236, 148, 10, 4), (242, 155, 12, 5), (245, 176, 10, 5),
                        (73, 252, 15, 5), (70, 260, 8, 4), (74, 237, 10, 4)]:
        stone(p, rng, x, y, w, h, 1, moss=True)
    for x, y, s in [(12, 82, 12), (27, 68, 10), (12, 112, 10), (37, 106, 9), (60, 106, 10),
                    (6, 182, 9), (14, 211, 13), (27, 218, 9), (16, 227, 10), (40, 249, 10),
                    (54, 270, 8), (95, 260, 8), (101, 269, 12), (122, 280, 11), (207, 271, 14),
                    (226, 252, 12), (251, 230, 8), (268, 228, 8), (283, 241, 12), (304, 259, 15),
                    (309, 239, 10), (291, 195, 12), (307, 175, 9), (286, 133, 9), (300, 123, 12),
                    (277, 82, 13), (275, 92, 8), (304, 75, 12), (300, 61, 9), (55, 12, 13),
                    (173, 13, 13), (200, 8, 8), (227, 10, 15)]:
        leaves(p, rng, x, y, site.grasses, s)
    sedge(p, rng, 249, 185, 5, site.grasses, 7)


def mask_for(ground, symbols):
    mask = Image.new("1", (len(ground[0]) * TILE, len(ground) * TILE))
    pen = ImageDraw.Draw(mask)
    for y, row in enumerate(ground):
        for x, symbol in enumerate(row):
            if symbol in symbols:
                pen.rectangle((x * TILE, y * TILE, (x + 1) * TILE - 1, (y + 1) * TILE - 1), fill=1)
    return mask


def chamber_walls(img, ground, site, rng):
    shell = img.copy()
    p = ImageDraw.Draw(shell)
    shades = site.wall
    width, height = img.size
    for top in range(-2, height, 11):
        # Three authored courses wrap the rooms. Deep field stones draw back
        # from the rim, and the edge stones keep the collision silhouette.
        x = -rng.randrange(1, 17)
        while x < width:
            w = rng.randrange(11, 25)
            y = top + rng.choice((-1, 0, 0, 1))
            tx, ty = max(0, min(len(ground[0]) - 1, (x + w // 2) // TILE)), max(0, y // TILE)
            near = any(ground[min(len(ground) - 1, ty + dy)][nx] != "#"
                       for nx in range(max(0, tx - 1), min(len(ground[0]), tx + 2)) for dy in (0, 1))
            top_pigment = shades[rng.choice((3, 3, 4) if near else (2, 2, 3))]
            face = shades[rng.choice((2, 2, 3) if near else (1, 1, 2))]
            p.polygon([(x, y + 2), (x + 3, y), (x + w - 2, y),
                       (x + w - 1, y + 2), (x + w - 2, y + 7), (x + 1, y + 8)],
                      fill=face)
            p.polygon([(x + 2, y + 1), (x + 3, y), (x + w - 2, y),
                       (x + w - 1, y + 2), (x + w - 5, y + 3), (x + 2, y + 3)], fill=top_pigment)
            p.line((x + 1, y + 4, x + 1, y + 7), fill=top_pigment)
            p.line((x + 3, y + 7, x + w - 3, y + 7), fill=shades[1 if near else 0])
            if rng.random() < .55:
                chip = x + rng.randrange(4, w - 4)
                p.line([(chip - 1, y + 2), (chip, y + 5), (chip - 1, y + 6)], fill=shades[1])
                if near:
                    p.point((chip - 1, y + 2), fill=shades[4])
            x += w
    img.paste(shell, (0, 0), mask_for(ground, "#"))
    p = ImageDraw.Draw(img)
    for y, row in enumerate(ground[:-1]):
        for x, symbol in enumerate(row):
            if symbol != "#" or ground[y + 1][x] == "#":
                continue
            px, py = x * TILE, (y + 1) * TILE - 1
            p.line((px + 1, py - 3, px + rng.randint(8, 14), py - 3), fill=shades[3])
            p.line((px, py - 1, px + TILE - 1, py - 1), fill=shades[1])
            p.line((px, py, px + TILE - 1, py), fill=shades[0])
            if ground[y + 1][x] != "w":
                p.line((px, py + 1, px + TILE - 1, py + 1), fill=shades[1])


def paved_hall(img, name, ground, site, rng):
    floor = img.copy()
    p = ImageDraw.Draw(floor)
    width, height = img.size
    for top in range(8, height, 9):
        x = -rng.randrange(1, 14)
        while x < width:
            w = rng.randrange(9, 24)
            cx = min(width - 1, max(0, x + w // 2))
            material = site.trail if ground[min(height - 1, top) // TILE][cx // TILE] == "c" else site.land
            base = pick(material, 2.78 + tone(x, top) * .59 + rng.uniform(-.72, .72))
            shade = mix(base, material[0], .45)
            chip = mix(base, material[-1], .37)
            y = top + rng.choice((-1, 0, 0, 0, 1))
            p.polygon([(x + 1, y), (x + w - 2, y), (x + w - 1, y + 2), (x + w - 2, y + 6),
                       (x + 2, y + 6), (x, y + 3)], fill=base)
            p.line((x + 2, y, x + w - 3, y), fill=chip)
            p.line((x + 2, y + 7, x + w - 2, y + 7), fill=shade)
            if rng.random() < .49:
                scratch = x + rng.randrange(3, w - 3)
                p.line((scratch - 1, y + 4, scratch + 2, y + 4), fill=shade)
                p.point((scratch, y + 5), fill=chip)
            x += w

    if name == "meridian_well":
        # Original full circle calibration rings on the existing dry central
        # floor. Their edges are clipped at the chamber's actual waterways.
        point = (120, 68)
        for rx, ry in ((36, 20), (32, 17), (25, 13)):
            p.ellipse((point[0] - rx, point[1] - ry, point[0] + rx, point[1] + ry),
                      outline="#726c67" if rx == 32 else "#8b7b69")
        p.line((120, 53, 120, 119), fill="#7f766a")
        p.line((70, 68, 170, 68), fill="#7b7268")
        for x, y in ((85, 67), (154, 67), (120, 87), (120, 100), (120, 117)):
            p.polygon([(x - 2, y), (x, y - 2), (x + 2, y), (x, y + 2)], fill="#a89370")
    else:
        # Flush bronze gauge pins and bevelled stone channel covers indicate
        # the waterworks without suggesting a second bridge or elevated floor.
        for x, y in [(111, 102), (122, 103), (110, 138), (123, 139), (112, 167), (125, 168)]:
            p.line((x, y, x + 3, y), fill="#8b7962")
            p.point((x + 1, y - 1), fill="#b29a74")
    img.paste(floor, (0, 0), mask_for(ground, ".sc"))


def south_threshold(pen, warp, site):
    """Frame the room's real return tile inside the registered south wall."""
    x = warp["x"] * TILE + TILE // 2
    y = (warp["y"] + 1) * TILE
    shadow, rim, brick, face, worn = site.wall[:5]
    pen.polygon([(x - 6, y - 6), (x + 6, y - 6), (x + 8, y + 1), (x - 8, y + 1)], fill=face)
    pen.line((x - 5, y - 6, x + 5, y - 6), fill=worn)
    pen.polygon([(x - 7, y), (x + 7, y), (x + 9, y + 10), (x + 7, y + 15),
                 (x - 7, y + 15), (x - 9, y + 10)], fill=shadow)
    for side in (-1, 1):
        edge = x + side * 8
        pen.line((edge, y + 3, edge + side, y + 11), fill=brick, width=2)
        pen.line((edge + side * 2, y + 2, edge + side * 3, y + 8), fill=rim)
        pen.point((x + side * 4, y - 4), fill="#c0a47e")
    pen.line((x - 4, y + 1, x + 3, y + 1), fill=brick)
    pen.line((x - 6, y + 2, x + 5, y + 2), fill=rim)


def waterworks_features(img, name, return_warp, site, rng):
    p = ImageDraw.Draw(img)
    cold = name != "reedcrypt_intake"
    if name == "reedcrypt_intake":
        formations = [(39, 72, 14, 6, 3), (53, 69, 14, 7, 3), (61, 78, 10, 5, 2), (178, 69, 14, 7, 4),
                      (193, 74, 17, 7, 4), (204, 81, 12, 6, 2), (85, 133, 10, 5, 2), (150, 135, 12, 6, 3)]
        verdure = [(36, 68, 7), (73, 79, 8), (199, 91, 9), (171, 87, 8), (152, 161, 8), (97, 181, 7),
                    (60, 90, 6), (48, 121, 6)]
    elif name == "reedcrypt_reservoir":
        formations = [(85, 30, 19, 8, 4), (99, 33, 13, 7, 4), (149, 31, 18, 8, 4), (160, 36, 11, 7, 3),
                      (43, 51, 15, 8, 4), (51, 65, 14, 7, 3), (53, 126, 16, 8, 4), (66, 138, 12, 7, 3),
                      (190, 72, 17, 8, 3), (196, 116, 12, 6, 4), (187, 134, 15, 7, 4)]
        verdure = [(75, 46, 7), (166, 37, 9), (160, 55, 8), (60, 77, 9), (52, 106, 8), (82, 150, 8),
                    (153, 146, 7), (177, 130, 12), (182, 121, 9), (183, 74, 11), (172, 92, 10)]
    else:
        formations = [(45, 42, 16, 7, 4), (49, 52, 15, 7, 3), (78, 30, 18, 7, 3), (165, 30, 17, 8, 4),
                      (190, 42, 14, 7, 3), (197, 55, 16, 8, 4), (55, 114, 12, 6, 2), (68, 116, 10, 6, 3),
                      (172, 117, 11, 6, 3), (180, 120, 13, 7, 3)]
        verdure = [(43, 86, 8), (52, 110, 7), (86, 124, 7), (147, 128, 7), (169, 117, 10), (188, 102, 8)]
    for x, y, w, h, z in formations:
        stone(p, rng, x, y, w, h, z, moss=name != "meridian_well", cold=cold)
    for x, y, s in verdure:
        sedge(p, rng, x, y, 6, site.grasses, s)
    if name == "reedcrypt_intake":
        # Bronze low-level pressure fittings in the four water recesses.
        for x, y in [(34, 74), (202, 74), (83, 135), (153, 135)]:
            p.rectangle((x - 3, y - 2, x + 3, y + 3), fill="#273b41")
            p.line((x - 2, y - 2, x + 2, y - 2), fill="#977d59")
            p.line((x - 2, y + 2, x + 2, y + 2), fill="#5d6555")
            p.line((x, y - 1, x, y + 1), fill="#5f7e71")
    if name == "meridian_well":
        # The northerly water reads as deep liquid; very few subdued stars
        # repeat the orrery's single bright focal point above it.
        for x, y in [(55, 29), (77, 34), (96, 27), (146, 33), (156, 23), (167, 38), (182, 27)]:
            p.point((x, y), fill="#899aab")
            if x in (77, 156):
                p.line((x - 2, y + 1, x + 2, y + 1), fill="#5e6d8e")
    south_threshold(p, return_warp, site)


def paint(name, record):
    ground, encounters = record["ground"], record["encounters"]
    site = SITES[name]
    rng = Random(site.seed)
    width, height = TILE * len(ground[0]), TILE * len(ground)
    edges = [[water_distance(ground, x, y) for x in range(width)] for y in range(height)]
    img = Image.new("RGB", (width, height))
    img.putdata([field_color(name, ground, site, x, y, edges[y][x], rng)
                 for y in range(height) for x in range(width)])
    if site.wall:
        paved_hall(img, name, ground, site, rng)
        chamber_walls(img, ground, site, rng)
    mark_surfaces(img, name, ground, encounters, site, edges, rng)
    if name == "mirefen":
        mirefen_features(img, site, rng)
    elif name == "crownpool":
        crownpool_features(img, site, rng)
    else:
        waterworks_features(img, name, record["warps"][0], site, rng)
    return img.quantize(colors=192, dither=Image.Dither.NONE)


def crown_shrine():
    """A weathered treaty pedestal with an original carved jelly crown."""
    img = Image.new("RGBA", (64, 59))
    p = ImageDraw.Draw(img)
    rng = Random(3049)
    p.ellipse((8, 48, 58, 57), fill=(26, 40, 32, 112))
    stone(p, rng, 32, 47, 50, 10, 5, moss=True)
    stone(p, rng, 32, 41, 42, 9, 8, moss=True)
    p.polygon([(15, 38), (16, 19), (20, 10), (28, 5), (38, 6), (45, 10), (48, 20),
               (49, 39), (40, 45), (21, 44)], fill="#39453f")
    p.polygon([(17, 38), (19, 18), (23, 10), (30, 7), (38, 8), (43, 13), (45, 23),
               (45, 40), (40, 43), (24, 42)], fill="#6c7262")
    p.polygon([(19, 36), (21, 18), (25, 11), (31, 8), (39, 10), (42, 15),
               (40, 17), (23, 24), (22, 39)], fill="#8a8d71")
    p.line((19, 30, 21, 18, 25, 11, 31, 8), fill="#b0ab81")
    p.line((43, 16, 46, 24, 46, 40, 40, 43), fill="#4e5d51")
    p.line((19, 37, 23, 41, 39, 42), fill="#849262")
    p.arc((24, 18, 42, 38), 13, 174, fill="#536256")
    p.polygon([(24, 26), (25, 22), (29, 20), (31, 16), (34, 17), (37, 21), (41, 23),
               (42, 28), (39, 31), (28, 32), (24, 30)], fill="#4a574a")
    p.polygon([(26, 26), (28, 22), (31, 21), (32, 18), (36, 23), (39, 24), (40, 28),
               (38, 30), (29, 30)], fill="#79816a")
    p.line((27, 26, 28, 22, 31, 21), fill="#a1a389")
    p.point((29, 25), fill="#353e35")
    p.point((36, 25), fill="#353e35")
    p.line((30, 28, 34, 28), fill="#596b54")
    p.polygon([(25, 17), (26, 12), (29, 14), (32, 10), (35, 13), (37, 11), (39, 16),
               (35, 19), (29, 19)], fill="#765d3f")
    p.line((26, 15, 26, 12, 29, 14, 32, 10, 35, 13, 37, 11), fill="#cbb07b")
    p.point((32, 13), fill="#d5b677")
    p.point((37, 14), fill="#ad8d60")
    p.line((30, 36, 35, 36), fill="#aab486")
    p.point((32, 38), fill="#a1a47b")
    for x, y in ((14, 43), (18, 41), (45, 43), (50, 48), (10, 48), (12, 49)):
        leaves(p, rng, x, y, SITES["crownpool"].grasses, rng.randrange(4, 6))
    return img


def intake_gate():
    """The waiting bronze gate in its stone recess, on the existing entrance."""
    img = Image.new("RGBA", (42, 39))
    p = ImageDraw.Draw(img)
    p.ellipse((4, 32, 38, 38), fill=(17, 26, 32, 128))
    p.polygon([(4, 34), (5, 12), (11, 6), (18, 2), (27, 3), (35, 9), (37, 15),
               (37, 33), (31, 37), (9, 37)], fill="#333b42")
    p.polygon([(7, 31), (7, 13), (13, 6), (20, 3), (28, 5), (33, 10), (35, 16),
               (34, 31), (30, 35), (11, 35)], fill="#566065")
    p.line((8, 27, 8, 14, 13, 8, 19, 5, 27, 5), fill="#838984", width=2)
    p.line((31, 8, 34, 12, 36, 17, 35, 33), fill="#434d53", width=2)
    p.polygon([(12, 31), (12, 16), (16, 10), (21, 8), (27, 10), (31, 16),
               (31, 31), (27, 34), (16, 34)], fill="#1b2c36")
    p.line((13, 30, 13, 16, 17, 11, 22, 8, 27, 10, 31, 16, 31, 30), fill="#7a745b")
    for x, top in ((15, 16), (18, 12), (21, 11), (24, 12), (27, 14), (29, 17)):
        p.line((x, top, x, 31), fill="#72644c")
        p.line((x, top + 3, x, 24), fill="#9a815f")
    p.line((13, 19, 31, 19), fill="#87735a", width=2)
    p.line((13, 28, 31, 28), fill="#645b47", width=2)
    p.rectangle((19, 20, 23, 24), fill="#ad8b5c")
    p.point((21, 22), fill="#6a5542")
    for x, y in ((8, 15), (11, 10), (27, 6), (33, 12), (33, 27), (10, 29), (14, 33)):
        p.line((x, y, x + 2, y), fill="#737d70")
    return img


def watch_basin():
    """The watch basin's beacon rises out of the existing 1 x 1 footprint."""
    img = Image.new("RGBA", (40, 37))
    p = ImageDraw.Draw(img)
    p.ellipse((6, 28, 35, 35), fill=(22, 35, 39, 128))
    p.polygon([(6, 21), (33, 20), (33, 28), (30, 33), (10, 33), (6, 28)], fill="#45565b")
    p.line((11, 33, 29, 33), fill="#34474b")
    p.polygon([(8, 24), (13, 29), (18, 30), (18, 33), (11, 32), (8, 29)], fill="#7b8881")
    p.polygon([(25, 30), (31, 26), (33, 24), (33, 29), (29, 32), (25, 33)], fill="#32444c")
    p.ellipse((4, 15, 35, 28), fill="#3b5054")
    p.ellipse((4, 13, 35, 25), fill="#87978a")
    p.ellipse((8, 15, 31, 23), fill="#365d61")
    p.arc((6, 13, 33, 25), 198, 344, fill="#a4b1a0")
    p.arc((9, 17, 30, 22), 5, 161, fill="#639386")
    p.rectangle((16, 17, 23, 20), fill="#80937d")
    p.polygon([(17, 18), (18, 9), (21, 5), (22, 9), (22, 18)], fill="#947956")
    p.line((18, 16, 19, 9, 21, 5), fill="#c8a86d")
    p.polygon([(18, 11), (17, 8), (20, 3), (21, 1), (23, 5), (22, 9), (21, 12)], fill="#b37f52")
    p.line((20, 9, 20, 6, 21, 4, 22, 6), fill="#edbd73")
    p.point((20, 7), fill="#f5d68e")
    return img


def meridian_orrery():
    """A single-star bronze instrument, on the existing Well basin."""
    img = Image.new("RGBA", (62, 54))
    p = ImageDraw.Draw(img)
    p.ellipse((3, 43, 59, 52), fill=(21, 23, 36, 138))
    p.ellipse((4, 40, 57, 50), fill="#302e46")
    p.polygon([(8, 36), (53, 36), (55, 42), (49, 46), (13, 46), (7, 42)], fill="#48475c")
    p.line((9, 41, 16, 45, 45, 45, 53, 41), fill="#7a788a", width=2)
    p.ellipse((6, 28, 55, 44), fill="#72697a")
    p.ellipse((8, 29, 53, 41), fill="#9f8690")
    p.ellipse((11, 30, 50, 40), fill="#4b5279")
    p.arc((14, 31, 47, 38), 0, 180, fill="#788eac")
    p.ellipse((16, 7, 46, 39), outline="#5b4f54", width=3)
    p.ellipse((14, 5, 44, 37), outline="#b99a71", width=2)
    p.arc((13, 4, 44, 36), 179, 340, fill="#dbc095")
    p.ellipse((8, 16, 53, 27), outline="#7e6e66", width=2)
    p.arc((8, 16, 53, 27), 18, 169, fill="#c8a97a")
    p.line((30, 5, 30, 35), fill="#8d7868")
    p.line((30, 7, 30, 14), fill="#bea584")
    p.polygon([(30, 14), (32, 20), (37, 22), (32, 24), (30, 31), (28, 24), (23, 22), (28, 20)],
              fill="#afbdd6")
    p.line((30, 17, 30, 27), fill="#f0dfb4")
    p.line((26, 22, 34, 22), fill="#ded6c9")
    p.point((30, 22), fill="#fff0ca")
    for x, y in ((7, 35), (54, 35), (29, 42), (28, 6), (14, 25), (44, 33)):
        p.rectangle((x, y, x + 2, y + 1), fill="#c4a97e")
        p.point((x, y), fill="#e1c491")
    return img


def willows():
    """Pair of Mirefen willows with roots planted at the old tree footprints."""
    variants = {}
    site = SITES["mirefen"]
    for i in range(2):
        img = Image.new("RGBA", (76, 72))
        p = ImageDraw.Draw(img)
        rng = Random(884 + i * 17)
        p.ellipse((14, 60, 64, 70), fill=(19, 36, 34, 110))
        p.polygon([(22, 67), (27, 62), (32, 60), (33, 54), (35, 43), (32, 30), (28, 20),
                   (38, 19), (43, 35), (45, 45), (43, 54), (45, 60), (54, 63), (61, 66),
                   (55, 68), (47, 66), (41, 66), (36, 71), (33, 71), (34, 66), (30, 66)], fill="#49473a")
        p.polygon([(24, 66), (33, 62), (36, 57), (37, 44), (34, 32), (34, 26), (38, 29),
                   (40, 41), (40, 54), (38, 62), (34, 65), (30, 67)], fill="#806b48")
        p.line((27, 65, 33, 61, 35, 54, 36, 43, 33, 31), fill="#ae8958")
        p.line((36, 67, 38, 62, 39, 55, 41, 49), fill="#a38454")
        p.line((43, 60, 48, 63, 55, 64), fill="#927a52")
        p.line((40, 36, 43, 42, 44, 46, 43, 53), fill="#61533e")
        # Each tier is narrower than the one above it. The lower curtain
        # leaves air at the ground and lets the trunk read at an angle.
        masses = [(11, 27, 8, 12), (18, 17, 11, 14), (28, 13, 11, 12),
                  (37, 11, 12, 11), (47, 13, 11, 10), (56, 20, 12, 13), (63, 27, 10, 14),
                  (16, 35, 10, 12), (28, 29, 10, 12), (44, 32, 10, 13), (57, 34, 12, 11)]
        for x, y, rx, ry in masses:
            points = [(x - rx, y), (x - rx + 3, y - ry // 2), (x - 4, y - ry + 2),
                      (x + 3, y - ry), (x + rx - 2, y - ry // 2), (x + rx, y + 3),
                      (x + 4, y + ry - 2), (x - 2, y + ry), (x - rx + 2, y + ry // 2)]
            p.polygon(points, fill="#29483f")
        for j, (x, y, rx, ry) in enumerate(masses):
            color = pick(site.land, 2 + (len(masses) - j) / 5)
            p.polygon([(x - rx + 2, y - 2), (x - 4, y - ry + 3), (x + 3, y - ry + 1),
                       (x + rx - 4, y - ry // 2), (x + rx - 2, y + 1), (x + 4, y + ry // 2),
                       (x - 3, y + ry // 2 + 1)], fill=color)
            for k in range(11):
                dx = rng.randrange(-rx + 3, rx - 3)
                dy = rng.randrange(-ry // 2, ry // 4 + 2)
                bx, by = x + dx, y + dy
                if img.getpixel((bx, by))[3]:
                    tint = pick(site.land, 4 if j < 7 and k % 4 == 0 else 3)
                    p.line((bx, by, bx + rng.randrange(1, 4), by + k % 2), fill=tint)
        for j, (x, y, length) in enumerate([(13, 28, 23), (20, 23, 27), (25, 28, 23), (47, 29, 19),
                                           (55, 25, 29), (59, 27, 26), (64, 27, 21)]):
            lean = -(j % 3)
            p.line((x, y, x + lean, y + length // 2, x + lean - 2, y + length), fill="#345748")
            last_x, last_y = x + lean - 2, y + length
            p.line((last_x, last_y - 5, last_x, last_y), fill="#6d8154")
            for yy in range(y + 3, last_y, 4):
                xx = x + lean * (yy - y) // length
                p.line((xx - 2, yy - 1, xx, yy, xx + 2, yy - 1), fill="#607d54")
        leaves(p, rng, 24, 67, site.grasses, 6)
        leaves(p, rng, 53, 67, site.grasses, 7)
        variants[str(i + 1)] = img if i == 0 else img.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    return variants


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Compare original runtime art to a fresh draw.")
    args = parser.parse_args()
    records = world_masks()
    images = {name.replace("_", "-"): paint(name, record) for name, record in records.items()}
    images.update({"crown-shrine": crown_shrine(), "intake-gate": intake_gate(),
                   "watch-basin": watch_basin(), "meridian-orrery": meridian_orrery()})
    images.update({f"willow-{name}": img for name, img in willows().items()})
    for name, img in images.items():
        path = ROOT / "public/game/props" / f"world-wetland-{name}.png"
        output = BytesIO()
        img.save(output, "PNG", optimize=True)
        data = output.getvalue()
        if args.check:
            if path.read_bytes() != data:
                raise SystemExit(f"{path.name} differs from a fresh draw")
        else:
            path.write_bytes(data)
        print(f"{path.name}: {img.width} × {img.height}, {len(data):,} bytes")


if __name__ == "__main__":
    main()
