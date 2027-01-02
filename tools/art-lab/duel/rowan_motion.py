"""Build the painted Rowan rig and bake its body and detail tracks.

From the Reliquary repository:
    blender -b -t 2 --factory-startup --python-exit-code 1 \
      -P tools/art-lab/duel/rowan_motion.py -- /tmp/rowan-motion.blend src/game/render/rowan-motion.generated.ts

Points use X right, Y down in 512-pixel cels. The armature and its paint camera
stand in Blender X/Z. A performance can have alternate angle cels.
"""
from pathlib import Path
import json
import math
import sys
import bpy

NAMES = (
    "pelvis", "chest", "neck", "face", "crown", "near_elbow", "near_wrist",
    "far_elbow", "far_wrist", "cape_fold", "cape_hem", "rear_knee", "rear_sole",
    "front_knee", "front_sole", "talisman", "hair_tips", "near_sleeve",
    "scarf_collar", "near_glove",
)
PARENTS = (None, 0, 1, 2, 3, 1, 5, 1, 7, 2, 9, 0, None, 0, None, 8, 4, 5, 2, 6)
# Positive depth faces the camera. A three-quarter stance puts the painted
# shoulder nearest the viewer in front of the rib cage and the cloak behind it.
DEPTH = (0, 7, 13, 18, 13, 30, 37, -16, -7, -22, -43, -19, -22, 20, 22, -7,
         4, 31, 21, 38)
# Depth sculpted per silhouette. Keep the face and crown on the same plane
# while letting the active forearm clear the chest and catch the cast light.
GESTURE = {
    "c": ((0, 0, 0), (-7, -3, -2), (-10, 19, -14), (10, -2, -6),
          (12, 25, -5), (12, 26, -4)),
    "p": ((2, 4, 0), (3, 10, -7), (18, 32, -11), (8, 20, -25),
          (36, 56, -23), (17, 36, -4)),
    "r": ((-9, 1, -7), (18, -17, 16)),
}

