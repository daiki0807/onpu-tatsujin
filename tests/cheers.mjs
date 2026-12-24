import assert from 'node:assert/strict';
import { build } from 'esbuild';

const {outputFiles}=await build({
  stdin:{contents:"export {makeFestivalCheers} from './src/components/festivalCheers';export {PerspectiveCamera} from 'three';",resolveDir:process.cwd()},
  bundle:true,format:'esm',write:false,
});
const {makeFestivalCheers,PerspectiveCamera}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
for(const still of [true,false]){
  for(const aspect of [.48,1,2.1,4]){
    const camera=new PerspectiveCamera(42,aspect,.1,100);
    const cheers=makeFestivalCheers(camera,still);
    assert.equal(camera.children.length,1);
    const mesh=camera.children[0];
    assert.ok(mesh.isInstancedMesh);
    for(const [peak,n] of [[0,0],[9,0],[10,1],[19,1],[20,2],[30,3],[100,3]]){
      for(let i=0;i<30;i++) cheers.update(i/15,peak,1/60);
      assert.equal(mesh.count,n*22);
      assert.ok(mesh.count<=mesh.instanceMatrix.count);
      assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
    }
    const before=mesh.instanceMatrix.array.slice();
    cheers.update(2.25,100,1/60);
    assert.equal(before.every((v,i)=>mesh.instanceMatrix.array[i]===v),still);
    cheers.dispose();
    assert.equal(camera.children.length,0);
  }
}
console.log('Festival cheers: 10/20/30 combo, one mesh, motion preference, disposal OK');
