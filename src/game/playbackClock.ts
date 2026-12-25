// Map a native input timestamp (performance timeline) to the sound the player hears.
// AudioContext.currentTime alone describes audio being rendered, not played by speakers.
const MAX_EVENT_AGE_MS = 250;
export const INPUT_DISPATCH_GRACE_SEC = .075;
export const MAX_DISPATCH_GRACE_SEC = MAX_EVENT_AGE_MS / 1000;

type AudioClockSource = Pick<AudioContext, 'currentTime' | 'state'>
  & Partial<Pick<AudioContext, 'baseLatency' | 'outputLatency' | 'getOutputTimestamp'>>;

export function audibleTime(ctx: AudioClockSource, timeStamp: number | undefined, nowMs: number, originMs: number): number {
  const rendered = ctx.currentTime;
  if (ctx.state !== 'running') return rendered;
  let eventMs = typeof timeStamp === 'number' && Number.isFinite(timeStamp) && timeStamp > 0 ? timeStamp : nowMs;
  if (eventMs > 1e12) eventMs -= originMs; // older WebKit event timestamps
  eventMs = Math.max(nowMs - MAX_EVENT_AGE_MS, Math.min(nowMs,eventMs));
  const latency = (value?:number) => Number.isFinite(value) ? Math.max(0,value!) : 0;
  let current = rendered - Math.min(.5,latency(ctx.baseLatency)+latency(ctx.outputLatency));
  try {
    const stamp = ctx.getOutputTimestamp?.();
    if (stamp && typeof stamp.performanceTime==='number' && stamp.performanceTime > 0 && typeof stamp.contextTime==='number' && Number.isFinite(stamp.contextTime)) {
      const age = nowMs - stamp.performanceTime;
      const predicted = stamp.contextTime + age/1000;
      if (age >= -30 && age <= 300 && predicted >= rendered-.75 && predicted <= rendered+.025) current = predicted;
    }
  } catch { /* fallback above works without output timestamp support */ }
  return Math.max(0,Math.min(rendered,current) + (eventMs-nowMs)/1000);
}

export class PlaybackClock {
  private last = 0;
  constructor(private ctx: AudioClockSource) {}
  now(): number {
    const t = audibleTime(this.ctx,undefined,performance.now(),performance.timeOrigin);
    this.last = Math.max(this.last, t);
    return this.last;
  }
  event(timeStamp?: number): number {
    return audibleTime(this.ctx,timeStamp,performance.now(),performance.timeOrigin);
  }
}
