import { prefersReducedMotion } from './game/motion';
import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { soundEngine } from './audio/SoundEngine';
import { BgmContext } from './components/HeaderBar';
import { ScreenTransition, WipeScene, WipePhase } from './components/ScreenTransition';
import { TitleScreen } from './components/TitleScreen';
import { ComposedRhythm, readSharedLink } from './data/composeCodec';
import { AppSettings, GameResultData, InstrumentType, JudgeMode, NoteKind, StageChart } from './types/music';

import type { Tab } from './components/Adventure';
import { award, dayKey, emptyDay, levelOf, loadProgress, storeKey } from './game/adventure';
import { canBattle, guardianOf } from './game/guardians';
import { isOwnerLink, openAll } from './game/ownerPass';

// 初回はタイトルの操作に必要なコードだけ。遷移先は画面を開く時点で読み込む。
const screenLoaders = {
  adventure: () => import('./components/Adventure').then(m=>({default:m.Adventure})),
  encyclopedia: () => import('./components/EncyclopediaScreen').then(m=>({default:m.EncyclopediaScreen})),
  compose: () => import('./components/ComposeScreen').then(m=>({default:m.ComposeScreen})),
  select: () => import('./components/SelectScreen').then(m=>({default:m.SelectScreen})),
  game: () => import('./components/GameScreen').then(m=>({default:m.GameScreen})),
  result: () => import('./components/ResultScreen').then(m=>({default:m.ResultScreen})),
};
const Adventure=lazy(screenLoaders.adventure);
const EncyclopediaScreen=lazy(screenLoaders.encyclopedia);
const ComposeScreen=lazy(screenLoaders.compose);
const SelectScreen=lazy(screenLoaders.select);
const GameScreen=lazy(screenLoaders.game);
const ResultScreen=lazy(screenLoaders.result);

function ScreenLoading() {
  return <div className="screen-shell app-screen-loading" role="status" aria-live="polite">
    <span className="app-loading-dots" aria-hidden="true">● ● ●</span>
    <p>よみこみ中…</p>
  </div>;
}
class ScreenLoadBoundary extends React.Component<React.PropsWithChildren,{failed:boolean}> {
  state={failed:false};
  static getDerivedStateFromError() {return {failed:true}}
  render() {
    if(!this.state.failed)return this.props.children;
    return <div className="screen-shell app-screen-loading" role="alert">
      <p>画面を よみこめなかったよ。</p>
      <button type="button" onClick={()=>window.location.reload()}>もういちど</button>
    </div>;
  }
}

type Destination = 'select' | 'compose' | 'adventure';
type ScreenState =
  | { name: 'adventure' }
  | { name: 'title' }
  | { name: 'encyclopedia'; initialKind?: NoteKind; returnToResult?: GameResultData; returnTo?: Destination }
  | { name: 'compose'; initialRhythm?: ComposedRhythm | null; fromFriend?: boolean }
  | { name: 'select' }
  | { name: 'game'; chart: StageChart; returnTo?: Destination }
  | { name: 'result'; data: GameResultData; returnTo?: Destination };

const SETTINGS_STORAGE_KEY = 'onpu_tatsujin_settings_v1';
const BEST_KEY = 'onpu_best_scores_v1';
function loadBests():Record<string,number> {
  try {
    const scores=JSON.parse(localStorage.getItem(BEST_KEY) ?? '{}');
    return Object.fromEntries(Object.entries(scores).filter(([,v])=>Number.isSafeInteger(v) && Number(v)>=0)) as Record<string,number>;
  } catch { return {}; }
}
const STAMPS_STORAGE_KEY = 'onpu_tatsujin_stamps_v1';
const BGM_STORAGE_KEY = 'onpu_tatsujin_bgm_v1';

function loadBgmEnabled(): boolean {
  try {
    const raw = localStorage.getItem(BGM_STORAGE_KEY);
    return raw === null ? true : raw === '1';
  } catch {
    return true;
  }
}

const DEFAULT_SETTINGS: AppSettings = {
  furigana: true,
  showGuide: true,
  tempoScale: 1.0,
  metronomeVolume: 0.55,
  instrument: 'taiko',
  judgeMode: 'easy',
};

