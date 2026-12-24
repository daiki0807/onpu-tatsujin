/** 'paused'＝止まっている／数字＝再開前の残り拍／'playing'＝演奏中 */
export type PauseView = 'playing' | 'paused' | number;

interface PauseOptions {
  /** 演奏が終わったあとなど、止める必要がないときは false */
  canPause: () => boolean;
  /** 再開の準備で時計を一瞬だけ動かす間、音を外に出さない */
  mute: (on: boolean) => void;
  onChange: (view: PauseView) => void;
  resumeTimeoutMs?: number;
}

/**
 * 演奏の一時停止。譜面も伴奏も AudioContext の時計だけで進むので、時計ごと止めれば
 * 予約ずみの音を含めてずれずに止まり、同じ位置から続けられる。
 */
export class PauseControl {
  private view: PauseView = 'playing';
  private priming = false;
  /** 進行中の再開を取り消すための番号 */
  private run = 0;
  private closed = false;

  constructor(private ctx: AudioContext, private options: PauseOptions) {
    ctx.addEventListener('statechange', this.watch);
  }

  get playing(): boolean {
    return this.view === 'playing';
  }

  pause(): void {
    // 再開の準備中にまた離れたら、その再開を取り消す
    if (this.priming) this.run++;
    if (this.closed || this.view === 'paused' || !this.options.canPause()) return;
    this.run++;
    this.show('paused');
    void this.ctx.suspend().catch(() => {});
  }

  /** 「つづける」を押した瞬間に呼ぶ。4拍数えてから演奏にもどる。 */
  async resume(beatMs: number): Promise<void> {
    if (this.closed || this.view !== 'paused' || this.priming) return;
    const run = ++this.run;
    // iPadなどは、押した瞬間でないと音を再開できないことがある。先に一度動かして許可を取る
    this.priming = true;
    this.options.mute(true);
    const ready = await this.start();
    if (!this.closed) await this.ctx.suspend().catch(() => {});
    this.options.mute(false);
    this.priming = false;
    if (run !== this.run) return;
    if (!ready) return this.show('paused');

    for (let count = 4; count > 0; count--) {
      this.show(count);
      await new Promise((resolve) => setTimeout(resolve, beatMs));
      if (run !== this.run) return;
    }
    this.view = 'playing';
    const started = await this.start();
    if (run !== this.run) return;
    if (started) this.show('playing');
    else this.pause();
  }

  close(): void {
    this.closed = true;
    this.run++;
    this.ctx.removeEventListener('statechange', this.watch);
    if (this.priming) this.options.mute(false);
    if (this.view !== 'playing') void this.ctx.resume().catch(() => {});
  }

  private show(view: PauseView): void {
    this.view = view;
    this.options.onChange(view);
  }

  private async start(): Promise<boolean> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, this.options.resumeTimeoutMs ?? 1500);
    });
    await Promise.race([this.ctx.resume().catch(() => {}), timeout]);
    clearTimeout(timer);
    return this.ctx.state === 'running';
  }

  private watch = (): void => {
    if (this.priming) return;
    const running = this.ctx.state === 'running';
    if (this.view === 'playing' && !running) this.pause();
    // 止めている間に、ほかの操作音が時計を動かしてしまったとき
    else if (this.view !== 'playing' && running) void this.ctx.suspend().catch(() => {});
  };
}
