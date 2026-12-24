"""7体のボスを作り、public/*.glb に書き出す。

blender -b --factory-startup --python-exit-code 1 -P tools/guardians.py -- ryuga goro
（名前を省くと7体すべて。src/assets/tsukikage.png は、ゲームと同じ質感で描いた画面を写したもの）
書き出したあと、リュウガとタコキング以外は `node tools/slim.mjs <名前>` で細かい面を間引く。
"""
from pathlib import Path
from math import sin, cos, pi
import sys
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
sys.path.insert(0,str(Path(__file__).resolve().parent))
import figure
out=Path(__file__).resolve().parents[1]
ink='251630'; ivory='fff2d3'; gold='ffb51c'; yellow='ffec64'; red='ef3538'
pink='ff8792'; blue='197fe6'; cyan='53f9ff'; teal='049ca3'; brown='803524'
# 色ごとの材質。同じ色でも別の素材の所は、描くときに k= で指定する
common={gold:'gold',red:'cloth',ivory:'cloth',ink:'lacquer','ffffff':'gloss',cyan:'glow',yellow:'glow',brown:'wood',pink:'wet'}
SCALE=.15  # うろこ1枚の幅
def part(name,origin):
    global current
    current=name
    parts[name]=dict(origin=origin,v=[],f=[],n=[],color=[],kind=[],spine=[],count=[],coat=[])

def select(name):
    global current
    current=name