function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function loadStamps(): Record<string, string> {
  try {
    const raw = localStorage.getItem(STAMPS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function detectMobileLayout(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window.innerWidth;
  const h = window.innerHeight;
  return w <= 767 || (h > w && w <= 860);
}

function getInitialScreen(): ScreenState {
  if (typeof window !== 'undefined') {
    const shared = readSharedLink(window.location.search);
    if (shared) {
      return { name: 'compose', initialRhythm: shared.rhythm, fromFriend: true };
    }
  }
  return { name: 'title' };
}

/** 友達のリズムを開いたときは、作った人が選んだ音色で聞けるようにする */
function getInitialSettings(): AppSettings {
  const settings = loadSettings();
  const instrument = readSharedLink(window.location.search)?.instrument;
  return instrument ? { ...settings, instrument } : settings;
}

export const App: React.FC = () => {
  const [tab, setTab] = useState<Tab>('map');
  const [progress, setProgress] = useState(loadProgress);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    try { localStorage.setItem(storeKey, JSON.stringify(progress)); }
    catch { setFailed(true); }
  }, [progress]);
  useEffect(() => {
    const check = () => void isOwnerLink(window.location.hash).then(ok => {
      if (!ok) return;
      setProgress(openAll);
      // 画面を見せたりURLを写したりしても、合言葉が残らないようにする。
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    });
    check();
    window.addEventListener('hashchange', check);
    return () => window.removeEventListener('hashchange', check);
  }, []);
  useEffect(() => {
    const rollover = () => setProgress(p => p.day === dayKey() ? p : {...p,...emptyDay()});
    const id = window.setInterval(rollover, 30000);
    window.addEventListener('focus',rollover);
    return () => { clearInterval(id); window.removeEventListener('focus',rollover); };
  }, []);
  const [settings, setSettings] = useState<AppSettings>(getInitialSettings);
  const [bgmEnabled, setBgmEnabled] = useState<boolean>(loadBgmEnabled);
  const [bestScores,setBestScores]=useState(loadBests);
  useEffect(()=>{
    try {localStorage.setItem(BEST_KEY,JSON.stringify(bestScores));}
    catch { /* Scores stay available for this session. */ }
  },[bestScores]);
  const [bestStamps, setBestStamps] = useState<Record<string, string>>(loadStamps);
  const [screen, setScreen] = useState<ScreenState>(getInitialScreen);
  const [gameAttempt,setGameAttempt]=useState(0);
  // たたいて戻ってきたときに、作りかけ・友達からのリズムを元どおり出すための控え
  const [composeDraft, setComposeDraft] = useState<{ initialRhythm: ComposedRhythm; fromFriend?: boolean }>();
  const [wipeScene,setWipeScene]=useState<WipeScene>("curtain");
  const [wipePhase, setWipePhase] = useState<WipePhase>('idle');
  const wipeLockRef = useRef(false);
  const wipeTimersRef = useRef<number[]>([]);
  const [isMobileLayout, setIsMobileLayout] = useState<boolean>(detectMobileLayout);

  useEffect(() => {
    // 日本語Webフォントの通信はタイトルの初回描画を止めない。
    const fonts=document.querySelector<HTMLLinkElement>('#onpu-web-fonts');
    let second=0;
    const frame=requestAnimationFrame(()=>{
      second=requestAnimationFrame(()=>{if(fonts)fonts.media='all';});
    });
    return ()=>{cancelAnimationFrame(frame);cancelAnimationFrame(second);};
  }, []);

  useEffect(() => {
    return () => {
      wipeTimersRef.current.forEach((id) => window.clearTimeout(id));
      soundEngine.stopFinisher();
    };
  }, []);

  const navigate = useCallback(
    (next: ScreenState, soundKind: 'decide' | 'cancel' | 'silent' = 'decide') => {
      if (wipeLockRef.current) return;
      // 画面切替の短い演出中から取得を始める。未使用画面の一括先読みはしない。
      if(next.name!=='title')void screenLoaders[next.name]().catch(()=>{});
      // Fetch the two small festival models during the transition, before WebGL setup.
      if (next.name === 'game' && !guardianOf(next.chart)) {
        void import('./game/modelPreload').then(({preloadModel}) => {
          preloadModel('gate.glb');
          preloadModel('stalls.glb');
        }).catch(() => {}); // The stage can still load them directly.
      }
      const carryFinisher = next.name === 'result' && soundKind === 'silent' && soundEngine.finisherPlaying;
      if (!carryFinisher) soundEngine.stopFinisher();
      if (soundKind === 'decide') soundEngine.playUiDecide();
      else if (soundKind === 'cancel') soundEngine.playUiCancel();

      const reducedMotion = prefersReducedMotion();

      if (reducedMotion) {
        setScreen(next);
        window.scrollTo(0, 0);
        return;
      }

      wipeLockRef.current = true;
      if (!carryFinisher) soundEngine.playUiWipe();
      const bossEntrance = next.name==='game' && guardianOf(next.chart);
      const clear = next.name==='result' && (next.data.fight?.won ?? next.data.score>=next.data.maxScore*.65);
      setWipeScene(bossEntrance?'gate':clear?'sky':'curtain');
      setWipePhase('in');

      const t1 = window.setTimeout(() => {
        setScreen(next);
        window.scrollTo(0, 0);
        setWipePhase('out');
      }, 170);

      const t2 = window.setTimeout(() => {
        setWipePhase('idle');
        wipeLockRef.current = false;
      }, 390);

      wipeTimersRef.current = [t1, t2];
    },
    []
  );

  useEffect(() => {
    soundEngine.setInstrument(settings.instrument);
  }, [settings.instrument]);

  useEffect(() => {
    soundEngine.setMenuBgmEnabled(bgmEnabled);
    try {
      localStorage.setItem(BGM_STORAGE_KEY, bgmEnabled ? '1' : '0');
    } catch {
      // ignore
    }
  }, [bgmEnabled]);

  const isMenuScreen =
    screen.name === 'title' ||
    screen.name === 'select' ||
    screen.name === 'adventure' ||
    screen.name === 'encyclopedia' ||
    screen.name === 'compose';

  useEffect(() => {
    if (isMenuScreen && bgmEnabled) {
      soundEngine.startMenuBgm();
    } else {
      soundEngine.stopMenuBgm();
    }
  }, [isMenuScreen, bgmEnabled]);

  // 初回のユーザー操作でAudioContextを解放し、メニューBGMを自動開始できるようにする
  useEffect(() => {
    const kick = () => {
      if (isMenuScreen && bgmEnabled) {
        void soundEngine.unlock().then(() => {
          soundEngine.startMenuBgm();
        });
      }
    };
    window.addEventListener('pointerdown', kick, { passive: true, once: true });
    return () => window.removeEventListener('pointerdown', kick);
  }, [isMenuScreen, bgmEnabled]);

  const toggleBgm = useCallback(() => {
    soundEngine.playUiSelect();
    setBgmEnabled((prev) => !prev);
  }, []);

  useEffect(() => {
    const onResize = () => setIsMobileLayout(detectMobileLayout());
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings]);

  const toggleFurigana = useCallback(() => {
    soundEngine.playUiSelect();
    setSettings((prev) => ({ ...prev, furigana: !prev.furigana }));
  }, []);

  const toggleGuide = useCallback(() => {
    soundEngine.playUiSelect();
    setSettings((prev) => ({ ...prev, showGuide: !prev.showGuide }));
  }, []);

  const changeTempo = useCallback((scale: 0.8 | 1.0) => {
    soundEngine.playUiSelect();
    setSettings((prev) => ({ ...prev, tempoScale: scale }));
  }, []);

  const changeInstrument = useCallback((instrument: InstrumentType) => {
    soundEngine.setInstrument(instrument);
    soundEngine.playUiSelect();
    setSettings((prev) => ({ ...prev, instrument }));
  }, []);

  const changeJudgeMode = useCallback((judgeMode: JudgeMode) => {
    soundEngine.playUiSelect();
    setSettings((prev) => ({ ...prev, judgeMode }));
  }, []);

  const handleFinishGame = useCallback(
    (result: GameResultData, returnTo: Destination = 'select') => {
      const {next,reward} = award(progress,result);
      setProgress(next);
      result.reward = reward;
      if (!result.chart.original && returnTo==='select') {
        const id=result.chart.id;
        setBestScores(old=>result.score>(old[id]??-1)?{...old,[id]:result.score}:old);
      }
      const acc = result.maxScore > 0 ? result.score / result.maxScore : 1;
      const newStamp = acc >= 0.88 ? '💮' : acc >= 0.65 ? '🌟' : '👏';
      const rankOrder: Record<string, number> = { '👏': 1, '🌟': 2, '💮': 3 };

      if (!result.chart.original && returnTo !== 'adventure') setBestStamps((prev) => {
        const current = prev[result.chart.id];
        if (!current || (rankOrder[newStamp] ?? 0) >= (rankOrder[current] ?? 0)) {
          const updated = { ...prev, [result.chart.id]: newStamp };
          try {
            localStorage.setItem(STAMPS_STORAGE_KEY, JSON.stringify(updated));
          } catch {
            // ignore
          }
          return updated;
        }
        return prev;
      });

      navigate({ name: 'result', data: result, returnTo }, 'silent');
    },
    [progress, navigate]
  );

  /** 演奏・結果の画面から、始めた場所へもどる */
  const leaveGame = (returnTo?: Destination) => {
    if (returnTo === 'compose') navigate({ name: 'compose', ...composeDraft }, 'cancel');
    else navigate({ name: returnTo === 'adventure' ? 'adventure' : 'select' }, 'cancel');
  };

  function startChart(chart:StageChart,returnTo:Destination='select') {
    const boss=guardianOf(chart);
    if(boss && (returnTo!=='adventure' || !canBattle(boss.index,progress))) return;
    if(boss) soundEngine.playBossBattleStart();
    navigate({name:'game',chart,returnTo}, boss?'silent':'decide');
  }

  const handleAdventureTab = useCallback((nextTab: Tab) => {
    soundEngine.playUiSelect();
    setTab(nextTab);
  }, []);

  return (
    <BgmContext.Provider value={{ enabled: bgmEnabled, toggle: toggleBgm }}>
    <div
      className={`app-root ${settings.furigana ? 'furigana-on' : 'furigana-off'} ${
        isMobileLayout ? 'mode-smartphone' : 'mode-tablet-pc'
      }`}
    >
      <ScreenLoadBoundary key={screen.name}>
      <Suspense fallback={<ScreenLoading/>}>
      {screen.name === 'adventure' && <Adventure p={progress} save={setProgress} failed={failed}
        tab={tab} go={handleAdventureTab} play={chart=>startChart(chart,'adventure')}
        judgeMode={settings.judgeMode} onJudgeMode={changeJudgeMode}
        back={()=>navigate({name:'title'}, 'cancel')} furigana={settings.furigana} toggle={toggleFurigana}/>}
      {screen.name === 'title' && (
        <TitleScreen
          progress={progress}
          onAdventure={(t)=>{setTab(t);navigate({name:'adventure'}, 'decide');}}
          furigana={settings.furigana}
          onToggleFurigana={toggleFurigana}
          onStartSelect={() => navigate({ name: 'select' }, 'decide')}
          onOpenEncyclopedia={() => navigate({ name: 'encyclopedia' }, 'decide')}
          onOpenCompose={() => navigate({ name: 'compose' }, 'decide')}
          isMobileLayout={isMobileLayout}
        />
      )}

      {screen.name === 'encyclopedia' && (
        <EncyclopediaScreen
          furigana={settings.furigana}
          onToggleFurigana={toggleFurigana}
          initialKind={screen.initialKind}
          onBack={() => {
            if (screen.returnToResult) {
              navigate({ name: 'result', data: screen.returnToResult, returnTo: screen.returnTo }, 'cancel');
            } else {
              navigate({ name: 'title' }, 'cancel');
            }
          }}
        />
      )}

      {screen.name === 'compose' && (
        <ComposeScreen
          settings={settings}
          initialRhythm={screen.initialRhythm}
          fromFriend={screen.fromFriend}
          onToggleFurigana={toggleFurigana}
          onChangeInstrument={changeInstrument}
          onPlayChart={(chart, rhythm) => {
            setComposeDraft({ initialRhythm: rhythm, fromFriend: screen.fromFriend });
            navigate({ name: 'game', chart, returnTo: 'compose' }, 'decide');
          }}
          onBack={() => navigate({ name: 'title' }, 'cancel')}
        />
      )}

      {screen.name === 'select' && (
        <SelectScreen
          settings={settings}
          bestStamps={bestStamps} bestScores={bestScores}
          onToggleFurigana={toggleFurigana}
          onToggleGuide={toggleGuide}
          onChangeTempo={changeTempo}
          onChangeInstrument={changeInstrument}
          onChangeJudgeMode={changeJudgeMode}
          onSelectChart={(chart) => navigate({ name: 'game', chart, returnTo: 'select' }, 'decide')}
          onOpenEncyclopedia={() => navigate({ name: 'encyclopedia' }, 'decide')}
          onOpenCompose={() => navigate({ name: 'compose' }, 'decide')}
          onBack={() => navigate({ name: 'title' }, 'cancel')}
        />
      )}

      {screen.name === 'game' && (
        <GameScreen
          key={gameAttempt}
          onRestart={()=>setGameAttempt(n=>n+1)}
          pet={progress}
          adventure={screen.returnTo==='adventure'}
          chart={screen.chart}
          settings={settings}
          onToggleFurigana={toggleFurigana}
          onToggleGuide={toggleGuide}
          onBack={() => leaveGame(screen.returnTo)}
          onFinish={(res) => handleFinishGame(res, screen.returnTo)}
          isMobileLayout={isMobileLayout}
        />
      )}

      {screen.name === 'result' && (
        <ResultScreen
          level={levelOf(progress.xp)}
          adventure={screen.returnTo==='adventure'}
          result={screen.data}
          furigana={settings.furigana}
          onToggleFurigana={toggleFurigana}
          onPlay={chart=>startChart(chart,screen.returnTo)}
          onRetry={()=>startChart(screen.data.chart,screen.returnTo)}
          onBackToSelect={() => leaveGame(screen.returnTo)}
          onOpenEncyclopediaKind={(kind) =>
            navigate({
              name: 'encyclopedia',
              initialKind: kind,
              returnToResult: screen.data, returnTo: screen.returnTo,
            }, 'decide')
          }
        />
      )}
      </Suspense>
      </ScreenLoadBoundary>

      <ScreenTransition scene={wipeScene} phase={wipePhase} />
    </div>
    </BgmContext.Provider>
  );
};
