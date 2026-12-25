import { prefersReducedMotion } from '../game/motion';
import type { ChartBlock } from '../types/music';
import { CATALOG_BY_KIND } from '../data/noteCatalog';
import { IMPACT_MS, FULL_HITS } from '../game/finisher';
import * as THREE from 'three';

// A single atlas and one draw for the entire effect, including the shock waves.
const HALO=0, SPARK=1, RING=2, FLARE=3, NOTE=4, CRESCENT=5;
function makeAtlas() {
  const c=document.createElement('canvas');
  c.width=512;
  c.height=256;
  const g=c.getContext('2d')!;
  g.fillStyle=g.strokeStyle='white';
  const cell=(id:number,draw:()=>void)=>{
    g.save();
    g.translate((id%4)*128+64,Math.floor(id/4)*128+64);
    draw();
    g.restore();
  };
  cell(HALO,()=>{
    const grad=g.createRadialGradient(0,0,0,0,0,61);
    grad.addColorStop(0,'white');
    grad.addColorStop(.24,'rgba(255,255,255,.64)');
    grad.addColorStop(.62,'rgba(255,255,255,.16)');
    grad.addColorStop(1,'rgba(255,255,255,0)');
    g.fillStyle=grad;
    g.fillRect(-62,-62,124,124);
  });
  cell(SPARK,()=>{
    g.beginPath();
    g.moveTo(60,0);
    for(let j=0;j<4;j++) {
      g.quadraticCurveTo(8,8,0,60);
      g.rotate(Math.PI/2);
    }
    g.fill();
  });
  cell(RING,()=>{
    g.beginPath();
    g.arc(0,0,53,0,Math.PI*2);
    g.lineWidth=3;
    g.shadowColor='white';
    g.shadowBlur=5;
    g.stroke();
  });
  cell(FLARE,()=>{
    g.beginPath();
    g.ellipse(0,0,61,42,0,0,Math.PI*2);
    g.fill();
  });
  cell(NOTE,()=>{
    g.beginPath();
    g.ellipse(-17,29,29,18,-.4,0,Math.PI*2);
    g.fill();
    g.fillRect(0,-52,10,80);
    g.beginPath();
    g.moveTo(8,-52);
    g.bezierCurveTo(16,-28,61,-23,32,14);
    g.bezierCurveTo(38,-7,20,-11,8,-18);
    g.fill();
  });
  cell(CRESCENT,()=>{
    g.beginPath();
    g.arc(0,0,56,0,Math.PI);
    g.quadraticCurveTo(6,78,56,0);
    g.fill();
  });
  const atlas=new THREE.CanvasTexture(c);
  atlas.flipY=false;
  return atlas;
}

const colors: Record<string,number[]>={
  dondon:[0xff8723,0xff4465,0xffdd49,0x54ccff],
  nobiru:[0xffbc24,0xff7138,0xffec7b],
  tatamaru:[0x32e39b,0xbcff60,0x60ffff],
  takoking:[0x2296ff,0x42edff,0xdefbff],
  goro:[0xffde35,0xb16aff,0xfff990],
  kaguraou:[0xffcf61,0xff5b42,0x66e1bd,0xffedcb],
  tsukikage:[0xffc442,0xff3278,0xb67aff,0xfff5ce],
  ryuga:[0x51d5ff,0xff4f92,0xffd85b,0x8d72ff,0x58ffc1],
};
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const ease=(v:number)=>1-(1-clamp(v))**3;

