import { HANDOFF } from '../game/responseTiming';
import { RuntimeTarget, ChartBlock, MeasureBanner, StageChart } from '../types/music';

/**
 * 1小節（4拍）のお手本パターンから、「お手本4拍 → 準備4拍 → 自分4拍」のラウンドを生成するヘルパー。
 * formAfter を渡すと、そのラウンド数のあとにボスの変身タイム（8拍・音符なし）を入れる。
 */
export function buildCallAndResponse(rounds: Omit<ChartBlock, 'isTeacher'>[][], formAfter?: number): {
  blocks: ChartBlock[];
  banners: MeasureBanner[];
  totalBeats: number;
  formBeat?: number;
} {
  const blocks: ChartBlock[] = [];
  const banners: MeasureBanner[] = [];
  let cursor = 0;
  let formBeat: number | undefined;

  rounds.forEach((pattern, index) => {
    if (index === formAfter) {
      formBeat = cursor;
      banners.push({
        startBeat: cursor,
        endBeat: cursor + 8,
        type: 'transform',
        labelKanji: 'ほんきを だしてきた！',
      });
      cursor += 8;
    }
    // お手本小節 (4拍)
    banners.push({
      startBeat: cursor,
      endBeat: cursor + 4,
      type: 'listen',
      labelKanji: 'お手本を きいてね！',
    });
    pattern.forEach((b) => {
      blocks.push({
        ...b,
        startBeat: cursor + b.startBeat,
        isTeacher: true,
      });
    });
    cursor += 4;

    // この小節に採点用の音符・休符は置かない。
    banners.push({ startBeat: cursor, endBeat: cursor + HANDOFF.length, type: 'prepare', labelKanji: 'つぎは きみのばん' });
    cursor += HANDOFF.length;

    // まねっこ小節 (4拍)
    banners.push({
      startBeat: cursor,
      endBeat: cursor + 4,
      type: 'play',
      labelKanji: 'おなじリズムで まねしてね！',
    });
    pattern.forEach((b) => {
      blocks.push({
        ...b,
        startBeat: cursor + b.startBeat,
        isTeacher: false,
      });
    });
    cursor += 4;
  });

  return formBeat === undefined
    ? { blocks, banners, totalBeats: cursor }
    : { blocks, banners, totalBeats: cursor, formBeat };
}

const slowPractice = buildCallAndResponse([
  // 1問目：四分音符と四分休符「タン・タン・タン・うん」
  [
    { kind: 'quarter', startBeat: 0, durationBeats: 1, guideText: 'タン' },
    { kind: 'quarter', startBeat: 1, durationBeats: 1, guideText: 'タン' },
    { kind: 'quarter', startBeat: 2, durationBeats: 1, guideText: 'タン' },
    { kind: 'quarter_rest', startBeat: 3, durationBeats: 1, guideText: 'うん' },
  ],
  // 2問目：休符をはさむ「タン・うん・タン・うん」
  [
    { kind: 'quarter', startBeat: 0, durationBeats: 1, guideText: 'タン' },
    { kind: 'quarter_rest', startBeat: 1, durationBeats: 1, guideText: 'うん' },
    { kind: 'quarter', startBeat: 2, durationBeats: 1, guideText: 'タン' },
    { kind: 'quarter_rest', startBeat: 3, durationBeats: 1, guideText: 'うん' },
  ],
  // 3問目：二分音符の長押し「タン・タン・ターアン」
  [
    { kind: 'quarter', startBeat: 0, durationBeats: 1, guideText: 'タン' },
    { kind: 'quarter', startBeat: 1, durationBeats: 1, guideText: 'タン' },
    { kind: 'half', startBeat: 2, durationBeats: 2, guideText: 'ターアン' },
  ],
  // 4問目：二分音符と休符「ターアン・タン・うん」
  [
    { kind: 'half', startBeat: 0, durationBeats: 2, guideText: 'ターアン' },
    { kind: 'quarter', startBeat: 2, durationBeats: 1, guideText: 'タン' },
    { kind: 'quarter_rest', startBeat: 3, durationBeats: 1, guideText: 'うん' },
  ],
]);

