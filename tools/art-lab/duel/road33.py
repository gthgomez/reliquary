"""Author and export the metre-scale Briar Road set with Blender 4.3+.

Run from the game root:
    python tools/art-lab/duel/road33_paint.py
    blender -b -t 2 --disable-autoexec --python-exit-code 1 -P tools/art-lab/duel/road33.py
"""
from gzip import compress
from hashlib import sha256
from json import dumps
from math import cos, pi, radians, sin, tan
from pathlib import Path
from random import Random
from struct import Struct
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))

SCENE_FILE = Path("assets/duel/briar33.blend")
MESH_FILE = Path("public/game/cinema/briar33.mesh")
MANIFEST_FILE = Path("src/game/render/briar33.generated.ts")
MATERIALS = (
    (0, "Briar Road paint", "public/game/cinema/briar-road.webp"),
    (1, "Crossing paint", "public/game/cinema/crossing.webp"),
    (2, "Pigment", None),
    (3, "Briar surface paint", "public/game/cinema/briar-surface.webp"),
)
FACE_UV = "Paint UV"
FACE_TINT = "Paint Tint"
FACE_KIND = "Surface Kind"
ATLAS = 3
WIND = 4
VEGETATION = 8
TERRAIN = 16
VERTEX = Struct("<3f2H4B3bB")


def tint(color, gain):
    return tuple(max(0, min(255, round(c * gain))) for c in color)


def smooth(low, high, value):
    factor = max(0, min(1, (value - low) / (high - low)))
    return factor * factor * (3 - 2 * factor)


def mirrored(value):
    return 1 - abs(value % 2 - 1)


def path_center(y):
    return .42 + 2.17 * smooth(1.4, 10.6, y) - .45 * smooth(17, 31, y)


def path_width(y):
    return 2.96 - 1.76 * smooth(2.5, 10.0, y) + .4 * smooth(15, 22, y)


def path_distance(x, y):
    return abs(x - path_center(y)) - path_width(y)


def height(x, y):
    # The fight takes place on a worn clay apron. Root banks and the gully
    # rise or fall beyond it using the same function as the collision mesh.
    edge = max(smooth(4.5, 7.1, abs(x)), smooth(4, 6.1, y), smooth(6, 9, -y))
    ridge = .21 + .24 * sin(x * .58 + y * .13) ** 2 + .17 * cos(y * .47 + x * .38)
    bank = smooth(-.06, 1.65, path_distance(x, y))
    watershed = .34 * smooth(13, 35, y) + .54 * smooth(10, 29, abs(x))
    drainage = -.35 * smooth(4, 6.2, y) * (1 - smooth(.48, 1.19, abs(x - 5.45)))
    oak = 1 - smooth(.36, 2.05, ((x + 5.05) ** 2 + (y - 4.86) ** 2) ** .5)
    west = .84 * smooth(6, 14, -x) * (1 - smooth(7, 22, abs(y - 4)))
    return edge * (bank * (ridge + .31 * oak + west) + watershed + drainage)


class Surface:
    """Collect faces and retain UVs and pigment independently at every corner."""

    def __init__(self, name):
        self.name = name
        self.vertices = []
        self.faces = []
        self.appearance = []

    def points(self, points):
        start = len(self.vertices)
        self.vertices.extend(points)
        return tuple(range(start, len(self.vertices)))

    def face(self, vertices, color, kind=2, uv=None, smooth_normals=False):
        if isinstance(color[0], int):
            color = [color] * len(vertices)
        if isinstance(kind, int):
            kind = [kind] * len(vertices)
        if uv is None:
            uv = [(0.5, 0.5)] * len(vertices)
        self.faces.append(vertices)
        self.appearance.append((color, kind, uv, smooth_normals))

    def patch(self, points, *args, **kwargs):
        self.face(self.points(points), *args, **kwargs)

    def mesh(self, collection, materials):
        data = bpy.data.meshes.new(self.name)
        data.from_pydata(self.vertices, [], self.faces)
        data.update()
        for material in materials:
            data.materials.append(material)
        data.uv_layers.new(name=FACE_UV)
        data.color_attributes.new(name=FACE_TINT, type="BYTE_COLOR", domain="CORNER")
        data.attributes.new(name=FACE_KIND, type="INT", domain="CORNER")
        uv_map = data.uv_layers[FACE_UV]
        colors = data.color_attributes[FACE_TINT]
        kinds = data.attributes[FACE_KIND]
        for face, (color, kind, uv, smooth_normals) in zip(data.polygons, self.appearance):
            face.material_index = 4 if kind[0] == (ATLAS | TERRAIN) else kind[0] & 3
            face.use_smooth = smooth_normals
            for corner, index in enumerate(face.loop_indices):
                u, v = uv[corner]
                uv_map.data[index].uv = (u, 1 - v)
                rgba = color[corner] if len(color[corner]) == 4 else (*color[corner], 255)
                colors.data[index].color_srgb = [c / 255 for c in rgba]
                kinds.data[index].value = kind[corner]
        obj = bpy.data.objects.new(self.name, data)
        collection.objects.link(obj)
        return obj


