import { MAX_DISPATCH_GRACE_SEC } from './playbackClock';
import { HOLD_GOOD_RATIO, HOLD_PERFECT_RATIO, turnAt } from './responseTiming';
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

const EPSILON = 1e-8;

export function getJudgeWindows(mode: JudgeMode, spacingSec = Infinity, holdDurationSec = Infinity) {
  // A dense rhythm has less room between strikes. The windows must not overlap,
  // even if a preceding note was missed or the same pad was struck twice.
  const easy = mode !== 'normal';
  return {
    perfectSec: Math.min(easy ? .070 : .050, spacingSec * (easy ? .42 : .33), holdDurationSec * .09),
    goodSec: Math.min(easy ? .180 : .140, spacingSec * (easy ? .49 : .47), holdDurationSec * .18),
  };
}

/** 準備カウント中に、最初の1音の早打ちとして受け付ける幅。◎だけに限ると、少し早い1音目が無視されてミスになる。 */
export function openingEarlySec({perfectSec,goodSec}: ReturnType<typeof getJudgeWindows>) {
  return Math.max(perfectSec,goodSec*.7);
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
  detail?: string;
  /** 実際の打点との差。負の値は早い、正の値は遅い。入力のない判定には付けない。 */
  timingOffsetMs?: number;
  outcome?: 'hit'|'hold-start'|'hold-complete'|'miss'|'extra'|'rest';
}
type FeedbackDetails=Pick<FeedbackPopup,'detail'|'timingOffsetMs'|'outcome'>;

function timingText(offsetMs:number):string {
  const ms=Math.round(Math.abs(offsetMs));
  return ms===0 ? '0ms・ぴったり' : ms+'ms '+(offsetMs<0?'はやい':'おそい');
}


export interface JudgeVisualCallbacks {
  onHit?: (grade: JudgementGrade | 'neutral') => void;
  onRestSuccess?: (demo?: boolean) => void;
  onHoldComplete?: (grade: 'perfect'|'good') => void;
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
  private playerTargets: RuntimeTarget[];
  private windows = new Map<string, ReturnType<typeof getJudgeWindows>>();
  private restDeadlines = new Map<string, number>();
  private teacherNotes: RuntimeTarget[];
  private teacherAudioIndex = 0;
  private teacherAudioScheduled = false;
  private activeHold: RuntimeTarget | undefined;
  private callbacks: JudgeVisualCallbacks;

  public score = 0;
  public combo = 0;
  public maxCombo = 0;
  public extraTaps=0;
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
    this.callbacks = callbacks;

    const expanded = expandChartBlocks(chart.blocks);
    this.visuals = expanded.visuals;
    this.targets = expanded.targets;
    this.targetMap = new Map(this.targets.map((t) => [t.id, t]));
    this.playerTargets = this.targets.filter(t=>!t.isTeacher).sort((a,b)=>a.startBeat-b.startBeat);
    this.teacherNotes = this.targets.filter(t=>t.isTeacher && t.action!=='rest').sort((a,b)=>a.startBeat-b.startBeat);

