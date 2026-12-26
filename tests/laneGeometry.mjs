// Verify the actual rendered SVG and CSS geometry at each note's attack and span end.
// node tests/laneGeometry.mjs --chrome    runs Chrome DPR 1/2 at PC and mobile sizes.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const {outputFiles}=await build({
  stdin:{contents:`
    import React from 'react';
    import {renderToStaticMarkup} from 'react-dom/server.browser';
    import {RhythmLane} from './src/components/RhythmLane';
    import {NoteSvg} from './src/components/NoteSvg';
    const kinds=['quarter','eighth_single','eighth_pair','sixteenth_quad','half','dotted_half','whole','dotted_quarter','quarter_rest','half_rest','eighth_rest'];
    const lengths=[1,.5,1,1,2,3,4,1.5,1,2,.5];
    function visual(kind,beat,i,teacher=false) {
      const n=kinds.indexOf(kind);
      return {kind,action:kind.includes('rest')?'rest':n>=4&&n<=7?'hold':'tap',
        id:'n'+i,startBeat:beat,durationBeats:lengths[n],guideText:'',isTeacher:teacher,targetIds:['t'+i]};
    }
    export function makeLane(kind,pxPerBeat,mobile,compact=false) {
      const v=visual(kind,1,1);
      const prev=visual('sixteenth_quad',0,0), next=visual('quarter',1+v.durationBeats,2);
      // Adjacent next note checks the end marker remains visible above its badge.
      const items=compact?[prev,v,next]:[v,next];
      return renderToStaticMarkup(<section data-kind={kind} data-compact={compact} data-beatpx={pxPerBeat} data-duration={v.durationBeats}>
        <RhythmLane scrollWorldRef={{current:null}} laneFxRef={{current:null}} timingWindowRef={{current:null}}
          visuals={items} targetMap={new Map(items.map(i=>[i.targetIds[0],{status:'pending'}]))}
          totalBeats={16} visibleBeat={0} pxPerBeat={pxPerBeat} judgeLineX={mobile?64:114}
          showGuide isHoldingInput={false} isMobileLayout={mobile} renderTick={0}/>
      </section>);
    }
    export const icons=kinds.map(kind=>[kind,renderToStaticMarkup(<NoteSvg kind={kind} />)]);
    export {kinds,lengths};
  `,resolveDir:process.cwd(),loader:'tsx'},
  bundle:true,format:'esm',platform:'browser',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},
  loader:{'.webp':'dataurl','.png':'dataurl'},write:false
});
const {makeLane,kinds,lengths,icons}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
const almost=(actual,expected,label,tolerance=1e-5)=>assert.ok(Math.abs(actual-expected)<=tolerance,`${label}: ${actual}, expected ${expected}`);
const heads={quarter:28,eighth_single:25,half:28,dotted_half:24,whole:32,dotted_quarter:24};
// The reference icons used off the play lane keep their original engraving.
for(const [kind,markup] of icons) if(heads[kind]!==undefined) assert.match(markup,/viewBox="0 0 64 64"/,kind);

for(const [p,mob] of [[126,true],[144,true],[180,false]]) for(const compact of [false,true]) {
  for(const [i,kind] of kinds.entries()) {
    const html=makeLane(kind,p,mob,compact);
    const x=(mob?64:114)+p;
    const s=html.slice(html.indexOf(`left:${x}px`,html.indexOf('class="lane-note-anchor'))); // begin tested note
    if(heads[kind]!==undefined) {
      const vb=s.match(/<svg[^>]*viewBox="(-?\d+) 0 64 64"/);
      assert.ok(vb,kind+' svg');
      almost(Number(vb[1])+32,heads[kind],kind+' centered head');
    }
    if(['half','dotted_half','whole','dotted_quarter','half_rest'].includes(kind)) {
      const expected=lengths[i]*p;
      const tail=s.match(/<div class="(?:hold|rest)-tail-bar[^"]*" style="width:([\d.]+)px/);
      const marker=s.match(/class="lane-span-end (?:hold|rest)-span-end"[^>]*style="left:([\d.]+)px/);
      assert.ok(tail&&marker,kind+' tail/marker');
      almost(Number(tail[1]),expected,kind+' tail');
      almost(Number(marker[1]),expected,kind+' end marker');
    }
  }
}
console.log('Lane geometry markup: 11 kinds × 3 spacings × compact/normal; reference icons unchanged.');

