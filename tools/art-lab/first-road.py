"""Build the four keepsakes from geometry. Run via Blender 4.3 in background
with '-- <output directory>'. One Blender unit is one source design unit.
All objects use a common light rig and target-specific downsample at runtime.
"""
import sys
from pathlib import Path
from math import sin, cos, tau, pi, radians
import bpy
from mathutils import Vector

out = Path(sys.argv[sys.argv.index('--')+1]).resolve()
out.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 24
scene.cycles.use_denoising = False
scene.render.film_transparent = True
scene.render.resolution_percentage = 100
scene.render.resolution_x = scene.render.resolution_y = 224
scene.render.image_settings.color_mode = 'RGBA'
scene.view_settings.view_transform = 'Standard'
scene.world = bpy.data.worlds.new('Cloudless')
scene.world.color = (.26,.32,.48)
cam = bpy.data.cameras.new('Paper theatre')
cam.type = 'ORTHO'
cam.ortho_scale = 64
scene.camera = bpy.data.objects.new('Stage',cam)
scene.collection.objects.link(scene.camera)
def face(obj, target):
    obj.rotation_euler = (Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()
scene.camera.location = (0,-210,72)
face(scene.camera,(0,0,31))
def sun(name,xyz,power,rgb):
    lamp = bpy.data.lights.new(name,'SUN')
    lamp.energy = power
    lamp.color = rgb
    lamp.angle = .14
    ob = bpy.data.objects.new(name,lamp)
    scene.collection.objects.link(ob)
    ob.location = xyz
    face(ob,(0,0,0))
sun('Sunlit clearing',(-5,-6,7),3.7,(1,.88,.69))
sun('Blue skylight',(5,-2,4),1.16,(.61,.78,1))
sun('Gilt edge',(1,5,4),2.2,(1,.83,.45))

def mat(name, rgb, metal=0, emission=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    surface = m.node_tree.nodes.get('Principled BSDF')
    color = (*[(v/255)**2.2 for v in bytes.fromhex(rgb)], 1)
    for prop,val in [('Base Color',color),('Metallic',metal),('Roughness',.55),
                     ('Emission Color',color),('Emission Strength',emission)]:
        surface.inputs[prop].default_value = val
    return m
ebony = mat('Oak heart','351a22')
oak = mat('Cherry oak','924322')
bronze = mat('Bronze','a95326',.44)
gold = mat('Old gold','ffa43c',.46)
sunlit = mat('Leaf gold','ffe282',.33)
ink = mat('Under eaves','161428')
blue = mat('Lapiz','1c3966',.42)
slate = mat('Bright slate','2d4d81',.38)
petrol = mat('Oxidised','187580',.31)
gem = mat('Green glass','27e6bd',.21,.38)
amber = mat('Lamplight','ff9820',.15,1.8)
spark = mat('Core','ffe875',0,2.6)
wine = mat('Wool','ae2134')
stone = mat('Sandstone','967e66')
dark = mat('Basalt','443949')

def finish(ob,material,bevel=0):
    ob.name = material.name
    ob.data.materials.append(material)
    if bevel:
        b = ob.modifiers.new('Light catching edge','BEVEL')
        b.width, b.segments = bevel, 1
    return ob

def bar(a,b,r,m,top=None,n=10):
    d = Vector(b)-Vector(a)
    bpy.ops.mesh.primitive_cone_add(vertices=n, radius1=r, radius2=r if top is None else top,
                                   depth=d.length,location=(Vector(a)+Vector(b))/2)
    ob = bpy.context.object
    ob.rotation_euler = d.to_track_quat('Z','Y').to_euler()
    return finish(ob,m)
def drum(x,y,z,low,high,h,m,n=20):
    return bar((x,y,z),(x,y,z+h),low,m,high,n)
def cut(p,r,m,scale=(1,1,1)):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,radius=r,location=p)
    bpy.context.object.scale = scale
    return finish(bpy.context.object,m)
def block(p,s,m,bevel=.28):
    bpy.ops.mesh.primitive_cube_add(size=1, location=p)
    ob = bpy.context.object
    ob.dimensions = s
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    return finish(ob,m,bevel)
def ring(p,r,w,m):
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=w, major_segments=40,minor_segments=8,
                                    rotation=(pi/2,0,0),location=p)
    return finish(bpy.context.object,m)
def chain(points,r,m):
    for a,b in zip(points,points[1:]):
        bar(a,b,r,m)
def lantern(x,y,z,k):
    for h,r,q,d,m in [(0,2,4,2,bronze),(2,4,3,.9,gold),(2.9,3.3,4.5,8,amber),
                      (10.9,5,5,1,ebony),(11.9,6,2,3,blue),(14.9,2,1,1.5,gold)]:
        drum(x,y,z+h*k,r*k,q*k,d*k,m,8)
    cut((x,y-3.5*k,z+7*k),1.6*k,spark,(1,.5,2.2))
    for d in [-1,1]:
        bar((x+2.6*k*d,y-2.1*k,z+2*k),(x+3.4*k*d,y-2.8*k,z+11*k),.6*k,bronze)
def finial(x,y,z):
    drum(x,y,z,3,1.6,3,gold)
    cut((x,y,z+4),1.85,sunlit)
    drum(x,y,z+5,1.6,0,5,sunlit,6)