def atlas_rect(x, y, size=512):
    """Safe interior of a square painted swatch, in top-origin UVs."""
    inset = 12
    return ((x + inset) / 2048, (y + inset) / 1024, (size - 2 * inset) / 2048, (size - 2 * inset) / 1024)


DIRT = atlas_rect(0, 0)
TURF = atlas_rect(512, 0)


def atlas_point(rect, u, v):
    return rect[0] + rect[2] * u, rect[1] + rect[3] * v


def rect_uv(rect):
    u, v, w, h = rect
    return ((u, v + h), (u + w, v + h), (u + w, v), (u, v))


def terrain_axes():
    xs = [-30, -25, -21, -18, -16, -14, -12, -11, -10, -9, -8]
    xs += [i * .52 for i in range(-15, 16)]
    xs += [8.6, 9.4, 10.5, 12, 14, 16, 18, 21, 25, 30]
    ys = [-12, -10.5, -9, -8, -7]
    ys += [-6.6 + i * .47 for i in range(49)]
    ys += [17.6, 19.1, 20.5, 22, 24, 27, 31, 35]
    return xs, ys


def paint_terrain():
    surface = Surface("Briar clay and continuous banks")
    xs, ys = terrain_axes()
    surface.points([(x, y, height(x, y)) for y in ys for x in xs])
    pigment, paint = [], []
    for x, y, _ in surface.vertices:
        irregular = .20 * sin(y * 3.7 + x * 1.9) + .14 * cos(x * 5.2 + y * 2.7)
        # The west deer track meets the main clay lane through the fight apron.
        spur = abs(y - (1.3 - .23 * (x + 4) + .6 * sin(x * .37))) - .76
        spur += 1.5 * smooth(12.2, 16.6, -x)
        edge = min(path_distance(x, y), spur if x < .2 else 2.0)
        verge = smooth(-.24, .70, edge + irregular)
        u, v = atlas_point(DIRT, mirrored(.24 * x + .035 * y + .17), mirrored(.27 * y + .028 * x + .37))
        # Broad low contrast shadows cross the lane. Paint alpha is a blend
        # weight between the two local terrain swatches.
        gain = .94 + .055 * sin(x * .74 + y * .39) ** 2
        color = tint((253 - 7 * verge, 245 - 2 * verge, 234 - 15 * verge), gain)
        pigment.append((*color, round(255 * verge)))
        paint.append((u, v))
    for row in range(len(ys) - 1):
        for col in range(len(xs) - 1):
            first = row * len(xs) + col
            corners = (first, first + 1, first + 1 + len(xs), first + len(xs))
            surface.face(corners, [pigment[i] for i in corners], ATLAS | TERRAIN,
                         [paint[i] for i in corners], True)
    return surface


