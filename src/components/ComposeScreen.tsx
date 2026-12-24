import { GameIcon } from './GameIcon';
import React, { useEffect, useRef, useState } from 'react';
import { soundEngine } from '../audio/SoundEngine';
import {
  buildCustomStageChart,
  buildShareUrl,
  COMPOSE_PALETTE,
  ComposedRhythm,
  ComposeToken,
  generateRandomMeasures,
  sumMeasureBeats,
  TOKEN_MAP,
  tokensToBlocks,
} from '../data/composeCodec';
import { getActionForKind } from '../game/JudgeEngine';
import { AppSettings, InstrumentType, StageChart } from '../types/music';
import { HeaderBar } from './HeaderBar';
import { NoteSvg } from './NoteSvg';
import { R } from './RubyText';
import { ShareDialog } from './ShareDialog';

interface ComposeScreenProps {
  settings: AppSettings;
  initialRhythm?: ComposedRhythm | null;
  fromFriend?: boolean;
  onToggleFurigana: () => void;
  onChangeInstrument: (inst: InstrumentType) => void;
  onPlayChart: (chart: StageChart, rhythm: ComposedRhythm) => void;
  onBack: () => void;
}

const DEFAULT_MEASURES: ComposeToken[][] = [
  ['Q', 'E2', 'H'],
  ['Q', 'QR', 'E2', 'Q'],
];

