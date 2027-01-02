"""Oak, wildflowers, grasses and rose briars built in the space of the set."""
from math import cos, pi, sin, sqrt

from mathutils import Vector

from road33 import ATLAS, Surface, VEGETATION, WIND, atlas_point, atlas_rect, height, path_distance, tint

ROOTED = 2 | VEGETATION
FLEX = ROOTED | WIND
OLIVE = ((75, 106, 51), (104, 139, 53), (127, 150, 61), (159, 167, 68),
         (79, 116, 58), (121, 145, 82), (178, 176, 83), (136, 151, 51))
SHADE = ((44, 78, 45), (53, 92, 48), (68, 102, 47), (91, 118, 58),
         (69, 109, 71), (94, 124, 77), (64, 91, 61))
SUN = ((145, 166, 62), (171, 179, 77), (194, 194, 88), (203, 197, 87),
       (122, 151, 57), (159, 169, 99), (213, 191, 83))
ROSES = (((161, 58, 39), (230, 87, 44), (253, 125, 53)),
         ((170, 63, 80), (216, 71, 87), (243, 110, 112)),
         ((201, 104, 50), (244, 163, 67), (255, 192, 89)),
         ((179, 84, 58), (238, 133, 78), (250, 171, 99)))
FLOWERS = (
    ((179, 166, 125), (242, 231, 195), (252, 243, 221)),
    ((152, 103, 36), (232, 172, 50), (253, 206, 72)),
    ((87, 56, 135), (138, 109, 197), (167, 135, 217)),
    ((69, 74, 139), (107, 131, 202), (149, 168, 222)),
    ((133, 66, 106), (189, 111, 153), (226, 150, 173)),
)
BARK = atlas_rect(1024, 0)
CANOPY = atlas_rect(1536, 0)
LEAF = atlas_rect(1024, 512, 256)
PETAL = atlas_rect(1280, 512, 256)
STEM = atlas_rect(1280, 768, 256)


def tube(surface, rng, stations, sides, bark=True, color=(103, 89, 58)):
    """A swept piece of bark with longitudinal ridges and pointed knots."""
    rings = []
    radii = [rng.uniform(.77, 1.16) for _ in range(sides)]
    for n, (p, radius) in enumerate(stations):
        p = Vector(p)
        before = Vector(stations[max(0, n - 1)][0])
        after = Vector(stations[min(len(stations) - 1, n + 1)][0])
        axis = (after - before).normalized()
        rad = Vector((0, 1, 0)).cross(axis).normalized()
        across = axis.cross(rad)
        ring = []
        for i, ridge in enumerate(radii):
            angle = 2 * pi * i / sides + .21 * n + .08 * sin(i * 2.7)
            scale = radius * ridge * (1 + .1 * sin(n * 1.6 + i * 3.7))
            ring.append(tuple(p + (rad * cos(angle) + across * sin(angle)) * scale))
        rings.append(surface.points(ring))
    for n in range(len(rings) - 1):
        for i in range(sides):
            j = (i + 1) % sides
            corners = (rings[n][i], rings[n][j], rings[n + 1][j], rings[n + 1][i])
            shade = .74 + .27 * sin(i * 1.3 + n * .37) ** 2
            if bark:
                uv = [atlas_point(BARK, c / sides, 1 - r / (len(rings) - 1))
                      for c, r in ((i, n), (i + 1, n), (i + 1, n + 1), (i, n + 1))]
                if stations[-1][0][2] < .9:
                    # Roots need the damp end of the bark quilt even at their tips.
                    uv = [atlas_point(BARK, .06 + c * .86 / sides, .95 - r * .20 / (len(rings) - 1))
                          for c, r in ((i, n), (i + 1, n), (i + 1, n + 1), (i, n + 1))]
                surface.face(corners, tint(color, shade), ATLAS, uv, True)
            else:
                surface.face(corners, tint(color, shade), smooth_normals=True)
    surface.face(rings[-1], tint(color, .71), 2, smooth_normals=True)
    return rings