def collision_mesh(collection):
    xs = [-30, -24, -18, -12, -9, -7, -6, -5.5, -5, -4.5]
    xs += [i for i in range(-4, 5)] + [4.5, 5, 5.5, 6, 7, 9, 12, 18, 24, 30]
    ys = [-12, -9, -7, -6, -4, -2, 0, 2, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15, 17, 20, 24, 30, 35]
    points = [(x, y, height(x, y)) for y in ys for x in xs]
    triangles = []
    for row in range(len(ys) - 1):
        for col in range(len(xs) - 1):
            a = row * len(xs) + col
            b = a + 1
            c = b + len(xs)
            d = a + len(xs)
            triangles.extend(((a, b, c), (a, c, d)))
    # Include a separate closed silhouette around the two arch piers. The
    # collision opening stays generous compared with the visual voussoirs.
    for left, right in ((.34, 1.20), (3.98, 4.85)):
        i = len(points)
        points.extend((x, y, z) for z in (0, 2.8) for y in (10.23, 11.76) for x in (left, right))
        for a, b, c, d in ((0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4),
                           (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)):
            triangles.extend(((i + a, i + b, i + c), (i + a, i + c, i + d)))
    mesh = bpy.data.meshes.new("Road Collision")
    mesh.from_pydata(points, [], triangles)
    mesh.update()
    obj = bpy.data.objects.new("Road Collision", mesh)
    collection.objects.link(obj)
    obj.hide_render = True
    obj.hide_set(True)
    obj.display_type = "WIRE"
    return {
        "object": obj.name,
        "vertices": [list(vertex.co) for vertex in mesh.vertices],
        "triangles": [list(face.vertices) for face in mesh.polygons],
    }


def material_nodes():
    materials = []
    for kind, name, path in MATERIALS:
        material = bpy.data.materials.new(name)
        material["texture_kind"] = kind
        material.use_nodes = True
        nodes = material.node_tree.nodes
        links = material.node_tree.links
        nodes.clear()
        out = nodes.new("ShaderNodeOutputMaterial")
        diffuse = nodes.new("ShaderNodeBsdfPrincipled")
        diffuse.inputs["Roughness"].default_value = .89
        diffuse.inputs["Specular IOR Level"].default_value = .2
        links.new(diffuse.outputs["BSDF"], out.inputs["Surface"])
        paint = nodes.new("ShaderNodeVertexColor")
        paint.layer_name = FACE_TINT
        gain = paint.outputs["Color"]
        if path:
            uv = nodes.new("ShaderNodeUVMap")
            uv.uv_map = FACE_UV
            image = nodes.new("ShaderNodeTexImage")
            image.image = bpy.data.images.load(str(Path(path).resolve()), check_existing=True)
            image.image.pack()
            image.image.filepath = "//../../" + path
            image.extension = "EXTEND"
            multiply = nodes.new("ShaderNodeMixRGB")
            multiply.blend_type = "MULTIPLY"
            multiply.inputs[0].default_value = 1
            links.new(uv.outputs["UV"], image.inputs["Vector"])
            links.new(image.outputs["Color"], multiply.inputs[1])
            links.new(gain, multiply.inputs[2])
            gain = multiply.outputs["Color"]
        links.new(gain, diffuse.inputs["Base Color"])
        links.new(gain, diffuse.inputs["Emission Color"])
        diffuse.inputs["Emission Strength"].default_value = .27
        materials.append(material)
    terrain = materials[ATLAS].copy()
    terrain.name = "Ground paint blended at verges"
    nodes = terrain.node_tree.nodes
    links = terrain.node_tree.links
    clay = next(node for node in nodes if node.type == "TEX_IMAGE")
    grass = nodes.new("ShaderNodeTexImage")
    grass.image = clay.image
    grass.extension = "EXTEND"
    coord = nodes.new("ShaderNodeTexCoord")

    def transform(operation, source, value):
        node = nodes.new("ShaderNodeVectorMath")
        node.operation = operation
        links.new(source, node.inputs[0])
        if value is not None:
            node.inputs[1].default_value = value
        return node.outputs["Vector"]

    def sample_position(scale, shear, offset, rect):
        point, span = rect[:2], rect[2:]
        split = nodes.new("ShaderNodeSeparateXYZ")
        links.new(coord.outputs["Object"], split.inputs[0])
        swizzle = nodes.new("ShaderNodeCombineXYZ")
        links.new(split.outputs["Y"], swizzle.inputs["X"])
        links.new(split.outputs["X"], swizzle.inputs["Y"])
        xy = transform("MULTIPLY", coord.outputs["Object"], (*scale, 0))
        cross = transform("MULTIPLY", swizzle.outputs[0], (*shear, 0))
        add = nodes.new("ShaderNodeVectorMath")
        add.operation = "ADD"
        links.new(xy, add.inputs[0])
        links.new(cross, add.inputs[1])
        xy = add.outputs[0]
        xy = transform("ADD", xy, (*offset, 0))
        xy = transform("MULTIPLY", xy, (.5, .5, 0))
        xy = transform("FRACTION", xy, None)
        xy = transform("MULTIPLY", xy, (2, 2, 0))
        xy = transform("SUBTRACT", xy, (1, 1, 0))
        xy = transform("ABSOLUTE", xy, None)
        xy = transform("MULTIPLY", xy, (-span[0], span[1], 0))
        return transform("ADD", xy, (point[0] + span[0], 1 - point[1] - span[1], 0))

    links.new(sample_position((.24, .27), (.035, .028), (.17, .37), DIRT), clay.inputs["Vector"])
    links.new(sample_position((.32, .34), (-.049, .051), (.61, .29), TURF), grass.inputs["Vector"])
    paint = next(node for node in nodes if node.type == "VERTEX_COLOR")
    composite = nodes.new("ShaderNodeMixRGB")
    links.new(paint.outputs["Alpha"], composite.inputs[0])
    links.new(clay.outputs["Color"], composite.inputs[1])
    links.new(grass.outputs["Color"], composite.inputs[2])
    multiply = next(node for node in nodes if node.type == "MIX_RGB" and node.blend_type == "MULTIPLY")
    links.new(composite.outputs["Color"], multiply.inputs[1])
    return [*materials, terrain]


