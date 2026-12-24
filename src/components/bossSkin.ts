import * as THREE from 'three';
import { cloudNoise } from './patterns';

/**
 * ボスの体の質感。モデルの頂点が持つ「材質の番号」を見て、金・うろこ・毛・布などを
 * 1つの材質の中で描き分ける。画像は使わず、模様はすべて式で作る。
 * 番号と値の並びは tools/figure.py と同じ。
 */
const KINDS = ['vinyl', 'gold', 'cloth', 'scale', 'fur', 'gloss', 'wet', 'horn', 'paper', 'glow', 'lacquer', 'cloud', 'wood', 'hair', 'belly', 'mane', 'porcelain', 'pearl', 'felt', 'silk', 'leather', 'leaf', 'shine', 'lamp', 'flame'];
const is = (...names: string[]) => names.map(n => `kind==${KINDS.indexOf(n)}`).join('||');

const RELIEF = /* glsl */`
  varying vec3 vOwn, vSpine; varying vec4 vSkin; varying float vGrow;
  uniform sampler2D grain; uniform float clock, fineness, furred;
  float flat3(vec3 p,vec3 w){ return texture2D(grain,p.zy).r*w.x+texture2D(grain,p.xz).r*w.y+texture2D(grain,p.xy).r*w.z; }
  // 千鳥に並ぶうろこ。隣の画素との差を取ると反射が点滅するので、面の傾きを直接求める
  vec2 shell(vec2 at, float footprint, out float tone){
    at.y+=.066*cos(6.283185*at.x);
    vec2 a=fract(at)-.5, b=fract(at+.5)-.5;
    vec2 p=dot(a,a)<dot(b,b)?a:b;
    vec2 q=sqrt(p*p+.00064);
    float rim=q.x+q.y;
    float blur=min(.13,.4*footprint);
    float lip=smoothstep(.29,.46,rim);
    float seam=smoothstep(.426-blur,.512+blur,rim);
    tone=1.+.18*lip-.77*seam+.23*p.y;
    return (-2.2*p+vec2(0.,.54)-.91*lip*p/q)*(1.-seam)*.032;
  }
  float joint(float s){
    return 1.-smoothstep(.0,.068,abs(fract(s*3.42)-.5));
  }
  // あや織りの布目。面の向きに合わせて3方向から織る
  float twill(vec2 p){ return .5+.5*sin((p.x+p.y)*330.)*(.72+.28*sin((p.x-p.y)*165.)); }
  float weave(vec3 o,vec3 w){ return twill(o.zy)*w.x+twill(o.xz)*w.y+twill(o.xy)*w.z; }
  // 革に押した、ひし形の筋
  float quilt(float s,float a,float count){
    vec2 q=vec2(a*max(4.,floor(count*.75)),s*6.2);
    vec2 d=abs(fract(vec2(q.x+q.y,q.x-q.y))-.5);
    return smoothstep(.41,.485,max(d.x,d.y));
  }
  /** o:部品の中の位置 s:長さ a:周りの角度(0-1) */
  float relief(int kind,vec3 o,float s,float a,float count,vec3 w){
    if(${is('belly')}) return -.012*joint(s)+.006*sin(s*21.49);
    if(${is('mane')}) return .0023*cos(37.699*a+1.8*s)+.006*texture2D(grain,vec2(a*3.,s*.13)).r;
    if(${is('fur')}) return texture2D(grain,vec2(a*9.,s*1.15)).r*.017+texture2D(grain,vec2(a*3.,s*.55+.3)).r*.030;
    if(${is('hair')}) return texture2D(grain,vec2(a*5.,s*.30)).r*.042+texture2D(grain,vec2(a*11.,s*.62+.3)).r*.020;
    if(${is('cloth')}) return sin(a*count*28.)*sin(s*170.)*.0016+flat3(o*.55,w)*.03;
    if(${is('horn')}) return sin(s*46.+flat3(o*.6,w)*5.)*.0032+texture2D(grain,vec2(a*3.,s*.2)).r*.008;
    if(${is('wood')}) return texture2D(grain,vec2(a*4.,s*.16)).r*.020;
    if(${is('paper','lamp')}) return texture2D(grain,vec2(a*3.,s*2.2)).r*.012;
    if(${is('wet')}) return flat3(o*.8,w)*.026;
    if(${is('cloud')}) return flat3(o*.75,w)*.11;
    if(${is('gold')}) return flat3(o*.9,w)*.016;
    if(${is('vinyl')}) return flat3(o*1.3,w)*.007;
    if(${is('felt')}) return weave(o,w)*.0024+flat3(o*3.7,w)*.007+flat3(o*.8,w)*.018;
    if(${is('silk')}) return flat3(o*vec3(.5,1.5,.5),w)*.016+weave(o*1.6,w)*.0009;
    if(${is('leather')}) return flat3(o*3.1,w)*.013-.0075*quilt(s,a,count);
    return 0.;
  }`;

