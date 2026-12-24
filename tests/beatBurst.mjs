import assert from 'node:assert/strict';
import {build} from 'esbuild';

const {outputFiles}=await build({
  stdin:{contents:`
    export {makeBeatBurst} from './src/components/beatBurst';
    export {JudgeEngine} from './src/game/JudgeEngine';
    export {PRACTICE_CHARTS} from './src/data/practiceCharts';
    export {Group} from 'three';
  `,resolveDir:process.cwd()},
  plugins:[{name:'silent',setup(b){
    b.onLoad({filter:/SoundEngine\.ts$/},()=>({contents:'export const soundEngine=new Proxy({},{get:()=>()=>{}})'}));
  }}],bundle:true,format:'esm',write:false,
});
const {makeBeatBurst,Group,JudgeEngine,PRACTICE_CHARTS}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
const group=new Group();
const fx=makeBeatBurst(group);
const [mesh]=group.children;
for(const tier of [0,1,2,3]){
  for(let i=0;i<80;i++){
    fx.hit(i%2?.68:-.68,i<10?'release':['perfect','rest','good','release'][i%4],i);
    fx.update(1/60,true,tier);
    assert(mesh.visible);
    for(const key of ['centerKind','sizeAngle','colorAlpha']){
      const a=mesh.geometry.getAttribute(key);
      assert(a.count>=mesh.geometry.instanceCount);
      assert(a.array.every(Number.isFinite));
    }
  }
}
for(let j=0;j<45;j++)fx.update(1/60,false,0);
assert.equal(mesh.visible,false);
fx.dispose();
assert.equal(group.children.length,0);

// Success feedback once, whether the player releases or the note ends automatically.
for(const mode of ['early','complete','auto']){
  let finished=0;
  const engine=new JudgeEngine(PRACTICE_CHARTS[0],1,{onHoldComplete:()=>finished++},'normal');
  const hold=engine.targets.find(n=>!n.isTeacher && n.action==='hold');
  const start=hold.startBeat*engine.secPerBeat, duration=hold.durationBeats*engine.secPerBeat;
  engine.handlePressDown(start);
  if(mode==='auto')engine.update(start+duration+.01);
  engine.handlePressUp(start+duration*(mode==='early'?.28:1));
  engine.update(start+duration+.02);
  assert.equal(finished,mode==='early'?0:1);
}
console.log('Rapid strikes, tier limits, cleanup and hold feedback OK');
