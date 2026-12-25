// Lossless texture compression and silhouette-aware mesh optimization of approved V2 exports.
// Usage: node tools/optimize-kaguraou.mjs input.glb output.glb
import {readFileSync,writeFileSync,mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {MeshoptSimplifier as meshopt} from 'three/examples/jsm/libs/meshopt_simplifier.module.js';

const [src,out]=process.argv.slice(2);
if(!src || !out || src===out)throw Error('Specify source and distinct output');
await meshopt.ready;
const original=readFileSync(src),jsonBytes=original.readUInt32LE(12),doc=JSON.parse(original.subarray(20,20+jsonBytes));
const bin=original.subarray(28+jsonBytes);
const views=doc.bufferViews,acc=doc.accessors;
const blobs=new Map();
function viewBytes(i){const v=views[i],off=v.byteOffset??0;return bin.subarray(off,off+v.byteLength)}
function vals(i){
  const a=acc[i],v=views[a.bufferView],b=viewBytes(a.bufferView),off=a.byteOffset??0;
  const num={SCALAR:1,VEC2:2,VEC3:3}[a.type];
  if(v.byteStride || a.sparse || !num || ![5123,5126].includes(a.componentType))throw Error('Unexpected V2 accessor');
  const ty=a.componentType===5123?Uint16Array:Float32Array;
  const arr=new ty(a.count*num),br=b.subarray(off,off+arr.byteLength);
  new Uint8Array(arr.buffer).set(br);
  return arr;
}
function replace(i,arr,dim){
  const a=acc[i];blobs.set(a.bufferView,Buffer.from(arr.buffer,arr.byteOffset,arr.byteLength));
  a.count=arr.length/dim;a.byteOffset=0;
  if(a.min || a.max){
    a.min=Array(dim).fill(Infinity);a.max=Array(dim).fill(-Infinity);
    for(let j=0;j<arr.length;j++){a.min[j%dim]=Math.min(a.min[j%dim],arr[j]);a.max[j%dim]=Math.max(a.max[j%dim],arr[j]);}
  }
}
let before=0,after=0,maxError=0;
for(const n of doc.nodes){
  if(n.mesh===undefined)continue;
  for(const p of doc.meshes[n.mesh].primitives){
    const idx=vals(p.indices),a=p.attributes,nrm=vals(a.NORMAL),uv=vals(a.TEXCOORD_0),pos=vals(a.POSITION);
    before+=idx.length/3;
    const face=n.name==='Face',detail=/^(Eye|Brow|Mouth)/.test(n.name),count=pos.length/3;
    // Keep face details/edges, including all eyes, brows and mouth, unchanged.
    if(detail || idx.length<300){after+=idx.length/3;continue;}
    const features=new Float32Array(count*5);
    for(let j=0;j<count;j++){
      features.set(nrm.subarray(j*3,j*3+3),j*5);
      features.set(uv.subarray(j*2,j*2+2),j*5+3);
    }
    const target=Math.max(3,3*Math.floor(idx.length/3*(face?.68:.46)));
    const [optimized,error]=meshopt.simplifyWithAttributes(idx,pos,3,features,5,[.40,.40,.40,.32,.32],null,target,face?.004:.006,['LockBorder']);
    maxError=Math.max(maxError,error);
    const remap=new Map(),positions=[],normals=[],uvs=[],indices=new Uint16Array(optimized.length);
    optimized.forEach((old,i)=>{
      if(!remap.has(old)){
        remap.set(old,remap.size);
        positions.push(...pos.subarray(old*3,old*3+3));
        normals.push(...nrm.subarray(old*3,old*3+3));
        uvs.push(...uv.subarray(old*2,old*2+2));
      }
      indices[i]=remap.get(old);
    });
    replace(p.indices,indices,1);
    replace(a.POSITION,Float32Array.from(positions),3);replace(a.NORMAL,Float32Array.from(normals),3);replace(a.TEXCOORD_0,Float32Array.from(uvs),2);
    after+=indices.length/3;
  }
}

const scratch=mkdtempSync(join(tmpdir(),'kaguraou-encode-'));
const lossless=new Set();
let pngSize=0,imageSize=0;
for(const [i,image] of doc.images.entries()){
  const data=viewBytes(image.bufferView);pngSize+=data.length;
  const input=join(scratch,i+'.png'),output=join(scratch,i+'.webp');
  writeFileSync(input,data);
  execFileSync('cwebp',['-lossless','-exact','-m','4','-quiet',input,'-o',output]);
  const webp=readFileSync(output);
  if(webp.length<data.length){
    blobs.set(image.bufferView,webp);image.mimeType='image/webp';lossless.add(i);imageSize+=webp.length;
  }else imageSize+=data.length;
}
if(lossless.size){
  doc.extensionsUsed=[...new Set([...(doc.extensionsUsed??[]),'EXT_texture_webp'])];
  doc.extensionsRequired=[...new Set([...(doc.extensionsRequired??[]),'EXT_texture_webp'])];
  for(const texture of doc.textures){
    if(lossless.has(texture.source)){
      texture.extensions={...texture.extensions,EXT_texture_webp:{source:texture.source}};
      delete texture.source;
    }
  }
}
const chunks=[];let offset=0;
for(const [i,view] of views.entries()){
  const b=blobs.get(i)??viewBytes(i);
  chunks.push(b);view.byteOffset=offset;view.byteLength=b.length;offset+=b.length;
  const pad=(4-offset%4)%4;if(pad){chunks.push(Buffer.alloc(pad));offset+=pad}
}
doc.buffers[0].byteLength=offset;
const text=Buffer.from(JSON.stringify(doc)),j=Buffer.concat([text,Buffer.alloc((4-text.length%4)%4,0x20)]),b=Buffer.concat(chunks);
const h=Buffer.alloc(20),bh=Buffer.alloc(8);
h.write('glTF');h.writeUInt32LE(2,4);h.writeUInt32LE(28+j.length+b.length,8);h.writeUInt32LE(j.length,12);h.write('JSON',16);
bh.writeUInt32LE(b.length,0);bh.write('BIN\0',4);
writeFileSync(out,Buffer.concat([h,j,bh,b]));
console.log(JSON.stringify({src,out,triangles:[before,after],maxError,bytes:[original.length,28+j.length+b.length],textureBytes:[pngSize,imageSize],losslessWebP:lossless.size}));
