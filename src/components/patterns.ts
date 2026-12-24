import * as THREE from 'three';

const SIZE = 256;

/** つなぎ目のない模様の画像。計算に時間がかかるので、中身は最初の1回だけ作って使い回す。 */
function tiling(draw: (data: Uint8Array) => void, anisotropy = 1) {
  let pixels: Uint8Array<ArrayBuffer> | undefined;
  return () => {
    if (!pixels) draw(pixels = new Uint8Array(SIZE * SIZE * 4));
    const map = new THREE.DataTexture(pixels, SIZE, SIZE);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.magFilter = THREE.LinearFilter;
    map.generateMipmaps = true;
    map.anisotropy = anisotropy;
    map.needsUpdate = true;
    return map;
  };
}

/** 輪郭のつながる雲の模様。1枚を拡大・縮小して重ね、空・雲海・霧・石の目・布の目に使い回す。 */
export const cloudNoise = tiling(data => {
  const rand = (x: number, y: number, s: number) => {
    const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
    return v - Math.floor(v);
  };
  const layer = (x: number, y: number, cells: number, s: number) => {
    const u = x / SIZE * cells, v = y / SIZE * cells, i = Math.floor(u), j = Math.floor(v);
    const f = u - i, g = v - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g);
    const p = i % cells, q = j % cells, p1 = (p + 1) % cells, q1 = (q + 1) % cells;
    return THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(rand(p, q, s), rand(p1, q, s), a),
      THREE.MathUtils.lerp(rand(p, q1, s), rand(p1, q1, s), a), b);
  };
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    let v = 0, amp = .5;
    for (let o = 0; o < 5; o++) { v += amp * layer(x, y, 4 << o, o); amp *= .5; }
    const i = (y * SIZE + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = 255 * v / .97;
    data[i + 3] = 255;
  }
}, 4);

/** 毛の1本ずつの高さ(R)、明るさ(G)、束のうねり(B・A)。 */
export const strands = tiling(data => {
  const cell = 4, cells = SIZE / cell;
  const rand = (x: number, y: number, s: number) => {
    const v = Math.sin(((x + cells) % cells) * 127.1 + ((y + cells) % cells) * 311.7 + s * 74.7) * 43758.5453;
    return v - Math.floor(v);
  };
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const u = x / cell, v = y / cell, p = Math.floor(u), q = Math.floor(v), at = (y * SIZE + x) * 4;
    let high = 0, tone = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = p + i, cy = q + j;
      const d = Math.hypot(u - cx - .2 - .6 * rand(cx, cy, 1), v - cy - .2 - .6 * rand(cx, cy, 2));
      const h = (.55 + .45 * rand(cx, cy, 3)) * (1 - d / .78);
      if (h > high) { high = h; tone = rand(cx, cy, 4); }
    }
    const a = x / SIZE * Math.PI * 2, b = y / SIZE * Math.PI * 2;
    data[at] = 255 * high;
    data[at + 1] = 255 * tone;
    data[at + 2] = 127 + 63 * (Math.sin(3 * a + 2 * Math.sin(2 * b)) + Math.sin(5 * b - 4 * a));
    data[at + 3] = 127 + 63 * (Math.sin(4 * b + 2 * Math.sin(3 * a)) + Math.sin(5 * a + 3 * b));
  }
});
