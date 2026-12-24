import { prefersReducedMotion } from '../game/motion';
import {makeIslandAtmosphere} from './islandAtmosphere';
import {festivalLights,islandBridges} from './islandBridges';
import {islandWater} from './islandWater';
import {useEffect,useRef,useState} from 'react';
import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {stops,type Progress} from '../game/adventure';
import {makeBunny} from './bunny';
import {GameIcon} from './GameIcon';
import '../styles/islands.css';

export function IslandMap({p,play}:{p:Progress;play:(i:number)=>void}) {
  const host=useRef<HTMLDivElement>(null);
  const [loaded,setLoaded]=useState(false);
  const target=Math.min(stops.length-1,p.cleared);
  useEffect(()=>{
    const el=host.current!;
    const still=prefersReducedMotion();
    let renderer:THREE.WebGLRenderer;
    try {renderer=new THREE.WebGLRenderer({alpha:true,antialias:true});}
    catch {return;}
    setLoaded(false);
    const scene=new THREE.Scene();
    const water=islandWater();
    scene.add(water.mesh);
    const camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,100);
    camera.position.set(0,15,20);
    camera.lookAt(0,0,0);
    const sun=new THREE.DirectionalLight(0xffeaca,2);
    sun.position.set(-2,5,4);
    scene.add(sun,new THREE.HemisphereLight(0xffffff,0xeebbbb,1.65));
    const bunny=makeBunny(p,{showMiniDrum:false,plain:true});
    const pet=new THREE.Group();
    pet.add(bunny.root);
    pet.scale.setScalar(.51);
    pet.rotation.x=-.35;
    scene.add(pet);
    const bridges=islandBridges(target);
    const lights=festivalLights();
    const glow=new THREE.Mesh(new THREE.TorusGeometry(2.36,.026,5,72),new THREE.MeshBasicMaterial({color:0xffed8b}));
    glow.rotation.x=-Math.PI/2;
    scene.add(bridges.mesh,lights.points,glow);
    const nodes=stops.map(()=>new THREE.Vector3());
    const atmosphere=makeIslandAtmosphere(nodes);
    scene.add(atmosphere.mesh);
    const islands:THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>[]=[];
    let compact=false;
    let closed=false, visible=true, raf=0, start=0, last=0;
    function layout(){
      const cols=getComputedStyle(el).gridTemplateColumns.split(' ').length;
      const rows=6/cols;
      const w=el.clientWidth,h=el.clientHeight;
      if(!w||!h)return;
      compact=w/cols<230;
      const width=cols*6.25,height=width*h/w;
      water.uniforms.grid.value.set(cols,rows);
      water.uniforms.height.value=height;
      camera.left=-width/2; camera.right=width/2; camera.top=height/2; camera.bottom=-height/2;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.35));
      renderer.setSize(w,h,false);
      nodes.forEach((node,i)=>{
        const row=Math.floor(i/cols);
        const col=row%2?cols-1-i%cols:i%cols;
        node.set((col+.5-cols/2)*6.25,0,(row+.45-rows/2)*height/rows/.6);
        islands[i]?.position.copy(node);
      });
      bridges.build(nodes);
      lights.layout(nodes,bridges.lights,w/width);
      glow.position.copy(nodes[target]);
      glow.position.y=-.38;
      if(still&&islands.length) draw(performance.now());
    }
    function draw(now:number){
      if(!visible||closed)return;
      if(!still && start && now-last<14){
        raf=requestAnimationFrame(draw);
        return;
      }
      if(!start)start=last=now;
      const age=still?3:(now-start)/1000;
      water.uniforms.time.value=age;
      atmosphere.update(age,still,compact);
      const t=target===0?1:THREE.MathUtils.smoothstep(age,.08,1.48);
      const from=nodes[Math.max(0,target-1)], to=nodes[target];
      const walk=Math.abs(Math.sin(4*Math.PI*t));
      pet.position.lerpVectors(from,to,t);
      const crossing=THREE.MathUtils.smoothstep(t,0,.25)*(1-THREE.MathUtils.smoothstep(t,.75,1));
      pet.position.x+=.92*(1-crossing);
      pet.position.z+=1.22*(1-crossing);
      pet.position.y+=.18+.36*walk;
      pet.rotation.y=(1-t)*Math.sign(to.x-from.x)*.94;
      bunny.pose(age*1.6,undefined,(now-last)/1000,1,{preview:true});
      last=now;
      if(from.z!==to.z) pet.position.x+=Math.sign(to.x)*2.64*Math.sin(t*Math.PI);
      const pulse=still?0:Math.sin(age*3);
      const unlock=still || p.cleared===0?0:Math.sin(Math.PI*THREE.MathUtils.smoothstep(age,1.18,2.02));
      glow.scale.set(1+.015*pulse+.055*unlock,.78+.015*pulse+.055*unlock,1);
      islands[target].scale.setScalar(1+.05*unlock);

      islands[2].scale.y=.78*(target===2?1+.05*unlock:1);
      lights.points.material.opacity=.71+.13*pulse;
      islands[target].material.color.setScalar(1+.7*unlock);
      renderer.render(scene,camera);
      if(!still)raf=requestAnimationFrame(draw);
    }
    renderer.domElement.setAttribute('aria-hidden','true');
    el.prepend(renderer.domElement);
    const resize=new ResizeObserver(layout);
    resize.observe(el);
    const visibility=new IntersectionObserver(([entry])=>{
      visible=entry.isIntersecting;
      cancelAnimationFrame(raf);
      if(visible&&islands.length) raf=requestAnimationFrame(draw);
    });
    visibility.observe(el);
    new GLTFLoader().load(new URL('map-islands.glb',document.baseURI).href,({scene:world})=>{
      world.traverse(obj=>{
        if(!(obj instanceof THREE.Mesh))return;
        obj.material.dispose();
        if(closed){obj.geometry.dispose();return;}
        const index=Number(obj.name.slice(4));
        const surface=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide});
        if(index>target)surface.color.setRGB(.82,.85,.96);
        islands[index]=new THREE.Mesh(obj.geometry,surface);
        scene.add(islands[index]);
      });
      if(closed)return;
      layout();
      setLoaded(true);
      if(!still)raf=requestAnimationFrame(draw);
    },undefined,()=>{/* The icon buttons remain fully playable. */});
    return ()=>{
      closed=true;
      cancelAnimationFrame(raf);
      resize.disconnect();
      visibility.disconnect();
      for(const o of [...islands,glow]){o.material.dispose();o.geometry.dispose();}
      atmosphere.dispose();
      water.dispose();
      bridges.dispose();
      lights.dispose();
      bunny.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  },[p,target]);
  return <div className={'journey islands'+(loaded?' is-ready':'')} ref={host}>
    {stops.map(([icon,name,skill],i)=><button key={name} disabled={i>p.cleared}
      className={i===p.cleared?'here':''} onClick={()=>play(i)}>
      <span><GameIcon name={icon}/></span>
      <strong>{i<p.cleared?<GameIcon name="check" label="クリア"/>:i>p.cleared?<GameIcon name="lock" label="まだ あそべません"/>:i+1} {name}</strong>
      <small>{skill}</small>
    </button>)}
  </div>;
}
