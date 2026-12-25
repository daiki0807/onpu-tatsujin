// GLTFLoader keeps its own texture/material wiring. Node lacks a bitmap decoder;
// inspect embedded PNG and lossless WebP headers here; the browser smoke test covers decoding.
import assert from 'node:assert/strict';
globalThis.self??=globalThis;
globalThis.createImageBitmap??=async blob=>{
  const b=Buffer.from(await blob.arrayBuffer());
  if(b.subarray(0,4).toString()==='RIFF'){
    assert.equal(b.subarray(8,12).toString(),'WEBP');
    let i=12;
    while(i+8<=b.length){
      const type=b.subarray(i,i+4).toString(),n=b.readUInt32LE(i+4);
      if(type==='VP8L'){
        assert.equal(b[i+8],0x2f);const bits=b.readUInt32LE(i+9);
        return {width:(bits&16383)+1,height:((bits>>>14)&16383)+1};
      }
      i+=8+n+(n%2);
    }
    assert.fail('Expected a lossless WebP image');
  }
  assert.equal(b.subarray(1,4).toString(),'PNG');
  assert.equal(b.subarray(12,16).toString(),'IHDR');
  return {width:b.readUInt32BE(16),height:b.readUInt32BE(20)};
};
