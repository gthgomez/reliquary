"""Paint original pixel art for the local matched workflow comparison.

Draw on blank native 16px-per-tile canvases. Read only live map symbols so the
painted path, river and bridge still register to the original walkable cells.
"""

from argparse import ArgumentParser
from hashlib import sha256
from io import BytesIO
from pathlib import Path
from random import Random
from re import DOTALL, search

from PIL import Image, ImageDraw, ImageFilter


ROOT = Path(__file__).resolve().parents[1]
PROPS = ROOT / "public/game/props"
TILE = 16


def ground_rows(map_id):
    registry = (ROOT / "src/game/maps/registry.ts").read_text()
    block = search(rf'const {map_id}: MapDef = {{.*?ground: \[(.*?)\n  \]', registry, flags=DOTALL)
    if not block:
        raise ValueError(f"Missing ground for {map_id}")
    rows = tuple(line.strip().strip('",') for line in block[1].splitlines() if line.strip())
    if len({len(row) for row in rows}) != 1:
        raise ValueError(f"Ragged ground for {map_id}")
    return rows


def ground_mask(rows, symbols):
    mask = Image.new("L", (len(rows[0]) * TILE, len(rows) * TILE))
    pen = ImageDraw.Draw(mask)
    for y, row in enumerate(rows):
        for x, symbol in enumerate(row):
            if symbol in symbols:
                pen.rectangle((x * TILE, y * TILE, (x + 1) * TILE - 1, (y + 1) * TILE - 1), fill=255)
    return mask


def native_layer(size, fill=None):
    image = Image.new("RGBA", size, fill)
    return image, ImageDraw.Draw(image)


def scatter(pen, region, count, seed, colors, scale=1):
    """Loose broken pigment marks with undisturbed space between clusters."""
    rng = Random(seed)
    left, top, right, bottom = region
    for _ in range(count):
        x, y = rng.randint(left, right), rng.randint(top, bottom)
        h = rng.choices((0, 1, 2), (6, 4, 1))[0] * scale
        w = rng.randint(1, 3) * scale
        color = rng.choice(colors)
        pen.line(((x, y), (x + w, y + h)), fill=color)
        if w > 3:
            pen.point((x + 1, y + 1), fill=color)


def fern(pen, x, y, lean, size, shadow, leaf, gleam):
    """Draw a low fan of fronds rooted at one point."""
    for dx, dy in ((-0.7, -.48), (-.35, -.76), (.14, -1), (.64, -.65), (.9, -.27)):
        ex, ey = round(x + (dx + lean) * size), round(y + dy * size)
        pen.line((x, y, ex, ey), fill=shadow, width=2)
        for progress in (.41, .64, .82):
            bx, by = round(x + (ex - x) * progress), round(y + (ey - y) * progress)
            side = max(1, round(size * (.26 - progress * .12)))
            pen.polygon(((bx, by), (bx - side, by - 1), (bx - side - 1, by - 3),
                         (bx + 1, by - 1), (bx + side, by - 3), (bx + side + 1, by - 2)), fill=leaf)
        pen.point((ex, ey), fill=gleam)
    pen.point((x, y), fill=shadow)


