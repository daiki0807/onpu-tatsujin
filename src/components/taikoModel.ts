import * as THREE from 'three';
import { withShadow } from './stageLight';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface TaikoStyle {
  color?: number;
  shape?: number;
}

interface TaikoPalette {
  woodStops: [string, string, string, string, string];
  grainDark: string;
  grainLight: string;
  roughness: number;
  metalness: number;
  hideStops: [string, string, string, string, string];
  tomoe: string;
  rings: string;
  metalColor: number;
  ropeColor: number;
  hoopColor: number;
}

const PALETTES: TaikoPalette[] = [
  // 0: けやき（王道の欅木目＋本革）
  {
    woodStops: ['#361115', '#ab3917', '#d85b24', '#ae3616', '#350e11'],
    grainDark: '#490d1044',
    grainLight: '#ffbd624a',
    roughness: 0.34,
    metalness: 0.04,
    hideStops: ['#ffedcd', '#fff1ce', '#ffe6b9', '#f8d49d', '#c1844c'],
    tomoe: '#a34320a0',
    rings: '#97432199',
    metalColor: 0xfbbf24,
    ropeColor: 0xdc2626,
    hoopColor: 0x1e1b2e,
  },
  // 1: うるし赤（艶やかな朱漆＋白革＋金朱巴）
  {
    woodStops: ['#3d070a', '#991b1b', '#dc2626', '#991b1b', '#350608'],
    grainDark: '#450a0a38',
    grainLight: '#fca5a535',
    roughness: 0.16,
    metalness: 0.1,
    hideStops: ['#fff7ed', '#fff4e0', '#fde8c8', '#f5cfa0', '#b87643'],
    tomoe: '#b91c1cb5',
    rings: '#d97706aa',
    metalColor: 0xfde047,
    ropeColor: 0xf59e0b,
    hoopColor: 0x2a0a0d,
  },
  // 2: あい染め（深藍の木目＋白雪革＋藍金巴）
  {
    woodStops: ['#0b1636', '#1e3a8a', '#2563eb', '#1d4ed8', '#0a1430'],
    grainDark: '#09102b4a',
    grainLight: '#93c5fd38',
    roughness: 0.3,
    metalness: 0.08,
    hideStops: ['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1', '#94a3b8'],
    tomoe: '#1e3a8ab5',
    rings: '#1d4ed899',
    metalColor: 0xfde68a,
    ropeColor: 0xe11d48,
    hoopColor: 0x0f172a,
  },
  // 3: くろ漆（鏡面黒漆＋金縁革＋金巴）
  {
    woodStops: ['#09070f', '#1c1829', '#2e2742', '#191524', '#08060d'],
    grainDark: '#00000055',
    grainLight: '#fde68a28',
    roughness: 0.12,
    metalness: 0.18,
    hideStops: ['#fffbeb', '#fef3c7', '#fde68a', '#e6c278', '#a17332'],
    tomoe: '#b45309cc',
    rings: '#d97706cc',
    metalColor: 0xfacc15,
    ropeColor: 0xdc2626,
    hoopColor: 0x120f1c,
  },
  // 4: おうごん（金箔・真鍮仕上げ＋光沢革）
  {
    woodStops: ['#6b4208', '#ca8a04', '#facc15', '#d97706', '#5e3807'],
    grainDark: '#78350f36',
    grainLight: '#fef9c35c',
    roughness: 0.22,
    metalness: 0.78,
    hideStops: ['#fffdf4', '#fff8db', '#feefc3', '#f5d284', '#b88228'],
    tomoe: '#c2410cb8',
    rings: '#b45309b0',
    metalColor: 0xfff3b0,
    ropeColor: 0xdc2626,
    hoopColor: 0x451a03,
  },
];

