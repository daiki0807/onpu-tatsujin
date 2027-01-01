import assert from 'node:assert/strict';
import {build} from 'esbuild';
const {outputFiles}=await build({
  stdin:{contents:`
    export * from './src/game/responseTiming';
    export * from './src/game/guardians';
    export * from './src/game/adventure';
    export * from './src/game/JudgeEngine';
    export * from './src/data/practiceCharts';
    export {SONG_CHARTS} from './src/data/songCharts';
    export {buildCustomStageChart} from './src/data/composeCodec';
  `,resolveDir:process.cwd()},
  plugins:[{name:'no-audio',setup(b){b.onLoad({filter:/SoundEngine\.ts$/},()=>({
    contents:'export const soundEngine=new Proxy({}, {get:()=>()=>{}})'
  }));}}],bundle:true,format:'esm',write:false
});
const {HANDOFF,turnAt,handoffStep,roundAt,guardians,adventureChart,listenChart,JudgeEngine,
  PRACTICE_CHARTS,makeDrill,SONG_CHARTS,buildCustomStageChart,getJudgeWindows,openingEarlySec}=await import(
  'data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
assert.deepEqual([...HANDOFF],['1','2','3','はい！']);
const practice=PRACTICE_CHARTS[0];
const drill=makeDrill(practice,[{startBeat:8,grade:'miss'}]);
const charts=[...PRACTICE_CHARTS,...Array.from({length:6},(_,i)=>adventureChart(i)),
 ...guardians.map(g=>g.chart),...[1,2,3].map(n=>listenChart(n)),listenChart(4,['タン','うん','タタ','タン']),drill];
for(const chart of charts){
  const listens=chart.banners.filter(b=>b.type==='listen');
  assert(listens.length>0);
  for(const [i,listen] of listens.entries()){
    const prep=turnAt(chart,listen.endBeat), play=turnAt(chart,listen.endBeat+4);
    assert.equal(prep.type,'prepare',chart.id);
    assert.equal(prep.startBeat,listen.endBeat);
    assert.equal(prep.endBeat,prep.startBeat+4);
    assert.equal(play.type,'play');
    assert.equal(play.startBeat,prep.endBeat);
    assert.equal(handoffStep(play,play.startBeat),undefined);
    assert.equal(roundAt(chart,play.startBeat),i+1);
    const bar=t=>chart.blocks.filter(b=>b.startBeat>=t.startBeat && b.startBeat<t.endBeat)
      .map(b=>[b.startBeat-t.startBeat,b.durationBeats,b.kind]);
    assert.deepEqual(bar(prep),[]);
    assert.deepEqual(bar(play),bar(listen));
    for(const tempo of [1,.8]){
      const e=new JudgeEngine(chart,tempo),spb=e.secPerBeat;
      for(const offset of [0,1,2,3,3.6]){
        const beat=prep.startBeat+offset;
        assert.equal(handoffStep(turnAt(chart,beat),beat),Math.floor(offset));
        e.handlePressDown(beat*spb);
        e.handlePressUp(beat*spb+.001);
      }
      const first=e.targets.find(t=>t.startBeat===play.startBeat);
      assert(first && !first.isTeacher);
      assert.equal(e.score,0); assert.equal(first.status,'pending');
      const down=play.startBeat*spb;
      if(first.action!=='rest')e.handlePressDown(down);
      if(first.action==='hold')e.handlePressUp(down+first.durationBeats*spb);
      if(first.action==='rest')e.update(down+first.durationBeats*spb);
      assert.equal(first.grade,'perfect',chart.id+' downbeat');
      const next=e.targets.find(t=>t.startBeat>first.startBeat && !t.isTeacher);
      const prev=[...e.targets].reverse().find(t=>t.startBeat<first.startBeat && !t.isTeacher);
      const spacing=Math.min(first.durationBeats,next?next.startBeat-first.startBeat:Infinity,prev?first.startBeat-prev.startBeat:Infinity)*spb;
      const {perfectSec,goodSec}=getJudgeWindows('easy',spacing,first.action==='hold'?first.durationBeats*spb:Infinity);
      const openSec=openingEarlySec({perfectSec,goodSec});
      for(const early of [.00023,perfectSec*.9,perfectSec+.001,openSec-.001,openSec+.001,goodSec+.001]){
        const edge=new JudgeEngine(chart,tempo);
        const note=edge.targets.find(t=>!t.isTeacher && t.startBeat===play.startBeat);
        edge.handlePressDown(down-early);
        const accepts=early<=openSec && note.action!=='rest';
        assert.equal(note.status,accepts?(note.action==='hold'?'holding':'judged'):'pending');
        if(accepts){
          if(note.action==='hold')edge.handlePressUp(down+note.durationBeats*spb);
          assert.equal(note.grade,early<=perfectSec?'perfect':'good');
        } else {
          assert.equal(edge.score,0);
          if(note.action==='rest'){
            edge.handlePressDown(down);
            assert.equal(note.grade,'miss','rest penalty only from actual downbeat');
          }
        }
      }
    }
  }
}
for(const chart of [...SONG_CHARTS,buildCustomStageChart({bpm:100,measures:[['Q','Q','Q','Q']]})]){
  assert(!chart.banners?.some(b=>b.type==='prepare'),chart.id+' continuous chart');
}
console.log(charts.length+' charts: every handoff exactly 4 unscored beats. Songs and custom rhythm uninterrupted.');
