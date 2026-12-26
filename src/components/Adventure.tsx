import { prefersReducedMotion } from '../game/motion';
import { IslandMap } from './IslandMap';
import { GameIcon } from './GameIcon';
import { R } from './RubyText';
import { guardians,canBattle,bossRules,guardianModelUrl } from '../game/guardians';
import { preloadModel } from '../game/modelPreload';
import { arenas } from './arenaLooks';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { soundEngine } from '../audio/SoundEngine';
import { adventureChart, bands, coats, hasMoonRewards, ornaments, levelOf, listenChart, missions, Progress, stops, taikoColors, taikoShapes } from '../game/adventure';
import type { StageChart, JudgeMode } from '../types/music';
import { PRACTICE_CHARTS } from '../data/practiceCharts';
import { HeaderBar } from './HeaderBar';
import { makeBunny } from './bunny';
import { mountTaiko, rebound } from './taikoModel';
import { festivalEnvironment, prepareRenderer } from './stageLight';
import '../styles/adventure.css';

export type Tab = 'map'|'ear'|'pet'|'daily';
const tabs = [['map','ぼうけん'],['ear','みみ'],['pet','きせかえ'],['daily','きょう']] as const;
type Play = (chart:StageChart)=>void;

// Source rectangles in the original 1536 × 1024 illustration, excluding its captions.
const portraits: Record<string, [number,number,number,number]> = {
  dondon: [0,0,512,443], nobiru: [498,0,512,442], tatamaru: [1024,0,512,440],
  takoking: [0,494,512,466], goro: [515,492,480,470], ryuga: [1004,489,532,472],
};

export function BossPortrait({model}:{model:string}) {
  if(model==='kaguraou') return <span className="guardian-art lion-art" aria-hidden="true"/>;
  if(model==='tsukikage') return <span className="guardian-art fox-art" aria-hidden="true"/>;
  const [x,y,w,h]=portraits[model];
  const scale=Math.min(512/w,450/h);
  return <span className="guardian-art" aria-hidden="true">
    <span style={{
      width:100*w*scale/512+'%',height:100*h*scale/450+'%',
      backgroundSize:100*1536/w+'% auto',
      backgroundPosition:100*x/(1536-w)+'% '+100*y/(1024-h)+'%',
    }}/>
  </span>;
}

