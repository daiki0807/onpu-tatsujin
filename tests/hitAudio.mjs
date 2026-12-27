import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';

const {outputFiles} = await build({
  stdin:{contents:`
    export {soundEngine} from './src/audio/SoundEngine';
    export {sfxBank} from './src/audio/SfxBank';
  `,resolveDir:process.cwd()},
  bundle:true,format:'esm',write:false,
});
const {soundEngine:a,sfxBank} = await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));

// Measure the recording itself, independently of SoundEngine's playback rate.
const wav = readFileSync('public/sfx/marimba.wav');
assert.equal(wav.readUInt16LE(22),1);
assert.equal(wav.readUInt16LE(34),16);
assert.equal(wav.toString('ascii',36,40),'data');
const samples = wav.readUInt32LE(40)/2;
const hz = wav.readUInt32LE(24);
let peak = 0, power = 0;
function scan(from,to,step) {
  for (let f=from; f<=to; f+=step) {
    const coeff = 2*Math.cos(2*Math.PI*f/hz);
    let s=0,t=0;
    for (let i=Math.floor(hz/30); i<samples; i++) {
      const next = wav.readInt16LE(44+i*2) + coeff*s - t;
      t=s; s=next;
    }
    const p = s*s+t*t-coeff*s*t;
    if (p>power) {power=p;peak=f;}
  }
}
scan(100,1000,1);
scan(peak-1,peak+1,0.01);

const param=()=>({value:1,setValueAtTime(v){this.value=v},cancelScheduledValues(){},
  linearRampToValueAtTime(v){this.value=v},exponentialRampToValueAtTime(v){this.value=v}});
const nodes=[];
function node(kind) {
  const n={kind,frequency:param(),gain:param(),Q:param(),playbackRate:param(),
    connect(x){this.dest=x;return x},disconnect(){this.dest=null},
    start(t){this.startAt=t},stop(t){this.stopAt=t}};
  nodes.push(n);
  return n;
}
a.ctx={currentTime:1,sampleRate:hz,createGain:()=>node('gain'),createOscillator:()=>node('osc'),
  createBufferSource:()=>node('src'),createBiquadFilter:()=>node('filter'),
  createBuffer:(_,n)=>({getChannelData:()=>new Float32Array(n)})};
a.masterBus=node('dry');a.reverbSend=node('wet');
a.setInstrument('marimba');
a.playTaikoDon();
const fallback=nodes.find(n=>n.kind==='osc').frequency.value;
for(const id of ['taiko','clap','clap2','marimba']) sfxBank.buffers.set(id,{id});
a.playTaikoDon();
const recorded=nodes.find(n=>n.buffer?.id==='marimba');
const cents = 1200*Math.log2(peak*recorded.playbackRate.value/fallback);
const spreads={};
for(const instrument of ['taiko','clap','marimba']){
  a.setInstrument(instrument);
  nodes.length=0;
  for(let i=0;i<100;i++)a.playTaikoDon();
  const rates=nodes.filter(n=>n.kind==='src').map(n=>n.playbackRate.value);
  assert.equal(rates.length,100);
  spreads[instrument]=Math.max(...rates)-Math.min(...rates);
}
a.setInstrument('taiko');
nodes.length=0;
for(let i=1;i<=100;i++){
  a.playTaikoDon();
  a.playPerfectSparkle(i);
  if(i%5===0)a.playComboMilestone();
}
const created=nodes.length;
const sources=nodes.filter(n=>n.kind==='src');
const feedback=new Set(nodes.filter(n=>n.kind==='osc').map(n=>n.frequency.value));
nodes.length=0;
a.startHoldTone();
a.stopHoldTone(true);
a.playPerfectSparkle(2,true);
const holdCount=nodes.length;
const livePitch=nodes.find(n=>n.kind==='osc').frequency.value;
nodes.length=0;
a.playScheduledHoldDemo(3,1);
const demo=nodes.find(n=>n.kind==='osc');
console.log({peak,recordedHz:peak*recorded.playbackRate.value,fallback,cents,spreads,created,holdCount,livePitch,demoPitch:demo.frequency.value});
assert.ok(Math.abs(cents)<5);
assert.deepEqual(spreads,{taiko:0,clap:0,marimba:0});
assert.equal(sources.length,100);
assert.ok(created<=370);
assert.ok(holdCount<=6);
assert.equal(livePitch,demo.frequency.value);
assert.equal(demo.startAt,3);
assert.ok(Math.abs(demo.stopAt-4.03)<1e-6);
assert.ok(feedback.size<=2);
for(const src of sources){
  assert.equal(src.startAt,1);
  assert.equal(src.dest.gain.value,0.94);
  src.onended();
  assert.equal(src.dest,null);
}