def leaf(surface, origin, direction, length, width, color, roll=0, flexible=True, fine=True):
    center = Vector(origin)
    axis = Vector(direction).normalized()
    cross = axis.cross(Vector((0, 0, 1)))
    if cross.length < .04:
        cross = axis.cross(Vector((0, 1, 0)))
    cross.normalize()
    up = cross.cross(axis)
    cross = cross * cos(roll) + up * sin(roll)
    up = cross.cross(axis)
    base, tip = center - axis * length * .43, center + axis * length * .57
    shoulder = center - axis * length * .1
    lobe = center + axis * length * .22
    kind = (FLEX if flexible else ROOTED) | ATLAS
    if not fine:
        # Three planes fold around a lifted vein and leave a clean edge.
        shape = surface.points((base, shoulder + cross * width, tip, lobe - cross * width * .88,
                                center + up * width * .35))
        uv = [atlas_point(LEAF, s, t) for s, t in ((.5, 0), (.06, .34), (.5, 1), (.91, .63), (.5, .47))]
        shades = (.77, .93, 1.16, 1.01, 1.08)
        for face in ((0, 1, 4), (1, 2, 4), (0, 2, 3)):
            surface.face(tuple(shape[i] for i in face), tuple(tint(color, shades[i]) for i in face),
                         kind, [uv[i] for i in face])
        return
    corners = surface.points((
        base, shoulder + cross * width, lobe + cross * width * .72, tip,
        lobe - cross * width * .61, shoulder - cross * width * .89, center + up * width * .22,
    ))
    face_colors = (.68, .85, .99, .91, .83, .73)
    uv = [atlas_point(LEAF, s, t) for s, t in (
        (.5, 0), (.03, .34), (.12, .66), (.5, 1), (.87, .66), (.95, .34), (.5, .47))]
    for i, shade in enumerate(face_colors):
        j = (i + 1) % 6
        surface.face((corners[i], corners[j], corners[-1]),
                     (tint(color, shade), tint(color, shade * 1.06), tint(color, 1.10)),
                     kind, (uv[i], uv[j], uv[-1]))


def spray(surface, rng, center, spread, count, palette, leaf_scale, fine=True):
    center = Vector(center)
    for i in range(count):
        azimuth = rng.uniform(0, 2 * pi)
        scale = sqrt(rng.random())
        x = cos(azimuth) * spread[0] * scale
        y = sin(azimuth) * spread[1] * scale
        z = rng.uniform(-spread[2], spread[2]) * (1 - .67 * scale)
        direction = (x + rng.uniform(-.68, .68), y + rng.uniform(-.68, .68),
                     rng.uniform(-.87, .87))
        size = rng.uniform(.55, 1.31) * leaf_scale
        leaf(surface, center + Vector((x, y, z)), direction, size,
             size * rng.uniform(.26, .49), rng.choice(palette), rng.uniform(-1.2, 1.2), fine=fine)


def canopy_volume(surface, rng, center, reach, palette):
    """A painted core gives silhouette sprays continuous occlusion and shade."""
    x, y, z = center
    rings = []
    greens = rng.choice(palette)
    colors = (min(255, greens[0] + 127), min(255, greens[1] + 110), min(255, greens[2] + 117))
    section = (.20 + .16 * sin(x * 4.53), .20 + .17 * sin(y * 3.27))
    seed = rng.uniform(0, 2 * pi)
    ruffles = [rng.uniform(.81, 1.16) for _ in range(7)]
    for level, scale in ((-.62, .38), (-.08, .91), (.48, .64)):
        ring = []
        for n, bump in enumerate(ruffles):
            angle = 2 * pi * n / len(ruffles) + seed + level * .69
            odd = .82 if n % 3 == 1 else 1
            ring.append((x + cos(angle) * reach[0] * scale * bump * odd,
                         y + sin(angle) * reach[1] * scale * bump * odd,
                         z + (level + rng.uniform(-.15, .15)) * reach[2]))
        rings.append(surface.points(ring))
    for corners, shade in ((rings[0][::-1], .72), (rings[-1], 1.12)):
        uv = [atlas_point(CANOPY, section[0] + .28 + .29 * (surface.vertices[i][0] - x) / reach[0],
                          section[1] + .28 + .29 * (surface.vertices[i][1] - y) / reach[1]) for i in corners]
        surface.face(corners, tint(colors, shade), ATLAS | VEGETATION, uv, smooth_normals=True)
    for i, (a, b) in enumerate(zip(rings, rings[1:])):
        for n in range(len(a)):
            k = (n + 1) % len(a)
            lo = (.76 + i * .14) * rng.uniform(.92, 1.04)
            hi = (.89 + i * .12) * rng.uniform(.96, 1.07)
            left, right = section[0] + n * .084, section[0] + (n + 1) * .084
            top, bottom = section[1] + i * .26, section[1] + (i + 1) * .26
            uv = [atlas_point(CANOPY, s, t) for s, t in ((left, top), (right, top), (right, bottom), (left, bottom))]
            surface.face((a[n], a[k], b[k], b[n]),
                         (tint(colors, lo), tint(colors, lo * .94),
                          tint(colors, hi), tint(colors, hi * 1.04)), ATLAS | VEGETATION, uv, smooth_normals=True)


