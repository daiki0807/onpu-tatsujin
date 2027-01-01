import { buildCallAndResponse, PRACTICE_CHARTS } from '../data/practiceCharts';
import { CATALOG_BY_KIND } from '../data/noteCatalog';
import type { NoteKind, RuntimeTarget, StageChart } from '../types/music';
import { HOLD_GOOD_RATIO, roundAt } from './responseTiming';
import { dondonChart } from './dondon';

const rhythm: Record<string,NoteKind> = {
  Q:'quarter', R:'quarter_rest', H:'half', E:'eighth_pair', P:'half_rest',
  W:'whole', D:'dotted_half', L:'dotted_quarter', e:'eighth_single',
  r:'eighth_rest', S:'sixteenth_quad',
};

function chart(id:string, title:string, icon:StageChart['icon'], bpm:number, bars:string[], formAfter=2):StageChart {
  const rounds=bars.map(bar=>{
    let startBeat=0;
    const blocks=[...bar].map(token=>{
      const kind=rhythm[token];
      const {durationBeats,guideText}=CATALOG_BY_KIND[kind];
      const block={kind,startBeat,durationBeats,guideText};
      startBeat+=durationBeats;
      return block;
    });
    if(startBeat!==4) throw Error('Invalid rhythm: '+bar);
    return blocks;
  });
  return {...PRACTICE_CHARTS[0], id:'boss-'+id, icon, bpm,
    titleSegments:[{text:title}], ...buildCallAndResponse(rounds,formAfter)};
}

const kaguraouChart:StageChart = {...chart('kaguraou','獅子神の大舞台','kaguraou',116,[
      'ESreS','LeSE','SHS','SerSE','ESSR',
      'SreSS','SLeS','reSSS','ESSE','SSSS',
    ],5), difficulty:'high' as const, themeColor:'#cf9639',
      titleSegments:[{text:'獅子神',ruby:'ししがみ'},{text:'の'},{text:'大舞台',ruby:'おおぶたい'}],
      subtitleSegments:[{text:'神級',ruby:'しんきゅう'},{text:'　れんだ・ながおし・うらはく'}]};

const definitions = [
  {name:'ドンドン',hearts:3,skill:'「うん」で バリア',attack:'まめまき',finish:'おまつり花火',
    chart:dondonChart, focus:'quarter_rest'},
  {name:'ノビール',hearts:3,skill:'２はく 長おし',attack:'のびのび火の玉',finish:'ひかり玉',
    chart:chart('nobiru','ちょうちん通り','lantern',88,['QQH','HQR','QHQ','RHQ']),focus:'half'},
  {name:'タタ丸',hearts:3,skill:'「タタ」を ２つそろえる',attack:'ぶんしんの術',finish:'つむじかぜ',
    chart:chart('tatamaru','竹やぶの道','bamboo',92,['QEQR','EQER','EEEE','REEQ']),focus:'eighth_pair'},
  {name:'タコキング',hearts:3,skill:'２はく まって 波をふせぐ',attack:'おおなみ',finish:'大波がえし',
    chart:chart('takoking','海べのおまつり','wave',90,['QEP','W','QPQ','EEP']),focus:'half_rest'},
  {name:'ゴロウ',hearts:3,skill:'１はく半 のばして「タ」',attack:'かみなり太鼓',finish:'いなずま返し',
    chart:chart('goro','おしろの大ぶたい','castle',84,['DR','LeH','QLeQ','LeEQ']),focus:'dotted_quarter'},
  {name:'リュウガ',hearts:3,skill:'「タカタカ」を ４つそろえる',attack:'青いほのお',finish:'でんせつの大合奏',
    chart:chart('ryuga','でんせつの太鼓','dragon',80,['QEQR','HQR','QreQR','SQSR','SESQ','SSQR'],4),focus:'sixteenth_quad'},
  {name:'ツキカゲ',hearts:3,skill:'「タカタカ」を ４つそろえる',attack:'九尾の月あらし',finish:'満月の大花火',
    chart:chart('tsukikage','月夜の大決戦','tsukikage',104,['ESQR','HreS','LeSE','SPE','SreSE','ESLe','SSER','SSSS'],4),focus:'sixteenth_quad'},
  {name:'カグラオウ',hearts:3,skill:'「タカタカ」を ４つそろえる',attack:'獅子のあらし',finish:'天地鳴動',
    chart:kaguraouChart,
    focus:'sixteenth_quad'},
] as const;