export function makeFinisherFx(camera:THREE.PerspectiveCamera,model:string) {
  const palette=(colors[model]??colors.dondon).map(value=>new THREE.Color(value));
  const white=new THREE.Color(0xfffbed);
  const reduced=prefersReducedMotion();
  const capacity=256;
  const geo=new THREE.BufferGeometry();
  function attribute(key:string,width:number) {
    const attr=new THREE.BufferAttribute(new Float32Array(capacity*4*width),width);
    attr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(key,attr);
    return attr;
  }
  const positions=attribute('position',3);
  const uv=attribute('uv',2);
  const color=attribute('color',4);
  const indices:number[]=[];
  for(let i=0;i<capacity*4;i+=4) indices.push(i,i+1,i+2,i,i+2,i+3);
  geo.setIndex(indices);
  const map=makeAtlas();
  const material=new THREE.MeshBasicMaterial({
    map,vertexColors:true,transparent:true,depthWrite:false,depthTest:false,
    blending:THREE.AdditiveBlending,
  });
  const batch=new THREE.Mesh(geo,material);
  batch.renderOrder=50;
  batch.frustumCulled=false;
  batch.visible=false;
  camera.add(batch);
  let count=0;
  // Coordinates are expressed on a reference plane at z=-4. Varying z on
  // the orbit and burst produces perspective while the endpoints stay pinned.
  function sprite(id:number,x:number,y:number,w:number,h:number,angle:number,
                  tint:THREE.Color,opacity:number,z=0) {
    if (opacity<=.003 || count===capacity || w<=0 || h<=0) return;
    const i=count++*4;
    const co=Math.cos(angle)*.5, si=Math.sin(angle)*.5;
    const a=w*co,b=w*si,c=-h*si,d=h*co;
    const scale=1-z*.25;
    x*=scale; y*=scale;
    positions.setXYZ(i,x-a-c,y-b-d,z-4);
    positions.setXYZ(i+1,x+a-c,y+b-d,z-4);
    positions.setXYZ(i+2,x+a+c,y+b+d,z-4);
    positions.setXYZ(i+3,x-a+c,y-b+d,z-4);
    const u=(id%4)*.25,v=Math.floor(id/4)*.5;
    uv.setXY(i,u,v+.5); uv.setXY(i+1,u+.25,v+.5);
    uv.setXY(i+2,u+.25,v); uv.setXY(i+3,u,v);
    for(let k=i;k<i+4;k++) color.setXYZW(k,tint.r,tint.g,tint.b,clamp(opacity));
  }
  let clock=0, lastHits=0, pulse=0;
  const source=new THREE.Vector3();
  const inv=new THREE.Quaternion();
  function flush() {
    batch.visible=count>0;
    geo.setDrawRange(0,count*6);
    positions.needsUpdate=uv.needsUpdate=color.needsUpdate=true;
  }

  // Follow the actual note duration. A rest sends the projectile to the
  // shield, while techniques stay on the guardian's side of the drum.
  function attack(block:ChartBlock,beat:number) {
    const action=CATALOG_BY_KIND[block.kind].action;
    const guard=action==='rest';
    const split=model==='tatamaru' && block.kind==='eighth_pair';
    const volley=(model==='ryuga'||model==='tsukikage'||model==='kaguraou') && block.kind==='sixteenth_quad';
    if (block.isTeacher || !(guard || split || volley || action==='hold')) return;
    const phase=(beat-block.startBeat)/block.durationBeats;
    if (phase<0 || phase>=1) return;
    count=0;
    const a=camera.aspect, tall=a<1.45, size=Math.min(1,a*.8);
    const x0=a*(tall ? .7 : .82), y0=tall ? .51 : .02;
    const endX=a*(guard?-.93:.38), endY=tall ? .38 : -.33;
    const shots=volley?4:split?2:1;
    const progress=clamp((phase*shots)%1);
    const glow=Math.sin(progress*Math.PI);
    const tint=palette[0];
    for (let i=0;i<17;i++) {
      const u=progress-i*.018;
      if (u<0) break;
      const radius=(1-i/17)*size;
      const x=x0+(endX-x0)*u;
      const y=y0+(endY-y0)*u+Math.sin(u*Math.PI)*size*(guard ? .57 : .32);
      const z=Math.sin(u*Math.PI)*.48;
      const col=palette[i%palette.length];
      if(model==='takoking'){
        const wave=Math.cos(u*12-beat*6)*.16*size;
        sprite(CRESCENT,x,y+wave,.5*radius,.34*radius,Math.PI,col,.9*glow,z);
        sprite(HALO,x,y+wave-.08,.49*radius,.54*radius,0,tint,.34*glow,z);
      } else if(model==='goro'){
        const jag=Math.sin(i*2.3)*.074*size;
        sprite(FLARE,x,y+jag,.2*radius,.042*radius,Math.cos(i*2.3)*1.1,white,glow,z);
        sprite(HALO,x,y+jag,.32*radius,.29*radius,0,col,.66*glow,z);
      } else {
        sprite(HALO,x,y,.38*radius,.27*radius,0,tint,.42*glow,z);
        if(i%3===0) sprite(SPARK,x,y+Math.sin(i+beat*9)*.13*size,.13*radius,.11*radius,u*7,col,glow,z);
      }
      if(i===0){
        const r=size*(split ? .47 : .22);
        sprite(split?SPARK:FLARE,x,y,r,r,progress*10,white,glow,z);
        if(split) sprite(RING,x,y,r,r,0,tint,glow,z);
      }
    }
    flush();
  }
  function update(dt:number,charge:number,fireAge:number,hits:number,block?:ChartBlock,beat=0) {
    batch.visible=false;
    if (charge<0 && fireAge<0) {
      if (block && !reduced) attack(block,beat);
      return;
    }
    if (fireAge>2.2) return;
    clock+=dt;
    pulse*=Math.exp(-dt*9);
    if (lastHits!==hits) pulse=1;
    lastHits=hits;
    count=0;
    const a=camera.aspect, tall=a<1.45;
    const drum=Math.min(1,a*(tall ? .86 : .46));
    source.set(0,(tall?-1.05:.15)+.88*drum,.21*drum)
      .sub(camera.position).applyQuaternion(inv.copy(camera.quaternion).invert());
    const y0=source.y*(-4/source.z);
    const k=tall?Math.min(.33,a*.32):Math.min(.505,a*.217);
    const x1=a*(tall ? .89 : .976),y1=(tall ? .04 : -1.02)+k*1.62;
    const size=Math.min(1,a*.85);
    const level=clamp(charge);
    const age=fireAge-IMPACT_MS/1000;
    const strength=Math.min(1,hits/FULL_HITS);
    const power=(reduced ? .42 : .82) * (.64+.36*strength);
    const p=fireAge<0 ? 0 : clamp(fireAge*1000/IMPACT_MS);
    const arc=Math.sin(p*Math.PI)*size*(tall ? .22 : .68);
    const x=p*x1, y=y0+(y1-y0)*p+arc;
    const tint=palette[0];
    const radius=(.21+level*.48+pulse*.1)*size;
    const fade=1-clamp(fireAge/.27);
    if (fade>0) {
      const spin=clock*(reduced ? .48 : 2.8);
      sprite(HALO,0,y0,radius*3,radius*2.8,0,tint,.43*fade*power);
      sprite(RING,0,y0,radius*2.4,radius*1.5,.18,tint,.88*fade*power);
      sprite(RING,0,y0,radius*2.5,radius*1.6,-.2,white,.56*fade*power);
      if(pulse>.01) sprite(RING,0,y0,(2-pulse)*radius*2.5,(2-pulse)*radius*1.65,0,tint,pulse*fade*power);
      for(let i=0;i<40;i++) {
        const f=(i*.618+spin*.27)%1;
        const theta=i*2.4+spin+f*1.4;
        const r=radius*(1.85-f*1.72);
        const d=size*(.08+.12*f);
        sprite(i%5===0 ? SPARK : FLARE,Math.cos(theta)*r,y0+Math.sin(theta)*r*.72,
          d,d*.36,theta,palette[i%palette.length],Math.sin(f*Math.PI)*fade*power,Math.sin(theta)*.6);
      }
    }
    // The leading edge meets the guardian precisely 480 ms after release.
    if (fireAge>=0 && age<.42) {
      let px=x,py=y;
      for(let i=0;i<32;i++) {
        const u=p-i/40-Math.max(0,age)*.4;
        if(u<0) break;
        const bend=Math.sin(u*Math.PI);
        const cx=x1*u, cy=y0+(y1-y0)*u+bend*size*(tall ? .22 : .68);
        const r=size*(1-i/32);
        const alpha=power*(1-clamp(age/.42))*(1-i/32);
        if(model==='goro') {
          const zig=cy+Math.sin(i*2.39)*.18*size*bend;
          const angle=Math.atan2(zig-py,cx-px),len=Math.hypot(zig-py,cx-px);
          sprite(FLARE,(cx+px)/2,(py+zig)/2,len*1.38,.06*r,angle,white,alpha);
          sprite(HALO,(cx+px)/2,(py+zig)/2,len*2.4,.32*r,angle,palette[i%2],alpha);
          px=cx;py=zig;
        } else if(model==='takoking') {
          const wave=Math.sin(u*15-clock*8)*.14*size;
          sprite(HALO,cx,cy+wave-.2*r,.35*r,.95*r,0,tint,.52*alpha);
          sprite(CRESCENT,cx,cy+wave+.1*r,.39*r,.32*r,Math.PI,palette[1],alpha);
        } else if(model==='tatamaru') {
          sprite(RING,cx,cy,.18*r,.95*r,Math.sin(u*7)*.6,tint,.6*alpha);
        } else {
          sprite(HALO,cx,cy,.55*r,.4*r,0,palette[i%palette.length],alpha*.39);
          if(i%3===0) sprite(model==='ryuga'?NOTE:SPARK,cx,cy+Math.sin(i)*.36*r,
            .29*r,.29*r,Math.sin(i)*.55,palette[i%palette.length],alpha);
        }
      }
    }
    if(age<.25) {
      const core=radius*(model==='nobiru'?1.65:1.1);
      const alpha=(1-clamp(age/.25))*power;
      sprite(HALO,x,y,core*1.9,core*1.9,0,tint,alpha);
      sprite(HALO,x,y,core,core,0,white,alpha);
      sprite(SPARK,x,y,core*1.6,core*.95,clock*.9,white,alpha);
    }
    if(age>=0) {
      const impact=ease(age/.62);
      sprite(HALO,x1,y1,2.6*size,2.6*size,0,tint,(1-impact)*power);
      for(let i=0;i<3;i++) {
        const u=clamp((age-.1*i)/.85);
        const d=(.38+(1.8+.94*strength)*ease(u))*size;
        if(u>0) sprite(RING,x1,y1,d,d*(i===0?1:.48),i===1?.5:-.5,
          palette[i%palette.length],(1-u)*power);
      }
      for(let i=0;i<40+56*strength;i++) {
        const u=clamp((age-i%3*.098)/(1.05+(i%7)*.095));
        if(u<=0||u>=1) continue;
        const theta=i*2.4;
        const d=(.54+i%11*.112)*size*ease(u);
        let dx=Math.cos(theta)*d,dy=Math.sin(theta)*d-.98*u*u;
        let id=i%4===0?SPARK:FLARE;
        let angle=theta, w=.21,h=.064;
        if(model==='tatamaru') {
          id=CRESCENT; angle=theta+u*8;
          dx=d*Math.cos(angle)*.8;dy=2*u-1+.25*Math.sin(angle);
          w=.6;h=.32;
        } else if(model==='takoking') {
          dy=Math.abs(Math.sin(theta))*d*1.6-2.4*u*u;
          angle=theta-u*3;
          w=.14; h=.12;
        } else if(model==='ryuga') {
          id=i%3===0?NOTE:SPARK; w=h=id===NOTE ? .29 : .14;
          angle=Math.sin(theta+u*5)*.5;
        } else if(model==='nobiru') {
          id=HALO;w=h=.32;
        } else if(model==='kaguraou') {
          const ray=(i%12)*Math.PI/6;
          dx=Math.cos(ray)*d; dy=Math.sin(ray)*d*.92-.22*u*u;
          w=.31;h=.065;angle=ray;
        } else if(model==='goro') {
          w=.51;h=.045;
        } else if(id===SPARK) w=h=.22;
        const scale=size*(1-.58*u);
        sprite(id,x1+dx,y1+dy,w*scale,h*scale,angle,palette[i%palette.length],
          (1-u*u)*power,Math.cos(theta*4)*u*.85);
      }
    }
    flush();
  }
  return {update,dispose(){
    camera.remove(batch);
    geo.dispose();
    material.dispose();
    map.dispose();
  }};
}
