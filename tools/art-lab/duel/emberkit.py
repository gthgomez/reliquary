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


def wisp(samples):
    """Swept ridged tuft. Poles are tucked roots or tapering ends."""
    centers = [s[0] for s in samples]
    rings = []
    for i, (p, axis, width, height, tone, bind) in enumerate(samples):
        if not width:
            rings.append([vertex(p, tone, bind)])
            continue
        tangent = (centers[min(i+1,len(centers)-1)]-centers[max(0,i-1)]).normalized()
        wide = tangent.cross(axis).normalized()
        if wide.length < .01:
            wide = tangent.orthogonal().normalized()
        normal = wide.cross(tangent).normalized()
        ink = rgb(tone)
        rings.append([
            vertex(p-wide*width-normal*(height*.29), ink*.54, bind),
            vertex(p+normal*height, ink*1.23, bind),
            vertex(p+wide*width-normal*(height*.39), ink*.82, bind)
        ])
    skin(rings, centers, False)


def brush(root, tip, normal, width, height, start, finish, rig, bend=.2):
    """A tapered chunk of coat, ridged in the light and swept along the fur."""
    p, q = V(root), V(tip)
    samples = []
    for f, taper in [(0,0),(.29,1),(.645,.64),(1,0)]:
        center = p.lerp(q,f) + normal*(width*bend*sin(f*pi))
        bind = rig(f,center) if callable(rig) else rig
        samples.append((center, normal, taper*width, taper*height,
                        mix(start, finish, f*f), bind))
    wisp(samples)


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
    rust = palette(.54 + y*.56, "7b3126", "d06e36", "e18746", "a04431")
    back = palette(y, "533340", "794839", "9a5541")
    color = mix(rust, back, smooth((y-.47-.11*sin(t*6))/.38))
    return mix(color, "e39756", smooth((-y-.59)*7)*smooth((p.x+.55)*3)) * (1 + .053*sin(65*t+24*a) + .064*sin(139*t-37*a))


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
    c = palette(t, "793525", "e16d36", "cf5f30", "ae5134", "80473e")
    return mix(c, "ffcb85", smooth((r-.52)*2.6))*(1 + .06*sin(17*a+92*t))


sweep(41, 36, trunk_section, trunk_color, body_weights)
sweep(28, 32, neck_section, neck_color, neck_weights)
for i in range(3):
    for j in range(16):
        a = tau*(j/16+i*.131) + rng.uniform(-.085,.085)
        f = max(0, cos(a))
        back = max(0, -cos(a))
        t = .317 + i*.118 + rng.uniform(-.021, .02)
        c, u, v = neck_section(t)
        n = (v*cos(a)+u*sin(a)).normalized()
        p = c + u*.99*sin(a)+v*.985*cos(a) + n*(.023-i*.006)
        reach = rng.uniform(.135,.224)
        # The back of the collar stands high and sweeps over the withers.
        q = p + n*rng.uniform(.041,.09) - X*(.126*(1-f)+.04*back)
        q.z += reach*(.517*back-.421-f*.53)+.08*back
        stem = mix(neck_color(t,a,p),"ad532e",.23)
        end = mix(stem,"ffb468",.31 + .19 * sin(j * 4.1 + i))
        if f > .72:
            stem, end = tint("c4562e"), tint("ffdc99")
        brush(p, q, n, rng.uniform(.028,.06), .012, stem, end, neck_weights, .24)

