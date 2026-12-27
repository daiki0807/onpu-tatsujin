import assert from 'node:assert/strict';
import {build} from 'esbuild';
const {outputFiles}=await build({entryPoints:['src/game/quality.ts'],bundle:true,format:'esm',write:false});
const {QualityGovernor,TIERS}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
// 画質の段ごとに1コマの時間を返す端末を、20秒ぶん動かす
const run=(cost,start)=>{
  const g=start===undefined ? new QualityGovernor() : new QualityGovernor(start,false); let changes=0;
  for(let i=0;i<1200;i++) if(g.sample(cost(g.tier,i))) changes++;
  return [g.tier,changes];
};
assert.deepEqual(run(()=>16.7,0),[0,0]);                         // 速い端末はそのまま
assert.deepEqual(run((t,i)=>i%60===0?180:16.7,0),[0,0]);         // たまの引っかかりでは下げない
assert.deepEqual(run(t=>[34,27,17,12][t],0),[2,2]);              // 間に合う段で止まる
// 1段目の切り替えは3秒以内
{ const g=new QualityGovernor(0,false); let ms=0; while(!g.sample(45)) ms+=45; assert.ok(ms<3000); assert.equal(g.tier,2); }
const slow=t=>[60,52,44,36][t];
assert.deepEqual(run(slow,0),[3,2]);              // 重い端末は最も軽い段
for(let song=2;song<5;song++) assert.deepEqual(run(slow),[3,0]); // 次の曲でも重い画質へ戻らない
assert.deepEqual(run(slow,3),[3,0]);
assert.deepEqual(run(()=>33.3,0),[1,4]);                         // 30fps固定の端末で荒い画面のままにしない
assert.deepEqual(run(()=>33.3),[1,0]);                    // 次の曲へ引き継ぐ
// とても重い端末ほど、長く待たせずに下げる
for(const ms of [120,300,600]) { const g=new QualityGovernor(0,false); let t=0; while(g.tier<3 && t<60000) { g.sample(ms); t+=ms; } assert.ok(t<8000,`${ms}ms: ${t}`); }
// 数コマに1回ずつ遅れ続ける端末でも下げる
assert.ok(run((t,i)=>i%3===2?100:16.7,0)[0]>0);
assert.ok(run((t,i)=>i%4===3?140:16.7,0)[0]>0);
for(const n of [5,6,7,8]) assert.ok(run((t,i)=>i%n===0?200:16.7,0)[0]>0,n+'コマに1回');
// 10コマごとに100ms停止する場合、見た目を保てる最初の段で止める。
assert.deepEqual(run((t,i)=>t===1 && i%10===0 ? 100 : 16.7,1),[2,1]);
assert.deepEqual(run((t,i)=>i<65 && i%10===0 ? 100 : 16.7,1),[1,0]);
// 30fps前後でも、100msの反復停止や1期間1度の長い停止を見逃さない。
// 停止がなくなる段で止まり、30fps固定と誤認して元に戻さない。
for(const [base,period,delay] of [[33.3,10,100],[33.3,40,300],[16.7,40,300],[16.7,30,150]]){
  for(let phase=0;phase<period;phase++){
    const cost=(_,i)=>i%period===phase?delay:base;
    assert.deepEqual(run(cost,1),[3,2]);
    assert.deepEqual(run((tier,i)=>tier===1?cost(tier,i):base,1),[2,1]);
  }
}
assert.deepEqual(run((_,i)=>i===120?300:16.7,1),[1,0]);
assert.deepEqual(run((_,i)=>i%40===0?1001:16.7,1),[1,0]);
// 30fps固定と判定した後も、場面が重くなれば再び画質を調整。
for(const [period,delay] of [[10,100],[40,300]]){
  const governor=new QualityGovernor(1,true);
  for(let i=0;i<1000;i++) governor.sample(i%period===0?delay:33.3);
  assert.equal(governor.tier,3);
}
{
  const governor=new QualityGovernor(1,false);
  for(let i=0;i<1000;i++) governor.sample(33.3);
  assert.equal(governor.tier,1);
  for(let i=0;i<60;i++) governor.sample(100);
  assert.equal(governor.tier,3);
}
// 最も軽い段でもまだ重いなら、重い画質へは戻さない
assert.equal(run(t=>[60,59,58,57][t],0)[0],3);
// 始まりに引っかかりが続いても、そのあと速ければ下げない
assert.deepEqual(run((t,i)=>i<40&&i%6===0?400:16.7,0),[0,0]);
const g=new QualityGovernor(0,false);
for(let i=0;i<500;i++) assert.equal(g.sample(i%2?5000:0),false); // 画面を離れた時間は数えない
assert.ok(TIERS.every((t,i)=>!i||t.ratio<TIERS[i-1].ratio));
console.log('Quality: fast, hitching, slow, capped and hidden-tab devices OK');
