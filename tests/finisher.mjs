import './helpers/pngBitmap.mjs';
// node tests/finisher.mjs
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';
const {outputFiles}=await build({
  stdin:{contents:`
    export * from './src/game/finisher';
    export {guardians} from './src/game/guardians';
    export {addGuardian} from './src/components/guardianModel';
    export {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
    export {PerspectiveCamera,Texture,Vector3} from 'three';
  `,resolveDir:process.cwd()},
  bundle:true,format:'esm',write:false
});
const {FinisherCharge,CHARGE_MS,IMPACT_MS,FIRE_MS,FULL_HITS,guardians,GLTFLoader,PerspectiveCamera,Texture,Vector3,addGuardian}=
  await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));

const start=73000;
const charge=new FinisherCharge();
assert.equal(charge.deadline,0);
assert.equal(charge.power,0);
assert.ok(charge.tap(start));
assert.equal(charge.deadline,start+6000);
for(let i=1;i<FULL_HITS;i++) assert.ok(charge.tap(start+i*100));
assert.equal(charge.power,1);
assert.ok(charge.tap(start+CHARGE_MS-1));
assert.equal(charge.power,1);
assert.equal(charge.hits,FULL_HITS+1);
assert.equal(charge.tap(start+CHARGE_MS),false);
assert.equal(charge.hits,FULL_HITS+1);
assert.equal(charge.deadline,start+CHARGE_MS);
assert.ok(IMPACT_MS>0 && IMPACT_MS<FIRE_MS);

