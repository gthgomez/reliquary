"""Build Gutterrat from the Briar Road illustrated poses, including the Nip.

    blender -b -t 1 --factory-startup --python-exit-code 1 \
        -P tools/art-lab/duel/gutterrat.py -- /absolute/path/to/output

Rest pose faces +X. Y is lateral, Z is up. The outer coat and details are
separate islands of the same skinned, vertex-painted mesh. Rig channels
contain local transforms so the actions stay editable after baking.
"""

import math
import sys
from functools import lru_cache
from math import cos, pi, radians, sin, sqrt, tau
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from actions import CLIPS, variant
from coat_surface import joined_coat, stroke_fields

import bpy
from mathutils import Euler, Matrix, Vector as V


X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
SIDES = [(1, "L"), (-1, "R")]
points, faces, colors, weights = [], [], [], []
bones = {}
coat_faces = set()


@lru_cache(None)
def linear(rgb):
    def channel(i):
        s = int(rgb[i:i + 2], 16) / 255
        return s / 12.92 if s <= .04045 else ((s + .055) / 1.055) ** 2.4

    return V((channel(0), channel(2), channel(4)))


def color(value):
    return linear(value) if isinstance(value, str) else value


def clip(n):
    return min(1, max(0, n))


def mix(a, b, t):
    return color(a).lerp(color(b), clip(t))


def blend(a, b, t):
    return {a: 1 - clip(t), b: clip(t)}


def vert(p, c, w):
    points.append(tuple(p))
    colors.append((*map(clip, color(c)), 1))
    weights.append({w: 1} if isinstance(w, str) else w)
    return len(points) - 1


def loft(rings, cap=True):
    """Cross sections wind counterclockwise when seen from the far end."""
    if cap:
        faces.append(tuple(reversed(rings[0])))
    for r, s in zip(rings, rings[1:]):
        for i in range(len(r)):
            faces.append((r[i - 1], r[i], s[i], s[i - 1]))
    if cap:
        faces.append(tuple(rings[-1]))


def axis_frame(axis, u):
    n = V(axis).normalized()
    v = n.cross(u).normalized()
    return v.cross(n), v


def sweep(stations, n=8, u=Y, paint=None, axis=None, relief=None):
    """Loft along a path. Each station holds center, two radii, paint and skin."""
    path = [V(s[0]) for s in stations]
    rings = []
    for i, (p, a, b, c, w) in enumerate(stations):
        direction = axis if axis is not None else path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]
        U, H = axis_frame(direction, u)
        ring = []
        for j in range(n):
            h = tau * j / n
            off = U * (a * cos(h)) + H * (b * sin(h))
            pigment = paint(i, h, off, c) if paint else c
            shell = relief(i, h) if relief else 1
            ring.append(vert(V(p) + shell * off, pigment, w))
        rings.append(ring)
    loft(rings)


def tube(path, w, n=7, u=Y, paint=None):
    sweep([(p, r, r, c, w) for p, r, c in path], n, u, paint)


def oval(p, out, a, b, depth, c, w, u=Y, n=9, lat=5, paint=None):
    rings = []
    for i in range(lat):
        h = pi * ((i + .25) / (lat - .5) - .5)
        center = V(p) + V(out).normalized() * (depth * sin(h))
        rings.append((center, a * cos(h), b * cos(h), c, w))
    sweep(rings, n, u, paint, out)


def bone(name, head, tail, parent=None):
    bones[name] = (V(head), V(tail), parent)


bone("root", (0, 0, 0), (.24, 0, 0))
bone("hips", (-.60, 0, .93), (-.08, 0, 1), "root")
bone("spine", (-.08, 0, 1), (.46, 0, 1.11), "hips")
bone("head", (.46, 0, 1.11), (1.56, 0, 1.24), "spine")
bone("nose", (1.64, 0, 1.22), (1.79, 0, 1.22), "head")
bone("jaw", (1.095, 0, 1.065), (1.515, 0, .989), "head")
bone("socket_mouth", (1.656, 0, .92), (1.74, 0, .92), "head")
bone("socket_chest", (.735, 0, .787), (.819, 0, .787), "spine")


def body_weights(x):
    return blend("hips", "spine", (x + .55) / .87)


def brushed_fur(i, h, off, color):
    """Broken bands of ochre pigment comb back and down along the coat."""
    travel = i * .159
    angle = h + .11 * sin(travel * .4) + .055 * sin(6 * h + travel)
    fine = sin(angle * 28 + travel * 1.5) * .074
    coarse = sin(angle * 13 + travel * 1.0) * .123
    highlight = clip(.5 + off.z * 1.58)
    base = mix("40272b", color, .60 + highlight * .32 + fine + coarse)
    return mix(base, "e2a56c", clip(fine * 1.2 + coarse) * (.16 + .36 * highlight))


def soft_relief(i, h):
    angle = h + i * .018
    return 1 + .017 * sin(angle * 15 + i * .177) + .013 * sin(angle * 29 + i * .268)


def fur_loft(profile, skin):
    """Cubic sections keep the shoulder, belly and rump in one skin."""
    sections = []
    for i, (start, stop) in enumerate(zip(profile, profile[1:])):
        first, last = profile[max(0, i-1)], profile[min(len(profile)-1, i+2)]
        for j in range(5):
            t = j / 5
            # Uniform Catmull-Rom in position and radii, clamped at the poles.
            def cubic(a, b, c, d):
                return .5 * (2*b + (-a+c)*t + (2*a-5*b+4*c-d)*t*t
                             + (-a+3*b-3*c+d)*t*t*t)
            x, z, a, b = map(cubic, first[:4], start[:4], stop[:4], last[:4])
            sections.append(((x, 0, z), max(.01, a), max(.01, b),
                             mix(start[4], stop[4], t), skin(x)))
    x, z, a, b, c = profile[-1]
    sections.append(((x, 0, z), a, b, c, skin(x)))
    sweep(sections, 56, Y, brushed_fur, X, soft_relief)


