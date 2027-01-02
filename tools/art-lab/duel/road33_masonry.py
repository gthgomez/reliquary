"""Local UV paint for the cut masonry, clay lane and weathered verge."""
from math import cos, pi, sin

from road33 import ATLAS, Surface, TERRAIN, atlas_rect, height, path_center, path_distance, path_width, rect_uv, tint

# Varied sandstone ochres, warm slate, and damp green-gray rock.
STONE_PAINT = tuple((ATLAS, atlas_rect(i % 4 * 256, 512 + i // 4 * 256, 256)) for i in (0, 1, 2, 3, 4, 5))
GRIT_PAINT = tuple((ATLAS, atlas_rect(i % 4 * 256, 512 + i // 4 * 256, 256)) for i in (1, 3, 6, 7))
LICHEN_UV = atlas_rect(1024, 768, 256)
LICHEN = ((120, 143, 46), (162, 157, 66), (85, 108, 54), (181, 166, 89), (81, 83, 48))


def face_uv(points, rect):
    u, v, w, h = rect
    low = [min(p[i] for p in points) for i in range(3)]
    ranges = [max(p[i] for p in points) - low[i] for i in range(3)]
    s, t = sorted(range(3), key=lambda i: ranges[i], reverse=True)[:2]
    if t == 2 or ranges[s] < 1e-5:
        return [(u + w * (p[s] - low[s]) / max(1e-5, ranges[s]),
                 v + h * (1 - (p[t] - low[t]) / max(1e-5, ranges[t]))) for p in points]
    return [(u + w * (p[s] - low[s]) / max(1e-5, ranges[s]),
             v + h * (p[t] - low[t]) / max(1e-5, ranges[t])) for p in points]


def block(surface, rng, profile, front, back, color, joint=.054):
    """Chamfer a CCW XZ cross-section both along the face and into the jamb."""
    cx = sum(x for x, _ in profile) / len(profile)
    cz = sum(z for _, z in profile) / len(profile)
    chamfer = min(.13, joint * 2.1)
    corners = []
    for i, (x, z) in enumerate(profile):
        before = profile[i - 1]
        after = profile[(i + 1) % len(profile)]
        # Break the sharp corners and the intentionally small mortar gaps.
        corners.extend(((x + (before[0] - x) * chamfer, z + (before[1] - z) * chamfer),
                        (x + (after[0] - x) * chamfer, z + (after[1] - z) * chamfer)))
    edge = len(corners)
    rings = []
    for y, inset in ((front, 1 - chamfer), (front + joint, 1),
                     (back - joint, 1), (back, 1 - chamfer)):
        rings.append(surface.points([(cx + (x - cx) * inset, y, cz + (z - cz) * inset)
                                     for x, z in corners]))
    kind, rect = rng.choice(STONE_PAINT)
    surface.face(rings[0], color, kind, face_uv([surface.vertices[i] for i in rings[0]], rect))
    surface.face(rings[-1][::-1], tint(color, .89), kind,
                 face_uv([surface.vertices[i] for i in rings[-1][::-1]], rect))
    for layer in range(3):
        for i in range(edge):
            j = (i + 1) % edge
            indices = (rings[layer][j], rings[layer][i], rings[layer + 1][i], rings[layer + 1][j])
            points = [surface.vertices[n] for n in indices]
            side_z = points[0][0] - points[1][0]
            shade = (1.15 if side_z < -.06 else .86) if layer != 1 else (.98 if side_z < -.06 else .79)
            sample_kind, sample_rect = rng.choice(STONE_PAINT) if layer == 1 else (kind, rect)
            normal = ((points[1][1] - points[0][1]) * (points[2][0] - points[0][0])
                      - (points[1][0] - points[0][0]) * (points[2][1] - points[0][1]))
            if normal > .015 and layer == 1:
                shade *= .66
            surface.face(indices, tint(color, shade), sample_kind, face_uv(points, sample_rect))


def rectangle(x0, x1, z0, z1, rng):
    return [(x0 + rng.uniform(-.035, .035), z0 + rng.uniform(-.035, .035)),
            (x1 + rng.uniform(-.035, .035), z0 + rng.uniform(-.035, .035)),
            (x1 + rng.uniform(-.035, .035), z1 + rng.uniform(-.035, .035)),
            (x0 + rng.uniform(-.035, .035), z1 + rng.uniform(-.035, .035))]


def lichen(surface, rng, x, y, z, size, cap=False):
    points = []
    for n in range(6):
        angle = n * pi / 3
        radius = size * rng.uniform(.52, 1.24)
        a, b = radius * cos(angle), radius * sin(angle)
        points.append((x + a, y + b * .9, z + rng.uniform(-.008, .012)) if cap else
                      (x + a, y + rng.uniform(-.006, .004), z + b * .63))
    surface.patch(tuple(points), rng.choice(LICHEN), ATLAS, face_uv(points, LICHEN_UV))


def wall(surface, moss, rng, side, limits):
    for course, (left, right) in enumerate(limits):
        z0 = .21 + course * .35
        columns = max(1, round((right - left) / (.63 if course % 2 else .76)))
        cut = [left] + [left + (right - left) * n / columns + rng.uniform(-.12, .12)
                        for n in range(1, columns)] + [right]
        for x0, x1 in zip(cut, cut[1:]):
            y = side(x0) + rng.uniform(-.09, .064)
            thickness = rng.uniform(.64, 1.04)
            z1 = z0 + rng.uniform(.34, .38)
            color = rng.choice(((245, 232, 205), (211, 204, 180), (231, 211, 184),
                                (220, 231, 195), (234, 214, 191), (199, 201, 177)))
            block(surface, rng, rectangle(x0 + .018, x1 - .018, z0, z1, rng), y,
                  y + thickness, color)
            for _ in range(rng.randint(1, 4)):
                lichen(moss, rng, rng.uniform(x0 + .075, x1 - .07), y - .008,
                       rng.uniform(z0 + .07, z1 - .057), rng.uniform(.045, .16))


def build_ruin(rng):
    arch = Surface("Arch soffit and voussoirs")
    walls = Surface("Broken coursed walls")
    moss = Surface("Masonry lichen and gilt incisions")
    cx, spring, front, back = 2.60, 2.24, 10.21, 11.79
    inner_x, inner_z, outer_x, outer_z = 1.39, 1.44, 2.23, 2.06
    for sign in (-1, 1):
        pier_edges = sorted((cx + sign * inner_x, cx + sign * outer_x))
        for layer in range(6):
            z0 = -.075 + layer * .39
            z1 = .326 + layer * .39
            left, right = pier_edges
            base = .15 if layer == 0 else .035 if layer == 5 else 0
            color = rng.choice(((255, 236, 202), (230, 226, 206), (234, 222, 201),
                                (214, 220, 195), (223, 215, 194)))
            y = front + rng.uniform(-.072, .043) - base / 2
            block(arch, rng, rectangle(left - base, right + base, z0, z1, rng), y,
                  back + rng.uniform(-.058, .046) + base, color, joint=.042)
            for n in range(5):
                x = rng.uniform(left + .055, right - .045)
                lichen(moss, rng, x, y - .015, z0 + .064 + n * .048, rng.uniform(.027, .101))
    sections = 15
    # Recess the arch's structural backing behind the individually cut faces.
    # It closes distant hairline gaps while the front seams remain legible.
    frames = []
    for n in range(sections + 1):
        angle = n * pi / sections
        frames.append(arch.points(
            [(cx + rx * cos(angle), y, spring + rz * sin(angle))
             for rx, rz in ((inner_x + .03, inner_z + .024), (outer_x - .08, outer_z - .10))
             for y in (front + .24, back - .17)]
        ))
    for a, b in zip(frames, frames[1:]):
        for side in (0, 1):
            arch.face((a[side], a[2 + side], b[2 + side], b[side]), (83, 83, 65))
    for index in range(sections):
        a = index * pi / sections + .010
        b = (index + 1) * pi / sections - .010
        ring = rng.uniform(-.085, .078)
        keystone = index == sections // 2
        relief = .16 if keystone else 0
        profile = []
        for angle, outside in ((a, False), (b, False), (b, True), (a, True)):
            rx = outer_x + ring if outside else inner_x
            rz = outer_z + ring + relief if outside else inner_z
            profile.append((cx + cos(angle) * rx, spring + sin(angle) * rz))
        y = front - relief + rng.uniform(-.032, .044)
        color = rng.choice(((238, 216, 185), (237, 226, 206), (241, 229, 212),
                            (217, 219, 203), (222, 207, 188)))
        block(arch, rng, profile, y, back + rng.uniform(-.041, .057), color, joint=.04)
        angle = .5 * (a + b)
        for n in range(4):
            xs = cx + cos(angle + n * .025) * (outer_x - .16)
            zs = spring + sin(angle + n * .025) * (outer_z - .065)
            lichen(moss, rng, xs, y - .019, zs, rng.uniform(.024, .098))
        if keystone:
            # Raised lozenge in the keystone; angled planes retain the cut from either side.
            center = (cx, y - .062, spring + 1.81)
            a = (cx - .155, y - .01, spring + 1.81)
            b = (cx, y - .01, spring + 1.58)
            c = (cx + .155, y - .01, spring + 1.81)
            d = (cx, y - .01, spring + 2.04)
            for start, end, color in ((a, b, (130, 113, 71)), (b, c, (177, 153, 95)),
                                      (c, d, (215, 188, 129)), (d, a, (181, 156, 101))):
                moss.patch((start, end, center), color)
    wall(walls, moss, rng, lambda x: 10.38 + .15 * x,
         ((-4.7, .44), (-4.14, .48), (-3.98, .43), (-3.46, .39), (-2.99, .16),
          (-2.36, -1.17), (-2.17, -1.51)))
    wall(walls, moss, rng, lambda x: 12.2 + (x - 7) * .42,
         ((6.68, 10.1), (6.72, 9.7), (7.15, 9.32), (7.28, 8.76), (7.4, 8.14)))
    return arch, walls, moss


def stone(surface, rng, x, y, z, radius, stretch, high, cobble=False):
    rotation = rng.uniform(0, pi * 2)
    kind, rect = rng.choice(GRIT_PAINT if cobble else STONE_PAINT)
    color = rng.choice(((219, 206, 185), (226, 221, 202), (201, 204, 175),
                        (196, 184, 158), (179, 192, 170), (242, 230, 202)))
    ring_count = 5 if cobble else 7
    lateral = [rng.uniform(.74, 1.17) for _ in range(ring_count)]
    rings = []
    tilt_x, tilt_y = rng.uniform(-.28, .28), rng.uniform(-.25, .25)
    for fraction, elevation in ((.9, -.35), (1, .29), (.66, .86)):
        ring = []
        for index, width in enumerate(lateral):
            angle = rotation + index * 2 * pi / ring_count
            a, b = cos(angle) * radius, sin(angle) * radius * stretch
            ring.append((x + a * width * fraction + tilt_x * radius * elevation,
                         y + b * width * fraction + tilt_y * radius * elevation,
                         z + high * (elevation + rng.uniform(-.17, .17))))
        rings.append(surface.points(ring))
    cap_color = tint(color, rng.uniform(.81, 1.03))
    corners = [surface.vertices[index] for index in rings[-1]]
    surface.face(rings[-1], cap_color, kind, face_uv(corners, rect))
    for layer in range(2):
        for i in range(ring_count):
            j = (i + 1) % ring_count
            corners = (rings[layer][i], rings[layer][j], rings[layer + 1][j], rings[layer + 1][i])
            side_color = tint(color, (.65 if layer == 0 else .79) + .17 * sin(rotation + i * 1.4) ** 2)
            surface.face(corners, side_color, kind, rect_uv(rect), not cobble)


def dress_road(rng):
    brush = Surface("Clay sweeps and gravel")
    cobble = Surface("Raised road cobbles and broken lintels")
    rocks = Surface("Verge boulders")
    moss = Surface("Moss over weathered boulders")
    for index in range(312):
        y = rng.uniform(-7.5, 16.2)
        x = path_center(y) + rng.uniform(-1, 1) * path_width(y) * .95
        if index % 4 == 0 and y < 5:
            x = rng.uniform(-13, -2)
            y = 1.3 - .23 * (x + 4) + .6 * sin(x * .37) + rng.uniform(-.68, .68)
        length = rng.uniform(.031, .21)
        width = rng.uniform(.008, .022)
        turn = rng.uniform(-.5, .5)
        axis = (cos(turn), sin(turn))
        points = []
        for a, b in ((-1, .14), (-.24, -1), (1, -.26), (.26, .64), (-.43, 1)):
            xx = x + a * length * axis[0] - b * width * axis[1]
            yy = y + a * length * axis[1] + b * width * axis[0]
            points.append((xx, yy, height(xx, yy) + .010))
        color = rng.choice(((128, 80, 58), (104, 76, 60), (155, 106, 73), (166, 123, 89),
                            (191, 133, 83), (173, 101, 64), (107, 91, 72), (206, 144, 87)))
        brush.patch(points, (*tint(color, 1.10), 255), 2 | TERRAIN)
    for index in range(84):
        y = rng.uniform(-6, 15.8)
        if index < 57:
            x = path_center(y) + rng.choice((-1, 1)) * path_width(y) * rng.uniform(.74, 1.06)
        else:
            x = path_center(y) + rng.uniform(-.71, .71) * path_width(y)
        if y < 3.9 and abs(x) < 2.7 and index % 3 == 0:
            continue
        radius = rng.uniform(.026, .13)
        stone(cobble, rng, x, y, height(x, y) + .006, radius,
              rng.uniform(.49, 1.4), rng.uniform(.012, .043), cobble=True)
    for index in range(66):
        if index < 20:
            x = rng.uniform(-5, .55)
            y = rng.uniform(8.9, 11.2)
        else:
            x = rng.uniform(-20, 17)
            y = rng.uniform(-7.8, 26)
            if path_distance(x, y) < .44 or (4.4 < x < 6.5 and y > 4.7):
                continue
            if -4.6 < x < -.4 and y < 4.2 and y > .45:
                continue
        radius = rng.uniform(.17, .49) * (1.47 if index % 9 == 0 else 1)
        z = height(x, y)
        high = radius * rng.uniform(.43, 1.05)
        stone(rocks, rng, x, y, z, radius, rng.uniform(.66, 1.31), high)
        if index % 4:
            for _ in range(rng.randint(2, 3)):
                lichen(moss, rng, x + radius * rng.uniform(-.22, .28),
                       y + radius * rng.uniform(-.24, .23), z + high * rng.uniform(.86, .91),
                       radius * rng.uniform(.15, .47), cap=True)
    for x, y, radius, high in ((-3.33, -.4, .57, .38), (-4.68, 3.63, .75, .51),
                                (-6.69, 2.43, .88, .54), (4.12, -.58, .66, .39),
                                (-8.17, 6.37, .85, .56), (3.64, 5.15, .62, .41)):
        z = height(x, y)
        stone(rocks, rng, x, y, z, radius, .8, high)
        for _ in range(8):
            lichen(moss, rng, x + radius * rng.uniform(-.29, .31), y + radius * rng.uniform(-.2, .25),
                   z + high * .9, radius * rng.uniform(.11, .31), cap=True)
    return brush, cobble, rocks, moss


def old_paving(rng):
    """Fragments of the original mill road protrude from the clay in runs."""
    paved = Surface("Weathered mill road paving")
    y = -5.15
    while y < 13.4:
        depth = rng.uniform(.28, .49)
        x = path_center(y) - path_width(y) + rng.uniform(-.25, .18)
        while x < path_center(y) + path_width(y) - .19:
            width = rng.uniform(.36, .85)
            cx, cy = x + .5 * width, y + .5 * depth
            x += width
            if path_distance(cx, cy) > -.17:
                continue
            # A diagonal scar from wagon wheels exposes the older road bed.
            rut = abs(abs(cx-path_center(y)) - .82 + .18*sin(y*1.26))
            exposure = .65 + .29*sin(cx*2.5+cy*1.52) - .41*(rut < .29)
            if rng.random() > exposure:
                continue
            a, b = width*rng.uniform(.424, .495), depth*rng.uniform(.415, .492)
            turn = rng.uniform(-.107, .107)
            outline = [(-rng.uniform(.42,.88),-1), (rng.uniform(.47,.87),-1), (1,-.61), (.98,.78),
                       (rng.uniform(.49,.84),1), (-rng.uniform(.5,.89),.95), (-1,.51), (-1,-.59)]
            z = height(cx, cy)
            rim = rng.uniform(.004, .012)
            base, top = [], []
            for u,v in outline:
                dx = a*(u+rng.uniform(-.06,.06))
                dy = b*(v+rng.uniform(-.07,.07)) + turn*dx
                base.append((cx+dx,cy+dy,z+.001))
                top.append((cx+dx*.955,cy+dy*.914,z+rim+rng.uniform(-.002,.002)))
            lo, hi = paved.points(base), paved.points(top)
            kind, rect = rng.choice(STONE_PAINT)
            value = rng.uniform(.77, 1.02)
            paved.face(hi, tint((229,210,193),value),kind,face_uv(top,rect))
            for i in range(8):
                j = (i+1)%8
                color = (188,149,107) if 3 <= i <= 5 else (124,91,66)
                paved.face((lo[i],lo[j],hi[j],hi[i]),tint(color,value))
        y += depth
    return paved
