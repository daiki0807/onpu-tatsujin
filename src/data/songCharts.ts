import { ChartBlock, Difficulty, FuriganaSegment, MelodyEvent, StageChart } from '../types/music';

// 音階周波数定数（ハ長調）
const N = {
  G3: 196.0,
  A3: 220.0,
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  G4: 392.0,
  A4: 440.0,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
};

// 1小節ずつ拍のズレなく組み立てるビルダー
type BarToken =
  | 'Q'    // 四分音符 (1)
  | 'QR'   // 四分休符 (1)
  | 'H'    // 二分音符 (2)
  | 'HR'   // 二分休符 (2)
  | 'DH'   // 付点二分音符 (3)
  | 'W'    // 全音符 (4)
  | 'E2'   // 八分音符×2 (1)
  | 'DQ_E' // 付点四分音符(1.5) + 八分音符(0.5) = 2拍
  | 'ER_E' // 八分休符(0.5) + 八分音符(0.5) = 1拍
  | 'S4';  // 十六分音符×4 (1)

function buildBars(bars: BarToken[][]): { blocks: ChartBlock[]; totalBeats: number } {
  const blocks: ChartBlock[] = [];
  let cursor = 0;

  bars.forEach((bar, barIdx) => {
    let barBeats = 0;
    bar.forEach((tok) => {
      const st = cursor + barBeats;
      switch (tok) {
        case 'Q':
          blocks.push({ kind: 'quarter', startBeat: st, durationBeats: 1, guideText: 'タン' });
          barBeats += 1;
          break;
        case 'QR':
          blocks.push({ kind: 'quarter_rest', startBeat: st, durationBeats: 1, guideText: 'うん' });
          barBeats += 1;
          break;
        case 'H':
          blocks.push({ kind: 'half', startBeat: st, durationBeats: 2, guideText: 'ターアン' });
          barBeats += 2;
          break;
        case 'HR':
          blocks.push({ kind: 'half_rest', startBeat: st, durationBeats: 2, guideText: 'うーん' });
          barBeats += 2;
          break;
        case 'DH':
          blocks.push({ kind: 'dotted_half', startBeat: st, durationBeats: 3, guideText: 'ターアアン' });
          barBeats += 3;
          break;
        case 'W':
          blocks.push({ kind: 'whole', startBeat: st, durationBeats: 4, guideText: 'ターアアアン' });
          barBeats += 4;
          break;
        case 'E2':
          blocks.push({ kind: 'eighth_pair', startBeat: st, durationBeats: 1, guideText: 'タタ' });
          barBeats += 1;
          break;
        case 'DQ_E':
          blocks.push({ kind: 'dotted_quarter', startBeat: st, durationBeats: 1.5, guideText: 'ター' });
          blocks.push({ kind: 'eighth_single', startBeat: st + 1.5, durationBeats: 0.5, guideText: 'タ' });
          barBeats += 2;
          break;
        case 'ER_E':
          blocks.push({ kind: 'eighth_rest', startBeat: st, durationBeats: 0.5, guideText: 'う' });
          blocks.push({ kind: 'eighth_single', startBeat: st + 0.5, durationBeats: 0.5, guideText: 'タ' });
          barBeats += 1;
          break;
        case 'S4':
          blocks.push({ kind: 'sixteenth_quad', startBeat: st, durationBeats: 1, guideText: 'タカタカ' });
          barBeats += 1;
          break;
      }
    });
    if (Math.abs(barBeats - 4) > 0.001) {
      console.warn(`Bar ${barIdx} has ${barBeats} beats instead of 4`);
    }
    cursor += 4;
  });

  return { blocks, totalBeats: cursor };
}

