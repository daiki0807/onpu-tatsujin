// Run with node tests/ownerPass.mjs. 先生用リンクの照合と、全開放の保存・読み戻し。
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { build } from 'esbuild';
const {outputFiles}=await build({
  stdin:{contents:"export * from './src/game/ownerPass'; export * from './src/game/adventure'; export {guardians,canBattle} from './src/game/guardians'",resolveDir:process.cwd()},
  bundle:true,format:'esm',write:false
});
const {isOwnerLink,openAll,fresh,loadProgress,storeKey,levelOf,hasMoonRewards,ornaments,stops,guardians,canBattle}=
  await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));

const hash=createHash('sha256').update('test-code').digest('hex');
assert.equal(await isOwnerLink('#open=test-code',hash),true);
for (const bad of ['','#','#open=','#open=wrong','#other=test-code']) assert.equal(await isOwnerLink(bad,hash),false);
assert.equal(await isOwnerLink('#open=test-code'),false);

const opened=openAll({...fresh(),name:'ゆき',taikoShape:2});
assert.equal(opened.cleared,stops.length);
assert.ok(guardians.every(g=>canBattle(g.index,opened)));
assert.ok(hasMoonRewards(opened));
assert.ok(ornaments.every(o=>o.level<=levelOf(opened.xp)));
assert.equal(openAll({...fresh(),xp:999}).xp,999);

// 保存した全開放が、次に開いたときの検証で巻き戻されない。
const store={[storeKey]:JSON.stringify(opened)};
globalThis.localStorage={getItem:k=>store[k]??null};
assert.deepEqual(loadProgress(),opened);
console.log('owner pass: ok');
