import { entrances, stampTimes } from '../game/entrance';
import { playEntrance } from './entranceSound';
import { startBossBattleBgm, startFestivalMenuBgm } from './BgmEngine';
import { FULL_HITS, IMPACT_MS } from '../game/finisher';
import { sfxBank, finisherSfxId, type PlaySfxOptions, type SfxId } from './SfxBank';
import { InstrumentType, MeasureBanner, MelodyEvent } from '../types/music';

/**
 * コンサートホール・リバーブ＆物理倍音合成による高音質 Web Audio エンジン
 * 打音はサンプルを優先し、読み込み前や失敗時は合成音で即座に応答する。
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private taikoDriveCurve: Float32Array<ArrayBuffer> | null = null;
  private masterBus: GainNode | null = null;
  private output: AudioNode | null = null;
  private regularMix: GainNode | null = null;
  private activeFinisher: { source: AudioScheduledSourceNode; after?: () => void } | null = null;
  private reverbSend: GainNode | null = null;
  private alternateClap = false;
  private instrument: InstrumentType = 'taiko';
  /** scheduleGroup の実行中だけ、音の行き先をまとめて差し替える */
  private group: { dry: GainNode; wet: GainNode; samples: Map<number, GainNode> } | null = null;
  private sampleBuses = new Map<number, GainNode>();

  // 長押し（ホールド）持続音用ノード
  private holdNodes: {
    osc1: OscillatorNode;
    osc2: OscillatorNode;
    lfo: OscillatorNode;
    gain: GainNode;
  } | null = null;

  // メニュー用お祭りループBGM
  private stopMenuBgmFn: (() => void) | null = null;
  private bgmEnabled = true;
  private bgmShouldPlay = false;

  public setInstrument(inst: InstrumentType): void {
    this.instrument = inst;
  }

  public getInstrument(): InstrumentType {
    return this.instrument;
  }

  public getContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.setupMasterBuses(this.ctx);
    }
    return this.ctx;
  }

  /** Reuse the dry/wet routing instead of creating a new audio graph for every hit. */
  private sampleBus(wetAmount: number): GainNode {
    const buses = this.group?.samples ?? this.sampleBuses;
    const existing = buses.get(wetAmount);
    if (existing) return existing;
    const bus = this.getContext().createGain();
    this.connectOutput(bus, wetAmount);
    buses.set(wetAmount, bus);
    return bus;
  }

  private playSfx(id: SfxId, opts: PlaySfxOptions = {}, wetAmount = 0.2): boolean {
    const ctx = this.getContext();
    if (!this.masterBus) return false;
    return sfxBank.play(ctx, this.sampleBus(wetAmount), id, opts);
  }

  /** コンプレッサー＋ステレオ・木造ホールリバーブ（ConvolverNode）を構築 */
  private setupMasterBuses(ctx: AudioContext): void {
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-14, ctx.currentTime);
    compressor.knee.setValueAtTime(18, ctx.currentTime);
    compressor.ratio.setValueAtTime(3.5, ctx.currentTime);
    compressor.attack.setValueAtTime(0.004, ctx.currentTime);
    compressor.release.setValueAtTime(0.18, ctx.currentTime);
    compressor.connect(ctx.destination);
    this.output = compressor;

    // チャージ音の余韻も含め、通常音だけを必殺技中に消せるようにする。
    this.regularMix = ctx.createGain();
    this.regularMix.connect(compressor);
    const dryMaster = ctx.createGain();
    dryMaster.gain.setValueAtTime(0.92, ctx.currentTime);
    dryMaster.connect(this.regularMix);

    // 1.35秒の温かな木造音楽ホール風ステレオ・インパルス応答を生成
    const irLength = Math.floor(ctx.sampleRate * 1.35);
    const irBuf = ctx.createBuffer(2, irLength, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = irBuf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < irLength; i++) {
        const t = i / irLength;
        const decay = Math.pow(1 - t, 2.75);
        const white = Math.random() * 2 - 1;
        // 高域を自然に減衰させて木のぬくもりのある残響にする
        lp = lp * 0.62 + white * 0.38;
        data[i] = lp * decay * 0.55;
      }
    }

    const convolver = ctx.createConvolver();
    convolver.buffer = irBuf;

    const wetFilter = ctx.createBiquadFilter();
    wetFilter.type = 'lowpass';
    wetFilter.frequency.setValueAtTime(2800, ctx.currentTime);

    const reverbSend = ctx.createGain();
    reverbSend.gain.setValueAtTime(0.32, ctx.currentTime);
    reverbSend.connect(convolver);
    convolver.connect(wetFilter);
    wetFilter.connect(this.regularMix);

    this.masterBus = dryMaster;
    this.reverbSend = reverbSend;
    sfxBank.preloadCore(ctx);
  }

  private connectOutput(node: AudioNode, wetAmount = 0.25): void {
    const ctx = this.getContext();
    if (!this.masterBus || !this.reverbSend) return;
    node.connect(this.group?.dry ?? this.masterBus);
    if (wetAmount > 0) {
      const send = ctx.createGain();
      send.gain.setValueAtTime(wetAmount, ctx.currentTime);
      node.connect(send);
      send.connect(this.group?.wet ?? this.reverbSend);
    }
  }

  /** Keep lookahead audio on one cancellable bus for the entire performance. */
  public createScheduleGroup(): { schedule: (fn: () => void) => void; stop: () => void } {
    const ctx = this.getContext();
    if (!this.masterBus || !this.reverbSend) return { schedule: fn => fn(), stop() {} };
    const dry = ctx.createGain(), wet = ctx.createGain();
    dry.connect(this.masterBus);
    wet.connect(this.reverbSend);
    const group = { dry, wet, samples: new Map<number, GainNode>() };
    let stopped = false;
    return {
      schedule: fn => {
        if (stopped) return;
        const previous = this.group;
        this.group = group;
        try { fn(); } finally { this.group = previous; }
      },
      stop: () => {
        if (stopped) return;
        stopped = true;
        for (const bus of [dry, wet]) {
          bus.gain.setTargetAtTime(0, ctx.currentTime, 0.012);
          window.setTimeout(() => bus.disconnect(), 120);
        }
        window.setTimeout(() => {
          for (const bus of group.samples.values()) bus.disconnect();
          group.samples.clear();
        }, 120);
      },
    };
  }

  /** schedule の中で予約した音を止める（試聴用） */
  public scheduleGroup(schedule: () => void): () => void {
    const group = this.createScheduleGroup();
    group.schedule(schedule);
    return group.stop;
  }

  /** モバイルブラウザ（iOS Safari / Android Chrome）向けのAudioアンロック */
  public async unlock(): Promise<AudioContext> {
    const ctx = this.getContext();
    // iPadは着信などのあと 'suspended' ではなく 'interrupted' になる
    if (ctx.state !== 'running') {
      await ctx.resume();
    }
    sfxBank.preloadCore(ctx);
    const buf = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start(0);
    return ctx;
  }

  /** すべての音をスピーカーから切り離す／つなぎ直す（一時停止から戻る準備用） */
  public setMuted(on: boolean): void {
    if (on) this.output?.disconnect();
    else this.output?.connect(this.getContext().destination);
  }

  public get currentTime(): number {
    return this.getContext().currentTime;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = Math.floor(ctx.sampleRate * 0.12);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  public preloadBossFinisher(model: string): void {
    if(this.ctx) sfxBank.preloadFinisher(this.ctx,model);
  }

  /** ボス登場シーンの効果音。戻り値を呼ぶと止まる（スキップ用）。 */
  public playBossEntrance(model: string, name: string, from = 0): () => void {
    try {
      const ctx = this.getContext();
      sfxBank.preloadFinisher(ctx,model);
      if (ctx.state === 'suspended') void ctx.resume();
      const bus = ctx.createGain();
      this.connectOutput(bus, 0.22);
      const stop = playEntrance(ctx, bus, entrances[model].cues, stampTimes(model, name), from);
      return () => {
        try {
          bus.gain.setTargetAtTime(0, ctx.currentTime, 0.012);
          stop();
          // 消えぎわを待ってから切り離す。あとから予約ずみの音が鳴り出すこともない
          window.setTimeout(() => {
            try {
              bus.disconnect();
            } catch {
              // ignore
            }
          }, 120);
        } catch {
          // ignore
        }
      };
    } catch {
      return () => {};
    }
  }

  /** 太鼓の本革が強く振動したときの自然な倍音・迫力を生むソフトサチュレーション曲線 */
  private getTaikoDriveCurve(): Float32Array<ArrayBuffer> {
    if (this.taikoDriveCurve) return this.taikoDriveCurve;
    const samples = 1024;
    const curve = new Float32Array(new ArrayBuffer(samples * Float32Array.BYTES_PER_ELEMENT));
    const drive = 1.85;
    const norm = Math.tanh(drive);
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / (samples - 1) - 1;
      curve[i] = Math.tanh(x * drive) / norm;
    }
    this.taikoDriveCurve = curve;
    return curve;
  }

  /** 選択中の音色（宮太鼓 / ローズウッド木琴 / 手拍子）でリアルな単発打音を鳴らす */
  public playTaikoDon(atTime?: number, isTeacher = false): void {
    const ctx = this.getContext();
    const t = atTime ?? ctx.currentTime;

    const instrument = isTeacher ? 'taiko' : this.instrument;
    const clap = instrument === 'clap';
    const id = clap && this.alternateClap && sfxBank.has('clap2') ? 'clap2' : instrument;
    if (sfxBank.has(id)) {
      // 予約したお手本も音声時計で鳴らす。木琴は音程を固定し、太鼓と手拍子だけ微妙に変える。
      const rate = instrument === 'marimba' ? 1.25
        : (clap ? 1 : isTeacher ? 1.04 : 0.87) * (0.985 + Math.random() * 0.03);
      const volume = isTeacher ? 0.66 : clap ? 1 : 0.94;
      const bus = this.sampleBus(clap ? 0.32 : 0.16);
      if (sfxBank.play(ctx, bus, id, { atTime: t, rate, volume })) {
        if (clap) this.alternateClap = !this.alternateClap;
        return;
      }
    }

    if (!isTeacher && this.instrument === 'marimba') {
      this.playMarimbaHit(ctx, t);
      return;
    }
    if (!isTeacher && this.instrument === 'clap') {
      this.playHandClap(ctx, t);
      return;
    }

    // サチュレーション経由の太鼓専用バス（BGMやボス戦音楽の中でも埋もれない迫力を作る）
    const mix = ctx.createGain();
    mix.gain.setValueAtTime(1.0, t);

    const shaper = ctx.createWaveShaper();
    shaper.curve = this.getTaikoDriveCurve();
    shaper.oversample = '2x';

    const out = ctx.createGain();
    out.gain.setValueAtTime(isTeacher ? 0.78 : 1.15, t);

    mix.connect(shaper);
    shaper.connect(out);
    this.connectOutput(out, isTeacher ? 0.3 : 0.4);

    // 1. 腹に響く超重低音の胴鳴り（宮太鼓・大太鼓のサブボディ）
    const subOsc = ctx.createOscillator();
    const subFilter = ctx.createBiquadFilter();
    const subGain = ctx.createGain();
    subOsc.type = 'sine';
    const subStart = isTeacher ? 172 : 148;
    const subMid = isTeacher ? 96 : 72;
    const subEnd = isTeacher ? 74 : 52;
    const subDur = isTeacher ? 0.38 : 0.5;
    subOsc.frequency.setValueAtTime(subStart, t);
    subOsc.frequency.exponentialRampToValueAtTime(subMid, t + 0.055);
    subOsc.frequency.exponentialRampToValueAtTime(subEnd, t + (isTeacher ? 0.22 : 0.28));

    subFilter.type = 'lowpass';
    subFilter.frequency.setValueAtTime(isTeacher ? 340 : 380, t);

    subGain.gain.setValueAtTime(0.001, t);
    subGain.gain.linearRampToValueAtTime(isTeacher ? 0.95 : 1.15, t + 0.003);
    subGain.gain.exponentialRampToValueAtTime(0.001, t + subDur);

    subOsc.connect(subFilter);
    subFilter.connect(subGain);
    subGain.connect(mix);
    subOsc.start(t);
    subOsc.stop(t + subDur + 0.02);

    // 2. 欅胴の中低音パンチ（ノートPC・タブレットのスピーカーでも迫力が伝わる倍音帯域）
    const bodyOsc = ctx.createOscillator();
    const bodyFilter = ctx.createBiquadFilter();
    const bodyGain = ctx.createGain();
    bodyOsc.type = 'triangle';
    const bodyDur = isTeacher ? 0.22 : 0.3;
    bodyOsc.frequency.setValueAtTime(isTeacher ? 240 : 205, t);
    bodyOsc.frequency.exponentialRampToValueAtTime(isTeacher ? 124 : 96, t + 0.085);
    bodyOsc.frequency.exponentialRampToValueAtTime(isTeacher ? 102 : 78, t + bodyDur);

    bodyFilter.type = 'lowpass';
    bodyFilter.frequency.setValueAtTime(isTeacher ? 620 : 680, t);
    bodyFilter.frequency.exponentialRampToValueAtTime(220, t + 0.18);

    bodyGain.gain.setValueAtTime(0.001, t);
    bodyGain.gain.linearRampToValueAtTime(isTeacher ? 0.42 : 0.62, t + 0.003);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, t + bodyDur);

    bodyOsc.connect(bodyFilter);
    bodyFilter.connect(bodyGain);
    bodyGain.connect(mix);
    bodyOsc.start(t);
    bodyOsc.stop(t + bodyDur + 0.02);

    // 3. 張られた本革の円膜倍音（1.0x / 1.59x / 2.14x / 2.92x の物理モードで「ターン！」と抜ける響き）
    const baseMembrane = isTeacher ? 186 : 148;
    const partials: [number, number, number][] = [
      [1.0, isTeacher ? 0.38 : 0.5, isTeacher ? 0.22 : 0.26],
      [1.59, isTeacher ? 0.2 : 0.28, isTeacher ? 0.13 : 0.16],
      [2.14, isTeacher ? 0.11 : 0.16, 0.1],
      [2.92, isTeacher ? 0.05 : 0.08, 0.065],
    ];
    partials.forEach(([ratio, amp, dur]) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseMembrane * ratio * 1.28, t);
      osc.frequency.exponentialRampToValueAtTime(baseMembrane * ratio * 0.84, t + 0.055);
      osc.frequency.exponentialRampToValueAtTime(baseMembrane * ratio * 0.76, t + dur);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
      osc.connect(g);
      g.connect(mix);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    });

    // 4a. バチが革の中心を叩く厚みのある打撃ノイズ（中低域スワック）
    const thwackSrc = ctx.createBufferSource();
    thwackSrc.buffer = this.getNoiseBuffer(ctx);
    const thwackBp = ctx.createBiquadFilter();
    thwackBp.type = 'bandpass';
    thwackBp.frequency.setValueAtTime(isTeacher ? 1100 : 780, t);
    thwackBp.Q.setValueAtTime(1.0, t);

    const thwackGain = ctx.createGain();
    thwackGain.gain.setValueAtTime(isTeacher ? 0.38 : 0.58, t);
    thwackGain.gain.exponentialRampToValueAtTime(0.001, t + 0.044);

    thwackSrc.connect(thwackBp);
    thwackBp.connect(thwackGain);
    thwackGain.connect(mix);
    thwackSrc.start(t);
    thwackSrc.stop(t + 0.05);

    // 4b. 本革の鋭いアタック音（高域スラップでボス戦BGMの中でも輪郭が立つ）
    const slapSrc = ctx.createBufferSource();
    slapSrc.buffer = this.getNoiseBuffer(ctx);
    const slapBp = ctx.createBiquadFilter();
    slapBp.type = 'bandpass';
    slapBp.frequency.setValueAtTime(isTeacher ? 2600 : 2350, t);
    slapBp.Q.setValueAtTime(0.85, t);

    const slapGain = ctx.createGain();
    slapGain.gain.setValueAtTime(isTeacher ? 0.28 : 0.46, t);
    slapGain.gain.exponentialRampToValueAtTime(0.001, t + 0.022);

    slapSrc.connect(slapBp);
    slapBp.connect(slapGain);
    slapGain.connect(mix);
    slapSrc.start(t);
    slapSrc.stop(t + 0.03);

    // 4c. バチの木の芯を感じる瞬間クリック（叩いた手応えをくっきりさせる）
    const clickOsc = ctx.createOscillator();
    const clickGain = ctx.createGain();
    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(isTeacher ? 620 : 520, t);
    clickOsc.frequency.exponentialRampToValueAtTime(190, t + 0.018);
    clickGain.gain.setValueAtTime(isTeacher ? 0.22 : 0.34, t);
    clickGain.gain.exponentialRampToValueAtTime(0.001, t + 0.022);
    clickOsc.connect(clickGain);
    clickGain.connect(mix);
    clickOsc.start(t);
    clickOsc.stop(t + 0.026);
  }

  /** コンサート・ローズウッド木琴（マリンバ：1倍音＋4倍音＋マレット打撃） */
  private playMarimbaHit(ctx: AudioContext, t: number): void {
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.85, t);
    this.connectOutput(out, 0.38);

    const f0 = 523.25; // C5

    // 基音（温かな木の共鳴）
    const osc1 = ctx.createOscillator();
    const g1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(f0, t);
    g1.gain.setValueAtTime(0.001, t);
    g1.gain.linearRampToValueAtTime(0.72, t + 0.004);
    g1.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
    osc1.connect(g1);
    g1.connect(out);
    osc1.start(t);
    osc1.stop(t + 0.38);

    // マリンバ固有の4倍音（2オクターブ上が素早く減衰）
    const osc4 = ctx.createOscillator();
    const g4 = ctx.createGain();
    osc4.type = 'sine';
    osc4.frequency.setValueAtTime(f0 * 4, t);
    g4.gain.setValueAtTime(0.22, t);
    g4.gain.exponentialRampToValueAtTime(0.0008, t + 0.065);
    osc4.connect(g4);
    g4.connect(out);
    osc4.start(t);
    osc4.stop(t + 0.075);

    // マレットが木板に触れる柔らかなコツン音
    const nSrc = ctx.createBufferSource();
    nSrc.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2100, t);
    bp.Q.setValueAtTime(2.5, t);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.16, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.015);
    nSrc.connect(bp);
    bp.connect(ng);
    ng.connect(out);
    nSrc.start(t);
    nSrc.stop(t + 0.02);
  }

  /** 教室の自然な手拍子（手のひらの丸み＋複数反射） */
  private playHandClap(ctx: AudioContext, t: number): void {
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.85, t);
    this.connectOutput(out, 0.35);

    const layers: [number, number, number, number][] = [
      [0.0, 920, 0.35, 0.024],
      [0.009, 1380, 0.44, 0.032],
      [0.018, 1180, 0.52, 0.075],
      [0.024, 680, 0.25, 0.06],
    ];
    layers.forEach(([off, freq, amp, dur]) => {
      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(freq, t + off);
      bp.Q.setValueAtTime(1.5, t + off);

      const g = ctx.createGain();
      g.gain.setValueAtTime(amp, t + off);
      g.gain.exponentialRampToValueAtTime(0.001, t + off + dur);

      src.connect(bp);
      bp.connect(g);
      g.connect(out);
      src.start(t + off);
      src.stop(t + off + dur + 0.015);
    });
  }

  /**
   * 長押し持続音：澄んだ篠笛／温かい木管ハーモニー（自然なビブラート＋ホール残響）
   */
  public startHoldTone(isTeacher = false): void {
    this.stopHoldTone(false);
    const ctx = this.getContext();
    const t = ctx.currentTime;

    this.playTaikoDon(t, isTeacher);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1450, t);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(isTeacher ? 0.16 : 0.22, t + 0.08);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    const rootFreq = isTeacher ? 587.33 : 523.25; // D5 / C5
    osc1.frequency.setValueAtTime(rootFreq, t);

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(rootFreq * 1.5, t); // 5度の澄んだ響き

    const sub2 = ctx.createGain();
    sub2.gain.setValueAtTime(0.28, t);

    // 柔らかな自然ビブラート
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.setValueAtTime(4.8, t);
    lfoGain.gain.setValueAtTime(3.2, t);
    lfo.connect(lfoGain);
    lfoGain.connect(osc1.frequency);

    osc1.connect(filter);
    osc2.connect(sub2);
    sub2.connect(filter);
    filter.connect(gain);
    this.connectOutput(gain, 0.45);

    osc1.start(t);
    osc2.start(t);
    lfo.start(t);

    this.holdNodes = { osc1, osc2, lfo, gain };
  }

  /** 長押し持続音をなめらかに停止 */
  public stopHoldTone(completedSuccess = false): void {
    if (this.holdNodes && this.ctx) {
      const t = this.ctx.currentTime;
      const { osc1, osc2, lfo, gain } = this.holdNodes;
      try {
        gain.gain.cancelScheduledValues(t);
        gain.gain.setValueAtTime(Math.max(0.001, gain.gain.value), t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
        osc1.stop(t + 0.08);
        osc2.stop(t + 0.08);
        lfo.stop(t + 0.08);
      } catch {
        // ignore
      }
    }
    this.holdNodes = null;

    if (completedSuccess) {
      this.playBellNote(1046.5, 0.14, 0.28, 0);
      this.playBellNote(1318.5, 0.12, 0.34, 0.055);
    }
  }

  /** 指定長のお手本ホールド音（ずかん・先生お手本用） */
  public playScheduledHoldDemo(atTime: number, durationSec: number): void {
    const ctx = this.getContext();
    this.playTaikoDon(atTime, true);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, atTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, atTime);
    gain.gain.linearRampToValueAtTime(0.18, atTime + 0.06);
    gain.gain.setValueAtTime(0.18, Math.max(atTime + 0.07, atTime + durationSec - 0.08));
    gain.gain.exponentialRampToValueAtTime(0.0001, atTime + durationSec);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(587.33, atTime);

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(880.0, atTime);
    const sub2 = ctx.createGain();
    sub2.gain.setValueAtTime(0.25, atTime);

    osc1.connect(filter);
    osc2.connect(sub2);
    sub2.connect(filter);
    filter.connect(gain);
    this.connectOutput(gain, 0.42);

    osc1.start(atTime);
    osc2.start(atTime);
    osc1.stop(atTime + durationSec + 0.03);
    osc2.stop(atTime + durationSec + 0.03);
  }

  /** 透明感のあるクリスタルベル・グロッケン単音 */
  private playBellNote(freqHz: number, volume: number, durSec: number, delaySec = 0): void {
    const ctx = this.getContext();
    const t = ctx.currentTime + delaySec;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const g = ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freqHz, t);
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freqHz * 2, t);

    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.22, t);

    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(volume, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0008, t + durSec);

    osc1.connect(g);
    osc2.connect(g2);
    g2.connect(g);
    this.connectOutput(g, 0.48);

    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + durSec + 0.02);
    osc2.stop(t + durSec + 0.02);
  }

  /** 休符成功音：控えめで上品な木の鈴・クラベス風 */
  public playRestSuccess(atTime?: number): void {
    const ctx = this.getContext();
    const t = atTime ?? ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(783.99, t); // G5
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.11, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.14);
    osc.connect(g);
    this.connectOutput(g, 0.4);
    osc.start(t);
    osc.stop(t + 0.15);
  }

  /** 休符で誤って叩いたときの柔らかな低音木魚タップ */
  public playRestOops(): void {
    const ctx = this.getContext();
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(165, t + 0.12);
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(g);
    this.connectOutput(g, 0.25);
    osc.start(t);
    osc.stop(t + 0.15);
  }

  /** 音楽室の本格的な木製ウッドブロック・メトロノーム */
  public scheduleMetronomeClick(atTime: number, isDownbeat: boolean, volume = 0.5, isCountIn = false): void {
    if (volume <= 0.01) return;
    const ctx = this.getContext();
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    const baseFreq = isCountIn
      ? isDownbeat
        ? 1046.5
        : 784.0
      : isDownbeat
      ? 880.0
      : 660.0;
    osc.frequency.setValueAtTime(baseFreq * 1.06, atTime);
    osc.frequency.exponentialRampToValueAtTime(baseFreq, atTime + 0.025);

    const amp = (isCountIn ? 0.28 : isDownbeat ? 0.16 : 0.1) * volume;
    g.gain.setValueAtTime(0.001, atTime);
    g.gain.linearRampToValueAtTime(amp, atTime + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0008, atTime + 0.055);

    osc.connect(g);
    this.connectOutput(g, 0.22);
    osc.start(atTime);
    osc.stop(atTime + 0.065);
  }

  /** Use the audio clock for both song previews and play. Keep a short queue
   * so a slow 3D frame does not erase the next note. */
  playMelody(notes: MelodyEvent[], start: number, secondsPerBeat: number) {
    const ctx = this.getContext();
    const bus = ctx.createGain();
    this.connectOutput(bus, 0.26);
    let index = 0;
    const queue = () => {
      const now = ctx.currentTime;
      while (index < notes.length) {
        const note = notes[index];
        const at = start + note.startBeat * secondsPerBeat;
        if (at > now + 0.6) break;
        index++;
        const duration = note.durationBeats * secondsPerBeat - Math.max(0, now - at);
        if (duration > 0.06) {
          this.scheduleMelodyNote(bus, Math.max(now, at), duration, note.freqHz, (note.volume ?? 0.15) * 2);
        }
      }
      if (index === notes.length) window.clearInterval(timer);
    };
    const timer = window.setInterval(queue, 60);
    queue();
    return () => {
      window.clearInterval(timer);
      bus.gain.setTargetAtTime(0, ctx.currentTime, 0.006);
      window.setTimeout(() => bus.disconnect(), 60);
    };
  }

  /**
   * 楽曲BGM用：温かなコンサートピアノ／チェレスタ風アコースティック音色
   * （基音＋2倍音＋3倍音＋ダイナミック・ローパスフィルタ＋ホール残響）
   */
  private scheduleMelodyNote(bus: GainNode, atTime: number, durationSec: number, freqHz: number, volume: number): void {
    const ctx = this.getContext();
    const dur = Math.max(0.12, durationSec * 0.96);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(3400, freqHz * 5.2), atTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(480, freqHz * 1.8), atTime + dur);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0008, atTime);
    env.gain.linearRampToValueAtTime(volume, atTime + 0.012);
    env.gain.exponentialRampToValueAtTime(volume * 0.52, atTime + dur * 0.65);
    env.gain.exponentialRampToValueAtTime(0.0008, atTime + dur + 0.06);

    // 1倍音（基音・豊かな丸み）
    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freqHz, atTime);

    // 2倍音（1オクターブ上・ピアノの明瞭さ）
    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freqHz * 2, atTime);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.28, atTime);

    // 3倍音（温かな倍音きらめき）
    const osc3 = ctx.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(freqHz * 3, atTime);
    const g3 = ctx.createGain();
    g3.gain.setValueAtTime(0.09, atTime);

    osc1.connect(filter);
    osc2.connect(g2);
    g2.connect(filter);
    osc3.connect(g3);
    g3.connect(filter);

    filter.connect(env);
    env.connect(bus);

    osc1.start(atTime);
    osc2.start(atTime);
    osc3.start(atTime);
    osc1.stop(atTime + dur + 0.08);
    osc2.stop(atTime + dur + 0.08);
    osc3.stop(atTime + dur + 0.08);
  }

  /** バッチリ判定の澄んだクリスタルベル音 */
  public playPerfectSparkle(combo=0, release=false): void {
    // A short pentatonic answer leaves the next attack clear.
    const pitches=[1046.5,1174.66,1318.51,1567.98,1760];
    const pitch=combo ? pitches[(combo-1)%pitches.length] : 1567.98;
    this.playBellNote(pitch, combo%5===0 && combo>0 ? .045 : .078, .17, 0);
    if(release) this.playBellNote(2093, .057, .27, .04);
  }

  /** 5コンボ・10コンボ節目の上品なグロッケン和音チャイム */
  public playComboMilestone(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
    notes.forEach((f, idx) => this.playBellNote(f, 0.11, 0.35, idx * 0.045));
  }

  /** 結果画面の華やかなアコースティック・ファンファーレ＋銅鑼・花火（zzfx廃止） */
  public playResultFanfare(isHighRank: boolean, fullCombo = false, levelUp = false, bossWin = false): void {
    const ctx = this.getContext();
    const t = ctx.currentTime;
    if (isHighRank) {
      this.playTaikoDon(t, false);
      if (bossWin || fullCombo) {
        this.playSfx('gong', { volume: 0.62, rate: 1.0, atTime: t }, 0.35);
        this.playSfx('firework', { volume: 0.55, rate: 1.05, atTime: t + 0.18 }, 0.32);
        [1318.51, 1567.98, 2093].forEach((f, i) => this.playBellNote(f, 0.095, 0.62, 0.44 + i * 0.105));
      } else {
        this.playSfx('parry', { volume: 0.25, rate: 1.35, atTime: t + 0.05 }, 0.25);
      }
    }
    const notes = isHighRank
      ? [523.25, 659.25, 783.99, 987.77, 1046.5]
      : [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => this.playBellNote(f, 0.14, 0.55, idx * 0.075));

    if (levelUp) {
      this.playSfx('sword_draw', { volume: 0.45, rate: 1.25, atTime: t + 0.32 }, 0.25);
      [880, 1174.66, 1567.98, 1760].forEach((f, idx) => this.playBellNote(f, 0.09, 0.42, 0.36 + idx * 0.055));
    }
    if (fullCombo) {
      this.playSfx('firework', { volume: 0.48, rate: 0.94, atTime: t + 0.55 }, 0.35);
    }
  }

  /** 効果音を1つ鳴らす。音が止まっていれば再開し、鳴らせない端末でもゲームは続ける */
  private cue(play: (ctx: AudioContext, t: number) => void): void {
    try {
      const ctx = this.getContext();
      if (ctx.state === 'suspended') void ctx.resume();
      play(ctx, ctx.currentTime);
    } catch {
      // ignore
    }
  }

  /** UI決定音：軽快な和太鼓「ドン！」＋明るい5度ベル */
  public playUiDecide(): void {
    this.cue((ctx, t) => {
      const out = ctx.createGain();
      out.gain.setValueAtTime(0.46, t);
      this.connectOutput(out, 0.22);

      // 軽快な太鼓ボディ
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(185, t);
      osc.frequency.exponentialRampToValueAtTime(86, t + 0.11);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.85, t + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.22);

      // 皮のアタック
      const noise = ctx.createBufferSource();
      noise.buffer = this.getNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1400, t);
      bp.Q.setValueAtTime(1.4, t);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.28, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
      noise.connect(bp);
      bp.connect(ng);
      ng.connect(out);
      noise.start(t);
      noise.stop(t + 0.045);

      // 明るい5度ベル（ゲーム決定のきらめき）
      this.playBellNote(1046.5, 0.055, 0.16, 0);
      this.playBellNote(1567.98, 0.045, 0.18, 0.032);
    });
  }

  /** UI選択音：太鼓のふちを叩く小気味よい「カッ！」 */
  public playUiSelect(): void {
    this.cue((ctx, t) => {
      const out = ctx.createGain();
      out.gain.setValueAtTime(0.36, t);
      this.connectOutput(out, 0.14);

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(980, t);
      osc.frequency.exponentialRampToValueAtTime(620, t + 0.045);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.75, t + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.07);

      const noise = ctx.createBufferSource();
      noise.buffer = this.getNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2400, t);
      bp.Q.setValueAtTime(2.0, t);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.42, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.032);
      noise.connect(bp);
      bp.connect(ng);
      ng.connect(out);
      noise.start(t);
      noise.stop(t + 0.038);
    });
  }

  /** UI戻る音：軽やかな下降2音 */
  public playUiCancel(): void {
    this.cue((ctx, t) => {
      const out = ctx.createGain();
      out.gain.setValueAtTime(0.32, t);
      this.connectOutput(out, 0.16);

      [659.25, 493.88].forEach((freq, idx) => {
        const at = t + idx * 0.045;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, at);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.92, at + 0.09);
        gain.gain.setValueAtTime(0.001, at);
        gain.gain.linearRampToValueAtTime(0.55, at + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.001, at + 0.11);
        osc.connect(gain);
        gain.connect(out);
        osc.start(at);
        osc.stop(at + 0.12);
      });
    });
  }

  /** 画面ワイプ用の控えめな風切り音 */
  public playUiWipe(): void {
    this.cue((ctx, t) => {
      const noise = ctx.createBufferSource();
      noise.buffer = this.getNoiseBuffer(ctx);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(980, t);
      filter.frequency.exponentialRampToValueAtTime(340, t + 0.11);
      filter.Q.setValueAtTime(1.2, t);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.115);

      noise.connect(filter);
      filter.connect(gain);
      this.connectOutput(gain, 0.12);
      noise.start(t);
      noise.stop(t + 0.12);
    });
  }

  /** 結果カウントアップ用の軽いティック音 */
  public playScoreTick(progress = 0): void {
    try {
      const ctx = this.getContext();
      if (ctx.state === 'suspended') return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(620 + 540 * progress, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.08, t + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.032);
      osc.connect(gain);
      this.connectOutput(gain, 0.06);
      osc.start(t);
      osc.stop(t + 0.036);
    } catch {
      // ignore
    }
  }

  /** メニューBGMのON/OFF設定 */
  public setMenuBgmEnabled(enabled: boolean): void {
    this.bgmEnabled = enabled;
    if (!enabled) {
      this.stopMenuBgmLoop();
    } else if (this.bgmShouldPlay) {
      this.startMenuBgm();
    }
  }

  /** メニュー用お祭りBGMを開始（自動再生制限下ではアンロック後に再開） */
  public startMenuBgm(): void {
    this.bgmShouldPlay = true;
    if (!this.bgmEnabled || this.stopMenuBgmFn !== null) return;
    // Do not initialize audio or decode samples on an autoplay-blocked page.
    if(!this.ctx && typeof navigator!=='undefined' && navigator.userActivation && !navigator.userActivation.hasBeenActive)return;
    try {
      const ctx = this.getContext();
      if (ctx.state === 'suspended') return;
      this.stopMenuBgmFn = startFestivalMenuBgm(ctx, (node, wet) => this.connectOutput(node, wet));
    } catch {
      // ignore
    }
  }

  private stopMenuBgmLoop(): void {
    if (this.stopMenuBgmFn !== null) {
      this.stopMenuBgmFn();
      this.stopMenuBgmFn = null;
    }
  }

  /** メニューBGMを停止（演奏・試聴・お手本再生時に呼ぶ） */
  public stopMenuBgm(): void {
    this.bgmShouldPlay = false;
    this.stopMenuBgmLoop();
  }

  /** ボス6体それぞれの専用バトルBGMを拍時計に同期して再生する */
  public playBossBgm(
    model: string,
    startAudioSec: number,
    secPerBeat: number,
    totalBeats: number,
    banners?: MeasureBanner[],
    formBeat?: number
  ): () => void {
    try {
      const ctx = this.getContext();
      if (ctx.state === 'suspended') void ctx.resume();
      sfxBank.preloadFinisher(ctx,model);
      return startBossBattleBgm(
        ctx,
        (node, wet) => this.connectOutput(node, wet),
        model,
        startAudioSec,
        secPerBeat,
        totalBeats,
        banners,
        formBeat
      );
    } catch {
      return () => {};
    }
  }

  /** ボス戦開始（「○○と たいけつ！」）：抜刀閃光＋銅鑼＋大太鼓 */
  public playBossBattleStart(): void {
    this.cue((_, t) => {
      this.playSfx('sword_draw', { volume: 0.72, rate: 1.15, atTime: t }, 0.24);
      this.playSfx('gong', { volume: 0.58, rate: 0.96, atTime: t + 0.04 }, 0.35);
      this.playTaikoDon(t + 0.02, false);
    });
  }

  /** ボスへの着弾音：短く重い打撃音。heavy はわざ成功・とどめ前の大きな一撃 */
  public playBossImpact(heavy: boolean, delay: number): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    this.playSfx('boom', { atTime: ctx.currentTime + delay, volume: heavy ? .32 : .16,
      rate: heavy ? 1.18 : 1.6, maxDuration: heavy ? .19 : .105 }, .06);
  }

  /** ボス戦「わざ せいこう！」：演奏を邪魔しない鋭い風切り・斬撃ヒット音 */
  public playSkillHit(model?: string): void {
    this.cue((_, t) => {
      if (model === 'tatamaru') {
        this.playSfx('sword_slash', { volume: 0.42, rate: 1.18, atTime: t }, 0.18);
      } else {
        this.playSfx('swish', { volume: 0.46, rate: 1.15, atTime: t }, 0.16);
      }
    });
  }

  /** ボス戦リズム成功でボスがHP1でひるむ瞬間：重撃ブレイク＋金属響き */
  public playBossStagger(): void {
    this.cue((_, t) => {
      this.playSfx('boom', { volume: 0.65, rate: 1.05, atTime: t }, 0.28);
      this.playSfx('parry', { volume: 0.45, rate: 1.15, atTime: t + 0.02 }, 0.28);
      this.playTaikoDon(t, false);
    });
  }

  /** ボス戦の休符を待ちきって反射弾が飛ぶ瞬間の軽いパリィ音 */
  public playGuardReflect(): void {
    this.cue(() => {
      this.playSfx('parry', { volume: 0.28, rate: 1.38 }, 0.22);
    });
  }

  /** ボスが第二形態に変身する瞬間：雄叫び＋銅鑼＋低い衝撃 */
  public playBossTransform(): void {
    this.cue((_, t) => {
      this.playSfx('boom', { volume: 0.7, rate: 0.7, atTime: t }, 0.3);
      this.playSfx('roar', { volume: 0.85, rate: 0.82, atTime: t + 0.03 }, 0.34);
      this.playSfx('gong', { volume: 0.5, rate: 0.9, atTime: t + 0.08 }, 0.4);
    });
  }

  /** ボス戦でミスしてボスの攻撃を受けたときの、にぶい被弾音 */
  public playPlayerHurt(): void {
    this.cue((_, t) => {
      this.playSfx('boom', { volume: 0.3, rate: 0.72, atTime: t, maxDuration: 0.22 }, 0.08);
      this.playSfx('parry', { volume: 0.16, rate: 0.62, atTime: t + 0.015, maxDuration: 0.16 }, 0.08);
    });
  }

  /** ハートがなくなって倒れるときの、沈んでいく音 */
  public playPlayerDown(): void {
    this.cue((ctx, t) => {
      this.playSfx('boom', { volume: 0.5, rate: 0.6, atTime: t }, 0.2);
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(392, t + 0.12);
      osc.frequency.exponentialRampToValueAtTime(98, t + 1.1);
      g.gain.setValueAtTime(0.0001, t + 0.12);
      g.gain.exponentialRampToValueAtTime(0.2, t + 0.2);
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.2);
      osc.connect(g);
      this.connectOutput(g, 0.3);
      osc.start(t + 0.12);
      osc.stop(t + 1.25);
    });
  }

  /** ボス確認テスト出現音：締太鼓「カッ・ドン！」＋和風笛2音（G5→C6） */
  public playQuizAppear(): void {
    this.cue((_, t) => {
      this.playUiSelect();
      this.playTaikoDon(t + 0.08, true);
      this.playBellNote(783.99, 0.1, 0.24, 0.12);
      this.playBellNote(1046.5, 0.12, 0.34, 0.22);
    });
  }

  /** ボス確認テスト正解音（最終問は抜刀閃光＋金属響き＋大太鼓で必殺技解放！） */
  public playQuizCorrect(isFinal = false): void {
    this.cue((_, t) => {
      const notes = [1046.5, 1318.5, 1567.98]; // C6 E6 G6
      notes.forEach((f, idx) => this.playBellNote(f, 0.11, 0.32, idx * 0.05));
      if (isFinal) {
        this.playSfx('sword_draw', { volume: 0.88, rate: 1.04, atTime: t + 0.04 }, 0.28);
        this.playSfx('parry', { volume: 0.52, rate: 1.24, atTime: t + 0.14 }, 0.3);
        this.playBellNote(2093.0, 0.13, 0.55, 0.17); // C7
        this.playTaikoDon(t + 0.16, false);
      }
    });
  }

  /** ボス確認テスト誤答音：怖くない柔らかな木魚「ポコッ」2音 */
  public playQuizWrong(): void {
    this.cue((ctx, t) => {
      const out = ctx.createGain();
      out.gain.setValueAtTime(0.32, t);
      this.connectOutput(out, 0.2);

      [240, 190].forEach((freq, idx) => {
        const at = t + idx * 0.095;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, at);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.84, at + 0.085);
        g.gain.setValueAtTime(0.001, at);
        g.gain.linearRampToValueAtTime(0.62, at + 0.006);
        g.gain.exponentialRampToValueAtTime(0.001, at + 0.11);
        osc.connect(g);
        g.connect(out);
        osc.start(at);
        osc.stop(at + 0.12);
      });
    });
  }

  public playChargeHit(hits: number, power: number): void {
    const notes = [392, 440, 523.25, 587.33, 659.25, 784, 880, 1046.5, 1174.66, 1318.51];
    const step = Math.floor(power * (notes.length - 1));
    // 連打は重厚なプレイヤー太鼓＋上がるごとに鋭い金属響きを重ねる
    this.playTaikoDon(undefined, false);
    this.playBellNote(notes[step], 0.05 + 0.04 * power, 0.19);
    if (hits % 4 === 0) {
      this.playSfx('swish', { volume: 0.26 + 0.2 * power, rate: 0.95 + 0.45 * power }, 0.14);
    }
    if (hits % 6 === 0) this.playBellNote(notes[step] * 1.5, 0.075, 0.32, 0.045);
    if (hits === FULL_HITS) {
      this.playChargeMax();
    }
  }

  /** 必殺連打ゲージ「まんたん！」到達時の覚醒音 */
  public playChargeMax(): void {
    this.cue((_, t) => {
      this.playSfx('sword_draw', { volume: 0.82, rate: 1.22, atTime: t }, 0.26);
      this.playSfx('parry', { volume: 0.58, rate: 1.4, atTime: t + 0.06 }, 0.32);
      this.playSfx('gong', { volume: 0.42, rate: 1.12, atTime: t + 0.08 }, 0.36);
    });
  }

  public get finisherPlaying(): boolean { return this.activeFinisher !== null; }

  public afterFinisher(callback: () => void): () => void {
    const run = this.activeFinisher;
    if (!run) { callback(); return () => {}; }
    run.after = callback;
    return () => { if (run.after === callback) run.after = undefined; };
  }

  private setRegularMix(volume: number, at: number): void {
    const gain = this.regularMix?.gain;
    if (!gain) return;
    gain.cancelScheduledValues(at);
    gain.setValueAtTime(gain.value, at);
    gain.linearRampToValueAtTime(volume, at + .005);
  }

  public stopFinisher(): void {
    const run = this.activeFinisher;
    if (!run) return;
    this.activeFinisher = null;
    run.source.disconnect();
    run.source.stop();
    this.setRegularMix(1, this.getContext().currentTime);
  }

  private playDedicatedFinisher(ctx: AudioContext, t: number, id: SfxId): boolean {
    if (this.activeFinisher) return true;
    if (!this.output) return false;
    const track: AudioScheduledSourceNode[] = [];
    const played = sfxBank.play(ctx, this.output, id, { volume: .92, rate: 1, atTime: t, track }, () => {
      track[0].disconnect();
      const run = this.activeFinisher;
      if (run?.source !== track[0]) return;
      this.activeFinisher = null;
      this.setRegularMix(1, ctx.currentTime);
      run.after?.();
    });
    if (!played) return false;
    this.activeFinisher = { source: track[0] };
    this.setRegularMix(0, t);
    return true;
  }

  /**
   * とどめの必殺技発動音：発射音（0秒）＋着弾爆発（IMPACT_MS後）の2段構成・全8ボス個別化
   */
  public playBossFinisher(model?: string): void {
    this.cue((ctx, t) => {
      const dedicated = finisherSfxId(model);
      if (dedicated && this.playDedicatedFinisher(ctx, t, dedicated)) return;
      // 専用音が未準備の時だけ、従来の打音・チャイム・各ボスの効果音を使う。
      const impact = t + IMPACT_MS / 1000;

      // 共通：超重低音の宮太鼓サブドロップ
      const out = ctx.createGain();
      out.gain.setValueAtTime(0.95, t);
      this.connectOutput(out, 0.42);

      const subOsc = ctx.createOscillator();
      const subGain = ctx.createGain();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(98, t);
      subOsc.frequency.exponentialRampToValueAtTime(34, t + 0.58);
      subGain.gain.setValueAtTime(0.001, t);
      subGain.gain.linearRampToValueAtTime(1.0, t + 0.008);
      subGain.gain.exponentialRampToValueAtTime(0.0008, t + 0.96);
      subOsc.connect(subGain);
      subGain.connect(out);
      subOsc.start(t);
      subOsc.stop(t + 1.0);

      // 共通：発射＋着弾のダブル大太鼓
      this.playTaikoDon(t, false);
      this.playTaikoDon(t + 0.065, true);
      this.playTaikoDon(impact, true);
      this.playTaikoDon(impact + 0.065, false);

      switch (model) {
        case 'tatamaru':
          // つむじかぜ：高速3連斬撃ラッシュ → 着弾で大太刀一閃＋金属閃光＋重撃！
          this.playSfx('swish', { volume: 0.72, rate: 1.08, atTime: t }, 0.16);
          this.playSfx('sword_slash', { volume: 0.78, rate: 1.05, atTime: t + 0.13 }, 0.2);
          this.playSfx('sword_slash', { volume: 0.86, rate: 1.24, atTime: t + 0.26 }, 0.2);
          this.playSfx('sword_slash_heavy', { volume: 1.0, rate: 0.96, atTime: impact - 0.02 }, 0.26);
          this.playSfx('parry', { volume: 0.65, rate: 1.32, atTime: impact + 0.02 }, 0.34);
          this.playSfx('boom', { volume: 0.78, rate: 1.02, atTime: impact }, 0.32);
          break;
        case 'nobiru':
          // ひかり玉：魔力収束 → 閃光爆発
          this.playSfx('spell', { volume: 0.82, rate: 1.12, atTime: t }, 0.3);
          this.playSfx('sword_draw', { volume: 0.55, rate: 1.32, atTime: t + 0.08 }, 0.28);
          this.playSfx('spell', { volume: 0.88, rate: 0.88, atTime: impact }, 0.38);
          this.playSfx('boom', { volume: 0.82, rate: 0.96, atTime: impact }, 0.34);
          break;
        case 'takoking':
          // 大波がえし：うねり → 大波クラッシュ＆重低音
          this.playSfx('swish', { volume: 0.72, rate: 0.78, atTime: t }, 0.22);
          this.playSfx('wave', { volume: 0.98, rate: 0.94, atTime: impact - 0.06 }, 0.36);
          this.playSfx('boom', { volume: 0.85, rate: 0.88, atTime: impact }, 0.32);
          break;
        case 'goro':
          // いなずま返し：帯電 → 落雷直撃クラック＆雷鳴
          this.playSfx('sword_draw', { volume: 0.62, rate: 1.35, atTime: t }, 0.24);
          this.playSfx('thunder', { volume: 1.0, rate: 1.0, atTime: impact - 0.04, maxDuration: 1.85 }, 0.36);
          this.playSfx('parry', { volume: 0.55, rate: 1.5, atTime: impact }, 0.28);
          this.playSfx('boom', { volume: 0.82, rate: 0.95, atTime: impact }, 0.3);
          break;
        case 'kaguraou':
          this.playSfx('roar', { volume:.65,rate:.72,atTime:t },.3);
          this.playSfx('gong', { volume:.9,rate:.77,atTime:impact },.44);
          this.playSfx('boom', { volume:.9,rate:.82,atTime:impact },.34);
          break;
        case 'tsukikage':
          this.playSfx('spell', { volume:.8,rate:1.3,atTime:t },.3);
          this.playSfx('gong', { volume:.9,rate:.84,atTime:impact },.44);
          this.playSfx('firework', { volume:.9,rate:1.1,atTime:impact+.08 },.36);
          break;
        case 'ryuga':
          // でんせつの大合奏：龍の咆哮＋抜刀 → 銅鑼＋特大花火＋大爆発！
          this.playSfx('roar', { volume: 0.9, rate: 0.86, atTime: t }, 0.34);
          this.playSfx('sword_draw', { volume: 0.62, rate: 1.0, atTime: t + 0.06 }, 0.28);
          this.playSfx('gong', { volume: 0.95, rate: 0.92, atTime: impact }, 0.44);
          this.playSfx('firework', { volume: 0.78, rate: 0.95, atTime: impact + 0.05 }, 0.36);
          this.playSfx('boom', { volume: 0.92, rate: 0.86, atTime: impact }, 0.35);
          break;
        default:
          // ドンドン（おまつり花火）：打ち上げ → 尺玉炸裂＋重撃
          this.playSfx('swish', { volume: 0.68, rate: 0.9, atTime: t }, 0.2);
          this.playSfx('firework', { volume: 0.96, rate: 0.96, atTime: impact - 0.02 }, 0.38);
          this.playSfx('boom', { volume: 0.88, rate: 0.92, atTime: impact }, 0.32);
          break;
      }

      // ヨナ抜き音階の華やかな駆け上がりチャイム
      const pentatonic = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1567.98];
      pentatonic.forEach((f, idx) => this.playBellNote(f, 0.1, 0.52, 0.05 + idx * 0.055));

      // 着弾時のきらめきエアノイズ
      const len = Math.floor(ctx.sampleRate * 0.5);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.9);
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(2400, impact);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.001, impact);
      ng.gain.linearRampToValueAtTime(0.18, impact + 0.035);
      ng.gain.exponentialRampToValueAtTime(0.001, impact + 0.49);
      noise.connect(hp);
      hp.connect(ng);
      this.connectOutput(ng, 0.45);
      noise.start(impact);
      noise.stop(impact + 0.51);
    });
  }
}

export const soundEngine = new SoundEngine();
