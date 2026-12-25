import { IMPACT_MS } from '../game/finisher';
import { guardians, guardianModelUrl } from '../game/guardians';
import { CATALOG_BY_KIND } from '../data/noteCatalog';
import * as THREE from 'three';
import { bossSkin } from './bossSkin';
import { furCoat } from './furCoat';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

interface ShadowClone {
  root: THREE.Group;
  mat: THREE.MeshBasicMaterial;
  parts: Record<string, THREE.Object3D>;
  side: -1 | 1;
}

// Drive the demo from the actual note onsets. Never cue a downstroke on a rest.
function strikesFor(model: string) {
  const blocks = guardians.find(g => g.model === model)?.chart.blocks ?? [];
  const times: number[] = [];
  for (const block of blocks) {
    if (!block.isTeacher || CATALOG_BY_KIND[block.kind].action === 'rest') continue;
    const count = block.kind === 'sixteenth_quad' ? 4 : block.kind === 'eighth_pair' ? 2 : 1;
    for (let i=0; i<count; i++) times.push(block.startBeat + i/count);
  }
  return times;
}

const ease = THREE.MathUtils.smoothstep;
function expression(head: THREE.Object3D, model: string) {
  const features = head.children.map(obj => ({obj, y:obj.position.y, z:obj.rotation.z, sy:obj.scale.y}));
  return (blink:number, focus:number, surprise:number, shout:number) => {
    for (const {obj,y,z,sy} of features) {
      const side = obj.name.endsWith('L') ? -1 : 1;
      if (obj.name.startsWith('Eye')) {
        obj.scale.y = sy * (1 - .9*blink) * (1 - .22*focus + .12*surprise);
      } else if (obj.name.startsWith('Brow')) {
        obj.position.y = y + .064*surprise - .032*focus;
        obj.rotation.z = z + side*(.15*focus - .22*surprise);
      } else if (obj.name === 'Mouth') {
        if (model === 'ryuga') obj.position.y = y - .14*shout;
        else obj.scale.y = sy * (1 + (model === 'takoking' ? .2 : .38)*shout - .13*focus);
      }
    }
  };
}

/** 登場シーンの演技が使う、ボスの体。 */
export interface Actor {
  root: THREE.Group;
  parts: Record<string, THREE.Object3D>;
  drum?: THREE.Group;
  environment?: THREE.Texture;
  loaded(): boolean;
  propsReady?(): boolean;
  express(blink: number, focus: number, surprise: number, shout: number): void;
}

/** 変身して大きくなっても、触手・尾・雷太鼓が画面端に収まる倍率 [縦長, 横長]。 */
const FIT: Record<string, [number, number]> = {
  dondon: [.90, .92], nobiru: [.97, 1], takoking: [.82, .86],
  goro: [.86, .86], ryuga: [.89, .94], tsukikage: [.82, .88], kaguraou: [.94, .98],
};