# Painted poses annotated at the sole, eye, neck, elbow, cuffs, cloth folds,
# knees and wrists. A common sole register grounds every transition.
PACT = (
    ((249, 485), [(240,300),(234,210),(242,156),(276,122),(255,61),(190,215),(218,257),(304,227),(267,278),(157,237),(173,348),(210,372),(207,485),(271,371),(291,483),(224,265)]),
    ((245, 485), [(239,301),(222,212),(235,152),(264,111),(245,59),(201,232),(287,247),(292,147),(331,129),(149,236),(161,341),(203,364),(186,485),(265,368),(299,483),(338,192)]),
    ((245, 485), [(251,310),(246,220),(244,164),(268,114),(253,61),(198,232),(248,266),(310,232),(284,267),(156,245),(154,343),(176,367),(140,484),(331,370),(368,483),(265,264)]),
    ((237, 482), [(223,296),(211,230),(252,192),(306,154),(270,108),(161,211),(137,274),(229,263),(149,287),(116,167),(80,237),(155,363),(108,483),(310,345),(267,481),(140,272)]),
    ((237, 482), [(231,308),(252,227),(256,176),(288,150),(250,108),(309,207),(405,199),(346,184),(429,178),(139,231),(58,246),(147,382),(68,482),(353,348),(400,480),(429,183)]),
    ((252, 484), [(238,295),(230,220),(252,158),(273,121),(247,65),(200,247),(261,184),(306,226),(275,202),(164,242),(154,347),(213,374),(214,484),(268,374),(285,483),(276,231)]),
)
COMMAND = (
    ((247, 488), [(250,277),(233,206),(242,145),(278,108),(253,59),(222,248),(239,307),(307,237),(310,291),(176,236),(183,294),(223,378),(226,488),(281,372),(298,486),(310,291)]),
    ((239, 485), [(239,279),(229,208),(233,145),(272,110),(243,59),(183,240),(204,305),(306,201),(316,137),(151,235),(155,300),(202,378),(191,485),(271,373),(294,483),(316,137)]),
    ((222, 485), [(226,286),(227,211),(248,156),(294,114),(258,77),(178,247),(187,291),(327,172),(418,147),(110,216),(96,291),(146,376),(115,485),(324,348),(322,482),(418,147)]),
    ((241, 475), [(235,302),(224,224),(256,169),(312,131),(288,84),(198,271),(231,337),(292,264),(359,336),(153,258),(133,308),(201,395),(170,475),(285,361),(280,473),(359,336)]),
    ((205, 468), [(205,331),(204,246),(226,199),(263,156),(247,101),(182,325),(215,383),(292,252),(396,247),(137,288),(121,344),(195,417),(126,472),(272,341),(285,473),(396,247)]),
    ((205, 472), [(205,343),(200,276),(236,227),(274,184),(252,130),(214,325),(239,415),(302,303),(376,354),(126,301),(113,346),(180,416),(120,470),(260,368),(271,470),(376,354)]),
)
DETAILS = {
    # The trailing locks, soft sleeve, scarf and free fingers have their own
    # anchors. These follow body motion with a later settle on fast beats.
    "c": (((197,86),(219,209),(252,149),(235,306)),
          ((181,86),(198,208),(243,150),(200,308)),
          ((224,112),(188,213),(266,161),(193,295)),
          ((232,112),(205,237),(270,172),(236,341)),
          ((168,126),(191,290),(233,206),(212,390)),
          ((183,164),(208,304),(241,229),(236,418))),
    "p": (((200,89),(194,206),(252,159),(224,265)),
          ((188,88),(203,208),(256,152),(300,246)),
          ((200,92),(210,213),(258,158),(250,269)),
          ((219,137),(183,233),(250,192),(142,279)),
          ((202,128),(282,210),(249,178),(431,187)),
          ((202,90),(222,229),(258,163),(259,178))),
    "r": (((202,83),(202,224),(247,155),(214,307)),
          ((198,81),(293,243),(242,146),(314,308))),
}
# Front three-quarter studies the arena. Rear three-quarter takes the new
# companion's eye line before the squat. Both reuse the standing floor mark.
TURN = (
    ((247, 486), [(254,289),(247,210),(251,146),(279,111),(257,57),(200,235),(204,273),(314,214),(310,245),(167,221),(153,272),(210,373),(196,484),(289,369),(298,484),(302,263)]),
    ((247, 485), [(246,291),(242,205),(251,144),(291,108),(250,61),(303,247),(310,282),(173,223),(173,243),(196,219),(232,286),(211,372),(188,483),(286,369),(298,483),(172,239)]),
)
# The atlas indexing stays stable regardless of clip order.
CELS = {"c": COMMAND, "p": PACT, "r": TURN}
CLIPS = {
    "signal": [("c",0,1), ("p",0,5), ("p",1,10), ("p",2,15), ("p",3,20), ("p",4,27), ("p",4,31)],
    "pact": [("c",0,1), ("p",0,5), ("p",1,8), ("p",2,15), ("p",3,22), ("p",4,29), ("p",4,38), ("p",5,45)],
    "command": [("c",0,1), ("c",1,8), ("c",2,16), ("c",2,28), ("c",0,42)],
    "greet": [("c",0,1), ("c",3,9), ("c",4,22), ("c",5,42)],
    "idle": [("c",0,1), ("c",0,19), ("c",0,37)],
}
ANGLES = {
    "signal": [("r",0,1), ("r",0,4), ("p",0,7), *CLIPS["signal"][2:]],
    "greet": [("r",1,1), ("r",1,6), ("c",3,12), *CLIPS["greet"][2:]],
}
TURN_HEADINGS = {
    "signal": {1: -.24, 4: -.23, 7: -.12, 10: 0, 17: -.08, 20: -.12, 25: .12, 29: .05, 31: 0},
    "greet": {1: .28, 6: .25, 12: .06, 16: -.08, 22: -.13, 27: -.06, 34: -.03, 42: 0},
}
DETAIL_BEATS = {
    "signal": {4: {16: (-10, 4, -4), 18: (-2, 3, 4)},
               17: {17: (-8, 7, 6), 19: (-5, 4, 9)},
               25: {16: (-15, 6, -7), 18: (-7, 2, 1)},
               29: {16: (11, -7, 5), 17: (-6, 5, 6), 19: (-4, 4, 6)}},
    "pact": {24: {16: (-11, 9, -6), 17: (-8, 9, 5)},
             33: {16: (12, -6, 8), 17: (-4, 7, 7), 18: (-5, 3, 4)}},
    "command": {13: {16: (-11, 5, -5), 17: (-7, 6, 7)},
                20: {16: (10, -5, 6), 19: (-4, 5, 8)}},
    "greet": {6: {16: (-12, 3, -6), 18: (-5, 4, 5), 19: (-5, 3, 6)},
              16: {16: (12, -7, 6), 17: (-7, 8, 8), 19: (-9, 4, 11)},
              27: {16: (-8, 3, -6), 17: (4, 5, 7), 18: (3, 7, 5)}},
    "idle": {19: {16: (-4, 4, -3), 17: (-2, -2, 2), 18: (1, -3, 3)}},
}

