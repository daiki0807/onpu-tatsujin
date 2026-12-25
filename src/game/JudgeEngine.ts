import { turnAt } from './responseTiming';
import {guardianOf,judgeFight} from './guardians';
import { makeDrill } from '../data/practiceCharts';
import { soundEngine } from '../audio/SoundEngine';
import {
  ActionType,
  ChartBlock,
  GameResultData,
  JudgeMode,
  JudgementGrade,
  NoteKind,
  NoteStatItem,
  RuntimeTarget,
  StageChart,
  VisualNoteItem,
} from '../types/music';

function getJudgeWindows(mode: JudgeMode) {
  if (mode === 'normal') {
    return {
      perfectSec: 0.095,
      goodSec: 0.175,
      restMarginSec: 0.105,
      holdCompleteRatio: 0.72,
    };
  }
  // デフォルト「やさしい」：小学生がタッチやスピーカー遅延でも気持ちよく叩ける広い判定
  return {
    perfectSec: 0.14,
    goodSec: 0.245,
    restMarginSec: 0.135,
    holdCompleteRatio: 0.58,
  };
}

const ALL_KINDS: NoteKind[] = [
  'quarter',
  'quarter_rest',
  'half',
  'eighth_pair',
  'half_rest',
  'whole',
  'dotted_half',
  'dotted_quarter',
  'eighth_rest',
  'eighth_single',
  'sixteenth_quad',
];

export function getActionForKind(kind: NoteKind): ActionType {
  switch (kind) {
    case 'half':
    case 'dotted_half':
    case 'whole':
    case 'dotted_quarter':
      return 'hold';
    case 'quarter_rest':
    case 'half_rest':
    case 'eighth_rest':
      return 'rest';
    default:
      return 'tap';
  }
}

export function expandChartBlocks(blocks: ChartBlock[]): {
  visuals: VisualNoteItem[];
  targets: RuntimeTarget[];
} {
  const visuals: VisualNoteItem[] = [];
  const targets: RuntimeTarget[] = [];

  blocks.forEach((b, idx) => {
    const vId = `v-${idx}`;
    const action = getActionForKind(b.kind);
    const isTeacher = Boolean(b.isTeacher);

    if (b.kind === 'eighth_pair') {
      const tIds = [`${vId}-0`, `${vId}-1`];
      visuals.push({
        id: vId,
        kind: b.kind,
        action: 'tap',
        startBeat: b.startBeat,
        durationBeats: b.durationBeats,
        guideText: b.guideText,
        isTeacher,
        targetIds: tIds,
      });
      [0, 1].forEach((sub) => {
        targets.push({
          id: tIds[sub],
          visualId: vId,
          subIndex: sub,
          kind: 'eighth_pair',
          action: 'tap',
          startBeat: b.startBeat + sub * 0.5,
          durationBeats: 0.5,
          guideText: 'タ',
          isTeacher,
          status: 'pending',
        });
      });
    } else if (b.kind === 'sixteenth_quad') {
      const tIds = [`${vId}-0`, `${vId}-1`, `${vId}-2`, `${vId}-3`];
      const guides = ['タ', 'カ', 'タ', 'カ'];
      visuals.push({
        id: vId,
        kind: b.kind,
        action: 'tap',
        startBeat: b.startBeat,
        durationBeats: b.durationBeats,
        guideText: b.guideText,
        isTeacher,
        targetIds: tIds,
      });
      [0, 1, 2, 3].forEach((sub) => {
        targets.push({
          id: tIds[sub],
          visualId: vId,
          subIndex: sub,
          kind: 'sixteenth_quad',
          action: 'tap',
          startBeat: b.startBeat + sub * 0.25,
          durationBeats: 0.25,
          guideText: guides[sub],
          isTeacher,
          status: 'pending',
        });
      });
    } else {
      const tId = `${vId}-0`;
      visuals.push({
        id: vId,
        kind: b.kind,
        action,
        startBeat: b.startBeat,
        durationBeats: b.durationBeats,
        guideText: b.guideText,
        isTeacher,
        targetIds: [tId],
      });
      targets.push({
        id: tId,
        visualId: vId,
        subIndex: 0,
        kind: b.kind,
        action,
        startBeat: b.startBeat,
        durationBeats: b.durationBeats,
        guideText: b.guideText,
        isTeacher,
        status: 'pending',
      });
    }
  });

  return { visuals, targets };
}

export interface FeedbackPopup {
  id: number;
  text: string;
  grade: JudgementGrade | 'info';
  createdAtSec: number;
}

