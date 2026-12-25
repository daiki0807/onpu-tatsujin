import assert from 'node:assert/strict';
import {build} from 'esbuild';

const {outputFiles}=await build({stdin:{contents:`
export {makeKaguraouShrine} from './src/components/kaguraouShrine';
export {arenas} from './src/components/arenaLooks';
`,resolveDir:process.cwd()},bundle:true,format:'esm',write:false});
const {makeKaguraouShrine,arenas}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
const {solid,lit}=makeKaguraouShrine();
for(const g of [solid,lit]){
  assert.ok(g.index.count>0 && g.index.count%3===0);
  for(const a of Object.values(g.attributes)) assert.ok(a.array.every(Number.isFinite));
  assert.equal(g.attributes.color.count,g.attributes.position.count);
  assert.equal(g.attributes.normal.count,g.attributes.position.count);
  g.computeBoundingBox();
}
assert(solid.boundingBox.max.y>9);
assert(solid.boundingBox.min.x<-5 && solid.boundingBox.max.x>5);
assert((solid.index.count+lit.index.count)/3<4000,'Keep the shrine affordable for a tablet');
assert.deepEqual(Object.entries(arenas).filter(([,a])=>a.disc.eclipse).map(([k])=>k),['kaguraou']);
assert.equal(arenas.kaguraou.floor.kind,'stone');
assert.equal(arenas.kaguraou.lamps.kind,'brazier');
console.log('Kaguraou dark shrine: merged vertices, finite geometry, dark stage exclusivity OK');
