import { turnAt } from '../game/responseTiming';
import { GameIcon } from './GameIcon';
import { attackName, formOf, type Guardian, type FightOutcome } from '../game/guardians';
import type { CSSProperties } from 'react';
import type { ChartBlock } from '../types/music';
import { CATALOG_BY_KIND } from '../data/noteCatalog';
import '../styles/battle.css';
import '../styles/guardians.css';

export type BossPhase = 'rhythm' | 'quiz' | 'finisher_ready' | 'finisher_firing' | 'ko';

export type BattleState=FightOutcome & {
  guardian:Guardian; block?:ChartBlock; beat:number; secPerBeat:number; failedGuard:boolean;
  phase: BossPhase; chargeHits: number;
};

export function TurnGuide({state:{beat,guardian,block,phase,won,chargeHits}}:{state:BattleState}) {
  if (phase === 'ko') {
    return <div className="turn-guide turn-guide-ko">
      <strong role="status">やられた…</strong>
    </div>;
  }
  if (phase === 'quiz') {
    return <div className="turn-guide">
      <strong role="status"><GameIcon name="sparkle"/> テストに こたえて ひっさつわざ！</strong>
    </div>;
  }
  if (phase === 'finisher_ready') {
    return <div className="turn-guide turn-guide-ready">
      <strong role="status"><GameIcon name="taiko"/> {chargeHits ? 'どんどん たたこう！' : 'たいこを れんだして パワーを ためよう！'}</strong>
    </div>;
  }
  if (phase === 'finisher_firing') {
    return <div className="turn-guide turn-guide-firing">
      <strong role="status"><GameIcon name="fire"/> {guardian.finish}！！</strong>
    </div>;
  }
  const end=beat>=guardian.chart.totalBeats;
  if (!end && formOf(guardian,beat).stage==='transform') {
    return <div className="turn-guide turn-guide-transform">
      <strong role="status"><GameIcon name="fire"/> ほんきを だしてきた！</strong>
    </div>;
  }
  const turn=turnAt(guardian.chart,beat);
  const playing=turn?.type==='play';
  const preparing=turn?.type==='prepare';
  const first=preparing && guardian.chart.blocks.find(b=>b.startBeat===turn.endBeat);
  const next=first && CATALOG_BY_KIND[first.kind].action==='rest' ? 'はじめは「うん」' : 'つぎの はくから たたこう';
  const action=block && CATALOG_BY_KIND[block.kind].action;
  return <div className="turn-guide">
    <strong role="status">
      {end ? (won ? 'リズムせいこう！ ボスが ひるんだ！' : 'えんそう おわり！') : beat<0 ? <><GameIcon name="listen"/> さいしょは きくだけ</> :
        preparing ? 'じゅんび！' : playing ? <><GameIcon name="taiko"/> きみの ばん！</> : <><GameIcon name="listen"/> おてほん　きくだけ</>}
    </strong>
    {(playing || preparing) && !end && <span>
      {playing ? (action==='rest' ? 'うん！ まとう' : action==='hold' ? 'ながおし！' : block?.guideText) :
        (beat===turn?.endBeat-1 ? next : 'あいずを きこう')}
    </span>}
  </div>
}

export function GuardianScenery({model}:{model:string}){
  if(model==='dondon')return null;
  return <svg className="guardian-sky" viewBox="0 0 1000 400" preserveAspectRatio="none" aria-hidden="true">
    {model==='kaguraou' ? <g>
      <circle cx="525" cy="96" r="57" fill="#100a20" stroke="#ef6945" strokeWidth="5"/>
      <circle cx="525" cy="96" r="63" fill="none" stroke="#a53e47" strokeWidth="4" opacity=".6"/>
      <g fill="#1b1529" stroke="#57253a" strokeWidth="3">
        <path d="M95 338V215H332V338Z M72 214Q210 198 355 214L330 185H99Z"/>
        <path d="M124 184V144H304V184Z M110 144Q215 127 316 144L291 122H133Z"/>
        <path d="M164 122V90H269V122Z M146 90Q212 82 287 90L258 64H174Z"/>
      </g>
      {[127,172,215,259,303].map(x=><rect key={x} x={x} y="236" width="18" height="78" fill="#b93543" opacity=".73"/>)}
    </g> : <circle cx="657" cy="120" r="57" fill="#fff2b6"/>}
    {model==='nobiru' && Array.from({length:12},(_,i)=><g key={i} transform={'translate('+(i*89)+',138)'}>
      <path d="M0 160V0H90V160" fill={i%2?'#632a36':'#421e3f'}/>
      <path d="M-8 9L10 -14H80L97 9Z" fill="#231d39"/>
      <path d="M15 38H77V106H15Z" fill="#ffae56"/><path d="M34 38V106M57 38V106" stroke="#812134" strokeWidth="7"/>
      <ellipse cx="0" cy="31" rx="16" ry="23" fill="#ff4b34"/>
    </g>)}
    {model==='tatamaru' && Array.from({length:20},(_,i)=><g key={i} transform={'translate('+(i*56-20)+',0) rotate('+(i%2?8:-7)+')'} opacity={i%2?.55:.84}>
      <path stroke="#194939" strokeWidth="15" d="M0 0V330"/>
      {[38,110,182,254].map(y=><path key={y} fill="#52a95d" d={'M-10 '+y+'h20v6h-20z m14 0q30 -44 53 -30q-29 4 -53 30'}/>)}
    </g>)}
    {model==='takoking' && [0,1,2].map(i=><path key={i} fill={['#147ca7','#126292','#103f72'][i]} stroke="#7ae3fa" strokeWidth="4"
      d={'M-100 '+(187+i*43)+'q60 -36 120 0'+ 't120 0'.repeat(10)+'v100h-1320Z'}/>)}
    {model==='goro' && <g transform="translate(238,77)">
      <path fill="#6f5390" d="M-68 217L-32 32H32L68 217Z"/>
      {[0,1,2].map(i=><g key={i} transform={'translate(0,'+i*55+') scale('+(1+i*.28)+')'}>
        <path d="M-58 34L0 0L58 34Z" fill="#211d42" stroke="#ffce6c" strokeWidth="2"/>
        <path stroke="#ffce6c" strokeWidth="9" d="M-17 40v12M0 40v12M17 40v12"/>
      </g>)}
    </g>}
    {model==='ryuga' && Array.from({length:16},(_,i)=><ellipse key={i} cx={i*70} cy={242+26*Math.sin(i*3)} rx="108" ry="42" fill="#9288c4" opacity=".65"/>)}
  </svg>;
}

