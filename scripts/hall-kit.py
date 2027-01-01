"""Blender --background --factory-startup --python scripts/hall-kit.py
Bake one arch and its brazier. Distances are metres, +Z is up in Blender.
No textures or outside files. Runtime translates three instances of this mesh.
"""
from pathlib import Path
import math
import json
import bpy

def kit():
    pieces=[]
    def prism(points,y,d,material):
        n=len(points)
        verts=[(x,z,h) for z in (y,y+d) for x,h in points]
        faces=[list(range(n)),list(range(n,2*n))[::-1]]
        faces += [[i,i+n,n+(i+1)%n,(i+1)%n] for i in range(n)]
        mesh=bpy.data.meshes.new('wick')
        mesh.from_pydata(verts,[],faces)
        mesh.update()
        assert not mesh.validate()
        obj=bpy.data.objects.new('stone.'+str(material),mesh)
        bpy.context.collection.objects.link(obj)
        # Visible front and edge faces, with a shared local vertex table.
        pieces.append([material,[[round(n,4) for n in (v.co.x,v.co.z,-v.co.y)] for v in mesh.vertices],
                       [list(p.vertices) for p in mesh.polygons if p.index!=1]])
    def block(x,y,z,w,h,d,m):
        prism([(x-w/2,y),(x+w/2,y),(x+w/2,y+h),(x-w/2,y+h)],z,d,m)
    def arc(a,r):
        return math.cos(a)*r,1.84+math.sin(a)*r
    for i in range(13):
        a=math.pi*i/13
        b=a+math.pi/13-.013
        k=i==6
        radius=.94 if k else 1.04
        prism([arc(a,radius),arc(a,1.474),arc(b,1.474),arc(b,radius)],-.08 if k else .03,.4,4 if k else i%3)
    for sign in (-1,1):
        x=sign*1.255
        for i in range(6):
            block(x,i*.30,0.02,.396,.287,.42,i%3)
        for h in [0,.2,1.57,1.73]:
            block(x,h,-.045,.472,.11,.52,3)
        block(x,.36,-.01,.05,1.15,.03,4)
    for y,w,h,m in [(0,1.10,.13,2),(.13,.94,.1,3),(.23,.72,.58,1),(.81,.86,.09,4),(.9,1,.13,2),(1.03,.92,.06,4)]:
        block(0,y,-.52-w/2,w,h,w,m)
    for y in [.32,.43,.54,.65]:
        block(0,y,-.9,.16,.05,.03,4)
    return pieces

bpy.ops.wm.read_factory_settings(use_empty=True)
data=kit()
path=Path(__file__).resolve().parent.parent/'src/game/render/hall-kit.generated.ts'
path.write_text('// Regenerate with Blender and scripts/hall-kit.py.\nexport const hallKit: [number, number[][], number[][]][] = '+json.dumps(data,separators=(',',':'))+';\n',encoding='utf-8')
print('Hall of Wicks',len(data),'pieces',sum(len(p[2]) for p in data),'faces')