export function bossSkin(base: THREE.MeshStandardMaterial, surroundings: THREE.Texture | null) {
  const grain = cloudNoise();
  const clock = { value: 0 }, fineness = { value: 1 }, furred = { value: 1 };
  base.envMap = surroundings;
  base.envMapIntensity = .72;
  base.onBeforeCompile = shader => {
    shader.uniforms.grain = { value: grain };
    shader.uniforms.clock = clock;
    shader.uniforms.fineness = fineness;
    shader.uniforms.furred = furred;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 _spine; attribute vec4 _skin;
        varying vec3 vOwn, vSpine; varying vec4 vSkin; varying float vGrow; // 体の大きさ。模様の高さも同じだけ縮める`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vOwn=position; vSpine=vec3(_spine.x*16.,_spine.yz); vSkin=_skin; vGrow=length(modelMatrix[0].xyz);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${RELIEF}`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        int kind=int(vSkin.x+.5);
        float shut=clamp(vSkin.y/255.,0.,1.), count=vSkin.z, along=vSpine.x, turn=atan(vSpine.z,vSpine.y)/6.283185;
        vec3 facing=normalize(vNormal), toEye=normalize(vViewPosition);
        vec3 weight=abs(normalize(cross(dFdx(vOwn),dFdy(vOwn)))+1e-5); weight*=weight; weight/=weight.x+weight.y+weight.z;
        float edgeOn=pow(1.-clamp(dot(facing,toEye),0.,1.),3.);
        // 角度のつなぎ目で模様が乱れないよう、変化の量は cos・sin から出す
        float round2=max(.0001,dot(vSpine.yz,vSpine.yz));
        vec2 dTurn=vec2(vSpine.y*dFdx(vSpine.z)-vSpine.z*dFdx(vSpine.y),vSpine.y*dFdy(vSpine.z)-vSpine.z*dFdy(vSpine.y))/round2/6.283185;
        vec2 dAlong=vec2(dFdx(along),dFdy(along));
        float bump=relief(kind,vOwn,along,turn,count,weight);
        vec2 slope=vec2(0.);
        // 重い端末では細かな凹凸の傾きを省く（色の模様は残る）
        if(fineness>.5) slope=vec2(relief(kind,vOwn+dFdx(vOwn),along+dAlong.x,turn+dTurn.x,count,weight),
                        relief(kind,vOwn+dFdy(vOwn),along+dAlong.y,turn+dTurn.y,count,weight))-bump;
        // 模様が画面の点より細かくなる所では、ちらつかないよう平らにする
        float fine=${is('cloth')}?170.*length(dAlong)/3.:${is('scale')}?length(vec2(count*length(dTurn),3.1*length(dAlong)))*2.8:${is('fur','hair')}?length(dTurn)*18.:${is('felt')}?length(vec3(length(dFdx(vOwn)),length(dFdy(vOwn)),0.))*88.:0.;
        slope*=clamp(1.6-fine,0.,1.);
        vec3 skin=diffuseColor.rgb, own=vec3(0.); float gloss=.5, metal=0.;
        if(${is('gold')}){ metal=.71; gloss=.19+bump*4.; skin=mix(skin,vec3(1.,.65,.115),.5)*1.38; own=skin*(.05+.16*edgeOn); }
        else if(${is('scale')}){
          float tone;
          vec2 grad=shell(vec2(turn*count,along*3.1),fine/2.8,tone);
          slope=(grad.x*count*dTurn+grad.y*3.1*dAlong)*(1.-smoothstep(.15,.89,fine));
          tone=mix(tone,1.,smoothstep(.26,.93,fine));
          skin*=tone*mix(vec3(1.,.80,.62),vec3(1.),smoothstep(.5,1.,tone));
          metal=.61; gloss=.27+.13*min(1.,fine); skin*=1.29; own=skin*(.08+.35*edgeOn);
        }
        else if(${is('belly')}){
          float seam=joint(along);
          skin*=mix(vec3(1.),vec3(.57,.41,.28),seam);
          gloss=.42; own=skin*(.08+.22*edgeOn);
        }
        else if(${is('mane')}){
          float crest=smoothstep(-.001,.007,bump);
          skin*=mix(vec3(.48,.58,.73),vec3(1.34,1.21,1.14),crest);
          gloss=.34; own=skin*(.06+.68*edgeOn);
        }
        else if(${is('porcelain')}){
          gloss=.31; own=skin*(.12+.21*edgeOn);
        }
        else if(${is('pearl')}){
          // 宝珠の中を巻く三筋の光。中心と周縁は透明感のある青に沈める
          vec3 q=normalize(vOwn);
          float r=length(q.xy);
          float wave=sin(3.*atan(q.y,q.x+.00001)+8.*r-clock*1.7);
          float depth=smoothstep(.0,.43,r)*(1.-smoothstep(.71,.98,r));
          vec3 core=mix(vec3(.002,.089,.41),vec3(.0,1.25,1.56),depth*smoothstep(-.28,.42,wave));
          skin=core*.32; own=core*.85+vec3(.04,.76,1.)*edgeOn; gloss=.14;
        }
        else if(${is('hair')}){
          float strand=smoothstep(.022,.046,bump);
          skin*=mix(.72,1.18,strand); gloss=.48; own=skin*edgeOn*.4;
        }
        else if(${is('fur')}){
          skin*=mix(.90,1.06,smoothstep(.016,.033,bump)); gloss=.95; own=skin*(.03+.62*edgeOn);
          // 上に毛足が生える所は、根元の暗さを残す
          float under=furred*smoothstep(2.,26.,vSkin.w); skin*=mix(1.,.60,under); own*=mix(1.,.35,under);
        }
        else if(${is('cloth')}){ skin*=.94+.1*smoothstep(-.001,.03,bump); gloss=.88; own=skin*edgeOn*.4; }
        else if(${is('gloss')}) gloss=.07;
        else if(${is('wet')}){
          #ifdef TAKOKING
          // 表面に薄い水膜。吸盤と口は肌より少し柔らかい反射にする
          slope*=.16;
          float coral=smoothstep(.48,.87,skin.r);
          float facingUp=smoothstep(-.56,.72,facing.y);
          skin*=mix(vec3(.77,.59,.84),vec3(1.12,1.13,1.19),facingUp);
          gloss=.36+.04*coral;
          own=skin*(.065+.56*edgeOn)+vec3(.18,.026,.13)*edgeOn;
          #else
          float spot=smoothstep(.013,.018,bump);
          skin*=mix(.84,1.10,spot); gloss=mix(.20,.34,spot); own=skin*(.05+.42*edgeOn);
          #endif
        }
        else if(${is('horn')}){ skin*=.90+bump*14.; gloss=.34; own=skin*edgeOn*.14; }
        else if(${is('paper')}){
          // 中に灯りがともった和紙。正面ほど明るく、すき間は紙の色に沈む
          float lit=pow(clamp(dot(facing,toEye),0.,1.),1.5);
          skin*=.90+bump*12.; gloss=.78; own=skin*vec3(1.,.72,.42)*lit*(.30+.03*sin(clock*3.1)+.02*sin(clock*7.7))*shut;
        }
        else if(${is('glow')}){ gloss=.12; own=skin*mix(vec3(.34,.62,.9),vec3(1.),1.-dot(facing,toEye))*(.42+.08*sin(clock*2.6+along*5.)); }
        else if(${is('felt')}){
          // 起毛した布。ふちほど、細かい毛が光を受けて明るい
          skin*=.74+bump*22.; gloss=.94; own=skin*.42*edgeOn;
        }
        else if(${is('silk')}){ skin*=.93+bump*9.; gloss=.45; own=skin*vec3(1.,.55,.5)*(.05+.5*edgeOn); }
        else if(${is('leather')}){
          float line=quilt(along,turn,count);
          skin*=1.+.9*line*(1.-smoothstep(.42,.5,line)); gloss=mix(.36,.62,line); own=skin*edgeOn*.5;
        }
        else if(${is('leaf')}){ gloss=.24; own=skin*(.10+.30*edgeOn); }
        else if(${is('shine')}){ gloss=.2; own=skin*.8; }
        else if(${is('lamp')}){
          // 中の灯りが透ける和紙。正面ほど明るく、ふちは紙の色が濃く残る
          float lit=pow(clamp(dot(facing,toEye),0.,1.),1.3), sway=1.+.05*sin(clock*3.1)+.03*sin(clock*7.7);
          gloss=.72; own=mix(skin*skin,skin,.6)*vec3(.98,.98,.04)*(.50+.48*lit)*sway*(.86+bump*20.)*mix(.55,1.,shut); skin*=vec3(.13,.10,.0); // 明るくしすぎると、画面の色の調整で白く抜ける
        }
        else if(${is('flame')}){
          float lick=.5+.5*sin(vOwn.y*9.-clock*6.+2.*sin(vOwn.x*7.+clock*2.));
          gloss=.5; own=skin*vec3(1.,1.,.4)*(.70+.14*lick)+vec3(.12,.0,.0)*edgeOn; skin*=vec3(.12,.12,.04);
        }
        else if(${is('lacquer')}) gloss=.15;
        else if(${is('cloud')}){ skin*=.62+bump*7.; gloss=.92; own=skin*edgeOn*.5; }
        else if(${is('wood')}){ skin*=.70+bump*28.; gloss=.36; }
        else { gloss=.40; own=skin*edgeOn*.20; }
        // すき間は、黒ではなく地の色を濃くして沈める
        float deep=1.-shut;
        skin*=mix(vec3(1.),mix(vec3(.30),skin,.35),smoothstep(.05,.85,deep));
        // 下からの照り返しと、右肩を縁取る青白い光。どの舞台でも顔の陰に色を残す
        float softRim=smoothstep(.28,.98,dot(facing,vec3(.85,.47,-.23)));
        own+=skin*vec3(.23,.235,.32)*(.68-.42*facing.y);
        own+=(skin*.44+vec3(.095,.11,.17))*softRim;
        diffuseColor.rgb=skin;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(gloss,.05,1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metal;')
      .replace('#include <normal_fragment_maps>', /* glsl */`
        { vec3 px=dFdx(-vViewPosition), py=dFdy(-vViewPosition), r1=cross(py,normal), r2=cross(normal,px);
          float det=dot(px,r1)*faceDirection;
          vec3 lean=sign(det)*(slope.x*r1+slope.y*r2)*vGrow;
          normal=normalize(abs(det)*normal-lean); }`)
      .replace('#include <lights_fragment_end>', /* glsl */`#include <lights_fragment_end>
        // 広い光源の映り込み。鏡面の金は明暗の帯、毛は柔らかな光沢にする
        vec3 reflection=reflect(-toEye,normal);
        float panel=smoothstep(.52,.98,dot(reflection,vec3(-.58,.69,.43)));
        vec3 shine=vec3(0.);
        #ifdef TAKOKING
        if(${is('wet')}){
          // 両側の大きい照明を映し込み、丸い足に沿って光を流す
          float sidePanel=smoothstep(.65,.995,dot(reflection,vec3(.83,.42,.36)));
          shine=vec3(1.,.73,.89)*(.22*panel*panel+.16*sidePanel*sidePanel);
        }
        else
        #endif
        if(metal>.0){
          float band=smoothstep(.06,.32,reflection.y)*(1.-smoothstep(.35,.74,reflection.y));
          shine=vec3(1.,.81,.39)*(.68*band+1.15*panel*panel)*metal;
          #ifdef TAKOKING
          shine+=vec3(.86,.48,.12)*smoothstep(.52,.99,abs(reflection.x))*.36;
          #endif
        } else if(${is('mane')}) {
          shine=vec3(.18,.51,.96)*(.31*panel*panel+.12*softRim);
        } else if(${is('pearl')}) {
          shine=vec3(.82,1.,1.)*smoothstep(.89,.99,panel);
        } else if(${is('hair','fur','cloth')}) {
          shine=vec3(.64,.78,1.)*(.042+.09*(1.-gloss))*panel;
        } else if(${is('gloss','wet','lacquer','vinyl')}) {
          shine=vec3(1.,.92,.87)*panel*panel*(.21-.31*gloss);
        }
        if(${is('silk')}) shine=vec3(1.,.42,.36)*(.20*panel*panel+.10*smoothstep(.1,.9,panel));
        else if(${is('leather')}) shine=vec3(.80,.86,1.)*.20*panel*panel;
        else if(${is('leaf')}) shine=vec3(.92,1.,.70)*.22*panel*panel;
        if(${is('lamp','flame')}) reflectedLight.indirectSpecular*=.15; // 自分で光るので、映り込みで白けさせない
        reflectedLight.indirectSpecular+=shine;`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=own*shut;')
      .replace('#include <aomap_fragment>', `reflectedLight.indirectSpecular*=mix(.12,1.,shut); reflectedLight.directSpecular*=mix(.35,1.,shut);`);
  };
  base.customProgramCacheKey = () => 'boss-skin';
  base.needsUpdate = true;
  return {
    /** 灯りや炎のゆらぎを進める（秒）。 */
    advance(dt: number) { clock.value = (clock.value + dt) % 1000; },
    /** 画質の段階（game/quality.ts）に合わせる。hasFur は、上に毛の層を描いているか。描かない段では、根元の暗さも消す。 */
    detail(tier: number, hasFur = true) {
      fineness.value = tier < 2 ? 1 : 0;
      furred.value = hasFur ? 1 : 0;
    },
    dispose() { grain.dispose(); },
  };
}
