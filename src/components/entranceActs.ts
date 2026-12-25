import * as THREE from 'three';
import { entrances } from '../game/entrance';
import { RING, SMOKE, STAR, noise } from './entranceFx';
import type { Stage } from './entranceStage';
import { makeKaguraouShrine } from './kaguraouShrine';

// ボスの演技。どれも「時刻 t を渡すと、その瞬間の姿になる」関数を返す。
type Act = (stage:Stage)=>(t:number)=>void;
const S=THREE.MathUtils.smoothstep, {lerp,clamp}=THREE.MathUtils, {PI,sin,cos,exp,max,min,abs}=Math;
/** a→b で立ち上がり、b→c で戻る山 */
const hill=(t:number,a:number,b:number,c:number)=>S(t,a,b)*(1-S(t,b,c));
/** 着地などの、はずんで収まるゆれ */
const spring=(age:number,speed=17,damp=6)=>age<0?0:exp(-age*damp)*cos(age*speed);
const breathe=(t:number)=>sin(t*3.2);
const blink=(t:number,at:number)=>hill(t,at,at+.06,at+.17);

export interface Sky { colors:string[]; stars?:boolean; fog:number; near:number; far:number; ground:number; rim:number; flare:number }
export const skies:Record<string,Sky>={
  dondon:{colors:['#1a0a30','#5c1838','#d4472f','#ffb052'],stars:true,fog:0x7a2438,near:11,far:42,ground:0x7a2c1c,rim:0xff8a3c,flare:0xffa640},
  nobiru:{colors:['#0c0824','#241046','#4a1c5c'],stars:true,fog:0x1c0d38,near:9,far:34,ground:0x4a2060,rim:0xc070ff,flare:0xff9a4c},
  tatamaru:{colors:['#04202c','#0c4a50','#3f9a7c'],fog:0x0e4048,near:8,far:30,ground:0x1c5c40,rim:0xa8ffe0,flare:0x8cffc8},
  takoking:{colors:['#101a58','#2450a8','#58b4e0','#ffd8a0'],fog:0x3a78c0,near:13,far:46,ground:0x1c3c94,rim:0x9ce8ff,flare:0x7ce4ff},
  goro:{colors:['#0a0620','#241448','#54388c'],fog:0x2a1a52,near:11,far:42,ground:0x40306c,rim:0xffe89c,flare:0xffe45c},
  kaguraou:{colors:['#090915','#1d1230','#351634','#481c33'],fog:0x321b36,near:14,far:51,ground:0x392b45,rim:0xff8a46,flare:0xff7545},
  tsukikage:{colors:['#100735','#481766','#c44974'],stars:true,fog:0x762163,near:14,far:44,ground:0x743779,rim:0xffbf58,flare:0xff66bb},
  ryuga:{colors:['#0a2470','#1c62c0','#6cc0f0','#e4f6ff'],fog:0x4c94d8,near:15,far:62,ground:0x2c5ca8,rim:0xa0f4ff,flare:0x6cf4ff},
};

const dondon:Act=({actor,fx,prop,many,light})=>{
  const {root,parts:{Left,Right,Face}}=actor, {hit}=entrances.dondon, land=.85;
  prop('Ground');
  const hall=prop('Hall'); hall.position.set(0,-.2,-13);
  const shards=Array.from({length:12},(_,k)=>prop('Shard'+k)), crack=prop('GlowCrack');
  const torch=many('Torch',4), banner=many('Banner',6);
  const fires=[[-4.3,-1.6],[4.3,-1.6],[-6.2,-6],[6.2,-6]];
  fires.forEach(([x,z],i)=>torch.set(i,x,0,z,1.1));
  for(let i=0;i<6;i++) { const side=i%2?1:-1, z=-3.6-2.6*(i>>1); banner.set(i,side*(5.4+.5*(i>>1)),-.1,z,1,0,side<0?.25:PI-.25); }
  return t=>{
    const age=t-land, fall=1-min(1,(t/land)**2.3), squash=.3*spring(age,16,7.5);
    const l=hill(t,1.5,1.62,1.86), r=hill(t,1.86,1.98,2.2), roar=S(t,2.2,2.36)*(1-S(t,3.1,3.6)), idle=S(t,3,3.6);
    root.position.y=17*fall+.05;
    root.scale.set(1+squash*.45,1-squash,1+squash*.45);
    root.rotation.set(.3*fall-.1*roar,0,.12*fall*sin(t*9));
    const up=fall>0?1:0;
    if(Left) Left.rotation.set(.68*l,0,.75*up+.55*hill(t,1.34,1.5,1.62)-1.08*l+.62*roar+.06*breathe(t)*idle);
    if(Right) Right.rotation.set(.68*r,0,-.75*up-.55*hill(t,1.7,1.84,1.98)+1.08*r-.62*roar-.06*breathe(t)*idle);
    if(Face) Face.rotation.set(-.2*roar+.1*(l+r)+.1*spring(age),0,.05*sin(t*38)*roar*(1-S(t,2.8,3.1)));
    actor.express(blink(t,3.75),.8,0,max(up*.7,roar,l*.6,r*.6));

    shards.forEach((o,k)=>{
      const angle=2*PI*(k+.5)/12, pop=age<0?0:S(age,0,.09), hop=pop*(sin(angle)<-.3?.2:.62+.4*noise(k))*max(0,sin(min(1,age/.5)*PI))*exp(-age*1.4);
      o.position.set(cos(angle)*.14*pop,hop-.06*pop,-sin(angle)*.14*pop);
      const near=max(0,-sin(angle)); // 手前の石は寝かせて、体を隠さない
      o.position.y-=.2*near*pop; o.rotation.set(0,angle,(pop*(.19+.16*noise(k+9))+hop*.5)*(1-.82*near));
    });
    const open=S(age,0,.14), beat=.75+.25*(l+r)+.4*hill(t,hit-.05,hit+.08,hit+.7);
    crack.visible=age>0; crack.position.y=.09; crack.scale.set(1.5*open+.01,1,1.5*open+.01);
    light.glow=age>0?34*open*beat*(.55+.45*exp(-age*1.2)):0; light.glowColor.setHex(0xff7a30); light.glowAt.set(0,.5,1.6);

    fires.forEach(([x,z],i)=>fx.flame(t,x,2.1,z,1.25+.5*hill(t,hit-.03,hit+.15,hit+.9),[0xfff0a0,0xffa030,0xf04a20],1,i));
    // 落ちてくるときの風の筋、着地の土けむりと火の粉
    if(fall>0) for(let i=0;i<9;i++) fx.sprite((noise(i)-.5)*2.6,root.position.y+3.5+noise(i+4)*2,-.2,1.7,0xffc070,.34,{tall:4});
    fx.burst(age,{n:44,seed:1,at:[0,.25,0],shape:'ring',speed:[6,12],drag:2.4,life:.62,size:[.4,1.3],colors:[0xb07860,0x8a5348,0xd49a70],alpha:.55,kind:SMOKE,add:0});
    fx.burst(age,{n:34,seed:2,at:[0,.2,0],speed:[5,11],gravity:15,life:1,size:[.17,.06],colors:[0xffe070,0xff8030]});
    if(age>0&&age<.6) fx.sprite(0,.2,0,1+age*13,0xffc070,.9*(1-age/.6),{kind:RING,flat:true});
    for(const at of [1.62,1.98]) {
      const d=t-at;
      if(d>0&&d<.42) { fx.sprite(0,1.28,1.3,.7+d*8,0xffe39a,1-d/.42,{kind:RING}); fx.sprite(0,1.28,1.35,1.5,0xffb050,(1-d/.42)*.7); }
    }
    const last=t-hit;
    fx.burst(last,{n:46,seed:5,at:[0,1,-.8],speed:[5,11],gravity:7,life:1.35,size:[.24,.06],colors:[0xffe070,0xff6a30,0xff4058],kind:STAR});
    for(let i=0;i<16;i++) { const k=(t*.32+noise(i))%1; fx.sprite((noise(i+3)-.5)*9,k*6,(noise(i+7)-.7)*5,.07,0xffa040,.8*(1-k)); }
  };
};