# The upper coat streams back from the shoulders. Shorter cream and
# copper undercoat marks sweep down and rearward beneath the rib cage.
for i in range(8):
    for side in (-1,1):
        for j in range(6):
            t = .127 + i*.094 + rng.uniform(-.03,.03)
            c, u, v = trunk_section(t)
            a = side*(.061+.423*j+rng.uniform(-.161,.161))
            n = (u*sin(a)+v*cos(a)).normalized()
            p = c + u*sin(a)+v*cos(a)-n*.047
            if j < 2:
                q = p-X*rng.uniform(.087,.16)+n*rng.uniform(.046,.068)
                q.z += .014-.027*j
                base = mix(trunk_color(t,a,p),"a75d38",.17)
                tip = mix(base,"e09659",rng.uniform(.08,.19))
                if j == 0 and i%3==0:
                    tip = mix(tip,"ffc991",.38)
            else:
                q = p-X*rng.uniform(.089,.153)+n*rng.uniform(.049,.080)
                q.z = max(.648,q.z-rng.uniform(.028,.075))
                base = mix(trunk_color(t,a,p), "963d28",.19)
                tip = mix(base,"fa8c3e",rng.uniform(.15,.38))
                if j >= 5 and .348 < t < .764:
                    base = mix(base,"e79154",.58)
                    tip = mix("ffbf85","ffedd0",rng.random())
            brush(p,q,n,rng.uniform(.043,.071),.007,base,tip,body_weights,.37)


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
    dark = palette(v, "58333b", "773e38", "a45135")
    copper = palette(t, "834539", "b65f35", "e97b38", "e99257")
    paint = mix(copper, dark, smooth((v-.29+.30*sin(4*t)-.53*t)*2.5))
    paint = mix(paint, "ffc17e", smooth((.855*t-.829-v*.85)*4))
    paint = mix(paint, "ffdcaf", smooth((t-.37)*3.2)*smooth((.60-v)*1.82))
    return paint * (1 + .045*sin(31*a+108*t))


face_start = len(faces)
sweep(29, 28, snout, mask, "head")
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
                h = .099*(1-.25*u*u)*sin(a)
                p = relief(size*scale*u*.145, size*scale*h, depth)
                tone = "251521" if not r else palette(.48+.5*sin(a)*scale, "fff0aa", "ebbc52", "c7712c")
                points.append(vertex(p, tone, eye_bone))
            rings.append(points)
            centers.append(center-normal*.135)
        skin(rings, centers)
    pupil = relief(.024, 0, .025)
    oval(pupil, .029, .009, .061, "20101c", eye_bone, 9, 6, dims)
    oval(relief(.046,.027,.033), .023, .006, .022, "fff9da", eye_bone, 7, 4, dims)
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
    for i in range(3):
        for j in range(5):
            a = s*(.701+.36*j + rng.uniform(-.078,.078))
            t = .567-.093*i+rng.uniform(-.021, .021)
            c, u, v = snout(t)
            n = (u*sin(a)+v*cos(a)).normalized()
            p = c+u*sin(a)+v*cos(a)-n*.026
            q = p-X*rng.uniform(.115,.20)+n*rng.uniform(.026,.066)+Z*(.081-.021*j)
            root = mask(t, a, p)
            tip = ["ad6846","c16c46","d97843","e79b62","f5c68a"][j]
            if j >= 4 and i < 2:
                root, tip = "ffcd83", "ffecd3"
            brush(p, q, n, .062, .014, root, tip, "head", .254)

# Neckward locks, seen most often in the player camera. Follow the curve
# around the crown into the copper collar, keeping the middle part visible.
for i in range(3):
    for j in range(12):
        t = .308-.069*i+rng.uniform(-.016, .01)
        a = (j+.44*i)*tau/12
        c, u, v = snout(t)
        n = (u*sin(a) + v*cos(a)).normalized()
        p = c+u*sin(a)+v*cos(a)-n*.018
        q = p-X*rng.uniform(.108,.18)+n*(.038-.009*i)+Z*(.064-.03*i)
        root = mix(mask(t,a,p), "7c423b", .28)
        tip = mix("bc6743" if cos(a) < -.44 else "a75e45",
                  "8c5040", rng.uniform(.13,.626))
        brush(p, q, n, .062, .012, root, tip, "head", .249)