    for (const [i,t] of this.playerTargets.entries()) {
      const prev=this.playerTargets[i-1], next=this.playerTargets[i+1];
      const spacing = Math.min(prev ? t.startBeat-prev.startBeat : Infinity,
        next ? next.startBeat-t.startBeat : Infinity,t.durationBeats)*this.secPerBeat;
      this.windows.set(t.id,getJudgeWindows(judgeMode,spacing,t.action==='hold'?t.durationBeats*this.secPerBeat:Infinity));
    }
    for (const [i,t] of this.playerTargets.entries()) {
      if (t.action!=='rest') continue;
      const next=this.playerTargets[i+1];
      const end=t.startBeat+t.durationBeats;
      // 前の休符が、次の音符に許された早めの入力を失敗扱いしない。
      const turn=turnAt(chart,t.startBeat);
      const endSec=end*this.secPerBeat-
        (turn?.type==='play' && Math.abs(turn.endBeat-end)<EPSILON
          ? this.turnEndGraceSec(t.durationBeats) : next && next.action!=='rest' && Math.abs(next.startBeat-end)<EPSILON
          ? this.windows.get(next.id)!.goodSec : 0);
      this.restDeadlines.set(t.id,endSec);
    }
  }

  /** 自分の番の終わりぎわの幅。お手本の1拍目に合わせて少し早く触れても、失敗にしない。 */
  private turnEndGraceSec(lastBeats=1):number {
    return getJudgeWindows(this.judgeMode,Math.min(1,lastBeats)*this.secPerBeat).goodSec;
  }

  private pushPopup(text: string, grade: JudgementGrade | 'info', sec: number, details:FeedbackDetails={}): void {
    this.latestPopup = {
      id: this.popupSeq++,
      text,
      grade,
      createdAtSec: sec,
      ...details,
    };
    this.stateVersion += 1;
  }

  private recordResult(target: RuntimeTarget, grade: JudgementGrade, label: string, sec: number, details:FeedbackDetails={}): void {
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
    this.pushPopup(label, grade, sec,details);
  }

  /** 音声時計で先生のお手本を予約。描画処理からは発音しない。 */
  public scheduleTeacherAudio(startAudioSec:number, nowAudioSec:number, lookAheadAudioSec:number):void {
    this.teacherAudioScheduled=true;
    while(this.teacherAudioIndex<this.teacherNotes.length){
      const t=this.teacherNotes[this.teacherAudioIndex];
      const at=startAudioSec+t.startBeat*this.secPerBeat;
      if(at>lookAheadAudioSec+EPSILON) break;
      this.teacherAudioIndex++;
      // 古くなったお手本をまとめて今鳴らすと、違うリズムを教えてしまう。
      if(at<nowAudioSec-.03) continue;
      if(t.action==='hold') soundEngine.playScheduledHoldDemo(at,t.durationBeats*this.secPerBeat*.94);
      else soundEngine.playTaikoDon(at,true);
    }
  }

  private openingTarget(elapsedSec:number): RuntimeTarget | undefined {
    const turn=turnAt(this.chart,elapsedSec/this.secPerBeat+EPSILON);
    const firstBeat=turn?.type==='prepare' && turnAt(this.chart,turn.endBeat)?.type==='play'
      ? turn.endBeat : !this.chart.banners?.length && elapsedSec<0 ? 0 : undefined;
    if(firstBeat===undefined) return;
    const target=this.playerTargets.find(t=>t.startBeat===firstBeat && t.action!=='rest');
    if(target && firstBeat*this.secPerBeat-elapsedSec<=openingEarlySec(this.windows.get(target.id)!)+EPSILON) return target;
  }

  /** The two widths in the lane use the same thresholds as the actual judge. */
  public visualTimingWindow(elapsedSec:number): ReturnType<typeof getJudgeWindows> | undefined {
    const turn=turnAt(this.chart,elapsedSec/this.secPerBeat+EPSILON);
    const outside=(this.chart.banners?.length && turn?.type!=='play') || elapsedSec<0 || elapsedSec>=this.chart.totalBeats*this.secPerBeat;
    if(outside) {
      const opening=this.openingTarget(elapsedSec);
      if(!opening)return;
      const win=this.windows.get(opening.id)!;
      return {perfectSec:win.perfectSec, goodSec:openingEarlySec(win)};
    }
    let nearest:RuntimeTarget|undefined, distance=Infinity;
    for (const t of this.playerTargets) {
      if(t.action==='rest'||(turn&&(t.startBeat<turn.startBeat||t.startBeat>=turn.endBeat))) continue;
      const diff=Math.abs(elapsedSec-t.startBeat*this.secPerBeat);
      if(diff<distance){nearest=t;distance=diff}
    }
    if(!nearest || distance>this.secPerBeat*.5+EPSILON)return;
    const win=this.windows.get(nearest.id)!;
    if(distance>win.goodSec && this.playerTargets.some(t=>t.action==='rest' &&
        elapsedSec>=t.startBeat*this.secPerBeat && elapsedSec<this.restDeadlines.get(t.id)!)) return;
    if(this.activeHold && distance>win.goodSec)return;
    return win;
  }

  /** 太鼓パッドまたはキーが押された瞬間。描画／音声と同じ時計に換算済み。 */
  public handlePressDown(elapsedSec: number): void {
    if (!Number.isFinite(elapsedSec)) return;
    const turn=turnAt(this.chart,elapsedSec/this.secPerBeat+EPSILON);
    const outsidePlay=(this.chart.banners?.length && turn?.type!=='play') || elapsedSec<0 || elapsedSec>=this.chart.totalBeats*this.secPerBeat;
    let opening:RuntimeTarget|undefined;
    if(outsidePlay){
      // Accept a slightly early first strike during the countdown, but not
      // extra taps on its preceding subdivisions.
      opening=this.openingTarget(elapsedSec);
      if(!opening){
        soundEngine.playTaikoDon();
        this.callbacks.onHit?.('neutral');
        return;
      }
    }

    let target: RuntimeTarget | undefined;
    let closestDiff=Infinity;
    // A judged target still owns its time window. A second strike there must
    // never be reassigned to a different note.
    for(const t of this.playerTargets){
      if(t.action==='rest'||(opening&&t!==opening)) continue;
      const diff=Math.abs(elapsedSec-t.startBeat*this.secPerBeat);
      if(diff<closestDiff && diff<=this.windows.get(t.id)!.goodSec+EPSILON){
        closestDiff=diff;
        target=t;
      }
    }

    if(target?.status==='pending'){
      if(this.activeHold) this.finishHold(this.activeHold,elapsedSec);
      this.settleBeforeInput(target,elapsedSec);
      const perfect=closestDiff<=this.windows.get(target.id)!.perfectSec+EPSILON;
      const grade=perfect?'perfect':'good';
      const offsetMs=(elapsedSec-target.startBeat*this.secPerBeat)*1000;
      target.hitOffsetMs=offsetMs;
      if (target.action==='tap') {
        soundEngine.playTaikoDon();
        if(perfect) soundEngine.playPerfectSparkle(this.combo+1);
        this.callbacks.onHit?.(grade);
        const relation=offsetMs<0?'すこし はやい':'すこし おそい';
        this.recordResult(target,grade,perfect?'ぴったり！':relation,elapsedSec,
          {outcome:'hit',timingOffsetMs:offsetMs,detail:timingText(offsetMs)});
      } else {
        target.status='holding';
        target.holdStartedAtSec=elapsedSec;
        target.holdProgress=.08;
        this.activeHold=target;
        soundEngine.startHoldTone(false);
        this.callbacks.onHit?.('neutral');
        this.callbacks.onHoldStateChange?.(true);
        this.pushPopup('ながおし中…','info',elapsedSec,
          {outcome:'hold-start',timingOffsetMs:offsetMs,detail:timingText(offsetMs)});
      }
      return;
    }

    if(!outsidePlay){
      if(!target){
        for(const t of this.playerTargets){
          if(t.action!=='rest') continue;
          const start=t.startBeat*this.secPerBeat;
          const deadline=this.restDeadlines.get(t.id)!;
          if(elapsedSec>=start-EPSILON && elapsedSec<deadline-EPSILON){
            if(t.status==='pending'){
              this.settleBeforeInput(t,elapsedSec);
              soundEngine.playRestOops();
              this.callbacks.onRestOops?.();
              this.recordResult(t,'miss','おやすみ中！',elapsedSec,{outcome:'rest',detail:'ここは たたかない'});
              return;
            }
            this.recordExtra('おやすみ中の よぶんな音',elapsedSec);
            return;
          }
        }
      }
      if(!target && turn?.type==='play' && turn.endBeat*this.secPerBeat-elapsedSec<=this.turnEndGraceSec()+EPSILON){
        soundEngine.playTaikoDon();
        this.callbacks.onHit?.('neutral');
        return;
      }
      if(target){
        this.recordExtra(target.status==='holding'?'ながおし中の よぶんな音':target.grade==='miss'?'もう はんていしたよ':'もう たたいたよ',elapsedSec,target);
        return;
      }
      // The closest actual attack (even if already judged) gives honest
      // early/late feedback. Don't redirect an extra tap to a future note.
      let nearby:RuntimeTarget|undefined, nearest=.35;
      for(const t of this.playerTargets){
        if(t.action==='rest'||(turn&&(t.startBeat<turn.startBeat||t.startBeat>=turn.endBeat))) continue;
        const diff=Math.abs(elapsedSec-t.startBeat*this.secPerBeat);
        if(diff<nearest){nearby=t;nearest=diff}
      }
      const label=nearby
        ? elapsedSec<nearby.startBeat*this.secPerBeat?'はやすぎ':'おそすぎ'
        : 'よぶんな音';
      this.recordExtra(label,elapsedSec,nearby);
      return;
    }
    soundEngine.playTaikoDon();
    this.callbacks.onHit?.('neutral');
  }

  private recordExtra(label:string,elapsedSec:number,target?:RuntimeTarget):void {
    this.extraTaps++;
    this.combo=0;
    const offsetMs=target?(elapsedSec-target.startBeat*this.secPerBeat)*1000:undefined;
    this.pushPopup(label,'miss',elapsedSec,{
      outcome:'extra',timingOffsetMs:offsetMs,
      detail:(offsetMs===undefined?'':timingText(offsetMs)+'・')+'得点なし',
    });
    soundEngine.playTaikoDon();
    this.callbacks.onHit?.('miss');
  }

  private finishHold(t:RuntimeTarget,elapsedSec:number):void {
    const started=t.holdStartedAtSec??t.startBeat*this.secPerBeat;
    const held=Math.min(t.durationBeats,Math.max(0,(Math.min(elapsedSec,(t.startBeat+t.durationBeats)*this.secPerBeat)-started)/this.secPerBeat));
    t.heldBeats=held;
    const ratio=held/t.durationBeats;
    t.holdProgress=Math.min(1,ratio);
    if(this.activeHold===t) this.activeHold=undefined;
    this.callbacks.onHoldStateChange?.(false);
    const timingOffsetMs=t.hitOffsetMs;
    const detail=held.toFixed(2)+' / '+t.durationBeats+' はく'+
      (timingOffsetMs===undefined?'':'・'+timingText(timingOffsetMs));
    const details={outcome:'hold-complete' as const,timingOffsetMs,detail};
    if(ratio+EPSILON>=HOLD_GOOD_RATIO){
      const perfect=Math.abs((timingOffsetMs??0)/1000)<=this.windows.get(t.id)!.perfectSec+EPSILON
        && ratio+EPSILON>=HOLD_PERFECT_RATIO;
      const grade=perfect?'perfect':'good';
      soundEngine.stopHoldTone(true);
      if(perfect)soundEngine.playPerfectSparkle(this.combo+1,true);
      this.callbacks.onHoldComplete?.(grade);
      this.recordResult(t,grade,perfect?'ぴったり のばせた！':
        ratio+EPSILON<HOLD_PERFECT_RATIO?'もうすこし のばそう':'のばせた！',elapsedSec,details);
    } else {
      soundEngine.stopHoldTone(false);
      this.recordResult(t,'miss','もっと のばそう！',elapsedSec,details);
    }
  }

  /** 太鼓パッドまたはキーが離された瞬間 */
  public handlePressUp(elapsedSec: number): void {
    if(this.activeHold && Number.isFinite(elapsedSec)) this.finishHold(this.activeHold,elapsedSec);
  }

  private settlePending(t:RuntimeTarget, finalizedSec:number, elapsedSec:number):boolean {
    if(t.status!=='pending') return false;
    if(t.action==='rest'){
      if(finalizedSec+EPSILON>=this.restDeadlines.get(t.id)!){
        this.callbacks.onRestSuccess?.();
        this.recordResult(t,'perfect','うん！',elapsedSec,{outcome:'rest',detail:'ちゃんと まてた'});
        return true;
      }
    } else if(finalizedSec>t.startBeat*this.secPerBeat+this.windows.get(t.id)!.goodSec+EPSILON){
      this.recordResult(t,'miss','たたけなかった',elapsedSec,{outcome:'miss',detail:'音符の時刻を すぎたよ'});
      return true;
    }
    return false;
  }

  private settleBeforeInput(target:RuntimeTarget, elapsedSec:number):void {
    // Native input events are delivered in input order. A later input can
    // settle an already missed earlier note without waiting on a drawing frame.
    // This preserves combo order even when expiry grace overlaps the next beat.
    const turn = turnAt(this.chart,target.startBeat);
    for(const t of this.playerTargets){
      if(t.startBeat>=target.startBeat) break;
      if(turn && t.startBeat<turn.startBeat) continue;
      this.settlePending(t,elapsedSec,elapsedSec);
    }
  }

  /** 毎フレームの進行更新（お手本自動再生・長押し満了・休符通過成功・見逃し判定） */
  public update(elapsedSec: number, expirationGraceSec = 0): boolean {
    const currentBeat = elapsedSec / this.secPerBeat;
    // Native input timestamps may be delivered after a drawing frame. Wait a
    // little before finalizing automatic judgements, without moving note times.
    const grace=Math.max(0,Math.min(MAX_DISPATCH_GRACE_SEC,expirationGraceSec));
    const finalizedSec=elapsedSec-grace;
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
          if(!this.teacherAudioScheduled) soundEngine.playTaikoDon(undefined, true);
          this.callbacks.onHit?.('neutral');
          needsVisualRefresh = true;
        } else if (t.action === 'hold') {
          if (!t.demoTriggered && currentBeat >= t.startBeat) {
            t.demoTriggered = true;
            t.status = 'holding';
            if(!this.teacherAudioScheduled) soundEngine.playScheduledHoldDemo(soundEngine.currentTime, durSec * 0.94);
            this.callbacks.onHit?.('neutral');
            this.callbacks.onHoldStateChange?.(true, true);
            needsVisualRefresh = true;
          }
          if (t.status === 'holding') {
            t.holdProgress = Math.min(1, Math.max(0, (elapsedSec - startSec) / durSec));
            if (elapsedSec >= endSec) {
              needsVisualRefresh = true;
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
        t.holdProgress=Math.min(1,Math.max(0,(elapsedSec-(t.holdStartedAtSec??startSec))/durSec));
        // バーの伸びは譜面のスクロールと同時に直接描画する。終了時だけ判定表示を更新。
        if(finalizedSec+EPSILON>=endSec) {
          this.finishHold(t,endSec);
          needsVisualRefresh=true;
        }
        continue;
      }

      if(this.settlePending(t,finalizedSec,elapsedSec)) needsVisualRefresh=true;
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

    // Report only observed successful strikes (including hold starts), not
    // rests, missing strikes, or extraneous touches; this is not a full-run score.
    const offsets=this.playerTargets.filter(t=>t.status==='judged' && t.grade!=='miss' && Number.isFinite(t.hitOffsetMs)).map(t=>t.hitOffsetMs!);
    const timing=offsets.length?{
      early:offsets.filter(ms=>ms< -10).length,
      late:offsets.filter(ms=>ms>10).length,
      onTime:offsets.filter(ms=>Math.abs(ms)<=10).length,
      meanAbsOffsetMs:Math.round(offsets.reduce((sum,ms)=>sum+Math.abs(ms),0)/offsets.length),
      sampleCount:offsets.length,
    }:undefined;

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
      extraTaps:this.extraTaps,
      timing,
      perfectCount,
      goodCount,
      missCount,
      statsByKind,
    };
  }
}
