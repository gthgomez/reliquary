"""Author the Briar Road establishing shot from the existing painted plate.

From Reliquary:
    blender -b --factory-startup -P tools/art-lab/duel/opening_stage.py
"""
from math import cos, pi, radians, sin
from pathlib import Path
import sys
from array import array
import base64
sys.path.insert(0, str(Path(__file__).resolve().parent))
from briar_vegetation import build_vegetation

import bpy

ASPECT = 16 / 9
RADIUS = 4.8
PLATE = Path("public/game/cinema/briar-road.webp").resolve()
SCENE = Path("assets/duel/opening-stage.blend")
EXPORT = Path("src/game/render/opening-stage.generated.ts")


def mix(a, b, t):
    return a + (b - a) * t


def shape(low, high, value):
    step = max(0.0, min(1.0, (value - low) / (high - low)))
    return step * step * (3 - 2 * step)


def point(u, v, depth):
    return ((u - 0.5) * depth, depth, (0.5 - v) * depth / ASPECT)


def mesh(name, vertices, faces, slot, uvs=None):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    data.update()
    material = data.uv_layers.new(name="Paint UV")
    for polygon in data.polygons:
        for index in polygon.loop_indices:
            v = data.loops[index].vertex_index
            if uvs is None:
                x, y, z = vertices[v]
                u, t = x / y + 0.5, 0.5 - z * ASPECT / y
            else:
                u, t = uvs[v]
            material.data[index].uv = (u, 1 - t)
    actor = bpy.data.objects.new(name, data)
    actor["texture_projection"] = slot
    bpy.context.collection.objects.link(actor)
    actor.data.materials.append(materials[slot])
    return actor


def depth_at(u, v):
    # Keep the painted set on a gently sculpted sheet, with pictorial depth
    # strongest at the horizon and ground nearest the flowers in the frame.
    # The train of surfaces is shallow enough to preserve the original brush
    # marks through the orbit. The arch provides the hard architectural edge.
    contour = mix(5.72, 4.12, shape(-0.02, 1.0, v))
    lane = mix(0.72, 0.31, shape(0.3, 1.04, v))
    verge = shape(0.19, 0.49, abs(u - lane)) * shape(0.39, 0.94, v)
    contour -= verge * 0.44
    contour -= (1 - shape(0.09, 0.33, u)) * (1 - shape(0.25, 0.60, v)) * 0.50
    contour -= shape(0.72, 0.99, u) * (1 - shape(0.13, 0.46, v)) * 0.35
    wall = shape(0.23, 0.315, v) * (1 - shape(0.37, 0.47, v))
    wall *= max(
        shape(0.255, 0.38, u) * (1 - shape(0.52, 0.565, u)),
        shape(0.76, 0.89, u),
    )
    contour -= wall * 0.27
    # Seat the painted arch and climbing flowers on the same depth as
    # the masonry so an orbital view cannot reveal a twin.
    arch = shape(0.22, 0.53, u) * (1 - shape(0.65, 0.93, u))
    arch *= shape(-0.11, 0.176, v) * (1 - shape(0.36, 0.65, v))
    contour = mix(contour, RADIUS + 0.025, arch)
    return contour


def terrain():
    # Dense inside the key painting and coarser on the perimeter for the
    # newly revealed angle. Geometry covers the entire shot's swept frustum.
    us = [-2 + i / 8 for i in range(16)] + [i / 64 for i in range(65)] + [1 + i / 8 for i in range(1, 17)]
    vs = [-1.5 + i / 8 for i in range(12)] + [i / 48 for i in range(49)] + [1 + i / 8 for i in range(1, 9)]
    vertices = []
    for v in vs:
        for u in us:
            sample_u = abs((u + 1) % 2 - 1)
            depth = depth_at(sample_u, v)
            vertices.append(point(u, v, depth))
    faces = [
        (i, i + 1, i + 1 + len(us), i + len(us))
        for i in range(len(vertices) - len(us))
        if i % len(us) < len(us) - 1
    ]
    return mesh("Painted road, valley and sculpted banks", vertices, faces, 0)


