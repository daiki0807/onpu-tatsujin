import assert from 'node:assert/strict';
import {build} from 'esbuild';
const {outputFiles}=await build({entryPoints:['src/game/playbackClock.ts'],bundle:true,format:'esm',write:false});
const {audibleTime,INPUT_DISPATCH_GRACE_SEC,MAX_DISPATCH_GRACE_SEC}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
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
console.log('AudioContext output timestamp/latency fallback, native touch/keyboard event timestamps and delayed input alignment OK');
