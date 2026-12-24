import * as THREE from 'three';

// One full-screen pass. The six shoals repeat on the same grid as the islands.
export function islandWater(){
  const uniforms={time:{value:0}, grid:{value:new THREE.Vector2(3,2)}, height:{value:10}};
  const material=new THREE.ShaderMaterial({
    uniforms,depthWrite:false,depthTest:false,
    vertexShader:`
      varying vec2 v;
      void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}
    `,
    fragmentShader:`
      varying vec2 v;
      uniform vec2 grid;
      uniform float height, time;
      float hash(vec2 p){
        vec3 k=fract(p.xyx*.1031);
        k+=dot(k,k.yzx+33.33);
        return fract((k.x+k.y)*k.z);
      }
      float noise(vec2 p){
        vec2 q=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(q),hash(q+vec2(1,0)),f.x),mix(hash(q+vec2(0,1)),hash(q+1.),f.x),f.y);
      }
      void main(){
        vec2 size=vec2(6.25,height/grid.y);
        vec2 cell=vec2(v.x,1.-v.y)*grid;
        vec2 p=(fract(cell)-vec2(.5,.45))*size;
        vec2 pos=cell*size;
        float slow=noise(pos*vec2(.9,2.8)+time*.12);
        float small=noise(pos*vec2(5.,24.)+vec2(time*.34,time*.74));
        float d=length(vec2(p.x/2.18,(p.y-.28)/1.08))+.1*(slow-.5)+.052*(small-.5);
        // Serpentine island numbering works for both the 2- and 3-column layouts.
        vec2 tile=floor(cell);
        float id=tile.y*grid.x+(mod(tile.y,2.)<.5?tile.x:grid.x-1.-tile.x);
        vec3 tint=id<.5?vec3(.82,.14,.36):id<1.5?vec3(1.,.33,.05):
          id<2.5?vec3(.14,.86,.26):id<3.5?vec3(.04,.75,.88):
          id<4.5?vec3(.45,.28,.98):vec3(.016,.43,1.);
        vec3 sea=mix(vec3(.002,.004,.027),vec3(.011,.048,.113),v.y*.6+slow*.45);
        sea+=vec3(.07,.012,.058)*smoothstep(.52,1.,v.y)*(1.-v.x);
        float shoal=1.-smoothstep(.88,1.39,d);
        sea+=(vec3(.003,.115,.20)+.17*tint)*shoal*(.55+slow);
        float foam=1.-smoothstep(.0,.052,abs(d-1.));
        float wave=.5+.5*cos(d*56.-time*2.);
        sea+=vec3(.19,.49,.51)*(foam*.52+pow(wave,6.)*.3*shoal)*(.4+small);
        sea+=vec3(.19,.35,.52)*smoothstep(.867,.99,small)*(.2+.8*slow);
        // Broken bands of light pick up the lanterns and blue fires near the shore.
        float x=abs(p.x+(small-.5)*.48+(slow-.5)*.32);
        float glow=1.-smoothstep(.04,.62,abs(x-1.52));
        float falloff=(1.-smoothstep(.95,2.24,p.y))*smoothstep(.44,1.1,p.y);
        float shimmer=smoothstep(.29,.9,small)*(.32+.68*slow);
        sea+=tint*falloff*shimmer*(glow*.83+.23*(1.-smoothstep(1.5,2.6,x)));
        sea+=vec3(.86,.36,.08)*smoothstep(.82,.98,small)*glow*falloff;
        sea*=.56+.44*smoothstep(.04,.32,min(v.y,1.-v.y));
        gl_FragColor=vec4(sea,1.);
        #include <colorspace_fragment>
      }
    `
  });
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(2,2),material);
  mesh.frustumCulled=false;
  mesh.renderOrder=-10;
  return {mesh,uniforms,dispose(){mesh.geometry.dispose();material.dispose()}};
}
