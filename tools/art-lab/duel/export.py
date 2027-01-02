"""Bake the deform matrices for the Canvas battle renderer. See docs/BRIAR_DUEL.md."""
from pathlib import Path
import struct
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from actions import CLIPS

import bpy

destination = Path(sys.argv[sys.argv.index("--") + 1])
scene = bpy.context.scene
rig, = [o for o in scene.objects if o.type == "ARMATURE"]
actor, = [o for o in scene.objects if o.type == "MESH" and not o.hide_render]
assert actor.find_armature() == rig
mesh = actor.data
mesh.calc_loop_triangles()
bones = list(rig.pose.bones)
joints = {b.name: i for i, b in enumerate(bones)}
assert 0 < len(bones) < 256 and 0 < len(mesh.vertices) < 65536
paint = mesh.color_attributes.active_color
assert paint and paint.domain == "POINT"
normal_matrix = actor.matrix_world.inverted().transposed().to_3x3()
triangles = mesh.loop_triangles
blob = bytearray(struct.pack("<4sIII", b"RD02", len(mesh.vertices), len(triangles), len(bones)))


def fixed(value):
    # Signed Q3.12. An out-of-range bone is a build error, never saturate it.
    return round(value * 4096)


def srgb(value):
    v = min(1, max(0, value))
    return round(255 * (12.92*v if v <= .0031308 else 1.055*v**(1/2.4)-.055))


for v in mesh.vertices:
    p = actor.matrix_world @ v.co
    n = (normal_matrix @ v.normal).normalized()
    rgb = paint.data[v.index].color[:3]
    influences = sorted(((g.weight, joints[actor.vertex_groups[g.group].name])
                         for g in v.groups if g.weight > .000001), reverse=True)
    assert 1 <= len(influences) <= 4, (v.index, influences)
    influences.extend([(0, 0)] * (4-len(influences)))
    total = sum(w for w, _ in influences)
    weights = [round(255*w/total) for w, _ in influences]
    weights[0] += 255 - sum(weights)
    blob.extend(struct.pack("<3h3b3B4B4B", *map(fixed, p), *(round(i*127) for i in n),
                            *map(srgb, rgb), *(j for _, j in influences), *weights))

for tri in triangles:
    blob.extend(struct.pack("<3H", *tri.vertices))

rig.animation_data.use_nla = False
tail = [b for b in bones if b.name.startswith("tail")]
inverse_bind = [b.bone.matrix_local.inverted() @ rig.matrix_world.inverted() for b in bones]
for name in CLIPS:
    rig.animation_data.action = None
    for b in bones:
        b.matrix_basis.identity()
    action = bpy.data.actions[name]
    assert tuple(action.frame_range) == (1, 25)
    rig.animation_data.action = action
    for f in range(1, 26):
        scene.frame_set(f)
        for b, inv in zip(bones, inverse_bind):
            matrix = rig.matrix_world @ b.matrix @ inv
            blob.extend(struct.pack("<12h", *(fixed(v) for row in matrix[:3] for v in row)))
        for point in (rig.pose.bones["socket_mouth"].head, rig.pose.bones["socket_chest"].head,
                      tail[-1].head if tail else rig.pose.bones["root"].head):
            blob.extend(struct.pack("<3h", *map(fixed, rig.matrix_world @ point)))

destination.write_bytes(blob)
print(destination, len(mesh.vertices), "vertices", len(triangles), "triangles",
      len(bones), "bones", len(blob), "bytes")