def build_oak(rng):
    oak = Surface("Old oak trunk, crown and roots")
    patina = Surface("Oak moss, bark seams and shelf fungi")
    crown = Surface("Oak canopy and edge leaves")
    distant = Surface("Woodland understory")
    base = (-5.05, 4.86, height(-5.05, 4.86))
    x, y, z = base
    trunk = ((x, y, z - .29), (x + .14, y + .08, .98), (x - .12, y + .27, 1.63),
             (x - .48, y + .48, 2.41), (x - .32, y + .59, 3.28),
             (x + .14, y + .69, 4.13), (x + .95, y + .45, 5.09),
             (x + 2.00, y + .41, 5.61), (x + 2.76, y + .46, 6.14))
    trunk_rings = tube(oak, rng, list(zip(trunk, (1.20, .87, .74, .67, .58, .48, .37, .23, .07))),
         13, color=(247, 233, 203))
    branches = [
        (((-5.41, 5.45, 2.34), (-4.91, 6.21, 2.91), (-3.96, 6.46, 3.45), (-2.56, 6.76, 3.59),
          (-1.29, 7.2, 3.91), (.07, 7.67, 4.04)), (.37, .27, .20, .134, .086, .021)),
        (((-5.43, 5.33, 2.63), (-6.19, 4.85, 3.13), (-7.27, 4.57, 3.41), (-8.59, 4.98, 3.67)),
         (.38, .29, .154, .032)),
        (((-3.96, 6.46, 3.45), (-3.83, 5.75, 3.98), (-3.13, 5.44, 4.14), (-2.36, 5.0, 3.97)),
         (.16, .109, .068, .017)),
        (((-5.33, 5.27, 2.55), (-6.24, 5.57, 3.59), (-7.2, 5.95, 4.08), (-8.88, 6.72, 4.4),
          (-10.15, 7.1, 4.95)), (.54, .42, .31, .18, .028)),
        (((-6.67, 5.73, 3.72), (-7.15, 5.07, 4.29), (-7.69, 4.41, 5.05), (-8.31, 3.48, 5.63)),
         (.25, .19, .12, .025)),
        (((-5.14, 5.48, 3.84), (-4.64, 4.76, 4.48), (-3.48, 3.36, 4.56), (-2.29, 2.47, 4.44),
          (-1.16, 1.74, 4.73)), (.46, .34, .27, .13, .023)),
        (((-4.91, 4.99, 4.20), (-5.29, 4.05, 4.86), (-5.67, 3.33, 4.76), (-6.22, 2.29, 5.05)),
         (.27, .19, .10, .028)),
        (((-3.41, 3.32, 4.55), (-2.61, 3.61, 4.99), (-1.24, 3.84, 4.94), (.28, 4.27, 5.28),
          (1.53, 4.51, 5.65)), (.24, .19, .14, .081, .025)),
        (((-3.18, 5.36, 5.50), (-1.61, 5.98, 5.17), (-.37, 6.23, 4.88), (.76, 6.04, 4.46),
          (1.40, 5.80, 4.51)), (.28, .22, .17, .10, .023)),
        (((-5.21, 5.33, 3.34), (-5.26, 6.71, 4.16), (-5.11, 7.61, 4.57), (-4.77, 8.68, 5.42),
          (-4.36, 9.34, 5.61)), (.46, .33, .24, .15, .027)),
        (((-3.44, 5.45, 5.31), (-2.61, 6.94, 6.13), (-2.08, 8.03, 6.30), (-.71, 8.74, 6.47)),
         (.29, .22, .129, .025)),
    ]
    tips = []
    for points, widths in branches:
        tube(oak, rng, list(zip(points, widths)), 8, color=(245, 226, 197))
        tips.extend([points[-1], points[-2]])
        a, b = map(Vector, points[-3:-1])
        for sign in (-1, 1) if rng.random() < .79 else (1,):
            start = a.lerp(b, rng.uniform(.52, .88))
            end = b + Vector((rng.uniform(-.75, .75), sign * rng.uniform(.72, 1.62),
                              rng.uniform(-.18, .86)))
            middle = start.lerp(end, .56) + Vector((0, 0, .13))
            tube(oak, rng, [(start, .127), (middle, .067), (end, .013)], 5,
                 color=(236, 207, 171))
            tips.append(tuple(end))
    for i, angle in enumerate((-.41, -1.22, -1.85, -2.46, 2.81, 2.18, .65, 1.29)):
        reach = (2.75, 3.42, 2.36, 2.73, 2.49, 2.18, 2.61, 1.71)[i]
        curl = (-.47, -.24, .52, -.47, .36, -.6, .1, .55)[i]
        root = []
        for j, (distance, uplift, radius) in enumerate(((.32, .84, .43), (.84, .45, .32),
                                                        (1.54, .27, .23), (reach, -.04, .061))):
            a = x + cos(angle + curl * j / 3) * distance
            b = y + sin(angle + curl * j / 3) * distance
            root.append(((a, b, height(a, b) + uplift), radius))
        tube(oak, rng, root, 8, color=(251, 226, 186))
        for j in range(4):
            along = .24 + j * .17
            pos = Vector(root[1][0]).lerp(Vector(root[2][0]), along) + Vector((0, 0, .25))
            leaf(patina, pos, (cos(angle), sin(angle), .16), rng.uniform(.15, .39),
                 rng.uniform(.067, .11), rng.choice(OLIVE), rng.uniform(-.33, .39), False)
    # Each shelf cap is rooted inside the actual swept bark, across the
    # outermost near-south edge, and projects out toward the clearing.
    for i in range(4):
        ring = 1 if i < 3 else 2
        fraction = (.12 + i * .30) if i < 3 else (.17 + (i - 3) * .32)
        index = 9 if i % 4 else 8
        origin = Vector(oak.vertices[trunk_rings[ring][index]]).lerp(
            Vector(oak.vertices[trunk_rings[ring + 1][index]]), fraction)
        radius = rng.uniform(.14, .26)
        x0, y0, z = origin
        cx, cy = x0 + .032, y0 - radius * .25
        f = []
        for n in range(12):
            angle = n * 2 * pi / 12
            f.append((cx + cos(angle) * radius, cy + sin(angle) * radius * .72, z + .03 * cos(angle)))
        lower = [(a, b, c - .045) for a, b, c in f]
        a, b = patina.points(f), patina.points(lower)
        core = patina.points(((cx - .04, cy + .098, z + .081),))[0]
        for n in range(12):
            j = (n + 1) % 12
            patina.face((a[n], a[j], core), ((155, 101, 48), (191, 139, 69), (100, 64, 35)))
            patina.face((a[j], a[n], b[n], b[j]), (173, 139, 92))
    for tip in tips:
        bright = SUN if rng.random() < .40 else OLIVE + SHADE
        x, y, z = tip
        cover = (.71, .64, .51) if z > 4 else (.75, .60, .54)
        canopy_volume(crown, rng, (x, y, z + .055), cover, SHADE + OLIVE)
        spray(crown, rng, tip, (rng.uniform(.79, 1.33), rng.uniform(.65, 1.09), .65),
              19, bright, rng.uniform(.21, .37), fine=False)
    for pos in ((-5.2, 3.6, 3.78), (-6.2, 5.2, 3.66), (-6.5, 6.2, 3.52),
                (-3.9, 4.4, 3.89), (-3.5, 6.1, 3.19), (-2.49, 6.57, 3.47),
                (-.79, 6.84, 3.94), (.61, 7.31, 4.19), (1.25, 6.75, 4.33)):
        canopy_volume(crown, rng, pos, (.68, .51, .44), SHADE + OLIVE)
        spray(crown, rng, pos, (.76, .63, .36), 24, SUN + OLIVE, .27, fine=False)
    for x, y, trunk_height in (
        (-11.5, 7.92, 4.21), (-12.3, .62, 3.45), (-15.2, 12.25, 5.08),
        (-8.53, 13.28, 4.86), (-5.18, 16.3, 4.15),
        (11.8, 14.89, 4.75), (9.52, 20.5, 4.43), (-19.7, 18.22, 5.42),
        (-19.04, -1.03, 4.53), (15.09, 19.26, 5.52),
    ):
        z = height(x, y)
        sx, sy = rng.uniform(-1.14, 1.14), rng.uniform(-.38, .63)
        end = (x + sx, y + sy, z + trunk_height)
        tube(distant, rng, [((x, y, z - .05), .32), ((x + sx * .31, y, z + 1.26), .25),
                             ((x + sx * .64, y + sy * .7, z + trunk_height * .63), .14),
                             (end, .043)], 6, color=(167, 168, 139))
        for n in range(4):
            angle = n * 2 * pi / 4
            a = (end[0] + cos(angle) * rng.uniform(.71, 1.44),
                 end[1] + sin(angle) * rng.uniform(.76, 1.30),
                 end[2] - .71 + rng.uniform(-.76, .39))
            joint = (x + sx * .37, y + sy * .32, z + trunk_height * (.53 + .07 * (n % 2)))
            knee = Vector(joint).lerp(Vector(a), .57) + Vector((0, 0, -.17))
            tube(distant, rng, [(joint, .15), (knee, .083), (a, .018)], 4,
                 color=(183, 176, 132))
            canopy_volume(distant, rng, a, (1.32, 1.17, 1.20), SHADE + OLIVE)
            spray(distant, rng, a, (1.40, 1.26, .73), 19, SHADE + OLIVE, .49, fine=False)
    # Low hedges soften the transition under the painted hills.
    for x, y in ((-9.3, 5.82), (-11.05, 8.94), (-8.79, 11.5), (-6.86, 11.5),
                 (-4.23, 14.75), (-8.94, 16.88), (8.54, 14.1), (10.5, 12.57),
                 (12.78, 16.8), (-10.94, 1.85), (-15.8, 1.3), (-14.05, -2.51),
                 (-7.24, -1.37)):
        a = (x, y, height(x, y) + rng.uniform(.31, .45))
        canopy_volume(distant, rng, a, (.96, .89, .70), SHADE + OLIVE)
        spray(distant, rng, a, (1.25, .92, .49), 26, OLIVE + SHADE, .36, fine=False)
    return oak, patina, crown, distant


