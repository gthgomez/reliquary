"""Paint original Hollowmere landmarks at 16 art pixels per tile.

The recipe uses point-defined silhouettes and local material clusters. All
shapes and pigments are authored here. No references or game rasters are read.
"""

from argparse import ArgumentParser
from hashlib import sha256
import json
from math import cos, pi, sin
from pathlib import Path
from random import Random

from PIL import Image, ImageChops, ImageDraw


ROOT = Path(__file__).resolve().parents[1]

OAK = ('#28353a', '#393c37', '#4d4537', '#65523a', '#83613d', '#9f7947', '#c09355', '#d4a765')
MOSS = ('#253c36', '#37503e', '#496345', '#627548', '#7d8950', '#a0a156')
CANOPY = ('#172e39', '#203d42', '#28524a', '#366451', '#4b7956', '#698b54', '#869c55', '#a8aa62')
RIPARIAN = ('#203742', '#28474a', '#32605a', '#42766a', '#548a72', '#719d77', '#8fa982', '#a8b58a')
STONE = ('#2f373a', '#3e4849', '#515956', '#646c61', '#7e8170', '#9a987e', '#aea687', '#c4b495')


def contour(cx, cy, rx, ry, rng, count=19):
    points = []
    for index in range(count):
        angle = 2 * pi * index / count
        scale = rng.uniform(.82, 1.15)
        points.append((round(cx + rx * scale * cos(angle)), round(cy + ry * scale * sin(angle))))
    return points


def apply_details(image, silhouette, marks):
    detail = Image.new('RGBA', image.size)
    marks(ImageDraw.Draw(detail))
    alpha = ImageChops.multiply(detail.getchannel('A'), silhouette)
    detail.putalpha(alpha)
    image.alpha_composite(detail)


def root_system(draw, broad):
    roots = [
        [(57, 51), (39, 54), (31, 63), (17, 66), (8, 73), (26, 70), (39, 69), (51, 65), (64, 61)],
        [(63, 54), (78, 56), (84, 62), (103, 65), (115, 72), (99, 69), (86, 70), (72, 67), (61, 64)],
        [(42, 60), (33, 65), (31, 71), (19, 76), (37, 74), (44, 68), (58, 64)],
        [(61, 60), (67, 66), (72, 72), (89, 75), (73, 75), (65, 73), (57, 65)],
        [(48, 64), (46, 70), (37, 75), (52, 76), (58, 73), (60, 67)],
    ]
    for index, root in enumerate(roots):
        if not broad:
            root = [(round(59 + (x - 59) * .74), y) for x, y in root]
        draw.polygon(root, fill=OAK[1])
        draw.polygon([(x, y - 1) for x, y in root[:5]] + [root[-1]], fill=OAK[3 + index % 2])
        draw.line([(x, y - 1) for x, y in root[1:4]], fill=OAK[5 - index % 2])


