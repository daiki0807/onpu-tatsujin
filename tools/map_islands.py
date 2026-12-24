"""Blender -b --factory-startup --python-exit-code 1 -P tools/map_islands.py"""
import bpy
from pathlib import Path
from random import Random
from math import pi, cos, sin, tau
from mathutils import Vector
from mathutils.bvhtree import BVHTree

dest=Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
mat=bpy.data.materials.new('Sunset')
mat.use_nodes=True
tree=mat.node_tree
color=tree.nodes.new('ShaderNodeVertexColor')
color.layer_name='Color'
tree.links.new(color.outputs['Color'],tree.nodes.get('Principled BSDF').inputs['Base Color'])
rng=Random(721)
rand=rng.uniform
pick=rng.choice
gold='ffbc46'
red='e43617'
ink='242542'
light='fff1ad'

def face(points,c):
    faces.append(list(range(len(verts),len(verts)+len(points))))
    verts.extend(points)
    colors.append(c)

def tier(x,y,z,w,d,h,c,ratio=1,n=8,dx=0,dy=0):
    def ring(k,t):
        return [(x+dx*t+w*k*cos((2*j+1)*pi/n),y+dy*t+d*k*sin((2*j+1)*pi/n),z+t*h) for j in range(n)]
    a,b=ring(1,0),ring(ratio,1)
    face(b,c)
    for j in range(n):
        face([a[j-1],a[j],b[j],b[j-1]],c)

def box(x,y,z,w,d,h,c,r=1):
    tier(x,y,z,w*.7071,d*.7071,h,c,r,4)

def rock(x,y,z,w,h,c,depth=.86,n=7):
    phase=rand(0,pi)
    a=[]; b=[]
    for j in range(n):
        angle=tau*j/n+phase
        X,Y=w*cos(angle),w*depth*sin(angle)
        a.append((x+X,y+Y,z))
        b.append((x+X*.72,y+Y*.72,z+h*rand(.58,.88)))
    for j in range(n):
        face([a[j-1],a[j],b[j],b[j-1]],c)
        face([b[j-1],b[j],(x,y,z+h)],c)

def lantern(x,y,z,r,c):
    tier(x,y,z-r*.86,r*.6,r*.6,r*.53,c,1.68)
    tier(x,y,z-r*.33,r,r,r*.84,c)
    tier(x,y,z+r*.51,r,r,r*.43,c,.67)
    for dz in [-.99,.91]:tier(x,y,z+dz*r,.57*r,.57*r,.16*r,ink)
    lamps.append((x,y,z,r))

def roof(x,y,z,w,d,h,c):
    # Raised corners, gold drip edge and indigo ridge tiles.
    for side in [-1,1]:
        for j in range(10):
            def curve(k,t):
                u=k/5-1
                return (x+u*w*(1-.47*t),y-side*d*(1-t),z+h*t+.19*h*u**4*(2-t))
            a,b=curve(j,0),curve(j+1,0)
            v=curve(j+1,1);u=curve(j,1)
            f=[a,b,v,u]
            face(f if side==1 else f[::-1],c if j%2 else '34466a')
            face([a,b,(b[0],b[1],b[2]-.05),(a[0],a[1],a[2]-.05)],gold)
        face([(x+side*w,y-d,z+.38*h),(x+side*w,y+d,z+.38*h),(x+side*w*.53,y,z+1.19*h)],c)
    box(x,y,z+h,1.34*w,.1,.085,ink)
    for s in [-1,1]:box(x+s*w*.6,y,z+h+.05,.11,.1,.105,gold,.65)

def gate(x,y):
    for s in [-1,1]:
        X=x+s*.72
        tier(X,y,0,.117,.117,1.49,red,.89,10)
        tier(X,y,0,.16,.16,.19,ink)
        tier(X,y,.18,.135,.135,.05,gold)
        tier(X,y,1.32,.16,.16,.12,'a82216')
        lantern(x+s*.99,y-.04,.92,.117,'ffae39')
    box(x,y,1.04,2.24,.16,.12,red)
    box(x,y-.1,1.09,.24,.06,.34,gold)
    box(x,y-.14,1.11,.18,.03,.30,ink)
    for j in range(12):
        def beam(k,z,side):
            u=k/6-1
            return (x+1.31*u,y+side*.19,z+.19*u**4)
        for z,dz,c in [(1.42,.13,red),(1.55,.045,gold),(1.595,.10,ink)]:
            face([beam(j,z,-1),beam(j+1,z,-1),beam(j+1,z+dz,-1),beam(j,z+dz,-1)],c)
        face([beam(j,1.695,-1),beam(j+1,1.695,-1),beam(j+1,1.695,1),beam(j,1.695,1)],ink)