def camera_and_sockets(collection):
    data = bpy.data.cameras.new("Briar Camera")
    data.sensor_fit = "VERTICAL"
    data.sensor_height = 24
    data.lens = .5 * data.sensor_height / tan(radians(19))
    data.clip_start = .08
    data.clip_end = 85
    camera = bpy.data.objects.new(data.name, data)
    camera.rotation_mode = "QUATERNION"
    collection.objects.link(camera)
    bpy.context.scene.camera = camera
    keys = []
    for frame in range(1, 32):
        angle = radians(60) * (1 - smooth(0, 1, (frame - 1) / 30))
        position = (6 * sin(angle), -6 * cos(angle), 1.55)
        target = (0, 0, 1.55 - 6 * tan(radians(7.5)))
        camera.location = position
        camera.rotation_quaternion = (Vector(target) - camera.location).to_track_quat("-Z", "Y")
        camera.keyframe_insert("location", frame=frame)
        camera.keyframe_insert("rotation_quaternion", frame=frame)
        keys.append({"frame": frame, "position": position, "target": target})
    sockets = []
    for name, position in (
        ("Emberkit Root", (-1.08, -2.25, 0)), ("Gutterrat Root", (1.8, 1.4, 0)),
        ("Rowan Root", (-3.6, 2.8, 0)), ("Emberkit Contact", (-1.08, -2.25, 0)),
        ("Gutterrat Contact", (1.8, 1.4, 0)), ("Rowan Contact", (-3.6, 2.8, 0)),
        ("Encounter", (0, 0, 0)), ("Arch Threshold", (2.6, 11, height(2.6, 11))),
    ):
        socket = bpy.data.objects.new(name, None)
        collection.objects.link(socket)
        socket.empty_display_type = "ARROWS" if name.endswith("Root") else "SPHERE"
        socket.empty_display_size = .24
        socket.location = position
        sockets.append({"name": name, "position": list(socket.location)})
    return {
        "verticalFovDegrees": 38, "pitchDegrees": -7.5, "aspect": 16 / 9,
        "near": .08, "far": 85, "keys": keys,
    }, sockets


def author_light(collection):
    world = bpy.data.worlds.new("Cool open sky")
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (.13, .23, .41, 1)
    bg.inputs["Strength"].default_value = .36
    bpy.context.scene.world = world
    for name, xyz, color, energy, kind in (
        ("Late morning sun", (-4, -8, 11), (1, .79, .51), 2.35, "SUN"),
        ("Valley bounce", (5, 5, 10), (.52, .68, 1), 850, "AREA"),
    ):
        data = bpy.data.lights.new(name, kind)
        data.energy = energy
        data.color = color
        if kind == "SUN":
            data.angle = radians(14)
        else:
            data.shape = "DISK"
            data.size = 13
        light = bpy.data.objects.new(name, data)
        collection.objects.link(light)
        light.location = xyz
        light.rotation_euler = (-Vector(xyz)).to_track_quat("-Z", "Y").to_euler()