if(process.argv.includes('--chrome')) {
  const chrome=process.env.CHROME_PATH||[
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser'
  ].find(existsSync);
  assert.ok(chrome,'Chrome not found: set CHROME_PATH');
  const dir=mkdtempSync(join(tmpdir(),'onpu-lane-test-'));
  const css=['global.css','battle.css','rhythmFeedback.css'].map(f=>readFileSync(join('src/styles',f),'utf8')).join('\n');
  for(const [name,width,height,p,mobile,dpr] of [
    ['phone-portrait',390,844,144,true,2],['phone-landscape',844,390,126,true,2],['desktop',1280,800,180,false,1]
  ]) {
    const rows=kinds.map(kind=>[false,true].map(compact=>makeLane(kind,p,mobile,compact))).flat().join('\n');
    const page=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style>
      <div class="game-screen boss-game" style="display:block;height:auto;overflow:visible">${rows}</div><pre id="data"></pre>
      <script>
      const centerX=r=>r.left+r.width/2;
      const data=Array.from(document.querySelectorAll('section')).map(section=>{
        const {kind,compact,beatpx,duration}=section.dataset,p=+beatpx,world=section.querySelector('.lane-scroll-world');
        const targetLine=section.querySelector('.judge-center-line'),guide=section.querySelector('.judge-window-guide');
        const hidden=getComputedStyle(guide).display==='none';
        guide.dataset.active='true';guide.style.setProperty('--good-width','70px');guide.style.setProperty('--perfect-width','30px');
        const win=Array.from(guide.children).map(g=>[centerX(g.getBoundingClientRect()),g.getBoundingClientRect().width]);
        const track=section.querySelector('.lane-track'),targetX=centerX(targetLine.getBoundingClientRect());
        const ring=section.querySelector('.judge-circle').getBoundingClientRect(),targetY=ring.top+ring.height/2;
        // Actual transform used by the running lane. The tested note has its first attack exactly on the line.
        world.style.transform='translate3d('+(-p)+'px,0,0)';
        const anchors=world.querySelectorAll('.lane-note-anchor');
        const anchor=anchors[compact==='true'?1:0],next=anchors[compact==='true'?2:1];
        const badge=anchor.querySelector('.note-circle-badge,.note-rest-capsule');
        const heads=Array.from(anchor.querySelectorAll('ellipse')).map(e=>new DOMPoint(e.cx.baseVal.value,e.cy.baseVal.value).matrixTransform(e.getScreenCTM()).x);
        const circles=Array.from(anchor.querySelectorAll(':scope > svg circle')).map(e=>new DOMPoint(e.cx.baseVal.value,e.cy.baseVal.value).matrixTransform(e.getScreenCTM()));
        const step=kind==='eighth_pair'?0.5:kind==='sixteenth_quad'?0.25:kind==='whole'?0:0;
        const tail=anchor.querySelector('.hold-tail-bar,.rest-tail-bar'),marker=anchor.querySelector('.lane-span-end');
        const m=marker?.getBoundingClientRect(),nextBadge=next.querySelector('.note-circle-badge').getBoundingClientRect();
        return {kind,compact,hidden,guide:win.map(([x,w])=>[x-targetX,w]),targetX,
          badge:badge?centerX(badge.getBoundingClientRect())-targetX:null,
          circleYs:circles.map(c=>c.y-targetY),
          heads:heads.map((x,i)=>x-targetX-i*p*step),
          tail:tail?tail.getBoundingClientRect().right-targetX-duration*p:null,
          marker:m?centerX(m)-targetX-duration*p:null,
          markerClear:m?nextBadge.top-m.bottom:null,
          markerInTrack:m?m.top-track.getBoundingClientRect().top:null};
      });
      document.querySelector('#data').textContent=JSON.stringify(data);
      </script>`;
    const filename=join(dir,name+'.html');writeFileSync(filename,page);
    const args=['--headless=new','--disable-gpu','--disable-default-apps','--disable-background-networking',
      '--disable-component-update','--disable-sync','--disable-extensions','--no-first-run','--no-default-browser-check',
      '--user-data-dir='+join(dir,'chrome-'+name),'--window-size='+width+','+height,
      '--force-device-scale-factor='+dpr,'--dump-dom','file://'+filename];
    const res=spawnSync(chrome,args,{encoding:'utf8',timeout:45000,maxBuffer:20*1024*1024});
    assert.equal(res.status,0,res.error?.message||res.stderr);
    const data=JSON.parse(res.stdout.match(/<pre id="data">([^<]*)<\/pre>/)[1]);
    for(const r of data) {
      const t=name+' '+r.kind+' compact='+r.compact;
      if(r.badge!==null) almost(r.badge,0,t+' badge',.05);
      for(const x of r.heads) almost(x,0,t+' head',.05);
      for(const y of r.circleYs) almost(y,0,t+' beamed badge y',.05);
      if(r.tail!==null) almost(r.tail,0,t+' tail',.05);
      if(r.marker!==null) {
        almost(r.marker,0,t+' marker',.05);
        assert.ok(r.markerClear>=0,t+' marker overlaps next note');
        assert.ok(r.markerInTrack>=0,t+' marker beyond track');
      }
      assert.ok(r.hidden,t+' inactive guide visible');
      for(const [j,[x,w]] of r.guide.entries()) {
        almost(x,0,t+' guide center',.05);
        almost(w,j===0?70:30,t+' guide width',.05);
      }
    }
    console.log(name+': '+data.length+' note layouts, head/badge/tail/marker/guide within 0.05 CSS px; markers clear of following note.');
    const shot=spawnSync(chrome,args.filter(a=>a!=='--dump-dom').map(a=>a.startsWith('--window-size=')?'--window-size='+width+',850':a).slice(0,-1).concat(['--screenshot='+join(dir,name+'.png'),'file://'+filename]),{encoding:'utf8',timeout:45000});
    assert.equal(shot.status,0,shot.error?.message||shot.stderr);
  }
  console.log('Chrome test screenshots:',dir);
}