def grass_blade(surface, rng, x, y, z, reach, color):
    angle = rng.uniform(0, 2 * pi)
    wind = Vector((cos(angle), sin(angle), 0))
    width = Vector((-wind.y, wind.x, 0)) * rng.uniform(.018, .05) * (reach / .29) ** .48
    root = Vector((x, y, z))
    mid = root + wind * reach * .21 + Vector((0, 0, reach * .67))
    top = root + wind * reach * rng.uniform(.28, .84) + Vector((0, 0, reach))
    corners = surface.points((root - width * .22, mid + width * .65, mid - width * .53, top))
    blade = [atlas_point(STEM, u, v) for u, v in ((.5, .02), (.85, .58), (.12, .58), (.5, .96))]
    surface.face(corners[:3], (tint(color, .49), tint(color, .84), tint(color, 1.04)),
                 (ROOTED | ATLAS, FLEX | ATLAS, FLEX | ATLAS), blade[:3])
    surface.face((corners[2], corners[1], corners[3]),
                 (tint(color, 1.04), tint(color, .84), tint(color, 1.23)), FLEX | ATLAS, (blade[2], blade[1], blade[3]))


def blossom(surface, rng, pos, size, palette, normal=None, petals=5, bell=False):
    center = Vector(pos)
    normal = Vector(normal or (rng.uniform(-.67, .67), rng.uniform(-.79, -.08), 1)).normalized()
    a = normal.cross(Vector((0, 0, 1)))
    if a.length < .04:
        a = normal.cross(Vector((0, 1, 0)))
    a.normalize()
    b = normal.cross(a)
    start = rng.uniform(0, 2 * pi)
    inner_color, middle, edge = palette
    for index in range(petals):
        angle = start + index * 2 * pi / petals
        out = a * cos(angle) + b * sin(angle)
        sideways = a * -sin(angle) + b * cos(angle)
        petal = size * rng.uniform(.78, 1.13)
        base = center + out * petal * .10
        rim = center + out * petal + normal * petal * (.56 if bell else .11)
        saddle = center + out * petal * .70 + normal * petal * (.31 if bell else -.09)
        width = (.26 if bell else .36) * petal
        pigment = (inner_color, middle, tint(edge, 1.06), middle)
        uv = [atlas_point(PETAL, u, v) for u, v in ((.5, .04), (.07, .63), (.5, .96), (.93, .63))]
        surface.patch((base, saddle - sideways * width, rim, saddle + sideways * width),
                      pigment, FLEX | ATLAS, uv)
    jewel = size * .29
    surface.patch((center - a * jewel, center - b * jewel, center + a * jewel, center + b * jewel),
                  (217, 154, 50) if not bell else (244, 202, 133), FLEX)


