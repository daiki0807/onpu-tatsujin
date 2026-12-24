"""Generate articulated, smooth vertex-colored bunny mesh data via Blender.

Run with:
  blender -b --factory-startup --python-exit-code 1 -P tools/bunny.py
"""
import json, sys
from math import cos, sin, pi
from pathlib import Path
import bmesh
from mathutils import Euler, Matrix, Vector
from mathutils.bvhtree import BVHTree
sys.path.insert(0, str(Path(__file__).resolve().parent))
import figure

out_path = globals().get(
    'output',
    str(Path(__file__).resolve().parents[1] / 'src' / 'data' / 'bunny.json'),
)

cream = 'fff8ec'
white = 'fff7ea'
ink = '352032'
pink = 'ff8592'
red = 'ed3b42'
blue = '1b689f'
gold = 'ffbd31'

# Joint pivots in Three.js Y-up coordinates (x, y, z)
PIVOTS = {
    'torso': (0.0, 0.14, 0.0),
    'tail': (0.0, 0.29, -0.37),
    'head': (0.0, 0.86, 0.0),
    'eyes': (0.0, 1.22, 0.545),
    'earL': (-0.26, 1.62, -0.04),
    'earR': (0.26, 1.62, -0.04),
    'armL': (-0.36, 0.68, 0.05),
    'armR': (0.36, 0.68, 0.05),
    'footL': (-0.25, 0.15, 0.11),
    'footR': (0.25, 0.15, 0.11),
}

# 部品ごとに、頂点の位置・色・材質（figure.KINDS）・毛足の長さをためる。
parts = {}
current_part = 'torso'


def set_part(name: str):
    global current_part
    current_part = name
    parts.setdefault(name, {'v': [], 'f': [], 'color': [], 'kind': [], 'coat': []})


def add_mesh(bm, color, kind='vinyl', coat=0, way=None, tint=None):
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=1e-5)
    bmesh.ops.triangulate(bm, faces=list(bm.faces))
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.verts.index_update()
    part = parts[current_part]
    base = len(part['v'])
    for v in bm.verts:
        part['v'].append(tuple(v.co))
        part['color'].append(tint(v.co) if tint else color)
        part['kind'].append(kind)
        part['coat'].append((coat, way(v.co) if callable(way) else way) if coat else None)
    part['f'] += [tuple(base + v.index for v in f.verts) for f in bm.faces]
    bm.free()


def oval(color, x, y, z, a, b, c, rx=0.0, ry=0.0, rz=0.0, u=24, v=16, **look):
    bm = bmesh.new()
    rot = Euler((rx, ry, rz), 'XYZ').to_matrix().to_4x4()
    transform = Matrix.Translation((x, y, z)) @ rot @ Matrix.Diagonal((a, b, c, 1.0))
    bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=1.0, matrix=transform)
    add_mesh(bm, color, **look)


def capsule_limb(color, p0, p1, r0, r1, rings=10, segs=18, **look):
    """Smooth tapered limb with rounded hemisphere caps from p0 to p1."""
    bm = bmesh.new()
    v0 = Vector(p0)
    v1 = Vector(p1)
    axis = v1 - v0
    length = max(1e-4, axis.length)
    tangent = axis.normalized()
    ref = Vector((0.0, 0.0, 1.0)) if abs(tangent.z) < 0.9 else Vector((1.0, 0.0, 0.0))
    side = tangent.cross(ref).normalized()
    up = side.cross(tangent).normalized()

    ring_verts = []
    # Start hemisphere cap -> cylinder -> end hemisphere cap
    samples = []
    for i in range(5):
        ang = (i / 5) * 1.5707963
        samples.append((-r0 * (1.0 - __import__('math').sin(ang)) * 0.85, r0 * __import__('math').sin(ang)))
    for i in range(rings + 1):
        t = i / rings
        s = t * t * (3.0 - 2.0 * t)
        samples.append((t * length, r0 + (r1 - r0) * s))
    for i in range(1, 6):
        ang = (i / 5) * 1.5707963
        c = __import__('math').cos(ang)
        s = __import__('math').sin(ang)
        samples.append((length + r1 * s * 0.85, max(0.004, r1 * c)))

    import math
    pole0 = bm.verts.new(v0 - tangent * (r0 * 0.88))
    for dist_along, rad in samples:
        center = v0 + tangent * dist_along
        row = []
        for j in range(segs):
            phi = (j / segs) * math.pi * 2.0
            pt = center + (side * math.cos(phi) + up * math.sin(phi)) * rad
            row.append(bm.verts.new(pt))
        ring_verts.append(row)
    pole1 = bm.verts.new(v1 + tangent * (r1 * 0.88))

    first_row = ring_verts[0]
    for j in range(segs):
        bm.faces.new((pole0, first_row[(j + 1) % segs], first_row[j]))
    for r_idx in range(len(ring_verts) - 1):
        r_a = ring_verts[r_idx]
        r_b = ring_verts[r_idx + 1]
        for j in range(segs):
            jn = (j + 1) % segs
            bm.faces.new((r_a[j], r_a[jn], r_b[jn], r_b[j]))
    last_row = ring_verts[-1]
    for j in range(segs):
        bm.faces.new((pole1, last_row[j], last_row[(j + 1) % segs]))

    add_mesh(bm, color, **look)