def patch(c, grid, along, size, k=None, paint=None, coat=None, bent=False):
    """輪を並べて面を張る。along は輪ごとの長さ、size は太さ。
    paint(位置) は塗り分け、coat(位置, 面の向き) は毛足の長さと毛の流れる向き。"""
    P=parts[current]
    n=len(grid[0]); base=len(P['v'])
    verts=[p for row in grid for p in row]
    faces=[((i-1)*n+j,(i-1)*n+(j+1)%n,i*n+(j+1)%n,i*n+j) for i in range(1,len(grid)) for j in range(n)]
    normal=figure.normals(verts,faces)
    # 輪の向きによらず、必ず外側を表にする
    middle=[sum(p[a] for p in grid[len(grid)//2])/n for a in range(3)]
    probe=(len(grid)//2)*n
    facing=sum((verts[probe][a]-middle[a])*normal[probe][a] for a in range(3))
    if bent:
        # 曲がった筒や折り返しでは、真ん中の1点では決まらない。囲んだ体積の正負で決める
        heart=sum(map(Vector,verts),Vector())/len(verts)
        q=[Vector(p)-heart for p in verts]
        facing=sum(q[a].dot(q[b].cross(q[d])+q[d].cross(q[e])) for a,b,d,e in faces)
    if facing<0:
        normal=-normal; faces=[f[::-1] for f in faces]
    P['v']+=verts
    P['f']+=[tuple(base+i for i in f) for f in faces]
    P['n']+=[tuple(x) for x in normal]
    P['color']+=[paint(p) for p in verts] if paint else [c]*len(verts)
    P['coat']+=[coat(p,q) for p,q in zip(verts,normal)] if coat else [None]*len(verts)
    P['kind']+=[k or table.get(c,'vinyl')]*len(verts)
    P['spine']+=[(s,cos(2*pi*j/n),sin(2*pi*j/n)) for s in along for j in range(n)]
    P['count']+=[max(5,round(2*pi*size/SCALE))]*len(verts)

def ball(c,x,y,z,a,b=None,d=None,r=0,k=None,n=None):
    b=b or a; d=d or a
    big=max(a,b,d)
    n=n or 32 if n or big>.6 else 28 if big>.2 else 16 if big>.12 else 12 if big>.06 else 8
    def pt(t,u):
        X=a*cos(t)*cos(u);Y=b*sin(t)
        return (x+X*cos(r)-Y*sin(r),y+X*sin(r)+Y*cos(r),z+d*cos(t)*sin(u))
    m=n//2
    patch(c,[[pt(pi*(i/m-.5),j*2*pi/n) for j in range(n)] for i in range(m+1)],
          [b*pi*(i/m-.5) for i in range(m+1)],(a+d)/2,k)

def curve(pts,radii,steps):
    """折れ線を、同じ点を通るなめらかな曲線にする。"""
    P,R=[],[]
    for i in range(len(pts)-1):
        p=[pts[max(0,i-1)],pts[i],pts[i+1],pts[min(len(pts)-1,i+2)]]
        q=[radii[max(0,i-1)],radii[i],radii[i+1],radii[min(len(pts)-1,i+2)]]
        for j in range(steps):
            t=j/steps
            w=[(-t+2*t*t-t**3)/2,(2-5*t*t+3*t**3)/2,(t+4*t*t-3*t**3)/2,(t**3-t*t)/2]
            P.append(sum((p[m]*w[m] for m in range(4)),Vector()))
            R.append(min(max(sum(q[m]*w[m] for m in range(4)),min(q[1],q[2])),max(q[1],q[2])))
    return P+[pts[-1]],R+[radii[-1]]

def tube(c,points,radii,n=None,k=None,sharp=False,flat=False):
    pts=list(map(Vector,points))
    radii=[radii]*len(pts) if isinstance(radii,(int,float)) else list(radii)
    thick=max(radii)
    n=n or (24 if thick>.3 else 16 if thick>.12 else 10 if thick>.05 else 6)
    if not sharp: pts,radii=curve(pts,radii,2 if len(pts)>8 else 4 if len(pts)>2 else 3)
    rows=[]; along=[]; axis=None; run=0
    for j,p in enumerate(pts):
        t=(pts[min(j+1,len(pts)-1)]-pts[max(0,j-1)]).normalized()
        if axis is None: axis=t.orthogonal().normalized()
        side=t.cross(axis).normalized()
        axis=side.cross(t).normalized()
        if j: run+=(p-pts[j-1]).length
        along.append(run)
        rows.append([tuple(p+radii[j]*(axis*cos(2*pi*i/n)+side*sin(2*pi*i/n))) for i in range(n)])
    if flat:
        # 太鼓の胴など、ふちに角を立てる
        patch(c,rows,along,thick,k)
        for row,p,s,d in [(rows[0],pts[0],along[0],pts[0]-pts[1]),(rows[-1],pts[-1],along[-1],pts[-1]-pts[-2])]:
            disc(c,row,p,s,d.normalized(),thick,k)
        return
    # 端は半球で閉じる
    def cap(row,p,r,out):
        return [[tuple(p+(Vector(v)-p)*cos(a)+out*(min(r,.1)*sin(a)*.8)) for v in row] for a in [pi/2*i/3 for i in range(1,4)]]
    a=cap(rows[0],pts[0],radii[0],(pts[0]-pts[1]).normalized())[::-1]
    b=cap(rows[-1],pts[-1],radii[-1],(pts[-1]-pts[-2]).normalized())
    patch(c,a+rows+b,[-min(radii[0],.1)*.8*q for q in (1,.87,.5)]+along+[run+min(radii[-1],.1)*.8*q for q in (.5,.87,1)],thick,k)

def disc(c,row,p,s,way,size,k):
    P=parts[current]; n=len(row); base=len(P['v'])
    steps=(1,.92,.8,.65,.5,.35,.2,.1,0)
    rings=[[tuple(p+(Vector(v)-p)*q) for v in row] for q in steps]
    faces=[(i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j) for i in range(len(steps)-1) for j in range(n)]
    a,b,d=(Vector(rings[0][0]),Vector(rings[0][1]),Vector(rings[1][0]))
    if (b-a).cross(d-a).dot(way)<0: faces=[f[::-1] for f in faces]
    P['v']+=[v for g in rings for v in g]
    P['f']+=[tuple(base+i for i in f) for f in faces]
    P['n']+=[tuple(way)]*(len(steps)*n)
    P['coat']+=[None]*(len(steps)*n)
    P['color']+=[c]*(len(steps)*n); P['kind']+=[k or table.get(c,'vinyl')]*(len(steps)*n)
    P['spine']+=[(s+size*(1-q),cos(2*pi*j/n),sin(2*pi*j/n)) for q in steps for j in range(n)]
    P['count']+=[max(5,round(2*pi*size/SCALE))]*(len(steps)*n)

def ring(c,x,y,z,a,b,r,k=None):
    tube(c,[(x+a*cos(i*pi/16),y+b*sin(i*pi/16),z) for i in range(33)],r,12 if r>.05 else 8,sharp=True,k=k)

def belt(y,z):
    for i in range(-6,7):
        ball(red if i%2 else ivory,i*.119,y+.08*(i/6)**2,z-.29*(i/6)**2,.11,.09,.09,.55)
    ball(gold,0,y,z+.07,.228,.228,.075)
    ball(ink,-.042,y-.05,z+.15,.066,.046,.018)
    tube(ink,[(.008,y-.05,z+.15),(.008,y+.11,z+.15),(.098,y+.07,z+.15)],.021,6,sharp=True)
    for s in [-1,1]:
        tube(red,[(s*.16,y-.1,z),(s*.29,y-.26,z+.04),(s*.32,y-.47,z+.06)],[.04,.05,.13])
        ball(gold,s*.29,y-.26,z+.04,.068)

def eyes(y,z,x=.43,brow=ink):
    for s in [-1,1]:
        part('EyeL' if s<0 else 'EyeR',(s*x,y,z))
        ball(ivory,s*x,y,z,.257,.206,.087,s*.22,k='gloss')
        ball(ink,s*(x-.038),y,z+.08,.132,.165,.041,k='gloss')
        ball('ffffff',s*(x-.077),y+.055,z+.122,.038)
        part('BrowL' if s<0 else 'BrowR',(s*x,y+.186,z+.087))
        ball(brow,s*x,y+.186,z+.087,.358,.069,.08,s*.39,k=brows)
    select('Face')

def mix(a,b,t):
    """2色をまぜる（t=0 で a）。"""
    t=max(0,min(1,t))
    return ''.join('%02x'%round(int(a[i:i+2],16)*(1-t)+int(b[i:i+2],16)*t) for i in (0,2,4))

def step(a,b,x):
    t=max(0,min(1,(x-a)/(b-a)))
    return t*t*(3-2*t)

def sheet(c,surface,m,n,length,size,k,paint=None,coat=None):
    """式 surface(t,u) で面を張る（t:0-1 が長さ、u:0-2π が周り）。"""
    grid=[[tuple(surface(i/m,2*pi*j/n)) for j in range(n)] for i in range(m+1)]
    patch(c,grid,[length*i/m for i in range(m+1)],size,k,paint,coat,bent=True)

def ribbon(c,centre,across,width,m,n,thick,k,paint=None):
    """厚みのある布や葉。centre(t,v) が面の位置、across は幅の方向の数。"""
    grid=[]
    for i in range(m+1):
        t=i/m
        vs=[-1+2*j/n for j in range(n+1)]
        front,back=[],[]
        for v in vs:
            p=Vector(centre(t,v))
            e=.004
            a=Vector(centre(min(1,t+e),v))-Vector(centre(max(0,t-e),v))
            b=Vector(centre(t,min(1,v+e)))-Vector(centre(t,max(-1,v-e)))
            q=a.cross(b)
            q=q.normalized()*across if q.length>1e-9 else Vector((0,0,1))
            h=thick*max(0,1-v**8)**.5*max(0,1-max(0,(t-.94)/.06)**2)**.5+.0015
            front.append(tuple(p+q*h)); back.append(tuple(p-q*h))
        grid.append(front+back[::-1])
    patch(c,grid,[width*i/m for i in range(m+1)],width/6,k,paint)

def lay(c,points,r,lift=0,k=None,n=None):
    """今の部品の表面に、正面から見た線をはわせる（刺しゅう・葉脈）。"""
    P=parts[current]
    tree=BVHTree.FromPolygons([Vector(p) for p in P['v']],P['f'])
    path=[]
    for x,y in points:
        hit=tree.ray_cast(Vector((x,y,4)),Vector((0,0,-1)))
        if hit[0] is not None: path.append(tuple(hit[0]+hit[1]*lift))
    if len(path)>1 and (isinstance(r,float) or len(path)==len(r)): tube(c,path,r,n or 8,k=k)

def spiral(x,y,r,start,turns,side,steps=20):
    return [(x+side*r*(1-.8*j/steps)*cos(start+turns*2*pi*j/steps),y+r*(1-.8*j/steps)*sin(start+turns*2*pi*j/steps)) for j in range(steps+1)]

def curve_at(points,t):
    """折れ線を通るなめらかな曲線の、t(0-1) の位置。"""
    q=max(0,min(1,t))*(len(points)-1); i=min(len(points)-2,int(q)); t=q-i
    p=[Vector(points[max(0,min(len(points)-1,i+j))]) for j in (-1,0,1,2)]
    w=[(-t+2*t*t-t**3)/2,(2-5*t*t+3*t**3)/2,(t+4*t*t-3*t**3)/2,(t**3-t*t)/2]
    return sum((a*b for a,b in zip(p,w)),Vector())

def limb(points,radii,s=1,flat=1,up=(0,1,0)):
    """折れ線にそった筒。s=-1 で左右を裏返し、flat で奥行きをつぶす。"""
    up=Vector(up)
    def at(t,u):
        p=curve_at(points,t); r=max(0,curve_at([(q,0,0) for q in radii],t).x)
        way=(curve_at(points,min(1,t+.02))-curve_at(points,max(0,t-.02))).normalized()
        x=way.cross(up).normalized(); y=x.cross(way)
        q=p+r*(x*cos(u)+y*sin(u)*flat)
        return (s*q.x,q.y,q.z)
    return at

def rope(points,r,turns,k='felt',cols=('d81f2c','fff3dd'),n=7):
    """紅白の2本をよった綱。"""
    path,_=curve(list(map(Vector,points)),[1]*len(points),8)
    run=[0]
    for a,b in zip(path,path[1:]): run.append(run[-1]+(b-a).length)
    m=max(20,round(turns*8)); spots=[]; j=0
    for i in range(m+1):
        d=run[-1]*i/m
        while j<len(run)-2 and run[j+1]<d: j+=1
        spots.append(path[j].lerp(path[j+1],min(1,(d-run[j])/max(1e-9,run[j+1]-run[j]))))
    axis=None; strands=([],[])
    for i,p in enumerate(spots):
        way=(spots[min(m,i+1)]-spots[max(0,i-1)]).normalized()
        axis=(axis-way*axis.dot(way)).normalized() if axis else way.orthogonal().normalized()
        side=way.cross(axis)
        for q,strand in enumerate(strands):
            a=turns*pi*i/m+q*pi
            strand.append(tuple(p+r*.62*(axis*cos(a)+side*sin(a))))
    for col,strand in zip(cols,strands): tube(col,strand,r*.78,n,k=k,sharp=True)

def tassel(x,y,z,size=1,lean=0,col='d81f2c'):
    """金の玉と、糸を束ねた房。"""
    ball(gold,x,y,z,.066*size,.05*size,.066*size,k='gold')
    def fringe(t,u):
        r=size*(.052+.062*step(0,.35,t)+.018*t)*(1+.13*step(.08,.4,t)*cos(12*u))*(1 if t<.97 else .4)
        return (x+lean*min(1,t)+r*cos(u),y-size*(.02+.25*min(1,t/.97)),z+.02*size*t+r*sin(u))
    sheet(col,fringe,8,48,.25,.1,'silk')

def crest(x,y,z,size=1):
    """音符の金具。"""
    def coin(t,u):
        i=round(t*12); r=[0,.09,.142,.155,.168,.192,.214,.214,.19,.14,.09,.04,0][i]; q=[.050,.050,.050,.058,.084,.090,.066,.0,-.03,-.03,-.03,-.03,-.03][i]
        return (x+size*r*cos(u),y+size*r*sin(u),z+size*q)
    sheet(gold,coin,12,40,.3,.2,'gold')
    at=lambda a,b:(x+size*a,y+size*b,z+size*.062)
    for a in (-.062,.060):
        up=.018*(a>0)
        ball(ink,*at(a,-.062+up),.040*size,.030*size,.016*size,.4,n=20)
        tube(ink,[at(a+.031,-.055+up),at(a+.031,.078+up)],.012*size,6,sharp=True)
    tube(ink,[at(-.034,.070),at(.094,.092)],.021*size,8,sharp=True)

def band(centre,way,r,wide,c=None,k='gold',s=1,thick=.03):
    """手首・足首の輪。平たい帯に、ふちの丸みを付ける。"""
    centre=Vector(centre); way=Vector(way).normalized()
    a=way.orthogonal().normalized(); b=way.cross(a)
    def at(t,u):
        q=2*pi*t; h=wide*cos(q); d=r+thick*sin(q)*(1+.25*cos(2*q))
        p=centre+way*h+d*(a*cos(u)+b*sin(u))
        return (s*p.x,p.y,p.z)
    sheet(c or gold,at,14,40,.3,r,k)

def front(x,y,name=None):
    """部品の表面の、正面から見た位置。"""
    P=parts[name or current]
    if len(P['v'])!=P.get('seen'):
        P['tree']=BVHTree.FromPolygons([Vector(p) for p in P['v']],P['f']); P['seen']=len(P['v'])
    hit=P['tree'].ray_cast(Vector((x,y,6)),Vector((0,0,-1)))
    return hit[0].z if hit[0] is not None else 0

def gaze(s,x,y,z,a,b,iris,tilt=.24,look=.045,rim='1c0f12',size=1,pupil='150808'):
    """目。奥から順に、ふち・白目・虹彩・ひとみ・光。iris は 上・下・ふち の3色。"""
    part('EyeL' if s<0 else 'EyeR',(s*x,y,z))
    ball(rim,s*x+s*.004,y+.008,z-.030,a*1.115,b*1.15,.088,s*tilt,k='lacquer',n=32)
    ball('fffaf0',s*x,y-.004,z-.008,a,b,.095,s*tilt,k='gloss',n=32)
    ix,iy=s*(x-look),y+.004; p,q=.150*size,.165*size
    def colour(v):
        d=(((v[0]-ix)/p)**2+((v[1]-iy)/q)**2)**.5
        return mix(mix(iris[0],iris[1],step(.06,-.15,v[1]-iy)),iris[2],step(.74,.97,d))
    sheet(iris[0],lambda t,u:(ix+p*sin(pi*t)*cos(u),iy+q*sin(pi*t)*sin(u),z+.062+.036*cos(pi*t)),14,32,.4,.15,'gloss',colour)
    ball(pupil,ix,iy+.008,z+.082,.088*size,.104*size,.026,k='gloss',n=24)
    ball('ffffff',ix-.058*size,iy+.066*size,z+.100,.038*size,.044*size,.012,k='shine',n=24)
    ball('ffe9c8',ix+.056*size,iy-.066*size,z+.098,.017*size,.017*size,.008,k='shine',n=16)

def ninja():
    leaf='4f9a2c'; dark='1e5a2f'; brown='975832'; mask='41231a'; cream='f3d3a2'; milk='ffeed0'; leather='2b2330'; silk='d81f2c'
    part('Body',(0,0,0))
    sheet(dark,lambda t,u:(.70*sin(pi*t)**.7*cos(u)*(1+.02*cos(9*u)),.56+1.24*t,.50*sin(pi*t)**.7*sin(u)*(1+.02*cos(9*u))),18,48,1.3,.6,'felt')
    # 前で重ねた衿
    for s in [1,-1]:
        for d,col in [(0,leaf),(.075,cream)]:
            tube(col,[(s*(.50-d),1.66,.40),(s*(.27-d),1.42,.52),(s*(-.02-d),1.16,.575-.02*s)],.062 if not d else .03,12,k='felt')
    for s in [-1,1]:
        # 足首へ向かってしぼった袴。ひだは腰とすそに集まる
        path,rad=curve([Vector(p) for p in [(s*.30,.98,-.04),(s*.46,.91,.02),(s*.62,.76,.07),(s*.73,.59,.09),(s*.79,.45,.08)]],[.30,.42,.455,.38,.20],5)
        def leg(t,u,path=path,rad=rad,s=s):
            q=t*(len(path)-1); i=min(len(path)-2,int(q)); f=q-i
            p=path[i].lerp(path[i+1],f); r=rad[i]*(1-f)+rad[i+1]*f
            way=(path[i+1]-path[i]).normalized()
            x=way.cross(Vector((0,0,1))).normalized(); z=x.cross(way)
            pinch=.012+.075*step(.58,1,t)+.045*step(.35,0,t)
            fold=1+pinch*(cos(13*u+.9*sin(3*u)+s))+.018*sin(3*u+7*t+s)
            return p+r*fold*(x*cos(u)+z*sin(u)*.95)
        sheet(leaf,leg,24,64,1.0,.45,'felt',lambda p:mix('2f6f22','5fae34',step(.36,.95,p[1])))
        # 雲の刺しゅう
        cx=s*.60
        thread='f3e6a4'
        # 大小の渦が1本でつながる、唐草の雲
        lay(thread,spiral(cx-s*.085,.795,.125,-pi/2,1.35,-s,30)[::-1]+[(cx+s*.05,.675),(cx+s*.12,.700)]+spiral(cx+s*.185,.635,.080,pi/2,1.15,-s,22),.025,.004,'felt')
        lay(thread,[(cx+s*.07,.905),(cx+s*.16,.870),(cx+s*.25,.800)],[.010,.024,.008],.004,'felt')
        lay(thread,[(cx-s*.24,.690),(cx-s*.17,.610),(cx-s*.05,.565)],[.008,.024,.010],.004,'felt')
        # 革のすね当てと金の輪
        for i in range(4):
            y=.455-.056*i; x=s*(.795+.018*i)
            sheet(leather,lambda t,u,x=x,y=y,i=i:(x+(.198-.004*i)*(1-.16*(2*t-1)**4)*cos(u),y-.036+.072*t+.018*cos(u)*s,.095+(.19-.004*i)*(1-.16*(2*t-1)**4)*sin(u)),5,28,.08,.2,'leather')
        for y,r in [(.245,.036)]:
            tube(gold,[(s*.862+.212*cos(a),y+.02*cos(a)*s-.02*sin(a),.10+.205*sin(a)) for a in [i*pi/16 for i in range(33)]],r,12,sharp=True)
        # 足。指ごとにふくらませる
        fx,fz=s*.90,.29
        def foot(t,u):
            a=pi*t
            q=Vector((sin(a)*cos(u),sin(a)*sin(u),cos(a)))
            return (fx+s*.05*q.z+.215*q.x*(1+.22*q.z),max(.012,.105+.125*q.y*(1-.12*q.z)),fz+.30*q.z)
        toes=lambda p:mix(mask,'bf8150',step(.02,.40,p[2]))
        sheet(brown,foot,12,28,.6,.25,'fur',toes,lambda p,nn:(.060*step(.012,.05,p[1]),(0,-.5,1)))
        for j in range(4):
            q=(j-1.5)/1.5
            x,z=fx+s*.05+q*.180,fz+.262-.055*q*q
            def toe(t,u,x=x,z=z):
                a=pi*t
                return (x+.072*sin(a)*cos(u),max(.012,.088+.082*sin(a)*sin(u)),z+.095*cos(a))
            sheet(brown,toe,8,14,.2,.08,'fur',toes,lambda p,nn:(.038*step(.012,.05,p[1]),(0,-.5,1)))
    # 紅白のより綱
    for j in range(2):
        path=[]
        for i in range(141):
            a=i*2*pi/140; q=14*a+j*pi
            r=.052*cos(q)
            path.append(((.80+r)*sin(a),1.085-.065*cos(a)+.055*sin(q),(.585+r)*cos(a)))
        tube(silk if j else 'fff3dd',path,.066,8,k='felt',sharp=True)
    # 音符の金具
    my,mz=.985,.715
    def coin(t,u):
        i=round(t*12); r=[0,.09,.142,.155,.168,.192,.214,.214,.19,.14,.09,.04,0][i]; z=[.050,.050,.050,.058,.084,.090,.066,.0,-.03,-.03,-.03,-.03,-.03][i]
        return (r*cos(u),my+r*sin(u),mz+z)
    sheet(gold,coin,12,40,.3,.2,'gold')
    for x in (-.062,.060):
        ball(ink,x,my-.062+.018*(x>0),mz+.062,.040,.030,.016,.4,n=20)
        tube(ink,[(x+.031,my-.055+.018*(x>0),mz+.062),(x+.031,my+.078+.018*(x>0),mz+.062)],.012,6,sharp=True)
    tube(ink,[(-.034,my+.070,mz+.062),(.094,my+.092,mz+.062)],.021,8,sharp=True)
    for s in [-1,1]:
        tube(silk,[(s*.10,my-.15,mz-.02),(s*.15,my-.24,mz+.02),(s*.165,my-.30,mz+.03)],.040,10,k='silk')
        ball(gold,s*.165,my-.315,mz+.03,.066,.05,.066,k='gold')
        # 糸を束ねた房
        def fringe(t,u,s=s):
            r=(.052+.062*step(0,.35,t)+.018*t)*(1+.13*step(.08,.4,t)*cos(12*u))*(1 if t<.97 else .4)
            return (s*(.165+.03*t)+r*cos(u),my-.335-.235*min(1,t/.97),mz+.035+.02*t+r*sin(u))
        sheet(silk,fringe,8,48,.25,.1,'silk')
    # 首に巻いた絹の襟巻き。太さとねじれを変えて3重に重ねる
    for y,rx,rz,r,tilt,ph in [(1.655,.71,.545,.112,.03,0),(1.765,.80,.62,.125,-.035,2.1),(1.86,.76,.565,.10,.045,4.)]:
        def wrapped(t,u,y=y,rx=rx,rz=rz,r=r,tilt=tilt,ph=ph):
            a=2*pi*t
            q=r*(1+.10*sin(5*a+ph)+.13*sin(3*u+4*a+ph)+.075*cos(6*u-7*a+ph)+.04*sin(9*u+3*a))
            return ((rx+q*cos(u))*sin(a),y+tilt*sin(a+ph)-.04*cos(a)+q*.92*sin(u),(rz+q*cos(u))*cos(a)+.03)
        sheet(silk,wrapped,64,20,4.2,r,'silk')

    part('Tail',(-.34,.56,-.3))
    path,rad=curve([Vector(p) for p in [(-.22,.52,-.34),(-.66,.44,-.46),(-1.12,.62,-.52),(-1.36,1.02,-.50),(-1.25,1.45,-.47),(-1.00,1.73,-.45)]],[.14,.31,.42,.445,.33,.03],6)
    total=[0]
    for a,b in zip(path,path[1:]): total.append(total[-1]+(b-a).length)
    def tail(t,u):
        q=t*(len(path)-1); i=min(len(path)-2,int(q)); f=q-i
        way=(path[min(len(path)-1,i+2)]-path[max(0,i-1)]).normalized()
        x=way.cross(Vector((0,0,1))).normalized(); z=x.cross(way)
        r=rad[i]*(1-f)+rad[i+1]*f
        return path[i].lerp(path[i+1],f)+r*(x*cos(u)+z*sin(u))
    def along(p):
        i=min(range(len(path)),key=lambda i:(path[i]-Vector(p)).length)
        return i
    def stripe(p):
        i=along(p); way=(path[min(len(path)-1,i+1)]-path[max(0,i-1)]).normalized()
        s=(total[i]+(Vector(p)-path[i]).dot(way))/total[-1]
        s+=.010*sin(p[1]*31+p[2]*17)
        w=abs(((s*4.1+.40)%1)-.5)*2
        return mix(mask,'bd7a48',step(.40,.58,w))
    def brushed(p,nn):
        i=along(p); way=(path[min(len(path)-1,i+1)]-path[max(0,i-1)]).normalized()
        return (.155*step(0,.25,i/len(path))+.015,tuple(way))
    sheet(brown,tail,32,40,total[-1],.43,'fur',stripe,brushed)

    part('Face',(0,1.71,0))
    # 頭は1枚の面から彫り出す。中心が鼻、外へ向かって毛が流れる
    def bump(x,y,cx,cy,a,b): return 2.718**(-((x-cx)/a)**2-((y-cy)/b)**2)
    def head(t,u):
        a=1.95*t
        x=1.015*sin(a)*cos(u); y=.80*sin(a)*sin(u)
        x*=1+.09*step(.1,-.5,y)
        under=1-.17*step(1.05,1.75,a)  # 頭巾に隠れる所は小さくして、突き抜けを防ぐ
        x*=under; y*=under
        s=abs(x)
        z=.80*cos(a)**1 if a<pi/2 else .80*cos(a)
        z+=.155*bump(x,y,0,-.21,.33,.19)+.055*bump(s,y,.115,-.155,.11,.09)-.055*bump(s,y,.43,.03,.24,.19)+.05*bump(s,y,.70,-.28,.25,.22)
        return (x,2.37+y,.13+z)
    def fur_colour(p):
        s,y=abs(p[0]),p[1]
        c=mix(cream,milk,step(.52,.36,((s/.95)**2+((y-2.10)/.62)**2)))
        crown=max(step(.03,-.03,s-(.075+(y-2.36)*.80))*step(2.34,2.44,y),step(2.86,2.95,y+.12*s))
        spot=((s-.46)*.94+(y-2.765)*.34)**2/.25**2+((y-2.765)*.94-(s-.46)*.34)**2/.105**2
        c=mix(c,brown,crown*step(.8,1.15,spot))
        c=mix(c,brown,step(.80,.93,s)*step(2.30,2.55,y)*step(.8,1.15,spot))
        dx,dy=s-.545,y-2.355
        patchy=((dx*.95-dy*.31)/.375)**2+((dy*.95+dx*.31)/.255)**2
        return mix(c,mask,step(1.12,.88,patchy))
    def fur_length(p,nn):
        s,y,z=abs(p[0]),p[1],p[2]
        clear=step(.75,1.5,((s-.405)/.30)**2+((y-2.40)/.215)**2)*step(.6,1.8,(s/.17)**2+((y-2.115)/.10)**2)*step(.7,1.7,(s/.12)**2+((y-2.30)/.08)**2)
        if z<.12: return (0,(1,0,0))
        return ((.032+.075*step(.45,.92,s)+.02*step(2.55,2.8,y))*clear,(p[0]*1.2,(y-2.33)-.12,-.25))
    sheet(cream,head,34,76,1.6,.9,'fur',fur_colour,fur_length)
    # 耳。中は浅くくぼませる
    for s in [-1,1]:
        ex,ey=s*.865,3.03
        def ear(t,u):
            a=pi*t; r=sin(a)
            z=.135*cos(a)-(.13*step(.72,.30,r) if t<.5 else 0)
            x,y=.355*r*cos(u),.385*r*sin(u)
            return (ex+x*.93+s*y*.33,ey+y*.93-s*x*.33,.0+z)
        def ear_far(p): return (((p[0]-ex)/.355)**2+((p[1]-ey)/.385)**2)**.5
        sheet(brown,ear,18,36,.9,.35,'fur',lambda p:mix('efbd84',mix('7d4223',brown,step(.6,1,ear_far(p))),step(.56,.70,ear_far(p)+(1 if p[2]<-.02 else 0))),
              lambda p,nn:(.075,(p[0]-ex,p[1]-ey+.05,.10)))
    # 頭巾。ふちを厚く折り返し、ほおの横と後ろにしわを寄せる
    rim,_=curve([Vector(p) for p in [(0,3.10,.70),(.50,3.00,.735),(.90,2.68,.70),(1.14,2.25,.60),(1.10,1.98,.54),(.72,1.80,.50),(0,1.76,.50),(-.72,1.80,.50),(-1.10,1.98,.54),(-1.14,2.25,.60),(-.90,2.68,.70),(-.50,3.00,.735),(0,3.10,.70)]],[1]*13,8)
    lip=[(.82,-.42),(.86,-.14),(.878,.0),(.898,.070),(.930,.098),(.965,.092),(1.0,.070),(1.030,.030),(1.040,.004),(1.036,-.022),(1.052,-.045),(1.080,-.095),(1.095,-.16)]
    rows=[]
    n=96
    loop=[]
    for j in range(n):
        q=j/n*(len(rim)-1); i=min(len(rim)-2,int(q)); loop.append(rim[i].lerp(rim[i+1],q-i))
    centre=2.40
    for scale,dz in lip:
        rows.append([(p.x*scale,centre+(p.y-centre)*scale,p.z+dz) for p in loop])
    for i in range(1,19):
        t=i/18
        c,zz=max(0,cos(t*pi/2))**.62,sin(t*pi/2)
        row=[]
        for j,p in enumerate(loop):
            a=2*pi*j/n
            low=step(2.75,2.05,p.y)
            fold=1.095+.060*sin(pi*t)+(.010+.040*low)*sin(11*a+5*t+2*sin(2*a))*sin(pi*min(1,t*1.5+.05))+.016*sin(4*a+9*t)*sin(pi*t)
            row.append((p.x*c*fold,centre+(p.y-centre)*c*fold+.03*sin(pi*t),p.z-.16+(-.98-p.z+.16)*zz))
        rows.append(row)
    run=[0]
    for a,b in zip(rows,rows[1:]): run.append(run[-1]+(Vector(b[0])-Vector(a[0])).length)
    patch(leaf,rows,run,1.0,'felt',lambda p:mix('2c6b22','57a631',step(1.7,3.0,p[1]+.25*p[2])))
    # 葉の飾り。中央で折れ、先が反る
    a0,a1=Vector((-.17,2.955,.865)),Vector((.24,3.50,.875))
    def blade(t,v):
        p=a0.lerp(a1,t); side=Vector((.80,-.60,0))
        w=.205*(sin(pi*min(1,t*.93+.05))**.72)*(1-.35*t**6)
        return p+side*(v*w)+Vector((0,0,.085*sin(pi*t)-.10*t*t-.050*abs(v)**1.5+.012*sin(9*t+2*v)))
    ribbon('83cc2a',blade,-1,.9,24,14,.024,'leaf',lambda p:mix('6dbb22','b4e63f',step(-.25,.35,(p[1]-3.22)*.5+(p[0]-.03)*-.6+.05)))
    def vein(points,r):
        tube('e9ff7a',[tuple(Vector(blade(t,v))+Vector((0,0,.026))) for t,v in points],r,8,k='leaf')
    vein([(i/10*.95,0) for i in range(11)],[.024-.0016*i for i in range(11)])
    tube('d6f35c',[tuple(a0+Vector((-.085,-.105,-.01))),tuple(a0+Vector((-.03,-.035,.0))),tuple(Vector(blade(.06,0))+Vector((0,0,.02)))],[.030,.026,.024],10,k='leaf')
    for t in (.20,.38,.56):
        for s in [-1,1]:
            vein([(t,0),(t+.09,s*.40),(t+.20,s*.78)],[.015,.012,.004])
    # 目。奥から順に、ふち・白目・虹彩・ひとみ・光
    for s in [-1,1]:
        x,y,z=s*.405,2.395,.905
        part('EyeL' if s<0 else 'EyeR',(x,y,z))
        ball('1c0f12',x+s*.004,y+.006,z-.035,.288,.205,.085,s*.24,k='lacquer')
        ball('fffaf0',x,y-.004,z-.012,.258,.178,.092,s*.24,k='gloss',n=40)
        ix,iy=x-s*.045,y+.006
        def amber(p,ix=ix,iy=iy):
            d=(((p[0]-ix)/.150)**2+((p[1]-iy)/.165)**2)**.5
            return mix(mix('7a3712','d98a34',step(.06,-.15,p[1]-iy)),'240c08',step(.74,.97,d))
        sheet('8a4216',lambda t,u:(ix+.150*sin(pi*t)*cos(u),iy+.165*sin(pi*t)*sin(u),z+.056+.036*cos(pi*t)),14,32,.4,.15,'gloss',amber)
        ball('150808',ix,iy+.008,z+.076,.088,.104,.026,k='gloss',n=24)
        ball('ffffff',ix-.058,iy+.066,z+.094,.038,.044,.012,k='shine',n=24)
        ball('ffe9c8',ix+.056,iy-.066,z+.092,.017,.017,.008,k='shine',n=16)
        part('BrowL' if s<0 else 'BrowR',(x,y+.186,z+.05))
        def brow(t,u):
            p=curve_at([(.105,2.475,1.005),(.25,2.545,1.035),(.45,2.640,1.0),(.62,2.705,.90),(.735,2.735,.78)],t)
            r=.092*sin(pi*(.10+.88*t))**.8*(1-.25*t)
            return (s*p.x+s*-.35*r*cos(u)*.6,p.y+r*cos(u),p.z+r*.62*sin(u))
        sheet(mask,brow,16,18,.75,.09,'fur',lambda p:'2c1512',lambda p,nn:(.034,(s*.8,.42,-.2)))
    part('Mouth',(0,2.125,1.10))
    # 笑った口。上は弓なり、下は丸い
    def grin(t,u):
        q=sin(pi*t)
        x=.158*q*cos(u); y=q*sin(u)
        y=y*.045+.045*(x/.158)**2 if y>0 else y*.112+.045*(x/.158)**2
        return (x,2.112+y,1.052+.040*cos(pi*t)-.35*x*x)
    sheet('4a0f14',grin,12,36,.3,.15,'lacquer')
    ball('f0605e',0,2.050,1.082,.088,.046,.022,k='wet')
    for s in [-1,1]:
        tube('fffaf0',[(s*.086,2.130,1.090),(s*.082,2.090,1.100),(s*.078,2.063,1.096)],[.021,.015,.002],8,k='gloss')
    select('Face')
    tube(mask,[(0,2.245,1.155),(0,2.200,1.150),(0,2.160,1.115)],[.012,.013,.008],8,k='lacquer')
    for s in [-1,1]:
        tube(mask,[(0,2.166,1.118),(s*.075,2.143,1.112),(s*.158,2.166,1.065),(s*.196,2.205,1.030)],[.013,.015,.014,.004],8,k='lacquer')
    # 鼻は上が広い、丸い三角
    def nose(t,u):
        q=sin(pi*t); w=1+.30*sin(u)*q
        return (.104*q*cos(u)*w,2.300+.068*q*sin(u),1.135+.062*cos(pi*t))
    sheet('1d1013',nose,14,28,.2,.1,'lacquer')

    for s in [-1,1]:
        part('Left' if s<0 else 'Right',(s*.58,1.394,0))
        # 肩からふくらみ、口の開いた袖
        def sleeve(t,u):
            p=curve_at([(.34,1.53,.0),(.66,1.48,.0),(.88,1.37,.06),(.95,1.29,.22),(.88,1.27,.42),(.92,1.275,.32)],t)
            q=curve_at([(.17,0,0),(.255,0,0),(.29,0,0),(.275,0,0),(.27,0,0),(.17,0,0)],t).x
            way=(curve_at([(.34,1.53,.0),(.66,1.48,.0),(.88,1.37,.06),(.95,1.29,.22),(.88,1.27,.42),(.78,1.27,.60)],min(1,t+.02))-curve_at([(.34,1.53,.0),(.66,1.48,.0),(.88,1.37,.06),(.95,1.29,.22),(.88,1.27,.42),(.78,1.27,.60)],max(0,t-.02))).normalized()
            x=way.cross(Vector((0,1,0))).normalized(); y=x.cross(way)
            q*=1+.05*step(.1,.6,t)*cos(7*u+1.5*sin(2*u))
            p=p+q*(x*cos(u)+y*sin(u))
            return (s*p.x,p.y,p.z)
        sheet(leaf,sleeve,24,42,.8,.28,'felt',lambda p:mix('2c6b22','57a631',step(1.0,1.62,p[1])))
        def limb(points,radii):
            def at(t,u):
                p=curve_at(points,t); r=curve_at([(q,0,0) for q in radii],t).x
                way=(curve_at(points,min(1,t+.02))-curve_at(points,max(0,t-.02))).normalized()
                x=way.cross(Vector((0,1,0))).normalized(); y=x.cross(way)
                q=p+r*(x*cos(u)+y*sin(u))
                return (s*q.x,q.y,q.z)
            return at
        sheet(cream,limb([(.94,1.29,.20),(.92,1.285,.27),(.80,1.27,.44),(.62,1.285,.60)],[.01,.16,.180,.15]),10,28,.4,.17,'fur',lambda p:mix(cream,milk,.4),lambda p,nn:(.05*step(.69,.78,abs(p[0])),(-s*.8,.05,.5)))
        sheet(leather,limb([(.70,1.27,.52),(.60,1.285,.61),(.48,1.32,.70),(.35,1.375,.78),(.27,1.41,.83)],[.165,.182,.170,.150,.132]),14,36,.55,.17,'leather')
        for (x,y,z),r,w in [((.685,1.272,.535),.180,.032),((.325,1.386,.795),.155,.030)]:
            way=Vector((-.66,.17,.55)).normalized(); a=way.cross(Vector((0,1,0))).normalized(); b=a.cross(way)
            pts=[Vector((x,y,z))+r*(a*cos(i*pi/14)+b*sin(i*pi/14)) for i in range(29)]
            tube(gold,[(s*p.x,p.y,p.z) for p in pts],w,10,sharp=True)
        # 印を結んだ手。人さし指を立て、残りの指は前で組む
        paw='c98347'
        shade=lambda p:mix('8f5128','e0a468',step(1.30,1.80,p[1])*.6+step(.86,1.04,p[2])*.5)
        sheet(paw,lambda t,u:(s*(.125+.110*sin(pi*t)*cos(u)),1.475-.150*cos(pi*t),.885+.115*sin(pi*t)*sin(u)),12,24,.4,.12,'vinyl',shade)
        sheet(paw,limb([(.085,1.50,.900),(.066,1.66,.915),(.056,1.80,.905),(.050,1.875,.890)],[.066,.064,.058,.012]),12,18,.4,.06,'vinyl',shade)
        sheet(paw,limb([(.125,1.50,.85),(.112,1.65,.845),(.102,1.755,.835)],[.066,.060,.012]),8,16,.3,.06,'vinyl',shade)
        for j in range(3):
            y=1.545-.078*j+(.022 if s>0 else 0)
            sheet(paw,limb([(.190,y+.008,.925),(.120,y+.012,1.005),(.045,y,1.012),(.012,y-.006,.985)],[.046,.049,.046,.012]),9,16,.25,.05,'vinyl',shade)
        sheet(leather,limb([(.30,1.40,.81),(.235,1.43,.86),(.175,1.455,.90),(.150,1.465,.915)],[.122,.130,.122,.105]),8,28,.2,.12,'leather')

    part('Scarf',(.63,1.64,0))
    line=[(.58,1.70,-.02),(.95,1.80,-.14),(1.28,2.00,-.24),(1.60,2.24,-.22),(1.96,2.27,-.26)]
    def flow(t,v):
        q=t*(.76+.20*abs(v)**.8+.03*v)
        p=curve_at(line,q); w=.13+.27*step(.05,.75,q)
        way=(curve_at(line,min(1,q+.02))-curve_at(line,max(0,q-.02))).normalized()
        side=Vector((-way.y,way.x,.25)).normalized()
        wave=.105*step(.05,.5,q)*sin(8.5*q-1.3+1.1*v)+.045*step(0,.3,q)*sin(3.3*pi*v*.5+3*q+.6)
        return p+side*(v*w)+Vector((0,.02*sin(6*q),wave))
    ribbon(silk,flow,1,1.7,36,16,.017,'silk')
    ball(silk,.70,1.735,-.02,.155,.150,.16,.4,k='silk')

def swirl_flame(s,cx,cy,cz,size=1):
    """腕の先の火の玉。まるく巻いた渦から、炎の舌が立ちのぼる。"""
    def colour(p):
        x=(s*p[0]-cx)/size; y=(p[1]-cy)/size
        return mix(mix('fff27a','ffb81a',step(.05,.27,(x*x+y*y)**.5)),'ff4a08',step(.16,.80,y))
    def orb(t,u):
        a=pi*t; far=sin(a) if t<.5 else 2-sin(a); d=min(u,2*pi-u)
        groove=2.718**(-(d/.55)**2)*step(.03,.25,far)*step(1.05,.80,far)
        q=.255*size*(1-.17*groove); th=2.2-u-1.45*2*pi*far
        return (s*(cx+q*sin(a)*cos(th)),cy+q*sin(a)*sin(th),cz+q*cos(a)*.74)
    sheet('ffd43a',orb,26,40,.8,.25,'flame',colour)
    path=[(cx+x*size,cy+y*size,cz+z*size) for x,y,z in [(.085,.0,-.03),(.125,.17,-.02),(.085,.34,-.02),(.055,.48,-.03),(.115,.62,-.04),(.215,.75,-.06),(.25,.92,-.08)]]
    sheet('ffb52a',limb(path,[.15*size,.150*size,.150*size,.125*size,.092*size,.052*size,.002],s,.8,(0,0,1)),30,20,1.1,.15,'flame',colour)

def lantern():
    paper='ff9a1c'; iron='2a2226'
    part('Body',(0,1.9,0))
    ribs=11; low,high=1.02,2.90
    def size(q): return .665+.42*max(0,1-(2*q-1)**2)**.8
    def shell(t,u):
        # 骨と骨の間で紙が内へたわむ
        g=(t*ribs)%1; sag=1-(2*g-1)**2
        r=size(t)*(1+.018)-.030*sag**.8
        r*=1-.006*sag*(.5+.5*cos(9*u+int(t*ribs)*1.7))
        return (r*cos(u),low+(high-low)*t,r*.93*sin(u))
    def lit(p):
        q=(p[1]-low)/(high-low); g=(q*ribs)%1; bone=1-step(.0,.16,min(g,1-g))
        heart=2.718**(-((p[1]-1.62)/.78)**2-(p[0]/1.1)**2)
        c=mix('ff7c08','ffe22a',heart)
        return mix(c,'ff5a04',.6*bone)
    sheet(paper,shell,ribs*8,64,1.95,1.0,'lamp',lit)
    for i in range(1,ribs):
        q=i/ribs; r=size(q)*1.016
        tube(mix('ff7a10','ffa61c',2.718**(-((q-.35)/.3)**2)),[(r*cos(a),low+(high-low)*q,r*.93*sin(a)) for a in [j*pi/28 for j in range(57)]],.014,6,k='lamp',sharp=True)
    # 上下の黒塗りの枠。ふちに丸みを付け、金のびょうを打つ
    for y,h,r in [(.90,.135,.76),(3.00,.125,.76)]:
        prof=[(0,-1),(.80,-1),(.86,-.98),(.90,-1.10),(.97,-1.12),(1.0,-1.0),(1.0,-.55),(.985,0),(1.0,.55),(1.0,1.0),(.97,1.12),(.90,1.10),(.86,.98),(.80,.95),(0,.95)]
        def rim_(t,u,y=y,h=h,r=r):
            q=t*(len(prof)-1); i=min(len(prof)-2,int(q)); f=q-i
            a=prof[i][0]*(1-f)+prof[i+1][0]*f; b=prof[i][1]*(1-f)+prof[i+1][1]*f
            return (r*a*cos(u),y+h*b,r*.95*a*sin(u))
        sheet(iron,rim_,28,72,.6,.7,'lacquer',lambda p:mix('1a1418','4a3a38',.5+.5*sin(3*__import__('math').atan2(p[2],p[0])+.6)))
        for j in range(8):
            a=pi/8+j*pi/4
            ball(gold,r*1.005*cos(a),y,r*.955*sin(a),.052,.052,.052,k='gold',n=14)
        for q in (-.86,.86):
            tube(gold,[(r*1.004*cos(a),y+h*q,r*.954*sin(a)) for a in [j*pi/28 for j in range(57)]],.012,6,sharp=True)
    # 蝶に結んだ紅白の綱
    for s in (-1,1):
        rope([(s*.06,3.30,.50),(s*.30,3.44,.46),(s*.62,3.62,.40),(s*.90,3.58,.36),(s*.98,3.36,.36),(s*.80,3.20,.42),(s*.45,3.22,.50),(s*.06,3.26,.52)],.082,10)
        rope([(s*.08,3.26,.54),(s*.40,3.24,.60),(s*.70,3.12,.62),(s*.87,2.98,.60),(s*.93,2.84,.58)],.074,5)
        tassel(s*.94,2.78,.58,1.45,s*.05)
        rope([(s*.05,3.24,.45),(s*.40,3.22,.30),(s*.62,3.20,.0),(s*.45,3.2,-.35),(0,3.2,-.50)],.070,7)
    ball('b0202a',0,3.29,.50,.15,.13,.12,k='felt')
    crest(0,3.30,.58,1.05)

    part('Face',(0,2.22,.92))
    ex,ey,ez=0,2.225,.965
    part('EyeL',(ex,ey,ez))
    A,B=.575,.485
    ball('7a2c0c',ex,ey,ez-.035,A*1.045,B*1.05,.150,k='lacquer',n=48)
    ball('fff6e6',ex,ey,ez,A,B,.165,k='gloss',n=48)
    ix,iy=ex-.02,ey+.045
    def tea(p):
        d=(((p[0]-ix)/.262)**2+((p[1]-iy)/.252)**2)**.5; w=__import__('math').atan2(p[1]-iy,p[0]-ix)
        c=mix('4a200e','a8602a',step(.12,-.22,p[1]-iy)+.12*sin(17*w))
        return mix(c,'1e0c08',step(.80,.96,d))
    sheet('6a3216',lambda t,u:(ix+.262*sin(pi*t)*cos(u),iy+.252*sin(pi*t)*sin(u),ez+.128+.052*cos(pi*t)),20,44,.6,.25,'gloss',tea)
    ball('120706',ix,iy+.005,ez+.158,.142,.140,.032,k='gloss',n=28)
    ball('ffffff',ix-.120,iy+.040,ez+.186,.062,.050,.012,-.2,k='shine',n=24)
    ball('ffe9c8',ix+.105,iy-.105,ez+.176,.026,.026,.010,k='shine',n=16)
    part('BrowL',(0,2.496,1.09))
    # 眠そうな重いまぶた。下のふちは少し傾いた一文字
    def lid(t,u):
        a=pi*t; x=sin(a)*cos(u); y=sin(a)*sin(u); z=cos(a)
        cut=.20-.13*x
        if y<cut: 
            y=cut+(y-cut)*.05
        return (ex+x*A*1.07,ey+y*B*1.075,ez+.020+z*.185+.012*step(cut+.12,cut,y))
    sheet('ff9b15',lid,28,52,1.0,.5,'vinyl',lambda p:mix('f07210','ffa63a',step(2.35,2.72,p[1])))
    sheet('2a0f0a',limb([(-.625,ey+B*.335,ez+.055),(-.45,ey+B*.285,ez+.155),(-.22,ey+B*.245,ez+.200),(.02,ey+B*.205,ez+.212),(.25,ey+B*.165,ez+.200),(.46,ey+B*.125,ez+.145),(.625,ey+B*.085,ez+.045)],[.008,.024,.028,.028,.028,.022,.006]),30,12,1.2,.03,'lacquer')
    part('Mouth',(0,1.63,.94))
    zz=lambda x,y:(1.028*size((y-low)/(high-low))*.93)*max(.02,1-(x/(1.03*size((y-low)/(high-low))))**2)**.5
    def outline(q,u):
        x=.445*q*cos(u); y=q*sin(u)
        return x,1.655+.105*(x/.445)**2-.015*x+(y*.012 if y>0 else y*.265*(1-.35*cos(u)**2))
    def maw(t,u):
        q=sin(pi*t); x,y=outline(q,u); return (x,y,zz(x,y)+(.012 if t<=.5 else -.05))
    sheet('4a0f0c',maw,18,52,.5,.4,'vinyl',lambda p:mix('2e0808','8a2214',step(1.62,1.42,p[1])))
    rim=[outline(1,i*2*pi/52) for i in range(53)]
    tube('8a2c0c',[(x,y,zz(x,y)+.010) for x,y in rim],.018,6,k='vinyl',sharp=True)
    # べろんと出した舌。まん中に溝
    def tongue(t,u):
        p=curve_at([(.0,1.600,1.00),(-.02,1.545,1.105),(-.045,1.440,1.155),(-.065,1.320,1.150),(-.075,1.225,1.115),(-.078,1.195,1.09)],t)
        w=curve_at([(.12,0,0),(.205,0,0),(.225,0,0),(.215,0,0),(.120,0,0),(.004,0,0)],t).x
        d=.062*min(1,w/.12)
        x=w*cos(u); z=d*sin(u)
        if sin(u)>0: z-=.040*2.718**(-(x/.042)**2)*step(.02,.18,t)*step(.98,.7,t)
        return (p.x+x,p.y,p.z+z)
    sheet('f4646a',tongue,26,34,.5,.2,'wet',lambda p:mix('d8404c','ff8d8c',step(1.60,1.28,p[1])))
    select('Face')

    part('Tassel',(0,.91,0))
    tube('3a2a24',[(0,.80,0),(0,.70,0)],.07,14,k='lacquer')
    ball(gold,0,.625,0,.150,k='gold')
    tube(gold,[(.085*cos(a),.488,.085*sin(a)) for a in [j*pi/12 for j in range(25)]],.030,8,sharp=True)
    def fringe(t,u):
        r=(.085+.125*step(0,.4,t)+.045*t)*(1+.11*step(.05,.35,t)*abs(cos(5.5*u))*1.4-.05)*(1 if t<.96 else .5)
        return (r*cos(u),.485-.40*min(1,t/.96)+.018*cos(11*u)*step(.8,.96,t),r*sin(u))
    sheet('d81f2c',fringe,14,66,.4,.2,'silk')
    for s in (-1,1):
        part('Left' if s<0 else 'Right',(s*1.26,1.6,0))
        sheet('ffa21c',limb([(.90,1.52,.10),(1.10,1.44,.22),(1.30,1.42,.30),(1.42,1.45,.33)],[.115,.105,.095,.08],s),12,20,.6,.1,'flame',lambda p:mix('ff7a10','ffc62a',step(1.0,1.4,abs(p[0]))))
        swirl_flame(s,1.52,1.50,.36,.92)

def tako_cup(center,normal,up,r,lip,inside):
    """吸盤と口。外周からくぼみまで折り返し、中心に向けて色を深くする。"""
    side=up.cross(normal).normalized()
    n=32 if r>.18 else 14
    profile=[(.76,-.34),(1,.02),(1.02,.25),(.92,.49),(.72,.58),(.52,.49),(.445,.24),(.37,.037),(0,.024)]
    grid=[[tuple(center+r*(h*normal+w*(side*cos(t)+up*sin(t)))) for t in [j*2*pi/n for j in range(n)]]
          for w,h in profile]
    patch(lip,grid,[i*r*.3 for i in range(len(grid))],r,'wet')
    P=parts[current]
    P['color'][-3*n:]=[inside]*(3*n)

def tako_leg(s,i):
    # 外側の二本は高く掲げ、手前の六本は床をはうように巻き返す
    paths=[
        [(.244,1.156,.398),(.278,.822,.661),(.323,.53,.921),(.424,.323,1.138),(.614,.297,1.224),(.764,.432,1.224)],
        [(.517,1.168,.207),(.673,.814,.426),(.963,.538,.611),(1.154,.433,.785),(1.274,.315,.921),(1.278,.215,1.011)],
        [(.663,1.167,-.245),(1.039,.646,-.05),(1.416,.321,.23),(1.724,.341,.419),(1.829,.62,.527),(1.705,.848,.491),(1.506,.831,.431),(1.447,.716,.419)],
        [(.611,1.282,-.289),(1.067,1.445,-.202),(1.417,1.684,-.078),(1.537,2.035,.063),(1.422,2.286,.118),(1.229,2.325,.147),(1.152,2.197,.134)]]
    radii=[[.275,.267,.259,.245,.203,.13],[.312,.304,.281,.254,.205,.134],
           [.328,.275,.252,.234,.209,.172,.124,.063],[.295,.279,.257,.245,.225,.188,.103]]
    pts=[Vector((s*x,y,z)) for x,y,z in paths[i]]
    part(('Left' if s<0 else 'Right')+str(i),tuple(pts[0].lerp(pts[1],.59)))
    spine,width=curve(pts,radii[i],6)
    # 沿った方向と正面から吸盤の向きを求める。先端では少し内側に巻き込む
    frames=[]; rows=[]; run=[0.]
    for j,(p,d) in enumerate(zip(spine,width)):
        t=(spine[min(j+1,len(spine)-1)]-spine[max(j-1,0)]).normalized()
        guide=Vector((s*[-.27,-.086,.17,-.095][i],-.19 if i<3 else 0,1))
        side=t.cross(guide).normalized()
        if j and side.dot(frames[-1][1])<0: side=-side
        front=side.cross(t)
        frames.append((t,side,front))
        if j: run.append(run[-1]+(p-spine[j-1]).length)
        rows.append([tuple(p+d*(front*cos(a)+side*sin(a))) for a in [(k-12)*pi/12 for k in range(24)]])
    t=frames[-1][0]
    tip=spine[-1]; d=width[-1]
    for j in range(1,6):
        a=pi*j/10
        rows.append([tuple(tip+(Vector(v)-tip)*cos(a)+d*t*sin(a)) for v in rows[len(spine)-1]])
        run.append(run[len(spine)-1]+d*a)
    # 太い足を小さく巻く内側だけ、隣り合う断面が交差しないよう均す
    if i<2:
        for _ in range(9):
            smooth=[*rows]
            bend=Vector((s*.605,.555,1.122)) if i==0 else Vector((s*1.103,.241,.89))
            for j in range(11,len(spine)):
                smooth[j]=[]
                for k,v in enumerate(rows[j]):
                    weight=.68*max(0.,1.-(Vector(v)-bend).length/.281)
                    p0=Vector(v)
                    mid=(Vector(rows[j-1][k])+Vector(rows[j+1][k]))*.5
                    smooth[j].append(tuple(p0.lerp(mid,weight)))
            rows=smooth
    patch('a638c4',rows,run,.263,'wet')
    # 触手の裏は淡い珊瑚色。吸盤の根元は皮膚の中に埋める
    P=parts[current]
    start=[11,10,9,7][i]
    for j in range(start,len(spine)):
        for k in range(-2,3):
            rim=abs(k)==2 or j in (start,len(spine)-1)
            P['color'][24*j+12+k]='d35399' if rim else 'f17e98'
    for j in [[14,20,26],[14,21,28],[11,17,23,28,34],[9,14,19,24,30]][i]:
        t,side,front=frames[j]
        r=width[j]*.439
        tako_cup(spine[j]+front*(width[j]+.006),front,t,r,'ffb5b6','c44c66')

def tako_crown():
    # 六つの山の間を丸く落とし、天辺から内壁へ折り返す
    n=96
    def point(a,h,extra):
        rise=(.5+.5*cos(6*a))**2
        r=.795+.009*h+.022*rise*h+extra
        return (r*sin(a),2.412+h*(.39+.343*rise)+.361*cos(a),r*.87*cos(a))
    profile=[(0,-.06),(0,0),(.04,.013),(.1,.006),(.89,.005),(.969,.019),(1,.009),(1,-.046),(.95,-.063),(0,-.06)]
    rows=[[point(j*2*pi/n,h,extra) for j in range(n)] for h,extra in profile]
    patch('ffb61b',rows,[h for h,_ in profile],.758,'gold')
    for h,r in [(.06,.033),(.978,.024)]:
        tube('ffdd66',[point(j*2*pi/n,h,.013) for j in range(n+1)],r,8,k='gold',sharp=True)
    for j in range(6):
        a=j*pi/3
        x,y,z=point(a,1,0)
        ball(gold,x,y+.044,z,.11,n=24)
        x,y,z=point(a+pi/6,.48,.017)
        ball('ffe386',x,y,z,.054,k='gold')
    # 菱形にカットした宝石。面の継ぎ目に独立した法線を持たせる
    for c,r,z,k in [(gold,.176,.743,'gold'),('12d0e8',.131,.786,'gloss')]:
        def diamond(w,h):
            return [(r*w*x,3.085+r*w*y*1.12,z+h) for x,y in [(0,1),(-1,0),(0,-1),(1,0)]]
        base=diamond(1,0)
        patch(c,[diamond(.92,-.073),base],[0,.073],r,k)
        for j in range(4):
            a,b=base[j],base[(j+1)%4]
            peak=(0,3.085,z+.081)
            P=parts[current]; offset=len(P['v'])
            normal=(Vector(b)-Vector(a)).cross(Vector(peak)-Vector(a)).normalized()
            P['v']+=[a,b,peak]; P['n']+=[tuple(normal)]*3
            P['f'].append((offset,offset+1,offset+2,offset+2))
            P['color']+=[c]*3; P['kind']+=[k]*3
            P['spine']+=[(0,1,0)]*3; P['count']+=[5]*3; P['coat']+=[None]*3

def tako_cape():
    # 金のふちを付けた波模様のマント。前を開けて裏地を紫にする
    for s in [-1,1]:
        def cape(u,t,offset=0):
            # 肩口から裾へ、端を少し反らす
            a=.56+u*(pi-.56)
            r=.772+.612*t+.076*sin(4*a)*t+offset
            return (s*r*sin(a),1.681-.791*t+.076*cos(5*a)*t+.312*cos(a),.9*r*cos(a)-.244)
        rows=[]
        for j in range(13):
            t=j/12
            rows.append([cape(m/28,t) for m in range(29)]+[cape(m/28,t,-.041) for m in range(28,-1,-1)])
        patch('471d3d',rows,[j/12 for j in range(13)],1,'lacquer')
        P=parts[current]
        for j in range(13):
            P['color'][j*58+29:j*58+58]=['491c45']*29
        tube(gold,[cape(m/48,1) for m in range(49)],.026,8,sharp=True)
        # 波模様の肩布。上と下の輪郭を別々に補間し、薄い厚みをつける
        top=[(.433,1.537,.816),(.658,1.78,.713),(.896,1.706,.659),(1.068,1.527,.598),(1.258,1.342,.49),(1.455,1.169,.316)]
        bottom=[(.433,1.537,.816),(.563,1.319,.817),(.792,1.178,.838),(1.004,1.141,.788),(1.268,1.174,.571),(1.455,1.169,.316)]
        def edge(path):
            return curve([Vector((s*x,y,z)) for x,y,z in path],[1]*len(path),5)[0]
        high,low=edge(top),edge(bottom)
        rows=[]
        for a,b in zip(high,low):
            rows.append([tuple(a.lerp(b,.5-.5*cos(t))+Vector((0,0,.31*(a-b).length*sin(t)))) for t in [m*pi/12 for m in range(24)]])
        patch('069eac',rows,[i*.043 for i in range(len(rows))],.25,'lacquer')
        tube(gold,low,.036,10,sharp=True)
        tube('fff6dd',[(s*.624,1.485,.935),(s*.538,1.446,.925),(s*.473,1.572,.876),(s*.614,1.713,.841),(s*.792,1.693,.859),(s*.88,1.589,.899),(s*.823,1.486,.939),(s*.765,1.528,.939)],[.014,.051,.049,.049,.051,.042,.032,.01],12,k='porcelain')
        tube('fff6dd',[(s*.944,1.291,.925),(s*.883,1.336,.94),(s*.916,1.422,.936),(s*1.042,1.438,.855),(s*1.125,1.335,.844),(s*1.247,1.314,.682)],[.013,.037,.046,.043,.04,.003],10,k='porcelain')

def tako_cord():
    for level in [-1,1]:
        for j in range(2):
            path=[]
            for m in range(57):
                a=(m-28)/28
                t=5*pi*a+j*pi
                path.append((a*.818,1.347+level*(.031+.156*abs(a))+.046*sin(t),.859-.271*a*a+.044*cos(t)))
            tube(red if j else ivory,path,.073,10,k='cloth',sharp=True)
    for s in [-1,1]:
        tube(red,[(s*.158,1.237,.839),(s*.203,1.093,1.049),(s*.269,.782,1.137)],[.055,.088,.136],14)
        ball(ivory,s*.206,1.081,1.061,.104,.078,.097)
        for j in range(-3,4):
            tube('df1626',[(s*.219+j*.023,1.012,1.119),(s*.268+j*.036,.762,1.235-.006*j*j)],[.019,.032],6,k='cloth',sharp=True)
    ball(gold,0,1.347,.944,.213,.213,.082,n=32)
    ring('ffdf5c',0,1.347,.997,.178,.178,.024,k='gold')
    for j in range(2):
        x=-.086+.123*j; y=1.282+.034*j
        ball(ink,x,y,1.037,.047,.034,.015)
        tube(ink,[(x+.035,y,1.036),(x+.035,y+.142,1.036)],.013,8,sharp=True)
    tube(ink,[(-.051,1.424,1.036),(.072,1.458,1.036)],.019,8,sharp=True)

def octopus():
    part('Body',(0,0,0))
    ball('66207b',0,.929,0,.943,.704,.783,k='wet')
    tako_cape()
    tako_cord()
    part('Face',(0,1.53,0))
    # 下ぶくれの頬から王冠へ続く輪郭
    rows=[]
    for j in range(29):
        a=pi*(j/28-.5)
        r=cos(a)*(1-.189*sin(a))
        rows.append([(1.01*r*sin(t),2.158+.815*sin(a),.86*r*cos(t)) for t in [m*pi/24 for m in range(48)]])
    patch('a336bf',rows,[j*.091 for j in range(29)],.96,'wet')
    for s in [-1,1]:
        part('EyeL' if s<0 else 'EyeR',(s*.384,2.362,.735))
        ball('351238',s*.408,2.366,.725,.296,.173,.089,s*.264,k='lacquer')
        ball('fff6f1',s*.396,2.348,.754,.273,.158,.086,s*.244,k='gloss')
        ball('087381',s*.326,2.369,.822,.143,.139,.039,k='gloss')
        ball('0bc4c7',s*.315,2.348,.843,.12,.109,.026,k='gloss')
        ball('191127',s*.308,2.398,.86,.098,.098,.026,k='gloss')
        ball('ffffff',s*.356,2.398,.889,.03)
        part('BrowL' if s<0 else 'BrowR',(s*.403,2.534,.784))
        tube('391234',[(s*.131,2.457,.863),(s*.276,2.495,.864),(s*.531,2.666,.741),(s*.652,2.581,.613),(s*.708,2.485,.612)],[.011,.059,.061,.033,.003],12,k='vinyl')
        tube(ink,[(s*.122,2.58,.858),(s*.17,2.464,.873),(s*.384,2.476,.846),(s*.639,2.518,.733),(s*.768,2.586,.604)],[.002,.041,.039,.034,.003],12)
        select('Face')
        cheek=[]
        for j in range(25):
            a=j*.332+.35
            x=.704+(.009+.006*j)*cos(a)
            y=2.029+(.009+.006*j)*sin(a)
            h=(y-2.158)/.815
            z=.86*max(.01,(1-h*h)*(1-.189*h)**2-(x/1.01)**2)**.5
            cheek.append((s*x,y,z))
        tube('ff708a',cheek,[.009+.0013*j for j in range(25)],8,sharp=True,k='vinyl')
    tako_crown()
    part('Mouth',(0,2.136,.938))
    ball('c53a66',0,2.136,.869,.19,.19,.088,k='wet')
    tako_cup(Vector((0,2.136,.966)),Vector((0,0,1)),Vector((0,1,0)),.212,'ff748d','711535')
    for s in [-1,1]:
        for i in range(4):
            tako_leg(s,i)

def scroll(c,x,y,z,r,side=1,k='cloth'):
    points=[]
    for j in range(21):
        t=j*.33
        d=r*(.1+.045*j)
        points.append((x+side*d*cos(t),y+d*sin(t),z))
    tube(c,points,[r*(.14+.009*j) for j in range(21)],8,k=k,sharp=True)

def dragon_coil():
    # 首から尾まで一本の曲線。各断面で、腹の中央が向く方向を指定する。
    knots=[
        ((-.21,2.62,-.04),.39,(-.8,0,1)),
        ((-.05,2.16,-.02),.43,(-.92,.05,1)),
        ((-.31,1.77,.14),.46,(-.66,.26,1)),
        ((-.75,1.32,.23),.49,(-.88,.32,1)),
        ((-.82,.78,.32),.50,(-.96,-.14,1)),
        ((-.40,.46,.48),.45,(-.38,-1.2,.92)),
        ((.39,.411,.49),.4,(0,-1,.25)),
        ((1.044,.663,.24),.373,(0,-1,-.05)),
        ((1.101,1.022,-.30),.343,(-.56,-1,.65)),
        ((.621,1.187,-.535),.332,(-.37,-1,1)),
        ((.04,.949,-.68),.32,(.1,-1,1)),
        ((-.84,.767,-.76),.31,(0,-1,1)),
        ((-1.325,.569,-.46),.292,(-.58,-1,.46)),
        ((-1.295,.314,.014),.275,(-.71,-1,.51)),
        ((-.66,.26,-.04),.25,(0,-1,.82)),
        ((.33,.236,-.09),.231,(0,-1,1)),
        ((1.12,.341,-.09),.203,(0,-1,1)),
        ((1.64,.652,-.12),.156,(.65,-.62,.42)),
        ((1.773,1.14,-.158),.11,(1,0,.36)),
        ((1.62,1.56,-.154),.058,(1,.47,.24))]
    pts,r,dirs=zip(*knots)
    steps=5
    spine,width=curve(list(map(Vector,pts)),r,steps)
    guides,_=curve(list(map(Vector,dirs)),r,steps)
    rows=[]; belly=[]; along=[0.]
    for i,(p,d,guide) in enumerate(zip(spine,width,guides)):
        if i: along.append(along[-1]+(p-spine[i-1]).length)
        t=(spine[min(i+1,len(spine)-1)]-spine[max(0,i-1)]).normalized()
        side=t.cross(guide).normalized()
        front=side.cross(t)
        def at(a,radius):
            return tuple(p+radius*(front*cos(a)+side*sin(a)))
        rows.append([at(j*pi/20,d) for j in range(40)])
        # 腹板の端を金の胴に埋め、断面を閉じる
        arc=[(j-9)*.098 for j in range(19)]
        belly.append([at(a,d+.023*(1-.67*(abs(a)/.89)**6)) for a in arc]+[at(a,d-.025) for a in arc[::-1]])
    scale_s=[0.]
    for i,d in enumerate(width[1:],1):
        scale_s.append(scale_s[-1]+(along[i]-along[i-1])*.372/max(.169,d))
    patch('ffb716',rows,scale_s,.277,'scale')
    patch('ffead1',belly,along,.4,'belly')
    # 背の炎と、手前の巻き毛状の金飾り
    for x,y,z,a in [(-1.2,1.01,.02,-1),(-1.33,.73,-.22,-1),(-1.42,.46,-.17,-1),
                    (.28,1.32,-.64,1),(.61,1.413,-.64,1),(.97,1.31,-.53,1),(1.22,1.08,-.36,1)]:
        tube('1261be',[(x,y,z),(x+.16*a,y+.184,z),(x+.408*a,y+.229,z),(x+.52*a,y+.17,z)],[.11,.109,.06,.002],12,k='mane')
    for i in range(4):
        tube(blue,[(.23+i*.198,.627,.52),(.39+i*.198,.819,.53),(.585+i*.183,.861,.52)],[.108,.064,.002],12,k='mane')
    # 如意雲の浮き彫り
    tube(gold,[(-.658,.932,.735),(-.498,.662,.857),(-.249,.581,.943),
               (-.099,.657,.962),(-.143,.764,.958),(-.245,.749,.936),(-.228,.683,.953),(-.191,.686,.956)],
              [.002,.076,.091,.078,.057,.044,.026,.008],16)
    tube(gold,[(-.371,.689,.91),(-.294,.816,.876),(-.117,.849,.871),(.046,.759,.899),
               (.13,.637,.916),(.38,.552,.932),(.654,.641,.876)],[.006,.066,.083,.107,.091,.054,.002],16)
    tube(gold,[(.018,.714,.905),(.094,.51,.947),(.26,.434,.948)],[.084,.051,.002])
    part('Tail',(1.644,1.44,-.15))
    # 尾炎は外側の青から芯に向かって水色にする
    for col,z,path in [
        ('0756ca',-.18,[(1.404,1.579),(1.289,1.806),(1.378,2.084)]),
        ('0874ef',-.175,[(1.803,1.581),(1.921,1.746),(1.887,1.985)]),
        ('0c97ff',-.139,[(1.552,1.864),(1.731,2.202),(1.519,2.539)]),
        ('09dfff',-.023,[(1.453,1.706),(1.465,1.89),(1.593,2.079)]),
        ('48fcff',.029,[(1.598,1.652),(1.662,1.797),(1.62,1.974)])]:
        tube(col,[(1.652,1.397,-.15)]+[(x,y,z) for x,y in path],
             [.042,.167,.135,.003] if col=='0c97ff' else [.032,.107,.082,.002],14,k='mane')

def dragon_mane():
    # 大きなS字の房と、その表面を流れる細い房。頭の回転に追従させる
    for s in [-1,1]:
        for i,(y,reach,rise,depth) in enumerate([(2.28,.79,-.353,.51),(2.43,1.044,-.28,.691),
                (2.583,1.18,-.12,.86),(2.73,1.327,.12,.913),(2.898,1.03,.29,.86),(3.05,.822,.35,.72)]):
            path=[(s*.408,y,.005),(s*.678,y+.066,-.187),(s*reach*.81,y+.158+rise*.6,-depth*.68),
                  (s*reach,y+rise,-depth),(s*(reach+(.114 if i==3 else -.109)),y+rise+(.189 if i>=3 else -.231),-depth-.174)]
            tube(['083e93','064eab','106bcb','086ddd','1084eb','1995fa'][i],path,[.136,.216,.179,.091,.002],14,k='mane')
            if i%2:
                tube('2ab4ff',[(x+s*d,yy+.055,zz+d*.55) for (x,yy,zz),d in zip(path,[.12,.195,.151,.048,0])],[.012,.051,.044,.023,.002],10,k='mane')
        # 双角と枝角
        tube(gold,[(s*.48,2.962,.095),(s*.718,3.344,.005),(s*.996,3.465,-.109),(s*1.21,3.523,-.205),(s*1.316,3.65,-.217),(s*1.328,3.77,-.23)],[.14,.117,.093,.075,.051,.014],16)
        tube(gold,[(s*.677,3.232,.052),(s*.783,3.511,.064),(s*.827,3.675,.127)],[.097,.084,.051],16)
        for x,y,z,r in [(.601,3.161,.049,.141),(.896,3.435,-.07,.106)]:
            tube('f59c11',[(s*x,y,z),(s*(x+.021),y+.021,z-.01)],[r,r*.96],20,k='gold')
    for j in range(-2,3):
        x=j*.151
        tube('0f8dea' if j%2 else '195dc2',[(x,2.939,.458),(x*1.25,3.172,.287),(x*1.42,3.341,.015),(x*1.321,3.46,-.332),(x*1.19,3.704-.09*abs(j),-.511)],[.092,.151,.131,.081,.002],16,k='mane')

def dragon_head():
    part('Face',(0,2.364,0))
    dragon_mane()
    ball(gold,0,2.788,.045,.739,.527,.657,k='gold',n=36)
    ball(gold,0,2.721,.591,.361,.342,.519,k='gold',n=24)
    ball(gold,0,2.596,.974,.361,.199,.398,k='gold')
    ball(gold,0,2.592,1.245,.353,.163,.191,k='gold')
    # 上あごから喉へ続く暗い口内。下あごは別に動く
    ball('510f21',0,2.383,.693,.366,.235,.333,k='wet')
    ball('661323',0,2.445,.885,.307,.085,.401,k='wet')
    for s in [-1,1]:
        part('EyeL' if s<0 else 'EyeR',(s*.401,2.775,.638))
        ball('602400',s*.414,2.773,.603,.263,.181,.121,s*.286,k='lacquer')
        ball('fff8dd',s*.404,2.777,.645,.261,.167,.131,s*.29,k='gloss')
        ball('0198bc',s*.399,2.761,.747,.151,.143,.071,k='gloss')
        ball('092342',s*.407,2.756,.803,.073,.096,.032,k='gloss')
        ball('ffffff',s*.436,2.795,.838,.029,k='gloss')
        part('BrowL' if s<0 else 'BrowR',(s*.4,2.943,.706))
        for j in range(2):
            tube('fff8ec',[(s*(.095+j*.098),2.776+j*.033,.897),(s*.386,2.933+j*.085,.794),(s*(.635-j*.09),3.052+j*.075,.586),(s*(.757-j*.142),3.236+j*.048,.411)],[.028,.104-j*.031,.073-j*.015,.002],16,k='porcelain')
        select('Face')
        tube(gold,[(s*.191,2.594,.806),(s*.455,2.608,.715),(s*.647,2.71,.492),(s*.821,2.856,.304),(s*1.047,3.019,.167)],[.027,.061,.14,.086,.002])
        scroll(gold,s*.695,2.711,.675,.126,s,'gold')
        for j in range(2):
            tube(ivory,[(s*.306,2.469,.754),(s*.645,2.451+j*.091,.457),(s*.957,2.573+j*.126,.179)],[.074,.095,.002],16,k='porcelain')
        scroll(ivory,s*.643,2.464,.729,.099,s,'porcelain')
        ball('61270b',s*.173,2.636,1.405,.079,.04,.026,s*.47,k='lacquer')
        tube(gold,[(s*.079,2.613,1.426),(s*.178,2.709,1.369),(s*.275,2.685,1.329)],[.015,.039,.009],12)
        tube(ivory,[(0,2.495,1.429),(s*.246,2.467,1.372),(s*.357,2.504,1.121),(s*.393,2.528,.851),(s*.461,2.451,.588)],[.056,.059,.043,.055,.062],16,k='porcelain')
        for j,(x,z,d) in enumerate([(.217,1.33,.182),(.302,1.134,.083),(.321,.983,.177),(.317,.826,.071)]):
            tube(ivory,[(s*x,2.48,z),(s*x,2.464-d*.58,z),(s*(x-.023),2.463-d,z-.052)],[.066 if j%2==0 else .046,.038,.003],12,k='porcelain')
        tube(ivory,[(s*.255,2.483,1.356),(s*.593,2.469,1.186),(s*.92,2.348,1.041)],[.029,.032,.021],12,k='porcelain')
        # 奥のひげは鼻先で手前へ巻き、横顔でも左右の輪郭が読めるようにする
        whisker=[(1.255,2.401,.838),(1.467,2.722,.695),(1.835,2.739,.456),(2.033,2.551,.341),(2.133,2.645,.228)] if s>0 else [
            (1.214,2.322,1.196),(1.484,2.48,1.235),(1.498,2.691,1.096),(1.401,2.774,.927),(1.319,2.703,.798)]
        tube(gold,[(s*.92,2.348,1.041)]+[(s*x,y,z) for x,y,z in whisker],[.024,.024,.022,.019,.014,.002],10)
    part('Mouth',(0,2.379,.584))
    ball('801b26',0,2.198,.769,.28,.119,.271,k='wet')
    ball('ff7469',0,2.157,.921,.178,.082,.217,k='wet')
    ball(ivory,0,2.046,.902,.285,.088,.247,k='porcelain')
    for s in [-1,1]:
        tube(ivory,[(s*.393,2.46,.62),(s*.313,2.327,.695),(s*.251,2.091,.904),(s*.167,2.046,1.096),(0,2.049,1.119)],[.087,.098,.066,.053,.052],16,k='porcelain')
        tube(ivory,[(s*.182,2.099,1.025),(s*.192,2.233,1.087)],[.051,.003],12,k='porcelain')
        tube(ivory,[(s*.18,2.046,.939),(s*.213,1.915,.936),(s*.252,1.867,1.021)],[.062,.048,.003],12,k='porcelain')
    tube(ivory,[(0,2.044,1.012),(0,1.916,1.015),(0,1.844,1.111)],[.115,.087,.002],14,k='porcelain')
    # 顔の原点を基準にし、飛行時の目・眉・口も同じ量だけ移動する
    for name in ['Face','EyeL','EyeR','BrowL','BrowR','Mouth']:
        obj=parts[name]
        dy=-.038 if name=='Mouth' else 0
        obj['v']=[(x-.20,y+dy,z) for x,y,z in obj['v']]
        x,y,z=obj['origin']
        obj['origin']=(x-.20,y+dy,z)

def dragon():
    part('Body',(0,0,0))
    dragon_coil()
    select('Body')
    # 紅白のより綱と音符の飾り
    for j in range(2):
        path=[]
        for i in range(85):
            a=i*pi/42
            r=.495+.041*cos(12*a+j*pi)
            path.append((-.301+r*sin(a),1.778-.114*cos(a)+.044*sin(12*a+j*pi)+.086*sin(a),.151+r*cos(a)))
        tube(red if j else ivory,path,.062,8,k='cloth',sharp=True)
    ball(gold,-.447,1.651,.71,.192,.192,.07)
    ring('ffd456',-.447,1.651,.759,.155,.155,.021,k='gold')
    for j in range(2):
        x=-.516+j*.108
        y=1.605+j*.026
        ball(ink,x,y,.788,.042,.031,.014)
        tube(ink,[(x+.032,y,.787),(x+.032,y+.113,.787)],.014,8)
    tube(ink,[(-.484,1.719,.787),(-.374,1.745,.787)],.018,8)
    for s in [-1,1]:
        tube(red,[(-.438+s*.145,1.574,.701),(-.438+s*.237,1.376,.84),(-.438+s*.347,1.15,.94)],[.04,.049,.124],14,k='cloth')
        ball(gold,-.438+s*.237,1.376,.84,.061)
    dragon_head()
    part('Orb',(-1.235,1.587,.887))
    ball('039bfd',-1.235,1.587,.887,.331,k='pearl',n=36)
    for s in [-1,1]:
        shoulder=(-.644+s*.277,1.219,.29)
        part('Left' if s<0 else 'Right',shoulder)
        tube(gold,[shoulder,(-.958+s*.351,1.217,.709),(-1.235+s*.309,1.49,.866)],[.131,.119,.124],16)
        for j in range(3):
            a=(.19+j*.554) if s<0 else (-.083-j*.499)
            x=-1.235+s*.337*cos(a)
            y=1.587+.337*sin(a)
            tube(gold,[(-1.235+s*.323,1.507,.81),(x,y,.91),
                       (x-s*.032,y-.024*sin(a),1.066),(x-s*.12,y-.127*sin(a)-.019,1.188)],
                       [.073,.092,.074,.004],14)

def stroke(x,y,points,wide):
    """折れ線で引いた模様の濃さ(0-1)。wide は点ごとの半分の太さ。"""
    best=9
    for (ax,ay),(bx,by),p,q in zip(points,points[1:],wide,wide[1:]):
        dx,dy=bx-ax,by-ay; t=max(0,min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy)))
        best=min(best,((x-ax-t*dx)**2+(y-ay-t*dy)**2)**.5-(p+(q-p)*t))
    return step(.014,-.014,best)

def bolt(c,rails,z,thick,k='gold',s=1,paint=None):
    """稲妻の板。rails は両側のふちの点の組、z は位置から奥行きを返す式。"""
    rows=[]
    for i in range(len(rails)-1):
        (a,b),(d,e)=rails[i],rails[i+1]
        for j in range(4 if i<len(rails)-2 else 5):
            t=j/4; L=Vector((*a,0)).lerp(Vector((*d,0)),t); R=Vector((*b,0)).lerp(Vector((*e,0)),t)
            row=[]
            for v,h in [(0,0),(.04,.7),(.14,1),(.5,1.12),(.86,1),(.96,.7),(1,0),(.9,-.6),(.5,-.6),(.1,-.6)]:
                p=L.lerp(R,v); row.append((s*p.x,p.y,z(p.x,p.y)+h*thick))
            rows.append(row)
    patch(c,rows,[.04*i for i in range(len(rows))],.1,k,paint,None,True)

BOLT=[((-.05,.50),(.28,.50)),((-.28,-.05),(.10,.12)),((-.02,-.05),(.32,.12)),((-.24,-.58),(-.24,-.58))]

def fist(c,d,skin,s=1,size=1,k='vinyl',paint=None,coat=None):
    """棒をにぎった手。c はにぎる位置、d は棒の向き。"""
    c=Vector(c); d=Vector(d).normalized()
    e2=Vector((0,0,1)); e2=(e2-d*e2.dot(d)).normalized(); e1=d.cross(e2); mid=c-e2*.10*size
    sheet(skin,lambda t,u:(s*(mid.x+size*.205*sin(pi*t)*cos(u)),mid.y+size*.235*cos(pi*t),mid.z+size*.175*sin(pi*t)*sin(u)),14,26,.5,.2,k,paint,coat)
    for j in range(3):
        o=c+d*size*(.150-.140*j); r=.142*size
        pts=[tuple(o+r*(e1*cos(q)*1.12+e2*sin(q))) for q in [-.55+.80*i for i in range(6)]]
        sheet(skin,limb(pts,[.030*size,.088*size,.094*size,.094*size,.088*size,.03*size],s,.95,tuple(d)),15,14,.4,.08,k,paint,coat)
    pts=[tuple(c+size*(e1*x+d*y+e2*z)) for x,y,z in [(-.155,.02,.06),(-.150,.10,.13),(-.095,.170,.205),(-.010,.200,.225)]]
    sheet(skin,limb(pts,[.06*size,.086*size,.084*size,.012],s,.95,tuple(d)),12,14,.3,.08,k,paint,coat)

def drum(x,y,z,r,body,deep=.2,studs=10,turn=0):
    """三つ巴の小太鼓。正面を向く。"""
    prof=[(0,1.0),(.45,1.0),(.70,.99),(.76,.94),(.79,.84)]
    def head(t,u):
        q=t*(len(prof)-1); i=min(len(prof)-2,int(q)); f=q-i
        a=prof[i][0]*(1-f)+prof[i+1][0]*f; b=prof[i][1]*(1-f)+prof[i+1][1]*f
        return (x+r*a*cos(u),y+r*a*sin(u),z+deep*b)
    sheet('f8e4c0',head,8,36,.4,r,'porcelain',lambda p:mix('fbeacb','d8ae74',step(.62,.79,((p[0]-x)**2+(p[1]-y)**2)**.5/r)*.6))
    if body: sheet(body,lambda t,u:(x+r*(.80+.20*sin(pi*t)**.6)*cos(u),y+r*(.80+.20*sin(pi*t)**.6)*sin(u),z+deep*(.90-1.7*min(1,t/.8))) if t<=.8 else (x+r*4*(1-t)*cos(u),y+r*4*(1-t)*sin(u),z-deep*.8),10,36,.4,r,'lacquer')
    for i in range(studs):
        a=i*2*pi/studs+.2
        ball(gold,x+r*.965*cos(a),y+r*.965*sin(a),z+deep*.42,r*.085,r*.085,r*.085,k='gold',n=10)
    for j in range(3): comma('2a2430',x,y,z+deep*1.0+.004,turn+j*2*pi/3+1.9,r*1.42,n=(20,8))

def tiger():
    navy='2c3157'; snow='eaf0ff'; cloud='5b5684'
    white=lambda p:'fff8f0'
    part('Body',(0,0,0))
    marks=[([(.62,1.52),(.36,1.46),(.43,1.36),(.20,1.27)],[.075,.055,.050,.004]),([(.68,1.27),(.44,1.24),(.48,1.16),(.28,1.12)],[.07,.05,.045,.004]),([(.03,1.115),(.18,1.14),(.36,1.09)],[.012,.05,.004])]
    def belly(p):
        x,y,z=p; v=max(stroke(abs(x),y,*m) for m in marks) if z>-.05 else step(.55,.70,.5+.5*sin(y*17+1.2*sin(abs(x)*6)))
        return mix(mix('b9bedb',snow,step(.8,1.5,y)),navy,v)
    def torso(t,u):
        q=sin(pi*t)**.6
        return (.69*q*cos(u)*(1+.05*step(.6,.2,t)),.80+.98*t,.50*q*sin(u)*(1+.12*step(.6,.25,t)))
    sheet(snow,torso,22,46,1.2,.6,'fur',belly,lambda p,nn:(.040,(p[0]*.2,-1,.1)))
    # 雷雲の座。大きな渦を重ねる
    fog=lambda lo,hi:(lambda p:mix('38345a','7d78a8',step(lo,hi,p[1]+.35*p[2])))
    for x,y,z,r,w,f in [(-.36,.34,.36,.400,1,(-.05,.05,1)),(.38,.40,.33,.405,-1,(.08,.05,1)),(-1.02,.42,.10,.375,-1,(-.25,.1,1)),(1.02,.42,.10,.375,1,(.25,.1,1)),(-.72,.22,.24,.275,-1,(-.1,-.1,1)),(.78,.22,.22,.275,1,(.1,-.1,1)),(-.62,.40,-.40,.42,1,(-.5,.2,-1)),(.62,.40,-.40,.42,-1,(.5,.2,-1)),(0,.46,-.50,.46,1,(0,.3,-1))]:
        curl(cloud,x,y,z,r,w,1.3,f,'vinyl',fog(y-r*.8,y+r*1.2),.34)
    sheet(cloud,lambda t,u:(1.02*sin(pi*t)*cos(u),.42+.30*cos(pi*t),-.02+.50*sin(pi*t)*sin(u)),14,40,.6,.6,'vinyl',fog(.1,.9))
    for s,pts in [(-1,[(1.04,.70,.05),(1.12,.90,.04),(1.05,1.02,.02),(.92,1.05,.0)]),(1,[(1.10,.68,.0),(1.24,.80,-.02),(1.30,.93,-.04),(1.25,1.04,-.06)])]:
        sheet(cloud,limb(pts,[.17,.13,.07,.002],s,.8,(0,0,1)),14,14,.4,.12,'vinyl',fog(.6,1.1))
    for s in (-1,1):
        z=lambda x,y:front(s*x,y)
        k=.50
        bolt('ffc21a',[((.88+k*a[0],.25+k*a[1]),(.88+k*b[0],.25+k*b[1])) for a,b in BOLT],lambda x,y:.50-.10*(x-.8),.035,'gold',s)
        # 袴と、足
        path,rad=curve([Vector(p) for p in [(.20,.93,-.04),(.46,.93,.10),(.68,.83,.26),(.62,.70,.44)]],[.30,.345,.31,.19],5)
        def leg(t,u,s=s):
            q=t*(len(path)-1); i=min(len(path)-2,int(q)); f=q-i
            p=path[i].lerp(path[i+1],f); r=rad[i]*(1-f)+rad[i+1]*f
            way=(path[min(len(path)-1,i+2)]-path[max(0,i-1)]).normalized(); x=way.cross(Vector((0,1,.2))).normalized(); y=x.cross(way)
            fold=1+(.010+.05*step(.6,1,t)+.03*step(.3,0,t))*cos(12*u+1.1*sin(3*u))+.015*sin(3*u+6*t)
            q=p+r*fold*(x*cos(u)+y*sin(u)); return (s*q.x,q.y,q.z)
        sheet(navy,leg,22,56,1.0,.4,'felt',lambda p:mix('1f2244','4a4f86',step(.6,1.2,p[1])))
        k=.44
        bolt('ffc21a',[((.66+k*a[0],.88+k*a[1]),(.66+k*b[0],.88+k*b[1])) for a,b in BOLT],lambda x,y:front(s*x,y)+.004,.022,'gold',s)
        band((.605,.685,.465),(-.10,-.55,.75),.195,.045,'cfc4cc','felt',s,.032)
        fx,fz=.60,.62
        def foot(t,u):
            a=pi*t; q=Vector((sin(a)*cos(u),sin(a)*sin(u),cos(a)))
            return (s*(fx+.10*q.z+.205*q.x*(1+.2*q.z)),.625+.135*q.y,fz+.235*q.z)
        pads=lambda p:mix('c4c8e0','f2f5ff',step(.50,.70,p[1]))
        sheet(snow,foot,12,28,.5,.2,'felt',pads)
        for j in range(3):
            q=j-1; x,zz=fx+.10+q*.135,fz+.195-.035*q*q
            sheet(snow,lambda t,u,x=x,zz=zz:(s*(x+.083*sin(pi*t)*cos(u)),.610+.088*sin(pi*t)*sin(u),zz+.095*cos(pi*t)),10,16,.2,.08,'felt',pads)
    # 腰の綱
    rope([(.72*sin(a),1.030-.03*cos(a),.03+.56*cos(a)) for a in [pi+i*2*pi/12 for i in range(13)]],.078,26)
    crest(0,1.00,.63,.86)
    for s in (-1,1):
        rope([(s*.10,.90,.63),(s*.19,.80,.69),(s*.24,.72,.72)],.050,1.6)
        tassel(s*.25,.69,.73,1.08,s*.03)

    part('Halo',(0,2,-.5))
    tube(gold,[(1.53*cos(a),2+1.53*sin(a),-.59) for a in [i*2*pi/64 for i in range(65)]],.062,12,sharp=True)
    for j in range(6):
        a=-.142+j*(pi+.284)/5
        drum(1.53*cos(a),2+1.53*sin(a),-.56,.32,'c8202a',.185,10,.4*j)

    part('Face',(0,1.59,0))
    def bump(x,y,cx,cy,a,b): return 2.718**(-((x-cx)/a)**2-((y-cy)/b)**2)
    H=2.235
    def head(t,u):
        a=pi*t; x=.985*sin(a)*cos(u); y=.735*sin(a)*sin(u); z=.70*cos(a); q=abs(x)
        x*=1+.08*step(.1,-.4,y)
        if a<pi/2:
            z+=.130*bump(x,y,0,-.12,.30,.17)+.055*bump(q,y,.115,-.105,.12,.09)-.060*bump(q,y,.385,.09,.24,.17)+.035*bump(q,y,.60,-.28,.25,.2)+.03*bump(x,y,0,-.42,.3,.14)
        return (x,H+y,.10+z)
    lines=[([(0,2.99),(0,2.80),(0,2.60)],[.080,.085,.003]),([(.02,2.86),(.19,2.905),(.34,2.87)],[.060,.058,.003]),([(.02,2.755),(.17,2.80),(.30,2.755)],[.055,.052,.003]),
           ([(1.0,2.42),(.76,2.44),(.83,2.33),(.60,2.27)],[.068,.062,.052,.004]),([(1.02,2.16),(.76,2.20),(.81,2.09),(.62,2.05)],[.068,.062,.052,.004])]
    def coat_colour(p):
        x,y,z=abs(p[0]),p[1],p[2]
        c=mix('bfc4e0','eef3ff',step(1.55,2.15,y))
        if z<.05: return mix(c,navy,step(.52,.68,.5+.5*sin(y*15+1.4*sin(x*5))))
        c=mix(c,'e9b9b4',.35*bump(x,y,.62,2.0,.2,.13))
        return mix(c,navy,max(stroke(x,y,*l) for l in lines))
    def length(p,nn):
        x,y,z=abs(p[0]),p[1],p[2]
        clear=1 if z<.1 else step(.75,1.5,((x-.375)/.29)**2+((y-2.375)/.20)**2)*step(.7,1.5,(x/.24)**2+((y-1.90)/.19)**2)*step(.7,1.7,(x/.12)**2+((y-2.17)/.08)**2)
        return ((.020+.062*step(.62,.98,x))*clear,(p[0]*1.2,(y-2.2)-.10,-.25))
    sheet(snow,head,40,72,1.6,.9,'fur',coat_colour,length)
    # 耳
    for s in (-1,1):
        ex,ey=.655,2.885
        def ear(t,u,s=s):
            a=pi*t; r=sin(a); c,d=cos(u)*r,sin(u)*r
            w=.265*c*(1-.34*max(0,d)); l=.31*d+.07*max(0,sin(u))**3*r
            z=.115*cos(a)-(.125*step(.78,.35,r) if t<.5 else 0)
            return (s*(ex+w*.90+l*.42),ey+l*.90-w*.42,.02+z)
        def far(p):
            x,y=s*p[0]-ex,p[1]-ey; w=(x*.90-y*.42)/.265; l=(y*.90+x*.42)/.33; return (w*w+l*l)**.5
        sheet(navy,ear,18,34,.8,.3,'fur',lambda p:mix('f0b8b4','2c3157',step(.60,.72,far(p)+(1 if p[2]<-.02 else 0))),lambda p,nn:(.050,(s*.42,.90,.1)))
    sheet(navy,limb([(.02,2.90,.12),(.0,3.06,.12),(-.06,3.20,.08),(-.19,3.29,.03)],[.17,.145,.085,.003],1,.8,(0,0,1)),14,18,.5,.15,'fur',lambda p:navy,lambda p,nn:(.035,(-.5,.8,0)))
    # ほおとあごの、束になった毛
    def tuft(pts,rad,col,s=1,flat=.62,long=.04):
        way=Vector(pts[-1])-Vector(pts[0])
        sheet(col,limb(pts,rad,s,flat,(0,0,1)),9,12,.4,.13,'fur',lambda p:mix(mix(col,'a3a9cc' if col==snow else '14172e',.5),col,step(.0,.35,(Vector((s*p[0],p[1],p[2]))-Vector(pts[0])).length)),lambda p,nn:(long,(s*way.x,way.y,way.z)))
    for s in (-1,1):
        for x,y,l,dy in [(.86,2.44,.40,-.02),(.90,2.20,.44,-.12),(.84,1.96,.40,-.20)]:
            tuft([(x-.10,y+.05,-.02),(x+l*.45,y+.03,-.05),(x+l*.8,y+dy*.6,-.07),(x+l,y+dy+.03,-.09)],[.15,.155,.085,.003],navy,s)
            tuft([(x-.14,y-.05,.16),(x+l*.22,y-.08,.15),(x+l*.48,y-.12+dy*.4,.12),(x+l*.68,y-.12+dy,.09)],[.13,.130,.075,.003],snow,s)
        for x,y,z,dx,l in [(.20,1.61,.56,.03,.27),(.41,1.66,.50,.07,.25),(.61,1.74,.38,.12,.24)]:
            tuft([(x-.02,y+.12,z-.06),(x,y,z),(x+dx*.6,y-l*.55,z+.01),(x+dx,y-l,z-.02)],[.09,.120,.082,.003],snow,s,.6,.032)
    tuft([(0,1.74,.56),(0,1.60,.63),(0,1.40,.65),(0,1.24,.61)],[.10,.150,.105,.003],snow,1,.6,.032)
    for s in (-1,1):
        gaze(s,.372,2.365,.735,.226,.158,('b06a08','ffcb2e','2a1408'),.22,.050,'14142a',.88)
        part('BrowL' if s<0 else 'BrowR',(s*.40,2.54,.83))
        z=lambda x,y:.905-.62*max(0,x-.22)**1.6
        bolt('ffb81a',[((.100,2.385),(.100,2.385)),((.325,2.600),(.385,2.450)),((.265,2.800),(.475,2.600)),((.86,2.755),(.86,2.755))],z,.040,'gold',s)
    part('Mouth',(0,1.90,.83))
    fz=lambda x,y:front(x,y,'Face')
    def outline(q,u):
        x=q*cos(u); y=q*sin(u)
        return x*(.205-.022*y),1.905+(y*.150 if y>0 else y*.190)-(.040*(1-min(1,abs(x)/.5)) if y>0 else 0)*q
    def maw(t,u):
        q=sin(pi*t); x,y=outline(q,u); return (x,y,fz(x,y)+(.014 if t<=.5 else -.05))
    sheet('4a0d18',maw,18,44,.4,.3,'vinyl',lambda p:mix('26060c','7a1a26',step(2.0,1.72,p[1])))
    tube('2a1a2a',[(x,y,fz(x,y)+.010) for x,y in [outline(1,i*2*pi/44) for i in range(45)]],.015,6,k='vinyl',sharp=True)
    sheet('ee6070',lambda t,u:(.130*sin(pi*t)*cos(u),1.800+.075*sin(pi*t)*sin(u),fz(0,1.80)+.008+.045*cos(pi*t)),12,26,.3,.12,'wet')
    for s in (-1,1):
        for x,y,l,r in [(.118,2.030,-.105,.030),(.125,1.755,.085,.026)]:
            z=fz(x,y)+.018
            sheet('fffaf0',limb([(x,y-l*.2,z-.01),(x,y+l*.3,z+.010),(x-.006,y+l,z+.006)],[r,r*1.05,.002],s,.8,(0,0,1)),8,12,.1,.03,'gloss')
    select('Face')
    for s in (-1,1):
        tube('2a2138',[(0,2.110,fz(0,2.11)+.012),(s*.07,2.080,fz(.07,2.08)+.012),(s*.15,2.092,fz(.15,2.092)+.010),(s*.205,2.135,fz(.205,2.135)+.006)],[.012,.014,.012,.003],6,k='lacquer')
    def nose(t,u):
        q=sin(pi*t); return (.090*q*cos(u)*(1+.30*sin(u)*q),2.170+.055*q*sin(u),fz(0,2.17)+.010+.050*cos(pi*t))
    sheet('3a2a48',nose,12,24,.2,.1,'lacquer')

    for s in (-1,1):
        part('Left' if s<0 else 'Right',(s*.47,1.455,.044))
        def bands(p):
            x,y=abs(p[0]),p[1]; w=.5+.5*sin(x*17.5+1.0+1.6*step(.1,.5,p[2])*(y-1.3)*4)
            return mix(mix('b9bedb','eef3ff',step(1.0,1.5,y)),navy,step(.70,.82,w)*step(.45,.55,x)*step(1.22,1.34,y))
        arm=[(.40,1.50,-.02),(.62,1.46,.06),(.84,1.32,.26),(.965,1.235,.435)]
        sheet(snow,limb(arm,[.12,.225,.205,.165],s),18,28,.8,.2,'fur',bands,lambda p,nn:(.040*step(.86,.76,abs(p[0])),(s*.7,-.5,.6)))
        way=Vector((.55,-.38,.74))
        sheet('2a2333',limb([(.845,1.315,.275),(.90,1.278,.345),(.955,1.240,.420)],[.206,.200,.186],s),6,34,.2,.2,'leather')
        for q,r in [((.845,1.315,.275),.206),((.958,1.238,.424),.188)]: band(q,way,r,.018,s=s,thick=.018)
        # 雷太鼓のばち
        a,b=Vector((.885,.80,.62)),Vector((1.225,1.70,.62)); d=(b-a).normalized()
        sheet('7a4322',limb([tuple(a),tuple(a.lerp(b,.03)),tuple(a.lerp(b,.5)),tuple(b)],[.004,.078,.070,.066],s),18,16,1.0,.07,'wood')
        band(tuple(a.lerp(b,.60)),tuple(d),.076,.030,s=s,thick=.020)
        cx,cy=1.225,1.665
        def cask(t,u): 
            r=.255*(.86+.14*sin(pi*t)**.5)
            return (s*(cx+r*cos(u)),cy+r*sin(u),.79-.34*t)
        sheet('e8c68e',cask,10,36,.4,.25,'horn')
        drum(s*cx,cy,.60,.300,None,.205,0,.5)
        fist(a.lerp(b,.40),d,snow,s,.98,'felt',lambda p:mix('b9bedb','ffffff',step(.55,.84,p[2])))
        rope([tuple(a+Vector((0,.03,0))),(.90,.72,.60),(.955,.66,.58)],.036,1.6)
        tassel(s*.97,.62,.58,1.05,s*.05)

def tsukikage():
    plum='3a1a5e'; violet='7a3fd6'; rose='e8245f'; ivory_='f6f0f4'; night='1c1230'
    # 九つの尾。根元の濃い紫から、金の輪をはさんで白い毛先へ
    for i in range(9):
        a=(i-4)*.48
        part('Tail'+str(i),(0,1,-.65))
        r=2.25+.16*(i%2)
        def pos(q,c,z=0): return Vector((q*sin(a)+c*cos(a),1+q*cos(a),-.78-.08*q+z))
        side=1 if i>4 else -1 if i<4 else .5
        points=[pos(.05,0),pos(.70,-.10*side),pos(1.25,-.13*side,.03),pos(1.75,-.05*side,.05),pos(r-.05,.08*side,.05),pos(r+.30,.17*side,.02),pos(r+.58,.13*side,-.03)]
        size=[.10,.23,.335,.385,.335,.200,.004]
        line=[curve_at(points,j/60) for j in range(61)]
        def where(p): return min(range(61),key=lambda j:(line[j]-Vector(p)).length)/60
        def shade(p):
            t=where(p); jag=.018*sin(19*__import__('math').atan2(p[2]+.9,(p[0]*cos(a)-(p[1]-1)*sin(a))))
            return mix(mix(plum,violet,step(.18,.62,t)),ivory_,step(.70,.76,t+jag))
        def flow(p,nn):
            j=round(where(p)*60); way=line[min(60,j+2)]-line[max(0,j-2)]
            return (.030+.095*step(.05,.45,j/60)*(1 if j<56 else .7),tuple(way))
        sheet(plum,limb(points,size,1,.82,(0,0,1)),22,22,2.6,.38,'fur',shade,flow)
        w=(line[42]-line[38]).normalized()
        band(line[39],w,.392,.034,k='gold',thick=.030)

    part('Body',(0,1,0))
    def robe(t,u):
        # すそへ広がり、肩でつぼむ
        q=min(1,t/.045)**.5*(1-(max(0,t-.62)/.38)**2)**.5; wide=.10*step(.34,.0,t)
        fold=1+.022*step(.35,.05,t)*cos(14*u+1.5*sin(2*u))+.010*sin(5*u+4*t)*step(.05,.3,t)
        return ((.735+wide)*q*cos(u)*fold,.20+1.62*t,(.60+wide)*q*sin(u)*fold)
    # 月と雲を散らした、夜空の絹
    sheet(plum,robe,34,60,1.7,.75,'silk',lambda p:mix('241040','5a2c96',step(.2,1.6,p[1])))
    for s in (-1,1):
        for d,col,w in [(0,rose,.100),(.120,'fff0e0',.040)]:
            tube(col,[(s*(.58-d),1.66,.24),(s*(.40-d),1.44,.50),(s*(.17-d),1.12,.70),(s*.03-s*d*.4,.95,.700)],w,14,k='silk')
        # すそと、足袋
        tube(gold,[(s*.850*sin(q),.300,.712*cos(q)) for q in [i*pi/16 for i in range(17)]],.030,8,k='gold',sharp=True)
        def foot(t,u):
            q=pi*t; v=Vector((sin(q)*cos(u),sin(q)*sin(u),cos(q)))
            split=1-.16*2.718**(-((v.x-.12)/.09)**2)*step(.45,.8,v.z)
            return (s*(.43+.06*v.z+.250*v.x*(1+.18*v.z)),max(.012,.16+.165*v.y*(1-.2*v.z)),.48+.40*v.z*split)
        sheet('fbf3f6',foot,18,34,.7,.25,'felt',lambda p:mix('c9b8d4','fffafc',step(.02,.26,p[1])))
        band((s*.43,.285,.38),(0,1,.18),.235,.030,rose,'silk',thick=.03)
        cx=s*.50
        lay(gold,spiral(cx-s*.05,.62,.115,-pi/2,1.35,-s,24)[::-1]+[(cx+s*.06,.505),(cx+s*.12,.52)],.016,.004,'gold')
    rope([(.80*sin(q),.755-.03*cos(q),.02+.665*cos(q)) for q in [pi+i*2*pi/12 for i in range(13)]],.074,26)
    crest(0,.735,.77,.95)
    for s in (-1,1):
        rope([(s*.10,.63,.78),(s*.20,.52,.84),(s*.25,.43,.87)],.050,1.8)
        tassel(s*.26,.40,.87,1.12,s*.03)
    # 首の鈴
    def bell(t,u):
        q=pi*t; r=.215*(1+.05*2.718**(-((t-.5)/.05)**2)); return (r*sin(q)*cos(u),1.28+r*cos(q),.83+r*sin(q)*sin(u))
    sheet(gold,bell,24,34,.7,.2,'gold')
    ball(night,0,1.20,1.028,.036,.036,.02,k='lacquer'); tube(night,[(0,1.20,1.026),(0,1.10,.985)],.013,6,k='lacquer',sharp=True)
    rope([(.50*sin(q),1.60-.17*cos(q)*step(-.2,1,cos(q)),.10+.60*cos(q)) for q in [pi+i*2*pi/12 for i in range(13)]],.050,24,'silk',('e8245f','ffb51c'))

    part('Face',(0,2.19,0))
    H=2.30
    def bump(x,y,cx,cy,a,b): return 2.718**(-((x-cx)/a)**2-((y-cy)/b)**2)
    def head(t,u):
        q=pi*t; x=1.10*sin(q)*cos(u); y=.86*sin(q)*sin(u); z=.80*cos(q); w=abs(x)
        x*=1+.10*step(.25,-.15,y)*step(-.75,-.3,y)-.16*step(-.35,-.8,y)
        if q<pi/2:
            z+=.235*bump(x,y,0,-.27,.27,.17)+.05*bump(w,y,.15,-.27,.13,.10)-.07*bump(w,y,.44,.02,.26,.18)+.04*bump(w,y,.68,-.25,.25,.2)
        return (x,H+y,z)
    def mask(p):
        x,y,z=abs(p[0]),p[1],p[2]
        c=mix('cdbcd8',ivory_,step(1.55,2.15,y))
        if z<.05: return mix(c,plum,step(2.35,2.70,y))
        # 目じりへはね上がる、紅のくま取り
        wing=[(.20,2.17),(.44,2.20),(.72,2.36),(.98,2.62)]
        c=mix(c,rose,stroke(x,y,wing,[.115,.165,.115,.004]))
        c=mix(c,rose,stroke(x,y,[(.22,2.42),(.44,2.52),(.74,2.60),(.98,2.66)],[.05,.095,.075,.004]))
        c=mix(c,plum,step(1.10,.90,((x-.47)/.30)**2+((y-2.31)/.20)**2))
        for k,(yy,l) in enumerate([(2.05,.30),(1.87,.25)]):
            c=mix(c,rose,stroke(x,y,[(.66,yy-.03),(.66+l*.55,yy+.02),(.66+l,yy+.11)],[.010,.050,.012]))
        c=mix(c,rose,step(1.12,.88,(x/.075)**2+((y-2.76)/.14)**2))
        return c
    def length(p,nn):
        x,y,z=abs(p[0]),p[1],p[2]
        clear=1 if z<.1 else step(.8,1.6,((x-.46)/.30)**2+((y-2.31)/.20)**2)*step(.7,1.6,(x/.24)**2+((y-1.90)/.09)**2)*step(.7,1.7,(x/.13)**2+((y-2.05)/.08)**2)
        return ((.024+.066*step(.55,1.0,x))*clear,(p[0]*1.2,(y-2.2)-.08,-.25))
    sheet(ivory_,head,42,76,1.7,.95,'fur',mask,length)
    # 高く立つ耳
    for s in (-1,1):
        a0,a1=Vector((.66,2.72,-.02)),Vector((1.17,3.86,-.08)); d=a1-a0; n=Vector((d.y,-d.x,0)).normalized()
        def ear(t,u,s=s):
            q=pi*t; r=sin(q); c,e=cos(u)*r,sin(u)*r
            l=.5+.5*e; w=.385*c*(1-l)**.62*1.45*(1-.10*l); z=.15*cos(q)*(1-.55*l)-(.17*step(.80,.35,r)*(1-.5*l) if t<.5 else 0)
            p=a0+d*l+n*w; return (s*p.x,p.y,p.z+.10+z)
        def rim(p):
            v=Vector((s*p[0],p[1],0))-Vector((a0.x,a0.y,0)); l=v.dot(d)/d.dot(d); w=v.dot(n)
            c=w/max(.02,.385*max(.001,1-l)**.62*1.45*(1-.1*l)); return (c*c+(2*l-1)**2)**.5
        sheet(plum,ear,22,38,1.4,.4,'fur',lambda p:mix('ff5a86' if p[1]>3.0 else 'ff86a6',plum,step(.66,.78,rim(p)+(1 if p[2]<.0 else 0))),lambda p,nn:(.052,tuple((s*d.x,d.y,.1))))
        ball(gold,s*1.165,2.02,.26,.105,k='gold',n=20)
        tassel(s*1.19,1.90,.27,1.45,s*.03,rose)
        def tuft(pts,rad,col,long=.05):
            way=Vector(pts[-1])-Vector(pts[0])
            sheet(col,limb(pts,rad,s,.66,(0,0,1)),10,14,.5,.15,'fur',lambda p:mix('bba8cc',col,step(.0,.4,(Vector((s*p[0],p[1],p[2]))-Vector(pts[0])).length)),lambda p,nn:(long,(s*way.x,way.y,way.z)))
        tuft([(.80,2.16,.16),(1.12,2.20,.14),(1.36,2.33,.10),(1.52,2.52,.05)],[.22,.235,.135,.003],ivory_)
        tuft([(.78,1.96,.14),(1.05,1.92,.12),(1.27,1.97,.08),(1.44,2.10,.03)],[.19,.190,.110,.003],ivory_)
        tuft([(.62,1.78,.14),(.82,1.66,.12),(1.00,1.63,.08),(1.15,1.70,.04)],[.16,.155,.090,.003],ivory_)
    for x,l in [(0,.30),(-.24,.23),(.24,.23)]:
        pts=[(x,1.72,.44),(x*1.05,1.60,.54),(x*1.1,1.60-l*.6,.60),(x*1.12,1.60-l,.58)]
        sheet(ivory_,limb(pts,[.12,.150,.095,.003],1,.6,(0,0,1)),10,14,.5,.15,'fur',lambda p:mix('bba8cc',ivory_,step(1.76,1.56,p[1])),lambda p,nn:(.040,(0,-1,.1)))
    # 切れ長の目
    for s in (-1,1):
        gaze(s,.455,2.300,.800,.225,.150,('5a1fb0','c07bff','1a0a30'),.34,.050,night,.84)
        part('BrowL' if s<0 else 'BrowR',(s*.46,2.466,.88))
        sheet(night,limb([(.155,2.255,.955),(.29,2.375,.965),(.47,2.465,.930),(.67,2.540,.80),(.86,2.655,.60)],[.008,.052,.060,.045,.003],s,.75,(0,0,1)),20,16,.8,.06,'lacquer')
    fz=lambda x,y:front(x,y,'Face')
    part('Mouth',(0,1.89,1.037))
    def outline(q,u):
        x=.175*q*cos(u); y=q*sin(u)
        return x,1.888+.050*(abs(x)/.175)**1.6+(y*.010 if y>0 else y*.078)
    def grin(t,u):
        q=sin(pi*t); x,y=outline(q,u); return (x,y,fz(x,y)+(.012 if t<=.5 else -.04))
    sheet('5a1024',grin,12,34,.3,.15,'vinyl')
    ball('f2607a',0,1.852,fz(0,1.852)+.004,.070,.026,.020,k='wet')
    for s in (-1,1):
        z=fz(.11,1.90)+.016
        sheet('fffaf4',limb([(.108,1.920,z),(.106,1.885,z+.006),(.102,1.848,z+.004)],[.018,.017,.002],s,.8,(0,0,1)),7,10,.1,.02,'gloss')
    select('Face')
    for s in (-1,1):
        tube(night,[(0,1.945,fz(0,1.945)+.008),(s*.05,1.905,fz(.05,1.905)+.010),(s*.12,1.900,fz(.12,1.90)+.010),(s*.19,1.945,fz(.19,1.945)+.006),(s*.225,1.99,fz(.225,1.99)+.003)],[.009,.012,.012,.010,.003],6,k='lacquer')
    def nose(t,u):
        q=sin(pi*t); return (.092*q*cos(u)*(1+.30*sin(u)*q),2.045+.058*q*sin(u),fz(0,2.045)+.008+.052*cos(pi*t))
    sheet(night,nose,12,24,.2,.1,'lacquer')
    # 三日月の前立て
    def moon(t,u):
        q=pi*(.10+.80*0)+0
        a=-.62*pi+1.24*pi*t-pi/2; w=.098*max(0,sin(pi*t))**.8
        d=.305+.035*sin(pi*t)
        return ((d+w*cos(u))*cos(a),3.235+(d+w*cos(u))*sin(a),.70+.050*sin(u)*min(1,w/.05))
    sheet(gold,moon,44,16,1.2,.1,'gold')
    ball(rose,0,3.215,.70,.105,.105,.085,k='gloss',n=26)
    tube(gold,[(.128*cos(q),3.215+.128*sin(q),.70) for q in [i*pi/14 for i in range(29)]],.022,8,k='gold',sharp=True)
    tube(gold,[(.098*cos(q)*.88,2.76+.165*sin(q),fz(0,2.76)+.004) for q in [i*pi/12 for i in range(25)]],.012,6,k='gold',sharp=True)

    for s in (-1,1):
        part('Left' if s<0 else 'Right',(s*.66,1.19,.19))
        # たっぷりした袖。口に金の縁取り
        path=[(.44,1.40,.00),(.66,1.27,.16),(.86,1.10,.40),(1.00,.985,.62),(.96,1.015,.57),(.86,1.10,.40)]
        def sleeve(t,u,s=s):
            p=curve_at(path,t); r=curve_at([(q,0,0) for q in (.16,.27,.345,.400,.330,.14)],t).x
            way=Vector((.42,-.42,.74)).normalized(); x=way.cross(Vector((0,1,0))).normalized(); y=x.cross(way)
            fold=1+.040*step(.1,.4,t)*step(.60,.46,t)*cos(8*u+1.4*sin(2*u)); q=p+r*fold*(x*cos(u)+y*sin(u)*1.05)
            return (s*q.x,q.y,q.z)
        sheet(violet,sleeve,26,46,1.0,.35,'silk',lambda p:mix('4a22a0','9a5cf0',step(.7,1.5,p[1])))
        way=Vector((.42,-.42,.74)); band((1.005,.982,.628),way,.392,.030,s=s,thick=.026)
        sheet(ivory_,limb([(.90,1.06,.46),(1.00,1.00,.62),(1.06,.99,.76)],[.17,.185,.17],s),8,24,.4,.17,'fur',lambda p:'eee4f0',lambda p,nn:(.045,(s*.4,-.2,.8)))
        # 金の玉のついた、細い黒塗りのばち
        a,b=Vector((.945,.70,.955)),Vector((1.50,1.95,1.10)); d=(b-a).normalized()
        sheet(night,limb([tuple(a),tuple(a.lerp(b,.02)),tuple(a.lerp(b,.5)),tuple(b)],[.003,.062,.056,.044],s),18,14,1.3,.05,'lacquer')
        for q in (.0,.50,.90): band(tuple(a.lerp(b,q+.02)),tuple(d),.056,.020,s=s,thick=.014)
        ball(gold,s*b.x,b.y,b.z,.125,k='gold',n=28)
        tassel(s*(b.x+.02),b.y-.135,b.z+.02,.72,s*.05,rose)
        fist(a.lerp(b,.26),d,ivory_,s,.92,'felt',lambda p:mix('cbbcd6','fffafc',step(.80,1.12,p[2])))

def comma(c,x,y,z,start,size,k='felt',n=(24,12)):
    """三つ巴の1つ。丸い頭から、細い尾が外側へ回りこむ。"""
    ball(c,x+size*.190*cos(start),y+size*.190*sin(start),z,size*.148,size*.148,.012,k=k,n=2*n[1])
    def at(t,u):
        a=start+.1+2.25*t; r=size*.072*(1-t)**.9*min(1,.3+t*8)
        d=size*(.336+.056*step(.15,.6,t))-r
        return (x+(d+r*cos(u))*cos(a),y+(d+r*cos(u))*sin(a),z+.011*sin(u)*min(1,r/.02))
    sheet(c,at,n[0],n[1],.8,.1,k)

def curl(c,x,y,z,r,side=1,turns=2.2,face=(0,0,1),k='hair',paint=None,cut=.20):
    """渦を巻いた髪の玉。柱の1列をうずに沿わせ、溝を1本だけ彫る。"""
    way=Vector(face).normalized(); right=Vector((0,1,0)).cross(way).normalized(); up=way.cross(right)
    def at(t,u):
        a=pi*t; far=sin(a) if t<.5 else 2-sin(a)
        d=min(u,2*pi-u)
        groove=2.718**(-(d/.62)**2)*step(.0,.28,far)*step(1.45,1.02,far)
        q=r*(1-cut*groove)
        th=u+side*turns*2*pi*far
        p=Vector((x,y,z))+q*sin(a)*(right*cos(th)+up*sin(th))+way*(q*cos(a)*.86)
        return tuple(p)
    sheet(c,at,22,26,r*2.4,r,k,paint or (lambda p:mix('2b2036','5a4b78',step(-.8,1.,(p[1]-y)/r*.7+(p[2]-z)/r*.5))))

def demon():
    skin='e8402f'; deep='b3221f'; hair='41335a'; cream='f6dfb4'; black='2a2430'
    tone=lambda lo,hi:(lambda p:mix('c42a24','f2503a',step(lo,hi,p[1])))
    part('Body',(0,0,0))
    def torso(t,u):
        q=sin(pi*t)**.62
        return (.70*q*cos(u)*(1+.10*step(.55,.15,t)),.66+1.28*t,.50*q*sin(u)+.05*q*step(.9,.3,t)*sin(u))
    sheet(skin,torso,24,48,1.3,.6,'vinyl',tone(.6,1.9))
    # 前の開いた、なめし革の胴着
    def vest(t,u):
        a=.62+(2*pi-1.24)*(u/(2*pi))+pi/2; e=1
        x,y,z=torso(.18+.70*t,a)
        return (x*1.055*e,y,z*1.075*e)
    grid=[]
    for i in range(15):
        ts=i/14; row=[]
        for d in (1.0,.955):
            line=[]
            for j in range(41):
                a=pi/2+.60+.30*(1-ts)+(2*pi-1.20-.60*(1-ts))*j/40
                x,y,z=torso(.20+.66*ts,a); line.append((x*1.075*d,y,z*1.10*d))
            row+=line if d==1 else line[::-1]
        grid.append(row)
    patch('57464f',grid,[.07*i for i in range(15)],.6,'leather',None,None,True)
    # 虎の毛皮の腰巻き。すそはぎざぎざに裂ける
    def pelt(p):
        x,y,z=p; s=1 if x>0 else -1; q=abs(x)
        w=y*5.3+1.9*sin(q*3.1+z*2.2+s*.6)+.55*sin(z*7+q*5)
        band_=abs((w%1.5)/1.5-.5)*2
        cut=.5+.5*sin(q*8.5+z*6.5+2.4*floor_(w/1.5)+s)
        return mix('241a20',mix('dd8a12','ffc52e',step(.42,.95,y)),max(step(.27,.36,band_),step(.30,.20,cut)))
    def floor_(v): return int(v//1)
    down=lambda n:(lambda p,nn:(n,(p[0]*.15,-1,.05)))
    def waist(t,u):
        q=sin(pi*min(1,t*1.0))**.45
        return (.80*q*cos(u),.60+.44*t,.60*q*sin(u))
    sheet('ffb52a',waist,14,64,.6,.7,'fur',pelt,down(.030))
    for s in (-1,1):
        path,rad=curve([Vector(p) for p in [(.26,.92,0),(.44,.80,.02),(.60,.62,.05),(.70,.47,.07)]],[.36,.41,.415,.43],6)
        def leg(t,u,s=s):
            back=t>.86; q=min(t,.86)/.86*(len(path)-1); i=min(len(path)-2,int(q)); f=q-i
            p=path[i].lerp(path[i+1],f); r=rad[i]*(1-f)+rad[i+1]*f
            way=(path[i+1]-path[i]).normalized(); x=way.cross(Vector((0,0,1))).normalized(); z=x.cross(way)
            tear=.075*abs(((u/(2*pi)*9+.3*sin(3*u))%1)*2-1)*step(.45,.86,t)
            if back: r*=1-.42*(t-.86)/.14; p=p-way*.05*(t-.86)/.14
            p=p+way*(tear-.02)
            fold=1+.035*step(.2,.86,t)*cos(9*u+1.2*sin(2*u))
            q=p+r*fold*(x*cos(u)+z*sin(u)*.97)
            return (s*q.x,q.y,q.z)
        sheet('ffb52a',leg,26,66,.8,.42,'fur',pelt,lambda p,nn:(.030,(p[0]*.3,-1,.05)))
        # 足
        sheet(skin,limb([(.58,.66,.05),(.70,.45,.07),(.80,.28,.08),(.85,.14,.10)],[.27,.265,.235,.23],s,up=(0,0,1)),14,32,.6,.26,'vinyl',tone(.1,.7))
        band((.815,.265,.085),(.42,-1,.10),.246,.058,s=s,thick=.036)
        fx,fz=s*.90,.26
        def foot(t,u):
            a=pi*t; q=Vector((sin(a)*cos(u),sin(a)*sin(u),cos(a)))
            return (fx+s*.05*q.z+.250*q.x*(1+.24*q.z),max(.012,.115+.150*q.y*(1-.16*q.z)),fz+.335*q.z)
        sheet(skin,foot,14,32,.6,.25,'vinyl',tone(0,.25))
        for j in range(3):
            q=j-1; x,z=fx+s*.06+q*.185,fz+.285-.05*q*q
            sheet(skin,lambda t,u,x=x,z=z:(x+.108*sin(pi*t)*cos(u),max(.012,.105+.108*sin(pi*t)*sin(u)),z+.125*cos(pi*t)),12,20,.2,.1,'vinyl',tone(0,.25))
            sheet('fff0d6',lambda t,u,x=x,z=z:(x+.066*sin(pi*t)*cos(u),.082+.062*sin(pi*t)*sin(u)-.02*cos(pi*t),z+.085+.062*cos(pi*t)),10,18,.2,.06,'gloss')
    # おなかの太鼓。寄せ木の胴、張った皮、黒いびょう
    cy=1.155
    def barrel(t,u):
        r=.560+.060*sin(pi*t); g=abs(((u/(2*pi)*15)%1)*2-1); r*=1-.022*step(.86,1,g)
        return (r*cos(u),cy+r*sin(u),.32+.52*t)
    sheet('a4551f',barrel,5,90,.6,.6,'wood',lambda p:mix('7d3a14','bf6e2c',.5+.5*sin(37*int(((__import__('math').atan2(p[1]-cy,p[0])/(2*pi))%1)*15)+4)))
    prof=[(.0,.965),(.30,.965),(.50,.962),(.530,.955),(.560,.938),(.602,.905),(.622,.880),(.628,.850),(.628,.800),(.618,.775),(.590,.765),(.55,.765)]
    def head_skin(t,u):
        q=t*(len(prof)-1); i=min(len(prof)-2,int(q)); f=q-i
        r=prof[i][0]*(1-f)+prof[i+1][0]*f; z=prof[i][1]*(1-f)+prof[i+1][1]*f
        return (r*cos(u),cy+r*sin(u),z)
    sheet(cream,head_skin,22,56,.9,.6,'porcelain',lambda p:mix('fbe8c4','d9ac6c',step(.40,.63,(p[0]**2+(p[1]-cy)**2)**.5)*.75))
    for i in range(16):
        a=i*pi/8+.1
        ball(black,.596*cos(a),cy+.596*sin(a),.912,.036,.036,.034,k='lacquer',n=14)
    for j in range(3): comma(black,0,cy,.968,j*2*pi/3+1.9,1.0)
    # 肩から太鼓をつるす、紅白の綱
    for s in (-1,1):
        rope([(s*.44,1.86,-.10),(s*.50,1.86,.18),(s*.50,1.70,.44),(s*.58,1.50,.55),(s*.68,1.36,.52)],.066,7)
        ball(gold,s*.665,1.345,.555,.07,.07,.07,k='gold')
        rope([(s*.66,1.30,.50),(s*.80,1.16,.40),(s*.80,.94,.42),(s*.64,.76,.58),(s*.50,.70,.72)],.064,7)
        ball(gold,s*.49,.70,.735,.062,.062,.062,k='gold')
        rope([(s*.70,1.36,.46),(s*.84,1.33,.40),(s*.92,1.20,.40)],.050,3)
        tassel(s*.935,1.15,.41,1.12,s*.05)

    part('Face',(0,1.9,0))
    def bump(x,y,cx,cy_,a,b): return 2.718**(-((x-cx)/a)**2-((y-cy_)/b)**2)
    def head(t,u):
        a=pi*t; x=1.00*sin(a)*cos(u); y=.83*sin(a)*sin(u); z=.80*cos(a)
        x*=1+.075*step(.15,-.45,y)-.05*step(.1,.8,y); s_=abs(x)
        if a<pi/2:
            z+=.075*bump(x,y,0,-.30,.52,.26)+.050*bump(s_,y,.66,-.26,.24,.22)-.060*bump(s_,y,.38,.10,.24,.20)+.045*bump(x,y,0,.24,.5,.10)
        return (x,2.395+y,z)
    def blush(p):
        s_=abs(p[0]); c=mix('c92c25','ef4a38',step(1.65,2.7,p[1]))
        c=mix(c,'ff6a50',.55*bump(s_,p[1],.66,2.15,.24,.20))
        return mix(c,'9c1c1e',.55*bump(s_,p[1],.40,2.47,.30,.20))
    sheet(skin,head,36,60,1.7,.9,'vinyl',blush)
    # 先のとがった耳
    for s in (-1,1):
        def ear(t,u,s=s):
            a=pi*t; r=sin(a); c,d=cos(u)*r,sin(u)*r
            l=.33*c+.15*max(0,cos(u))**3*r; w=.225*d*(1-.42*c)
            z=.085*cos(a)-(.085*step(.80,.35,r)*step(-1,.2,-c+.6) if t<.5 else 0)
            return (s*(1.115+l*.86-w*.42),2.37+l*.46+w*.90,.06+z+.05*c)
        sheet(skin,ear,20,40,.7,.3,'vinyl',lambda p,s=s:mix('b02a28','ee4b39',step(.045,.115,p[2]-.0) if p[2]>.03 else 1))
        gaze(s,.390,2.455,.795,.262,.205,('5a2a12','b56a2c','200c08'),.26,.050)
        part('BrowL' if s<0 else 'BrowR',(s*.399,2.664,.86))
        pts=[(.085,2.500,.955),(.22,2.590,.955),(.42,2.700,.905),(.60,2.765,.80),(.735,2.775,.66)]
        sheet(black,limb(pts,[.012,.062,.070,.055,.006],s,.8,(0,0,1)),20,18,.75,.07,'lacquer')
        select('Face')
        # ひたいの短い眉
        sheet(hair,limb([(.13,2.72,.80),(.20,2.80,.795),(.31,2.875,.75),(.42,2.885,.69)],[.015,.090,.085,.006],s,.7,(0,0,1)),16,18,.4,.08,'hair')
        # ほおの渦
        cx,cz=.700,2.155
        pts=spiral(s*cx,cz,.135,(2.6 if s>0 else pi-2.6),1.25,1 if s>0 else 1,24) if s>0 else [(-x,y) for x,y in spiral(cx,cz,.135,2.6,1.25,1,24)]
        lay('fff0da',pts,[.010+.022*sin(pi*min(1,.12+i/24*.95))**.7 for i in range(len(pts))],-.012,'vinyl')
    # 鼻
    sheet(skin,lambda t,u:(.098*sin(pi*t)*cos(u)*(1-.25*sin(u)),2.300+.066*sin(pi*t)*sin(u),front(0,2.30)-.02+.085*cos(pi*t)) if False else (.098*sin(pi*t)*cos(u)*(1-.25*sin(u)),2.300+.066*sin(pi*t)*sin(u),.870+.080*cos(pi*t)),14,28,.2,.1,'vinyl',lambda p:mix('d8362b','ff6a50',step(2.26,2.35,p[1])))
    for s in (-1,1): ball('8c1a1a',s*.040,2.275,.935,.017,.011,.012,k='vinyl')
    face_z=lambda x,y:front(x,y,'Face')
    part('Mouth',(0,2.045,.83))
    # 大きく開けた口。上は一文字、下は丸い
    def outline(q,u):
        x=.445*q*cos(u); y=sin(u)*q
        return x,2.120+.115*(x/.445)**2+(y*.050 if y>0 else y*.285*(1-.25*abs(cos(u))))
    def maw(t,u):
        q=sin(pi*t); x,y=outline(q,u)
        return (x,y,face_z(x,y)+(.012 if t<=.5 else -.05))
    sheet('3d0b12',maw,20,56,.5,.4,'vinyl',lambda p:mix('2a070d','6b1720',step(2.05,1.86,p[1])))
    lip=[outline(1,i*2*pi/56) for i in range(57)]
    tube(deep,[(x,y,face_z(x,y)+.006) for x,y in lip],.022,8,k='vinyl',sharp=True)
    # 舌
    sheet('f2606a',lambda t,u:(.215*sin(pi*t)*cos(u),1.925+.090*sin(pi*t)*sin(u)-.02*cos(2*pi*t)+(.018 if abs(cos(u)*sin(pi*t))>.12 else 0)*sin(pi*t),face_z(0,1.93)+.010+.050*cos(pi*t)-.18*(.215*sin(pi*t)*cos(u))**2),16,32,.4,.2,'wet')
    # 上の歯ときば
    def teeth(t,u):
        x=(-1+2*t)*.330; top=2.120+.115*(x/.445)**2
        r=1 if 0<t<1 else 0
        return (x,top-.022+r*.036*sin(u),face_z(x,top-.03)+.026+r*.020*cos(u))
    sheet('fff8ea',teeth,24,14,.6,.05,'gloss')
    for s in (-1,1):
        x=.300; y=2.150
        z=face_z(x,y)+.034
        sheet('fff8ea',limb([(x+.01,y+.03,z-.01),(x,y-.02,z+.008),(x-.012,y-.09,z+.012),(x-.020,y-.150,z+.004)],[.045,.052,.034,.003],s,.75,(0,0,1)),12,16,.2,.05,'gloss')
        x=.235; y=1.905
        z=face_z(x,y)+.022
        sheet('fff8ea',limb([(x,y-.03,z),(x-.004,y+.01,z+.006),(x-.008,y+.055,z)],[.026,.030,.002],s,.8,(0,0,1)),8,12,.1,.03,'gloss')
    select('Face')
    # 髪。土台のかたまりに、渦の玉と、はねる毛先を重ねる
    dark_=lambda p:mix('261c31','54456f',step(2.3,3.5,p[1]+.3*p[2]))
    def cap_(t,u):
        a=pi*t; y=cos(a); z=sin(a)*sin(u); x=sin(a)*cos(u)
        lift=step(.95,.35,z)*step(-.75,-.05,y) if z>0 else 1
        k=.90+.13*lift
        return (1.03*x*k,2.52+.90*y*k,-.12+.82*z*(.80 if z>0 else 1)*k)
    sheet(hair,cap_,24,48,1.8,.9,'hair',dark_)
    for s in (-1,1):
        for x,y,z,r,w,f in [(.54,3.120,.52,.315,1,(.25,.12,1)),(.875,2.86,.30,.265,-1,(.55,.05,1)),(.26,3.36,.18,.330,1,(.1,.35,1)),(.80,3.20,.02,.300,-1,(.5,.3,1)),(1.00,2.56,.02,.235,1,(.7,-.1,1)),(.34,3.08,-.62,.36,1,(.3,.4,-1)),(.80,2.92,-.42,.33,-1,(.8,.3,-1)),(.30,2.50,-.84,.31,-1,(.2,0,-1)),(.78,2.36,-.52,.33,1,(.8,-.1,-1)),(.33,2.03,-.66,.27,1,(.2,-.3,-1))]:
            curl(hair,s*x,y,z,r,s*w,1.35,(s*f[0],f[1],f[2]))
        for pts,rad in [([(.44,3.38,.10),(.62,3.62,.08),(.70,3.80,.05),(.62,3.97,.02)],[.20,.20,.115,.003]),
                        ([(.86,3.12,.05),(1.10,3.26,.05),(1.24,3.36,.03),(1.27,3.52,.0)],[.21,.19,.11,.003]),
                        ([(.98,2.86,.02),(1.22,2.90,.02),(1.38,2.93,.0),(1.46,3.06,-.02)],[.20,.18,.10,.003]),
                        ([(.95,2.42,-.12),(1.14,2.30,-.14),(1.27,2.22,-.16),(1.40,2.27,-.18)],[.18,.15,.085,.003]),
                        ([(.84,2.12,-.15),(.95,1.96,-.16),(1.04,1.86,-.17),(1.16,1.86,-.18)],[.18,.13,.07,.003]),
                        ([(.845,2.80,.42),(.885,2.62,.42),(.880,2.46,.42),(.845,2.33,.44)],[.10,.085,.055,.003]),
                        ([(.10,3.40,-.1),(.16,3.62,-.2),(.10,3.80,-.28),(-.02,3.88,-.34)],[.24,.20,.10,.003])]:
            sheet(hair,limb(pts,rad,s,.85,(0,0,1)),14,14,.7,.18,'hair',dark_)
    # 角。金の筋を2本入れる
    def horn(t,u):
        r=.238*(1-t**1.55)**.86*(1+.05*sin(pi*min(1,t*2)))
        for g in (.30,.58): r*=1-.055*2.718**(-((t-g)/.016)**2)
        if t==0: r=0
        return (r*cos(u),2.955+.93*max(0,t-.02),.640+r*sin(u)-.16*t+.10*t*t)
    sheet('ffc022',horn,48,30,.95,.2,'gold',lambda p:mix('e07c00','ffbf1f',step(2.95,3.4,p[1])))

    for s in (-1,1):
        part('Left' if s<0 else 'Right',(s*.65,1.57,0))
        sheet(skin,limb([(.46,1.60,-.02),(.72,1.60,.02),(.97,1.60,.14),(1.13,1.68,.32),(1.205,1.77,.47)],[.10,.255,.235,.205,.185],s),24,34,1.0,.24,'vinyl',tone(1.3,1.9))
        band((1.145,1.700,.355),(.45,.52,.95),.208,.048,s=s,thick=.034)
        # ばち
        a,b=Vector((1.095,1.37,.640)),Vector((1.53,2.93,.60))
        d=(b-a).normalized(); e2=Vector((0,0,1)); e2=(e2-d*e2.dot(d)).normalized(); e1=d.cross(e2)
        def stick(t,u):
            t=t if t<.7 else 1-.3*max(0,1-(t-.7)/.3)**2.2
            r=[0,.070,.088,.090][min(3,round(t*40))] if t<.076 else .090+.022*step(.1,.8,t)
            r*=max(0,1-max(0,(t-.95)/.05)**2)**.5
            p=a+(b-a)*max(0,(t-.04)/.96)+r*(e1*cos(u)+e2*sin(u))
            return (s*p.x,p.y,p.z)
        sheet('d99a5b',stick,40,26,1.6,.1,'wood',lambda p:mix('c98345','eebb7c',step(1.4,2.8,p[1])))
        c=a+(b-a)*.30
        mid=c-e2*.10
        sheet(skin,lambda t,u:(s*(mid.x+.205*sin(pi*t)*cos(u)),mid.y+.235*cos(pi*t),mid.z+.175*sin(pi*t)*sin(u)),18,30,.5,.2,'vinyl',tone(1.55,2.05))
        for j in range(4):
            o=c+d*(.168-.112*j); R=.142
            pts=[tuple(o+R*(e1*cos(q)*1.12+e2*sin(q))) for q in [(-.55+.80*i)*1.0 for i in range(6)]]
            sheet(skin,limb(pts,[.030,.076,.080,.080,.076,.03],s,.95,tuple(d)),18,16,.4,.08,'vinyl',lambda p:mix('b8241f','f8563e',step(.62,.86,p[2])))
        pts=[tuple(c+e1*x+d*y+e2*z) for x,y,z in [(-.155,.02,.06),(-.150,.10,.13),(-.095,.170,.205),(-.010,.200,.225)]]
        sheet(skin,limb(pts,[.06,.082,.080,.012],s,.95,tuple(d)),14,18,.3,.08,'vinyl',lambda p:mix('b8241f','f8563e',step(.62,.86,p[2])))

args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
dark='651c32'
# 名前, 作り方, まゆ毛の材質, そのボスだけの色と材質
bosses=[
    ('dondon',demon,'hair',{'ffad16':'cloth','ffba21':'gold','fff1ca':'horn','392542':'hair','523456':'hair','251428':'lacquer','7c1922':'lacquer','963d18':'wood','e09346':'wood','ffdd9e':'horn','ffdd54':'gold','ff696a':'wet'}),
    ('nobiru',lantern,'paper',{'ff7209':'paper','ff9411':'paper','ffb416':'paper','ff9b15':'paper',brown:'lacquer','ff6512':'glow'}),
    ('tatamaru',ninja,'fur',{'528c23':'cloth','225630':'cloth','bb6535':'fur','593022':'fur','e7a475':'fur',yellow:'vinyl'}),
    ('takoking',octopus,'wet',{'9c36ce':'wet','cc58eb':'wet','63207d':'wet','ed568a':'wet','531333':'wet',teal:'lacquer'}),
    ('goro',tiger,'gold',{'332f55':'fur','fffdf9':'fur','534e72':'cloud','776b92':'cloud'}),
    ('ryuga',dragon,'hair',{blue:'hair','075abb':'hair','eb8109':'gold','ffda44':'gold'}),
    ('tsukikage',tsukikage,'fur',{'351354':'fur','883ae7':'fur','fa2368':'fur'}),
]
for key,create,brows,own in bosses:
    if args and key not in args: continue
    parts={}
    table={**common,**own}
    create()
    figure.hide(parts)
    figure.shade(parts)
    figure.write(out/'public'/(key+'.glb'),parts)
