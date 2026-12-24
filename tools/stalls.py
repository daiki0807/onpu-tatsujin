"""blender -b --factory-startup -P tools/stalls.py [-- output_directory]"""
import bpy
from pathlib import Path
from math import sin, cos, pi, tau
from mathutils import Vector
import sys

bpy.ops.wm.read_factory_settings(use_empty=True)
dest = Path(__file__).resolve().parent
web = dest.parent / 'public' if dest.name == 'tools' else dest
if '--' in sys.argv:
    web = dest = Path(sys.argv[sys.argv.index('--') + 1])
points, faces, colors = [], [], []
dark, pine, gold, cedar = '39192c','814039','ffc46c','c3683f'

def face(coords, tint, glow=False):
    idx = len(points)
    points.extend(coords)
    faces.append(list(range(idx, idx+len(coords))))
    v = list(map(Vector, coords))
    normal = (v[1]-v[0]).cross(v[2]-v[0]).normalized()
    light = .84 + normal.dot(Vector((-.16,-.16,.17)))
    for i,(x,y,z) in enumerate(coords):
        hue = tint[i] if isinstance(tint,list) else tint
        brightness = 1 if glow else light * min(1,.44+.65*z)
        colors.append(tuple(min(1., brightness * int(hue[j:j+2],16)/255) for j in (0,2,4))+(1,))

def box(x,y,z,w,d,h,c):
    pts=[(x+i*w/2, y+j*d/2,z+k*h/2)
         for k in (-1,1) for j in (-1,1) for i in (-1,1)]
    for order in [(0,1,5,4),(1,3,7,5),(3,2,6,7),(2,0,4,6),(4,5,7,6),(0,2,3,1)]:
        face([pts[i] for i in order], c)

def lathe(x,y,z,profile,n):
    for (a,r,c),(b,s,d) in zip(profile,profile[1:]):
        def pt(i,R,Z):
            return x+cos(tau*i/n)*R,y+sin(tau*i/n)*R,z+Z
        for i in range(n):
            face([pt(i,r,a),pt(i+1,r,a),pt(i+1,s,b),pt(i,s,b)],[c,c,d,d],True)

# Timber frame, translucent paper screens with amber light in the interior.
for side in [-1,1]:
    x = side*1.28
    for y in [-.66,.64]:
        box(x,y,1.025,.106,.11,2.05,pine)
        box(x,y,.13,.135,.14,.25,dark)
        box(x,y,.255,.14,.14,.035,gold)
    box(x,0,.46,.065,1.27,.83,cedar)
    box(x,0,1.39,.04,1.27,.98,'ffac58')
    for i in range(5):
        box(x,-.43+.215*i,1.38,.07,.033,.98,pine)
    for z in [.86,1.24,1.71,1.94]:
        box(x,0,z,.094,1.3,.055,pine)
    face([(x,-.86,1.95),(x,.86,1.95),(x,0,2.47)], pine)

box(0,.64,1,2.52,.075,1.94,dark)
for i in range(6):
    x = -.99+.396*i
    face([(x-.185,.59,.92),(x+.185,.59,.92),(x+.185,.59,1.85),(x-.185,.59,1.85)],
         ['c35931','c35931','ffe898','ffe898'],True)
for z in [1.23,1.64]:
    box(0,.56,z,2.5,.045,.025,pine)

# Slatted counter and indigo skirting
box(0,-.43,.445,2.55,.45,.83,'763043')
for i in range(-8,9):
    box(.146*i,-.678,.46,.093,.05,.76,cedar if i%3 else pine)
for z in [.12,.7]:
    box(0,-.709,z,2.56,.045,.07,pine)
box(0,-.45,.86,2.72,.75,.12,cedar)
box(0,-.45,.927,2.73,.76,.025,gold)
for i in range(-3,4):
    box(.36*i,-.782,.646,.351,.024,.325,'254370')
    box(.36*i,-.8,.523,.351,.016,.024,'ffe0aa')
    x=.36*i
    face([(x,-.81,.594),(x+.08,-.81,.67),(x,-.81,.746),(x-.08,-.81,.67)],'fff1ce')

# Candy apples in staggered lacquered trays.
for k in [-1,0,1]:
    x=k*.76
    box(x,-.52,.99,.705,.34,.11,dark)
    box(x,-.52,1.044,.713,.352,.018,gold)
    for j in [-1,0,1]:
        u=x+j*.21
        z=1.265+.07*(j==0)
        box(u,-.54,(z+1.045)/2,.021,.021,z-1.045,'ffe3a6')
        lathe(u,-.54,z,[(-.09,.017,'761729'),(-.037,.084,'d22028'),(.036,.093,'ff4933'),(.084,.054,'ff8d49'),(.09,.001,'ffd467')],8)
        box(u-.032,-.625,z+.033,.028,.011,.026,'fffacb')

# Hanging paper lanterns and warm bulbs
for x in [-1.125,1.125]:
    box(x,-.742,1.746,.024,.024,.38,dark)
    lathe(x,-.742,1.526,[(-.22,.066,dark),(-.18,.066,dark),(-.165,.093,'ff6926'),
        (-.094,.14,'ffb434'),(0,.146,'fff1a2'),(.094,.14,'ffb434'),(.165,.093,'ff6926'),
        (.18,.066,dark),(.22,.066,dark)],12)
    box(x,-.742,1.258,.032,.03,.113,'ff4427')
for j in range(-2,3):
    x=.37*j
    box(x,-.3,1.834,.021,.021,.32,dark)
    lathe(x,-.3,1.672,[(-.07,.008,'ffbd57'),(-.02,.067,'fffee2'),(.04,.056,'fffee2'),(.072,.026,'ffbc45')],8)

# Scalloped striped awning
box(0,0,2.464,2.99,.078,.072,pine)
for i in range(11):
    x=-1.5+i*3/11
    u=x+3/11
    color='e33348' if i%2==0 else 'ffefc5'
    for y in [-.9,.9]:
        face([(x,y,1.986),(u,y,1.986),(u,0,2.49),(x,0,2.49)][::1 if y<0 else -1],color)
        for j in range(4):
            a=x+(u-x)*j/4
            b=a+(u-x)/4
            za=1.883-.075*sin(pi*j/4)
            zb=1.883-.075*sin(pi*(j+1)/4)
            face([(a,y,za),(b,y,zb),(b,y,1.986),(a,y,1.986)],color)
            face([(a,y,za),(b,y,zb),(b,y,zb-.015),(a,y,za-.015)],gold,True)

mesh=bpy.data.meshes.new('AppleCandy')
mesh.from_pydata(points,[],faces)
paint=mesh.color_attributes.new(name='Color',type='BYTE_COLOR',domain='POINT')
for c,rgba in zip(paint.data,colors):
    c.color_srgb=rgba
obj=bpy.data.objects.new('AppleCandy',mesh)
bpy.context.collection.objects.link(obj)
mat=bpy.data.materials.new('LanternLight')
mat.use_nodes=True
mat.use_backface_culling=False
tree=mat.node_tree
tree.nodes.clear()
output=tree.nodes.new('ShaderNodeOutputMaterial')
shader=tree.nodes.new('ShaderNodeBsdfPrincipled')
attribute=tree.nodes.new('ShaderNodeVertexColor')
attribute.layer_name='Color'
tree.links.new(attribute.outputs['Color'],shader.inputs['Base Color'])
tree.links.new(shader.outputs['BSDF'],output.inputs['Surface'])
mesh.materials.append(mat)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(dest/'stalls.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(web/'stalls.glb'),export_format='GLB',export_normals=False)
