import assert from 'node:assert/strict';
import {build} from 'esbuild';

const {outputFiles} = await build({
  stdin:{contents:`
    export {PadContacts} from './src/game/PadContacts';
    export {guardians,judgeFight} from './src/game/guardians';
    export {JudgeEngine} from './src/game/JudgeEngine';
    export {soundEngine} from './src/audio/SoundEngine';
    export {sfxBank} from './src/audio/SfxBank';
  `,resolveDir:process.cwd()}, bundle:true,format:'esm',write:false
});
const {PadContacts,guardians,judgeFight,JudgeEngine,soundEngine:a,sfxBank} =
  await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));

// Use the actual sound scheduler, recording only the Web Audio source starts.
const starts=[];
const param=()=>({value:1,setValueAtTime(){},cancelScheduledValues(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}});
const node=()=>({frequency:param(),playbackRate:param(),gain:param(),connect(){},stop(){},
  start(t){if(this.buffer) starts.push(t)}});
a.ctx={currentTime:0,createGain:node,createOscillator:node,createBufferSource:node};
a.masterBus=node();a.reverbSend=node();sfxBank.buffers.set('taiko',{});

function run(g,mode) {
  const e=new JudgeEngine(g.chart,1,{},'normal'),contacts=new PadContacts();
  const targets=e.targets.filter(t=>!t.isTeacher);
  const beat=e.secPerBeat*1000;
  function down(id,ms) {
    a.ctx.currentTime=ms/1000;
    contacts.down(id,ms,t=>{
      const before=e.latestPopup;
      a.withPlayerHit(t,()=>e.handlePressDown(t/1000));
      return e.latestPopup!==before && e.latestPopup?.outcome==='hold-start';
    });
  }
  function up(id,ms) {
    a.ctx.currentTime=ms/1000;
    contacts.up(id,ms,t=>e.handlePressUp(t/1000));
  }
  if(mode==='anchor')down(0,targets[0].startBeat*beat-350);
  for(const t of targets){
    if(t.action==='rest') continue;
    const at=t.startBeat*beat;
    e.update(at/1000,.1);
    down(1,at);
    if(mode==='double')down(2,at+3);
    const end=at+(t.action==='hold' && mode!=='anchor'?t.durationBeats*beat*.97:35);
    up(1,end);
    if(mode==='double')up(2,end+3);
  }
  e.update(g.chart.totalBeats*e.secPerBeat+.5,.1);
  const holds=targets.filter(t=>t.action==='hold');
  return {extras:e.extraTaps,score:e.score,maxCombo:e.maxCombo,won:judgeFight(g,e.targets,true).won,
    holds:holds.length,falseHolds:holds.filter(t=>t.grade!=='miss').length};
}

let total=0,falseHolds=0,extras=0;
for (const g of guardians) {
  const single=run(g,'single'),double=run(g,'double'),anchor=run(g,'anchor');
  total+=anchor.holds; falseHolds+=anchor.falseHolds; extras+=double.extras;
  assert.ok(single.won,g.model);
  assert.deepEqual(double,single,g.model+' overlapping 3ms contacts');
  assert.equal(anchor.falseHolds,0,g.model+' unrelated resting finger');
}
console.log({bosses:guardians.length,total,falseHolds,extras});

// Ignore stale releases, but keep independent alternating strikes and keys.
for(const [owner,other] of [[1,2],['KeyF','KeyJ'],[1,'KeyJ']]){
  const c=new PadContacts(),log=[];
  const down=(id,ms,hold=false)=>c.down(id,ms,t=>{log.push(t);return hold});
  const up=(id,ms)=>c.up(id,ms,t=>log.push(-t));
  down(owner,100,true);down(other,103);up(other,120);
  down(other,200);up(other,220);up(owner,500);up(owner,501);
  assert.deepEqual(log,[100,200,-500]);
  down(owner,600);down(other,730,true);up(owner,735);up(other,1040);
  assert.deepEqual(log.slice(3),[600,730,-1040]);
  c.clear();down(owner,1100,true);c.clear();up(owner,1450);
  assert.equal(log.at(-1),1100);
}

// Two or more distinct sixteenths arrive at the same audio quantum.
// Only the replayed attacks are moved. Normal playing stays immediate.
for (const g of guardians.filter(g=>g.chart.blocks.some(b=>b.kind==='sixteenth_quad'))) {
  const e=new JudgeEngine(g.chart,1,{},'normal');
  const notes=e.targets.filter(t=>!t.isTeacher && t.kind==='sixteenth_quad').slice(0,2);
  assert.equal(notes.length,2);
  const first=notes[0].startBeat*e.secPerBeat;
  a.ctx.currentTime=first+.2;
  starts.length=0;
  for(const n of notes){
    const t=n.startBeat*e.secPerBeat;
    a.withPlayerHit(t*1000,()=>e.handlePressDown(t));
    e.handlePressUp(t+.01);
    assert.equal(n.grade,'perfect');
  }
  assert.equal(starts[0],a.ctx.currentTime);
  assert.ok(Math.abs(starts[1]-starts[0]-.032)<1e-8);
  console.log(g.model,'batched attacks separated by',Math.round((starts[1]-starts[0])*1000),'ms');
}
a.ctx.currentTime=120;
starts.length=0;
for(let i=0;i<4;i++) a.withPlayerHit(120000+i*129,()=>a.playTaikoDon());
assert.deepEqual(starts.map(t=>Math.round((t-120)*1000)),[0,32,64,96]);
a.playTaikoDon(121,true);
a.playTaikoDon();
assert.deepEqual(starts.slice(-2),[121,120]);
for(let i=0;i<100;i++){
  a.ctx.currentTime=130+i*.129;
  a.withPlayerHit(a.currentTime*1000,()=>a.playTaikoDon());
  assert.equal(starts.at(-1),a.currentTime);
}
