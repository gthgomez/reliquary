"""Hand-place clumps on the road reference projections, then grow 3D stems."""
import base64
from math import cos, pi, sin
from random import Random
import struct

import bpy
from mathutils import Vector

ASPECT = 16 / 9
PALETTES = (
    ((.13, .17, .054), (.24, .28, .074), (.49, .51, .148)),
    ((.19, .20, .046), (.34, .36, .074), (.64, .60, .18)),
    ((.13, .19, .078), (.27, .34, .11), (.45, .53, .18)),
)
FLOWERS = (
    ((.33, .23, .46), (.57, .42, .71), (.78, .61, .95)),
    ((.42, .39, .29), (.77, .72, .54), (.96, .88, .68)),
)


def placed_clumps(crossing):
    # U/V are painted plant centers, radius is the scatter in the reference
    # frame, count sets density, tall scales a clump, and species sets accents.
    if crossing:
        return ((.047, .97, .046, 14, 1.23, 1), (.13, .975, .055, 18, 1.05, 1),
                (.91, .98, .075, 19, 1.21, 0), (.975, .92, .060, 12, 1.38, 1),
                (.235, .604, .032, 10, .61, 0), (.368, .616, .06, 15, .58, 1),
                (.562, .614, .075, 15, .86, 1), (.76, .612, .065, 14, .86, 1),
                (.44, .634, .04, 12, .87, 0), (.64, .64, .04, 11, .94, 1),
                (.92, .604, .055, 13, .67, 0))
    return ((.038, .998, .046, 12, 1.29, -1), (.70, .998, .044, 9, 1.52, 1),
            (.769, .918, .053, 16, 2.07, 1), (.87, .869, .050, 20, 1.86, 0),
            (.93, .744, .061, 17, 1.52, 0), (.787, .806, .055, 16, 1.59, 1),
            (.914, .652, .048, 16, .91, 1), (.971, .452, .040, 11, .56, 1),
            (.054, .613, .056, 12, .92, 1), (.189, .537, .036, 12, .75, 1),
            (.293, .453, .037, 14, .87, 0), (.444, .427, .038, 13, .81, 0),
            (.53, .407, .036, 10, .48, 1), (.923, .407, .03, 9, .47, 1))


