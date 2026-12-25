import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';

const {outputFiles}=await build({stdin:{contents:`
  export {soundEngine} from './src/audio/SoundEngine';
  export {sfxBank} from './src/audio/SfxBank';
  export {IMPACT_MS} from './src/game/finisher';
`,resolveDir:process.cwd()},bundle:true,format:'esm',write:false});
const {soundEngine,sfxBank,IMPACT_MS}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));

const durations={dondon:1.72,nobiru:1.72,tatamaru:1.96,takoking:2.42,goro:3.38,ryuga:2.46,tsukikage:2.44,kaguraou:3.10};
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

const param=()=>({value:1,setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}});
const starts=[];
const node=()=>({gain:param(),frequency:param(),connect(){},start(time){starts.push(time)},stop(){}});
const ctx={currentTime:1,sampleRate:100,createGain:node,createOscillator:node,createBiquadFilter:node,
  createBufferSource:node,createBuffer:(c,n)=>({getChannelData:()=>new Float32Array(n)})};
const t=ctx.currentTime,impact=t+IMPACT_MS/1000;
const out=node(), mix=[];
soundEngine.ctx=ctx;
soundEngine.output=out;
soundEngine.regularMix={gain:{value:1,cancelScheduledValues(){},setValueAtTime(){},
  linearRampToValueAtTime(v){mix.push(v);this.value=v}}};
const existing={
  dondon:['swish','firework','boom'],
  tatamaru:['swish','sword_slash','sword_slash','sword_slash_heavy','parry','boom'],
  nobiru:['spell','sword_draw','spell','boom'],
  takoking:['swish','wave','boom'],
  goro:['sword_draw','thunder','parry','boom'],
  tsukikage:['spell','gong','firework'],
  kaguraou:['roar','gong','boom'],
  ryuga:['roar','sword_draw','gong','firework','boom'],
};
function fire(model,loaded){
  const dedicated=[], legacy=[], drums=[], bells=[];
  starts.length=mix.length=0;
  soundEngine.cue=fn=>fn(ctx,t);
  soundEngine.connectOutput=()=>{};
  soundEngine.playTaikoDon=(...args)=>drums.push(args);
  soundEngine.playBellNote=(...args)=>bells.push(args);
  soundEngine.playSfx=(id)=>{legacy.push(id);return true};
  sfxBank.play=(context,dest,id,opts,onend)=>{
    assert.equal(context,ctx);
    assert.equal(dest,out,'dedicated WAV uses only dry output, bypassing normal mix + hall reverb');
    assert.equal(opts.rate,1);assert.equal(opts.atTime,t);assert.equal(opts.maxDuration,undefined);
    dedicated.push({id,onend});
    if(!loaded)return false;
    const source={disconnect(){this.disconnected=true},stop(){this.stopped=true}};
    opts.track.push(source);dedicated.at(-1).source=source;
    return true;
  };
  soundEngine.playBossFinisher(model);
  return {dedicated,legacy,drums,bells,starts:[...starts],mix:[...mix]};
}
for(const model of Object.keys(existing)){
  const {dedicated,legacy,drums,bells,starts,mix:levels}=fire(model,true);
  assert.deepEqual(dedicated.map(x=>x.id),[model+'_finisher']);
  assert.deepEqual([legacy,drums,bells,starts],[[],[],[],[]],model+' no layered samples, drums, chimes or synth sources');
  assert.deepEqual(levels,[0],model+' silences charge tails incl. reverb');
  soundEngine.playBossFinisher(model);assert.equal(dedicated.length,1,'duplicate trigger');
  assert.equal(soundEngine.finisherPlaying,true);
  let fired=0;
  soundEngine.afterFinisher(()=>++fired);
  assert.equal(fired,0,'results cue waits for actual audio completion');
  dedicated[0].onend();assert.equal(fired,1);
  assert.equal(soundEngine.finisherPlaying,false);assert.deepEqual(mix,[0,1]);
  dedicated[0].onend();assert.equal(fired,1);
}
for(const model of [...Object.keys(existing),'unknown',undefined]){
  const {dedicated,legacy,drums,bells,starts,mix:levels}=fire(model,false);
  assert.equal(dedicated.length,model in existing?1:0);
  assert.deepEqual(legacy,existing[model]??existing.dondon);
  assert.deepEqual(drums,[[t,false],[t+.065,true],[impact,true],[impact+.065,false]]);
  assert.equal(bells.length,7);assert.deepEqual(starts,[t,impact]);assert.deepEqual(levels,[]);
  assert.equal(soundEngine.finisherPlaying,false);
}
let stale=0;
const old=fire('goro',true).dedicated[0];
const cancel=soundEngine.afterFinisher(()=>stale++);cancel();
soundEngine.afterFinisher(()=>stale++);
soundEngine.stopFinisher();
assert.equal(old.source.disconnected,true);assert.equal(old.source.stopped,true);
assert.equal(soundEngine.finisherPlaying,false);assert.deepEqual(mix,[0,1]);
const next=fire('ryuga',true).dedicated[0];
old.onend();
assert.equal(soundEngine.finisherPlaying,true,'stale completion cannot interrupt new game');
assert.deepEqual(mix,[0]);assert.equal(stale,0);
const clear=soundEngine.afterFinisher(()=>stale++);clear();next.onend();assert.equal(stale,0);
soundEngine.afterFinisher(()=>++stale);assert.equal(stale,1,'normal results do not wait');
console.log('All eight finishers: isolated dry WAV, no duplicate/overlays, end/cancel and legacy fallback OK');