// ---------- 1. きらきらぼし（12小節 = 48拍） ----------
const kirakiraMelody: MelodyEvent[] = (() => {
  // ドドソソ｜ララソー｜ファファミミ｜レレドー
  // ソソファファ｜ミミレー｜ソソファファ｜ミミレー
  // ドドソソ｜ララソー｜ファファミミ｜レレドー
  const phrases: [number, number][][] = [
    [[N.C4, 1], [N.C4, 1], [N.G4, 1], [N.G4, 1]],
    [[N.A4, 1], [N.A4, 1], [N.G4, 2]],
    [[N.F4, 1], [N.F4, 1], [N.E4, 1], [N.E4, 1]],
    [[N.D4, 1], [N.D4, 1], [N.C4, 2]],
    [[N.G4, 1], [N.G4, 1], [N.F4, 1], [N.F4, 1]],
    [[N.E4, 1], [N.E4, 1], [N.D4, 2]],
    [[N.G4, 1], [N.G4, 1], [N.F4, 1], [N.F4, 1]],
    [[N.E4, 1], [N.E4, 1], [N.D4, 2]],
    [[N.C4, 1], [N.C4, 1], [N.G4, 1], [N.G4, 1]],
    [[N.A4, 1], [N.A4, 1], [N.G4, 2]],
    [[N.F4, 1], [N.F4, 1], [N.E4, 1], [N.E4, 1]],
    [[N.D4, 1], [N.D4, 1], [N.C4, 2]],
  ];
  const evs: MelodyEvent[] = [];
  let b = 0;
  phrases.forEach((bar) => {
    let off = 0;
    bar.forEach(([freq, dur]) => {
      evs.push({ startBeat: b + off, durationBeats: dur, freqHz: freq });
      off += dur;
    });
    b += 4;
  });
  return evs;
})();

const kirakiraSlow = buildBars([
  ['Q', 'Q', 'Q', 'Q'],
  ['Q', 'Q', 'H'],
  ['Q', 'Q', 'Q', 'Q'],
  ['Q', 'Q', 'Q', 'QR'],
  ['Q', 'QR', 'Q', 'QR'],
  ['Q', 'Q', 'H'],
  ['Q', 'QR', 'Q', 'QR'],
  ['Q', 'Q', 'Q', 'QR'],
  ['Q', 'Q', 'Q', 'Q'],
  ['Q', 'Q', 'H'],
  ['Q', 'Q', 'Q', 'Q'],
  ['H', 'H'],
]);

const kirakiraMedium = buildBars([
  ['Q', 'Q', 'E2', 'Q'],
  ['Q', 'Q', 'H'],
  ['E2', 'Q', 'E2', 'Q'],
  ['Q', 'Q', 'HR'],
  ['Q', 'E2', 'Q', 'E2'],
  ['Q', 'Q', 'H'],
  ['E2', 'QR', 'E2', 'QR'],
  ['Q', 'Q', 'H'],
  ['Q', 'Q', 'E2', 'Q'],
  ['E2', 'E2', 'H'],
  ['Q', 'E2', 'Q', 'E2'],
  ['W'],
]);

const kirakiraHigh = buildBars([
  ['Q', 'E2', 'Q', 'E2'],
  ['DQ_E', 'H'],
  ['E2', 'ER_E', 'E2', 'Q'],
  ['S4', 'Q', 'H'],
  ['DQ_E', 'Q', 'QR'],
  ['E2', 'E2', 'H'],
  ['ER_E', 'ER_E', 'Q', 'E2'],
  ['DQ_E', 'Q', 'QR'],
  ['S4', 'Q', 'S4', 'Q'],
  ['E2', 'E2', 'H'],
  ['DQ_E', 'DQ_E'],
  ['DH', 'QR'],
]);

// ---------- 2. メリーさんのひつじ（8小節 = 32拍） ----------
const maryMelody: MelodyEvent[] = (() => {
  // ミーレド｜レミミミー｜レレレー｜ミソソー
  // ミーレド｜レミミミミ｜レレミレ｜ドーーー
  const bars: [number, number][][] = [
    [[N.E4, 1.5], [N.D4, 0.5], [N.C4, 1], [N.D4, 1]],
    [[N.E4, 1], [N.E4, 1], [N.E4, 2]],
    [[N.D4, 1], [N.D4, 1], [N.D4, 2]],
    [[N.E4, 1], [N.G4, 1], [N.G4, 2]],
    [[N.E4, 1.5], [N.D4, 0.5], [N.C4, 1], [N.D4, 1]],
    [[N.E4, 1], [N.E4, 1], [N.E4, 1], [N.E4, 1]],
    [[N.D4, 1], [N.D4, 1], [N.E4, 1], [N.D4, 1]],
    [[N.C4, 4]],
  ];
  const evs: MelodyEvent[] = [];
  let b = 0;
  bars.forEach((bar) => {
    let off = 0;
    bar.forEach(([freq, dur]) => {
      evs.push({ startBeat: b + off, durationBeats: dur, freqHz: freq });
      off += dur;
    });
    b += 4;
  });
  return evs;
})();

