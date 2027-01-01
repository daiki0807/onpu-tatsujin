import {guardians,guardianOf,canBattle} from './guardians';
import { HOLD_PERFECT_RATIO } from './responseTiming';
import { buildCallAndResponse, PRACTICE_CHARTS } from '../data/practiceCharts';
import type { GameResultData, StageChart } from '../types/music';

export const stops = [
  ['shrine','はじまりの神社','タンと うん',0,1],
  ['lantern','ちょうちん通り','２はく のばす',2,3],
  ['bamboo','竹やぶの道','タタを そろえる',4,5],
  ['wave','海べのおまつり','２はく まつ・４はく のばす',6,7],
  ['castle','おしろの大ぶたい','３はく・１はく半',8,9],
  ['dragon','でんせつの太鼓','半ぱく・タカタカ',10,11],
] as const;

const patterns = PRACTICE_CHARTS.flatMap(c => c.banners!.filter(turn => turn.type==='listen').map(turn =>
  c.blocks.filter(b => b.isTeacher && b.startBeat >= turn.startBeat && b.startBeat < turn.endBeat)
    .map(b => ({ ...b, startBeat:b.startBeat-turn.startBeat }))));

export function adventureChart(i:number): StageChart {
  const [icon,name,,a,b] = stops[i];
  return { ...PRACTICE_CHARTS[Math.floor(i/2)], icon, stage:i, id:'map-'+i,
    titleSegments:[{text:name}], ...buildCallAndResponse([patterns[a],patterns[b]]) };
}

export function listenChart(level:number, answer?:string[]):StageChart {
  const blocks = answer?.map((token,startBeat) => ({
    startBeat, durationBeats:1,
    kind: token==='タン' ? 'quarter' as const : token==='タタ' ? 'eighth_pair' as const : 'quarter_rest' as const,
    guideText: token,
  }));
  const n = Math.floor(Math.random()*6);
  return { ...PRACTICE_CHARTS[0], ear:level, icon:'ear', id:'ear-'+level,
    titleSegments:[{text:'みみチャレンジ '+level}],
    ...buildCallAndResponse(blocks ? [blocks] : [patterns[n],patterns[(n+1)%6]]) };
}

export const coats = ['1b689f','148367','bd4062','6738a0','ea7623'];
export const bands = ['ed3b42','03878b','7844b4','faac22','334156'];
export const taikoColors = [
  { id: 'keyaki', label: 'けやき', swatch: '#c9511f' },
  { id: 'urushi', label: 'うるし赤', swatch: '#b91c1c' },
  { id: 'ai', label: 'あい染め', swatch: '#1d4ed8' },
  { id: 'kuro', label: 'くろ漆', swatch: '#1f1a2e' },
  { id: 'gold', label: 'おうごん', swatch: '#eab308' },
] as const;
export const taikoShapes = [
  { id: 'miya', label: 'みや太鼓' },
  { id: 'odaiko', label: 'おお太鼓' },
  { id: 'shime', label: 'しめ太鼓' },
  { id: 'tsuzumi', label: 'つづみ' },
] as const;
export const levelOf = (xp:number) => Math.min(5,1+Math.floor(xp/30));
export const dayKey = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
const goals = [
  ['タン！ たたけた', 8], ['うん！ まてた', 4], ['ながく のばせた', 2],
  ['さいごまで あそんだ', 2], ['みみチャレンジで あそぶ',1],
] as const;
export function missions(day:string) {
  const n = Math.floor(Date.parse(day)/86400000);
  return [0,1,2].map(j => {
    const index=(n+j*2)%goals.length;
    const [label,total]=goals[index];
    return {index,label,total};
  });
}
export const emptyDay = () => ({ day:dayKey(), counts:[0,0,0,0,0] });
export const fresh = () => ({ ...emptyDay(), xp:0, bossWins:0, cleared:0, coat:0, band:0, name:'もち' });
export const ornaments = [
  {label:'なし',part:'',level:1}, {label:'さくら',part:'sakura',level:2},
  {label:'きつね',part:'fox',level:3}, {label:'金のおうぎ',part:'fan',level:5}
] as const;
export type Progress = ReturnType<typeof fresh> & {
  ornament?:number;
  kaguraouCleared?:boolean;
  crown?:boolean;
  legendaryCoat?:boolean;
  taikoColor?:number;
  taikoShape?:number;
};

