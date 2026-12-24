import React, { useState } from 'react';
import { soundEngine } from '../audio/SoundEngine';
import titleLogo from '../assets/title-logo.webp';
import { Progress } from '../game/adventure';
import '../styles/foyer.css';
import { GameIcon } from './GameIcon';
import { HeaderBar } from './HeaderBar';
import { MochiGuide } from './MochiGuide';
import { NoteSvg } from './NoteSvg';
import { R } from './RubyText';
import { TitleHero3D } from './TitleHero3D';

interface TitleScreenProps {
  progress: Progress;
  furigana: boolean;
  onToggleFurigana: () => void;
  onAdventure: (tab: import('./Adventure').Tab) => void;
  onStartSelect: () => void;
  onOpenEncyclopedia: () => void;
  onOpenCompose: () => void;
  isMobileLayout: boolean;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  progress,
  furigana,
  onToggleFurigana,
  onAdventure,
  onStartSelect,
  onOpenEncyclopedia,
  onOpenCompose,
  isMobileLayout,
}) => {
  const [showHowTo, setShowHowTo] = useState(false);

  const openHowTo = () => {
    soundEngine.playUiSelect();
    setShowHowTo(true);
  };

  const closeHowTo = () => {
    soundEngine.playUiCancel();
    setShowHowTo(false);
  };

  return (
    <div className="screen-shell title-screen festival-menu-theme">
      <HeaderBar furigana={furigana} onToggleFurigana={onToggleFurigana} />

      <main className="title-main">
        <section className="foyer">
          <TitleHero3D progress={progress}/>
          <div className="foyer-copy">
            <h1 className="festival-logo-heading">
              <img src={titleLogo} alt="おんぷの達人" className="festival-logo-img" draggable={false}/>
            </h1>
            <button type="button" className="card-play" onClick={onStartSelect}>
              <GameIcon name="taiko" /> あそぶ！ <GameIcon name="play" />
            </button>
            <button type="button" className="foyer-help" onClick={openHowTo}>あそびかた</button>
          </div>
          <MochiGuide progress={progress} />
        </section>

        <div className="adventure-links">
          <button type="button" className="adv-tile adv-map" onClick={() => onAdventure('map')}>
            <GameIcon name="map" /> ぼうけんマップ
          </button>
          <button type="button" className="adv-tile adv-ear" onClick={() => onAdventure('ear')}>
            <GameIcon name="ear" /> みみチャレンジ
          </button>
          <button type="button" className="adv-tile adv-pet" onClick={() => onAdventure('pet')}>
            <GameIcon name="pet" /> きせかえ
          </button>
          <button type="button" className="adv-tile adv-daily" onClick={() => onAdventure('daily')}>
            <GameIcon name="daily" /> きょうのミッション
          </button>
          <button type="button" className="adv-tile card-compose" onClick={onOpenCompose}>
            <GameIcon name="compose" /> リズムづくり
          </button>
          <button type="button" className="adv-tile card-zukan" onClick={onOpenEncyclopedia}>
            <GameIcon name="book" /> <span><R k="音符" r="おんぷ" />・<R k="休符" r="きゅうふ" />ずかん</span>
          </button>
        </div>
      </main>

      {showHowTo && (
        <div
          className="howto-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="howto-title"
          onClick={closeHowTo}
        >
          <div className="howto-modal-card" onClick={(e) => e.stopPropagation()}>
            <h2 id="howto-title" className="howto-modal-title">
              <GameIcon name="taiko" /> あそびかた
            </h2>
            <p className="howto-modal-lead">
              <R k="太鼓" r="たいこ" />をたたいて、<R k="音符" r="おんぷ" />の「<R k="長" r="なが" />さ」と
              <R k="休符" r="きゅうふ" />の「おやすみ」を楽しくマスターしよう！
            </p>
            <p>{isMobileLayout ? '太鼓をタッチしてね！' : '太鼓をタッチ、またはスペース・F・J キーであそべるよ！'}</p>
            <div className="howto-rules-grid">
              <div className="f-rule-chip f-tap">
                <NoteSvg kind="quarter" size={34} color="#fff7ed" />
                <div>
                  <strong>① たたく！</strong>
                  <span>「タン」「タタ」</span>
                </div>
              </div>
              <div className="f-rule-chip f-hold">
                <NoteSvg kind="half" size={34} color="#fef08a" holeFill="#451a03" />
                <div>
                  <strong>② <R k="長押" r="ながお" />し！</strong>
                  <span>「ターアン」</span>
                </div>
              </div>
              <div className="f-rule-chip f-rest">
                <NoteSvg kind="quarter_rest" size={32} color="#7dd3fc" />
                <div>
                  <strong>③ まつ！</strong>
                  <span>「うん！」◎</span>
                </div>
              </div>
            </div>
            <button type="button" className="howto-close-btn" onClick={closeHowTo}>
              とじる
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