def house(x,y,z,w,h,c,wall):
    box(x,y,z,w,w*.65,h,wall)
    for j in [-2,-1,0,1,2]:
        box(x+j*w*.17,y-w*.33,z+h*.18,w*.115,.045,h*.61,light if j%2 else 'ff9c33')
        box(x+j*w*.17,y-w*.35,z+h*.18,.022,.04,h*.61,ink)
    for s in [-1,1]:box(x+s*.48*w,y-w*.33,z,.067,.08,h,red)
    roof(x,y,z+h,w*.68,w*.49,.22*w,c)

def tree(x,y,h,cherry):
    tier(x,y,0,.112,.11,h,'72392e',.54)
    if cherry:
        for j in range(5):
            dx,dy=.43*cos(j*2.4),.31*sin(j*2.4)
            tier(x,y,h*.36,.07,.07,.55*h,'552736',.58,6,dx,dy)
            for k in range(4):
                rock(x+dx+rand(-.22,.22),y+dy+rand(-.18,.18),h*.77+rand(-.17,.35),rand(.27,.46),rand(.35,.61),pick(['ff7395','ffa2b7','ffb6c5','ffdee4']))
    else:
        for j in range(3):
            tier(x,y,h*(.28+j*.23),.46-j*.07,.4-j*.05,h*.49,pick(['158263','2aa867','3d9047']),.05,8)

def garden(i):
    land=['87b744','bf6041','49873a','34b5c1','837eb3','44437d'][i]
    stone=['756464','947863','576577','446b79','777299','353266'][i]
    tier(0,0,-.56,1.78,1.36,.48,stone,1.09,24)
    tier(0,0,-.10,1.96,1.5,.11,land,.95,28)
    for j in range(34):
        a=tau*j/34
        x,y=1.91*cos(a),1.46*sin(a)
        r=rand(.23,.43)
        rock(x,y,-.58,r,rand(.48,.8),pick([stone,stone,'717087','afa194' if i<4 else '524d80']))
        if j%3==0:
            rock(x*1.16,y*1.18,-.59,r*.58,rand(.13,.39),stone)
        if i<3 and (abs(x)>.64 or y>0):
            rock(x*.92,y*.92,-.045,r*.88,rand(.17,.36),pick(['77b62f','3b903e','aabe42']))
    for j in range(6):
        box(.08*sin(j),-1.43+j*.386,.016,.68,.34,.05,pick(['e8c08b','f6d9ac','c4ac96']))
    for j in range(4):
        box(0,-1.49-j*.121,-.09-j*.104,.82,.16,.148,'bfa891')
    if i!=3:
        for s in [-1,1]:
            for k in range(3):
                box(s*.45,-1.035+.31*k,.04,.084,.11,.266,red)
                box(s*.45,-1.035+.31*k,.30,.096,.12,.057,gold)
            box(s*.45,-.72,.227,.07,.82,.06,red)
    if i==0:
        for s in [-1,1]:tree(s*1.3,.54,1.15,True)
        house(0,.84,0,1.36,.69,ink,red)
        gate(0,-.52)
    if i==1:
        for j in [-1,0,1]:
            x,y=j*1.16,.68-.56*j*j
            house(x,y,.015,1.04,.83,['b02639','116971','b02639'][j+1],red)
            box(x,y-.45,.24,1.03,.28,.14,'772835')
            for k in range(5):box(x+(k-2)*.205,y-.405,.62,.19,.12,.23,'ff5722' if k%2 else 'fff1bc')
            for s in [-1,1]:lantern(x+s*.48,y-.57,.61,.12,'ff5722')
        for s in [-1,1]:tier(s*1.73,-.47,0,.04,.04,1.93,ink)
        for j in range(11):
            x=(j-5)*.32
            z=1.36+.19*x*x
            box(x,-.47,z+.15,.34,.018,.031,ink)
            lantern(x,-.47,z,.144,light if j%2 else 'ff5c1a')
    if i==2:
        for j in range(18):
            a=-1.15+j*.3
            x,y=1.44*cos(a),1.04*sin(a)
            h=rand(1.2,2.13)+y*.42
            for k in range(4):
                tier(x,y,k*h/4,.068,.068,h/4,pick(['7cae2a','38873a','bbd550']),.91,6)
                tier(x,y,k*h/4,.083,.083,.032,'cdf578',1,6)
            for k in range(9):
                b=k*2.4
                dx,dy=.53*cos(b),.49*sin(b)
                z=h+rand(-.32,.06)
                face([(x,y,z),(x+dx*.45-.18*dy,y+dy*.45+.18*dx,z+.15),(x+dx,y+dy,z+.04),(x+dx*.45+.18*dy,y+dy*.45-.18*dx,z+.1)],pick(['58c842','a0e342','11613c','289447']))
        for s in [-1,1]:
            tier(s*.66,-.91,0,.115,.112,.41,stone)
            box(s*.66,-.91,.4,.27,.27,.26,light)
            box(s*.66,-.91,.66,.46,.46,.18,ink,.21)
    if i==3:
        for s in [-1,1]:
            tree(1.42*s,.58,1.24,False)
            # Stone lanterns flank the tidal causeway.
            for y in [-.68,.32]:
                x=s*1.18
                tier(x,y,0,.215,.19,.18,'45526b',.73)
                tier(x,y,.18,.078,.078,.24,'afb4bb')
                tier(x,y,.42,.21,.19,.07,'384060')
                lantern(x,y,.61,.13,'ffae39')
                box(x,y,.75,.44,.4,.17,ink,.12)
        gate(0,.25)
        for j in range(12):
            y=-1.54+j*.16
            h=.19+.24*sin(j*pi/11)
            box(0,y,h,1.31,.163,.11,'ac4726')
            for s in [-1,1]:
                box(.6*s,y,h+.39,.067,.2,.072,red)
                if j%3==0:box(.6*s,y,h,.07,.07,.47,red)
    if i>=4:
        wall='ffedc1' if i==4 else '861f34'
        for s in [-1,1]:
            house(s*1.12,.1,.03,.86,.53,ink,wall)
            tree(s*1.32,.64,1.22,False)
        for j in range(3):
            house(0,.22,.55*j,1.77-.37*j,.45,ink if i==4 else '094980',wall)
        tier(0,.22,1.8,.087,.087,.36,gold,.025)
        if i==5:
            for s in [-1,1]:
                # Gilt braziers at the sides of the keep.
                for x,y,z in [(1.52,.28,.61),(1.08,-.91,.36)]:
                    tier(s*x,y,0,.19,.19,z,ink,.68)
                    tier(s*x,y,z*.62,.16,.16,.052,gold)
                    tier(s*x,y,z,.139,.139,.18,'8c4640',1.73)
                    tier(s*x,y,z+.18,.248,.248,.048,gold)
                    tier(s*x,y,z+.228,.201,.201,.025,'5afcff')
                for j in range(3):
                    box(s*.54,.21,1.69+j*.077,.11,.15,.12,gold,.74)
        if i==4:
            for s in [-1,1]:
                x=s*1.62
                tier(x,.09,0,.18,.18,1.1,'38295c',.56)
                tier(x,.09,1.1,.16,.16,.094,gold)
                tier(x,.09,1.18,.102,.102,.36,'fff1ad',.01)
        else:
            # A low arc of moonstone along the shoreline.
            for j in range(16):
                x,y=1.66*cos(j*pi/8),1.18*sin(j*pi/8)
                if abs(x)<.56:continue
                h=rand(.14,.39)
                tier(x,y,0,.13,.12,h,'318bcb',.19,5,.05,.04)

