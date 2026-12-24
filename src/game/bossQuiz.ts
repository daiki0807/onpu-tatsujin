import { CATALOG_BY_KIND, NOTE_CATALOG } from '../data/noteCatalog';
import type { Guardian } from './guardians';
import type { Difficulty, FuriganaSegment, NoteKind, NoteStatItem } from '../types/music';

export interface BossQuizChoice {
  kind: NoteKind;
  nameSegments: FuriganaSegment[];
  meaningSegments: FuriganaSegment[];
}

export interface BossQuizQuestion {
  kind: NoteKind;
  choices: BossQuizChoice[];
  hintSegments: FuriganaSegment[];
}

export interface BossQuizSummary {
  totalQuestions: number;
  firstTryCorrect: number;
  questionKinds: NoteKind[];
}

interface QuizMeta {
  nameSegments: FuriganaSegment[];
  meaningSegments: FuriganaSegment[];
  hintSegments: FuriganaSegment[];
}

export const QUIZ_META_BY_KIND: Record<NoteKind, QuizMeta> = {
  quarter: {
    nameSegments: [{ text: '四分音符', ruby: 'しぶおんぷ' }],
    meaningSegments: [{ text: '1' }, { text: '拍', ruby: 'ぱく' }, { text: 'たたく' }],
    hintSegments: [
      { text: 'くろいたまに ぼうが1本！「タン」と たたく きほんの' },
      { text: '音符', ruby: 'おんぷ' },
      { text: 'だよ。' },
    ],
  },
  quarter_rest: {
    nameSegments: [{ text: '四分休符', ruby: 'しぶきゅうふ' }],
    meaningSegments: [{ text: '1' }, { text: '拍', ruby: 'ぱく' }, { text: 'やすみ' }],
    hintSegments: [
      { text: 'イナズマみたいな形！心の中で「うん」とかぞえて おやすみするマークだよ。' },
    ],
  },
  half: {
    nameSegments: [{ text: '二分音符', ruby: 'にぶおんぷ' }],
    meaningSegments: [{ text: '2' }, { text: '拍', ruby: 'はく' }, { text: 'のばす' }],
    hintSegments: [
      { text: 'たまの中が ' },
      { text: '白', ruby: 'しろ' },
      { text: 'い ぼうつきの' },
      { text: '音符', ruby: 'おんぷ' },
      { text: '！「ターアン」と のばすよ。' },
    ],
  },
  eighth_pair: {
    nameSegments: [{ text: '八分音符', ruby: 'はちぶおんぷ' }, { text: '（2つ）' }],
    meaningSegments: [
      { text: '1' },
      { text: '拍', ruby: 'ぱく' },
      { text: 'に2つ たたく' },
    ],
    hintSegments: [
      { text: '2つの' },
      { text: '音符', ruby: 'おんぷ' },
      { text: 'が 上のぼうで 手をつないでいるよ！「タ・タ」と2回たたく' },
      { text: '音符', ruby: 'おんぷ' },
      { text: 'だね。' },
    ],
  },
  half_rest: {
    nameSegments: [{ text: '二分休符', ruby: 'にぶきゅうふ' }],
    meaningSegments: [{ text: '2' }, { text: '拍', ruby: 'はく' }, { text: 'やすみ' }],
    hintSegments: [
      { text: '線', ruby: 'せん' },
      { text: 'の上に ぼうしが のった形！「うーん」と おやすみするマークだよ。' },
    ],
  },
  whole: {
    nameSegments: [{ text: '全音符', ruby: 'ぜんおんぷ' }],
    meaningSegments: [{ text: '4' }, { text: '拍', ruby: 'はく' }, { text: 'のばす' }],
    hintSegments: [
      { text: 'ぼうがない ' },
      { text: '白', ruby: 'しろ' },
      { text: 'いまるの' },
      { text: '音符', ruby: 'おんぷ' },
      { text: '！「1・2・3・4」ぜんぶを使って たっぷりのばすよ。' },
    ],
  },
  dotted_half: {
    nameSegments: [{ text: '付点二分音符', ruby: 'ふてんにぶおんぷ' }],
    meaningSegments: [{ text: '3' }, { text: '拍', ruby: 'ぱく' }, { text: 'のばす' }],
    hintSegments: [
      { text: '白', ruby: 'しろ' },
      { text: 'い' },
      { text: '音符', ruby: 'おんぷ' },
      { text: '（2' },
      { text: '拍', ruby: 'はく' },
      { text: '）のよこに「・（' },
      { text: '付点', ruby: 'ふてん' },
      { text: '）」がついているよ！2＋1で 何' },
      { text: '拍', ruby: 'ぱく' },
      { text: 'のばすかな？' },
    ],
  },
  dotted_quarter: {
    nameSegments: [{ text: '付点四分音符', ruby: 'ふてんしぶおんぷ' }],
    meaningSegments: [{ text: '1.5' }, { text: '拍', ruby: 'ぱく' }, { text: 'のばす' }],
    hintSegments: [
      { text: 'くろい' },
      { text: '音符', ruby: 'おんぷ' },
      { text: '（1' },
      { text: '拍', ruby: 'ぱく' },
      { text: '）に「・（' },
      { text: '付点', ruby: 'ふてん' },
      { text: '）」がついているよ！1' },
      { text: '拍', ruby: 'ぱく' },
      { text: 'と あと半分「ター（・タ）」とのばす' },
      { text: '音符', ruby: 'おんぷ' },
      { text: 'だね。' },
    ],
  },
  eighth_rest: {
    nameSegments: [{ text: '八分休符', ruby: 'はちぶきゅうふ' }],
    meaningSegments: [
      { text: '0.5' },
      { text: '拍', ruby: 'ぱく' },
      { text: '（' },
      { text: '半拍', ruby: 'はんぱく' },
      { text: '）やすみ' },
    ],
    hintSegments: [
      { text: 'ちいさな点と ななめ線のおやすみマーク！みじかく「う」と やすんで ウラではいるよ。' },
    ],
  },
  eighth_single: {
    nameSegments: [{ text: '八分音符', ruby: 'はちぶおんぷ' }, { text: '（1つ）' }],
    meaningSegments: [
      { text: '0.5' },
      { text: '拍', ruby: 'ぱく' },
      { text: '（' },
      { text: '半拍', ruby: 'はんぱく' },
      { text: '）たたく' },
    ],
    hintSegments: [
      { text: 'はたが 1本ついた みじかい' },
      { text: '音符', ruby: 'おんぷ' },
      { text: '！「う・タ」や「ター・タ」のうしろで すばやく1回たたくよ。' },
    ],
  },
  sixteenth_quad: {
    nameSegments: [{ text: '十六分音符', ruby: 'じゅうろくぶおんぷ' }, { text: '（4つ）' }],
    meaningSegments: [
      { text: '1' },
      { text: '拍', ruby: 'ぱく' },
      { text: 'に4つ たたく' },
    ],
    hintSegments: [
      { text: 'よこぼうが 2本で たまが4つ！「タ・カ・タ・カ」と すばやく4回たたく' },
      { text: '音符', ruby: 'おんぷ' },
      { text: 'だよ。' },
    ],
  },
};