def stone_arch():
    # Build a real portal with front, rear, reveal and outer return. Its
    # reference projection frames the exact opening in the concept painting.
    cx, spring, bottom = 0.59, 0.278, 0.359
    inner, outer = 0.022, 0.043
    sections = []
    for index in range(15):
        angle = pi * index / 14
        sections.append([
            (cx - cos(angle) * radius, spring - sin(angle) * radius * ASPECT)
            for radius in (inner, outer)
        ])
    sections.insert(0, [(cx - inner, bottom), (cx - outer, bottom)])
    sections.append([(cx + inner, bottom), (cx + outer, bottom)])
    front = [point(u, v, RADIUS) for section in sections for u, v in section]
    rear = [(x, y + 0.54, z) for x, y, z in front]
    front_faces = [(i, i + 1, i + 3, i + 2) for i in range(0, len(front) - 2, 2)]
    mesh("Rose arch · painted voussoirs", front, front_faces, 1)

    vertices, uvs, faces = [], [], []
    for side in (0, 1):
        for i in range(side, len(front) - 2, 2):
            vertices.extend((front[i], rear[i], rear[i + 2], front[i + 2]))
            # Rockwork from a clear, non-floral stone on the left wall.
            uvs.extend(((0.391, 0.298), (0.423, 0.298), (0.423, 0.326), (0.391, 0.326)))
            faces.append(tuple(range(len(vertices) - 4, len(vertices))))
    mesh("Rose arch · shaded inner and outer stonework", vertices, faces, 2)
    material_uvs = []
    for x, y, z in front:
        material_uvs.append((x / y + 0.5, 0.5 - z * ASPECT / y))
    mesh("Rose arch · return façade", rear, front_faces, 2, material_uvs)


def author_camera():
    camera = bpy.data.cameras.new("Opening camera")
    camera.lens = 36
    camera.sensor_fit = "HORIZONTAL"
    camera.sensor_width = 36
    camera.clip_start = 0.08
    camera.clip_end = 80
    actor = bpy.data.objects.new("Opening camera · 35 degrees", camera)
    bpy.context.collection.objects.link(actor)
    bpy.context.scene.camera = actor
    # The runtime follows this arc continuously. Dense Blender keys preserve
    # the path and help artists scrub it in the source file.
    for frame in range(1, 31):
        t = (frame - 1) / 29
        angle = radians(35) * (1 - shape(0, 1, t))
        actor.location = (-RADIUS * sin(angle), RADIUS * (1 - cos(angle)), 0)
        actor.rotation_euler = (pi / 2, 0, -angle)
        camera.lens = 36 * (1 + .19 * angle / radians(35))
        camera.keyframe_insert("lens", frame=frame)
        actor.keyframe_insert("location", frame=frame)
        actor.keyframe_insert("rotation_euler", frame=frame)



