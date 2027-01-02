"""Build the painted Rowan rig and bake its orthographic pose tracks.

From the Reliquary repository:
    blender -b -t 2 --factory-startup --python-exit-code 1 \
      -P tools/art-lab/duel/rowan_motion.py -- /tmp/rowan-motion.blend src/game/render/rowan-motion.generated.ts

The original painted sheets remain the texture source. Points below use X right,
Y down in 512-pixel cels. The armature and its camera stand in Blender X/Z.
"""
from pathlib import Path
import json
import sys
import bpy

NAMES = (
    "pelvis", "chest", "neck", "face", "crown", "near_elbow", "near_wrist",
    "far_elbow", "far_wrist", "cape_fold", "cape_hem", "rear_knee", "rear_sole",
    "front_knee", "front_sole", "talisman",
)
PARENTS = (None, 0, 1, 2, 3, 1, 5, 1, 7, 2, 9, 0, 11, 0, 13, 8)
# Positive depth faces the camera. The far arm falls behind the chest as
# the near arm extends. A yielding cape rolls away from the shoulders.
DEPTH = (0, 3, 8, 14, 8, 14, 27, -9, 2, -15, -32, -14, -16, 12, 16, 35)
DEPTH_GESTURE = (0, -3, 4, 3, 2, 8, 14, 4, 15, -8, -14, 0, 0, 0, 0, 19)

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
# The atlas indexing stays stable regardless of clip order.
CELS = {"c": COMMAND, "p": PACT}
CLIPS = {
    "signal": [("c",0,1), ("p",0,5), ("p",1,10), ("p",2,15), ("p",3,20), ("p",4,27), ("p",4,31)],
    "pact": [("c",0,1), ("p",0,5), ("p",1,8), ("p",2,15), ("p",3,22), ("p",4,29), ("p",4,38), ("p",5,45)],
    "command": [("c",0,1), ("c",1,8), ("c",2,16), ("c",2,28), ("c",0,42)],
    "greet": [("c",0,1), ("c",3,9), ("c",4,22), ("c",5,42)],
    "idle": [("c",0,1), ("c",0,19), ("c",0,37)],
}

def register(sheet, cel):
    (x, y), points = CELS[sheet][cel]
    extent = (0,.28,.13,.62,1,.14)[cel] if sheet == "p" else (0,.38,.82,.15,.51,.42)[cel]
    return [(px - x, py - y, DEPTH[j] + extent * DEPTH_GESTURE[j])
            for j, (px, py) in enumerate(points)]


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
for name, keys in CLIPS.items():
    action = bpy.data.actions.new(name.capitalize())
    action.use_fake_user = True
    rig.animation_data.action = action
    for index, (sheet, cel, frame) in enumerate(keys):
        targets = register(sheet, cel)
        # Seconds of held acting retain moving chest, shawl and wrist, with
        # both soles unchanged. A repeated source cel has no image dissolve.
        if (len(keys) > index + 1 and keys[index + 1][:2] == (sheet, cel)) or (index and keys[index - 1][:2] == (sheet, cel)):
            accent = 3.5 if index % 2 else 0
            for j, (dx, dy) in {1:(0,-1),2:(0,-2),3:(1,-2),4:(1,-2),6:(1,-1),8:(1,-1),9:(-2,0),10:(-5,-2),15:(1,-1)}.items():
                x, y, d = targets[j]
                targets[j] = (x + dx * accent, y + dy * accent, d + accent)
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
    poses = []
    for frame in range(1, keys[-1][2] + 1):
        scene.frame_set(frame)
        pose = [rig.pose.bones[n] for n in NAMES]
        observed = world_px(pose)
        if (key := next((k for k in keys if k[2] == frame), None)):
            wanted = register(*key[:2])
            assert max(abs(a-b) for j in (12, 14) for a, b in zip(observed[j],wanted[j])) < .02, (name,frame,observed)
        poses.append([v for point in observed for v in point])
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
nx = 32
for row in range(nx + 1):
    for col in range(nx + 1):
        x, y = col * 512 / nx - 247, row * 512 / nx - 488
        weights = []
        for j, (bx, by, _) in enumerate(rest_points):
            head = 2 <= j <= 4
            radius = 430 if head else 760
            weights.append((3.2 if head else 1) / (radius + (x-bx)**2 + (y-by)**2)**2)
        total = sum(weights)
        weights = [weight / total for weight in weights]
        z = sum(weight*point[2] for weight,point in zip(weights,rest_points))
        vertices.append((x/100,-z/100,-y/100))
        supports.append(weights)
        if row < nx and col < nx:
            i = row*(nx+1)+col
            faces.append((i,i+nx+1,i+nx+2,i+1))
mesh = bpy.data.meshes.new("Painted Rowan • skinned relief")
mesh.from_pydata(vertices, [], faces)
skin = bpy.data.objects.new("Painted Rowan • editable painted skin", mesh)
scene.collection.objects.link(skin)
skin.data.materials.append(oxide)
uv = mesh.uv_layers.new()
for loop in mesh.loops:
    row, col = divmod(loop.vertex_index,nx+1)
    uv.data[loop.index].uv = (col / nx / 3, 1 - row / nx / 2)
for j,name in enumerate(NAMES):
    group = skin.vertex_groups.new(name=name)
    for i,weights in enumerate(supports):
        group.add([i],weights[j],"REPLACE")
mod = skin.modifiers.new("Painted pose articulation", "ARMATURE")
mod.object = rig
rig.animation_data.action = bpy.data.actions["Signal"]
scene.frame_start = 1
scene.frame_end = CLIPS["signal"][-1][2]
scene.frame_set(10)
out.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(out), compress=True)
contents = dict(cels={key: [list(origin) + [v for p in register(key,j) for v in p]
                            for j,(origin,_) in enumerate(cels)] for key,cels in CELS.items()}, tracks=bakes)
export.write_text("// Generated by tools/art-lab/duel/rowan_motion.py.\nexport const rowanMotion = " +
                  json.dumps(contents, separators=(",", ":")) + " as const;\n")
print("Painted Rowan:", len(NAMES), "joints,", sum(len(clip["poses"]) for clip in bakes.values()), "baked samples")
