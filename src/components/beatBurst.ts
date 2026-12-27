import * as THREE from 'three';
import {glowBlend} from './stageLight';

export type Accent='perfect'|'good'|'release'|'rest';
const {sin,cos,PI}=Math;
const gold=0xffbb22, pearl=0xfff6b4, mint=0x60ffca, ice=0x72eaff;
const ray=0, star=1, note=2;

// One batch in drum coordinates. The quads face the player even on a narrow stage.
export function makeBeatBurst(parent:THREE.Object3D){
  const geo=new THREE.InstancedBufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));
  geo.setIndex([0,1,2,0,2,3]);
  function channel(name:string){
    const attr=new THREE.InstancedBufferAttribute(new Float32Array(160*4),4);
    attr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(name,attr);
    return attr;
  }
  const center=channel('centerKind'), shape=channel('sizeAngle'), paint=channel('colorAlpha');
  const mat=new THREE.ShaderMaterial({
    ...glowBlend,
    vertexShader:`
      attribute vec4 centerKind,sizeAngle,colorAlpha;
      varying vec2 p;
      varying float kind;
      varying vec4 tint;
      void main(){
        p=position.xy; kind=centerKind.w; tint=colorAlpha;
        vec4 origin=modelViewMatrix*vec4(centerKind.xyz,1.);
        vec2 axis=sizeAngle.zw;
        origin.xy+=mat2(axis,vec2(-axis.y,axis.x))*(p*sizeAngle.xy)*length(modelViewMatrix[0].xyz);
        gl_Position=projectionMatrix*origin;
      }
    `,
    fragmentShader:`
      varying vec2 p;
      varying float kind;
      varying vec4 tint;
      void main(){
        float d;
        if(kind<.5){
          d=abs(p.x)+abs(p.y)*(.96+.61*p.x);
        }else if(kind<1.5){
          d=abs(p.x)+abs(p.y)+7.*abs(p.x*p.y);
        }else{
          vec2 head=p+vec2(.28,.52);
          head.y-=.35*head.x;
          vec2 stem=abs(p-vec2(.05,.19))-vec2(.095,.67);
          vec2 flag=abs(vec2(p.x-.33,p.y-.7+.48*(p.x-.33)))-vec2(.35,.14);
          d=1.+min(length(head*vec2(.75,1.))-.29,min(max(stem.x,stem.y),max(flag.x,flag.y)));
        }
        float edge=max(.04,fwidth(d));
        float core=1.-smoothstep(.78-edge,1.+edge,d);
        float halo=max(0.,1.-length(p));
        float a=(core+.36*halo*halo)*tint.a;
        gl_FragColor=vec4(mix(tint.rgb,vec3(1.),.76*(1.-smoothstep(.05,.55,d))),1.);
        #include <colorspace_fragment>
        gl_FragColor=vec4(gl_FragColor.rgb*a,min(a,1.)*.82);
      }
    `
  });
  const mesh=new THREE.Mesh(geo,mat);
  mesh.frustumCulled=false;
  mesh.visible=false;
  mesh.renderOrder=4;
  parent.add(mesh);
  const dye=new THREE.Color();
  let count=0, cursor=0, holding=0;
  // At most four overlapping strikes, each with 16 rays and 12 ornaments.
  const pool=Array.from({length:4},()=>({age:10,x:0,kind:'perfect' as Accent,combo:0}));
  function add(type:number,x:number,y:number,z:number,w:number,h:number,a:number,c:number,opacity:number){
    center.setXYZW(count,x,y,z,type);
    shape.setXYZW(count,w,h,cos(a),sin(a));
    dye.setHex(c);
    paint.setXYZW(count++,dye.r,dye.g,dye.b,opacity);
  }
  return {
    warmup(enabled:boolean){
      mesh.visible=enabled;
      geo.instanceCount=enabled ? 1 : 0; // initial shape and opacity are zero
    },
    hit(x:number,kind:Accent,combo:number){
      const b=pool[cursor];
      cursor=(cursor+1)%pool.length;
      b.x=x; b.kind=kind; b.age=0; b.combo=combo;
    },
    update(dt:number,hold:boolean,tier:number){
      count=0;
      holding=hold?holding+dt:0;
      if(hold && tier<2){
        for(let i=0;i<16;i++){
          const u=(holding*1.55+i/16)%1, a=i*2.4+holding*4;
          const r=1.72-u*1.52;
          const size=.13*sin(PI*u);
          add(star,r*cos(a),.94+.34*(1-u),r*sin(a),size,size,a,i%2?gold:pearl,.9);
        }
      }
      for(const b of pool){
        if(b.age>=.59)continue;
        const t=b.age;
        b.age+=dt;
        const rest=b.kind==='rest', release=b.kind==='release', good=b.kind==='good';
        const c=rest?ice:good?mint:gold;
        const strength=(release?1.25:good?.77:1)+Math.min(.21,b.combo*.014);
        const n=tier>=2?6:good?8:release?16:12;
        if(!rest && t<.22){
          const u=t/.22, spread=1-(1-u)**3;
          for(let i=0;i<n;i++){
            const a=i*2*PI/n+.22*b.x+.13*(b.combo%3);
            const r=(.35+spread*(i%2?.79:1.24))*strength;
            add(ray,b.x+cos(a)*r,.97+.24*spread,r*sin(a),(.36+.3*sin(PI*u))*(1-u)*strength,
              .065*(1-u),Math.atan2(-.75*sin(a),cos(a)),i%2?c:pearl,1-u*u);
          }
        }
        const u=t/.59;
        const total=tier>=2?3:rest||good?5:release||b.combo>=5?12:8;
        for(let j=0;j<total;j++){
          const a=2*PI*j/total+b.x;
          const r=(.24+Math.sqrt(u)*1.68)*strength;
          const music=!rest&&!good&&j%4===1;
          const size=(music?.225:.14)*(1-u*u)*strength;
          const y=.99+u*(rest?1:3.7+j%3*.77)-u*u*(rest?.8:4.5);
          add(music?note:star,b.x+cos(a)*r,y,sin(a)*r*.72,size,size,
            music?.34*sin(j+u*7):u*3+j,music?pearl:j%2?c:0xffffff,Math.min(1,(1-u)*2));
        }
      }
      mesh.visible=count>0;
      geo.instanceCount=count;
      if(count)center.needsUpdate=shape.needsUpdate=paint.needsUpdate=true;
    },
    dispose(){parent.remove(mesh);geo.dispose();mat.dispose()}
  };
}
