import * as THREE from 'three';

// A single batch for planks, railings and the illuminated posts of all five bridges.
export function islandBridges(target:number){
  const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial({roughness:.89}),500);
  const pose=new THREE.Object3D();
  const tint=new THREE.Color();
  const p=new THREE.Vector3(), q=new THREE.Vector3();
  const lights:number[]=[];
  function build(nodes:THREE.Vector3[]){
    let slot=0;
    lights.length=0;
    for(let i=1;i<nodes.length;i++){
      const a=nodes[i-1], b=nodes[i], bend=a.z!==b.z;
      const steps=bend?34:12;
      const rail=i<=target ? 0xf03d17 : 0x903322;
      function at(t:number,out:THREE.Vector3){
        const u=bend ? .132+t*.736 : .29+t*.42;
        out.lerpVectors(a,b,u);
        if(bend) out.x+=Math.sign(b.x)*2.64*Math.sin(u*Math.PI);
        out.y=-.1+.17*Math.sin(t*Math.PI);
      }
      function beam(x:number,y:number,z:number,w:number,h:number,d:number,angle:number,color:number){
        pose.position.set(x,y,z);
        pose.scale.set(w,h,d);
        pose.rotation.y=angle;
        pose.updateMatrix();
        mesh.setMatrixAt(slot,pose.matrix);
        mesh.setColorAt(slot++,tint.setHex(color));
      }
      for(let j=0;j<steps;j++){
        at(j/steps,p); at((j+1)/steps,q);
        const yaw=Math.atan2(q.x-p.x,q.z-p.z);
        const len=p.distanceTo(q);
        const x=(p.x+q.x)/2,y=(p.y+q.y)/2,z=(p.z+q.z)/2;
        beam(x,y,z,.46,.086,len*.97,yaw,j%2?0xb77242:0xdf9758);
        for(const side of [-1,1]){
          const X=x+side*.21*Math.cos(yaw), Z=z-side*.21*Math.sin(yaw);
          beam(X,y+.15,Z,.042,.054,len*1.18,yaw,rail);
          if(j%4===1){
            beam(X,y-.31,Z,.10,.62,.10,yaw,0x462034);
            beam(X,y+.03,Z,.074,.43,.074,yaw,rail);
            beam(X,y+.25,Z,.096,.07,.096,yaw,i<=target?0xffdb64:0xd69b6c);
            if(j%8===1 && side===1) lights.push(X,y+.28,Z);
          }
        }
      }
    }
    mesh.count=slot;
    mesh.instanceMatrix.needsUpdate=true;
    mesh.instanceColor!.needsUpdate=true;
    mesh.computeBoundingSphere();
  }
  return {mesh,lights,build,dispose(){
    mesh.geometry.dispose();
    mesh.material.dispose();
    mesh.dispose();
  }};
}

export function festivalLights(){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=64;
  const ctx=canvas.getContext('2d')!;
  const gradient=ctx.createRadialGradient(32,32,0,32,32,32);
  gradient.addColorStop(0,'#fff6aa');
  gradient.addColorStop(.12,'#ffcb57bb');
  gradient.addColorStop(.35,'#ff892844');
  gradient.addColorStop(1,'#ff591000');
  ctx.fillStyle=gradient;
  ctx.fillRect(0,0,64,64);
  const texture=new THREE.CanvasTexture(canvas);
  const material=new THREE.PointsMaterial({map:texture,transparent:true,depthWrite:false,
    blending:THREE.AdditiveBlending,sizeAttenuation:false});
  const geo=new THREE.BufferGeometry();
  const positions=new THREE.Float32BufferAttribute(new Float32Array(48*3),3);
  geo.setAttribute('position',positions);
  const points=new THREE.Points(geo,material);
  function layout(nodes:THREE.Vector3[],lights:number[],scale:number){
    const coords=[...lights];
    function lamp(i:number,x:number,y:number,z:number){
      coords.push(nodes[i].x+x,y,nodes[i].z+z);
    }
    for(const sign of [-1,1]){
      lamp(0,sign*.99,.95,.71);
      lamp(2,sign*.66,.56,1.09);
      lamp(3,sign*.99,.93,-.04);
    }
    for(let i=-5;i<=5;i++){
      const x=i*.32;
      lamp(1,x,1.36+.19*x*x,.66);
    }
    material.size=scale*.75;
    positions.array.set(coords);
    positions.needsUpdate=true;
    geo.setDrawRange(0,coords.length/3);
    geo.computeBoundingSphere();
  }
  return {points,layout,dispose(){texture.dispose();material.dispose();geo.dispose()}};
}