for i in range(3):
    for j in range(-2, 3):
        p = V((.408+.012*abs(j), .075*j, 1.806-.104*i+.018*abs(j)))
        q = p+V((-.124+.018*i, .047*j, -.091+.036*abs(j)))
        brush(p, q, -X, .054, .026, "6a3739",
              "b66a47" if i+j == 1 else "a25944", "head", .17)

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
    for i in range(4):
        for j in range(5):
            t = .132+.14*i+.026*sin(6*j+i)
            u = (j-2)*.348
            t2 = min(.945,t+.25)
            c,w,h = pin(t)
            p = c+wide*(w*u)-face*(h*(1.01-.61*u*u))
            c,w,h = pin(t2)
            q = c+wide*(w*u)-face*(h*(1.11-.53*u*u)+.014)
            brush(p,q,-face,.034-.004*i,.011,"301433",
                  "ed7839" if abs(j-2)==2 else "8a4059",
                  lambda f,pos: two(base_bone,tip_bone,smooth((t+(t2-t)*f-.324)*2.64)))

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
        for k in range(10):
            for j in range(8 if k < 7 else 5):
                t = .046 + .087*k + rng.uniform(-.043,.043)
                a = s*(.29+.407*j+rng.uniform(-.19,.19))
                c, u, v = leg_section(t)
                n = (u*sin(a)+v*cos(a)).normalized()
                p = c+u*sin(a)+v*cos(a)-n*.018
                end = min(.945,t+rng.uniform(.086,.159))
                sweep_angle = a+s*rng.uniform(-.193,.451)
                c2, u2, v2 = leg_section(end)
                n2 = (u2*sin(sweep_angle)+v2*cos(sweep_angle)).normalized()
                q = c2+u2*sin(sweep_angle)+v2*cos(sweep_angle)
                q += n2*rng.uniform(.018,.046)
                q -= X*(.056 if k<5 else .013)
                c0 = leg_color(t,a,p)
                c1 = leg_color(end,sweep_angle,q)
                if k < 6:
                    c1 = mix(c1,"ff9645",rng.uniform(.07,.48))
                    if k == 0 or (k == 1 and j>3):
                        c0,c1 = tint("311934"),mix("432144","956283",rng.uniform(.03,.458))
                    if not is_front and 3 <= k <= 5 and j>=6:
                        c1 = mix(c1,"ffdb9f",rng.uniform(.32,.833))
                else:
                    c1 = mix(c1,"be7a8a",rng.uniform(.024,.319))
                w = rng.uniform(.037,.064) if k<5 else rng.uniform(.019,.031)
                brush(p,q,n,w,w*.43,c0,c1,
                      lambda f, pos: leg_rig(t+f*(end-t),pos),.27)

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
    return c, lateral*ry, radial*rz


def brush_color(t, a, p):
    phase = t+.108*cos(a)+.04*sin(5*a-4*t)+.027*sin(14*a+3*t)
    coal = palette(.5+.5*cos(a), "c65b2d", "9d4c36", "62353b", "855043")
    fire = palette((phase-.39)/.565, "77403d", "ad532f", "e77637",
                   "ff973d","ffb24a","ffcb63","ffe888")
    return mix(coal, fire, smooth((phase-.32)*6))


def tail_weights(t, p):
    return along(tail_names, (t*7-.474)/6)


sweep(22, 20, tail_section,
      lambda t, a, p: brush_color(t, a, p)*rng.uniform(.73,1.08), tail_weights)

# From the dark ventral feathers into the fire. The outer rows have
# progressively longer streamers with a crest, a dip and a hooked tip.
for layer, count in enumerate((11,13,14,15,15,13,12)):
    for j in range(count):
        t = .025 + .10*layer + rng.uniform(-.032,.035)
        a = (j+layer*.386)*tau/count+rng.uniform(-.07,.07)
        length = rng.uniform(.184, .317) + layer*.012
        curl = rng.uniform(-.12,.13)
        r = rng.uniform(.014,.043)+.007*layer
        turn = rng.uniform(.074,.356)
        warm = rng.uniform(-.091,.052)
        drift = rng.uniform(.02,.207)
        width = rng.uniform(.043,.082)
        samples = []
        for u, taper in [(0,0),(.238,.85),(.422,1),(.641,.726),(.848,.347),(1,0)]:
            q = t + length*u
            f = min(.997,q)
            alpha = a + turn*u + curl*sin(tau*u)
            c, h, v = tail_section(f)
            n = (h.normalized()*sin(alpha)+v.normalized()*cos(alpha)).normalized()
            p = c + h*sin(alpha) + v*cos(alpha)
            p += n*(-.036+(r+.036)*smooth(u*1.52)+.021*sin(tau*u))
            p += V((-1,.42,-.31))*(drift*u*u+max(q-.99,0)*1.38)
            color = brush_color(f+warm, alpha, p)
            if f < .46:
                color = mix(color, "ca8e64", .12*u)
            elif j%4 == 0:
                color = mix(color, "ffbc36", .23*u)
            samples.append((p,n,taper*width,.017*taper,color,tail_weights(f,p)))
        wisp(samples)

