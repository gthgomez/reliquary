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
sys.path.insert(0, str(Path(__file__).resolve().parent))
from actions import CLIPS, variant
from coat_surface import joined_coat, stroke_fields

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
    (-.73, 0, 1.055), (-1.023, .035, .963), (-1.31, .114, .991), (-1.524, .206, 1.137),
    (-1.741, .303, 1.337), (-1.981, .412, 1.445), (-2.224, .53, 1.394), (-2.47, .643, 1.198)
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


def sweep(count, sides, section, paint, rig, caps=True, relief=None):
    rings, centers = [], []
    for i in range(count):
        t = i/(count-1)
        c, u, v = section(t)
        centers.append(c)
        a = []
        for j in range(sides):
            w = tau * j/sides
            p = c + (u*sin(w) + v*cos(w)) * (relief(t, w) if relief else 1)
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


def lock(base, reach, outside, width, thickness, tones, bind):
    """A combed lock with a buried root, lifted spine and tapered end."""
    base, reach, outside = V(base), V(reach), V(outside).normalized()
    side = reach.cross(outside).normalized()
    centers = [base, base + reach*.28, base + reach*.64 + outside*thickness*.58,
               base + reach*.88 + outside*thickness*.87, base + reach + outside*thickness*.57]
    rings = []
    for i, (c, swell) in enumerate(zip(centers, (.60, 1, .78, .36, .027))):
        t = i/(len(centers)-1)
        rings.append([vertex(c+swell*(side*width*sin(a)+outside*thickness*cos(a)),
                             mix(palette(t, *tones), tones[0], .39*(1-cos(a))), bind)
                      for a in (tau*j/10 for j in range(10))])
    skin(rings, centers)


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


def fur_strokes(t, a, drift=1):
    """Pigment laid rearward along the body with softly broken edges."""
    flow = a + drift * (.29*t + .24*sin(pi*t))
    grain = sin(flow*26 + 13*t + .7*sin(flow*7))
    flick = sin(flow*42 - 19*t + .81*sin(flow*4 - 18*t))
    return .055*grain + .028*flick + .055*sin(flow*10 + 9*t)


def fur_relief(t, a):
    end = sin(pi*t) ** .55
    flow = a + .19 * sin(t*pi)
    return 1 + end * (.009*sin(flow*27 + 16*t) + .015*sin(flow*9 + 8*t))


def trunk_color(t, a, p):
    # Muted aubergine saddle over a copper flank, with a warm flank stripe.
    height = cos(a)
    flank = palette(t+.045*sin(5*a), "923d31", "ce6737", "df7840", "c45a2e")
    saddle = palette(t,"362438","513346","4b3045","803c38")
    c = mix(flank, saddle, smooth((height - .15 + .067*sin(a*11+9*t)) / .58))
    c = mix(c, "b77144", smooth((-height-.46)*2.72))
    return c * (1 + fur_strokes(t,a))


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
    front = cos(a)
    collar = palette(t, "8d4330", "b4512a", "e8793c", "ab4d30")
    collar = mix(collar, "773d39", smooth((-front-.26)*1.19)*.85)
    bib = palette(t, "cb752e", "f1be78", "ffe0a8", "cfa375")
    c = mix(collar, bib, smooth((front-.47 + .073*sin(a*16+t*13))*2.6))
    return c * (1 + fur_strokes(t,a,1.2))


coat_faces = set()
coat_start = len(faces)
sweep(43, 48, trunk_section, trunk_color, body_weights, relief=fur_relief)
sweep(29, 42, neck_section, neck_color, neck_weights, relief=fur_relief)
coat_faces.update(range(coat_start, len(faces)))


# Muzzle, eye mask and mandible. The two lips separate when the jaw swings.
head_profile = [
    (.393, .122, 1.818, 1.539), (.482, .245, 1.951, 1.439),
    (.689, .365, 1.982, 1.343), (.817, .380, 2.006, 1.345),
    (.964, .338, 1.965, 1.405), (1.079, .286, 1.896, 1.465),
    (1.163, .217, 1.79, 1.467), (1.256, .159, 1.717, 1.504),
    (1.365, .101, 1.679, 1.533), (1.409, .052, 1.645, 1.568)
]


