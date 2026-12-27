import{p as W}from"./index-T3tWcYW-.js";import{G as Y,h as P,P as I,l as A,q as E,I as U,O as B,g as Z,C as R,r as J,u as K,L as Q,y as $,n as ee,a0 as te,a as oe,c as O,D,V as L}from"./modelPreload-DQIZE5vu.js";import{g as H}from"./taikoModel-Bstt5DTc.js";function ae(){const n=document.createElement("canvas");n.width=1536,n.height=1024;const a=n.getContext("2d");a.fillStyle="#191528",a.fillRect(0,0,n.width,n.height);const r=["#544056","#463852","#4d3d56","#4e3a50"],s=["#622f36","#582a33","#633038","#522838"];for(let e=0;e<1024;e+=16){const l=e>=864,d=l?192:36,f=l?16:32;if(!(e%f))for(let v=-(e/f%2)*d/2;v<n.width;v+=d){const c=Math.floor(37+v/d+e/f*3)%4;if(a.fillStyle=(l?s:r)[c],a.fillRect(v,e,d-1,f-1),a.fillStyle="#ffe39c28",a.fillRect(v,e,d-1,1),l){a.fillStyle="#230f2133";for(let t=1;t<=4;t++)a.fillRect(v,e+3*t,d,.65)}}}for(const e of[860,865])a.fillStyle="#dc914a",a.fillRect(0,e,n.width,2);for(let e=0;e<1536;e+=144){const l=a.createRadialGradient(e,800,0,e,800,100);l.addColorStop(0,"#ffac557a"),l.addColorStop(1,"#fd713300"),a.fillStyle=l,a.fillRect(e-100,700,200,200)}const i=a.createLinearGradient(0,540,0,1024);i.addColorStop(0,"#29203b"),i.addColorStop(.58,"#23153240"),i.addColorStop(1,"#180e24b0"),a.fillStyle=i,a.fillRect(0,0,n.width,n.height);const o=new E(n);return o.colorSpace=J,o.anisotropy=2,o}function ne(n=!1){const a=n?[[.9,-.3,854552],[.92,-.12,3414058],[1,-.1,11162425],[1,-.065,6894664],[1,0,3020585],[.95,.015,12680260],[.9,.015,3941944],[.44,.015,1643297],[0,.015,1117984]]:[[.9,-.3,2691885],[.92,-.12,8660273],[1,-.1,16756794],[1,-.065,14643244],[1,0,7742004],[.95,.015,16760160],[.9,.015,10113602],[.44,.015,3611442],[0,.015,2299442]],r=new Q(a.map(([i,o])=>new $(i,o)),36),s=new Float32Array(r.attributes.position.count*3);for(let i=0;i<r.attributes.position.count;i++)new R(a[i%a.length][2]).toArray(s,i*3);return r.setAttribute("color",new ee(s,3)),new U(r,new A({vertexColors:!0,toneMapped:!1}),2)}function ie(n,a=!1){const r=ne(a),s=new B;return r.visible=!1,n.add(r),{layout(){const i=Math.tan(n.fov*Math.PI/360)/Math.tan(21*Math.PI/180),o=n.aspect*i;r.visible=n.aspect<1.45;for(const e of[-1,1])s.position.set(e*o*(e<0?1.46:1.34),e<0?.17:.065,-6),s.rotation.set(.22,0,0),s.scale.setScalar(Math.min(.83,o*(e<0?.57:.76))),s.updateMatrix(),r.setMatrixAt(e===-1?0:1,s.matrix);r.instanceMatrix.needsUpdate=!0,r.computeBoundingSphere()},dispose(){n.remove(r),r.dispose(),r.material.dispose(),r.geometry.dispose()}}}function fe(n,a,r){const s=new Y;s.rotation.x=.115;let i;const o=ae(),e=new P(new I(72,48),new A({map:o,toneMapped:!1}));e.rotation.x=-Math.PI/2,e.position.set(0,-3.9,-31),s.add(e);const l=document.createElement("canvas");l.width=l.height=64;const d=l.getContext("2d"),f=d.createRadialGradient(32,32,0,32,32,32);f.addColorStop(0,"#12091ef5"),f.addColorStop(.5,"#12091ec0"),f.addColorStop(1,"#12091e00"),d.fillStyle=f,d.fillRect(0,0,64,64);const v=new E(l),c=new U(new I(1,1),new A({map:v,transparent:!0,depthWrite:!1,toneMapped:!1}),12);s.add(c);const t=new B;t.rotation.order="YXZ",t.rotation.x=-Math.PI/2;function C(x,b,p,S,z=0){t.position.set(x,-3.88,b),t.scale.set(p,S,1),t.rotation.y=z,t.updateMatrix(),c.setMatrixAt(c.count++,t.matrix)}const M=new A({vertexColors:!0,side:Z,toneMapped:!1});M.onBeforeCompile=x=>{x.vertexShader=x.vertexShader.replace("#include <common>",`#include <common>
varying vec3 facing; varying vec3 eye;`).replace("#include <project_vertex>",`#include <project_vertex>
        vec3 turned=normal;
        #ifdef USE_INSTANCING
          turned=mat3(instanceMatrix)*turned;
        #endif
        facing=normalMatrix*turned; eye=-mvPosition.xyz;`),x.fragmentShader=x.fragmentShader.replace("#include <common>",`#include <common>
varying vec3 facing; varying vec3 eye;`).replace("#include <color_fragment>",`#include <color_fragment>
        vec3 n=normalize(facing)*(gl_FrontFacing ? 1. : -1.);
        float lamp=max(0.,dot(n,normalize(vec3(.3,.45,.84))));
        float moon=max(0.,dot(n,normalize(vec3(.35,.75,-.4))));
        float rim=pow(1.-max(0.,dot(n,normalize(eye))),3.);
        float paper=smoothstep(.55,.95,min(diffuseColor.r,diffuseColor.g));
        diffuseColor.rgb*=mix(vec3(.56,.5,.62)+vec3(.72,.6,.46)*lamp+vec3(.2,.26,.42)*moon,vec3(1.1),paper);
        diffuseColor.rgb+=vec3(.32,.17,.12)*rim*moon;`)};let h=!1,m,u;const y=new B,T=new R;function V(){if(!m||!u)return;const x=u,b=Math.tan(n.fov*Math.PI/360)/Math.tan(21*Math.PI/180),p=n.aspect*b,S=n.aspect<1.45,z=oe.clamp(p/1.75,.62,1.08);i==null||i.layout(),y.rotation.set(0,0,0);const F=S?0:p*(a?-4.45:4.22);m.position.set(F,-3.9,S?-27:-18),m.scale.setScalar(S?a?1.72:1.85:(a?1.24:1.35)*z),m.rotation.y=-Math.atan(F/21),c.count=0;for(const g of[-1,1]){const w=g*m.scale.x*1.6;C(F+w*Math.cos(m.rotation.y),m.position.z-w*Math.sin(m.rotation.y),3.7,2.6)}u.count=0;const _=(g,w,G,N,q)=>{C(g,-w,G*4.7,G*3,N),y.position.set(g,-3.9,-w),y.rotation.y=N,y.scale.setScalar(G),y.updateMatrix();const k=x.count++;x.setMatrixAt(k,y.matrix),x.setColorAt(k,T.setHex(q))};if(S)for(const g of[-1,1])_(g*p*4.7,14,1.25*z,-g*.62,g<0?15384260:8568294),a||_(g*p*6.4,22,1.46*z,-g*.74,11836094);else{const g=a?1:-1;_(g*p*4.42,16.5,1.64*z,-g*.83,a?7884388:15384e3),_(g*p*4.3,22,1.38*z,-g*1.04,8437222);for(let w=0;w<5;w++)_(g*(w*4.3-5),30+w%2*1.6,1.32,-g*.25,w%2?8741507:7377075)}u.instanceMatrix.needsUpdate=!0,u.instanceColor.needsUpdate=!0,u.computeBoundingSphere(),c.instanceMatrix.needsUpdate=!0,c.computeBoundingSphere()}function j(x){K(new URL(x+".glb",document.baseURI).href,({scene:b})=>{b.traverse(p=>{if(!(p instanceof P))return;for(const z of[p.material].flat())z.dispose();if(h){p.geometry.dispose();return}const S=te(p.geometry,.7);S!==p.geometry&&p.geometry.dispose(),x==="gate"?m=new P(S,M):u=new U(S,M,9)}),!h&&m&&u&&(s.add(m,u),n.add(s),a&&(i=ie(n)),V(),r==null||r())},()=>{})}j("gate"),j("stalls");const X=W();return{layout:V,update(x,b){if(!s.parent)return;X||(s.position.x=.13*Math.sin(x*43e-5));const p=a?.47:b>=20?.45:b>=5?.63:.82;M.color.setRGB(p,p,p+.07)},dispose(){h=!0,n.remove(s),i==null||i.dispose(),m==null||m.geometry.dispose(),u==null||u.geometry.dispose(),u==null||u.dispose(),c.dispose(),c.geometry.dispose(),c.material.dispose(),v.dispose(),e.geometry.dispose(),e.material.dispose(),o.dispose(),M.dispose()}}}const se=`
  varying vec2 at; varying float tail; varying float glow; varying vec3 tint;
  uniform float streak;
  void main(){
    vec4 centre=modelViewMatrix*vec4(instanceMatrix[3].xyz,1.);
    vec2 v=(modelViewMatrix*vec4(instanceMatrix[0].xyz,0.)).xy;
    float size=instanceMatrix[1].x*length(modelViewMatrix[0].xyz);
    float speed=length(v);
    vec2 dir=speed>.001 ? v/speed : vec2(1.,0.);
    // 頭は丸いまま、進む向きと反対側だけを長くのばす
    tail=1.+min(speed*streak/max(size,.0001),7.);
    float along=position.x>0. ? 1. : -tail;
    at=vec2(along,position.y);
    centre.xy+=(dir*along+vec2(-dir.y,dir.x)*position.y)*size;
    glow=instanceMatrix[1].y;
    #ifdef USE_INSTANCING_COLOR
      tint=instanceColor;
    #else
      tint=vec3(1.);
    #endif
    gl_Position=projectionMatrix*centre;
    // 奥行きだけ手前に寄せ、革や床で光の下半分が切れないようにする
    vec4 front=projectionMatrix*(centre+vec4(0.,0.,size,0.));
    gl_Position.z=front.z/front.w*gl_Position.w;
  }`,re=`
  varying vec2 at; varying float tail; varying float glow; varying vec3 tint;
  void main(){
    float d=length(vec2(at.x>0. ? at.x : at.x/tail, at.y));
    float halo=exp(-d*d*5.)*.5, core=exp(-d*d*26.);
    float a=(halo+core)*(1.-smoothstep(.72,1.,d))*glow;
    if(a<.004) discard;
    gl_FragColor=vec4(mix(tint,vec3(1.),core*core*.75),1.);
    #include <colorspace_fragment>
    gl_FragColor=vec4(gl_FragColor.rgb*a,min(1.,a)*.6);
  }`;function pe(n,a,r,{firework:s=!1,bounce:i}={}){const o=new U(new I(2,2),new O({vertexShader:se,fragmentShader:re,uniforms:{streak:{value:s?.075:.05}},...H}),a);o.frustumCulled=!1,o.instanceMatrix.setUsage(D),o.setColorAt(0,new R),o.instanceColor.setUsage(D),o.count=0,o.visible=!1,n.add(o);const e=Array.from({length:a},()=>({pos:new L,vel:new L,color:new R,age:0,duration:0,size:1,float:!1})),l=o.instanceMatrix.array;let d=0;return{warmup(f){o.visible=f,o.count=f?1:0},emit(f,v,c,t,C,M,h,m,u=1){if(d===a)return;const y=e[d++];y.color.setHex(f),y.age=0,y.duration=v,y.size=u,y.float=!M&&!h&&!m,y.pos.set(c,t,C),y.vel.set(M,h,m)},update(f){const v=Math.pow(s?.3:.55,f);for(let c=0;c<d;){const t=e[c];if(t.age+=f,t.age>=t.duration){e[c]=e[--d],e[d]=t;continue}const C=1-t.age/t.duration;t.float||(t.vel.y-=(s?2.4:8.5)*f,t.vel.multiplyScalar(v),t.pos.addScaledVector(t.vel,f),i&&t.vel.y<0&&t.pos.y<i.y&&Math.hypot(t.pos.x,t.pos.z)<i.radius&&(t.pos.y=i.y,t.vel.y*=-.42));const M=s&&C<.5?.62+.38*Math.sin(t.age*34+c*2.4):1,h=c*16;l[h]=t.vel.x,l[h+1]=t.vel.y,l[h+2]=t.vel.z,l[h+4]=r*1.55*t.size*(t.float?1.25-.25*C:.35+.65*C),l[h+5]=Math.min(1,C*1.7)*M,l[h+12]=t.pos.x,l[h+13]=t.pos.y,l[h+14]=t.pos.z,o.setColorAt(c,t.color),c++}o.visible=d>0,o.count=d,d&&(o.instanceMatrix.needsUpdate=!0,o.instanceColor.needsUpdate=!0)},dispose(){n.remove(o),o.dispose(),o.geometry.dispose(),o.material.dispose()}}}function me(n,a=6){const r=new I(2,2).rotateX(-Math.PI/2),s=Array.from({length:a},()=>{const o=new O({...H,uniforms:{p:{value:1},tint:{value:new R},power:{value:1}},vertexShader:`varying vec2 at;
        void main(){ at=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,fragmentShader:`varying vec2 at; uniform float p; uniform vec3 tint; uniform float power;
        void main(){
          float r=length(at), front=.16+.8*(1.-pow(max(0.,1.-p),2.6));
          float behind=front-r;
          // 先頭は細く明るく、内側へ向かって尾を引く
          float edge=behind/.013, inner=(behind-.17)/.02;
          float crest=exp(-edge*edge);
          float wake=step(0.,behind)*exp(-behind*9.)*.42;
          float second=exp(-inner*inner)*.3;
          float a=(crest+wake+second)*pow(max(0.,1.-p),1.5)*(1.-smoothstep(.93,1.,r))*power;
          gl_FragColor=vec4(mix(tint,vec3(1.),crest*.3),1.);
          #include <colorspace_fragment>
          gl_FragColor=vec4(gl_FragColor.rgb*a,a*.72);
        }`}),e=new P(r,o);return e.visible=!1,n.add(e),{mesh:e,mat:o,age:0,duration:1}});let i=0;return{warmup(o){s[0].mesh.visible=o},emit(o,e,l,d,f,v,c=1){const t=s[i];i=(i+1)%a,t.age=0,t.duration=v,t.mat.uniforms.tint.value.setHex(o),t.mat.uniforms.power.value=c,t.mat.uniforms.p.value=0,t.mesh.position.set(e,l,d),t.mesh.scale.setScalar(f),t.mesh.visible=!0},update(o){for(const e of s)e.mesh.visible&&(e.age+=o,e.age>=e.duration?e.mesh.visible=!1:e.mat.uniforms.p.value=e.age/e.duration)},dispose(){for(const o of s)n.remove(o.mesh),o.mat.dispose();r.dispose()}}}export{fe as a,me as b,pe as c,ie as m};
