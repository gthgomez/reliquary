"""Emberkit — Briar Road's first companion, in Blender.

From the repository root:
    blender -b --factory-startup --python-exit-code 1 \
      -P tools/art-lab/duel/emberkit.py -- /absolute/output/directory

The surface, brush strokes and face are weighted to one skeleton. Paint is
linear RGB in a point attribute and survives glTF export as COLOR_0. The
front is +X. Feet plant on Z=0. The game supplies the horizontal travel
during strike and run. All clip times are normalized over frames 1..25.
"""

import math
import random
import sys
from functools import lru_cache
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree

sin, cos, pi, exp = math.sin, math.cos, math.pi, math.exp
tau = 2 * pi
X, Y, Z = (Vector(v) for v in ((1, 0, 0), (0, 1, 0), (0, 0, 1)))
rng = random.Random(882728)
V = Vector
args = sys.argv[sys.argv.index("--") + 1:]
out = Path(args[0]).resolve()
out.mkdir(exist_ok=True, parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.edit.use_global_undo = False
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
scene.frame_start, scene.frame_end = 1, 25
scene.render.fps = 24
scene.view_settings.view_transform = "Standard"
scene.world = bpy.data.worlds.new("Briar Road")
scene.world.color = (.10, .15, .19)


def clamp(t, a=0.0, b=1.0):
    return min(max(t, a), b)


def smooth(t):
    t = clamp(t)
    return t * t * (3 - 2 * t)


@lru_cache(None)
def tint(hex_rgb):
    def linear(i):
        c = int(hex_rgb[i:i+2], 16) / 255
        return c / 12.92 if c < .04045 else ((c + .055) / 1.055)**2.4
    return V(tuple(linear(i) for i in (0, 2, 4)))


def rgb(a):
    return tint(a) if isinstance(a, str) else a


def mix(a, b, fraction):
    return rgb(a).lerp(rgb(b), clamp(fraction))


def palette(t, *colors):
    x = clamp(t) * (len(colors)-1)
    ix = min(len(colors)-2, int(x))
    return mix(colors[ix], colors[ix+1], x-ix)


def cat(points, t):
    """Interpolate through the authored cross-sections of a form."""
    at = clamp(t) * (len(points)-1)
    i = min(int(at), len(points)-2)
    f = at-i
    a, b, c, d = (V(points[j]) for j in (max(0, i-1), i, i+1, min(i+2, len(points)-1)))
    return b + .5 * f * ((c-a) + f * ((2*a-5*b+4*c-d) + f * (-a+3*b-3*c+d)))


verts, faces, surface, weights = [], [], [], []
bones, rest = {}, {}
limbs, ears = {}, {}
tail = [V(v) for v in [
    (-.73, 0, 1.055), (-.96, 0, .945), (-1.20, 0, .977), (-1.425, 0, 1.115),
    (-1.64, 0, 1.259), (-1.845, 0, 1.298), (-2.054, 0, 1.231), (-2.26, 0, .97)
]]


def bone(name, head, end, parent=None):
    bones[name] = (V(head), V(end), parent)
    return name


def line(name, i):
    return name + "." + ("L" if i > 0 else "R")


def segment(prefix, j):
    return prefix + "." + str(j+1)


def two(a, b, t):
    return {a: 1-clamp(t), b: clamp(t)}


def along(names, t):
    t = clamp(t) * (len(names)-1)
    i = min(len(names)-2, int(t))
    return two(names[i], names[i+1], t-i)


def vertex(point, color, influence):
    idx = len(verts)
    verts.append(V(point))
    surface.append(tuple(clamp(x) for x in rgb(color)) + (1.,))
    groups = {influence: 1} if isinstance(influence, str) else influence
    top = sorted(((n, w) for n, w in groups.items() if w > .0001),
                 key=lambda e: (-e[1], e[0]))[:4]
    total = sum(w for _, w in top)
    assert total > 0, influence
    weights.append({n: w/total for n, w in top})
    return idx


def tri(a, b, c, inside):
    """Orient each connected shell outwards, including mirrored ears."""
    n = (verts[b]-verts[a]).cross(verts[c]-verts[a])
    if n.dot(verts[a]-inside) < 0:
        b, c = c, b
    faces.append((a, b, c))


def skin(rings, center, caps=True):
    """Sweep a section between rings. Pole caps also handle the fur tips."""
    for i in range(len(rings)-1):
        a, b = rings[i:i+2]
        inside = center[i].lerp(center[i+1], .5)
        for j in range(max(len(a), len(b))):
            l, k = j % len(a), (j+1) % len(a)
            m, n = j % len(b), (j+1) % len(b)
            if len(a) > 1:
                tri(a[l], a[k], b[m], inside)
            if len(b) > 1:
                tri(b[m], b[n], a[k], inside)
    if caps:
        for k, adj in ((0, 1), (-1, -2)):
            r = rings[k]
            for j in range(2, len(r)):
                tri(r[0], r[j-1], r[j], center[adj])


def sweep(count, sides, section, paint, rig, caps=True):
    rings, centers = [], []
    for i in range(count):
        t = i/(count-1)
        c, u, v = section(t)
        centers.append(c)
        a = []
        for j in range(sides):
            w = tau * j/sides
            p = c + u*sin(w) + v*cos(w)
            a.append(vertex(p, paint(t, w, p), rig(t, p) if callable(rig) else rig))
        rings.append(a)
    skin(rings, centers, caps)


def oval(c, rx, ry, rz, color, bind, sides=10, rows=6, basis=(X, Y, Z)):
    c = V(c)
    x, y, z = basis
    rings, centers = [], []
    for i in range(rows+1):
        a = pi*(i/rows-.5)
        mid = c + z*rz*sin(a)
        centers.append(mid)
        rim = []
        for j in range(sides if i not in (0, rows) else 1):
            w = tau*j/sides
            p = mid + (x*rx*cos(w) + y*ry*sin(w))*cos(a)
            rim.append(vertex(p, color(i/rows, w, p) if callable(color) else color, bind))
        rings.append(rim)
    skin(rings, centers, False)


def brush(root, tip, normal, width, height, start, finish, rig, bend=.2, sides=5):
    """A tapered chunk of coat, ridged in the light and swept along the fur."""
    p, q = V(root), V(tip)
    tangent = (q-p).normalized()
    wide = tangent.cross(V(normal)).normalized()
    if wide.length < .01:
        wide = tangent.orthogonal().normalized()
    outwards = wide.cross(tangent).normalized()
    centers = [p, p.lerp(q, .46) + outwards*(bend*width), q]
    rings = []
    for k in (0, 1):
        base = mix(start, finish, k*.30)
        ring = []
        for j in range(sides):
            a = tau*j/sides
            v = centers[k] + wide*(sin(a)*width*(1 if k else .80)) + outwards*(cos(a)*height)
            shade = .74 + .40*max(0, cos(a))
            ring.append(vertex(v, base*shade, rig(k*.46, v) if callable(rig) else rig))
        rings.append(ring)
    rings.append([vertex(q, finish, rig(1, q) if callable(rig) else rig)])
    skin(rings, centers)


def stroke(points, radii, colors, bind, sides=5):
    pts = [V(p) for p in points]
    rings = []
    normal = (pts[1]-pts[0]).orthogonal().normalized()
    for i, c in enumerate(pts):
        tangent = (pts[min(i+1, len(pts)-1)]-pts[max(0, i-1)]).normalized()
        wide = tangent.cross(normal).normalized()
        normal = wide.cross(tangent).normalized()
        rings.append([vertex(c+radii[i]*(normal*cos(tau*j/sides)+wide*sin(tau*j/sides)),
                             colors[i], bind) for j in range(sides)])
    skin(rings, pts)


bone("root", (0, 0, 0), (0, 0, .25))
bone("pelvis", (-.632, 0, 1.024), (-.18, 0, 1.075), "root")
bone("ribs", (-.18, 0, 1.075), (.48, 0, 1.108), "pelvis")
bone("withers", (.48, 0, 1.108), (.69, 0, 1.414), "ribs")
bone("neck", (.69, 0, 1.414), (.825, 0, 1.685), "withers")
bone("head", (.825, 0, 1.685), (1.365, 0, 1.621), "neck")
bone("jaw", (.937, 0, 1.497), (1.331, 0, 1.535), "head")
bone("socket_mouth", (1.458, 0, 1.56), (1.553, 0, 1.56), "head")
bone("socket_chest", (.844, 0, 1.047), (.933, 0, 1.047), "withers")
tail_names = [bone(segment("tail", j), tail[j], tail[j+1],
                   segment("tail", j-1) if j else "pelvis") for j in range(len(tail)-1)]


# The spine, belly and neck have independent cross-sections so they can
# compress over the front feet without pulling the entire hindquarter along.
trunk = [
    (-.951, .044, 1.054, .965), (-.89, .202, 1.212, .827),
    (-.708, .296, 1.33, .739), (-.474, .287, 1.369, .72),
    (-.241, .272, 1.361, .724), (-.042, .282, 1.346, .68),
    (.22, .32, 1.365, .622), (.487, .355, 1.422, .612),
    (.69, .29, 1.391, .686), (.813, .192, 1.312, .775), (.871, .068, 1.139, .889)
]


def trunk_section(t):
    x, r, hi, lo = cat(trunk, t)
    return V((x, 0, (hi+lo)/2)), Y*r, Z*((hi-lo)/2)


def trunk_color(t, a, p):
    y = cos(a) + .056*sin(9*a+12*t) + .051*cos(31*t+a)
    rust = palette(.51 + y*.66, "552229", "c25126", "d36134", "7e2827")
    back = palette(y, "251830", "412541", "553155")
    color = mix(rust, back, smooth((y-.22-.15*sin(t*6))/.34))
    return mix(color, "e39756", smooth((-y-.59)*7)*smooth((p.x+.55)*3)) * rng.uniform(.82, 1.12)


def body_weights(t, p):
    if p.x < -.18:
        return two("pelvis", "ribs", smooth((p.x+.5)/.47)*.74)
    return two("ribs", "withers", smooth((p.x+.17)/.72))


def neck_section(t):
    x, z, yr, xr = cat([(.514, 1.009, .321, .33), (.64, 1.148, .393, .391),
                       (.683, 1.316, .344, .29), (.72, 1.467, .281, .248),
                       (.789, 1.716, .274, .227)], t)
    return V((x, 0, z)), Y*yr, X*xr


def neck_weights(t, p):
    return two("withers", "neck", smooth((p.z-1.23)/.287))


def neck_color(t, a, p):
    r = cos(a)
    c = palette(t, "752429", "df4b1d", "a62b1a", "5c2232", "3a1d38")
    return mix(c, "ffcb85", smooth((r-.72)*4.5))*rng.uniform(.81, 1.1)


sweep(23, 22, trunk_section, trunk_color, body_weights)
sweep(14, 20, neck_section, neck_color, neck_weights)
for i in range(3):
    for j in range(17):
        a = tau*(j/17+i*.031)
        f = max(0, cos(a))
        t = .37 + i*.119 + rng.uniform(-.021, .02)
        c, u, v = neck_section(t)
        n = (v*cos(a)+u*sin(a)).normalized()
        p = c + u*.905*sin(a)+v*.92*cos(a) + n*(.029-i*.009)
        reach = .195 + rng.uniform(-.045, .038)
        q = p + n*(.09+rng.uniform(.00, .035)) - Z*(reach*(.44+f*.84)) - X*(.105*(1-f))
        h = rng.uniform(0, 1)
        stem = palette(h, "791628", "b82616", "df4516")
        end = palette(h, "fa4210", "ff8e17", "ffed72")
        if f > .8:
            stem, end = tint("c4562e"), tint("ffdc99")
        brush(p, q, n, .089-i*.013, .044-i*.006, stem, end, neck_weights, .14)

for i in range(10):
    for side in (-1, 1):
        for j in range(4):
            t = .18 + i*.066 + rng.uniform(-.022, .018)
            c, u, v = trunk_section(t)
            a = side*(.12+.399*j+rng.uniform(-.14, .14))
            n = (u*sin(a)+v*cos(a)).normalized()
            p = c + u*sin(a)+v*cos(a)-n*.016
            q = p-X*rng.uniform(.108, .197)+n*rng.uniform(.024, .052) - Z*(.028*j)
            base = trunk_color(t, a, p)
            tip = mix(base, "bc7890" if j < 3 else "ff9142", rng.uniform(.025, .18))
            brush(p, q, n, .053 if not j else .074, .023, base, tip, body_weights, .18, 4)


# Muzzle, eye mask and mandible. The two lips separate when the jaw swings.
head_profile = [
    (.393, .122, 1.818, 1.539), (.482, .245, 1.951, 1.439),
    (.689, .362, 2.017, 1.359), (.817, .384, 2.041, 1.341),
    (.964, .349, 2.001, 1.393), (1.079, .291, 1.916, 1.458),
    (1.163, .217, 1.79, 1.467), (1.256, .159, 1.717, 1.504),
    (1.365, .101, 1.679, 1.533), (1.409, .052, 1.645, 1.568)
]


def snout(t):
    x, r, hi, lo = cat(head_profile, t)
    return V((x, 0, (hi+lo)*.5)), Y*r, Z*((hi-lo)*.5)


def mask(t, a, p):
    v = cos(a)
    dark = palette(v, "24122a", "341a36", "583354")
    copper = palette(t, "331732", "93312a", "d25527", "ec6929")
    paint = mix(copper, dark, smooth((v-.05+.46*sin(4*t)-.53*t)*2.5))
    paint = mix(paint, "ffc17e", smooth((.855*t-.829-v*.85)*4))
    if t > .64:
        paint = mix(paint, "ffdcaf", smooth((t-.63)*5)*smooth((.31-v)*2.8))
    return paint * rng.uniform(.85, 1.09)


face_start = len(faces)
sweep(20, 22, snout, mask, "head")
forehead = BVHTree.FromPolygons(verts, faces[face_start:], all_triangles=True)
# Dark underlip and gingiva remain visible in the open-mouth shape.
oval((1.194, 0, 1.518), .203, .123, .027, "34112a", "head", 12, 5)


def chin(t):
    x, z, r, h = cat([(.859, 1.445, .075, .03), (1.002, 1.433, .18, .082),
                      (1.175, 1.48, .132, .046), (1.307, 1.511, .083, .037),
                      (1.351, 1.533, .028, .016)], t)
    return V((x, 0, z)), Y*r, Z*h


sweep(9, 12, chin, lambda t, a, p: palette(.5+.5*cos(a), "da8f62", "ffda99", "491230"), "jaw")
oval((1.167, 0, 1.51), .192, .104, .034, "502035", "jaw", 10, 4)
oval((1.194, 0, 1.539), .105, .075, .021, "ef6856", "jaw", 10, 4)
oval((1.384, 0, 1.65), .061, .098, .047,
     lambda t, a, p: palette(t, "0b0b17", "1b0e19", "68404a"), "head")
oval((1.403, -.02, 1.688), .024, .031, .008, "e5af92", "head", 7, 4)
for s in (-1, 1):
    stroke([(1.235, s*.088, 1.555), (1.245, s*.094, 1.506), (1.227, s*.092, 1.45)],
           [.029, .021, .002], ["dc9976", "ffddb1", "fff5cd"], "head", 6)
    stroke([(1.151, s*.123, 1.536), (1.15, s*.125, 1.495), (1.139, s*.116, 1.467)],
           [.019, .012, .001], ["ca8560", "ffd799", "fef7bd"], "head", 5)
    stroke([(1.166, s*.131, 1.471), (1.184, s*.122, 1.538)],
           [.022, .002], ["e1a874", "fff5cd"], "jaw", 5)
    oval((1.215, s*.083, 1.58), .156, .099, .069,
         lambda t, a, p: palette(t, "d07148", "ffe4b2", "f9934a"),
         "head", 11, 6, (V((.933, -s*.359, 0)), V((s*.359, .933, 0)), Z))
    stroke([(1.018, s*.196, 1.531), (1.092, s*.157, 1.492),
            (1.217, s*.125, 1.5), (1.298, s*.101, 1.529), (1.363, s*.049, 1.545)],
           [.004, .015, .012, .009, .003], ["815143", "1d0b17", "2a0d16", "381120", "371616"], "head")
    for j in range(3):
        x0, y0, z0 = 1.234+j*.032, s*(.167-j*.011), 1.585
        oval((x0, y0, z0), .01, .01, .01, "683333", "head", 5, 3)
        stroke([(x0, y0, z0), (x0+.032, y0+s*.171, z0+.052-j*.031),
                (x0-.035, y0+s*.358, z0+.074-j*.073)],
               [.0046, .0031, .0008], ["bc7560", "ffe7b5", "faac68"], "head", 4)

    # Almond eye socket with iris, dark slit, eyelash and two catchlights.
    eye = V((1.096, s*.285, 1.765))
    normal = V((.613, s*.776, .135)).normalized()
    horiz = V((.777, -s*.617, -.17)).normalized()
    vert = V((.06, s*.11, 1)).normalized()
    # Drape the outline over the changing curve of the snout. A flat eye
    # breaks the silhouette from the over-shoulder camera.
    def relief(u, v, depth):
        p = eye + horiz*u + vert*v + normal*.25
        hit, _, _, _ = forehead.ray_cast(p, -normal, .67)
        return hit + normal*depth

    center = relief(0, 0, .002)
    eye_bone = bone(line("lid", s), center, center+Y*.07, "head")
    pupil_h = (relief(.077,0,0)-relief(-.03,0,0)).normalized()
    pupil_v = (relief(.026,.054,0)-relief(.026,-.054,0)).normalized()
    dims = (pupil_h, normal, pupil_v)
    for r in (0, 1):
        size = 1 if r == 0 else .80
        rings, centers = [], []
        for scale in [1, .64, .24, .008]:
            depth = .004+.007*r+.017*(1-scale**2)
            points = []
            for j in range(20):
                a = tau*j/20
                u = cos(a)
                h = .081*(1-.35*u*u)*sin(a)
                p = relief(size*scale*u*.145, size*scale*h, depth)
                tone = "190c1c" if not r else palette(.48+.5*sin(a)*scale, "ffe584", "ffb117", "dc3d08")
                points.append(vertex(p, tone, eye_bone))
            rings.append(points)
            centers.append(center-normal*.135)
        skin(rings, centers)
    pupil = relief(.024, 0, .025)
    oval(pupil, .029, .009, .061, "20101c", eye_bone, 9, 6, dims)
    oval(relief(.046,.027,.033), .017, .005, .017, "fff9da", eye_bone, 7, 4, dims)
    oval(relief(-.036,-.028,.029), .008, .005, .007, "fff4bf", eye_bone, 6, 3, dims)
    stroke([relief(.137,0,.006), relief(.064,.067,.009), relief(-.04,.083,.012),
            relief(-.214,.047,.005)], [.009, .017, .019, .002],
           ["381327", "250e17", "381329", "442043"], eye_bone)
    stroke([relief(-.125,.009,.004), relief(-.01,-.013,.003), relief(.129,0,.003)],
           [.002,.009,.003], ["381528", "241021", "582030"], "head", 4)
    stroke([relief(.086,.079,.004), relief(.035,.097,.009), relief(-.033,.113,.012),
            relief(-.141,.128,.012), relief(-.204,.131,.009)],
           [.004,.024,.026,.014,.001], ["8e2a24","c15524","fa8338","eda443","643548"], "head")
    # Cheek and throat layers. The lower band fades into buff whisker pads.
    for i in range(4):
        for j in range(5):
            a = s*(.878+.359*j + .04*(i%2))
            t = .603-.093*i+rng.uniform(-.021, .021)
            c, u, v = snout(t)
            n = (u*sin(a)+v*cos(a)).normalized()
            p = c+u*sin(a)+v*cos(a)-n*.026
            q = p-X*rng.uniform(.129, .238)+n*rng.uniform(.052, .115)+Z*(.021-.021*j)
            root = mask(t, a, p)
            tip = ["6b4c71", "753355", "c45431", "f37731", "f5b06e"][j]
            if j >= 3 and i == 0:
                root, tip = "ffcd83", "ffecd3"
            brush(p, q, n, .071, .034, root, tip, "head", .12)

# Neckward locks, seen most often in the player camera. Follow the curve
# around the crown into the copper collar, keeping the middle part visible.
for i in range(3):
    for j in range(12):
        t = .276-.075*i+rng.uniform(-.016, .01)
        a = (j+.44*i)*tau/12
        c, u, v = snout(t)
        n = (u*sin(a) + v*cos(a)).normalized()
        p = c+u*sin(a)+v*cos(a)-n*.018
        q = p-X*rng.uniform(.148,.227)+n*(.083-.04*i)-Z*.031
        root = mix(mask(t,a,p), "311b38", .467)
        tip = mix("8c3141" if cos(a) < -.44 else "735175",
                  "3c1f42", rng.uniform(.13,.626))
        brush(p, q, n, .076, .036, root, tip, "head", .21, 4)

for i in range(3):
    for j in range(-2, 3):
        p = V((.408+.012*abs(j), .075*j, 1.806-.104*i+.018*abs(j)))
        q = p+V((-.093+.018*i, .024*j, -.136+.017*abs(j)))
        brush(p, q, -X, .068, .034, "321736",
              "794364" if i+j == 1 else "593355", "head", .17, 4)

# Both pinnae are cupped. A narrow lip separates the inner ear from its
# warm rim and the dark fur on the exterior. Each tip has a follow-through joint.
for s in (-1, 1):
    profile = [(.747, .201, 1.846, .156, .088), (.699, .258, 1.996, .204, .124),
               (.661, .343, 2.175, .182, .111), (.59, .436, 2.356, .118, .071),
               (.512, .51, 2.505, .04, .024), (.488, .53, 2.54, .006, .004)]

    def pin(t):
        # Blender vectors have at most four dimensions.
        x, y, z, w = cat([p[:4] for p in profile], t)
        d = cat([(p[4], 0) for p in profile], t)[0]
        return V((x, y*s, z)), w, d

    base, mid, end = (pin(t)[0] for t in (0, .515, 1))
    base_bone = bone(line("ear", s), base, mid, "head")
    tip_bone = bone(line("ear_tip", s), mid, end, base_bone)
    ears[s] = (base_bone, tip_bone)
    wide = V((-.57, s*.807, -.13)).normalized()
    face = V((.79, s*.586, .17)).normalized()
    rim = [(-1, .32, "ee7829"), (-.898, .695, "ff9a42"),
           (-.727, .459, "673044"), (-.5, .145, "872631"),
           (-.216, -.152, "af3636"), (.094, -.22, "c14434"),
           (.472, -.115, "852332"), (.745, .231, "511631"),
           (.91, .54, "652736"), (1, .308, "e97229"),
           (.873, -.55, "602d4b"), (.5, -.963, "3a203f"), (0, -1.1, "2c1837"),
           (-.496, -.982, "41203b"), (-.861, -.416, "592c44")]
    rings, centers = [], []
    for i in range(12):
        t = i/11
        center, width, depth = pin(t)
        centers.append(center-face*(depth*.53))
        ids = []
        for j, (u, h, color) in enumerate(rim):
            p = center+wide*(width*u)+face*(depth*h)
            ink = "31152d" if 1 < j < 9 else "37132f"
            c = mix(color, ink, .88*smooth((t-.508)*2.31))*rng.uniform(.85, 1.12)
            if j in (0, 9):
                c = mix(c, "ffba3e", .48+.41*t)
            ids.append(vertex(p, c, two(base_bone, tip_bone, smooth((t-.324)*2.64))))
        rings.append(ids)
    skin(rings, centers)
    for j in range(4):
        origin, width, depth = pin(.15)
        p = origin + wide*(width*(j*.33-.55)) + face*(depth*.348)
        q = p + (mid-base)*rng.uniform(.38, .723) + face*(.014+.006*j)
        brush(p, q, face, .049, .031, "541127", "ec742e" if j%2 else "ab3844", base_bone)

for j in range(5):
    s = j-2
    root = V((.90-.014*abs(s), s*.065, 1.995-.018*abs(s)))
    brush(root, root-X*(.205+.045*cos(j))+Z*(.122-.018*abs(s))+Y*(s*.015),
          Z, .067, .031, "6f2c36", "ee6730" if not s else "ab3b31", "head")


# Legs. A rear stifle points ahead, the elbow of a foreleg points back.
# Longitudinal ring numbers identify the joint blends for skinning.
for is_front in (True, False):
    for s in (-1, 1):
        tag = "front" if is_front else "hind"
        parent = "withers" if is_front else "pelvis"
        lead = s * (-.065 if is_front else .072)
        if is_front:
            profile = [
                (.454, .163, 1.321, .053), (.462, .182, 1.201, .16),
                (.473, .214, 1.071, .176), (.443, .229, .875, .153),
                (.393, .229, .734, .119), (.381+lead*.39, .241, .648, .107),
                (.443+lead*.571, .24, .54, .093), (.521+lead*.81, .245, .388, .077),
                (.557+lead, .25, .251, .074), (.595+lead, .254, .178, .078),
                (.634+lead, .259, .107, .079)
            ]
        else:
            profile = [
                (-.616, .151, 1.328, .077), (-.609, .187, 1.218, .176),
                (-.602, .205, 1.039, .236), (-.505, .21, .929, .238),
                (-.45, .212, .815, .202), (-.443+lead*.31, .227, .687, .147),
                (-.535+lead*.46, .242, .581, .134), (-.723+lead*.87, .248, .471, .124),
                (-.816+lead, .252, .396, .094), (-.851+lead, .254, .239, .081),
                (-.862+lead, .257, .111, .076)
            ]

        def leg_section(t):
            x, y, z, radius = cat(profile, t)
            # A broad thigh tapers to the darker, narrow lower leg.
            breadth = radius*(.775 if not is_front and t < .53 else .894)
            return V((x, s*y, z)), Y*breadth, X*radius

        start, bend, ankle, foot = [leg_section(t)[0] for t in (.2, .5, .8, 1)]
        tip = foot+V((.18, 0, -.048))
        points = (start, bend, ankle, foot, tip)
        names = [line(tag+n, s) for n in ("_upper", "_lower", "_ankle", "paw")]
        for j, n in enumerate(names):
            bone(n, points[j], points[j+1], names[j-1] if j else parent)
        limbs[(is_front, s)] = (points, names, parent)

        def leg_color(t, a, p):
            m = .048*sin(5*a+12*t)+.023*cos(18*t+2*a)
            russet = palette(t, "72262b", "d5602a", "db5c2a", "652539", "301630")
            coat = mix("432844", russet, smooth((t-.063+m)*7.7))
            foot_tone = palette(.46*cos(a)+.49, "2b1326", "36203c", "472341")
            return mix(coat, foot_tone, smooth((t-.41+m)*4.7))*rng.uniform(.823, 1.146)

        def leg_rig(t, p):
            if t < .233:
                return two(parent, names[0], smooth((t-.015)/.196))
            if t < .647:
                return two(names[0], names[1], smooth((t-.376)/.238))
            if t < .897:
                return two(names[1], names[2], smooth((t-.689)/.19))
            return two(names[2], names[3], smooth((t-.907)/.124)*.805)

        sweep(18, 13, leg_section, leg_color, leg_rig)
        for k in range(3):
            for j in range(4):
                t = .182 + .113*k + rng.random()*.055
                a = s*(1.304+.489*j)
                c, u, v = leg_section(t)
                n = (u*sin(a)+v*cos(a)).normalized()
                p = c+u*sin(a)+v*cos(a)-n*.021
                q = p+V((-.059-.03*k, 0, -.138-rng.uniform(0,.052)))+n*.041
                w = .043 if is_front else .062
                c0 = leg_color(t, a, p)
                c1 = mix(c0, "ed8a44", rng.uniform(.045, .43))
                brush(p, q, n, w, .021, c0, c1, leg_rig(t, p), .23, 4)

        def paw(t, a, p):
            return palette(t, "200d20", "32203a", "53304b")

        oval(foot+V((.041, 0, -.002)), .142, .109, .102, paw, names[3], 12, 6)
        for k in (-1, 0, 1):
            at = foot+V((.157-.023*abs(k), k*.074, .061-foot.z))
            oval(at, .077, .047, .061, paw, names[3], 8, 5)
            stroke([at+X*.063+Z*.011, at+X*.083-Z*.021],
                   [.014, .001], ["bd8067", "5c3942"], names[3], 5)


# A long flame brush. Stroke directions wrap round the bend instead of
# sliding in a fixed plane, so the silhouette survives the over-shoulder view.
def tail_section(t):
    c = cat(tail, t)
    d = (cat(tail, min(1, t+.024))-cat(tail, max(0, t-.024))).normalized()
    radial = Y.cross(d)
    ry, rz = cat([(.122,.12), (.182,.198), (.238,.286), (.316,.414),
                  (.357,.456), (.298,.391), (.172,.211), (.006,.011)], t)
    return c, Y*ry, radial*rz


def brush_color(t, a, p):
    phase = t + .137*cos(a) + .026*sin(6*a-11*t)
    if phase < .399:
        return palette(.5+.5*cos(a), "8e2821", "5a1e31", "321934", "53314c")
    return palette((phase-.399)/.591, "481d39", "962b22", "e7460b", "ff7813", "ffc42b", "ffe669")


def tail_weights(t, p):
    return along(tail_names, (t*7-.474)/6)


sweep(24, 22, tail_section,
      lambda t, a, p: brush_color(t, a, p)*rng.uniform(.85, 1.05), tail_weights)
for i in range(7):
    for j in range(16):
        t = .033 + .122*i + rng.uniform(-.025, .04)
        a = (j+i*.44)*tau/16
        c, u, v = tail_section(t)
        n = (u*sin(a)+v*cos(a)).normalized()
        p = c + u*(.956*sin(a)) + v*(.94*cos(a))
        # Contour strands flame out to a trailing hook.
        target = min(1.03, t+rng.uniform(.119, .21))
        c2, u2, v2 = tail_section(min(1., target))
        a2 = a + .275 + rng.uniform(-.15, .15)
        n2 = (u2*sin(a2)+v2*cos(a2)).normalized()
        q = c2+u2*sin(a2)+v2*cos(a2)+n2*rng.uniform(.03, .087)
        q -= X*(.045+.089*t)
        if i > 3:
            q += Z*(.059*cos(a2)+.019)
        base = brush_color(t, a, p)*rng.uniform(.73, 1.03)
        tip = brush_color(target+.044, a2, q)
        if t+.158*cos(a) > .432:
            tip = mix(tip, "ffe473", rng.uniform(.02, .572))
        else:
            tip = mix(tip, "a94b51", rng.uniform(.07, .3))
        width = .053+.046*sin(pi*t)
        brush(p, q, n, width, width*.45, base, tip,
              lambda f, pos: tail_weights(t+f*(target-t), pos), .48)

# Surface and deform rig. The action baker writes independent local channels.
mesh = bpy.data.meshes.new("Emberkit • hand-shaped coat")
mesh.from_pydata(verts, [], faces)
# Reconcile the concave ear cups and curved iris caps with their neighbors.
shells = bmesh.new()
shells.from_mesh(mesh)
bmesh.ops.recalc_face_normals(shells, faces=list(shells.faces))
shells.to_mesh(mesh)
shells.free()
assert all((v.co-verts[v.index]).length < 1e-5 for v in mesh.vertices)
mesh.update()
assert not mesh.validate(), "Invalid triangles in coat"
assert len(mesh.polygons) <= 30000
for poly in mesh.polygons:
    poly.use_smooth = True
paint = mesh.color_attributes.new(name="Paint", type="FLOAT_COLOR", domain="POINT")
paint.data.foreach_set("color", [v for c in surface for v in c])
mesh.color_attributes.active_color = paint
body = bpy.data.objects.new("Emberkit", mesh)
bpy.context.collection.objects.link(body)
coat = bpy.data.materials.new("Emberkit • live cinders")
coat.diffuse_color = (1, 1, 1, 1)
coat.use_nodes = True
tree = coat.node_tree
base = tree.nodes["Principled BSDF"]
base.inputs["Roughness"].default_value = .81
base.inputs["Specular IOR Level"].default_value = .2
ink = tree.nodes.new("ShaderNodeVertexColor")
ink.layer_name = "Paint"
ink.location = (-315, 241)
tree.links.new(ink.outputs["Color"], base.inputs["Base Color"])
body.data.materials.append(coat)
arm = bpy.data.armatures.new("Emberkit • skeleton")
arm.display_type = "OCTAHEDRAL"
rig = bpy.data.objects.new("EmberkitRig", arm)
bpy.context.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
rig.show_in_front = True
bpy.ops.object.mode_set(mode='EDIT')
for key, (p, q, parent) in bones.items():
    b = arm.edit_bones.new(key)
    b.head, b.tail = p, q
    b.use_deform = not key.startswith("socket") and key != "root"
    b.use_connect = False
    if parent:
        b.parent = arm.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')
for b in arm.bones:
    rest[b.name] = b.matrix_local.copy()
    if b.use_deform:
        body.vertex_groups.new(name=b.name)
for vid, influences in enumerate(weights):
    for key, weight in influences.items():
        body.vertex_groups[key].add([vid], weight, 'REPLACE')
assert max(abs(sum(w.values())-1) for w in weights) < .0001
body.parent = rig
skin_modifier = body.modifiers.new("Weighted skeleton", 'ARMATURE')
skin_modifier.object = rig
skin_modifier.use_deform_preserve_volume = False
print("Emberkit:", len(verts), "vertices,", len(faces), "faces,", len(bones), "bones")



def turn(key, q, target=None):
    pivot = bones[key][0]
    target = pivot if target is None else target
    return Matrix.Translation(target) @ q.to_matrix().to_4x4() @ Matrix.Translation(-pivot)


def arc(t, start, peak, finish):
    """An asymmetric accent with zero velocity at the two joins."""
    return smooth((t-start)/(peak-start)) * smooth((finish-t)/(finish-peak))


def solve_leg(rest_pts, posed_start, x, lift, wrist, toe, swing=0):
    """A two-link solve in the limb's own flexion plane, ahead of a bent hock."""
    a, b, c, foot, tip = rest_pts
    end = foot + V((x, 0, lift))
    target = end + Quaternion(Y, wrist) @ (c-foot)
    segment = target-posed_start
    direction = segment.normalized()
    rest_direction = (c-a).normalized()
    plane = (b-a) - rest_direction*(b-a).dot(rest_direction)
    axis = Quaternion(direction, swing) @ rest_direction.rotation_difference(direction) @ plane.normalized()
    h = (segment.length_squared + (b-a).length_squared - (c-b).length_squared)/(2*segment.length)
    # If fully extended, distribute the small overreach between the two
    # segments instead of letting the foot leave its contact mark.
    length = (b-a).length
    if h > length:
        h = segment.length*length/(length+(c-b).length)
        bend = .008
    else:
        bend = math.sqrt(max(.000064, length**2-h*h))
    middle = posed_start + direction*h + axis*bend
    return posed_start, middle, target, end, end+Quaternion(Y, toe) @ (tip-foot)


def pose(name, t):
    # Each pose starts from authored stance. Distances are in model units.
    hx = hz = sx = sz = twist = 0
    nod = yaw = tilt = stretch = gape = eyelid = 0
    ears_back = ears_out = flick = 0
    tail_up = tail_wave = tail_flick = 0
    paws = {k: (0, 0, 0, 0) for k in limbs}
    phase = tau*t
    if name == "idle":
        breath = sin(phase)
        hx = .016*breath
        hz = .021*breath-.008*(1-cos(phase))
        sx = .024*breath+.012*(cos(phase)-1)
        sz = .037*breath-.012*(1-cos(phase))
        twist = .03*breath
        stretch = .05*breath
        yaw = .058*breath
        tilt = .028*(cos(phase-.4)-cos(.4))
        nod = .035*(sin(phase-.9)+sin(.9))
        flick = arc(t, .35, .425, .55)-.44*arc(t, .45, .561, .68)
        ears_back = .061*breath
        eyelid = arc(t, .672, .741, .809)
        tail_wave = .225
        tail_flick = .111
    elif name == "run":
        # In-place diagonal gait with a suspension phase at each exchange.
        beat = cos(2*phase+.76)
        hz = -.10+.052*beat
        sz = -.112+.069*cos(2*phase+.573)
        hx = -.031*beat
        sx = .032*beat
        twist = -.086*cos(phase-.17)
        nod = -.09+.075*sin(2*phase)
        stretch = .203+.083*beat
        tilt = -.035*cos(phase)
        ears_back = .217+.068*sin(2*phase)
        tail_flick = .108
        tail_wave = .111
        tail_up = .107+.097*sin(2*phase-.826)
        for front, s in paws:
            step = (t + (0 if front == (s>0) else .5)) % 1
            reach = 0 if front else .036
            if step < .4:
                paws[(front, s)] = (.24-1.2*step+reach, 0, 0, 0)
            else:
                r = (step-.4)/.6
                high = sin(pi*r)**1.3
                x = -.24+.48*smooth(r)-.053*sin(tau*r)
                paws[(front, s)] = (x+reach, (.237 if front else .19)*high,
                                    -.18*high, high*(.442-.637*r))
    elif name == "cast":
        # Draw the charge back through the hips, drive the throat forward,
        # then let the pressure kick the head up before settling.
        draw = arc(t, 0, .184, .318)
        flare = arc(t, .205, .333, .71)
        vent = arc(t, .309, .49, .853)
        set_down = arc(t, .562, .742, 1)
        hx = -.099*draw+.126*flare-.051*vent
        hz = -.138*draw-.042*flare-.039*vent
        sx = -.182*draw+.186*flare-.108*vent
        sz = -.121*draw-.147*flare+.039*vent-.059*set_down
        stretch = -.172*draw+.338*flare-.19*vent
        nod = .154*draw-.042*flare+.141*vent-.098*set_down
        gape = .77*smooth((t-.232)/.076)*smooth((.731-t)/.32)
        eyelid = .53*draw+.18*flare
        ears_back = .04*draw+.5*flare+.19*vent
        tail_up = .296*draw-.087*vent
        tail_wave = .082
        tail_flick = .132
        step = arc(t, .153, .316, .694)
        paws[(True, -1)] = (.143*step, .086*arc(t,.151,.224,.308)
                            +.054*arc(t,.39,.504,.681), -.09*step, -.11*step)
    elif name == "strike":
        load = arc(t, 0, .217, .455)
        leap = arc(t, .26, .475, .68)
        hit = arc(t, .431, .59, .773)
        land = arc(t, .571, .715, .993)
        hx = -.168*load+.08*leap+.09*hit
        hz = -.251*load+.217*leap-.179*land
        sx = -.212*load+.166*leap+.213*hit
        sz = -.293*load+.182*leap-.185*hit-.227*land
        stretch = .16*load+.415*leap+.328*hit
        nod = -.232*load+.05*leap-.178*hit+.079*land
        twist = .237*load-.172*leap-.14*hit
        tilt = -.184*hit
        gape = .651*arc(t, .362, .528, .656)
        ears_back = .291*load+.594*leap+.231*hit
        tail_up = .433*load-.102*leap+.341*land
        tail_flick = .07
        for front, s in paws:
            if front:
                swat = arc(t, .308, .577 if s < 0 else .495, .784)
                fold = arc(t, .183, .314, .427)
                x = (.935 if s < 0 else .536)*swat-.182*fold+.08*land
                z = (.757 if s < 0 else .502)*swat+.126*fold+.041*arc(t, .773,.872,.99)
                paws[(front, s)] = (x, z, -.537*swat, -.312*swat+.629*fold)
            else:
                push = arc(t, .323, .505, .717)
                tuck = arc(t, .516, .654, .821)
                paws[(front, s)] = (-.265*push+.266*tuck, .265*push+.203*tuck,
                                    .174*push-.253*tuck, .421*push)
    elif name == "recoil":
        impact = arc(t, 0, .222, .58)
        settle = arc(t, .274, .513, 1)
        hx = -.143*impact-.073*settle
        hz = -.233*impact-.132*settle
        sx = -.294*impact-.055*settle
        sz = .054*impact-.209*settle
        stretch = -.284*impact+.224*settle
        nod = .277*impact-.152*settle
        twist = -.195*impact
        yaw = .312*impact
        tilt = .243*impact
        eyelid = arc(t, 0, .183, .486)
        gape = .245*impact
        ears_back = .633*impact+.223*settle
        tail_up = -.303*impact+.207*settle
        tail_wave = .18
        for s in (-1, 1):
            paws[(True, s)] = (-.194*impact, (.181 if s>0 else .352)*impact,
                               -.103*impact, .412*impact)
    elif name == "defeat":
        stagger = arc(t, 0, .162, .456)
        fall = smooth((t-.19)/.432)
        sag = smooth((t-.347)/.46)
        hx = -.158*stagger-.094*fall
        hz = -.183*stagger-.633*fall
        sx = -.264*stagger-.069*fall
        sz = .057*stagger-.56*fall-.039*sag
        stretch = -.215*stagger+1.465*sag
        twist = -.082*stagger
        nod = .313*stagger-.623*sag
        tilt = .312*sag
        yaw = -.355*sag
        eyelid = smooth(t/.234)
        ears_back = .539*stagger+.918*sag
        ears_out = .144*fall
        tail_up = .124*fall
        for front, s in paws:
            paws[(front, s)] = ((.454 if front else .128)*fall,
                                .103*stagger if front else 0,
                                (-.418 if front else -1.102)*fall, .134*stagger if front else 0,
                                (1.507 if front else -.932)*fall*s)
    elif name == "victory":
        gather = arc(t, 0, .174, .316)
        leap = arc(t, .195, .407, .625)
        drop = arc(t, .49, .623, .773)
        laugh = arc(t, .643, .801, 1)
        hz = -.178*gather+.187*leap-.178*drop
        sz = -.219*gather+.318*leap-.216*drop+.028*laugh
        sx = -.082*gather-.117*leap+.039*drop
        nod = -.18*gather+.286*leap-.12*drop+.188*laugh
        stretch = -.14*leap
        tilt = -.127*laugh
        yaw = -.163*laugh
        gape = .32*leap+.199*laugh
        tail_up = .34*leap+.32*laugh
        tail_flick = .098
        tail_wave = .32
        flick = laugh
        for front, s in paws:
            paws[(front, s)] = ((-.241 if front else .091)*leap,
                                (.481 if front else .211)*leap, -.17*leap, .376*leap)
    elif name == "bind":
        bow = arc(t, 0, .39, .954)
        peer = arc(t, .288, .591, 1)
        hx = -.106*bow
        hz = -.251*bow
        sx = -.058*bow
        sz = -.286*bow
        nod = -.252*bow+.244*peer
        twist = -.167*bow
        tilt = .218*peer
        yaw = -.241*peer
        eyelid = .829*arc(t,.176,.421,.584)
        stretch = .145*bow
        tail_up = .22*bow
        tail_wave = .238
        ears_out = .327*bow
        flick = peer

    # Build deformations in model space. Parent-relative channels are
    # extracted below, so a new pose can still be edited with ordinary FK.
    d = {"root": Matrix.Identity(4)}
    hip = bones["pelvis"][0] + V((hx, 0, hz))
    shoulder = bones["withers"][0] + V((sx, 0, sz))
    slope = (bones["withers"][0]-bones["pelvis"][0]).rotation_difference(shoulder-hip)
    d["pelvis"] = turn("pelvis", slope @ Quaternion(Z, -twist*.56), hip)
    d["ribs"] = turn("ribs", slope, d["pelvis"] @ bones["ribs"][0])
    d["withers"] = turn("withers", slope @ Quaternion(Z, twist), shoulder)
    neck = d["withers"] @ bones["neck"][0]
    d["neck"] = turn("neck", Quaternion(Z, twist*.63) @ Quaternion(Y, stretch), neck)
    look = Quaternion(Z, yaw) @ Quaternion(Y, -nod) @ Quaternion(X, tilt)
    d["head"] = turn("head", look, d["neck"] @ bones["head"][0])
    d["jaw"] = d["head"] @ turn("jaw", Quaternion(Y, gape))
    for s, (ear, tip) in ears.items():
        twitch = flick * (.24 if s < 0 else -.094)
        d[ear] = d["head"] @ turn(ear, Quaternion(Y, -ears_back+twitch)
                                   @ Quaternion(X, -s*(ears_out+twitch*.81)))
        d[tip] = d[ear] @ turn(tip, Quaternion(Y, -.281*ears_back-.712*twitch))
        lid = line("lid", s)
        p = bones[lid][0]
        flat = Matrix.Diagonal((1, 1, 1-.964*eyelid, 1))
        retract = V((-.031, -.048*s, -.013))*eyelid
        d[lid] = d["head"] @ Matrix.Translation(p+retract) @ flat @ Matrix.Translation(-p)
    for i, key in enumerate(tail_names):
        origin = d[bones[key][2]] @ bones[key][0]
        wave = phase*(2 if name=="run" else 1)
        # The tail waves have a common neutral pose at clip transitions.
        side = tail_wave*(sin(phase-.49*i)+sin(.49*i))
        up = tail_up + tail_flick*(sin(wave+.3-.53*i)-sin(.3-.53*i))
        d[key] = turn(key, Quaternion(Z, side) @ Quaternion(Y, up), origin)
    for key, (points, names, parent) in limbs.items():
        posed = solve_leg(points, d[parent] @ points[0], *paws[key])
        for j, part in enumerate(names):
            q = (points[j+1]-points[j]).rotation_difference(posed[j+1]-posed[j])
            d[part] = turn(part, q, posed[j])
    return d


rig.animation_data_create()
for name in ("idle", "run", "cast", "strike", "recoil", "bind", "defeat", "victory"):
    action = bpy.data.actions.new(name=name)
    action.use_fake_user = True
    rig.animation_data.action = action
    last = {}
    for f in range(1, 26):
        transforms = pose(name, (f-1)/24)
        for key, mat in transforms.items():
            if key == "root":
                continue
            parent = bones[key][2]
            basis = rest[key].inverted() @ transforms[parent].inverted() @ mat @ rest[key]
            p = rig.pose.bones[key]
            p.rotation_mode = "QUATERNION"
            pos, rot, scale = basis.decompose()
            if key in last and last[key].dot(rot) < 0:
                rot.negate()
            last[key] = rot.copy()
            p.location = pos
            p.rotation_quaternion = rot
            p.scale = scale
            for channel in ("location", "rotation_quaternion", "scale"):
                if channel != "scale" or key.startswith("lid."):
                    p.keyframe_insert(data_path=channel, frame=f, group=key)
rig.animation_data.action = bpy.data.actions["idle"]
scene.frame_set(1)
bpy.context.view_layer.update()
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == "VIEW_3D":
            view = area.spaces.active
            view.shading.color_type = "VERTEX"
            view.region_3d.view_rotation = V((-2, 5, -1.2)).to_track_quat('-Z', 'Y')
            view.region_3d.view_location = (-.32, 0, 1.17)
            view.region_3d.view_distance = 5.6
bpy.ops.wm.save_as_mainfile(filepath=str(out/"emberkit.blend"), compress=True)
result = bpy.ops.export_scene.gltf(
    filepath=str(out/"emberkit.glb"), export_format="GLB", export_vertex_color="ACTIVE",
    export_force_sampling=True, export_animation_mode="ACTIONS", export_anim_slide_to_zero=True,
    export_def_bones=False, export_optimize_animation_size=True,
)
assert 'FINISHED' in result
