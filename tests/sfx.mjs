import assert from 'node:assert/strict';
import {build} from 'esbuild';
const {outputFiles}=await build({entryPoints:['src/audio/SfxBank.ts'],bundle:true,format:'esm',write:false});
const {sfxBank,SFX_IDS}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
// 本物のブラウザと同じく、start() の前の stop() は例外にする（ボス戦が真っ白になった原因）
const param=()=>({setValueAtTime(){},exponentialRampToValueAtTime(){}});
const made=[];
const ctx={currentTime:1,
  createGain:()=>({gain:param(),connect(){}}),
  createBufferSource(){
    const s={playbackRate:param(),connect(){},started:false,stopped:0,
      start(){this.started=true},
      stop(at){ if(!this.started) throw new Error('InvalidStateError'); this.stopped=at; }};
    made.push(s); return s;
  },
  decodeAudioData:async()=>({duration:2})};
globalThis.document={baseURI:'http://localhost/'};
globalThis.fetch=async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(8)});
assert.equal(sfxBank.play(ctx,{},'thunder',{maxDuration:1}),false);   // 読み込み前は合成音に任せる
sfxBank.preloadAll(ctx);
await new Promise(r=>setTimeout(r,20));
for(const id of SFX_IDS) {
  const track=[];
  assert.equal(sfxBank.play(ctx,{},id,{atTime:3,maxDuration:.65,track}),true,id);
  assert.equal(track.length,1);
  assert.ok(Math.abs(track[0].stopped-3.67)<1e-9);
}
console.log('SFX: all',SFX_IDS.length,'samples start before they are stopped');