// 勝利数は順番に初勝利を重ねた数。既にクリア済みのセーブもそのまま対象。
const tsukikage=guardians.find(g=>g.model==='tsukikage')!;
const secret=guardians.find(g=>g.secretBoss)!;
function validBossWins(p:Pick<Progress,'bossWins'|'kaguraouCleared'>) {
  return Number.isInteger(p.bossWins) && p.bossWins>=0 && p.bossWins<=guardians.length
    && (p.bossWins<=secret.index || p.kaguraouCleared===true);
}
export function hasMoonRewards(p:Pick<Progress,'bossWins'|'kaguraouCleared'>) {
  return validBossWins(p) && p.bossWins>tsukikage.index;
}
export const storeKey='onpu_adventure_v1';
export function loadProgress():Progress {
  try {
    const p=JSON.parse(localStorage.getItem(storeKey) || 'null');
    if (p && typeof p.name==='string' && [p.xp,p.cleared,p.coat,p.band].every(x=>Number.isSafeInteger(x)&&x>=0)
      && p.cleared<=stops.length && Math.max(p.coat,p.band)<levelOf(p.xp) && Array.isArray(p.counts)
      && p.counts.length===5 && p.counts.every((n:number)=>Number.isSafeInteger(n)&&n>=0)) {
      if (!Number.isInteger(p.ornament) || !ornaments[p.ornament] || ornaments[p.ornament].level>levelOf(p.xp)) delete p.ornament;
      if (!Number.isInteger(p.taikoColor) || !taikoColors[p.taikoColor]) delete p.taikoColor;
      if (!Number.isInteger(p.taikoShape) || !taikoShapes[p.taikoShape]) delete p.taikoShape;
      if(p.bossWins!==secret.index+1 || p.kaguraouCleared!==true) delete p.kaguraouCleared;
      if(!hasMoonRewards(p) || p.crown!==true) delete p.crown;
      if(!hasMoonRewards(p) || p.legendaryCoat!==true) delete p.legendaryCoat;
      return {...fresh(), ...p, bossWins:validBossWins(p)?p.bossWins:0, ...(p.day===dayKey()?{}:emptyDay())};
    }
  } catch { /* browser storage may be disabled */ }
  return fresh();
}

export function award(p:Progress,r:GameResultData) {
  const day=dayKey();
  const previous = day===p.day ? p.counts : emptyDay().counts;
  const added=[r.taps,r.rests,r.holds.filter(h=>h.actual>=h.goal*HOLD_PERFECT_RATIO).length,1,Number(!!r.chart.ear && !r.chart.original)];
  const counts=previous.map((n,i)=>n+added[i]);
  const completed=missions(day).filter(m=>previous[m.index]<m.total && counts[m.index]>=m.total);
  const xp=10+completed.length*10;
  const cleared = !r.chart.original && r.chart.stage===p.cleared && r.score>=r.maxScore*.65;
  const g=guardianOf(r.chart);
  const bossCleared=!!(g && r.fight?.won && g.index===p.bossWins && canBattle(g.index,p));
  return {next:{...p,day,counts,bossWins:p.bossWins+Number(bossCleared),
    ...(bossCleared && g?.secretBoss ? {kaguraouCleared:true} : {}),xp:p.xp+xp,cleared:p.cleared+Number(cleared)},
    reward:{xp,bossCleared,completed:completed.map(m=>m.label),cleared,up:levelOf(p.xp+xp)>levelOf(p.xp)}};
}