const marySlow = buildBars([
  ['H', 'Q', 'Q'],
  ['Q', 'Q', 'H'],
  ['Q', 'Q', 'Q', 'QR'],
  ['Q', 'Q', 'H'],
  ['H', 'Q', 'Q'],
  ['Q', 'Q', 'Q', 'Q'],
  ['Q', 'QR', 'Q', 'Q'],
  ['H', 'Q', 'QR'],
]);

const maryMedium = buildBars([
  ['H', 'E2', 'Q'],
  ['Q', 'Q', 'H'],
  ['Q', 'Q', 'HR'],
  ['Q', 'E2', 'H'],
  ['H', 'E2', 'Q'],
  ['E2', 'Q', 'E2', 'Q'],
  ['Q', 'Q', 'E2', 'Q'],
  ['W'],
]);

const maryHigh = buildBars([
  ['DQ_E', 'Q', 'Q'],
  ['Q', 'E2', 'H'],
  ['Q', 'E2', 'Q', 'QR'],
  ['Q', 'S4', 'H'],
  ['DQ_E', 'Q', 'Q'],
  ['E2', 'ER_E', 'E2', 'Q'],
  ['DQ_E', 'E2', 'Q'],
  ['DH', 'QR'],
]);

// ---------- 3. せいじゃのこうしん（12小節 = 48拍） ----------
const saintsMelody: MelodyEvent[] = (() => {
  // (うん)ドミファ｜ソーソー｜(うん)ドミファ｜ソーソー
  // (うん)ドミファ｜ソミード｜ミーレー｜レーーー
  // (うん)ミミレ｜ドードミ｜ソソファ｜ファーミファ｜ソミード｜レードー
  const bars: [number, number][][] = [
    [[0, 1], [N.C4, 1], [N.E4, 1], [N.F4, 1]],
    [[N.G4, 4]],
    [[0, 1], [N.C4, 1], [N.E4, 1], [N.F4, 1]],
    [[N.G4, 4]],
    [[0, 1], [N.C4, 1], [N.E4, 1], [N.F4, 1]],
    [[N.G4, 2], [N.E4, 2]],
    [[N.C4, 2], [N.E4, 2]],
    [[N.D4, 3], [0, 1]],
    [[0, 1], [N.E4, 1], [N.E4, 1], [N.D4, 1]],
    [[N.C4, 2], [N.E4, 2]],
    [[N.G4, 2], [N.F4, 2]],
    [[N.E4, 1], [N.D4, 1], [N.C4, 2]],
  ];
  const evs: MelodyEvent[] = [];
  let b = 0;
  bars.forEach((bar) => {
    let off = 0;
    bar.forEach(([freq, dur]) => {
      if (freq > 0) {
        evs.push({ startBeat: b + off, durationBeats: dur, freqHz: freq });
      }
      off += dur;
    });
    b += 4;
  });
  return evs;
})();

const saintsSlow = buildBars([
  ['QR', 'Q', 'Q', 'Q'],
  ['H', 'Q', 'QR'],
  ['QR', 'Q', 'Q', 'Q'],
  ['H', 'Q', 'QR'],
  ['QR', 'Q', 'Q', 'Q'],
  ['H', 'H'],
  ['H', 'H'],
  ['H', 'Q', 'QR'],
  ['QR', 'Q', 'Q', 'Q'],
  ['H', 'H'],
  ['Q', 'QR', 'Q', 'QR'],
  ['Q', 'Q', 'H'],
]);

const saintsMedium = buildBars([
  ['QR', 'Q', 'Q', 'Q'],
  ['W'],
  ['QR', 'Q', 'Q', 'Q'],
  ['H', 'HR'],
  ['QR', 'Q', 'E2', 'Q'],
  ['H', 'H'],
  ['H', 'E2', 'Q'],
  ['H', 'HR'],
  ['QR', 'E2', 'Q', 'Q'],
  ['H', 'H'],
  ['E2', 'Q', 'E2', 'Q'],
  ['Q', 'Q', 'H'],
]);

