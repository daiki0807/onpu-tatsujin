// 音声・描画・入力配送の時刻が異なる場合も、同じ打点は同じ判定になる。
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const {outputFiles}=await build({
  stdin:{contents:`
    export * from './src/game/guardians';
    export * from './src/game/JudgeEngine';
    export {PlaybackClock} from './src/game/playbackClock';
    export {PRACTICE_CHARTS} from './src/data/practiceCharts';
    export {SONG_CHARTS} from './src/data/songCharts';
    export {adventureChart,listenChart} from './src/game/adventure';
    export {soundEngine} from './src/audio/SoundEngine';
  `,resolveDir:process.cwd()},
  plugins:[{name:'no-audio',setup(b) {
    b.onLoad({filter:/SoundEngine\.ts$/},()=>({
      contents:`export const soundEngine={
        calls:[],sparks:[],playTaikoDon(...a){this.calls.push(['tap',...a])},
        playScheduledHoldDemo(...a){this.calls.push(['hold',...a])},
        playPerfectSparkle(...a){this.sparks.push(a)},playComboMilestone(){},startHoldTone(){},stopHoldTone(){},playRestOops(){}
      }`
    }));
  }}],bundle:true,format:'esm',write:false
});
const {guardians,judgeFight,JudgeEngine,PlaybackClock,getJudgeWindows,openingEarlySec,soundEngine,PRACTICE_CHARTS,SONG_CHARTS,adventureChart,listenChart}=
  await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));

/** 入力時刻と配送時刻を分離。描画は独立した15〜60fps。offsetは補正後に残るズレ。 */
function perform(chart,mode,offset,skip=()=>false,{tempo=1,fps=60,dispatchDelay=0}={}) {
  const engine=new JudgeEngine(chart,tempo,{},mode);
  const spb=engine.secPerBeat;
  const events=engine.targets.filter(t=>!t.isTeacher && t.action!=='rest' && !skip(t)).flatMap(t=>{
    const first=t.startBeat===0 || chart.banners?.some(b=>b.type==='play' && b.startBeat===t.startBeat);
    const down=t.startBeat*spb+(first?Math.max(0,offset):offset), length=t.durationBeats*spb;
    return [[down,'handlePressDown'],[down+(t.action==='hold'?length*.97:Math.min(.025,length*.3)),'handlePressUp']];
  }).sort((a,b)=>a[0]-b[0]);
  const frameGap=1/fps;
  const grace=dispatchDelay ? .08 : 0;
  let i=0,frame=-1;
  while(frame<(chart.totalBeats+1)*spb){
    const next=events[i];
    if(next && next[0]+dispatchDelay<=frame){
      engine[next[1]](next[0]); i++;
    } else {
      engine.update(frame,grace);
      frame+=frameGap;
    }
  }
  return engine;
}
const missed=e=>e.targets.filter(t=>!t.isTeacher && t.grade==='miss');

const charts=[...guardians.map(g=>g.chart),...PRACTICE_CHARTS,...Array.from({length:6},(_,i)=>adventureChart(i)),
  ...[1,2,3].map(i=>listenChart(i)),listenChart(4,['タン','うん','タタ','タン']),...SONG_CHARTS];
for(const chart of charts) for(const mode of ['easy','normal']) for(const tempo of [1,.8]) for(const offset of [-.04,0,.04]) {
  const reference=perform(chart,mode,offset,()=>false,{tempo});
  assert.equal(missed(reference).length,0,chart.id+' '+mode+' '+offset+'s');
  const delayed=perform(chart,mode,offset,()=>false,{tempo,fps:15,dispatchDelay:.065});
  const grades=e=>e.targets.filter(t=>!t.isTeacher).map(t=>t.grade);
  assert.deepEqual(grades(delayed),grades(reference),chart.id+' delayed dispatch');
  assert.equal(delayed.score,reference.score,chart.id+' delayed score');
  const g=guardians.find(g=>g.chart.id===chart.id);
  if(g) assert(judgeFight(g,reference.targets,true).won,chart.id+' win');
}

