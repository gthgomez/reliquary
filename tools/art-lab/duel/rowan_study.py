"""Build a Rowan armature study with the command motion and two review cameras.

blender -b -t 4 --factory-startup --python-exit-code 1 -P tools/art-lab/duel/rowan_study.py -- /tmp/rowan-study
"""
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector


def material(name, rgb, grain=.07, roughness=.79, metallic=0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*rgb, 1)
    m.use_nodes = True
    n = m.node_tree.nodes
    p = n.get("Principled BSDF")
    p.inputs["Base Color"].default_value = (*rgb, 1)
    p.inputs["Roughness"].default_value = roughness
    p.inputs["Metallic"].default_value = metallic
    if grain:
        noise = n.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 39
        ramp = n.new("ShaderNodeValToRGB")
        for el, fac in zip(ramp.color_ramp.elements, (.74, 1.1)):
            el.color = (*(min(1, c * fac) for c in rgb), 1)
        bump = n.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = grain
        bump.inputs["Distance"].default_value = .01
        links = m.node_tree.links
        links.new(noise.outputs["Fac"], ramp.inputs[0])
        links.new(ramp.outputs[0], p.inputs["Base Color"])
        links.new(noise.outputs["Fac"], bump.inputs["Height"])
        links.new(bump.outputs[0], p.inputs["Normal"])
    return m


def ball(name, position, radius, mat, bone=None, direction=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, location=position)
    o = bpy.context.object
    o.name = name
    o.scale = radius
    if direction is not None:
        o.rotation_euler = Vector(direction).to_track_quat('Z', 'Y').to_euler()
    finish(o, mat, bone)
    return o


def finish(o, mat, bone=None):
    o.data.materials.append(mat)
    for polygon in o.data.polygons:
        polygon.use_smooth = True
    if bone:
        attached.append((o, bone))


def strand(name, points, widths, mat, bone, flat=1.0, sides=8):
    """Loft cross sections along the stroke with a consistent cross direction."""
    vertices = []
    faces = []
    p = [Vector(v) for v in points]
    for j, (v, radius) in enumerate(zip(p, widths)):
        tangent = (p[min(j + 1, len(p) - 1)] - p[max(j - 1, 0)]).normalized()
        axis = tangent.cross(Vector((0, 1, 0))).normalized()
        if axis.length < .05:
            axis = tangent.cross(Vector((1, 0, 0))).normalized()
        up = tangent.cross(axis)
        for i in range(sides):
            theta = math.tau * i / sides
            vertices.append(v + radius * (axis * math.cos(theta) + flat * up * math.sin(theta)))
    faces.append(tuple(reversed(range(sides))))
    for j in range(len(p) - 1):
        for i in range(sides):
            a = j * sides + i
            b = j * sides + (i + 1) % sides
            faces.append((a, b, b + sides, a + sides))
    faces.append(tuple(range(sides * (len(p) - 1), sides * len(p))))
    return mesh(name, vertices, faces, mat, bone, subdiv=1)


def mesh(name, vertices, faces, mat, bone, subdiv=0):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    finish(obj, mat, bone)
    if subdiv:
        mod = obj.modifiers.new("Rounded surfaces", "SUBSURF")
        mod.levels = subdiv
    return obj


def limb(name, a, b, width, mat, bone, flat=1., extension=0.):
    d = Vector(b) - Vector(a)
    return ball(name, Vector(a) + d * .5, (width, width * flat, d.length * .53 + extension), mat, bone, d)


