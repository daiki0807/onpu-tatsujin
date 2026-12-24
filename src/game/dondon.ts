import { buildCallAndResponse, PRACTICE_CHARTS } from '../data/practiceCharts';
import type { StageChart } from '../types/music';

export const dondonChart: StageChart = {
  ...PRACTICE_CHARTS[0], id: 'boss-dondon', icon: 'shrine',
  titleSegments: [{ text: 'はじまりの' }, { text: '神社', ruby: 'じんじゃ' }],
  ...buildCallAndResponse(['1111','1110','0101','1001'].map(bar =>
    [...bar].map((n,startBeat) => ({
      startBeat, durationBeats:1, kind:n==='1'?'quarter':'quarter_rest',
      guideText:n==='1'?'タン':'うん'
    }))), 2)
};

export const beanBeats = new Set(dondonChart.blocks
  .filter(b=>!b.isTeacher && b.kind==='quarter_rest').map(b=>b.startBeat));

// Reserve the last point for the finishing blow. Neither idle guards nor
// drumming through all rests can win. A good hit counts just like a perfect.
export function battle(taps:number, guards:number, ended:boolean) {
  const energy = Math.min(11, taps+guards);
  const ready = energy===11 && guards>0 && taps>0;
  const won = ended && ready;
  return {energy, ready, won, hp:won ? 0 : 12-energy};
}