export function addGuardian(camera: THREE.PerspectiveCamera, model: string, surroundings: THREE.Texture, failed: () => void) {
  const onsets = strikesFor(model);
  let animateFace: ReturnType<typeof expression> | undefined;
  let clock = 0;
  let brace = 0;
  let closed = false;
  const root = new THREE.Group();
  camera.add(root);
  const fill = new THREE.DirectionalLight(0xfff3e3, 1.05);
  fill.position.set(-2, 3, 5);
  camera.add(fill);
  camera.add(fill.target);

  const parts: Record<string, THREE.Object3D> = {};
  const surfaces = new Map<THREE.MeshStandardMaterial | THREE.MeshLambertMaterial, THREE.Color>();
  const skins: ReturnType<typeof bossSkin>[] = [];
  let coat: ReturnType<typeof furCoat>;
  let tier = 0;
  let glowing = false;
  // 第二形態：体をほんのり赤く光らせ、目に光の玉を重ねる。
  // モデルは材質が1つ（目も体も同じ）なので、目だけを光らせるには別の玉を足す。
  let formBlend = 0;
  const eyeGlow = new THREE.MeshBasicMaterial({
    color: 0xffd23a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const shadows: ShadowClone[] = [];
  const orbRest = new THREE.Vector3();
  let face: THREE.Object3D | undefined;
  let left: THREE.Object3D | undefined;
  let right: THREE.Object3D | undefined;

  /** 画質の段階（game/quality.ts）に合わせる。読み込み前に変わったときは、読み込み後に効かせる。 */
  function detail(next: number) {
    tier = next;
    coat?.detail(tier);
    for (const skin of skins) skin.detail(tier);
  }

  const textures=new Set<THREE.Texture>();
  const collectMaps=(scene:THREE.Object3D)=>{
    scene.traverse(o=>{
      if(!(o instanceof THREE.Mesh)) return;
      for(const m of [o.material].flat()) for(const v of Object.values(m))
        if(v instanceof THREE.Texture && v!==surroundings) textures.add(v);
    });
  };
  function disposeMaps(){
    const bitmaps=new Set<ImageBitmap>();
    for(const tx of textures){ tx.dispose(); if(typeof ImageBitmap!=='undefined' && tx.image instanceof ImageBitmap) bitmaps.add(tx.image); }
    for(const bitmap of bitmaps) bitmap.close();
    textures.clear();
  }
  const drum=model==='kaguraou' ? new THREE.Group() : undefined;
  let drumDone=!drum;
  if(drum) {
    camera.add(drum);
    drum.visible=false;
    new GLTFLoader().load(guardianModelUrl('stage-kaguraou'),({scene})=>{
      collectMaps(scene);
      if(closed){
        scene.traverse(o=>{ if(o instanceof THREE.Mesh){o.geometry.dispose(); for(const m of [o.material].flat())m.dispose();} });
        disposeMaps();return;
      }
      drum.add(scene); drumDone=true;
    }, undefined, ()=>{ drumDone=true; /* The lion can still demonstrate every beat without the prop. */ });
  }
  new GLTFLoader().load(
    guardianModelUrl(model),
    ({ scene }) => {
      if(model==='kaguraou') collectMaps(scene);
      if (closed) {
        disposeMaps();
        scene.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.geometry.dispose();
            for (const m of [o.material].flat()) m.dispose();
          }
        });
        return;
      }
      root.add(scene);
      scene.traverse(obj => {
        if (obj instanceof THREE.Mesh) for (const mat of [obj.material].flat()) {
          if (!(mat instanceof THREE.MeshStandardMaterial) || surfaces.has(mat)) continue;
          // 共通の光沢に加え、タコキングだけ水膜の反射を有効にする
          if (model === 'takoking') mat.defines = { ...mat.defines, TAKOKING: 1 };
          surfaces.set(mat,mat.emissive.clone());
          // 更新前のモデルがブラウザに残っていることがある。質感の値がなければ、もとの塗りのまま出す
          if (obj.geometry.attributes._skin) skins.push(bossSkin(mat,surroundings));
        }
      });
      for (const obj of scene.children) parts[obj.name] = obj;
      if (parts.Orb) orbRest.copy(parts.Orb.position);
      face = parts.Face;
      if (face) animateFace = expression(face, model);
      left = parts.Left;
      right = parts.Right;

      if (model === 'tatamaru') {
        for (const side of [-1, 1] as const) {
          const ghost = scene.clone();
          const mat = new THREE.MeshBasicMaterial({
            vertexColors: true,
            transparent: true,
            opacity: 0,
            depthWrite: false,
          });
          const cloneParts: Record<string, THREE.Object3D> = {};
          for (const child of ghost.children) cloneParts[child.name] = child;
          ghost.traverse((o) => {
            if (o instanceof THREE.Mesh) o.material = mat;
          });
          ghost.position.set(0, 0.55, -0.42);
          ghost.scale.setScalar(0.45);
          ghost.visible = false;
          root.add(ghost);
          shadows.push({ root: ghost, mat, parts: cloneParts, side });
        }
      }
      // 毛並みも、分身には要らないので後から付ける
      coat = furCoat(scene);
      if (coat) surfaces.set(coat.material, coat.material.emissive.clone());
      detail(tier);
      // 目の光の玉は、タタ丸の分身（scene.clone）を作ったあとに付ける。先に付けると分身にも写る。
      for (const eye of face?.children.filter(o => o.name.startsWith('Eye')) ?? []) {
        if (!(eye instanceof THREE.Mesh)) continue;
        eye.geometry.computeBoundingSphere();
        const ball = eye.geometry.boundingSphere;
        if (!ball) continue;
        const glow = new THREE.Mesh(new THREE.SphereGeometry(ball.radius * (model === 'ryuga' || model === 'takoking' ? 1.4 : .92), 16, 12), eyeGlow);
        glow.position.copy(ball.center);
        if (model === 'takoking') glow.scale.set(.58,.39,.45);
        if (model === 'ryuga') {
          // 細長い目の中に光を収め、白い眉や角を隠さない
          glow.scale.set(.61,.42,.48);
          glow.position.z += .075;
        }
        glow.renderOrder = 2;
        eye.add(glow);
      }
    },
    undefined,
    () => {
      if (!closed) failed();
    }
  );

  // 状態遷移の瞬間ワープ（1フレーム段差）をなくす補間状態
  let castBlend = 0;
  let restBlend = 0;
  let wonBlend = 0;
  let shadowBlend = 0;
  let phase2Blend = 0;
  let phase3Blend = 0;
  let haloAngle = 0;

  const actor: Actor = {
    root, parts, drum, environment:surroundings,
    loaded: () => Boolean(face),
    propsReady: () => drumDone,
    express: (blink, focus, surprise, shout) => animateFace?.(blink, focus, surprise, shout),
  };

  return {
    close() {
      closed = true;
      for (const skin of skins) skin.dispose();
      coat?.dispose();
      disposeMaps();
      eyeGlow.dispose();
    },
    detail,
    actor,
    /** 跳ねる前の、足が着いている位置。 */
    foot(out: THREE.Vector3) {
      const tall = camera.aspect < 1.45;
      out.set(camera.aspect * (tall ? 0.89 : 0.976), tall ? 0.04 : -1.02, -4);
      return out;
    },
    size() {
      const a = camera.aspect;
      const size = a < 1.45 ? Math.min(0.33, a * 0.32) : Math.min(0.505, a * 0.217);
      const [tall, wide] = FIT[model] ?? [1, 1];
      return size * (a < 1.45 ? tall : wide);
    },
    pose(
      beat: number,
      cue: string | undefined,
      impact: number,
      won: boolean,
      split: boolean,
      dt = 1 / 60,
      charge = 0,
      fireAge = -1,
      power = 1,
      form = false
    ) {
      if (!face) return;
      const safeDt = Math.min(0.05, Math.max(0.001, dt));
      const smooth = 1 - Math.exp(-safeDt * 12);
      const fastSmooth = 1 - Math.exp(-safeDt * 18);

      const a = camera.aspect;
      const tall = a < 1.45;
      const k = this.size();

      // 滑らかなC1連続バウンス曲線（V字の折り返しカクつきを解消）
      const t = ((beat % 1) + 1) % 1;
      const hop = 0.5 - 0.5 * Math.cos(t * Math.PI * 2);
      const sway = Math.sin(beat * Math.PI);

      clock += safeDt;
      for (const skin of skins) skin.advance(safeDt);
      // Independent arm envelopes allow the opposite hand to prepare a sixteenth.
      let lHit = 0, rHit = 0, wind = 0;
      for (let i=0; i<onsets.length; i++) {
        const age = beat - onsets[i];
        if (age < -.28) break;
        if (age > .28) continue;
        const lift = ease(age,-.28,-.15) * (1-ease(age,-.15,0));
        const hit = ease(age,-.15,0) * (1-ease(age,.025,.28));
        wind = Math.max(wind,lift);
        if (i%2) rHit = hit - .32*lift;
        else lHit = hit - .32*lift;
      }
      const strikeRaw = Math.max(0,lHit,rHit);
      const collision = fireAge-IMPACT_MS/1000;
      const blast = ease(collision,0,.105)*(1-ease(collision,.14,.68));
      const landing = ease(collision,.45,.68)*(1-ease(collision,.68,.94));
      const dizzy = ease(collision,.13,.37)*(1-ease(collision,1.42,2.02));
      const bracing = fireAge >= 0 ? 1-ease(collision,0,.09) : charge;
      brace += (bracing-brace)*fastSmooth;

      // Time-based kick, brief compression and spring back. Leave the beat clock untouched.
      const age = (performance.now()-impact)/1000;
      const active = impact > 0 && age >= 0 && age < .31 && !charge && fireAge < 0;
      const recoil = active ? power*(ease(age,0,.056)*(1-ease(age,.068,.21))
        - .13*ease(age,.17,.23)*(1-ease(age,.23,.31))) : 0;
      const flash = active ? power*(1-ease(age,.012,.116)) : 0;
      formBlend += ((form ? 1 : 0) - formBlend) * (1 - Math.exp(-safeDt * 2.6));
      eyeGlow.opacity = formBlend * (.55 + .2 * Math.sin(clock * 9));
      if (flash || glowing || formBlend > .002) {
        const aura = formBlend * (.13 + .05 * Math.sin(clock * 6.2));
        for (const [mat,base] of surfaces) {
          mat.emissive.copy(base);
          mat.emissive.r += flash*1.18 + aura;
          mat.emissive.g += flash*.26 + aura*.12;
          mat.emissive.b += flash*.08;
        }
        glowing = flash > 0 || formBlend > .002;
      }

      const isCasting = cue === 'hold' && beat >= 0;
      const isResting = cue === 'rest';
      castBlend += ((isCasting ? 1 : 0) - castBlend) * smooth;
      restBlend += ((isResting ? 1 : 0) - restBlend) * smooth;
      wonBlend += ((won ? (fireAge < 0 ? 1 : ease(collision,.34,.75)) : 0) - wonBlend) * smooth;
      shadowBlend += ((split && !won ? 1 : 0) - shadowBlend) * fastSmooth;
      phase2Blend += ((beat >= 16 && beat < 32 ? 1 : 0) - phase2Blend) * smooth;
      phase3Blend += ((beat >= 32 ? 1 : 0) - phase3Blend) * smooth;

      // Independent time keeps the face alive after the audio clock stops.
      const blinkPhase = clock % 3.13;
      const blink = ease(blinkPhase,0,.065)*(1-ease(blinkPhase,.074,.165));
      const flinch = Math.min(1, Math.max(0,recoil)*1.3 + flash + blast);
      const focus = Math.max(wind,castBlend,brace);
      animateFace?.(
        Math.max(blink,flinch,dizzy*.65),
        focus,
        Math.max(flinch,restBlend,dizzy),
        Math.max(strikeRaw,flinch,castBlend,brace*.7)
      );
      root.scale.setScalar(k * (1 + .1 * formBlend));
      root.position.set(
        a * (tall ? 0.89 : 0.976) + recoil * k * 0.27,
        (tall ? 0.04 : -1.02) + k * (hop * 0.13 + Math.max(0, recoil) * 0.25),
        -4 - k*.43*recoil
      );
      root.rotation.y = -Math.atan(a * 0.256) - 0.26 + recoil * 0.08;
      root.rotation.z = THREE.MathUtils.lerp(-0.14 * recoil + sway * 0.025, 0.13, wonBlend);

      face.rotation.x = THREE.MathUtils.lerp(
        0.075 * Math.sin(beat * Math.PI * 2) + 0.15 * strikeRaw - 0.24 * recoil,
        0.28,
        wonBlend
      );
      face.rotation.z = 0.055 * sway + recoil * 0.08;
      face.rotation.y = 0.045 * Math.cos(beat * Math.PI) - recoil * 0.12;

      switch (model) {
        case 'nobiru': {
          // 体積保存スクワッシュ＆ストレッチで紙提灯らしく伸縮し、房（Tassel）が遅れて揺れる
          const stretch = THREE.MathUtils.lerp(.055*sway, .2*hop, castBlend) + .19*strikeRaw - .13*wind;
          const sy = Math.max(0.75, 1 + stretch);
          const sxz = 1 / Math.sqrt(sy);
          root.scale.set(k * sxz, k * sy, k * sxz);
          root.position.y -= k * stretch * 1.45;
          if (parts.Tassel) {
            parts.Tassel.rotation.z = Math.sin(beat * Math.PI - .55) * .34 + .26*(rHit-lHit) + dizzy*.4*Math.sin(clock*13);
            parts.Tassel.rotation.x = Math.cos(beat * Math.PI * 2 - 0.4) * 0.1;
          }
          if (left && right) {
            const flicker = Math.sin(beat * Math.PI * 4) * 0.08;
            left.scale.setScalar(1 + .28*lHit + .12*brace);
            right.scale.setScalar(1 + .28*rHit + .12*brace);
            left.position.y = 1.56 + .33*lHit + 0.22 * sway + castBlend * 0.12 * hop;
            right.position.y = 1.56 + .33*rHit - 0.22 * sway + castBlend * 0.12 * hop;
            left.rotation.z = 0.12 * sway + flicker;
            right.rotation.z = 0.12 * sway - flicker;
          }
          break;
        }
        case 'tatamaru': {
          if (parts.Tail) {
            parts.Tail.rotation.z = Math.sin(beat * Math.PI - 0.45) * 0.18;
            parts.Tail.rotation.x = hop * 0.1;
          }
          if (parts.Scarf) {
            parts.Scarf.rotation.z = 0.18 * hop + 0.08 * Math.sin(beat * Math.PI * 2);
            parts.Scarf.rotation.y = .14*sway - .45*strikeRaw + .38*wind;
          }
          root.rotation.y += .14*sway + .38*(lHit-rHit);
          root.position.x += k*.13*(lHit-rHit);
          if (left && right) {
            left.rotation.z = -0.22 * strikeRaw;
            right.rotation.z = 0.22 * strikeRaw;
            left.rotation.x = 0.32 * strikeRaw;
            right.rotation.x = 0.32 * strikeRaw;
          }
          // 分身の術：瞬間表示ではなく煙のように左右へスライド＆フェードし、本体と同じ呼吸で動く
          for (const cl of shadows) {
            cl.root.visible = shadowBlend > 0.015;
            if (cl.root.visible) {
              cl.mat.opacity = 0.4 * shadowBlend;
              cl.root.position.set(
                cl.side * 0.98 * shadowBlend,
                0.62 + 0.23 * shadowBlend + hop * 0.08,
                -0.42
              );
              cl.root.scale.setScalar(0.45 + 0.26 * shadowBlend);
              if (cl.parts.Face) {
                cl.parts.Face.rotation.copy(face.rotation);
                for (let i=0; i<cl.parts.Face.children.length; i++) { // 本体の顔には、毛並みがひとつ多く付いている
                  const src=face.children[i], dst=cl.parts.Face.children[i];
                  dst.scale.copy(src.scale);
                  dst.rotation.copy(src.rotation);
                  dst.position.copy(src.position);
                }
              }
              if (cl.parts.Scarf && parts.Scarf) cl.parts.Scarf.rotation.copy(parts.Scarf.rotation);
              if (cl.parts.Tail && parts.Tail) cl.parts.Tail.rotation.copy(parts.Tail.rotation);
            }
          }
          break;
        }
        case 'takoking': {
          root.rotation.y += .18;
          // 8本の触手が位相ずれで滑らかに3Dうねり運動＋休符時の大波ポーズもなめらか補間
          for (let i = 0; i < 4; i++) {
            const phase = beat * Math.PI * 1.5 + i * 0.72;
            const waveZ = (i === 3 ? .15 : .066) * Math.sin(phase) + (i === 3 ? -.18 : .05) * restBlend;
            const surge = (i === 3 ? .46 : .14) * (strikeRaw - .45*wind);
            const waveX = (i === 3 ? .1 : .054)*Math.cos(phase) + surge + .16*blast;
            const lTent = parts['Left' + i];
            const rTent = parts['Right' + i];
            if (lTent) {
              lTent.rotation.z = -waveZ - .09*lHit;
              lTent.rotation.x = waveX;
            }
            if (rTent) {
              rTent.rotation.z = waveZ + .09*rHit;
              rTent.rotation.x = waveX;
            }
          }
          break;
        }
        case 'kaguraou': {
          // 幅広の肩を動かし過ぎず、撥の打ち分けを左右の手から見せる。
          root.rotation.y += .19 + .055*(rHit-lHit);
          root.rotation.z -= .013*sway;
          face.rotation.x += .09*wind-.065*castBlend;
          face.rotation.y += .065*(rHit-lHit);
          if(left && right){
            const lift=.18*brace+.07*castBlend;
            left.rotation.set(.64*lHit-.12*wind-lift,-.08*lHit,-.22*lHit+.05*sway+lift);
            right.rotation.set(.65*rHit-.11*wind-lift,.08*rHit,.24*rHit+.045*sway-lift);
          }
          if(drum){
            drum.visible=true;
            drum.rotation.set(0, .45,0);
            drum.scale.setScalar(k*.82);
            // Authored drum origin is already 1.65 units right. Leave it just left/behind the guardian.
            drum.position.set(a*(tall?.89:.976)-k*2.18,(tall?.04:-1.02),-4-k*.82);
          }
          break;
        }
        case 'tsukikage':
          for(let i=0;i<9;i++){
            const tail=parts['Tail'+i];
            tail.rotation.z=(i-4)*.12*(1-formBlend)+(.06+.09*formBlend)*Math.sin(beat*Math.PI+i*.65);
            tail.scale.setScalar(.72+.1*formBlend+.04*strikeRaw);
          }
          face.rotation.z+=.07*sway;
          // バチの先を正面に振り下ろす
          if(left && right){
            left.rotation.set(.95*lHit-.4*brace,0,.42*lHit-.15*hop);
            right.rotation.set(.95*rHit-.4*brace,0,-.42*rHit+.15*hop);
          }
          break;
        case 'goro': {
          // 背中の雷太鼓リング（Halo）が滑らかに回転し、長押し雷召喚中は高速回転
          haloAngle += safeDt * (.45 + castBlend*3.2 + strikeRaw*4 + brace*7 + blast*12);
          if (parts.Halo) {
            parts.Halo.rotation.z = Math.sin(beat * Math.PI) * 0.16 + haloAngle * 0.35;
          }
          if (left && right) {
            const lStrike = lHit;
            const rStrike = rHit;
            const castRaise = castBlend*(.35 + .62*hop) + .8*brace;
            left.rotation.z = -lStrike * 0.55 + castRaise * 0.55 + 0.08 * sway;
            right.rotation.z = rStrike * 0.55 - castRaise * 0.55 + 0.08 * sway;
            left.rotation.x = lStrike * 0.62 - castRaise * 0.38;
            right.rotation.x = rStrike * 0.62 - castRaise * 0.38;
          }
          break;
        }
        case 'ryuga': {
          // 宝珠の脈動・しっぽのうねり・第2/第3形態へのスケール変化をすべて滑らかに補間
          if (parts.Orb) {
            const orbScale = .96 + .08*hop + .095*castBlend + .15*strikeRaw + .095*brace;
            parts.Orb.scale.setScalar(orbScale);
            parts.Orb.position.z = orbRest.z + .13*strikeRaw;
            parts.Orb.position.y = orbRest.y + Math.sin(beat * Math.PI * 2) * .045;
          }
          if (parts.Tail) {
            parts.Tail.rotation.z = Math.sin(beat * Math.PI - 0.5) * 0.22;
            parts.Tail.rotation.x = Math.cos(beat * Math.PI - 0.3) * 0.1;
          }
          // とぐろは正面に向け、顔だけを左へ振って横顔と宝珠を見せる
          root.rotation.y += .26 + .08*sway + .1*(lHit-rHit);
          face.rotation.y -= .86;
          face.rotation.x += phase2Blend * 0.15 * hop;
          const phaseScale = THREE.MathUtils.lerp(0.96, 1.05, phase3Blend);
          root.scale.multiplyScalar(phaseScale);
          if (left && right) {
            left.rotation.y = -.16*lHit;
            right.rotation.y = .16*rHit;
            left.rotation.x = -0.1 * hop - 0.2 * castBlend;
            right.rotation.x = -0.1 * hop - 0.2 * castBlend;
          }
          break;
        }
        default: {
          // ドンドン鬼：外側へ逆回転していた腕を修正し、自分の腹太鼓（中央・前方）へ向かって左右交互に力強く振り下ろす！
          if (left && right) {
            left.rotation.z = 0.1 * hop + .28*brace - lHit * 1.08;
            left.rotation.x = -0.08 * hop + lHit * 0.68;
            right.rotation.z = -0.1 * hop - .28*brace + rHit * 1.08;
            right.rotation.x = -0.08 * hop + rHit * 0.68;
          }
          if (parts.Body) {
            parts.Body.rotation.x = strikeRaw * 0.08 - recoil * 0.08;
          }
          break;
        }
      }

      // Feet stay planted through the windup; the impulse launches the whole rig.
      const breath = Math.sin(clock*3.3);
      const squash = .065*brace + .085*landing + .042*wind - .035*blast;
      root.scale.y *= 1 - squash;
      root.scale.x *= 1 + .47*squash;
      root.position.z += k*(.16*strikeRaw - .1*wind - .8*blast);
      root.position.y += k*(.38*blast + .025*breath);
      root.rotation.x = .045*strikeRaw - .04*wind + .08*brace - .23*blast - .19*recoil;
      root.rotation.z += .022*brace*Math.sin(clock*26) + .11*blast;
      face.rotation.x += .07*brace - .24*blast + .08*breath*dizzy;
      face.rotation.z += .15*dizzy*Math.sin(clock*9);
      face.rotation.y += .12*dizzy*Math.cos(clock*9);
    },
  };
}