export const guardians=definitions.map((item,index)=>{
  const total=item.chart.blocks.reduce((n,b)=>n+(b.isTeacher?0:b.kind==='sixteenth_quad'?4:b.kind==='eighth_pair'?2:1),0);
  const finalBoss=item.chart.id==='boss-tsukikage';
  const secretBoss=item.chart.id==='boss-kaguraou';
  return {...item,index,total,finalBoss,secretBoss,goal:Math.ceil(total*(secretBoss ? .98 : finalBoss ? .95 : .65)), model:item.chart.id.slice(5), formBeat:item.chart.formBeat!};
});
export type Guardian=typeof guardians[number];
export function guardianOf(chart:StageChart) {
  if(!chart.original) return guardians.find(g=>g.chart.id===chart.id);
}

// A multi-hit technique must be completed in one group. A short hold can
// must also meet the shared duration threshold for a successful grade.
export function judgeFight(g:Guardian,targets:RuntimeTarget[],ended:boolean) {
  const ok=(t:RuntimeTarget)=>t.status==='judged' && t.grade && t.grade!=='miss'
    && (t.action!=='hold' || (t.heldBeats??0)+1e-8>=t.durationBeats*HOLD_GOOD_RATIO);
  let guards=0,taps=0,skills=0;
  // ボスの攻撃が当たったブロック：自分の番で判定済みの失敗。1ブロック1ダメージ。
  const hurt=new Set<string>();
  for(let i=0;i<targets.length;i++){
    const t=targets[i];
    if(!t.isTeacher && t.status==='judged' && !ok(t)) hurt.add(t.visualId);
    if(t.isTeacher || !ok(t)) continue;
    if(t.action==='rest') guards++; else taps++;
    if(t.kind!==g.focus) continue;
    if(t.kind==='eighth_pair'||t.kind==='sixteenth_quad'){
      const count=t.kind==='eighth_pair'?2:4;
      if(t.subIndex!==count-1 || !targets.slice(i-count+1,i+1).every(ok)) continue;
    }
    if(t.kind==='dotted_quarter' && !ok(targets[i+1])) continue;
    skills++;
  }
  const hits=guards+taps;
  const energy=Math.min(g.goal-Number(!skills),hits);
  const damage=hurt.size;
  const ko=damage>=g.hearts;
  const won=ended && !ko && hits>=g.goal && skills>0 && taps>0;
  return {won,taps,guards,skills,hits,energy,hp:won?0:g.goal+1-energy,damage,hearts:g.hearts,ko};
}
export type FightOutcome=ReturnType<typeof judgeFight>;

/**
 * 拍から、変身の前・変身タイム中・変身後のどれかと、何回目のラウンドか（変身タイムは数えない）を返す。
 */
export function formOf(g:Guardian, beat:number) {
  const stage:'before'|'transform'|'after' = beat<g.formBeat ? 'before' : beat<g.formBeat+8 ? 'transform' : 'after';
  return {stage, round:roundAt(g.chart, beat), rounds:g.chart.banners!.filter(b=>b.type==='listen').length};
}

/** 自分のばんに出すボスの技の名前。リュウガは2ラウンドごとに ねむり→いかり→黄金（第二形態）。 */
export function attackName(g:Guardian, beat:number):string {
  if(g.secretBoss && beat<g.formBeat) return '獅子の足ぶみ';
  if(g.finalBoss && beat<g.formBeat) return '三日月のきつね火';
  if(g.model!=='ryuga') return g.attack;
  return ['ねむりの龍','いかりの龍','黄金の龍'][Math.min(2,Math.floor((formOf(g,beat).round-1)/2))];
}

/** ボスに挑戦する前に見せる勝ち方の説明（1行ずつ） */
export function bossRules(g:Guardian):string[] {
  return [g.total+'こ中 '+g.goal+'こ せいこう ＋', g.skill+'（１回）', 'ハート'+g.hearts+'こが なくなると まけ'];
}

export function canBattle(i:number,p:{bossWins:number;cleared:number}) {
  const g=guardians[i];
  return !!g && Number.isInteger(p.bossWins) && p.bossWins<=guardians.length && i<=p.bossWins
    && (g.finalBoss || g.secretBoss || i===0 || p.cleared>i);
}

/** 選択時の先読みと対決で、更新後の同じモデルを参照する。 */
export function guardianModelUrl(model: string) {
  const version = { kaguraou:'v2-fast','stage-kaguraou':'v2-fast', ryuga:'5818091', tatamaru:'20261223', dondon:'20261223', nobiru:'20261223', goro:'20261223', tsukikage:'20261223' }[model];
  return new URL(model + '.glb' + (version ? '?v=' + version : ''), document.baseURI).href;
}