def flower_stalk(surface, rng, x, y, z, reach, species):
    angle = rng.uniform(0, 2 * pi)
    bend = Vector((cos(angle + .3), sin(angle + .3), 0)) * reach * rng.uniform(.14, .38)
    root = Vector((x, y, z))
    head = root + bend + Vector((0, 0, reach))
    knee = root + .31 * bend + Vector((0, 0, reach * .57))
    stem_color = (98, 120, 52)
    sides = Vector((sin(angle), -cos(angle), 0)) * .009
    surface.patch((root - sides, root + sides, knee + sides * .72, knee - sides * .72),
                  stem_color, (ROOTED, ROOTED, FLEX, FLEX))
    surface.patch((knee - sides * .72, knee + sides * .72, head + sides * .4, head - sides * .4),
                  (128, 148, 65), FLEX)
    if species in (2, 3):
        for i in range(3):
            pos = head - Vector((.13 * bend.x * i, .13 * bend.y * i, i * reach * .15))
            pos += Vector((cos(angle + i * 1.75), sin(angle + i * 1.75), 0)) * reach * .13
            blossom(surface, rng, pos, reach * rng.uniform(.126, .173), FLOWERS[species],
                    petals=3, bell=True)
    else:
        blossom(surface, rng, head, reach * rng.uniform(.16, .25), FLOWERS[species],
                petals=5 if species else 6)
    leaf(surface, knee + sides * 3, (cos(angle), sin(angle), .24), reach * .35,
         reach * .085, rng.choice(OLIVE), rng.uniform(-.4, .5), fine=False)


