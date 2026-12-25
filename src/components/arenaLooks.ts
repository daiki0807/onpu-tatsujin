import * as THREE from 'three';
import { makeKaguraouShrine } from './kaguraouShrine';

/** 画面の色。'#rrggbb' か、0〜1の3つの数で書く。 */
export type Tone = string | [number, number, number];
/** x, y, z, 大きさ */
export type Spot = [number, number, number, number];

/** 舞台に物を置くときに使う道具。中身は bossArena.ts にある。 */
export interface Kit {
  parts: Record<string, THREE.BufferGeometry>;
  put(x: number, y: number, z: number, size?: number | [number, number, number], turn?: number): THREE.Matrix4;
  /** face：tiled は屋根に瓦の筋、swaying は風でゆれる、paper は提灯のように光る。 */
  row(geometry: THREE.BufferGeometry, places: THREE.Matrix4[], how?: { mirror?: boolean; face?: 'real' | 'tiled' | 'swaying' | 'paper'; far?: boolean }): THREE.InstancedMesh[];
  sprites(points: Spot[], color: string, pulse: string): THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  shader(options: THREE.ShaderMaterialParameters): THREE.ShaderMaterial;
  own<T extends { dispose(): void }>(thing: T): T;
  add<T extends THREE.Object3D>(node: T, order: number): T;
  paint(geometry: THREE.BufferGeometry, pick: (x: number, y: number, z: number) => number): THREE.BufferGeometry;
  movable: { base: (compact: boolean) => THREE.Matrix4; mesh: THREE.InstancedMesh | THREE.Mesh; local?: THREE.Matrix4[] }[];
  /** 稲光。x, z の場所と強さ。 */
  storm: THREE.Vector3;
  /** 動きを減らす設定 */
  still: boolean;
  tick(f: (time: number) => void): void;
}

export interface Look {
  /** 空の色。地平線から上へ4段 */
  air: [Tone, Tone, Tone, Tone];
  stars?: boolean;
  veil: [Tone, Tone];
  /** 月（タコキングは夕日） */
  disc: { face: Tone; shade: Tone; glow: Tone; size: number; x: number; y: number; eclipse?: boolean };
  light: { base: Tone; key: Tone; top: Tone; edge: Tone };
  /** もちとボスの輪郭に当てる光 */
  rim: number;
  floor: {
    kind: 'stone' | 'plank' | 'street' | 'moss'; a: Tone; b: Tone; seam: Tone; moss?: Tone;
    /** 真上から見たときの映り込みの強さ */
    gloss: number; radius: number; ring?: Tone;
    /** 立体物の映り込みの濃さ */
    mirror?: number;
  };
  /** 舞台の外。ないときは床が地平線まで続く */
  sea?: { kind: 'cloud' | 'water'; deep: Tone; mid: Tone; lit: Tone };
  mist: [Tone, Tone, number];
  motes: { color: Tone; count: number; size: number; path: 'rise' | 'fall' | 'drift' };
  /** 欄干の木と飾りの色 */
  rail?: [number, number];
  /** at は x, z, 床からの高さ。reach が小さいほど遠くまで照らす */
  lamps: { light: Tone; at: [number, number, number?][]; reach?: number } & (
    { kind: 'brazier'; stone: [number, number]; flame: [Tone, Tone, Tone] } | { kind: 'toro'; stone: [number, number] } | { kind: 'none' });
  /** 部品を借りるボス。書かなければ自分の部品を使う。 */
  from?: string;
  parts: string[];
  build(kit: Kit): void;
}

