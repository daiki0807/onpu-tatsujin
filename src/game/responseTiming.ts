import type { MeasureBanner, StageChart } from '../types/music';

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