function Journey({p,play,judgeMode='easy',onJudgeMode}:{p:Progress;play:Play;judgeMode?:JudgeMode;onJudgeMode?:(m:JudgeMode)=>void}) {
  const roster=guardians.filter(b=>!b.secretBoss || canBattle(b.index,p));
  const next=guardians[p.bossWins];
  const [choice,select]=useState(Math.min(p.bossWins,guardians.length-1));
  const g=guardians[choice];
  const open=canBattle(choice,p);
  useEffect(()=>{
    // 選んだ1体の本体・登場小道具・対決の舞台だけを先読みする。
    // 一覧をすばやく切り替えたときは、途中の選択を全部読み込まない。
    if(!open)return;
    const timer=window.setTimeout(()=>{
      const files=new Set([g.model,'stage-'+g.model,'stage-'+(arenas[g.model]?.from ?? g.model)]);
      for(const file of files)preloadModel(guardianModelUrl(file));
      soundEngine.preloadBossFinisher(g.model);
    },120);
    return ()=>window.clearTimeout(timer);
  },[open,g.model]);
  const place=Math.min(p.cleared,stops.length-1);
  return <>
    <h2 className="island-heading">おまつりの道　<small className="journey-count">れんしゅう {p.cleared}/6　ボス {p.bossWins}/{roster.length}</small></h2>
    <p className="island-guide">島をタップして れんしゅう！　得点65％で つぎの島へ</p>
    <IslandMap p={p} play={i=>play(adventureChart(i))}/>
    <h2 className="boss-roster">{!next?'神級クリア！ おんぷの達人！':'ボスと たいけつ'}</h2>
    <div className="guardian-list">
      {roster.map(item=>{
        const i=item.index,available=canBattle(i,p),won=i<p.bossWins;
        const status=<GameIcon name={won?'check':available?'taiko':'lock'}
          label={won?'クリアずみ':available?'たいけつできる':'まだ たいけつできません'}/>;
        return <button key={item.model} aria-pressed={choice===i}
          className={(item.secretBoss?'secret-boss ':item.finalBoss?'final-boss ':'')+(available?'available':'locked')} onClick={()=>{soundEngine.playUiSelect();select(i);}}>
          <BossPortrait model={item.model}/>
          {item.secretBoss ? <span className="secret-caption">
            <small><R k="裏" r="うら"/>ボス　／　<R k="神級" r="しんきゅう"/></small>
            <b>{item.name} {status}</b>
            <span>{won?'神級クリア！　また いどめるよ':<>激ムズをこえる <R k="獅子" r="しし"/>の神さま</>}</span>
          </span> : <>
            {item.finalBoss && <span className="final-caption"><b>ラスボス　激ムズ</b>
              {won?'本編クリア！':available?'月夜の大決戦':'６体に 勝つと 挑戦できるよ'}</span>}
            <span className="guardian-name">{item.name}{status}</span>
          </>}
        </button>;
      })}
    </div>
    {open && <div className="boss-judge-settings" aria-label="はんていの設定">
      <span>はんてい</span>
      <div role="group" aria-label="はんていの広さ">
        <button type="button" aria-pressed={judgeMode==='easy'} onClick={()=>onJudgeMode?.('easy')}>やさしい</button>
        <button type="button" aria-pressed={judgeMode==='normal'} onClick={()=>onJudgeMode?.('normal')}>ふつう</button>
      </div>
      <small>{judgeMode==='easy'?'○はすこし ずれても せいこう。':'やさしい よりも はんていが せまいよ。'}<br/>◎ ぴったり　○ はんてい内　× ミス</small>
    </div>}
    {open ? <button className="boss-entry" onClick={()=>play(g.chart)}>
      <GameIcon name={choice===0?'oni':g.chart.icon}/> {g.secretBoss?'神級 ':g.finalBoss?'激ムズ ':''}{g.name}と たいけつ！　<GameIcon name="play"/>
      <small>{bossRules(g).map((line,k)=><span key={k}>{k>0 && <br/>}{line}</span>)}</small>
    </button> : next && choice>p.bossWins ?
      <button className="boss-entry" onClick={()=>select(p.bossWins)}>
        まずは {next.name}に 勝とう！ <GameIcon name="play"/>
      </button> :
      <button className="boss-entry training" onClick={()=>play(adventureChart(place))}>
        {place+1}　{stops[place][1]}を れんしゅう <GameIcon name="play"/>
        <small>{choice+1}「{stops[choice]?.[1]}」まで 順に得点65％で {g.finalBoss && '激ムズ '}{g.name}と たいけつ！</small>
      </button>}
  </>;
}

