import { HOLD_PERFECT_RATIO } from '../game/responseTiming';
import { prefersReducedMotion } from '../game/motion';
import { ResultFireworks } from './ResultFireworks';
import { GameIcon } from './GameIcon';
import { guardianOf, guardians } from '../game/guardians';
import React, { useEffect, useRef, useState } from 'react';
import { soundEngine } from '../audio/SoundEngine';
import { CATALOG_BY_KIND } from '../data/noteCatalog';
import { GameResultData, NoteKind } from '../types/music';
import { HeaderBar } from './HeaderBar';
import { NoteSvg } from './NoteSvg';
import { R, SegText } from './RubyText';

interface ResultScreenProps {
  level:number;
  adventure:boolean;
  result: GameResultData;
  furigana: boolean;
  onToggleFurigana: () => void;
  onPlay: (chart: GameResultData["chart"]) => void;
  onRetry: () => void;
  onBackToSelect: () => void;
  onOpenEncyclopediaKind: (kind: NoteKind) => void;
}

export const ResultScreen: React.FC<ResultScreenProps> = ({
  result, adventure, level,
  furigana,
  onToggleFurigana,
  onPlay,
  onRetry,
  onBackToSelect,
  onOpenEncyclopediaKind,
}) => {
  const boss=result.fight;
  const guardian=guardianOf(result.chart);
  const secret=guardians.find(g=>g.secretBoss);
  const opensSecret=adventure && !!boss?.won && !!guardian?.finalBoss && !!result.reward?.bossCleared && !!secret;
  const accuracy = result.maxScore > 0 ? result.score / result.maxScore : 1;
  const highRank = boss ? boss.won : accuracy >= 0.65;

  const extraTaps=result.extraTaps??0;
  const fullCombo = result.missCount === 0 && extraTaps===0;
  const evaluated = result.perfectCount+result.goodCount+result.missCount+extraTaps;
  const rhythmAccuracy = evaluated ? Math.round((result.perfectCount+result.goodCount)/evaluated*100) : 0;
  const exactRate=evaluated?Math.round(result.perfectCount/evaluated*100):0;
  const grand = fullCombo || !!boss?.won || !!result.reward?.up;
  const [stage, setStage] = useState<'counting' | 'stamped' | 'done' | 'instant'>('counting');
  const scoreRef = useRef<HTMLSpanElement>(null);
  const skip = useRef<() => void>(() => {});

  useEffect(() => {
    let frameId = 0;
    let finished = false;
    let lastTick = 0;
    let cancelFanfare = () => {};
    const start = performance.now();
    const reduced = prefersReducedMotion();
    const showScore = (score:number) => {
      if (scoreRef.current) scoreRef.current.textContent = score.toLocaleString('ja-JP');
    };
    const finish = (instant:boolean) => {
      cancelAnimationFrame(frameId);
      showScore(result.score);
      setStage(instant ? 'instant' : 'stamped');
      if (!finished) {
        finished = true;
        cancelFanfare = soundEngine.afterFinisher(() =>
          soundEngine.playResultFanfare(highRank, fullCombo, result.reward?.up, !!boss?.won));
      }
    };
    skip.current = () => finish(true);
    const frame = (now:number) => {
      const elapsed = now - start;
      if (reduced) return finish(true);
      if (elapsed >= 1550 && finished) return setStage('done');
      if (elapsed >= 1050) {
        if (!finished) finish(false);
      } else {
        const t = Math.max(0,elapsed / 1050);
        showScore(Math.floor(result.score * (1 - (1-t)**2)));
        if (result.score && now-lastTick >= 110-52*t) {
          lastTick = now;
          if (!soundEngine.finisherPlaying) soundEngine.playScoreTick(t);
        }
      }
      frameId = requestAnimationFrame(frame);
    };
    frameId = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(frameId); cancelFanfare(); };
  }, [result, highRank, fullCombo, boss?.won]);

  let rankStamp: "clap" | "medal" | "star" = "clap";
  let rankHeadline: React.ReactNode = (
    <>
      さいごまで たたききったね！
    </>
  );
  if (accuracy >= 0.88) {
    rankStamp = "medal";
    rankHeadline = (
      <>
        たいへんよくできました！リズムの<R k="達人" r="たつじん" />！
      </>
    );
  } else if (accuracy >= 0.65) {
    rankStamp = "star";
    rankHeadline = <>ナイスリズム！とっても いいかんじ！</>;
  }

  // このステージに登場した音符・休符だけを抽出
  const appearedStats = Object.values(result.statsByKind).filter((s) => s.total > 0);

  // 良かった点（Win）と苦手だった音符を分析してコメントを自動生成
  const restStats = appearedStats.filter((s) => CATALOG_BY_KIND[s.kind].action === 'rest');
  const holdStats = appearedStats.filter((s) => CATALOG_BY_KIND[s.kind].action === 'hold');

  const restTotal = restStats.reduce((a, b) => a + b.total, 0);
  const restOk = restStats.reduce((a, b) => a + b.perfect + b.good, 0);

  const holdTotal = holdStats.reduce((a, b) => a + b.total, 0);
  const holdPerfect = holdStats.reduce((a, b) => a + b.perfect, 0);

  const shortHold = result.holds.some(h=>h.actual < h.goal*HOLD_PERFECT_RATIO);
  const weakest = appearedStats
    .filter((s) => s.miss > 0 || s.good > s.perfect)
    .sort((a, b) => (a.perfect + a.good * 0.5) / a.total - (b.perfect + b.good * 0.5) / b.total)[0];

  return (
    <div className="screen-shell result-screen">
      <HeaderBar
        furigana={furigana}
        onToggleFurigana={onToggleFurigana}
        onBack={onBackToSelect}
        backLabel={adventure?'ひろば':'曲えらび'}
        title={
          <>
            <GameIcon name="medal"/> けっか<R k="発表" r="はっぴょう" />
          </>
        }
      />

      <main className="result-main">
        <div className={`result-card reveal-${stage}`}>
          <section className="award-stage">
            {highRank && (stage==='stamped' || stage==='done') && <ResultFireworks grand={grand}/>}
            <div className="result-song-name">
              <GameIcon name={result.chart.icon}/> <SegText segments={result.chart.titleSegments} />
            </div>
            <div className="award-score">
              <span className="result-big-stamp"><GameIcon name={boss?.won ? 'medal' : rankStamp}/></span>
              <div>
                <div className="award-label">スコア</div>
                <strong aria-label={result.score+'点'}><span ref={scoreRef} aria-hidden="true">0</span></strong>
                <small> / {result.maxScore.toLocaleString('ja-JP')}</small>
              </div>
            </div>
            <div className="award-ribbon">
              {fullCombo ? 'フルコンボ！' : boss?.won ? 'ボスげきは！' : highRank ? 'クリア！' : 'ナイスチャレンジ！'}
            </div>
            <h2 className="result-headline">{boss ? boss.won ? guardian?.name+'に 勝った！' : 'もういちど ちょうせん！' : rankHeadline}</h2>
            {boss && guardian && <strong className="award-battle">
              せいこう {boss.hits}/{guardian.total}　わざ {boss.skills}回<br/>
              {boss.won ? guardian.finish+'！' : boss.ko ? 'ハートが なくなった！ ミスを へらして もういちど' : !boss.skills ? guardian.skill+'に ちょうせん！' :
                'あと '+(guardian.goal-boss.hits)+'こ せいこうで 勝ち！'}
            </strong>}
            {(stage==='counting' || stage==='stamped') &&
              <button className="award-skip" type="button" onClick={()=>skip.current()}><span>スキップ ▶▶</span></button>}
          </section>

          <div className="result-metrics">
            <div className="metric-box"><span>さいこうコンボ</span><strong>{result.maxCombo}</strong></div>
            <div className="metric-box"><span>ぴったり◎</span><strong>{result.perfectCount}</strong></div>
            <div className="metric-box"><span>はんてい内○</span><strong>{result.goodCount}</strong></div>
            <div className="metric-box"><span>ミス×</span><strong>{result.missCount}</strong></div>
          </div>
          <div className="timing-result-note">
            <span>◎ ぴったり100点　○ はんてい内60点　× 0点</span>
            <span>ぴったり率 <b>{exactRate}%</b> ／ せいこう率 <b>{rhythmAccuracy}%</b><br/>（よぶんな打音も ふくむ）</span>
            {extraTaps>0 && <strong>よぶんな打音：{extraTaps}回（得点なし）</strong>}
            {result.timing && result.timing.sampleCount>0 && <details className="timing-result-details">
              <summary>打音のずれを くわしく見る</summary>
              <span>はやい：{result.timing.early}回　ぴったり（±10ms以内）：{result.timing.onTime}回　おそい：{result.timing.late}回</span>
              <span>成功した打音の平均ずれ：{Math.round(result.timing.meanAbsOffsetMs)}ms（端末の音声時計からの目安）</span>
            </details>}
          </div>

          {result.reward && <div className={`reward ${result.reward.up ? "level-prize" : ""} ${stage === 'done' ? 'reward-pop' : ''}`}>
            <strong><GameIcon name="pet"/> ＋{result.reward.xp} XP</strong>
            {result.reward.up && <div className="level-message">
              <b>Lv.{level} に レベルアップ！</b> {['','','さくらの かざり','きつねのお面と ミニ太鼓','金のかざりつき はっぴ','金のおうぎ'][level]}が ふえたよ！
            </div>}
            {result.reward.bossCleared && <div>{guardian?.secretBoss?<><R k="神級" r="しんきゅう"/>クリア！　<R k="獅子神" r="ししがみ"/>にも 勝ったよ！</>:guardian?.finalBoss?<>本編のボス７体をクリア！<br/>黄金の王冠と 伝説のはっぴを ゲット！<br/>「きせかえ」で つけてみよう！</>:guardian?.index===5?'ラスボス「ツキカゲ」に 挑戦できるよ！':'マップで つぎのボスを たしかめよう！'}</div>}
            {opensSecret && secret && <section className="secret-invite" aria-label="裏ボス解放">
              <GameIcon name="kaguraou"/>
              <div><small><R k="裏" r="うら"/>ボス<R k="解放" r="かいほう"/>　／　<R k="神級" r="しんきゅう"/></small>
                <strong><R k="獅子神" r="ししがみ"/>カグラオウが あらわれた！</strong>
                <span>つぎの相手は 激ムズよりも 手ごわいよ。</span>
                <button onClick={()=>onPlay(secret.chart)}>カグラオウに いどむ <GameIcon name="play"/></button>
              </div>
            </section>}
            {result.reward.completed.map(m=><div key={m}><GameIcon name="check"/> {m}！</div>)}
            {result.chart.stage!==undefined && <div>得点 {Math.floor(accuracy*100)}％　{accuracy>=.65 ?
              (result.reward.cleared ? result.chart.stage===5?'れんしゅう 全クリア！':'つぎの場所がひらいたよ！':'クリア！') : '得点65％で クリア！'}</div>}
            {adventure && <button onClick={onBackToSelect}>ひろばへ <GameIcon name="play"/></button>}
          </div>}
          {result.holds.length>0 && <section className="hold-review">
            <h3>のばした ながさ</h3>
            <small>１めもりは １はく。音が終わるまでを はかるよ。</small>
            {result.holds.map(({goal,actual},i)=><div key={i}>
              <b>{i+1}つめ　{actual<goal*HOLD_PERFECT_RATIO?'もう少し のばそう':actual>goal*1.1?'はじめのタイミングを あわせよう':'いいながさ！'}</b>
              <label>おてほん<span><i style={{width:goal*25+'%'}}/></span>{goal} はく</label>
              <label>じぶん<span><i style={{width:Math.min(100,actual*25)+'%'}}/></span>{actual.toFixed(1)} はく</label>
            </div>)}
          </section>}
          {result.drill && <button className="drill-btn" onClick={() => onPlay(result.drill!)}>
            <GameIcon name="daily"/> <SegText segments={result.drill.titleSegments} />　<GameIcon name="play"/> ここだけ３かい
            <small>{result.drill.blocks.filter(b => b.startBeat < 4).map(b => b.guideText).join(' ・ ')}</small>
          </button>}
          {result.chart.original && <button className="drill-btn" onClick={() => onPlay(result.chart.original!)}>
            <GameIcon name="taiko"/> もとの<R k="曲" r="きょく" />に ちょうせん
          </button>}

          {/* できたところ褒め＆ワンポイントアドバイス */}
          <div className="praise-feedback-box">
            <h3><GameIcon name="sparkle"/> リズムふりかえりメモ</h3>
            <ul>
              {boss?.won && guardian && result.quiz && (
                <li>
                  <GameIcon name={result.quiz.firstTryCorrect === result.quiz.totalQuestions ? 'star' : 'sparkle'} />{' '}
                  {result.quiz.firstTryCorrect === result.quiz.totalQuestions ? (
                    <>
                      <strong>おんぷテスト <R k="全問" r="ぜんもん" />一発クリア！</strong>{' '}
                      ひっさつわざ「{guardian.finish}」が カッコよく きまったね！
                    </>
                  ) : (
                    <>
                      <strong>おんぷテスト クリア！</strong>{' '}
                      でてきた <R k="音符" r="おんぷ" />・<R k="休符" r="きゅうふ" />の <R k="意味" r="いみ" />を しっかり たしかめて「{guardian.finish}」を きめたね！
                    </>
                  )}
                </li>
              )}
              {restTotal > 0 && restOk === restTotal && (
                <li>
                  <GameIcon name="sparkle"/> <strong><R k="休符" r="きゅうふ" />（おやすみ）パーフェクト！</strong>
                  たたかずに「うん！」とピタッとまてました！
                </li>
              )}
              {holdTotal > 0 && !shortHold && holdPerfect / holdTotal >= 0.75 && (
                <li>
                  <GameIcon name="sparkle"/> <strong><R k="長" r="なが" />い<R k="音符" r="おんぷ" />もバッチリ！</strong>
                  <R k="拍" r="はく" />のかずだけしっかり<R k="音" r="おと" />をのばせました！
                </li>
              )}
              {shortHold ? (
                <li><GameIcon name="pet"/> ながい音は、はくをかぞえて さいごまで のばそう！
                  {weakest && <button className="btn-inline-zukan" onClick={()=>onOpenEncyclopediaKind(weakest.kind)}><GameIcon name="book"/> ずかんでたしかめる</button>}
                </li>
              ) : extraTaps>0 ? (
                <li><GameIcon name="pet"/> 音符がないところでは たたかないようにしよう！ よぶんな打音は {extraTaps}回だったよ。</li>
              ) : weakest ? (
                <li>
                  つぎのポイント：<strong><SegText segments={CATALOG_BY_KIND[weakest.kind].nameSegments} /></strong>
                  （「{CATALOG_BY_KIND[weakest.kind].guideText}」）を<R k="意識" r="いしき" />すると、もっとスコアがのびるよ！
                  <button
                    type="button"
                    className="btn-inline-zukan"
                    onClick={() => onOpenEncyclopediaKind(weakest.kind)}
                  >
                    <GameIcon name="book"/> ずかんでたしかめる
                  </button>
                </li>
              ) : (
                <li>
                  <GameIcon name="sparkle"/> すべての<R k="音符" r="おんぷ" />・<R k="休符" r="きゅうふ" />のリズムにしっかりのれていました！ガイドOFFや、つぎのレベルにも<R k="挑戦" r="ちょうせん" />してみよう！
                </li>
              )}
            </ul>
          </div>

          {/* 音符・休符ごとの達成度一覧 */}
          <div className="note-breakdown-section">
            <h3>
              <GameIcon name="music"/> でてきた<R k="音符" r="おんぷ" />・<R k="休符" r="きゅうふ" />ごとの<R k="達成度" r="たっせいど" />
            </h3>
            <div className="note-breakdown-grid">
              {appearedStats.map((st) => {
                const entry = CATALOG_BY_KIND[st.kind];
                const exact=st.perfect===st.total;
                const allAccepted=st.miss===0;
                const badge = exact ? '◎ ぴったり' : allAccepted ? '○ せいこう' : '△ あとすこし';
                const badgeClass = exact ? 'grade-s' : allAccepted ? 'grade-a' : 'grade-b';

                return (
                  <div key={st.kind} className={`breakdown-card action-${entry.action}`}>
                    <div className="breakdown-icon">
                      <NoteSvg
                        kind={st.kind}
                        size={42}
                        color={entry.action === 'rest' ? '#0369a1' : '#1e293b'}
                        holeFill="#ffffff"
                      />
                    </div>
                    <div className="breakdown-info">
                      <strong>
                        <SegText segments={entry.nameSegments} />
                      </strong>
                      <span className="breakdown-sub">
                        「{entry.guideText}」 ({st.perfect + st.good} / {st.total})
                      </span>
                    </div>
                    <span className={`breakdown-grade ${badgeClass}`}>{badge}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="result-actions">
            <button type="button" className="btn-primary-lg" onClick={onRetry}>
              <GameIcon name="retry"/> もういちど たたく
            </button>
            <button type="button" className="btn-secondary-lg" onClick={onBackToSelect}>
              {adventure?'ひろばへ':<><GameIcon name="music"/> ほかの<R k="曲" r="きょく" />をえらぶ</>}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};
