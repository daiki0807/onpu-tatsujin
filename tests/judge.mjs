// 演奏が一定に遅れる（音の遅れ・タッチの遅れ）・早まる・1音抜けるときの判定
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const {outputFiles}=await build({
  stdin:{contents:`
    export * from './src/game/guardians';
    export * from './src/game/JudgeEngine';
  `,resolveDir:process.cwd()},
  plugins:[{name:'no-audio',setup(b) {
    b.onLoad({filter:/SoundEngine\.ts$/},()=>({
      contents:'export const soundEngine=new Proxy({}, {get:()=>()=>{}})'
    }));
  }}],bundle:true,format:'esm',write:false
});
const {guardians,judgeFight,JudgeEngine}=
  await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));

/** 60fpsで進めながら、すべての音符を offset 秒ずらして叩く。skip が true を返す音は叩かない。 */
function perform(chart,mode,offset,skip=()=>false) {
  const engine=new JudgeEngine(chart,1,{},mode);
  const spb=engine.secPerBeat;
  const events=engine.targets.filter(t=>!t.isTeacher && t.action!=='rest' && !skip(t)).flatMap(t=>{
    // The handoff is unscored through its final beat. Other notes still allow early hits.
    const first = chart.banners?.some(b=>b.type==='play' && b.startBeat===t.startBeat);
    const down=t.startBeat*spb+(first?Math.max(0,offset):offset), length=t.durationBeats*spb;
    return [[down,'handlePressDown'],[down+(t.action==='hold'?length*.97:Math.min(.05,length*.4)),'handlePressUp']];
  }).sort((a,b)=>a[0]-b[0]);
  for(let now=-1,i=0;now<(chart.totalBeats+1)*spb;now+=1/60) {
    while(i<events.length && events[i][0]<=now) { engine[events[i][1]](events[i][0]); i++; }
    engine.update(now);
  }
  return engine;
}
const missed=e=>e.targets.filter(t=>!t.isTeacher && t.grade==='miss');

for(const g of guardians) for(const mode of ['easy','normal']) for(const offset of [-.08,0,.08,.12]) {
  const e=perform(g.chart,mode,offset);
  const label=`${g.name} ${mode} ${offset*1000}ms`;
  assert.equal(missed(e).length,0,label+' でミスが出ない');
  assert.ok(judgeFight(g,e.targets,true).won,label+' で勝てる');
}

// タカタカの1音目だけ抜かしたとき、失敗は1つだけで、あとの音へ広がらない
const moon=guardians.find(g=>g.model==='tsukikage');
const first=perform(moon.chart,'easy',0).targets.find(t=>!t.isTeacher && t.kind==='sixteenth_quad');
assert.equal(missed(perform(moon.chart,'easy',0,t=>t.id===first.id)).length,1);

console.log('judge ok');