const mediumPractice = buildCallAndResponse([
  // 1問目：八分音符「タン・タタ・タン・うん」
  [
    { kind: 'quarter', startBeat: 0, durationBeats: 1, guideText: 'タン' },
    { kind: 'eighth_pair', startBeat: 1, durationBeats: 1, guideText: 'タタ' },
    { kind: 'quarter', startBeat: 2, durationBeats: 1, guideText: 'タン' },
    { kind: 'quarter_rest', startBeat: 3, durationBeats: 1, guideText: 'うん' },
  ],
  // 2問目：八分音符と二分音符「タタ・タタ・ターアン」
  [
    { kind: 'eighth_pair', startBeat: 0, durationBeats: 1, guideText: 'タタ' },
    { kind: 'eighth_pair', startBeat: 1, durationBeats: 1, guideText: 'タタ' },
    { kind: 'half', startBeat: 2, durationBeats: 2, guideText: 'ターアン' },
  ],
  // 3問目：二分休符（2拍休み）「タン・タタ・うーん」
  [
    { kind: 'quarter', startBeat: 0, durationBeats: 1, guideText: 'タン' },
    { kind: 'eighth_pair', startBeat: 1, durationBeats: 1, guideText: 'タタ' },
    { kind: 'half_rest', startBeat: 2, durationBeats: 2, guideText: 'うーん' },
  ],
  // 4問目：全音符（4拍のばす）「ターアアアン」
  [
    { kind: 'whole', startBeat: 0, durationBeats: 4, guideText: 'ターアアアン' },
  ],
]);

const highPractice = buildCallAndResponse([
  // 1問目：付点二分音符（3拍）「ターアアン・うん」
  [
    { kind: 'dotted_half', startBeat: 0, durationBeats: 3, guideText: 'ターアアン' },
    { kind: 'quarter_rest', startBeat: 3, durationBeats: 1, guideText: 'うん' },
  ],
  // 2問目：付点四分音符＋八分音符「ター・タ・ターアン」
  [
    { kind: 'dotted_quarter', startBeat: 0, durationBeats: 1.5, guideText: 'ター' },
    { kind: 'eighth_single', startBeat: 1.5, durationBeats: 0.5, guideText: 'タ' },
    { kind: 'half', startBeat: 2, durationBeats: 2, guideText: 'ターアン' },
  ],
  // 3問目：八分休符＋八分音符「タン・うタ・タン・うん」
  [
    { kind: 'quarter', startBeat: 0, durationBeats: 1, guideText: 'タン' },
    { kind: 'eighth_rest', startBeat: 1, durationBeats: 0.5, guideText: 'う' },
    { kind: 'eighth_single', startBeat: 1.5, durationBeats: 0.5, guideText: 'タ' },
    { kind: 'quarter', startBeat: 2, durationBeats: 1, guideText: 'タン' },
    { kind: 'quarter_rest', startBeat: 3, durationBeats: 1, guideText: 'うん' },
  ],
  // 4問目：十六分音符「タカタカ・タン・タカタカ・うん」
  [
    { kind: 'sixteenth_quad', startBeat: 0, durationBeats: 1, guideText: 'タカタカ' },
    { kind: 'quarter', startBeat: 1, durationBeats: 1, guideText: 'タン' },
    { kind: 'sixteenth_quad', startBeat: 2, durationBeats: 1, guideText: 'タカタカ' },
    { kind: 'quarter_rest', startBeat: 3, durationBeats: 1, guideText: 'うん' },
  ],
]);