def bark_surface(image, trunk, rng):
    silhouette = Image.new('L', image.size)
    draw = ImageDraw.Draw(silhouette)
    draw.polygon(trunk, fill=255)

    def marks(brush):
        right = [(62, 20), (69, 12), (76, 10), (85, 10), (74, 25), (72, 37), (71, 44), (74, 54),
                 (87, 65), (74, 65), (62, 60), (59, 54), (62, 44), (60, 33)]
        front = [(45, 17), (56, 18), (58, 34), (56, 41), (57, 50), (52, 59), (45, 64), (39, 65),
                 (44, 58), (46, 49), (45, 42), (46, 31)]
        brush.polygon(right, fill=OAK[2])
        brush.polygon(front, fill=OAK[5])
        grain = (
            ([(35, 20), (44, 28), (48, 38), (47, 51), (41, 59), (32, 65)], OAK[6], 2),
            ([(48, 16), (51, 29), (51, 39), (50, 44), (52, 47), (48, 59), (37, 68)], OAK[7], 1),
            ([(53, 17), (54, 30), (53, 36), (54, 40), (53, 46), (54, 53), (50, 60)], OAK[3], 2),
            ([(60, 18), (58, 25), (60, 35), (57, 41), (57, 46), (56, 56), (51, 66)], OAK[5], 2),
            ([(65, 18), (64, 25), (61, 34), (63, 49), (60, 56), (59, 63), (61, 70)], OAK[3], 2),
            ([(72, 19), (67, 33), (67, 43), (65, 51), (68, 58), (79, 64)], OAK[5], 1),
            ([(78, 14), (76, 30), (72, 41), (73, 48), (79, 56), (89, 63)], OAK[1], 2),
        )
        for line, pigment, width in grain:
            brush.line(line, fill=pigment, width=width)
        for _ in range(83):
            x, y = rng.randrange(30, 88), rng.randrange(23, 71)
            brush.line((x, y, x + rng.choice((-1, 0, 0, 1)), y + rng.randrange(1, 4)),
                       fill=rng.choices(OAK[2:7], (2, 5, 2, 2, 1))[0])
        # A healed branch scar edges the shallow hollow. The slit reads as bark,
        # rather than an entrance that invites interaction.
        brush.polygon([(56, 40), (60, 36), (64, 35), (66, 40), (65, 46), (61, 50), (57, 48)], fill=OAK[2])
        brush.line([(56, 47), (56, 41), (59, 37), (63, 36)], fill=OAK[6], width=2)
        brush.polygon([(60, 42), (63, 38), (64, 40), (62, 46), (59, 47)], fill=OAK[0])
        brush.line([(57, 48), (60, 51), (64, 48)], fill=OAK[5])

    apply_details(image, silhouette, marks)


def leaf_crown(image, groups, palette, rng):
    for cx, cy, rx, ry, tone in groups:
        silhouette = Image.new('L', image.size)
        poly = contour(cx, cy, rx, ry, rng)
        ImageDraw.Draw(silhouette).polygon(poly, fill=255)
        brush = ImageDraw.Draw(image)
        brush.polygon(poly, fill=palette[tone])

        def leaf_clusters(details):
            details.polygon(contour(cx - 2, cy - 2, rx * .85, ry * .86, rng), fill=palette[tone + 1])
            for _ in range(round(rx * ry / 7)):
                x, y = rng.randint(cx - rx, cx + rx), rng.randint(cy - ry, cy + ry)
                rad = rng.choices((1, 2, 3, 4), (2, 4, 4, 1))[0]
                upper = y < cy + rng.randint(-4, 3)
                left = x < cx + rng.randint(-3, 4)
                light = tone + (rng.choice((1, 2, 2, 3)) if upper else rng.choice((0, 1, 2)))
                light = min(len(palette) - 1, light + int(upper and left and rng.randrange(6) == 0))
                leaf = [(x - rad, y), (x - rad + 1, y - 1), (x, y - rad), (x + rad, y - 1),
                        (x + rad, y), (x + 1, y + 1), (x, y + rad - 1), (x - 1, y + 1)]
                details.polygon(leaf, fill=palette[light])
                if rad > 2 and upper and left and rng.randrange(3) == 0:
                    details.line((x - 1, y - 1, x + 1, y - 1), fill=palette[min(light + 1, len(palette) - 1)])

        apply_details(image, silhouette, leaf_clusters)


