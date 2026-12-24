import assert from 'node:assert/strict';
import {build} from 'esbuild';

const {outputFiles}=await build({
  stdin:{contents:`
    export * from './src/game/adventure';
    export {guardians} from './src/game/guardians';
    export {makeBunny} from './src/components/bunny';
  `,resolveDir:process.cwd()},bundle:true,format:'esm',write:false
});
const {fresh,award,guardians,hasMoonRewards,loadProgress,makeBunny}=
  await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));

const before={...fresh(),cleared:6,bossWins:6,xp:180,coat:1,ornament:3};
const finish=won=>award(before,{
  chart:guardians[6].chart, fight:{won},holds:[],rests:0,taps:0,
});
assert(!hasMoonRewards(finish(false).next));
const {next,reward}=finish(true);
assert(reward.bossCleared && hasMoonRewards(next));
const read=p=>{
  globalThis.localStorage={getItem:()=>JSON.stringify(p)};
  return loadProgress();
};
assert(hasMoonRewards(read(next))); // 追加前に勝った人の保存データ
for(const bossWins of [0,5,6,8,'7',null]){
  const p=read({...before,bossWins,crown:true,legendaryCoat:true});
  assert(!p.crown && !p.legendaryCoat);
  assert.equal(p.ornament,3);
  assert.equal(p.coat,1);
}
for(const won of [false,true]) for(const crown of [false,true]) for(const legendaryCoat of [false,true]){
  const p={...(won?next:before),crown,legendaryCoat};
  const bunny=makeBunny(won?read(p):p);
  const part=name=>bunny.root.getObjectByName(name);
  assert.equal(!!part('crown'),won && crown);
  assert.equal(!!part('fan'),!(won && crown));
  assert.equal(!!part('brocade'),!(won && legendaryCoat));
  if(part('crown')) assert.equal(part('crown').parent,part('head').parent);
  for(const [name,joint] of [['legend','torso'],['armLTrim','armL'],['armRTrim','armR']]){
    assert.equal(!!part(name),won && legendaryCoat);
    if(part(name)) assert.equal(part(name).parent,part(joint).parent);
  }
  bunny.triggerCheer();
  bunny.pose(1,undefined,1,1,{preview:true});
  bunny.root.updateMatrixWorld(true);
  bunny.root.traverse(o=>assert(o.matrixWorld.elements.every(Number.isFinite)));
  bunny.dispose();
}
console.log('Tsukikage reward unlock, saves and independent 3D equipment OK');