def export_mesh(objects, walkable, camera, sockets):
    buffer = bytearray()
    ranges = []
    lower = [float("inf")] * 3
    upper = [float("-inf")] * 3
    for obj in objects:
        data = obj.data
        data.calc_loop_triangles()
        uv_map = data.uv_layers[FACE_UV].data
        colors = data.color_attributes[FACE_TINT].data
        kinds = data.attributes[FACE_KIND].data
        normals = data.corner_normals
        first = len(buffer) // VERTEX.size
        for triangle in data.loop_triangles:
            for corner in triangle.loops:
                xyz = data.vertices[data.loops[corner].vertex_index].co
                for axis, coord in enumerate(xyz):
                    lower[axis] = min(lower[axis], coord)
                    upper[axis] = max(upper[axis], coord)
                u, v = uv_map[corner].uv
                rgba = [round(c * 255) for c in colors[corner].color_srgb]
                normal = [round(c * 127) for c in normals[corner].vector]
                buffer.extend(VERTEX.pack(
                    *xyz, round(u * 65535), round((1 - v) * 65535), *rgba,
                    *normal, kinds[corner].value,
                ))
        ranges.append({"name": obj.name, "first": first, "count": len(buffer) // VERTEX.size - first})
    materials = [{"kind": kind, "name": name, **({"path": path, "sha256": sha256(Path(path).read_bytes()).hexdigest()}
                                                if path else {})} for kind, name, path in MATERIALS]
    manifest = {
        "version": 1, "units": "meters", "up": "Z", "forward": "Y", "stride": VERTEX.size,
        "vertexCount": len(buffer) // VERTEX.size, "meshSha256": sha256(buffer).hexdigest(),
        "bounds": {"min": lower, "max": upper},
        "materials": materials, "ranges": ranges, "walkable": walkable,
        "sockets": sockets, "camera": camera,
    }
    header = "// Generated by tools/art-lab/duel/road33.py. Edit the Blender source.\n"
    MESH_FILE.write_bytes(compress(buffer, compresslevel=6, mtime=0))
    MANIFEST_FILE.write_text(header + f"export const briarBytes = {len(buffer)};\n"
                             + "export const briarManifest = " + dumps(manifest, separators=(",", ":"))
                             + " as const;\n")
    print(f"{manifest['vertexCount'] // 3:,} triangles; {len(buffer):,} packed bytes")
    for item in ranges:
        print(f"  {item['count'] // 3:5,}  {item['name']}")


def main():
    from road33_masonry import old_paving, build_ruin, dress_road
    from road33_nature import build_oak, plant_banks

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    stage = bpy.data.collections.new("Briar Road surfaces")
    layout = bpy.data.collections.new("Camera, light and collision witnesses")
    scene.collection.children.link(stage)
    scene.collection.children.link(layout)
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1
    scene.render.resolution_x, scene.render.resolution_y = 960, 540
    scene.render.resolution_percentage = 100
    scene.frame_end = 31
    scene.timeline_markers.new("Approach from the east", frame=1)
    scene.timeline_markers.new("Briar Road duel", frame=31)
    scene.view_settings.view_transform = "Standard"
    materials = material_nodes()
    surfaces = [paint_terrain(), *build_ruin(Random(33011)), *dress_road(Random(33018)),
                *build_oak(Random(33039)), *plant_banks(Random(33047)), old_paving(Random(3501))]
    objects = [surface.mesh(stage, materials) for surface in surfaces]
    walkable = collision_mesh(layout)
    camera, sockets = camera_and_sockets(layout)
    author_light(layout)
    scene.frame_set(31)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(SCENE_FILE.resolve()), compress=True)
    export_mesh(objects, walkable, camera, sockets)


if __name__ == "__main__":
    # Sibling modules share this instance, including the Blender-facing types.
    sys.dont_write_bytecode = True
    sys.modules["road33"] = sys.modules[__name__]
    main()