# Add performance breakdowns between the painted masters. The numbers are
# offsets in display pixels. Soles have independent world-space keys while
# the cape drags from the shoulder and settles on its own delayed beats.
# Each entry pairs an animation frame with (joint: dx, dy, depth).
BREAKDOWNS = {
    "signal": {
        7: {1: (-6, 1, -12), 3: (-4, 2, -5), 4: (-4, 2, -5), 10: (4, 4, 11)},
        17: {0: (-10, 3, -9), 1: (-12, 4, -12), 6: (-11, 4, 8), 15: (-11, 4, 8)},
        25: {1: (9, -6, 11), 6: (12, -7, 15), 8: (12, -7, 15), 10: (14, 4, 21), 14: (0, -28, 0), 15: (12, -7, 15)},
        29: {1: (3, -2, 4), 10: (-26, -13, -19), 9: (-7, -4, -7)},
    },
    "pact": {
        11: {1: (-8, 2, -8), 6: (-5, 8, 8), 8: (-5, 8, 8), 15: (-5, 8, 8), 10: (8, 6, 13)},
        24: {0: (-8, 4, -12), 1: (-9, -3, -9), 9: (5, 2, 9), 10: (15, 9, 19), 14: (0, -22, 0)},
        27: {1: (8, -3, 10), 6: (13, -7, 13), 8: (13, -7, 13), 10: (11, 4, 16), 14: (0, -19, 0), 15: (13, -7, 13)},
        33: {1: (2, -2, 4), 9: (-8, -5, -9), 10: (-29, -14, -25)},
        37: {9: (3, 3, 5), 10: (14, 12, 16)},
        41: {1: (-5, 4, -10), 10: (-14, -5, -13)},
    },
    "command": {
        5: {1: (-7, 3, -7), 3: (-4, 0, -4), 4: (-4, 0, -4), 10: (5, 4, 9)},
        13: {1: (5, -3, 5), 8: (8, -7, 13), 10: (18, 9, 18), 14: (0, -21, 0), 15: (8, -7, 13)},
        20: {1: (5, 0, 7), 8: (5, -5, 11), 9: (-7, -4, -7), 10: (-30, -10, -23), 15: (5, -5, 11)},
        26: {9: (2, 2, 3), 10: (12, 7, 13)},
        34: {1: (-7, 1, -4), 10: (-15, 2, -14), 14: (0, -19, 0)},
    },
    "greet": {
        6: {0: (-6, 6, -6), 1: (-8, 8, -10), 10: (4, -6, -9)},
        16: {0: (6, 4, 1), 6: (-4, 5, 7), 8: (8, -3, 16), 10: (-11, -9, -12), 14: (0, -13, 0), 15: (8, -3, 16)},
        27: {1: (2, 3, 4), 8: (6, -3, 11), 10: (10, 7, 14), 15: (6, -3, 11)},
        34: {1: (3, 3, 8), 3: (2, 2, 5), 4: (2, 2, 5), 8: (6, -3, 8), 15: (6, -3, 8)},
    },
    "idle": {},
}

def register(sheet, cel):
    (x, y), points = CELS[sheet][cel]
    chest, hand, cloth = GESTURE[sheet][cel]
    additional = (0, chest, chest*.45, chest*.45, chest*.45,
                  hand*.46, hand*.76, hand*.38, hand, cloth*.4, cloth,
                  0, 0, 0, 0, hand, chest*.37, hand*.48, chest*.35, hand*.8)
    return [(px - x, py - y, DEPTH[j] + additional[j])
            for j, (px, py) in enumerate((*points, *DETAILS[sheet][cel]))]