# Finer, brighter ribbons stream past the main volume. They split the
# silhouette and keep the plume readable both in profile and from the rear.
for j in range(20):
    a = tau*(j+.35)/20
    crest = cos(a)
    t = rng.uniform(.385,.622)
    length = rng.uniform(.256,.416)
    turn = rng.uniform(-.29,.34)
    peak = rng.uniform(.035,.097) + .025*crest
    drift = rng.uniform(.078,.232)
    breadth = rng.uniform(.019,.056)
    tip = ["ff9d54","ffd16c","fff0a7","f28743","ffb654","ffde83"][j%6]
    samples = []
    for u, taper in [(0,0),(.147,.715),(.291,1),(.454,.901),(.651,.63),(.822,.431),(.946,.188),(1,0)]:
        f = min(.997, t+length*u)
        alpha = a + turn*sin(pi*u)+.14*u
        c,h,v = tail_section(f)
        n = (h.normalized()*sin(alpha)+v.normalized()*cos(alpha)).normalized()
        p = c+h*sin(alpha)+v*cos(alpha)
        p += n*(-.02+(peak+.02)*smooth(u*1.51)+.041*sin(tau*u))
        p += V((-1,.42,-.18))*drift*u*u
        p.z += .043*sin(pi*u)*sin(a*4.6)
        tone = mix(brush_color(f,alpha,p),tip,smooth(u*1.45))
        samples.append((p,n,breadth*taper,.011*taper,tone,tail_weights(f,p)))
    wisp(samples)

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
        # Listen toward the command bank, then refocus on the opponent.
        listen = arc(t, .145, .428, .734)
        yaw = .058*breath - .51*listen
        tilt = .028*(cos(phase-.4)-cos(.4)) + .106*listen
        nod = .035*(sin(phase-.9)+sin(.9)) + .103*listen
        flick = arc(t, .35, .425, .55)-.44*arc(t, .45, .561, .68)
        ears_back = .061*breath - .166*arc(t, .105, .312, .644)
        eyelid = arc(t, .672, .741, .809)
        tail_wave = .225
        tail_flick = .161
    elif name == "landing":
        # Leading forepaw reaches for the surface. The other three follow
        # with short delays. Settle over the planted feet before lifting the tail.
        flight = 1 - smooth(t / .38)
        sink = arc(t, .13, .37, .68)
        rebound = arc(t, .43, .61, .87)
        hz = .61 * flight - .22 * sink + .04 * rebound
        sz = .46 * flight - .31 * sink + .073 * rebound
        hx = -.12 * flight + .092 * sink
        sx = -.23 * flight + .14 * sink
        nod = -.19 * flight - .27 * sink + .13 * rebound
        stretch = -.18 * flight + .21 * sink
        ears_back = .53 * flight + .37 * sink
        tail_up = -.27 * flight + .27 * arc(t, .31, .71, 1)
        tail_wave = .104
        eyelid = .32 * sink
        for front, side in paws:
            arrival = (.24 if front else .43) + (.078 if side > 0 else 0)
            reach = 1 - smooth(t / arrival)
            paws[(front, side)] = ((.35 if front else -.23) * reach,
                                   (.45 if front else .58) * reach,
                                   -.13 * reach, .37 * reach)
    elif name == "challenge":
        ready = arc(t, .06, .34, .92)
        flare = arc(t, .37, .62, .96)
        hx = -.096 * ready
        sz = -.14 * ready
        nod = -.061 * ready + .19 * flare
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

    # Supporting clips use the same contact solve, so reducing the stride
    # or gesture never interpolates an already posed foot across the ground.
    hx, hz, sx, sz, twist = (value * strength for value in (hx, hz, sx, sz, twist))
    nod, yaw, tilt, stretch, gape = (value * strength for value in (nod, yaw, tilt, stretch, gape))
    ears_back, ears_out, flick = (value * strength for value in (ears_back, ears_out, flick))
    tail_up, tail_wave, tail_flick = (value * strength for value in (tail_up, tail_wave, tail_flick))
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
