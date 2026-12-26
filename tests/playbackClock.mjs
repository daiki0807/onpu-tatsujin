import assert from 'node:assert/strict';
import {build} from 'esbuild';
const {outputFiles}=await build({entryPoints:['src/game/playbackClock.ts'],bundle:true,format:'esm',write:false});
const {audibleTime,PlaybackClock,INPUT_DISPATCH_GRACE_SEC,MAX_DISPATCH_GRACE_SEC}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
const origin=1760000000000,now=7500,ctx={
 currentTime:12.20,state:'running',baseLatency:.02,outputLatency:.08,
 getOutputTimestamp:()=>({contextTime:12.05,performanceTime:7450})
};
const eq=(x,y)=>assert(Math.abs(x-y)<1e-8,x+' vs '+y);
eq(audibleTime(ctx,undefined,now,origin),12.10);
eq(audibleTime(ctx,7450,now,origin),12.05);
eq(audibleTime(ctx,origin+7450,now,origin),12.05);
eq(audibleTime(ctx,7400,now,origin),12);
for(const stamp of [undefined, {contextTime:0,performanceTime:0},{contextTime:10,performanceTime:100},{contextTime:30,performanceTime:7490}]){
 eq(audibleTime({...ctx,getOutputTimestamp:()=>stamp},7450,now,origin),12.05);
}
eq(audibleTime({...ctx,getOutputTimestamp:undefined},7450,now,origin),12.05);
eq(audibleTime({...ctx,getOutputTimestamp:()=>{throw Error('unsupported')},outputLatency:undefined},7450,now,origin),12.13);
eq(audibleTime({...ctx,state:'suspended'},7450,now,origin),12.2);
// An input delayed by 180ms retains its original audio phase; dispatch latency isn't added to the rhythm.
eq(audibleTime(ctx,7320,now,origin),11.92);
assert(MAX_DISPATCH_GRACE_SEC===.250&&INPUT_DISPATCH_GRACE_SEC<MAX_DISPATCH_GRACE_SEC);

// Both rendering and native audio input must retain the same continuous
// performance/audio mapping when a browser briefly returns an empty timestamp.
// This is the stress case that formerly gave a simultaneous tap ~147ms earlier
// than the chart's monotonically clamped time.
{
 const src={currentTime:10.2,state:'running',baseLatency:.02,outputLatency:.14};
 const clock=new PlaybackClock(src);
 const advance=(ms,valid=true)=>{
  src.currentTime=10.2+(ms-1000)/1000;
  src.getOutputTimestamp=()=>valid
   ? {contextTime:src.currentTime-.005,performanceTime:ms}
   : {contextTime:0,performanceTime:0};
  return clock.now(ms);
 };
 const first=advance(1000);
 const second=advance(1008,false);
 eq(second-first,.008);
 eq(clock.event(1008,1008),second);
 const third=advance(1060,false);
 eq(third-second,.052);
 eq(clock.event(1008,1060),second); // native event precedes the newest frame
 eq(clock.visualEvent(1015,1060),second);
 eq(clock.visualEvent(performance.timeOrigin+1015,1060),second);
 eq(clock.event(1034,1060),second+.026);
 const fourth=advance(1180,true);
 eq(fourth-first,.180);
 eq(clock.event(1000,1180),first);
 eq(clock.visualEvent(1001,1180),first);
 assert(Number.isNaN(clock.event(1000,1251)),'stale audio input cannot acquire another note');
 assert(Number.isNaN(clock.visualEvent(1000,1251)),'stale visual input cannot acquire another note');
}

// Persistently invalid output timing still converges toward the latency
// fallback without a backward step; when it returns, correction stays bounded.
{
 const src={currentTime:20,state:'running',baseLatency:.02,outputLatency:.14};
 const clock=new PlaybackClock(src);
 let prev;
 for(let ms=1000;ms<=5000;ms+=16){
  src.currentTime=20+(ms-1000)/1000;
  const reliable=ms===1000 || ms>=3000;
  src.getOutputTimestamp=()=>reliable
   ? {contextTime:src.currentTime-.005,performanceTime:ms}
   : {contextTime:0,performanceTime:0};
  const phase=clock.now(ms);
  eq(clock.event(ms,ms),phase);
  if(prev!==undefined){
   assert(phase>=prev,'shared clock never reverses');
   assert(phase-prev<=.01792+1e-8,'phase correction is bounded');
  }
  if(ms===2808) eq(phase,src.currentTime-.16);
  prev=phase;
 }
 eq(prev,src.currentTime-.005);
}

// At several actual frame cadences, choose the frame submitted before the
// native press, even if multiple later frames have been rendered at dispatch.
for(const fps of [15,30,60,120]){
 const src={currentTime:4,state:'running'};
 const clock=new PlaybackClock(src);
 const frameMs=1000/fps;
 const recorded=[];
 for(let i=0;i<8;i++){
  const ms=1000+i*frameMs;
  src.currentTime=4+(ms-1000)/1000;
  recorded.push(clock.now(ms));
 }
 const pressed=1000+frameMs*4.5;
 const dispatched=1000+frameMs*7;
 eq(clock.visualEvent(pressed,dispatched),recorded[4]);
 eq(clock.event(pressed,dispatched),recorded[4]+frameMs/2000);
}

// No display sample may survive a pause, even if its timestamp lies within
// the normal dispatch grace. Resume anchors to the current AudioContext.
{
 const src={currentTime:5,state:'running'};
 const clock=new PlaybackClock(src);
 eq(clock.now(3000),5);
 assert(Number.isNaN(clock.visualEvent(3251,3251)),'stale displayed frame ignored');
 clock.reset();
 assert(Number.isNaN(clock.visualEvent(3001,3001)),'no pre-pause frame after reset');
 src.currentTime=5.012;
 eq(clock.now(3100),5.012);
 eq(clock.visualEvent(3101,3101),5.012);
 assert(Number.isNaN(clock.visualEvent(3099,3101)));
 src.state='suspended';
 assert(Number.isNaN(clock.event(3101,3101)));
 assert(Number.isNaN(clock.visualEvent(3101,3101)));
}

console.log('Output timestamp/latency continuity, native event interpolation, prior-frame alignment and pause reset OK');
