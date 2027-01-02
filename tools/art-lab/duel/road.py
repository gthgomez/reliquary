"""Build the two camera-mapped Briar Road sets. Blender 4.3, from repository root:
blender -b --factory-startup -P tools/art-lab/duel/road.py -- /tmp/road.blend
The game only ships the triangle coordinates. Coordinates are in camera space,
Blender +Y forward, Z up. Each setup is locked to a different painting.
"""
import bpy
import json
import sys
from math import cos, sin, pi
from pathlib import Path

bpy.ops.wm.read_factory_settings(use_empty=True)
sets = []
for side, name in enumerate(('briar-road', 'crossing')):
    scene = bpy.context.scene if not side else bpy.data.scenes.new(name)
    scene.name = name
    scene.render.resolution_x, scene.render.resolution_y = 1600, 900
    lens = bpy.data.cameras.new(name)
    lens.lens, lens.sensor_width = 36, 36
    cam = bpy.data.objects.new('Road camera', lens)
    cam.rotation_euler.x = pi/2
    scene.collection.objects.link(cam)
    scene.camera = cam
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    nodes = material.node_tree.nodes
    texture = nodes.new('ShaderNodeTexImage')
    texture.image = bpy.data.images.load(str(Path('public/game/cinema',name+'.webp').resolve()))
    texture.image.pack()
    emission = nodes.new('ShaderNodeEmission')
    material.node_tree.links.new(texture.outputs[0], emission.inputs[0])
    material.node_tree.links.new(emission.outputs[0], nodes.get('Material Output').inputs[0])
    stream = []
    def surface(title, points, faces):
        xyz = [((x-.5)*d,d,(.5-y)*d*9/16) for x,y,d in points]
        mesh = bpy.data.meshes.new(title)
        mesh.from_pydata(xyz, [], faces)
        uv = mesh.uv_layers.new()
        for loop in mesh.loops:
            x,y,_ = points[loop.vertex_index]
            uv.data[loop.index].uv = x, 1-y
        obj = bpy.data.objects.new(title, mesh)
        scene.collection.objects.link(obj)
        mesh.materials.append(material)
        mesh.calc_loop_triangles()
        for tri in mesh.loop_triangles:
            for index in tri.vertices:
                stream.extend(round(v,6) for v in mesh.vertices[index].co)
    surface('Valley', [(0,0,32),(1,0,32),(1,1,32),(0,1,32)],[(0,1,2,3)])
    seam = .635 if side else .52
    # Floor is horizontal below the lens. The sloped rear section rises to the arch.
    surface('Cart track',[(x,v,d) for v,d in [(seam,5),(.81,2.15),(1,1.333)] for x in (0,1)],
            [(0,1,3,2),(2,3,5,4)])
    for bank in (0,1):
        def u(x): return 1-x if bank else x
        surface('Oak bank',[(u(x),v,d) for x,v,d in [(0,0,3.4),(.12,0,3.9),(.085,.37,3.6),(.18,seam,3.35),(0,seam,3.1)]],[(0,1,2,3,4)])
    cx,top,base,r = (.522,.402,.55,.055) if side else (.591,.272,.37,.043)
    outer=r+.023
    for bank in (-1,1):
        edge = cx+bank*outer
        stop = .30 if bank<0 else .89
        surface('Stonework',[(edge,top,4.6),(stop,top+.1,4.2),(stop,seam,4.2),(edge,base,4.6)],[(0,1,2,3)])
    curve = [(cx-r,base,4.6),(cx-outer,base,4.6)]
    for i in range(17):
        a = i*pi/16
        curve.extend((cx-cos(a)*rad,top-sin(a)*rad*16/9,4.6) for rad in (r,outer))
    curve.extend([(cx+r,base,4.6),(cx+outer,base,4.6)])
    surface('Rose arch',curve,[(i,i+1,i+3,i+2) for i in range(0,len(curve)-2,2)])
    sets.append(stream)
Path('src/game/render/road-mesh.generated.ts').write_text(
    '// Blender camera-space triangles. Regenerate with tools/art-lab/duel/road.py.\nexport const roadSets = '+
    json.dumps(sets, separators=(',',':'))+';\n')
bpy.ops.wm.save_as_mainfile(filepath=sys.argv[sys.argv.index('--')+1])
