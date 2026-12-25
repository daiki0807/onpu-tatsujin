// GLTFLoader keeps its own texture/material wiring. Node lacks a bitmap decoder;
// inspect the embedded PNG header here; the browser smoke test covers decoding.
import assert from 'node:assert/strict';
globalThis.self??=globalThis;
globalThis.createImageBitmap??=async blob=>{
  const b=Buffer.from(await blob.arrayBuffer());
  assert.equal(b.subarray(1,4).toString(),'PNG');
  assert.equal(b.subarray(12,16).toString(),'IHDR');
  return {width:b.readUInt32BE(16),height:b.readUInt32BE(20)};
};