bpy.ops.wm.read_factory_settings(use_empty=True)
root = Path(sys.argv[sys.argv.index("--") + 1])
root.mkdir(parents=True, exist_ok=True)
skin = material("Peach and ochre complexion", (.61, .315, .19), .03)
blush = material("Ear and cheek", (.46, .21, .125), .03)
iris = material("Amber iris", (.21, .085, .028), 0)
pupil = material("Pupil and lashes", (.024, .012, .006), 0)
white = material("Warm ivory", (.92, .83, .69), 0)
lip = material("Warm sienna", (.21, .071, .043), 0)
hair = [material("Chestnut strand %d" % i, rgb) for i, rgb in enumerate((
    (.105, .047, .023), (.19, .083, .034), (.27, .12, .054), (.36, .17, .084)
))]
cloth = material("Wool, forest green", (.09, .163, .105), .23)
darkcloth = material("Deep pine lining", (.049, .101, .068), .18)
tunic = material("Brown trousers", (.112, .076, .052), .2)
linen = material("Undyed linen", (.66, .549, .386), .13)
leather = material("Saddle leather", (.211, .112, .057), .16)
seam = material("Sewn leather edge", (.361, .218, .106), .09)
gold = material("Muted brass", (.64, .354, .085), .04, .38, .55)
scarf = material("Marigold scarf", (.50, .269, .033), .14)
ground = material("Studio, earthen green", (.083, .114, .083), .14)
glow = bpy.data.materials.new("Amber talisman")
glow.diffuse_color = (1, .6, .24, 1)
glow.use_nodes = True
pr = glow.node_tree.nodes.get("Principled BSDF")
pr.inputs["Base Color"].default_value = (1, .52, .08, 1)
pr.inputs["Emission Color"].default_value = (1, .55, .12, 1)
pr.inputs["Emission Strength"].default_value = 2.8

attached = []
arm = bpy.data.armatures.new("Rowan armature")
rig = bpy.data.objects.new("Rowan", arm)
bpy.context.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
rig.show_in_front = True
bpy.ops.object.mode_set(mode="EDIT")

spec = [
    ("root", (0, 0, .17), (0, 0, 1.04), None),
    ("hips", (0, 0, 1.04), (0, 0, 1.23), "root"),
    ("chest", (0, 0, 1.23), (.07, 0, 1.79), "hips"),
    ("neck", (.07, 0, 1.79), (.08, 0, 1.91), "chest"),
    ("head", (.08, 0, 1.91), (.08, 0, 2.31), "neck"),
    ("cloak", (-.06, .16, 1.79), (-.34, .35, 1.30), "chest"),
]
limbs = {
    "L": ((.245, -.02, 1.73), (.49, -.13, 1.63), (.77, -.29, 1.70), (.9, -.34, 1.75),
          (.165, -.01, 1.08), (.39, -.10, .63), (.49, -.14, .25)),
    "R": ((-.18, .025, 1.71), (.05, -.30, 1.57), (.62, -.37, 1.61), (.76, -.42, 1.68),
          (-.14, .04, 1.08), (-.35, .15, .63), (-.50, .24, .25)),
}
for side, (shoulder, elbow, wrist, hand, hip, knee, ankle) in limbs.items():
    spec.extend([
        (f"upper_arm.{side}", shoulder, elbow, "chest"),
        (f"forearm.{side}", elbow, wrist, f"upper_arm.{side}"),
        (f"hand.{side}", wrist, hand, f"forearm.{side}"),
        (f"thigh.{side}", hip, knee, "hips"),
        (f"shin.{side}", knee, ankle, f"thigh.{side}"),
        (f"foot.{side}", ankle, (ankle[0] + .08, ankle[1] - .16, .11), f"shin.{side}"),
    ])
for name, start, end, parent in spec:
    b = arm.edit_bones.new(name)
    b.head, b.tail = start, end
    if parent:
        b.parent = arm.edit_bones[parent]
bpy.ops.object.mode_set(mode="OBJECT")

ball("Trousers waist", (0, 0, 1.09), (.25, .154, .216), tunic, "hips")
ball("Quilted sleeveless vest", (.035, .016, 1.47), (.267, .172, .339), darkcloth, "chest")
ball("Linen under collar", (.052, -.033, 1.683), (.211, .138, .11), linen, "chest")
ball("Neck", (.08, -.016, 1.834), (.092, .083, .13), skin, "neck")
ball("Rolled scarf", (.056, .006, 1.789), (.218, .165, .083), scarf, "chest")
strand("Scarf fold", [(-.13, -.092, 1.805), (0, -.154, 1.821), (.154, -.116, 1.808)],
       [.025, .046, .031], scarf, "chest")