function Attack({state:b,fallback}:{state:BattleState;fallback:boolean}){
  const m=b.guardian.model,block=b.block;
  if(!block || block.isTeacher)return null;
  const action=CATALOG_BY_KIND[block.kind].action;
  const motion={animationDuration:block.durationBeats*b.secPerBeat+'s'};
  if(action==='rest')return <>
    {m==='takoking'? <div className="tidal" style={motion}/> :
      fallback && <i className={'bean enemy-'+m} style={{animationDuration:Math.min(.45,b.secPerBeat*block.durationBeats*.78)+'s'}}/>}
    {!b.failedGuard && <div className="guard"/>}
    {b.failedGuard && <b className="guard-miss">うん！で まとう</b>}
  </>;
  if(!fallback && m!=='goro') return null;
  if(m==='tatamaru' && block.kind==='eighth_pair')return <div className="shuriken" style={motion}/>;
  if(m==='goro' && action==='hold')return <svg className="bolt" style={motion} viewBox="0 0 100 120">
    <path d="M72 0L15 63H45L20 119L93 43H59Z" fill="#fff379" stroke="white" strokeWidth="3"/>
  </svg>;
  if(m==='ryuga' && block.kind==='sixteenth_quad')return <div className="dragon-fire">
    {[0,1,2,3].map(i=><i key={i} style={{animationDelay:i*b.secPerBeat/4+'s'}}/>)}
  </div>;
  if(action==='hold' && m!=='dondon')return <div className="spell" style={motion}/>;
  return null;
}

export function BattleEffects({state:b, fallback, strike}:{
  state:BattleState; fallback:boolean; strike?:{id:number;guard:boolean;heavy:boolean}
}) {
  const g=b.guardian;
  const turn=turnAt(g.chart,b.beat);
  const play=turn?.type==='play';
  const end=b.beat>=g.chart.totalBeats;
  const form=formOf(g,b.beat);
  const phase=attackName(g,b.beat);
  const callText =
    end ? (b.won ? 'リズムせいこう！' : 'あと一歩！') :
    b.beat<0 ? g.skill :
    form.stage==='transform' ? 'ほんきを だしてきた！' :
    <>{form.round}/{form.rounds}　{turn?.type==='prepare' ? 'じゅんび' : play ? phase : g.name+'の ばん'}</>;
  return <div className="battle-fx" aria-hidden="true">
    {fallback && <span className="oni-placeholder"><GameIcon name={g.index===0?'oni':g.chart.icon}/></span>}
    {b.phase === 'rhythm' && <Attack key={b.block?.startBeat} state={b} fallback={fallback}/>}
    {b.phase === 'rhythm' && strike && <div key={'hit'+strike.id} className="boss-strike"
      data-guard={strike.guard} data-heavy={strike.heavy}>
      <i className="counter-shot"/>
      <div className="strike-contact">
        <i className="shockwave"/>
        <svg viewBox="-50 -50 100 100">
          {Array.from({length:12},(_,i)=><path key={i} transform={`rotate(${i*30+strike.id*47})`}
            d={i%3===0?'M0 -7 L-2 -21 0 -48 2 -21Z':'M0 -12 L-1.3 -22 0 -32 1.3 -22Z'}/>)}
        </svg>
      </div>
    </div>}
    {(b.phase === 'rhythm' || b.phase === 'ko') && b.damage>0 && <i key={'hurt'+b.damage} className="player-hurt"/>}
    {b.phase === 'ko' && <div className="player-down"><strong>やられた…</strong></div>}
    {b.phase === 'rhythm' && form.stage !== 'before' && <i className="boss-aura" data-model={g.model}/>}
    {b.phase === 'rhythm' && form.stage === 'transform' && <div className="boss-transform"
      style={{'--spb':b.secPerBeat+'s'} as CSSProperties}>
      <i className="transform-flash"/>
      <strong>ほんきを<br/>だしてきた！</strong>
    </div>}
    {fallback && b.phase === 'finisher_firing' && <div className={'finisher-attack finisher-'+g.model}>
      <i className="finisher-core"/>
      <i className="finisher-ring"/>
      <i className="finisher-spark s1"/>
      <i className="finisher-spark s2"/>
      <i className="finisher-spark s3"/>
    </div>}
    {b.phase==='rhythm' && form.stage!=='transform' && <div className="battle-status-strip">
    <div className="power">ひっさつ <span><i style={{width:(b.energy/g.goal*100)+'%'}}/></span></div>
    <div className={'call '+(play?'playing':'')}>
      {callText}
    </div>
    </div>}
    {b.phase === 'finisher_firing' && <div className="finisher">
      <small>{b.chargeHits} れんだ！</small>
      大せいこう！
    </div>}
  </div>
}
