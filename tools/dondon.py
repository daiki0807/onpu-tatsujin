"""旧版。いまのドンドンは tools/guardians.py が作る（これを実行すると質感の値のない古い形で上書きされる）。

blender -b --factory-startup --python-exit-code 1 -P tools/dondon.py"""
import bpy, math, pathlib
from mathutils import Vector
from math import sin,cos,pi
out=pathlib.Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
parts={}
group='Body'
red='fa4932'
dark='7c1922'
gold='ffba21'
ink='251428'
hair='392542'
white='fff1ca'
wood='e09346'
def point(p): return Vector((p[0],-p[2],p[1]))
def paint(col):
    o=bpy.context.object
    parts.setdefault(group,[]).append(o)
    for f in o.data.polygons: f.use_smooth=True
    c=o.data.color_attributes.new(name='Color',type='BYTE_COLOR',domain='POINT')
    rgb=[int(col[i:i+2],16)/255 for i in (0,2,4)]+[1.]
    for v in c.data: v.color_srgb=rgb
    return o

def ball(c,x,y,z,a,b,d,r=0):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=8 if a<.1 else 20,ring_count=5 if a<.1 else 12,location=point((x,y,z)))
    o=paint(c)
    o.scale=(a,d,b)
    o.rotation_euler.y=-r
def rod(c,p,q,a,b=None):
    u,v=point(p),point(q)
    bpy.ops.mesh.primitive_cone_add(vertices=8 if a<.1 else 32,radius1=a,radius2=a if b is None else b,depth=(v-u).length,location=(u+v)/2)
    o=paint(c)
    o.rotation_mode='QUATERNION'
    o.rotation_quaternion=(v-u).to_track_quat('Z','Y')
    for f in o.data.polygons: f.use_smooth=len(f.vertices)==4
def line(c,pts,r):
    for p,q in zip(pts,pts[1:]): rod(c,p,q,r)
    for p in pts: ball(c,*p,r,r,r)

ball(red,0,1.33,0,.79,.82,.55)
ball('ffad16',0,.84,0,.87,.39,.59)
for s in (-1,1):
    x=s*.69
    ball(red,x,.54,0,.32,.48,.33,-s*.4)
    ball(gold,s*.81,.33,.02,.354,.137,.38)
    ball(red,s*.86,.18,.13,.416,.209,.435)
    for j in (-1,0,1):
        ball(white,s*.89+j*.17,.122,.50-abs(j)*.04,.083,.081,.10)
    for j in range(3):
        rod(ink,(s*(.41+.17*j),.98,.51-j*.067),(s*(.53+.15*j),.61+j*.07,.49-j*.07),.095,.004)
    for j in range(7):
        ball(white if j%2 else dark,s*(.74-.075*j),1.96-.116*j,.32+.055*j,.111,.13,.112,s*.5)

# belly drum with three curved tomoe
rod('963d18',(0,1.18,.38),(0,1.18,1),.59,.59)
for z in [.48,.91]: rod(dark,(0,1.18,z),(0,1.18,z+.09),.63)
rod('ffdd9e',(0,1.18,1),(0,1.18,1.04),.563)
for j in range(16):
    t=j*pi/8
    ball(ink,.521*cos(t),1.18+.521*sin(t),1.041,.029,.029,.021)
for j in range(3):
    for k in range(12):
        t=j*2*pi/3+k*.121
        a=.131-.010*k
        rr=.242+k*.011
        ball(ink,rr*cos(t),1.18+rr*sin(t),1.051,a,a,.011)