def coat():
    fur_loft([
        (-1.25, .943, .075, .14, "6e3c2f"), (-1.17, .965, .34, .41, "764938"),
        (-.93, 1.02, .492, .59, "886044"), (-.66, 1.05, .530, .654, "966544"),
        (-.41, 1.02, .53, .654, "885a42"), (-.165, .966, .507, .589, "82563f"),
        (.05, .954, .528, .583, "a06547"), (.27, .937, .567, .604, "a3724e"),
        (.48, .953, .533, .581, "945c41"), (.67, 1.013, .43, .520, "854f36"),
        (.817, 1.07, .232, .33, "743b2e")
    ], body_weights)
    fur_loft([
        (.275, 1.326, .22, .315, "633426"), (.446, 1.306, .436, .411, "855237"),
        (.638, 1.308, .521, .463, "925e40"), (.802, 1.284, .554, .473, "a57650"),
        (.958, 1.265, .534, .457, "a0704c"), (1.124, 1.230, .467, .386, "ab7449"),
        (1.278, 1.213, .383, .282, "a9704a"), (1.42, 1.203, .303, .202, "bb8258"),
        (1.543, 1.20, .252, .15, "d89d65"), (1.665, 1.185, .13, .105, "e5ab78")
    ], lambda x: "head")
    # Three short locks overlap along the jaw. The narrow roots pass through
    # the cheek shell so the final silhouette carries their broader crests.
    for s, _ in SIDES:
        for root, reach, radius, tone in (
            ((1.12,.388,1.255),(-.519,.224,.056),.098,"ac794e"),
            ((1.136,.371,1.163),(-.533,.208,-.072),.106,"a17451"),
            ((1.085,.333,1.047),(-.477,.230,-.116),.095,"966d52"),
        ):
            p = V((root[0], s*root[1], root[2]))
            v = V((reach[0], s*reach[1], reach[2]))
            sweep([(p+v*t+V((0, s*bow, 0)), radius*width, radius*depth, tone, "head")
                   for t, bow, width, depth in ((0,0,.52,.50),(.34,.012,1,.72),
                                                (.65,.015,.72,.59),(.86,.012,.39,.39),
                                                (1,0,.038,.043))], 11, Z,
                  paint=lambda i, h, off, c: mix("58352e", c, .80 + off.z*4.2 + i*.037))


def ears():
    # Folded lobes. The radial profile describes the back, rim, then inward bowl.
    profile = [(.10, -.171, "4b2230"), (.56, -.145, "6a2b2b"),
               (.87, -.081, "9d4c35"), (1, -.02, "ba6339"),
               (1.01, .039, "e58a53"), (.956, .092, "ffc17b"),
               (.856, .106, "ffb288"), (.80, .077, "ca5654"),
               (.751, .048, "bc434f"), (.67, .007, "e86e66"),
               (.48, -.04, "e36a65"), (.42, -.018, "fb9882"),
               (.35, -.039, "b23546"), (.275, -.073, "7c213a"),
               (.13, -.091, "561927"), (.075, -.088, "481524")]
    for s, side in SIDES:
        w = "ear." + side
        root, tip = V((.798, s * .345, 1.463)), V((.289, s * .806, 2.192))
        bone(w, root, tip, "head")
        center = (tip + root) / 2
        direction = (tip - root).normalized()
        tangent = direction.cross(V((.74, s * .53, .13))).normalized()
        normal = tangent.cross(direction)
        rings = []
        for i, (r, deep, c) in enumerate(profile):
            ring = []
            for j in range(17):
                h = tau * j / 17
                # Pinch and curl the stem, turn the rim forward at the crown.
                breadth = .267 * r * cos(h) * (1 + .22 * sin(h))
                notch = .069*r if s < 0 and j == 5 else 0
                height = .442 * r * sin(h) - .139 * (1 - r) * (i > 7) - notch
                p = center + direction * height + tangent * breadth
                p += normal * (deep + .116 * sin(h) ** 2 * r + .13 * s * breadth)
                tint = mix("634034", c, .53 + .69 * height + .22 * s * cos(h))
                ring.append(vert(p, tint, w))
            rings.append(ring)
        loft(rings)


def eyes():
    for s, side in SIDES:
        w = "eye." + side
        center = V((1.241, s * .351, 1.395))
        normal = V((.541, s * .827, .145)).normalized()
        u, h = axis_frame(normal, V((-s * .815, .578, s * .225)))
        bone(w, center, center + Z * .19, "head")
        for offset, width, height, depth, tone in [
            (-.022, .197, .143, .053, "624032"),
            (.003, .184, .126, .053, "be804d"),
            (.014, .169, .119, .063, "260f1a"),
            (.027, .148, .116, .071, "110b12")
        ]:
            oval(center + normal * offset, normal, width, height, depth,
                 tone, w, u, n=12, lat=5)
        # Iris, pupil and two sharp sky glints give the eye a fixed point of focus.
        iris = center + normal * .10 - u * s * .023 + Z * .006
        oval(iris, normal, .087, .081, .019, "b05a2c", w, u, n=12, lat=5,
             paint=lambda i, j, off, c: mix("492027", "ffb954", .39 - off.z * 6.2))
        oval(iris + normal * .018 + h * .011, normal, .059, .061, .011,
             "130c19", w, u, lat=5)
        for spot, radius in [(-u * s * .028 + h * .033, .022), (u * s * .027, .009)]:
            oval(iris + normal * .031 + spot, normal, radius, radius, .006,
                 "fff9e8", w, u, n=8, lat=4)
        brow = "brow." + side
        bone(brow, (1.099, s*.402, 1.536), (1.34, s*.361, 1.508), "head")
        sweep([((1.455, s*.224, 1.442), .016, .027, "8e5b3b", "head"),
               ((1.349, s*.33, 1.474), .067, .061, "ab6c43", brow),
               ((1.228, s*.409, 1.498), .105, .066, "aa6b42", brow),
               ((1.081, s*.463, 1.579), .091, .065, "bd8859", blend(brow,"head",.32)),
               ((.916, s*.477, 1.657), .046, .039, "a27152", "head"),
               ((.807, s*.456, 1.681), .013, .015, "694733", "head")],
              12, Z, paint=lambda i, j, off, c: mix("4d3028", c, .78 + off.z * 6))


