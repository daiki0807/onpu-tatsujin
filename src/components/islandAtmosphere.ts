import * as THREE from 'three';

const {sin,cos,PI}=Math;
const fract=(v:number)=>v-Math.floor(v);
const glow=0, petal=1, cloud=2, bolt=3, star=4, flame=5, lantern=6, ring=7;

// Eight small, procedural cutouts share one texture and a single instanced draw.
function atlas(){
  const c=document.createElement('canvas');
  c.width=1024; c.height=128;
  const ctx=c.getContext('2d')!;
  function tile(i:number){ctx.setTransform(1,0,0,1,128*i+64,64)}
  function halo(x:number,y:number,r:number,color:string){
    const grad=ctx.createRadialGradient(x,y,0,x,y,r);
    grad.addColorStop(0,color);
    grad.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle=grad;
    ctx.fillRect(x-r,y-r,r*2,r*2);
  }
  tile(glow);
  halo(0,0,62,'#fff9');halo(0,0,31,'#fffa');halo(0,0,12,'white');
  tile(petal);
  ctx.fillStyle='#fff';
  ctx.fill(new Path2D('M-43 35Q-54 -32 19 -47L21 -24L42 -36Q49 32 -43 35'));
  tile(cloud);
  for(let j=0;j<28;j++){
    const x=35*sin(j*2.4), y=16*cos(j*4.8)+.012*x*x;
    halo(x,y,22+5*sin(j*3),'#fff6');
  }
  tile(bolt);
  const fork=new Path2D('M12 -59 L-5 -37 L3 -33 L-14 -14 L0 -8 L-7 0 L8 6 L-2 24 L7 29 L0 60 M-14 -14 L-29 -13 L-35 2 L-43 7 M8 6 L22 -1 L29 3 L45 -9');
  ctx.save();
  ctx.shadowBlur=9;ctx.shadowColor='#85caff';ctx.lineJoin='round';
  ctx.strokeStyle='#8f87ff';ctx.lineWidth=8;ctx.stroke(fork);
  ctx.strokeStyle='white';ctx.lineWidth=2.7;ctx.stroke(fork);
  ctx.restore();
  tile(star);
  halo(0,0,55,'#fff9');
  ctx.fillStyle='white';
  ctx.fill(new Path2D('M-61 0 Q-5 -4 0 -61 Q5 -4 61 0 Q5 4 0 61 Q-5 4 -61 0'));
  tile(flame);
  const blue=ctx.createLinearGradient(0,-60,0,58);
  blue.addColorStop(0,'#087bff44');blue.addColorStop(.55,'#00bbff');blue.addColorStop(1,'#dbffff');
  ctx.fillStyle=blue;
  ctx.fill(new Path2D('M0 60C-46 60 -51 23 -28 -9Q-28 11 -18 13C-25 -7 16 -21 -4 -61Q33 -41 21 6Q35 -3 34 -12C56 30 38 60 0 60'));
  ctx.fillStyle='#daffff';
  ctx.fill(new Path2D('M0 60Q-30 49 1 -6Q1 11 14 26Q27 55 0 60'));
  tile(lantern);
  const paper=ctx.createLinearGradient(0,-45,0,42);
  paper.addColorStop(0,'#ff6531');paper.addColorStop(.68,'#ffca58');paper.addColorStop(1,'#fff7c4');
  ctx.fillStyle=paper;
  ctx.fill(new Path2D('M-45 -41Q0 -62 45 -41L29 39Q0 51 -29 39Z'));
  ctx.fillStyle='#9f492d';ctx.fillRect(-26,42,52,7);
  tile(ring);
  ctx.strokeStyle='#fff';ctx.lineWidth=4;ctx.beginPath();ctx.arc(0,0,56,0,PI*2);ctx.stroke();
  const texture=new THREE.CanvasTexture(c);
  texture.colorSpace=THREE.SRGBColorSpace;
  return texture;
}