def snout(t):
    x, r, hi, lo = cat(head_profile, t)
    return V((x, 0, (hi+lo)*.5)), Y*r, Z*((hi-lo)*.5)


def mask(t, a, p):
    v = cos(a)
    dark = palette(v, "58333b", "773e38", "a45135")
    copper = palette(t, "834539", "b65f35", "e97b38", "e99257")
    paint = mix(copper, dark, smooth((v-.29+.30*sin(4*t)-.53*t)*2.5))
    paint = mix(paint, "ffc17e", smooth((.855*t-.829-v*.85)*4))
    paint = mix(paint, "ffdcaf", smooth((t-.37)*3.2)*smooth((.60-v)*1.82))
    return paint * (1 + fur_strokes(t,a,.42)*.54)


face_start = len(faces)
sweep(31, 38, snout, mask, "head")
coat_faces.update(range(face_start, len(faces)))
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
    eye = V((1.062, s*.304, 1.748))
    normal = V((.470, s*.861, .135)).normalized()
    horiz = V((.889, -s*.463, -.123)).normalized()
    vert = V((.06, s*.11, 1)).normalized()
    # Drape the outline over the changing curve of the snout. A flat eye
    # breaks the silhouette from the over-shoulder camera.
    def relief(u, v, depth):
        p = eye + horiz*u + vert*v + normal*.25
        hit, _, _, _ = forehead.ray_cast(p, -normal, .67)
        return (p-normal*.25 if hit is None else hit) + normal*depth

    center = relief(0, 0, .002)
    eye_bone = bone(line("lid", s), center, center+Y*.07, "head")
    pupil_h = (relief(.077,0,0)-relief(-.03,0,0)).normalized()
    pupil_v = (relief(.026,.054,0)-relief(.026,-.054,0)).normalized()
    dims = (pupil_h, normal, pupil_v)
    for r in (0, 1):
        size = 1 if r == 0 else .77
        rings, centers = [], []
        for scale in [1, .64, .24, .008]:
            depth = .004+.007*r+.017*(1-scale**2)
            points = []
            for j in range(20):
                a = tau*j/20
                u = cos(a)
                h = .086*(1-.34*u*u)*sin(a)
                p = relief(size*scale*u*.145, size*scale*h, depth)
                tone = "251521" if not r else palette(.48+.5*sin(a)*scale, "fff0aa", "ebbc52", "c7712c")
                points.append(vertex(p, tone, eye_bone))
            rings.append(points)
            centers.append(center-normal*.135)
        skin(rings, centers)
    pupil = relief(.024, 0, .025)
    oval(pupil, .022, .009, .054, "20101c", eye_bone, 9, 6, dims)
    oval(relief(.046,.024,.033), .018, .006, .017, "fff9da", eye_bone, 7, 4, dims)
    oval(relief(-.036,-.028,.029), .008, .005, .007, "fff4bf", eye_bone, 6, 3, dims)
    stroke([relief(.137,0,.006), relief(.064,.067,.009), relief(-.04,.083,.012),
            relief(-.214,.047,.005)], [.009, .017, .019, .002],
           ["381327", "250e17", "381329", "442043"], eye_bone)
    stroke([relief(-.125,.009,.004), relief(-.01,-.013,.003), relief(.129,0,.003)],
           [.002,.009,.003], ["381528", "241021", "582030"], "head", 4)
    brow_center = relief(-.033, .100, .012)
    brow = bone(line("brow", s), brow_center, brow_center+horiz*.10, "head")
    stroke([relief(.092,.058,.009), relief(.043,.083,.020), relief(-.033,.100,.025),
            relief(-.143,.121,.018), relief(-.204,.121,.007)],
           [.004,.024,.029,.019,.001], ["903c2a","bb5228","ed8945","d9853e","643548"], brow)
    # Split the jaw ruff into low, layered locks combed toward the collar.
    coat_start = len(faces)
    cheek_axis = V((.88, s*.475, -.022))
    oval((.76, s*.242, 1.541), .247, .154, .162,
         lambda t, a, p: mix("a25035", "f4bd82", smooth((.64-t)*2.2))
         * (1 + fur_strokes(t, a, .60) * .73), "head", 24, 14,
         (cheek_axis, V((-cheek_axis.y, cheek_axis.x, 0)), Z))
    for root, reach, width, thickness, tones in (
        ((.774,.317,1.652),(-.41,.132,-.083),.091,.062,("ac5934","d88248","f2af72")),
        ((.805,.331,1.568),(-.393,.143,-.156),.093,.060,("a85737","e2a269","f4c48d")),
        ((.911,.285,1.512),(-.336,.116,-.240),.084,.062,("a76a48","ecac68","f5cd94")),
    ):
        lock((root[0], s*root[1], root[2]), (reach[0], s*reach[1], reach[2]),
             (.11, s*.91, .34), width, thickness, tones, "head")
    coat_faces.update(range(coat_start, len(faces)))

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
    # A narrow light edge separates each ear from the crown.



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
            m = .028*sin(5*a+12*t)+.019*cos(18*t+2*a)
            russet = palette(t, "9d4a37", "ce6c3d", "e3854b", "66343d", "322037")
            russet = mix(russet, "573647", smooth((p.z - 1.1) * 8) * .62)
            coat = mix("432844", russet, smooth((t-.063+m)*7.7))
            foot_tone = palette(.46*cos(a)+.49, "2b1326", "36203c", "472341")
            return mix(coat, foot_tone, smooth((t-.35+m)*3.2))*(1 + fur_strokes(t,a,.62))

        def leg_rig(t, p):
            if t < .233:
                return two(parent, names[0], smooth((t-.015)/.196))
            if t < .647:
                return two(names[0], names[1], smooth((t-.376)/.238))
            if t < .897:
                return two(names[1], names[2], smooth((t-.689)/.19))
            return two(names[2], names[3], smooth((t-.907)/.124)*.805)

        coat_start = len(faces)
        sweep(22, 23, leg_section, leg_color, leg_rig, relief=fur_relief)
        coat_faces.update(range(coat_start, len(faces)))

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
    lateral = V((d.y,-d.x,0)).normalized()
    radial = lateral.cross(d).normalized()
    ry, rz = cat([(.13,.16), (.181,.239), (.227,.291), (.246,.327),
                  (.247,.369), (.192,.285), (.104,.126), (.004,.005)], t)
    return c, lateral*ry*1.12, radial*rz*1.18


