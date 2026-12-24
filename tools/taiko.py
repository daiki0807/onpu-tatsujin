"""blender -b --factory-startup -t 2 -P tools/taiko.py"""
import bpy
from math import cos, sin, tau, pi
from pathlib import Path
from mathutils import Vector

base = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
def material(name, color, rough, metal=0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1)
    m.roughness = rough
    m.metallic = metal
    m.use_backface_culling = True
    m.use_nodes = True
    shader = m.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*color,1)
    shader.inputs['Roughness'].default_value = rough
    shader.inputs['Metallic'].default_value = metal
    return m

wood = material('Keyaki', (1,1,1), .32)
brass = material('Brass', (1,.56,.13), .26, .42)
iron = material('Iron', (.033,.013,.019), .29, .25)
red = material('Urushi', (.66,.027,.012), .24)
hide = material('Fold', (.88,.54,.24), .52)

# Revolved profiles. Duplicate the seam for UVs, then weld for continuous normals.
def turn(name, profile, mat):
    n = 80
    verts = [(r*cos(i*tau/n), r*sin(i*tau/n), z)
             for r,z in profile for i in range(n+1)]
    faces = [(k,k+1,k+n+2,k+n+1) for j in range(len(profile)-1)
             for i in range(n) for k in [j*(n+1)+i]]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    uv = mesh.uv_layers.new()
    for loop in mesh.loops:
        row,i = divmod(loop.vertex_index,n+1)
        uv.data[loop.index].uv = (i/n,row/(len(profile)-1))
    obj = bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    mesh.materials.append(mat)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=.0001)
    bpy.ops.object.mode_set(mode='OBJECT')
    return obj

body = turn('Taiko',[(1.42+.226*sin(pi*j/18),-.725+1.45*j/18) for j in range(19)],wood)
def bead(r,z,w,mat):
    turn('Bead',[(r+w*cos(i*tau/10),z+w*sin(i*tau/10)) for i in range(11)],mat)

for s in (-1,1):
    for r,z,w,m in [(1.54,.48,.022,brass),(1.55,.455,.018,iron),
                    (1.50,.63,.066,red),(1.47,.69,.024,brass),
                    (1.424,.70,.061,hide),(1.354,.744,.014,brass)]:
        bead(r,s*z,w,m)
    turn('Binding',[(1.56,s*.49),(1.555,s*.56),(1.52,s*.62)][::s],iron)
    for i in range(32):
        a = (i+.5)*tau/32
        bpy.ops.mesh.primitive_uv_sphere_add(segments=12,ring_count=6,radius=.055,
            location=(1.548*cos(a),1.548*sin(a),s*.544))
        bpy.context.object.data.materials.append(brass)

# Hinged carrying rings, escutcheons and pins
for i in range(4):
    a = i*pi/2-pi/2
    normal = Vector((cos(a),sin(a),0))
    rotation = normal.to_track_quat('Z','Y').to_euler()
    for r,z,size,wire,mat in [(1.635,.07,.198,0,iron),(1.66,.07,.16,.019,brass),
                              (1.695,.07,.077,0,brass),(1.73,-.092,.163,.036,brass)]:
        pos = normal*r+Vector((0,0,z))
        if wire:
            bpy.ops.mesh.primitive_torus_add(major_segments=32,minor_segments=8,
                major_radius=size,minor_radius=wire,location=pos,rotation=rotation)
        else:
            bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=10,
                radius=size,location=pos,rotation=rotation)
            bpy.context.object.scale.z=.32 if mat==iron else 1
        bpy.context.object.data.materials.append(mat)

bpy.ops.object.select_all(action='SELECT')
bpy.context.view_layer.objects.active=body
bpy.ops.object.join()
bpy.ops.object.shade_smooth()
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(base/'tools/taiko.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(base/'public/taiko.glb'),export_format='GLB')