const nobiru:Act=({actor,fx,prop,many,light})=>{
  const {root,parts:{Left,Right,Tassel}}=actor, {hit}=entrances.nobiru, off=1.7, wake=2.12;
  prop('Path');
  const frame=many('Frame',6), house=many('House',8), lamps=many('Chochin',20), tint=new THREE.Color();
  for(let i=0;i<6;i++) frame.set(i,0,0,23.5-i*5.2);
  for(let i=0;i<8;i++) { const side=i%2?1:-1; house.set(i,side*6.4,0,20-(i>>1)*6.4,1.05,0,-side*PI/2); }
  const dark=new THREE.Color(0x3c2444), lit=new THREE.Color(0xffa445), ghost=new THREE.Color(0xff6ab0);
  return t=>{
    const open=S(t,wake,wake+.1), dread=hill(t,2.4,2.55,2.95), age=t-hit;
    const pulse=open*(.9+.1*sin(t*23));
    for(let i=0;i<20;i++) {
      const row=i>>1, side=i%2?1:-1, z=22.2-row*2.5, at=.1+row*.145;
      const first=S(t,at,at+.09)*(1-S(t,off,off+.06)), again=S(t,hit+.02*row,hit+.12+.02*row), on=max(first,again);
      const y=3.1+.06*sin(t*2+i), sway=.07*sin(t*2.4+i*1.3)+.24*spring(t-at,13,4)+.2*spring(age,12,3)*side;
      lamps.set(i,side*2.25,y,z,1,0,0,sway);
      tint.copy(dark).lerp(again>first?ghost:lit,on);
      lamps.tint(i,tint);
      if(on>.02) fx.sprite(side*2.25,y,z+.2,1.5,again>first?0xff50a0:0xff8a30,.42*on);
    }
    // 最初は、道の先にぶら下がったふつうの提灯のふり
    const stretch=1-.07*(1-open)-.3*hill(t,2.3,2.44,2.52)+.42*dread+.16*spring(age,15,5)+.035*breathe(t)*S(t,3.2,3.6);
    root.scale.set(1/Math.sqrt(stretch),stretch,1/Math.sqrt(stretch));
    root.position.set(0,.25+3.4*(1-stretch)*.45+.07*sin(t*2.2),.9*dread);
    // 灯がつくまでは後ろ向き。ふり向いて初めて、顔があると分かる
    root.rotation.set(-.12*dread,PI*(1-S(t,1.9,wake+.02))+.1*sin(t*1.7)*open+.16*spring(t-wake,24,7),.05*sin(t*2)+.1*sin(t*3.1)*S(t,3,3.4));
    if(Tassel) Tassel.rotation.set(0,0,.3*sin(t*3.4-.6)+.5*spring(age,12,3));
    for(const [o,side] of [[Left,-1],[Right,1]] as const) if(o) {
      const born=S(t,2.45,2.62);
      o.visible=born>0;
      o.scale.setScalar(max(.01,born*(1+.5*hill(t,2.45,2.7,3.2))));
      o.position.x+=side*.25*dread; o.position.y+=.35*dread+.12*sin(t*3+side);
      o.rotation.z=.15*sin(t*8+side);
    }
    actor.express(max(1-open,blink(t,3.85)),.5*S(t,2.2,2.4),hill(t,wake,wake+.1,2.4),S(t,2.42,2.55)*(1-.65*S(t,3.2,3.6)));

    const gloom=S(t,off,off+.06)*(1-S(t,2.4,2.5));
    light.level=lerp(.78,.2,gloom)+.14*pulse*gloom; light.rim=lerp(.7,1.1,S(t,2.4,2.6)); light.sky=lerp(1,.35,gloom);
    light.glow=open*(13+17*S(t,2.4,2.6)); light.glowColor.setHex(0xffa050); light.glowAt.set(0,2.4,3);
    // あたりを回る火の玉
    const ring=S(t,2.5,2.9);
    if(ring>0) for(let i=0;i<7;i++) {
      const a=PI*(.02+.96*i/6)+.12*sin(t*1.5), r=2.9*ring;
      fx.flame(t,cos(a)*r,1+sin(a)*1.9+.2*sin(t*2+i*2),-1.1,.8*ring,[0xffc860,0xff7a28,0xd02890],.5,i);
    }
    fx.burst(t-wake,{n:16,seed:3,at:[0,2.2,-.6],speed:[3,6],life:.6,size:[.16,.04],colors:[0xffd080]});
    fx.burst(age,{n:50,seed:8,at:[0,1.8,0],speed:[4,10],gravity:-1.5,life:1.3,size:[.42,.1],colors:[0xffe080,0xff7a30,0xff50b0]});
    if(age>0&&age<.7) fx.sprite(0,2,-.5,1+age*11,0xff80c0,.8*(1-age/.7),{kind:RING});
  };
};