def key_pose(clip, key):
    sheet, cel, frame = key
    targets = register(sheet, cel)
    if clip in {"signal", "pact"} and sheet == "p" and cel in (3, 4):
        # Rowan pushes from his rear sole as the forward foot finds new ground.
        # Carry the old heel X into the lunge and preserve the painted ankle.
        x, _, d = targets[12]
        planted = register("p", 3)[12][0]
        targets[12] = (planted, 0, d)
        rx, ry, rd = targets[11]
        targets[11] = (rx + (planted - x)*.52, ry, rd)
    if clip == "greet" and sheet == "c" and cel == 5:
        # Front boot supports the kneel as Rowan leans in from the waist.
        x, y, d = register("c", 4)[14]
        targets[14] = (x, y, d)
    if clip == "idle" and frame == 19:
        for j, offset in {1: (0,-4,2), 2: (1,-4,3), 3: (2,-4,3), 4: (2,-4,3),
                          9: (-4,1,-4), 10: (-13,-3,-11)}.items():
            targets[j] = tuple(x+y for x,y in zip(targets[j],offset))
    if sheet == "r" or (clip == "signal" and frame == 7) or (clip == "greet" and frame == 12):
        # Weight remains on the sole nearest camera through the initial
        # turn. The two painted variants can have a different foot span.
        targets[14] = register("c", 0)[14]
    for j, offset in DETAIL_BEATS[clip].get(frame, {}).items():
        targets[j] = tuple(a + b for a, b in zip(targets[j], offset))
    return targets


def performance_poses(clip, keys):
    anchors = [(frame, key_pose(clip, key)) for key in keys for frame in [key[2]]]
    poses = dict(anchors)
    for frame in sorted(BREAKDOWNS[clip].keys() | DETAIL_BEATS[clip].keys()):
        if frame in poses:
            continue
        offsets = BREAKDOWNS[clip].get(frame, {}) | DETAIL_BEATS[clip].get(frame, {})
        (start, left), (end, right) = next(
            (a, b) for a,b in zip(anchors, anchors[1:]) if a[0] < frame < b[0])
        phase = (frame - start) / (end - start)
        phase = phase*phase*(3 - 2*phase)
        poses[frame] = [
            tuple(a + (b - a)*phase + delta for a,b,delta in zip(
                before, after, offsets.get(j, (0,0,0))))
            for j,(before,after) in enumerate(zip(left, right))
        ]
    return sorted(poses.items())


out, export = map(Path, sys.argv[sys.argv.index("--") + 1:])
rest_points = register("c",0)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30
bpy.context.preferences.filepaths.save_version = 0
data = bpy.data.armatures.new("Painted Rowan • joint landmarks")
rig = bpy.data.objects.new("Painted Rowan", data)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
rig.show_in_front = True
bpy.ops.object.mode_set(mode="EDIT")
for j, name in enumerate(NAMES):
    bone = data.edit_bones.new(name)
    x, y, d = rest_points[j]
    bone.head = (x/100, -d/100, -y/100)
    bone.tail = (x/100, -d/100, -y/100 + .16)
    if PARENTS[j] is not None:
        bone.parent = data.edit_bones[NAMES[PARENTS[j]]]
        bone.use_connect = False
bpy.ops.object.mode_set(mode="OBJECT")
rig.animation_data_create()
camera = bpy.data.objects.new("Paint plane camera", bpy.data.cameras.new("Paint plane camera"))
scene.collection.objects.link(camera)
camera.data.type = "ORTHO"
camera.data.ortho_scale = 5.12
camera.location = (0, -10, 2.56)
camera.rotation_euler = (1.5707963267948966, 0, 0)
scene.camera = camera

def world_px(pose):
    return [[round(b.head.x * 100, 2), round(-b.head.z * 100, 2), round(-b.head.y * 100, 2)] for b in pose]

