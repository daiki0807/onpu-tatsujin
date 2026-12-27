/**
 * 打音と効果音（public/sfx）の非同期プリロード＆再生バンク
 * 読み込み失敗時や未完了時は false を返し、Web Audio 合成音へフォールバックする
 */
const FINISHER_IDS = [
  'dondon_finisher', 'nobiru_finisher', 'tatamaru_finisher', 'takoking_finisher',
  'goro_finisher', 'ryuga_finisher', 'tsukikage_finisher', 'kaguraou_finisher',
] as const;

export function finisherSfxId(model?: string) {
  return FINISHER_IDS.find(id => id === `${model}_finisher`);
}

const WAV_IDS = ['taiko', 'marimba', 'clap', 'clap2', ...FINISHER_IDS] as const;
export const SFX_IDS = [
  ...WAV_IDS,
  'sword_slash',
  'sword_slash_heavy',
  'sword_draw',
  'swish',
  'parry',
  'gong',
  'firework',
  'boom',
  'thunder',
  'wave',
  'roar',
  'spell',
] as const;

export type SfxId = (typeof SFX_IDS)[number];

export interface PlaySfxOptions {
  volume?: number;
  rate?: number;
  atTime?: number;
  maxDuration?: number;
  track?: AudioScheduledSourceNode[];
}

class SfxBank {
  private buffers = new Map<SfxId, AudioBuffer>();
  private loading = new Map<SfxId, Promise<AudioBuffer | null>>();

  public preloadAll(ctx: AudioContext): void {
    for (const id of SFX_IDS) {
      void this.load(ctx, id);
    }
  }

  public preloadCore(ctx: AudioContext): void {
    for (const id of SFX_IDS) {
      if (!FINISHER_IDS.some(finisher=>finisher===id)) void this.load(ctx, id);
    }
  }

  public preloadFinisher(ctx: AudioContext, model: string): void {
    const id=finisherSfxId(model);
    if(id) void this.load(ctx,id);
  }

  public has(id: SfxId): boolean {
    return this.buffers.has(id);
  }

  private load(ctx: AudioContext, id: SfxId): Promise<AudioBuffer | null> {
    const cached = this.buffers.get(id);
    if (cached) return Promise.resolve(cached);

    const inflight = this.loading.get(id);
    if (inflight) return inflight;

    const promise = (async () => {
      try {
        if (typeof fetch !== 'function' || typeof document === 'undefined') return null;
        const ext = WAV_IDS.some(wav => wav === id) ? 'wav' : 'mp3';
        const url = new URL(`sfx/${id}.${ext}`, document.baseURI).href;
        const res = await fetch(url);
        if (!res.ok) return null;
        const arr = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arr);
        this.buffers.set(id, decoded);
        return decoded;
      } catch {
        return null;
      } finally {
        this.loading.delete(id);
      }
    })();

    this.loading.set(id, promise);
    return promise;
  }

  public play(
    ctx: AudioContext,
    dest: AudioNode,
    id: SfxId,
    opts: PlaySfxOptions = {},
    onEnded?: () => void
  ): boolean {
    const buffer = this.buffers.get(id);
    if (!buffer) {
      void this.load(ctx, id);
      return false;
    }

    try {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const rate = Math.max(0.1, opts.rate ?? 1);
      src.playbackRate.setValueAtTime(rate, ctx.currentTime);

      const vol = Math.max(0.0001, opts.volume ?? 0.85);
      // 音量調整済みの打音バスには音源を直接つなぐ。
      const gain = vol === 1 && !opts.maxDuration ? null : ctx.createGain();
      const startAt = Math.max(ctx.currentTime, opts.atTime ?? ctx.currentTime);
      if (gain) {
        gain.gain.setValueAtTime(vol, startAt);
        gain.connect(dest);
      }
      src.connect(gain ?? dest);
      src.onended = () => {
        // Finished samples must not leave an ever-growing connected graph.
        src.onended = null;
        try { onEnded?.(); } finally { src.disconnect(); gain?.disconnect(); }
      };
      src.start(startAt);

      if (gain && opts.maxDuration && opts.maxDuration > 0.04) {
        const fadeEnd = startAt + opts.maxDuration;
        gain.gain.setValueAtTime(vol, Math.max(startAt, fadeEnd - 0.06));
        gain.gain.exponentialRampToValueAtTime(0.0001, fadeEnd);
        src.stop(fadeEnd + 0.02);
      }

      opts.track?.push(src);
      return true;
    } catch {
      return false;
    }
  }
}

export const sfxBank = new SfxBank();