// Reuse canvas pixels across screen changes. Each renderer owns its GPU texture.
const surfaces = new Map<string, HTMLCanvasElement>();
function surface(wood: boolean, colorIdx: number) {
  const idx = PALETTES[colorIdx] ? colorIdx : 0;
  const key = `${wood ? 'w' : 'h'}-${idx}`;
  let canvas = surfaces.get(key);
  if (!canvas) {
    canvas = paintSurface(wood, PALETTES[idx]);
    surfaces.set(key, canvas);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = !wood;
  return tex;
}

function paintSurface(wood: boolean, palette: TaikoPalette) {
  const c = document.createElement('canvas');
  c.width = wood ? 1024 : 512;
  c.height = wood ? 192 : 512;
  const ctx = c.getContext('2d')!;
  const g = wood
    ? ctx.createLinearGradient(0, 0, 0, c.height)
    : ctx.createRadialGradient(256, 256, 8, 256, 256, 256);
  const stops = wood ? palette.woodStops : palette.hideStops;
  stops.forEach((color, i) => g.addColorStop(i / 4, color));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, c.width, c.height);
  if (wood) {
    for (let i = 0; i < 150; i++) {
      const y = (i * c.height) / 150;
      ctx.beginPath();
      for (let x = 0; x <= 1024; x += 4) {
        const t = (x * Math.PI) / 512;
        ctx.lineTo(x, y + 3 * Math.sin(5 * t + y * 0.08) + 2 * Math.sin(11 * t + y * 0.05) + 0.7 * Math.sin(23 * t + y));
      }
      ctx.strokeStyle = i % 3 ? palette.grainDark : palette.grainLight;
      ctx.lineWidth = 0.6 + Math.sin(i) ** 2;
      ctx.stroke();
    }
  } else {
    // Three interlocking comma shapes printed into the hide.
    ctx.save();
    ctx.translate(256, 256);
    ctx.fillStyle = palette.tomoe;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(0, -61, 43, Math.PI, Math.PI * 1.5);
      ctx.bezierCurveTo(74, -104, 125, -30, 91, 47);
      ctx.bezierCurveTo(94, -3, 66, -31, 39, -43);
      ctx.arc(0, -61, 43, 0.43, Math.PI);
      ctx.fill();
      ctx.rotate((2 * Math.PI) / 3);
    }
    for (const r of [120, 211, 220]) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, 2 * Math.PI);
      ctx.lineWidth = r === 211 ? 6 : 3;
      ctx.strokeStyle = palette.rings;
      ctx.stroke();
    }
    ctx.restore();
    const pixels = ctx.getImageData(0, 0, 512, 512);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const noise = (Math.random() - 0.5) * 24;
      for (let j = 0; j < 3; j++) pixels.data[i + j] += noise;
    }
    ctx.putImageData(pixels, 0, 0);
  }
  return c;
}

const HITS = 3;
// 革の面だけ（上向き）を、打った点から波うたせる。法線も同じ式から作るので、光の反射も揺れる。
const skinWave = `
  uniform vec4 hits[${HITS}]; varying vec2 skinAt;
  float skinHeight(vec2 p){
    float h=0., edge=max(0.,1.-dot(p,p)/2.03);
    for(int i=0;i<${HITS};i++){
      float t=hits[i].z; if(t>.8) continue;
      float d=distance(p,hits[i].xy);
      float dent=-exp(-d*d*7.)*cos(t*48.)*exp(-t*9.);
      float wave=.42*sin(d*17.-t*62.)*exp(-d*1.5-t*6.5)*smoothstep(0.,.03,t);
      h+=(dent+wave)*hits[i].w;
    }
    return h*edge*.062;
  }`;