def folded_paint_uv(graph, texture):
    """Mirror the outer verges without sampling the central arch a second time."""
    def wire(value, socket):
        if isinstance(value, (float, int)):
            socket.default_value = value
        else:
            graph.links.new(value, socket)

    def math(operation, a, b=0.0):
        node = graph.nodes.new("ShaderNodeMath")
        node.operation = operation
        wire(a, node.inputs[0])
        wire(b, node.inputs[1])
        return node.outputs[0]

    separate = graph.nodes.new("ShaderNodeSeparateXYZ")
    graph.links.new(graph.nodes.new("ShaderNodeTexCoord").outputs["UV"], separate.inputs[0])
    u = separate.outputs["X"]
    right = math("SUBTRACT", 1, math("ABSOLUTE", math("SUBTRACT",
        math("FLOORED_MODULO", math("SUBTRACT", u, .82), .36), .18)))
    left = math("ABSOLUTE", math("SUBTRACT",
        math("FLOORED_MODULO", math("SUBTRACT", .23, u), .46), .23))
    middle = math("MINIMUM", math("MAXIMUM", u, 0), 1)
    lower = math("MULTIPLY", math("LESS_THAN", u, 0), left)
    upper = math("MULTIPLY", math("GREATER_THAN", u, 1), math("SUBTRACT", right, 1))
    uv = graph.nodes.new("ShaderNodeCombineXYZ")
    graph.links.new(math("ADD", math("ADD", lower, upper), middle), uv.inputs["X"])
    mirrored_v = math("SUBTRACT", 1, math("ABSOLUTE", math("SUBTRACT",
        math("FLOORED_MODULO", separate.outputs["Y"], 2), 1)))
    graph.links.new(mirrored_v, uv.inputs["Y"])
    graph.links.new(uv.outputs[0], texture.inputs["Vector"])

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.render.resolution_x = 1600
bpy.context.scene.render.resolution_y = 900
bpy.context.scene.frame_end = 30
bpy.context.scene.timeline_markers.new("Past the verge", frame=1)
bpy.context.scene.timeline_markers.new("Rose arch reveal", frame=16)
bpy.context.scene.timeline_markers.new("Command angle", frame=30)
plate = bpy.data.images.load(str(PLATE))
plate.pack()
materials = []
for title, gain in (("Painted ground and vista", 1), ("Arch front", 1), ("Deep stone", 0.79)):
    material = bpy.data.materials.new(title)
    material.use_nodes = True
    nodes = material.node_tree.nodes
    texture = nodes.new("ShaderNodeTexImage")
    texture.image = plate
    texture.extension = "EXTEND"
    folded_paint_uv(material.node_tree, texture)
    emission = nodes.new("ShaderNodeEmission")
    emission.inputs["Strength"].default_value = gain
    material.node_tree.links.new(texture.outputs["Color"], emission.inputs["Color"])
    material.node_tree.links.new(emission.outputs["Emission"], nodes.get("Material Output").inputs["Surface"])
    materials.append(material)


terrain()
stone_arch()
briar_plants = build_vegetation(False, depth_at)
crossing_plants = build_vegetation(True, depth_at)
author_camera()
bpy.context.scene.frame_set(30)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(SCENE.resolve()), compress=True)

# Keep the bulk asset compact. Two-sided terrain and the arch are exported
# from Blender's own triangulation. UVs are explicit only for return stones.
vertices = array("f")
indices = array("H")
offset = 0
for actor in bpy.context.scene.objects:
    if actor.type != "MESH" or actor.get("stage_vegetation"):
        continue
    if actor.get("texture_projection") is None:
        continue
    data = actor.data
    slot = actor["texture_projection"]
    data.calc_loop_triangles()
    uv_layer = data.uv_layers.active.data
    table = {}
    for triangle in data.loop_triangles:
        for loop_index in triangle.loops:
            vertex = data.loops[loop_index].vertex_index
            uv = uv_layer[loop_index].uv
            key = (vertex, *uv)
            if key not in table:
                table[key] = offset
                offset += 1
                vertices.extend((*data.vertices[vertex].co, uv.x, 1 - uv.y, slot))
            indices.append(table[key])
assert offset < 65536
if sys.byteorder != "little":
    vertices.byteswap()
    indices.byteswap()

def encode(value):
    return base64.b64encode(value).decode("ascii")

EXPORT.write_text(
    "// Generated with tools/art-lab/duel/opening_stage.py.\n"
    "// Interleaved XYZ, UV and material slot. Little-endian f32 and u16.\n"
    f'export const openingVertexData = "{encode(vertices)}";\n'
    f'export const openingIndexData = "{encode(indices)}";\n'
    f'export const briarPlantData = "{briar_plants}";\n'
    f'export const crossingPlantData = "{crossing_plants}";\n',
    encoding="utf-8",
)
print(f"Opening stage exported {len(vertices) // 6} vertices, {len(indices) // 3} triangles")
