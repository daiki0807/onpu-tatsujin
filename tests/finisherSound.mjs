import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';

const {outputFiles}=await build({stdin:{contents:`
  export {soundEngine} from './src/audio/SoundEngine';
  export {IMPACT_MS} from './src/game/finisher';
`,resolveDir:process.cwd()},bundle:true,format:'esm',write:false});
const {soundEngine,IMPACT_MS}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));

const durations={dondon:1.72,nobiru:1.72,tatamaru:1.96,takoking:2.42,goro:3.38,ryuga:2.46,tsukikage:2.44};
for(const [model,duration] of Object.entries(durations)){
  const wav=readFileSync(new URL(`../public/sfx/${model}_finisher.wav`,import.meta.url));
  assert.equal(wav.toString('ascii',0,4),'RIFF');
  assert.equal(wav.toString('ascii',8,12),'WAVE');
  assert.equal(wav.readUInt16LE(20),1);
  assert.equal(wav.readUInt16LE(22),1);
  const sampleRate=wav.readUInt32LE(24);
  assert.equal(sampleRate,44100);
  assert.equal(wav.readUInt16LE(34),16);
  assert.equal(wav.toString('ascii',36,40),'data');
  assert.equal(wav.readUInt32LE(40),wav.length-44);
  assert.equal((wav.length-44)/(2*sampleRate),duration);
  let peak=0,peakTime=0;
  for(let k=44;k<wav.length;k+=2){
    const sample=Math.abs(wav.readInt16LE(k));
    if(sample>peak){peak=sample;peakTime=(k-44)/(2*sampleRate);}
  }
  assert.ok(peak>0 && peak<32767);
  assert.ok(peakTime>=IMPACT_MS/1000 && peakTime<IMPACT_MS/1000+.080,model+' crest must match impact');
}

const param=()=>({setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}});
const starts=[];
const node=()=>({gain:param(),frequency:param(),connect(){},start(time){starts.push(time)},stop(){}});
const ctx={sampleRate:100,createGain:node,createOscillator:node,createBiquadFilter:node,
  createBufferSource:node,createBuffer:(c,n)=>({getChannelData:()=>new Float32Array(n)})};
const t=1,impact=t+IMPACT_MS/1000;
function fire(model,loaded){
  const calls=[],drums=[],bells=[];
  starts.length=0;
  soundEngine.cue=fn=>fn(ctx,t);
  soundEngine.connectOutput=()=>{};
  soundEngine.playTaikoDon=(...args)=>drums.push(args);
  soundEngine.playBellNote=(...args)=>bells.push(args);
  soundEngine.playSfx=(id,opts,wet)=>{
    calls.push({id,...opts,wet});
    return !id.endsWith('_finisher') || loaded;
  };
  soundEngine.playBossFinisher(model);
  assert.deepEqual(drums,[[t,false],[t+.065,true],[impact,true],[impact+.065,false]],model+' common drums');
  assert.equal(bells.length,7,model+' common chime');
  assert.deepEqual(starts,[t,impact],model+' common sub and noise');
  return calls;
}
const dondon=fire('dondon',true);
assert.deepEqual(dondon,[{id:'dondon_finisher',volume:1,rate:1,atTime:t,wet:.06}]);
const fallback=[
  {id:'swish',volume:.68,rate:.9,atTime:t,wet:.2},
  {id:'firework',volume:.96,rate:.96,atTime:impact-.02,wet:.38},
  {id:'boom',volume:.88,rate:.92,atTime:impact,wet:.32},
];
assert.deepEqual(fire('dondon',false),[...dondon,...fallback],'unavailable new sample falls back to old sounds');
assert.deepEqual(fire(undefined,true),fallback,'unspecified model keeps old fallback');
const existing={
  tatamaru:['swish','sword_slash','sword_slash','sword_slash_heavy','parry','boom'],
  nobiru:['spell','sword_draw','spell','boom'],
  takoking:['swish','wave','boom'],
  goro:['sword_draw','thunder','parry','boom'],
  tsukikage:['spell','gong','firework'],
  ryuga:['roar','sword_draw','gong','firework','boom'],
};
for(const [model,expected] of Object.entries(existing)){
  const dedicated={id:model+'_finisher',volume:1,rate:1,atTime:t,wet:.06};
  assert.deepEqual(fire(model,true),[dedicated],model+' plays full approved sample once at launch');
  assert.deepEqual(fire(model,false).map(x=>x.id),[dedicated.id,...expected],model+' legacy fallback');
}
assert.deepEqual(fire('unknown',true),fallback);
console.log('All seven finishers: synced WAV files, full-length playback, shared layers and legacy fallbacks OK');
