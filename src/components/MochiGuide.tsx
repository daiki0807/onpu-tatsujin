import React, { useMemo, useState } from 'react';
import { soundEngine } from '../audio/SoundEngine';
import { missions, Progress } from '../game/adventure';
import { canBattle, guardians } from '../game/guardians';
import { GameIcon } from './GameIcon';

interface MochiGuideProps {
  progress: Progress;
}

const CHEERS = [
  'ドン！って たたいてみよう！',
  '休符は「うん！」って まつよ！',
  '長おしは のばして きもちいい！',
  'きょうも おまつり 楽しもう！',
];

export const MochiGuide: React.FC<MochiGuideProps> = ({ progress }) => {
  const [tapCount, setTapCount] = useState(0);
  const [hopping, setHopping] = useState(false);

  const primaryLine = useMemo(() => {
    const nextBoss = guardians[progress.bossWins];
    if (nextBoss && canBattle(progress.bossWins, progress)) {
      return `${nextBoss.name}と たいけつ できるよ！`;
    }
    const todayLeft = missions(progress.day).filter((m) => progress.counts[m.index] < m.total).length;
    if (todayLeft > 0) {
      return `きょうのミッション、あと ${todayLeft} こ！`;
    }
    if (!nextBoss) {
      return 'ぜんぶクリア！リズムづくりも しよう！';
    }
    return 'ぼうけんマップで つぎの ステージへ！';
  }, [progress]);

  const message = tapCount === 0 ? primaryLine : CHEERS[(tapCount - 1) % CHEERS.length];

  const handleTap = () => {
    soundEngine.playPerfectSparkle();
    setTapCount((c) => c + 1);
    setHopping(false);
    window.requestAnimationFrame(() => setHopping(true));
  };

  return (
    <button
      type="button"
      className={`mochi-guide ${hopping ? 'is-hopping' : ''}`}
      onClick={handleTap}
      aria-label={`${progress.name || 'もち'}のあんない: ${message}`}
    >
      <span className="mochi-avatar">
        <span className="mochi-avatar-hop" onAnimationEnd={() => setHopping(false)}>
          <GameIcon name="pet" />
        </span>
      </span>
      <span className="mochi-bubble">
        <strong className="mochi-name">{progress.name || 'もち'}</strong>
        <span key={tapCount} className="mochi-text">{message}</span>
      </span>
    </button>
  );
};