def snout():
    for s, side in SIDES:
        m = V((1.546, s * .135, 1.148))
        oval(m, X, .161, .108, .178, "e7c094", "head", n=13, lat=8,
             paint=lambda i, h, off, c: mix("704337", c, .62 + .22 * sin(h) + .025 * i))
        for i in range(5):
            p = V((1.636 + i * .013, s * (.265 - i * .021), 1.192 - i * .026))
            oval(p, X, .017, .014, .019, "5a2424", "head", n=6, lat=4)
        width = .081
        x = 1.598
        sweep([((x, s * .088, 1.075), width, .069, "994643", "head"),
               ((x + .018, s * .088, 1.021), width, .064, "e6965e", "head"),
               ((x + .029, s * .088, .933), .072, .061, "fff4cf", "head"),
               ((x + .018, s * .087, .842), .058, .044, "ffefcb", "head"),
               ((x - .017, s * .083, .767), .032, .029, "ffe4af", "head"),
               ((x - .044, s * .081, .722), .005, .003, "d08652", "head")], 8,
              paint=lambda i, h, off, c: mix("642a20", c, .70 + .43 * sin(h)))
        # A fan of three tapered whiskers per pad, curved down and back in space.
        vibrissae = "whiskers." + side
        bone(vibrissae, (1.61, s * .235, 1.141), (1.52, s * .83, 1.086), "head")
        for i in range(3):
            path = []
            for j in range(7):
                t = j / 6
                p = (1.618 + .066 * t - .33 * t * t - i * .009,
                     s * (.235 + (.793 - .119 * i) * t),
                     1.187 - .046 * i + (.29 - .135 * i) * t - .45 * t * t)
                r = .012 * (1 - .91 * t)
                path.append((p, r, r, mix("f8e3ce", "ffe2bc", t),
                             blend("head", vibrissae, t * 2)))
            sweep(path, n=5, u=X)
    # Snub triangular nose, sculpted vertically to pinch the philtrum.
    sweep([((1.715, 0, 1.152), .013, .023, "662736", "nose"),
           ((1.73, 0, 1.184), .069, .052, "9a5254", "nose"),
           ((1.721, 0, 1.238), .124, .075, "bd7674", "nose"),
           ((1.707, 0, 1.284), .112, .065, "d09484", "nose"),
           ((1.675, 0, 1.302), .064, .04, "d7a68d", "nose")], n=12)
    for s, _ in SIDES:
        oval((1.777, s * .079, 1.219), (.82, s * .55, .04), .033, .017,
             .01, "5d151e", "nose", V((-.55, s * .82, .38)), n=7, lat=4)
    oval((1.781, .028, 1.267), (.9, .18, .46), .043, .012, .009,
         "fff9c9", "nose", n=7, lat=4)


def maw():
    for c, w, z, a, depth in [
        ("965031", "jaw", .945, .217, .112), ("61202a", "jaw", 1.005, .203, .087),
        ("32111b", "jaw", 1.042, .171, .079), ("31111b", "head", 1.065, .17, .089)
    ]:
        oval((1.284, 0, z), X, a, depth, .285, c, w)
    oval((1.281, 0, 1.093), X, .11, .048, .217, "e95c63", "jaw")
    oval((1.144, 0, 1.017), Y, .115, .128, .179, "421219", "jaw", u=Z)
    for s, _ in SIDES:
        for i in range(4):
            x, y = 1.224 + .092 * i, s * (.17 - .003 * i * i)
            tube([((x, y, 1.014), .047, "c36249"),
                  ((x + .009, y, 1.064), .036, "f8c894"),
                  ((x + .019, y, 1.134 - .013 * (i % 3)), .004, "fff1ca")], "jaw")
        tube([((1.426, s * .197, 1.098), .058, "d07242"),
              ((1.44, s * .197, 1.033), .036, "ffdc94"),
              ((1.421, s * .197, .955), .004, "ffe7a7")], "head")