export const PRACTICE_CHARTS: StageChart[] = [
  {
    id: 'practice-slow',
    mode: 'practice',
    songId: 'practice',
    titleSegments: [
      { text: 'お手本', ruby: 'おてほん' },
      { text: '→まねっこ（かんたん）' },
    ],
    subtitleSegments: [
      { text: '1' },
      { text: '拍', ruby: 'ぱく' },
      { text: '・2' },
      { text: '拍', ruby: 'はく' },
      { text: 'と「うん」のきほん' },
    ],
    difficulty: 'slow',
    bpm: 92,
    totalBeats: slowPractice.totalBeats,
    blocks: slowPractice.blocks,
    banners: slowPractice.banners,
    themeColor: '#10b981',
    icon: 'seed',
  },
  {
    id: 'practice-medium',
    mode: 'practice',
    songId: 'practice',
    titleSegments: [
      { text: 'お手本', ruby: 'おてほん' },
      { text: '→まねっこ（ふつう）' },
    ],
    subtitleSegments: [
      { text: 'タタ（' },
      { text: '八分音符', ruby: 'はちぶおんぷ' },
      { text: '）と4' },
      { text: '拍', ruby: 'はく' },
      { text: 'のばし' },
    ],
    difficulty: 'medium',
    bpm: 96,
    totalBeats: mediumPractice.totalBeats,
    blocks: mediumPractice.blocks,
    banners: mediumPractice.banners,
    themeColor: '#f59e0b',
    icon: 'star',
  },
  {
    id: 'practice-high',
    mode: 'practice',
    songId: 'practice',
    titleSegments: [
      { text: 'お手本', ruby: 'おてほん' },
      { text: '→まねっこ（むずかしい）' },
    ],
    subtitleSegments: [
      { text: '付点', ruby: 'ふてん' },
      { text: '・ウラ' },
      { text: '拍', ruby: 'はく' },
      { text: '・タカタカに' },
      { text: '挑戦', ruby: 'ちょうせん' },
    ],
    difficulty: 'high',
    bpm: 96,
    totalBeats: highPractice.totalBeats,
    blocks: highPractice.blocks,
    banners: highPractice.banners,
    themeColor: '#ef4444',
    icon: 'fire',
  },
];

/** 優先するのはミスの多い小節。同数なら○の多い方を選ぶ。 */
export function makeDrill(chart: StageChart, targets: RuntimeTarget[]): StageChart | undefined {
  if (chart.original) return;
  const bars = new Map<number, { misses: number; good: number }>();
  for (const t of targets) {
    if (t.isTeacher || t.grade === 'perfect') continue;
    const start = Math.floor(t.startBeat / 4) * 4;
    const count = bars.get(start) ?? { misses: 0, good: 0 };
    if (t.grade === 'good') count.good++;
    else count.misses++;
    bars.set(start, count);
  }
  const [worst] = [...bars].sort(([,a],[,b]) => b.misses - a.misses || b.good - a.good);
  if (!worst) return;
  const start = worst[0];
  const pattern = chart.blocks.filter(b => !b.isTeacher && b.startBeat >= start && b.startBeat < start + 4)
    .map(b => ({ ...b, startBeat: b.startBeat - start }));
  if (!pattern.length || pattern.some(b => b.startBeat + b.durationBeats > 4)) return;
  const number = 1 + new Set(chart.blocks.filter(b => !b.isTeacher && b.startBeat < start)
    .map(b => Math.floor(b.startBeat / 4))).size;
  return {
    ...chart, original: chart, ear: undefined, stage: undefined, mode: 'practice' as const, melody: undefined,
    id: 'drill-' + chart.id, icon: 'daily',
    titleSegments: chart.banners?.some(b => b.type === 'listen')
      ? [{ text: number + 'もんめのれんしゅう' }]
      : [{ text: String(number) }, { text: '小節目', ruby: 'しょうせつめ' }, { text: 'のれんしゅう' }],
    ...buildCallAndResponse([pattern, pattern, pattern]),
  };
}
