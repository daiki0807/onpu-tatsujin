import * as THREE from 'three';
import { strands } from './patterns';

/**
 * 立体の毛並み。毛の生えた面だけを少しずつふくらませて何層も重ね、層ごとに毛の断面を描く。
 * 生やす長さと流れる向きは tools/figure.py が頂点に書いた値（_skin.w と _spine.w）を使う。
 */
const LAYERS = [10, 7, 4, 2] as const; // 画質の段階（game/quality.ts の TIERS）ごとの層の数
const LONGEST = .2;

export function furCoat(scene: THREE.Object3D, steps: readonly number[] = LAYERS) {
  const hosts: { mesh: THREE.Mesh; index: number[] }[] = [];
  scene.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    const skin = o.geometry.attributes._skin, all = o.geometry.index;
    if (!skin || !all) return;
    const index: number[] = [];
    for (let i = 0; i < all.count; i += 3) {
      const t = [all.getX(i), all.getX(i + 1), all.getX(i + 2)];
      if (t.some(v => skin.getW(v) > 0)) index.push(...t);
    }
    if (index.length) hosts.push({ mesh: o, index });
  });
  if (!hosts.length) return;

  const map = strands();
  const layers = { value: steps[0] };
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false });
  material.onBeforeCompile = shader => {
    shader.uniforms.strands = { value: map };
    shader.uniforms.layers = layers;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 _spine; attribute vec4 _skin; uniform float layers;
        varying vec3 vRoot, vOut, vFlow; varying float vHigh, vShut, vLong;`)
      .replace('#include <begin_vertex>', /* glsl */`
        vHigh=(float(gl_InstanceID)+1.)/layers;
        vShut=clamp(_skin.y/255.,0.,1.); vLong=_skin.w/255.*${LONGEST};
        vec3 out1=normalize(normal), side1=normalize(cross(abs(out1.y)>.98?vec3(1.,0.,0.):vec3(0.,1.,0.),out1));
        float lie=_spine.w*3.14159265;
        vec3 flow=side1*cos(lie)+cross(out1,side1)*sin(lie);
        vRoot=position; vOut=out1; vFlow=normalize(normalMatrix*flow);
        // 根元は立ち、先へ行くほど毛の流れに寝る
        vec3 transformed=position+vLong*(out1*vHigh*(1.-.32*vHigh)+flow*vHigh*vHigh*.85);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D strands; varying vec3 vRoot, vOut, vFlow; varying float vHigh, vShut, vLong;`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        vec3 px=dFdx(vRoot), py=dFdy(vRoot), way=abs(vOut);
        vec2 at, ax, ay;
        if(way.z>=way.x&&way.z>=way.y){ at=vRoot.xy; ax=px.xy; ay=py.xy; }
        else if(way.x>=way.y){ at=vRoot.zy; ax=px.zy; ay=py.zy; }
        else { at=vRoot.xz; ax=px.xz; ay=py.xz; }
        vec2 swirl=textureGrad(strands,at*.9,ax*.9,ay*.9).ba-.5;
        at+=swirl*vHigh*min(.05,vLong*.45);
        vec4 hair=textureGrad(strands,at*1.25,ax*1.25,ay*1.25);
        float reach=hair.r*(1.-.30*(swirl.x+swirl.y));
        float cut=vHigh*.86;
        float cover=smoothstep(cut-.05,cut+.13,reach)*smoothstep(.006,.022,vLong);
        // 真横から見える所は層のすき間が点に見えるので、薄くしてなじませる
        cover*=mix(.5,1.,smoothstep(.0,.55,abs(dot(normalize(vNormal),normalize(vViewPosition)))));
        if(cover<.03) discard;
        diffuseColor.a=cover;
        // 根元は影に沈み、先は光を受ける。1本ずつ少しだけ色を変える
        float hue=smoothstep(.12,.36,1.-min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b))/max(.001,max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b)))); // 白い毛は黄ばませない
        diffuseColor.rgb*=mix(mix(vec3(.56,.57,.68),vec3(.66,.52,.44),hue),mix(vec3(1.26,1.27,1.30),vec3(1.30,1.25,1.18),hue),vHigh)*(.84+.32*hair.g)*mix(.5,1.,vShut);`)
      .replace('#include <emissivemap_fragment>', /* glsl */`
        vec3 eye=normalize(vViewPosition), up=normalize(vNormal);
        float edge=pow(1.-clamp(abs(dot(up,eye)),0.,1.),2.5);
        // 髪の光沢：毛の流れに直角な帯として光る
        vec3 lamp=normalize(vec3(-.45,.75,.5)), mid=normalize(lamp+eye), lean=normalize(vFlow*(.4+vHigh)+up*(1.-.4*vHigh));
        float th=dot(lean,mid), sheen=pow(max(0.,1.-th*th),18.)*smoothstep(-.1,.5,dot(up,lamp));
        float rim=smoothstep(.28,.98,dot(up,vec3(.85,.47,-.23)));
        totalEmissiveRadiance+=vShut*(diffuseColor.rgb*(vec3(.46,.42,.40)*(.68-.42*up.y)+.75*edge*vHigh+.5*rim)
          +(diffuseColor.rgb*.6+vec3(.05,.045,.04))*sheen*vHigh*.55+vec3(.07,.09,.12)*rim*vHigh);`);
  };
  material.customProgramCacheKey = () => 'fur-coat';

  const coats = hosts.map(({ mesh, index }) => {
    const geometry = new THREE.BufferGeometry();
    for (const [name, value] of Object.entries(mesh.geometry.attributes)) geometry.setAttribute(name, value);
    geometry.setIndex(index);
    geometry.boundingSphere = mesh.geometry.boundingSphere?.clone() ?? null;
    const coat = new THREE.InstancedMesh(geometry, material, steps[0]);
    const still = new THREE.Matrix4();
    for (let i = 0; i < steps[0]; i++) coat.setMatrixAt(i, still);
    mesh.add(coat);
    return coat;
  });
  return {
    material,
    /** 画質の段階に合わせて、重ねる層の数を変える。 */
    /** 毛の層を描く段なら true を返す。 */
    detail(tier: number) {
      layers.value = steps[Math.min(tier, steps.length - 1)];
      for (const coat of coats) coat.count = layers.value;
      return layers.value > 0;
    },
    dispose() {
      map.dispose(); material.dispose();
      for (const coat of coats) { coat.dispose(); coat.geometry.dispose(); }
    },
  };
}
