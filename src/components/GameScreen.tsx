import { MAX_FRAME_GAP_MS, PlaybackClock } from '../game/playbackClock';
import { HANDOFF, handoffStep, roundAt, turnAt } from '../game/responseTiming';
import { prefersReducedMotion } from '../game/motion';
import { ChargeBanner } from './ChargeBanner';
import { FinisherCharge, FIRE_MS, IMPACT_MS } from '../game/finisher';
import { GameIcon } from './GameIcon';
import { BossPhase, TurnGuide } from './Battle';
import { BossQuizOverlay } from './BossQuizOverlay';
import { BossQuizQuestion, BossQuizSummary, buildBossQuiz } from '../game/bossQuiz';
import { guardianOf, judgeFight } from '../game/guardians';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { soundEngine } from '../audio/SoundEngine';
import { PauseControl, PauseView } from '../audio/PauseControl';
import { PauseOverlay } from './PauseOverlay';
import { FeedbackPopup, JudgeEngine } from '../game/JudgeEngine';
import { AppSettings, GameResultData, RuntimeTarget, StageChart } from '../types/music';
import { LaneFxHandle, RhythmLane } from './RhythmLane';
import { R, SegText } from './RubyText';
import { NoteSvg } from './NoteSvg';
import { TaikoStage3D, TaikoStage3DHandle } from './TaikoStage3D';

interface GameScreenProps {
  pet: import('../game/adventure').Progress;
  adventure:boolean;
  chart: StageChart;
  settings: AppSettings;
  onToggleFurigana: () => void;
  onToggleGuide: () => void;
  onBack: () => void;
  onRestart: () => void;
  onFinish: (result: GameResultData) => void;
  isMobileLayout: boolean;
}

const COUNT_IN_BEATS = 4;

