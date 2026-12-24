/**
 * ボスの glb から、見た目に出ない細かい面を間引く。guardians.py で書き出したあとに使う。
 *   node tools/slim.mjs dondon nobiru ...
 * 残す頂点は元のままなので、材質の番号・毛の向き・陰の値は変わらない。
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier as S } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';

const ERROR = .004;  // 許すずれ（ボスの座標の長さ。身長が約4）
const GOLD = 1;       // tools/figure.py の KINDS の番号
const TYPES = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const WIDE = { SCALAR: 1, VEC3: 3, VEC4: 4 };
await S.ready;

for (const name of process.argv.slice(2)) {
  const path = new URL(`../public/${name}.glb`, import.meta.url);
  const file = readFileSync(path), size = file.readUInt32LE(12);
  const doc = JSON.parse(file.subarray(20, 20 + size)), bin = file.subarray(28 + size);
  if (doc.asset.extras?.slim) { console.log(name, 'は間引きずみ'); continue; }
  const read = i => {
    const a = doc.accessors[i], v = doc.bufferViews[a.bufferView], T = TYPES[a.componentType], n = v.byteStride ? v.byteStride / T.BYTES_PER_ELEMENT : WIDE[a.type]; // 向きは4つ組で並ぶ
    const step = v.byteStride ?? n * T.BYTES_PER_ELEMENT, out = new T(a.count * n);
    for (let k = 0; k < a.count; k++) {
      const at = (v.byteOffset ?? 0) + (a.byteOffset ?? 0) + k * step;
      out.set(new T(bin.buffer.slice(bin.byteOffset + at, bin.byteOffset + at + n * T.BYTES_PER_ELEMENT)), k * n);
    }
    return out;
  };
  const views = [], accessors = [], chunks = [];
  let length = 0, before = 0, after = 0;
  const put = (data, old, count, stride) => {
    const pad = -length & 3;
    chunks.push(Buffer.alloc(pad)); length += pad;
    const bytes = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
    views.push({ buffer: 0, byteOffset: length, byteLength: bytes.length, target: doc.bufferViews[old.bufferView].target, ...(stride && { byteStride: stride }) });
    chunks.push(bytes); length += bytes.length;
    const { byteOffset, ...rest } = old;
    accessors.push({ ...rest, bufferView: views.length - 1, count });
    return accessors.length - 1;
  };
  for (const mesh of doc.meshes) for (const prim of mesh.primitives) {
    const at = prim.attributes, pos = read(at.POSITION), normal = read(at.NORMAL), color = read(at.COLOR_0), skin = read(at._SKIN);
    const index = Uint32Array.from(read(prim.indices)), count = pos.length / 3;
    // 色か材質が変わる境目は動かさない
    const lock = new Uint8Array(count), look = new Float32Array(count * 7);
    for (let i = 0; i < count; i++) {
      for (let k = 0; k < 3; k++) { look[i * 7 + k] = normal[i * 4 + k] / 127; look[i * 7 + 3 + k] = color[i * 4 + k] / 65535; }
      look[i * 7 + 6] = skin[i * 4 + 1] / 255;
    }
    for (let i = 0; i < index.length; i += 3) {
      const t = index.subarray(i, i + 3);
      if (t.some(v => skin[v * 4] !== skin[t[0] * 4] || (skin[v * 4 + 3] > 0) !== (skin[t[0] * 4 + 3] > 0))) for (const v of t) lock[v] = 1;
    }
    // 顔の金色（角や飾り）は映り込みがゆがみやすいので、そのまま残す
    if (mesh.name === 'Face') for (let i = 0; i < count; i++) if (skin[i * 4] === GOLD) lock[i] = 1;
    const [slim] = S.simplifyWithAttributes(index, pos, 3, look, 7, [.03, .03, .03, .04, .04, .04, .01], lock, 0, ERROR, ['ErrorAbsolute']);
    before += index.length / 3; after += slim.length / 3;
    const place = new Int32Array(count).fill(-1), used = [];
    const next = slim.map(v => { if (place[v] < 0) { place[v] = used.length; used.push(v); } return place[v]; });
    for (const [key, id] of Object.entries(at)) {
      const old = doc.accessors[id], data = read(id), n = data.length / count, out = new data.constructor(used.length * n);
      used.forEach((v, i) => out.set(data.subarray(v * n, v * n + n), i * n));
      at[key] = put(out, old, used.length, key === 'NORMAL' ? 4 : 0);
      if (key === 'POSITION') for (const [bound, pick] of [['min', Math.min], ['max', Math.max]])
        accessors[at[key]][bound] = [0, 1, 2].map(k => { let r = out[k]; for (let i = k; i < out.length; i += 3) r = pick(r, out[i]); return r; });
    }
    const wide = used.length >= 65536, list = wide ? next : Uint16Array.from(next);
    prim.indices = put(list, { ...doc.accessors[prim.indices], componentType: wide ? 5125 : 5123 }, list.length);
  }
  chunks.push(Buffer.alloc(-length & 3)); length += -length & 3;
  Object.assign(doc, { accessors, bufferViews: views, buffers: [{ byteLength: length }] });
  doc.asset.extras = { slim: ERROR };
  let head = Buffer.from(JSON.stringify(doc));
  head = Buffer.concat([head, Buffer.alloc(-head.length & 3, 32)]);
  const u32 = (...v) => Buffer.from(Uint32Array.from(v).buffer);
  const out = Buffer.concat([u32(0x46546c67, 2, 28 + head.length + length, head.length, 0x4e4f534a), head, u32(length, 0x004e4942), ...chunks]);
  writeFileSync(path, out);
  console.log(name, before, '→', after, 'triangles', file.length >> 10, '→', out.length >> 10, 'KB');
}