strand("Satchel strap", [( .244, -.089, 1.743), (.126, -.167, 1.55), (-.026, -.172, 1.386), (-.215, -.113, 1.21)],
       [.026, .033, .032, .025], leather, "chest", .7)
ball("Belt", (0, -.007, 1.198), (.261, .163, .06), leather, "hips")
ball("Buckle", (.078, -.167, 1.193), (.055, .014, .043), gold, "hips")
ball("Buckle inset", (.079, -.18, 1.193), (.034, .006, .023), leather, "hips")
ball("Round satchel", (-.235, -.127, 1.126), (.112, .081, .135), leather, "hips")
ball("Satchel flap", (-.23, -.187, 1.175), (.115, .034, .065), seam, "hips")
ball("Satchel clasp", (-.227, -.217, 1.15), (.022, .011, .02), gold, "hips")

for side, (shoulder, elbow, wrist, hand, hip, knee, ankle) in limbs.items():
    upper, lower, palm, thigh, shin, foot = [f"{role}.{side}" for role in
                                            ("upper_arm", "forearm", "hand", "thigh", "shin", "foot")]
    limb("Gathered sleeve " + side, shoulder, elbow, .107, linen, upper, .94, .03)
    elbow_pos, wrist_pos = Vector(elbow), Vector(wrist)
    limb("Sleeve forearm " + side, elbow, elbow_pos.lerp(wrist_pos, .72), .086, linen, lower, .89)
    limb("Arm cuff " + side, elbow_pos.lerp(wrist_pos, .62), wrist, .062, leather, lower, .96)
    limb("Cuff piping " + side, elbow_pos.lerp(wrist_pos, .82), elbow_pos.lerp(wrist_pos, .96), .065, seam, lower)
    limb("Palm " + side, wrist, hand, .061, skin, palm, .79)
    for f in range(4):
        p = Vector(hand) + Vector((-.012 + f * .009, -.04 + f * .018, -.02))
        strand("Finger %s %s" % (side, f), [p - Vector((.035, 0, .026)), p, p + Vector((.044, -.017, .035))],
               [.022, .019, .009], skin, palm, .87)
    limb("Trouser thigh " + side, hip, knee, .151, tunic, thigh, .88, .025)
    limb("Trouser knee " + side, knee, Vector(knee).lerp(Vector(ankle), .62), .117, tunic, shin, .92, .035)
    limb("Boot top " + side, Vector(knee).lerp(Vector(ankle), .48), ankle, .109, leather, shin)
    for step, width in ((.55, .115), (.73, .108)):
        p = Vector(knee).lerp(Vector(ankle), step)
        ball("Boot strap " + side, p, (width, width, .031), seam, shin)
    foot_at = (ankle[0] + .049, ankle[1] - .101, .127)
    ball("Ankle leather " + side, (ankle[0], ankle[1] - .028, .205), (.109, .099, .095), leather, foot)
    ball("Toe " + side, foot_at, (.121, .191, .108), leather, foot)
    ball("Boot sole " + side, (foot_at[0], foot_at[1], .077), (.126, .196, .032), tunic, foot)

# Tailored drape with the hem extending away from the forward gesture.
points, faces = [], []
for j in range(8):
    t = j / 7
    for i in range(17):
        u = i / 16
        a = -.38 + math.pi * 1.24 * u
        width = .214 + .46*t
        x = .036 + width*math.cos(a) - .43*t
        y = .018 + (.125+.23*t)*math.sin(a) + t*.23
        z = 1.783 - (.505-.17*u)*t + .04*math.sin(u*math.tau*2+t*2.8)*t
        points.append((x, y, z))
for j in range(7):
    for i in range(16):
        a = j*17+i
        faces.append((a, a+17, a+18, a+1))
cape = mesh("Forest cloak drape", points, faces, cloth, "cloak", 1)
solid = cape.modifiers.new("Wool thickness", "SOLIDIFY")
solid.thickness = .023
strand("Hem embroidery", points[-17:], [.013]*17, gold, "cloak", .92)
for edge in (0, 16):
    strand("Golden selvage", [points[j*17+edge] for j in range(8)], [.012]*8, gold, "cloak", .92)