export interface JudgeVisualCallbacks {
  onHit?: (grade: JudgementGrade | 'neutral') => void;
  onRestSuccess?: (demo?: boolean) => void;
  onHoldComplete?: () => void;
  onRestOops?: () => void;
  onHoldStateChange?: (holding: boolean, demo?: boolean) => void;
}

export class JudgeEngine {
  public visuals: VisualNoteItem[];
  public targets: RuntimeTarget[];
  public targetMap: Map<string, RuntimeTarget>;
  public chart: StageChart;
  public tempoScale: number;
  public effectiveBpm: number;
  public secPerBeat: number;
  public judgeMode: JudgeMode;
  private windows: ReturnType<typeof getJudgeWindows>;
  private callbacks: JudgeVisualCallbacks;

  public score = 0;
  public combo = 0;
  public maxCombo = 0;
  public latestPopup: FeedbackPopup | null = null;
  public stateVersion = 0;
  private popupSeq = 1;

  constructor(
    chart: StageChart,
    tempoScale: number,
    callbacks: JudgeVisualCallbacks = {},
    judgeMode: JudgeMode = 'easy'
  ) {
    this.chart = chart;
    this.tempoScale = tempoScale;
    this.effectiveBpm = chart.bpm * tempoScale;
    this.secPerBeat = 60 / this.effectiveBpm;
    this.judgeMode = judgeMode;
    this.windows = getJudgeWindows(judgeMode);
    this.callbacks = callbacks;

    const expanded = expandChartBlocks(chart.blocks);
    this.visuals = expanded.visuals;
    this.targets = expanded.targets;
    this.targetMap = new Map(this.targets.map((t) => [t.id, t]));
  }

  private pushPopup(text: string, grade: JudgementGrade | 'info', sec: number): void {
    this.latestPopup = {
      id: this.popupSeq++,
      text,
      grade,
      createdAtSec: sec,
    };
    this.stateVersion += 1;
  }

  private recordResult(target: RuntimeTarget, grade: JudgementGrade, label: string, sec: number): void {
    target.status = 'judged';
    target.grade = grade;
    target.feedbackLabel = label;

    if (grade === 'perfect') {
      this.score += 100;
      this.combo += 1;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      if (this.combo > 0 && this.combo % 5 === 0) {
        soundEngine.playComboMilestone();
      }
    } else if (grade === 'good') {
      this.score += 60;
      this.combo += 1;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      if (this.combo > 0 && this.combo % 5 === 0) {
        soundEngine.playComboMilestone();
      }
    } else {
      this.combo = 0;
    }
    this.pushPopup(label, grade, sec);
  }

  /** 太鼓パッドまたはキーが押された瞬間 */
  public handlePressDown(elapsedSec: number): void {
    // 準備小節は拍を一緒にたたいてもよい。早押し判定や次の休符のダメージにはしない。
    if (turnAt(this.chart, elapsedSec / this.secPerBeat + 1e-9)?.type === 'prepare') {
      soundEngine.playTaikoDon();
      this.callbacks.onHit?.('neutral');
      return;
    }
    // 1. 受付範囲にある未判定の tap / hold のうち、いちばん早いものに当てる。
    //    「最も近いもの」だと、端末の音の遅れで一定に遅れたとき、細かい音符が1つずつ
    //    先の音に当たり、最初の1音が必ず取り残される。
    let bestTarget: RuntimeTarget | null = null;
    let bestDiff = Infinity;

    for (const t of this.targets) {
      if (t.isTeacher || t.status !== 'pending' || t.action === 'rest') continue;
      const noteSec = t.startBeat * this.secPerBeat;
      const diff = Math.abs(elapsedSec - noteSec);
      if (diff <= this.windows.goodSec) {
        bestDiff = diff;
        bestTarget = t;
        break;
      }
    }

    if (bestTarget) {
      if (bestTarget.action === 'tap') {
        soundEngine.playTaikoDon();
        if (bestDiff <= this.windows.perfectSec) {
          soundEngine.playPerfectSparkle(this.combo+1);
          this.callbacks.onHit?.('perfect');
          this.recordResult(bestTarget, 'perfect', 'バッチリ！◎', elapsedSec);
        } else {
          this.callbacks.onHit?.('good');
          this.recordResult(bestTarget, 'good', 'いいね！○', elapsedSec);
        }
        return;
      }

      if (bestTarget.action === 'hold') {
        bestTarget.status = 'holding';
        bestTarget.holdStartedAtSec = elapsedSec;
        bestTarget.holdProgress = 0.08;
        bestTarget.grade = bestDiff <= this.windows.perfectSec ? 'perfect' : 'good';
        soundEngine.startHoldTone(false);
        this.callbacks.onHit?.(bestTarget.grade);
        this.callbacks.onHoldStateChange?.(true);
        this.pushPopup('ながおし中…', 'info', elapsedSec);
        return;
      }
    }

    // 2. 音符にヒットしなかった場合、休符の「お休み監視区間」内での誤タップか確認
    for (const t of this.targets) {
      if (t.isTeacher || t.status !== 'pending' || t.action !== 'rest') continue;
      const restStart = t.startBeat * this.secPerBeat;
      const restEnd = (t.startBeat + t.durationBeats) * this.secPerBeat;
      const dur = restEnd - restStart;
      // 前後の音符タップを巻き込まない広いセーフティマージン
      const margin = Math.min(this.windows.restMarginSec, dur * 0.34);

      // An on-beat strike during a boss rest is a failed guard, too.
      const guardStart = guardianOf(this.chart) ? restStart - .08 : restStart + margin;
      if (elapsedSec >= guardStart && elapsedSec <= restEnd - margin) {
        soundEngine.playRestOops();
        this.callbacks.onRestOops?.();
        this.recordResult(t, 'miss', 'おやすみ中！', elapsedSec);
        return;
      }
    }

    // 3. 空振りタップ（カウントイン中や空き時間）でも太鼓音＆バチ動きは気持ちよく反応
    soundEngine.playTaikoDon();
    this.callbacks.onHit?.('neutral');
  }

