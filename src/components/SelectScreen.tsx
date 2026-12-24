import { SongJacket } from './SongJacket';
import '../styles/deck.css';
import { GameIcon, Stamp } from './GameIcon';
import React, { useEffect, useRef, useState } from 'react';
import { soundEngine } from '../audio/SoundEngine';
import { PRACTICE_CHARTS } from '../data/practiceCharts';
import { SONG_CHARTS, SONG_LIST } from '../data/songCharts';
import { AppSettings, Difficulty, InstrumentType, JudgeMode, StageChart } from '../types/music';
import { HeaderBar } from './HeaderBar';
import { NoteSvg } from './NoteSvg';
import { R, SegText } from './RubyText';

interface SelectScreenProps {
  settings: AppSettings;
  bestScores: Record<string,number>;
  bestStamps: Record<string, string>;
  onToggleFurigana: () => void;
  onToggleGuide: () => void;
  onChangeTempo: (scale: 0.8 | 1.0) => void;
  onChangeInstrument: (inst: InstrumentType) => void;
  onChangeJudgeMode: (mode: JudgeMode) => void;
  onSelectChart: (chart: StageChart) => void;
  onOpenEncyclopedia: () => void;
  onOpenCompose: () => void;
  onBack: () => void;
}

const DIFF_LABELS: Record<Difficulty, { label: string }> = {
  slow: { label: 'かんたん' },
  medium: { label: 'ふつう' },
  high: { label: 'むずかしい' },
};

