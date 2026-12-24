import * as THREE from 'three';

// Three little daruma, their raised fans and the shadows at their feet share a single draw.
export function makeFestivalCheers(camera: THREE.PerspectiveCamera, still: boolean) {
  const group = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 10, 7), new THREE.MeshLambertMaterial(), 66);
  // Prepare the instance-color shader before the first milestone.
  group.setColorAt(0,new THREE.Color(0xe8352d));
  group.count=0;
  group.frustumCulled=false;
  group.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  camera.add(group);
  const palette = [0xe8352d,0x1ba69c,0x5637be];
  const dark = 0x28152a, ivory=0xffedc7, gold=0xffc443;
  const local=new THREE.Object3D(), actor=new THREE.Object3D(), dye=new THREE.Color();
  const appear=[0,0,0];
  let slot=0, painted=0;
  function ball(color:number,x:number,y:number,z:number,w:number,h:number,d:number,tilt=0) {
    local.position.set(x,y,z);
    local.scale.set(w,h,d);
    local.rotation.z=tilt;
    local.updateMatrix();
    local.matrix.premultiply(actor.matrix);
    group.setMatrixAt(slot,local.matrix);
    if (slot>=painted) group.setColorAt(slot,dye.setHex(color));
    slot++;
  }

  return {
    update(beat:number,peak:number,dt:number) {
      // Camera-space positions in fractions of frame height. Keep the drum clear in portrait.
      const n=Math.min(3,Math.floor(peak/10));
      if(!n) return;
      const a=camera.aspect, size=Math.min(.046,a*.059), depth=3.3;
      const height=2*depth*Math.tan(camera.fov*Math.PI/360);
      const bottom=.121;
      slot=0;
      for(let i=0;i<n;i++){
        appear[i]=still ? 1 : Math.min(1,appear[i]+dt*2.8);
        const rise=THREE.MathUtils.smoothstep(appear[i],0,1);
        const phase=still ? 0 : (beat-i*.11)*Math.PI*2;
        const jump=.5-.5*Math.cos(phase);
        const x=(.479*a-size*(1.4+i*2.48))*height;
        const base=(bottom-.5-(1-rise)*size*4)*height;
        const r=size*height;
        actor.position.set(x,base,-depth);
        actor.rotation.set(0,0,0);
        actor.scale.setScalar(r);
        actor.updateMatrix();
        ball(0x311b30,0,0,0,1.1,.14,.48);
        actor.position.y+=r*(1.03+.46*jump);
        actor.rotation.set(.045,-Math.atan(.27*a),.13*Math.sin(phase));
        actor.updateMatrix();
        const coat=palette[i];
        ball(coat,0,0,0,1,1.07,.84);
        ball(ivory,0,.13,.41,.86,.73,.57);
        ball(gold,0,-.71,.54,.32,.23,.16);
        ball(0xab3034,0,-.71,.68,.16,.14,.045);
        ball(dark,0,-.12,.99,.15,.14,.055);
        for(let side=-1;side<=1;side+=2) {
          ball(dark,side*.3,.23,.94,.098,.165,.069);
          ball(ivory,side*.32,.30,1,.035,.05,.03);
          ball(dark,side*.32,.49,.88,.21,.06,.05,side*.32);
          ball(0xfd7860,side*.55,-.06,.85,.14,.09,.05);
          const lift=.38+side*.42*Math.sin(phase)+.42*jump;
          ball(coat,side*.94,lift-.42,.28,.21,.39,.24,-side*.31);
          ball(ivory,side*1.03,lift-.2,.41,.21,.2,.18);
          ball(gold,side*1.05,lift+.12,.36,.06,.34,.06);
          ball(i===1?0xff8e58:0xffdc64,side*1.05,lift+.53,.36,.3,.33,.08);
        }
      }
      group.count=slot;
      group.instanceMatrix.needsUpdate=true;
      if(slot>painted){
        group.instanceColor!.needsUpdate=true;
        painted=slot;
      }
    },
    dispose(){
      camera.remove(group);
      group.dispose();
      group.geometry.dispose();
      group.material.dispose();
    },
  };
}
