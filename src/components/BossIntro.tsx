import { useEffect, useState, type CSSProperties, type MutableRefObject } from 'react';
import type { Guardian } from '../game/guardians';
import { PATIENCE_MS, STAMP, entrances, markSeen, type playRange } from '../game/entrance';
import { soundEngine } from '../audio/SoundEngine';
import { BossPortrait } from './Adventure';
import { R } from './RubyText';
import '../styles/intro.css';

const titles: Record<string,string> = {
  kaguraou:'神級　獅子神',
  dondon:'はらだいこの 赤おに', nobiru:'ゆらめく 火の玉', tatamaru:'ぶんしんの にんじゃ',
  tsukikage:'ラスボス　九尾のきつね', takoking:'大なみの 王さま', goro:'かみなりの つかい手', ryuga:'青い ほのおの りゅう',
};

type Props = {
  guardian: Guardian; ready: boolean; failed: boolean;
  /** performance.now() で見た、シーン時刻0の瞬間。3D側と名前の演出がこれを共有する。 */
  clock: MutableRefObject<number>;
  range: ReturnType<typeof playRange>; onEnd: () => void;
};

export function BossIntro({guardian,ready,failed,clock,range,onEnd}:Props) {
  const {model,name}=guardian;
  const [mode,setMode]=useState<'wait'|'model'|'portrait'>('wait');
  useEffect(()=>{
    const skip=(e:KeyboardEvent)=>{
      if (!['Space','Enter','Escape'].includes(e.code) || e.repeat) return;
      e.preventDefault();
      e.stopPropagation();
      onEnd();
    };
    window.addEventListener('keydown',skip,true);
    return ()=>window.removeEventListener('keydown',skip,true);
  },[onEnd]);

  useEffect(()=>{
    if(mode!=='wait') return;
    if(ready || failed) return setMode(ready?'model':'portrait');
    const timeout=window.setTimeout(()=>setMode('portrait'),PATIENCE_MS);
    return ()=>clearTimeout(timeout);
  },[mode,ready,failed]);

  useEffect(()=>{
    if(mode==='wait') return;
    // 絵だけで続けるときは、名前の場面から始める
    const from=mode==='portrait' ? Math.max(range.from,entrances[model].hit-.1) : range.from;
    clock.current=performance.now()-from*1000;
    // 絵だけで始めた回は数えず、次の挑戦で登場シーンを見せる
    if(mode==='model') markSeen(model);
    const stop=soundEngine.playBossEntrance(model,name,from);
    const timer=window.setTimeout(onEnd,(range.to-from)*1000);
    return ()=>{clearTimeout(timer); stop();};
  },[mode,clock,model,name,range,onEnd]);

  const from=mode==='portrait' ? Math.max(range.from,entrances[model].hit-.1) : range.from;
  const letters=[...name];
  const timing={'--hit':`${entrances[model].hit-from}s`,'--end':`${range.to-from}s`,
    '--stamp':`${STAMP}s`,'--count':letters.length} as CSSProperties;
  return <div className="boss-intro" data-mode={mode} data-still={range.still || undefined} style={timing}>
    {mode==='portrait' && <BossPortrait model={model}/>}
    {mode==='wait' ? <p className="intro-wait">よみこみ中…</p> : <>
      <div className="intro-lines" aria-hidden="true"/>
      <div className="intro-title" role="img" aria-label={titles[model]+' '+name}>
        <span>{guardian.secretBoss?<><R k="神級" r="しんきゅう"/>　<R k="獅子神" r="ししがみ"/></>:titles[model]}</span>
        <strong>{letters.map((c,i)=><b key={i} style={{'--i':i} as CSSProperties}>{c}</b>)}</strong>
        <i aria-hidden="true"/>
      </div>
      <div className="intro-curtain" aria-hidden="true"/>
    </>}
    <button type="button" onClick={onEnd}>スキップ <span aria-hidden="true">▶▶</span></button>
  </div>;
}