def bake():
    # Per-corner ambient occlusion and key light visibility baked once in Blender.
    bvh=BVHTree.FromPolygons(verts,faces)
    sun=Vector((-.57,-.51,.9)).normalized()
    rays=[Vector((cos(j*2.4),sin(j*2.4),.22+j*.19)).normalized() for j in range(7)]
    values=[]
    for f,c in zip(faces,colors):
        pts=[Vector(verts[k]) for k in f]
        center=sum(pts,Vector())/len(f)
        normal=(pts[1]-pts[0]).cross(pts[2]-pts[0]).normalized()
        if normal.z<-.35:normal.negate()
        base=[int(c[k:k+2],16)/255 for k in (0,2,4)]
        for v in pts:
            p=v.lerp(center,.075)+normal*.009
            occ=sum(1 for r in rays if normal.dot(r)>0 and bvh.ray_cast(p,r,.74)[0] is not None)
            lit=max(0,normal.dot(sun)) if bvh.ray_cast(p,sun,5)[0] is None else 0
            shade=(1-.072*occ)*(.63+.15*normal.z)
            warmth=sum(.36*max(0,1-((p.x-x)**2+(p.y-y)**2+(p.z-z)**2)/(.42**2)) for x,y,z,r in lamps)
            rgb=[min(1,base[j]*(shade*(.83+.16*j)+lit*(.50-.12*j))+warmth*(1-.47*j)) for j in range(3)]
            values.append(tuple(base if c in [light,'5afcff','ff9c33','ffae39'] else rgb)+(1,))
    return values

for i in range(6):
    verts,faces,colors,lamps=[],[],[],[]
    garden(i)
    mesh=bpy.data.meshes.new(f'Stop{i}')
    mesh.from_pydata(verts,[],faces)
    paint=mesh.color_attributes.new(name='Color',type='BYTE_COLOR',domain='POINT')
    for v,c in zip(paint.data,bake()): v.color_srgb=c
    obj=bpy.data.objects.new(mesh.name,mesh)
    bpy.context.collection.objects.link(obj)
    obj.location=((i%3-1)*5,(1-i//3)*5,0)
    mesh.materials.append(mat)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(dest/'map-islands.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(dest.parent/'public/map-islands.glb'),export_format='GLB',export_normals=False)