ball("Cloak brooch", (-.116, -.151, 1.738), (.041, .023, .04), gold, "chest")

# Front is -Y. Sculpt separate planes for the brow, cheekbones and lower jaw.
ball("Cranium", (.083, .015, 2.103), (.241, .195, .277), skin, "head")
ball("Rounded jaw", (.086, -.066, 1.992), (.169, .142, .159), skin, "head")
for s in [-1, 1]:
    ball("Cheekbone", (.085+s*.101, -.116, 2.016), (.082, .074, .084), skin, "head")
    ball("Ear", (.083+s*.224, -.005, 2.078), (.064, .051, .091), skin, "head")
    ball("Ear shell", (.083+s*.239, -.043, 2.08), (.038, .017, .056), blush, "head")
    x = .083+s*.099
    ball("Eye whites", (x, -.169, 2.097), (.068, .049, .049), white, "head")
    ball("Amber iris", (x+.019, -.211, 2.098), (.031, .013, .037), iris, "head")
    ball("Pupil", (x+.022, -.222, 2.099), (.014, .006, .023), pupil, "head")
    ball("Catch light", (x+.011, -.227, 2.114), (.008, .005, .008), white, "head")
    strand("Upper eyelid", [(x-.069, -.177, 2.108), (x-.022, -.211, 2.147),
                           (x+.035, -.206, 2.141), (x+.065, -.173, 2.108)], [.008, .012, .012, .004],
           hair[0], "head")
    strand("Angled brow", [(x-.065, -.181, 2.171 + .009*s), (x, -.201, 2.17 + .016*s),
                           (x+.063, -.175, 2.167 - .015*s)], [.019, .018, .007], hair[0], "head")
ball("Nose bridge", (.101, -.175, 2.061), (.040, .044, .064), skin, "head")
ball("Nose tip", (.105, -.22, 2.036), (.040, .036, .028), skin, "head")
strand("Mouth", [(.036, -.179, 1.982), (.080, -.201, 1.972), (.135, -.201, 1.976), (.155, -.178, 1.982)],
       [.003, .010, .011, .004], lip, "head")

ball("Hair silhouette", (.063, .055, 2.238), (.252, .193, .214), hair[0], "head")
# Curved locks blend into the crown and lift away from the rim.
for i in range(11):
    a = i*.48 + .22
    x, y = math.cos(a), math.sin(a)
    strand("Wind-swept crown %02d" % i, [(.11, .013, 2.392), (.068 + .15*x, .048 + .143*y, 2.421),
           (-.018 + .244*x, .082 + .176*y, 2.304 + .069*y),
           (-.138 + .269*x, .103 + .17*y, 2.278 + .081*y)], [.072, .085, .067, .006],
           hair[1+i%3], "head", .63)
for i, (x,z) in enumerate([(-.163,2.128),(-.082,2.174),(-.022,2.234),(.127,2.223),(.248,2.153),(.302,2.17)]):
    strand("Fringe sweep %d" % i, [(.048+i*.028, -.073, 2.39), (.047+i*.038, -.155, 2.32),
           (x+.042, -.176, z+.076), (x, -.143, z)], [.067, .075, .041, .003],
           hair[1+i%3], "head", .62)
for i in range(5):
    strand("Nape %d" % i, [(-.069+i*.063,.107,2.234), (-.127+i*.069,.184,2.184),
           (-.168+i*.083,.143,2.055+i*.007)], [.066,.067,.007], hair[1+i%2], "head", .69)

holder = "hand.L"
talisman = Vector((.944, -.374, 1.826))
for r, thickness, mat in [(.067,.019,gold), (.048,.014,glow)]:
    bpy.ops.mesh.primitive_torus_add(major_segments=36, minor_segments=10, location=talisman,
                                    major_radius=r, minor_radius=thickness, rotation=(math.pi/2,0,0))
    finish(bpy.context.object, mat, holder)
rune = []
for i in range(5):
    theta = math.tau*i/4 + math.pi/4
    rune.append(talisman + Vector((.044*math.cos(theta), -.029, .044*math.sin(theta))))