def band(color, rows, count=32, **look):
    """Closed elliptical strip. Each row gives the xyz coordinates for angle a."""
    bm = bmesh.new()
    rings = [[bm.verts.new(row(i*2*pi/count)) for i in range(count)] for row in rows]
    for j, ring in enumerate(rings):
        prev = rings[j-1]
        for i in range(count):
            bm.faces.new([prev[i-1],prev[i],ring[i],ring[i-1]])
    add_mesh(bm,color,**look)


def blend(a, b, t):
    """2色を混ぜる。色の数を増やしすぎないよう16段にそろえる。"""
    t = round(max(0, min(1, t))*16)/16
    return ''.join('%02x' % round(int(a[i:i+2],16)*(1-t)+int(b[i:i+2],16)*t) for i in (0,2,4))


def fold(y0, y1, size, puff, pleats):
    """体に巻いた布。横に走るひだをつけた、閉じた断面。size(y) は巻く相手の太さ (x, z)。"""
    rows = []
    n = pleats*3
    for i in range(n+1):
        t = i/n
        y = y0+(y1-y0)*t
        out = puff*(sin(pi*min(1,max(0,.08+.84*t)))**.5*.7+.3*abs(sin(pi*t*pleats)))
        rows.append(lambda a, y=y, out=out: ((size(y)[0]+out)*sin(a), y, (size(y)[1]+out)*cos(a)))
    for t in (.9,.1):
        y = y0+(y1-y0)*t
        rows.append(lambda a, y=y: ((size(y)[0]-.02)*sin(a), y, (size(y)[1]-.02)*cos(a)))
    return rows

fur = dict(kind='fur')
down = (0, -1, 0)

# 1. Torso (happi coat, dark lapels, red obi belt & festive back bow)
set_part('torso')
oval(blue, 0, 0.52, 0, 0.455, 0.475, 0.375, u=32, v=22, kind='felt')
oval(cream, 0, 0.72, 0.16, 0.18, 0.18, 0.21, u=16, v=12, coat=.085, way=(0,-1,.3), **fur)
for s in (-1, 1):
    oval(ink, s * 0.125, 0.51, 0.352, 0.072, 0.285, 0.044, rz=-s * 0.48, u=16, v=16, kind='silk')
    oval(gold, s * 0.187, 0.527, 0.349, 0.012, 0.262, 0.03, rz=-s * 0.48, u=8, v=14, kind='gold')
def waist(y):
    k = max(.1, 1-((y-.52)/.475)**2)**.5
    return .455*k, .375*k
band(red, fold(.245, .405, waist, .034, 3), 40, kind='felt')
# Front knot with two short tails
oval(red, 0, .325, .405, .062, .056, .045, u=14, v=10, kind='silk')
for s in (-1, 1):
    capsule_limb(red, (s*.03,.31,.405), (s*.085,.19,.425), .034, .043, rings=4, segs=12, kind='silk')
