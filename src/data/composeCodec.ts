import { ChartBlock, InstrumentType, NoteKind, StageChart } from '../types/music';

/** じぶんでリズムづくりで並べるブロック種別（小節内で必ず整数拍に収まる組み合わせ） */
export type ComposeToken =
  | 'Q'    // 四分音符 (1拍)
  | 'E2'   // 八分音符×2 (1拍)
  | 'H'    // 二分音符 (2拍)
  | 'DH'   // 付点二分音符 (3拍)
  | 'W'    // 全音符 (4拍)
  | 'QR'   // 四分休符 (1拍)
  | 'HR'   // 二分休符 (2拍)
  | 'ER_E' // 八分休符＋八分音符 (1拍)
  | 'S4';  // 十六分音符×4 (1拍)

export interface ComposeTokenDef {
  token: ComposeToken;
  label: string;
  guideText: string;
  beats: number;
  previewKind: NoteKind;
  isRest?: boolean;
}

export const COMPOSE_PALETTE: ComposeTokenDef[] = [
  { token: 'Q', label: '四分音符', guideText: 'タン', beats: 1, previewKind: 'quarter' },
  { token: 'E2', label: '八分音符×2', guideText: 'タタ', beats: 1, previewKind: 'eighth_pair' },
  { token: 'H', label: '二分音符', guideText: 'ターアン', beats: 2, previewKind: 'half' },
  { token: 'QR', label: '四分休符', guideText: 'うん', beats: 1, previewKind: 'quarter_rest', isRest: true },
  { token: 'HR', label: '二分休符', guideText: 'うーん', beats: 2, previewKind: 'half_rest', isRest: true },
  { token: 'DH', label: '付点二分音符', guideText: 'ターアアン', beats: 3, previewKind: 'dotted_half' },
  { token: 'W', label: '全音符', guideText: 'ターアアアン', beats: 4, previewKind: 'whole' },
  { token: 'ER_E', label: '八分休符＋八分', guideText: 'うタ', beats: 1, previewKind: 'eighth_rest', isRest: true },
  { token: 'S4', label: '十六分音符×4', guideText: 'タカタカ', beats: 1, previewKind: 'sixteenth_quad' },
];

export const TOKEN_MAP: Record<ComposeToken, ComposeTokenDef> = COMPOSE_PALETTE.reduce(
  (acc, item) => {
    acc[item.token] = item;
    return acc;
  },
  {} as Record<ComposeToken, ComposeTokenDef>
);

export interface ComposedRhythm {
  bpm: number;
  measures: ComposeToken[][]; // 1小節 または 2小節
}

export function sumMeasureBeats(bar: ComposeToken[]): number {
  return bar.reduce((acc, t) => acc + (TOKEN_MAP[t]?.beats ?? 0), 0);
}

/** トークン配列を ChartBlock 配列へ展開する */
export function tokensToBlocks(measures: ComposeToken[][], repeatCount = 1): {
  blocks: ChartBlock[];
  totalBeats: number;
} {
  const blocks: ChartBlock[] = [];
  let cursor = 0;

  for (let rep = 0; rep < repeatCount; rep++) {
    measures.forEach((bar) => {
      let off = 0;
      bar.forEach((tok) => {
        const st = cursor + off;
        switch (tok) {
          case 'Q':
            blocks.push({ kind: 'quarter', startBeat: st, durationBeats: 1, guideText: 'タン' });
            off += 1;
            break;
          case 'E2':
            blocks.push({ kind: 'eighth_pair', startBeat: st, durationBeats: 1, guideText: 'タタ' });
            off += 1;
            break;
          case 'H':
            blocks.push({ kind: 'half', startBeat: st, durationBeats: 2, guideText: 'ターアン' });
            off += 2;
            break;
          case 'DH':
            blocks.push({ kind: 'dotted_half', startBeat: st, durationBeats: 3, guideText: 'ターアアン' });
            off += 3;
            break;
          case 'W':
            blocks.push({ kind: 'whole', startBeat: st, durationBeats: 4, guideText: 'ターアアアン' });
            off += 4;
            break;
          case 'QR':
            blocks.push({ kind: 'quarter_rest', startBeat: st, durationBeats: 1, guideText: 'うん' });
            off += 1;
            break;
          case 'HR':
            blocks.push({ kind: 'half_rest', startBeat: st, durationBeats: 2, guideText: 'うーん' });
            off += 2;
            break;
          case 'ER_E':
            blocks.push({ kind: 'eighth_rest', startBeat: st, durationBeats: 0.5, guideText: 'う' });
            blocks.push({ kind: 'eighth_single', startBeat: st + 0.5, durationBeats: 0.5, guideText: 'タ' });
            off += 1;
            break;
          case 'S4':
            blocks.push({ kind: 'sixteenth_quad', startBeat: st, durationBeats: 1, guideText: 'タカタカ' });
            off += 1;
            break;
        }
      });
      cursor += 4;
    });
  }

  return { blocks, totalBeats: cursor };
}

