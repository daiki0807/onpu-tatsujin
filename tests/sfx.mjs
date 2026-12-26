import assert from 'node:assert/strict';
import {build} from 'esbuild';
const {outputFiles}=await build({entryPoints:['src/audio/SfxBank.ts'],bundle:true,format:'esm',write:false});
const {sfxBank,SFX_IDS}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
// 本物のブラウザと同じく、start() の前の stop() は例外にする（ボス戦が真っ白になった原因）
const param=()=>({setValueAtTime(){},exponentialRampToValueAtTime(){}});
const made=[], gains=[];
const ctx={currentTime:1,
  createGain:()=>{ const g={gain:param(),connect(){},disconnect(){this.disconnected=true}};gains.push(g);return g; },
  createBufferSource(){
    const s={playbackRate:param(),connect(){},disconnect(){this.disconnected=true},started:false,stopped:0,
      start(){this.started=true},
      stop(at){ if(!this.started) throw new Error('InvalidStateError'); this.stopped=at; }};
    made.push(s); return s;
  },
  decodeAudioData:async()=>({duration:2})};
globalThis.document={baseURI:'http://localhost/'};
const requested=[];
globalThis.fetch=async(url)=>{
  requested.push(String(url));
  return {ok:true,arrayBuffer:async()=>new ArrayBuffer(8)};
};
assert.equal(sfxBank.play(ctx,{},'thunder',{maxDuration:1}),false);   // 読み込み前は合成音に任せる
sfxBank.preloadCore(ctx);
await new Promise(r=>setTimeout(r,20));
assert.equal(requested.filter(x=>x.includes('_finisher')).length,0,'menu never downloads all boss finishers');
sfxBank.preloadFinisher(ctx,'kaguraou');
sfxBank.preloadFinisher(ctx,'kaguraou');
await new Promise(r=>setTimeout(r,20));
assert.equal(requested.filter(x=>x.includes('_finisher')).length,1,'selected boss finisher loads once');
assert.ok(sfxBank.has('kaguraou_finisher'));
sfxBank.preloadAll(ctx);
await new Promise(r=>setTimeout(r,20));
const wavIds=['taiko','marimba','clap','clap2','dondon_finisher','nobiru_finisher','tatamaru_finisher','takoking_finisher','goro_finisher','ryuga_finisher','tsukikage_finisher','kaguraou_finisher'];
for(const id of SFX_IDS) {
  assert.ok(requested.includes('http://localhost/sfx/'+id+'.'+(wavIds.includes(id)?'wav':'mp3')),id+' extension');
}
for(const id of SFX_IDS) {
  const track=[];
  assert.equal(sfxBank.play(ctx,{},id,{atTime:3,maxDuration:.65,track}),true,id);
  assert.equal(track.length,1);
  assert.ok(Math.abs(track[0].stopped-3.67)<1e-9);
}
let disconnected=false;
assert.equal(sfxBank.play(ctx,{},'goro_finisher',{atTime:3},()=>{disconnected=true}),true);
assert.equal(made.at(-1).stopped,0,'do not schedule a stop on a full-length finisher');
assert.equal(disconnected,false);
made.at(-1).onended();
assert.equal(disconnected,true,'clean up when the full sample has actually ended');
assert.equal(made.at(-1).disconnected,true);
assert.equal(gains.at(-1).disconnected,true);
assert.equal(made.at(-1).onended,null);
console.log('SFX: all',SFX_IDS.length,'samples start before they are stopped');