bakes = {}
angle_bakes = {}
for name, keys, angle in [(name, keys, False) for name, keys in CLIPS.items()] + [
        (name, keys, True) for name, keys in ANGLES.items()]:
    action = bpy.data.actions.new(name.capitalize() + (" • three-quarter turns" if angle else ""))
    action.use_fake_user = True
    rig.animation_data.action = action
    heading_keys = TURN_HEADINGS[name] if angle else {1: 0}
    for frame, heading in heading_keys.items():
        rig.rotation_euler.z = heading
        rig.keyframe_insert(data_path="rotation_euler", index=2, frame=frame)
    for frame, targets in performance_poses(name, keys):
        for j, name_bone in enumerate(NAMES):
            bone = rig.pose.bones[name_bone]
            parent = PARENTS[j]
            x,y,d=(value-rest for value,rest in zip(targets[j],rest_points[j]))
            if parent is not None:
                x -= targets[parent][0] - rest_points[parent][0]
                y -= targets[parent][1] - rest_points[parent][1]
                d -= targets[parent][2] - rest_points[parent][2]
            # Each canonical bone points up. Local +Y maps to world +Z,
            # and local +Z points toward the camera.
            bone.location = (x / 100, -y / 100, d / 100)
            bone.keyframe_insert(data_path="location", frame=frame)
    poses, headings = [], []
    for frame in range(1, keys[-1][2] + 1):
        scene.frame_set(frame)
        pose = [rig.pose.bones[n] for n in NAMES]
        observed = world_px(pose)
        if (key := next((k for k in keys if k[2] == frame), None)):
            wanted = key_pose(name, key)
            assert max(abs(a-b) for j in (12, 14) for a, b in zip(observed[j],wanted[j])) < .02, (name,frame,observed)
        poses.append([v for point in observed for v in point])
        headings.append(round(rig.rotation_euler.z, 4))
    if angle:
        angle_bakes[name] = dict(keys=keys, poses=poses, headings=headings)
    else:
        bakes[name] = dict(keys=keys, poses=poses)

# Rebuild the texture-bearing skin as a regular 3D relief in Blender.
# The game uses the same support weights and per-pose depth fields, then
# changes to an adjacent painted cel for surfaces revealed by the act.
oxide = bpy.data.materials.new("Painted Rowan • original colors")
oxide.use_nodes = True
oxide.surface_render_method = "DITHERED"
nodes = oxide.node_tree.nodes
shader = nodes.get("Principled BSDF")
image = nodes.new("ShaderNodeTexImage")
image.image = bpy.data.images.load(str(Path("public/game/cinema/rowan_commands.webp").resolve()))
image.image.pack()
links = oxide.node_tree.links
links.new(image.outputs["Color"], shader.inputs["Base Color"])
links.new(image.outputs["Color"], shader.inputs["Emission Color"])
shader.inputs["Emission Strength"].default_value = .75
links.new(image.outputs["Alpha"], shader.inputs["Alpha"])
vertices, faces, supports = [], [], []
def smooth(low, high, value):
    t = max(0, min(1, (value - low) / (high - low)))
    return t*t*(3 - 2*t)


def replace_weights(weights, amount, supports):
    weights = [weight*(1 - amount) for weight in weights]
    for joint, weight in supports:
        weights[joint] += amount*weight
    return weights


def skin_weights(x, y):
    root, hem = rest_points[9:11]
    neck = rest_points[2]
    head_x = .56*rest_points[3][0] + .44*rest_points[4][0]
    weights = [0 if j in (9, 10, 15, 16, 17, 18, 19) else 1 / ((1380 if j == 1 else 760)
               + (x - bx)**2 + (y - by)**2)**2 for j,(bx,by,_) in enumerate(rest_points)]
    total = sum(weights)
    weights = [weight / total for weight in weights]
    cloth = (smooth(-18, 23, root[0] + 12 - x) * smooth(-34, 28, y - neck[1])
             * (1 - smooth(18, 76, y - max(root[1], hem[1]))))
    fold = smooth(root[1] - 35, hem[1] + 25, y)
    weights = replace_weights(weights, cloth, [(9, 1 - fold), (10, fold)])
    head = smooth(-20, 14, neck[1] - y) * (1 - smooth(83, 117, abs(x - head_x)))
    weights = replace_weights(weights, head, [(3, .56), (4, .44)])
    for j, inner, outer, xscale in ((18, 13, 42, .72), (16, 15, 56, .82),
                                  (17, 11, 34, 1), (19, 13, 36, 1), (15, 23, 68, 1)):
        bx, by, _ = rest_points[j]
        strength = 1 - smooth(inner, outer, math.hypot((x - bx)*xscale, y - by))
        if j == 16:
            strength *= smooth(22, 52, neck[1] - y)
        weights = replace_weights(weights, strength, [(j, 1)])
    for j in (12, 14):
        bx, by, _ = rest_points[j]
        toe = (1 - smooth(27, 53, abs(x - bx))) * smooth(by - 55, by - 26, y)
        weights = replace_weights(weights, toe, [(j, 1)])
    return weights


