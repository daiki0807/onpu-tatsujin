import { GameIcon } from './GameIcon';
import React, { useEffect, useRef, useState } from 'react';
import { soundEngine } from '../audio/SoundEngine';
import { NOTE_CATALOG, NoteCatalogEntry } from '../data/noteCatalog';
import { getActionForKind } from '../game/JudgeEngine';
import { Difficulty, NoteKind } from '../types/music';
import { HeaderBar } from './HeaderBar';
import { NoteSvg } from './NoteSvg';
import { R, SegText } from './RubyText';

interface EncyclopediaScreenProps {
  furigana: boolean;
  onToggleFurigana: () => void;
  onBack: () => void;
  initialKind?: NoteKind;
}

export const EncyclopediaScreen: React.FC<EncyclopediaScreenProps> = ({
  furigana,
  onToggleFurigana,
  onBack,
  initialKind,
}) => {
  const [filter, setFilter] = useState<'all' | Difficulty>('all');
  const [selected, setSelected] = useState<NoteCatalogEntry>(
    () => NOTE_CATALOG.find((n) => n.kind === initialKind) ?? NOTE_CATALOG[0]
  );
  const [demoBeat, setDemoBeat] = useState<number | null>(null);
  const [tryFeedback, setTryFeedback] = useState<string>('');
  const [isPadDown, setIsPadDown] = useState<boolean>(false);
  const rafRef = useRef<number>(0);

  const stopDemo = () => {
    cancelAnimationFrame(rafRef.current);
    setDemoBeat(null);
    soundEngine.stopHoldTone(false);
  };

  useEffect(() => {
    return () => stopDemo();
  }, []);

  const filteredList =
    filter === 'all' ? NOTE_CATALOG : NOTE_CATALOG.filter((item) => item.level === filter);

  /** 選択中の音符の4拍（1小節）サンプルをカウント付きで実演再生 */
  const handlePlayDemo = async () => {
    stopDemo();
    const ctx = await soundEngine.unlock();
    const bpm = 92;
    const secPerBeat = 60 / bpm;
    const startSec = ctx.currentTime + 0.12;

    // 4拍のメトロノームクリック予約
    for (let b = 0; b < 4; b++) {
      soundEngine.scheduleMetronomeClick(startSec + b * secPerBeat, b === 0, 0.65, false);
    }

    // 1小節内の各ブロックの音をスケジュール予約
    selected.demoMeasureBlocks.forEach((blk) => {
      const act = getActionForKind(blk.kind);
      if (blk.kind === 'eighth_pair') {
        soundEngine.playTaikoDon(startSec + blk.startBeat * secPerBeat, true);
        soundEngine.playTaikoDon(startSec + (blk.startBeat + 0.5) * secPerBeat, true);
      } else if (blk.kind === 'sixteenth_quad') {
        [0, 0.25, 0.5, 0.75].forEach((off) => {
          soundEngine.playTaikoDon(startSec + (blk.startBeat + off) * secPerBeat, true);
        });
      } else if (act === 'tap') {
        soundEngine.playTaikoDon(startSec + blk.startBeat * secPerBeat, true);
      } else if (act === 'hold') {
        soundEngine.playScheduledHoldDemo(
          startSec + blk.startBeat * secPerBeat,
          blk.durationBeats * secPerBeat * 0.94
        );
      } else if (act === 'rest') {
        soundEngine.playRestSuccess(startSec + (blk.startBeat + blk.durationBeats * 0.55) * secPerBeat);
      }
    });

    const loop = () => {
      const elapsed = soundEngine.currentTime - startSec;
      const beat = elapsed / secPerBeat;
      if (beat >= 4.15) {
        setDemoBeat(null);
        return;
      }
      setDemoBeat(Math.max(0, beat));
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
  };

  /** ずかん内の「ためしにたたく」ミニパッド */
  const handleTryDown = async (e: React.PointerEvent) => {
    e.preventDefault();
    setIsPadDown(true);
    await soundEngine.unlock();
    if (selected.action === 'rest') {
      soundEngine.playRestOops();
      setTryFeedback('きゅうふは たたかずに「うん！」とまつよ！');
    } else if (selected.action === 'hold') {
      soundEngine.startHoldTone(false);
      setTryFeedback(`${selected.durationBeats}はくぶん おしつづけよう！（${selected.guideText}）`);
    } else {
      soundEngine.playTaikoDon();
      setTryFeedback(`ナイス！「${selected.guideText}」のリズム！`);
    }
  };

  const handleTryUp = (e: React.PointerEvent) => {
    e.preventDefault();
    if (!isPadDown) return;
    setIsPadDown(false);
    if (selected.action === 'hold') {
      soundEngine.stopHoldTone(true);
      setTryFeedback('ばっちり 音がのびたね！');
    }
  };

  const getLevelLabel = (lv: Difficulty) => {
    if (lv === 'slow') return 'かんたん';
    if (lv === 'medium') return 'ふつう';
    return 'むずかしい';
  };

  return (
    <div className="screen-shell encyclopedia-screen">
      <HeaderBar
        furigana={furigana}
        onToggleFurigana={onToggleFurigana}
        onBack={() => {
          stopDemo();
          onBack();
        }}
        title={
          <>
            <GameIcon name="book"/> <R k="音符" r="おんぷ" />・<R k="休符" r="きゅうふ" />ずかん
          </>
        }
      />

      <main className="zukan-layout">
        {/* 左／上：レベル絞り込み＋カード一覧 */}
        <section className="zukan-list-panel">
          <div className="filter-tabs">
            {(['all', 'slow', 'medium', 'high'] as const).map((lv) => (
              <button
                key={lv}
                type="button"
                className={`filter-tab ${filter === lv ? 'active' : ''}`}
                onClick={() => setFilter(lv)}
              >
                {lv === 'all' ? 'ぜんぶ (11)' : getLevelLabel(lv)}
              </button>
            ))}
          </div>

          <div className="zukan-grid">
            {filteredList.map((item) => {
              const isSel = item.kind === selected.kind;
              return (
                <button
                  key={item.kind}
                  type="button"
                  className={`zukan-card action-${item.action} ${isSel ? 'selected' : ''}`}
                  onClick={() => {
                    stopDemo();
                    setTryFeedback('');
                    soundEngine.playUiSelect();
                    setSelected(item);
                  }}
                >
                  <div className="zukan-card-svg">
                    <NoteSvg
                      kind={item.kind}
                      size={44}
                      color={item.action === 'rest' ? '#0369a1' : '#1e293b'}
                      holeFill="#ffffff"
                    />
                  </div>
                  <div className="zukan-card-name">
                    <SegText segments={item.nameSegments} />
                  </div>
                  <span className="zukan-card-guide">{item.guideText}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 右／下：選択中の音符・休符の詳細＆4拍バー＆お試しパッド */}
        <section className="zukan-detail-panel">
          <div className={`detail-card detail-${selected.action}`}>
            <div className="detail-top-row">
              <div className={`detail-big-icon icon-bg-${selected.action}`}>
                <NoteSvg
                  kind={selected.kind}
                  size={84}
                  color={selected.action === 'rest' ? '#0369a1' : '#1e293b'}
                  holeFill="#ffffff"
                />
                {selected.action === 'rest' && <span className="detail-zzz"><GameIcon name="rest"/></span>}
              </div>

              <div className="detail-heading">
                <span className={`level-tag lv-${selected.level}`}>{getLevelLabel(selected.level)}</span>
                <h2>
                  <SegText segments={selected.nameSegments} />
                </h2>
                <div className="detail-badges">
                  <span className="beats-badge">
                    <SegText segments={selected.beatsTextSegments} />
                  </span>
                  <span className="action-badge">
                    <SegText segments={selected.actionBadgeSegments} />
                  </span>
                  <span className="word-badge">「{selected.guideText}」</span>
                </div>
              </div>
            </div>

            <p className="detail-desc">
              <SegText segments={selected.descriptionSegments} />
            </p>

            {/* 4拍（1小節）の長さバー図解 */}
            <div className="four-beat-visualizer">
              <div className="visualizer-header">
                <span>
                  1<R k="小節" r="しょうせつ" />（4<R k="拍" r="はく" />）のなかでの<R k="長" r="なが" />さ
                </span>
                <button type="button" className="btn-demo-play" onClick={handlePlayDemo}>
                  <GameIcon name="speaker"/> <R k="お手本" r="おてほん" />を きく
                </button>
              </div>

              <div className="beat-columns-header">
                {[1, 2, 3, 4].map((n) => {
                  const active = demoBeat !== null && Math.floor(demoBeat) + 1 === n;
                  return (
                    <div key={n} className={`beat-col-label ${active ? 'active' : ''}`}>
                      {n}<R k="拍目" r="ぱくめ" />
                    </div>
                  );
                })}
              </div>

              <div className="measure-bar-box">
                {/* 4拍の背景マス */}
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="measure-grid-cell" />
                ))}

                {/* 各ブロックの幅（durationBeats / 4 * 100%） */}
                {selected.demoMeasureBlocks.map((blk, i) => {
                  const act = getActionForKind(blk.kind);
                  const leftPct = (blk.startBeat / 4) * 100;
                  const widthPct = (blk.durationBeats / 4) * 100;
                  const isPlayingNow =
                    demoBeat !== null &&
                    demoBeat >= blk.startBeat &&
                    demoBeat < blk.startBeat + blk.durationBeats;

                  return (
                    <div
                      key={i}
                      className={`measure-block-pill pill-${act} ${isPlayingNow ? 'playing' : ''}`}
                      style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                    >
                      <NoteSvg
                        kind={blk.kind}
                        size={28}
                        color={act === 'rest' ? '#0369a1' : '#1e293b'}
                        holeFill="#ffffff"
                      />
                      <span>{blk.guideText}</span>
                    </div>
                  );
                })}

                {/* 再生ヘッド */}
                {demoBeat !== null && (
                  <div
                    className="measure-playhead"
                    style={{ left: `${Math.min(100, (demoBeat / 4) * 100)}%` }}
                  />
                )}
              </div>
            </div>

            {/* お試しミニ太鼓パッド */}
            <div className="zukan-try-box">
              <div
                className={`zukan-mini-drum ${isPadDown ? 'pressed' : ''}`}
                onPointerDown={handleTryDown}
                onPointerUp={handleTryUp}
                onPointerCancel={handleTryUp}
              >
                <GameIcon name="taiko"/> ためしに たたいてみよう！（{selected.action === 'hold' ? 'ながおし' : 'タップ'}）
              </div>
              {tryFeedback && <div className="try-feedback-msg">{tryFeedback}</div>}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};
