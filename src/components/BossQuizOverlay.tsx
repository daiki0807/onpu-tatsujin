import { prefersReducedMotion } from '../game/motion';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { soundEngine } from '../audio/SoundEngine';
import type { BossQuizQuestion, BossQuizSummary } from '../game/bossQuiz';
import type { Guardian } from '../game/guardians';
import type { NoteKind } from '../types/music';
import { GameIcon } from './GameIcon';
import { NoteSvg } from './NoteSvg';
import { R, SegText } from './RubyText';

interface BossQuizOverlayProps {
  guardian: Guardian;
  questions: BossQuizQuestion[];
  isMobileLayout: boolean;
  onComplete: (summary: BossQuizSummary) => void;
}

export const BossQuizOverlay: React.FC<BossQuizOverlayProps> = ({
  guardian,
  questions,
  isMobileLayout,
  onComplete,
}) => {
  const [index, setIndex] = useState(0);
  const [wrongKinds, setWrongKinds] = useState<NoteKind[]>([]);
  const [solvedKind, setSolvedKind] = useState<NoteKind | null>(null);
  const [firstTryCount, setFirstTryCount] = useState(0);
  const [missedCurrent, setMissedCurrent] = useState(false);

  const lockedRef = useRef(false);
  const timerRef = useRef<number | null>(null);

  const current = questions[index];
  const isFinal = index === questions.length - 1;

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handlePick = useCallback(
    (pickedKind: NoteKind) => {
      if (!current || lockedRef.current || wrongKinds.includes(pickedKind)) return;

      if (pickedKind === current.kind) {
        lockedRef.current = true;
        setSolvedKind(pickedKind);
        soundEngine.playQuizCorrect(isFinal);

        const nextFirstTry = firstTryCount + (missedCurrent ? 0 : 1);
        if (!missedCurrent) setFirstTryCount(nextFirstTry);

        const delay = prefersReducedMotion()
            ? 320
            : 650;

        timerRef.current = window.setTimeout(() => {
          timerRef.current = null;
          if (isFinal) {
            onComplete({
              totalQuestions: questions.length,
              firstTryCorrect: nextFirstTry,
              questionKinds: questions.map((q) => q.kind),
            });
          } else {
            setIndex((prev) => prev + 1);
            setWrongKinds([]);
            setSolvedKind(null);
            setMissedCurrent(false);
            lockedRef.current = false;
          }
        }, delay);
      } else {
        setMissedCurrent(true);
        setWrongKinds((prev) => (prev.includes(pickedKind) ? prev : [...prev, pickedKind]));
        soundEngine.playQuizWrong();
      }
    },
    [current, firstTryCount, isFinal, missedCurrent, onComplete, questions, wrongKinds]
  );

  // キーボードの 1 / 2 / 3 でも回答可能（Chromebook操作配慮）
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!current) return;
      if (e.key === '1' || e.key === '2' || e.key === '3') {
        e.preventDefault();
        const choice = current.choices[Number(e.key) - 1];
        if (choice) handlePick(choice.kind);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [current, handlePick]);

  if (!current) return null;

  return (
    <div className="boss-quiz-overlay" role="dialog" aria-modal="true" aria-label="ひっさつわざ かいほうテスト">
      <div className="boss-quiz-card">
        <header className="boss-quiz-header">
          <div className="boss-quiz-title">
            <GameIcon name="sparkle" />
            <span>
              ひっさつわざ <R k="解放" r="かいほう" />テスト！
            </span>
          </div>
          <div className="boss-quiz-progress" aria-label={`だい${index + 1}もん / ${questions.length}もん`}>
            <div className="boss-quiz-orbs" aria-hidden="true">
              {questions.map((_, i) => (
                <i
                  key={i}
                  className={
                    i < index || (i === index && solvedKind !== null)
                      ? 'orb-done'
                      : i === index
                      ? 'orb-active'
                      : ''
                  }
                />
              ))}
            </div>
            <span className="boss-quiz-count">
              {isFinal ? <b className="quiz-last-pill">ラスト！</b> : null}
              {index + 1} / {questions.length}
            </span>
          </div>
        </header>

        <div className="boss-quiz-body">
          <div className="boss-quiz-prompt-box">
            <div className="boss-quiz-svg-wrap" aria-hidden="true">
              <NoteSvg
                kind={current.kind}
                size={isMobileLayout ? 60 : 76}
                color="#0f172a"
                holeFill="#ffffff"
              />
            </div>
            <div className="boss-quiz-question-text">
              <span className="boss-quiz-boss-tag">{guardian.name}の リズムに でてきたよ！</span>
              <strong>
                この マークの なまえと <R k="意味" r="いみ" />は どれかな？
              </strong>
            </div>
          </div>

          {wrongKinds.length > 0 && solvedKind === null && (
            <div className="boss-quiz-hint" role="status">
              <GameIcon name="pet" />
              <div className="boss-quiz-hint-text">
                <b>もちのヒント：</b>
                <SegText segments={current.hintSegments} />
              </div>
            </div>
          )}

          <div className="boss-quiz-choices" role="group" aria-label="せんたくし">
            {current.choices.map((choice, idx) => {
              const isWrong = wrongKinds.includes(choice.kind);
              const isCorrect = solvedKind === choice.kind;
              return (
                <button
                  key={choice.kind}
                  type="button"
                  disabled={isWrong || solvedKind !== null}
                  onClick={() => handlePick(choice.kind)}
                  className={`boss-quiz-choice ${isWrong ? 'is-wrong' : ''} ${isCorrect ? 'is-correct' : ''}`}
                >
                  <span className="quiz-choice-num">{idx + 1}</span>
                  <span className="quiz-choice-content">
                    <strong className="quiz-choice-name">
                      <SegText segments={choice.nameSegments} />
                    </strong>
                    <span className="quiz-choice-meaning">
                      <SegText segments={choice.meaningSegments} />
                    </span>
                  </span>
                  {isWrong && <span className="quiz-choice-badge wrong">おしい！</span>}
                  {isCorrect && <span className="quiz-choice-badge correct">せいかい！◎</span>}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