export const GameScreen: React.FC<GameScreenProps> = ({
  chart, pet, adventure,
  settings,
  onToggleFurigana,
  onToggleGuide,
  onBack,
  onRestart,
  onFinish,
  isMobileLayout,
}) => {
  const boss = guardianOf(chart);
  const [intro, setIntro] = useState(!!boss);
  const [stageReady, setStageReady] = useState(false);
  const onStageReady = useCallback(() => setStageReady(true), []);
  const [interrupted,setInterrupted]=useState(false);
  const endIntro = useCallback(() => setIntro(false), []);
  const blind = chart.ear === 3;
  const taiko3DRef = useRef<TaikoStage3DHandle>(null);
  const laneFxRef = useRef<LaneFxHandle>(null);
  const scrollWorldRef = useRef<HTMLDivElement>(null);
  const holdFills = useRef(new Map<RuntimeTarget, HTMLDivElement>());
  const timingWindowRef = useRef<HTMLDivElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);

  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;
  const [bossPhase, setBossPhase] = useState<BossPhase>('rhythm');
  const bossPhaseRef = useRef<BossPhase>('rhythm');
  bossPhaseRef.current = bossPhase;
  const [quizQuestions, setQuizQuestions] = useState<BossQuizQuestion[]>([]);
  const quizSummaryRef = useRef<BossQuizSummary | undefined>(undefined);
  const pendingResultRef = useRef<GameResultData | null>(null);
  const [charge] = useState(() => new FinisherCharge());
  const [chargeHits,setChargeHits] = useState(0);
  const [landed,setLanded] = useState(false);
  const impactTimerRef = useRef<number | null>(null);
  const finisherTimerRef = useRef<number | null>(null);
  const koTimerRef = useRef<number | null>(null);
  const prevDamageRef = useRef<number>(0);
  const transformedRef = useRef<boolean>(false);
  const [hurt, setHurt] = useState(false);
  const hurtTimerRef = useRef<number | null>(null);
  const [initialEngine] = useState(() =>
    new JudgeEngine(chart, settings.tempoScale, {}, settings.judgeMode)
  );
  const engineRef = useRef(initialEngine);
  const clockRef = useRef<PlaybackClock | null>(null);
  const startAudioSecRef = useRef<number>(0);
  const lastFrameElapsedRef = useRef<number>(NaN);
  const nextMetronomeBeatRef = useRef<number>(-COUNT_IN_BEATS);
  const finishedRef = useRef<boolean>(false);
  const pauseRef = useRef<PauseControl | null>(null);
  const stopPlaybackRef = useRef<() => void>(() => {});
  const [pauseView, setPauseView] = useState<PauseView>('playing');

  const [halfBeat,setHalfBeat]=useState(-4);
  const [integerBeat, setIntegerBeat] = useState<number>(-COUNT_IN_BEATS);
  const [score, setScore] = useState<number>(0);
  const [combo, setCombo] = useState<number>(0);
  const [comboCutin, setComboCutin] = useState<number | null>(null);
  const prevComboRef = useRef<number>(0);
  const prevSkillsRef = useRef<number>(0);
  const prevGuardsRef = useRef<number>(0);
  const cutinTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const prev = prevComboRef.current;
    prevComboRef.current = combo;
    if (combo > prev && [5, 10, 20, 30, 50].includes(combo)) {
      setComboCutin(combo);
      if (cutinTimerRef.current !== null) window.clearTimeout(cutinTimerRef.current);
      cutinTimerRef.current = window.setTimeout(() => {
        setComboCutin(null);
        cutinTimerRef.current = null;
      }, 950);
    }
  }, [combo]);

  useEffect(() => {
    return () => {
      if (cutinTimerRef.current !== null) window.clearTimeout(cutinTimerRef.current);
      if (impactTimerRef.current !== null) window.clearTimeout(impactTimerRef.current);
      if (finisherTimerRef.current !== null) window.clearTimeout(finisherTimerRef.current);
      if (koTimerRef.current !== null) window.clearTimeout(koTimerRef.current);
      if (hurtTimerRef.current !== null) window.clearTimeout(hurtTimerRef.current);
    };
  }, []);
  const [popup, setPopup] = useState<FeedbackPopup | null>(null);
  const hitTriggeredInPressRef = useRef<boolean>(false);
  const [renderTick, setRenderTick] = useState<number>(0);

  const denseChart = useMemo(()=>chart.blocks.some(b=>b.kind==='sixteenth_quad'),[chart]);
  const pxPerBeat = isMobileLayout ? (denseChart ? 144 : 126) : 180;
  const judgeLineX = isMobileLayout ? 64 : 114;
  const pxPerBeatRef = useRef(pxPerBeat);
  pxPerBeatRef.current = pxPerBeat;

  const showScore = useCallback(() => {
    const { score, combo } = engineRef.current;
    setScore(score);
    setCombo(combo);
    taiko3DRef.current?.setCombo(combo);
  }, []);

  /** ボスのわざ返しが新しく成功していたら、その音を鳴らす */
  const playNewSkill = useCallback((skills: number) => {
    if (!boss || skills <= prevSkillsRef.current) return;
    prevSkillsRef.current = skills;
    if (boss.index > 0) soundEngine.playSkillHit(boss.model);
  }, [boss]);

  /** 叩いた・離した直後の点数・コンボ・判定の文字を画面に出す */
  const showInputResult = useCallback(() => {
    const engine = engineRef.current;
    showScore();
    if (boss && bossPhaseRef.current === 'rhythm') {
      playNewSkill(judgeFight(boss, engine.targets, false).skills);
    }
    setRenderTick((t) => t + 1);
    if (engine.latestPopup) setPopup(engine.latestPopup);
  }, [boss, showScore, playNewSkill]);

  // 音声スケジューラ＆60fps GPU直結アニメーションループ
  useEffect(() => {
    if (intro || !stageReady) return;
    let rafId = 0;
    let schedulerTimer = 0;
    let playGroup: ReturnType<typeof soundEngine.createScheduleGroup> | undefined;
    let stopMelody: (() => void) | undefined;
    let stopBossBgm: (() => void) | undefined;
    let cancelled = false;
    let lastHalf=-4;
    let lastIntBeat = -COUNT_IN_BEATS;
    let lastPopupId = -1;

    const engine = new JudgeEngine(
      chart,
      settings.tempoScale,
      {
        onHit: (grade) => {
          if (!(blind || boss) || grade !== 'neutral') taiko3DRef.current?.triggerHit(grade);
          if (!blind && grade !== 'neutral') {
            hitTriggeredInPressRef.current = true;
            laneFxRef.current?.trigger(grade);
          }
        },
        onRestSuccess: (demo) => {
          if (!blind && !(boss && demo)) taiko3DRef.current?.triggerRestSuccess(demo);
          if (!blind && !demo) laneFxRef.current?.trigger('rest');
        },
        onHoldComplete: (grade) => {
          if (!blind) {
            taiko3DRef.current?.triggerHoldComplete(grade);
            laneFxRef.current?.trigger(grade==='perfect'?'release':'good');
          }
        },
        onRestOops: () => {
          taiko3DRef.current?.triggerRestOops();
          if (!blind) {
            hitTriggeredInPressRef.current = true;
            laneFxRef.current?.trigger('miss');
          }
        },
        onHoldStateChange: (holding,demo) => !blind && !(boss && demo) && taiko3DRef.current?.setHoldingState(holding,demo),
      },
      settings.judgeMode
    );
    engineRef.current = engine;
    finishedRef.current = false;
    lastFrameElapsedRef.current=NaN;
    setRenderTick((t) => t + 1);

    const startPlayback = async () => {
      // 登場シーン中の着信などで音を再開できないときも、待ち続けずに「つづける」を出す
      const ctx = soundEngine.getContext();
      await Promise.race([
        soundEngine.unlock().catch(() => {}),
        new Promise((resolve) => window.setTimeout(resolve, 1500)),
      ]);
      if (cancelled) return;

      const clock = new PlaybackClock(ctx);
      clockRef.current = clock;
      playGroup = soundEngine.createScheduleGroup();
      const pause = new PauseControl(ctx, {
        canPause: () => !finishedRef.current && bossPhaseRef.current === 'rhythm',
        mute: (on) => soundEngine.setMuted(on),
        onChange: (view) => {
          setPauseView(view);
          clock.reset();
          if (view === 'paused') {
            laneFxRef.current?.setPressed(false);
            // The pad clears its active pointers on pause; do not credit a hold
            // that is no longer physically being held after resumption.
            if(Number.isFinite(lastFrameElapsedRef.current) && engine.targets.some(t=>!t.isTeacher && t.status==='holding')){
              engine.handlePressUp(lastFrameElapsedRef.current);
              showInputResult();
            }
          }
        },
      });
      pauseRef.current = pause;

      const secPerBeat = engine.secPerBeat;
      const countInStartAudio = ctx.currentTime + 0.35;
      startAudioSecRef.current = countInStartAudio + COUNT_IN_BEATS * secPerBeat;
      nextMetronomeBeatRef.current = -COUNT_IN_BEATS;
      if (chart.melody) stopMelody = soundEngine.playMelody(chart.melody, startAudioSecRef.current, secPerBeat);
      if (boss) {
        stopBossBgm = soundEngine.playBossBgm(
          boss.model,
          startAudioSecRef.current,
          secPerBeat,
          chart.totalBeats,
          chart.banners,
          chart.formBeat
        );
      }

      const schedule = () => {
        if (cancelled || finishedRef.current || !pause.playing || ctx.state !== 'running') return;
        const nowAudio = soundEngine.currentTime;
        const lookAheadAudio = nowAudio + 0.5;

        playGroup?.schedule(() => {
          engine.scheduleTeacherAudio(startAudioSecRef.current, nowAudio, lookAheadAudio);
          while (true) {
            const b = nextMetronomeBeatRef.current;
            if (b >= chart.totalBeats) break;
            const beatAudioTime = startAudioSecRef.current + b * secPerBeat;
            if (beatAudioTime > lookAheadAudio) break;

            if (beatAudioTime >= nowAudio - 0.03) {
              const mod = ((b % 4) + 4) % 4;
              const prep = handoffStep(turnAt(chart, b), b);
              // 拍の音を追加せず、同じ音声時計のクリックを合図に切り替える。
              soundEngine.scheduleMetronomeClick(
                beatAudioTime, prep === undefined ? mod === 0 : prep === HANDOFF.length - 1,
                settings.metronomeVolume, b < 0 || prep !== undefined
              );
            }
            nextMetronomeBeatRef.current += 1;
          }
        });
      };
      schedule();
      schedulerTimer = window.setInterval(schedule,25);

      const endPerformance = () => {
        finishedRef.current = true;
        clearInterval(schedulerTimer);
        playGroup?.stop();
        stopMelody?.();
        stopBossBgm?.();
        soundEngine.stopHoldTone(false);
        taiko3DRef.current?.setHoldingState(false);
      };

      let cueIndex = 0;
      // Check each player judgement once, including automatic misses and released holds.
      let resultIndex = 0;
      let cleanRun = true;
      let trackedVersion=-1;
      let cachedFight=boss ? judgeFight(boss, engine.targets, false) : undefined;
      let nonBossFinale=false;
      let finaleCheckedVersion=-2;
      let lastFrameMs=performance.now();
      let timingGuideKey='';
      const tick = () => {
        if (cancelled) return;
        const frameMs=performance.now(), frameGap=frameMs-lastFrameMs;
        lastFrameMs=frameMs;
        if (!pause.playing || ctx.state !== 'running') {
          rafId = requestAnimationFrame(tick);
          return;
        }
        // A long freeze is not a performance mistake. Do not turn dropped time into a loss.
        if(frameGap>MAX_FRAME_GAP_MS+1e-6){
          endPerformance();
          laneFxRef.current?.setPressed(false);
          setInterrupted(true);
          return;
        }
        const elapsedSec = clock.now(frameMs) - startAudioSecRef.current;
        lastFrameElapsedRef.current=elapsedSec;
        const beat = elapsedSec / secPerBeat;

        // 1. GPU直結：スクロール層とプログレスバーと3Dステージの拍同期をDOM/Ref直接更新（React再描画ゼロ！）
        if (scrollWorldRef.current) {
          scrollWorldRef.current.style.transform = `translate3d(${-beat * pxPerBeatRef.current}px, 0, 0)`;
        }
        const timingGuide=timingWindowRef.current;
        if(timingGuide){
          const window=engine.visualTimingWindow(elapsedSec);
          const key=window ? [window.goodSec,window.perfectSec,pxPerBeatRef.current].join(':') : 'none';
          if(key!==timingGuideKey){
            timingGuideKey=key;
            timingGuide.dataset.active=String(!!window);
            if(window){
              timingGuide.style.setProperty('--good-width', (2*window.goodSec/secPerBeat*pxPerBeatRef.current)+'px');
              timingGuide.style.setProperty('--perfect-width', (2*window.perfectSec/secPerBeat*pxPerBeatRef.current)+'px');
            }
          }
        }
        if (progressBarRef.current) {
          const ratio = Math.min(1, Math.max(0, beat / chart.totalBeats));
          progressBarRef.current.style.transform = `scaleX(${ratio})`;
        }
        while (cueIndex < engine.targets.length) {
          const t = engine.targets[cueIndex];
          if (beat < t.startBeat + t.durationBeats) break;
          cueIndex++;
        }
        const current = engine.targets[cueIndex];
        const cue = current && beat >= current.startBeat ? current : undefined;


        // 2. 判定更新（状態変化があったフレームだけ軽量更新）
        const changed = engine.update(elapsedSec,clock.dispatchGraceSec);
        for (const [note, fill] of holdFills.current) {
          fill.style.transform = `scaleX(${note.holdProgress ?? 0})`;
        }
        let justMissed = false;
        while (resultIndex < engine.targets.length) {
          const note = engine.targets[resultIndex];
          if (!note.isTeacher) {
            if (note.status !== 'judged') break;
            if (note.grade === 'miss') {
              justMissed = true;
              cleanRun = false;
            }
          }
          resultIndex++;
        }
        const judgmentChanged=trackedVersion!==engine.stateVersion;
        if(judgmentChanged){
          trackedVersion=engine.stateVersion;
          if(boss) cachedFight=judgeFight(boss,engine.targets,false);
        }
        const nearPerfect = cleanRun && engine.extraTaps===0 && engine.combo > 0 && beat >= chart.totalBeats - 4;
        if (!boss && !nonBossFinale && beat >= chart.totalBeats && finaleCheckedVersion!==engine.stateVersion) {
          finaleCheckedVersion=engine.stateVersion;
          nonBossFinale = cleanRun && engine.extraTaps===0 && engine.targets.every(t => t.isTeacher || (t.status === 'judged' && t.grade !== 'miss'));
        }
        const finale = boss ? bossPhaseRef.current === 'finisher_firing' : nonBossFinale;
        taiko3DRef.current?.setBeatPhase(Math.max(-COUNT_IN_BEATS, beat), blind ? undefined : cue?.action, finale, nearPerfect, justMissed);
        if (changed) {
          showScore();
          if (cachedFight && bossPhaseRef.current === 'rhythm') {
            const cur = cachedFight;
            playNewSkill(cur.skills);
            if (cur.guards > prevGuardsRef.current) {
              prevGuardsRef.current = cur.guards;
              soundEngine.playGuardReflect();
            }
          }
          setRenderTick((t) => t + 1);
        }

        // 3. 整数拍が変わったときだけ拍ランプ・カウントインを更新
        const floored = Math.max(-COUNT_IN_BEATS, Math.floor(beat));
        if(boss){
          // 変身の8拍には音符がない。残りの拍数を表示する整数拍だけ更新する。
          const half=beat>=boss.formBeat && beat<boss.formBeat+8 ? floored : Math.floor(beat*2)/2;
          if(lastHalf!==half){lastHalf=half;setHalfBeat(half)}
        }
        if (floored !== lastIntBeat) {
          lastIntBeat = floored;
          setIntegerBeat(floored);
        }

        // 4. ポップアップ表示期限管理
        const activePopup =
          engine.latestPopup && elapsedSec - engine.latestPopup.createdAtSec < 1.15
            ? engine.latestPopup
            : null;
        const nextPopupId = activePopup?.id ?? -1;
        if (nextPopupId !== lastPopupId) {
          lastPopupId = nextPopupId;
          setPopup(activePopup);
        }

        // 変身タイムの3拍目で、ボスが雄叫びを上げて第二形態に（画面の閃光・3Dの変化と同じ拍）
        if (boss && !finishedRef.current && bossPhaseRef.current === 'rhythm'
          && !transformedRef.current && beat >= boss.formBeat + 2) {
          transformedRef.current = true;
          soundEngine.playBossTransform();
        }

        // ボスの攻撃でハートがなくなったら、その場で負け
        if (cachedFight && !finishedRef.current && bossPhaseRef.current === 'rhythm') {
          const cur = cachedFight;
          if (cur.damage > prevDamageRef.current) {
            prevDamageRef.current = cur.damage;
            if (!cur.ko) soundEngine.playPlayerHurt();
            setHurt(true);
            if (hurtTimerRef.current !== null) window.clearTimeout(hurtTimerRef.current);
            hurtTimerRef.current = window.setTimeout(() => {
              hurtTimerRef.current = null;
              setHurt(false);
            }, 320);
          }
          if (cur.ko) {
            endPerformance();
            laneFxRef.current?.setPressed(false);
            bossPhaseRef.current = 'ko';
            setBossPhase('ko');
            soundEngine.playPlayerDown();
            const reduced = prefersReducedMotion();
            koTimerRef.current = window.setTimeout(() => {
              koTimerRef.current = null;
              finishRef.current(engine.buildResultData(true));
            }, reduced ? 800 : 1500);
            return;
          }
        }

        if (boss && !finishedRef.current && beat >= chart.totalBeats + 0.8 && resultIndex === engine.targets.length) {
          const outcome = judgeFight(boss, engine.targets, true);
          if (outcome.won) {
            endPerformance();
            const resultData = engine.buildResultData();
            pendingResultRef.current = resultData;
            const questions = buildBossQuiz(boss, resultData.statsByKind);
            soundEngine.playBossStagger();
            if (questions.length > 0) {
              setQuizQuestions(questions);
              setBossPhase('quiz');
            } else {
              setBossPhase('finisher_ready');
            }
            return;
          }
        }

        if (beat >= chart.totalBeats + (boss ? 3 : 1.2) && !finishedRef.current) {
          endPerformance();
          finishRef.current(engine.buildResultData());
          return;
        }

        rafId = requestAnimationFrame(tick);
      };

      rafId = requestAnimationFrame(tick);
      // ボスの登場シーンの間に別の画面へ移っていたとき
      if (document.hidden || ctx.state !== 'running') pause.pause();
    };

    startPlayback();
    const pauseWhenHidden = () => {
      if (document.hidden) pauseRef.current?.pause();
    };
    document.addEventListener('visibilitychange', pauseWhenHidden);

    const stopPlayback = () => {
      if (cancelled) return;
      cancelled = true;
      document.removeEventListener('visibilitychange', pauseWhenHidden);
      cancelAnimationFrame(rafId);
      clearInterval(schedulerTimer);
      playGroup?.stop();
      clockRef.current = null;
      stopMelody?.();
      stopBossBgm?.();
      soundEngine.stopHoldTone(false);
      pauseRef.current?.close();
      pauseRef.current = null;
    };
    stopPlaybackRef.current = stopPlayback;
    return () => {
      stopPlayback();
      setPauseView('playing');
    };
  }, [intro, stageReady, chart, settings.tempoScale, settings.metronomeVolume, settings.judgeMode]);

  const fireFinisher = useCallback(() => {
    if (bossPhaseRef.current !== 'finisher_ready') return;
    setBossPhase('finisher_firing');
    bossPhaseRef.current = 'finisher_firing';
    laneFxRef.current?.setPressed(false);
    impactTimerRef.current = window.setTimeout(() => setLanded(true), IMPACT_MS);
    soundEngine.playBossFinisher(boss?.model);
    taiko3DRef.current?.triggerFinisher();

    const reduced = prefersReducedMotion();
    const waitMs = reduced ? 1500 : FIRE_MS;

    if (finisherTimerRef.current !== null) window.clearTimeout(finisherTimerRef.current);
    finisherTimerRef.current = window.setTimeout(() => {
      finisherTimerRef.current = null;
      const base = pendingResultRef.current ?? engineRef.current.buildResultData();
      finishRef.current({
        ...base,
        quiz: quizSummaryRef.current,
      });
    }, waitMs);
  }, [boss?.model]);

  const handleQuizComplete = useCallback((summary: BossQuizSummary) => {
    quizSummaryRef.current = summary;
    setBossPhase('finisher_ready');
    bossPhaseRef.current = 'finisher_ready';
  }, []);

  const handlePressDown = useCallback((timeStamp?: number) => {
    if (bossPhaseRef.current === 'quiz' || bossPhaseRef.current === 'finisher_firing') return;
    if (bossPhaseRef.current === 'finisher_ready') {
      if (!charge.tap(performance.now())) return;
      if (charge.hits === 1) {
        finisherTimerRef.current = window.setTimeout(fireFinisher, charge.deadline - performance.now());
      }
      setChargeHits(charge.hits);
      taiko3DRef.current?.triggerHit('neutral');
      soundEngine.playChargeHit(charge.hits,charge.power);
      return;
    }
    if (finishedRef.current || !clockRef.current || pauseRef.current?.playing !== true) return;
    const elapsedSec = (blind ? clockRef.current.event(timeStamp) : clockRef.current.laneEvent(timeStamp)) - startAudioSecRef.current;
    if(!Number.isFinite(elapsedSec))return;
    laneFxRef.current?.setPressed(true);
    hitTriggeredInPressRef.current = false;
    const engine = engineRef.current;
    const previousPopup = engine.latestPopup;
    soundEngine.withPlayerHit(timeStamp, () => engine.handlePressDown(elapsedSec));
    if (!blind && !hitTriggeredInPressRef.current) {
      if(turnAt(chart,elapsedSec/engineRef.current.secPerBeat)?.type!=='prepare' && turnAt(chart,elapsedSec/engineRef.current.secPerBeat)?.type!=='listen') laneFxRef.current?.trigger('empty');
    }
    showInputResult();
    return engine.latestPopup !== previousPopup && engine.latestPopup?.outcome === 'hold-start';
  }, [blind, charge, chart, fireFinisher, showInputResult]);

  const handlePressUp = useCallback((timeStamp?: number) => {
    laneFxRef.current?.setPressed(false);
    if (bossPhaseRef.current !== 'rhythm' || finishedRef.current) return;
    if (!clockRef.current || pauseRef.current?.playing !== true) return;
    const elapsedSec = (blind ? clockRef.current.event(timeStamp) : clockRef.current.laneEvent(timeStamp)) - startAudioSecRef.current;
    // Releasing a held note must not leave it sounding if an old frame is unavailable.
    if(!Number.isFinite(elapsedSec)){
      if(engineRef.current.targets.some(t=>!t.isTeacher && t.status==='holding')){
        finishedRef.current=true;
        stopPlaybackRef.current();
        setInterrupted(true);
      }
      return;
    }
    const engine = engineRef.current;
    const previousPopup = engine.latestPopup;
    engine.handlePressUp(elapsedSec);
    // A tap release only changes the ring. A hold release also judges the note.
    if (engine.latestPopup !== previousPopup) showInputResult();
  }, [blind, showInputResult]);

  const block=boss && chart.blocks.find(b=>halfBeat>=b.startBeat && halfBeat<b.startBeat+b.durationBeats);
  const ended=integerBeat>=chart.totalBeats;
  const engine=engineRef.current;
  const rawFight=useMemo(()=>boss ? judgeFight(boss,engine.targets,ended) : undefined,[boss,engine,engine.stateVersion,ended]);
  const displayedHp = rawFight
    ? landed
      ? 0
      : rawFight.won
      ? 1
      : rawFight.hp
    : 0;
  const fight=boss && rawFight ? {...rawFight,
    hp: displayedHp,
    guardian:boss,block,beat:integerBeat,secPerBeat:engineRef.current.secPerBeat,
    phase: bossPhase, chargeHits,
    failedGuard:engineRef.current.targets.some(t=>!t.isTeacher && t.action==='rest' && t.startBeat===block?.startBeat && t.grade==='miss')} : undefined;
  const heartsLeft = fight ? Math.max(0, fight.hearts - fight.damage) : 0;
  const activeBeatIndex = ((integerBeat % 4) + 4) % 4;
  const isCountingIn = integerBeat < 0;
  const countInNumber = Math.min(4, Math.max(1, integerBeat + 5));

  const activeBanner = turnAt(chart, integerBeat);
  const prep = handoffStep(activeBanner, integerBeat);
  const showCount = bossPhase==='rhythm' && (isCountingIn || prep!==undefined);
  const nextBlock = showCount && !blind && chart.blocks.find(b=>b.startBeat===(isCountingIn?0:activeBanner?.endBeat));
  const previewWords = chart.ear ? chart.ear===1 : settings.showGuide;
  const nextIsRest = previewWords && !!nextBlock && nextBlock.kind.endsWith('_rest');
  const nextCountHint = isCountingIn
    ? (boss ? 'まずは おてほんを きこう' : 'リズムにあわせて スタート')
    : prep===HANDOFF.length-1
      ? (nextIsRest ? 'はじめは「うん」' : 'つぎの はくから たたこう')
      : 'つぎは きみのばん';
  const showJudgment = bossPhase==='rhythm' && !showCount && (!activeBanner || activeBanner.type==='play') && popup;
  const feedbackMark = showJudgment ? ({perfect:'◎',good:'○',miss:'×',info:''})[showJudgment.grade] : '';

  return (
    <div data-warming={!stageReady || undefined} data-intro={intro || undefined} data-hurt={hurt || undefined} data-guardian={boss?.model} data-turn={activeBanner?.type} className={`game-screen game-3d-theme ${boss?"boss-game":""} ${isMobileLayout ? 'game-mobile' : 'game-desktop'}`}>
      {/* 上部バー */}
      <header className="game-topbar">
        <div className="game-topbar-left">
        <button type="button" className="btn-ghost-sm" onClick={onBack} aria-label={adventure ? 'ひろばに もどる' : '曲えらびに もどる'}>
          ← <span className="game-back-label">{adventure ? 'ひろば' : <><R k="曲" r="きょく" />えらび</>}</span>
        </button>

        <button
          type="button"
          className="btn-ghost-sm game-pause-button"
          aria-label="とめる"
          disabled={!stageReady || intro || bossPhase !== 'rhythm'}
          onClick={() => pauseRef.current?.pause()}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>
        </button>
        </div>

        <div className="game-song-badge">
          <span><GameIcon name={chart.icon}/></span>
          <strong>
            <SegText segments={chart.titleSegments} />
          </strong>
          {settings.tempoScale < 1 && <span className="tempo-pill">ゆっくり</span>}
        </div>

        <div className="game-quick-toggles">
          <button
            type="button"
            className={`pill-toggle ${settings.furigana ? 'on' : ''}`}
            onClick={onToggleFurigana}
          >
            ふりがな {settings.furigana ? 'ON' : 'OFF'}
          </button>
          {!chart.ear && <button
            type="button"
            className={`pill-toggle ${settings.showGuide ? 'on' : ''}`}
            onClick={onToggleGuide}
          >
            ガイド {settings.showGuide ? 'ON' : 'OFF'}
          </button>}
        </div>
      </header>

      {/* 進行プログレスバー */}
      <div className="song-progress-bar">
        <div ref={progressBarRef} className="song-progress-fill" style={{ transform: 'scaleX(0)' }} />
      </div>

      {/* ステータス（4拍メトロノームランプ ＋ スコア・コンボ） */}
      <div className="game-hud-row">
        <div className="beat-lamps" aria-label="4拍カウント">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className={`beat-lamp ${activeBeatIndex === i ? 'lit' : ''} ${i === 0 ? 'first-beat' : ''}`}
            >
              {i + 1}
            </div>
          ))}
        </div>

        {fight && <div className="boss-hp"><GameIcon name={fight.guardian.index===0?'oni':chart.icon}/> {fight.guardian.name}
          <span role="meter" aria-label={fight.guardian.name+'の力'} aria-valuenow={fight.hp} aria-valuemin={0} aria-valuemax={fight.guardian.goal+1}>
            <i className="hp-trail" style={{width:fight.hp/(fight.guardian.goal+1)*100+'%'}}/>
            <i style={{width:fight.hp/(fight.guardian.goal+1)*100+'%'}}/>
          </span>
        </div>}
        {fight && <div className="player-hearts" role="img" aria-label={'のこり ハート '+heartsLeft}
          data-pinch={heartsLeft===1 || undefined}>
          {Array.from({length:fight.hearts},(_,i)=><svg key={i} viewBox="0 0 24 24" data-lost={i>=heartsLeft || undefined}>
            <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
          </svg>)}
        </div>}
        <div className="score-combo-box">
          {!boss && combo >= 10 && <span className="fever-badge"><GameIcon name="sparkle"/> フィーバー！</span>}
          <div className={`combo-pill ${combo >= 5 ? 'combo-hot' : ''}`}>
            <strong key={combo} className={combo ? "combo-gain" : undefined}>{combo}</strong> コンボ{combo >= 5 && <GameIcon name="fire"/>}
          </div>
          <div className="score-pill">
            <strong>{score}</strong> <R k="点" r="てん" />
          </div>
        </div>
      </div>

      {/* 60fpsなめらかリズムレーン */}
      <div className="lane-stage-container">
        {boss && (bossPhase === 'finisher_ready' || bossPhase === 'finisher_firing') && (
          <ChargeBanner name={boss.finish} hits={chargeHits} deadline={charge.deadline}
            onTap={()=>handlePressDown()} firing={bossPhase==='finisher_firing'}/>
        )}
        {blind ? (
          <div className="blind-lane">
            {!isCountingIn && prep === undefined && (
              <span key={activeBanner?.type ?? 'idle'} className="blind-cue">
                {activeBanner?.type === 'listen' ? (
                  <>
                    <GameIcon name="ear" /> よくきこう
                  </>
                ) : (
                  <>
                    <GameIcon name="taiko" /> こんどは きみのばん！
                  </>
                )}
              </span>
            )}
          </div>
        ) : <RhythmLane
          scrollWorldRef={scrollWorldRef}
          holdFills={holdFills.current}
          timingWindowRef={timingWindowRef}
          laneFxRef={laneFxRef}
          turns={chart.banners}
          visuals={engineRef.current.visuals}
          targetMap={engineRef.current.targetMap}
          totalBeats={chart.totalBeats}
          visibleBeat={integerBeat}
          pxPerBeat={pxPerBeat}
          judgeLineX={judgeLineX}
          showGuide={chart.ear ? chart.ear===1 : settings.showGuide}
          isMobileLayout={isMobileLayout}
          renderTick={renderTick}
        />}
      </div>

      {/* カウントと判定は独立した固定欄に置く。流れる譜面を覆わない。 */}
      <div className="rhythm-status" data-count={showCount || undefined} data-phase={bossPhase}>
        <div className="rhythm-status-cue">
          {!stageReady ? <div className="status-turn" role="status">じゅんび中…</div> : showCount ? (
            <div className={'count-in-banner'+(prep!==undefined?' response-count':'')}
              role="status" aria-label={(prep!==undefined?'じゅんび':'スタート')+'：'+(prep!==undefined?HANDOFF[prep]:countInNumber)}>
              <span className="count-in-sub">{prep!==undefined?'じゅんび':'スタート'}</span>
              <strong className="count-in-num">{prep!==undefined?HANDOFF[prep]:countInNumber}</strong>
            </div>
          ) : fight ? <TurnGuide state={fight}/> : (
            <div className="status-turn">
              {chart.original && <small>{roundAt(chart,integerBeat)}/3</small>}
              {activeBanner?.type==='listen' ? <><GameIcon name="listen"/> おてほんを きこう</>
                : activeBanner?.type==='play' ? <><GameIcon name="taiko"/> <span>きみのばん！<small>{blind?'よくきいて たたこう':'まんなかで たたく'}</small></span></>
                : <><GameIcon name="taiko"/> <span>リズムに あわせよう<small>まんなかで たたく</small></span></>}
            </div>
          )}
        </div>
        {showCount ? <div className="rhythm-next" aria-label={nextBlock?(previewWords?'つぎの音符：'+nextBlock.guideText:'つぎの おんぷ'):nextCountHint}>
            {nextBlock ? <div className="rhythm-next-note">
              <span className="next-note-symbol" aria-hidden="true"><NoteSvg size={30} kind={nextBlock.kind} color="#fff9df" holeFill="#1c2234"/></span>
              <span><b>{previewWords?<>{isCountingIn && boss?'おてほん：':'つぎ：'}{nextBlock.guideText}</>:'つぎの おんぷ'}</b><small>{nextCountHint}</small></span>
            </div> : nextCountHint}
          </div>
          : bossPhase==='rhythm' && <div className="rhythm-judgment" role="status" data-grade={showJudgment?showJudgment.grade:'none'} aria-label={showJudgment?[feedbackMark,showJudgment.text,showJudgment.detail].filter(Boolean).join(" "):undefined}>
            {showJudgment && <>
              <strong className="timing-mark" aria-hidden="true">{feedbackMark}</strong>
              <div className="timing-label"><b>{showJudgment.text.replace(/[◎○×]/g,'').trim()}</b>
                {(showJudgment.detail || engine.extraTaps>0) && <small>{showJudgment.detail}
                  {engine.extraTaps>0 && <>{showJudgment.detail?'・':''}よぶん {engine.extraTaps}</>}</small>}
              </div>
            </>}
            {!showJudgment && engine.extraTaps>0 && <small className="timing-extra-count">よぶんな音 {engine.extraTaps}</small>}
          </div>}
      </div>

      {/* 下部：Three.js 3D和太鼓ステージ（バチ・提灯・衝撃波・火花） */}
      <TaikoStage3D
        fight={fight}
        pet={pet}
        peak={engineRef.current.maxCombo}
        comboCutin={!boss && bossPhase === 'rhythm' ? comboCutin : null}
        ref={taiko3DRef}
        onPressDown={handlePressDown}
        onPressUp={handlePressUp}
        isMobileLayout={isMobileLayout}
        preparing={prep !== undefined}
        isListenTurn={activeBanner?.type === 'listen' && !isCountingIn}
        onIntroEnd={intro ? endIntro : undefined}
        onStageReady={onStageReady}
        inputDisabled={!stageReady || intro || interrupted || pauseView !== 'playing' || bossPhase === 'quiz' || bossPhase === 'finisher_firing'}
        finisherCharging={bossPhase === 'finisher_ready'}
      />

      {interrupted && <div className="pause-overlay" role="dialog" aria-modal="true" aria-labelledby="lag-stop-title">
        <div className="pause-card"><h2 id="lag-stop-title">いったん ストップ！</h2>
          <p>画面が止まったので、今回は まけには しないよ。</p>
          <button type="button" className="pause-resume" autoFocus onClick={()=>{stopPlaybackRef.current();onRestart();}}><GameIcon name="retry"/> もういちど</button>
          <button type="button" className="pause-quit" onClick={()=>{stopPlaybackRef.current();onBack();}}>もどる</button>
        </div>
      </div>}
      {!interrupted && pauseView !== 'playing' && (
        <PauseOverlay
          view={pauseView}
          onResume={() => void pauseRef.current?.resume(engineRef.current.secPerBeat * 1000)}
          onQuit={() => {
            // 先に演奏を片づけ、画面が切りかわる音を止めないようにする
            stopPlaybackRef.current();
            onBack();
          }}
        />
      )}

      {boss && bossPhase === 'quiz' && quizQuestions.length > 0 && (
        <BossQuizOverlay
          guardian={boss}
          questions={quizQuestions}
          isMobileLayout={isMobileLayout}
          onComplete={handleQuizComplete}
        />
      )}
    </div>
  );
};