def paint_oak(seed, broad=True):
    rng = Random(seed)
    image = Image.new('RGBA', (120, 80))
    draw = ImageDraw.Draw(image)
    draw.polygon(contour(61, 68, 52 if broad else 41, 11, rng), fill=(22, 38, 35, 78))
    draw.polygon(contour(60, 68, 33, 7, rng), fill=(25, 36, 32, 110))
    palette = CANOPY if broad else RIPARIAN
    leaf_crown(image, (
        (21, 23, 20, 11, 0), (44, 18, 24, 13, 0), (65, 18, 26, 13, 0), (91, 22, 24, 13, 0),
        (104, 25, 13, 9, 1), (77, 27, 19, 8, 0),
    ), palette, rng)
    root_system(draw, broad)
    trunk = [(31, 20), (39, 21), (43, 23), (46, 13), (54, 7), (62, 9), (65, 16), (75, 9), (86, 10),
             (82, 20), (76, 28), (73, 34), (71, 43), (73, 49), (76, 55), (80, 60), (90, 64),
             (78, 66), (67, 62), (66, 68), (61, 73), (53, 70), (48, 66), (35, 69), (30, 67),
             (40, 61), (43, 55), (45, 47), (44, 36), (38, 29), (33, 28), (26, 26)]
    draw.polygon(trunk, fill=OAK[3])
    draw.line(trunk[:5], fill=OAK[4], width=2)
    bark_surface(image, trunk, rng)
    branches = [
        ([(51, 37), (46, 34), (40, 31), (30, 30), (16, 28), (11, 24), (28, 25),
          (39, 27), (47, 26), (52, 28)], [(14, 25), (25, 27), (38, 28), (45, 29), (51, 35)]),
        ([(62, 36), (69, 28), (79, 27), (87, 25), (97, 26), (107, 23), (108, 26),
          (100, 30), (89, 29), (79, 32), (70, 34), (65, 40)], [(69, 31), (79, 29), (90, 27), (99, 28), (106, 25)]),
    ]
    for branch, rib in branches:
        draw.polygon(branch, fill=OAK[2])
        draw.line(rib, fill=OAK[5], width=2)
        draw.line([(x, y + 2) for x, y in rib[1:-1]], fill=OAK[4])

    # Moss follows cracks and sheltered roots. The lower silhouette remains
    # grounded and relatively thin so the open ring never looks blocked.
    for cx, cy, rx, ry in [(42, 57, 9, 6), (37, 64, 10, 4), (73, 60, 9, 5), (76, 64, 11, 4),
                          (48, 68, 9, 4), (59, 68, 7, 4), (81, 28, 5, 3), (37, 27, 5, 3)]:
        draw.polygon(contour(cx, cy, rx, ry, rng, 12), fill=MOSS[1])
        for _ in range(rx * ry // 2):
            x, y = rng.randint(cx - rx + 1, cx + rx - 1), rng.randint(cy - ry, cy + ry)
            if ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < .75:
                draw.line((x, y, x + rng.randrange(3), y + rng.randrange(2)), fill=rng.choice(MOSS[2:5]))
    for x, y in [(39, 56), (40, 58), (74, 63), (77, 64)]:
        draw.line((x, y, x + 2, y), fill='#d9ab74')
        draw.point((x + 1, y + 1), fill='#947d60')

    leaf_crown(image, (
        (17, 19, 15, 7, 1), (34, 12, 18, 10, 2), (53, 11, 18, 11, 2), (75, 10, 17, 9, 2),
        (95, 15, 19, 10, 1), (103, 24, 14, 9, 1), (84, 19, 13, 7, 2), (63, 19, 15, 8, 2),
        (44, 19, 16, 8, 3), (28, 20, 16, 8, 2), (18, 26, 13, 6, 1), (88, 26, 11, 6, 1),
    ), palette, rng)
    # A few trailing stems explain the loose border without a solid wall.
    for x, y, end in [(9, 28, 34), (23, 26, 34), (31, 25, 30), (85, 27, 34), (95, 27, 31), (109, 26, 33)]:
        draw.line([(x, y), (x + 1, y + 4), (x, end)], fill=palette[2])
        draw.line((x - 1, y + 3, x + 1, y + 2), fill=palette[4])
        draw.line((x, end, x + 2, end - 1), fill=palette[3])
    return image


def paint_ritual_court():
    image = Image.new('RGBA', (160, 48))
    brush = ImageDraw.Draw(image)
    rng = Random(2155)
    brush.polygon([(6, 30), (24, 22), (45, 20), (63, 10), (81, 5), (102, 10), (116, 20),
                   (141, 21), (156, 28), (151, 34), (138, 36), (114, 33), (96, 40), (78, 43),
                   (64, 39), (43, 37), (32, 40), (14, 36)], fill=(90, 91, 60, 150))

    def paving(x, y, w, h, palette, tint):
        outline = [(x - w // 2, y - h // 2 + 1), (x - w // 3, y - h // 2), (x + w // 4, y - h // 2),
                   (x + w // 2, y - h // 3), (x + w // 2 - 1, y + h // 3), (x + w // 4, y + h // 2),
                   (x - w // 4, y + h // 2), (x - w // 2 + 1, y + h // 3)]
        brush.polygon([(sx + 1, sy + 2) for sx, sy in outline], fill=(29, 40, 36, 110))
        brush.polygon(outline, fill=palette[2])
        top = [(sx, sy - (2 if index > 3 else 0)) for index, (sx, sy) in enumerate(outline)]
        brush.polygon(top, fill=palette[tint])
        brush.line(top[:3], fill=palette[tint + 1])
        brush.point((x + w // 5, y - h // 4), fill=palette[tint - 1])
        if w > 10:
            brush.line((x - w // 5, y, x - w // 5 + 3, y + 1), fill=palette[tint - 1])

    # Loose flags, cracked into distinct lengths, trace the back of the court.
    # The south side consists of intermittent flush stones with open approaches.
    for x, y, w, h in [(7, 29, 9, 4), (15, 25, 11, 5), (28, 22, 10, 4), (40, 20, 14, 6),
                       (54, 17, 13, 5), (66, 12, 13, 6), (77, 10, 9, 4), (101, 11, 12, 5),
                       (114, 16, 14, 5), (126, 21, 11, 5), (143, 23, 13, 5), (155, 26, 8, 4),
                       (35, 39, 10, 4), (47, 36, 11, 5), (58, 39, 9, 5), (101, 39, 10, 5),
                       (113, 35, 8, 4), (126, 36, 10, 4), (148, 32, 9, 4)]:
        paving(x, y, w, h, STONE, rng.choice((3, 4, 4, 5)))
        brush.point((x - 1, y + 1), fill=rng.choice(MOSS[2:6]))

    # Footings remain in the original centers for Emberkit, Mirewhelp and
    # Briarling. Bright trim remains behind their feet, away from silhouettes.
    for x, y, trim in [(24, 31, '#b77850'), (88, 15, '#69aaa2'), (136, 31, '#a3a96a')]:
        paving(x, y, 25, 12, STONE, 5)
        brush.line((x - 8, y + 3, x + 8, y + 3), fill=trim)
        brush.line((x - 5, y - 4, x + 5, y - 4), fill=STONE[7])
        for dx in (-7, 7):
            brush.point((x + dx, y), fill=STONE[4])

    # Keep the diamond inlay of the original Binding Grove art.
    paving(80, 32, 38, 18, STONE, 4)
    brush.polygon([(66, 32), (71, 28), (79, 26), (88, 28), (94, 32), (89, 36),
                   (80, 38), (72, 37)], outline='#c8af83', width=1)
    brush.polygon([(80, 28), (86, 32), (80, 36), (74, 32)], outline='#d2bb88')
    brush.line((78, 32, 82, 32), fill=STONE[7])
    for x, y in [(67, 32), (93, 32), (80, 26), (80, 38)]:
        brush.point((x, y), fill='#e2caa0')

    for cx, cy in [(12, 29), (27, 22), (40, 34), (47, 19), (61, 19), (67, 13), (95, 23),
                   (104, 15), (109, 35), (123, 24), (146, 28), (150, 36)]:
        for _ in range(12):
            x, y = cx + rng.randrange(-4, 5), cy + rng.randrange(-2, 3)
            brush.line((x, y, x + rng.randrange(2), y), fill=rng.choice(MOSS[2:6]))
    return image


def paint_shrine():
    image = Image.new('RGBA', (40, 48))
    brush = ImageDraw.Draw(image)
    rng = Random(2871)
    brush.polygon(contour(21, 41, 18, 6, rng), fill=(27, 43, 41, 105))
    brush.polygon([(9, 38), (16, 34), (32, 36), (35, 41), (32, 44), (16, 45), (7, 42)], fill=STONE[0])
    brush.polygon([(9, 36), (18, 32), (32, 34), (35, 38), (29, 41), (12, 41), (7, 39)], fill=STONE[3])
    brush.polygon([(12, 33), (16, 30), (29, 29), (32, 33), (30, 36), (14, 38), (10, 36)], fill=STONE[1])
    brush.polygon([(11, 28), (11, 18), (16, 8), (20, 5), (28, 7), (33, 14), (31, 32),
                   (25, 37), (16, 36), (10, 33)], fill=STONE[2])
    brush.polygon([(12, 17), (17, 9), (23, 8), (26, 11), (25, 33), (17, 35), (13, 31)], fill=STONE[4])
    brush.polygon([(26, 10), (33, 13), (33, 27), (30, 33), (25, 34)], fill=STONE[1])
    brush.polygon([(8, 17), (10, 12), (13, 11), (12, 9), (16, 5), (22, 3), (26, 4),
                   (31, 8), (37, 14), (35, 17), (28, 17), (24, 14), (18, 15), (14, 16)], fill=STONE[2])
    brush.polygon([(10, 13), (14, 10), (15, 7), (22, 3), (26, 4), (28, 7), (33, 12), (28, 13),
                   (22, 11), (17, 12), (14, 15)], fill=STONE[5])
    brush.line([(14, 10), (17, 7), (22, 5), (25, 5)], fill=STONE[7])
    brush.line([(27, 7), (24, 8), (25, 10), (23, 11)], fill=STONE[3])
    brush.polygon([(15, 24), (18, 19), (21, 18), (25, 21), (25, 29), (22, 31), (16, 31)], fill='#2e3e41')
    brush.line([(15, 30), (15, 24), (18, 20), (21, 19)], fill=STONE[6])
    brush.line([(16, 31), (22, 31), (24, 29)], fill=STONE[2])
    brush.line([(19, 27), (19, 24), (21, 23), (22, 26), (23, 28), (20, 29)], fill='#bf955a')
    brush.point((21, 25), fill='#f0c684')
    for line in [[(11, 30), (13, 29), (13, 26)], [(28, 32), (29, 30), (29, 24)],
                 [(14, 39), (18, 39), (21, 37)], [(22, 43), (25, 42), (29, 42)],
                 [(16, 35), (18, 33), (19, 34)], [(31, 21), (28, 21), (27, 20)]]:
        brush.line(line, fill=STONE[2])
    for cx, cy in [(12, 14), (15, 9), (29, 12), (13, 34), (18, 38), (26, 35), (11, 40), (30, 40)]:
        for _ in range(14):
            x, y = cx + rng.randrange(-3, 4), cy + rng.randrange(-1, 2)
            brush.point((x, y), fill=rng.choice(MOSS[2:7]))
    return image


def paint_sedge():
    image = Image.new('RGBA', (32, 32))
    brush = ImageDraw.Draw(image)
    rng = Random(941)
    brush.polygon(contour(16, 27, 14, 4, rng), fill=(31, 54, 49, 105))
    stems = [(3, 16, 12, 27), (8, 10, 13, 27), (10, 16, 14, 26), (23, 6, 17, 26),
             (29, 12, 18, 28), (27, 18, 19, 27), (19, 11, 16, 27), (14, 7, 16, 27),
             (5, 21, 11, 28), (26, 20, 21, 29), (16, 19, 13, 29), (31, 21, 22, 28)]
    for index, (x, y, fx, fy) in enumerate(stems):
        c = (x * 2 + fx) // 3
        middle = y + (fy - y) // 3
        brush.polygon([(x, y), (c, middle), (fx + 2, fy), (fx, fy + 1), (c - 1, middle + 2)],
                      fill=rng.choice(MOSS[1:5]))
        brush.line([(x, y), (c, middle), (fx, fy - 2)], fill=MOSS[5 if index % 5 == 0 else 4])
        if index in {1, 3, 7}:
            brush.line((x, y - 3, x, y), fill='#827450', width=2)
            brush.point((x, y - 3), fill='#b5a178')
    for x, y in [(5, 26), (19, 28), (24, 27), (10, 29)]:
        brush.line((x, y, x + 3, y - 1), fill='#52756a')
    return image


def paint_chapterhouse():
    image = Image.new('RGBA', (64, 64))
    brush = ImageDraw.Draw(image)
    rng = Random(826)
    roof = ('#21383f', '#304952', '#3e5a60', '#52706b', '#70857a', '#8d9a80')
    masonry = ('#494d4c', '#62685e', '#818374', '#969680', '#aeaa91', '#c8baa0')
    brass = ('#846342', '#ab8250', '#d6ad6a', '#edca8b')

    brush.polygon([(4, 57), (7, 51), (30, 50), (57, 47), (63, 53), (58, 59), (45, 63),
                   (17, 63), (8, 61)], fill=(35, 43, 35, 88))
    front = [(9, 26), (51, 26), (51, 55), (46, 59), (12, 59), (8, 56)]
    side = [(48, 28), (58, 22), (57, 49), (51, 56), (48, 57)]
    brush.polygon(front, fill=masonry[3])
    brush.polygon(side, fill=masonry[1])
    for wall, x_span, y_span, tones in [(front, (7, 53), (26, 61), masonry[2:6]),
                                        (side, (47, 59), (22, 56), masonry[:4])]:
        stencil = Image.new('L', image.size)
        ImageDraw.Draw(stencil).polygon(wall, fill=255)

        def stone_courses(detail):
            for y in range(*y_span, 4):
                x = x_span[0] - rng.randrange(5)
                while x < x_span[1]:
                    size = rng.randrange(4, 8)
                    tone = rng.choices(tones, (1, 4, 3, 1))[0]
                    detail.rectangle((x, y, x + size - 1, y + 2), fill=tone)
                    detail.line((x + 1, y, x + size - 2, y), fill=tones[2])
                    x += size + 1

        apply_details(image, stencil, stone_courses)
    brush.line([(8, 54), (11, 57), (48, 57), (52, 53), (57, 48)], fill=masonry[0], width=2)
    brush.line((11, 55, 48, 55), fill=masonry[4])

    roofs = [
        ([(4, 27), (13, 10), (48, 10), (53, 26)], roof[3]),
        ([(48, 10), (57, 14), (62, 26), (52, 28)], roof[1]),
        ([(18, 34), (18, 29), (33, 6), (50, 29), (50, 33), (45, 32), (33, 15),
          (22, 32)], roof[4]),
    ]
    for outline, tone in roofs:
        brush.polygon(outline, fill=tone)
        stencil = Image.new('L', image.size)
        ImageDraw.Draw(stencil).polygon(outline, fill=255)

        def slate_rows(detail):
            for y in range(8, 35, 3):
                for x in range(2 - (y % 4), 63, 4):
                    detail.line((x, y, x + 2, y), fill=rng.choice((*roof[1:4], tone, tone)))
                    if rng.randrange(4) == 0:
                        detail.point((x + 1, y + 1), fill=roof[5])

        apply_details(image, stencil, slate_rows)
    brush.line([(4, 27), (12, 28), (17, 28)], fill=roof[0], width=2)
    brush.line([(50, 29), (59, 28), (62, 26)], fill=roof[0], width=2)
    brush.polygon([(22, 32), (33, 15), (45, 32), (44, 36), (22, 36)], fill=masonry[4])
    brush.line([(18, 31), (33, 6), (50, 31)], fill=roof[0], width=2)
    brush.line([(19, 28), (33, 8), (46, 27)], fill=roof[5])
    brush.line([(21, 34), (33, 17), (45, 34)], fill=masonry[2], width=2)
    brush.line((22, 34, 44, 34), fill=masonry[5])
    brush.polygon([(33, 20), (37, 25), (33, 31), (29, 25)], fill=roof[0])
    brush.line([(30, 25), (33, 21), (36, 25), (33, 29), (30, 25)], fill=brass[2])
    brush.point((33, 24), fill=brass[3])
    brush.point((33, 26), fill=brass[3])

    # Keep the present night-light positions and centered south threshold.
    for cx in (20, 45):
        brush.polygon([(cx - 4, 43), (cx - 4, 36), (cx, 32), (cx + 4, 36),
                       (cx + 4, 43)], fill=masonry[0])
        brush.line([(cx - 3, 42), (cx - 3, 36), (cx, 33)], fill=masonry[5])
        brush.rectangle((cx - 2, 36, cx + 2, 41), fill=roof[0])
        brush.line((cx - 1, 37, cx - 1, 40), fill='#669080')
        brush.line((cx, 35, cx, 41), fill=brass[0])
        brush.line((cx - 4, 43, cx + 4, 43), fill=masonry[5])
    brush.polygon([(25, 55), (25, 42), (28, 38), (33, 36), (38, 38), (41, 42), (41, 55)], fill=masonry[0])
    brush.line([(25, 51), (25, 43), (28, 39), (33, 37), (39, 40)], fill=masonry[5], width=2)
    brush.polygon([(27, 56), (27, 43), (30, 40), (34, 39), (37, 41), (39, 44), (39, 56)], fill=OAK[2])
    for x in (28, 30, 32, 35, 37):
        brush.line((x, 43 if x in (28, 37) else 41, x, 55), fill=OAK[4 + x % 2])
    brush.line((33, 41, 33, 56), fill=OAK[1])
    for y in (46, 51):
        brush.line((28, y, 38, y), fill=OAK[2])
    brush.point((32, 49), fill=brass[2])
    brush.point((35, 49), fill=brass[2])
    brush.polygon([(25, 55), (41, 55), (44, 59), (22, 59)], fill=masonry[1])
    brush.polygon([(26, 55), (40, 55), (42, 57), (24, 57)], fill=masonry[4])
    brush.line((24, 58, 42, 58), fill=masonry[5])
    return image


def assets():
    oak = paint_oak(7103)
    smaller_oak = paint_oak(1743, broad=False).transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    return {
        'ages-grove-ancient-oak': (oak, [59, 77], ['A02', 'A07', 'A08']),
        'ages-grove-ritual-court': (paint_ritual_court(), [0, 0], ['A01', 'A02', 'A12']),
        'ages-wildwood-oak': (smaller_oak, [60, 77], ['A04', 'A07', 'A08']),
        'ages-crownpool-shrine': (paint_shrine(), [21, 44], ['A01', 'A11', 'A12']),
        'ages-elderhall-chapterhouse': (paint_chapterhouse(), [32, 59], ['A01', 'A07', 'A12']),
        'ages-mirefen-sedge': (paint_sedge(), [16, 29], ['A06', 'A11', 'A14']),
    }


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, default=ROOT / 'public/game/props')
    parser.add_argument('--receipt', type=Path)
    parser.add_argument('--check', action='store_true', help='Verify shipped pixels independently of encoder version')
    args = parser.parse_args()
    records = {}
    if not args.check:
        args.output.mkdir(parents=True, exist_ok=True)
    for slug, (image, anchor, references) in assets().items():
        path = args.output / f'{slug}.png'
        if args.check:
            with Image.open(path) as shipped:
                if shipped.size != image.size or shipped.convert('RGBA').tobytes() != image.tobytes():
                    raise SystemExit(f'Landmark recipe differs from shipped pixels: {path.name}')
        else:
            image.save(path, compress_level=9)
        records[slug] = {
            'file': path.name, 'size': image.size, 'ground_anchor': anchor,
            'reference_style_ids': references, 'sha256': sha256(path.read_bytes()).hexdigest(),
            'source_type': 'original_programmatic', 'method': 'authored Python/Pillow pixel-art recipe',
        }
    if args.receipt:
        args.receipt.write_text(json.dumps(records, indent=2, sort_keys=True) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
