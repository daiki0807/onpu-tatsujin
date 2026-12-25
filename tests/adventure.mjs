// Run with node tests/adventure.mjs. No browser, network or permanent storage needed.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const {outputFiles}=await build({
  stdin:{contents:"export * from './src/game/adventure'; export {makeDrill} from './src/data/practiceCharts'",resolveDir:process.cwd()},
  bundle:true,format:'esm',write:false
});
const {adventureChart,listenChart,award,levelOf,missions,fresh,makeDrill}=
  await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
const base={score:65,maxScore:100,taps:0,rests:0,holds:[]};
let state=fresh();
for (let i=0;i<6;i++) {
  const chart=adventureChart(i);
  assert.equal(chart.totalBeats,24);
  for (const start of [0,12]) {
    const bar=b=>chart.blocks.filter(t=>t.startBeat>=b && t.startBeat<b+4);
    assert.equal(bar(start).reduce((sum,b)=>sum+b.durationBeats,0),4);
    assert.deepEqual(bar(start).map(t=>t.kind),bar(start+8).map(t=>t.kind));
  }
  assert.equal(award(state,{...base,chart,score:64}).next.cleared,i);
  const drill=makeDrill(chart,[{startBeat:8,grade:'miss'}]);
  assert.equal(drill.totalBeats,36);
  assert.equal(award(state,{...base,chart:drill}).next.cleared,i);
  state=award(state,{...base,chart}).next;
  assert.equal(state.cleared,i+1);
}
assert.equal(levelOf(1000),5);
const sample={...base,chart:listenChart(3),taps:8,rests:4,holds:[{goal:2,actual:.9},{goal:2,actual:2}]};
state=award({...fresh(),day:'2025-10-01',counts:[99,99,99,99,99]},sample).next;
assert.deepEqual(state.counts,[8,4,1,1,1]);
for(let i=1;i<5;i++) state=award(state,sample).next;
assert.equal(state.xp,80);
assert.equal(new Set(missions(state.day).map(m=>m.index)).size,3);
assert.equal(listenChart(4,['うん','タタ','タン','うん']).blocks[1].kind,'eighth_pair');
console.log('6 stages, drills, daily rollover, one-time bonuses and ear chart OK');
