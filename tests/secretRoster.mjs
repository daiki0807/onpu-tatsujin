import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const { outputFiles } = await build({
  stdin:{ contents:`
    export {Adventure} from './src/components/Adventure';
    export {ResultScreen} from './src/components/ResultScreen';
    export {fresh,award} from './src/game/adventure';
    export {guardians} from './src/game/guardians';`, resolveDir:process.cwd() },
  bundle:true, platform:'node', format:'cjs', write:false,
  external:['react','react/jsx-runtime'],
  loader:{'.webp':'empty','.png':'empty','.css':'empty'},
});
const mod={exports:{}};
new Function('module','exports','require',outputFiles[0].text)(mod,mod.exports,createRequire(import.meta.url));
const { Adventure,ResultScreen,fresh,award,guardians }=mod.exports;
const moon=guardians.find(g=>g.finalBoss),lion=guardians.find(g=>g.secretBoss);
const render=(view,props)=>renderToStaticMarkup(React.createElement(view,props));
const map=p=>render(Adventure,{p,tab:'map',furigana:true,failed:false});
const before={...fresh(),cleared:6,bossWins:moon.index};
assert(!map(before).includes('カグラオウ'));
function finish(g,save,won){
  const hits=won?g.total:0;
  const result={chart:g.chart,score:won?100:0,maxScore:100,perfectCount:hits,goodCount:0,missCount:won?0:1,
    maxCombo:hits,holds:[],rests:0,taps:hits,statsByKind:{},fight:{won,hits,skills:won?1:0,ko:!won}};
  const {next,reward}=award(save,result);
  return {next,html:render(ResultScreen,{level:5,adventure:true,result:{...result,reward},furigana:true})};
}
const lose=finish(moon,before,false);
assert(!lose.html.includes('secret-invite')); assert(!map(lose.next).includes('カグラオウ'));
const win=finish(moon,before,true);
assert(win.html.includes('secret-invite') && win.html.includes('カグラオウに いどむ') && win.html.includes('黄金の王冠'));
assert(map(win.next).includes('カグラオウ') && map(win.next).includes('lion-art'));
assert(!finish(moon,win.next,true).html.includes('secret-invite'));
const final=finish(lion,win.next,true);
assert(final.html.includes('獅子神')); assert(!final.html.includes('secret-invite'));
assert(map(final.next).includes('神級クリア'));
console.log('Secret boss hidden/revealed, moon reward, first-win CTA, replay, final map/results OK');
