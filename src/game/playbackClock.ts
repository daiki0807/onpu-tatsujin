// Map a native input timestamp (performance timeline) to the sound the player hears.
// AudioContext.currentTime alone describes audio being rendered, not played by speakers.
const MAX_EVENT_AGE_MS = 250;
// Only queueing time changes after a stall. Never shift a note or widen its window.
export const MAX_FRAME_GAP_MS = 450;
export const INPUT_DISPATCH_GRACE_SEC = .140;
const QUEUE_MARGIN_MS = 100;
export const MAX_DISPATCH_GRACE_SEC = (MAX_FRAME_GAP_MS + QUEUE_MARGIN_MS) / 1000;
const CLOCK_HISTORY_MS = MAX_DISPATCH_GRACE_SEC * 2000 + 50;
const MAX_HISTORY_SAMPLES = 512;
const OUTPUT_STAMP_HOLD_MS = 250;
// Never let an output timestamp/fallback change abruptly move the chart. The
// correction is a small fraction of real elapsed time, not a fixed input delay.
const MAX_PHASE_CORRECTION_RATE = .12;
type AudioClockSource = Pick<AudioContext, 'currentTime' | 'state'>
  & Partial<Pick<AudioContext, 'baseLatency' | 'outputLatency' | 'getOutputTimestamp'>>;

function nativeEventMs(timeStamp: number | undefined, nowMs: number, originMs: number): number {
  let eventMs = typeof timeStamp === 'number' && Number.isFinite(timeStamp) && timeStamp > 0 ? timeStamp : nowMs;
  if (eventMs > 1e12) eventMs -= originMs; // older WebKit event timestamps
  return Math.min(nowMs,eventMs);
}

function audioSample(ctx: AudioClockSource, nowMs: number) {
  const rendered = ctx.currentTime;
  if (ctx.state !== 'running') return {sec:rendered, outputStamp:false};
  const latency = (value?:number) => Number.isFinite(value) ? Math.max(0,value!) : 0;
  let current = rendered - Math.min(.5,latency(ctx.baseLatency)+latency(ctx.outputLatency));
  let outputStamp = false;
  try {
    const stamp = ctx.getOutputTimestamp?.();
    if (stamp && typeof stamp.performanceTime==='number' && stamp.performanceTime > 0 && typeof stamp.contextTime==='number' && Number.isFinite(stamp.contextTime)) {
      const age = nowMs - stamp.performanceTime;
      const predicted = stamp.contextTime + age/1000;
      if (age >= -30 && age <= 300 && predicted >= rendered-.75 && predicted <= rendered+.025) {
        current = predicted;
        outputStamp = true;
      }
    }
  } catch { /* fallback above works without output timestamp support */ }
  return {sec:Math.max(0,Math.min(rendered,current)), outputStamp};
}

export function audibleTime(ctx: AudioClockSource, timeStamp: number | undefined, nowMs: number, originMs: number): number {
  if (ctx.state !== 'running') return ctx.currentTime;
  const eventMs = Math.max(nowMs-MAX_EVENT_AGE_MS,nativeEventMs(timeStamp,nowMs,originMs));
  return Math.max(0,audioSample(ctx,nowMs).sec+(eventMs-nowMs)/1000);
}

type ClockSample = {ms:number; sec:number};

export class PlaybackClock {
  private samples: ClockSample[] = [];
  private firstFrameMs = Infinity;
  private lastFrameMs = -Infinity;
  private stalls: { untilMs: number; graceMs: number }[] = [];
  private lastValidOutputMs = -Infinity;
  constructor(private ctx: AudioClockSource) {}

  /** A pause/resume invalidates both presentation history and audio anchors. */
  reset(): void {
    this.samples.length = 0;
    this.firstFrameMs = Infinity;
    this.lastFrameMs = -Infinity;
    this.stalls.length = 0;
    this.lastValidOutputMs = -Infinity;
  }

  private remember(history:ClockSample[],sample:ClockSample):void {
    if (history[history.length-1]?.ms===sample.ms) history[history.length-1]=sample;
    else history.push(sample);
    while (history.length>1 &&
      (history[0].ms<sample.ms-CLOCK_HISTORY_MS || history.length>MAX_HISTORY_SAMPLES)) history.shift();
  }