const moon=guardians.find(g=>g.model==='tsukikage');
const secret=guardians.find(g=>g.secretBoss);
for(const g of [moon,secret]){
  // 1音抜けた後も正確な打点は次の音に入り、失敗は1音に留まる。
  const first=perform(g.chart,'easy',0).targets.find(t=>!t.isTeacher && t.kind==='sixteenth_quad');
  const e=perform(g.chart,'easy',0,t=>t.id===first.id,{fps:15,dispatchDelay:.065});
  assert.deepEqual(missed(e).map(t=>t.id),[first.id]);
}

function simple(kinds,bpm=116){
  const definitions={
    Q:['quarter',1],R:['quarter_rest',1],H:['half',2],E:['eighth_pair',1],
    r:['eighth_rest',.5],e:['eighth_single',.5],S:['sixteenth_quad',1]
  };
  let beat=0;
  const blocks=[...kinds].map(k=>{
    const [kind,durationBeats]=definitions[k];
    const block={kind,durationBeats,startBeat:beat,guideText:k};
    beat+=durationBeats;
    return block;
  });
  return {...secret.chart,id:'test',formBeat:undefined,banners:undefined,blocks,totalBeats:beat,bpm};
}
// 2秒間の長押し。進捗は全コマで更新し、進捗だけのために譜面を描き直さない。
for(const isTeacher of [false,true]){
  const chart=simple('H',60);
  chart.blocks[0].isTeacher=isTeacher;
  const engine=new JudgeEngine(chart,1,{},'normal');
  if(!isTeacher) engine.handlePressDown(0);
  for(let frame=0;frame<=120;frame++){
    assert.equal(engine.update(frame/60),frame===120 || (isTeacher && frame===0));
    assert.equal(engine.targets[0].holdProgress,frame/120);
  }
  assert.equal(engine.targets[0].grade,'perfect');
  assert.equal(engine.score,isTeacher?0:100);
}
const tap=e=>e.handlePressDown.bind(e);
const spb=60/116;
for(const mode of ['easy','normal']){
  const {perfectSec,goodSec}=getJudgeWindows(mode,spb*.25);
  const n=spb*.25;
  for(const sign of [-1,1]) for(const [d,expected] of [[perfectSec,'perfect'],[perfectSec+.001,'good'],[goodSec,'good'],[goodSec+.001,'miss']]){
    const e=new JudgeEngine(simple('SS'),1,{},mode);
    tap(e)(n+sign*d);
    e.update(n+goodSec+.09);
    assert.equal(e.targets[1].grade,expected,mode+' signed boundary '+sign+' '+d);
  }
  {
    const e=new JudgeEngine(simple('S'),1,{},mode);
    tap(e)(-openingEarlySec({perfectSec,goodSec})-.001);
    assert.equal(e.score,0);
    tap(e)(-.00023);
    assert.equal(e.targets[0].grade,'perfect','continuous chart first onset tolerates tiny early clock rounding');
  }
  {
    const e=new JudgeEngine(simple('S'),1,{},mode);
    tap(e)(0);
    tap(e)(.005);
    tap(e)(n);
    assert.equal(e.targets[0].grade,'perfect');
    assert.equal(e.targets[1].grade,'perfect');
    assert.equal(e.targets[2].status,'pending','duplicate cannot advance to next note');
  }
  {
    const e=new JudgeEngine(simple('S'),1,{},mode);
    // input arrived after a frame would have expired its real time, but is still in bounded grace.
    e.update(n+goodSec+.04,.08);
    tap(e)(n+goodSec-.005);
    assert.equal(e.targets[1].grade,'good');
    assert.equal(e.targets[0].grade,'miss');
    assert.equal(e.combo,1,'older miss precedes next hit');
    e.update(2*n+goodSec+.081,.08);
    assert.equal(e.targets[2].grade,'miss');
  }
  {
    const e=new JudgeEngine(simple('S'),1,{},mode);
    e.update(n+goodSec+.19,.25);
    tap(e)(n+goodSec-.005);
    assert.equal(e.targets[1].grade,'good','adaptive hitch grace preserves original correct timestamp');
    e.update(2*n+goodSec+.551,1);
    assert.equal(e.targets[2].grade,'miss','grace remains bounded to 550ms');
  }
  {
    const e=new JudgeEngine(simple('SrQ'),1,{},mode);
    for(let i=0;i<4;i++) if(i!==3) tap(e)(i*n);
    tap(e)(spb); // a true rest start cannot be absorbed by the missed sixteenth
    assert.equal(e.targets[3].grade,'miss');
    assert.equal(e.targets[4].grade,'miss','rest failed at exact onset');
  }
  {
    const e=new JudgeEngine(simple('rQ'),1,{},mode);
    const early=spb*.5-getJudgeWindows(mode,spb*.5).goodSec+.00001;
    tap(e)(early);
    assert.equal(e.targets[0].grade,'perfect');
    assert.equal(e.targets[1].grade,'good','early but valid next tap is not a rest miss');
  }
  {
    const e=new JudgeEngine(simple('R'),1,{},mode);
    e.update(spb-.041,.08);
    assert.equal(e.targets[0].status,'pending');
    e.update(spb+.03,.08);
    tap(e)(spb-.005);
    assert.equal(e.targets[0].grade,'miss','late-dispatched strike inside a rest is still a miss');
  }
  for(const [ratio,grade] of [[.69,'miss'],[.7,'good'],[.84,'good'],[.85,'perfect'],[1,'perfect']]){
    const e=new JudgeEngine(simple('H'),1,{},mode);
    tap(e)(0);e.handlePressUp(2*spb*ratio);
    assert.equal(e.targets[0].grade,grade,mode+' hold '+ratio);
    const boss=guardians.find(g=>g.model==='nobiru');
    assert.equal(judgeFight(boss,e.targets,true).hits,grade==='miss'?0:1,'boss agrees with popup grade');
  }
  const late=new JudgeEngine(simple('H'),1,{},mode);
  const start=.1;
  tap(late)(start);
  late.update(2*spb+.081,.08);
  const manual=new JudgeEngine(simple('H'),1,{},mode);
  tap(manual)(start);manual.handlePressUp(2*spb+.07);
  assert.equal(late.targets[0].grade,manual.targets[0].grade,'hold expiry order does not alter grade');
  assert.equal(late.targets[0].heldBeats,manual.targets[0].heldBeats);
}

