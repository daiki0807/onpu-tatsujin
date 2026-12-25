export type NoteKind =
  | 'quarter'         // 四分音符 (1拍)
  | 'eighth_pair'     // 八分音符2連 (0.5拍×2 = 1拍枠)
  | 'eighth_single'   // 八分音符単体 (0.5拍)
  | 'half'            // 二分音符 (2拍 hold)
  | 'dotted_half'     // 付点二分音符 (3拍 hold)
  | 'whole'           // 全音符 (4拍 hold)
  | 'dotted_quarter'  // 付点四分音符 (1.5拍 hold)
  | 'sixteenth_quad'  // 十六分音符4連 (0.25拍×4 = 1拍枠)
  | 'quarter_rest'    // 四分休符 (1拍 rest)
  | 'half_rest'       // 二分休符 (2拍 rest)
  | 'eighth_rest';    // 八分休符 (0.5拍 rest)

export type ActionType = 'tap' | 'hold' | 'rest';

export type Difficulty = 'slow' | 'medium' | 'high';

export type JudgementGrade = 'perfect' | 'good' | 'miss';

export interface FuriganaSegment {
  text: string;
  ruby?: string;
}

export interface ChartBlock {
  kind: NoteKind;
  startBeat: number;
  durationBeats: number;
  guideText: string;
  /** お手本小節（自動で鳴り、プレイヤーは聴くだけ）の場合は true */
  isTeacher?: boolean;
}

export interface RuntimeTarget {
  id: string;
  visualId: string;
  subIndex: number;
  kind: NoteKind;
  action: ActionType;
  startBeat: number;
  durationBeats: number;
  guideText: string;
  isTeacher: boolean;
  // 実行時の状態
  status: 'pending' | 'holding' | 'judged';
  grade?: JudgementGrade;
  feedbackLabel?: string;
  hitOffsetMs?: number;
  heldBeats?: number;
  holdStartedAtSec?: number;
  holdProgress?: number; // 0.0 ~ 1.0
  demoTriggered?: boolean;
}

export interface VisualNoteItem {
  id: string;
  kind: NoteKind;
  action: ActionType;
  startBeat: number;
  durationBeats: number;
  guideText: string;
  isTeacher: boolean;
  targetIds: string[];
}

export interface MelodyEvent {
  startBeat: number;
  durationBeats: number;
  freqHz: number;
  volume?: number;
}

export interface MeasureBanner {
  startBeat: number;
  endBeat: number;
  type: 'listen' | 'prepare' | 'play' | 'transform';
  labelKanji: string;
}

export interface StageChart {
  stage?: number;
  ear?: number;
  original?: StageChart;
  id: string;
  mode: 'practice' | 'song';
  songId: string;
  titleSegments: FuriganaSegment[];
  subtitleSegments: FuriganaSegment[];
  difficulty: Difficulty;
  bpm: number;
  totalBeats: number;
  blocks: ChartBlock[];
  melody?: MelodyEvent[];
  banners?: MeasureBanner[];
  /** ボス戦の変身タイム（8拍・音符なし）の開始拍。ボス以外は undefined。 */
  formBeat?: number;
  themeColor: string;
  icon: import('../components/GameIcon').IconName;
}

export interface NoteStatItem {
  kind: NoteKind;
  total: number;
  perfect: number;
  good: number;
  miss: number;
}

export interface GameResultData {
  fight?: import('../game/guardians').FightOutcome;
  quiz?: import('../game/bossQuiz').BossQuizSummary;
  taps: number;
  rests: number;
  holds: {goal:number; actual:number}[];
  reward?: {bossCleared?:boolean; xp:number; completed:string[]; cleared:boolean; up:boolean};
  drill?: StageChart;
  chart: StageChart;
  tempoScale: number;
  score: number;
  maxScore: number;
  maxCombo: number;
  /** 音符の見逃しとは別。得点・ボスのHPは変えず、コンボだけ切れる。 */
  extraTaps?: number;
  /** 成功した打音・長押し開始のみ。±10ms以内をonTimeとする集計。 */
  timing?: { early:number;late:number;onTime:number;meanAbsOffsetMs:number;sampleCount:number };

  perfectCount: number;
  goodCount: number;
  missCount: number;
  statsByKind: Record<NoteKind, NoteStatItem>;
}

export type InstrumentType = 'taiko' | 'marimba' | 'clap';
export type JudgeMode = 'easy' | 'normal';

export interface AppSettings {
  furigana: boolean;
  showGuide: boolean;
  tempoScale: 0.8 | 1.0;
  metronomeVolume: number; // 0 ~ 1
  instrument: InstrumentType;
  judgeMode: JudgeMode;
}