group='Face'
ball(red,0,2.405,0,1.024,.862,.813)
for s in (-1,1):
    rod(red,(s*.87,2.38,.05),(s*1.31,2.77,.02),.247,.024)
    ball(dark,s*1.078,2.516,.203,.144,.064,.047,s*.69)
    group='EyeL' if s<0 else 'EyeR'
    ball(white,s*.393,2.451,.723,.286,.235,.086,s*.23)
    ball(ink,s*.338,2.468,.8,.137,.183,.051)
    ball('ffffff',s*.305,2.528,.85,.035,.046,.019)
    group='BrowL' if s<0 else 'BrowR'
    ball(ink,s*.399,2.664,.803,.392,.087,.109,s*.412)
    group='Face'
    ball('ff7351',s*.692,2.202,.583,.138,.105,.055)
    pts=[]
    for j in range(14):
        a=j*.432
        x=.676+.009*j*cos(a)
        pts.append((s*x,2.184+.009*j*sin(a),.68-(x-.676)*.8))
    line(white,pts,.017)
group='Mouth'
ball(ink,0,2.045,.736,.454,.211,.086)
ball('ff696a',0,1.961,.802,.256,.096,.029)
for s in (-1,1):
    rod(white,(s*.304,2.171,.813),(s*.284,2.035,.84),.075,.008)
group='Face'
ball('ff6442',0,2.31,.813,.101,.057,.066)
ball(hair,0,2.999,-.097,1,.57,.824)
for s in (-1,1):
    for i,(x,y,z,r) in enumerate([(.914,2.75,.168,.277),(.803,3,.253,.342),(.512,3.21,.344,.363),(.171,3.075,.561,.28)]):
        ball(hair,x*s,y,z,r,r,r)
        pts=[]
        for k in range(20):
            t=.35*k
            a=r*(.1+.033*k)
            pts.append((s*(x+a*cos(t)),y+a*sin(t),z+(r*r-a*a)**.5))
        line('523456',pts,.034)
rod(gold,(0,3.127,.593),(0,3.782,.46),.229,.024)
for y in [3.28,3.46]:
    a=.232-(y-3.127)*.31
    ball('ffdd54',0,y,.593-(y-3.127)*.2,a,.035,a)
for s in (-1,1):
    group='Left' if s==-1 else 'Right'
    rod(red,(s*.665,1.574,0),(s*1.227,1.796,.39),.246,.209)
    ball(gold,s*1.05,1.728,.275,.139,.272,.261,s*.39)
    ball(red,s*1.24,1.83,.43,.258,.273,.234)
    rod(wood,(s*1.113,1.429,.594),(s*1.59,2.955,.57),.087,.098)
    ball('f8b962',s*1.59,2.955,.57,.098,.093,.098)
    for j in (-1,0,1):
        ball(red,s*(1.24+j*.041),1.835+j*.132,.657,.189,.082,.109,-s*.27)
    ball('ff6243',s*1.08,1.925,.638,.105,.144,.104,s*.32)

# Join by animation pivot, retain vertex colours and editable source in Blender.
mat=bpy.data.materials.new('Festival')
mat.use_nodes=True
nodes=mat.node_tree.nodes
attr=nodes.new('ShaderNodeVertexColor')
attr.layer_name='Color'
mat.node_tree.links.new(attr.outputs[0],nodes.get('Principled BSDF').inputs['Base Color'])
pivots=dict(Body=(0,0,0),Face=(0,1.9,0),Left=(-.65,1.57,0),Right=(.65,1.57,0),
            Mouth=(0,2.045,.736),EyeL=(-.393,2.451,.723),EyeR=(.393,2.451,.723),
            BrowL=(-.399,2.664,.803),BrowR=(.399,2.664,.803))
for name,objs in parts.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active=objs[0]
    bpy.ops.object.join()
    obj=bpy.context.object
    obj.name=name
    bpy.ops.object.transform_apply(location=False,rotation=True,scale=True)
    bpy.context.scene.cursor.location=point(pivots[name])
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    if name.startswith(('Eye','Brow','Mouth')):
        obj.parent=bpy.data.objects['Face']
        obj.location-=obj.parent.location
    obj.data.materials.append(mat)
    print(name,len(obj.data.polygons))
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(out/'tools/dondon.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(out/'public/dondon.glb'),export_format='GLB',export_yup=True,export_texcoords=False)
