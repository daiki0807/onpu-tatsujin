import React, { createContext, useContext } from 'react';
import { GameIcon } from './GameIcon';
import { R } from './RubyText';

export interface BgmControl {
  enabled: boolean;
  toggle: () => void;
}

export const BgmContext = createContext<BgmControl | null>(null);

interface HeaderBarProps {
  furigana: boolean;
  onToggleFurigana: () => void;
  onBack?: () => void;
  backLabel?: React.ReactNode;
  title?: React.ReactNode;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  furigana,
  onToggleFurigana,
  onBack,
  backLabel,
  title,
}) => {
  const bgm = useContext(BgmContext);

  return (
    <header className="common-header">
      <div className="header-left">
        {onBack ? (
          <button type="button" className="btn-back" onClick={onBack}>
            ← {backLabel ?? 'もどる'}
          </button>
        ) : (
          <span className="app-mini-brand">
            <GameIcon name="taiko" /> おんぷの<R k="達人" r="たつじん" />
          </span>
        )}
      </div>

      {title && <div className="header-center-title">{title}</div>}

      <div className="header-right">
        {bgm && (
          <button
            type="button"
            className={`bgm-switch ${bgm.enabled ? 'active' : ''}`}
            onClick={bgm.toggle}
            aria-pressed={bgm.enabled}
            aria-label={`BGM ${bgm.enabled ? 'オン' : 'オフ'}`}
          >
            <GameIcon name="speaker" />
            <span>{bgm.enabled ? 'BGM' : 'OFF'}</span>
          </button>
        )}
        <button
          type="button"
          className={`furigana-switch ${furigana ? 'active' : ''}`}
          onClick={onToggleFurigana}
          aria-pressed={furigana}
        >
          <span className="switch-dot" />
          ふりがな: <strong>{furigana ? 'ON' : 'OFF'}</strong>
        </button>
      </div>
    </header>
  );
};