# Cute back obi knot
oval(red, 0, 0.34, -0.365, 0.095, 0.078, 0.058, u=14, v=10, kind='silk')
for s in (-1, 1):
    oval(red, s * 0.13, 0.345, -0.355, 0.11, 0.072, 0.048, rz=s * 0.28, u=14, v=10, kind='silk')

# すそ。伝説のはっぴのときは付けない
PIVOTS['hem'] = PIVOTS['torso']
set_part('hem')
def skirt(rx, y, wave=.012):
    return lambda a: ((rx+wave*cos(9*a))*sin(a), y, (rx+wave*cos(9*a))*.84*cos(a))
band(blue, [skirt(.418,.29,0), skirt(.462,.215), skirt(.492,.15), skirt(.462,.15), skirt(.40,.29,0)], 72, kind='felt')
band(white, [skirt(.4735,.2), skirt(.4845,.178), skirt(.4745,.178), skirt(.4635,.2)], 72, kind='felt')
band(gold, [skirt(.494,.162), skirt(.502,.146), skirt(.486,.14), skirt(.47,.15)], 72, kind='gold')

# 2. Fluffy bunny tail
set_part('tail')
oval(cream, 0, 0.27, -0.40, 0.145, 0.135, 0.14, u=16, v=12, coat=.13, way=lambda p: (p.x*3, p.y-.27+.05, -.12), **fur)

# 3. Head (plush cream head, rosy cheeks, muzzle, nose, hachimaki headband + back ribbons)
set_part('head')
def blush(p):
    near = min(((p.x-s*.445)/.17)**2+((p.y-1.075)/.105)**2 for s in (-1,1))
    return blend(cream, pink, .86*(1-near**.75)) if p.z > 0 and near < 1 else cream
def outward(p):
    # 鼻のまわりから外へ、最後は下へ流れる
    return (p.x*1.1, (p.y-1.12)*.7-.28, -.30-.2*abs(p.x))
oval(cream, 0, 1.21, 0, 0.72, 0.61, 0.58, u=38, v=25, coat=.082, way=outward, tint=blush, **fur)
for s in (-1, 1):
    oval(cream, s * 0.068, 1.036, 0.56, 0.114, 0.083, 0.06, u=16, v=12, coat=.03, way=(s*.8,-.5,-.1), **fur)
oval('4a2433', 0, 1.099, 0.627, 0.062, 0.040, 0.034, u=18, v=12, kind='gloss')
# にっこりした口もと
for s in (-1, 1):
    for i in range(5):
        def lip(t): return (s*.088*t, 1.050-.030*sin(pi*min(1,t*.93+.02))+.010*t, .632-.016*t*t)
        capsule_limb('6b2f3d', lip(i/5), lip((i+1)/5), .0088, .0088, rings=1, segs=8, kind='gloss')
def skull(y):
    k = max(.04, 1-((y-1.21)/.61)**2)**.5
    return .72*k, .58*k
band(red, fold(1.515, 1.655, skull, .046, 3), 56, kind='felt')
oval(gold, 0, 1.584, 0.492, 0.108, 0.108, 0.046, u=28, v=14, kind='gold')
oval('e8860f', 0, 1.584, 0.529, 0.066, 0.066, 0.014, u=20, v=8, kind='gold')
oval(red, 0, 1.57, -0.50, 0.085, 0.08, 0.055, u=14, v=10, kind='silk')
for s in (-1, 1):
    capsule_limb(red, (s * 0.05, 1.55, -0.51), (s * 0.20, 1.38, -0.56), 0.05, 0.036, rings=5, segs=12, kind='silk')

# 4. Eyes (separate part on head so blinking scales cleanly at eye level)
set_part('eyes')
def iris(p):
    return blend('2a1420', '7a3a2c', max(0, (1.215-p.y)/.075))
for s in (-1, 1):
    oval(ink, s * 0.25, 1.22, 0.556, 0.070, 0.099, 0.050, u=22, v=18, kind='gloss', tint=iris)
    oval('ffffff', s * 0.25 - 0.017, 1.257, 0.601, 0.024, 0.028, 0.013, u=14, v=10, kind='shine')
    oval('ffffff', s * 0.25 + 0.023, 1.182, 0.602, 0.011, 0.012, 0.008, u=10, v=8, kind='shine')