const tatamaru:Act=({actor,fx,prop,many,copy,light,aim})=>{
  const {root,parts:{Left,Right,Face,Scarf,Tail}}=actor, {hit}=entrances.tatamaru, cut=1.42;
  prop('Ground');
  const far=many('Bamboo',46), slash=prop('GlowSlash'), star=many('Shuriken',5);
  for(let i=0;i<46;i++) {
    const front=i<9, x=front?-17.5+i*1.35+noise(i)*.8:-22+i%37*.88+noise(i)*.6;
    far.set(i,x,0,front?2.6+noise(i+5)*.9:-3.4-noise(i+2)*6.5,.85+.4*noise(i+8),0,noise(i)*6,.05*(noise(i+1)-.5));
  }
  // 斬られる竹。本人の立ち位置をふさがない所に置く
  const spots=[[-3.7,-.9],[-2.5,-2.2],[-1.1,-2.8],[.5,-2.6],[1.9,-2.1],[3.2,-1.2],[4.4,-2.4],[-5,-2.1]];
  const low=many('CutLow',8), top=many('CutTop',8);
  const clones=Array.from({length:5},copy);
  return t=>{
    const run=min(1,t/1.02), x=-15.6+14.6*run, leap=S(t,1.02,1.34), hidden=t>1.36&&t<hit-.06, age=t-hit;
    const step=t*PI/.18;
    root.visible=!hidden;
    if(t<=1.36) {
      root.position.set(x+1.1*leap,.36*abs(sin(step))+9*leap*leap,-1.1);
      root.rotation.set(.3,PI/2-.15,0);
      if(Left) Left.rotation.x=-.5;
      if(Right) Right.rotation.x=-.5;
      for(let i=1;i<7;i++) fx.sprite(x-i*.85,1.5+.2*sin(step-i),-1.5,1.25-.12*i,0x0a2c30,.3*(1-i/7)*(1-leap),{kind:SMOKE,add:0});
    } else {
      const bounce=spring(age,16,6);
      root.position.y=max(0,.45*hill(t,hit-.06,hit+.06,hit+.3));
      root.scale.set(1+.1*bounce,1-.2*bounce,1+.1*bounce);
      root.rotation.y=-.25*exp(-max(0,age)*5)+.05*sin(t*1.8);
      const sign=hill(t,hit+.1,hit+.3,hit+.8);
      if(Left) Left.rotation.x=.25*sign;
      if(Right) Right.rotation.x=.25*sign;
    }
    aim.set(x+.6,1.6,-1);
    if(Scarf) Scarf.rotation.set(0,.25*sin(t*7),.16+.14*sin(t*9));
    if(Tail) Tail.rotation.z=.16*sin(t*4);
    if(Face) Face.rotation.set(.04*breathe(t),0,.04*sin(t*2.1));
    actor.express(blink(t,3.45),1,0,hill(t,hit,hit+.12,hit+.8));

    spots.forEach(([px,pz],i)=>{
      low.set(i,px,0,pz);
      const side=i%2?1:-1, d=max(0,t-cut-.05-.02*i), slide=S(d,0,.3), drop=d>.25?4.6*(d-.25)**2:0;
      top.set(i,px+side*(.45*slide+1.2*drop*.35),1.5-.3*slide-drop*1.7,pz-.15*slide,drop>3?0:1,0,i*1.1,-side*(.05*slide+.34*drop));
    });
    const s=t-cut;
    slash.visible=s>-.05&&s<.24;
    slash.position.set(0,1.1,.4); slash.rotation.z=-.16;
    slash.scale.set(max(.01,S(s,-.05,.05)),max(.01,1-S(s,.06,.24)),1);
    if(s>-.02&&s<.35) fx.sprite(0,1.9,0,7*(1-s),0xb0ffe4,.5*(1-s/.35),{tall:.2,rot:-.16});
    fx.burst(s,{n:40,seed:2,at:[0,1.8,-1.4],spread:6,speed:[1,4],gravity:3.5,life:1.5,size:[.13,.1],colors:[0x8cd850,0xd8f080,0x58b048],add:.1});
    for(let i=0;i<5;i++) {
      const d=t-1.08-.05*i, k=clamp(d/.36,0,1);
      star.set(i,lerp(-.6,(i-2)*3.4,k),lerp(4.2,1.8+noise(i),k),lerp(-1,8.8,k*k),k>0&&k<1?.95:0,0,0,-t*26);
    }
    // 分身：輪になって現れ、一か所に集まって本物になる
    clones.forEach((o,i)=>{
      const born=1.72+.1*i, a=PI*(.12+.76*i/4), pull=S(t,2.26,hit-.02), r=lerp(4.4,0,pull);
      o.visible=t>born&&t<hit-.01;
      o.position.set(cos(a)*r,1.5*hill(t,2.26,2.4,hit)+1.2*max(0,1-(t-born)/.14),sin(a)*-1.6*(1-pull)+.5);
      o.rotation.y=cos(a)*-.4+pull*PI*2*(i%2?1:-1);
      o.scale.setScalar(lerp(.82,.95,pull));
      fx.burst(t-born,{n:9,seed:20+i,at:[cos(a)*4.4,1.4,-sin(a)*1.6+.5],speed:[1.4,3],drag:3,life:.6,size:[.5,1.1],colors:[0xe8fff0,0xa8e4c8],alpha:.75,kind:SMOKE,add:0});
    });
    fx.burst(t-hit+.1,{n:34,seed:30,at:[0,1.3,.2],speed:[7,15],drag:4.2,life:.5,size:[.5,1.35],colors:[0xf4fff4,0xb4ecd0,0x7ccca8],alpha:.5,kind:SMOKE,add:0});
    fx.burst(age,{n:30,seed:31,at:[0,1.8,-.4],speed:[4,9],gravity:4,life:1.2,size:[.26,.06],colors:[0xe0fff0,0x8cffb8,0xfff0a0],kind:STAR});
    for(let i=0;i<18;i++) { const k=(t*.22+noise(i))%1; fx.sprite((noise(i+3)-.5)*12+sin(t+i)*.5,7-7.5*k,(noise(i+7)-.6)*6,.1,0x9cd858,.8,{add:.1,tall:.45,rot:t*2+i}); }
    const shade=1-S(t,1.3,1.5);
    light.level=lerp(1,.2,shade); light.key=lerp(1,.1,shade); light.rim=lerp(1,1.3,shade);
    light.glow=8*hill(t,hit-.05,hit+.1,hit+1.2); light.glowColor.setHex(0x9cffd0); light.glowAt.set(0,2.5,3.5);
    // 竹やぶの向こうの月
    fx.sprite(lerp(x*.82,2.2,S(t,1,1.5)),5.6,-13,4.6,0xbff8d8,.3); fx.sprite(lerp(x*.82,2.2,S(t,1,1.5)),5.6,-12.9,2,0xf0fff0,.95,{kind:SMOKE});
  };
};