def brush_color(t, a, p):
    phase = t+.083*cos(a)+.039*sin(4*a-4*t)+.018*sin(15*a+3*t)
    coal = palette(.5+.5*cos(a), "9d3e35", "68333b", "442944", "552e43")
    fire = palette((phase-.39)/.565, "77403d", "ad532f", "e77637",
                   "ff973d","ffb24a","ffcb63","ffe888")
    color = mix(coal, fire, smooth((phase-.28)*5.5))
    grain = a*23 + 9*t + 1.24*sin(a*6 + 5*t)
    shade = .16*max(0, sin(grain))**2 - .245*max(0, -sin(grain))
    glow = .24 * max(0, cos(2*a + t*3)) * smooth((t-.30)*3.1)
    return mix(color, "ffb750", glow) * (1 + fur_strokes(t,a,2.7) + shade)


def tail_weights(t, p):
    return along(tail_names, (t*7-.474)/6)


def tail_relief(t, a):
    # Interleave raised locks and shallow grooves on the same continuous brush.
    f = a + .54*t + .27*sin(t*pi)
    envelope = sin(pi*t) ** .72
    lock = max(0, sin(5*f + 6*t)) ** 2.2
    groove = max(0, -sin(5*f + 6*t + .31)) ** 2
    flare = .15 + .12*smooth((t-.22)*2.3)
    return 1 + envelope * (flare*lock - .069*groove + .035*sin(9*f + 4*t))


