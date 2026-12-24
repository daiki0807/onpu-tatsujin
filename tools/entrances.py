"""Blender --background --factory-startup --python-exit-code 1 -P tools/entrances.py [-- only_this_boss]

ボス登場シーンの舞台部品。座標は Three.js と同じ（x 右, y 上, z 手前）で書き、最後に変換する。
Glow で始まる部品は、光の影響を受けない発光体として扱う。"""
from pathlib import Path
from math import sin, cos, pi, tau
import random, sys
import bpy, bmesh
from mathutils import Vector

root = Path(__file__).resolve().parents[1]
only = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
parts = {}

def part(name, smooth=False):
    global V, F, C
    V, F, C = [], [], []
    parts[name] = (V, F, C, smooth)

def mix(a, b, t):
    t = max(0, min(1, t))
    return ''.join('%02x' % round(int(a[i:i+2],16)*(1-t)+int(b[i:i+2],16)*t) for i in (0,2,4))

def face(points, tint):
    n = len(V)
    V.extend(points)
    C.extend(tint if isinstance(tint, list) else [tint]*len(points))
    F.append(tuple(range(n, n+len(points))))

def box(x, y, z, w, h, d, c, top=None, taper=1, turn=0):
    """y は底面の高さ。taper で上面をすぼめる。"""
    def p(i, k, j):
        s = taper if k else 1
        u, v = i*w/2*s, j*d/2*s
        return (x+u*cos(turn)+v*sin(turn), y+k*h, z-u*sin(turn)+v*cos(turn))
    q = [p(i,k,j) for k in (0,1) for j in (-1,1) for i in (-1,1)]
    for order in [(2,3,7,6),(3,1,5,7),(1,0,4,5),(0,2,6,4)]:
        face([q[i] for i in order], [c, c, top or c, top or c])
    face([q[i] for i in (6,7,5,4)], top or c)
    face([q[i] for i in (0,1,3,2)], c)

def grid(rows, tints, loop=True):
    base = len(V); n = len(rows[0])
    for r, row in enumerate(rows):
        V.extend(row)
        t = tints[r] if isinstance(tints, list) else tints
        C.extend(t if isinstance(t, list) else [t]*n)
    for r in range(len(rows)-1):
        for i in range(n if loop else n-1):
            a, b = base+r*n+i, base+r*n+(i+1) % n
            F.append((a, b, b+n, a+n))