function skinMaterial(map: THREE.Texture) {
  const uniforms = {
    hits: { value: Array.from({ length: HITS }, () => new THREE.Vector4(0, 0, 9, 0)) },
    glows: { value: Array.from({ length: HITS }, () => new THREE.Color()) },
  };
  const mat = new THREE.MeshStandardMaterial({
    map,
    roughness: 0.5,
    emissive: 0xf59e0b,
    emissiveIntensity: 0,
  });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + skinWave)
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        skinAt=position.xz;
        bool onSkin=normal.y>.5;
        float lift=onSkin ? skinHeight(skinAt) : 0.;
        if(onSkin) objectNormal=normalize(vec3(lift-skinHeight(skinAt+vec2(.02,0.)),.02,lift-skinHeight(skinAt+vec2(0.,.02))));`
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.y+=lift;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec4 hits[${HITS}]; uniform vec3 glows[${HITS}]; varying vec2 skinAt;`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        for(int i=0;i<${HITS};i++){
          vec2 from=skinAt-hits[i].xy;
          totalEmissiveRadiance+=glows[i]*hits[i].w*exp(-dot(from,from)*(2.2+hits[i].z*5.)-hits[i].z*8.5)*diffuseColor.rgb;
        }`
      );
  };
  return { mat, uniforms };
}

function release(root: THREE.Object3D) {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
      obj.geometry.dispose();
      for (const m of [obj.material].flat()) m.dispose();
    }
  });
}

function addStudRing(
  parent: THREE.Group,
  radius: number,
  y: number,
  count: number,
  mat: THREE.Material
) {
  const geo = new THREE.SphereGeometry(0.042, 10, 8);
  const inst = new THREE.InstancedMesh(geo, mat, count);
  const m = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    m.makeTranslation(Math.cos(a) * radius, y, Math.sin(a) * radius);
    inst.setMatrixAt(i, m);
  }
  inst.instanceMatrix.needsUpdate = true;
  parent.add(inst);
}

/** 4種類の太鼓の胴体・装飾（すべて打面 y=0.76 を共通基準に保つ） */
function buildCustomBody(
  shapeIdx: number,
  grain: THREE.CanvasTexture,
  palette: TaikoPalette
): THREE.Group {
  const body = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({
    map: grain,
    bumpMap: grain,
    bumpScale: 0.007,
    roughness: palette.roughness,
    metalness: palette.metalness,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: palette.metalColor,
    roughness: 0.24,
    metalness: 0.9,
  });
  const ropeMat = new THREE.MeshStandardMaterial({
    color: palette.ropeColor,
    roughness: 0.62,
    metalness: 0.05,
  });
  const hoopMat = new THREE.MeshStandardMaterial({
    color: palette.hoopColor,
    roughness: 0.2,
    metalness: 0.25,
  });

  if (shapeIdx === 1) {
    // 1: おお太鼓（大きくふっくらした胴＋二連鋲＋重厚な真鍮環＋紅白金の大縄）
    const pts = Array.from({ length: 19 }, (_, i) => {
      const u = i / 18;
      const r = 1.43 + 0.36 * Math.sin(u * Math.PI);
      return new THREE.Vector2(r, -0.82 + u * 1.55);
    });
    const shell = new THREE.Mesh(new THREE.LatheGeometry(pts, 52), woodMat);
    body.add(shell);

    addStudRing(body, 1.46, 0.63, 28, metalMat);
    addStudRing(body, 1.53, 0.51, 28, metalMat);
    addStudRing(body, 1.46, -0.71, 28, metalMat);

    // 胴中央の装飾大縄＋金帯
    const waistRope = new THREE.Mesh(new THREE.TorusGeometry(1.79, 0.068, 12, 56), ropeMat);
    waistRope.rotation.x = Math.PI / 2;
    waistRope.position.y = -0.04;
    body.add(waistRope);

    for (const dy of [-0.11, 0.03]) {
      const goldBand = new THREE.Mesh(new THREE.TorusGeometry(1.78, 0.022, 8, 56), metalMat);
      goldBand.rotation.x = Math.PI / 2;
      goldBand.position.y = dy;
      body.add(goldBand);
    }

    // 左右の大型真鍮環（かん）
    for (const sx of [-1, 1]) {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.06, 16), metalMat);
      plate.rotation.z = Math.PI / 2;
      plate.position.set(sx * 1.78, -0.04, 0);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.035, 10, 24), metalMat);
      ring.rotation.y = Math.PI / 2;
      ring.position.set(sx * 1.84, -0.18, 0);
      body.add(plate, ring);
    }
    return body;
  }

  if (shapeIdx === 2) {
    // 2: しめ太鼓（薄型で引き締まった胴＋黒漆フープ＋ジグザグの紅調べ緒）
    const topY = 0.72;
    const botY = -0.14;
    const midY = (topY + botY) * 0.5;
    const pts = Array.from({ length: 13 }, (_, i) => {
      const u = i / 12;
      const r = 1.24 + 0.1 * Math.sin(u * Math.PI);
      return new THREE.Vector2(r, botY + u * (topY - botY));
    });
    const shell = new THREE.Mesh(new THREE.LatheGeometry(pts, 48), woodMat);
    body.add(shell);

    // 上下の締め枠（黒漆フープ＋金縁）
    for (const hy of [topY - 0.02, botY + 0.02]) {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(1.43, 0.068, 12, 52), hoopMat);
      hoop.rotation.x = Math.PI / 2;
      hoop.position.y = hy;
      const trim = new THREE.Mesh(new THREE.TorusGeometry(1.47, 0.018, 8, 52), metalMat);
      trim.rotation.x = Math.PI / 2;
      trim.position.y = hy;
      body.add(hoop, trim);
    }

    // ジグザグの調べ緒（ロープ）18本
    const segments = 18;
    const ropeR = 1.41;
    const cordGeo = new THREE.CylinderGeometry(0.032, 0.032, 1, 8);
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * Math.PI * 2;
      const a1 = ((i + 0.5) / segments) * Math.PI * 2;
      const a2 = ((i + 1) / segments) * Math.PI * 2;
      const pairs: [number, number, number, number][] = [
        [a0, topY - 0.02, a1, botY + 0.02],
        [a1, botY + 0.02, a2, topY - 0.02],
      ];
      for (const [sa, sy, ea, ey] of pairs) {
        const p0 = new THREE.Vector3(Math.cos(sa) * ropeR, sy, Math.sin(sa) * ropeR);
        const p1 = new THREE.Vector3(Math.cos(ea) * ropeR, ey, Math.sin(ea) * ropeR);
        const dir = p1.clone().sub(p0);
        const len = dir.length();
        const cord = new THREE.Mesh(cordGeo, ropeMat);
        cord.position.copy(p0).addScaledVector(dir, 0.5);
        cord.scale.set(1, len, 1);
        cord.quaternion.setFromUnitVectors(up, dir.normalize());
        body.add(cord);
      }
    }

    // 中央の胴締めロープ
    const centerRope = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.044, 10, 52), ropeMat);
    centerRope.rotation.x = Math.PI / 2;
    centerRope.position.y = midY;
    body.add(centerRope);
    return body;
  }

  if (shapeIdx === 3) {
    // 3: つづみ（くびれた砂時計型の鼓胴＋金帯＋紅絹の調べ緒）
    const topY = 0.72;
    const botY = -0.72;
    const pts = Array.from({ length: 21 }, (_, i) => {
      const u = i / 20;
      const s = Math.sin(u * Math.PI); // 0 at ends, 1 at waist
      const r = 1.38 - 0.72 * Math.pow(s, 0.85);
      return new THREE.Vector2(r, botY + u * (topY - botY));
    });
    const shell = new THREE.Mesh(new THREE.LatheGeometry(pts, 48), woodMat);
    body.add(shell);

    // 上下フープ＆くびれ部分の金装飾リング
    for (const hy of [topY - 0.02, botY + 0.02]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.055, 10, 48), hoopMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = hy;
      const goldRim = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.018, 8, 48), metalMat);
      goldRim.rotation.x = Math.PI / 2;
      goldRim.position.y = hy;
      body.add(rim, goldRim);
    }

    for (const wy of [-0.14, 0.14]) {
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.73, 0.03, 10, 36), metalMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = wy;
      body.add(collar);
    }

    // くびれに巻く紅の飾り帯＋12本の縦調べ緒
    const waistTie = new THREE.Mesh(new THREE.TorusGeometry(0.69, 0.068, 12, 36), ropeMat);
    waistTie.rotation.x = Math.PI / 2;
    body.add(waistTie);

    const cordCount = 12;
    const cordGeo = new THREE.CylinderGeometry(0.026, 0.026, 1, 8);
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < cordCount; i++) {
      const a = (i / cordCount) * Math.PI * 2;
      const pTop = new THREE.Vector3(Math.cos(a) * 1.4, topY - 0.03, Math.sin(a) * 1.4);
      const pMid = new THREE.Vector3(Math.cos(a) * 0.72, 0, Math.sin(a) * 0.72);
      const pBot = new THREE.Vector3(Math.cos(a) * 1.4, botY + 0.03, Math.sin(a) * 1.4);
      for (const [p0, p1] of [
        [pTop, pMid],
        [pMid, pBot],
      ] as [THREE.Vector3, THREE.Vector3][]) {
        const dir = p1.clone().sub(p0);
        const cord = new THREE.Mesh(cordGeo, ropeMat);
        cord.position.copy(p0).addScaledVector(dir, 0.5);
        cord.scale.set(1, dir.length(), 1);
        cord.quaternion.setFromUnitVectors(up, dir.normalize());
        body.add(cord);
      }
    }
    return body;
  }

  // 0: みや太鼓（GLB読み込み前のフォールバック胴）
  const shell = new THREE.Mesh(
    new THREE.LatheGeometry(
      Array.from({ length: 17 }, (_, i) => new THREE.Vector2(1.42 + 0.226 * Math.sin((i * Math.PI) / 16), 1.45 * (i / 16 - 0.5))),
      48
    ),
    woodMat
  );
  body.add(shell);
  return body;
}

// A playable shell remains in place when offline or while the GLB loads.
export function mountTaiko(parent: THREE.Group, size = 1, style?: TaikoStyle) {
  const colorIdx = style?.color && PALETTES[style.color] ? style.color : 0;
  const shapeIdx = style?.shape && style.shape >= 0 && style.shape <= 3 ? style.shape : 0;
  const palette = PALETTES[colorIdx];

  const root = new THREE.Group();
  root.scale.setScalar(size);
  parent.add(root);

  const grain = surface(true, colorIdx);
  const leather = surface(false, colorIdx);
  const { mat: skinMat, uniforms } = skinMaterial(leather);
  const head = new THREE.Group();
  const side = new THREE.Mesh(new THREE.CylinderGeometry(1.425, 1.425, 0.06, 80, 1, true), skinMat);
  const skin = new THREE.Mesh(new THREE.RingGeometry(0.001, 1.425, 80, 20).rotateX(-Math.PI / 2), skinMat);
  side.position.y = 0.73;
  skin.position.y = 0.76;
  head.add(side, skin);

  let nextHit = 0;
  const customBody = buildCustomBody(shapeIdx, grain, palette);
  root.add(customBody, head);
  withShadow(root);

  let closed = false;
  if (shapeIdx === 0) {
    new GLTFLoader().load(
      new URL('taiko.glb', document.baseURI).href,
      ({ scene }) => {
        if (closed) return release(scene);
        scene.traverse((obj) => {
          if (obj instanceof THREE.Mesh && obj.material.name === 'Keyaki') {
            obj.material.map = grain;
            obj.material.bumpMap = grain;
            obj.material.bumpScale = 0.006;
            obj.material.roughness = palette.roughness;
            obj.material.metalness = palette.metalness;
            obj.material.color.setHex(0xffffff);
            obj.material.needsUpdate = true;
          }
          // 環境の映り込みに合わせて、真ちゅうと漆を本物の金属・塗りに近づける
          if (obj instanceof THREE.Mesh && obj.material.name === 'Brass') {
            obj.material.color.setHex(palette.metalColor);
            obj.material.metalness = 0.94;
            obj.material.roughness = 0.27;
          }
          if (obj instanceof THREE.Mesh && obj.material.name === 'Urushi') {
            obj.material.color.setHex(palette.hoopColor);
            obj.material.roughness = 0.17;
          }
        });
        withShadow(scene);
        root.remove(customBody);
        release(customBody);
        root.add(scene);
      },
      undefined,
      () => {
        /* keep the local shell */
      }
    );
  }

  return {
    skinMat,
    /** 打った点（革の上の座標）から革を震わせ、そこだけを光らせる。 */
    hit(x: number, z: number, color: THREE.ColorRepresentation, strength = 1) {
      uniforms.hits.value[nextHit].set(x / size, z / size, 0, strength);
      uniforms.glows.value[nextHit].set(color);
      nextHit = (nextHit + 1) % HITS;
    },
    update(dt: number) {
      for (const h of uniforms.hits.value) h.z = Math.min(9, h.z + dt);
    },
    dispose() {
      closed = true;
      parent.remove(root);
      release(root);
      leather.dispose();
      grain.dispose();
    },
  };
}

// Exact solution for a damped spring around scale 1, independent of frame rate.
export function rebound(s: { drumScaleY: number; drumScaleVel: number }, dt: number) {
  const x = s.drumScaleY - 1,
    v = s.drumScaleVel;
  const decay = Math.exp(-10 * dt),
    c = Math.cos(22 * dt),
    k = Math.sin(22 * dt) / 22;
  s.drumScaleY = 1 + decay * (x * c + (v + 10 * x) * k);
  s.drumScaleVel = decay * (v * c - (584 * x + 10 * v) * k);
  return s.drumScaleY;
}

export function strike(age: number) {
  if (age >= 0.32) return 0;
  if (age < 0.024) return THREE.MathUtils.smoothstep(age, 0, 0.024);
  if (age <= 0.05) return 1;
  const t = age - 0.05;
  return Math.exp(-14 * t) * Math.cos(21 * t) * (1 - THREE.MathUtils.smoothstep(t, 0.18, 0.27));
}
