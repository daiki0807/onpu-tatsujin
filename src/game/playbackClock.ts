// Map a native input timestamp (performance timeline) to the sound the player hears.
// AudioContext.currentTime alone describes audio being rendered, not played by speakers.
const MAX_EVENT_AGE_MS = 250;
const CLOCK_HISTORY_MS = MAX_EVENT_AGE_MS * 2 + 50;
const MAX_HISTORY_SAMPLES = 512;
const OUTPUT_STAMP_HOLD_MS = 250;
// Never let an output timestamp/fallback change abruptly move the chart. The
// correction is a small fraction of real elapsed time, not a fixed input delay.
const MAX_PHASE_CORRECTION_RATE = .12;
export const INPUT_DISPATCH_GRACE_SEC = .100;
export const MAX_DISPATCH_GRACE_SEC = MAX_EVENT_AGE_MS / 1000;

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
  private frames: ClockSample[] = [];
  private lastValidOutputMs = -Infinity;
  constructor(private ctx: AudioClockSource) {}

  /** A pause/resume invalidates both presentation history and audio anchors. */
  reset(): void {
    this.samples.length = 0;
    this.frames.length = 0;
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

  /** Call immediately before updating the scrolling transform. The sample is
   * also the recorded phase of the frame submitted by that update. */
  now(nowMs=performance.now()):number {
    const sec=this.sample(nowMs);
    if(this.ctx.state==='running') this.remember(this.frames,{ms:nowMs,sec});
    return sec;
  }

  /** Audio-only modes continue to use the native event's audible time. */
  event(timeStamp?:number,nowMs=performance.now()):number {
    const sec=this.sample(nowMs);
    if(this.ctx.state!=='running') return NaN;
    const ms=nativeEventMs(timeStamp,nowMs,performance.timeOrigin);
    if(ms<nowMs-MAX_EVENT_AGE_MS) return NaN;
    return this.at(ms);
  }

  /** Visible modes use the last submitted frame at the physical input time,
   * not a later frame at event delivery and not an arbitrary display delay.
   * A frame's actual scan-out time is browser/device dependent. This records
   * submission, rather than pretending to measure physical display latency. */
  visualEvent(timeStamp?:number,nowMs=performance.now()):number {
    if(this.ctx.state!=='running') return NaN;
    const ms=nativeEventMs(timeStamp,nowMs,performance.timeOrigin);
    // No stale event may acquire a new note by being clamped to a newer frame.
    if(ms<nowMs-MAX_EVENT_AGE_MS) return NaN;
    for(let i=this.frames.length-1;i>=0;i--){
      const frame=this.frames[i];
      if(frame.ms>ms) continue;
      if(ms-frame.ms<=MAX_EVENT_AGE_MS) return frame.sec;
      break;
    }
    // Before the first frame/reset or during a long visual freeze there is no
    // reliable displayed position; the JudgeEngine ignores nonfinite input.
    return NaN;
  }
}
