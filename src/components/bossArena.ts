import * as THREE from 'three';
import { loadModel } from '../game/modelPreload';
import { guardianModelUrl } from '../game/guardians';
import { prefersReducedMotion } from '../game/motion';
import { cloudNoise } from './patterns';
import { mountPodium, type Venue } from './festivalVenue';
import { arenas, type Spot, type Tone } from './arenaLooks';

/**
 * ボスごとの立体の舞台を描く共通の道具。色や置く物は arenaLooks.ts で決める。
 * 座標は festivalVenue と同じで、カメラが -Z を向き、床は y=FLOOR。
 * 色はすべて画面の色（sRGB）で計算し、階調の補正は通さない。
 *
 * 光源は1つも足さない。月・炎・床への映り込みは、面ごとの式で描く。
 */
export const FLOOR = -3.9;
const TILT = .115;
const CENTRE = -12;

/** このボスに立体の舞台があるか。ないボスは、これまでのお祭り会場を使う。 */
export const hasArena = (model: string) => model in arenas;
/** もちとボスの輪郭に当てる光の色。 */
export const arenaRim = (model: string) => arenas[model].rim;

/** 色を GLSL の vec3 にする。gain で明るさを変えられる。 */
export function glsl(tone: Tone, gain = 1) {
  const rgb = typeof tone === 'string' ? [1, 3, 5].map(i => parseInt(tone.slice(i, i + 2), 16) / 255) : tone;
  return `vec3(${rgb.map(v => (v * gain).toFixed(3)).join(',')})`;
}

// smoothstep は小さい値から大きい値への向きでしか使えない（逆向きは機種によって結果が変わる）
const FADE = 'float fade(float low,float high,float v){ return 1.-smoothstep(low,high,v); }\n';

/**
 * 描く順番。太鼓・もち・ボス・塔（0）を先に描き、その後ろに隠れる床・雲海・空は
 * 計算しない。画面の広い面ほど後に回すと、タブレットでも軽い。
 */
const ORDER = { solid: 0, floor: 1, mirrorDepth: 2, mirror: 3, floorDepth: 4, far: 5, sea: 6, sky: 7 };

