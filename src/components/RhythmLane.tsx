import { GameIcon } from './GameIcon';
import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { LaneBeamedSvg, NoteSvg } from './NoteSvg';
import { FeedbackPopup } from '../game/JudgeEngine';
import { RuntimeTarget, VisualNoteItem } from '../types/music';

export type LaneHitKind = 'perfect' | 'good' | 'release' | 'rest' | 'miss' | 'empty';

export interface LaneFxHandle {
  trigger: (kind: LaneHitKind) => void;
}

interface LaneBurst {
  id: number;
  kind: LaneHitKind;
}

const SPARK_ANGLES: Record<LaneHitKind, number[]> = {
  perfect: [-75, -45, -18, 15, 48, 78, 145, -145],
  release: [-80, -48, -16, 16, 48, 80, 142, -142],
  good: [-65, -25, 22, 65, 145, -145],
  rest: [-55, 55, 135, -135],
  miss: [],
  empty: [],
};

interface JudgeTargetFxProps {
  judgeLineX: number;
  badgeSize: number;
  isHoldingInput: boolean;
  isMobileLayout: boolean;
}

/**
 * 判定枠のフラッシュと衝撃波リングを独立管理し、GameScreen・RhythmLane 全体の再描画をゼロに保つ
 */
const JudgeTargetFx = React.memo(
  forwardRef<LaneFxHandle, JudgeTargetFxProps>(
    ({ judgeLineX, badgeSize, isHoldingInput, isMobileLayout }, ref) => {
      const [flashKind, setFlashKind] = useState<LaneHitKind | null>(null);
      const [bursts, setBursts] = useState<LaneBurst[]>([]);
      const flashTimerRef = useRef<number | null>(null);
      const seqRef = useRef<number>(1);
      const burstTimersRef = useRef<Set<number>>(new Set());

      useImperativeHandle(ref, () => ({
        trigger(kind: LaneHitKind) {
          setFlashKind(kind);
          if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
          flashTimerRef.current = window.setTimeout(() => {
            setFlashKind(null);
            flashTimerRef.current = null;
          }, 130);

          const id = seqRef.current++;
          setBursts((prev) => [...prev.slice(-3), { id, kind }]);
          const timer = window.setTimeout(() => {
            burstTimersRef.current.delete(timer);
            setBursts((prev) => prev.filter((b) => b.id !== id));
          }, 400);
          burstTimersRef.current.add(timer);
        },
      }), []);

      useEffect(() => {
        const timers = burstTimersRef.current;
        return () => {
          if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
          timers.forEach((t) => window.clearTimeout(t));
          timers.clear();
        };
      }, []);

      const ringSize = badgeSize + 10;

      return (
        <>
          <div
            className={`judge-circle ${flashKind ? 'flash' : ''} ${isHoldingInput ? 'holding' : ''}`}
            data-hit={flashKind ?? undefined}
            style={{
              left: `${judgeLineX}px`,
              width: `${ringSize}px`,
              height: `${ringSize}px`,
            }}
          >
            <div className="judge-circle-inner" />
          </div>

          {bursts.length > 0 && (
            <div
              className="lane-burst-layer"
              aria-hidden="true"
              style={{
                left: `${judgeLineX}px`,
                width: `${ringSize}px`,
                height: `${ringSize}px`,
              }}
            >
              {bursts.map((burst) => {
                const sparks = SPARK_ANGLES[burst.kind];
                return (
                  <div key={burst.id} className="lane-hit-burst" data-kind={burst.kind}>
                    {(burst.kind === 'perfect' || burst.kind === 'release' || burst.kind === 'good') && (
                      <span className="burst-core" />
                    )}
                    <span className="burst-ring" />
                    {(burst.kind === 'perfect' || burst.kind === 'release') && (
                      <span className="burst-ring burst-ring-inner" />
                    )}
                    {sparks.map((angle, i) => (
                      <span
                        key={i}
                        className={`burst-spark ${i % 2 === 0 ? 'spark-star' : 'spark-dot'}`}
                        style={
                          {
                            '--spark-angle': `${angle}deg`,
                            '--spark-dist': `${(isMobileLayout ? 40 : 48) + (i % 3) * 8}px`,
                          } as React.CSSProperties
                        }
                      />
                    ))}
                  </div>
                );
              })}
            </div>
          )}
        </>
      );
    }
  )
);

JudgeTargetFx.displayName = 'JudgeTargetFx';

interface RhythmLaneProps {
  scrollWorldRef: React.RefObject<HTMLDivElement>;
  laneFxRef: React.RefObject<LaneFxHandle>;
  visuals: VisualNoteItem[];
  turns?: import('../types/music').StageChart['banners'];
  targetMap: Map<string, RuntimeTarget>;
  totalBeats: number;
  pxPerBeat: number;
  judgeLineX: number;
  showGuide: boolean;
  isHoldingInput: boolean;
  popup: FeedbackPopup | null;
  isMobileLayout: boolean;
  /** 判定更新時だけ再描画するための軽量バージョンカウンタ */
  renderTick: number;
}

