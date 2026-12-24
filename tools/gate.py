"""blender -b --factory-startup -P tools/gate.py [-- output_dir]"""
import bpy, sys
from math import sin,cos,tau,pi
from pathlib import Path
from mathutils import Vector

root = Path(__file__).resolve().parent
out = Path(sys.argv[sys.argv.index('--')+1]) if '--' in sys.argv else None
assets = out or (root.parent/'public' if root.name=='tools' else root)
bpy.ops.wm.read_factory_settings(use_empty=True)
v,f,c = [],[],[]
red='ee4629'
dark='392337'
gold='ffc45e'
stone='8d8195'
iron='403351'
glow='ffe493'
paper='fff2c9'

# Rings progress along a positive axis. Vertex AO and lantern spill use world coordinates.
def loft(rings,col):
    n=len(rings[0])
    start=len(v)
    for r in rings:v.extend(r)
    end=len(v)-n
    f.extend([tuple(reversed(range(start,start+n))),tuple(range(end,end+n))])
    c.extend([col,col])
    for a in range(start,end,n):
        for i in range(n):
            b=a+i
            d=a+(i+1)%n
            f.append((b,d,d+n,b+n))
            c.append(col)

def rect(x,y,z,w,d):
    return [(x+i*w/2,y+j*d/2,z) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]

def box(x,y,z,w,d,h,col,t=1):
    loft([rect(x,y,z,w,d),rect(x,y,z+h,w*t,d*t)],col)

def post(x,y,levels,col,n=12,slope=0):
    loft([[(x+z*slope+r*cos(i*tau/n),y+r*sin(i*tau/n),z)
           for i in range(n)] for z,r in levels],col)

# Granite footings and vermilion pillars
for s in (-1,1):
    x=1.36*s
    box(x,0,0,.73,.73,.12,iron)
    box(x,0,.12,.70,.70,.16,stone,.78)
    post(x,0,[(.28,.26),(.35,.26),(.37,.22),(.69,.214)],dark,16,-.04*s)
    post(x,0,[(.66,.218),(.703,.218)],gold,16,-.04*s)
    post(x,0,[(.7,.208),(1.18,.204),(2.55,.19),(3.28,.18)],red,20,-.04*s)
    post(x,0,[(3.22,.18),(3.25,.26),(3.34,.27)],dark,16,-.04*s)
    post(x,0,[(3.235,.2),(3.26,.266)],gold,16,-.04*s)
    box(1.055*s,0,2.91,.078,.22,.09,gold)
    box(s*1.926,0,2.689,.09,.196,.235,dark)
    box(s*1.872,0,2.69,.025,.19,.23,gold)

    # Stone lantern: square plinth, faceted shaft, openwork body and finial
    x,y=2.03*s,-.6
    box(x,y,0,.67,.67,.12,iron)
    box(x,y,.12,.64,.64,.14,stone,.65)
    post(x,y,[(.25,.233),(.3,.218),(.37,.128),(.73,.105),(.8,.19)],stone,8)
    box(x,y,.79,.42,.42,.095,stone,1.38)
    box(x,y,.885,.59,.59,.062,iron)
    box(x,y,.947,.435,.435,.43,glow)
    for i in (-1,1):
        for j in (-1,1):box(x+i*.214,y+j*.214,.945,.058,.058,.435,stone)
        box(x+i*.075,y-.222,.948,.018,.017,.43,dark)
    box(x,y-.224,1.225,.44,.017,.02,dark)
    box(x,y,1.37,.54,.54,.07,stone)
    box(x,y,1.44,.79,.79,.045,iron)
    box(x,y,1.485,.78,.78,.094,stone,.55)
    box(x,y,1.579,.43,.43,.12,iron,.42)
    post(x,y,[(1.69,.075),(1.78,.11),(1.9,.008)],gold,8)

# Curved kasagi and layered cap
box(0,0,2.69,3.85,.18,.22,red)
box(0,0,2.68,3.72,.185,.034,'941d28')
for w,d,z,h,col in [(4.47,.32,3.30,.14,red),(4.69,.385,3.44,.035,gold),
                    (4.85,.46,3.475,.185,dark),(5,.52,3.66,.061,iron)]:
    rings=[]
    for i in range(-10,11):
        x=w*i/20
        b=z+.28*(x/2.5)**4
        rings.append([(x,-d/2,b),(x,d/2,b),(x,d/2,b+h),(x,-d/2,b+h)])
    loft(rings,col)
box(0,0,2.89,.22,.195,.45,red)
box(0,-.13,2.83,.393,.076,.54,gold)
box(0,-.175,2.865,.34,.03,.47,dark)
for r,x,z in [(.052,.079*cos(i*tau/5),.079*sin(i*tau/5)) for i in range(5)]+[(.043,0,0)]:
    loft([[(x+r*cos(i*pi/4),y,3.1-r*sin(i*pi/4)+z) for i in range(8)] for y in (-.207,-.189)],gold)

# Two twisted strands, folded paper streamers, straw tassels
def sag(x):return 2.37+.16*x*x
for s in (-1,1):
    rings=[]
    for i in range(91):
        x=(i-45)*1.28/45
        a=i*tau/6
        rings.append([(x,-.11+s*.019*cos(a)+.03*cos(j*tau/6),
                       sag(x)+s*.019*sin(a)+.03*sin(j*tau/6)) for j in range(6)])
    loft(rings,'edb154' if s>0 else 'd68b40')
for x in [-.95,-.32,.32,.95]:
    loft([rect(x+(.038 if j%2 else -.03),-.126,sag(x)-.075*(4-j),.093,.018)
          for j in range(5)],paper)
for x in [-.64,0,.64]:
    z=sag(x)
    post(x,-.11,[(z-.21,.069),(z-.069,.026),(z-.03,.036)],gold,8)
    post(x,-.11,[(z-.09,.037),(z-.064,.037)],red,8)

mesh=bpy.data.meshes.new('Torii')
mesh.from_pydata(v,[],f)
mesh.update()
attr=mesh.color_attributes.new(name='COLOR_0',type='BYTE_COLOR',domain='CORNER')
for face,col in zip(mesh.polygons,c):
    color=Vector([ch/255 for ch in bytes.fromhex(col)])
    n=face.normal
    for k in face.loop_indices:
        p=mesh.vertices[mesh.loops[k].vertex_index].co
        d=Vector((2.03 if p.x>0 else -2.03,-.6,1.16))-p
        spill=max(.12,n.dot(d.normalized()))/(.23+d.length_squared)
        light=.59+.34*max(0,n.dot(Vector((-.46,-.74,.48))))+.09*n.z
        light*=min(1,.55+p.z)
        lit=color*light+Vector((.26,.105,.026))*spill+Vector((.02,.015,.067))
        if col==glow:lit=color
        attr.data[k].color_srgb=(*lit,1)

obj=bpy.data.objects.new('Torii',mesh)
bpy.context.collection.objects.link(obj)
mat=bpy.data.materials.new('Festival')
mat.use_nodes=True
vc=mat.node_tree.nodes.new('ShaderNodeVertexColor')
vc.layer_name='COLOR_0'
mat.node_tree.links.new(vc.outputs['Color'],mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
mesh.materials.append(mat)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str((out or root)/'gate.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(assets/'gate.glb'),export_format='GLB',export_normals=False,export_vertex_color='ACTIVE')
