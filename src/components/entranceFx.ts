import * as THREE from 'three';

// 火花・煙・しぶき・炎を1回の描画でまとめて出す。位置は時刻だけで決まるので、
// 途中から再生しても、コマが落ちても、同じ絵になる。
export const DOT=0, SMOKE=1, RING=2, RAYS=3, STAR=4;
const MAX=520;

export const noise=(n:number)=>{ const x=Math.sin(n*127.1+311.7)*43758.5453; return x-Math.floor(x); };

export interface Sprite {
  kind?:number; add?:number; rot?:number; flat?:boolean; tall?:number;
}
export interface Burst {
  n:number; seed:number; at:[number,number,number]; spread?:number;
  shape?:'dome'|'ring'|'up'|'front'; speed:[number,number]; drag?:number; gravity?:number;
  life:number; size:[number,number]; colors:number[]; alpha?:number; kind?:number; add?:number;
}

export function makeFx(scene:THREE.Scene) {
  const geo=new THREE.InstancedBufferGeometry();
  const quad=new THREE.PlaneGeometry(2,2);
  geo.index=quad.index;
  geo.setAttribute('position',quad.attributes.position);
  const make=(name:string,n:number)=>{
    const a=new THREE.InstancedBufferAttribute(new Float32Array(MAX*n),n);
    a.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(name,a);
    return a;
  };
  const place=make('place',4), tint=make('tint',4), look=make('look',4);
  const mat=new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, side:THREE.DoubleSide,
    blending:THREE.CustomBlending, blendSrc:THREE.OneFactor, blendDst:THREE.OneMinusSrcAlphaFactor,
    vertexShader:`
      attribute vec4 place, tint, look;
      varying vec2 p; varying vec4 c; varying vec2 k;
      void main(){
        p=position.xy; c=tint; k=look.xy;
        float s=sin(look.z), q=cos(look.z);
        vec2 o=mat2(q,s,-s,q)*(position.xy*vec2(1.,abs(look.w)))*place.w;
        vec4 view=modelViewMatrix*vec4(place.xyz+(look.w<0.?vec3(o.x,0.,o.y):vec3(0.)),1.);
        if(look.w>=0.) view.xy+=o;
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:`
      varying vec2 p; varying vec4 c; varying vec2 k;
      void main(){
        float r=length(p), a;
        if(k.x<.5) a=pow(max(0.,1.-r),1.7);
        else if(k.x<1.5){ float w=atan(p.y,p.x); a=smoothstep(1.,.62,r*(1.08+.1*sin(w*5.+c.r*9.)+.05*sin(w*9.))); }
        else if(k.x<2.5) a=smoothstep(.16,0.,abs(r-.8))*smoothstep(1.,.95,r);
        else if(k.x<3.5){ float w=atan(p.y,p.x); a=smoothstep(.1,.75,sin(w*13.)+.45*sin(w*7.+1.))*max(0.,1.-r)*smoothstep(.05,.3,r); }
        else { vec2 q=abs(p); a=max(0.,1.-r)*(smoothstep(.2,0.,q.x*q.y*9.)+pow(max(0.,1.-r),3.)); }
        a*=c.a;
        if(a<.004) discard;
        gl_FragColor=vec4(c.rgb,1.);
        #include <colorspace_fragment>
        gl_FragColor=vec4(gl_FragColor.rgb*a,a*(1.-k.y));
      }`,
  });
  const mesh=new THREE.Mesh(geo,mat);
  mesh.frustumCulled=false;
  mesh.renderOrder=5;
  scene.add(mesh);
  const color=new THREE.Color(), from=new THREE.Color();
  let count=0;

  function sprite(x:number,y:number,z:number,size:number,hex:number|THREE.Color,alpha:number,o:Sprite={}) {
    if(count>=MAX || alpha<=.004 || size<=0) return;
    if(typeof hex==='number') color.setHex(hex); else color.copy(hex);
    place.setXYZW(count,x,y,z,size);
    tint.setXYZW(count,color.r,color.g,color.b,Math.min(1,alpha));
    look.setXYZW(count,o.kind??DOT,o.add??1,o.rot??0,(o.tall??1)*(o.flat?-1:1));
    count++;
  }

  return {
    begin() { count=0; },
    commit() {
      geo.instanceCount=count;
      for(const a of [place,tint,look]) { a.clearUpdateRanges(); a.addUpdateRange(0,count*4); a.needsUpdate=true; }
    },
    sprite,
    /** age はその爆発からの経過秒。負なら何も出さない。 */
    burst(age:number,b:Burst) {
      if(age<0 || age>b.life*1.3) return;
      const drag=b.drag??1.6, travel=(1-Math.exp(-drag*age))/drag;
      for(let i=0;i<b.n;i++) {
        const r=(j:number)=>noise(b.seed*57+i*7.31+j*13.7);
        const life=b.life*(.6+.6*r(1)), k=age/life;
        if(k>=1) continue;
        const a=(i+r(2))/b.n*Math.PI*2, speed=b.speed[0]+(b.speed[1]-b.speed[0])*r(3);
        let dx=Math.cos(a), dy=0, dz=Math.sin(a);
        if(b.shape==='up') { const w=.16+.34*r(4); dx*=w; dz*=w; dy=1; }
        else if(b.shape==='front') { const w=.75*Math.sqrt(r(4)); dy=dz*w; dx*=w; dz=1; }
        else if(b.shape==='ring') dy=.1+.16*r(4);
        else { const e=r(4)*1.35; dx*=Math.cos(e); dz*=Math.cos(e); dy=Math.sin(e); }
        const s=b.spread??0;
        const y=b.at[1]+dy*speed*travel-.5*(b.gravity??0)*age*age;
        if((b.gravity??0)>0 && y<-.6) continue;
        from.setHex(b.colors[i%b.colors.length]);
        sprite(b.at[0]+dx*speed*travel+(r(5)-.5)*s,y,b.at[2]+dz*speed*travel+(r(6)-.5)*s,
          b.size[0]+(b.size[1]-b.size[0])*k,from,(b.alpha??1)*Math.min(1,(1-k)*1.8),
          {kind:b.kind??DOT,add:b.add??1,rot:r(7)*6.3+age*(r(8)-.5)*2});
      }
    },
    /** ゆれる炎。base は根元、h は高さ。 */
    flame(t:number,x:number,y:number,z:number,h:number,colors:number[],alpha=1,seed=0) {
      for(let i=0;i<5;i++) {
        const k=((t*1.7+i/5+noise(seed)) % 1+1)%1;
        sprite(x+Math.sin(t*9+i*2+seed)*.09*h*k,y+h*k*1.1,z,h*(.52-.36*k),colors[Math.min(colors.length-1,Math.floor(k*colors.length))],
          alpha*Math.min(1,(1-k)*1.5)*.85,{tall:1.25});
      }
    },
    dispose() { geo.dispose(); quad.dispose(); mat.dispose(); scene.remove(mesh); },
  };
}
export type Fx=ReturnType<typeof makeFx>;