# 5. Articulated Ears (pivoted at skull base so they flop & bounce organically)
for s, name in ((-1, 'earL'), (1, 'earR')):
    set_part(name)
    def inner(p, s=s):
        # 耳の内側の桃色。ふちは毛の色へなじませる
        x, y = p.x-s*.35, p.y-1.97
        across, along = x*cos(.24)-s*y*sin(.24), y*cos(.24)+s*x*sin(.24)
        d = (across/.128)**2+(along/.455)**2
        return blend('ff8f9b', cream, (d-.62)/.45) if p.z > -.03 else cream
    oval(cream, s * 0.35, 1.97, -0.04, 0.200, 0.565, 0.130, rz=-s * 0.24, u=24, v=18, coat=.046, way=(s*.24,1,-.1), tint=inner, **fur)

# 6. Articulated Arms (shoulder-connected happi sleeve + round cream paw)
for s, name in ((-1, 'armL'), (1, 'armR')):
    set_part(name)
    sh = (s * 0.36, 0.68, 0.05)
    cuff = (s * 0.45, 0.51, 0.23)
    paw = (s * 0.46, 0.46, 0.31)
    capsule_limb(blue, sh, cuff, 0.148, 0.156, rings=6, segs=20, kind='felt')
    oval(red, cuff[0], cuff[1], cuff[2], 0.162, 0.05, 0.162, rx=0.58, ry=s * 0.25, u=24, v=10, kind='silk')
    oval(cream, paw[0], paw[1], paw[2], 0.128, 0.122, 0.138, u=16, v=12, coat=.045, way=(0,-.6,.8), **fur)

# 7. Articulated Feet
for s, name in ((-1, 'footL'), (1, 'footR')):
    set_part(name)
    oval(cream, s * 0.25, 0.12, 0.13, 0.222, 0.118, 0.255, u=18, v=12, coat=.045, way=(0,-.35,1), **fur)
    for t_idx in (-1, 0, 1):
        oval(pink, s * 0.25 + t_idx * 0.066, 0.112, 0.385 - abs(t_idx) * 0.022, 0.034, 0.030, 0.028, u=12, v=8, kind='vinyl')

# 手元のミニ和太鼓。原点は太鼓の中心
PIVOTS['drum'] = (0, 0, 0)
set_part('drum')
def barrel(r, y): return lambda a: (r*sin(a), y, r*cos(a))
band('a62f1c', [barrel(.292,-.12), barrel(.326,-.07), barrel(.342,0), barrel(.334,.07), barrel(.312,.118), barrel(.26,.118), barrel(.24,-.12)], 36, kind='lacquer')
for y, r in ((.112,.326), (-.108,.306)):
    band('d9261f', [barrel(r+.012*cos(k*pi/3), y+.017*sin(k*pi/3)) for k in range(6)], 36, kind='silk')
for i in range(14):
    a = i*2*pi/14
    oval(gold, .331*sin(a), .078, .331*cos(a), .016, .016, .016, u=8, v=6, kind='gold')

# Optional festival costume pieces share the existing pivots (one draw per piece).
for name in ('sakura', 'fox', 'fan'):
    PIVOTS[name] = PIVOTS['head']
PIVOTS['brocade'] = PIVOTS['torso']
set_part('sakura')
for i in range(5):
    a = i*2*pi/5
    oval('ff5681', .48-.108*sin(a), 1.59+.108*cos(a), .382, .087, .132, .055, rz=a, u=10, v=6)
oval(gold,.48,1.59,.442,.078,.078,.05,u=10,v=6)
for x in (.546,.613):
    oval(gold,x,1.34,.376,.014,.136,.014,u=6,v=4)
    oval(red,x,1.214,.379,.041,.052,.038,u=8,v=5)