const takoking:Act=({actor,fx,prop,many,scene,light,own})=>{
  const {root,parts}=actor, {hit}=entrances.takoking, rise=1.75;
  // 海面：頂点を毎コマ動かす
  const geo=new THREE.PlaneGeometry(58,42,58,46).rotateX(-PI/2), flat=geo.attributes.position, base=Float32Array.from(flat.array);
  const water=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.72,flatShading:true}));
  const shade=new THREE.BufferAttribute(new Float32Array(flat.count*3),3), deep=new THREE.Color(0x0f4ca8), crest=new THREE.Color(0x8ce4fa), mixed=new THREE.Color();
  geo.setAttribute('color',shade);
  water.position.z=-9;
  scene.add(water);
  own(geo,water.material);
  const torii=prop('Torii'); torii.position.set(-.2,-.3,-12.5); torii.scale.setScalar(1.75);
  const wave=many('Wave',4), legR=many('Tentacle',4), legL=many('TentacleL',4), reef=many('Reef',4);
  [[-7.2,-5,1.4],[7.6,-6,1.7],[-10,-11,2.4],[10.5,-12,2.1]].forEach(([x,z,s],i)=>reef.set(i,x,-.4,z,s,0,i*2));
  const legs=[[-3.5,-1.1,.12],[3.6,-1.5,.4],[-5.1,-4,.7],[5,-4.2,.96]];
  return t=>{
    const up=S(t,rise,2.4), roar=S(t,2.3,2.45)*(1-S(t,3.2,3.8)), age=t-hit, swell=.14+.2*hill(t,.9,1.8,2.8)+.16*hill(t,hit-.02,hit+.15,hit+1);
    for(let i=0;i<flat.count;i++) {
      const x=base[i*3], z=base[i*3+2]-9, d=Math.hypot(x,z+.2);
      const ripple=age>0?.3*exp(-age*2)*sin(d*1.7-age*11)*exp(-abs(d-age*8)*.35):0;
      const h=swell*(sin(x*.9+t*2.6)+cos(z*.8-t*2.2)+.6*sin((x+z)*1.5+t*3.4))+ripple;
      flat.setY(i,h-.12);
      mixed.copy(deep).lerp(crest,S(h,-.35,.75));
      shade.setXYZ(i,mixed.r,mixed.g,mixed.b);
    }
    flat.needsUpdate=shade.needsUpdate=true;
    root.position.y=-4.9*(1-up)+.1*sin(t*2.4)+.5*hill(t,2.1,2.35,2.7)-.12*spring(age,15,6);
    root.rotation.set(-.12*roar,.5*(1-up)+.05*sin(t*1.6),.05*sin(t*2));
    for(let i=0;i<4;i++) {
      // 上の二本を外側へ開き、波が引いたら顔を囲む位置へ戻す
      const lift=i===3 ? -.32*roar+.09*sin(t*4-i*.8)+.14*hill(t,hit-.35,hit-.08,hit+.12)
        : .08*roar+.061*sin(t*4-i*.8);
      const l=parts['Left'+i], r=parts['Right'+i];
      if(l) l.rotation.set(.12*cos(t*4-i),0,-lift);
      if(r) r.rotation.set(.12*cos(t*4-i+1),0,lift);
    }
    if(parts.Face) parts.Face.rotation.set(-.14*roar,.05*sin(t*2.2),0);
    actor.express(blink(t,3.9),.85,0,roar);

    legs.forEach(([x,z,at],i)=>{
      const k=S(t,at,at+.5), side=x<0?-1:1, sway=sin(t*2.6+i*1.4);
      (side<0?legL:legR).set(i,x+side*1*S(t,hit-.3,hit),-7+6.7*k+.12*sway,z,[i<2?.95:1.2,(i<2?.95:1.2)*(1+.07*sway),i<2?.95:1.2],
        .08*sway,.2*side,-side*(.12*sway+.3*hill(t,at+.1,at+.4,at+1)-.14*hill(t,hit-.25,hit,hit+.5)));
      fx.burst(t-at,{n:20,seed:i+2,at:[x,0,z],shape:'up',speed:[5,9],gravity:13,life:1.1,size:[.2,.12],colors:[0xffffff,0xa8ecff,0x68ccf8],add:.25});
      if(k>0) fx.sprite(x+side*S(t,hit-.3,hit),.12,z,1.15+.1*sway,0xe8fcff,.55*k,{kind:RING,flat:true,add:.2});
    });
    // 正面の大波が立ち上がり、左右に割れる
    const tall=S(t,.85,1.6), part=S(t,1.62,2.3);
    for(const [i,side] of [[0,-1],[1,1]]) {
      wave.set(i,side*lerp(2.6,7.3,part),-5.6+5.3*tall-.8*part+.12*sin(t*3+i),lerp(-3,-4.2,part),[.95,1.06,1],0,side*-.34*part);
      wave.set(2+i,side*8.8,-5.2+4.6*S(t,1.1,2)+.2*sin(t*2+i*2),-9.5,[1.25,1.15,1.2],0,-side*.2);
    }
    const spray=t-rise+.05;
    fx.burst(spray,{n:56,seed:9,at:[0,.2,.4],shape:'up',spread:1.6,speed:[5,12],gravity:13,life:1.35,size:[.26,.14],colors:[0xffffff,0xb0f0ff,0x70d0ff],add:.25});
    fx.burst(spray,{n:22,seed:10,at:[0,.1,.4],shape:'ring',speed:[3,6],life:1,size:[.5,1.3],colors:[0xffffff,0xc8f4ff],alpha:.6,kind:SMOKE,add:.1});
    for(const side of [-1,1]) fx.burst(age,{n:30,seed:12+side,at:[side*3,.1,.6],shape:'up',speed:[6,12],gravity:13,life:1.35,size:[.28,.14],colors:[0xffffff,0xb0f0ff,0x70d0ff],add:.25});
    if(age>0&&age<.9) fx.sprite(0,.2,.3,1.5+age*9,0xe8fcff,.8*(1-age/.9),{kind:RING,flat:true,add:.3});
    if(up>.1) for(let i=0;i<3;i++) fx.sprite(0,.16,.2,1.9+.35*i+.1*sin(t*3+i),0xf0feff,.4*up,{kind:RING,flat:true,add:.2});
    light.level=.95+.1*up; light.rim=1.2; light.glow=14*hill(t,rise,2.4,3.6); light.glowColor.setHex(0x80e8ff); light.glowAt.set(0,1,4);
  };
};

