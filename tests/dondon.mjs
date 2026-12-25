import assert from 'node:assert/strict';
import { build } from 'esbuild';

const {outputFiles}=await build({
  stdin:{contents:`
    export * from './src/game/dondon';
    export * from './src/game/JudgeEngine';
    export * from './src/game/adventure';
  `,resolveDir:process.cwd()},
  plugins:[{name:'no-audio',setup(b) {
    b.onLoad({filter:/SoundEngine\.ts$/},()=>({
      contents:'export const soundEngine=new Proxy({}, {get:()=>()=>{}})'
    }));
  }}],bundle:true,format:'esm',write:false
});
const {dondonChart,beanBeats,battle,JudgeEngine,award,fresh}=
  await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
assert.equal(dondonChart.totalBeats,56);
assert.deepEqual([...beanBeats],[23,40,42,53,54]);
for(const scale of [1,.8]) {
  for(const mode of ['easy','normal']) {
    for(const play of ['idle','correct','every','oops']) {
      const engine=new JudgeEngine(dondonChart,scale,{},mode);
      for(let i=0;i<dondonChart.totalBeats;i++) {
        const t=i*engine.secPerBeat;
        engine.update(t);
        if(dondonChart.banners.some(b=>b.type==='play' && i>=b.startBeat && i<b.endBeat) && play!=='idle' && (!beanBeats.has(i)||play==='every'||play==='oops')) {
          engine.handlePressDown(t+(beanBeats.has(i)&&play==='oops'?.3:0));
          engine.handlePressUp(t+.35);
        }
        engine.update(t+engine.secPerBeat-.01);
      }
      const r=engine.buildResultData();
      assert.equal(r.taps,play==='idle'?0:11);
      assert.equal(r.rests,play==='correct'||play==='idle'?5:0);
      assert.equal(battle(r.taps,r.rests,true).won,play==='correct');
      assert.equal(award(fresh(),r).next.cleared,0);
      if(r.drill) assert.equal(r.drill.original,dondonChart);
    }
  }
}
assert.equal(battle(6,5,false).won,false);
assert.equal(battle(6,5,true).hp,0);
assert.equal(battle(5,5,true).won,false);
console.log('Dondon: 4 turns, 2 tempos, 2 judge modes, guards, misses, idle and map isolation OK');