set_part('fox')
oval('fff7eb',.514,1.618,.354,.287,.263,.088,u=16,v=10)
for s in (-1,1):
    oval('fff7eb',.514+s*.185,1.826,.354,.082,.173,.061,rz=-s*.32,u=10,v=6)
    oval('ee283d',.514+s*.19,1.846,.405,.04,.10,.019,rz=-s*.32,u=8,v=6)
    oval(ink,.514+s*.118,1.609,.436,.083,.022,.017,rz=s*.32,u=8,v=6)
    oval('ee283d',.514+s*.139,1.548,.427,.069,.018,.016,rz=s*.32,u=8,v=6)
oval('ee283d',.514,1.762,.435,.038,.078,.018,u=8,v=6)
oval(ink,.514,1.505,.445,.042,.029,.017,u=8,v=6)
set_part('fan')
for i in range(-4,5):
    a=i*.255
    oval(gold if i%2 else 'e7312a',-.22*sin(a),1.61+.22*cos(a),.473+.002*i,.068,.22,.025,rz=a,u=8,v=5)
oval(gold,0,1.6,.516,.102,.102,.048,u=10,v=6)
set_part('brocade')
for s in (-1,1):
    oval(gold,s*.195,.54,.355,.029,.277,.043,rz=-s*.48,u=8,v=6)
    for j in range(3):
        oval('ffdd82',s*(.215+.054*j),.42,.343-.034*j,.021,.035,.025,rz=.32,u=6,v=4)
oval(gold,0,.325,.401,.092,.09,.04,u=10,v=6)

# Gold crown with a scalloped rim, set forward of the moving ears.
PIVOTS['crown'] = PIVOTS['head']
PIVOTS['legend'] = PIVOTS['torso']
ruby, violet, midnight, light_gold = 'ed145c', '7322be', '26144e', 'ffe478'

set_part('crown')
def rim(radius, y, peaks=0):
    return lambda a: (radius*sin(a), y+peaks*(.5+.5*cos(8*a)), .262+.66*radius*cos(a))
band('ffa310',[rim(.274,1.723),rim(.405,1.928,.201),rim(.367,1.928,.201),rim(.251,1.723)])
band(light_gold,[rim(.392,1.896,.201),rim(.41,1.935,.201),rim(.367,1.935,.201),rim(.36,1.896,.201)])
band(gold,[rim(.295,1.705),rim(.323,1.813),rim(.283,1.813),rim(.258,1.705)])
band('a22056',[rim(.309,1.743),rim(.321,1.778),rim(.3,1.778),rim(.29,1.743)])
for i in range(8):
    a=i*pi/4
    oval(light_gold,.401*sin(a),2.135,.262+.266*cos(a),.048,.048,.048,u=10,v=6)
    oval('fff9c1',.312*sin(a),1.76,.262+.21*cos(a),.026,.026,.026,u=8,v=5)
for s in (-1,1):
    oval('37eef5',s*.257,1.873,.437,.042,.055,.033,u=10,v=6)
oval(light_gold,0,1.909,.513,.112,.143,.045,u=12,v=8)
oval(ruby,0,1.909,.545,.081,.109,.046,u=10,v=6)
oval('fff9d9',-.025,1.95,.585,.019,.028,.01,u=8,v=4)

# Flared silk hem, double gold edging, collar and moon clasp.
set_part('legend')
def hem(radius, y):
    return lambda a: (radius*sin(a), y+.014*cos(8*a), radius*.81*cos(a))
band(violet,[hem(.412,.34),hem(.538,.136),hem(.493,.136),hem(.397,.34)])
band(gold,[hem(.53,.171),hem(.545,.134),hem(.526,.134),hem(.515,.171)])
band(light_gold,[hem(.495,.223),hem(.507,.205),hem(.49,.205),hem(.48,.223)])
for s in (-1,1):
    oval(violet,s*.141,.545,.362,.106,.288,.06,rz=-s*.48,u=14,v=10)
    for edge in (-1,1):
        oval(light_gold,s*(.141+edge*.072),.545,.399,.021,.266,.028,rz=-s*.48,u=10,v=6)