{
  const e=new JudgeEngine(secret.chart,1);
  for(const turn of secret.chart.banners.filter(b=>b.type!=='play')){
    for(let beat=turn.startBeat;beat<turn.endBeat;beat+=.25)tap(e)(beat*e.secPerBeat);
  }
  assert.equal(e.score,0);
  assert.equal(e.extraTaps,0,'listening, preparation and transform are not extras');
  assert(e.targets.filter(t=>!t.isTeacher).every(t=>t.status==='pending'),'teacher, prep and transform unscored');
}

{
  soundEngine.calls.length=0;
  const engine=new JudgeEngine(secret.chart,1);
  const start=10;
  const cues=engine.targets.filter(t=>t.isTeacher && t.action!=='rest');
  for(let audio=start-.12;audio<start+secret.chart.totalBeats*engine.secPerBeat;audio+=.025)
    engine.scheduleTeacherAudio(start,audio,audio+.12);
  // simulate a dropped drawing frame across the entire first bar
  engine.update(4*engine.secPerBeat);
  assert.equal(soundEngine.calls.length,cues.length);
  assert.deepEqual(soundEngine.calls.map(c=>c[1]),cues.map(t=>start+t.startBeat*engine.secPerBeat));
  assert(soundEngine.calls.some(c=>c[0]==='hold'));
  assert(soundEngine.calls.every((c,i)=>i===0||c[1]>soundEngine.calls[i-1][1]),'scheduled teacher notes have distinct times');
  soundEngine.calls.length=0;
  const delayed=new JudgeEngine(secret.chart,1);
  delayed.scheduleTeacherAudio(start,start+3,start+3.12);
  delayed.update(3);
  assert(soundEngine.calls.every(c=>Number.isFinite(c[1]) && c[1]>=start+2.97),'no replay of overdue demo as a clump');
}