export const SelectScreen: React.FC<SelectScreenProps> = ({
  settings,
  bestStamps, bestScores,
  onToggleFurigana,
  onToggleGuide,
  onChangeTempo,
  onChangeInstrument,
  onChangeJudgeMode,
  onSelectChart,
  onOpenEncyclopedia,
  onOpenCompose,
  onBack,
}) => {
  const [index,setIndex]=useState(0);
  const song=SONG_LIST[index];
  const tracks=SONG_CHARTS.filter(c=>c.songId===song.songId);
  const [preview, setPreview] = useState<string | null>(null);
  const [audioError, setAudioError] = useState(false);
  const stop = useRef<(() => void) | undefined>(undefined);
  const request = useRef(0);
  useEffect(() => () => {
    request.current++;
    stop.current?.();
  }, []);

  async function choose(chart: StageChart, listen = false) {
    const id = ++request.current;
    stop.current?.();
    stop.current = undefined;
    setPreview(null);
    setAudioError(false);
    if (listen && chart.songId === preview) {
      soundEngine.startMenuBgm();
      return;
    }
    if (listen) {
      soundEngine.stopMenuBgm();
      setPreview(chart.songId);
    }
    try {
      // Resume directly from the tap, before changing screens.
      const ctx = await soundEngine.unlock();
      if (request.current !== id) return;
      if (!listen) return onSelectChart(chart);
      const beat = 60 / (chart.bpm * settings.tempoScale);
      const start = ctx.currentTime + 0.06;
      const cancel = soundEngine.playMelody(chart.melody ?? [], start, beat);
      const timer = window.setInterval(() => {
        if (ctx.currentTime >= start + chart.totalBeats * beat + 0.1) {
          window.clearInterval(timer);
          cancel();
          stop.current = undefined;
          setPreview(null);
          soundEngine.startMenuBgm();
        }
      }, 100);
      stop.current = () => { window.clearInterval(timer); cancel(); soundEngine.startMenuBgm(); };
    } catch {
      if (request.current === id) {
        setAudioError(true);
        setPreview(null);
      }
    }
  }

  return (
    <div className="screen-shell select-screen festival-menu-theme">
      <HeaderBar
        furigana={settings.furigana}
        onToggleFurigana={onToggleFurigana}
        onBack={onBack}
        backLabel="タイトル"
        title={
          <>
            <GameIcon name="music"/> コース・<R k="曲" r="きょく" />えらび
          </>
        }
      />

      <main className="select-main">
        <div className="deck-tools">
          <details onToggle={e=>{if(e.currentTarget.open) soundEngine.playUiSelect()}}>
            <summary>⚙ せってい</summary>
        <section className="festival-options-dock">
          <div className="dock-row">
            <div className="option-group">
              <span className="option-label"><GameIcon name="sparkle"/> はんてい:</span>
              <button
                type="button"
                className={`dock-pill ${settings.judgeMode === 'easy' ? 'active' : ''}`}
                onClick={() => onChangeJudgeMode('easy')}
              >
                <GameIcon name="pet"/> やさしい（おすすめ）
              </button>
              <button
                type="button"
                className={`dock-pill ${settings.judgeMode === 'normal' ? 'active' : ''}`}
                onClick={() => onChangeJudgeMode('normal')}
              >
                <GameIcon name="daily"/> ふつう
              </button>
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
                  className={`dock-pill ${settings.instrument === id ? 'active' : ''}`}
                  onClick={() => onChangeInstrument(id)}
                >
                  <GameIcon name={id}/> {label}
                </button>
              ))}
            </div>
          </div>

          <div className="dock-row">
            <div className="option-group">
              <span className="option-label">
                ガイド（タン・うん）:
              </span>
              <button
                type="button"
                className={`dock-pill ${settings.showGuide ? 'active' : ''}`}
                onClick={() => !settings.showGuide && onToggleGuide()}
              >
                あり (ON)
              </button>
              <button
                type="button"
                className={`dock-pill ${!settings.showGuide ? 'active' : ''}`}
                onClick={() => settings.showGuide && onToggleGuide()}
              >
                なし（<R k="音符" r="おんぷ" />だけ）
              </button>
            </div>

            <div className="option-group">
              <span className="option-label">はやさ:</span>
              <button
                type="button"
                className={`dock-pill ${settings.tempoScale === 1.0 ? 'active' : ''}`}
                onClick={() => onChangeTempo(1.0)}
              >
                ふつう
              </button>
              <button
                type="button"
                className={`dock-pill ${settings.tempoScale === 0.8 ? 'active' : ''}`}
                onClick={() => onChangeTempo(0.8)}
              >
                ゆっくり (0.8x)
              </button>
            </div>

          </div>
        </section>

          </details>
            <div className="option-group">
              <button type="button" className="btn-zukan-mini" onClick={onOpenEncyclopedia}>
                <GameIcon name="book"/> ずかん
              </button>
              <button type="button" className="btn-compose-mini" onClick={onOpenCompose}>
                <GameIcon name="compose"/> リズムづくり
              </button>
            </div>
        </div>
        {/* ステップ1：お手本 → まねっこ練習 */}
        <section className="select-section">
          <div className="festival-section-head">
            <h2>
              ① お<R k="手本" r="てほん" />をまねっこ
            </h2>
          </div>

          <div className="practice-cards-row">
            {PRACTICE_CHARTS.map((chart) => {
              const stamp = bestStamps[chart.id];
              return (
                <button
                  key={chart.id}
                  type="button"
                  className={`festival-practice-card diff-border-${chart.difficulty}`}
                  onClick={() => choose(chart)}
                >
                  <div className="practice-card-top">
                    <span className="practice-icon"><GameIcon name={chart.icon}/></span>
                    <span className={`diff-pill diff-${chart.difficulty}`}>
                      {DIFF_LABELS[chart.difficulty].label}
                    </span>
                    <div className="preview-mini-svgs">
                      {chart.difficulty === 'slow' && (
                        <>
                          <NoteSvg kind="quarter" size={22} color="#fff7ed" />
                          <NoteSvg kind="half" size={22} color="#fef08a" holeFill="#1e293b" />
                          <NoteSvg kind="quarter_rest" size={22} color="#7dd3fc" />
                        </>
                      )}
                      {chart.difficulty === 'medium' && (
                        <>
                          <NoteSvg kind="eighth_pair" size={22} color="#fff7ed" />
                          <NoteSvg kind="whole" size={22} color="#fef08a" holeFill="#1e293b" />
                          <NoteSvg kind="half_rest" size={22} color="#7dd3fc" />
                        </>
                      )}
                      {chart.difficulty === 'high' && (
                        <>
                          <NoteSvg kind="dotted_quarter" size={22} color="#fef08a" />
                          <NoteSvg kind="eighth_rest" size={22} color="#7dd3fc" />
                          <NoteSvg kind="sixteenth_quad" size={22} color="#fff7ed" />
                        </>
                      )}
                    </div>
                    {stamp && <span className="clear-stamp"><Stamp value={stamp}/></span>}
                  </div>
                  <h3>
                    <span className="practice-stars">{'★'.repeat(PRACTICE_CHARTS.indexOf(chart)+1)}</span>
                    {bestScores[chart.id]!=null && <small> ベスト {bestScores[chart.id]}</small>}
                  </h3>
                  <p>
                    <SegText segments={chart.subtitleSegments} />
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        <section className="song-deck">
          <h2><GameIcon name="music"/> ② <R k="曲" r="きょく"/>をえらぼう</h2>
          <div className="sleeve-list">
            {SONG_LIST.map((track,i)=><button key={track.songId} type="button" aria-pressed={index===i}
              onClick={()=>{
                setIndex(i);
                choose(SONG_CHARTS.find(c=>c.songId===track.songId && c.difficulty==='slow')!,true);
              }}>
              <SongJacket song={track}/><span><SegText segments={track.titleSegments}/></span>
            </button>)}
          </div>
          {audioError && <p role="alert">音を出せませんでした。もう一度おしてね。</p>}
          <div className="deck-detail" key={song.songId} style={{'--track':song.themeColor} as React.CSSProperties}>
            <div className="deck-art"><SongJacket song={song}/></div>
            <div className="deck-song">
              <div className="deck-name"><h3><SegText segments={song.titleSegments}/></h3>
                <button type="button" className="song-preview" aria-pressed={!!preview}
                  onClick={()=>choose(tracks[0],true)}>
                  <GameIcon name={preview?'speaker':'play'}/> {preview?'とめる':'曲をきく'}
                </button>
              </div>
              <p><SegText segments={song.subtitleSegments}/></p>
            </div>
            <div className="deck-levels">
              {tracks.map((chart,i)=><button key={chart.id} type="button"
                className={'btn-diff-play diff-btn-'+chart.difficulty} onClick={()=>choose(chart)}>
                <span className="level-stars">{'★'.repeat(i+1)}</span>
                <span className="diff-btn-main">{DIFF_LABELS[chart.difficulty].label}</span>
                <span className="diff-btn-sub">{['1・2はく＋うん','＋タタ・4はく','＋ふてん・タカタカ'][i]}</span>
                {bestScores[chart.id]!=null && <small>ベスト {bestScores[chart.id]}</small>}
                {bestStamps[chart.id] && <span className="btn-stamp"><Stamp value={bestStamps[chart.id]}/></span>}
              </button>)}
            </div>
          </div>
          <p className="deck-hint">絵をおすと曲がきけるよ。★をえらぶと、４はくでスタート！</p>
        </section>
      </main>
    </div>
  );
};