const goro:Act=({actor,fx,prop,many,light})=>{
  const {root,parts:{Left,Right,Halo,Face}}=actor, {hit,flashes}=entrances.goro, strike=1.95;
  const castle=prop('Castle'); castle.position.set(-5.4,-.4,-15); castle.scale.setScalar(1.25); castle.rotation.y=.22;
  const cloud=many('Cloud',30), drums=many('Drum',8), tint=new THREE.Color();
  const bolts=[prop('GlowBolt0'),prop('GlowBolt1'),prop('GlowBolt0'),prop('GlowBolt1'),prop('GlowBolt0')];
  const places:[number,number,number,number,number][]=[[flashes[0],3.6,-1,-13,1],[flashes[1],-3.4,-1,7,.95],[strike,.1,3.1,-.5,.9],[hit,-5.4,-.6,-5,1],[hit,5.6,-.8,-6,-1.05]];
  for(let i=0;i<30;i++) { tint.setHex(0xffffff).multiplyScalar(.62+.38*noise(i+3)); cloud.tint(i,tint); }
  return t=>{
    for(let i=0;i<30;i++) {
      const under=i<6, a=under?i/6*2*PI:0, x=under?cos(a)*2.3:(noise(i)-.5)*34+sin(t*.4+i)*.4;
      const high=i>22, z=under?sin(a)*1.5-.3:high?-9-noise(i+6)*10:-14+noise(i+6)*19;
      const clear=!under&&!high&&abs(x)<4&&z>1.5;
      cloud.set(i,clear?x*3:x,under?-.95+.06*sin(t*2+i):high?9.6+noise(i+2)*2.5:-2.3+.7*noise(i+2),z,under?.95:high?2.1:1.6+noise(i+4),0,i*1.7);
    }
    root.visible=t>=1.095;
    const behind=t<1.89, seen=S(t,strike-.02,strike+.08), age=t-strike, end=t-hit;
    const l=max(hill(t,2.08,2.2,2.36),hill(t,2.4,2.52,2.7)), r=hill(t,2.24,2.36,2.54), raise=S(t,2.55,2.75)*(1-.55*S(t,3.2,3.7));
    root.position.y=.08+.09*sin(t*2.3)+.5*hill(t,strike,strike+.1,strike+.36)-.1*spring(end,15,6);
    root.rotation.set(-.08*raise,t<1.89?.12*sin(t):.06*sin(t*1.6),.03*sin(t*2));
    if(Halo) { const spin=.5*t+3.4*S(t,strike,hit)+1.2*max(0,end); Halo.rotation.z=spin; const g=1+.12*hill(t,hit-.05,hit+.08,hit+.5); Halo.scale.set(g,g,1); }
    if(Left) Left.rotation.set(.62*l-.4*raise,0,-.55*l+.72*raise);
    if(Right) Right.rotation.set(.62*r-.4*raise,0,.55*r-.72*raise);
    if(Face) Face.rotation.set(-.15*raise+.08*(l+r),0,.03*sin(t*30)*hill(t,hit-.05,hit+.1,hit+.5));
    actor.express(max(1-S(t,strike+.02,strike+.14),blink(t,3.85)),.9,0,max(raise*.95,.5*l,.5*r));

    places.forEach(([at,x,y,z,s],i)=>{
      const d=t-at, o=bolts[i], show=d>-.03&&d<.42;
      o.visible=show;
      o.position.set(x,y,z);
      // 上から走って、ふわっと細くなって消える（細かく点滅させない）
      o.scale.set(s*max(.02,1-S(d,.12,.42)),abs(s)*1.02,1);
      if(show) { const k=1-S(d,0,.42); fx.sprite(x,y+5,z-.1,6,0xfff0a0,.5*k,{tall:1.3}); fx.sprite(x,y+.2,z+.2,2.6,0xffffff,.8*k); }
      fx.burst(d,{n:20,seed:40+i,at:[x,y+.1,z],speed:[3,8],gravity:8,life:.9,size:[.17,.05],colors:[0xffffff,0xffe650,0xffc030]});
    });
    if(age>0&&age<.6) fx.sprite(0,1.9,0,1+age*10,0xfff09c,.9*(1-age/.6),{kind:RING});
    for(const at of [2.2,2.36,2.52]) { const d=t-at; if(d>0&&d<.35) fx.sprite(0,2,-.7,1.5+d*7,0xffe66c,.7*(1-d/.35),{kind:RING}); }
    for(let i=0;i<8;i++) {
      const a=PI*(.02+.96*i/7), k=S(end,.02*i,.16+.02*i), big=k*(1+.25*spring(end-.16-.02*i,20,6));
      drums.set(i,cos(a)*3.55,1.35+sin(a)*2.75,-1.5,.82*big,0,0,0);
    }
    fx.burst(end,{n:46,seed:50,at:[0,2,-.5],speed:[4,11],gravity:5,life:1.2,size:[.24,.05],colors:[0xffffff,0xffe650,0xc080ff],kind:STAR});
    // 体のまわりに走る小さな静電気
    if(seen>0) for(let i=0;i<8;i++) { const q=Math.floor(t*7)+i*3, k=t*7%1; fx.sprite((noise(q)-.5)*4,.4+noise(q+1)*3.2,.9,.26,0xfff6a0,.7*(1-k),{kind:STAR,rot:noise(q)*6}); }
    light.level=lerp(t<1.095?.55:.26,1,seen); light.key=lerp(t<1.095?.5:.2,1,seen); light.rim=behind?.1:lerp(1.5,1.15,seen); light.sky=lerp(.62,1,seen);
    light.glow=18*hill(t,strike,strike+.08,strike+.9)+10*S(t,hit,hit+.1); light.glowColor.setHex(0xffe890); light.glowAt.set(-.5,3.4,3.4);
  };
};

