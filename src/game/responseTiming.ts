import type { MeasureBanner, StageChart } from '../types/music';

// 長押しは、この割合まで のばせば ○／◎。判定・ボス戦・ミッション・結果の説明で共通。
export const HOLD_GOOD_RATIO = .7;
export const HOLD_PERFECT_RATIO = .85;

export const HANDOFF = ['1', '2', '3', 'はい！'] as const;
export function turnAt(chart: Pick<StageChart, 'banners'>, beat: number) {
  return chart.banners?.find(turn => beat >= turn.startBeat && beat < turn.endBeat);
}
export function handoffStep(turn: MeasureBanner | undefined, beat: number): number | undefined {
  if (turn?.type !== 'prepare') return;
  const offset = Math.floor(beat - turn.startBeat);
  return offset >= 0 && offset < HANDOFF.length ? offset : undefined;
}
export function roundAt(chart: Pick<StageChart, 'banners'>, beat: number) {
  return Math.max(1, chart.banners?.filter(turn => turn.type === 'listen' && turn.startBeat <= beat).length ?? 0);
}