def tail():
    # One open hook leaves space between the tail and rump at the low camera.
    curve = [V(p) for p in ((-1,0,1.04),(-1.38,-.066,1.223),(-1.78,-.149,1.386),
                            (-2.07,-.25,1.684),(-2.115,-.351,2.027),(-1.949,-.422,2.288),
                            (-1.71,-.47,2.383),(-1.545,-.494,2.287),(-1.489,-.505,2.117))]
    path = []
    for i in range(len(curve)-1):
        a, b, c, d = curve[max(0,i-1)], curve[i], curve[i+1], curve[min(len(curve)-1,i+2)]
        for t in (0, 1/3, 2/3):
            path.append(b + .5*t*((c-a) + t*((2*a-5*b+4*c-d)+t*(-a+3*b-3*c+d))))
    path.append(curve[-1])
    names = ["tail.%02d" % i for i in range(8)]
    for j, name in enumerate(names):
        bone(name, path[j * 3], path[j * 3 + 3] if j < 7 else path[-1],
             names[j - 1] if j else "hips")
    rings = []
    for i, (a, b) in enumerate(zip(path, path[1:])):
        for t, k, c in [(.0, .94, "8d5050"), (.22, 1.0, "a97566"),
                        (.658, 1.008, "c79680"), (.884, .99, "ab7569")]:
            u = (i + t) / (len(path) - 1)
            r = (.106 - .078 * u ** 1.36) * k
            j = min(6, i // 3)
            w = blend(names[j], names[j + 1], (i + t) / 3 - j - .48)
            rings.append((a.lerp(b, t), r, r, c, w))
    rings.append((path[-1], .013, .013, "ffbd95", names[-1]))
    sweep(rings, 9, paint=lambda i, h, off, c: mix("694050", c, .72 + .43 * cos(h)))


def limbs():
    for s, side in SIDES:
        for front in (True, False):
            limb = (".fore." if front else ".hind.") + side
            shoulder, knee, paw = "upper" + limb, "lower" + limb, "paw" + limb
            if front:
                a = V((.46, s * .416, .961))
                b = V((.249, s * .539, .529))
                c = V((.654, s * .584, .142))
            else:
                a = V((-.621, s * .397, .965))
                b = V((-.421, s * .52, .456))
                c = V((-1.025, s * .581, .142))
            bone(shoulder, a, b, "spine" if front else "hips")
            bone(knee, b, c, shoulder)
            bone(paw, c, c + X * .26 - Z * .069, knee)
            # The furred upper leg flows into the naked pink wrist.
            size = 1 if front else 1.191
            rings = []
            for factor, radius, tint in [
                (-.24, .153, "9c5427"), (.075, .254, "af6434"), (.35, .265, "a55b32"),
                (.662, .238, "7e3930"), (.856, .17, "824232"), (1, .137, "9c3f48"),
                (1.183, .117, "b14451"), (1.42, .106, "d85458"), (1.66, .081, "e57068"),
                (1.851, .092, "d58472"), (2, .103, "c55253"), (2.128, .066, "a53a4f")
            ]:
                p = a.lerp(b, factor) if factor <= 1 else b.lerp(c, factor - 1)
                if factor < 1.66:
                    w = blend(shoulder, knee, (factor - .67) / .61)
                else:
                    w = blend(knee, paw, (factor - 1.72) / .35)
                r = radius * (size if factor < 1.3 else 1)
                rings.append((p, r * .91, r, tint, w))
            coat_start = len(faces)
            sweep(rings, 20, paint=lambda i, h, off, col:
                  mix("48252b", brushed_fur(i, h, off, col) if i < 6 else col,
                      .71 + (off.z + off.y * s) * 1.92))
            coat_faces.update(range(coat_start, len(faces)))
            oval(c + V((.056, 0, -.036)), X, .157, .101, .186, "b96a61", paw,
                 paint=lambda i, h, off, col: mix("732238", col, .56 + .47 * sin(h)))
            for i in (-1, 0, 1):
                base = c + V((.048, i * .081, -.052))
                knuckle = c + V((.193 - .042 * abs(i), i * .132, -.061))
                end = knuckle + V((.081, i * .023, -.024))
                sweep([(base, .063, .062, "be4351", paw),
                       (base.lerp(knuckle, .63), .065, .054, "d87f70", paw),
                       (knuckle, .076, .083, "e59176", paw),
                       (end, .056, .058, "d75e62", paw),
                       (end + X * .022, .032, .034, "822b34", paw)], n=8,
                      paint=lambda j, h, off, col: mix("642233", col, .55 + .53 * sin(h)))
                tube([(end + Z * .021, .043, "9c4a3e"),
                      (end + X * .044 + Z * .021, .038, "ffdcaf"),
                      (end + X * .073 - Z * .005, .025, "ffefcc"),
                      (end + X * .097 - Z * .051, .003, "e7aa77")], paw, n=7)


def finish_coat(p, n, pigment):
    # Rat fur is denser and rougher, with amber tips breaking an umber base.
    head = clip((p.x-.52)*2.6)
    across = p.z + .82*abs(p.y) + p.x*(.46 + .38*head)
    marks, recesses, grain = stroke_fields(p, across)
    strength = clip((p.z-.33)*2.49) * (1-.72*clip((p.x-1.17)*2.7))
    shade = 1 + strength*(.35*marks - .43*recesses + .09*grain)
    applied = mix(V(pigment[:3])*shade, "d5a373", strength*marks*(.15+.074*max(0,n.z)))
    applied = mix(applied, "4d3834", strength*recesses*.19)
    return (*applied, 1), .031*strength*(marks-.41*recesses)


def model(scene):
    global points, faces, colors, weights
    coat()
    coat_faces.update(range(len(faces)))
    ears()
    eyes()
    snout()
    maw()
    tail()
    limbs()
    points, faces, colors, weights = joined_coat(points, faces, colors, weights,
                                                  coat_faces, .034, 11100, finish_coat)
    mesh = bpy.data.meshes.new("Gutterrat")
    mesh.from_pydata(points, [], faces)
    assert not mesh.validate(), "Bad topology"
    for poly in mesh.polygons:
        poly.use_smooth = True
    mesh.calc_loop_triangles()
    print("Gutterrat:", len(points), "verts", len(mesh.loop_triangles), "tris", len(bones), "bones")
    paint = mesh.color_attributes.new(name="COLOR_0", type="FLOAT_COLOR", domain="POINT")
    paint.data.foreach_set("color", [v for c in colors for v in c])
    mat = bpy.data.materials.new("Gutterrat | toasted umber")
    mat.diffuse_color = (*linear("ba713d"), 1)
    mat.use_nodes = True
    tree = mat.node_tree
    base = tree.nodes.get("Principled BSDF")
    base.inputs["Roughness"].default_value = .84
    base.inputs["Specular IOR Level"].default_value = .16
    node = tree.nodes.new("ShaderNodeVertexColor")
    node.layer_name = paint.name
    node.location = (-475, 280)
    tree.links.new(node.outputs["Color"], base.inputs["Base Color"])
    mesh.materials.append(mat)
    obj = bpy.data.objects.new("Gutterrat", mesh)
    scene.collection.objects.link(obj)
    rig = bpy.data.objects.new("Gutterrat rig", bpy.data.armatures.new("Gutterrat skeleton"))
    scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    rig.show_in_front = True
    rig.data.display_type = "STICK"
    bpy.ops.object.mode_set(mode="EDIT")
    for name, (a, b, parent) in bones.items():
        bone_data = rig.data.edit_bones.new(name)
        bone_data.head = a
        bone_data.tail = b
        if parent:
            bone_data.parent = rig.data.edit_bones[parent]
        if name.startswith("socket_"):
            bone_data.use_deform = False
    bpy.ops.object.mode_set(mode="OBJECT")
    obj.parent = rig
    obj.modifiers.new("Gutterrat skin", "ARMATURE").object = rig
    groups = {n: obj.vertex_groups.new(name=n) for n in bones}
    for i, skin in enumerate(weights):
        for name, weight in skin.items():
            if weight > 0:
                groups[name].add([i], weight, "REPLACE")
    return rig



# Pose landmarks in elapsed frames (0..24). The columns after time are
# surge, lift, pitch, neck, gape, tail, ear sweep and eyelid closure.
REST = (0, 0, 0, 0, 0, 0, 0, 0)
POSES = {
    "landing": [
        (0, -.18, .46, -7, 3, 1, 20, 18, .1),
        (4, -.04, -.03, -11, -4, 6, 29, 30, .41),
        (7, .12, -.19, -8, -6, 11, 37, 22, .34),
        (10, .105, -.13, -6, -2, 3, 42, 14, .18),
        (14, .021, .047, 4, 5, 2, 18, -4, 0),
        (19, -.025, -.03, -1, 4, 1, 7, 1, .02), (24, *REST)
    ],
    "brake": [
        (0, -.125, .04, 4, 2, 4, -5, 12, .03),
        (3, .03, .13, 9, 4, 6, -7, 24, 0),
        (8, .19, .29, 7, 6, 9, -14, 30, 0),
        (13, .231, .19, -7, -4, 2, 15, 22, .12),
        (17, .14, -.096, -13, -6, 2, 26, 12, .38),
        (20, .05, -.153, -7, 2, 5, 19, 3, .21), (24, *REST)
    ],
    "challenge": [
        (0, *REST), (3, -.07, -.075, -3, 3, 5, 11, 2, .13),
        (6, -.16, -.19, -7, 6, 4, 23, -7, .35),
        (9, -.098, -.185, -6, 2, 7, 19, 2, .34),
        (11, -.03, -.133, -2, 9, 18, 16, 20, .31),
        (14, .139, -.069, -5, 14, 38, 34, 25, .42),
        (16, .166, -.082, -3, 12, 31, 27, 22, .52),
        (18, .126, -.061, -1, 13, 36, 18, 18, .38),
        (21, .059, -.055, 2, 7, 15, 12, 10, .14), (24, *REST)
    ],
    "accept": [
        (0, *REST), (4, -.09, -.063, -2, 5, 1, 9, 7, .2),
        (8, -.02, -.036, -3, 9, 2, 1, -8, .08),
        (12, .018, -.097, -6, -3, 1, 9, -8, .28),
        (16, .063, -.154, -9, -10, 0, 15, 9, .68),
        (24, .079, -.182, -10, -12, 0, 20, 11, .56)
    ],
    "reject": [
        (0, *REST), (4, -.07, -.124, -7, -2, 8, 18, 9, .27),
        (7, -.18, -.156, 1, -6, 12, 35, 23, .74),
        (10, -.22, .065, 10, 12, 36, 44, 25, .2),
        (14, .023, .108, 11, 6, 24, 18, 12, .44),
        (17, .076, -.104, -4, -3, 5, -6, 16, .18),
        (21, -.028, -.049, -2, -4, 2, 4, 4, 0), (24, *REST)
    ],
    "cast": [
        (0, *REST), (3, -.075, -.11, -5, -3, 4, 4, -13, .15),
        (6, .085, .062, 4, 11, 39, -9, 18, 0),
        (7, .091, .072, 5, 11, 45, -12, 19, 0),
        (9, .073, .052, 4, 6, 27, -9, 7, 0),
        (12, .028, .043, 1, 9, 32, 3, -3, .16),
        (16, -.026, -.039, -3, -2, 5, 8, -11, 0),
        (20, .0, .015, 1, 1, 0, 2, 3, 0), (24, *REST)
    ],
    "strike": [
        (0, *REST), (3, -.126, -.139, -4, -3, 1, 9, -5, .19),
        (6, -.265, -.270, -5, -7, 3, 24, -13, .29),
        (7, -.255, -.25, -3, -8, 7, 22, -10, .21),
        (9, .044, .021, 11, 2, 31, 3, 18, 0),
        (11, .171, .219, 11, 4, 46, 14, 26, 0),
        (12, .238, .235, 3, 6, 49, 23, 22, 0),
        (13, .282, .203, -8, 7, 44, 27, 23, .1),
        (14, .326, .128, -11, 6, 10, 15, 18, .25),
        (15, .268, .02, -12, 4, 0, 7, 16, .67),
        (17, -.037, .058, 5, 7, 4, -8, 25, .21),
        (19, -.14, -.074, 3, 1, 9, 11, 15, .14),
        (20, -.101, -.231, -9, -4, 2, 29, 11, .43),
        (22, .006, -.113, -2, 3, 1, 19, 2, .12), (24, *REST)
    ],
    "recoil": [
        (0, *REST), (1, -.144, .02, 12, 11, 12, -8, 9, .56),
        (3, -.398, .123, 26, 13, 27, -22, 22, .95),
        (5, -.465, .151, 28, 9, 30, -27, 26, 1),
        (8, -.343, .107, 19, 6, 19, -19, 19, .83),
        (11, -.161, -.014, 9, 1, 6, 12, 6, .59),
        (14, -.028, -.193, -8, -6, 4, 19, -6, .59),
        (17, .022, -.13, -6, 3, 5, 10, -3, .29),
        (20, .028, -.026, 2, 2, 3, -4, 3, 0), (24, *REST)
    ],
    "defeat": [
        (0, *REST), (4, -.141, .076, 12, 12, 21, -10, 10, 1),
        (7, -.15, .005, 7, 9, 18, -3, 10, 1),
        (11, -.04, -.129, -4, -6, 5, 13, 1, .63),
        (15, .018, -.181, -6, -6, 1, 21, 10, 1),
        (18, .088, -.197, -4, -3, 4, 44, 22, 1),
        (21, .084, -.16, -5, -4, 2, 53, 17, 1),
        (24, .065, -.178, -5, -4, 4, 56, 18, 1)
    ],
    "victory": [
        (0, *REST), (4, -.053, -.087, -3, -4, 4, 8, 9, .35),
        (7, .021, .072, 4, 13, 31, -8, -5, 0),
        (9, .039, .084, 6, 14, 37, -11, 1, 0),
        (12, .035, .01, 0, 1, 10, 5, 12, .09),
        (14, -.04, -.052, -3, -6, 1, 8, 5, .27),
        (17, .062, .062, 5, 9, 28, -4, -8, 0),
        (20, .036, .012, 0, 2, 7, -3, 5, 0), (24, *REST)
    ],
    "bind": [
        (0, *REST), (4, -.061, -.018, 1, 8, 19, -8, 8, .09),
        (7, -.109, -.068, -2, 9, 11, -4, 13, .54),
        (11, -.076, -.146, -4, -3, 3, 11, 20, 1),
        (16, .027, -.129, -1, 1, 5, 21, 8, 1),
        (20, .012, -.042, 1, -1, 1, 5, -5, .39), (24, *REST)
    ]
}


def sample(keys, f):
    # Monotone cubic curves slow naturally at the extremes without overshoot.
    if f <= keys[0][0]:
        return keys[0][1:]
    if f >= keys[-1][0]:
        return keys[-1][1:]
    j = next(i for i, k in enumerate(keys) if k[0] > f)
    a, b = keys[j - 1], keys[j]
    length = b[0] - a[0]
    t = (f - a[0]) / length

    def slope(i, col):
        if i <= 0 or i >= len(keys) - 1:
            return 0
        p, q, r = keys[i - 1:i + 2]
        left = (q[col] - p[col]) / (q[0] - p[0])
        right = (r[col] - q[col]) / (r[0] - q[0])
        return 2 * left * right / (left + right) if left * right > 0 else 0

    return [a[k] + (b[k] - a[k]) * t * t * (3 - 2 * t)
            + length * t * (1 - t) * ((1 - t) * slope(j - 1, k) - t * slope(j, k))
            for k in range(1, len(a))]


def cues(action, f):
    t = f / 24 * tau
    if action == "idle":
        # Two quick sniffs followed by a wary lean away. Feet stay planted.
        sniff = sample([(0, 0), (3, 1), (5, 0), (8, .84), (11, 0), (24, 0)], f)[0]
        lean = sample([(0, 0), (10, 0), (15, 1), (24, 0)], f)[0]
        return (.036 * sniff - .062 * lean, .025 * (1 - cos(t)), 1.6 * sin(t),
                4.8 * sniff - 3 * lean, 4 * sniff, 8.5 * sin(t),
                4 * (sin(t - .2) + sin(.2)), .88 * clip(1 - abs(16 - f) / 1.6))
    if action == "run":
        return (.045 * sin(2 * t), .055 - .103 * cos(2 * t - 1.9),
                -5.4 * cos(t - .97), 2.8 * sin(2 * t), 5.1 - 4.9 * cos(2 * t),
                25 + 7 * sin(t), 14 + 6 * sin(2 * t), 0)
    return sample(POSES[action], f)


def rotation(pitch=0, roll=0, yaw=0):
    return Euler((radians(roll), radians(-pitch), radians(yaw)), "XYZ").to_matrix().to_4x4()


def hinge(name, r, offset=(0, 0, 0)):
    p = bones[name][0]
    return Matrix.Translation(p + V(offset)) @ r @ Matrix.Translation(-p)


def paw_motion(action, f, front, s):
    """Ground-relative stride offsets in X/Z and rotation about the wrist."""
    if action == "landing":
        arrival = (5.4 if front else 9.2) + (1.5 if s > 0 else 0)
        air = 1 - clip(f / arrival)
        air *= air
        return ((.30 if front else -.18) * air, (.36 if front else .45) * air, 17 * air)
    if action == "brake":
        # One low bound as the stage translates the rat. The lead forepaw
        # catches the body, then the near hind paw steps in to brace it.
        if front:
            keys = [(0, -.22, 0, 0), (4, -.36, .13, 13), (10, .36, .43, -17),
                    (14, .48, .22, -12), (17, .35, 0, 0), (21, .07, 0, 0), (24, 0, 0, 0)]
        else:
            keys = [(0, .20, 0, 0), (6, -.24, 0, 0), (9, -.46, .19, 24),
                    (14, -.10, .34, 13), (18, .13, .14, -9), (22, 0, 0, 0), (24, 0, 0, 0)]
        return sample(keys, f + .65 * s * sin(pi * f / 24))
    if action == "challenge" and front and s < 0:
        return sample([(0, 0, 0, 0), (2, 0, 0, 0), (4, -.081, .132, 13),
                       (6, -.212, 0, 0), (18, -.212, 0, 0),
                       (21, -.06, .12, 7), (23, 0, 0, 0), (24, 0, 0, 0)], f)
    if action == "reject" and front:
        return sample([(0, 0, 0, 0), (5, 0, 0, 0), (9, -.17, .277, 14),
                       (12, -.21, .23, 8), (16, 0, 0, 0), (24, 0, 0, 0)], f + .4 * s)
    if action == "run":
        t = (f / 24 - (0 if front else .5) - (.125 if s < 0 else 0)) % 1
        if t <= .25:
            return (.3 - 2.4 * t, 0, 0)
        u = (t - .25) / .75
        # Match foot velocity on both sides of the contact interval.
        x = -.3 - 1.8 * u + 2.4 * u * u * (3 - 2 * u)
        return (x, (.43 if front else .35) * sin(pi * u) ** 2,
                -29 * sin(tau * u) * sin(pi * u))
    if action == "strike":
        if front:
            return sample([(0, 0, 0, 0), (6, 0, 0, 0), (8, .025, .14, 19),
                           (10, .15, .37, 5), (12, .44, .53, -15), (14, .59, .38, -19),
                           (16, .19, .18, -11), (18, -.11, .18, 9),
                           (20, 0, 0, 0), (24, 0, 0, 0)], f + .59 * s * sin(pi * f / 24))
        return sample([(0, 0, 0, 0), (8, 0, 0, 0), (10, -.32, .16, 27),
                       (12, -.52, .38, 37), (15, -.32, .46, 31), (17, -.17, .32, 21),
                       (19, -.09, .19, 5), (22, 0, 0, 0), (24, 0, 0, 0)], f + .43 * s * sin(pi * f / 24))
    if action == "recoil":
        if front:
            return sample([(0, 0, 0, 0), (2, -.047, .22, -11),
                           (5, -.34, .71, -25), (8, -.29, .48, -19),
                           (11, -.21, .196, -10), (14, 0, 0, 0), (24, 0, 0, 0)],
                          f + .91 * s * sin(pi * f / 24))
        if s < 0:
            return sample([(0, 0, 0, 0), (2, 0, 0, 0), (5, -.142, .18, 11),
                           (8, -.35, .11, 8), (10, -.36, 0, 0), (17, -.36, 0, 0),
                           (21, -.131, .13, -5), (23, 0, 0, 0)], f)
    if action == "defeat":
        return sample([(0, 0, 0, 0), (5, -.07, .267 if front else 0, -2 if front else 0),
                       (9, .034, 0, 0), (14, .34 if front else -.316, 0, 0),
                       (18, .55 if front else -.411, .013, 0),
                       (24, .51 if front else -.412, 0, 0)], f)
    return (0, 0, 0)


def pose_limb(matrices, action, f, front, s, side, strength):
    limb = (".fore." if front else ".hind.") + side
    upper, lower, paw = "upper" + limb, "lower" + limb, "paw" + limb
    dx, dz, angle = (v * strength for v in paw_motion(action, f, front, s))
    a, b, c = (bones[n][0] for n in [upper, lower, paw])
    A = matrices[bones[upper][2]] @ a
    C = c + V((dx, 0, dz))
    if action == "defeat":
        C.y += s * .159 * clip((f - 10) / 8)
    # Keep the original flexion plane and both link lengths at reachable
    # targets. At full reach distribute extension so the contact stays put.
    axis = C - A
    distance = max(.001, axis.length)
    direction = axis.normalized()
    rest_axis = (c - a).normalized()
    knee = (b - a) - rest_axis * (b - a).dot(rest_axis)
    flexion = rest_axis.rotation_difference(direction) @ knee.normalized()
    l1, l2 = (b - a).length, (c - b).length
    reach = min(distance, l1 + l2 - .0001)
    along = (reach * reach + l1 * l1 - l2 * l2) / (2 * reach)
    bend = sqrt(max(0, l1 * l1 - along * along))
    B = A + direction * (along * distance / reach) + flexion * bend
    if action == "defeat" and s < 0:
        # The far knee opens laterally as the body rolls onto its cheek.
        # Intersect both link spheres with the knee's ground-clearance plane.
        clearance = .265 if front else .167
        if B.z < clearance + .055:
            height = clearance + .5 * (B.z - clearance + math.hypot(B.z - clearance, .023))
            dxy = V((C.x - A.x, C.y - A.y, 0))
            r1 = (b - a).length_squared - (A.z - height) ** 2
            r2 = (c - b).length_squared - (C.z - height) ** 2
            side_dist = (dxy.length_squared + r1 - r2) / (2 * dxy.length)
            across = sqrt(max(0, r1 - side_dist ** 2))
            side_dir = dxy.normalized()
            B = A + side_dir * side_dist + side_dir.cross(Z) * (across if front else -across)
            B.z = height
    for bone_name, p, q, start, end in [(upper, a, b, A, B), (lower, b, c, B, C)]:
        r = (q - p).rotation_difference(end - start)
        matrices[bone_name] = hinge(bone_name, r.to_matrix().to_4x4(), start - p)
    matrices[paw] = hinge(paw, rotation(angle), C - c)


def pose(clip_name, f):
    action, fraction, strength = variant(clip_name, f / 24)
    action = "brake" if clip_name == "brake" else action
    strength = 1 if action == "brake" else strength
    f = (f / 24 if action == "brake" else fraction) * 24
    dx, dz, pitch, nod, gape, tail, sweep_back, shut = (v * strength for v in cues(action, f))
    beat = sin(pi * f / 24) ** 2
    if clip_name == "pant":
        gape += 15 * beat * (.57 + .43 * cos(f * .82))
        nod -= beat * 9
    turn = (22 if clip_name == "turn" else -12 if clip_name == "observe" else 0) * beat
    sway = sin(f / 24 * tau)
    shake = 9 * sin(f * 1.17) * beat if action in ("bind", "reject") else 0
    challenge = sample([(0, 0), (11, 0), (14, 1), (19, .42), (24, 0)], f)[0] if action == "challenge" else 0
    sniff = sample([(0, 0), (3, 1), (5, 0), (8, .84), (11, 0), (24, 0)], f)[0] if action in ("idle", "challenge") else 0
    load = sample([(0,0), (3,.33), (6,1), (7,.94), (10,0), (24,0)], f)[0]*strength if action == "strike" else 0
    dash = sample([(0,0), (7,0), (10,1), (14,.34), (16,0), (24,0)], f)[0]*strength if action == "strike" else 0
    shake += 4.8 * sin(f * 1.86) * challenge
    turn += sample([(0, 0), (4, -17), (8, -8), (13, 6), (17, 5), (24, 0)], f)[0] if action == "challenge" else 0
    turn += sample([(0, 0), (5, 17), (11, 10), (16, -7), (24, 0)], f)[0] if action == "recoil" else 0
    gape += 3.8 * sin(f * 1.46) * challenge
    # Fold into the ground with a cheek turned sideways at the end of defeat.
    lean = sample([(0, 0), (8, 0), (13, 10), (18, 33), (24, 29)], f)[0] if action == "defeat" else 0
    M = {"root": Matrix.Identity(4)}
    # The weight shifts into the planted foreleg through the low growl.
    shift = sample([(0, 0), (6, -.11), (12, .12), (17, .096), (24, 0)], f)[0] if action == "challenge" else 0
    M["hips"] = Matrix.Translation(V((dx, shift-.072*load, dz-.074*load))) @ hinge("spine", rotation(pitch * .81, lean + 4*load))
    M["spine"] = M["hips"] @ hinge("spine", rotation(pitch * .19 + 7*load, shake * .45 - 3*load),
                                         (.032*load+.027*dash, .024*load, .068*load))
    M["head"] = M["spine"] @ hinge("head", rotation(nod + lean * .271, shake + lean * .155, sway * 1.7 + shake + turn))
    M["nose"] = M["head"] @ hinge("nose", rotation(nod * .12 - 4 * sniff),
                                    (.034 * sniff - .023 * challenge, 0, .032 * sniff))
    M["jaw"] = M["head"] @ hinge("jaw", rotation(-gape), (.001 * gape, 0, -.0027 * gape))
    M["socket_mouth"], M["socket_chest"] = M["head"], M["spine"]
    for s, side in SIDES:
        ear, eye = "ear." + side, "eye." + side
        # One ear pricks before the other. Squint in recoil.
        flick = 0
        if action == "idle":
            flick = sample([(0, 0), (8, 0), (10, -12), (12, 5), (15, 0)], f + s * 2)[0]
        M[ear] = M["head"] @ hinge(ear, rotation(sweep_back + flick, s * (sway * 4 - flick), 0))
        whiskers = "whiskers." + side
        fan = 12 * sin(f / 24 * tau * 3) if action in ("idle", "challenge") else 0
        M[whiskers] = M["head"] @ hinge(
            whiskers, rotation(roll=s * (fan - shut * 17), yaw=s * (.48 * gape - fan)))
        M[eye] = M["head"] @ hinge(eye, Matrix.Diagonal((1, 1, 1 - .881 * shut, 1)))
        brow = "brow." + side
        knit = .044*load+.046*challenge+.016*shut
        lift = .031*sniff*(1 if s < 0 else .65)+.019*dash
        M[brow] = M["head"] @ hinge(brow, rotation(-41*knit, roll=27*s*knit),
                                          (.19*knit,-s*.15*knit,lift-knit))
        for front in (True, False):
            pose_limb(M, action, f, front, s, side, strength)
    for i in range(8):
        name = "tail.%02d" % i
        whip = cues(action, f - i * .63)[5] * strength
        # Counter-rotate against the hips. Distal joints move later than the base.
        delta = whip - .65 * pitch if i == 0 else (whip - tail) * .106
        if action not in ("idle", "run", "defeat"):
            delta *= clip((24 - f) / 4)
        M[name] = M[bones[name][2]] @ hinge(
            name, rotation(delta, yaw=(
                (.8 + 2.7 * challenge) * (sin(f / 24 * tau - .67 * i) + sin(.67 * i))
                - (2.2 - i * .17) * turn / 17)))
    return M


def animate(rig, scene):
    rig.animation_data_create()
    rest = {b.name: b.matrix_local.copy() for b in rig.data.bones}
    for name in CLIPS:
        action = bpy.data.actions.new(name)
        action.use_fake_user = True
        rig.animation_data.action = action
        preceding = {}
        for frame in range(1, 26):
            matrices = pose(name, frame - 1)
            for n, (_, _, parent) in bones.items():
                if n.startswith("socket_") or n == "root":
                    continue
                b = rig.pose.bones[n]
                relative = matrices[parent].inverted() @ matrices[n]
                local = rest[n].inverted() @ relative @ rest[n]
                loc, q, scale = local.decompose()
                if n in preceding and q.dot(preceding[n]) < 0:
                    q.negate()
                preceding[n] = q
                b.location, b.rotation_quaternion, b.scale = loc, q, scale
                for channel in ("location", "rotation_quaternion", "scale"):
                    if channel != "scale" or n.startswith("eye."):
                        b.keyframe_insert(data_path=channel, frame=frame, group=n)
        for curve in action.fcurves:
            for key in curve.keyframe_points:
                key.interpolation = "LINEAR"
    rig.animation_data.action = bpy.data.actions["idle"]
    scene.frame_set(1)


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.frame_start = 1
scene.frame_end = 25
scene.render.fps = 24
rig = model(scene)
animate(rig, scene)
bpy.context.view_layer.update()
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == "VIEW_3D":
            view = area.spaces.active
            view.shading.color_type = "VERTEX"
            view.region_3d.view_rotation = V((.58, .86, .13)).to_track_quat("Z", "Y")
            view.region_3d.view_location = (-.09, 0, 1.28)
            view.region_3d.view_distance = 5.6
out = Path(sys.argv[sys.argv.index("--") + 1])
out.mkdir(parents=True, exist_ok=True)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(out / "gutterrat.blend"), compress=True)
result = bpy.ops.export_scene.gltf(
    filepath=str(out / "gutterrat.glb"), export_format="GLB", export_vertex_color="MATERIAL",
    export_animation_mode="ACTIONS", export_anim_single_armature=True, export_frame_range=True,
    export_force_sampling=True, export_rest_position_armature=True, export_anim_slide_to_zero=True,
)
assert "FINISHED" in result
