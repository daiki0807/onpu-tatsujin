import './helpers/pngBitmap.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';

const {outputFiles}=await build({stdin:{contents:`
  export * from './src/game/entrance'; export {guardians} from './src/game/guardians';
  export {playEntrance} from './src/audio/entranceSound';
`,resolveDir:process.cwd()},bundle:true,format:'esm',write:false});
const {entrances,playRange,markSeen,resetSeen,cameraAt,stampTimes,guardians,playEntrance}=
  await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));

// 開いたばかり（時刻0）の AudioContext の代わり。過去や不正な時刻を渡すと、本物と同じように失敗する
function fakeAudio() {
  const when=t=>{ assert(Number.isFinite(t) && t>=0,'sound scheduled at '+t); starts.push(t); };
  const starts=[];
  const param=()=>({value:0,setValueAtTime:(v,t)=>when(t),linearRampToValueAtTime:(v,t)=>when(t),
    exponentialRampToValueAtTime:(v,t)=>{ assert(v>0); when(t); }});
  const node=()=>({gain:param(),frequency:param(),detune:param(),Q:param(),connect:x=>x,start:when,stop:when});
  return {starts,currentTime:0,sampleRate:100,createGain:node,createOscillator:node,createBiquadFilter:node,
    createBufferSource:node,createBuffer:(c,n)=>({getChannelData:()=>new Float32Array(n)})};
}

const needs={
  dondon:['Ground','Shard0','Shard11','GlowCrack','Torch','Banner','Hall'],
  nobiru:['Chochin','Frame','House','Path'],
  tatamaru:['Bamboo','CutLow','CutTop','GlowSlash','Ground','Shuriken'],
  takoking:['Wave','Tentacle','TentacleL','Torii','Reef'],
  goro:['Cloud','GlowBolt0','GlowBolt1','Castle','Drum'],
  tsukikage:['GlowMoon','Gate','Floor'],
  ryuga:['Cloud','Segment','GlowFlame','Peaks','Temple'],
};
assert.deepEqual(Object.keys(entrances).sort(),guardians.map(g=>g.model).sort());
for(const g of guardians){
  const e=entrances[g.model];
  // 長さと、名前を読む時間
  assert(e.length>=3.8 && e.length<=4.6,g.name+' length');
  const stamps=stampTimes(g.model,g.name);
  assert.equal(stamps.length,[...g.name].length);
  assert(Math.abs(stamps[0]-e.hit)<1e-9);
  assert(e.length-stamps.at(-1)>=1,g.name+' name must stay readable');
  assert(e.length-e.hit>=1.4);
  // 点滅：明るさの急変は0.5秒以上あける
  for(let i=1;i<e.flashes.length;i++) assert(e.flashes[i]-e.flashes[i-1]>=.5,g.name+' flashes too close');
  // カメラ：時刻順で、全時刻で有限。途中のカット以外は飛ばない
  assert.equal(e.shots[0].t,0);
  for(let i=1;i<e.shots.length;i++) assert(e.shots[i].t>e.shots[i-1].t);
  const cuts=e.shots.filter(s=>s.cut).map(s=>s.t);
  let last;
  for(let t=0;t<=e.length;t+=1/120){
    const c=cameraAt(g.model,t);
    assert([...c.p,...c.l,c.f,c.s].every(Number.isFinite));
    if(last && !cuts.some(x=>x>t-1/120-1e-9 && x<=t+1e-9))
      assert(Math.hypot(...c.p.map((v,i)=>v-last.p[i]))<.6,g.name+' camera jumps at '+t.toFixed(2));
    last=c;
  }
  assert(cameraAt(g.model,e.hit+.4).s>.3,'boss must make room for the name');
  for(const c of e.cues) assert(c.at>=0 && c.at<e.length,g.name+' cue '+c.kind);
  // 初回は全編、再挑戦は短縮、動きを減らす設定では静止
  resetSeen();
  assert.deepEqual(playRange(g.model,false),{from:0,to:e.length,still:false});
  markSeen(g.model);
  const again=playRange(g.model,false);
  assert(again.from<e.hit && again.from>e.hit-.3 && again.to-again.from<=1.6 && again.to-again.from>=1.2);
  const still=playRange(g.model,true);
  assert(still.still && still.from>e.hit && still.to-still.from===1.5);
  // 音：初回・短縮版・静止版のどこから始めても鳴らせ
  for(const range of [{from:0,to:e.length},again,still]) {
    const audio=fakeAudio();
    playEntrance(audio,{},e.cues,stampTimes(g.model,g.name),range.from);
    assert(audio.starts.length>0);
  }
  // Blenderの部品
  const data=readFileSync(new URL('../public/stage-'+g.model+'.glb',import.meta.url));
  assert(data.length<(g.model==='kaguraou'?3.6*1024*1024:300*1024),g.name+' stage exceeds budget');
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer,'');
  if(g.model==='kaguraou'){
    const prop=scene.getObjectByName('Drum');assert(prop);
    let pieces=0,mapped=0;
    prop.traverse(o=>{if(o.isMesh){pieces++; assert(o.material.isMeshStandardMaterial); if(o.material.map && o.material.normalMap) mapped++;}});
    assert(pieces>=8 && mapped>=7,'original textured lacquered drum + stand');
  }else for(const n of needs[g.model]) assert(scene.getObjectByName(n)?.geometry?.attributes.color,g.name+' lacks '+n);
  console.log(g.name,e.length+'s','name@'+e.hit,data.length,'bytes');
}
