import * as THREE from 'three';
import { glowBlend } from './stageLight';

/** 打った所から広がる波紋。形と材質は使い回し、打つたびに作り直さない。 */
export function makeRipples(parent: THREE.Object3D, capacity = 6) {
  const geo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const pool = Array.from({ length: capacity }, () => {
    const mat = new THREE.ShaderMaterial({
      ...glowBlend,
      uniforms: { p: { value: 1 }, tint: { value: new THREE.Color() }, power: { value: 1 } },
      vertexShader: `varying vec2 at;
        void main(){ at=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec2 at; uniform float p; uniform vec3 tint; uniform float power;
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
        }`,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false;
    parent.add(mesh);
    return { mesh, mat, age: 0, duration: 1 };
  });
  let next = 0;
  return {
    warmup(enabled: boolean) {
      // All rings share geometry. The initial progress of 1 is transparent.
      pool[0].mesh.visible = enabled;
    },
    emit(color: number, x: number, y: number, z: number, radius: number, duration: number, power = 1) {
      const r = pool[next];
      next = (next + 1) % capacity;
      r.age = 0;
      r.duration = duration;
      r.mat.uniforms.tint.value.setHex(color);
      r.mat.uniforms.power.value = power;
      r.mat.uniforms.p.value = 0;
      r.mesh.position.set(x, y, z);
      r.mesh.scale.setScalar(radius);
      r.mesh.visible = true;
    },
    update(dt: number) {
      for (const r of pool) {
        if (!r.mesh.visible) continue;
        r.age += dt;
        if (r.age >= r.duration) r.mesh.visible = false;
        else r.mat.uniforms.p.value = r.age / r.duration;
      }
    },
    dispose() {
      for (const r of pool) { parent.remove(r.mesh); r.mat.dispose(); }
      geo.dispose();
    },
  };
}
