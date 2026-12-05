"""Original woodland art at 16 native pixels per tile.

The current registry supplies positions and encounter masks. Drawings and
pigments are defined here, with no source images or downloaded textures.
"""

from argparse import ArgumentParser
from io import BytesIO
from json import loads
from math import cos, hypot, pi, sin
from pathlib import Path
from random import Random
from subprocess import check_output

from PIL import Image, ImageDraw, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parents[1]
PROP_DIR = ROOT / "public/game/props"
TILE = 16

MOSS = ("#223e37", "#345744", "#557244", "#76924b", "#9ca65f")
GROVE = ("#21413c", "#355b45", "#547643", "#7e9951", "#a9b764")
CEDAR = ("#203f3f", "#2d5350", "#477157", "#68935f", "#a0ad6c")
AUTUMN = ("#513b35", "#784835", "#a3633b", "#c78440", "#e3ab57")
RUSSET = ("#4e3437", "#763f35", "#9d4b35", "#bb6340", "#d98a50")
BARK = ("#342b2c", "#513a31", "#77503a", "#9b6945", "#bf8b58")
PALE_BARK = ("#3c3631", "#5f4e3c", "#7d674b", "#a99468", "#c6af7c")
SLATE = ("#303b3c", "#485456", "#687377", "#87908b", "#b1ab96")


def world_masks():
    return loads(check_output(["node", "--input-type=module", "-e", """
        import { MAPS } from "./src/game/maps/registry.ts";
        import { encounterAt } from "./src/game/world/encounters.ts";
        const ids = ["grove", "briar_road", "wildwood", "briar_camp", "autumn_sanctuary"];
        console.log(JSON.stringify(Object.fromEntries(ids.map(id => {
          const map = MAPS[id];
          return [id, { ...map, encounterCue: map.ground.map((row, y) => Array.from(row, (tile, x) => {
            const encounter = encounterAt(map, x, y);
            return !!encounter?.rate && encounter.encounters.length > 0;
          })) }];
        }))));
    """], cwd=ROOT, text=True))


def rgba(size):
    return Image.new("RGBA", size)


def pigments(values):
    return tuple(tuple(bytes.fromhex(value.removeprefix("#"))) for value in values)


def blend(first, second, ratio):
    return tuple(round(a + (b - a) * ratio) for a, b in zip(first, second))


def smooth(value):
    return max(0, min(1, value))


def ramp(colors, ratio):
    index = min(len(colors) - 2, int(smooth(ratio) * (len(colors) - 1)))
    return blend(colors[index], colors[index + 1], round((smooth(ratio) * (len(colors) - 1) - index) * 4) / 4)


def polygon(center, radius, rng, points=10):
    """A ragged silhouette with anisotropic steps and no smooth antialiasing."""
    x, y = center
    w, h = radius
    return [
        (round(x + cos(angle) * w * (0.78 + rng.random() * 0.38)),
         round(y + sin(angle) * h * (0.81 + rng.random() * 0.31)))
        for angle in (2 * pi * i / points for i in range(points))
    ]