  private sample(nowMs:number):number {
    if(this.ctx.state!=='running'){
      this.reset();
      return this.ctx.currentTime;
    }
    const raw=audioSample(this.ctx,nowMs);
    const prev=this.samples[this.samples.length-1];
    if(prev && nowMs<=prev.ms) return this.at(nowMs);
    if(raw.outputStamp) this.lastValidOutputMs=nowMs;
    let sec=raw.sec;
    if(prev){
      const dt=(nowMs-prev.ms)/1000;
      const predicted=prev.sec+dt;
      // WebKit/Chrome can momentarily return an empty output timestamp.
      // Briefly retain the continuous mapping before converging to fallback.
      const desired=!raw.outputStamp && nowMs-this.lastValidOutputMs<=OUTPUT_STAMP_HOLD_MS ? predicted : raw.sec;
      const limit=dt*MAX_PHASE_CORRECTION_RATE;
      const correction=Math.max(-limit,Math.min(limit,desired-predicted));
      sec=Math.max(prev.sec,Math.min(this.ctx.currentTime,predicted+correction));
    }
    this.remember(this.samples,{ms:nowMs,sec});
    return sec;
  }

  /** Interpolate existing anchors for native events delivered after rendering. */
  private at(ms:number):number {
    const first=this.samples[0];
    if(!first) return this.sample(ms);
    if(ms<=first.ms) return Math.max(0,first.sec+(ms-first.ms)/1000);
    for(let i=1;i<this.samples.length;i++){
      const b=this.samples[i];
      if(ms<=b.ms){
        const a=this.samples[i-1];
        return a.sec+(b.sec-a.sec)*(ms-a.ms)/(b.ms-a.ms);
      }
    }
    const last=this.samples[this.samples.length-1];
    return last.sec+(ms-last.ms)/1000;
  }

  /** Call immediately before updating the scrolling transform. */
  now(nowMs=performance.now()):number {
    const sec=this.sample(nowMs);
    if(this.ctx.state==='running'){
      // Each gap expires independently. A run of slow frames must not
      // keep extending the grace period of a much longer earlier stall.
      while(this.stalls.length && nowMs>this.stalls[0].untilMs) this.stalls.shift();
      const gap=nowMs-this.lastFrameMs;
      if(Number.isFinite(gap) && gap>65){
        // Events can be delivered either side of the first frame after a stall.
        this.stalls.push({untilMs:nowMs+QUEUE_MARGIN_MS, graceMs:gap+QUEUE_MARGIN_MS});
      }
      this.firstFrameMs=Math.min(this.firstFrameMs,nowMs);
      this.lastFrameMs=nowMs;
    }
    return sec;
  }

  private queueGraceMs(nowMs:number):number {
    let grace=0;
    for(const stall of this.stalls) if(nowMs<=stall.untilMs) grace=Math.max(grace,stall.graceMs);
    return grace;
  }

  /** Delay automatic misses only while native events may still be queued. */
  get dispatchGraceSec():number {
    return Math.min(MAX_DISPATCH_GRACE_SEC, Math.max(INPUT_DISPATCH_GRACE_SEC,this.queueGraceMs(this.lastFrameMs)/1000));
  }

  /** Judge the native press/release on the continuous audio timeline. Rounding
   * down to a rendered frame made a correct first strike look up to 35ms early. */
  event(timeStamp?:number,nowMs=performance.now()):number {
    if(this.ctx.state!=='running') return NaN;
    const ms=nativeEventMs(timeStamp,nowMs,performance.timeOrigin);
    if(ms<this.firstFrameMs) return NaN; // Before playback or from a prior pause.
    const queued=this.queueGraceMs(nowMs);
    const ageLimit=Math.min(MAX_DISPATCH_GRACE_SEC*1000,
      Math.max(MAX_EVENT_AGE_MS, queued, nowMs-this.lastFrameMs+QUEUE_MARGIN_MS));
    if(nowMs-ms>ageLimit+1e-6) return NaN;
    this.sample(nowMs);
    return this.at(ms);
  }

  /** The lane and the audio-only mode use the same native timestamp. */
  laneEvent(timeStamp?:number,nowMs=performance.now()):number {
    return this.event(timeStamp,nowMs);
  }
}
