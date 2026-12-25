import { prefersReducedMotion } from '../game/motion';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Local stage coordinates: the camera looks along -Z. The shallow incline keeps
// the skyline visible behind the drum even with the steep playing camera.
function stageFloor() {
  const c = document.createElement('canvas');
  c.width = 1536;
  c.height = 1024;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#191528';
  ctx.fillRect(0, 0, c.width, c.height);
  const stone = ['#544056', '#463852', '#4d3d56', '#4e3a50'];
  const wood = ['#622f36', '#582a33', '#633038', '#522838'];
  for (let y = 0; y < 1024; y += 16) {
    const deck = y >= 864;
    const width = deck ? 192 : 36;
    const height = deck ? 16 : 32;
    if (y % height) continue;
    for (let x = -(y / height % 2)*width/2; x < c.width; x += width) {
      const n = Math.floor(37 + x/width + y/height * 3) % 4;
      ctx.fillStyle = (deck ? wood : stone)[n];
      ctx.fillRect(x, y, width - 1, height - 1);
      ctx.fillStyle = '#ffe39c28';
      ctx.fillRect(x, y, width - 1, 1);
      if (deck) {
        ctx.fillStyle = '#230f2133';
        for (let j=1; j<=4; j++) ctx.fillRect(x, y+3*j, width, .65);
      }
    }
  }
  for (const y of [860,865]) {
    ctx.fillStyle = '#dc914a';
    ctx.fillRect(0, y, c.width, 2);
  }
  // Pools of warm light on the paving without extra GPU lights or shadow maps.
  for (let x=0; x<1536; x+=144) {
    const pool = ctx.createRadialGradient(x,800,0,x,800,100);
    pool.addColorStop(0,'#ffac557a');
    pool.addColorStop(1,'#fd713300');
    ctx.fillStyle=pool;
    ctx.fillRect(x-100,700,200,200);
  }
  const fade=ctx.createLinearGradient(0,540,0,1024);
  fade.addColorStop(0,'#29203b');
  fade.addColorStop(.58,'#23153240');
  fade.addColorStop(1,'#180e24b0');
  ctx.fillStyle=fade;
  ctx.fillRect(0,0,c.width,c.height);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 2;
  return map;
}

// Two lacquer podiums keep the performers grounded in the stacked battle layout.
function platforms(dark=false) {
  const profile: [number,number,number][] = dark ? [
    [.9,-.3,0x0d0a18],[.92,-.12,0x34182a],[1,-.1,0xaa5339],
    [1,-.065,0x693448],[1,0,0x2e1729],[.95,.015,0xc17c44],
    [.9,.015,0x3c2638],[.44,.015,0x191321],[0,.015,0x110f20],
  ] : [
    [.9,-.3,0x29132d], [.92,-.12,0x842531], [1,-.1,0xffb03a],
    [1,-.065,0xdf702c], [1,0,0x762234], [.95,.015,0xffbd60],
    [.9,.015,0x9a5242], [.44,.015,0x371b32], [0,.015,0x231632],
  ];
  const geo = new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),36);
  const colors = new Float32Array(geo.attributes.position.count*3);
  for (let i=0;i<geo.attributes.position.count;i++) {
    new THREE.Color(profile[i%profile.length][2]).toArray(colors,i*3);
  }
  geo.setAttribute('color',new THREE.BufferAttribute(colors,3));
  return new THREE.InstancedMesh(geo,new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false}),2);
}

/** 演奏の後ろに置く会場。お祭り広場とボスごとの舞台（bossArena）で同じ形にそろえる。 */
export interface Venue {
  layout(): void;
  /** tier は画質の段階（大きいほど軽い）。 */
  update(time: number, peak: number, tier?: number): void;
  dispose(): void;
}

