import React from 'react';
import type { PauseView } from '../audio/PauseControl';
import { GameIcon } from './GameIcon';
import '../styles/pause.css';

interface PauseOverlayProps {
  view: PauseView;
  onResume: () => void;
  onQuit: () => void;
}

/** 演奏を止めている間の画面。「つづける」のあとは、レーンが見えるようにして4拍数える。 */
export const PauseOverlay: React.FC<PauseOverlayProps> = ({ view, onResume, onQuit }) => {
  if (typeof view === 'number') {
    return (
      <div className="pause-overlay pause-counting" role="status">
        <span>つづきから いくよ！</span>
        <strong key={view}>{view}</strong>
      </div>
    );
  }
  return (
    <div className="pause-overlay" role="dialog" aria-modal="true" aria-labelledby="pause-title">
      <div className="pause-card">
        <h2 id="pause-title">ちょっと ストップ！</h2>
        <p>４つ かぞえてから、つづきが はじまるよ。</p>
        <button type="button" className="pause-resume" onClick={onResume} autoFocus>
          <GameIcon name="play" /> つづける
        </button>
        <button type="button" className="pause-quit" onClick={onQuit}>
          やめる
        </button>
      </div>
    </div>
  );
};