  /** 太鼓パッドまたはキーが離された瞬間 */
  public handlePressUp(elapsedSec: number): void {
    for (const t of this.targets) {
      if (t.isTeacher || t.status !== 'holding') continue;

      const startSec = t.startBeat * this.secPerBeat;
      const durSec = t.durationBeats * this.secPerBeat;
      t.heldBeats = Math.max(0,(Math.min(elapsedSec,startSec+durSec) - (t.holdStartedAtSec ?? startSec))/this.secPerBeat);
      const heldRatio = Math.max(0, (elapsedSec - startSec) / durSec);

      this.callbacks.onHoldStateChange?.(false);

      if (heldRatio >= this.windows.holdCompleteRatio) {
        t.holdProgress = 1;
        soundEngine.stopHoldTone(true);
        soundEngine.playPerfectSparkle(this.combo+1,true);
        this.callbacks.onHoldComplete?.();
        const finalGrade = t.grade ?? 'perfect';
        this.recordResult(
          t,
          finalGrade,
          finalGrade === 'perfect' ? 'のばせた！◎' : 'のばせた！○',
          elapsedSec
        );
      } else {
        t.holdProgress = Math.min(1, heldRatio);
        soundEngine.stopHoldTone(false);
        if (heldRatio >= 0.2) {
          this.recordResult(t, 'good', 'もうすこしのばそう！○', elapsedSec);
        } else {
          this.recordResult(t, 'miss', 'ながおししてみよう！', elapsedSec);
        }
      }
    }
  }