def build_vegetation(crossing, depth_at):
    random = Random(36745 if crossing else 8507)
    data = bytearray()
    all_vertices = []
    all_colors = []
    wind = []
    collection = bpy.data.collections.new("Crossing plants" if crossing else "Briar Road plants")
    bpy.context.scene.collection.children.link(collection)
    if crossing:
        collection.hide_render = True
        collection.hide_viewport = True

    def expose(start):
        vertices = all_vertices[start:]
        colors = all_colors[start:]
        faces = [(i, i + 1, i + 2) for i in range(0, len(vertices), 3)]
        mesh = bpy.data.meshes.new("Painted verge clump")
        mesh.from_pydata(vertices, [], faces)
        mesh.update()
        # Preserve wind pivots and stiffness in the editable master as well
        # as the game buffer. The stage checker can compare the two directly.
        roots = mesh.attributes.new("Wind root", "FLOAT_VECTOR", "POINT")
        for value, (root, _) in zip(roots.data, wind[start:]):
            value.vector = root
        bends = mesh.attributes.new("Wind weight", "INT", "POINT")
        for value, (_, weight) in zip(bends.data, wind[start:]):
            value.value = weight
        paint = mesh.color_attributes.new(name="Plant color", type="BYTE_COLOR", domain="POINT")
        for value, color in zip(paint.data, colors):
            value.color_srgb = (*color, 1)
        plant = bpy.data.objects.new("Painted verge clump", mesh)
        plant["stage_vegetation"] = True
        collection.objects.link(plant)
        mat = bpy.data.materials.get("Verge colors")
        if mat is None:
            mat = bpy.data.materials.new("Verge colors")
            mat.use_nodes = True
            graph = mat.node_tree
            tint = graph.nodes.new("ShaderNodeVertexColor")
            tint.layer_name = "Plant color"
            emission = graph.nodes.new("ShaderNodeEmission")
            graph.links.new(tint.outputs["Color"], emission.inputs["Color"])
            graph.links.new(emission.outputs["Emission"], graph.nodes.get("Material Output").inputs["Surface"])
        mesh.materials.append(mat)

    def tip(point):
        return max(0, min(255, round(point * 255)))

    def triangle(root, height, points, colors):
        for point, color in zip(points, colors):
            weight = tip((point.z - root.z) / max(.001, height))
            data.extend(struct.pack("<5f4B", *point, root.x, root.y, *map(tip, color), weight))
            wind.append((tuple(root), weight))
            all_vertices.append(tuple(point))
            all_colors.append(color)

    def blade(root, angle, height, lean, width, tones):
        axis = Vector((cos(angle), sin(angle), 0))
        broad = Vector((-sin(angle), cos(angle), 0))
        mid = root + Vector((0, 0, height * .58)) + axis * lean * .34
        end = root + Vector((0, 0, height)) + axis * lean
        low_left, low_right = root - broad * width * .43, root + broad * width * .43
        mid_left, mid_right = mid - broad * width * .70, mid + broad * width * .59
        triangle(root, height, (low_left, low_right, mid_left), (tones[0], tones[0], tones[1]))
        triangle(root, height, (mid_left, low_right, mid_right), (tones[1], tones[0], tones[2]))
        triangle(root, height, (mid_left, mid_right, end), (tones[1], tones[2], tones[2]))

    def flower(root, height, angle, radius, kind):
        tone = FLOWERS[kind]
        blade(root, angle, height, height * .19, radius * .13, PALETTES[2])
        stem = root + Vector((cos(angle) * height * .18, sin(angle) * height * .18, height * .98))
        broad = Vector((cos(angle + 1.5), sin(angle + 1.5), .12))
        vertical = Vector((-.25 * sin(angle), .25 * cos(angle), .97))
        for petal in range(5):
            r = angle + petal * 2 * pi / 5
            along = broad * cos(r) + vertical * sin(r)
            across = broad * -sin(r) + vertical * cos(r)
            center = stem + along * (radius * .7)
            left, right = center - across * radius * .33, center + across * radius * .33
            tip = stem + along * radius
            triangle(root, height, (stem, left, right), (tone[0], tone[1], tone[2]))
            triangle(root, height, (right, left, tip), (tone[2], tone[1], tone[2]))
        triangle(root, height, (stem + broad * radius * .30, stem - broad * radius * .25,
                                stem + vertical * radius * .33), ((.76, .52, .12), (.88, .69, .24), (.95, .76, .20)))

    for u, v, radius, count, tall, kind in placed_clumps(crossing):
        start = len(all_vertices)
        for j in range(count):
            theta = random.uniform(0, 2 * pi)
            offset = random.uniform(.08, 1)
            px = u + radius * cos(theta) * offset
            py = v + .49 * ASPECT * radius * sin(theta) * offset
            depth = depth_at(px, py) if not crossing else 6.05 - 1.73 * py
            # Keep roots slightly in front of the painted surface. Vertical stems
            # cast a profile across the sculpted verge when the orbit reveals it.
            root = Vector(((px - .5) * depth, depth - .065, (.5 - py) * depth / ASPECT))
            h = random.uniform(.054, .151) * tall
            tones = PALETTES[(j + (u > .67)) % 3]
            for _ in range(2):
                a = theta + random.uniform(-2.1, 2.1)
                blade(root, a, h * random.uniform(.5, 1.2), h * random.uniform(.22, 1.18),
                      h * random.uniform(.055, .155), tones)
            if kind >= 0 and j % (4 if kind else 5) == 0:
                flower(root, h * 1.24, theta, .020 * tall, kind)
        expose(start)

    # Nearby leaves drift across the distant painted bough as the camera orbits.
    canopy = (
        (.06, -.035, .12, 16, 2.94), (.24, -.034, .13, 13, 3.14),
        (.43, -.022, .078, 12, 3.27), (.69, -.070, .093, 14, 3.39),
        (.90, .023, .108, 17, 3.20)
    )
    for u, v, radius, count, depth in canopy:
        start = len(all_vertices)
        for j in range(count):
            a = random.uniform(0, 2 * pi)
            scatter = random.uniform(.12, .95) * radius
            x = (u - .5 + sin(a) * scatter) * depth
            z = (.5 - v - cos(a) * scatter * .62) * depth / ASPECT
            root = Vector((x, depth + random.uniform(-.28, .24), z))
            end = root + Vector((sin(a) * .14, -.065, -random.uniform(.10, .23)))
            axis = end - root
            cross = Vector((cos(a) * .06, random.uniform(-.07, .07), sin(a) * .025))
            side_a, side_b = root + axis * .42 + cross, root + axis * .70 - cross
            vein = root + axis * .48 + Vector((0, -.02, 0))
            low, mid, high = PALETTES[(j+int(u*11)) % 3]
            pivot = root - Vector((0, 0, .19))
            triangle(pivot, .22, (root, vein, side_a), (low, mid, high))
            triangle(pivot, .22, (root, side_b, vein), (low, low, mid))
            triangle(pivot, .22, (side_a, vein, end), (high, mid, mid))
            triangle(pivot, .22, (vein, side_b, end), (mid, low, mid))
        expose(start)

    return base64.b64encode(data).decode("ascii")