/** じぶんで作ったリズムを3D和太鼓で遊べる StageChart に変換（2回くり返しで気持ちよく遊べる長さに） */
export function buildCustomStageChart(composed: ComposedRhythm, fromFriend = false): StageChart {
  const repeatCount = composed.measures.length === 1 ? 4 : 2;
  const { blocks, totalBeats } = tokensToBlocks(composed.measures, repeatCount);

  return {
    id: `custom-${encodeRhythmParam(composed)}`,
    mode: 'song',
    songId: 'custom',
    titleSegments: fromFriend
      ? [{ text: 'ともだちからの' }, { text: '挑戦状', ruby: 'ちょうせんじょう' }]
      : [{ text: 'オリジナルリズム' }],
    subtitleSegments: [{ text: 'じぶんで作ったリズムをたたこう！' }],
    difficulty: 'medium',
    bpm: composed.bpm,
    totalBeats,
    blocks,
    themeColor: '#8b5cf6',
    icon: fromFriend ? 'mail' : 'compose',
  };
}

/** URLクエリパラメータ用エンコード（例: "100:Q.E2.H|Q.QR.Q.QR"） */
export function encodeRhythmParam(composed: ComposedRhythm): string {
  const bars = composed.measures.map((m) => m.join('.')).join('|');
  return `${composed.bpm}:${bars}`;
}

/** URLクエリパラメータ `?r=...` を安全にデコード */
export function decodeRhythmParam(raw: string | null): ComposedRhythm | null {
  if (!raw) return null;
  const parts = raw.split(':');
  if (parts.length !== 2) return null;
  const bpm = Number(parts[0]);
  if (!Number.isFinite(bpm) || bpm < 70 || bpm > 150) return null;

  const rawBars = parts[1].split('|').slice(0, 2);
  if (rawBars.length === 0) return null;

  const measures: ComposeToken[][] = [];
  for (const rb of rawBars) {
    const tokens = rb.split('.').filter(Boolean) as ComposeToken[];
    if (tokens.some((t) => !COMPOSE_PALETTE.some((def) => def.token === t))) return null;
    if (sumMeasureBeats(tokens) !== 4) return null;
    measures.push(tokens);
  }
  return { bpm: Math.round(bpm), measures };
}

export interface SharedLink {
  rhythm: ComposedRhythm;
  /** 作った人が選んだ音色（音色が入っていない前のURLでは undefined） */
  instrument?: InstrumentType;
}

/** QRコード・リンク用のURL。リズムはURLの中に全部入るので、サーバーへの保存はいらない */
export function buildShareUrl(base: string, composed: ComposedRhythm, instrument: InstrumentType): string {
  return `${base}?r=${encodeURIComponent(encodeRhythmParam(composed))}&i=${instrument}`;
}

/** 開いたURLの `?r=...&i=...` から、友達のリズムと音色を取り出す */
export function readSharedLink(search: string): SharedLink | null {
  const params = new URLSearchParams(search);
  const rhythm = decodeRhythmParam(params.get('r'));
  if (!rhythm) return null;
  const instrument = (['taiko', 'marimba', 'clap'] as const).find((id) => id === params.get('i'));
  return { rhythm, instrument };
}

/** 楽しいランダム2小節リズムを生成 */
export function generateRandomMeasures(measureCount: 1 | 2): ComposeToken[][] {
  const pool: ComposeToken[] = ['Q', 'Q', 'E2', 'E2', 'H', 'QR', 'HR', 'ER_E', 'S4'];
  const result: ComposeToken[][] = [];
  for (let m = 0; m < measureCount; m++) {
    const bar: ComposeToken[] = [];
    let rem = 4;
    while (rem > 0) {
      const candidates = pool.filter((t) => TOKEN_MAP[t].beats <= rem);
      const picked = candidates[Math.floor(Math.random() * candidates.length)];
      bar.push(picked);
      rem -= TOKEN_MAP[picked].beats;
    }
    result.push(bar);
  }
  return result;
}
