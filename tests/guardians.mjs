import assert from 'node:assert/strict';
import { build } from 'esbuild';

const {outputFiles}=await build({
  stdin:{contents:`
    export * from './src/game/guardians';
    export * from './src/game/JudgeEngine';
    export * from './src/game/adventure';
    export {buildCallAndResponse} from './src/data/practiceCharts';
  `,resolveDir:process.cwd()},
  plugins:[{name:'no-audio',setup(b) {
    b.onLoad({filter:/SoundEngine\.ts$/},()=>({
      contents:'export const soundEngine=new Proxy({}, {get:()=>()=>{}})'
    }));
  }}],bundle:true,format:'esm',write:false
});
const {guardians,judgeFight,bossRules,formOf,attackName,buildCallAndResponse,canBattle,loadProgress,adventureChart,JudgeEngine,award,fresh}=
  await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));

function play(chart,scale=1,mode='normal',idle=false){
  const engine=new JudgeEngine(chart,scale,{},mode);
  for(const t of engine.targets){
    const start=t.startBeat*engine.secPerBeat;
    const end=start+t.durationBeats*engine.secPerBeat;
    engine.update(start);
    if(!idle && !t.isTeacher && t.action!=='rest'){
      engine.handlePressDown(start);
      engine.handlePressUp(t.action==='hold'?end-.01:start+.04);
    }
    engine.update(end-.004);
  }
  engine.update((chart.totalBeats+1)*engine.secPerBeat);
  return {result:engine.buildResultData(),targets:engine.targets};
}
const old={...fresh(),cleared:6,xp:50};
delete old.bossWins;
globalThis.localStorage={getItem:()=>JSON.stringify(old)};
assert.deepEqual(loadProgress(),{...old,bossWins:0});
for(const [ornament,xp,expected] of [[1,30,1],[2,60,2],[3,120,3],[3,90,undefined],[-1,120,undefined]]) {
  globalThis.localStorage={getItem:()=>JSON.stringify({...old,ornament,xp})};
  assert.equal(loadProgress().ornament,expected);
}
const SECOND={カグラオウ:[['sixteenth_quad','eighth_rest','eighth_single','sixteenth_quad','sixteenth_quad'],['sixteenth_quad','dotted_quarter','eighth_single','sixteenth_quad']],
  ツキカゲ:[['sixteenth_quad','eighth_rest','eighth_single','sixteenth_quad','eighth_pair'],['eighth_pair','sixteenth_quad','dotted_quarter','eighth_single']],
  ドンドン:[['quarter_rest','quarter','quarter_rest','quarter'],['quarter','quarter_rest','quarter_rest','quarter']],
  ノビール:[['quarter','half','quarter'],['quarter_rest','half','quarter']],
  タタ丸:[['eighth_pair','eighth_pair','eighth_pair','eighth_pair'],['quarter_rest','eighth_pair','eighth_pair','quarter']],
  タコキング:[['quarter','half_rest','quarter'],['eighth_pair','eighth_pair','half_rest']],
  ゴロウ:[['quarter','dotted_quarter','eighth_single','quarter'],['dotted_quarter','eighth_single','eighth_pair','quarter']],
  リュウガ:[['sixteenth_quad','eighth_pair','sixteenth_quad','quarter'],['sixteenth_quad','sixteenth_quad','quarter','quarter_rest']]};
const ALLOWED=[['quarter','quarter_rest'],['half'],['eighth_pair'],['half_rest','whole'],
  ['dotted_half','dotted_quarter','eighth_single'],['eighth_rest','sixteenth_quad']];