const saintsHigh = buildBars([
  ['QR', 'Q', 'Q', 'Q'],
  ['DH', 'S4'],
  ['QR', 'Q', 'E2', 'Q'],
  ['DH', 'QR'],
  ['QR', 'Q', 'Q', 'E2'],
  ['H', 'DQ_E'],
  ['H', 'ER_E', 'ER_E'],
  ['DH', 'QR'],
  ['QR', 'E2', 'Q', 'Q'],
  ['DQ_E', 'H'],
  ['S4', 'Q', 'DQ_E'],
  ['E2', 'Q', 'H'],
]);

// ---------- 4. おまつり太鼓ビート（オリジナル和風ビート 12小節 = 48拍） ----------
const matsuriMelody: MelodyEvent[] = (() => {
  // ヨナ抜き和風五音階のお囃子ベース＆笛フレーズ (ラ・ド・レ・ミ・ソ)
  const pattern: [number, number][][] = [
    [[N.A4, 1], [N.A4, 1], [N.C5, 1], [N.D5, 1]],
    [[N.E5, 2], [N.D5, 1], [N.C5, 1]],
    [[N.A4, 1], [0, 1], [N.G4, 1], [0, 1]],
    [[N.A4, 2], [N.E4, 2]],
    [[N.C5, 1], [N.D5, 1], [N.E5, 1], [N.C5, 1]],
    [[N.D5, 2], [0, 2]],
    [[N.A4, 1], [N.C5, 1], [N.D5, 1], [N.E5, 1]],
    [[N.A4, 3], [0, 1]],
    [[N.E4, 1], [N.G4, 1], [N.A4, 1], [N.C5, 1]],
    [[N.D5, 1], [N.C5, 1], [N.A4, 2]],
    [[N.G4, 1], [N.A4, 1], [N.C5, 1], [N.D5, 1]],
    [[N.A4, 4]],
  ];
  const evs: MelodyEvent[] = [];
  let b = 0;
  pattern.forEach((bar) => {
    let off = 0;
    bar.forEach(([freq, dur]) => {
      if (freq > 0) {
        evs.push({ startBeat: b + off, durationBeats: dur, freqHz: freq, volume: 0.13 });
      }
      off += dur;
    });
    b += 4;
  });
  return evs;
})();

const matsuriSlow = buildBars([
  ['Q', 'Q', 'H'],
  ['Q', 'Q', 'H'],
  ['Q', 'QR', 'Q', 'QR'],
  ['H', 'Q', 'QR'],
  ['Q', 'Q', 'Q', 'Q'],
  ['H', 'Q', 'QR'],
  ['Q', 'QR', 'Q', 'Q'],
  ['H', 'H'],
  ['Q', 'Q', 'Q', 'QR'],
  ['Q', 'Q', 'H'],
  ['Q', 'Q', 'Q', 'Q'],
  ['H', 'Q', 'QR'],
]);

const matsuriMedium = buildBars([
  ['Q', 'E2', 'H'],
  ['Q', 'E2', 'Q', 'QR'],
  ['Q', 'QR', 'E2', 'QR'],
  ['H', 'E2', 'Q'],
  ['E2', 'Q', 'E2', 'Q'],
  ['H', 'HR'],
  ['Q', 'E2', 'Q', 'E2'],
  ['W'],
  ['E2', 'E2', 'Q', 'QR'],
  ['Q', 'E2', 'H'],
  ['E2', 'Q', 'E2', 'E2'],
  ['W'],
]);

const matsuriHigh = buildBars([
  ['Q', 'S4', 'H'],
  ['ER_E', 'ER_E', 'Q', 'QR'],
  ['S4', 'QR', 'S4', 'QR'],
  ['DQ_E', 'E2', 'Q'],
  ['E2', 'S4', 'E2', 'Q'],
  ['DH', 'QR'],
  ['ER_E', 'Q', 'ER_E', 'S4'],
  ['W'],
  ['DQ_E', 'DQ_E'],
  ['S4', 'E2', 'H'],
  ['S4', 'E2', 'S4', 'Q'],
  ['DH', 'QR'],
]);

