import assert from 'node:assert/strict';
import { build } from 'esbuild';

const {outputFiles}=await build({entryPoints:['src/game/modelPreload.ts'],bundle:true,format:'esm',write:false});
const {ModelByteCache,preloadModel,loadModel}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));

{
  let finish, calls=0;
  const cache=new ModelByteCache(32,3,()=>{calls++;return new Promise(r=>finish=r)});
  const first=cache.get('a');
  assert.equal(cache.get('a'),first,'selection and battle share the same in-flight body');
  await Promise.resolve();
  assert.equal(calls,1);
  const bytes=new ArrayBuffer(8);
  finish(bytes);
  assert.equal(await first,bytes);
  assert.equal(await cache.get('a'),bytes,'fully fetched body reused');
  assert.equal(calls,1);
}

{
  const requests=[];
  const cache=new ModelByteCache(12,3,async url=>{requests.push(url);return new ArrayBuffer(6)});
  const a=await cache.get('a');
  await cache.get('b');
  await cache.get('a'); // touch a, then c must evict b, not a
  await cache.get('c');
  assert.equal(await cache.get('a'),a);
  await cache.get('b');
  assert.deepEqual(requests,['a','b','c','b']);
  cache.forget('b',new ArrayBuffer(6));
  await cache.get('b');
  assert.equal(requests.length,4,'old parse failure cannot evict another buffer');
  cache.forget('b');
  await cache.get('b');
  assert.equal(requests.length,5);
}

{
  let count=0;
  const cache=new ModelByteCache(4,1,async ()=>{
    count++;
    if(count===1)throw Error('network');
    return new ArrayBuffer(8); // bigger than the entire cache
  });
  await assert.rejects(cache.get('bad'),/network/);
  await cache.get('bad');
  await cache.get('bad');
  assert.equal(count,3,'retry after failure, never retain an oversized model');
}

// Integration: valid GLB with an empty mesh-free scene; no WebGL or external
// resources needed. Verify a prefetched file is parsed separately for owners.
const makeGlb=json=>{
  const str=Buffer.from(json);
  const padded=Math.ceil(str.length/4)*4;
  const glb=Buffer.alloc(20+padded,0x20);
  glb.writeUInt32LE(0x46546c67,0);
  glb.writeUInt32LE(2,4);
  glb.writeUInt32LE(glb.length,8);
  glb.writeUInt32LE(padded,12);
  glb.writeUInt32LE(0x4e4f534a,16);
  str.copy(glb,20);
  return glb.buffer.slice(glb.byteOffset,glb.byteOffset+glb.byteLength);
};
const fixture=makeGlb(JSON.stringify({asset:{version:'2.0'},scenes:[{nodes:[0]}],nodes:[{name:'fixture'}],scene:0}));
globalThis.document={baseURI:'https://game.invalid/index.html'};
const used=new Map();
globalThis.fetch=async url=>{
  const attempt=(used.get(url)??0)+1;
  used.set(url,attempt);
  const body=url.includes('bad-header')&&attempt===1 ? new ArrayBuffer(4) :
    url.includes('bad-json')&&attempt===1 ? makeGlb('{oops') : fixture;
  return {ok:true,arrayBuffer:async()=>body};
};
const load=url=>new Promise((resolve,reject)=>loadModel(url,resolve,reject));

preloadModel('boss.glb?v=1');
const [a,b]=await Promise.all([load('boss.glb?v=1'),load('boss.glb?v=1')]);
assert.equal(used.get('https://game.invalid/boss.glb?v=1'),1);
assert.notEqual(a.scene,b.scene,'each entrance/arena owns a fresh parsed scene');
a.scene.children[0].position.x=3;
assert.equal(b.scene.children[0].position.x,0);
await load('boss.glb?v=2');
assert.equal(used.get('https://game.invalid/boss.glb?v=2'),1,'query versions stay distinct');

for(const file of ['bad-header.glb','bad-json.glb']){
  await assert.rejects(load(file));
  await load(file);
  assert.equal(used.get('https://game.invalid/'+file),2,'failed bodies are evicted and retried');
}

console.log('Model prefetch body sharing, bounded cache, retry, version URLs and independent GLB parse OK');