strand("Talisman glyph", rune, [.007]*5, glow, holder)
strand("Braided talisman cord", [(.919, -.384, 1.749), (.941, -.398, 1.749), (.957, -.387, 1.777)],
       [.008,.008,.006], gold, holder)
for obj, bone_name in attached:
    bpy.context.view_layer.update()
    matrix = obj.matrix_world.copy()
    obj.parent = rig
    obj.parent_type = "BONE"
    obj.parent_bone = bone_name
    obj.matrix_world = matrix

# A planted body with an anticipatory draw, reach, and settle.
keys = {
    "chest": [(1, (.08, -.19, .06)), (8, (.09, -.09, .02)), (19, (0, 0, 0)), (35, (.025, .055, .025))],
    "head": [(1, (.32, .07, .06)), (8, (.26, .51, .11)), (19, (.16, .87, 0)), (35, (.14, .71, .04))],
    "upper_arm.L": [(1, (-.3, .36, -.83)), (8, (-.18,.21,-.46)), (19,(0,0,0)), (35,(-.015,.07,-.12))],
    "forearm.L": [(1, (.43, .18,-.61)), (8,(.24,.12,-.21)), (19,(0,0,0)), (35,(.035,.04,-.10))],
    "forearm.R": [(1, (.36, -.14, -.96)), (8,(.14,-.06,-.42)), (19,(0,0,0)), (35,(.015,.05,-.12))],
    "cloak": [(1,(.22,-.15,.35)), (10,(.10,-.07,.19)), (19, (0,0,0)), (25,(-.06,.05,-.10)), (35,(.04,.02,.07))]
}
for name, frames in keys.items():
    bone = rig.pose.bones[name]
    bone.rotation_mode = "XYZ"
    for f, euler in frames:
        bone.rotation_euler = euler
        bone.keyframe_insert(data_path="rotation_euler", frame=f)
rig.animation_data.action.name = "Rowan • draw, offer, channel, settle"

scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 27
scene.cycles.use_denoising = False
scene.world = bpy.data.worlds.new("Dusk in the woods")
scene.world.color = (.18, .21, .18)
scene.frame_start, scene.frame_end = 1, 35
scene.render.fps = 24
scene.render.image_settings.color_mode = "RGB"
bpy.context.preferences.filepaths.save_version = 0
scene.view_settings.view_transform = "AgX"

def view(name, origin, target, size):
    data = bpy.data.cameras.new(name)
    data.type = "ORTHO"
    data.ortho_scale = size
    cam = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(cam)
    cam.location = origin
    cam.rotation_euler = (Vector(target) - cam.location).to_track_quat('-Z','Y').to_euler()
    return cam


def light(name, origin, target, energy, color, size):
    data = bpy.data.lights.new(name, type="AREA")
    data.energy = energy
    data.shape = "DISK"
    data.size = size
    data.color = color
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.location = origin
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat('-Z','Y').to_euler()


bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, .053))
finish(bpy.context.object, ground)
light("Late afternoon", (4,-4,6), (0,0,1.55), 490, (1,.8,.57), 4.1)
light("Sky", (-4,-1,4), (0,0,1.4), 118, (.55,.72,1), 4)
light("Canopy rim", (-2.5,3,4), (0,0,1.65), 620, (1,.63,.30), 2.8)
three_quarter = view("Command camera", (2.7,-6,2.75), (.1,0,1.27), 3.)
front = view("Face front", (3.8,-4.6,2.16), (.09,-.06,2.1), .96)
scene.camera = three_quarter
scene.frame_set(19)
scene.render.resolution_percentage = 100
scene.render.resolution_x, scene.render.resolution_y = 620, 620
bpy.ops.wm.save_as_mainfile(filepath=str(root/"rowan-study.blend"))
for camera, frame, name in ((three_quarter, 19, "channel"), (three_quarter, 8, "draw"), (front, 19, "face")):
    scene.camera = camera
    scene.frame_set(frame)
    scene.render.filepath = str(root/(name + ".png"))
    bpy.ops.render.render(write_still=True)