const ryuga:Act=({actor,fx,prop,many,head,light,aim})=>{
  const {root,parts:{Orb,Tail,Face,Left,Right}}=actor, {hit}=entrances.ryuga, cut=1.785;
  const peaks=prop('Peaks'); peaks.position.set(0,-4,-6);
  const temple=prop('Temple'); temple.position.set(-7.5,-2.6,-17); temple.scale.setScalar(1.15); temple.rotation.y=.4;
  const cloud=many('Cloud',26), body=many('Segment',40), flame=many('GlowFlame',10), face=head();
  const path=new THREE.CatmullRomCurve3([[-34,6,-40],[-20,7.5,-30],[-4,9,-23],[9,5.5,-17],[9,1.5,-10],[0,1.2,-7],[-5.6,3.4,-3.2],[-3.4,4.4,2],[.8,3.1,6],[3.2,2.6,11],[5,3,19],[7,4,30]].map(p=>new THREE.Vector3(...p as [number,number,number])));
  path.arcLengthDivisions=300;
  const total=path.getLength(), here=new THREE.Vector3(), next=new THREE.Vector3(), turn=new THREE.Object3D();
  turn.rotation.order='YXZ';
  return t=>{
    for(let i=0;i<26;i++) {
      const under=i<6, a=i/6*2*PI, x=under?cos(a)*2.7:(noise(i)-.5)*44, z=under?sin(a)*1.6-.4:-28+noise(i+6)*27;
      const centre=!under&&abs(x)<5&&z>-5;
      cloud.set(i,(centre?x*3:x)+sin(t*.5+i)*.3,under?-.95:(i%4?-3.4:6.5)+noise(i+2)*2,z,under?1.05:1.5+1.6*noise(i+4),0,i*1.9);
    }
    const flying=t<cut, travel=(.2+.67*(t/1.72)**1.15)*total;
    root.visible=!flying;
    face.visible=flying;
    for(let i=0;i<40;i++) {
      const at=(travel-1-i*.74)/total;
      if(!flying||at<=0||at>=1) { body.set(i,0,0,0,0); continue; }
      path.getPointAt(at,here); path.getPointAt(min(1,at+.004),next);
      turn.position.copy(here); turn.lookAt(next);
      const wave=.28*sin(i*.55-t*9);
      body.set(i,here.x,here.y+wave,here.z,1.12*(1-.8*(i/40)**1.5),turn.rotation.x,turn.rotation.y,turn.rotation.z);
    }
    if(flying) {
      const at=min(.995,travel/total);
      path.getPointAt(at,here); path.getPointAt(min(1,at+.005),next);
      face.position.copy(here).y-=.3; face.lookAt(next); face.scale.setScalar(1.3);
      aim.copy(here);
      for(let i=0;i<14;i++) { path.getPointAt(clamp(at-.012-i*.012,0,1),next); fx.sprite(next.x+(noise(i)-.5)*2,next.y+(noise(i+9)-.5)*2,next.z,.5,0x8cf4ff,.35*(1-i/14),{kind:SMOKE}); }
    }
    const roar=S(t,2.18,2.34)*(1-S(t,3.6,4)), wind=hill(t,1.84,2.14,2.3), age=t-hit;
    root.position.y=.1+.07*sin(t*2.3)-.1*spring(age,15,6);
    root.position.z=.5*hill(t,2.18,2.36,2.9)-.3*wind;
    root.rotation.set(.1*wind-.07*roar,.05*sin(t*1.5),.02*sin(t*2));
    if(Face) Face.rotation.set(.2*wind-.17*roar,.04*sin(t*1.9)-.68*S(t,2.94,3.95),.025*sin(t*36)*roar*(1-S(t,2.8,3.1)));
    if(Orb) { Orb.scale.setScalar(1+.22*wind+.35*hill(t,hit-.05,hit+.1,hit+.8)+.06*sin(t*6)); Orb.position.y+=.06*sin(t*3); }
    if(Tail) Tail.rotation.set(.1*cos(t*2.6),0,.25*sin(t*2.9));
    if(Left) Left.rotation.x=-.2*roar;
    if(Right) Right.rotation.x=-.2*roar;
    actor.express(max(1-S(t,1.86,1.98),blink(t,4.15)),.9,0,roar);

    // 口からの青い炎。顔を隠さないよう、下と左右へ広げながら手前へ
    for(let j=0;j<4;j++) fx.burst(t-2.26-j*.11,{n:15,seed:60+j,at:[0,1.6,1.7],shape:'front',speed:[3.5,8],drag:1.1,gravity:6,life:.58,size:[.2,.62],colors:[0xb8f8ff,0x38c8ff,0x2060ff],alpha:.62,add:.75});
    for(const at of [2.25,2.55]) { const d=t-at; if(d>0&&d<.55) fx.sprite(0,2,1.4,.8+d*8,0x70e4ff,.6*(1-d/.55),{kind:RING}); }
    for(let i=0;i<10;i++) {
      const a=PI*(1-i/9), k=S(age,.015*i-.04,.14+.015*i)*(1-.3*S(age,.6,1.3)), y=1+.2*sin(t*11+i*2);
      flame.set(i,cos(a)*3.6,-.7,-sin(a)*1.9-.4,[1.15*k,1.6*k*y,1.15*k],0,i,.12*sin(t*7+i));
      if(k>.02) fx.sprite(cos(a)*3.6,.9,-sin(a)*1.9-.3,1.5*k,0x1c80ff,.3*k);
    }
    fx.burst(age,{n:54,seed:70,at:[0,1.8,-.4],speed:[4,12],gravity:3,life:1.35,size:[.26,.06],colors:[0xffffff,0x6cf4ff,0xffd858],kind:STAR});
    fx.burst(t-cut,{n:18,seed:71,at:[0,1.4,-.4],speed:[6,11],drag:3,life:.45,size:[.5,1.2],colors:[0xe4f8ff,0xa0d8ff],alpha:.4,kind:SMOKE,add:0});
    light.rim=1.2; light.glow=2.4*roar+S(t,hit,hit+.1); light.glowColor.setHex(0x60e8ff); light.glowAt.set(0,1.1,3.2);
    if(age>0) fx.sprite(0,.1,0,1+age*7,0x9cf8ff,.8*max(0,1-age/.8),{kind:RING,flat:true});
  };
};

