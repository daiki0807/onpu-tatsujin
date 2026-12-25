import * as THREE from 'three';

/** 色を濁らせずに、明るい所だけをやわらかく抑える。 */
export function prepareRenderer(renderer: THREE.WebGLRenderer) {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
}

/**
 * 金具や漆に映り込む「夜祭りの景色」。実際の舞台とは別に、光る板だけの
 * 小さな部屋を1回だけ描いて環境マップにする（毎コマの負担はない）。
 */
export function festivalEnvironment(renderer: THREE.WebGLRenderer, dark = false) {
  const room = new THREE.Scene();
  const trash: { dispose(): void }[] = [];
  const sky = new THREE.SphereGeometry(20, 24, 16);
  const top = new THREE.Color(dark?0x242037:0x3c2f63), middle = new THREE.Color(dark?0x56374f:0xb4684f), ground = new THREE.Color(dark?0x1b1028:0x2c1820);
  const colors = new Float32Array(sky.attributes.position.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < sky.attributes.position.count; i++) {
    const y = sky.attributes.position.getY(i) / 20;
    if (y > 0) c.copy(middle).lerp(top, Math.min(1, y * 2.6));
    else c.copy(middle).lerp(ground, Math.min(1, -y * 5));
    c.toArray(colors, i * 3);
  }
  sky.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const dome = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide });
  room.add(new THREE.Mesh(sky, dome));
  trash.push(sky, dome);

  const box = new THREE.BoxGeometry();
  const ball = new THREE.SphereGeometry(1, 12, 8);
  trash.push(box, ball);
  const lamp = (geo: THREE.BufferGeometry, color: number, power: number, at: [number, number, number], size: [number, number, number]) => {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power) });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(...at);
    mesh.scale.set(...size);
    mesh.lookAt(0, 0, 0);
    room.add(mesh);
    trash.push(mat);
  };
  lamp(box, 0xfff0d8, 9, [7, 12, 7], [7, 4, .2]);       // 手前上の大きな明かり
  lamp(box, dark?0xffab87:0xffc98a, 3.4, [-10, 6, 6], [2.4, 7, .2]);  // 左の屋台の明かり
  lamp(ball, dark?0xd4adff:0xcfdcff, dark?5.8:10, [8, 8, -13], [1.5, 1.5, 1.5]); // 月
  for (let i = 0; i < 9; i++) {                         // ぐるりと並ぶ提灯
    const a = (i / 9) * Math.PI * 2 + .3;
    lamp(ball, dark ? (i%2?0xf64a25:0xc81d43) : i % 2 ? 0xff7a2c : 0xffc24a, dark?3.8:9, [Math.cos(a) * 11, 3.6 + (i % 3) * .6, Math.sin(a) * 11], [.8, 1, .8]);
  }

  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(room, .015);
  pmrem.dispose();
  for (const item of trash) item.dispose();
  return target;
}

/**
 * 光を足しつつ、下の色も少し隠す重ね方。明るい革の上でも、判定の色
 * （黄・緑・赤）が白く飛ばない。シェーダー側は rgb に a を掛けて渡す。
 */
export const glowBlend = {
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
  blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
} as const;

/** 影を落とす光の範囲。太鼓・もち・ボスが入る大きさにしぼって、影をくっきりさせる。 */
export function castKeyShadow(light: THREE.DirectionalLight, halfWidth: number, size = 1536) {
  light.castShadow = true;
  light.shadow.mapSize.set(size, size);
  const cam = light.shadow.camera;
  cam.left = -halfWidth; cam.right = halfWidth;
  cam.top = halfWidth * .72; cam.bottom = -halfWidth * .72;
  cam.near = 1; cam.far = 22;
  light.shadow.bias = -.0006;
  light.shadow.normalBias = .028;
  light.shadow.radius = 3.2;
}

export function withShadow(root: THREE.Object3D, receive = true) {
  root.traverse(node => {
    if (node instanceof THREE.Mesh && !(node.material as THREE.Material).transparent) {
      node.castShadow = true;
      node.receiveShadow = receive;
    }
  });
}

/** 影だけが見える透明な床。縁は自然に消えるので、遠くの物の影は拾わない。 */
export function shadowCatcher(radius: number, opacity: number) {
  const material = new THREE.ShadowMaterial({ color: 0x0b0216, opacity, depthWrite: false, toneMapped: false });
  material.onBeforeCompile = shader => {
    shader.uniforms.reach = { value: radius };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float reach; varying vec2 fromCentre;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nfromCentre=position.xy/reach;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 fromCentre;')
      .replace('#include <tonemapping_fragment>', 'gl_FragColor.a*=1.-smoothstep(.72,1.,length(fromCentre));\n#include <tonemapping_fragment>');
  };
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(radius, 40), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;
  return mesh;
}

/** もち・ボスの足元。すぐ下の濃い影と、光の向きに伸びる影を重ねる。 */
export function footing(blob: THREE.Texture) {
  const root = new THREE.Group();
  root.rotation.x = .115; // 会場の床と同じ傾き
  const contact = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false, opacity: .8, toneMapped: false }),
  );
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = .004;
  root.add(contact, shadowCatcher(1, .5));
  return {
    root,
    place(at: THREE.Vector3, size: number, width: number) {
      root.position.copy(at);
      contact.scale.set(size * width, size * width * .9, 1);
      root.children[1].scale.setScalar(size * 4);
    },
  };
}