def slate(pen, x, y, width, color="#586661", light="#8b9880"):
    height = max(3, width // 3)
    shape = ((x, y + height - 2), (x + width // 4, y + 1), (x + width - 3, y),
             (x + width, y + height - 2), (x + width - 1, y + height),
             (x + 1, y + height + 1))
    pen.polygon(shape, fill="#263e3f")
    pen.polygon((shape[0], shape[1], shape[2], shape[3], (x + 2, y + height - 1)), fill=color)
    pen.line((shape[0], shape[1], shape[2]), fill=light)


def turf(image, grove):
    pen = ImageDraw.Draw(image)
    w, h = image.size
    palette = ("#243e3a", "#2c493e", "#355041", "#3e5745")
    bands = (
        [(0, 59), (21, 57), (47, 64), (80, 79), (111, 69), (137, 63), (170, 65), (209, 55), (w, 63)],
        [(0, 88), (27, 85), (55, 92), (80, 86), (114, 83), (148, 78), (178, 87), (215, 72), (w, 79)],
        [(0, 111), (24, 110), (53, 103), (83, 108), (117, 92), (153, 93), (191, 103), (227, 88), (w, 91)],
    )
    if grove:
        for edge, color in zip(bands, palette[:3]):
            pen.polygon([(0, 0), (w, 0), *reversed(edge)], fill=color)
        pen.polygon([(0, 147), (42, 158), (73, 173), (120, 181), (158, 166), (218, 164),
                     (w, 150), (w, h), (0, h)], fill="#354c41")
        pen.polygon([(0, 172), (43, 192), (86, 202), (122, 209), (172, 197), (221, 201),
                     (w, 180), (w, h), (0, h)], fill="#293f3b")
        pen.polygon(((0, 9), (31, 15), (44, 36), (69, 44), (61, 52), (34, 49),
                     (44, 63), (29, 72), (0, 62)), fill="#233e3a")
        pen.polygon(((0, 32), (22, 34), (35, 44), (41, 59), (35, 69),
                     (21, 73), (0, 86)), fill="#29463d")
        pen.polygon(((203, 186), (229, 163), (255, 171), (255, 223),
                     (196, 223), (181, 204), (188, 195)), fill="#263e3b")
    else:
        pen.polygon([(0, 0), (w, 0), (w, 61), (278, 76), (234, 62), (181, 82),
                     (117, 67), (82, 83), (34, 71), (0, 82)], fill=palette[1])
        pen.polygon([(0, 192), (33, 186), (74, 208), (121, 221), (185, 218),
                     (220, 224), (277, 198), (w, 181), (w, h), (0, h)], fill=palette[2])
        pen.polygon([(0, 234), (46, 228), (84, 257), (121, 266), (185, 262),
                     (218, 254), (244, 227), (w, 221), (w, h), (0, h)], fill=palette[1])
    scatter(pen, (0, 0, w - 1, h - 1), 250, 554, ("#426050", "#3b5746", "#334f42", "#527052"))
    rng = Random(531 if grove else 809)
    for _ in range(100):
        x, y = rng.randrange(4, w - 4), rng.randrange(2, h - 2)
        grass = rng.choice(("#3d604b", "#496952", "#547955", "#385744"))
        pen.line((x - 2, y - 2, x, y, x + 2, y - rng.randrange(1, 5)), fill=grass)
        if rng.randrange(4) == 0:
            pen.point((x + 3, y - 2), fill="#79855e")


def paint_trail(image, rows, grove):
    path = ground_mask(rows, "p")
    # A softened inner edge stays inside the original travel tiles. Each trail
    # is a connected surface, with a few gravel shelves at the shoulders.
    rim = path.filter(ImageFilter.GaussianBlur(2.6)).point(lambda alpha: 255 if alpha >= 132 else 0)
    core = path.filter(ImageFilter.GaussianBlur(2.6)).point(lambda alpha: 255 if alpha >= 180 else 0)
    dirt, pen = native_layer(image.size, "#746447" if grove else "#655744")
    w, h = image.size
    scatter(pen, (0, 0, w - 1, h - 1), 540, 449, ("#786a4c", "#6c5e46", "#887558", "#6a604d"))
    if grove:
        pen.polygon([(16, 106), (44, 104), (76, 107), (116, 91), (153, 100), (186, 105),
                     (220, 110), (255, 105), (255, 124), (223, 125), (187, 119),
                     (142, 125), (101, 124), (62, 118), (31, 120)], fill="#827253")
        scatter(pen, (56, 93, 255, 136), 119, 179, ("#887758", "#7b6d51", "#998465"))
    else:
        for x in range(0, w, 9):
            width = 4 + (x * 5) % 11
            pen.line((x, 119 + (3 * x) % 4, x + width, 119 + (3 * x) % 4), fill="#74654e")
    edge, side = native_layer(image.size, "#5e5c41")
    scatter(side, (0, 0, w - 1, h - 1), 250, 20, ("#75684c", "#666342", "#55634b"))
    image.paste(edge, (0, 0), rim)
    image.paste(dirt, (0, 0), core)
    # Restore full-width joints at the exits and bridge approaches.
    for left, top, right, bottom in ([(249, 106, 256, 127)] if grove else
                                    [(0, 117, 4, 125), (122, 116, 128, 125),
                                     (192, 116, 199, 125), (316, 117, 320, 125)]):
        box = left, top, right, bottom
        image.paste(dirt.crop(box), (left, top), path.crop(box))


def grove_floor():
    rows = ground_rows("grove")
    size = len(rows[0]) * TILE, len(rows) * TILE
    image, pen = native_layer(size, "#405845")
    turf(image, True)
    paint_trail(image, rows, True)
    pen = ImageDraw.Draw(image)
    # Low banks frame the occupied glade. The path, three plinths and sightline
    # from Elderhall have much less contrast than the living edges.
    clusters = [(12, 47, 7), (29, 62, 10), (54, 72, 8), (74, 59, 7),
                (87, 46, 8), (118, 57, 8), (151, 62, 6), (179, 48, 12),
                (226, 86, 8), (241, 92, 7), (18, 130, 8), (37, 153, 11),
                (57, 161, 8), (78, 151, 6), (106, 171, 8), (141, 160, 7),
                (177, 168, 10), (214, 151, 8), (237, 148, 12), (227, 184, 11),
                (13, 180, 10), (32, 201, 8), (70, 205, 12), (162, 205, 12)]
    for index, (x, y, size) in enumerate(clusters):
        pen.ellipse((x - size, y - 2, x + size, y + 3), fill="#263e38")
        fern(pen, x, y, (-.2, .11, .23)[index % 3], size, "#284739", "#527653", "#879957")
        if index % 3 == 0:
            fern(pen, x + 5, y + 2, -.1, max(3, size - 4), "#263f38", "#42634b", "#718753")
    for x, y, width in ((36, 87, 12), (41, 91, 6), (57, 91, 8), (93, 145, 8),
                        (217, 142, 11), (226, 140, 10), (194, 157, 8),
                        (16, 142, 10), (234, 95, 10), (235, 97, 5)):
        slate(pen, x, y, width, "#657362", "#87947b")
    # Ivy shelves, tiny white bells and embedded rocks give the broad corners
    # distinct silhouettes while keeping the pasture open for walking.
    for index, (x, y, rx, ry) in enumerate(((8, 48, 12, 6), (20, 49, 10, 6), (27, 55, 8, 4),
                                            (8, 57, 8, 5), (12, 74, 12, 7), (5, 80, 6, 5),
                                            (7, 165, 12, 7), (19, 170, 8, 6), (9, 180, 10, 7),
                                            (229, 190, 14, 8), (245, 179, 11, 7),
                                            (246, 197, 13, 7), (228, 203, 9, 5),
                                            (209, 207, 12, 8), (220, 214, 9, 6))):
        colors = ("#263f37", "#3d5e46", "#5c7852") if index % 3 else ("#274639", "#48694c", "#6b8656")
        crown_lobe(pen, x, y, rx, ry, Random(603 + index), colors)
        if index % 4 == 0:
            pen.point((x - 2, y + 1), fill="#c2bd9d")
            pen.point((x + 1, y - 2), fill="#bcae89")
    for x, y, width in ((59, 101, 7), (67, 103, 4), (92, 99, 9), (174, 130, 6),
                        (181, 132, 9), (223, 139, 8), (239, 103, 9), (249, 99, 6)):
        slate(pen, x, y, width, "#6b7361", "#8c9979")
    # Leaf fall stays beside the approach and around the roots.
    for index, (x, y) in enumerate(((54, 84), (49, 82), (62, 85), (71, 82), (98, 73),
                                   (157, 74), (164, 78), (182, 82), (203, 81), (209, 86),
                                   (219, 91), (223, 93), (166, 139), (173, 143), (45, 138))):
        pen.line((x, y, x + 2, y + (-1 if index % 2 else 1)), fill="#a58550")
        pen.point((x + 1, y), fill="#b9a06d")
    # A broad, quiet contact shadow sits below the trunk. No raised art is
    # baked across the path where it would conflict with actor depth sorting.
    shade, shadow = native_layer(image.size)
    shadow.polygon(((157, 66), (177, 62), (209, 64), (239, 72), (245, 78), (229, 84),
                    (207, 83), (185, 89), (163, 84), (152, 78)), fill=(16, 28, 31, 87))
    image.alpha_composite(shade)
    return image


def bark_ridge(pen, line, dark, amber, width):
    pen.line(line, fill=dark, width=width, joint="curve")
    pen.line([(x - 1, y) for x, y in line], fill=amber, width=max(1, width // 3), joint="curve")


def crown_lobe(pen, x, y, rx, ry, rng, colors):
    dark, middle, light = colors
    points = ((x - rx, y + 1), (x - rx + 2, y - ry // 2), (x - rx // 2, y - ry),
              (x - rx // 4, y - ry + 1), (x + rx // 5, y - ry - 1),
              (x + rx // 2, y - ry + 1), (x + rx - 2, y - ry // 2),
              (x + rx, y + 1), (x + rx - 3, y + ry // 2), (x + rx // 2, y + ry - 1),
              (x + 1, y + ry), (x - rx // 3, y + ry - 1), (x - rx + 2, y + ry // 2))
    pen.polygon(points, fill=dark)
    pen.polygon((points[1], points[2], points[3], points[4], points[5],
                 (x + rx - 3, y), (x + rx // 2, y + ry // 2), (x - rx // 2, y + ry // 3)), fill=middle)
    for _ in range(max(2, rx // 2)):
        dx, dy = rng.randint(-rx // 2, rx // 2), rng.randint(-ry + 2, ry // 3)
        pen.line((x + dx, y + dy, x + dx + rng.randrange(1, 4), y + dy - 1), fill=light)


def grove_tree():
    image, pen = native_layer((152, 80))
    rng = Random(16553)
    # The crown is pulled left by an old broken leader. The trunk and roots
    # remain over the existing northeast tree contact, away from the plinths.
    rear = ((13, 25, 13, 8), (25, 19, 18, 10), (44, 13, 21, 11), (63, 10, 23, 12),
            (87, 11, 25, 12), (114, 13, 22, 12), (133, 17, 19, 12), (142, 27, 11, 9),
            (29, 30, 22, 10), (55, 29, 23, 12), (79, 24, 24, 13), (105, 28, 24, 11),
            (127, 32, 23, 10))
    for x, y, rx, ry in rear:
        crown_lobe(pen, x, y, rx, ry, rng, ("#162e33", "#203d3d", "#2a4f43"))
    silhouette = ((105, 19), (114, 11), (117, 14), (112, 27), (109, 41), (108, 49),
                  (110, 58), (119, 63), (124, 68), (139, 72), (144, 77), (135, 76),
                  (122, 73), (115, 74), (107, 70), (102, 76), (92, 79), (80, 78),
                  (84, 74), (94, 69), (97, 63), (94, 64), (82, 73), (72, 75),
                  (65, 74), (73, 68), (86, 62), (92, 53), (93, 44), (87, 40),
                  (74, 38), (61, 31), (49, 31), (36, 26), (28, 24), (23, 19),
                  (31, 18), (49, 23), (60, 22), (74, 29), (88, 31), (94, 38),
                  (96, 30), (90, 20), (81, 12), (85, 8), (94, 14), (105, 22))
    pen.polygon(silhouette, fill="#192f30")
    pen.polygon(((109, 16), (115, 13), (110, 29), (106, 47), (106, 58), (112, 65),
                 (122, 68), (138, 74), (122, 71), (112, 72), (105, 68), (99, 74),
                 (87, 77), (95, 71), (100, 62), (96, 58), (90, 65), (74, 73),
                 (69, 73), (75, 69), (87, 62), (95, 53), (96, 43), (88, 38),
                 (75, 36), (61, 29), (49, 29), (33, 23), (29, 20), (50, 25),
                 (60, 25), (73, 31), (87, 33), (96, 40), (99, 30), (92, 19),
                 (84, 12), (85, 10), (96, 18), (104, 25)), fill="#694d39")
    # Wood folds broaden the near trunk and separate it from the far branch.
    pen.polygon(((99, 35), (106, 28), (110, 26), (113, 28), (108, 38), (110, 44),
                 (113, 51), (112, 59), (117, 65), (107, 65), (104, 59),
                 (105, 54), (102, 48), (97, 47), (93, 43)), fill="#252f2e")
    pen.polygon(((100, 36), (106, 30), (109, 28), (107, 36), (106, 41),
                 (110, 49), (109, 57), (113, 64), (108, 64), (103, 59),
                 (104, 53), (100, 46), (96, 42)), fill="#79583f")
    pen.polygon(((106, 24), (111, 17), (108, 31), (103, 44), (101, 55), (102, 62),
                 (98, 69), (90, 75), (97, 66), (98, 55), (95, 53), (98, 46),
                 (100, 38), (102, 29)), fill="#9b7048")
    pen.polygon(((94, 40), (85, 35), (73, 34), (60, 27), (49, 27), (40, 24), (50, 25),
                 (61, 25), (75, 31), (86, 32), (94, 37), (95, 44)), fill="#bd9055")
    pen.polygon(((95, 55), (91, 62), (85, 64), (74, 70), (71, 71), (76, 68),
                 (86, 62), (91, 57)), fill="#b3824e")
    for line, width in (
            (((109, 29), (107, 40), (105, 50), (106, 60), (114, 66), (120, 69)), 3),
            (((103, 32), (102, 40), (99, 48), (98, 55)), 3),
            (((97, 46), (92, 39), (84, 36), (76, 36), (70, 33)), 2),
            (((105, 61), (103, 68), (100, 71), (93, 75)), 3),
            (((122, 69), (129, 71), (137, 73)), 2),
            (((91, 60), (89, 63), (84, 65), (80, 66)), 2)):
        bark_ridge(pen, line, "#453a31", "#ba8953", width)
    # A shadowed old scar and weathered bindings tell the site's story.
    pen.polygon(((103, 44), (106, 46), (108, 51), (104, 56), (101, 53), (101, 48)), fill="#272f2c")
    pen.line((103, 44, 102, 48, 102, 52, 104, 54), fill="#d0a06b", width=1)
    pen.line((96, 51, 99, 50, 101, 50), fill="#c2a26d", width=2)
    pen.line((106, 51, 110, 52), fill="#aa8759", width=2)
    for x, y in ((95, 64), (104, 62), (111, 66), (119, 71), (89, 72), (81, 69), (130, 72)):
        pen.line((x - 3, y, x, y - 2, x + 4, y), fill="#4e6846", width=2)
        pen.line((x - 2, y - 1, x + 1, y - 2), fill="#899259")
        if x < 110:
            pen.point((x + 1, y - 2), fill="#ab9d66")
    # Clusters on the near edge overhang the limbs, with foliage of two ages.
    for index, (x, y, rx, ry) in enumerate((
            (10, 25, 8, 5), (18, 18, 12, 8), (32, 16, 14, 10), (45, 21, 12, 7),
            (48, 10, 16, 8), (63, 12, 15, 10), (76, 10, 15, 10), (84, 18, 11, 8),
            (99, 10, 12, 9), (114, 6, 13, 8), (126, 15, 14, 8), (139, 20, 12, 9),
            (21, 28, 12, 6), (36, 26, 9, 5), (52, 26, 12, 7), (65, 21, 11, 6),
            (72, 28, 11, 7), (84, 26, 8, 5), (117, 22, 9, 6), (130, 27, 11, 8),
            (144, 30, 9, 6), (52, 35, 10, 5), (72, 35, 7, 4), (121, 33, 9, 6))):
        colors = (("#254741", "#376353", "#5d8259") if index % 5 else
                  ("#315442", "#50734d", "#82905a"))
        crown_lobe(pen, x, y, rx, ry, rng, colors)
    for x, y, length in ((22, 31, 8), (50, 35, 9), (65, 35, 6), (122, 36, 8), (132, 32, 13)):
        pen.line((x, y, x - 1, y + length // 2, x + 1, y + length), fill="#3c624b")
        pen.point((x + 1, y + length), fill="#8e9b5d")
    for x, y in ((89, 76), (91, 75), (92, 76), (114, 72), (115, 71), (117, 72)):
        pen.point((x, y), fill="#c69760")
    return image


def reed(pen, x, y, height, spread):
    pen.line((x - 4, y + 1, x + 3, y + 1), fill="#294943")
    pen.line((x, y, x, y - height, x - 1, y - height - 1), fill="#56765a")
    pen.line((x, y, x + spread - 1, y - height + 2, x + spread, y - height + 1), fill="#68795a")
    pen.line((x, y, x - 3, y - 3, x - spread, y - height + 3), fill="#3b6555")
    pen.line((x - 1, y - height - 2, x - 1, y - height), fill="#b29565")
    pen.point((x + spread, y - height + 1), fill="#978d63")


def mirefen_floor():
    rows = ground_rows("mirefen")
    size = len(rows[0]) * TILE, len(rows) * TILE
    image, pen = native_layer(size, "#415b49")
    turf(image, False)
    w, h = size

    marsh = ground_mask(rows, "m")
    bog, brush = native_layer(size, "#4b6250")
    scatter(brush, (0, 0, w - 1, h - 1), 1400, 57, ("#516650", "#586e56", "#3e574e"))
    rng = Random(9149)
    for _ in range(980):
        x, y = rng.randrange(2, w - 2), rng.randrange(5, h - 2)
        if marsh.getpixel((x, y)) < 255 or not marsh.getpixel((x, y - 4)):
            continue
        if rng.randrange(4) == 0:
            brush.ellipse((x - 4, y - 2, x + 4, y + 1), fill="#354f46")
            brush.line((x - 2, y, x + 1, y), fill="#4f776c")
        else:
            reed(brush, x, y, rng.randint(4, 9), rng.randint(2, 4))
    soft_marsh = marsh.filter(ImageFilter.GaussianBlur(2.9)).point(lambda alpha: 255 if alpha >= 150 else 0)
    image.paste(bog, (0, 0), soft_marsh)

    # Flat peat and rock ledges on the land side keep the true block
    # boundary at the water edge. Only the existing 4-tile crossing joins it.
    wet = ground_mask(rows, "w=")
    outer = wet.filter(ImageFilter.MaxFilter(13)).filter(ImageFilter.GaussianBlur(3))
    outer = outer.point(lambda alpha: 255 if alpha >= 145 else 0)
    peat, shore = native_layer(size, "#4a5b4b")
    scatter(shore, (0, 0, w - 1, h - 1), 1500, 371, ("#657458", "#3d554a", "#6a6f53"))
    for y in range(19, 224, 7):
        sway = (y * 7) % 5
        for x in (123 + sway, 190 - sway):
            if y not in range(106, 133):
                slate(shore, x, y, 5 + y % 4, "#677565", "#90a47e")
    image.paste(peat, (0, 0), outer)
    paint_trail(image, rows, False)

    shoals, brush = native_layer(size, "#367170")
    brush.polygon(((126, 16), (145, 15), (145, 31), (140, 39), (145, 56), (141, 92),
                   (145, 101), (145, 124), (140, 142), (148, 161), (145, 180), (150, 204),
                   (148, 222), (126, 225)), fill="#4b8275")
    brush.polygon(((175, 14), (194, 13), (194, 225), (176, 226), (176, 201), (182, 188),
                   (175, 161), (180, 143), (177, 112), (177, 99), (184, 74),
                   (177, 58), (181, 37), (173, 27)), fill="#447c73")
    deep_left = [(154, 16), (153, 28), (147, 41), (152, 57), (150, 75), (147, 88), (153, 104),
                 (154, 119), (148, 143), (155, 160), (151, 178), (157, 194), (157, 206), (160, 224)]
    deep_right = [(173, 17), (168, 34), (179, 50), (174, 72), (172, 92), (175, 109), (172, 129),
                  (173, 154), (170, 167), (178, 187), (171, 202), (170, 226)]
    brush.polygon(deep_left + list(reversed(deep_right)), fill="#2b565f")
    brush.line(deep_left[1:-1], fill="#3a6365", width=2)
    brush.line(deep_right[1:-1], fill="#315e64", width=2)
    rng = Random(60586)
    for _ in range(270):
        x, y = rng.randrange(128, 193), rng.randrange(17, 224)
        color = rng.choices(("#3b7777", "#518984", "#4f8181", "#73a194"), (6, 6, 4, 1))[0]
        length = rng.choices((2, 4, 6, 8), (7, 7, 4, 2))[0]
        brush.line((x, y, x + length, y), fill=color)
        if length > 5:
            brush.point((x - 2, y + 1), fill=color)
    # Long pale broken foams explain the shore and imply a southward current.
    brush.line(((130, 19), (130, 28), (133, 34), (131, 40)), fill="#81aba0")
    brush.line(((130, 71), (130, 77), (133, 82), (133, 96), (131, 101)), fill="#79a396")
    brush.line(((131, 143), (133, 152), (130, 163), (132, 175)), fill="#79a396")
    brush.line(((189, 82), (187, 87), (189, 92), (189, 101)), fill="#79a396")
    brush.line(((188, 187), (189, 193), (187, 201), (189, 207)), fill="#79a396")
    for x, y, width in ((127, 31, 10), (128, 35, 7), (127, 45, 9), (125, 73, 12),
                        (127, 77, 8), (126, 90, 11), (126, 135, 8), (127, 160, 8),
                        (126, 171, 11), (128, 199, 10), (127, 205, 8),
                        (184, 34, 10), (182, 68, 13), (186, 75, 7),
                        (184, 94, 11), (184, 140, 10), (185, 151, 9),
                        (182, 183, 12), (183, 214, 11)):
        slate(brush, x, y, width, "#547970", "#83a395")
    for x, y in ((137, 27), (138, 75), (137, 82), (184, 79), (185, 85), (184, 148),
                 (134, 156), (138, 158), (132, 194), (185, 204), (181, 205)):
        brush.ellipse((x - 3, y - 1, x + 2, y + 2), fill="#28534e")
        brush.polygon(((x - 2, y), (x - 1, y - 2), (x + 3, y - 1), (x + 1, y + 1)), fill="#74956c")
        brush.point((x + 1, y - 1), fill="#a5b580")
    image.paste(shoals, (0, 0), ground_mask(rows, "w"))
    pen = ImageDraw.Draw(image)

    # Only contiguous '=' cells that meet both banks receive the crossing.
    for y, row in enumerate(rows):
        if "====" not in row:
            continue
        first = row.index("====") * TILE
        last = first + 4 * TILE - 1
        yy = y * TILE
        pen.rectangle((first, yy, last, yy + 15), fill="#403b35")
        pen.line((first, yy + 15, last, yy + 15), fill="#284b4c")
        for i, x in enumerate(range(first, last, 4)):
            face = ("#ac8459", "#9c774f", "#b99362", "#ae8b5f")[i % 4]
            pen.polygon(((x, yy + 2), (x + 2, yy + 2), (x + 3, yy + 11),
                         (x + 3, yy + 12), (x, yy + 12)), fill=face)
            pen.line((x, yy + 4, x + 1, yy + 8), fill="#c6a671")
            pen.point((x + 1, yy + 11), fill="#5c4b3d")
        pen.line((first, yy + 1, last, yy + 1), fill="#70583f")
        pen.line((first, yy + 13, last, yy + 13), fill="#886e52")
        for x in (first + 2, first + 19, first + 44, last - 2):
            pen.rectangle((x, yy, x + 1, yy + 3), fill="#ccb184")
            pen.rectangle((x, yy + 12, x + 1, yy + 14), fill="#92714f")

    # Off-route '=' pockets are intact flat wharf remnants, with their ends
    # surrounded by water, in exactly the same footprint as the source map.
    for y, row in enumerate(rows):
        if row.count("=") != 2:
            continue
        x0 = row.index("=") * TILE
        for x in range(x0, x0 + 2 * TILE):
            shade = ("#7d664d", "#967853", "#856b4c", "#6b5946")[(x - x0) % 4]
            pen.line((x, y * TILE, x, y * TILE + 15), fill=shade)
        for x in (x0 + 2, x0 + 14, x0 + 17, x0 + 29):
            pen.point((x, y * TILE + 3), fill="#b4976f")
            pen.point((x, y * TILE + 13), fill="#483e36")

    for x, y, height, spread in ((123, 39, 9, 4), (125, 44, 12, 4), (125, 88, 12, 4),
                                  (124, 96, 8, 3), (195, 35, 9, 3), (196, 78, 13, 4),
                                  (194, 88, 10, 3), (198, 147, 8, 4), (195, 161, 12, 3),
                                  (126, 165, 9, 3), (124, 187, 12, 4), (125, 209, 8, 3)):
        reed(pen, x, y, height, spread)
    for x, y, width in ((114, 109, 9), (111, 129, 11), (201, 106, 9), (193, 128, 12),
                        (167, 230, 12), (151, 229, 9), (112, 211, 8)):
        slate(pen, x, y, width)
    # Dark banks slide behind the reed clusters, with undulating low
    # shadows and a few reed heaps on the two occupied banks.
    for i, (x, y, spread) in enumerate(((54, 37, 12), (79, 65, 10), (82, 82, 9),
                                        (106, 95, 11), (112, 146, 8), (111, 173, 10),
                                        (96, 197, 12), (98, 218, 13), (123, 224, 7),
                                        (202, 43, 8), (215, 71, 12), (219, 93, 11),
                                        (209, 138, 8), (209, 182, 8), (223, 199, 12),
                                        (227, 215, 16), (200, 217, 10))):
        crown_lobe(pen, x, y, spread, 4, Random(137 + i), ("#30483e", "#385649", "#59765b"))
        reed(pen, x - 2, y + 1, 6 + i % 5, 3)
        reed(pen, x + 4, y + 1, 5 + i % 4, 3)
    return image


def tide_gauge():
    image, pen = native_layer((44, 42))
    # A freestanding waterline gauge with a brass dial and a weather-torn
    # pennant, on submerged stone. The sprite never touches the main crossing.
    pen.polygon(((2, 36), (8, 32), (20, 30), (34, 32), (43, 36), (38, 40),
                 (26, 41), (14, 40), (6, 39)), fill=(27, 61, 62, 165))
    for x, y, width in ((3, 35, 10), (11, 33, 11), (29, 35, 11), (25, 36, 9)):
        slate(pen, x, y, width, "#536e64", "#829784")
    pen.polygon(((12, 33), (13, 27), (19, 24), (26, 24), (32, 27), (32, 34),
                 (28, 38), (14, 37)), fill="#263e43")
    pen.polygon(((13, 28), (21, 25), (28, 26), (31, 28), (29, 32), (17, 32)), fill="#879388")
    pen.polygon(((15, 31), (29, 32), (28, 36), (16, 35)), fill="#526962")
    pen.line((18, 33, 18, 35), fill="#83927c")
    pen.polygon(((18, 29), (18, 8), (20, 5), (25, 6), (26, 29), (24, 31), (21, 30)), fill="#362f2a")
    pen.polygon(((19, 28), (19, 8), (22, 6), (23, 8), (23, 29)), fill="#a38054")
    pen.line((20, 27, 20, 13), fill="#d0a979")
    pen.line((23, 27, 25, 28), fill="#5a4f3c")
    pen.polygon(((17, 6), (23, 2), (31, 4), (32, 9), (35, 11), (31, 16),
                 (26, 17), (20, 15), (17, 12)), fill="#354341")
    pen.polygon(((18, 6), (23, 3), (29, 4), (32, 6), (33, 11), (29, 15),
                 (22, 14), (19, 11)), fill="#af9357")
    pen.polygon(((21, 7), (25, 5), (29, 6), (31, 9), (28, 13), (23, 12), (21, 10)), fill="#454f49")
    pen.line((25, 10, 26, 7, 27, 6), fill="#e2c788")
    pen.point((25, 10), fill="#dbac60")
    pen.line((20, 6, 23, 4, 29, 5), fill="#d7bb7b")
    pen.line((7, 18, 21, 18), fill="#6b5940", width=2)
    pen.polygon(((9, 18), (17, 18), (17, 25), (14, 24), (12, 27), (11, 24), (9, 25)), fill="#7f5444")
    pen.line((10, 19, 16, 19), fill="#c98c64")
    pen.line((18, 20, 21, 20), fill="#c3ac78")
    pen.line((19, 23, 21, 23), fill="#c3ac78")
    for x, y in ((11, 39), (15, 40), (26, 39), (32, 37)):
        pen.line((x, y, x + 4, y), fill="#6f9b90")
    return image


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    sources = {
        "supplemental-grove-floor": grove_floor,
        "supplemental-grove-tree": grove_tree,
        "supplemental-mirefen-floor": mirefen_floor,
        "supplemental-mirefen-gauge": tide_gauge,
    }
    for name, create in sources.items():
        output = PROPS / f"{name}.png"
        image = create()
        content = BytesIO()
        image.save(content, format="PNG", optimize=True)
        data = content.getvalue()
        if args.check:
            if output.read_bytes() != data:
                raise SystemExit(f"Art differs from recipe: {output.name}")
        else:
            output.write_bytes(data)
        print(f"{output.name} {image.width}x{image.height} {len(data)} bytes {sha256(data).hexdigest()}")


if __name__ == "__main__":
    main()
