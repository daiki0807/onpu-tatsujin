import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {Box3, Matrix4, Vector3} from 'three';

for (const [name,width,height] of [['gate',5,4],['stalls',3,2.5]]) {
  const data=readFileSync(new URL('../public/'+name+'.glb',import.meta.url));
  assert.ok(data.length<300*1024, name+' exceeds model budget');
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer,'');
  const meshes=[];
  scene.traverse(o=>{if(o.isMesh) meshes.push(o)});
  assert.equal(meshes.length,1);
  const [{geometry,material}]=meshes;
  assert.ok(!Array.isArray(material));
  assert.equal(geometry.attributes.color.count,geometry.attributes.position.count);
  const bounds=new Box3().setFromObject(scene);
  const size=bounds.getSize(new Vector3());
  assert.ok(Math.abs(size.x-width)<.05 && Math.abs(size.y-height)<.05);
  assert.ok(Math.abs(bounds.min.y)<.05);
  assert.ok(meshes[0].matrixWorld.equals(new Matrix4()));
  console.log(name,data.length,'bytes',size.toArray());
}

// Map lighting is baked into the six meshes. No texture requests per island.
{
  const glb=readFileSync(new URL('../public/map-islands.glb',import.meta.url));
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(glb).buffer,'');
  assert.equal(scene.children.length,6);
  for(let i=0;i<6;i++){
    const island=scene.getObjectByName('Stop'+i);
    assert.ok(island?.isMesh);
    const {geometry,material}=island;
    assert.equal(geometry.attributes.color.count,geometry.attributes.position.count);
    assert.equal(material.map,null);
    geometry.computeBoundingBox();
    assert.ok(geometry.boundingBox.min.y<0 && geometry.boundingBox.max.y>1);
  }
}