def crown(canvas, x, y, w, h, palette, rng, cedar=False):
    """Paint bunches individually, including cast shade between the leaves."""
    pad = 3
    extent = (2 * w + 2 * pad, 2 * h + 2 * pad)
    patch = rgba(extent)
    pen = ImageDraw.Draw(patch)
    center = w + pad, h + pad
    dark, shade, mid, light, tip = palette
    shape = (
        [(center[0], pad), (center[0] + w // 3, center[1] - h // 2),
         (center[0] + w * 3 // 4, center[1]), (center[0] + w - 1, 2 * h + 1),
         (center[0] + w // 3, 2 * h), (center[0], 2 * h + pad - 1),
         (center[0] - w // 3, 2 * h), (pad, 2 * h + 1),
         (center[0] - w * 3 // 4, center[1]), (center[0] - w // 3, center[1] - h // 2)]
        if cedar else polygon(center, (w, h), rng, 26)
    )
    pen.polygon(shape, fill=dark)
    if cedar:
        for spread_y in range(6, 2 * h - 1, 5):
            left = round(center[0] - w * (.16 + spread_y / (2 * h) * .81))
            right = 2 * center[0] - left
            pen.polygon([(left - rng.randrange(1, 4), spread_y + 2), (center[0], spread_y - 4),
                         (right + rng.randrange(1, 4), spread_y + 3), (right - 2, spread_y + 5),
                         (center[0], spread_y + 2), (left + 3, spread_y + 6)], fill=dark)
    # The front/lower rim carries small dark silhouettes. Brighter clusters
    # sit above and left of that rim, separated by narrow pockets of shadow.
    for _ in range(w * h // 32 + 14):
        fx = rng.uniform(-1, 1)
        fy = rng.uniform(-1, 1)
        if cedar and abs(fx) > 0.22 + (fy + 1) * 0.42:
            continue
        if not cedar and fx * fx + fy * fy > 0.93:
            continue
        cx = round(center[0] + fx * w)
        cy = round(center[1] + fy * h)
        rw = rng.randrange(3, 8)
        rh = rng.randrange(2, 6)
        strength = -fx * .20 - fy * .48 + rng.uniform(-.37, .37)
        fill = light if strength > .32 else mid if strength > -.02 else shade
        if cedar:
            pen.line((cx - rw, cy + 2, cx, cy - rh, cx + rw, cy + 1), fill=fill, width=2)
            pen.line((cx - rw + 2, cy + 3, cx, cy - 2, cx + rw - 2, cy + 3), fill=fill)
            pen.line((cx - rw + 1, cy + 1, cx - 1, cy - rh + 1), fill=mid if fill == shade else light)
        else:
            pen.polygon(polygon((cx, cy), (rw, rh), rng, 9), fill=fill)
            for _ in range(rw + 2):
                tx = cx + rng.randrange(-rw + 2, rw - 1)
                ty = cy + rng.randrange(-rh + 1, rh)
                if (tx - cx) ** 2 / rw ** 2 + (ty - cy) ** 2 / rh ** 2 > .92:
                    continue
                color = tip if strength > .36 and ty <= cy else light if strength > .03 else mid
                if rng.random() < .78:
                    pen.line((tx - 1, ty + 1, tx, ty, tx + 1, ty + 1), fill=color)
                    if strength > .36:
                        pen.point((tx + 1, ty + 2), fill=light)
    canvas.alpha_composite(patch, (x - center[0], y - center[1]))


def leaf_finish(image, palette, rng):
    """Small intact leaf bundles on the lit faces of overlapping branches."""
    original = image.copy()
    pixels = original.load()
    pen = ImageDraw.Draw(image)
    colors = pigments(palette)
    leaf_colors = {(*color, 255): index for index, color in enumerate(colors)}
    for _ in range(image.width * image.height // 19):
        x = rng.randrange(2, image.width - 2)
        y = rng.randrange(2, image.height - 2)
        tone = leaf_colors.get(pixels[x, y], -1)
        if tone < 2:
            continue
        # Layer clusters with scalloped edges and a brief accent facing light.
        color = blend(colors[tone], colors[4], .26 if tone == 2 else .22)
        shade = blend(colors[tone], colors[tone - 1], .36)
        for dx, dy, pigment in [(-1, 0, color), (0, -1, color), (1, 0, shade),
                                 (-1, 1, shade), (0, 1, shade)]:
            px, py = x + dx, y + dy
            if leaf_colors.get(pixels[px, py], -1) >= tone - 1:
                pen.point((px, py), fill=pigment)
        if tone == 3 and rng.randrange(4) == 0:
            pen.point((x, y - 1), fill=colors[4])


def tapered(pen, points, widths, colors):
    """Side-lit trunk or horizontal root following its own joints."""
    dark, shade, middle, light, highlight = colors
    for i, ((x1, y1), (x2, y2)) in enumerate(zip(points, points[1:])):
        a, b = widths[i], widths[i + 1]
        lean = max(1, abs(y2 - y1))
        horizontal = abs(x2 - x1) > lean * 2
        if horizontal:
            pen.polygon([(x1, y1 - a), (x2, y2 - b), (x2, y2 + b), (x1, y1 + a)], fill=dark)
            pen.polygon([(x1, y1 - a), (x2, y2 - b), (x2, y2), (x1, y1 + a // 3)], fill=middle)
            pen.line((x1, y1 - a + 1, x2, y2 - b + 1), fill=light)
            continue
        pen.polygon([(x1 - a, y1), (x2 - b, y2), (x2 + b, y2), (x1 + a, y1)], fill=dark)
        pen.polygon([(x1 - a + 1, y1), (x2 - b + 1, y2), (x2 + b // 2, y2), (x1 + a // 2, y1)], fill=shade)
        pen.polygon([(x1 - a * .82, y1), (x2 - b * .82, y2), (x2 + b * .08, y2), (x1 + a * .08, y1)], fill=middle)
        pen.line((x1 - a * .58, y1, x2 - b * .60, y2), fill=light, width=2 if a > 8 else 1)
        if max(a, b) > 6:
            pen.line((x1 - a * .48, y1, x2 - b * .48, y2), fill=highlight)


def bark_furrows(pen, x, y, width, height, rng, palette):
    for index in range(11):
        amount = (index - 5) / 6
        end = y + rng.randrange(0, 6)
        start = y - height + rng.randrange(0, max(2, height // 2))
        start_x = x + round(amount * width * .63)
        base_x = x + round(amount * width) + rng.randrange(-2, 2)
        vein = [(start_x, start), (start_x + 2, (start * 2 + end) // 3),
                (base_x - 1, (start + end * 2) // 3), (base_x, end)]
        pen.line(vein, fill=palette[1 if index % 3 == 0 else 3])
        if index % 3 == 0:
            pen.line([(a - 1, b) for a, b in vein], fill=palette[2])


def oak_trunk(pen):
    """Hand-shaped swell, forks, and seams for the century oaks."""
    deep, dark, medium, lit, rim = BARK
    pen.polygon([(63, 102), (69, 96), (75, 85), (74, 74), (70, 67), (61, 63), (51, 62),
                 (43, 58), (26, 48), (13, 48), (17, 41), (35, 45), (46, 49), (59, 55),
                 (73, 58), (74, 48), (71, 34), (78, 24), (93, 23), (99, 28), (91, 39),
                 (88, 48), (93, 52), (102, 47), (109, 37), (115, 32), (120, 35), (116, 41),
                 (108, 54), (100, 60), (91, 69), (92, 80), (94, 87), (101, 98), (109, 102),
                 (102, 105), (92, 102), (86, 99), (77, 103), (69, 103)], fill=deep)
    pen.polygon([(68, 99), (76, 88), (78, 79), (76, 72), (71, 62), (54, 59), (40, 54),
                 (29, 48), (36, 47), (48, 51), (66, 58), (76, 60), (79, 53), (78, 47),
                 (74, 35), (80, 26), (95, 27), (88, 37), (86, 49), (88, 56), (95, 54),
                 (103, 49), (112, 37), (117, 35), (114, 44), (105, 55), (95, 62),
                 (87, 70), (88, 84), (94, 92), (100, 101), (92, 101), (85, 95), (78, 98)], fill=dark)
    pen.polygon([(70, 98), (78, 88), (80, 76), (77, 68), (70, 61), (59, 58), (76, 59),
                 (82, 54), (82, 45), (78, 37), (82, 30), (89, 26), (91, 29), (86, 37),
                 (85, 45), (87, 56), (84, 64), (85, 74), (83, 85), (85, 93), (80, 95)], fill=medium)
    for stroke in [
        [(69, 98), (76, 90), (77, 86), (80, 82), (82, 70), (80, 64), (81, 55), (81, 45), (78, 36)],
        [(70, 63), (65, 60), (58, 60), (51, 55), (45, 54), (36, 49), (29, 48)],
        [(86, 65), (92, 60), (99, 57), (105, 51), (110, 46), (115, 37)],
        [(84, 75), (84, 84), (88, 90), (90, 96), (96, 100)],
    ]:
        pen.line(stroke, fill=lit)
    pen.line([(75, 92), (78, 86), (82, 81), (83, 72), (81, 66)], fill=rim)
    pen.line([(78, 49), (80, 44), (78, 39), (80, 35), (85, 30)], fill=rim)
    pen.line([(87, 68), (89, 66), (94, 64), (97, 60), (102, 57)], fill="#626747")
    for x, y in [(47, 53), (61, 58), (74, 91), (93, 97), (110, 46), (74, 97), (83, 84)]:
        pen.line((x - 2, y + 1, x, y, x + 2, y), fill="#78864e")
        pen.point((x + 1, y - 1), fill="#a2a365")


def tree(seed, season, form, broad=False):
    rng = Random(seed)
    leaves = {"grove": GROVE, "summer": MOSS, "cedar": CEDAR, "gold": AUTUMN, "red": RUSSET}[season]
    bark = PALE_BARK if form == "birch" else BARK
    size = (126, 106) if broad else (56, 70) if form == "cedar" else (62, 65)
    width, height = size
    center = width // 2 + (22 if broad else 0)
    foot = height - 3
    image = rgba(size)
    # Draw the further crown before the branching silhouette.
    if broad:
        for data in [(42, 35, 31, 20), (83, 37, 38, 23), (107, 32, 18, 18)]:
            crown(image, *data, leaves, rng)
    else:
        crown(image, center + 7, 28, width // 3, 18, leaves, rng, cedar=form == "cedar")
    pen = ImageDraw.Draw(image)
    if broad:
        oak_trunk(pen)
        pen.polygon([(81, 74), (84, 67), (88, 69), (89, 76), (86, 80), (83, 80)], fill="#352e2b")
        pen.line((81, 75, 84, 80, 88, 78), fill="#ab784c")
        branches = [(20, 36, 19, 11), (32, 34, 22, 13), (45, 26, 24, 16), (61, 22, 23, 17),
                    (80, 21, 22, 19), (102, 26, 23, 16), (113, 23, 12, 12)]
        for x, y, w, h in branches:
            crown(image, x, y, w, h, leaves, rng)
        # Short ribbons tied to the lower bough, in the three pact materials.
        if season == "grove":
            for x, y, ribbon in [(39, 55, "#ad7555"), (49, 59, "#75a298"), (58, 63, "#a6a367")]:
                pen.line((x, y, x, y + 5, x - 1, y + 11), fill="#c6ab76")
                pen.polygon([(x, y + 4), (x + 3, y + 5), (x + 2, y + 11), (x - 1, y + 10)], fill=ribbon)
                pen.point((x + 2, y + 5), fill="#e5c68e")
        for shift, end in [(-9, -29), (5, 24), (-2, -12)]:
            tapered(pen, [(center + shift, foot - 8), (center + end * .72, foot - 4),
                          (center + end, foot + 1)], [5, 3, 1], bark)
    else:
        foot_width = 5 if form == "birch" else 7
        turn = -3 if form == "birch" else 2
        tapered(pen, [(center, foot - 1), (center + turn, foot - 13), (center + turn - 3, foot - 31), (center + 2, 15)],
                [foot_width, 4, 3, 1], bark)
        if form == "birch":
            for offset in (4, 10, 16, 23):
                py = foot - offset
                pen.line((center - 5, py, center - rng.randrange(0, 3), py - 1), fill=bark[0])
        else:
            bark_furrows(pen, center, foot - 1, 4, 18, rng, bark)
        for delta in (-1, 1):
            tapered(pen, [(center + delta * 3, foot - 7), (center + delta * 6, foot - 3),
                          (center + delta * 11, foot + 1)], [3, 2, 1], bark)
        if form == "cedar":
            for y, w, h in [(40, 26, 17), (30, 23, 17), (21, 16, 15), (12, 11, 10)]:
                crown(image, center, y, w, h, leaves, rng, cedar=True)
        else:
            tapered(pen, [(center, foot - 17), (center - 8, foot - 22), (center - 17, foot - 32)], [4, 3, 1], bark)
            for x, y, w, h in [(16, 28, 16, 12), (29, 22, 21, 17), (46, 28, 13, 13), (23, 15, 16, 11)]:
                crown(image, x, y, w, h, leaves, rng)
    leaf_finish(image, leaves, rng)
    return image


def fern(pen, x, y, size, leaves, sign=1):
    dark, shade, mid, light, tip = leaves
    pen.line((x - 4, y + 1, x + 4, y + 1), fill=dark, width=2)
    for i in range(-2, 3):
        x1, y1 = x + sign * i * size // 3 + size // 5, y - size + abs(i) * size // 5
        x_mid, y_mid = round(x * .55 + x1 * .45), round(y * .55 + y1 * .45)
        pen.line((x, y, x_mid, y_mid, x1, y1 + 1), fill=shade, width=2)
        pen.line((x, y - 1, x_mid, y_mid, x1, y1), fill=light)
        for offset in (2, 4, 6, 8):
            if offset >= size:
                break
            amount = offset / size
            xx, yy = round(x + (x1 - x) * amount), round(y + (y1 - y) * amount)
            pen.line((xx - 3, yy - 1, xx, yy, xx + 2, yy - 2), fill=mid)
        pen.point((x1, y1), fill=tip)


def grass(pen, x, y, strength, leaves, rng):
    dark, shade, mid, light, tip = leaves
    pen.line((x - strength, y + 1, x + strength, y + 1), fill=dark)
    for dx in range(-strength, strength + 1, 2):
        top = y - rng.randrange(2, max(strength + 2, 4))
        wind = -1 if dx < 0 else 1
        pen.line((x + dx // 2, y, x + dx, top + 1, x + dx + wind, top), fill=mid)
        pen.point((x + dx + wind, top), fill=rng.choice((mid, light, tip)))


def pebble(pen, x, y, w, h, rng, moss=True, ochre=False):
    colors = ("#454439", "#5a594a", "#77745b", "#91886b", "#b0a27c") if ochre else SLATE
    dark, shade, mid, light, edge = colors
    pen.polygon([(x - 2, y + h - 1), (x + w + 1, y + h - 2), (x + w + 2, y + h + 1),
                 (x + w - 2, y + h + 2), (x, y + h + 1)], fill="#263b33")
    notch = min(4, 1 + w // 4)
    pen.polygon([(x, y + notch), (x + notch, y), (x + w - 3, y - 1),
                 (x + w, y + 2), (x + w - 1, y + h - 1), (x + w - 3, y + h),
                 (x + 1, y + h), (x - 1, y + h - 2)], fill=dark)
    pen.polygon([(x, y + notch), (x + notch, y), (x + w - 3, y - 1), (x + w - 1, y + 2),
                 (x + w - 3, y + h - 3), (x + 3, y + h - 2), (x, y + h - 3)], fill=mid)
    pen.line((x + 1, y + notch, x + notch, y, x + w - 4, y - 1), fill=light)
    pen.line((x + w - 3, y + h - 3, x + w - 4, y + h), fill=shade)
    if w > 9:
        pen.line((x + 3, y + 1, x + w - 7, y, x + w - 6, y + 2), fill=edge)
    if moss:
        for i in range(3):
            px = x + rng.randrange(2, w - 1)
            pen.line((px - 1, y + 1, px, y + 1 + i // 2), fill=rng.choice(("#65714d", "#879157", "#a1a368")))


def flat_slate(pen, x, y, width, height, rng):
    """A worn paver level with the trail, with dirt showing through its joints."""
    notch = rng.randrange(1, 4)
    right, bottom = x + width, y + height
    pen.polygon([(x, y + 2), (x + notch, y), (right - 3, y - 1),
                 (right, y + 1), (right - 2, bottom), (x + 1, bottom)], fill="#5e5645")
    top = rng.choice(("#8b7e62", "#93836a", "#8a7d67", "#a08a6e"))
    pen.polygon([(x, y + 2), (x + notch, y), (right - 3, y - 1),
                 (right - 1, y + 2), (right - 3, bottom - 1), (x + 1, bottom - 1)], fill=top)
    pen.line((x + 2, y + 1, x + notch + 1, y, right - 4, y - 1), fill="#aa977a")
    if width >= 12:
        pen.line((x + 5, y + 2, x + 7, y + 3, x + 9, y + 2), fill="#766953")


def fungi(pen, x, y, kind):
    shadow, mid, light = (("#593a35", "#a5624b", "#d0a270") if kind == 0 else
                          ("#685c48", "#a79168", "#dcc398"))
    pen.line((x, y - 3, x, y + 1), fill="#8b7e61")
    pen.polygon([(x - 4, y - 2), (x - 2, y - 5), (x + 1, y - 5),
                 (x + 4, y - 3), (x + 3, y - 1), (x - 3, y - 1)], fill=shadow)
    pen.line((x - 3, y - 3, x - 1, y - 5, x + 2, y - 4), fill=mid, width=2)
    pen.point((x - 1, y - 4), fill=light)


def root_growth(pen, x, y, radius, rng, leaves, points):
    for end_x, end_y in points:
        i_x = round(x * .44 + end_x * .56) + rng.randrange(-6, 7)
        i_y = round(y * .52 + end_y * .48) + rng.randrange(-2, 4)
        side = 1 if end_x > x else -1
        vertices = [(x, y), (i_x, i_y), (end_x - side * 5, end_y + 2), (end_x, end_y)]
        pen.line([(px, py + 2) for px, py in vertices], fill=leaves[0], width=radius + 3)
        tapered(pen, vertices, [radius, max(2, radius // 2), 1, 1], BARK)
        for offset in (2, 9):
            fx = i_x + offset * side
            fy = i_y + offset // 3
            pen.line((fx - 3, fy, fx, fy - 1, fx + 2, fy), fill=leaves[2])


def edge_shadow(pen, x, y, w, h, color):
    pen.polygon([(x - w, y), (x - w // 2, y - h // 2), (x + w // 3, y - h // 2 - 1),
                 (x + w, y), (x + w + 5, y + h // 3), (x + w // 2, y + h),
                 (x - w // 3, y + h), (x - w, y + h // 2)], fill=color)


LANDSCAPES = {
    "grove": (
        ("243b35", "304c3c", "405e44", "54704b", "657d49", "7b8752"),
        ("493e31", "645238", "7d6645", "95774e", "ab8b5c"),
        GROVE,
    ),
    "wildwood": (
        ("202e32", "2b4140", "345347", "44624b", "557147", "657c4e"),
        ("414437", "565341", "736346", "897050", "9d815b"),
        CEDAR,
    ),
    "briar_camp": (
        ("303c33", "40533b", "546447", "626d4a", "768052", "8e8f58"),
        ("4d4334", "66563b", "846b48", "997a53", "aa8f60"),
        MOSS,
    ),
    "autumn_sanctuary": (
        ("403634", "554333", "6c4f36", "815e3b", "987643", "ab8249"),
        ("574c3c", "6c6049", "8b7755", "a28b61", "b99b6a"),
        AUTUMN,
    ),
}


def path_coverage(map_id, spec, size):
    mask = Image.new("L", size)
    pen = ImageDraw.Draw(mask)
    covered = {(cell["x"], cell["y"]) for cell in spec.get("overgrownPaths", [])}
    for y, row in enumerate(spec["ground"]):
        for x, tile in enumerate(row):
            if tile == "p" or (x, y) in covered:
                pen.rectangle((x * TILE, y * TILE, (x + 1) * TILE - 1, (y + 1) * TILE - 1), fill=255)
    if map_id == "grove":
        pen.polygon([(42, 91), (58, 82), (79, 83), (111, 77), (148, 76), (181, 88),
                     (206, 95), (255, 99), (255, 137), (196, 135), (171, 137),
                     (127, 143), (96, 138), (69, 129), (43, 125)], fill=255)
        pen.line((128, 212, 130, 186, 137, 169, 143, 149, 146, 130), fill=165, width=13)
    if map_id == "wildwood":
        # The southeast edge of the crossroads has been worn by travel to
        # the actual camp exit. Keep the rest of the clearing subdued.
        pen.line([(268, 151), (285, 154), (313, 160), (351, 166)], fill=207, width=15)
    if map_id == "briar_camp":
        pen.polygon([(0, 128), (38, 108), (65, 102), (90, 82), (117, 71), (152, 72), (165, 78),
                     (197, 74), (216, 85), (239, 103), (237, 134), (219, 151), (180, 164), (149, 176),
                     (120, 170), (90, 151), (62, 148), (26, 153), (0, 151)], fill=222)
    if map_id == "autumn_sanctuary":
        pen.polygon([(115, 47), (129, 40), (177, 40), (191, 51), (180, 76), (155, 92), (131, 87)], fill=255)
    return mask.filter(ImageFilter.GaussianBlur(5))


def shade_at(x, y, key):
    grain = sin(x * 2.7 + y * 1.4 + sin(y * .31) * 4) + cos(y * 2.51 - x * 1.39) * .5
    patch = sin(x * .13 + sin(y * .042) * 3) * cos(y * .10 + x * .024)
    light = .56 + patch * .13 + grain * .021 + sin(x * .06 - y * .038) * .08
    if key == "grove":
        light += .19 * (1 - hypot((x - 126) / 145, (y - 120) / 115))
    elif key == "wildwood":
        light -= .20 * max(.0, (abs(x - 175) - 20) / 180)
    elif key == "briar_camp":
        light += .24 * (1 - hypot((x - 140) / 155, (y - 109) / 128))
    elif key == "autumn_sanctuary":
        light -= .13 * (1 - sin(y * .10 + x * .034))
    return light, patch, grain


def wear_marks(pen, x, y, rng, tone):
    dark, light = tone
    for dx, dy in [(1, -1), (7, 1), (-9, 3), (-2, 6)]:
        pen.line((x + dx, y + dy, x + dx + rng.randrange(1, 5), y + dy), fill=rng.choice((dark, light)))


def textured_landscape(map_id, spec, seed):
    rng = Random(seed)
    rows = spec["ground"]
    size = (len(rows[0]) * TILE, len(rows) * TILE)
    canvas = Image.new("RGB", size)
    pixels = canvas.load()
    path_pixels = path_coverage(map_id, spec, size).load()
    grass_tones, path_tones, leaves = LANDSCAPES[map_id]
    turf, tread = pigments(grass_tones), pigments(path_tones)
    for y in range(size[1]):
        for x in range(size[0]):
            light, patch, grain = shade_at(x, y, map_id)
            path = path_pixels[x, y] / 255
            edge = round(smooth((path - .34 + patch * .15 + grain * .07) * 1.85) * 6) / 6
            trail = ramp(tread, .57 + patch * .12 + grain * .022 + (light - .55) * .68)
            pixels[x, y] = blend(ramp(turf, light), trail, edge)
    pen = ImageDraw.Draw(canvas)
    for _ in range(size[0] * size[1] // 16):
        x = rng.randrange(2, size[0] - 3)
        y = rng.randrange(2, size[1] - 2)
        delta = rng.choice((-14, -8, -4, 4, 6, 11))
        clustered = tuple(max(0, min(255, value + delta)) for value in pixels[x, y])
        pen.line((x, y, x + rng.randrange(1, 4), y), fill=clustered)

    for obj in spec["objects"]:
        if not (obj["id"].startswith("sanctuary_tree_") or obj["id"][:1] in ("g", "w") and obj["id"][1:].isdigit()):
            continue
        x = round((obj["x"] + 1) * TILE)
        y = round((obj["y"] + 2) * TILE)
        edge_shadow(pen, x + 3, y, rng.randrange(13, 22), rng.randrange(6, 12), turf[1])
        edge_shadow(pen, x + 1, y - 3, 11, 5, turf[0])
        for dx, dy in [(-11, 1), (11, 1), (16, 4), (-14, -2)]:
            fern(pen, x + dx, y + dy, rng.randrange(6, 10), leaves)

    for y, row in enumerate(rows):
        for x, symbol in enumerate(row):
            xx, yy = x * TILE, y * TILE
            if spec["encounterCue"][y][x]:
                for _ in range(rng.randrange(1, 4)):
                    px = xx + rng.randrange(4, 12)
                    py = yy + rng.randrange(6, 14)
                    grass(pen, px, py, rng.randrange(3, 5), MOSS if map_id == "autumn_sanctuary" else leaves, rng)
            elif symbol == "p":
                if rng.random() < .32:
                    wear_marks(pen, xx + 8, yy + rng.randrange(1, 13), rng,
                               (tread[2], tread[3] if map_id == "wildwood" else tread[4]))
            elif rng.random() < .39 and path_pixels[xx + 7, yy + 7] < 65:
                for _ in range(rng.randrange(1, 4)):
                    px = xx + rng.randrange(3, 13)
                    py = yy + rng.randrange(5, 13)
                    grass(pen, px, py, 2, leaves[:4] + (leaves[3],), rng)
    return canvas


def grove_ground(spec):
    img = textured_landscape("grove", spec, 71)
    pen, rng = ImageDraw.Draw(img), Random(271)
    # Pact oak roots follow the fold beside the upper clearing. Leave the
    # starter approaches and the eastern exit as the existing open ground.
    edge_shadow(pen, 205, 71, 47, 15, "#35533d")
    edge_shadow(pen, 200, 77, 36, 11, "#2a443b")
    root_growth(pen, 199, 77, 6, rng, GROVE, [(242, 86), (223, 96), (172, 89), (160, 72), (220, 60)])
    root_growth(pen, 232, 25, 3, rng, GROVE, [(251, 33), (233, 49), (216, 35)])
    for x, y, size in [(17, 55, 12), (23, 64, 9), (192, 61, 12), (178, 78, 10), (219, 73, 13),
                       (231, 93, 11), (192, 93, 8), (18, 104, 12), (54, 141, 8), (186, 144, 9),
                       (230, 151, 11), (49, 161, 12), (61, 172, 10), (31, 177, 12), (185, 184, 9),
                       (213, 193, 14), (226, 190, 10), (34, 199, 10), (64, 216, 12)]:
        fern(pen, x, y, size, GROVE, rng.choice((-1, 1)))
    for x, y, width, height in [(35, 76, 11, 5), (54, 72, 8, 4), (172, 64, 11, 6), (185, 68, 9, 5),
                               (237, 91, 13, 7), (73, 150, 9, 5), (181, 164, 10, 5), (215, 181, 13, 6),
                               (229, 177, 8, 6), (21, 189, 11, 5), (74, 199, 8, 4), (178, 201, 10, 5)]:
        pebble(pen, x, y, width, height, rng, ochre=True)
    for x, y in [(166, 77), (172, 79), (231, 87), (34, 153), (42, 159), (222, 166), (208, 200)]:
        fungi(pen, x, y, rng.randrange(2))
    # Flat slate and tiny ground flowers bridge the main play space and
    # the surrounding understory without framing a second false route.
    for x, y, scale in [(71, 137, 11), (96, 143, 8), (164, 140, 13), (155, 151, 8), (115, 158, 6)]:
        pebble(pen, x, y, scale, 4, rng, moss=False, ochre=True)
    for x, y in [(33, 84), (44, 96), (56, 148), (83, 154), (211, 143), (228, 99), (180, 181), (63, 195)]:
        pen.line((x - 2, y + 2, x, y, x + 3, y + 2), fill="#6f874e")
        pen.point((x, y - 1), fill="#decea9")
        pen.point((x + 2, y), fill="#c5ac86")
    return img


def road_overlay(spec):
    rng = Random(329)
    img = rgba((20 * TILE, 28 * TILE))
    shade = rgba(img.size)
    shadow = ImageDraw.Draw(shade)
    for obj in spec["objects"]:
        if obj["id"][:1] == "b" and obj["id"][1:].isdigit():
            x, y = (obj["x"] + 1) * TILE, (obj["y"] + 2) * TILE
            edge_shadow(shadow, x + 4, y, 21, 11, (31, 54, 45, 118))
    for x, y, w, h in [(78, 133, 38, 14), (244, 161, 38, 11), (116, 200, 20, 13),
                        (225, 342, 36, 15), (117, 316, 30, 13), (220, 388, 32, 16),
                        (104, 381, 32, 22), (240, 413, 33, 26), (116, 245, 29, 8)]:
        edge_shadow(shadow, x, y, w, h, (33, 54, 44, 80))
    img.alpha_composite(shade)
    pen = ImageDraw.Draw(img)
    # Clusters hug the wooded shoulders and change with each roadside site.
    for x, y, spread, palette in [(79, 131, 19, CEDAR), (79, 185, 15, MOSS), (111, 202, 13, MOSS),
                                   (234, 215, 17, MOSS), (226, 242, 20, MOSS), (110, 270, 18, MOSS),
                                   (231, 276, 16, CEDAR), (112, 309, 19, MOSS), (229, 333, 22, CEDAR),
                                   (103, 365, 16, GROVE), (217, 378, 12, MOSS), (136, 402, 16, GROVE),
                                   (238, 411, 21, CEDAR), (117, 424, 16, MOSS), (204, 435, 14, MOSS),
                                   (83, 67, 15, CEDAR), (239, 50, 13, MOSS), (234, 115, 12, GROVE),
                                   (132, 88, 12, MOSS), (231, 88, 17, CEDAR), (104, 51, 16, GROVE)]:
        for _ in range(rng.randrange(4, 8)):
            px = x + rng.randrange(-spread, spread + 1)
            py = y + rng.randrange(-spread // 2, spread // 2 + 2)
            if spec["ground"][py // TILE][px // TILE] == "p":
                continue
            which = rng.randrange(4)
            if which < 2:
                fern(pen, px, py, rng.randrange(6, 13), palette, rng.choice((-1, 1)))
            elif which == 2:
                grass(pen, px, py, rng.randrange(3, 6), palette, rng)
            else:
                pebble(pen, px, py, rng.randrange(6, 13), rng.randrange(4, 7), rng, ochre=True)
    # Resting at the same coordinates as the real wet-weather habitat.
    for x, y, w, h in [(121, 307, 11, 5), (128, 312, 12, 6), (135, 314, 13, 7), (146, 310, 8, 4),
                       (113, 317, 9, 6), (123, 321, 14, 5), (143, 323, 10, 5)]:
        pebble(pen, x, y, w, h, rng)
    for x, y, length in [(122, 317, 7), (134, 315, 5), (143, 319, 9), (131, 323, 8), (120, 311, 6)]:
        pen.line((x, y, x + length, y), fill="#557e78")
        pen.line((x + 2, y, x + length - 2, y), fill="#7eaaa0")
    # Exposed, decaying cedar root with lichen and small shelf fungi.
    root_growth(pen, 232, 338, 6, rng, CEDAR, [(210, 345), (207, 352), (224, 362), (239, 355), (254, 343)])
    for x, y in [(222, 344), (225, 348), (239, 343), (244, 344), (248, 341)]:
        fungi(pen, x, y, rng.randrange(2))
    # Wheel wear and rain soften selected shoulders with separate edges
    # and intermittent marks. The uninterrupted middle remains walkable.
    for x, y, w, h in [(152, 47, 7, 6), (195, 95, 10, 8), (188, 128, 6, 7),
                       (150, 185, 12, 14), (164, 236, 8, 10), (189, 261, 10, 7),
                       (151, 306, 9, 12), (171, 350, 7, 10), (168, 372, 12, 9), (197, 412, 8, 8)]:
        pen.polygon([(x - w, y - 2), (x - 3, y - h), (x + 3, y - h + 2),
                     (x + w, y - 3), (x + w - 1, y + h - 3), (x + 3, y + h),
                     (x - 5, y + h - 2), (x - w + 1, y + 3)], fill=(86, 76, 60, 122))
        for _ in range(8):
            xx = x + rng.randrange(-w + 2, w - 1)
            yy = y + rng.randrange(-h + 2, h - 1)
            pen.line((xx, yy, xx + rng.randrange(1, 4), yy), fill=rng.choice(
                ((127, 112, 81, 136), (90, 105, 86, 116), (155, 134, 97, 104))))
    for x, y in [(151, 190), (154, 195), (163, 231), (154, 310), (157, 313), (166, 376), (190, 414)]:
        pen.line((x, y, x + 2, y - 1, x + 5, y - 1), fill=(116, 130, 111, 151))
        pen.line((x + 1, y + 1, x + 4, y), fill=(106, 106, 86, 183))
    for y in range(11, img.height, 11):
        row = spec["ground"][y // TILE]
        road = [x for x, surface in enumerate(row[:14]) if surface == "p"]
        x = round((sum(road) / len(road) + .5) * TILE)
        for x_offset in (-6, 6):
            if rng.random() < .83:
                px = x + x_offset + rng.randrange(-4, 5)
                py = y + rng.randrange(-4, 5)
                pen.line((px, py, px - 1, py + 4), fill=(99, 77, 51, rng.randrange(49, 87)))
                pen.point((px + 2, py + 3), fill=(192, 157, 103, 95))
    return img


def wildwood_ground(spec):
    img = textured_landscape("wildwood", spec, 472)
    pen, rng = ImageDraw.Draw(img), Random(473)
    for x, y, radius, ends in [
        (143, 126, 5, [(114, 134), (121, 151), (154, 143), (163, 134)]),
        (207, 252, 5, [(177, 253), (188, 272), (220, 271), (235, 256)]),
        (108, 23, 4, [(83, 31), (89, 47), (123, 46), (133, 31)]),
    ]:
        root_growth(pen, x, y, radius, rng, CEDAR, ends)
    for x, y, extent in [(150, 66, 15), (190, 83, 11), (130, 103, 15), (122, 139, 13),
                         (192, 138, 10), (151, 178, 11), (190, 170, 11), (137, 198, 17),
                         (190, 211, 15), (130, 247, 19), (219, 267, 18), (143, 285, 10),
                         (134, 315, 20), (221, 333, 18), (77, 52, 13), (125, 57, 12),
                         (288, 154, 15), (319, 170, 16), (327, 145, 9), (30, 144, 14)]:
        for _ in range(5):
            px = x + rng.randrange(-extent, extent)
            py = y + rng.randrange(-extent // 2, extent // 2)
            if spec["ground"][py // TILE][px // TILE] == "p":
                continue
            if rng.random() < .6:
                fern(pen, px, py, rng.randrange(7, 14), CEDAR, rng.choice((-1, 1)))
            elif rng.random() < .6:
                fungi(pen, px, py, rng.randrange(2))
            else:
                pebble(pen, px, py, rng.randrange(7, 14), rng.randrange(4, 7), rng)

    # Shale chips recur around the existing cave approach and the crossing.
    for a, b, w, h in [(105, 62, 13, 4), (113, 54, 10, 5), (98, 49, 13, 5), (88, 42, 10, 6),
                       (150, 160, 8, 5), (168, 148, 12, 6), (176, 153, 9, 5), (170, 180, 12, 6),
                       (160, 201, 8, 5), (171, 228, 11, 5), (175, 273, 9, 4), (162, 297, 11, 5)]:
        pebble(pen, a, b, w, h, rng, moss=rng.random() < .6)
    return img


def leaf(pen, x, y, rng):
    edge, top = rng.choice((
        ("#784937", "#a86743"), ("#835136", "#bc8845"), ("#a06439", "#c39758"), ("#513b35", "#985a42"),
    ))
    direction = rng.choice((-1, 1))
    pen.polygon([(x, y), (x + 2 * direction, y - 2), (x + 4 * direction, y - 1),
                 (x + 4 * direction, y + 1), (x + direction, y + 1)], fill=edge)
    pen.point((x + 2 * direction, y - 1), fill=top)


def autumn_ground(spec):
    img = textured_landscape("autumn_sanctuary", spec, 1291)
    pen, rng = ImageDraw.Draw(img), Random(1292)
    for x, y, radius, count in [(80, 54, 29, 38), (195, 63, 24, 33), (250, 55, 26, 42),
                                 (100, 92, 24, 37), (218, 110, 28, 44), (92, 136, 22, 34),
                                 (241, 152, 26, 43), (151, 181, 24, 36), (234, 213, 28, 48),
                                 (66, 203, 35, 48), (111, 221, 20, 37), (260, 231, 29, 36),
                                 (114, 50, 14, 33), (166, 91, 18, 37), (210, 139, 18, 27)]:
        for _ in range(count):
            px = x + rng.randrange(-radius, radius + 1)
            py = y + rng.randrange(-radius // 2, radius // 2)
            leaf(pen, px, py, rng)
        for _ in range(4):
            xx = x + rng.randrange(-radius, radius + 1)
            yy = y + rng.randrange(-radius // 2, radius // 2)
            if rng.random() < .5:
                pebble(pen, xx, yy, rng.randrange(7, 13), rng.randrange(4, 7), rng, moss=False, ochre=True)
            else:
                fern(pen, xx, yy, rng.randrange(6, 10), ("#493d36", "#60523b", "#827143", "#a18b50", "#b69b60"))
    # Irregular slate aprons focus the actual manor approach and lantern.
    for x, y, w, h in [(137, 66, 11, 6), (148, 66, 11, 6), (160, 65, 14, 6), (173, 67, 10, 5),
                       (141, 74, 15, 6), (156, 74, 12, 7), (168, 75, 11, 5), (138, 86, 10, 5),
                       (149, 83, 18, 7), (165, 84, 12, 6), (149, 92, 10, 6), (159, 93, 15, 6),
                       (155, 103, 19, 7), (147, 112, 12, 6), (142, 122, 17, 6),
                       (234, 144, 12, 5), (239, 150, 12, 6), (250, 148, 9, 5), (232, 152, 7, 5)]:
        flat_slate(pen, x, y, w, h, rng)
    return img


def camp_ground(spec):
    img = textured_landscape("briar_camp", spec, 774)
    pen, rng = ImageDraw.Draw(img, "RGBA"), Random(775)
    # Occupied ground shows wheel spacing, dropped kindling and a fire ring
    # on the fire prop's real square. Slack lines avoid inviting interaction.
    for x, y, short in [(41, 134, 8), (54, 128, 10), (70, 123, 9), (82, 120, 8),
                         (96, 115, 11), (105, 112, 8), (170, 104, 9), (183, 106, 8)]:
        for yy in (y, y + 6):
            pen.line((x, yy, x + short, yy - 2), fill="#675039")
            pen.line((x + 2, yy + 1, x + short - 3, yy), fill="#a18453")
    edge_shadow(pen, 137, 108, 21, 7, "#564836")
    for x, y, w, h in [(118, 111, 9, 5), (125, 116, 9, 5), (135, 116, 10, 5), (145, 115, 9, 5),
                       (153, 111, 6, 5), (116, 106, 8, 5), (152, 103, 7, 4), (97, 135, 10, 5)]:
        pebble(pen, x, y, w, h, rng, moss=False, ochre=True)
    for x, y, w, h in [(43, 86, 22, 10), (81, 57, 29, 11), (204, 77, 27, 12), (230, 108, 28, 13),
                        (244, 180, 31, 11), (197, 193, 21, 9), (168, 213, 24, 11), (85, 192, 28, 10),
                        (57, 160, 18, 11)]:
        edge_shadow(pen, x, y, w, h, (53, 67, 49, 92))
        for _ in range(7):
            px = x + rng.randrange(-w, w)
            py = y + rng.randrange(-h, h)
            if rng.random() < .6:
                fern(pen, px, py, rng.randrange(7, 14), MOSS, rng.choice((-1, 1)))
            elif rng.random() < .5:
                pebble(pen, px, py, rng.randrange(6, 15), rng.randrange(4, 8), rng, ochre=True)
            else:
                fungi(pen, px, py, rng.randrange(2))
    for x, y in [(79, 111), (100, 96), (164, 99), (186, 130)]:
        pen.polygon([(x - 4, y), (x + 7, y - 1), (x + 9, y + 3), (x - 3, y + 4)], fill="#69543e")
        pen.line((x - 2, y, x + 7, y - 1), fill="#9d8258")
        pen.line((x + 1, y, x + 1, y + 3), fill="#b39c70")
        pen.line((x + 5, y, x + 5, y + 3), fill="#b39c70")
        pen.point((x + 6, y + 1), fill="#c5a878")
    return img


def ruin_entry():
    """The low, fractured Ashenbarrow mouth faces its existing approach."""
    img = rgba((56, 41))
    pen, rng = ImageDraw.Draw(img), Random(581)
    edge_shadow(pen, 29, 33, 24, 5, (34, 42, 39, 160))
    silhouette = [(3, 33), (5, 24), (9, 22), (12, 15), (19, 13), (23, 6), (34, 4),
                  (40, 11), (47, 14), (47, 22), (51, 26), (54, 35), (48, 39),
                  (37, 39), (31, 37), (18, 39), (8, 38)]
    pen.polygon(silhouette, fill="#303d42")
    pen.polygon([(5, 29), (10, 24), (11, 17), (19, 14), (24, 7), (31, 5), (37, 8),
                 (42, 14), (49, 16), (48, 23), (43, 25), (29, 19), (13, 27)], fill="#6b7574")
    pen.polygon([(6, 30), (14, 26), (17, 18), (25, 16), (31, 11), (40, 13), (43, 18),
                 (49, 21), (50, 30), (45, 37), (38, 38), (15, 37)], fill="#515c61")
    for x, y, w, h in [(8, 25, 10, 7), (10, 18, 12, 6), (17, 14, 9, 6),
                       (23, 9, 16, 8), (42, 18, 7, 8), (43, 26, 9, 9),
                       (5, 32, 11, 6), (14, 29, 9, 8), (39, 32, 12, 6)]:
        pebble(pen, x, y, w, h, rng, moss=False)
    pen.polygon([(20, 35), (20, 26), (23, 21), (29, 18), (36, 17), (42, 22),
                 (43, 34), (38, 36), (27, 36)], fill="#354548")
    pen.polygon([(23, 35), (24, 26), (28, 22), (36, 20), (40, 24), (41, 34),
                 (34, 36), (27, 36)], fill="#202f39")
    pen.polygon([(26, 34), (26, 27), (29, 24), (36, 22), (39, 25), (39, 33)], fill="#151f28")
    pen.line((20, 28, 21, 23, 28, 19, 36, 17, 40, 19), fill="#adab94")
    pen.line((22, 37, 30, 35, 40, 36), fill="#8c9683")
    pen.line((26, 32, 33, 31, 38, 31), fill="#354752")
    pen.line((31, 29, 37, 28), fill="#34424b")
    for x, y, size in [(9, 34, 7), (12, 24, 6), (45, 34, 8), (8, 38, 6), (38, 12, 6)]:
        fern(pen, x, y, size, CEDAR)
    for a, b in [(21, 14), (30, 8), (39, 16)]:
        pen.line((a - 1, b, a + 3, b - 1, a + 4, b + 1), fill="#748a55")
    return img


def cart():
    """A trade cart with a broken shaft and a grounded iron-bound wheel."""
    img = rgba((46, 34))
    pen = ImageDraw.Draw(img)
    edge_shadow(pen, 25, 29, 15, 3, (29, 40, 35, 140))
    # Shafts are on the ground. Near axle has twisted, leaving one wheel upright.
    for stroke, color, width in [
        ((6, 28, 19, 22, 30, 23), "#4e3e33", 3),
        ((6, 27, 19, 21, 31, 22), "#8f6a45", 2),
        ((4, 33, 16, 26, 25, 24), "#533e32", 3),
        ((5, 32, 16, 25, 25, 23), "#c29765", 1),
    ]:
        pen.line(stroke, fill=color, width=width)
    pen.polygon([(8, 14), (23, 6), (40, 9), (42, 19),
                 (30, 26), (10, 23)], fill="#43332d")
    pen.polygon([(10, 14), (24, 7), (40, 10), (25, 17)], fill="#ac8455")
    pen.polygon([(12, 14), (24, 9), (37, 11), (25, 16)], fill="#57473b")
    pen.polygon([(10, 15), (25, 18), (40, 12), (40, 19),
                 (28, 25), (11, 22)], fill="#835a3d")
    for at in (0, 2, 4):
        pen.line((11, 16 + at, 25, 19 + at, 39, 13 + at), fill="#b68857")
        pen.point((13, 17 + at), fill="#d3ab6d")
    pen.line((11, 14, 24, 7, 39, 9), fill="#d0a36f")
    pen.line((25, 19, 25, 24), fill="#524739", width=2)
    pen.ellipse((27, 15, 44, 32), fill="#272e30", outline="#242f30", width=2)
    pen.ellipse((29, 17, 42, 30), fill="#4b3b30", outline="#9b7951", width=2)
    pen.ellipse((31, 19, 40, 28), fill="#444338")
    pen.line((32, 20, 38, 27), fill="#aa8052", width=2)
    pen.line((39, 21, 31, 26), fill="#8f744f")
    pen.ellipse((34, 22, 37, 25), fill="#d1b382")
    pen.arc((27, 15, 44, 32), 206, 304, fill="#89908a")
    return img


def camp_tent():
    img = rgba((56, 43))
    pen = ImageDraw.Draw(img)
    edge_shadow(pen, 34, 36, 22, 4, (44, 48, 36, 169))
    pen.polygon([(3, 36), (21, 7), (40, 5), (54, 25), (49, 34),
                 (27, 42), (16, 40)], fill="#4c3c32")
    pen.polygon([(6, 35), (23, 8), (42, 7), (51, 22), (47, 28), (29, 32)], fill="#978557")
    pen.polygon([(21, 8), (41, 6), (53, 26), (37, 29), (31, 20)], fill="#b99b64")
    pen.polygon([(7, 35), (22, 10), (36, 36), (27, 40), (13, 39)], fill="#7c6143")
    pen.polygon([(16, 37), (23, 19), (31, 37), (27, 40), (18, 39)], fill="#93734e")
    pen.line((23, 19, 23, 37, 25, 39), fill="#584637")
    pen.line((22, 23, 20, 31, 17, 37), fill="#ac8a58")
    pen.line((25, 24, 26, 29, 28, 35), fill="#af8d5c")
    pen.line((21, 30, 25, 30), fill="#d1ad78")
    pen.point((24, 31), fill="#d1ad78")
    pen.line((6, 35, 22, 9, 41, 7), fill="#d7b778", width=2)
    pen.line((9, 34, 23, 11, 37, 35, 48, 31), fill="#d0a775")
    pen.line((24, 10, 41, 8, 52, 26), fill="#5a5141")
    pen.line((21, 12, 25, 22, 40, 20, 45, 27), fill="#c1a06b")
    for x, y in [(16, 23), (37, 14), (40, 17), (26, 30), (41, 26)]:
        pen.line((x, y, x + 2, y + 1, x + 4, y), fill="#d1ad78")
    pen.polygon([(32, 13), (40, 12), (44, 19), (36, 21)], fill="#98624d")
    pen.line((34, 14, 40, 13, 42, 18), fill="#bc8d64")
    pen.line((10, 34, 1, 40), fill="#b59c72")
    pen.line((50, 27, 55, 35), fill="#91856b")
    pen.line((2, 38, 2, 42), fill="#796546")
    return img


def campfire():
    img = rgba((26, 30))
    pen = ImageDraw.Draw(img)
    pen.ellipse((2, 21, 24, 28), fill="#3d3d32")
    for path in [(4, 24, 21, 18), (5, 18, 21, 25), (5, 26, 20, 23)]:
        pen.line(path, fill="#754b36", width=3)
        x, y, _, _ = path
        pen.point((x, y), fill="#b48e58")
    pen.polygon([(8, 22), (6, 17), (8, 13), (9, 16), (11, 12), (10, 7), (13, 2),
                 (14, 9), (18, 13), (20, 10), (21, 17), (19, 22), (15, 25), (10, 24)], fill="#a4533b")
    pen.polygon([(9, 21), (8, 17), (11, 17), (12, 13), (13, 8), (14, 13), (17, 16),
                 (19, 15), (18, 21), (15, 24), (11, 23)], fill="#e68c42")
    pen.polygon([(10, 21), (13, 19), (14, 15), (17, 21), (15, 24), (11, 23)], fill="#ffce6c")
    pen.line((12, 22, 14, 20, 15, 22), fill="#ffe5a0")
    pen.point((19, 6), fill="#e3af63")
    return img


def manor_entry():
    """Ashvale's original single-floor gatehouse and ironbound entry."""
    img = rgba((88, 66))
    pen, rng = ImageDraw.Draw(img), Random(882)
    edge_shadow(pen, 45, 58, 40, 6, (52, 40, 37, 172))
    wall = [(6, 26), (79, 23), (82, 52), (76, 58), (55, 61), (29, 60), (10, 57)]
    pen.polygon(wall, fill="#504247")
    pen.polygon([(10, 27), (77, 24), (78, 49), (70, 55), (51, 58), (29, 57), (10, 53)], fill="#80694e")
    pen.polygon([(13, 30), (75, 28), (76, 46), (56, 51), (27, 52), (12, 50)], fill="#9e7c57")
    ROOF_DARK, ROOF_SHADE, ROOF_MID, ROOF_LIGHT = "#30383e", "#414850", "#525962", "#71747a"
    pen.polygon([(3, 29), (15, 14), (34, 16), (42, 4), (51, 3), (65, 15), (74, 16), (85, 26),
                 (82, 31), (55, 31), (50, 27), (42, 35), (30, 31), (9, 33)], fill=ROOF_DARK)
    pen.polygon([(5, 27), (17, 15), (39, 17), (51, 9), (65, 16), (74, 17),
                 (82, 26), (73, 28), (56, 27), (45, 28), (30, 28), (11, 30)], fill=ROOF_MID)
    pen.polygon([(13, 16), (64, 14), (73, 16), (76, 19), (16, 20)], fill=ROOF_SHADE)
    for y, lo, hi in [(19, 15, 74), (23, 10, 78), (27, 6, 81)]:
        for k in range(lo, hi - 2, 6):
            pen.line((k, y, k + 2, y + 1, k + 5, y), fill=ROOF_LIGHT)
            pen.line((k + 2, y + 1, k + 1, y + 3), fill=ROOF_DARK)
    pen.polygon([(22, 32), (39, 12), (45, 2), (48, 1), (49, 7), (67, 28), (63, 31),
                 (49, 29), (43, 36), (28, 35)], fill="#413538")
    pen.polygon([(27, 30), (44, 10), (48, 4), (51, 11), (64, 27), (50, 29),
                 (43, 33)], fill="#9e7352")
    pen.line((24, 32, 45, 5, 48, 3, 67, 28), fill="#aa825b", width=2)
    pen.line((29, 31, 46, 10, 47, 30, 63, 27), fill="#5e443c", width=2)
    pen.line((36, 24, 56, 23), fill="#80543b", width=2)
    for x in (13, 30, 59, 75):
        pen.line((x, 33, x, 50), fill="#624b42", width=3)
        pen.line((x - 1, 34, x - 1, 48), fill="#bd9365")
    for x in (17, 63):
        pen.rectangle((x, 34, x + 10, 45), fill="#654d3d")
        pen.rectangle((x + 2, 36, x + 8, 43), fill="#3d4143")
        pen.line((x + 2, 36, x + 8, 36), fill="#c09863")
        pen.line((x + 5, 36, x + 5, 43), fill="#846443")
        pen.point((x + 3, 38), fill="#cc9b64")
    for x, y, w, h in [(7, 51, 12, 6), (17, 52, 13, 6), (27, 51, 9, 6), (52, 51, 13, 6), (66, 51, 12, 7)]:
        pebble(pen, x, y, w, h, rng, moss=False, ochre=True)
    # The bright threshold sits at the existing single-tile interaction.
    pen.polygon([(34, 56), (34, 43), (38, 35), (44, 31), (52, 33),
                 (57, 40), (58, 55), (53, 58), (38, 59)], fill="#be9870")
    pen.polygon([(37, 57), (37, 44), (40, 38), (44, 34), (51, 36),
                 (55, 42), (55, 56), (49, 58), (39, 58)], fill="#4f403c")
    pen.polygon([(39, 56), (39, 44), (44, 37), (50, 38), (53, 43), (53, 55)], fill="#65433b")
    for x in (41, 45, 50):
        pen.line((x, 43, x, 54), fill="#936346")
    pen.line((39, 46, 52, 45), fill="#2f3338", width=2)
    pen.line((39, 53, 52, 51), fill="#2f3338", width=2)
    pen.point((48, 50), fill="#e1b86d")
    pen.line((35, 59, 57, 57), fill="#bda27b", width=2)
    for x, y in [(9, 52), (22, 56), (71, 51), (75, 55), (31, 55)]:
        leaf(pen, x, y, rng)
    return img


def sanctuary_lantern():
    img = rgba((24, 34))
    pen = ImageDraw.Draw(img)
    pen.ellipse((1, 28, 23, 33), fill="#554438")
    pen.polygon([(3, 26), (8, 24), (17, 24), (21, 27), (20, 31), (5, 31)], fill="#584a43")
    pen.polygon([(3, 26), (8, 24), (17, 24), (21, 27), (17, 28), (6, 28)], fill="#9c8465")
    pen.rectangle((10, 13, 14, 26), fill="#594e44")
    pen.line((10, 14, 10, 26), fill="#b9a282")
    pen.polygon([(5, 9), (9, 7), (16, 7), (20, 9), (18, 16), (7, 17)], fill="#363739")
    pen.rectangle((9, 10, 16, 15), fill="#ac6b45")
    pen.rectangle((10, 10, 15, 14), fill="#e7ad5f")
    pen.rectangle((11, 11, 13, 14), fill="#f3cc7f")
    pen.line((9, 10, 9, 15), fill="#7d5d46")
    pen.line((14, 10, 14, 15), fill="#795b46")
    pen.polygon([(2, 9), (6, 6), (8, 3), (12, 2), (16, 3), (18, 6), (22, 8),
                 (20, 10), (4, 10)], fill="#4f605f")
    pen.line((3, 8, 7, 6, 9, 3, 13, 3, 17, 5), fill="#889080")
    return img


def arts(world):
    oak = tree(42, "grove", "oak", broad=True)
    woodland = tree(438, "summer", "oak")
    birch = tree(212, "grove", "birch")
    autumn = tree(1261, "gold", "oak")
    russet = tree(277, "red", "birch")
    return {
        "grove-floor": grove_ground(world["grove"]),
        "briar-verges": road_overlay(world["briar_road"]),
        "wildwood-floor": wildwood_ground(world["wildwood"]),
        "camp-floor": camp_ground(world["briar_camp"]),
        "sanctuary-floor": autumn_ground(world["autumn_sanctuary"]),
        "pact-oak-canopy": oak,
        "oak-canopy": woodland,
        "birch-canopy": birch,
        "birch-west-canopy": ImageOps.mirror(birch),
        "cedar-canopy": tree(484, "cedar", "cedar"),
        "wildwood-oak-canopy": ImageOps.mirror(tree(53, "cedar", "oak", broad=True)),
        "gold-canopy": autumn,
        "russet-canopy": russet,
        "cart": cart(),
        "barrow-mouth": ruin_entry(),
        "camp-tent": camp_tent(),
        "campfire": campfire(),
        "manor-gatehouse": manor_entry(),
        "sanctuary-lantern": sanctuary_lantern(),
    }


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=PROP_DIR, help="Write PNGs in this directory.")
    parser.add_argument("--check", action="store_true", help="Verify the existing PNGs against a fresh render.")
    args = parser.parse_args()
    if not args.check:
        args.output.mkdir(parents=True, exist_ok=True)
    for name, image in arts(world_masks()).items():
        out = BytesIO()
        image.save(out, format="PNG", optimize=True)
        path = args.output / f"world-woodland-{name}.png"
        if args.check:
            if not path.exists() or path.read_bytes() != out.getvalue():
                raise SystemExit(f"Rebuild {path}")
        else:
            path.write_bytes(out.getvalue())


if __name__ == "__main__":
    main()