const plain=buildCallAndResponse([[{kind:'quarter',startBeat:0,durationBeats:4,guideText:'タン'}]]);
assert.equal(plain.totalBeats,12); assert.equal(plain.formBeat,undefined);
const HEARTS={ドンドン:5,ノビール:3,タタ丸:3,タコキング:3,ゴロウ:3,リュウガ:4,ツキカゲ:2,カグラオウ:2};
let p=fresh();
for(const g of guardians){
  const i=g.index;
  {
    const fb=g.secretBoss?60:g.index>=5?48:24;
    assert.equal(g.formBeat,fb,g.name+' formBeat'); assert.equal(g.chart.formBeat,fb);
    assert.equal(g.chart.totalBeats,fb+(g.secretBoss?68:g.finalBoss?56:32));
    assert(!g.chart.blocks.some(b=>b.startBeat>=fb && b.startBeat<fb+8),'変身タイムは音符なし');
    assert(g.chart.banners.some(b=>b.type==='transform' && b.startBeat===fb && b.endBeat===fb+8));
    const bar=(s)=>g.chart.blocks.filter(b=>!b.isTeacher && b.startBeat>=s && b.startBeat<s+4).map(b=>b.kind);
    assert.deepEqual([bar(fb+16),bar(fb+28)],SECOND[g.name],g.name+' 本気の後半');
    const ok=new Set(ALLOWED.slice(0,g.index+1).flat());
    assert(g.chart.blocks.every(b=>ok.has(b.kind)),g.name+' 習った音符だけ');
    assert.deepEqual(formOf(g,0),{stage:'before',round:1,rounds:(g.chart.totalBeats-8)/12});
    assert.equal(formOf(g,g.formBeat-1).stage,'before');
    assert.equal(formOf(g,g.formBeat).stage,'transform');
    assert.equal(formOf(g,g.formBeat+7).stage,'transform');
    assert.equal(formOf(g,g.formBeat+8).stage,'after');
    assert.equal(formOf(g,g.formBeat+8).round,g.formBeat/12+1);
    if(g.model==='ryuga'){
      for(const [beat,name] of [[8,'ねむりの龍'],[20,'ねむりの龍'],[32,'いかりの龍'],[44,'いかりの龍'],[64,'黄金の龍'],[76,'黄金の龍'],[79,'黄金の龍']])
        assert.equal(attackName(g,beat),name,'リュウガ '+beat);
    } else assert.equal(attackName(g,g.chart.totalBeats-1),g.attack);
  }
  const win=play(g.chart).result;
  if(i>0 && !g.finalBoss && !g.secretBoss){
    assert(!canBattle(i,p));
    assert.equal(award(p,win).next.bossWins,i);
    assert(!canBattle(i,{...p,bossWins:i-1,cleared:6}));
  }
  while(!g.finalBoss && !g.secretBoss && p.cleared<=i){
    const a=award(p,play(adventureChart(p.cleared)).result);
    assert(a.reward.cleared);
    p=a.next;
  }
  assert(canBattle(i,p));
  for(const mode of ['easy','normal'])for(const scale of [1,.8]){
    const {targets,result}=play(g.chart,scale,mode);
    assert.equal(result.fight.hits,g.total,g.name);
    assert(result.fight.won);
    assert(!judgeFight(g,targets,false).won);
    const broken=targets.map(t=>t.kind===g.focus && !t.subIndex?{...t,grade:'miss'}:t);
    assert(!judgeFight(g,broken,true).won);
    // プレイヤーのハート
    assert.equal(g.hearts,HEARTS[g.name]);
    assert.deepEqual(bossRules(g),[g.total+'こ中 '+g.goal+'こ せいこう ＋',g.skill+'（１回）','ハート'+g.hearts+'こが なくなると まけ']);
    assert.equal(result.fight.damage,0); assert(!result.fight.ko);
    const blocks=[...new Set(targets.filter(t=>!t.isTeacher).map(t=>t.visualId))];
    const fail=(ids)=>targets.map(t=>ids.includes(t.visualId)?{...t,grade:'miss'}:t);
    assert.equal(judgeFight(g,fail([blocks[0]]),false).damage,1,g.name+' 1ブロック1ダメージ');
    const quad=targets.find(t=>!t.isTeacher && t.kind==='sixteenth_quad');
    if(quad) assert.equal(judgeFight(g,fail([quad.visualId]),false).damage,1,'タカタカ全部外しても1');
    assert.equal(judgeFight(g,targets.map(t=>t.isTeacher?{...t,status:'judged',grade:'miss'}:t),false).damage,0);
    assert.equal(judgeFight(g,targets.map(t=>t.visualId===blocks[0]?{...t,status:'holding',grade:undefined}:t),false).damage,0);
    assert(!judgeFight(g,fail(blocks.slice(0,g.hearts-1)),true).ko);
    const ko=judgeFight(g,fail(blocks.slice(-g.hearts)),true);
    assert(ko.ko,g.name+' KO'); assert(!ko.won,g.name+' KOなら勝てない');
    assert(play(g.chart,scale,mode,true).result.fight.ko);
    // 途中でKOしたら、まだ演奏していない音符は振り返りに入れない
    {
      const e=new JudgeEngine(g.chart,scale,{},mode);
      let sec=0;
      while(!judgeFight(g,e.targets,false).ko){ sec+=.05; e.update(sec); }
      const judged=e.targets.filter(t=>!t.isTeacher && t.status==='judged');
      const r=e.buildResultData(true);
      assert(r.fight.ko && !r.fight.won);
      assert(judged.length<g.total,g.name+' 途中で止まっている');
      assert.equal(r.perfectCount+r.goodCount+r.missCount,judged.length,g.name+' 判定済みだけ集計');
      assert.equal(Object.values(r.statsByKind).reduce((n,s)=>n+s.total,0),judged.length);
      assert.equal(r.holds.length,judged.filter(t=>t.action==='hold').length);
      assert.equal(e.buildResultData().missCount+e.buildResultData().goodCount+e.buildResultData().perfectCount,g.total,'ふだんは全譜面');
    }
    const loss=play(g.chart,scale,mode,true).result;
    assert(!loss.fight.won);
    assert.equal(award(p,loss).next.bossWins,i);
    assert.equal(award(p,{...result,chart:{...g.chart,original:g.chart}}).next.bossWins,i);
  }
  p=award(p,win).next;
  assert.equal(p.bossWins,i+1);
  assert.equal(award(p,win).next.bossWins,i+1);
  console.log(g.name,win.fight.hits,win.fight.skills);
}
assert.equal(p.bossWins,8);
assert(p.kaguraouCleared===true);
assert(!canBattle(8,p));
const final=guardians[6];
assert(final.finalBoss && final.chart.bpm>guardians[5].chart.bpm);
assert.equal(final.goal,Math.ceil(final.total*.95));
for(let wins=0;wins<=7;wins++){
  globalThis.localStorage={getItem:()=>JSON.stringify({...p,bossWins:wins})};
  const saved=loadProgress();
  assert.equal(saved.bossWins,wins);
  assert.equal(canBattle(6,saved),wins>=6);
  if(wins<6) assert.equal(award(saved,play(final.chart).result).next.bossWins,wins);
}
const secret=guardians[7];
assert(secret.secretBoss && !secret.finalBoss && secret.chart.bpm>final.chart.bpm);
assert.equal(secret.chart.bpm,116);
assert.equal(secret.chart.banners.filter(b=>b.type==='listen').length,10);
assert.equal(secret.goal,Math.ceil(secret.total*.98));
for (let wins=0;wins<=8;wins++) {
  globalThis.localStorage={getItem:()=>JSON.stringify({...p,bossWins:wins})};
  const saved=loadProgress();
  assert.equal(saved.kaguraouCleared,wins===8?true:undefined);
  assert.equal(canBattle(secret.index,saved),wins>=7);
  const unearned=award(saved,{...play(secret.chart).result,chart:{...secret.chart,original:secret.chart}});
  assert.equal(unearned.next.bossWins,wins,'練習やおさらいでは解放しない');
  if(wins<7) assert.equal(award(saved,play(secret.chart).result).next.bossWins,wins);
}
globalThis.localStorage={getItem:()=>JSON.stringify({...p,bossWins:8,kaguraouCleared:undefined})};
assert.equal(loadProgress().bossWins,0,'旧版で無効だった8勝はクリア扱いしない');
const oldMoonWin={...fresh(),bossWins:7,cleared:6,crown:true,legendaryCoat:true};
const kWin=award(oldMoonWin,play(secret.chart).result);
assert(kWin.reward.bossCleared);
assert.equal(kWin.next.crown,true);
assert.equal(kWin.next.legendaryCoat,true);
assert.equal(award(kWin.next,play(secret.chart).result).reward.bossCleared,false);
const finalTargets=play(final.chart).targets;
const last=finalTargets.filter(t=>!t.isTeacher && t.startBeat>=final.chart.totalBeats-4);
assert.equal(last.length,16);
assert(last.every(t=>t.kind==='sixteenth_quad'));
const failLast=n=>judgeFight(final,finalTargets.map(t=>last.slice(-n).includes(t)?{...t,grade:'miss'}:t),true);
assert(failLast(1).won);
assert(!failLast(4).ko && !failLast(4).won);
const secretTargets=play(secret.chart).targets;
const secretRoll=secretTargets.filter(t=>!t.isTeacher && t.startBeat>=secret.chart.totalBeats-1);
assert.equal(secretRoll.length,4);
const dropFromRoll=n=>judgeFight(secret,secretTargets.map(t=>secretRoll.slice(-n).includes(t)?{...t,grade:'miss'}:t),true);
assert(dropFromRoll(2).won,'神級でも最後の連打の2音は取りこぼせる');
assert(!dropFromRoll(3).ko && !dropFromRoll(3).won,'神級: 生き残っても達成数不足なら勝利しない');