/**
 * すべてのノーツと拍グリッドを1つの GPU コンポジット層（.lane-scroll-world）に配置し、
 * GameScreen の requestAnimationFrame から transform: translate3d(...) を直接更新することで
 * React 再描画ゼロの完全 60fps / 120fps なめらかスクロールを実現する
 */
export const RhythmLane: React.FC<RhythmLaneProps> = ({
  scrollWorldRef,
  laneFxRef,
  visuals,
  turns,
  targetMap,
  totalBeats,
  pxPerBeat,
  judgeLineX,
  showGuide,
  isHoldingInput,
  popup,
  isMobileLayout,
}) => {
  const badgeSize = isMobileLayout ? 54 : 64;

  const gridBeats = useMemo(() => {
    const arr: number[] = [];
    for (let b = 0; b <= totalBeats; b++) {
      arr.push(b);
    }
    return arr;
  }, [totalBeats]);

  return (
    <div className={`rhythm-lane-wrap ${isMobileLayout ? 'lane-mobile' : 'lane-desktop'}`}>
      <div className="lane-track">
        {/* 判定枠＆衝撃波リング・弾けパーティクル（独立コンポーネントで親の再描画ゼロ） */}
        <JudgeTargetFx
          ref={laneFxRef}
          judgeLineX={judgeLineX}
          badgeSize={badgeSize}
          isHoldingInput={isHoldingInput}
          isMobileLayout={isMobileLayout}
        />

        {/* GPU直結のスクロール世界（毎フレーム translate3d だけが動く） */}
        <div ref={scrollWorldRef} className="lane-scroll-world">
          {turns?.map(turn => (
            <div key={turn.startBeat} aria-hidden="true" className={'turn-zone zone-'+turn.type}
              style={{left:judgeLineX+turn.startBeat*pxPerBeat,
                width:(turn.endBeat-turn.startBeat)*pxPerBeat}}>
              <span><GameIcon name={turn.type==='listen'?'listen':turn.type==='transform'?'fire':turn.type==='prepare'?'speaker':'taiko'}/></span>
            </div>
          ))}
          {/* 1拍ごとの縦線と小節線 */}
          {gridBeats.map((b) => {
            const x = judgeLineX + b * pxPerBeat;
            const isMeasureLine = b % 4 === 0;
            const beatInBar = (b % 4) + 1;
            return (
              <div
                key={`grid-${b}`}
                className={`lane-grid-line ${isMeasureLine ? 'measure-line' : 'beat-line'}`}
                style={{ transform: `translate3d(${x}px, 0, 0)` }}
              >
                {b < totalBeats && (
                  <span className={`lane-beat-num ${isMeasureLine ? 'downbeat-num' : ''}`}>
                    {beatInBar}
                  </span>
                )}
              </div>
            );
          })}

          {/* 流れてくる音符・休符ノーツ */}
          {visuals.map((v) => {
            const x = judgeLineX + v.startBeat * pxPerBeat;
            const targets = v.targetIds.map((id) => targetMap.get(id)!);
            const primary = targets[0];

            const isClearedTap =
              v.action === 'tap' &&
              targets.every((t) => t.status === 'judged' && t.grade !== 'miss');
            const clearedTapGrade = targets.every((t) => t.grade === 'perfect') ? 'perfect' : 'good';
            const tapClearedClass = isClearedTap
              ? v.isTeacher
                ? 'note-cleared-pop'
                : `note-cleared-pop player-cleared cleared-${clearedTapGrade}`
              : '';

            // ① 連桁（八分音符2連 ♫ / 十六分音符4連 ♬）
            if (v.kind === 'eighth_pair' || v.kind === 'sixteenth_quad') {
              return (
                <div
                  key={v.id}
                  className={`lane-note-anchor ${v.isTeacher ? 'teacher-note' : ''} ${tapClearedClass}`}
                  style={{ transform: `translate3d(${x}px, -50%, 0)` }}
                >
                  <LaneBeamedSvg
                    kind={v.kind}
                    pxPerBeat={pxPerBeat}
                    subGrades={targets.map((t) => t.grade)}
                    isTeacher={v.isTeacher}
                  />
                  {showGuide && (
                    <div
                      className="note-guide-label beamed-guide"
                      style={{
                        width: `${(v.kind === 'eighth_pair' ? 0.5 : 0.75) * pxPerBeat + 40}px`,
                      }}
                    >
                      {v.guideText}
                    </div>
                  )}
                </div>
              );
            }

            // ② 長押し音符（二分・付点二分・全音符・付点四分）
            if (v.action === 'hold') {
              const barWidth = Math.max(46, v.durationBeats * pxPerBeat - badgeSize * 0.62);
              const prog = primary?.holdProgress ?? 0;
              const isHoldingNow = primary?.status === 'holding';
              const grade = primary?.grade;
              const isClearedHold = !v.isTeacher && primary?.status === 'judged' && grade !== 'miss';
              const holdClearedClass = isClearedHold
                ? `hold-cleared-pop cleared-${grade === 'perfect' ? 'perfect' : 'good'}`
                : '';

              return (
                <div
                  key={v.id}
                  className={`lane-note-anchor ${v.isTeacher ? 'teacher-note' : ''} ${holdClearedClass}`}
                  style={{ transform: `translate3d(${x}px, -50%, 0)` }}
                >
                  <div
                    className={`hold-tail-bar ${isHoldingNow ? 'active' : ''} ${
                      grade === 'miss' ? 'missed' : ''
                    }`}
                    style={{ width: `${barWidth}px` }}
                  >
                    <div className="hold-tail-fill" style={{ width: `${prog * 100}%` }} />
                    <span className="hold-beats-chip">{v.durationBeats}はく</span>
                  </div>

                  <div
                    className={`note-circle-badge hold-badge ${isHoldingNow ? 'pulsing' : ''} ${
                      grade ? `judged-${grade}` : ''
                    }`}
                    style={{
                      width: `${badgeSize}px`,
                      height: `${badgeSize}px`,
                      marginLeft: `${-badgeSize / 2}px`,
                    }}
                  >
                    <NoteSvg kind={v.kind} size={badgeSize * 0.76} holeFill="#ffffff" />
                  </div>

                  {showGuide && (
                    <div className="note-guide-label hold-guide" style={{ width: `${barWidth}px` }}>
                      {v.guideText}
                    </div>
                  )}
                </div>
              );
            }

            // ③ 休符（四分休符・二分休符・八分休符）
            if (v.action === 'rest') {
              const restWidth = Math.max(badgeSize - 4, v.durationBeats * pxPerBeat - badgeSize * 0.62);
              const grade = primary?.grade;
              const isMultiBeatRest = v.durationBeats >= 1.5;

              return (
                <div
                  key={v.id}
                  className={`lane-note-anchor ${v.isTeacher ? 'teacher-note' : ''}`}
                  style={{ transform: `translate3d(${x}px, -50%, 0)` }}
                >
                  {isMultiBeatRest && (
                    <div
                      className={`rest-tail-bar ${grade ? `judged-${grade}` : ''}`}
                      style={{ width: `${restWidth}px` }}
                    >
                      <span className="rest-tail-text"><GameIcon name="rest"/> {v.durationBeats}はく やすみ</span>
                    </div>
                  )}
                  <div
                    className={`note-rest-capsule ${grade ? `judged-${grade}` : ''}`}
                    style={{
                      width: `${badgeSize - 2}px`,
                      height: `${badgeSize - 2}px`,
                      marginLeft: `${-(badgeSize - 2) / 2}px`,
                    }}
                  >
                    <NoteSvg kind={v.kind} size={badgeSize * 0.7} color="#0369a1" />
                    <span className="rest-zzz-badge" aria-hidden="true">
                      <GameIcon name="rest"/>
                    </span>
                  </div>
                  {showGuide && <div className="note-guide-label rest-guide">{v.guideText}</div>}
                </div>
              );
            }

            // ④ 単発音符（四分音符 ♩ / 単体八分音符 ♪）
            const grade = primary?.grade;
            const singleSize = v.kind === 'eighth_single' ? badgeSize * 0.88 : badgeSize;

            return (
              <div
                key={v.id}
                className={`lane-note-anchor ${v.isTeacher ? 'teacher-note' : ''} ${tapClearedClass}`}
                style={{ transform: `translate3d(${x}px, -50%, 0)` }}
              >
                <div
                  className={`note-circle-badge tap-badge ${grade ? `judged-${grade}` : ''}`}
                  style={{
                    width: `${singleSize}px`,
                    height: `${singleSize}px`,
                    marginLeft: `${-singleSize / 2}px`,
                  }}
                >
                  <NoteSvg kind={v.kind} size={singleSize * 0.76} />
                </div>
                {showGuide && <div className="note-guide-label">{v.guideText}</div>}
              </div>
            );
          })}
        </div>

        {/* 判定ポップアップ */}
        {popup && (
          <div
            key={popup.id}
            className={`judge-popup popup-${popup.grade}`}
            style={{ left: `${judgeLineX}px` }}
          >
            {popup.text}
          </div>
        )}
      </div>
    </div>
  );
};
