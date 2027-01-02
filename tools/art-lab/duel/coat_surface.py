"""Join intersecting coat masses while preserving vertex colors and skin weights.

Work in the bind pose. Only pass closed coat surfaces, leaving facial features,
paw contacts and narrow appendages on their original authored topology.
"""

from math import sin

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def barycentric(point, a, b, c):
    u, v, p = b - a, c - a, point - a
    uu, uv, vv = u.dot(u), u.dot(v), v.dot(v)
    up, vp = u.dot(p), v.dot(p)
    area = uu * vv - uv * uv
    if area < 1e-12:
        return (1, 0, 0)
    t = max(0, min(1, (vv * up - uv * vp) / area))
    s = max(0, min(1-t, (uu * vp - uv * up) / area))
    return (1-t-s, t, s)


def joined_coat(points, faces, colors, weights, coat_faces, voxel, target, finish):
    """Fuse lumps, smooth the new creases and sample the original artist values."""
    authored = [Vector(p) for p in points]
    fused_polygons = [faces[i] for i in coat_faces]
    coat_ids = sorted({j for f in fused_polygons for j in f})
    shell_points = [authored[j] for j in coat_ids]
    remap = {j: k for k, j in enumerate(coat_ids)}
    shell_faces = [tuple(remap[j] for j in f) for f in fused_polygons]
    shell = bpy.data.meshes.new("Coat union source")
    shell.from_pydata(shell_points, [], shell_faces)
    shell.validate()
    shell.update()
    shell.calc_loop_triangles()
    triangles = [tuple(t.vertices) for t in shell.loop_triangles]
    tree = BVHTree.FromPolygons(shell_points, triangles, all_triangles=True)
    body = bpy.data.objects.new("Coat union", shell)
    bpy.context.collection.objects.link(body)
    bpy.context.view_layer.objects.active = body
    body.select_set(True)
    shell.remesh_voxel_size = voxel
    shell.use_remesh_preserve_volume = True
    bpy.ops.object.voxel_remesh()
    soft = body.modifiers.new("Blend around shoulders and haunches", "SMOOTH")
    soft.factor, soft.iterations = .69, 7
    bpy.ops.object.modifier_apply(modifier=soft.name)
    body.data.calc_loop_triangles()
    reduction = body.modifiers.new("Keep the silhouette, remove excess interior density", "DECIMATE")
    reduction.ratio = min(1, target / len(body.data.loop_triangles))
    bpy.ops.object.modifier_apply(modifier=reduction.name)
    if shell.users == 0 and shell != body.data:
        bpy.data.meshes.remove(shell)
    body.data.calc_loop_triangles()

    kept = [f for i, f in enumerate(faces) if i not in coat_faces]
    ids = sorted({j for f in kept for j in f})
    remap = {j: k for k, j in enumerate(ids)}
    out_p = [authored[i] for i in ids]
    out_c = [colors[i] for i in ids]
    out_w = [weights[i] for i in ids]
    out_f = [tuple(remap[j] for j in f) for f in kept]
    base = len(out_p)

    for v in body.data.vertices:
        nearest, _, face, distance = tree.find_nearest(v.co)
        matches = [(nearest, None, face, distance)]
        if distance > voxel*.45:
            matches = tree.find_nearest_range(v.co, distance+voxel*1.22)
        pigment = Vector((0, 0, 0, 0))
        skin = {}
        area = 0.
        for sample, _, i, d in matches:
            triangle = triangles[i]
            contribution = (1 - min(1, (d-distance) / (voxel*1.22))) ** 2
            coeffs = barycentric(sample, *(shell_points[j] for j in triangle))
            for j, c in zip(triangle, coeffs):
                k = coat_ids[j]
                weight = c * contribution
                pigment += Vector(colors[k]) * weight
                for bone, value in weights[k].items():
                    skin[bone] = skin.get(bone, 0) + weight * value
                area += weight
        top = sorted(skin, key=lambda k: (-skin[k], k))[:4]
        total = sum(skin[k] for k in top)
        painted, offset = finish(v.co, v.normal, pigment / area)
        out_p.append(v.co + v.normal * offset)
        out_c.append(tuple(painted))
        out_w.append({k: skin[k] / total for k in top})
    out_f.extend(tuple(base+j for j in f.vertices) for f in body.data.loop_triangles)
    data = body.data
    bpy.data.objects.remove(body, do_unlink=True)
    bpy.data.meshes.remove(data)
    return out_p, out_f, out_c, out_w


def stroke_fields(p, across):
    """Low and high frequency paint marks elongated along the fur grain.

    Use bind coordinates so strokes deform with the rig. Break each band
    into overlapping tapered marks instead of parallel stripes.
    """
    x = p.x + .043 * sin(p.z*5 + p.y*4)
    a = across + .063*sin(x*4.2 + across*8) + .033*sin(x*7.9)
    cross = a*62 + 9*x + 2.4*sin(x*4 + a*7)
    breaks = .5 + .5*sin(x*15 - 17*a + 1.4*sin(8*a))
    highlights = max(0, sin(cross)) ** 3 * breaks
    grooves = max(0, -sin(cross + .55)) ** 2 * (.37 + .63*breaks)
    grain = sin(a*121 + 8.1*x + 1.6*sin(a*26 - 5*x))
    return highlights, grooves, grain
