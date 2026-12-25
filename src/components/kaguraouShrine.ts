import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** 陰の神楽殿：黒い瓦、漆黒の柱、金の小口と赤く灯る格子窓。 */
export function makeKaguraouShrine(){
  const solids:THREE.BufferGeometry[]=[], lights:THREE.BufferGeometry[]=[];
  const obsidian=0x252337, iron=0x403849, lacquer=0x631c31, gold=0xa66b3b;
  const c=new THREE.Color();
  function append(g:THREE.BufferGeometry,color:number,x=0,y=0,z=0,list=solids){
    g.translate(x,y,z);
    g.deleteAttribute('uv');
    c.setHex(color);
    const rgb=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<rgb.length;i+=3)c.toArray(rgb,i);
    g.setAttribute('color',new THREE.BufferAttribute(rgb,3));
    list.push(g);
  }
  const box=(x:number,y:number,z:number,w:number,h:number,d:number,color:number,list=solids)=>append(new THREE.BoxGeometry(w,h,d),color,x,y,z,list);
  const pillar=(x:number,z:number,y:number,h:number,r:number)=>append(new THREE.CylinderGeometry(r*.9,r,h,8),obsidian,x,y,z);
  function roof(w:number,d:number,y:number,rise:number){
    // 瓦屋根の棟から軒へ。軒先と四隅の反りを残した低負荷の曲面。
    const ny=8,nx=16,pos:number[]=[],tri:number[]=[];
    for(let i=0;i<=nx;i++){
      const x=(i/nx-.5)*w,u=Math.abs(x/w*2);
      for(let j=0;j<=ny;j++){
        const v=(j/ny-.5)*2,z=v*d/2;
        const h=rise*(1-Math.abs(v))**1.45 + .17*Math.abs(v)**6 + .42*u**5;
        pos.push(x,y+h,z);
      }
    }
    for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
      const a=i*(ny+1)+j,b=a+ny+1;tri.push(a,a+1,b,b,a+1,b+1);
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(tri);g.computeVertexNormals();
    append(g,obsidian);
    for(const sign of [-1,1]){
      for(let i=0;i<nx;i++){
        const x=(i/nx-.5)*w,v=((i+1)/nx-.5)*w;
        const y0=y+.17+.42*Math.abs(x/w*2)**5,y1=y+.17+.42*Math.abs(v/w*2)**5;
        const edge=new THREE.BoxGeometry(Math.hypot(v-x,y1-y0),.11,.16);
        edge.rotateZ(Math.atan2(y1-y0,v-x));
        append(edge,lacquer,(x+v)/2,(y0+y1)/2,sign*d/2);
      }
    }
    box(0,y+rise+.045,0,w*.78,.12,.23,gold);
    for(const sign of [-1,1]){
      const horn=new THREE.BoxGeometry(.58,.10,.25);
      horn.rotateZ(sign*.45);
      append(horn,gold,sign*w*.40,y+rise+.17,0);
    }
  }
  // 境内へ続く階段と、奥行きのある柱列。
  box(0,.13,0,10.5,.26,6.1,iron);
  for(let i=0;i<4;i++)box(0,.07+i*.13,3.28-i*.57,4.4,.14,.74,obsidian);
  box(0,.39,0,9.8,.40,5.65,obsidian);
  box(0,.54,0,9.86,.065,5.7,lacquer);
  box(0,2.5,-1.4,8.6,4.03,2.2,0x1b1828);
  for(const z of [-1.8,1.88])for(const x of [-4.4,-2.3,0,2.3,4.4]){
    pillar(x,z,2.18,3.4,.21);
    box(x,.60,z,.62,.22,.62,iron);
    box(x,3.76,z,.60,.24,.60,lacquer);
    box(x,3.91,z,.67,.08,.67,gold);
  }
  box(0,4.02,0,10.1,.32,4.9,lacquer);
  box(0,4.19,0,10.5,.12,5.2,gold);
  roof(11.4,6.5,4.22,1.8);
  box(0,5.67,0,6.8,1.5,3.35,0x2b202f);
  box(0,6.39,0,7.2,.28,3.7,lacquer);
  roof(8.8,5.1,6.51,1.34);
  box(0,7.64,0,4.9,.7,2.2,0x271c2c);
  roof(6.4,3.7,8.01,.92);
  append(new THREE.ConeGeometry(.30,1.12,8),gold,0,9.34,0);
  // 奥の格子窓と、柱に赤い漆の面。
  for(const x of [-3.35,-1.7,1.7,3.35]){
    box(x,1.99,-.255,1.24,2.3,.065,0xa52436,lights);
    for(const dx of [-.51,-.255,0,.255,.51])box(x+dx,1.99,-.19,.055,2.34,.13,obsidian);
    for(const y of [.92,1.64,2.36,3.08])box(x,y,-.19,1.22,.07,.13,obsidian);
  }
  for(const x of [-1.8,1.8]){
    box(x,5.93,1.72,1.1,.76,.055,0xb53545,lights);
    for(const dx of [-.38,0,.38])box(x+dx,5.93,1.79,.07,.8,.13,obsidian);
  }
  const solid=mergeGeometries(solids)!,lit=mergeGeometries(lights)!;
  for(const g of [...solids,...lights])g.dispose();
  return {solid,lit};
}