def belfry():
    block((0,0,6),(34,15,6),ebony)
    for z,m in [(5,bronze),(7,gold),(9,ink)]:
        block((0,0,z),(39,19,1.5),m)
    # Two pairs of pillars with gilt capitals, lintels and knee braces.
    for side in (-1,1):
        x = side*13
        for y in (-5,5):
            block((x,y,20),(4,4,24),oak)
            block((x+side*1.3,y-2,20),(1,1,22),ebony)
            for z,m in [(10,bronze),(12,gold),(27,gold),(29,bronze)]:
                block((x,y,z),(5.8,5.8,1.65),m)
            bar((x,y,21),(side*6,y,30),1.65,bronze)
            bar((x,y,21),(side*21,y,29),1.6,oak)
        bar((side*22,-5,23),(side*22,-5,31),.48,sunlit)
        lantern(side*22,-5,14,.68)
    # Cast bell, flared lip and clapper.
    cut((0,-.6,12),1.9,bronze)
    for z,a,b,h,m in [(13,9,9,1,ebony),(14,9,7,2,gold),(16,7,5,7,bronze),
                      (18,6.6,6.6,1,gold),(23,5,3,2,gold),(25,2,2,5,ebony)]:
        drum(0,-1,z,a,b,h,m)
    block((0,-6.7,21),(3,.8,3),sunlit).rotation_euler[1]=pi/4
    for z,w,m in [(30,40,ebony),(32,46,bronze),(33,50,gold)]:
        block((0,0,z),(w,19,1.8),m)
    # Curved overlapping tiles with kicked tips, behind the gilded ridge.
    for i in range(-10,11):
        x = 2.55*i
        v = abs(i)/10
        lift = 9*(1-v)**2+3*v**7
        for j in range(4):
            y = -11+4*j
            z = 34+lift+j*1.55
            bar((x,y,z),(x,y+5,z+1.95),1.55,blue if j%2==0 else slate,1.36)
        cut((x,-11.3,34+lift),1.17,gold if i%5==0 else slate)
    for side in (-1,1):
        chain([(side*i*2.55,-12,32+9*(1-i/10)**2+3*(i/10)**7) for i in range(11)],.85,bronze)
        finial(side*25,0,38)
    finial(0,0,49)

def pendant():
    # Riveted brass and verdigris orrery suspended from the oak.
    for r,w,m in [(19,2,ebony),(19,1.35,gold),(15,.77,bronze),(10,1.25,petrol),(7,.8,sunlit)]:
        ring((0,0,32),r,w,m)
    for i in range(16):
        t = tau*i/16
        def point(r,y=0):
            return (sin(t)*r,y,32+cos(t)*r)
        bar(point(18),point(26 if i%4==0 else 22),1.8,bronze if i%2 else gold,.05,6)
        cut(point(19,-1.65),1.15,sunlit)
        if i%2==0:
            a=point(9)
            for d in [-1,1]:
                b=(17*sin(t+d*pi/8),0,32+17*cos(t+d*pi/8))
                bar(a,b,.8,gold)
    cut((0,0,32),6.6,gem,(1,.66,1.16))
    cut((-1.5,-4,34),1.7,spark)
    for d in [-1,1]:
        chain([(d*15,0,45),(d*23,0,46),(d*31,1,57)],.8,bronze)
        bar((d*15,0,21),(d*15,0,11),.6,gold)
        cut((d*15,0,10),1.9,amber,(1,1,1.5))
    cut((0,0,5),2.4,gem,(1,1,1.7))

def beacon():
    for z,a,b,h,m in [(2,15,14,3,dark),(5,13,11,4,stone),(9,10,10,2,ebony),(11,9,6,4,bronze),
                      (15,7,7,2,gold),(17,5.5,5,9,petrol),(25,7,10,3,bronze),(27,11,11,2,ink)]:
        drum(0,0,z,a,b,h,m,8)
    lantern(0,0,26,1.64)
    for d in (-1,1):
        chain([(d*6,0,25),(d*12,0,36),(d*18,0,43)],1.4,bronze)
        cut((d*17,0,42),1.85,gold)
        bar((d*16,0,42),(d*16,0,31),.57,gold)
        drum(d*16,0,24,1.55,.9,8,wine)
    finial(0,0,51)
    block((0,-5.7,21),(5,.9,5),gold).rotation_euler[1]=pi/4
    cut((0,-6.2,21),1.76,gem)
    bar((0,0,29),(0,0,48),1,spark)

def milestone():
    # Pitched roof and the northern fork cut into its trail shield.
    for z,a,b,h,m in [(2,15,14,4,dark),(6,12,10,5,stone),(11,10,9,3,ebony)]:
        drum(0,0,z,a,b,h,m,8)
    block((0,0,28),(8,7,32),oak)
    block((0,-4,32),(26,6,26),ebony,1.8)
    block((0,-7,32),(23,1.5,24),gold)
    block((0,-8,32),(20,1,22),petrol)
    for d in [-1,1]:
        for i in range(-2,3):
            bar((0,i*3,51),(d*19,i*3,42),2,slate if i%2 else blue)
        bar((0,-9,51),(d*20,-9,42),1.4,bronze)
        bar((0,-10,39),(d*7,-10,32),1.9,sunlit)
        cut((d*9,-9,23),1,gold)
    block((0,-10,32),(3.6,2,14),sunlit)
    finial(0,0,51)
    chain([(0,-7,22),(3,-9,19),(12,-5,14),(16,-4,17)],1.5,wine)
    lantern(-17,-4,27,.82)

for name, build in [('milestone',milestone),('belfry',belfry),('pendant',pendant),('beacon',beacon)]:
    build()
    bpy.ops.wm.save_as_mainfile(filepath=str(out/(name+'.blend')),compress=True)
    scene.render.filepath = str(out/(name+'.png'))
    bpy.ops.render.render(write_still=True)
    for ob in list(scene.objects):
        if ob.type=='MESH':
            bpy.data.objects.remove(ob,do_unlink=True)
