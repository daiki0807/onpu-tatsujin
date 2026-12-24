// 演奏の一時停止：曲の時計を止め、4拍数えてから同じ位置で再開する
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const {outputFiles}=await build({entryPoints:['src/audio/PauseControl.ts'],bundle:true,format:'esm',write:false});
const {PauseControl}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
const wait=ms=>new Promise(r=>setTimeout(r,ms));

class FakeContext extends EventTarget {
  state='running'; blocked=false;
  set(state) { if(this.state!==state) { this.state=state; this.dispatchEvent(new Event('statechange')); } }
  resume() { if(this.blocked) return new Promise(()=>{}); this.set('running'); return Promise.resolve(); }
  suspend() { this.set('suspended'); return Promise.resolve(); }
}
function setup(canPause=()=>true) {
  const ctx=new FakeContext(), log=[], muted=[];
  const control=new PauseControl(ctx,{canPause,mute:on=>muted.push(on),onChange:v=>log.push(v),resumeTimeoutMs:30});
  return {ctx,log,muted,control};
}

{ // 止めて、4・3・2・1 のあとに再開する。数えている間は曲を進めない
  const {ctx,log,muted,control}=setup();
  control.pause();
  assert.equal(ctx.state,'suspended'); assert.equal(control.playing,false);
  const done=control.resume(15);
  await wait(25);
  assert.equal(ctx.state,'suspended'); assert.equal(control.playing,false);
  await done;
  assert.equal(ctx.state,'running'); assert.equal(control.playing,true);
  assert.deepEqual(log,['paused',4,3,2,1,'playing']);
  assert.deepEqual(muted,[true,false]);
  control.close();
}
{ // 数えている途中でまた離れたら、再開せずに止まったまま
  const {ctx,log,control}=setup();
  control.pause(); const done=control.resume(20);
  await wait(30); control.pause(); await done; await wait(90);
  assert.equal(ctx.state,'suspended'); assert.equal(log.at(-1),'paused');
  control.close();
}
{ // 着信などで端末が音を止めたら、譜面が固まらないよう「つづける」を出す
  const {ctx,log,control}=setup();
  ctx.set('interrupted');
  assert.deepEqual(log,['paused']);
  control.close();
}
{ // 止めている間に別の操作音が時計を動かしても、また止める
  const {ctx,control}=setup();
  control.pause(); await ctx.resume();
  assert.equal(ctx.state,'suspended');
  control.close();
}
{ // 音を再開できない端末では、数え始めずに止まった画面へ戻す（もう一度おせる）
  const {ctx,log,control}=setup();
  control.pause(); ctx.blocked=true; await control.resume(5);
  assert.deepEqual(log,['paused','paused']); assert.equal(control.playing,false);
  ctx.blocked=false; await control.resume(5);
  assert.equal(control.playing,true);
  control.close();
}
{ // 演奏が終わったあとは止めない
  const {ctx,log,control}=setup(()=>false);
  control.pause(); assert.deepEqual(log,[]); assert.equal(ctx.state,'running');
  control.close();
}
{ // 止めたままやめたら、次の画面の音が出るように時計を戻す
  const {ctx,log,control}=setup();
  control.pause(); control.close();
  assert.equal(ctx.state,'running'); assert.deepEqual(log,['paused']);
}
{ // 再開の準備中にまた離れたら、数え始めない
  const {ctx,log,control}=setup();
  control.pause(); ctx.blocked=true; const done=control.resume(5);
  control.pause(); ctx.blocked=false; ctx.set('running'); await done; await wait(40);
  assert.deepEqual(log,['paused']); assert.equal(ctx.state,'suspended');
  control.close();
}
{ // 再開の準備中にやめても、次の画面が無音にならない
  const {ctx,muted,control}=setup();
  control.pause(); ctx.blocked=true; const done=control.resume(5);
  control.close();
  assert.equal(muted.at(-1),false);
  await done;
}
console.log('pause ok');