export const CONFUSABLE_KINDS: Record<NoteKind, NoteKind[]> = {
  quarter: ['quarter_rest', 'half', 'eighth_pair'],
  quarter_rest: ['quarter', 'half_rest', 'eighth_rest'],
  half: ['half_rest', 'quarter', 'whole', 'dotted_half'],
  eighth_pair: ['quarter', 'sixteenth_quad', 'eighth_single'],
  half_rest: ['quarter_rest', 'half', 'whole'],
  whole: ['half', 'dotted_half', 'half_rest'],
  dotted_half: ['half', 'whole', 'dotted_quarter'],
  dotted_quarter: ['quarter', 'dotted_half', 'eighth_single'],
  eighth_rest: ['quarter_rest', 'eighth_single', 'half_rest'],
  eighth_single: ['eighth_pair', 'eighth_rest', 'quarter'],
  sixteenth_quad: ['eighth_pair', 'eighth_single', 'quarter'],
};

const LEVEL_ORDER: Record<Difficulty, number> = {
  slow: 0,
  medium: 1,
  high: 2,
};

function shuffle<T>(items: T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function buildBossQuiz(
  guardian: Guardian,
  statsByKind?: Partial<Record<NoteKind, NoteStatItem>>,
  rng: () => number = Math.random
): BossQuizQuestion[] {
  // 1. プレイヤーパートに登場したユニークな音符・休符を抽出
  const appearedSet = new Set<NoteKind>();
  for (const b of guardian.chart.blocks) {
    if (!b.isTeacher) appearedSet.add(b.kind);
  }
  const appearedKinds = Array.from(appearedSet);
  if (appearedKinds.length === 0) return [];

  // 2. 問題数（ドンドン2問、他3問）と最終問（focus固定）
  const totalQuestions = Math.min(3, appearedKinds.length);
  const focusKind: NoteKind = appearedSet.has(guardian.focus)
    ? guardian.focus
    : appearedKinds[appearedKinds.length - 1];

  const pool = appearedKinds.filter((k) => k !== focusKind);
  const scoredPool = pool
    .map((k) => {
      let score = 0;
      const st = statsByKind?.[k];
      if (st && (st.miss > 0 || st.good > 0)) score += 20;
      const level = CATALOG_BY_KIND[k].level;
      if (level === 'high') score += 10;
      else if (level === 'medium') score += 5;
      score += rng() * 4;
      return { kind: k, score };
    })
    .sort((a, b) => b.score - a.score);

  const frontKinds = shuffle(
    scoredPool.slice(0, Math.max(0, totalQuestions - 1)).map((item) => item.kind),
    rng
  );
  const questionKinds: NoteKind[] = [...frontKinds, focusKind];

  // このボスの最大難易度レベルを算出（既習範囲のダミーを優先するため）
  const maxLevel = appearedKinds.reduce(
    (max, k) => Math.max(max, LEVEL_ORDER[CATALOG_BY_KIND[k].level]),
    0
  );

  // 3. 各問題の3択を生成
  const allKinds = NOTE_CATALOG.map((item) => item.kind);
  return questionKinds.map((targetKind) => {
    const confusable = CONFUSABLE_KINDS[targetKind] ?? [];
    const distractors: NoteKind[] = [];

    const addCandidate = (k: NoteKind) => {
      if (k !== targetKind && !distractors.includes(k) && distractors.length < 2) {
        distractors.push(k);
      }
    };

    // 優先1: 紛らわしいペアのうち、譜面に登場したもの
    const tier1 = shuffle(
      confusable.filter((k) => appearedSet.has(k)),
      rng
    );
    tier1.forEach(addCandidate);

    // 優先2: 紛らわしいペアのうち、現在の難易度レベル以下のもの
    const tier2 = shuffle(
      confusable.filter((k) => LEVEL_ORDER[CATALOG_BY_KIND[k].level] <= maxLevel),
      rng
    );
    tier2.forEach(addCandidate);

    // 優先3: 紛らわしいペアの残り
    shuffle(confusable, rng).forEach(addCandidate);

    // 優先4: 譜面に登場した他候補
    shuffle(appearedKinds, rng).forEach(addCandidate);

    // 優先5: 全11種からのフォールバック
    shuffle(allKinds, rng).forEach(addCandidate);

    const choices: BossQuizChoice[] = shuffle([targetKind, ...distractors], rng).map((kind) => {
      const meta = QUIZ_META_BY_KIND[kind];
      return {
        kind,
        nameSegments: meta.nameSegments,
        meaningSegments: meta.meaningSegments,
      };
    });

    return {
      kind: targetKind,
      choices,
      hintSegments: QUIZ_META_BY_KIND[targetKind].hintSegments,
    };
  });
}