export function mountArena(camera: THREE.PerspectiveCamera, model: string, ready?: () => void): Venue {
  const look = arenas[model];
  const { air, veil, disc: orb, light, floor: ground, sea: below } = look;
  const FIRES = look.lamps.at.map(([x, z, y = 0]) => new THREE.Vector3(x, FLOOR + y, z));
  const count = FIRES.length, radius = ground.radius.toFixed(1);
  const ember = glsl(look.lamps.light);

  // 空の色。床の映り込みにも同じ式を使うので、月や色が必ず合う。
  const SKY = /* glsl */`
  uniform sampler2D noise; uniform vec3 moon; uniform float moonSize, time;
  vec3 air(float h){
    vec3 c=mix(${glsl(air[0])},${glsl(air[1])},smoothstep(0.,.11,h));
    c=mix(c,${glsl(air[2])},smoothstep(.07,.27,h));
    return mix(c,${glsl(air[3])},smoothstep(.2,.62,h));
  }
  vec3 heaven(vec3 d){
    vec2 p=d.xy/max(.05,-d.z);
    vec3 c=air(p.y);
    float far=length(p-moon.xy);
    ${orb.eclipse ? `float edge=abs(far-moonSize);
      c+=${glsl(orb.glow,.68)}*exp(-edge*edge/(moonSize*moonSize*.065))+${glsl(orb.glow,.065)}*exp(-far*4.2);`
      : `c+=${glsl(orb.glow)}*exp(-far*far/(moonSize*moonSize*7.))*.42+${glsl(orb.glow,.2)}*exp(-far*4.4);`}
    // 薄くたなびく雲。月の近くほど明るい
    float veil=texture2D(noise,vec2(p.x*.42+time*.0035,p.y*1.9)).r*.65+texture2D(noise,vec2(p.x*1.1-time*.005,p.y*4.4+.3)).r*.35;
    veil=smoothstep(.5,.78,veil)*fade(.12,.62,p.y);
    c=mix(c,mix(${glsl(veil[0])},${glsl(veil[1])},exp(-far*4.2)),veil*.55);
    float disc=fade(moonSize*.985,moonSize*1.02,far);
    float crater=texture2D(noise,(p-moon.xy)/moonSize*.16+.37).r;
    vec3 face=mix(${glsl(orb.face)},${glsl(orb.shade)},smoothstep(.46,.62,crater)*.75);
    ${orb.eclipse ? `c=mix(c,face,disc*.99);
    float halo=exp(-pow((far/moonSize-1.04)*45.,2.));
    return mix(c,vec3(1.,.37,.16),halo*.95);` : `return mix(c,face*(1.03-.16*pow(far/moonSize,3.)),disc*(1.-veil*.4));`}
  }`;
  const still = prefersReducedMotion();
  const venue = new THREE.Group();
  venue.rotation.x = TILT;
  camera.add(venue);
  const podium = mountPodium(camera,model==='kaguraou');
  const trash: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(thing: T) => { trash.push(thing); return thing; };
  const noise = own(cloudNoise());
  const shared = {
    noise: { value: noise }, time: { value: 0 },
    moon: { value: new THREE.Vector3(.3, .22, 0) }, moonSize: { value: .085 },
    fires: { value: FIRES }, flicker: { value: 1 }, storm: { value: new THREE.Vector3() },
  };
  const shader = (options: THREE.ShaderMaterialParameters) =>
    own(new THREE.ShaderMaterial({
      toneMapped: false, ...options, fragmentShader: FADE + options.fragmentShader, vertexShader: FADE + options.vertexShader,
      uniforms: { ...shared, ...options.uniforms } }));
  const add = <T extends THREE.Object3D>(node: T, order: number) => {
    node.renderOrder = order;
    node.frustumCulled = false;
    venue.add(node);
    return node;
  };

  // ───────── 空（画面いっぱいの1枚） ─────────
  add(new THREE.Mesh(own(new THREE.PlaneGeometry(2, 2)), shader({
    depthWrite: false,
    vertexShader: `varying vec3 ray; void main(){
      ray=transpose(mat3(modelViewMatrix))*vec3(position.x/projectionMatrix[0][0],position.y/projectionMatrix[1][1],-1.);
      gl_Position=vec4(position.xy,1.,1.); }`,
    fragmentShader: `varying vec3 ray; ${SKY}
      float hash(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*45758.5); }
      void main(){
        vec3 c=heaven(ray);
        vec2 p=ray.xy/-ray.z, cell=floor(p*46.), at=fract(p*46.)-.5;
        float seed=hash(cell);
        vec2 off=vec2(hash(cell+7.),hash(cell+19.))*.6-.3;
        float star=step(.86,seed)*fade(0.,.13*seed,length(at-off));
        c+=${look.stars ? 1 : 0}.*star*(.55+.45*sin(time*(1.+seed*2.)+seed*90.))*smoothstep(.12,.34,p.y)*smoothstep(moonSize,moonSize*2.4,length(p-moon.xy));
        gl_FragColor=vec4(c,1.);
      }`,
  })), ORDER.sky);

  // ───────── 雲海・海 ─────────
  const local = `varying vec3 at; void main(){ at=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
  if (below) {
    const sea = own(new THREE.PlaneGeometry(260, 92));
    sea.rotateX(-Math.PI / 2);
    sea.translate(0, FLOOR - (below.kind === 'water' ? 1.5 : 4.6), -50);
    const column = 'exp(-pow((at.x/-at.z-moon.x)*4.5,2.))';
    // 奥行きを書いておかないと、後から描く空に塗りつぶされる
    add(new THREE.Mesh(sea, shader({
      vertexShader: local,
      fragmentShader: `varying vec3 at; uniform vec3 storm; ${SKY}
      float puff(vec2 p){ return texture2D(noise,p*.017+vec2(time*.0022,0.)).r*.62+texture2D(noise,p*.052-vec2(time*.003,.2)).r*.38; }
      float swell(vec2 p){ return texture2D(noise,p*vec2(.03,.075)+vec2(time*.004,time*.011)).r*.6+texture2D(noise,p*vec2(.09,.21)-vec2(time*.009,-time*.016)).r*.4; }
      void main(){
        ${below.kind === 'cloud' ? `
        vec2 p=at.xz*vec2(1.,1.7);
        float h=puff(p), lit=puff(p+vec2(1.1,-3.2));
        float shape=smoothstep(.3,.72,h), glow=clamp(.5+(h-lit)*5.,0.,1.);
        vec3 c=mix(${glsl(below.deep)},${glsl(below.mid)},shape);
        c=mix(c,${glsl(below.lit)},glow*shape*.62);
        c+=${glsl(orb.glow, .55)}*${column}*glow*shape;
        // 雲の中でやわらかく光る稲光
        vec2 d=at.xz-storm.xy;
        c+=${glsl(below.lit)}*storm.z*exp(-dot(d,d)*.006)*(.35+shape);` : `
        vec2 p=at.xz;
        float h=swell(p), slope=(h-swell(p+vec2(.5,-1.1)))*7.;
        vec3 c=mix(${glsl(below.deep)},${glsl(below.mid)},clamp(.35+slope*.9+h*.5,0.,1.));
        float graze=pow(1.-clamp(-normalize(at).y,0.,1.),5.);
        c=mix(c,air(.05+slope*.12),graze*.55);
        // 夕日の道。波の向きがそろった所だけがきらめく
        float path=exp(-pow((at.x/-at.z-moon.x)*(3.4+slope),2.));
        c+=${glsl(below.lit)}*path*(.28+1.3*smoothstep(.12,.6,slope+h*.3));
        c=mix(c,vec3(.93,.97,1.),smoothstep(.62,.72,h)*smoothstep(.0,.35,slope)*.45);`}
        gl_FragColor=vec4(mix(c,air(0.),smoothstep(34.,92.,-at.z)*.9),1.);
      }`,
    })), ORDER.sea);
  }

  // ───────── 床 ─────────
  const disc = own(new THREE.CircleGeometry(ground.radius, 72));
  disc.rotateX(-Math.PI / 2);
  disc.translate(0, FLOOR, CENTRE);
  add(new THREE.Mesh(disc, shader({
    depthWrite: false, vertexShader: local,
    fragmentShader: `varying vec3 at; uniform vec3 fires[${count}]; uniform float flicker; ${SKY}
      float seam(float v,float w){ float f=abs(fract(v)-.5), aa=fwidth(v); return smoothstep(.5-w-aa,.5-w+aa*.3,f)*min(1.,w*3.5/aa); }
      void main(){
        vec2 q=vec2(at.x,at.z-(${CENTRE}.));
        float r=length(q);
        ${{
    // 石板。1枚おきにずらす
    stone: `vec2 g=vec2(at.x/2.6,at.z/1.75); g.x+=.5*mod(floor(g.y),2.); float wet=1.;
        float gap=max(seam(g.x+.5,.012),seam(g.y+.5,.018));`,
    // 奥へのびる長い板
    plank: `vec2 g=vec2(at.x/1.15,at.z/9.); g.y+=.37*mod(floor(g.x),3.); float wet=1.;
        float gap=max(seam(g.x+.5,.016),seam(g.y+.5,.003));`,
    // 雨上がりの石だたみ。低い所に水がたまり、鏡のように映す
    street: `vec2 g=vec2(at.x/1.5,at.z/1.05); g.x+=.5*mod(floor(g.y),2.);
        float gap=max(seam(g.x+.5,.022),seam(g.y+.5,.028)), wet=.45+1.1*smoothstep(.42,.56,texture2D(noise,at.xz*.034+.2).r);`,
    // 苔の庭と、奥へ続く飛び石
    moss: `float bend=2.4*sin(at.z*.16); vec2 g=vec2((at.x-bend)/3.4,at.z/2.5);
        vec2 slab=vec2(g.x,fract(g.y)-.5); float edge=length(slab*vec2(1.,1.15)+(texture2D(noise,at.xz*.09).r-.5)*.16);
        float path=fade(.42,.47,edge), gap=fade(.45,.62,edge)*(1.-path), wet=path;`,
  }[ground.kind]}
        vec2 id=floor(g);
        float tone=fract(sin(dot(id,vec2(12.98,78.23)))*43758.5);
        ${ground.kind === 'plank' ? 'float vein=texture2D(noise,vec2(at.x*.9,at.z*.05)+tone*3.).r, grain=texture2D(noise,vec2(at.x*3.1,at.z*.16)).r;'
    : 'float vein=texture2D(noise,at.xz*.11+tone*3.).r, grain=texture2D(noise,at.xz*.9).r;'}
        vec3 stone=mix(${glsl(ground.a)},${glsl(ground.b)},tone*.6+vein*.5);
        ${ground.kind === 'moss' ? `float tuft=texture2D(noise,at.xz*.31).r*.6+texture2D(noise,at.xz*1.3).r*.4;
        stone=mix(mix(${glsl(ground.seam)},${glsl(ground.moss ?? ground.seam)},smoothstep(.3,.66,tuft)),stone,path);` : ''}
        stone*=.8+.4*grain;
        stone=mix(stone,${glsl(ground.seam)},gap*.7);
        // ふちの金の輪
        float ring=${ground.ring ? 'fade(.1,.16,abs(r-20.2))+fade(.03,.07,abs(r-19.6))*.8' : '0.'};
        // 映り込み。石のむらで少しゆがませ、遠いほど強く映す
        vec3 eye=normalize(at);
        float rough=(vein-.5)*.05+(grain-.5)*.02;
        vec3 back=vec3(at.x/-at.z+rough,-at.y/-at.z+rough*2.2,-1.);
        vec3 shine=air(back.y);
        float dx=(back.x-moon.x)/moonSize, dy=(back.y-moon.y)/(moonSize*2.6);
        shine+=${glsl(orb.face)}*(.75*exp(-dx*dx*1.5-dy*dy)+.3*exp(-dx*dx*.5-dy*dy*.3));
        float fresnel=${ground.gloss.toFixed(2)}+${(1 - ground.gloss).toFixed(2)}*pow(1.-clamp(-eye.y,0.,1.),4.2);
        float polish=(1.-gap*.75)*(.74+.4*tone)*wet;
        vec3 c=mix(stone,shine,clamp(fresnel*polish,0.,.82));
        for(int i=0;i<${count};i++){
          vec2 d=at.xz-fires[i].xz;
          float l=1./(1.+${look.lamps.reach ?? .42}*dot(d,d));
          c+=${ember}*l*flicker*(.75+.35*tone)*(1.-gap*.5);
        }
        c=mix(c,${glsl(ground.ring ?? '#000000')}*(.55+.45*fresnel+.35*exp(-dx*dx*.4)),clamp(ring,0.,1.)*.85);
        // 手前は暗く落として、太鼓ともちを目立たせる
        c*=mix(.62,1.,fade(-15.,-7.,at.z));
        c=mix(c,air(.02),smoothstep(17.,${below ? '38.,-at.z)*.22' : '74.,-at.z)*.97'});
        gl_FragColor=vec4(c,1.);
      }`,
  })), ORDER.floor);

  // 映り込みを描き終えてから床の奥行きを書き、床下の山などが透けないようにする
  add(new THREE.Mesh(disc, own(new THREE.MeshBasicMaterial({ colorWrite: false }))), ORDER.floorDepth);

  // ───────── 立体物（月明かり＋炎の照り＋遠くの霧） ─────────
  const solid = (mirror: boolean, extra: THREE.ShaderMaterialParameters & { tiles?: boolean; glow?: boolean; sway?: boolean } = {}) => { const { tiles, glow, sway, ...options } = extra; return shader({
    side: THREE.DoubleSide, vertexColors: true, defines: { ...(mirror && { MIRROR: 1 }), ...(tiles && { TILES: 1 }), ...(glow && { GLOW: 1 }), ...(sway && { SWAY: 1 }) },
    ...(mirror ? { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } : {}),
    ...options,
    vertexShader: `varying vec3 at, facing, tint, own; uniform float time;
      void main(){
        vec4 p=vec4(position,1.); vec3 n=normal; own=position;
        #ifdef USE_INSTANCING
          p=instanceMatrix*p; n=mat3(instanceMatrix)*n;
        #endif
        #ifdef SWAY
          float lift=max(0.,p.y-(${FLOOR}));
          p.x+=lift*lift*.0045*sin(time*.9+p.z*.4+p.x*.2);
        #endif
        at=p.xyz; facing=n;
        tint=pow(max(color.rgb,vec3(0.)),vec3(.4545));
        #ifdef MIRROR
          p.y=2.*(${FLOOR})-p.y;
        #endif
        gl_Position=projectionMatrix*modelViewMatrix*p;
      }`,
    fragmentShader: `varying vec3 at, facing, tint, own; uniform vec3 fires[${count}]; uniform float flicker; uniform vec3 storm; ${SKY}
      void main(){
        #ifdef MIRROR
          // 舞台の外には映さない：床と視線が交わる点で切り抜く
          vec3 low=vec3(at.x,2.*(${FLOOR})-at.y,at.z);
          vec3 hit=low*(${FLOOR}/low.y);
          if(at.y<${FLOOR}||length(hit.xz-vec2(0.,${CENTRE}.))>${radius}) discard;
        #endif
        vec3 n=normalize(facing), eye=normalize(-at);
        if(dot(n,eye)<0.) n=-n;
        vec3 base=tint;
        #ifdef TILES
          // 青い屋根には、流れに沿った瓦の丸みと段をつける
          float roof=smoothstep(1.7,2.4,tint.b/max(.05,tint.r))*smoothstep(.2,.45,n.y);
          vec3 across=normalize(cross(n,vec3(0.,1.,0.)));
          bool wide=abs(own.x)>abs(own.z);
          float u=(wide?own.z:own.x)*3.4, v=(wide?abs(own.x):abs(own.z))*3.6, clear=clamp(1.5-fwidth(u)*2.2,0.,1.)*roof;
          n=normalize(n+across*cos(u*6.2832)*.4*clear);
          base*=1.-clear*(.34*smoothstep(.28,.5,abs(fract(u)-.5))+.16*smoothstep(.75,1.,fract(v)));
        #endif
        vec3 toMoon=normalize(vec3(moon.x*1.4,.75,-.5));
        float key=max(0.,dot(n,normalize(vec3(-.35,.55,.75)))), top=max(0.,n.y), rim=pow(1.-max(0.,dot(n,eye)),3.);
        vec3 light=${glsl(light.base)}+${glsl(light.key)}*key+${glsl(light.top)}*top;
        float fire=0.;
        for(int i=0;i<${count};i++){ vec3 d=fires[i]+vec3(0.,2.2,0.)-at; fire+=max(0.,.3+.7*dot(n,normalize(d)))/(1.+.3*dot(d,d)); }
        vec3 c=base*(light+${glsl(look.lamps.light, 1.95)}*fire*flicker+${glsl(light.top)}*storm.z*1.4);
        c+=${glsl(light.edge)}*rim*(.25+.75*max(0.,dot(n,toMoon)+.35))*.55;
        c*=mix(.62,1.,smoothstep(${FLOOR},${FLOOR}+1.6,at.y));
        #ifdef GLOW
          // 紙の灯り：中心ほど明るく、ふちは紙の色に沈む
          c=tint*mix(vec3(.86,.34,.12),vec3(1.04,.74,.36),pow(max(0.,dot(n,eye)),1.6))*(.94+.06*flicker);
        #endif
        float haze=smoothstep(24.,84.,-at.z)*.86;
        ${below ? '' : '//'}haze=max(haze,fade(${FLOOR}-4.5,${FLOOR}+3.,at.y)*.92*smoothstep(26.,36.,-at.z));
        #ifdef GLOW
          haze*=.5;
        #endif
        c=mix(c,air(.02),haze);
        #ifdef MIRROR
          float wave=texture2D(noise,hit.xz*.5).r;
          gl_FragColor=vec4(c,${(ground.mirror ?? 1).toFixed(2)}*(.24+.34*fade(-24.,-8.,hit.z))*(.45+1.1*wave)*exp(-(at.y-(${FLOOR}))*.13));
        #else
          gl_FragColor=vec4(c,1.);
        #endif
      }`,
  }); };
  // 逆さまの姿は、先に奥行きだけを描いて、重なった面が透けて見えないようにする
  const real = solid(false), tiled = solid(false, { tiles: true }), swaying = solid(false, { sway: true });
  const paper = solid(false, { glow: true }), paperReflected = solid(true, { glow: true });
  const hidden = solid(true, { colorWrite: false }), reflected = solid(true);
  const reflections: THREE.Object3D[] = [];

  /** 同じ形を並べる。mirror を付けると、床に映る逆さまの姿も描く。 */
  const row = (geometry: THREE.BufferGeometry, places: THREE.Matrix4[], mirror: boolean, face = real, order = ORDER.solid) => {
    const meshes: THREE.InstancedMesh[] = [];
    for (const [material, turn] of [[face, order], ...(mirror ? [[hidden, ORDER.mirrorDepth], [face === paper ? paperReflected : reflected, ORDER.mirror]] : [])] as [THREE.Material, number][]) {
      const mesh = own(new THREE.InstancedMesh(geometry, material, places.length));
      places.forEach((m, i) => mesh.setMatrixAt(i, m));
      add(mesh, turn);
      if (material !== face) reflections.push(mesh);
      meshes.push(mesh);
    }
    return meshes;
  };
  const pose = new THREE.Object3D();
  const put = (x: number, y: number, z: number, size: number | [number, number, number] = 1, turn = 0) => {
    pose.position.set(x, y, z);
    pose.rotation.set(0, turn, 0);
    if (typeof size === 'number') pose.scale.setScalar(size); else pose.scale.set(...size);
    pose.updateMatrix();
    return pose.matrix.clone();
  };
  const paint = (geometry: THREE.BufferGeometry, pick: (x: number, y: number, z: number) => number) => {
    const at = geometry.attributes.position, colors = new Float32Array(at.count * 3), c = new THREE.Color();
    for (let i = 0; i < at.count; i++) c.setHex(pick(at.getX(i), at.getY(i), at.getZ(i))).toArray(colors, i * 3);
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return own(geometry);
  };

  // ぐるりと囲む欄干
  if (look.rail) {
  const [wood, cap] = look.rail;
  const post = new THREE.LatheGeometry([[0, 0], [.2, 0], [.2, .1], [.13, .16], [.13, 1.12], [.2, 1.16], [.2, 1.26], [.15, 1.34], [.17, 1.46], [.09, 1.6], [0, 1.74]].map(([x, y]) => new THREE.Vector2(x, y)), 10);
  const posts: THREE.Matrix4[] = [];
  const POSTS = 52;
  for (let i = 0; i < POSTS; i++) {
    const a = (i + .5) / POSTS * Math.PI * 2;
    posts.push(put(Math.sin(a) * 21.2, FLOOR, CENTRE + Math.cos(a) * 21.2));
  }
  row(paint(post, (_, y) => y > 1.14 || y < .14 ? cap : wood), posts, true);
  const rail = new THREE.TorusGeometry(21.2, .085, 6, 104);
  rail.rotateX(Math.PI / 2);
  row(paint(rail, () => wood), [put(0, FLOOR + 1.0, CENTRE), put(0, FLOOR + .52, CENTRE)], true);
  }

  // ───────── 光るもの（炎・窓・にじみ・火の粉） ─────────
  const glowing = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } as const;
  const sprites = (points: Spot[], color: string, pulse: string) => {
    const geometry = own(new THREE.InstancedBufferGeometry());
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    geometry.setAttribute('spot', new THREE.InstancedBufferAttribute(new Float32Array(points.flat()), 4));
    geometry.instanceCount = points.length;
    return add(new THREE.Mesh(geometry, shader({
      ...glowing,
      vertexShader: `attribute vec4 spot; uniform float time; varying vec2 uvs; varying float power;
        void main(){ uvs=position.xy; vec3 p=spot.xyz; float id=float(gl_InstanceID), size=spot.w; power=1.; ${pulse}
          vec4 v=modelViewMatrix*vec4(p,1.); v.xy+=position.xy*size; gl_Position=projectionMatrix*v; }`,
      fragmentShader: `varying vec2 uvs; varying float power;
        void main(){ float d=length(uvs), a=max(0.,1.-d); gl_FragColor=vec4(${color}*(a*a*.75+a*a*a*a*.8)*power,1.); }`,
    })), 3);
  };
  /** 灯りのにじみ。床の下にも置いて、映り込みに見せる。 */
  const halo = (height: number, size: number) => {
    sprites(FIRES.map(p => [p.x, p.y + height, p.z, size]), glsl(look.lamps.light, .88), 'power=.62+.12*sin(time*7.+id*2.1)+.07*sin(time*13.+id*5.);');
    sprites(FIRES.map(p => [p.x, 2 * FLOOR - p.y - height * .85, p.z, size * .92]), glsl(look.lamps.light, .46), 'power=.4;').material.depthTest = false;
  };
  if (look.lamps.kind === 'brazier') {
    const { stone, flame } = look.lamps;
    const stand = new THREE.LatheGeometry([[0, 0], [.72, 0], [.72, .22], [.5, .3], [.34, .5], [.27, 1.1], [.36, 1.42], [.74, 1.6], [.8, 1.84], [.68, 1.86], [.5, 1.7], [0, 1.66]].map(([x, y]) => new THREE.Vector2(x, y)), 14);
    row(paint(stand, (x, y) => y > 1.55 && Math.abs(x) + y > 1.6 ? stone[1] : stone[0]), FIRES.map(p => put(p.x, p.y, p.z, 1.15)), true);
    const tongue = own(new THREE.LatheGeometry(Array.from({ length: 11 }, (_, i) => {
      const t = i / 10;
      return new THREE.Vector2(.5 * Math.sin(Math.PI * Math.min(1, t * 1.12 + .14)) * Math.pow(1 - t, .35) + .004, t * 2.1);
    }), 12));
    const flames = own(new THREE.InstancedMesh(tongue, shader({
      side: THREE.DoubleSide,
      vertexShader: `varying float up; uniform float time;
        void main(){ vec3 p=position; float id=float(gl_InstanceID), h=clamp(p.y/2.1,0.,1.);
          p.x+=h*h*(.2+.24*sin(time*8.+id*2.+p.y*2.6)); p.z+=h*h*.16*cos(time*6.4+id); p.y*=.9+.13*sin(time*9.+id*3.1);
          up=h; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.); }`,
      fragmentShader: `varying float up; void main(){ gl_FragColor=vec4(mix(mix(${glsl(flame[0])},${glsl(flame[1])},smoothstep(0.,.5,up)),${glsl(flame[2])},smoothstep(.4,1.,up)),1.); }`,
    }), count * 2));
    FIRES.forEach((p, i) => {
      flames.setMatrixAt(i * 2, put(p.x, p.y + 1.95, p.z, [1.35, 1.25, 1.35], i));
      flames.setMatrixAt(i * 2 + 1, put(p.x, p.y + 1.95, p.z + .12, [.85, .8, .85], i + 2));
    });
    add(flames, 1);
    halo(3.1, 3.5);
  } else if (look.lamps.kind === 'toro') {
    // 苔むした石灯籠。火袋だけが光る
    const { stone } = look.lamps;
    const body = new THREE.LatheGeometry([[0, 0], [.7, 0], [.66, .25], [.32, .36], [.26, 1.25], [.62, 1.45], [.62, 1.62], [.42, 1.64], [.42, 2.3], [.98, 2.28], [.9, 2.44], [.34, 2.86], [.12, 2.92], [.17, 3.08], [0, 3.26]].map(([x, y]) => new THREE.Vector2(x, y)), 6);
    row(paint(body, (_, y) => y > 2.27 ? stone[1] : stone[0]), FIRES.map((p, i) => put(p.x, p.y, p.z, 1.05, i)), true);
    row(paint(new THREE.CylinderGeometry(.45, .45, .5, 6, 1, true), () => 0xffffff), FIRES.map((p, i) => put(p.x, p.y + 2.07, p.z, 1.05, i)), true, paper);
    halo(2.1, 2.6);
  }
  const motes = look.motes;
  const embers = sprites(Array.from({ length: motes.count }, (_, i) => {
    const a = i * 2.39996, r = 5 + 16 * Math.sqrt((i + .5) / motes.count);
    return [Math.sin(a) * r, FLOOR, CENTRE - 4 + Math.cos(a) * r * .8, motes.size * (1 + (i % 4) / 3)] as Spot;
  }), glsl(motes.color), motes.path === 'fall' ? `float life=fract(id*.618+time*(.05+.03*fract(id*.37)));
      p.y+=10.5*(1.-life); p.x+=sin(time*.8+id)*1.4-life*3.; uvs.x/=.35+.65*abs(sin(time*2.+id*1.7)); power=1.5*smoothstep(0.,.1,life)*fade(.92,1.,life);`
  : motes.path === 'drift' ? `p.x+=2.2*sin(time*.31+id*1.3); p.y+=.8+3.4*fract(id*.618)+.7*sin(time*.6+id*2.); p.z+=1.6*cos(time*.27+id); power=2.*pow(.5+.5*sin(time*1.3+id*2.4),3.);`
  : `float life=fract(id*.618+time*(.035+.02*fract(id*.37)));
      p.y+=life*9.; p.x+=sin(time*.5+id)*1.1; power=1.6*smoothstep(0.,.15,life)*fade(.6,1.,life)*(.7+.3*sin(time*3.+id*4.));`);

  // 霧の帯。奥の山・舞台のふち・塔の足元の間に挟み、奥行きを出す
  const band = own(new THREE.PlaneGeometry(1, 1));
  const mists = [[0, FLOOR - 1.6, -36, 120, 7, .75], [8, FLOOR + 1.5, -50, 150, 10, .6], [0, FLOOR + .5, -31, 74, 3.6, .3]].map(([x, y, z, w, h, power], i) => {
    const mesh = add(new THREE.Mesh(band, shader({
      transparent: true, depthWrite: false, uniforms: { power: { value: power }, shift: { value: i * .37 } },
      vertexShader: 'varying vec2 uvs; void main(){ uvs=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 uvs; uniform sampler2D noise; uniform float time,power,shift;
        void main(){
          float n=texture2D(noise,vec2(uvs.x*1.3+time*.004+shift,uvs.y*.35+shift)).r*.6+texture2D(noise,vec2(uvs.x*3.7-time*.006,uvs.y*.8+shift)).r*.4;
          float a=smoothstep(.28,.7,n+.25-abs(uvs.y-.42)*.9)*smoothstep(0.,.3,uvs.y)*fade(.45,1.,uvs.y);
          gl_FragColor=vec4(mix(${glsl(look.mist[0])},${glsl(look.mist[1])},n),a*power*${look.mist[2].toFixed(2)});
        }`,
    })), 2);
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, 1);
    return mesh;
  });

  // ───────── Blender の部品（登場シーンと同じファイル） ─────────
  let closed = false;
  /** 画面の形で置き場所が変わる物。物の中での位置を覚えておき、まとめて動かす。 */
  const movable: { base: (compact: boolean) => THREE.Matrix4; mesh: THREE.InstancedMesh | THREE.Mesh; local?: THREE.Matrix4[] }[] = [];
  const arrange = () => {
    const spot = new THREE.Matrix4(), compact = camera.aspect < 1.45;
    for (const { base, mesh, local: inner } of movable) {
      const at = base(compact);
      if (inner && mesh instanceof THREE.InstancedMesh) {
        inner.forEach((m, i) => mesh.setMatrixAt(i, spot.multiplyMatrices(at, m)));
        mesh.instanceMatrix.needsUpdate = true;
      } else mesh.position.setFromMatrixPosition(at);
    }
  };
  const ticks: ((time: number) => void)[] = [];
  loadModel(guardianModelUrl(`stage-${look.from ?? model}`), ({ scene }) => {
    const parts: Record<string, THREE.BufferGeometry> = {};
    scene.traverse(node => {
      if (!(node instanceof THREE.Mesh)) return;
      for (const m of [node.material].flat()) m.dispose();
      if (closed || !look.parts.includes(node.name)) { node.geometry.dispose(); return; }
      node.geometry.computeVertexNormals();
      parts[node.name] = own(node.geometry);
    });
    // 部品が1つでも欠けていたら、空と床だけにする
    if (closed) return;
    if (look.parts.some(name => !parts[name])) { ready?.(); return; }
    look.build({
      parts, put, sprites, shader, own, add, paint, movable, storm: shared.storm.value, still,
      row: (geometry, places, { mirror = false, face = 'real', far = false } = {}) =>
        row(geometry, places, mirror, { real, tiled, swaying, paper }[face], far ? ORDER.far : ORDER.solid),
      tick: f => ticks.push(f),
    });
    arrange();
    ready?.();
  }, () => { if (!closed) ready?.(); }); // 部品が届かなくても、空と床だけで遊べる

  return {
    layout() {
      podium.layout();
      arrange();
      const framing = Math.tan(camera.fov * Math.PI / 360) / camera.zoom;
      const compact = camera.aspect < 1.45;
      // 月は太鼓とボスの間。縦画面では、もちとボスの間の空に上げる
      shared.moon.value.set(compact ? 0 : camera.aspect * framing * orb.x, compact && !orb.eclipse ? .2 : orb.y, 0);
      shared.moonSize.value = orb.size * (compact ? .82 : 1);
    },
    update(now, _peak, tier = 0) {
      if (!still) {
        // 長く遊んでも、時刻の桁が増えて動きがカクつかないよう一周させる
        const t = now / 1000 % 3600;
        shared.time.value = t;
        for (const f of ticks) f(t);
        shared.flicker.value = .92 + .06 * Math.sin(t * 7.3) + .05 * Math.sin(t * 12.1 + 1);
      }
      for (const mesh of reflections) mesh.visible = tier < (model==='kaguraou' ? 2 : 3);
      embers.visible = tier < 3 && !still;
      mists[2].visible = tier < 2;
    },
    dispose() {
      closed = true;
      camera.remove(venue);
      podium.dispose();
      for (const thing of trash) thing.dispose();
    },
  };
}