for(const mode of ['easy','normal']){
  const {perfectSec,goodSec}=getJudgeWindows(mode,1);
  assert.equal(perfectSec,mode==='easy'?.070:.050);
  assert.equal(goodSec,mode==='easy'?.180:.140);
  for(const sign of [-1,1]){
    for(const [delta,grade,points] of [[perfectSec,'perfect',100],[perfectSec+.001,'good',60],[goodSec,'good',60]]){
      const e=new JudgeEngine(simple('QQQ',60),1,{},mode);
      tap(e)(1+sign*delta);
      assert.equal(e.targets[1].grade,grade);
      assert.equal(e.latestPopup.outcome,'hit');
      assert.equal(e.latestPopup.grade,grade);
      assert(Math.abs(e.latestPopup.timingOffsetMs-sign*delta*1000)<1e-6);
      assert.equal(e.score,points,'valid offset only gets the intended grade');
      assert.equal(e.extraTaps,0);
    }
    const e=new JudgeEngine(simple('QQQ',60),1,{},mode);
    assert.deepEqual(e.visualTimingWindow(1),{perfectSec,goodSec});
    const openSec=openingEarlySec({perfectSec,goodSec});
    assert.deepEqual(e.visualTimingWindow(-openSec+.001),{perfectSec,goodSec:openSec});
    assert.equal(e.visualTimingWindow(-openSec-.001),undefined);
    tap(e)(1+sign*(goodSec+.001));
    assert.equal(e.latestPopup.outcome,'extra');
    assert.equal(e.latestPopup.grade,'miss');
    assert.equal(e.latestPopup.text,sign<0?'はやすぎ':'おそすぎ');
    assert.equal(e.score,0);
    assert.equal(e.extraTaps,1);
    assert.equal(e.targets[1].status,'pending','invalid strike must not consume a real note');
    e.update(2+goodSec+.001);
    assert.equal(e.targets[1].grade,'miss');
  }
}
{
  const e=new JudgeEngine(simple('QQQ',60),1);
  tap(e)(0);tap(e)(.01);
  assert.equal(e.score,100);assert.equal(e.combo,0);
  assert.equal(e.latestPopup.outcome,'extra');
  assert.equal(e.latestPopup.text,'もう たたいたよ');
  assert.equal(e.latestPopup.grade,'miss');
  assert.equal(e.latestPopup.timingOffsetMs,10);
  assert.equal(e.targets[1].status,'pending');
  tap(e)(.5);
  assert.equal(e.latestPopup.text,'よぶんな音');
  assert.equal(e.latestPopup.timingOffsetMs,undefined);
  assert.equal(e.score,100);assert.equal(e.combo,0);assert.equal(e.extraTaps,2);
  tap(e)(1);tap(e)(2);e.update(4);
  const r=e.buildResultData();
  assert.equal(r.score,r.maxScore); // accepted strikes count, extras do not subtract points
  assert.equal(r.extraTaps,2);assert.equal(r.perfectCount,3);assert.equal(r.missCount,0);
  assert.equal(r.maxCombo,2,'extra strike interrupts a perfect-looking combo');
  assert.deepEqual(r.timing,{early:0,late:0,onTime:3,meanAbsOffsetMs:0,sampleCount:3});
}
{
  const e=new JudgeEngine(simple('QQQQ',60),1);
  tap(e)(0);tap(e)(.005);tap(e)(.96);tap(e)(2.02);e.update(5);
  assert.deepEqual(e.buildResultData().timing,{early:1,late:1,onTime:1,meanAbsOffsetMs:20,sampleCount:3});
}
{
  const e=new JudgeEngine(simple('QRQ',60),1);
  tap(e)(0);tap(e)(1);tap(e)(1.1);tap(e)(2);e.update(4);
  assert.equal(e.targets[1].grade,'miss');assert.equal(e.extraTaps,1);
  assert.equal(judgeFight(guardians[0],e.targets,true).damage,1);
  assert.equal(e.buildResultData().missCount,1,'extra repeats do not multiply the rest miss');
  assert.equal(e.buildResultData().timing.sampleCount,2,'rests and extras not treated as successful strike timing');
}
for(const [length,grade] of [[.69,'miss'],[.7,'good'],[1,'perfect']]){
  const startHits=[],completed=[];
  const e=new JudgeEngine(simple('H',60),1,{onHit:g=>startHits.push(g),onHoldComplete:g=>completed.push(g)});
  soundEngine.sparks.length=0;
  tap(e)(0);
  assert.deepEqual(startHits,['neutral']);
  assert.equal(e.latestPopup.outcome,'hold-start');
  assert.equal(e.targets[0].grade,undefined,'hold onset has no premature success grade');
  assert.equal(e.score,0);
  e.handlePressUp(2*length);
  assert.equal(e.targets[0].grade,grade);
  assert.deepEqual(completed,grade==='miss'?[]:[grade]);
  assert.equal(soundEngine.sparks.length,grade==='perfect'?1:0);
}
{
  // Every correct strike plus one deliberate duplicate: all valid hits may
  // score, but the result must not look like a clean combo.
  const e=new JudgeEngine(simple('SS'),1);
  for(const t of e.targets){
    const at=t.startBeat*e.secPerBeat;
    tap(e)(at);tap(e)(at+.005);
  }
  e.update(3*e.secPerBeat);
  const r=e.buildResultData();
  assert.equal(r.perfectCount,8);assert.equal(r.score,800);
  assert.equal(r.extraTaps,8);assert.equal(r.maxCombo,1);
}
{
  // Indiscriminate rapid pressing during the secret boss will also strike
  // actual rests and fail sustained notes, unlike the authored rhythm.
  const e=new JudgeEngine(secret.chart,1);
  for(const turn of secret.chart.banners.filter(b=>b.type==='play')){
    for(let sec=turn.startBeat*e.secPerBeat;sec<turn.endBeat*e.secPerBeat;sec+=.025){
      e.update(sec);tap(e)(sec);e.handlePressUp(sec+.01);
    }
  }
  e.update((secret.chart.totalBeats+1)*e.secPerBeat);
  const r=e.buildResultData();
  assert(r.extraTaps>100);
  assert(!r.fight.won && r.fight.ko);
  assert(r.score<r.maxScore);
  console.log('God boss 40 taps/sec spam:',r.extraTaps+' extras',r.fight.damage+' failed blocks',r.score+'/'+r.maxScore);
}
console.log(charts.length+' charts: symmetric timing, 15/60fps identical score, bounded late input, nonoverlapping denser notes, truthful hold/rest, scheduled demos, separate extra taps and exact timing feedback OK');

