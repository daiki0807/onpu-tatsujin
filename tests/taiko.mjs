import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';
const {outputFiles}=await build({
  stdin:{contents:"export {strike,rebound} from './src/components/taikoModel'; export {makeSparks} from './src/components/sparks'; export {Group} from 'three';",resolveDir:process.cwd()},
  bundle:true,format:'esm',write:false,
});
const {strike,rebound,makeSparks,Group}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
const samples=[];
for (const hz of [20,30,60,90,120,144]) {
  const state={drumScaleY:.97,drumScaleVel:-.32};
  let peak=0;
  for(let frame=1;frame<=hz;frame++){
    peak=Math.max(peak,strike(frame/hz));
    rebound(state,1/hz);
  }
  assert.equal(peak,1);
  samples.push(state.drumScaleY);
}
assert.ok(Math.max(...samples)-Math.min(...samples)<1e-10);
assert.equal(strike(.32),0);
const scene=new Group();
const sparks=makeSparks(scene,40,.085);
for(let cycle=0;cycle<10;cycle++){
  for(let i=0;i<60;i++) sparks.emit(0xffffff,.5,0,0,0,0,1,0);
  sparks.update(.01);
  assert.equal(scene.children[0].count,40);
  sparks.update(.5);
  assert.equal(scene.children[0].count,0);
}
sparks.dispose();
assert.equal(scene.children.length,0);
const glb=readFileSync('public/taiko.glb');
const model=JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)));
assert.equal(model.meshes[0].primitives.length,5);
assert.equal(new Set(model.materials.map(m=>JSON.stringify(m.pbrMetallicRoughness.baseColorFactor))).size,5);
console.log('Taiko: 20–144 Hz strikes, rebound, particle reuse and GLB materials OK');