/** 縦長の画面で、もちとボスが立つ漆の台。横長の画面では隠す。 */
export function mountPodium(camera: THREE.PerspectiveCamera, dark = false) {
  const podium = platforms(dark);
  const pose = new THREE.Object3D();
  podium.visible = false;
  camera.add(podium);
  return {
    layout() {
      const framing = Math.tan(camera.fov*Math.PI/360)/Math.tan(21*Math.PI/180);
      const a = camera.aspect*framing;
      podium.visible=camera.aspect < 1.45;
      for (const side of [-1,1]) {
        pose.position.set(side*a*(side<0 ? 1.46 : 1.34),side<0 ? .17 : .065,-6);
        pose.rotation.set(.22,0,0);
        pose.scale.setScalar(Math.min(.83,a*(side<0 ? .57 : .76)));
        pose.updateMatrix();
        podium.setMatrixAt(side===-1 ? 0 : 1,pose.matrix);
      }
      podium.instanceMatrix.needsUpdate=true;
      podium.computeBoundingSphere();
    },
    dispose() {
      camera.remove(podium);
      podium.dispose();
      podium.material.dispose();
      podium.geometry.dispose();
    },
  };
}

export function mountFestival(camera: THREE.PerspectiveCamera, boss: boolean, ready?: () => void): Venue {
  const venue = new THREE.Group();
  venue.rotation.x = .115;
  let podium: ReturnType<typeof mountPodium> | undefined;
  const map = stageFloor();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(72,48),new THREE.MeshBasicMaterial({map,toneMapped:false}));
  floor.rotation.x = -Math.PI/2;
  floor.position.set(0,-3.9,-31);
  venue.add(floor);

  // Contact shadows share a single soft footprint, including every stall.
  const spot = document.createElement('canvas');
  spot.width=spot.height=64;
  const ctx=spot.getContext('2d')!;
  const gradient=ctx.createRadialGradient(32,32,0,32,32,32);
  gradient.addColorStop(0,'#12091ef5');
  gradient.addColorStop(.5,'#12091ec0');
  gradient.addColorStop(1,'#12091e00');
  ctx.fillStyle=gradient;
  ctx.fillRect(0,0,64,64);
  const shade=new THREE.CanvasTexture(spot);
  const shadows=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),
    new THREE.MeshBasicMaterial({map:shade,transparent:true,depthWrite:false,toneMapped:false}),12);
  venue.add(shadows);
  const footprint=new THREE.Object3D();
  footprint.rotation.order='YXZ';
  footprint.rotation.x=-Math.PI/2;
  function shadow(x:number,z:number,width:number,length:number,angle=0) {
    footprint.position.set(x,-3.88,z);
    footprint.scale.set(width,length,1);
    footprint.rotation.y=angle;
    footprint.updateMatrix();
    shadows.setMatrixAt(shadows.count++,footprint.matrix);
  }

  // 焼きこんだ色（紙の灯りなど）は残したまま、面の向きで月明かりと提灯の照りを足す。
  // 光源を増やさないので、ほとんど重くならない。
  const paint = new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false});
  paint.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>','#include <common>\nvarying vec3 facing; varying vec3 eye;')
      .replace('#include <project_vertex>',`#include <project_vertex>
        vec3 turned=normal;
        #ifdef USE_INSTANCING
          turned=mat3(instanceMatrix)*turned;
        #endif
        facing=normalMatrix*turned; eye=-mvPosition.xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>','#include <common>\nvarying vec3 facing; varying vec3 eye;')
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec3 n=normalize(facing)*(gl_FrontFacing ? 1. : -1.);
        float lamp=max(0.,dot(n,normalize(vec3(.3,.45,.84))));
        float moon=max(0.,dot(n,normalize(vec3(.35,.75,-.4))));
        float rim=pow(1.-max(0.,dot(n,normalize(eye))),3.);
        float paper=smoothstep(.55,.95,min(diffuseColor.r,diffuseColor.g));
        diffuseColor.rgb*=mix(vec3(.56,.5,.62)+vec3(.72,.6,.46)*lamp+vec3(.2,.26,.42)*moon,vec3(1.1),paper);
        diffuseColor.rgb+=vec3(.32,.17,.12)*rim*moon;`);
  };
  const loader = new GLTFLoader();
  let closed = false;
  let gate: THREE.Mesh | undefined;
  let stalls: THREE.InstancedMesh | undefined;
  const pose = new THREE.Object3D();
  const tint = new THREE.Color();

  function layout() {
    if (!gate || !stalls) return;
    const row=stalls;
    const framing = Math.tan(camera.fov*Math.PI/360)/Math.tan(21*Math.PI/180);
    const a = camera.aspect*framing;
    const compact = camera.aspect < 1.45;
    const size = THREE.MathUtils.clamp(a / 1.75, .62, 1.08);
    podium?.layout();
    pose.rotation.set(0,0,0);
    const x = compact ? 0 : a*(boss ? -4.45 : 4.22);
    gate.position.set(x, -3.9, compact ? -27 : -18);
    gate.scale.setScalar(compact ? (boss ? 1.72 : 1.85) : (boss ? 1.24 : 1.35)*size);
    gate.rotation.y = -Math.atan(x/21);
    shadows.count=0;
    for (const side of [-1,1]) {
      const foot=side*gate.scale.x*1.6;
      shadow(x+foot*Math.cos(gate.rotation.y),gate.position.z-foot*Math.sin(gate.rotation.y),3.7,2.6);
    }
    stalls.count = 0;
    const place = (x:number, depth:number, scale:number, angle:number, color:number) => {
      shadow(x,-depth,scale*4.7,scale*3,angle);
      pose.position.set(x,-3.9,-depth);
      pose.rotation.y = angle;
      pose.scale.setScalar(scale);
      pose.updateMatrix();
      const i = row.count++;
      row.setMatrixAt(i,pose.matrix);
      row.setColorAt(i,tint.setHex(color));
    };
    if (compact) {
      for (const side of [-1,1]) {
        place(side*a*4.7,14,1.25*size,-side*.62,side<0 ? 0xeabec4 : 0x82bde6);
        if (!boss) place(side*a*6.4,22,1.46*size,-side*.74,0xb49abe);
      }
    } else {
      const side = boss ? 1 : -1;
      place(side*a*4.42,16.5,1.64*size,-side*.83,boss ? 0x784e64 : 0xeabdc0);
      place(side*a*4.3,22,1.38*size,-side*1.04,0x80bde6);
      for (let i=0; i<5; i++) {
        place(side*(i*4.3-5),30+(i%2)*1.6,1.32,-side*.25,i%2 ? 0x856283 : 0x7090b3);
      }
    }
    stalls.instanceMatrix.needsUpdate=true;
    stalls.instanceColor!.needsUpdate=true;
    stalls.computeBoundingSphere();
    shadows.instanceMatrix.needsUpdate=true;
    shadows.computeBoundingSphere();
  }

  function load(name: 'gate'|'stalls') {
    loader.load(new URL(name+'.glb',document.baseURI).href, ({scene}) => {
      scene.traverse(node => {
        if (!(node instanceof THREE.Mesh)) return;
        for (const m of [node.material].flat()) m.dispose();
        if (closed) { node.geometry.dispose(); return; }
        const geometry = toCreasedNormals(node.geometry, .7);
        if (geometry !== node.geometry) node.geometry.dispose();
        if (name==='gate') gate = new THREE.Mesh(geometry,paint);
        else stalls = new THREE.InstancedMesh(geometry,paint,9);
      });
      if (!closed && gate && stalls) {
        venue.add(gate,stalls);
        camera.add(venue);
        if (boss) podium = mountPodium(camera);
        layout();
        ready?.();
      }
    },undefined,()=>{ /* Retain Festival's original scenery on a failed fetch. */ });
  }
  load('gate');
  load('stalls');
  const still = prefersReducedMotion();
  return {
    layout,
    update(time:number, peak:number) {
      if (!venue.parent) return;
      if (!still) venue.position.x = .13 * Math.sin(time*.00043);
      const brightness = boss ? .47 : peak>=20 ? .45 : peak>=5 ? .63 : .82;
      paint.color.setRGB(brightness,brightness,brightness + .07);
    },
    dispose() {
      closed=true;
      camera.remove(venue);
      podium?.dispose();
      gate?.geometry.dispose();
      stalls?.geometry.dispose();
      stalls?.dispose();
      shadows.dispose();
      shadows.geometry.dispose();
      shadows.material.dispose();
      shade.dispose();
      floor.geometry.dispose();
      floor.material.dispose();
      map.dispose();
      paint.dispose();
    },
  };
}