for(const mode of ['easy','normal']){
  for(const offset of [-.2,.2]){
    const e=new JudgeEngine(simple('QQQ',60),1,{},mode);
    e.handlePressDown(1+offset);
    assert.equal(e.score,0,'visibly distant note must not be accepted');
    assert.equal(e.latestPopup.outcome,'extra');
  }
}


// Exercise the actual path from native event through the frame history to
// judgement. The 15fps simulation above feeds already-converted timestamps.
function laneTime(at,frameAgeMs,dispatchMs=0) {
  const ctx={currentTime:10+at-frameAgeMs/1000,state:'running'};
  const clock=new PlaybackClock(ctx);
  clock.now(1000-frameAgeMs);
  ctx.currentTime=10+at+dispatchMs/1000;
  if(dispatchMs) clock.now(1000+dispatchMs);
  return clock.laneEvent(1000,1000+dispatchMs)-10;
}
for(const mode of ['easy','normal']){
  for(const boss of [moon,secret]) for(const age of [0,16,33,50,70,100,120,251]){
    const e=new JudgeEngine(boss.chart,1,{},mode);
    const second=e.targets.find(t=>!t.isTeacher && t.kind==='sixteenth_quad' && t.subIndex===1);
    const at=second.startBeat*e.secPerBeat;
    e.handlePressDown(at-e.secPerBeat*.25);
    e.handlePressDown(laneTime(at,age,65));
    assert.equal(second.grade,'perfect',boss.model+' exact hit, frame age '+age);
    assert.equal(e.extraTaps,0);
    assert(Math.abs(second.hitOffsetMs)<1e-6,'native input must not round to the previous frame');
    e.handlePressDown(laneTime(at+.005,age+5,65));
    assert.equal(e.extraTaps,1,'duplicate still rejected');
    assert.equal(e.targetMap.get(second.visualId+'-2').status,'pending');
  }
  for(const ratio of [.69,.7,.84,.85]){
    const e=new JudgeEngine(simple('H',60),1,{},mode);
    e.handlePressDown(laneTime(0,80));
    e.handlePressUp(laneTime(2*ratio,120));
    assert.equal(e.targets[0].grade,ratio<.7?'miss':ratio<.85?'good':'perfect');
  }
  const e=new JudgeEngine(simple('QRQ',60),1,{},mode);
  e.handlePressDown(laneTime(1,100));
  assert.equal(e.targets[1].grade,'miss','rest start is still a rest during a hitch');
  e.handlePressDown(laneTime(2.2,160));
  assert.equal(e.extraTaps,1,'stale frame cannot save a late strike');
  assert.equal(e.targets[2].status,'pending');
}
console.log('Lane clock and judge: dense boss strikes, duplicates, releases, rests and late inputs OK');