const tsukikage:Act=({actor,fx,prop,light})=>{
  const {root,parts}=actor, {hit}=entrances.tsukikage;
  prop('Floor');
  prop('GlowMoon').position.set(-7,5,-10);
  for(let i=0;i<3;i++) prop('Gate').position.z=-3-i*4;
  return t=>{
    const drop=1-S(t,.35,1.5), age=t-hit, spread=S(t,2.4,hit);
    root.position.set(0,4*drop+.12-.09*spring(t-1.5)+.07*sin(t*4),-6*drop);
    root.rotation.y=2*PI*drop+.09*sin(t*3);
    parts.Face.rotation.x=.26*(1-S(t,1.5,2))-.1*spread;
    actor.express(max(1-S(t,1.65,1.88),blink(t,3.85)),.8,0,spread);
    parts.Left.rotation.x=.95*hill(t,1.9,2.15,2.45);
    parts.Right.rotation.x=.95*hill(t,2.2,2.44,2.73);
    for(let i=0;i<9;i++){
      const a=(i-4)*.48;
      parts['Tail'+i].rotation.z=a*.8*(1-spread)+.065*sin(t*4+i);
      fx.sprite(3.25*sin(a),1.2+3.25*cos(a),-.9,.55,0xffba52,spread,{kind:STAR,rot:t+i});
    }
    fx.burst(age,{n:60,seed:9,at:[0,1.8,-.6],speed:[3,9],gravity:4,life:1.5,size:[.24,.04],colors:[0xffcc45,0xff77bc,0xffffff],kind:STAR});
    light.level=light.key=.18+.85*S(t,1.4,1.9);
    light.rim=1.6;
    light.glow=9*spread;
    light.glowColor.setHex(0xffbe67);
    light.glowAt.set(-1,4,3);
  };
};