export function makeIslandAtmosphere(nodes:THREE.Vector3[]){
  const texture=atlas();
  const geo=new THREE.InstancedBufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));
  geo.setIndex([0,1,2,0,2,3]);
  function buffer(name:string){
    const data=new THREE.InstancedBufferAttribute(new Float32Array(256*4),4);
    data.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(name,data);
    return data;
  }
  const center=buffer('anchor'),shape=buffer('shape'),color=buffer('tint');
  const mat=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{atlas:{value:texture}},
    vertexShader:`
      attribute vec4 anchor, shape, tint;
      varying vec2 tex;
      varying vec4 paint;
      void main(){
        vec2 uv=position.xy*.5+.5;
        vec2 p=position.xy*shape.xy*.5;
        float angle=shape.z;
        p.x+=shape.w*uv.y*sin(uv.y*6.28+angle*5.);
        vec4 world=modelViewMatrix*vec4(anchor.xyz,1.);
        world.xy+=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*p;
        gl_Position=projectionMatrix*world;
        tex=vec2((anchor.w+.018+.964*uv.x)/8.,uv.y);
        paint=tint;
      }
    `,
    fragmentShader:`
      uniform sampler2D atlas;
      varying vec2 tex;
      varying vec4 paint;
      void main(){
        gl_FragColor=texture2D(atlas,tex)*paint;
        #include <colorspace_fragment>
      }
    `
  });
  const mesh=new THREE.Mesh(geo,mat);
  mesh.frustumCulled=false;
  mesh.renderOrder=2;
  const dye=new THREE.Color();
  let count=0;
  function emit(i:number,type:number,x:number,y:number,z:number,w:number,h:number,r:number,hex:number,a:number,wind=0){
    const base=nodes[i];
    center.setXYZW(count,base.x+x,y,base.z+z,type);
    shape.setXYZW(count,w,h,r,wind);
    dye.setHex(hex);
    color.setXYZW(count++,dye.r,dye.g,dye.b,a);
  }
  function update(t:number,still:boolean,compact:boolean){
    const size=compact?1.37:1;
    count=0;
    // Pink petals roll as they cross the front of the shrine.
    for(let j=0;j<30;j++){
      const u=fract(j*.618+t*(.16+.026*cos(j)));
      const x=(j%2?1:-1)*(1.3+.65*sin(j*7))+.58*sin(j+t*1.3)-.64*u;
      emit(0,petal,x,2.33-2.52*u,.33+.96*u+.55*cos(j*3),.19*size,(.07+.12*Math.abs(sin(j+t*2.5)))*size,t*1.9+j,j%3?0xff97b8:0xfff0ef,sin(PI*u));
    }
    // Sky lanterns drift up from the stalls.
    for(let j=0;j<8;j++){
      const u=fract(j*.382+t*.096), x=(j%2?1:-1)*(1.57+.8*sin(j*5))+.18*sin(j+t);
      const y=.47+u*1.86, z=-.42+.31*cos(j);
      const opacity=sin(PI*u);
      emit(1,glow,x,y,z,.85,.93,0,0xff9624,.53*opacity);
      emit(1,lantern,x,y,z,.23,.27,.15*sin(j+t),0xffffff,opacity);
    }
    // Fireflies move individually, with slow overlapping pulses.
    for(let j=0;j<20;j++){
      const x=1.71*sin(j*3.6+t*.27),y=.9+.78*cos(j*8+t*.67),z=.78+.68*cos(j*2.6+t*.35);
      const a=.16+.84*(.5+.5*sin(j+t*2.3))**2;
      emit(2,glow,x,y,z,.7*size,.7*size,0,0xadff2f,a*.77);
      emit(2,glow,x,y,z,.31*size,.31*size,0,0xffff9a,a);
    }
    // Small fountain crests break against the shrine's sea wall.
    for(let j=0;j<24;j++){
      const u=fract(j*.618+t*.61),side=j%2?1:-1;
      const x=side*(1.66+.52*u+.12*sin(j)),z=.82+.41*sin(j*5);
      emit(3,glow,x,.12+u*(1-u)*(1.2+.88*cos(j)),z,.1,.15,0,0xdeffff,sin(PI*u));
      if(j%4<2) emit(3,ring,x,-.43,z,.25+u*.84,.13+u*.43,0,0xa6fffa,(1-u)*.65);
    }
    for(const side of [-1,1]){
      for(const z of [-.32,.68])emit(3,glow,side*1.18,.61,z+.15,.87,.93,0,0xffb737,.67);
      // A short local discharge only, with no scene-wide flash.
      const age=(t+(side>0?2.96:0))%7;
      const flash=still?0:Math.max(0,1-Math.abs(age-1.33)*3.6);
      emit(4,glow,side*1.62,1.44,.17,1.44,1.74,0,0x9f87ff,.39+flash*.55);
      if(flash>0) emit(4,bolt,side*1.62,1.06,.31,1.08,1.97,side*.17,0xffffff,flash);
      for(let k=0;k<2;k++){
        const x=side*(k?1.08:1.52),z=k ? .91 : -.28,base=k ? .61 : .86;
        const phase=t*4+side*1.8+k*3;
        const h=.86+.13*sin(phase)+.09*cos(phase*1.6);
        emit(5,glow,x,base+.27,z,1.46,1.58,0,0x007aff,.83);
        emit(5,flame,x,base+h*.46,z+.06,.57,h,.14*sin(phase),0xffffff,1,.092);
        for(let j=0;j<5;j++){
          const u=fract(.45*t+j*.2);
          emit(5,glow,x+.24*sin(phase*.44+j),base+u*1.43,z,.17,.19,0,0x77ffff,sin(u*PI));
        }
      }
    }
    for(let j=0;j<10;j++){
      const u=fract(j*.413+t*.048);
      emit(4,cloud,5.5*u-2.75,.29+.16*sin(j+t),.83+.52*cos(j),1.6,.73,.1*sin(j),j%2?0xabaaff:0xe0e5ff,.68*sin(u*PI));
    }
    for(let j=0;j<18;j++){
      const s=.5+.5*sin(j*11+t*1.7);
      emit(j%6,star,2.29*cos(j*3),-.36,1.62*sin(j*3),.13+s*.22,.13+s*.22,0,0xfff1ba,s*s);
    }
    geo.instanceCount=count;
    center.needsUpdate=shape.needsUpdate=color.needsUpdate=true;
  }
  return {mesh,update,dispose(){geo.dispose();mat.dispose();texture.dispose()}};
}