// Full handoffs, including the first strike (perform() clamps early openings).
// A queued tap must survive whether it arrives before or after the recovery frame.
for (const g of guardians) for (const mode of ['easy','normal']) {
  const turns = g.chart.banners.filter(b => b.type === 'play');
  for (const turn of turns) {
    for (const age of [33.62,33.63,34,35,35.01]) {
      const e = new JudgeEngine(g.chart,1,{},mode);
      const note = e.targets.find(t => !t.isTeacher && t.startBeat === turn.startBeat);
      if (!note || note.action === 'rest') continue;
      const at = note.startBeat * e.secPerBeat;
      e.handlePressDown(laneTime(at - .020,age,65));
      if (note.action === 'hold') e.handlePressUp(at + note.durationBeats * e.secPerBeat);
      assert.equal(note.grade,'perfect',g.model+' opening '+note.startBeat+' age '+age);
    }
  }
  for (const gap of [300,385,450]) for (const frameFirst of [true,false]) {
    const e = new JudgeEngine(g.chart,1,{},mode);
    const first = e.targets.find(t => !t.isTeacher && t.action !== 'rest');
    const start = first.startBeat * e.secPerBeat;
    const ctx = {currentTime:10+start-.005,state:'running'};
    const clock = new PlaybackClock(ctx);
    e.update(clock.now(995)-10,clock.dispatchGraceSec);
    ctx.currentTime += gap/1000;
    const recover = () => e.update(clock.now(995+gap)-10,clock.dispatchGraceSec);
    if (frameFirst) recover();
    e.handlePressDown(clock.laneEvent(1000,995+gap)-10);
    if (!frameFirst) recover();
    if (first.action === 'hold') e.handlePressUp(start + first.durationBeats * e.secPerBeat);
    assert.equal(first.grade,'perfect',g.model+' queued input '+gap);
    assert.equal(e.extraTaps,0);
  }
}

// 自分の番からお手本に移るとき：お手本の1拍目に合わせた少し早い打音は、休符の失敗にも余分な音にもしない。
for (const g of guardians) for (const mode of ['easy','normal']) for (const turn of g.chart.banners.filter(b=>b.type==='play')) {
  const spb=new JudgeEngine(g.chart,1,{},mode).secPerBeat, end=turn.endBeat*spb;
  const lastOf=e=>e.targets.filter(t=>!t.isTeacher && t.startBeat>=turn.startBeat && t.startBeat<turn.endBeat).at(-1);
  for (const early of [.02,.08]) {
    const e=new JudgeEngine(g.chart,1,{},mode), last=lastOf(e);
    if(last.action==='hold') continue;
    if(last.action==='tap') { e.handlePressDown(last.startBeat*spb); e.handlePressUp(last.startBeat*spb+.01); }
    if(last.action==='tap' && end-early-last.startBeat*spb<=getJudgeWindows(mode,last.durationBeats*spb).goodSec) continue;
    const before=e.combo;
    e.handlePressDown(end-early);
    assert.equal(e.extraTaps,0,g.model+' turn end '+early);
    assert(e.combo>=before);
    e.update(end+.2);
    assert.equal(last.grade,'perfect',g.model+' last of turn '+early);
  }
  const e=new JudgeEngine(g.chart,1,{},mode), last=lastOf(e);
  if(last.action==='rest') {
    e.handlePressDown((last.startBeat+.5)*spb);
    assert.equal(last.grade,'miss','休符のまんなかは これまでどおり失敗');
  }
}
console.log('Play to listen handoff: early demo-beat taps are neutral, mid-rest taps still miss');