const kaguraou:Act=({actor,scene,fx,light,own})=>{
  const {root,parts}=actor,hit=entrances.kaguraou.hit;
  const lacquer=new THREE.MeshStandardMaterial({color:0x3b1829,metalness:.16,roughness:.39}),
    gold=new THREE.MeshStandardMaterial({color:0x8c512b,metalness:.62,roughness:.40}),
    black=new THREE.MeshStandardMaterial({color:0x181827,metalness:.23,roughness:.44}),
    red=new THREE.MeshStandardMaterial({color:0x7b182d,emissive:0x7c1228,emissiveIntensity:.83,roughness:.78});
  const disk=new THREE.CylinderGeometry(1,1,1,64), beam=new THREE.BoxGeometry(1,1,1), orb=new THREE.SphereGeometry(1,18,12);
  own(lacquer,gold,black,red,disk,beam,orb);
  function shape(g:THREE.BufferGeometry,m:THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number){
    const o=new THREE.Mesh(g,m);o.position.set(x,y,z);o.scale.set(w,h,d);scene.add(o);return o;
  }
  shape(disk,black,0,-.16,0,3.6,.31,2.6);
  shape(disk,gold,0,-.19,0,3.63,.055,2.63);
  shape(disk,lacquer,0,-.39,0,3.85,.17,2.82);
  for(const x of [-5.3,5.3]){
    shape(beam,black,x,1.95,-6.1,.46,6,.48);
    shape(beam,gold,x,4.85,-6.1,.53,.14,.54);
    shape(beam,lacquer,x,1.2,-6.1,.51,.4,.55);
    shape(beam,black,x*.8,3.6,-5.64,.085,1.7,.085);
    shape(orb,red,x*.8,2.43,-5.62,.42,.62,.42);
    shape(disk,gold,x*.8,3.00,-5.62,.21,.11,.21);
    shape(disk,black,x*.8,1.85,-5.62,.22,.11,.22);
  }
  shape(beam,lacquer,0,5.02,-6.1,11.9,.32,.53);
  shape(beam,black,0,5.34,-6.1,12.65,.35,.83);
  shape(beam,gold,0,5.15,-6.1,11.85,.06,.6);
  shape(beam,lacquer,0,4.07,-6.1,11.52,.22,.34);
  const shrine=makeKaguraouShrine(),
    shrineMat=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.76,metalness:.07}),
    shrineGlow=new THREE.MeshBasicMaterial({vertexColors:true});
  own(shrine.solid,shrine.lit,shrineMat,shrineGlow);
  for(const [x,z,k] of [[-6.7,-12.4,.96],[9,-18.5,.89]]){
    shape(shrine.solid,shrineMat,x,-.7,z,k,k,k);
    shape(shrine.lit,shrineGlow,x,-.7,z,k,k,k);
  }
  // 皆既日食。薄く輝く赤い輪の外に、静かなコロナ。
  const eclipGeo=new THREE.PlaneGeometry(8,8),
    eclipMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,
    vertexShader:'varying vec2 v;void main(){v=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 v;void main(){
      float r=length(v),angle=atan(v.y,v.x);
      float ring=.255,inside=1.-smoothstep(ring-.001,ring+.002,r);
      float corona=exp(-abs(r-ring)*42.)*(.66+.18*sin(angle*13.)+.12*sin(angle*31.));
      float edge=exp(-pow((r-ring-.004)*130.,2.));
      vec3 c=mix(vec3(.047,.02,.071),vec3(1.,.25,.07),max(corona*.85,edge));
      float alpha=max(inside,corona*.9+edge*.7);
      gl_FragColor=vec4(c,clamp(alpha,0.,1.));}`});
  own(eclipGeo,eclipMat);shape(eclipGeo,eclipMat,1.15,6.8,-9.7,1.42,1.42,1);
  return t=>{
    const a=hill(t,.51,.87,1.17),b=hill(t,1.22,1.54,1.88),kneel=1-S(t,.3,1.1),
      brace=hill(t,2.05,2.58,hit+.16),age=t-hit;
    root.position.set(0,.015,0);root.rotation.set(.015*kneel,.19*(1-S(t,.6,2.9))-.07,0);
    parts.Face.rotation.set(.25*kneel-.12*brace+.04*(a+b),.16*(1-S(t,.8,2.2)),.032*(a-b));
    parts.Left.rotation.set(.68*a-.24*brace,-.15*a,-.28*a+.3*brace);
    parts.Right.rotation.set(.69*b-.21*brace,.15*b,.24*b-.31*brace);
    actor.express(blink(t,1.92),.67+.29*brace,.04,max(a,b,brace));
    light.level=.74+.26*S(t,.12,1.3);light.key=1.21;light.rim=1.55;
    light.glow=1.5+3.1*max(a,b)+3.8*brace;light.glowColor.setHex(0xffbb92);light.glowAt.set(-1,3.8,3.4);
    for(const at of [.87,1.54,hit]){
      const u=t-at;if(u>0 && u<.92)fx.sprite(0,.04,0,1+7*u,0xffce74,.64*(1-u/.92),{kind:RING,flat:true});
    }
    fx.burst(age,{n:34,seed:14,at:[0,1.65,-.55],speed:[2,4.8],gravity:3,life:1.35,size:[.14,.03],colors:[0xffbc4f,0xffeed0,0x6de7c0],kind:STAR});
    for(let i=0;i<16;i++){
      const u=(t*.14+noise(i))%1;
      fx.sprite((noise(i+2)-.5)*7,.2+3*u,(noise(i+5)-.7)*3,.052,0xff543b,.58*sin(u*PI),{kind:STAR});
    }
  };
};
export const acts:Record<string,Act>={dondon,nobiru,tatamaru,takoking,goro,ryuga,tsukikage,kaguraou};