export interface SongMeta {
  songId: string;
  titleSegments: FuriganaSegment[];
  subtitleSegments: FuriganaSegment[];
  icon: import('../components/GameIcon').IconName;
  themeColor: string;
  bpmByDiff: Record<Difficulty, number>;
}

export const SONG_LIST: SongMeta[] = [
  {
    songId: 'kirakira',
    titleSegments: [{ text: 'きらきらぼし' }],
    subtitleSegments: [
      { text: '1' },
      { text: '拍', ruby: 'ぱく' },
      { text: 'と2' },
      { text: '拍', ruby: 'はく' },
      { text: 'のきほんがわかる' },
      { text: '定番曲', ruby: 'ていばんきょく' },
      { text: '！' },
    ],
    icon: 'star',
    themeColor: '#f59e0b',
    bpmByDiff: { slow: 94, medium: 100, high: 102 },
  },
  {
    songId: 'mary',
    titleSegments: [{ text: 'メリーさんのひつじ' }],
    subtitleSegments: [
      { text: 'のばす' },
      { text: '音', ruby: 'おと' },
      { text: 'や「ター・タ」のリズムを' },
      { text: '楽', ruby: 'たの' },
      { text: 'しもう' },
    ],
    icon: 'sheep',
    themeColor: '#ec4899',
    bpmByDiff: { slow: 96, medium: 102, high: 104 },
  },
  {
    songId: 'saints',
    titleSegments: [
      { text: '聖者', ruby: 'せいじゃ' },
      { text: 'の' },
      { text: '行進', ruby: 'こうしん' },
    ],
    subtitleSegments: [
      { text: '「うん！」の' },
      { text: '休符', ruby: 'きゅうふ' },
      { text: 'のあとに入るのが気持ちいい！' },
    ],
    icon: 'trumpet',
    themeColor: '#3b82f6',
    bpmByDiff: { slow: 102, medium: 108, high: 112 },
  },
  {
    songId: 'matsuri',
    titleSegments: [
      { text: 'おまつり' },
      { text: '太鼓', ruby: 'たいこ' },
      { text: 'ビート' },
    ],
    subtitleSegments: [
      { text: '和太鼓', ruby: 'わだいこ' },
      { text: 'のリズムでノリノリにたたこう！' },
    ],
    icon: 'lantern',
    themeColor: '#ef4444',
    bpmByDiff: { slow: 98, medium: 106, high: 110 },
  },
];

function makeSongChart(
  meta: SongMeta,
  difficulty: Difficulty,
  built: { blocks: ChartBlock[]; totalBeats: number },
  melody: MelodyEvent[]
): StageChart {
  return {
    id: `${meta.songId}-${difficulty}`,
    mode: 'song',
    songId: meta.songId,
    titleSegments: meta.titleSegments,
    subtitleSegments: meta.subtitleSegments,
    difficulty,
    bpm: meta.bpmByDiff[difficulty],
    totalBeats: built.totalBeats,
    blocks: built.blocks,
    melody,
    themeColor: meta.themeColor,
    icon: meta.icon,
  };
}

export const SONG_CHARTS: StageChart[] = [
  makeSongChart(SONG_LIST[0], 'slow', kirakiraSlow, kirakiraMelody),
  makeSongChart(SONG_LIST[0], 'medium', kirakiraMedium, kirakiraMelody),
  makeSongChart(SONG_LIST[0], 'high', kirakiraHigh, kirakiraMelody),

  makeSongChart(SONG_LIST[1], 'slow', marySlow, maryMelody),
  makeSongChart(SONG_LIST[1], 'medium', maryMedium, maryMelody),
  makeSongChart(SONG_LIST[1], 'high', maryHigh, maryMelody),

  makeSongChart(SONG_LIST[2], 'slow', saintsSlow, saintsMelody),
  makeSongChart(SONG_LIST[2], 'medium', saintsMedium, saintsMelody),
  makeSongChart(SONG_LIST[2], 'high', saintsHigh, saintsMelody),

  makeSongChart(SONG_LIST[3], 'slow', matsuriSlow, matsuriMelody),
  makeSongChart(SONG_LIST[3], 'medium', matsuriMedium, matsuriMelody),
  makeSongChart(SONG_LIST[3], 'high', matsuriHigh, matsuriMelody),
];