const { sin, cos, PI } = Math;
const rand = (n: number) => { const v = sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
/** 障子やしっくいの壁にともる窓 */
const lattice = (kit: Kit) => kit.shader({
  side: THREE.DoubleSide,
  vertexShader: 'varying vec2 uvs; void main(){ uvs=uv; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec2 uvs; uniform float flicker;
    void main(){ vec2 g=abs(fract(uvs*vec2(3.,4.))-.5); float bar=max(smoothstep(.40,.46,g.x),smoothstep(.40,.46,g.y));
      vec3 c=mix(vec3(1.,.66,.28),vec3(1.,.90,.62),1.-length(uvs-.5)*1.3); gl_FragColor=vec4(mix(c*(.93+.07*flicker),vec3(.36,.14,.10),bar*.8),1.); }`,
});

const FLOOR = -3.9;

export const arenas: Record<string, Look> = {
  // ちょうちん通り：雨上がりの夜の町。ぬれた石だたみに灯りが映る
  nobiru: {
    air: ['#a8506e', '#5e2f6c', '#2b1a50', '#0d0a28'], stars: true,
    veil: ['#4a2a62', '#e8a48c'],
    disc: { face: '#ffd9a0', shade: '#e8a868', glow: '#ff9c5a', size: .088, x: .5, y: .165 },
    light: { base: '#5c4a70', key: '#8a6458', top: '#3c3868', edge: '#ff9a68' }, rim: 0xff9a5c,
    floor: { kind: 'street', a: '#2c2440', b: '#453656', seam: '#120d20', gloss: .2, radius: 72, mirror: 1.25 },
    mist: ['#6a3a68', '#e09a80', .5],
    motes: { color: '#ffb060', count: 34, size: .07, path: 'rise' },
    lamps: { kind: 'none', light: '#a8541c', reach: .12, at: [[-7.2, -16], [7.2, -16], [-7.2, -26], [7.2, -26], [0, -21], [0, -36]] },
    parts: ['House', 'Chochin', 'Frame'],
    build(kit) {
      const { parts, put, row, sprites, own, add, movable } = kit;
      // 両側に並ぶ町家。縦画面では通りをせまくして、家並みを見せる
      for (const side of [-1, 1]) {
        const homes = Array.from({ length: 6 }, (_, i) => put(side * (12.4 + .5 * rand(i + side)), 0, -13.5 - i * 7.6, [1.25, 1.16 + .16 * rand(i * 3 + side), 1.25], -side * PI / 2));
        const base = (c: boolean) => put(c ? -side * 5.4 : 0, FLOOR, c ? -6 : 0);
        for (const mesh of row(parts.House, homes, { mirror: true, face: 'tiled' })) movable.push({ mesh, local: homes, base });
        // 1階と2階の障子に灯りをともす
        const panes = homes.flatMap(home => [[-1.5, 1.2, 1.82, .95, 1.6], [1.5, 1.2, 1.82, .95, 1.6], [-.85, 4.1, 1.08, .8, .75], [.85, 4.1, 1.08, .8, .75]]
          .map(([x, y, z, w, h]) => new THREE.Matrix4().multiplyMatrices(home, put(x, y, z, [w, h, 1]))));
        const windows = add(own(new THREE.InstancedMesh(own(new THREE.PlaneGeometry(1, 1)), lattice(kit), panes.length)), 0);
        movable.push({ mesh: windows, local: panes, base });
      }
      row(parts.Frame, [put(0, FLOOR, -33, 1.7), put(0, FLOOR, -50, 1.7)], { mirror: true });
      // 通りをまたぐ提灯の列
      const lamps: THREE.Matrix4[] = [], glow: Spot[] = [];
      [[-17, 9, 3.9], [-25, 9, 4.6], [-36, 9, 5.4]].forEach(([z, n, y], k) => {
        for (let i = 0; i < n; i++) {
          const u = i / (n - 1) * 2 - 1, x = u * 9.6, h = FLOOR + y + 1.9 * u * u + (k ? 0 : .3);
          lamps.push(put(x, h, z, .86 + .16 * rand(i + k * 9), rand(i) * 6));
          glow.push([x, h, z, 1.75]);
        }
      });
      row(parts.Chochin, lamps, { mirror: true, face: 'paper' });
      sprites(glow, 'vec3(.62,.27,.08)', 'power=.62+.1*sin(time*2.+id*1.9);');
      sprites(glow.map(([x, y, z, s]) => [x, 2 * FLOOR - y, z, s * 1.2]), 'vec3(.40,.15,.05)', 'power=.5;').material.depthTest = false;
    },
  },

  // 竹やぶの道：月の光が差しこむ深い竹林と、ほたる
  tatamaru: {
    air: ['#6fb99a', '#2f7d74', '#114a56', '#05202e'],
    veil: ['#1f5f60', '#d8f4d0'],
    disc: { face: '#f4ffd8', shade: '#cfe6b4', glow: '#a4f0c0', size: .092, x: .46, y: .175 },
    light: { base: '#4c7a68', key: '#6f9a70', top: '#5a9a84', edge: '#a8ffd0' }, rim: 0x9affc8,
    floor: { kind: 'moss', a: '#4a5f66', b: '#6d8480', seam: '#0c2a26', moss: '#2c6a3c', gloss: .06, radius: 72, mirror: .28 },
    mist: ['#3f8f80', '#c4f0d4', .8],
    motes: { color: '#d8ff70', count: 40, size: .1, path: 'drift' },
    lamps: { kind: 'toro', light: '#8a7a24', reach: .3, stone: [0x5d7470, 0x47665a], at: [[-13.2, -17.5], [14.6, -17.5], [-5.6, -27], [5.6, -27], [12.4, -29], [-10, -34]] },
    parts: ['Bamboo'],
    build({ parts, put, row, shader, own, add, movable }) {
      // 手前は左右に太い竹、奥へ行くほど密に。中央は月と道のために空ける
      const near: THREE.Matrix4[] = [], back: THREE.Matrix4[] = [];
      for (let i = 0; i < 16; i++) {
        const side = i % 2 ? 1 : -1, k = i >> 1, z = -15.5 - k * 2.5;
        let x = side * (7.4 + 5.6 * rand(i * 5 + 1) + k * .62);
        // 月の前には生やさない
        if (x / -z > .3 && x / -z < .56) x = -z * (.57 + .1 * rand(i));
        near.push(put(x, 0, z, [1.25, 1.05 + .35 * rand(i), 1.25], rand(i + 40) * 6));
      }
      for (let i = 0; i < 34; i++) {
        const x = (i - 16.5) * 2.5 + 2 * rand(i + 9), z = -40 - 22 * rand(i * 7);
        if (x / -z > .3 && x / -z < .54) continue;
        back.push(put(x, FLOOR, z, [1.5, 1.2 + .5 * rand(i + 3), 1.5], rand(i) * 6));
      }
      for (const mesh of row(parts.Bamboo, near, { face: 'swaying' })) movable.push({ mesh, local: near, base: c => put(0, FLOOR, c ? -5 : 0, [c ? .62 : 1, 1, 1]) });
      row(parts.Bamboo, back, { face: 'swaying', far: true });
      // 月から差しこむ光の筋
      const ray = own(new THREE.PlaneGeometry(1, 1));
      const beam = shader({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        vertexShader: 'varying vec2 uvs; varying float id; void main(){ uvs=uv; id=float(gl_InstanceID); gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }',
        fragmentShader: `varying vec2 uvs; varying float id; uniform sampler2D noise; uniform float time;
          void main(){ float n=texture2D(noise,vec2(uvs.x*.5+id*.21+time*.004,.3)).r;
            float a=smoothstep(0.,.5,uvs.x)*fade(.5,1.,uvs.x)*smoothstep(0.,.45,uvs.y)*fade(.7,1.,uvs.y);
            gl_FragColor=vec4(vec3(.42,.78,.56)*a*smoothstep(.35,.7,n)*.5,1.); }`,
      });
      const beams = own(new THREE.InstancedMesh(ray, beam, 5)), one = new THREE.Object3D();
      [[-9, -20, 4], [-3.5, -26, 3.4], [2.5, -24, 3], [8, -31, 5], [-14, -30, 5]].forEach(([x, z, w], i) => {
        one.position.set(x, FLOOR + 6, z);
        one.rotation.z = -.42;
        one.scale.set(w, 17, 1);
        one.updateMatrix();
        beams.setMatrixAt(i, one.matrix);
      });
      add(beams, 2);
    },
  },

  // 海べのおまつり：夕焼けの海に浮かぶ舞台と大鳥居
  takoking: {
    air: ['#ffc884', '#f58a78', '#8a5aa0', '#2c3a86'],
    veil: ['#b06a90', '#ffe4b0'],
    disc: { face: '#fff2c0', shade: '#ffe0a0', glow: '#ffb060', size: .1, x: .47, y: .12 },
    light: { base: '#7c6a92', key: '#b88468', top: '#7a6078', edge: '#ffc490' }, rim: 0xffa870,
    floor: { kind: 'plank', a: '#5a3a44', b: '#8a5a50', seam: '#24182e', gloss: .15, radius: 22 },
    sea: { kind: 'water', deep: '#12487c', mid: '#3f9cb4', lit: '#ffd090' },
    mist: ['#d88a90', '#ffdcb4', .42],
    motes: { color: '#bfefff', count: 34, size: .08, path: 'rise' },
    rail: [0xa8483a, 0xf0c878],
    lamps: { kind: 'brazier', light: '#a85820', stone: [0x6a5470, 0x927080], flame: ['#fff6c8', '#ffb23c', '#ff5a28'], at: [[-13.4, -17], [15, -17.5], [-5.3, -28], [5.3, -28], [12.8, -27.5], [-18.8, -15]] },
    parts: ['Torii', 'Wave', 'Reef', 'Tentacle', 'TentacleL'],
    build({ parts, put, row, movable, tick }) {
      const whole = [new THREE.Matrix4()];
      for (const mesh of row(parts.Torii, whole)) movable.push({ mesh, local: whole, base: c => c ? put(0, FLOOR - .6, -40, 1.75) : put(-15.5, FLOOR - .6, -39, 2.25, .34) });
      row(parts.Reef, [put(-25, FLOOR - 1.4, -40, 1.7, 1), put(27, FLOOR - 1.4, -42, 2.2, 2.4), put(7, FLOOR - 1.5, -50, 1.6, .4), put(-6, FLOOR - 1.5, -58, 2.4, 3)]);
      // 舞台の外でうねる大波と、海から出たタコの足
      const places: [number, number, number, number][] = [[24, -37, 1.35, -.35], [-31, -44, 1.5, .4], [9, -57, 1.5, 0]];
      const waves = row(parts.Wave, places.map(([x, z, s, a]) => put(x, FLOOR - 1.8, z, s, a)));
      const legs: [string, number, number, number][] = [['Tentacle', -22, -31, 1.5], ['TentacleL', 21.5, -30, 1.6], ['Tentacle', 14.5, -37, 1.35]];
      const arms = legs.map(([name, x, z, s]) => row(parts[name], [put(x, FLOOR - 1.7, z, s)])[0]);
      tick(t => {
        places.forEach(([x, z, s, a], i) => waves[0].setMatrixAt(i, put(x + 1.1 * sin(t * .5 + i * 2), FLOOR - 1.9 + .45 * sin(t * .8 + i * 1.7), z, s, a)));
        waves[0].instanceMatrix.needsUpdate = true;
        legs.forEach(([, x, z, s], i) => {
          arms[i].setMatrixAt(0, put(x, FLOOR - 1.9 + .35 * sin(t * 1.1 + i * 2), z, [s, s * (1 + .06 * sin(t * 1.4 + i)), s], .3 * sin(t * .7 + i * 2)));
          arms[i].instanceMatrix.needsUpdate = true;
        });
      });
    },
  },

  // おしろの大ぶたい：雷雲の上にそびえる城
  goro: {
    air: ['#a88cd0', '#6a50a4', '#33245f', '#0f0a28'],
    veil: ['#4a3a78', '#ffe8b8'],
    disc: { face: '#fff0b8', shade: '#e6cc8c', glow: '#c8a4ff', size: .085, x: .5, y: .165 },
    light: { base: '#64588c', key: '#7c6c80', top: '#584c90', edge: '#ffe09a' }, rim: 0xffd66c,
    floor: { kind: 'stone', a: '#2a2348', b: '#443766', seam: '#120e26', gloss: .16, radius: 22, ring: '#ffd060' },
    sea: { kind: 'cloud', deep: '#1c1440', mid: '#5a4690', lit: '#d8c4ff' },
    mist: ['#5a4890', '#c8b4f0', .85],
    motes: { color: '#ffe470', count: 40, size: .06, path: 'rise' },
    rail: [0x4a3480, 0xf0be4c],
    lamps: { kind: 'brazier', light: '#9a7420', stone: [0x54487c, 0x8a74b4], flame: ['#fffbd8', '#ffe04c', '#ff9c28'], at: [[-13.4, -17], [15, -17.5], [-5.3, -28], [5.3, -28], [12.8, -27.5], [-18.8, -15]] },
    parts: ['Castle', 'Cloud', 'GlowBolt0', 'GlowBolt1'],
    build({ parts, put, row, shader, add, movable, storm, still, tick }) {
      const whole = [new THREE.Matrix4()];
      for (const mesh of row(parts.Castle, whole, { mirror: true, face: 'tiled' })) movable.push({ mesh, local: whole, base: c => c ? put(0, FLOOR + 1.6, -31, .86, .3) : put(-11.8, FLOOR + 2.4, -26, 1.14, .3) });
      row(parts.Cloud, Array.from({ length: 13 }, (_, i) => put((i - 6) * 6.4 + 3 * rand(i), FLOOR - 1.6 - 1.5 * rand(i + 5), -37 - 16 * rand(i + 2), [2.1 + rand(i), 1.3 + .6 * rand(i + 7), 1.8], rand(i) * .8 - .4)), { far: true });
      if (still) return;
      // 遠い稲妻。画面全体は光らせず、7秒に1回、雲の奥だけをやわらかく照らす
      const power = { value: 0 };
      const bolt = [0, 1].map(k => {
        const mesh = add(new THREE.Mesh(parts['GlowBolt' + k], shader({
          transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { power },
          vertexShader: 'void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
          fragmentShader: 'uniform float power; void main(){ gl_FragColor=vec4(1.,.93,.66,power); }',
        })), 1);
        mesh.scale.setScalar(1.25);
        return mesh;
      });
      const spots = [[6.5, -58], [-26, -56], [30, -60], [-4, -62]];
      tick(t => {
        const turn = Math.floor(t / 7), age = t % 7, [x, z] = spots[turn % 4];
        const lit = THREE.MathUtils.smoothstep(age, 0, .12) * Math.exp(-Math.max(0, age - .12) * 2.6);
        power.value = lit * .85;
        storm.set(x, z, lit * .55);
        bolt.forEach((mesh, k) => { mesh.visible = turn % 2 === k && lit > .02; mesh.position.set(x, FLOOR - 1, z); });
      });
    },
  },

  // でんせつの太鼓：雲海に浮かぶ五重の塔と青い炎
  ryuga: {
    air: [[.60, .62, .86], [.27, .38, .74], [.11, .19, .49], [.035, .06, .21]], stars: true,
    veil: [[.24, .32, .62], [.95, .92, .93]],
    disc: { face: [1, .95, .80], shade: [.86, .82, .76], glow: [.52, .56, .62], size: .085, x: .5, y: .165 },
    light: { base: [.40, .44, .66], key: [.46, .44, .50], top: [.20, .27, .44], edge: [.50, .60, .90] }, rim: 0x7db4ff,
    floor: { kind: 'stone', a: [.12, .14, .30], b: [.20, .22, .42], seam: [.045, .055, .15], gloss: .16, radius: 22, ring: [.98, .74, .34] },
    sea: { kind: 'cloud', deep: [.10, .16, .42], mid: [.36, .46, .80], lit: [.80, .86, 1] },
    mist: [[.42, .52, .84], [.82, .87, 1], 1],
    motes: { color: [.45, .85, 1], count: 46, size: .07, path: 'rise' },
    rail: [0xb43328, 0xe0a640],
    lamps: { kind: 'brazier', light: [.16, .56, .95], stone: [0x59628f, 0x7d86b8], flame: ['#e8ffff', '#62f4ff', '#2090ff'], at: [[-13.4, -17], [15, -17.5], [-5.3, -28], [5.3, -28], [12.8, -27.5], [-18.8, -15]] },
    parts: ['Peaks', 'Temple'],
    build(kit) {
      const { parts, put, row, sprites, own, add, movable } = kit;
      row(parts.Peaks, [put(0, FLOOR - 3.4, -34, [1.25, .8, 1.15])], { far: true });
      row(parts.Temple, [put(27, FLOOR - 1.2, -52, 1.5, -.5), put(-34, FLOOR + .4, -60, 1.5, .5)], { far: true });
      const base = (c: boolean) => c ? put(0, FLOOR, -29.5, .98, .5) : put(-11.5, FLOOR, -24.5, 1.42, .38);
      const whole = [new THREE.Matrix4()];
      for (const mesh of row(parts.Temple, whole, { mirror: true, face: 'tiled' })) movable.push({ mesh, local: whole, base });
      // 塔の障子に、あたたかい灯りをともす
      const spots: THREE.Matrix4[] = [];
      [5.2, 4.2, 3.2].forEach((w, floor) => {
        const half = w * .35 + .02;
        for (let side = 0; side < 4; side++) for (let i = -1; i <= 1; i++) {
          const a = side * PI / 2, x = i * w * .2;
          spots.push(put(cos(a) * x + sin(a) * half, floor * 1.85 + .58, -sin(a) * x + cos(a) * half, [w * .15, .74, 1], a));
        }
      });
      const windows = own(new THREE.InstancedMesh(own(new THREE.PlaneGeometry(1, 1)), lattice(kit), spots.length));
      add(windows, 0);
      movable.push({ mesh: windows, local: spots, base });
      movable.push({ mesh: sprites([[0, 1, 3, 5.4], [0, 3.7, 2.6, 4.4], [0, 6.3, 2, 3.6]], 'vec3(.50,.26,.08)', 'power=.62;'), base });
    },
  },

  // 陰の神楽殿。赤い皆既日食、黒い瓦、深い紫の雲海。
  kaguraou: {
    air:['#502039','#32162e','#170f2e','#090b1c'],veil:['#2f203f','#70304c'],
    disc:{face:'#10091a',shade:'#060512',glow:'#f66b42',size:.095,x:0,y:.155,eclipse:true},
    light:{base:'#343453',key:'#684357',top:'#4d4269',edge:'#ad576a'},rim:0xff783c,
    floor:{kind:'stone',a:'#171729',b:'#2c243b',seam:'#090815',gloss:.20,radius:22,ring:'#b46c3c',mirror:.46},
    sea:{kind:'cloud',deep:'#110d22',mid:'#2d1b38',lit:'#5d293c'},
    mist:['#271831','#6e3152',.55],motes:{color:'#ff593d',count:28,size:.085,path:'rise'},
    rail:[0x362035,0x9c4f36],
    lamps:{kind:'brazier',light:'#a33a30',stone:[0x26233c,0x684356],flame:['#ffe0a2','#ff662f','#a81936'],at:[[-9,-19],[10,-21],[-5,-27],[5,-27]]},
    from:'ryuga',parts:['Peaks'],
    build(kit){
      const {parts,put,row,own,movable}=kit;
      const peaks=kit.paint(parts.Peaks.clone(),(x,y,z)=>new THREE.Color(0x241e35).lerp(new THREE.Color(0x4a354b),.13+.28*rand(x+y+z)).getHex());
      row(peaks,[put(2,FLOOR-3,-50,[1.45,.85,1.1])],{far:true});
      const shrine=makeKaguraouShrine();
      own(shrine.solid);own(shrine.lit);
      const whole=[new THREE.Matrix4()];
      const base=(c:boolean)=>c?put(-3.7,FLOOR,-36,.99,.06):put(-12.5,FLOOR-.45,-30,1.16,.22);
      for(const mesh of row(shrine.solid,whole,{mirror:true}))movable.push({mesh,local:whole,base});
      for(const mesh of row(shrine.lit,whole,{face:'paper'}))movable.push({mesh,local:whole,base});
      const distant=[put(13,FLOOR-.65,-54,.80,-.22),put(-31,FLOOR-.75,-57,.88,.30)];
      row(shrine.solid,distant,{far:true});
      row(shrine.lit,distant,{face:'paper',far:true});
    },
  },
  // 月夜の大決戦：巨大な月へ続く千本鳥居と、紫のきつね火
  tsukikage: {
    air: ['#f07a8c', '#b03c80', '#541c6c', '#180838'], stars: true,
    veil: ['#7a2a78', '#ffd0a0'],
    disc: { face: '#ffe6a0', shade: '#f2b870', glow: '#ff9470', size: .2, x: .42, y: .2 },
    light: { base: '#7a4c84', key: '#94607c', top: '#6a3a80', edge: '#ffb488' }, rim: 0xff86c8,
    floor: { kind: 'plank', a: '#2c1338', b: '#4c2050', seam: '#10061c', gloss: .24, radius: 22, ring: '#ffb040', mirror: 1.2 },
    sea: { kind: 'cloud', deep: '#38124c', mid: '#8c3c80', lit: '#ffb8b0' },
    mist: ['#a04488', '#ffc0b8', .7],
    motes: { color: '#ffa8c8', count: 54, size: .1, path: 'fall' },
    lamps: { kind: 'brazier', light: '#8a2ca8', stone: [0x3c2050, 0xc89040], flame: ['#fff0ff', '#e07cff', '#7a30ff'], at: [[-13.4, -17], [15, -17.5], [-5.3, -28], [5.3, -28], [12.8, -27.5], [-18.8, -15]] },
    from: 'takoking', parts: ['Torii'],
    build({ parts, put, row, movable }) {
      // 左奥から月へ向かって、ゆるく曲がりながら続く鳥居
      const gates = Array.from({ length: 11 }, (_, i) => put(1.5 * sin(i * .32) * i * .32, i * .08, -i * 3.1, 1, -.05 * i));
      for (const mesh of row(parts.Torii, gates, { mirror: true })) movable.push({ mesh, local: gates, base: c => c ? put(0, FLOOR, -27, 1.15) : put(-10.8, FLOOR, -20, 1.5, -.24) });
      row(parts.Torii, [put(26, FLOOR - 1.5, -46, 1.8, -.5), put(-33, FLOOR - 1.5, -50, 1.9, .5)], { far: true });
    },
  },
};