def plant_banks(rng):
    grass = Surface("Grass tussocks and golden seed blades")
    flowers = Surface("Daisies, buttercups and violet bells")
    shrubs = Surface("Fern and bramble banks")
    roses = Surface("Climbing briars on the ruin")
    for i in range(565):
        y = rng.uniform(-8.6, 26)
        x = rng.uniform(-21, 20)
        if i < 325:
            y = rng.uniform(-5.8, 17.1)
            x = rng.choice((-1, 1)) * rng.uniform(2.81 if y < 4 else 3.23, 8.65)
        if path_distance(x, y) < .045 or (4.40 < x < 6.6 and y > 4.5):
            continue
        west_track = abs(y - (1.3 - .23 * (x + 4) + .6 * sin(x * .37))) < .85
        if -17 < x < -2 and west_track:
            continue
        if -4.7 < x < -2.65 and 1.28 < y < 3.77 and i % 4:
            continue
        reach = rng.uniform(.14, .64) * (1.30 if y < -.8 else 1)
        color = rng.choice(OLIVE + SHADE)
        if y < .25 and x > 0:
            x -= .66 + .39 * sin(y * .74)
        elif y < -.75 and x < -2.6:
            x += .35
        for _ in range(rng.randint(2, 5)):
            a, b = x + rng.uniform(-.125, .125), y + rng.uniform(-.19, .19)
            grass_blade(grass, rng, a, b, height(a, b), reach * rng.uniform(.59, 1.2), color)
    # Hand-placed clumps follow the lane and define the foreground crop.
    clusters = (
        (-3.07, -3.33, .44, 0), (3.52, -3.29, .63, 2), (2.93, -2.69, .58, 0),
        (-3.35, -2.51, .65, 2), (-3.29, -.75, .55, 1), (4.02, -1.52, .72, 1),
        (3.60, .01, .61, 2), (-4.05, -.14, .68, 0), (-3.68, .78, .43, 1),
        (-5.16, 1.92, .56, 2), (-5.5, 2.66, .86, 3), (-6.19, 2.76, .75, 0),
        (-3.67, 4.66, .63, 0), (-2.65, 5.42, .87, 2), (-2.03, 6.43, .6, 1),
        (-1.37, 6.60, .63, 0), (-1.62, 8.13, .67, 3), (-3.67, 8.24, .75, 0),
        (.13, 8.76, .51, 0), (.9, 8.26, .54, 1), (1.09, 9.37, .42, 2),
        (4.1, 2.68, .73, 1), (3.59, 4.95, .49, 2), (4.09, 5.57, .53, 1),
        (4.17, 7.27, .46, 0), (4.27, 8.65, .46, 0), (4.39, 9.63, .63, 2),
        (6.8, 9.49, .78, 0), (6.88, 7.61, .78, 1), (7.38, 4.71, .88, 2),
        (-8.35, 2.68, 1.2, 0), (-8.93, 5.68, 1, 1), (-10.61, .42, .8, 2),
        (-9.31, -.63, 1, 1), (-5.75, -1.2, .8, 0), (-6.3, -.71, .7, 3),
        (-6.63, 1.1, .7, 1), (-8.31, 1.17, .8, 4), (-10.23, 4.39, .88, 2),
        (-7.03, 6.86, 1.1, 1), (-5.69, 7.27, 1.05, 0), (-7.44, 4.53, .8, 2),
    )
    clusters += ((-3.18, -2.97, .62, 2), (-3.61, -1.72, .83, 3), (3.49, -1.98, .78, 2),
                 (3.81, .91, .69, 2), (-4.02, .36, .63, 2), (-4.63, 1.82, .63, 2),
                 (-4.3, 3.22, .43, 3), (-2.97, 4.14, .53, 2), (-2.33, 5.83, .66, 2),
                 (-1.65, 6.89, .8, 2), (.53, 8.49, .57, 2), (4.28, 7.59, .60, 2),
                 (-6.02, 1.52, .79, 3), (-7.05, 3.04, .75, 2), (-10.12, 4.26, .97, 2))
    for x, y, radius, species in clusters:
        if x > 2.85 and y < 3:
            x -= .65 + .31 * sin(y * .61)
        elif x < -2.7 and y < -.1:
            x += .48
        foreground = y < 5.1 and x > -8
        for i in range(5 if foreground else 4):
            angle = rng.uniform(0, 2 * pi)
            width = radius * sqrt(rng.random())
            a, b = x + cos(angle) * width, y + sin(angle) * width
            z = height(a, b)
            appetite = rng.uniform(.24, .67) * (1.1 if species in (2, 3) else 1) * (1.24 if foreground else 1)
            flower_stalk(flowers, rng, a, b, z, appetite, species)
            for _ in range(2):
                grass_blade(grass, rng, a + rng.uniform(-.1, .1), b + rng.uniform(-.1, .1), z,
                            appetite * rng.uniform(.58, 1.21), rng.choice(OLIVE + SUN))
    for i in range(45):
        x = rng.uniform(-16, 10)
        y = rng.uniform(-5, 18)
        if path_distance(x, y) < .36 or (4.17 < x < 6.7 and y > 4.4):
            continue
        if -4.9 < x < -1.8 and 0 < y < 3.8:
            continue
        reach = rng.uniform(.25, .71)
        base = Vector((x, y, height(x, y)))
        for n in range(3):
            angle = n * 2 * pi / 3 + rng.uniform(-.65, .65)
            away = Vector((cos(angle), sin(angle), 0))
            across = Vector((-away.y, away.x, 0))
            tip = away * reach + Vector((0, 0, reach * .62))
            hue = rng.choice(OLIVE)
            for tier in range(1, 4):
                k = tier / 4
                center = base + tip * k + Vector((0, 0, sin(k * pi) * reach * .32))
                for side in (-1, 1):
                    width = reach * (.49 - k * .21)
                    direction = (away * .4 + across * side + Vector((0, 0, .23))).normalized()
                    leaf(shrubs, center + direction * width * .22, direction, width, width * .28,
                         tint(hue, .72 + k * .45), rng.uniform(-.32, .33), fine=False)
    for x, y, r in ((-4.89, 5.47, .73), (-6.84, 4.91, .73), (-7.18, 6.11, .77),
                    (-8.33, 6.85, .89), (-10.4, 7.86, 1.11), (-10.9, 4.08, .91),
                    (-12.17, 7.92, 1.15), (-3.91, 7.73, .69), (-1.68, 9.57, .84),
                    (-.45, 9.44, .72), (6.85, 10.38, .74), (8.23, 10.24, .91),
                    (-4.01, -1.84, .55), (4.46, .63, .64), (7.4, -1.71, .94)):
        z = height(x, y) + r * .44
        spray(shrubs, rng, (x, y, z), (r, r * .68, r * .48), 22, OLIVE + SHADE, r * .56, fine=False)
    # The mantle climbs the left jamb and crawls over the crown. The soffit
    # and the center of the opening are clear, including in the three-quarter view.
    vines = (
        ((.13, 10.11, .23), (.55, 10.05, 1.0), (.40, 10.02, 1.72), (.91, 10.01, 2.76),
         (1.24, 10.02, 3.43), (1.91, 10.0, 4.04), (2.61, 10.16, 4.5), (3.23, 10.46, 4.31)),
        ((-.82, 10.14, .26), (-.35, 10.11, .97), (-.68, 10.11, 1.61),
         (-.22, 10.11, 1.94), (.09, 10.18, 2.19), (.49, 10.31, 2.48)),
        ((4.61, 10.17, .22), (4.59, 10.06, .82), (4.34, 10.05, 1.39),
         (4.58, 10.07, 2.05), (4.78, 10.37, 2.55), (4.62, 10.69, 2.9)),
        ((.46, 11.69, .44), (.62, 11.81, 1.41), (.42, 11.87, 2.21),
         (.74, 11.87, 2.93), (1.17, 11.84, 3.58), (1.74, 11.78, 4.09)),
        ((1.28, 10.46, 3.92), (1.66, 10.91, 4.17), (2.16, 11.14, 4.37),
         (2.86, 11.23, 4.44), (3.65, 11.10, 4.1), (4.01, 10.71, 3.78)),
    )
    for vine in vines:
        tube(roses, rng, [(pos, .034 - n * .002) for n, pos in enumerate(vine)],
             5, False, (123, 111, 58))
        for a, b in zip(vine, vine[1:]):
            for i in range(11):
                along = Vector(a).lerp(Vector(b), (i + rng.uniform(.1, .9)) / 11)
                pos = along + Vector((rng.uniform(-.19, .19), rng.uniform(-.135, .095),
                                     rng.uniform(-.14, .13)))
                direction = pos - along + Vector((0, 0, .09))
                size = rng.uniform(.135, .285)
                leaf(roses, pos, direction, size, size * .42, rng.choice(OLIVE + SHADE + SUN),
                     rng.uniform(-1, 1), fine=False)
                if i in (1, 3, 4, 6, 7, 9):
                    blossom(roses, rng, pos + Vector((0, -.069, .063)), rng.uniform(.085, .158),
                            rng.choice(ROSES), (rng.uniform(-.8, .8), -1, .55), petals=6)
    return grass, flowers, shrubs, roses