oval(gold,0,.342,.421,.127,.127,.037,u=16,v=8)
oval(midnight,0,.342,.456,.104,.104,.022,u=14,v=8)
oval(light_gold,0,.342,.475,.079,.079,.014,u=14,v=8)
oval(midnight,.021,.365,.486,.063,.063,.012,u=14,v=8)
for s, name in ((-1,'armL'),(1,'armR')):
    PIVOTS[name+'Trim']=PIVOTS[name]
    set_part(name+'Trim')
    for y,c in ((.554,light_gold),(.605,violet)):
        oval(c,s*.44,y,.194,.18,.035,.18,rx=.63,ry=s*.25,u=14,v=8)
    oval(gold,s*.554,.624,.213,.053,.064,.049,u=10,v=6)

# 飾りの材質は色で決める
SHINY = {gold:'gold', 'ffdd82':'gold', 'ffa310':'gold', light_gold:'gold', 'fff9c1':'shine', 'fff9d9':'shine', '37eef5':'gloss', ruby:'gloss',
         'a22056':'gloss', violet:'silk', midnight:'silk', 'e7312a':'silk', 'ee283d':'lacquer', 'fff7eb':'lacquer', 'ff5681':'silk'}
EXTRA = ('sakura','fox','fan','brocade','crown','legend','armLTrim','armRTrim')
for name in EXTRA:
    parts[name]['kind'] = [SHINY.get(c, 'lacquer' if c == ink else 'silk') for c in parts[name]['color']]


def smooth(part):
    """three.js の computeVertexNormals と同じ、面の広さで重みをつけた向き。"""
    total = [Vector() for _ in part['v']]
    v = [Vector(p) for p in part['v']]
    for a, b, c in part['f']:
        n = (v[c]-v[b]).cross(v[a]-v[b])
        for i in (a, b, c): total[i] += n
    part['n'] = [tuple(n.normalized()) for n in total]


body = {k: p for k, p in parts.items() if k not in EXTRA and k != 'drum'}
for part in parts.values():
    smooth(part)
    part['spine'] = part['count'] = [0]*len(part['v'])
figure.hide(body)
figure.shade(body)
for name in EXTRA: figure.shade({name: parts[name]}, .3)
figure.shade({'drum': parts['drum']}, .3)

# 目・鼻・布に毛がかぶさらないよう、毛以外の部品に近い所ほど短くする
verts, faces = [], []
for part in body.values():
    base = len(verts)
    verts += [Vector(p) for p in part['v']]
    faces += [tuple(base+i for i in f) for f in part['f'] if part['kind'][f[0]] != 'fur']
hard = BVHTree.FromPolygons(verts, faces)
for part in body.values():
    for i, coat in enumerate(part['coat']):
        if not coat: continue
        gap = hard.find_nearest(Vector(part['v'][i]), .2)[3]
        length = coat[0] if gap is None else min(coat[0], .012+gap*.8)
        part['coat'][i] = (length, figure.comb(part['n'][i], coat[1]))


def pack(name, part):
    """位置(1/1000)・面・[個数, 色, 材質]・すき間の陰(0-255)・毛足(0-255)・毛の向き(-100〜100)"""
    px, py, pz = PIVOTS[name]
    runs = []
    for key in zip(part['color'], part['kind']):
        if runs and runs[-1][1:] == [key[0], figure.KINDS.index(key[1])]: runs[-1][0] += 1
        else: runs.append([1, key[0], figure.KINDS.index(key[1])])
    out = [[round((c-o)*1000) for p in part['v'] for c, o in zip(p, (px,py,pz))], [i for f in part['f'] for i in f], runs,
           [round(255*max(0,min(1,a))) for a in part['ao']]]
    if any(part['coat']):
        out += [[round(c[0]/figure.LONGEST*255) if c else 0 for c in part['coat']], [round(c[1]*100) if c else 0 for c in part['coat']]]
    return out


payload = {
    'pivots': {k: [round(v * 1000) for v in pt] for k, pt in PIVOTS.items()},
    'parts': {k: pack(k, p) for k, p in parts.items()},
}
with open(out_path, 'w') as fp:
    json.dump(payload, fp, separators=(',', ':'))

print('Generated bunny.json:', [(k, len(p['v']), len(p['f'])) for k, p in parts.items()], 'triangles:', sum(len(p['f']) for p in parts.values()))
