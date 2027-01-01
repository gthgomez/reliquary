"""Project the battle marks through five Blender cameras (meters, 16:9 gate).

From the repository root:
    blender -b --factory-startup --python-exit-code 1 -P tools/art-lab/cine-rig.py
Append -- /path/to/rig.blend to retain an editable copy for camera review.
The runtime only needs the small projected table, never a Blender dependency.
"""

import math
import sys
from pathlib import Path

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.resolution_x = 1600
scene.render.resolution_y = 900
scene.render.fps = 60
scene.unit_settings.system = "METRIC"

# Staging proxies for the Briar Road two-shot. Each arrow goes from the
# contact point to the crown of the silhouette. Cael stands on a raised step.
def mark(name, xyz, height):
    obj = bpy.data.objects.new(name, None)
    scene.collection.objects.link(obj)
    obj.empty_display_type = "SINGLE_ARROW"
    obj.empty_display_size = height
    obj.location = xyz
    return obj


marks = {
    "player": mark("Emberkit", (-0.505, 0, 0), 0.48),
    "foe": mark("Gutterrat", (0.505, 0, 0), 0.382),
    "cael": mark("Warden Cael", (2.431, 4.45, 0.22), 1.78),
}

# Horizontal optical axes and lens shifts keep the painted figures upright.
# All shots stay on the same side of the line between the two foot marks.
def camera(name, xyz, yaw, lens, shift):
    data = bpy.data.cameras.new(name)
    data.sensor_fit = "HORIZONTAL"
    data.sensor_width = 36
    data.lens = lens
    data.shift_y = shift
    ob = bpy.data.objects.new(name, data)
    scene.collection.objects.link(ob)
    ob.location = xyz
    ob.rotation_euler = (math.pi / 2, 0, -math.radians(yaw))
    return ob


idle = camera("idle", (-0.40914, -0.61030, 0.66903), 28.665, 12.391, -0.2201)
side = camera("side", (0, -1.37143, 0.39), 0, 28.35, -0.04957)
ally = camera("allyClose", (-0.30425, -1.2, 0.315), 0, 34.425, -0.03727)
foe = camera("foeClose", (0.37965, -0.99918, 0.315), 0, 34.425, -0.08771)
trial = camera("trial", (-0.45622, -0.68276, 0.48963), 29.356, 13.735, -0.09643)
scene.camera = idle
bpy.context.view_layer.update()


def project(cam, point):
    x, y, depth = world_to_camera_view(scene, cam, point)
    if depth <= 0:
        raise ValueError(f"Point behind the {cam.name} camera")
    return x, 1 - y


def silhouette(cam, obj):
    base = obj.matrix_world.translation
    x, y = project(cam, base)
    _, top = project(cam, base + Vector((0, 0, obj.empty_display_size)))
    return x, y, y - top


# Plot the 60 Hz attack step at natural speed. One frame of toe-off,
# ten airborne frames under gravity and one landing frame. Project through
# the same profile lens as the delivery shot, then normalize displacement
# for sprites with different widths, contact distances or facing direction.
def step():
    actor = marks["player"]
    start = actor.location.copy()
    end = marks["foe"].location - Vector((0.43, 0, 0))
    x0, y0, height = silhouette(side, actor)
    x1, _ = project(side, end)
    paw = mark("Pounce", start, 0.06)
    scene.frame_end = 13
    for frame in range(13):
        travel = min(1, max(0, (frame - 0.5) / 11))
        t = min(10, max(0, frame - 1))
        rise = -0.5 * scene.gravity.z * t * (10 - t) / scene.render.fps**2
        paw.location = start.lerp(end, travel) + Vector((0, 0, rise))
        paw.keyframe_insert(data_path="location", frame=frame + 1)
        x, y = project(side, paw.location)
        yield (x - x0) / (x1 - x0), (y0 - y) / height
    scene.frame_set(1)


lines = [
    "// Generated with Blender by tools/art-lab/cine-rig.py.",
    "// Normalized foot center, floor position and projected height.",
    "export const SHOTS = {",
]
for view in [idle, side, ally, foe, trial]:
    lines.append(f"  {view.name}: {{")
    for key, obj in marks.items():
        x, y, h = silhouette(view, obj)
        lines.append(f"    {key}: {{ x: {x:.4f}, y: {y:.4f}, h: {h:.4f} }},")
    lines.append("  },")
lines += ["} as const;", "", "// [travel fraction, height above ground in body lengths]",
          "export const STEP = ["]
for travel, rise in step():
    lines.append(f"  [{travel:.5f}, {rise:.5f}],")
lines.append("] as const;")

output = Path(__file__).resolve().parents[2] / "src/game/render/cine-rig.generated.ts"
output.write_text("\n".join(lines) + "\n", encoding="utf-8", newline="\n")
if "--" in sys.argv:
    target = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
    bpy.ops.wm.save_as_mainfile(filepath=str(target))