nx = 32
for row in range(nx + 1):
    for col in range(nx + 1):
        x, y = col * 512 / nx - 247, row * 512 / nx - 488
        weights = skin_weights(x, y)
        z = sum(weight*point[2] for weight,point in zip(weights,rest_points))
        vertices.append((x/100,-z/100,-y/100))
        supports.append(weights)
        if row < nx and col < nx:
            i = row*(nx+1)+col
            faces.append((i,i+nx+1,i+nx+2,i+1))
parts = {"Body": [], "Hair": [], "Sleeve": [], "Collar": [], "Free glove": [],
         "Talisman and grip": [], "Cloak": []}
part_joints = ((16, "Hair"), (17, "Sleeve"), (18, "Collar"), (19, "Free glove"),
               (15, "Talisman and grip"))
for face in faces:
    mid = [sum(supports[i][j] for i in face)/4 for j in range(len(NAMES))]
    joint, part = max(part_joints, key=lambda pair: mid[pair[0]])
    if mid[9] + mid[10] > .44:
        part = "Cloak"
    elif mid[joint] < .43:
        part = "Body"
    parts[part].append(face)

for name, polygons in parts.items():
    originals = sorted({i for face in polygons for i in face})
    indices = {i: j for j, i in enumerate(originals)}
    mesh = bpy.data.meshes.new("Painted Rowan • " + name)
    mesh.from_pydata([vertices[i] for i in originals], [],
                     [[indices[i] for i in face] for face in polygons])
    skin = bpy.data.objects.new("Painted Rowan • " + name, mesh)
    scene.collection.objects.link(skin)
    skin.parent = rig
    skin.data.materials.append(oxide)
    uv = mesh.uv_layers.new()
    for loop in mesh.loops:
        row, col = divmod(originals[loop.vertex_index], nx+1)
        uv.data[loop.index].uv = (col / nx / 3, 1 - row / nx / 2)
    for j, joint in enumerate(NAMES):
        group = skin.vertex_groups.new(name=joint)
        for i in originals:
            group.add([indices[i]], supports[i][j], "REPLACE")
    mod = skin.modifiers.new("Painted pose articulation", "ARMATURE")
    mod.object = rig

angle_sheet = Path("public/game/cinema/rowan_turns.webp").resolve()
if angle_sheet.exists():
    painted_angles = oxide.copy()
    painted_angles.name = "Painted Rowan • turn cels"
    angle_texture = next(n for n in painted_angles.node_tree.nodes if n.type == "TEX_IMAGE")
    angle_texture.image = bpy.data.images.load(str(angle_sheet))
    angle_texture.image.pack()
    for cel, name in enumerate(("Front three-quarter", "Rear three-quarter")):
        x, y = TURN[cel][0]
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([(-x/100, 0, y/100), ((512-x)/100, 0, y/100),
                          ((512-x)/100, 0, (y-512)/100), (-x/100, 0, (y-512)/100)],
                         [], [(3, 2, 1, 0)])
        ref = bpy.data.objects.new("Paint reference • " + name, mesh)
        scene.collection.objects.link(ref)
        ref.location.x = 4 + cel*3.4
        ref.hide_render = True
        ref.data.materials.append(painted_angles)
        u0, u1 = cel / 3, (cel + 1) / 3
        uv = mesh.uv_layers.new()
        for loop in mesh.loops:
            uv.data[loop.index].uv = [(u0, 1), (u1, 1), (u1, .5), (u0, .5)][loop.vertex_index]

rig.animation_data.action = bpy.data.actions["Signal • three-quarter turns"]
scene.frame_start = 1
scene.frame_end = CLIPS["signal"][-1][2]
scene.frame_set(10)
out.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(out), compress=True)
contents = dict(cels={key: [list(origin) + [v for p in register(key,j) for v in p]
                            for j,(origin,_) in enumerate(cels)] for key,cels in CELS.items()},
                tracks=bakes, angles=angle_bakes)
export.write_text("// Generated by tools/art-lab/duel/rowan_motion.py.\nexport const rowanMotion = " +
                  json.dumps(contents, separators=(",", ":")) + " as const;\n")
print("Painted Rowan:", len(NAMES), "joints,",
      sum(len(clip["poses"]) for clip in (*bakes.values(), *angle_bakes.values())), "baked samples")