function Preview({p}:{p:Progress}) {
  const host=useRef<HTMLDivElement>(null);
  const bunnyRef=useRef<ReturnType<typeof makeBunny>|null>(null);
  const drumGroupRef=useRef<THREE.Group|null>(null);
  const drumRef=useRef<ReturnType<typeof mountTaiko>|null>(null);
  const drumBounceRef=useRef({drumScaleY:1,drumScaleVel:0});
  const sceneRef=useRef<THREE.Scene|null>(null);
  const firstMountRef=useRef(true);
  const firstDrumMountRef=useRef(true);
  const [failed,setFailed]=useState(false);

  useEffect(()=>{
    const div=host.current;
    if(!div) return;
    let renderer: THREE.WebGLRenderer;
    try { renderer=new THREE.WebGLRenderer({alpha:true,antialias:true}); }
    catch {setFailed(true);return;}
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
    prepareRenderer(renderer);
    const w=div.clientWidth||290;
    const h=div.clientHeight||236;
    renderer.setSize(w,h,false);
    div.innerHTML='';
    div.appendChild(renderer.domElement);

    const scene=new THREE.Scene();
    sceneRef.current=scene;
    const makeCam=(cw:number,ch:number)=>{
      const aspect=cw/Math.max(1,ch);
      const halfH=1.48;
      const halfW=halfH*aspect;
      return {left:-halfW,right:halfW,top:2.62,bottom:-0.34};
    };
    const initFrustum=makeCam(w,h);
    const camera=new THREE.OrthographicCamera(initFrustum.left,initFrustum.right,initFrustum.top,initFrustum.bottom,0.1,14);
    camera.position.set(0,0.08,6);

    const sun=new THREE.DirectionalLight(0xfff4e0,1.95);
    sun.position.set(2.5,4.4,4.8);
    const rim=new THREE.DirectionalLight(0xffd6a5,0.78);
    rim.position.set(-2.6,2.2,-2.0);
    scene.add(sun,rim,new THREE.HemisphereLight(0xffffff,0xffdcb4,.95));
    const surroundings=festivalEnvironment(renderer);
    scene.environment=surroundings.texture;
    scene.environmentIntensity=.72;

    const drumPivot=new THREE.Group();
    drumPivot.position.set(0.78,0.92,0);
    drumPivot.rotation.x=0.46;
    scene.add(drumPivot);
    const drumSpin=new THREE.Group();
    drumPivot.add(drumSpin);
    drumGroupRef.current=drumSpin;

    const ro=new ResizeObserver(()=>{
      const nw=div.clientWidth;
      const nh=div.clientHeight;
      if(nw<=0||nh<=0) return;
      renderer.setSize(nw,nh,false);
      const f=makeCam(nw,nh);
      camera.left=f.left; camera.right=f.right; camera.top=f.top; camera.bottom=f.bottom;
      camera.updateProjectionMatrix();
    });
    ro.observe(div);

    let raf=0;
    const still=prefersReducedMotion();
    let prev=performance.now();
    const start=prev;
    const loop=(now:number)=>{
      raf=requestAnimationFrame(loop);
      if (now-prev<15) return;
      const dt=Math.min(0.05,(now-prev)/1000);
      prev=now;
      const beat=((now-start)/1000)*1.45;
      if(!still) {
        bunnyRef.current?.pose(beat,undefined,dt,1,{preview:true});
        drumSpin.rotation.y+=dt*0.52;
      }
      const b=drumBounceRef.current;
      const sy=rebound(b,dt);
      const sxz=1+(1-sy)*0.34;
      drumSpin.scale.set(sxz,sy,sxz);
      drumRef.current?.update(dt);
      renderer.render(scene,camera);
    };
    raf=requestAnimationFrame(loop);

    return ()=>{
      cancelAnimationFrame(raf);
      ro.disconnect();
      if(bunnyRef.current){
        scene.remove(bunnyRef.current.root);
        bunnyRef.current.dispose();
        bunnyRef.current=null;
      }
      if(drumRef.current){
        drumRef.current.dispose();
        drumRef.current=null;
      }
      drumGroupRef.current=null;
      sceneRef.current=null;
      surroundings.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  },[]);

  useEffect(()=>{
    const scene=sceneRef.current;
    if(!scene) return;
    const previous=bunnyRef.current;
    if(previous){
      scene.remove(previous.root);
      // 次のもちが描かれてから片づける。先に消すと、着せかえのたびに材質の準備をやり直して止まる
      window.setTimeout(()=>previous.dispose(),200);
    }
    const nextBunny=makeBunny(p,{showMiniDrum:false,close:true});
    nextBunny.root.position.set(-0.76,0,0.1);
    nextBunny.root.scale.setScalar(0.92);
    scene.add(nextBunny.root);
    nextBunny.pose(0,undefined,0,1,{preview:true});
    if(!firstMountRef.current){
      nextBunny.triggerCheer();
    }
    firstMountRef.current=false;
    bunnyRef.current=nextBunny;
  },[p.coat,p.band,p.xp,p.ornament,p.crown,p.legendaryCoat,p.bossWins]);

  useEffect(()=>{
    const group=drumGroupRef.current;
    if(!group) return;
    const previous=drumRef.current;
    if(previous){
      previous.dispose();
    }
    const nextDrum=mountTaiko(group,0.5,{color:p.taikoColor,shape:p.taikoShape});
    drumRef.current=nextDrum;
    if(!firstDrumMountRef.current){
      drumBounceRef.current.drumScaleY=0.92;
      drumBounceRef.current.drumScaleVel=-0.38;
      nextDrum.hit(0,0,0xfde047,1.15);
    }
    firstDrumMountRef.current=false;
  },[p.taikoColor,p.taikoShape]);

  const handleTapPreview=()=>{
    soundEngine.playTaikoDon();
    drumBounceRef.current.drumScaleY=0.91;
    drumBounceRef.current.drumScaleVel=-0.42;
    drumRef.current?.hit(0,0,0xfde047,1.2);
    bunnyRef.current?.triggerCheer();
  };

  return <div className="pet-preview" role="button" tabIndex={0}
    onKeyDown={e=>{if(e.key===' ' || e.key==='Enter'){e.preventDefault(); if(!e.repeat)handleTapPreview()}}} ref={host} onClick={handleTapPreview} title="タップすると 太鼓が鳴って もちが ジャンプするよ！">{failed && <GameIcon name="pet"/>}</div>;
}

function Wardrobe({p,save}:{p:Progress;save:(p:Progress)=>void}) {
  const level=levelOf(p.xp);
  const unlocked=hasMoonRewards(p);
  const curTaikoColor=p.taikoColor??0;
  const curTaikoShape=p.taikoShape??0;
  return <div className="wardrobe">
    <div><Preview p={p}/><b>Lv.{level}　{p.name || 'もち'}</b></div>
    <div>
      <label>うさぎの なまえ <input maxLength={8} value={p.name} placeholder="もち" onChange={e=>save({...p,name:e.target.value})}/></label>
      <fieldset className="moon-rewards">
        <legend><GameIcon name="tsukikage"/> ツキカゲの ごほうび</legend>
        {([['crown','黄金の王冠'],['legendaryCoat','伝説のはっぴ']] as const).map(([key,label])=>
          <button key={key} disabled={!unlocked} aria-pressed={unlocked && !!p[key]}
            onClick={()=>{soundEngine.playUiSelect();save({...p,[key]:!p[key]});}}>
            <GameIcon name={!unlocked?'lock':p[key]?'check':'sparkle'}/> {label}
          </button>)}
        <small>{unlocked?'タップで つけたり はずしたり できるよ！':'ツキカゲに 勝つと もらえるよ！'}</small>
      </fieldset>
      {(['coat','band'] as const).map(key=><fieldset key={key}><legend>{key==='coat'?'はっぴ':'はちまき'}</legend>
        {(key==='coat'?coats:bands).map((color,i)=><button key={color} style={{background:'#'+color}} aria-pressed={p[key]===i && (key!=='coat'||!p.legendaryCoat)}
          disabled={i>=level} aria-label={key==='coat'?['あお','みどり','もも','むらさき','だいだい'][i]+'のはっぴ':['あか','みどり','むらさき','きいろ','こん'][i]+'のはちまき'}
          onClick={()=>{soundEngine.playUiSelect();save({...p,[key]:i,...(key==='coat'?{legendaryCoat:false}:{})});}}>{i>=level?'Lv.'+(i+1):p[key]===i && (key!=='coat'||!p.legendaryCoat)?<GameIcon name="check" label="えらんでいます"/>:''}</button>)}
      </fieldset>)}
      <fieldset className="ornaments"><legend>おまつりかざり</legend>
        {ornaments.map(({label,level:need},i)=><button key={label} disabled={level<need}
          aria-pressed={!p.crown && (p.ornament??0)===i} onClick={()=>{soundEngine.playUiSelect();save({...p,ornament:i,crown:false});}}>
          {label}{level<need && <small> Lv.{need}</small>}</button>)}
      </fieldset>
      <fieldset className="taiko-colors"><legend><GameIcon name="taiko"/> たいこの いろ</legend>
        {taikoColors.map(({id,label,swatch},i)=><button key={id} style={{background:swatch}}
          aria-pressed={curTaikoColor===i} aria-label={label+'のたいこ'} title={label}
          onClick={()=>{soundEngine.playTaikoDon();save({...p,taikoColor:i});}}>
          {curTaikoColor===i?<GameIcon name="check" label="えらんでいます"/>:''}</button>)}
      </fieldset>
      <fieldset className="taiko-shapes"><legend><GameIcon name="taiko"/> たいこの かたち</legend>
        {taikoShapes.map(({id,label},i)=><button key={id} aria-pressed={curTaikoShape===i}
          onClick={()=>{soundEngine.playTaikoDon();save({...p,taikoShape:i});}}>
          {label}</button>)}
      </fieldset>
      <p>{level===5?(unlocked?'ぜんぶ そろったよ！':'色は ぜんぶ そろったよ！'):'あと '+(level*30-p.xp)+' XPで 新しい色がふえるよ！'}</p>
      <small>Lv.2で ジャンプ！　Lv.3で ミニ太鼓、Lv.4で 金のはっぴ！</small>
    </div>
  </div>;
}

const sounds=['タン','タタ','うん'];
function Puzzle({play}:{play:Play}) {
  const [pattern]=useState(()=>{
    const bar=Array.from({length:4},()=>sounds[Math.floor(Math.random()*3)]);
    if (bar.every(v=>v==='うん')) return ['タン','うん','うん','うん'];
    return bar;
  });
  const [answer,setAnswer]=useState<string[]>([]);
  const [checked,check]=useState(false);
  const [beat,setBeat]=useState(-1);
  const [heard,setHeard]=useState(false);
  const timer=useRef(0);
  const alive=useRef(false);
  useEffect(()=>{
    alive.current=true;
    return ()=>{alive.current=false;clearInterval(timer.current);};
  },[]);
  async function listen(notes:string[],demo:boolean) {
    setBeat(0);
    const ctx=await soundEngine.unlock();
    if (!alive.current) return;
    const start=ctx.currentTime+.12;
    let next=0;
    timer.current=window.setInterval(()=>{
      const t=ctx.currentTime-start;
      if(t>=2.6){clearInterval(timer.current);setBeat(-1);if(demo)setHeard(true);return;}
      setBeat(Math.max(0,Math.floor(t/.65)));
      while(next<4 && next*.65<t+.09){
        const when=start+next*.65;
        soundEngine.scheduleMetronomeClick(when,next===0,.45);
        if(notes[next]!=='うん')soundEngine.playTaikoDon(when,true);
        if(notes[next]==='タタ')soundEngine.playTaikoDon(when+.325,true);
        next++;
      }
    },20);
  }
  const busy=beat>=0;
  const ok=checked && answer.join()===pattern.join();
  return <div className="puzzle">
    <h2>きいて ４はくを つくろう</h2>
    <button disabled={busy} onClick={()=>listen(pattern,true)}><GameIcon name="play"/> お手本をきく</button>
    <div className="answer">{pattern.map((v,i)=><b key={i} className={beat===i?'now':''}>{answer[i]||i+1}{checked && (v===answer[i]?' ✓':' △')}</b>)}</div>
    {sounds.map(v=><button key={v} disabled={!heard||busy||answer.length===4} onClick={()=>setAnswer([...answer,v])}>{v}</button>)}
    <div><button disabled={busy||!answer.length} onClick={()=>{setAnswer(answer.slice(0,-1));check(false);}}>１つもどす</button>
      <button disabled={busy||answer.length<4} onClick={()=>listen(answer,false)}><GameIcon name="play"/> じぶん</button>
      <button disabled={busy||answer.length<4} onClick={()=>check(true)}>こたえあわせ</button></div>
    {ok ? <button disabled={busy} onClick={()=>play(listenChart(4,answer))}><GameIcon name="sparkle"/> せいかい！ たたいてみよう</button> :
      checked && <p>△のところを もう一度きいてみよう。</p>}
  </div>;
}

export function Adventure({p,save,tab,go,play,back,furigana,toggle,failed,judgeMode,onJudgeMode}:{
  p:Progress;save:(p:Progress)=>void;tab:Tab;go:(t:Tab)=>void;play:Play;back:()=>void;
  furigana:boolean;toggle:()=>void;failed:boolean;judgeMode?:JudgeMode;onJudgeMode?:(m:JudgeMode)=>void;
}){
  const [puzzle,setPuzzle]=useState(false);
  return <div className={`screen-shell adventure ${tab==="map"?"archipelago":""}`}>
    <HeaderBar furigana={furigana} onToggleFurigana={toggle} onBack={puzzle?()=>setPuzzle(false):back} title="おまつり広場"/>
    <main>
      <div className="xp-line"><b><GameIcon name="pet"/> {p.name||'もち'}　Lv.{levelOf(p.xp)}</b>
        <progress value={p.xp>=120?30:p.xp%30} max={30}/><b>{p.xp} XP</b></div>
      <nav>{tabs.map(([id,label])=><button key={id} aria-pressed={id===tab} onClick={()=>{go(id);setPuzzle(false);}}><GameIcon name={id}/> {label}</button>)}</nav>
      <section>
        {tab==='map' && <Journey p={p} play={play} judgeMode={judgeMode} onJudgeMode={onJudgeMode}/>}
        {tab==='pet' && <Wardrobe p={p} save={save}/>}
        {tab==='daily' && <>
          <h2>きょうのミッション</h2><p>１つできると ＋10 XP！ いつもの曲でも たまるよ。</p>
          {missions(p.day).map(({index,label,total})=><div key={index} className="mission">
            <b><GameIcon name={p.counts[index]>=total?'check':'daily'}/> {label}</b>
            <progress max={total} value={p.counts[index]}/><b>{Math.min(total,p.counts[index])} / {total}</b>
            <button onClick={()=>play(index===4?listenChart(1):PRACTICE_CHARTS[0])}>やってみる</button>
          </div>)}
        </>}
        {tab==='ear' && (puzzle?<Puzzle play={play}/>:<>
          <h2>みみチャレンジ</h2><p>ヒントをへらして まねできるかな？</p>
          <div className="ear-levels">{['おんぷ ＋ ことば ＋ 音','おんぷ ＋ 音','音だけで まねっこ','きいて つくる'].map((v,i)=>
            <button key={v} onClick={()=>i===3?setPuzzle(true):play(listenChart(i+1))}><b>{i+1}</b>{v}　<GameIcon name="play"/></button>)}</div>
        </>)}
      </section>
      <footer>{failed?'このブラウザには きろくを のこせません。':'１回さいごまであそぶと ＋10 XP。きろくは このブラウザに のこるよ。'}</footer>
    </main>
  </div>;
}