globalThis.document={baseURI:'https://example.org/'};
const originalFetch=globalThis.fetch;
globalThis.fetch=async (url,...args)=>{
  if(!String(url).startsWith('https://example.org/'))return originalFetch(url,...args);
  const name=new URL(url).pathname.split('/').pop();
  const bytes=readFileSync(new URL('../public/'+name,import.meta.url));
  return {ok:true,arrayBuffer:async()=>Uint8Array.from(bytes).buffer};
};
try {
  for (const {model,chart} of guardians) {
    const bytes=readFileSync(new URL('../public/'+model+'.glb',import.meta.url));
    const camera=new PerspectiveCamera(42,2,.1,100);
    const surroundings=new Texture();
    let failed=false;
    const boss=addGuardian(camera,model,surroundings,()=>{failed=true});
    for(let i=0;i<1000 && !failed && (!boss.actor.loaded() || !boss.actor.propsReady?.());i++){
      await new Promise(resolve=>setTimeout(resolve,5));
    }
    assert.ok(!failed && boss.actor.loaded() && boss.actor.propsReady?.(),model+' real buffered GLB loading');
    const asset={scene:boss.actor.root.children[0]};
    const drum=model==='kaguraou'?{scene:boss.actor.drum.children[0]}:null;
    const face=asset.scene.getObjectByName('Face');
    for (const part of ['EyeL','BrowL','Mouth',...(model==='nobiru'?[]:['EyeR','BrowR'])]) {
      assert.equal(face.getObjectByName(part)?.parent,face,model+' '+part);
    }
    // 質感の値を持ち、頂点のデータを GPU へ二重に送らない
    const sent=new Set();
    asset.scene.traverse(obj=>{
      if(!obj.geometry?.attributes._skin) return;
      if(!obj.isInstancedMesh) assert.equal(obj.material.envMap,surroundings,model+' skin');
      for(const a of Object.values(obj.geometry.attributes)) sent.add((a.data??a).array);
    });
    if(model==='kaguraou'){
      const material=new Set();
      asset.scene.traverse(o=>{if(o.isMesh)material.add(o.material);});
      assert(material.size>=20);
      const textures=[...material].filter(m=>m.map && m.normalMap);assert(textures.length===14);
      assert(textures.every(m=>m.map.image.width===384 && m.normalMap.image.height===384),'V2 original skin resolution');
      assert.ok(boss.actor.drum.getObjectByName('Drum'));
      const triangles=scene=>{let n=0;scene.traverse(o=>{if(o.isMesh)n+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;});return n;};
      assert(triangles(asset.scene)<=61000 && triangles(drum.scene)<=9000,'V2 real-time budgets');
      assert(bytes.length<5.5*1024*1024,'Lossless compressed textures, original 384 resolution');
      assert(boss.actor.propsReady(),'Drum is ready before rendering entrance');
    }else assert.ok(sent.size,model+' has no skin values');
    assert.ok([...sent].reduce((n,a)=>n+a.byteLength,0)<=bytes.length,model+' uploads vertices more than once');
    // 毛並みは毛のあるボスの本体だけに付き、画質の段階を下げると層が減る
    const coats=[];
    boss.actor.root.traverse(o=>{ if(o.isInstancedMesh) coats.push(o); });
    assert.equal(coats.length>0,['tatamaru','dondon','goro','tsukikage'].includes(model),model+' fur');
    assert.equal(new Set(coats).size,new Set(coats.map(o=>o.parent)).size,model+' fur once per part');
    for(const o of coats) {
      let top=o; while(top.parent) { assert.notEqual(top.parent.material?.type,'MeshBasicMaterial'); top=top.parent; }
      for(const a of Object.values(o.geometry.attributes)) assert.ok(sent.has((a.data??a).array),model+' fur shares vertices');
    }
    const full=coats[0]?.count;
    boss.detail(3);
    for(const o of coats) assert.ok(o.count<full/2,model+' fur detail');
    boss.detail(0);
    for(const o of coats) assert.equal(o.count,full);
    const eye=face.getObjectByName('EyeL');
    const orb=model==='ryuga' ? asset.scene.getObjectByName('Orb') : null;
    const rest=orb?.position.clone();
    if(model==='ryuga'){
      assert.ok(orb && rest,'Ryuga must carry a pearl');
      const body=asset.scene.getObjectByName('Body').geometry.attributes;
      // 模様の長さは符号付き16ビットに収める。上限で切れると尾の模様が線になる
      for(let i=0;i<body._spine.count;i++) assert.ok(Math.abs(body._spine.getX(i))<1);
    }
    // Confirm a rhythm hit moves the actual model and the flash restores each material.
    const colors=new Map();
    asset.scene.traverse(obj=>{
      if(obj.material?.emissive) colors.set(obj.material,obj.material.emissive.clone());
    });
    // タコキングの8本の足は個別に動き、付け根の位置はずれない
    const legs=[];
    if(model==='takoking'){
      for(const side of ['Left','Right']) for(let i=0;i<4;i++){
        const leg=boss.actor.parts[side+i];
        assert.ok(leg?.isMesh,side+i);
        legs.push({leg,root:leg.position.clone(),angles:new Set()});
      }
      assert.equal(new Set(legs.map(({leg})=>leg)).size,8);
    }
    const originalNow=performance.now;
    try {
      let now=1000;
      performance.now=()=>now;
      const pose=()=>boss.pose(4.62,undefined,1000,false,false);
      pose();
      assert.ok([...colors].some(([mat,c])=>mat.emissive.r>c.r),model+' flash');
      now+=60;
      pose();
      assert.ok(boss.actor.root.position.z < -4.1,model+' recoil');
      now+=300;
      pose();
      assert.equal(boss.actor.root.position.z,-4,model+' recover');
      for(const [mat,c] of colors) assert.ok(mat.emissive.equals(c),model+' restore');
    } finally {
      performance.now=originalNow;
    }
    // 分身の術の間も、毛並みの有無に関係なく動く
    for(let i=0;i<30;i++) boss.pose(5+i/60,undefined,-1000,false,true);
    let blink=false;
    for(let i=0;i<600;i++) {
      if (i===300) camera.aspect=.75;
      const fireAge=i<444?-1:(i-444)/60;
      const beat=Math.min(chart.totalBeats,i/8);
      boss.pose(beat,undefined,-1000,fireAge>=0,false,1/60,Math.max(0,(i-384)/60),fireAge);
      if(orb){
        assert.equal(orb.position.x,rest.x);
        assert.ok(Math.abs(orb.position.y-rest.y)<=.04501);
        assert.ok(orb.position.z>=rest.z && orb.position.z<=rest.z+.13001);
        assert.ok(face.rotation.y<-.45 && face.rotation.y>-1.2,'Ryuga head turn must not accumulate');
      }
      for(const {leg,root,angles} of legs){
        assert.ok(leg.position.equals(root));
        angles.add(leg.rotation.z.toFixed(3));
      }
      camera.updateMatrixWorld(true);
      asset.scene.traverse(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite),model+' '+o.name));
      if (eye.scale.y<.2) blink=true;
    }
    for(const {leg,angles} of legs) assert.ok(angles.size>10,leg.name+' motion');
    assert.ok(blink,model+' blink');
    // 変身して大きくなっても、腕・角・雷太鼓が画面の右と上からはみ出さない
    if(['dondon','nobiru','goro','kaguraou'].includes(model)) for(const aspect of [.75,1,1.3,1.44,1.78,2.2]){
      camera.aspect=aspect; camera.updateProjectionMatrix();
      const point=new Vector3(); let right=0,top=0;
      for(let i=0;i<220;i++){
        boss.pose(i/6,undefined,-1000,false,false,1/12,0,-1,1,true);
        if(i<50) continue; // 変身が終わるまで待つ
        camera.updateMatrixWorld(true);
        asset.scene.traverse(o=>{
          if(!o.isMesh || o.isInstancedMesh || (model!=='kaguraou' && !o.geometry.attributes._skin)) return;
          const at=o.geometry.attributes.position;
          for(let j=0;j<at.count;j+=37){
            point.fromBufferAttribute(at,j).applyMatrix4(o.matrixWorld).project(camera);
            right=Math.max(right,point.x); top=Math.max(top,point.y);
          }
        });
      }
      assert.ok(right<1.015 && top<1.005,model+' fits '+aspect+': '+right.toFixed(3)+' '+top.toFixed(3));
    }
    boss.close();
  }
} finally {
  globalThis.fetch=originalFetch;
}
console.log('Finisher timing, overflow, face rigs, blink and pose matrices OK');
