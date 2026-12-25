import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { cameraAt, entrances } from '../game/entrance';
import { makeFx, type Fx } from './entranceFx';
import { acts, skies } from './entranceActs';
import type { Actor } from './guardianModel';

export interface Stage {
  actor:Actor; fx:Fx; scene:THREE.Scene;
  /** 部品。読み込めなかったときは空の入れ物を返すので、演技側は気にしなくてよい。 */
  prop(name:string):THREE.Object3D;
  many(name:string,n:number):{set(i:number,x:number,y:number,z:number,size?:number|[number,number,number],rx?:number,ry?:number,rz?:number):void;tint(i:number,c:THREE.Color):void};
  /** 演技側で作った形や材質の後始末を任せる */
  own(...things:{dispose():void}[]):void;
  copy():THREE.Object3D;
  head():THREE.Object3D;
  aim:THREE.Vector3;
  light:{level:number;key:number;rim:number;glow:number;glowColor:THREE.Color;glowAt:THREE.Vector3;sky:number};
}

const smooth=THREE.MathUtils.smoothstep;

/** 送った描画が終わるまで待つ。待たずに始めると、最初の1秒が止まって見える。 */
function settle(renderer:THREE.WebGLRenderer) {
  const gl=renderer.getContext();
  gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
}

export function makeEntrance(model:string,actor:Actor,onReady:()=>void) {
  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(40,1,.1,120);
  const sky=skies[model], plan=entrances[model];
  const fx=makeFx(scene);
  const trash:{dispose():void}[]=[];
  const meshes:Record<string,THREE.Mesh>={};
  const paint=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.82,metalness:0,side:THREE.DoubleSide});
  const glow=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,fog:false});
  trash.push(paint,glow);

  // 空：上下の色と月を1枚に描く
  const c=document.createElement('canvas');
  c.width=256; c.height=256;
  const g=c.getContext('2d')!, fade=g.createLinearGradient(0,0,0,256);
  sky.colors.forEach((v,i)=>fade.addColorStop(i/(sky.colors.length-1),v));
  g.fillStyle=fade; g.fillRect(0,0,256,256);
  g.fillStyle='#fff';
  if(sky.stars) for(let i=0;i<70;i++) {
    g.globalAlpha=.2+.6*((i*37%17)/17);
    g.fillRect(i*97%256,(i*i*13+i*41)%150,1,1);
  }
  const back=new THREE.CanvasTexture(c);
  back.colorSpace=THREE.SRGBColorSpace;
  scene.background=back;
  scene.fog=new THREE.Fog(sky.fog,sky.near,sky.far);
  trash.push(back);

  const hemi=new THREE.HemisphereLight(0xfff4ea,sky.ground,1), key=new THREE.DirectionalLight(0xfffaf0,1);
  key.position.set(-4,7,8);
  const rim=new THREE.DirectionalLight(sky.rim,1);
  rim.position.set(5,5,-7);
  const point=new THREE.PointLight(0xffffff,0,26,1.4);
  scene.add(hemi,key,rim,point);

  let closed=false, stageDone=false, entered=false, announced=false;
  let compiling=false,compiled=false,firstFrame=false;
  let act:((t:number)=>void)|undefined;
  let home:THREE.Object3D|null=null;
  const rest:{o:THREE.Object3D;p:THREE.Vector3;r:THREE.Euler;s:THREE.Vector3;v:boolean}[]=[];
  const aspectFix={value:1};

  if(model==='kaguraou'){
    scene.environment=actor.environment ?? null;
    scene.environmentIntensity=.71;
  }else new GLTFLoader().load(new URL('stage-'+model+'.glb',document.baseURI).href,({scene:loaded})=>{
    loaded.traverse(o=>{
      if(!(o instanceof THREE.Mesh)) return;
      for(const m of [o.material].flat()) m.dispose();
      if(closed) { o.geometry.dispose(); return; }
      if(!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
      o.material=o.name.startsWith('Glow') ? glow : paint;
      meshes[o.name]=o;
      trash.push(o.geometry);
    });
    stageDone=true;
  },undefined,()=>{ stageDone=true; });
  // 回線が遅いときは、舞台なしで始める
  const patience=window.setTimeout(()=>{ stageDone=true; },2600);

  const pose=new THREE.Object3D();
  const stage:Stage={
    actor, fx, scene, aim:new THREE.Vector3(),
    light:{level:1,key:1,rim:1,glow:0,glowColor:new THREE.Color(),glowAt:new THREE.Vector3(),sky:1},
    prop(name) {
      const o=meshes[name] ? new THREE.Mesh(meshes[name].geometry,meshes[name].material) : new THREE.Object3D();
      scene.add(o);
      return o;
    },
    many(name,n) {
      const src=meshes[name];
      if(!src) return {set(){},tint(){}};
      const m=new THREE.InstancedMesh(src.geometry,src.material,n);
      m.frustumCulled=false;
      scene.add(m);
      trash.push(m);
      const zero=new THREE.Matrix4().makeScale(0,0,0);
      for(let i=0;i<n;i++) m.setMatrixAt(i,zero);
      return {
        set(i,x,y,z,size=1,rx=0,ry=0,rz=0) {
          pose.position.set(x,y,z);
          pose.rotation.set(rx,ry,rz,'YXZ');
          if(typeof size==='number') pose.scale.setScalar(Math.max(size,1e-4)); else pose.scale.set(...size);
          pose.updateMatrix();
          m.setMatrixAt(i,pose.matrix);
          m.instanceMatrix.needsUpdate=true;
        },
        tint(i,color) { m.setColorAt(i,color); m.instanceColor!.needsUpdate=true; },
      };
    },
    own(...things) { trash.push(...things); },
    copy() {
      const o=actor.root.clone();
      // 分身は一瞬なので、何層も重ねる毛並みは描かない
      o.traverse(n=>{ if(n instanceof THREE.InstancedMesh) n.visible=false; });
      o.position.set(0,0,0); o.rotation.set(0,0,0); o.scale.setScalar(1);
      scene.add(o);
      return o;
    },
    head() {
      const o=actor.parts.Face?.clone() ?? new THREE.Object3D();
      scene.add(o);
      return o;
    },
  };

  function reset() {
    for(const {o,p,r,s,v} of rest) { o.visible=v; o.position.copy(p); o.rotation.copy(r); o.scale.copy(s); }
    actor.root.position.set(0,0,0); actor.root.rotation.set(0,0,0); actor.root.scale.setScalar(1);
    actor.root.visible=true;
  }

  function enter() {
    entered=true;
    home=actor.root.parent;
    // 関節の元の姿を覚えておき、毎コマそこから動かす（演奏に戻るときも元に戻す）
    actor.root.traverse(o=>{ if(o!==actor.root) rest.push({o,p:o.position.clone(),r:o.rotation.clone(),s:o.scale.clone(),v:o.visible}); });
    scene.add(actor.root);
    if(actor.drum){scene.add(actor.drum); actor.drum.visible=actor.drum.children.length>0; actor.drum.position.set(0,0,0); actor.drum.rotation.set(0,0,0); actor.drum.scale.setScalar(1);}
    reset();
    act=acts[model](stage);
  }

  const look=new THREE.Vector3(), UP=new THREE.Vector3(0,1,0);
  return {
    /** 部品がそろったら、止まった1コマ目を描いてから onReady を呼ぶ（始まりのカクつき防止）。 */
    update(t:number,aspect:number,still:boolean,renderer:THREE.WebGLRenderer) {
      if(closed || !actor.loaded()) return;
      if(!entered) { if(!stageDone && !(model==='kaguraou' && actor.propsReady?.())) return; enter(); }
      reset();
      const L=stage.light;
      L.level=1; L.key=1; L.rim=1; L.glow=0; L.sky=1;
      fx.begin();
      act!(t);
      // 技が決まった瞬間に、ボスの後ろへ光の筋
      const age=t-plan.hit;
      if(age>0) fx.sprite(0,2,-2.4,7.5,sky.flare,.5*Math.exp(-age*.9)+.1,{kind:3,rot:still?0:t*.12});
      fx.commit();

      // 閃光は0.1秒で立ち上げ、ゆっくり戻す
      let flash=0;
      if(!still) for(const f of plan.flashes) flash=Math.max(flash,smooth(t,f-.03,f+.07)*Math.exp(-Math.max(0,t-f-.07)*4.2));
      hemi.intensity=(1.05+flash*.7)*L.level;
      key.intensity=1.55*L.level*L.key;
      rim.intensity=(1.5+flash*1.6)*L.rim;
      point.intensity=L.glow;
      point.color.copy(L.glowColor);
      point.position.copy(L.glowAt);
      scene.backgroundIntensity=L.sky*(1+flash*.45);

      const shot=cameraAt(model,t);
      camera.position.set(...shot.p);
      look.set(...shot.l).lerp(stage.aim,shot.follow);
      if(!still) for(const {at,amp} of plan.shakes) {
        const d=t-at;
        if(d<0) continue;
        const a=amp*Math.exp(-d*6.5);
        camera.position.x+=a*Math.sin(d*71); camera.position.y+=a*Math.sin(d*83+1);
        look.x+=a*.5*Math.sin(d*67+2); look.y+=a*.6*Math.cos(d*77);
      }
      camera.up.copy(UP);
      camera.lookAt(look);
      // 縦画面では横幅に合わせて画角を広げ、ボスを上、名前を下に置く
      aspectFix.value=Math.min(1.75,Math.max(1,1.18/aspect));
      camera.fov=2*THREE.MathUtils.RAD2DEG*Math.atan(Math.tan(shot.f*THREE.MathUtils.DEG2RAD/2)*aspectFix.value);
      camera.aspect=aspect;
      camera.updateProjectionMatrix();
      const tall=1-smooth(aspect,.95,1.15);
      camera.projectionMatrix.elements[8]=-shot.s*(1-tall);
      camera.projectionMatrix.elements[9]=-shot.s*.62*tall;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      if(!announced) {
        if(model==='kaguraou'){
          // Keep the loading UI alive until both shader compilation and the
          // actual texture upload are finished. Do not run down the intro clock.
          if(!compiling){
            compiling=true;
            renderer.compileAsync(scene,camera).then(()=>{if(!closed)compiled=true;},()=>{if(!closed)compiled=true;});
            return;
          }
          if(!compiled)return;
          if(!firstFrame){
            renderer.render(scene,camera);settle(renderer);firstFrame=true;
            return; // no duplicate draw and signal readiness on the next frame
          }
          announced=true;onReady();
        }else{
          announced=true; renderer.compile(scene,camera); renderer.render(scene,camera); settle(renderer); onReady();
        }
      }
    },
    render(renderer:THREE.WebGLRenderer) {
      if(model==='kaguraou' && !announced){
        if(!firstFrame)renderer.clear();
        return;
      }
      if(entered) renderer.render(scene,camera); else renderer.clear();
    },
    leave() {
      if(!entered || !home) return;
      reset();
      home.add(actor.root);
      if(actor.drum){home.add(actor.drum);actor.drum.visible=false;}
      home=null;
    },
    dispose() {
      closed=true;
      clearTimeout(patience);
      fx.dispose();
      for(const x of trash) x.dispose();
    },
  };
}