def ball(c, x, y, z, a, b=None, d=None, n=12, under=None):
    b = b or a; d = d or a
    rows, tints = [], []
    for i in range(n//2+1):
        t = pi*(i/(n//2)-.5)
        rows.append([(x+a*cos(t)*cos(tau*j/n), y+b*sin(t), z-d*cos(t)*sin(tau*j/n)) for j in range(n)])
        tints.append(mix(under, c, .5+.6*sin(t)) if under else c)
    grid(rows, tints)

def tube(tints, points, radii, n=8):
    pts = list(map(Vector, points))
    if isinstance(radii, (int, float)): radii = [radii]*len(pts)
    if isinstance(tints, str): tints = [tints]*len(pts)
    rows, axis = [[tuple(pts[0])]*n], None
    for j, p in enumerate(pts):
        t = (pts[min(j+1,len(pts)-1)]-pts[max(0,j-1)]).normalized()
        if axis is None: axis = t.orthogonal().normalized()
        side = t.cross(axis).normalized(); axis = side.cross(t).normalized()
        rows.append([tuple(p+radii[j]*(axis*cos(tau*i/n)+side*sin(tau*i/n))) for i in range(n)])
    rows.append([tuple(pts[-1])]*n)
    grid(rows, [tints[0]]+tints+[tints[-1]])

def roof(y, w, d, h, c, edge, x=0, z=0):
    """反りのある屋根。軒先ほど跳ね上がる。"""
    rows = []
    for k in range(6):
        t = k/5
        s = 1-.62*t
        lift = .34*(1-t)**2.4
        row = []
        for i in range(24):
            a = tau*(i+.5)/24
            m = max(abs(cos(a)), abs(sin(a)))
            u, v = cos(a)/m, sin(a)/m
            corner = (abs(u)*abs(v))**3
            row.append((x+u*w/2*s, y+h*t**1.25+lift*corner*1.5, z-v*d/2*s))
        rows.append(row)
    grid(rows, [edge]+[mix(c, 'ffffff', .05*k) for k in range(1,6)])
    under = [(p[0]*.97+x*.03, y-.09, p[2]*.97+z*.03) for p in rows[0]]
    grid([under, rows[0]], edge)

def puff(name, blobs, light, dark, faces=900, voxel=.14):
    """球の集まりを Blender のリメッシュで一つながりの雲にする。"""
    part(name, True)
    for x,y,z,r in blobs: ball(light, x, y, z, r, r*.86, r, 14)
    v, f, c, _ = parts[name]
    me = bpy.data.meshes.new('tmp'); me.from_pydata(v, [], f)
    o = bpy.data.objects.new('tmp', me); bpy.context.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = voxel
    s = o.modifiers.new('s', 'SMOOTH'); s.iterations = 5; s.factor = .5
    bpy.ops.object.modifier_apply(modifier='r'); bpy.ops.object.modifier_apply(modifier='s')
    d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, faces/max(1, len(me.polygons)*2))
    bpy.ops.object.modifier_apply(modifier='d')
    lo = min(p.co.y for p in me.vertices); hi = max(p.co.y for p in me.vertices)
    v[:] = [tuple(p.co) for p in me.vertices]
    f[:] = [tuple(p.vertices) for p in me.polygons]
    c[:] = [mix(dark, light, ((p.co.y-lo)/(hi-lo))**.8) for p in me.vertices]
    bpy.data.objects.remove(o)

# ---------------------------------------------------------------- ドンドン
def dondon():
    rnd = random.Random(7)
    part('Ground')
    for i in range(-8,9):
        for j in range(-8,6):
            x, z = i*1.5+(j%2)*.75, j*1.12
            r = (x*x+z*z)**.5
            if r < 2.9 or r > 12: continue
            tone = mix('a8663f', '5a2c35', r/12)
            box(x, -.5+rnd.uniform(-.05,.05), z, 1.44, .5, 1.06, mix(tone,'2a1226',.55), mix(tone,'f0b070',rnd.uniform(0,.16)), .95, rnd.uniform(-.03,.03))
    face([(13*cos(a*tau/24),-.3,-13*sin(a*tau/24)) for a in range(24)], '2c1226')
    for k in range(12):
        # 中心から放射状に割れる石。原点は石の内側の縁に置き、三次元で起こす
        part('Shard%d' % k)
        a0, a1 = tau*k/12+.03, tau*(k+1)/12-.03
        r1 = 2.55+rnd.uniform(-.3,.55)
        mid = (a0+a1)/2
        def w(r, a, y): return (r*cos(a-mid), y, -r*sin(a-mid))
        pts = [w(.5,a0,0), w(r1,a0,0), w(r1+.25,mid,0), w(r1,a1,0), w(.5,a1,0)]
        low = [(x*.94+.06, -.55, z*.86) for x,_,z in pts]
        tone = mix('c07a49','8a4a3e',rnd.random())
        face(pts, tone)
        for i in range(5):
            j = (i+1)%5
            face([low[i],low[j],pts[j],pts[i]], ['4a2030','4a2030',mix(tone,'ffd090',.3),mix(tone,'ffd090',.3)])
    part('GlowCrack')
    for k in range(12):
        a = tau*k/12; r = .25; zig = 0
        left, right = [], []
        for i in range(7):
            zig = rnd.uniform(-.09,.09); width = .17*(1-i/6)+.008
            rr = .2+i*(.62+.1*(k%3)); b = a+zig
            for side, s in ((left,-1),(right,1)):
                side.append((rr*cos(b)-s*width*sin(b), .035, -rr*sin(b)-s*width*cos(b)))
        for i in range(6):
            t = mix('fff2a0','ff5a1c',i/6); u = mix('fff2a0','ff5a1c',(i+1)/6)
            face([left[i],right[i],right[i+1],left[i+1]], [t,t,u,u])
    part('Torch')
    for s in range(3):
        a = tau*s/3
        tube('4a2430', [(.42*cos(a),0,.42*sin(a)),(.05*cos(a+.4),1.5,.05*sin(a+.4)),(.36*cos(a+.8),2.15,.36*sin(a+.8))], [.055,.05,.04], 6)
    for y,r in ((1.66,.2),(1.92,.33),(2.15,.4)):
        tube('2d1830', [(r*cos(i*tau/14),y,r*sin(i*tau/14)) for i in range(15)], .028, 5)
    for i in range(5): tube(['7c3a22','ffb040'], [(-.26+i*.13,1.75,-.15),(.22-i*.1,2.2,.12)], .06, 5)
    part('Banner')
    tube('5c2f2c', [(0,0,0),(0,5.4,0)], .05, 6)
    tube('5c2f2c', [(-.1,5.2,0),(1.02,5.2,0)], .035, 6)
    rows = [[(.06+i*.22, 5.14-j*.5, .09*sin(j*.9+i*.8)) for i in range(5)] for j in range(9)]
    grid(rows, [['f4443c','f4443c','fff0d8','f4443c','f4443c'] if 1<=j<=7 else 'ffcf5a' for j in range(9)], False)
    part('Hall')
    box(0,-.2,0,13,1,5,'3a1a30','6d3340')
    for i in range(-3,4): box(i*1.75,.8,1.9,.34,2.9,.34,'c8382f','8b2230')
    box(0,.8,-.3,11.2,2.9,3,'4b2138')
    for i in range(-3,3): box(i*1.75+.875,1.1,1.25,1.2,2.2,.06,'ffbe55','ff8a38')
    roof(3.55,15.4,7.6,2.2,'3b3560','ffbf4d')
    box(0,5.2,0,5.6,1.3,2.2,'a22f36','6b1f34')
    roof(6.3,8.8,4.6,1.9,'433c6e','ffbf4d')
    box(0,8.05,0,3.4,.28,.4,'ffbf4d')

# ---------------------------------------------------------------- ノビール
def nobiru():
    part('Chochin', True)
    rows, tints = [], []
    for i in range(15):
        t = i/14*2-1
        bump = .025*(i%2)
        rows.append([((.5*(1-.42*t**4)+bump)*cos(tau*j/14), t*.62, -(.5*(1-.42*t**4)+bump)*sin(tau*j/14)) for j in range(14)])
        tints.append(mix('ffffff','e8b898',abs(t)*.8))
    grid(rows, tints)
    for s in (-1,1): tube('3a1c34', [(0,s*.58,0),(0,s*.72,0)], .33, 14)
    part('Frame')
    for s in (-1,1):
        box(s*3.1,0,0,.24,4.7,.24,'6a2a3a','a8403e')
        box(s*3.1,0,0,.42,.35,.42,'2c1430')
    box(0,4.45,0,7.1,.26,.3,'a8403e'); box(0,4.05,0,6.3,.14,.18,'6a2a3a')
    for i in range(-5,6):
        face([(i*.58-.26,4.43,.17),(i*.58+.26,4.43,.17),(i*.58,4.05,.19)], 'fff0d0' if i%2 else 'e0403c')
    part('House')
    box(0,0,0,4.6,2.7,3.4,'2d1a42','3a2350')
    for i in range(6):
        box(-1.9+i*.76,.35,1.71,.5,1.75,.05,'b8603a' if i%3 else 'ffb45a','5c2c46' if i%3 else 'ff8c44')
    for i in range(16): box(-2.2+i*.293,.3,1.76,.05,1.9,.06,'1d1030')
    roof(2.65,5.6,4.6,1.15,'2a2452','6b4a78')
    box(0,3.5,-.2,3.7,1.3,2.5,'33204a'); roof(4.75,4.8,3.8,1.2,'2a2452','6b4a78')
    part('Path')
    rnd = random.Random(3)
    for j in range(-12,18):
        for i in range(-3,4):
            t = mix('54405e','39294e',rnd.random())
            box(i*1.02+(j%2)*.5,-.2,j*1.6,.96,.2,1.5,'1b1030',t,.94)
    face([(-12,-.12,28),(12,-.12,28),(12,-.12,-20),(-12,-.12,-20)], '170d2b')

# ---------------------------------------------------------------- タタ丸
def stalk(y0, y1, r=.17, lean=0.):
    step = 1.05; y = y0; k = 0
    while y < y1-.01:
        e = min(y+step, y1)
        c = ['5e9a35','78b544','4e8a38'][k%3]
        tube([mix(c,'203c30',.35),c,c,mix(c,'f0ffa0',.35)], [(lean*y,y,0),(lean*y,y+.07,0),(lean*e,e-.07,0),(lean*e,e,0)], [r*1.14,r*.94,r*.94,r*1.14], 9)
        y = e; k += 1

def leaves(y, rnd, n=7, reach=1.):
    for i in range(n):
        a = rnd.uniform(0,tau); h = y+rnd.uniform(-.5,.5); L = rnd.uniform(.7,1.25)*reach
        d = Vector((cos(a),-.28,sin(a))); s = Vector((-sin(a),0,cos(a)))*.11
        o = Vector((0,h,0))+d*.14
        m = o+d*L*.45; e = o+d*L+Vector((0,-.2*L,0))
        c = rnd.choice(['6fb53a','4c9a44','9ccf4c'])
        face([tuple(o),tuple(m+s),tuple(e),tuple(m-s)], [c,c,mix(c,'f2ff9a',.5),c])

def tatamaru():
    rnd = random.Random(11)
    part('Bamboo'); stalk(-.2,11)
    for y in (4.6,6.2,7.4,8.6,9.8): leaves(y,rnd,8,1.25)
    part('CutLow'); stalk(-.2,1.5); face([(.19*cos(i*tau/9),1.5+.3*cos(i*tau/9),-.19*sin(i*tau/9)) for i in range(9)],'f3ffc0')
    tube('78b544',[(0,1.2,0),(.02,1.52,0)],.16,9)
    part('CutTop'); stalk(0,8.6); face([(.19*cos(-i*tau/9),.12*cos(i*tau/9),-.19*sin(-i*tau/9)) for i in range(9)],'f3ffc0')
    for y in (3.2,4.8,6.1,7.3): leaves(y,rnd,8,1.25)
    part('GlowSlash')
    up, low = [], []
    for i in range(33):
        t = i/32*2-1
        w = .34*(1-t*t)**1.3
        up.append((t*9, .9*(1-t*t)+w, 0)); low.append((t*9, .9*(1-t*t)-w*.35, 0))
    grid([low, up], [['c8fff0']*33, ['ffffff']*33], False)
    part('Ground')
    rows, tints = [], []
    for j in range(15):
        z = 9-j*1.7
        rows.append([(x*1.7, .13*sin(x*1.3+j)+.1*cos(j*1.9-x*.6)-.15, z) for x in range(-20,13)])
        tints.append([mix('3f7d45','12343f',min(1,abs(j-5)/8+.06*abs(sin(x*2.1+j)))) for x in range(-20,13)])
    grid(rows, tints, False)
    for i in range(170):
        x, z, a = rnd.uniform(-20,9), rnd.uniform(-7,5), rnd.uniform(0,tau)
        u = Vector((cos(a),0,sin(a)))*.2; v = Vector((-sin(a),0,cos(a)))*.05; o = Vector((x,.08+rnd.random()*.06,z))
        c = rnd.choice(['9ccf4c','6fb53a','d6e070'])
        face([tuple(o-u),tuple(o+v),tuple(o+u),tuple(o-v)], c)
    part('Shuriken')
    for k in range(4):
        a = tau*k/4
        p = lambda r,b,z: (r*cos(a+b),r*sin(a+b),z)
        for s in (-1,1):
            q = [p(.07,-.5,s*.03),p(.17,-.78,s*.015),p(.5,.1,0),p(.17,.78,s*.015)]
            face(q if s>0 else q[::-1], ['3a4a66','8fa6c4','ffffff','5a6c8c'])

# ---------------------------------------------------------------- タコキング
def takoking():
    part('Wave', True)
    # 断面（奥から手前へ巻く波）を横へ並べ、端ほど低くする
    prof = [(-3.2,-.6),(-2.5,.5),(-1.9,1.7),(-1.35,2.9),(-.7,3.95),(.1,4.6),(.95,4.75),(1.65,4.35),(1.95,3.7),(1.7,3.15),(1.2,3.3),(.8,3.55),(.25,3.3),(-.2,2.5),(-.3,1.5),(.1,.6),(.9,-.1),(2,-.6)]
    tint = ['123a86','164a9c','1a5cb4','1f74c8','2f95dc','48b4e8','8fdcf4','f4fdff','ffffff','c8f2fb','5cc4ec','4cb4e4','2a86d0','1f6cc0','1c5cb0','1a52a4','15458f','123a86']
    rows, tints = [], []
    for i in range(19):
        t = i/18*2-1
        k = .42+.58*(1-abs(t)**2.2)+.05*sin(i*1.9)
        rows.append([(t*5.6, y*k if y>0 else y, z*(.75+.25*k)+.35*sin(i*.8)) for z,y in prof])
        tints.append(tint)
    grid(rows, tints, False)
    for i in range(15):
        t = i/14*2-1; k = .42+.58*(1-abs(t)**2.2)
        x, y, z = t*5.3, 3.75*k, 1.9*(.75+.25*k)+.35*sin(i*1.03)
        for j in (-1,0,1):
            q = (i*3+j)%4
            ball('ffffff', x+j*.25, y+.2-.2*q, z+.08+.1*(q%2), .27-.035*q, None, None, 8, 'a8e4f8')
    part('Tentacle', True)
    pts, rad, tin = [], [], []
    for i in range(19):
        t = i/18
        a = t*2.9
        pts.append((1.5*sin(a*.9)*t, 5.2*t-1.9*max(0,t-.62)**1.4*4, .9*(1-cos(a))*t))
        rad.append(.62*(1-t)**.72+.05); tin.append(mix('7a22a8','d867ee',t))
    tube(tin, pts, rad, 12)
    for i in range(2,17):
        p, q = Vector(pts[i]), Vector(pts[i+1])
        d = (q-p).normalized(); n = d.cross(Vector((0,0,1))).normalized()
        for s in (-1,1):
            o = p+n*rad[i]*.45*s+Vector((0,0,rad[i]*.84))
            ball('ffb0c4', *o, rad[i]*.3, None, rad[i]*.18, 8, 'e8608c')
    # 左側用は鏡写し。面の向きも裏返して、光の当たり方をそろえる
    v, f, c, _ = parts['Tentacle']
    part('TentacleL', True)
    V.extend((-x,y,z) for x,y,z in v); F.extend(q[::-1] for q in f); C.extend(c)
    part('Torii')
    for s in (-1,1):
        tube(['8c2030','e23c34','f04a38'], [(s*2.15,-1,0),(s*2.02,2,0),(s*1.9,4.4,0)], [.3,.27,.25], 10)
        tube('2a1838', [(s*2.15,-1,0),(s*2.12,.25,0)], .34, 10)
    box(0,3.25,0,5.2,.34,.3,'d83430'); box(0,3.6,0,.5,.7,.2,'ffc850')
    grid([[(x*.52, 4.3+dy+.0095*x*x, dz) for x in range(-7,8)] for dy,dz in ((0,.28),(.34,.32),(.5,.36),(.62,0),(.5,-.36),(0,-.28))],
         ['e23c34','e23c34','2a1838','3a2450','2a1838','e23c34'], False)
    part('Reef')
    rnd = random.Random(5)
    for x,z,r in ((0,0,1.3),(1.2,.5,.8),(-1.1,.3,.95),(.3,.9,.6)):
        rows = [[((r*(1-.75*k/4)*(1+rnd.uniform(-.16,.16)))*cos(tau*j/8)+x, r*1.2*k/4-.3, -r*(1-.75*k/4)*sin(tau*j/8)+z) for j in range(8)] for k in range(5)]
        grid(rows, ['1c2858','27386e','3a5288','5878a4','a8d4dc'])

# ---------------------------------------------------------------- ゴロウ・リュウガ共通の雲
def cloud(light, dark):
    puff('Cloud', [(0,0,0,1.15),(-1.2,-.2,.1,.85),(1.25,-.15,-.05,.92),(-.5,.5,.1,.8),(.62,.52,0,.78),(-2.1,-.4,0,.55),(2.2,-.38,.05,.6),(.2,-.15,.75,.75),(-.7,-.25,.7,.6)], light, dark, 760)

def bolt(name, seed, branches):
    rnd = random.Random(seed)
    part(name)
    def arm(x, y, length, width, slope):
        z, n = 0, max(4, int(length/.95))
        L, R = [], []
        for i in range(n+1):
            t = i/n
            w = width*(1-t)**.8+.012
            L.append((x-w,y,z)); R.append((x+w,y,z))
            if i < n:
                x += (1 if i%2 else -1)*rnd.uniform(.35,.8)*width*3.2+slope; y -= length/n
        for i in range(n):
            t = mix('ffffff','ffe34a',i/n)
            face([L[i+1],R[i+1],R[i],L[i]], t)
        return [((a[0]+b[0])/2, a[1]) for a,b in zip(L,R)]
    spine = arm(0,12,12,.3,0)
    for at,l,s in branches: arm(spine[at][0],spine[at][1],l,.13,s)

def goro():
    cloud('8a7cb8','2a2050')
    bolt('GlowBolt0', 4, ((3,4,.42),(5,3.2,-.4),(8,2.2,.36)))
    bolt('GlowBolt1', 9, ((2,4.6,-.45),(6,3.4,.45)))
    part('Castle')
    for i in range(5):
        box(0,-2.4+i*.48,0,8.6-i*.42,.49,6-i*.35,'302a58','4a4278',.965)
    y = 0
    for w,d,h in ((6.2,4.2,1.5),(4.5,3.1,1.35),(2.9,2.1,1.25)):
        box(0,y,0,w,h,d,'cfc6e8','8d84bc')
        for i in range(-2,3): box(i*w*.17,y+.5,d/2+.01,w*.08,.5,.05,'ffd75e','ffb03c')
        roof(y+h,w*1.42,d*1.5,1.05,'2c2858','8f7ad0'); y += h+.72
    for s in (-1,1):
        tube('ffd75e',[(s*.85,y+.2,0),(s*1.0,y+.6,0),(s*.72,y+1.0,0)],[.17,.12,.02],6)
    part('Drum', True)
    tube(['b8302c','d8443a','b8302c'],[(0,0,-.26),(0,0,0),(0,0,.26)],[.6,.68,.6],16)
    for s in (-1,1): tube('ffe9c4',[(0,0,s*.26),(0,0,s*.3)],.58,16)
    for k in range(3):
        a = tau*k/3
        ball('3a1c40', .24*cos(a), .24*sin(a), .31, .15, .15, .02, 10)
        tube('3a1c40', [(.24*cos(a),.24*sin(a),.31),(.4*cos(a+.55),.4*sin(a+.55),.31),(.42*cos(a+1.1),.42*sin(a+1.1),.31)], [.1,.055,.01], 6)

def ryuga():
    cloud('dff4ff','5a86cc')
    part('Segment', True)
    ball('ffa71c',0,0,0,.6,.6,.56,12,'ffe9bd')
    for j in range(2): ball('ffcf3c',0,.42,.16-j*.34,.3,.2,.16,8)
    tube(['1478dc','20a8f4','7ff4ff'],[(0,.45,.12),(0,.82,-.08),(0,1.14,-.42)],[.2,.15,.01],6)
    for s in (-1,1): tube(['ffb51c','ffe9a0'],[(s*.5,-.1,0),(s*.8,-.2,-.2)],[.12,.01],5)
    part('GlowFlame', True)
    rows, tints = [], []
    for i in range(9):
        t = i/8
        r = .5*sin(pi*min(1,t*1.12+.14))*(1-t)**.35+.004
        rows.append([(r*cos(tau*j/10)+.22*sin(t*4)*t, t*2.1, -r*sin(tau*j/10)) for j in range(10)])
        tints.append(mix(mix('ffffff','62f4ff',t*2),'1c62ff',max(0,t*1.7-.7)))
    grid(rows, tints)
    part('Peaks')
    rnd = random.Random(2)
    for i in range(13):
        a = pi*(i/12)
        x, z, h = 34*cos(a), -30*sin(a)-4, rnd.uniform(7,15)
        n = 7
        rim = [(x+rnd.uniform(6,8)*cos(tau*j/n), -9, z+rnd.uniform(5,6)*sin(tau*j/n)) for j in range(n)]
        mid = [(x+(p[0]-x)*.34, h*.52-3+rnd.uniform(-1,1), z+(p[2]-z)*.34) for p in rim]
        for j in range(n):
            k = (j+1)%n
            face([rim[k],rim[j],mid[j],mid[k]], ['1c3f86','1c3f86','4b7cc4','4b7cc4'])
            face([mid[k],mid[j],(x,h,z)], ['a8d8f4','a8d8f4','ffffff'])
    part('Temple')
    y = 0
    for w in (5.2,4.2,3.2):
        box(0,y,0,w*.7,1.2,w*.7,'c8382f','8b2230'); roof(y+1.15,w*1.3,w*1.3,.95,'1e4a8c','ffcf5a'); y += 1.85
    tube('ffcf5a',[(0,y,0),(0,y+1.6,0)],[.09,.03],6)

def tsukikage():
    part('GlowMoon',True)
    ball('ffcf68',0,0,0,3,3,.15,32)
    part('Gate')
    for s in [-1,1]:
        box(2.9*s,2.9,0,.42,6,.42,'bc2448')
        box(2.9*s,.52,0,.6,1.2,.6,'210b40')
    box(0,4.6,0,7.7,.28,.36,'bc2448')
    box(0,5.8,0,8.5,.5,.6,'bc2448')
    box(0,6.13,0,9,.2,.75,'ffb931')
    box(0,5.18,0,.7,1,.48,'ffb931')
    part('Floor')
    for i in range(24):
        box(0,-.14,8-i,8,.24,.97,'422257' if i%2 else '35174e')
        for s in [-1,1]:
            box(3.88*s,0,8-i,.08,.1,1,'ffaf34')

for key, build in (('dondon',dondon),('nobiru',nobiru),('tatamaru',tatamaru),('takoking',takoking),('goro',goro),('ryuga',ryuga),('tsukikage',tsukikage)):
    if only and key not in only: continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    parts = {}
    build()
    mat = bpy.data.materials.new('Stage'); mat.use_nodes = True; mat.use_backface_culling = False
    attr = mat.node_tree.nodes.new('ShaderNodeVertexColor'); attr.layer_name = 'Color'
    mat.node_tree.links.new(attr.outputs[0], mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
    total = 0
    for name, (v, f, c, smooth) in parts.items():
        me = bpy.data.meshes.new(name)
        me.from_pydata([(x,-z,y) for x,y,z in v], [], f)
        paint = me.color_attributes.new(name='Color', type='BYTE_COLOR', domain='POINT')
        for p, col in zip(paint.data, c): p.color_srgb = [int(col[i:i+2],16)/255 for i in (0,2,4)]+[1]
        bm = bmesh.new(); bm.from_mesh(me)
        if smooth:
            bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=.0001)
            bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        bm.to_mesh(me); bm.free()
        for p in me.polygons: p.use_smooth = smooth
        me.materials.append(mat)
        bpy.context.collection.objects.link(bpy.data.objects.new(name, me))
        total += sum(len(p.vertices)-2 for p in me.polygons)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(root/'tools'/f'stage-{key}.blend'), compress=True)
    glb = root/'public'/f'stage-{key}.glb'
    # 法線は面から計算できるので、角ばった部品の多い舞台では省いて軽くする
    bpy.ops.export_scene.gltf(filepath=str(glb), export_format='GLB', export_yup=True, export_texcoords=False, export_normals=False)
    print('STAGE', key, list(parts), total, 'tris', glb.stat().st_size//1024, 'KB')