  /** 毎フレームの進行更新（お手本自動再生・長押し満了・休符通過成功・見逃し判定） */
  public update(elapsedSec: number): boolean {
    const currentBeat = elapsedSec / this.secPerBeat;
    let needsVisualRefresh = false;

    for (const t of this.targets) {
      const startSec = t.startBeat * this.secPerBeat;
      const durSec = t.durationBeats * this.secPerBeat;
      const endSec = startSec + durSec;

      // --- 先生のお手本ノーツ（自動再生＋3Dバチも同期して動く！） ---
      if (t.isTeacher) {
        if (t.action === 'tap' && !t.demoTriggered && currentBeat >= t.startBeat) {
          t.demoTriggered = true;
          t.status = 'judged';
          t.grade = 'perfect';
          soundEngine.playTaikoDon(undefined, true);
          this.callbacks.onHit?.('neutral');
          needsVisualRefresh = true;
        } else if (t.action === 'hold') {
          if (!t.demoTriggered && currentBeat >= t.startBeat) {
            t.demoTriggered = true;
            t.status = 'holding';
            soundEngine.playScheduledHoldDemo(soundEngine.currentTime, durSec * 0.94);
            this.callbacks.onHit?.('neutral');
            this.callbacks.onHoldStateChange?.(true, true);
            needsVisualRefresh = true;
          }
          if (t.status === 'holding') {
            t.holdProgress = Math.min(1, Math.max(0, (elapsedSec - startSec) / durSec));
            needsVisualRefresh = true;
            if (elapsedSec >= endSec) {
              t.holdProgress = 1;
              t.status = 'judged';
              t.grade = 'perfect';
              this.callbacks.onHoldStateChange?.(false, true);
            }
          }
        } else if (t.action === 'rest' && !t.demoTriggered && elapsedSec >= endSec - 0.06) {
          t.demoTriggered = true;
          t.status = 'judged';
          t.grade = 'perfect';
          this.callbacks.onRestSuccess?.(true);
          this.pushPopup('お手本：うん！', 'info', elapsedSec);
          needsVisualRefresh = true;
        }
        continue;
      }

      // --- プレイヤーの長押し満了チェック ---
      if (t.status === 'holding') {
        t.holdProgress = Math.min(1, Math.max(0, (elapsedSec - startSec) / durSec));
        needsVisualRefresh = true;
        if (elapsedSec >= endSec) {
          t.heldBeats = Math.max(0,(endSec - (t.holdStartedAtSec ?? startSec))/this.secPerBeat);
          t.holdProgress = 1;
          soundEngine.stopHoldTone(true);
          soundEngine.playPerfectSparkle(this.combo+1,true);
          this.callbacks.onHoldComplete?.();
          this.callbacks.onHoldStateChange?.(false);
          const finalGrade = t.grade ?? 'perfect';
          this.recordResult(
            t,
            finalGrade,
            finalGrade === 'perfect' ? 'バッチリのばせた！◎' : 'のばせた！○',
            elapsedSec
          );
        }
        continue;
      }

      if (t.status !== 'pending') continue;

      // --- プレイヤーの休符通過成功チェック ---
      if (t.action === 'rest') {
        const margin = Math.min(this.windows.restMarginSec, durSec * 0.34);
        if (elapsedSec >= endSec - margin) {
          // 休符では拍のクリックと光だけを残す。
          this.callbacks.onRestSuccess?.();
          this.recordResult(t, 'perfect', 'うん！◎', elapsedSec);
          needsVisualRefresh = true;
        }
        continue;
      }

      // --- プレイヤーの tap / hold 見逃しチェック ---
      if (elapsedSec > startSec + this.windows.goodSec) {
        this.recordResult(t, 'miss', 'ドンマイ！', elapsedSec);
        needsVisualRefresh = true;
      }
    }

    return needsVisualRefresh;
  }

  /**
   * 最終リザルト集計データの生成。
   * playedOnly: ボス戦で途中KOしたときなど、まだ演奏していない音符を振り返りに入れない。
   * 満点（maxScore）は譜面全体のまま。
   */
  public buildResultData(playedOnly = false): GameResultData {
    const played = playedOnly
      ? this.targets.filter((t) => t.isTeacher || t.status === 'judged')
      : this.targets;
    const statsByKind = {} as Record<NoteKind, NoteStatItem>;
    ALL_KINDS.forEach((k) => {
      statsByKind[k] = { kind: k, total: 0, perfect: 0, good: 0, miss: 0 };
    });

    let perfectCount = 0;
    let goodCount = 0;
    let missCount = 0;
    let playerTargetTotal = 0;

    for (const t of this.targets) {
      if (t.isTeacher) continue;
      playerTargetTotal += 1;
      if (playedOnly && t.status !== 'judged') continue;
      const st = statsByKind[t.kind];
      st.total += 1;
      const g = t.grade ?? 'miss';
      if (g === 'perfect') {
        st.perfect += 1;
        perfectCount += 1;
      } else if (g === 'good') {
        st.good += 1;
        goodCount += 1;
      } else {
        st.miss += 1;
        missCount += 1;
      }
    }

    const guardian=guardianOf(this.chart);
    return {
      fight:guardian ? judgeFight(guardian,this.targets,true) : undefined,
      taps: this.targets.filter(t=>!t.isTeacher && t.action==='tap' && t.grade && t.grade!=='miss').length,
      rests: this.targets.filter(t=>!t.isTeacher && t.action==='rest' && t.grade==='perfect').length,
      holds: played.filter(t=>!t.isTeacher && t.action==='hold')
        .map(t=>({goal:t.durationBeats,actual:t.heldBeats ?? 0})),
      chart: this.chart,
      drill: makeDrill(this.chart, played),
      tempoScale: this.tempoScale,
      score: this.score,
      maxScore: Math.max(100, playerTargetTotal * 100),
      maxCombo: this.maxCombo,
      perfectCount,
      goodCount,
      missCount,
      statsByKind,
    };
  }
}
