import * as THREE from 'three';
import { glowBlend } from './stageLight';

interface SparkOptions {
  /** 打ち上げ花火：ゆっくり落ち、終わりぎわにまたたく */
  firework?: boolean;
  /** 太鼓の革。落ちてきた火花が1回はねる */
  bounce?: { y: number; radius: number };
}

// 行列の空いている列に、速さ・大きさ・残り時間を入れて渡す。
//  0列目=速度  1列目=(大きさ, 明るさ)  3列目=位置
const vertexShader = `
  varying vec2 at; varying float tail; varying float glow; varying vec3 tint;
  uniform float streak;
  void main(){
    vec4 centre=modelViewMatrix*vec4(instanceMatrix[3].xyz,1.);
    vec2 v=(modelViewMatrix*vec4(instanceMatrix[0].xyz,0.)).xy;
    float size=instanceMatrix[1].x*length(modelViewMatrix[0].xyz);
    float speed=length(v);
    vec2 dir=speed>.001 ? v/speed : vec2(1.,0.);
    // 頭は丸いまま、進む向きと反対側だけを長くのばす
    tail=1.+min(speed*streak/max(size,.0001),7.);
    float along=position.x>0. ? 1. : -tail;
    at=vec2(along,position.y);
    centre.xy+=(dir*along+vec2(-dir.y,dir.x)*position.y)*size;
    glow=instanceMatrix[1].y;
    #ifdef USE_INSTANCING_COLOR
      tint=instanceColor;
    #else
      tint=vec3(1.);
    #endif
    gl_Position=projectionMatrix*centre;
    // 奥行きだけ手前に寄せ、革や床で光の下半分が切れないようにする
    vec4 front=projectionMatrix*(centre+vec4(0.,0.,size,0.));
    gl_Position.z=front.z/front.w*gl_Position.w;
  }`;
const fragmentShader = `
  varying vec2 at; varying float tail; varying float glow; varying vec3 tint;
  void main(){
    float d=length(vec2(at.x>0. ? at.x : at.x/tail, at.y));
    float halo=exp(-d*d*5.)*.5, core=exp(-d*d*26.);
    float a=(halo+core)*(1.-smoothstep(.72,1.,d))*glow;
    if(a<.004) discard;
    gl_FragColor=vec4(mix(tint,vec3(1.),core*core*.75),1.);
    #include <colorspace_fragment>
    gl_FragColor=vec4(gl_FragColor.rgb*a,min(1.,a)*.6);
  }`;

// One draw per coordinate space. Recycle particle state even during rapid rolls.
export function makeSparks(parent: THREE.Object3D, capacity: number, radius: number, { firework = false, bounce }: SparkOptions = {}) {
  const mesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(2,2),
    new THREE.ShaderMaterial({
      vertexShader, fragmentShader, uniforms:{streak:{value:firework ? .075 : .05}},
      ...glowBlend,
    }),
    capacity
  );
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  // Compile the same instancing variant used by the first real strike.
  mesh.setColorAt(0, new THREE.Color());
  mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0;
  mesh.visible = false;
  parent.add(mesh);
  const pool = Array.from({length:capacity},()=>({
    pos:new THREE.Vector3(), vel:new THREE.Vector3(), color:new THREE.Color(), age:0, duration:0, size:1, float:false,
  }));
  const data = mesh.instanceMatrix.array;
  let active = 0;
  return {
    // At creation the identity matrix gives a zero-size particle.
    warmup(enabled: boolean) {
      mesh.visible = enabled;
      mesh.count = enabled ? 1 : 0;
    },
    emit(color:number, duration:number, x:number,y:number,z:number, vx:number,vy:number,vz:number, size=1) {
      if (active === capacity) return;
      const p = pool[active++];
      p.color.setHex(color);
      p.age = 0;
      p.duration = duration;
      p.size = size;
      // 速さ0で出したものは、その場で光って消える閃き
      p.float = !vx && !vy && !vz;
      p.pos.set(x,y,z);
      p.vel.set(vx,vy,vz);
    },
    update(dt:number) {
      const drag = Math.pow(firework ? .3 : .55,dt);
      for (let i=0; i<active;) {
        const p=pool[i];
        p.age+=dt;
        if (p.age>=p.duration) {
          pool[i]=pool[--active];
          pool[active]=p;
          continue;
        }
        const life=1-p.age/p.duration;
        if (!p.float) {
          p.vel.y-=(firework ? 2.4 : 8.5)*dt;
          p.vel.multiplyScalar(drag);
          p.pos.addScaledVector(p.vel,dt);
          if (bounce && p.vel.y<0 && p.pos.y<bounce.y && Math.hypot(p.pos.x,p.pos.z)<bounce.radius) {
            p.pos.y=bounce.y;
            p.vel.y*=-.42;
          }
        }
        const twinkle=firework && life<.5 ? .62+.38*Math.sin(p.age*34+i*2.4) : 1;
        const o=i*16;
        data[o]=p.vel.x; data[o+1]=p.vel.y; data[o+2]=p.vel.z;
        data[o+4]=radius*1.55*p.size*(p.float ? 1.25-.25*life : .35+.65*life);
        data[o+5]=Math.min(1,life*1.7)*twinkle;
        data[o+12]=p.pos.x; data[o+13]=p.pos.y; data[o+14]=p.pos.z;
        mesh.setColorAt(i,p.color);
        i++;
      }
      mesh.visible=active>0;
      mesh.count=active;
      if (active) {
        mesh.instanceMatrix.needsUpdate=true;
        mesh.instanceColor!.needsUpdate=true;
      }
    },
    dispose() {
      parent.remove(mesh);
      mesh.dispose();
      mesh.geometry.dispose();
      mesh.material.dispose();
    },
  };
}