sweep(47, 57, tail_section, brush_color, tail_weights, relief=tail_relief)

# Surface and deform rig. The action baker writes independent local channels.
def finish_coat(p, n, pigment):
    # Deep saddle shadows and warm broken strokes follow the sculpted volumes.
    head = smooth((p.z-1.41)*3.4)
    tail_coat = smooth((-p.x-.83)*2.36)
    across = p.z + abs(p.y)*.83 + p.x*(.17 + .20*head-.34*tail_coat)
    marks, recesses, grain = stroke_fields(p, across)
    strength = smooth((p.z-.12)*2.2) * (1 - smooth((p.x-1.12)*4)*.88)
    hand_paint = 1 + strength*(.33*marks - .38*recesses + .068*grain)
    color = mix(V(pigment[:3])*hand_paint, "f9af66",
                strength*marks*(.135 + max(0,n.z)*.12))
    return (*color, 1), .027*strength*(marks-.42*recesses)


verts, faces, surface, weights = joined_coat(verts, faces, surface, weights,
                                            coat_faces, .034, 9400, finish_coat)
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
assert len(mesh.polygons) <= 25000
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


def pose(action, t):
    name, t, strength = variant(action, t)
    # Each pose starts from authored stance. Distances are in model units.
    hx = hz = sx = sz = twist = 0
    nod = yaw = tilt = stretch = gape = eyelid = brow_raise = brow_draw = 0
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
        # Listen toward the command bank, then refocus on the opponent.
        listen = arc(t, .145, .428, .734)
        refocus = arc(t, .47, .633, .88)
        yaw = .058*breath - .55*listen + .125*refocus
        brow_raise = .036*listen
        brow_draw = .032*refocus
        tilt = .028*(cos(phase-.4)-cos(.4)) + .106*listen
        nod = .035*(sin(phase-.9)+sin(.9)) + .103*listen - .082*refocus
        flick = arc(t, .35, .425, .55)-.44*arc(t, .45, .561, .68)
        ears_back = .061*breath - .166*arc(t, .105, .312, .644)
        eyelid = arc(t, .672, .741, .809)
        tail_wave = .225
        tail_flick = .161
    elif name == "landing":
        # The stage stops its entry at phase .40. Reach down into that
        # contact, fold the shoulders under the weight, then lift the head.
        flight = 1 - smooth(t / .41)
        sink = arc(t, .30, .485, .72)
        rebound = arc(t, .52, .695, .96)
        hz = .55 * flight - .25 * arc(t, .33, .56, .82) + .046 * rebound
        sz = .45 * flight - .34 * sink + .089 * rebound
        hx = -.17 * flight + .086 * sink
        sx = -.24 * flight + .16 * sink
        nod = -.18 * flight - .40 * sink + .22 * rebound
        twist = -.14 * arc(t, .19, .395, .72)
        tilt = .12 * arc(t, .29, .46, .73)
        stretch = -.17 * flight + .20 * sink
        ears_back = .54 * flight + .48 * sink - .16 * rebound
        tail_up = -.37 * flight - .19 * arc(t, .32, .565, .79) + .39 * arc(t, .48, .73, 1)
        tail_wave = .15
        tail_flick = .14
        eyelid = .46 * sink
        brow_draw = .049*sink
        brow_raise = .027*rebound
        for front, side in paws:
            arrival = (.386 if front else .448) + (.048 if side > 0 else 0)
            reach = 1 - smooth(t / arrival)
            paws[(front, side)] = ((.43 if front else -.27) * reach,
                                   (.47 if front else .60) * reach,
                                   -.12 * reach, .32 * reach)
    elif name == "challenge":
        ready = arc(t, .06, .34, .92)
        flare = arc(t, .37, .62, .96)
        hx = -.096 * ready
        sz = -.14 * ready
        nod = -.061 * ready + .19 * flare
        brow_draw = .048*ready
        brow_raise = .022*flare
        yaw = -.14 * ready
        gape = .37 * flare
        flick = arc(t, .12, .22, .43)
        ears_back = -.19 * ready + .25 * flare
        tail_up = .35 * flare
        tail_wave = .15
    elif name == "accept":
        lower = smooth(t / .43)
        breath = sin(tau * t) * lower
        hz = -.16 * lower
        sz = -.24 * lower + .022 * breath
        sx = -.054 * lower
        stretch = .29 * lower
        nod = -.264 * lower
        eyelid = .69 * arc(t, .37, .58, .82)
        brow_raise = .020*lower
        ears_out = .191 * lower
        tail_up = -.14 * lower
    elif name == "reject":
        brace = arc(t, 0, .24, .51)
        twist_off = arc(t, .27, .52, 1)
        hx = -.19 * brace
        sz = -.18 * brace
        yaw = .45 * twist_off
        tilt = -.23 * twist_off
        nod = .18 * twist_off
        gape = .42 * twist_off
        ears_back = .39 * brace
        tail_up = .25 * twist_off
        tail_wave = .18
        paws[(True, -1)] = (.14 * twist_off, .21 * twist_off, 0, .22 * twist_off)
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
        brow_draw = .049*draw+.018*flare
        brow_raise = .036*vent
        ears_back = .04*draw+.5*flare+.19*vent
        tail_up = .296*draw-.087*vent
        tail_wave = .082
        tail_flick = .132
        step = arc(t, .153, .316, .694)
        paws[(True, -1)] = (.143*step, .086*arc(t,.151,.224,.308)
                            +.054*arc(t,.39,.504,.681), -.09*step, -.11*step)
    elif name == "strike":
        # Compress over the rear feet, punch through with the lead paw,
        # then pull the elbow in so the front pair can catch the return.
        load = arc(t, 0, .218, .423)
        leap = arc(t, .278, .488, .659)
        hit = arc(t, .448, .60, .713)
        retreat = arc(t, .626, .77, .905)
        land = arc(t, .793, .918, 1)
        hx = -.223*load+.075*leap+.091*hit-.17*retreat
        hz = -.28*load+.235*leap+.063*retreat-.17*land
        sx = -.267*load+.145*leap+.245*hit-.204*retreat+.063*land
        sz = -.334*load+.207*leap-.176*hit+.102*retreat-.224*land
        stretch = .126*load+.295*leap+.358*hit-.12*retreat
        nod = -.236*load+.073*leap-.233*hit+.211*retreat-.15*land
        twist = .268*load-.16*leap-.244*hit+.12*retreat
        tilt = -.194*hit+.109*retreat
        gape = .70*arc(t, .296, .496, .625)
        eyelid = .25*hit
        brow_draw = .049*load+.028*hit
        ears_back = .31*load+.61*leap+.25*hit+.23*land
        tail_up = .48*load-.18*leap+.32*retreat+.15*land
        tail_wave = .17
        tail_flick = .14
        for front, side in paws:
            if front:
                lead = side > 0
                swat = arc(t, .327 if lead else .355, .583 if lead else .485, .731)
                fold = arc(t, .215, .321, .435)
                catch = arc(t, .66, .791 if lead else .82, .911 if lead else .95)
                paws[(front, side)] = (
                    (.91 if lead else .48)*swat-.14*fold-.128*retreat,
                    (.58 if lead else .42)*swat+.13*fold+.26*catch,
                    -.40*swat+.27*catch, -.22*swat+.46*fold-.24*catch,
                )
            else:
                push = arc(t, .346, .478, .644)
                tuck = arc(t, .521, .725, .891 if side > 0 else .924)
                paws[(front, side)] = (-.27*push+.19*tuck, .24*push+.19*tuck,
                                       .16*push-.20*tuck, .35*push)
    elif name == "recoil":
        impact = arc(t, 0, .105, .42)
        brace = arc(t, .115, .318, .575)
        settle = arc(t, .388, .593, .94)
        hx = -.11*impact-.15*brace-.06*settle
        hz = -.105*impact-.235*brace-.085*settle
        sx = -.313*impact-.155*brace+.057*settle
        sz = .138*impact-.056*brace-.198*settle
        stretch = -.318*impact-.166*brace+.195*settle
        nod = .36*impact+.155*brace-.167*settle
        twist = -.258*impact-.091*brace
        yaw = .375*impact+.097*brace-.12*settle
        tilt = .297*impact+.082*brace
        eyelid = arc(t, 0, .103, .46)
        brow_raise = .053*impact
        brow_draw = .024*brace
        gape = .287*impact
        ears_back = .63*impact+.42*brace+.17*settle
        tail_up = -.40*impact+.24*settle
        tail_wave = .18
        tail_flick = .14
        for side in (-1, 1):
            unload = arc(t, .02, .186 if side > 0 else .25, .53 if side > 0 else .61)
            paws[(True, side)] = (-.207*unload, (.34 if side>0 else .18)*unload,
                                  -.175*unload, .31*unload)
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

    # Supporting clips use the same contact solve, so reducing the stride
    # or gesture never interpolates an already posed foot across the ground.
    hx, hz, sx, sz, twist = (value * strength for value in (hx, hz, sx, sz, twist))
    nod, yaw, tilt, stretch, gape = (value * strength for value in (nod, yaw, tilt, stretch, gape))
    ears_back, ears_out, flick = (value * strength for value in (ears_back, ears_out, flick))
    tail_up, tail_wave, tail_flick = (value * strength for value in (tail_up, tail_wave, tail_flick))
    brow_raise, brow_draw = brow_raise*strength, brow_draw*strength
    paws = {key: tuple(x * strength for x in channels) for key, channels in paws.items()}
    if action in ("observe", "turn", "pant"):
        beat = sin(pi * t) ** 2
        if action == "turn":
            yaw -= .38 * beat
            tilt += .19 * beat
        elif action == "pant":
            gape += beat * (.16 + .12 * cos(phase * 3))
            nod -= .12 * beat
        else:
            yaw -= .14 * beat
            flick += .56 * beat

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
        brow = line("brow", s)
        p = bones[brow][0]
        d[brow] = d["head"] @ turn(brow, Quaternion(Y, .95*brow_draw),
                                    p+V((.17*brow_draw, 0, brow_raise*(1 if s < 0 else .66)-brow_draw)))
    for i, key in enumerate(tail_names):
        origin = d[bones[key][2]] @ bones[key][0]
        wave = phase*(2 if name=="run" else 1)
        # The tail waves have a common neutral pose at clip transitions.
        side = tail_wave*(sin(phase-.49*i)+sin(.49*i))
        up = tail_up + tail_flick*(sin(wave+.3-.53*i)-sin(.3-.53*i))
        if name in ("idle", "cast"):
            # A second wave travels from the brush to the flame tips.
            up += .145*(i/6)**2*(sin(phase*3-.95*i)+sin(.95*i))
        d[key] = turn(key, Quaternion(Z, side) @ Quaternion(Y, up), origin)
    for key, (points, names, parent) in limbs.items():
        posed = solve_leg(points, d[parent] @ points[0], *paws[key])
        for j, part in enumerate(names):
            q = (points[j+1]-points[j]).rotation_difference(posed[j+1]-posed[j])
            d[part] = turn(part, q, posed[j])
    return d


rig.animation_data_create()
for name in CLIPS:
    action = bpy.data.actions.new(name=name)
    action.use_fake_user = True
    rig.animation_data.action = action
    last = {}
    # A planted paw is solved in model space. Sampling the quick landing
    # settle more closely limits drift when Blender interpolates local FK.
    divisions = 4 if name == "landing" else 1
    for sample in range(24*divisions+1):
        f = 1 + sample/divisions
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
    if name == "landing":
        for curve in action.fcurves:
            for key in curve.keyframe_points:
                key.interpolation = "LINEAR"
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