export const ComposeScreen: React.FC<ComposeScreenProps> = ({
  settings,
  initialRhythm,
  fromFriend = false,
  onToggleFurigana,
  onChangeInstrument,
  onPlayChart,
  onBack,
}) => {
  const [measures, setMeasures] = useState<ComposeToken[][]>(
    () => initialRhythm?.measures ?? DEFAULT_MEASURES
  );
  const [bpm, setBpm] = useState<number>(() => initialRhythm?.bpm ?? 100);
  const [activeBarIdx, setActiveBarIdx] = useState<number>(0);
  const [previewBeat, setPreviewBeat] = useState<number | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const rafRef = useRef<number>(0);
  const listeningRef = useRef(false);
  const stopSoundRef = useRef<(() => void) | null>(null);

  const stopPreview = () => {
    cancelAnimationFrame(rafRef.current);
    setPreviewBeat(null);
    soundEngine.stopHoldTone(false);
    stopSoundRef.current?.();
    stopSoundRef.current = null;
    if (listeningRef.current) {
      listeningRef.current = false;
      soundEngine.startMenuBgm();
    }
  };

  useEffect(() => {
    return () => stopPreview();
  }, []);

  const allComplete = measures.every((m) => sumMeasureBeats(m) === 4);
  const currentBar = measures[activeBarIdx] ?? measures[0];
  const remainingBeats = Math.max(0, 4 - sumMeasureBeats(currentBar));

  const handleSetMeasureCount = (count: 1 | 2) => {
    stopPreview();
    if (count === 1) {
      setMeasures([measures[0]]);
      setActiveBarIdx(0);
    } else {
      setMeasures([measures[0], measures[1] ?? ['Q', 'Q', 'Q', 'QR']]);
    }
  };

  const handleAddToken = (tok: ComposeToken) => {
    stopPreview();
    const need = TOKEN_MAP[tok].beats;
    if (need > remainingBeats) return;

    const next = measures.map((m, idx) => (idx === activeBarIdx ? [...m, tok] : m));
    setMeasures(next);

    // 1小節目が4拍ちょうど埋まったら、自動で2小節目へカーソル移動
    if (activeBarIdx === 0 && next.length === 2 && sumMeasureBeats(next[0]) === 4 && sumMeasureBeats(next[1]) < 4) {
      setActiveBarIdx(1);
    }
  };

  const handleRemoveBlock = (barIdx: number, blockIdx: number) => {
    stopPreview();
    setMeasures((prev) =>
      prev.map((m, i) => (i === barIdx ? m.filter((_, j) => j !== blockIdx) : m))
    );
    setActiveBarIdx(barIdx);
  };

  const handleClearActive = () => {
    stopPreview();
    setMeasures((prev) => prev.map((m, i) => (i === activeBarIdx ? [] : m)));
  };

  const handleRandom = () => {
    stopPreview();
    const next = generateRandomMeasures(measures.length === 1 ? 1 : 2);
    setMeasures(next);
  };

  /** 作成したリズムをメトロノーム付きで試聴再生 */
  const handlePreview = async () => {
    if (!allComplete || listeningRef.current) return;
    listeningRef.current = true;

    let ctx: AudioContext;
    try {
      ctx = await soundEngine.unlock();
    } catch {
      // もう一度おせば聞けるように戻す
      listeningRef.current = false;
      return;
    }
    // 待っているあいだに編集や画面移動で止められた
    if (!listeningRef.current) return;
    // リズムだけがはっきり聞こえるように、鳴り終わるまでBGMを止める
    soundEngine.stopMenuBgm();
    const secPerBeat = 60 / bpm;
    const totalBeats = measures.length * 4;
    const startSec = ctx.currentTime + 0.14;

    stopSoundRef.current = soundEngine.scheduleGroup(() => {
      for (let b = 0; b < totalBeats; b++) {
        soundEngine.scheduleMetronomeClick(startSec + b * secPerBeat, b % 4 === 0, 0.55, false);
      }

      const { blocks } = tokensToBlocks(measures, 1);
      blocks.forEach((blk) => {
        const act = getActionForKind(blk.kind);
        if (blk.kind === 'eighth_pair') {
          soundEngine.playTaikoDon(startSec + blk.startBeat * secPerBeat, false);
          soundEngine.playTaikoDon(startSec + (blk.startBeat + 0.5) * secPerBeat, false);
        } else if (blk.kind === 'sixteenth_quad') {
          [0, 0.25, 0.5, 0.75].forEach((off) => {
            soundEngine.playTaikoDon(startSec + (blk.startBeat + off) * secPerBeat, false);
          });
        } else if (act === 'tap') {
          soundEngine.playTaikoDon(startSec + blk.startBeat * secPerBeat, false);
        } else if (act === 'hold') {
          soundEngine.playScheduledHoldDemo(
            startSec + blk.startBeat * secPerBeat,
            blk.durationBeats * secPerBeat * 0.94
          );
        } else if (act === 'rest') {
          soundEngine.playRestSuccess(startSec + (blk.startBeat + blk.durationBeats * 0.55) * secPerBeat);
        }
      });
    });

    const loop = () => {
      const elapsed = soundEngine.currentTime - startSec;
      const beat = elapsed / secPerBeat;
      if (beat >= totalBeats + 0.15) {
        // 最後の音の余韻は切らずに残す
        stopSoundRef.current = null;
        stopPreview();
        return;
      }
      setPreviewBeat(Math.max(0, beat));
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
  };

  const handlePlayIn3D = () => {
    if (!allComplete) return;
    stopPreview();
    const chart = buildCustomStageChart({ bpm, measures }, fromFriend);
    onPlayChart(chart, { bpm, measures });
  };

  const handleShare = () => {
    if (!allComplete) return;
    stopPreview();
    const base = window.location.origin + window.location.pathname;
    setShareUrl(buildShareUrl(base, { bpm, measures }, settings.instrument));
  };

  return (
    <div className="screen-shell compose-screen">
      <HeaderBar
        furigana={settings.furigana}
        onToggleFurigana={onToggleFurigana}
        onBack={() => {
          stopPreview();
          onBack();
        }}
        backLabel="タイトル"
        title={
          <>
            <GameIcon name="compose"/> じぶんで リズムづくり
          </>
        }
      />

      <main className="compose-main">
        {fromFriend && (
          <div className="friend-challenge-banner">
            <p>
              <GameIcon name="mail"/> ともだちから オリジナルリズムの <R k="挑戦状" r="ちょうせんじょう" />が とどいたよ！
            </p>
            <button
              type="button"
              className="btn-primary-xl"
              disabled={!allComplete || previewBeat !== null}
              onClick={handlePreview}
            >
              <GameIcon name="speaker"/> {previewBeat !== null ? 'えんそうちゅう…' : 'リズムを きく'}
            </button>
          </div>
        )}

        {/* 設定バー（小節数・BPM・音色・ランダム） */}
        <section className="compose-toolbar">
          <div className="option-group">
            <span className="option-label"><R k="長" r="なが" />さ:</span>
            <button
              type="button"
              className={`seg-btn ${measures.length === 1 ? 'active' : ''}`}
              onClick={() => handleSetMeasureCount(1)}
            >
              1<R k="小節" r="しょうせつ" /> (4<R k="拍" r="はく" />)
            </button>
            <button
              type="button"
              className={`seg-btn ${measures.length === 2 ? 'active' : ''}`}
              onClick={() => handleSetMeasureCount(2)}
            >
              2<R k="小節" r="しょうせつ" /> (8<R k="拍" r="はく" />)
            </button>
          </div>

          <div className="option-group">
            <span className="option-label">はやさ (BPM {bpm}):</span>
            <input
              type="range"
              min={80}
              max={128}
              step={4}
              value={bpm}
              onChange={(e) => setBpm(Number(e.target.value))}
              className="bpm-slider"
            />
          </div>

          <div className="option-group">
            <span className="option-label"><GameIcon name="music"/> <R k="音色" r="ねいろ" />:</span>
            {(
              [
                ['taiko', 'わだいこ'],
                ['marimba', 'もっきん'],
                ['clap', 'てびょうし'],
              ] as [InstrumentType, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`seg-btn ${settings.instrument === id ? 'active' : ''}`}
                onClick={() => onChangeInstrument(id)}
              >
                <GameIcon name={id}/> {label}
              </button>
            ))}
          </div>

          <div className="compose-tool-actions">
            <button type="button" className="btn-zukan-mini" onClick={handleRandom}>
              <GameIcon name="sparkle"/> ランダム作成
            </button>
          </div>
        </section>

        {/* 小節タイムライン（4拍マスを視覚的に埋める） */}
        <section className="compose-measures-area">
          {measures.map((bar, barIdx) => {
            const used = sumMeasureBeats(bar);
            const isSelected = barIdx === activeBarIdx;
            const barStartBeat = barIdx * 4;
            let cursor = 0;

            return (
              <div
                key={barIdx}
                className={`compose-measure-card ${isSelected ? 'active-measure' : ''}`}
                onClick={() => setActiveBarIdx(barIdx)}
              >
                <div className="compose-measure-header">
                  <strong>
                    {barIdx + 1}<R k="小節目" r="しょうせつめ" />
                  </strong>
                  <span className={`measure-status-pill ${used === 4 ? 'complete' : 'incomplete'}`}>
                    {used === 4 ? (
                      <><GameIcon name="sparkle"/> 4 / 4 <R k="拍" r="はく" /> OK！</>
                    ) : (
                      <>
                        のこり {4 - used} <R k="拍" r="はく" /> いれよう
                      </>
                    )}
                  </span>
                  {isSelected && bar.length > 0 && (
                    <button
                      type="button"
                      className="btn-clear-bar"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleClearActive();
                      }}
                    >
                      けす
                    </button>
                  )}
                </div>

                <div className="beat-columns-header dark-labels">
                  {[1, 2, 3, 4].map((n) => (
                    <div key={n}>{n}<R k="拍目" r="ぱくめ" /></div>
                  ))}
                </div>

                <div className="measure-bar-box compose-bar-box">
                  {[0, 1, 2, 3].map((cell) => (
                    <div key={cell} className="measure-grid-cell" />
                  ))}

                  {bar.map((tok, blkIdx) => {
                    const def = TOKEN_MAP[tok];
                    const leftPct = (cursor / 4) * 100;
                    const widthPct = (def.beats / 4) * 100;
                    const blkAbsStart = barStartBeat + cursor;
                    const isPlayingNow =
                      previewBeat !== null &&
                      previewBeat >= blkAbsStart &&
                      previewBeat < blkAbsStart + def.beats;
                    cursor += def.beats;

                    const pillStyle = def.isRest
                      ? 'pill-rest'
                      : def.beats >= 2
                      ? 'pill-hold'
                      : 'pill-tap';

                    return (
                      <button
                        key={`${barIdx}-${blkIdx}`}
                        type="button"
                        className={`measure-block-pill compose-placed-pill ${pillStyle} ${
                          isPlayingNow ? 'playing' : ''
                        }`}
                        style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemoveBlock(barIdx, blkIdx);
                        }}
                        title="タップして消す"
                      >
                        <NoteSvg
                          kind={def.previewKind}
                          size={28}
                          color={def.isRest ? '#0369a1' : '#1e293b'}
                          holeFill="#ffffff"
                        />
                        <span>{def.guideText}</span>
                        <span className="remove-x">×</span>
                      </button>
                    );
                  })}

                  {previewBeat !== null &&
                    previewBeat >= barStartBeat &&
                    previewBeat <= barStartBeat + 4 && (
                      <div
                        className="measure-playhead"
                        style={{ left: `${((previewBeat - barStartBeat) / 4) * 100}%` }}
                      />
                    )}
                </div>
              </div>
            );
          })}
        </section>

        {/* 音符・休符パレット（残り拍数に収まるものだけ選択可能） */}
        <section className="compose-palette-card">
          <div className="palette-header">
            <h3>
              {activeBarIdx + 1}<R k="小節目" r="しょうせつめ" />に <R k="音符" r="おんぷ" />・<R k="休符" r="きゅうふ" />をいれよう！（のこり <strong>{remainingBeats}</strong> <R k="拍" r="はく" />）
            </h3>
            <span className="palette-tip">※ おいたブロックをタップすると消せます</span>
          </div>

          <div className="compose-palette-grid">
            {COMPOSE_PALETTE.map((item) => {
              const canFit = item.beats <= remainingBeats;
              return (
                <button
                  key={item.token}
                  type="button"
                  disabled={!canFit}
                  className={`palette-tile ${item.isRest ? 'tile-rest' : ''} ${
                    !canFit ? 'tile-disabled' : ''
                  }`}
                  onClick={() => handleAddToken(item.token)}
                >
                  <NoteSvg
                    kind={item.previewKind}
                    size={42}
                    color={item.isRest ? '#0369a1' : '#1e293b'}
                    holeFill="#ffffff"
                  />
                  <strong>{item.guideText}</strong>
                  <span className="palette-beats">{item.beats}はく</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 下部アクション（試聴・3D太鼓プレイ・URLシェア） */}
        <section className="compose-bottom-actions">
          <button
            type="button"
            className="btn-secondary-lg"
            disabled={!allComplete || previewBeat !== null}
            onClick={handlePreview}
          >
            <GameIcon name="speaker"/> きいてみる
          </button>

          <button
            type="button"
            className="btn-primary-xl"
            disabled={!allComplete}
            onClick={handlePlayIn3D}
          >
            <GameIcon name="taiko"/> 3Dたいこで たたく！
          </button>

          <button
            type="button"
            className="btn-share-lg"
            disabled={!allComplete}
            onClick={handleShare}
          >
            <GameIcon name="mail"/> ともだちにシェア
          </button>
        </section>

        {!allComplete && (
          <p className="compose-hint-warn">
            ※ すべての<R k="小節" r="しょうせつ" />を ちょうど4<R k="拍" r="はく" />（4/4）にすると、きいたり 3Dたいこでたたいたりできるよ！
          </p>
        )}

      </main>
      {shareUrl && <ShareDialog url={shareUrl} onClose={() => setShareUrl(null)} />}
    </div>
  );
};
