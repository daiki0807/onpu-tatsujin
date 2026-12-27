import { PadContacts } from '../game/PadContacts';
import { prefersReducedMotion } from '../game/motion';
import { makeFestivalCheers } from './festivalCheers';
import '../styles/rhythmFeedback.css';
import { BossIntro } from './BossIntro';
import { makeEntrance } from './entranceStage';
import { playRange } from '../game/entrance';
import { makeFinisherFx } from './finisherFx';
import { IMPACT_MS, FULL_HITS } from '../game/finisher';
import { mountFestival } from './festivalVenue';
import { arenaRim, hasArena, mountArena } from './bossArena';
import { makeBeatBurst, type Accent } from './beatBurst';
import { makeSparks } from './sparks';
import { makeRipples } from './ripples';
import { castKeyShadow, festivalEnvironment, prepareRenderer, footing, withShadow, shadowCatcher } from './stageLight';
import { QualityGovernor, TIERS, touch } from '../game/quality';
import { mountTaiko, rebound, strike } from './taikoModel';
import { GameIcon } from './GameIcon';
import { soundEngine } from '../audio/SoundEngine';
import { GuardianScenery, BattleEffects, type BattleState } from './Battle';
import { addGuardian } from './guardianModel';
import { Festival } from './Festival';
import { makeBunny } from './bunny';
import type { ActionType } from '../types/music';
import React, { forwardRef, useEffect, useLayoutEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { JudgementGrade } from '../types/music';
import { R } from './RubyText';

export interface TaikoStage3DHandle {
  triggerHit: (grade?: JudgementGrade | 'neutral') => void;
  triggerRestSuccess: (demo?: boolean) => void;
  triggerHoldComplete: (grade?: 'perfect'|'good') => void;
  triggerRestOops: () => void;
  triggerFinisher: () => void;
  setBeatPhase: (beat: number, cue: ActionType | undefined, finale: boolean, nearPerfect:boolean, justMissed:boolean) => void;
  setHoldingState: (holding: boolean, demo?: boolean) => void;
  setCombo: (combo: number) => void;
}

interface TaikoStage3DProps {
  fight?: BattleState;
  onPressDown: (timeStamp?:number) => boolean | void;
  onPressUp: (timeStamp?:number) => void;
  isMobileLayout: boolean;
  pet: import('../game/adventure').Progress;
  peak: number;
  comboCutin: number | null;
  isListenTurn?: boolean;
  preparing?: boolean;
  onStageReady: () => void;
  onIntroEnd?: () => void;
  inputDisabled?: boolean;
  finisherCharging?: boolean;
}

const VALID_KEYS = new Set(['Space', 'KeyF', 'KeyJ', 'Enter']);

// バチの先が革に当たる位置（左右対称）
const STRIKE_X = .68;

interface Burst { color: number; count: number; ringColor: number; side: -1 | 0 | 1; power: number; rolling?: boolean; accent?: Accent }

export const TaikoStage3D = forwardRef<TaikoStage3DHandle, TaikoStage3DProps>(
  (
    {
      fight,
      pet,
      peak,
      comboCutin,
      onPressDown,
      onPressUp,
      isMobileLayout,
      isListenTurn = false, preparing = false,
      onStageReady, onIntroEnd,
      inputDisabled = false,
      finisherCharging = false,
    },
    ref
  ) => {
    const [venueReady,setVenueReady]=useState(false);
    const [modelReady,setModelReady]=useState(false);
    const introClock = useRef(0);
    const inIntro = useRef(!!onIntroEnd);
    const [introRange] = useState(() => onIntroEnd && fight
      ? playRange(fight.guardian.model, prefersReducedMotion()) : undefined);
    inIntro.current = !!onIntroEnd;
    const [modelFailed,setModelFailed]=useState(false);
    // Only confirmed hits count, including a hold once it has lasted long enough.
    const previousFight = useRef(fight);
    const [strikeFx,setStrikeFx] = useState<{id:number;guard:boolean;heavy:boolean}>();
    const pendingImpact = useRef({at:-1000, power:0});
    useLayoutEffect(() => {
      const prev = previousFight.current;
      previousFight.current = fight;
      if (!prev || fight?.phase !== 'rhythm' || fight.hits <= prev.hits) return;
      const guard = fight.guards > prev.guards;
      const heavy = fight.skills > prev.skills || (fight.hp === 1 && prev.hp > 1);
      const reduced = prefersReducedMotion();
      const delay = reduced ? 0 : 100;
      pendingImpact.current = {at:performance.now()+delay, power:reduced ? .2 : heavy ? 1.32 : .88};
      setStrikeFx({id:fight.hits,guard,heavy});
      if (!guard) soundEngine.playBossImpact(heavy,delay/1000);
    },[fight]);
    const block = useRef(fight?.block);
    block.current=fight?.block;
    const inputDisabledRef = useRef(inputDisabled);
    inputDisabledRef.current = inputDisabled;
    const hits = useRef(0);
    hits.current = fight?.chargeHits ?? 0;
    const firedAt = useRef<number | null>(null);
    const finisherChargingRef = useRef(finisherCharging);
    finisherChargingRef.current = finisherCharging;
    const containerRef = useRef<HTMLDivElement>(null);
    const [contacts] = useState(() => new PadContacts());
    const [webglFailed, setWebglFailed] = useState(false);

    // アニメーション制御用のMutable状態（Reactの再描画なしで60fps直結）
    const animState = useRef({
      drumScaleY: 1,
      drumScaleVel: 0,
      drumTilt: 0,
      leftStickAge: 99,
      rightStickAge: 99,
      nextSide: 0, // 0 = left, 1 = right
      isHolding: false, playerHold: false,
      beatPhase: -4, cue: undefined as ActionType | undefined, finale: false, peak: 0,
      combo: 0, nearPerfect:false, lastMiss: -1,
      flashIntensity: 0,
      flashColor: new THREE.Color('#fde047'),
      pendingBursts: [] as Burst[],
      pendingBunnyHits: [] as (JudgementGrade | 'neutral')[],
      pendingFireworks: 0,
    });

    useImperativeHandle(ref, () => ({
      triggerHit(grade = 'neutral') {
        const s = animState.current;
        const accent = grade==='perfect'||grade==='good' ? grade : undefined;
        s.drumScaleY = grade==='perfect' ? .942 : .97;
        s.drumScaleVel = -.32;
        s.drumTilt = s.nextSide === 0 ? -.013 : .013;
        const side = s.nextSide === 0 ? -1 : 1;
        if (s.nextSide === 0) {
          s.leftStickAge = 0;
        } else {
          s.rightStickAge = 0;
        }
        s.nextSide = 1 - s.nextSide;
        if (s.pendingBunnyHits.length < 6) s.pendingBunnyHits.push(grade);

        let colorHex = 0xfb923c;
        let count = 10;
        if (grade === 'perfect') {
          colorHex = 0xfde047;
          count = 18;
        } else if (grade === 'good') {
          colorHex = 0x4ade80;
          count = 12;
        } else if (grade === 'miss') {
          colorHex = 0xf87171;
          count = 6;
        }
        s.flashColor.setHex(colorHex);
        s.flashIntensity = grade === 'perfect' ? 2.4 : 1.4;
        const power = grade === 'perfect' ? 1 : grade === 'miss' ? .45 : .72;
        if (s.pendingBursts.length < 3) s.pendingBursts.push({ color: colorHex, count, ringColor: colorHex, side, power, accent });
      },
      triggerHoldComplete(grade='perfect') {
        const s=animState.current;
        const perfect=grade==='perfect', color=perfect?0xffd45b:0x4ade80;
        s.flashColor.setHex(color);
        s.flashIntensity=perfect?2.1:1.4;
        if(s.pendingBursts.length<3) s.pendingBursts.push({color,count:perfect?14:9,ringColor:perfect?0xffee87:0xdcfce7,side:0,power:perfect?1.17:.72,accent:perfect?'release':'good'});
      },
      triggerRestSuccess(demo=false) {
        const s = animState.current;
        s.flashColor.setHex(0x38bdf8);
        s.flashIntensity = 1.6;
        if (s.pendingBursts.length < 3) s.pendingBursts.push({ color: 0x7dd3fc, count: 12, ringColor: 0x38bdf8, side: 0, power: .7, accent:demo?undefined:'rest' });
      },
      triggerRestOops() {
        const s = animState.current;
        s.drumScaleY = 0.94;
        s.flashColor.setHex(0xf87171);
        s.flashIntensity = 1.5;
        if (s.pendingBursts.length < 3) s.pendingBursts.push({ color: 0xfca5a5, count: 6, ringColor: 0xef4444, side: 0, power: .5 });
      },
      triggerFinisher() {
        const s = animState.current;
        firedAt.current = performance.now();
        s.drumScaleY = .935;
        s.drumScaleVel = 0.14;
        s.drumTilt = 0;
        s.leftStickAge = 0;
        s.rightStickAge = 0;
        s.flashColor.setHex(0xfde047);
        s.flashIntensity = 3.2;
        s.finale = true;
        s.pendingBunnyHits.push('perfect');
        s.pendingBursts.push({ color: 0xfde047, count: 24, ringColor: 0xf97316, side: -1, power: 1.2 });
        s.pendingBursts.push({ color: 0xfb923c, count: 16, ringColor: 0xfde047, side: 1, power: 1.2 });
      },
      setBeatPhase(beat, cue, finale, nearPerfect, justMissed) {
        const s = animState.current;
        s.cue = cue;
        s.nearPerfect = nearPerfect;
        if (justMissed) s.lastMiss = performance.now();
        if (finale && !s.finale) s.pendingFireworks += 3;
        s.finale = finale;
        animState.current.beatPhase = beat;
      },
      setHoldingState(holding: boolean,demo=false) {
        animState.current.playerHold = holding && !demo;
        animState.current.isHolding = holding;
      },
      setCombo(combo: number) {
        const s = animState.current;
        s.peak = Math.max(s.peak, combo);
        if (combo > s.combo && combo >= 10 && combo % 10 === 0) {
          s.pendingFireworks += Math.min(3, combo/10);
        }
        s.combo = combo;
      },
    }));

    // 入力を受け付けなくなったら押しっぱなしの記録を消す（離した合図が届かず、次に押せなくなるのを防ぐ）
    useEffect(() => {
      if (!inputDisabled) return;
      contacts.clear();
    }, [contacts, inputDisabled]);

    // キーボード入力のバインド
    useEffect(() => {
      const handleKeyDown = (e: KeyboardEvent) => {
        if (!VALID_KEYS.has(e.code)) return;
        if (inputDisabledRef.current) return;
        e.preventDefault();
        if (!e.repeat) contacts.down(e.code, e.timeStamp, onPressDown);
      };
      const handleKeyUp = (e: KeyboardEvent) => {
        if (!VALID_KEYS.has(e.code)) return;
        if (inputDisabledRef.current) return;
        e.preventDefault();
        contacts.up(e.code, e.timeStamp, onPressUp);
      };
      window.addEventListener('keydown', handleKeyDown);
      window.addEventListener('keyup', handleKeyUp);
      return () => {
        window.removeEventListener('keydown', handleKeyDown);
        window.removeEventListener('keyup', handleKeyUp);
      };
    }, [contacts, onPressDown, onPressUp]);

    // Three.js シーンの構築＆60fpsアニメーションループ
    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const darkShrine = fight?.guardian.model === 'kaguraou';
      const mobileHeavy = darkShrine && !!window.matchMedia?.('(pointer: coarse)').matches;
      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: mobileHeavy ? 'high-performance' : 'default' });
      } catch {
        setWebglFailed(true);
        onStageReady();
        return;
      }

      prepareRenderer(renderer);
      const governor = new QualityGovernor();
      // High-density touch screens keep 3D PBR materials and antialiasing. Avoid
      // the extra shadow pass and multiple mirrored objects until needed.
      if(mobileHeavy) governor.tier=Math.max(2,governor.tier);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, TIERS[governor.tier].ratio));
      renderer.setSize(container.clientWidth || 640, container.clientHeight || 300);
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();

      const width = container.clientWidth || 640;
      const height = container.clientHeight || 300;
      const camera = new THREE.PerspectiveCamera(42, width / Math.max(1, height), 0.1, 100);
      scene.add(camera);
      const surroundings = festivalEnvironment(renderer,darkShrine);
      scene.environment = surroundings.texture;
      scene.environmentIntensity = .62;
      const bunny = makeBunny(pet);
      camera.add(bunny.root);
      withShadow(bunny.root);
      const boss=fight ? addGuardian(camera,fight.guardian.model,surroundings.texture,()=>setModelFailed(true)) : undefined;
      const formBeat=fight?.guardian.formBeat;
      let entrance=boss && introRange && inIntro.current ? makeEntrance(fight!.guardian.model,boss.actor,()=>setModelReady(true)) : undefined;
      let warmed = false, battleCompiled=false, warmDrawn=false;
      const finisher = fight ? makeFinisherFx(camera, fight.guardian.model) : undefined;
      const reduced = prefersReducedMotion();
      let impact = pendingImpact.current;
      let exploded = false;
      let charge = 0;
      const arena = Boolean(fight && hasArena(fight.guardian.model));
      let sceneryLoaded = false;
      const sceneryReady = () => { sceneryLoaded = true; setVenueReady(true); };
      const venue = arena ? mountArena(camera, fight!.guardian.model, sceneryReady)
        : mountFestival(camera, Boolean(boss), sceneryReady);
      const updateCameraForLayout = (w: number, h: number) => {
        const aspect = w / Math.max(1, h);
        camera.aspect = aspect;
        if (aspect < 1.15) {
          // スマホ縦持ち：太鼓を中央に大きく見やすく配置
          camera.position.set(0, 4.3, 6.2);
          camera.lookAt(0, 0.2, 0);
        } else {
          // PC・タブレット横画面：臨場感のある斜め上から見下ろす太鼓ステージ
          camera.position.set(0, 3.6, 5.4);
          camera.lookAt(0, 0.35, 0);
        }
        camera.updateProjectionMatrix();
        if (boss && container.parentElement) {
          // Guardian sits in camera space. Project its chest into the effects overlay.
          const chest = boss.foot(new THREE.Vector3());
          chest.y += boss.size()*1.69;
          chest.applyMatrix4(camera.projectionMatrix);
          const style = container.parentElement.style;
          style.setProperty('--strike-x', (50+50*chest.x)+'%');
          style.setProperty('--strike-y', (50-50*chest.y)+'%');
        }
        venue.layout();
      };
      updateCameraForLayout(width, height);

      // ライティング（暖かなお祭りステージ光）
      const hemiLight = new THREE.HemisphereLight(0xfff7ed, darkShrine ? 0x302046 : 0x3b1d0c, .62);
      scene.add(hemiLight);

      const dirLight = new THREE.DirectionalLight(0xfff3dc, 1.75);
      // ボス戦では反対側から当て、ボスの影が太鼓の革にかからないようにする
      dirLight.position.set(boss ? -4 : 4, 8, 5);
      castKeyShadow(dirLight, 4.4);
      if(mobileHeavy)dirLight.castShadow=false; // do not compile shadow-sampling variants on this budget
      scene.add(dirLight);
      const effectiveTier=()=>mobileHeavy ? Math.max(2,governor.tier) : governor.tier;
      const applyTier = () => {
        const level=effectiveTier(),tier = TIERS[level];
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, tier.ratio));
        // 影の計算だけを止める。光の構成は変えないので、材質の作り直しは起きない
        dirLight.shadow.autoUpdate = tier.shadow;
        dirLight.shadow.needsUpdate = tier.shadow;
        dirLight.shadow.intensity = tier.shadow ? 1 : 0;
        boss?.detail(level);
        bunny.detail(level);
      };
      applyTier();

      const rimLight = new THREE.DirectionalLight(arena ? arenaRim(fight!.guardian.model) : 0xfb923c, 0.7);
      rimLight.position.set(-5, 3, -4);
      scene.add(rimLight);

      const hitLight = new THREE.PointLight(0xfde047, 0, 10);
      hitLight.position.set(0, 2.2, 0.8);
      scene.add(hitLight);

      // 太鼓の下に柔らかい影を落とす
      const floorGeo = new THREE.CircleGeometry(2.55, 48);
      const shade = document.createElement('canvas');
      shade.width = shade.height = 128;
      const ctx = shade.getContext('2d')!;
      const fade = ctx.createRadialGradient(64,64,0,64,64,64);
      fade.addColorStop(0, '#0e0413');
      fade.addColorStop(.55, '#100319de');
      fade.addColorStop(1, '#12051a00');
      ctx.fillStyle = fade;
      ctx.fillRect(0,0,128,128);
      const shadow = new THREE.CanvasTexture(shade);
      shadow.colorSpace = THREE.SRGBColorSpace;
      const floorMat = new THREE.MeshBasicMaterial({
        map: shadow,
        toneMapped: false,
        depthWrite: false,
        transparent: true,
        opacity: .86,
      });
      const floor = new THREE.Mesh(floorGeo, floorMat);
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -1.25;
      scene.add(floor);
      const drumGround = shadowCatcher(3.2, .55);
      scene.add(drumGround);
      // もちとボスはカメラに固定されているので、足元の影を受ける床も一緒に動かす
      const bunnyGround = footing(shadow), bossGround = footing(shadow);
      const bossFoot = new THREE.Vector3();
      camera.add(bunnyGround.root);
      if (boss) camera.add(bossGround.root);
      let bossShaded = false;

      // ========== 3D和太鼓グループ ==========
      const taikoRoot = new THREE.Group();
      // 少しプレイヤー側に傾けて鼓面がよく見えるようにする
      taikoRoot.rotation.x = 0.28;
      taikoRoot.position.y = 0.15;
      scene.add(taikoRoot);

      const drumBodyGroup = new THREE.Group();
      taikoRoot.add(drumBodyGroup);

      const drum = mountTaiko(drumBodyGroup, 1, { color: pet.taikoColor, shape: pet.taikoShape });
      const {skinMat} = drum;

      // 3.5 長押し中にふわっと浮かび上がる金色オーラリング
      const auraGeo = new THREE.TorusGeometry(1.62, 0.045, 10, 48);
      const auraMat = new THREE.MeshBasicMaterial({
        color: 0xffc93a,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        toneMapped: false,
        blending: THREE.AdditiveBlending,
      });
      const holdAuraMesh = new THREE.Mesh(auraGeo, auraMat);
      holdAuraMesh.rotation.x = Math.PI / 2;
      holdAuraMesh.position.y = 0.85;
      taikoRoot.add(holdAuraMesh);

      // 4. 太鼓台（黒漆風の脚）
      const standMat = new THREE.MeshStandardMaterial({
        color: 0x1e1b4b,
        roughness: 0.35,
        metalness: 0.25,
      });
      [-1.15, 1.15].forEach((xPos) => {
        const legGeo = new THREE.BoxGeometry(0.2, 1.5, 1.6);
        const leg = new THREE.Mesh(legGeo, standMat);
        leg.position.set(xPos, -0.78, 0);
        withShadow(leg);
        taikoRoot.add(leg);
      });

      // ========== 左右の3Dバチ（テーパー＆丸先端の本格檜バチ） ==========
      const stickGeo = new THREE.CylinderGeometry(0.056, 0.088, 1.92, 18);
      const stickTipGeo = new THREE.SphereGeometry(0.056, 12, 12);
      const stickPommelGeo = new THREE.SphereGeometry(0.088, 12, 12);
      const stickMat = new THREE.MeshStandardMaterial({
        color: 0xfde68a,
        roughness: 0.35,
        metalness: 0.02,
      });
      const gripGeo = new THREE.CylinderGeometry(0.091, 0.094, 0.44, 16);
      const gripMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.46 });
      const collarGeo = new THREE.CylinderGeometry(0.096, 0.096, 0.05, 16);
      const collarMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.25, metalness: 0.78 });

      const createBachi = (side: -1 | 1) => {
        const pivot = new THREE.Group();
        pivot.rotation.order = 'YXZ';
        pivot.position.set(side * 1.48, 1.62, 1.58);

        // ローカル -Z 方向に伸びる（先端中心 z = -1.80）
        const stick = new THREE.Mesh(stickGeo, stickMat);
        stick.rotation.x = -Math.PI / 2;
        stick.position.z = -0.84;

        const tip = new THREE.Mesh(stickTipGeo, stickMat);
        tip.position.z = -1.80;

        // グリップ部分の朱色装飾テープ＆金帯
        const grip = new THREE.Mesh(gripGeo, gripMat);
        grip.rotation.x = -Math.PI / 2;
        grip.position.z = -0.08;

        const collar = new THREE.Mesh(collarGeo, collarMat);
        collar.rotation.x = -Math.PI / 2;
        collar.position.z = -0.3;

        const pommel = new THREE.Mesh(stickPommelGeo, gripMat);
        pommel.position.z = 0.14;

        pivot.add(stick, tip, grip, collar, pommel);
        // 鼓面の中央を見やすく開けつつ、打撃時に左右中央を正確に捉える角度
        pivot.rotation.y = side * 0.46;
        pivot.rotation.z = -side * 0.08;
        taikoRoot.add(pivot);
        withShadow(pivot);
        return pivot;
      };

      const leftBachi = createBachi(-1);
      const rightBachi = createBachi(1);

      // ========== お祭り提灯（拍に合わせてふんわり滑らかに灯る） ==========
      const lanterns: { group: THREE.Group; phase: number; mat: THREE.MeshStandardMaterial; glow: number; baseColor: THREE.Color }[] = [];
      const cheers = boss ? undefined : makeFestivalCheers(camera,reduced);
      let gold = 0;
      const goldLantern = new THREE.Color(darkShrine?0xc63732:0xffab1f);
      const activeLanternColor = new THREE.Color(darkShrine?0xff593e:0xffd346);
      const lanternConfigs = darkShrine ? [
        {color:0x8f1830,phase:0},{color:0x9c2439,phase:1.6},{color:0x9c2439,phase:3.1},{color:0x8f1830,phase:4.5},
      ] : [
        { color: 0xf97316, phase: 0 },
        { color: 0xf59e0b, phase: 1.6 },
        { color: 0xef4444, phase: 3.1 },
        { color: 0xf97316, phase: 4.5 },
      ];
      // 紙の濃淡と竹ひごを発光にも重ね、点灯時も縞が残るようにする。
      const paper = document.createElement('canvas');
      paper.width = 16;
      paper.height = 256;
      const ink = paper.getContext('2d')!;
      const light = ink.createLinearGradient(0,0,0,256);
      light.addColorStop(0,'#794339');
      light.addColorStop(.4,'#fffdfa');
      light.addColorStop(.6,'#fffdfa');
      light.addColorStop(1,'#794339');
      ink.fillStyle = light;
      ink.fillRect(0,0,16,256);
      ink.fillStyle = '#56210d88';
      for (let y=0; y<256; y+=16) ink.fillRect(0,y,16,3);
      const ribs = new THREE.CanvasTexture(paper);
      ribs.colorSpace = THREE.SRGBColorSpace;
      // The lacquer end caps and hanging cords share one draw call.
      const caps = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(.18,.18,.09,12),
        new THREE.MeshStandardMaterial({color:0x1e293b,roughness:.5}),12
      );
      caps.frustumCulled=false;
      caps.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      camera.add(caps);
      const capPose = new THREE.Matrix4();
      lanternConfigs.forEach((cfg) => {
        const g = new THREE.Group();
        const bodyGeo = new THREE.SphereGeometry(0.36, 16, 14);
        bodyGeo.scale(1, 1.32, 1);
        const bodyMat = new THREE.MeshStandardMaterial({
          map: ribs, emissiveMap: ribs,
          color: cfg.color,
          emissive: new THREE.Color(cfg.color),
          emissiveIntensity: 0.2,
          roughness: 0.6,
          toneMapped: false, // 灯ったときに白く抜けず、提灯の色を保つ
        });
        const body = new THREE.Mesh(bodyGeo, bodyMat);
        g.add(body);

        camera.add(g);
        lanterns.push({ group: g, phase: cfg.phase, mat: bodyMat, glow: 0, baseColor: new THREE.Color(cfg.color) });
      });

      // ========== 衝撃波リング＆火花＆フィーバー打ち上げ花火 ==========
      const accents = reduced ? undefined : makeBeatBurst(taikoRoot);
      const ripples = makeRipples(taikoRoot);
      const sparks = makeSparks(taikoRoot,72,.085,{bounce:{y:.8,radius:1.4}});
      const fireworks = makeSparks(camera,120,.07,{firework:true});
      const fireworkColors = [0xfde047, 0xf472b6, 0x38bdf8, 0x4ade80, 0xfb923c, 0xc084fc];

      const spawnFirework = () => {
        const cx = (Math.random() < .5 ? -1 : 1) * camera.aspect * (.95 + Math.random() * .8);
        const cy = .75 + Math.random() * .7;
        const cz = -6;
        const colorHex = fireworkColors[Math.floor(Math.random() * fireworkColors.length)];
        // 球の表面へ均等に散らすと、菊の花のように丸く開く
        const count = 30;
        for (let i = 0; i < count; i++) {
          const theta = i * 2.39996;
          const phi = Math.acos(1 - 2 * (i + .5) / count);
          const speed = (i % 3 ? 2.9 : 1.6) + Math.random() * .3;
          fireworks.emit(i % 3 ? colorHex : 0xfff3c4, .8 + Math.random() * .4, cx, cy, cz,
            Math.sin(phi) * Math.cos(theta) * speed,
            Math.cos(phi) * speed + .6,
            Math.sin(phi) * Math.sin(theta) * speed);
        }
      };

      const spawnBurst = ({ color, count, ringColor, side, power, rolling, accent }: Burst) => {
        const x = side * STRIKE_X;
        if(accent && effectiveTier()<3) accents?.hit(x,accent,animState.current.combo);
        if(!reduced) ripples.emit(ringColor, x * .35, .815, 0, accent==='release'?3.1:2.5, accent ? .38 : .5, .85 * power);
        if (side) {
          // 当たった一点の閃き。画面全体は光らせず、長押しの連打中はまたたかないよう出さない
          const perfect = power === 1 && !rolling;
          drum.hit(x, 0, rolling ? 0x2a2008 : color, reduced ? .45*power : perfect ? 1.28 : power);
          if (perfect && !reduced && effectiveTier() < 3) {
            // Let a gold crown break from the vibrating head before the softer embers.
            for (let i=0;i<8;i++) {
              const a=(i+.5)*Math.PI/4;
              sparks.emit(i%2 ? 0xffb318 : 0xffe890,.28,x,.84,0,
                4.5*Math.cos(a),3.2,4.5*Math.sin(a),1.45);
            }
          }
          if (!rolling) sparks.emit(color, .13, x, .86, 0, 0, 0, 0, reduced ? 2.2 : 4.4 * power);
        }
        if(reduced) return;
        for (let i = 0; i < count; i++) {
          const angle = Math.random() * Math.PI * 2;
          // 低く速く飛ぶ粒と、高く上がる粒を混ぜる
          const low = i % 3 !== 0;
          const speed = (low ? 2.6 : 1) + Math.random() * (low ? 2.6 : 1.3);
          const reach = side ? .08 : .2 + Math.random() * .6;
          sparks.emit(i % 4 ? color : 0xfff3c4, .34 + Math.random() * .36,
            x + Math.cos(angle) * reach, .84, Math.sin(angle) * reach,
            Math.cos(angle) * speed, (low ? 1.3 : 3.6) + Math.random() * 2, Math.sin(angle) * speed,
            .5 + Math.random() * .7);
        }
      };

      // リサイズ追従
      const resizeObserver = new ResizeObserver(() => {
        if (!container) return;
        const w = container.clientWidth;
        const h = container.clientHeight;
        if (w <= 0 || h <= 0) return;
        renderer.setSize(w, h);
        updateCameraForLayout(w, h);
      });
      resizeObserver.observe(container);

      // 60fps 描画ループ
      let rafId = 0;
      let prevTime = performance.now();
      // Let the first draw and its GPU work finish before starting the audio clock.
      // A missing backdrop must never prevent play with the built-in scenery.
      let firstDrawMs: number | undefined;
      let warmFrames = 0;
      let ready = false;
      let lastShadowMs = -Infinity;
      let rollBlend = 0;
      let holdSparkTimer = 0;
      let rollSide: -1 | 1 = 1;
      let feverFireworkTimer = 0;


      const animate = (now: number) => {
        rafId = requestAnimationFrame(animate);
        const dt = THREE.MathUtils.clamp((now - prevTime) / 1000, 0, .05);
        if (governor.sample(now - prevTime)) applyTier();
        prevTime = now;

        // 登場シーンの間は、演奏の舞台とは別の場面だけを動かして描く
        if (entrance && introRange) {
          if (inIntro.current) {
            // Prepare the battle and intro in separate frames, before starting
            // the intro clock. Never compile both scenes in the first draw.
            if (!warmed && boss!.actor.loaded()) {
              warmed=true;
              if(darkShrine) boss!.pose(-4,undefined,-1000,false,false);
              if(!mobileHeavy){withShadow(boss!.actor.root);bossShaded=true;}
              venue.update(now,0,effectiveTier());
              renderer.compileAsync(scene,camera).then(()=>{battleCompiled=true;},()=>{battleCompiled=true;});
              return;
            }
            if (warmed && !warmDrawn) {
              if(!battleCompiled)return;
              // Upload strike geometry in the existing hidden battle draw.
              const effects = [sparks, ripples, accents];
              for (const fx of effects) fx?.warmup(true);
              renderer.render(scene,camera);
              for (const fx of effects) fx?.warmup(false);
              warmDrawn=true;
              return;
            }
            const t = introRange.still || !introClock.current ? introRange.from
              : Math.min(introRange.to, (performance.now() - introClock.current) / 1000);
            // 登場シーンは補正なしの色で作ってある。赤い体がピンクに寄らないよう元のまま描く
            renderer.toneMapping = fight?.guardian.model === 'kaguraou' ? THREE.NeutralToneMapping : THREE.NoToneMapping;
            entrance.update(t, camera.aspect, introRange.still, renderer);
            entrance.render(renderer);
            prepareRenderer(renderer);
            return;
          }
          entrance.leave();
          entrance.dispose();
          entrance = undefined;
        }

        const s = animState.current;

        const firing = firedAt.current !== null;
        const fireAge = firing ? Math.max(0,(now-firedAt.current!)/1000) : -1;
        charge = THREE.MathUtils.damp(charge, Math.min(1,hits.current/FULL_HITS), 21, dt);
        if (finisher && !reduced && hits.current) {
          // Linger close during the wind-up, then pull back as the wave lands.
          const after = Math.max(0,fireAge-IMPACT_MS/1000);
          const rise = THREE.MathUtils.smoothstep(fireAge,0,IMPACT_MS/1000);
          const pull = 1-THREE.MathUtils.smoothstep(after,0,.34);
          const zoom = 1 + (.029*charge + .036*rise)*pull;
          if (camera.zoom !== zoom) {
            camera.zoom = zoom;
            camera.updateProjectionMatrix();
          }
        }
        if (!exploded && fireAge >= IMPACT_MS/1000) {
          exploded=true;
          if (!reduced) s.pendingFireworks += 1 + Math.floor(3*charge);
        }
        // 溜まっているバースト・ウサギ打撃・打ち上げ花火を発火
        while (s.pendingBursts.length > 0) {
          const b = s.pendingBursts.shift()!;
          spawnBurst(b);
        }
        while (s.pendingBunnyHits.length > 0) {
          const g = s.pendingBunnyHits.shift()!;
          bunny.triggerStrike(g);
        }
        if (reduced) s.pendingFireworks=0;
        else if (effectiveTier() >= 2) s.pendingFireworks=Math.min(1,s.pendingFireworks);
        while (s.pendingFireworks > 0) {
          s.pendingFireworks -= 1;
          spawnFirework();
        }

        // 30コンボ達成時は定期的に夜空に3D打ち上げ花火！
        const isFever = !reduced && s.combo >= 30 && effectiveTier() < 3;
        if (isFever) {
          feverFireworkTimer += dt;
          if (feverFireworkTimer > 1.05) {
            feverFireworkTimer = 0;
            spawnFirework();
          }
        } else {
          feverFireworkTimer = 0;
        }

        // 1. 太鼓本体のバネ復元（なめらかな弾力）＋ 1拍目の微かな脈動
        const downbeatPulse = Math.max(0, 1 - (((s.beatPhase % 4) + 4) % 4) * 2.2);
        const clampedY = rebound(s, dt);
        const squashXZ = 1 + (1 - clampedY) * 0.35 + downbeatPulse * 0.015;
        drumBodyGroup.scale.set(squashXZ, clampedY, squashXZ);
        rimLight.intensity = 0.65 + downbeatPulse * 0.55;

        s.drumTilt *= Math.pow(0.005, dt);
        drumBodyGroup.rotation.z = s.drumTilt;

        // 2. ホールド中／必殺チャージ中の金色発光＋金色オーラリング＋連続キラキラ粒
        if (s.isHolding || finisherChargingRef.current) {
          const isCharging = finisherChargingRef.current && !s.isHolding;
          const pulse = (isCharging ? .08 + .26*charge : 0.45) + Math.sin(now * (isCharging ? 0.012 : 0.025)) * 0.2;
          skinMat.emissive.setHex(0xf59e0b);
          skinMat.emissiveIntensity = pulse;
          hitLight.color.setHex(0xfde047);
          hitLight.intensity = (isCharging ? .4 + charge*1.15 : 2.0) + Math.sin(now * 0.02) * 0.55;
          auraMat.opacity = Math.min(0.92, auraMat.opacity + dt * 7);
          holdAuraMesh.position.y = 0.88 + Math.sin(now * 0.012) * 0.14;
          holdAuraMesh.scale.setScalar((isCharging ? 1 + charge*.16 : 1.0) + Math.sin(now * 0.018) * 0.08);
          holdSparkTimer += reduced && isCharging ? 0 : dt;
          if (holdSparkTimer > (isCharging ? .24 - .14*charge : 0.085)) {
            holdSparkTimer = 0;
            spawnBurst({ color: 0xfde047, count: 3, ringColor: 0xfacc15, side: rollSide, power: .42, rolling: true });
            rollSide = rollSide === 1 ? -1 : 1;
          }
        } else {
          auraMat.opacity = Math.max(0, auraMat.opacity - dt * 6);
          s.flashIntensity = Math.max(0, s.flashIntensity - dt * 6.5);
          skinMat.emissive.copy(s.flashColor);
          skinMat.emissiveIntensity = s.flashIntensity * 0.05;
          hitLight.color.copy(s.flashColor);
          hitLight.intensity = s.flashIntensity * .8;
        }

        // 3. 左右のバチ：音と完全同期する高速振り下ろし＆弾性リバウンド＋長押し時の交互連打ロール
        const idleSway = Math.sin(s.beatPhase * Math.PI) * 0.065;
        s.leftStickAge = Math.min(99, s.leftStickAge + dt);
        s.rightStickAge = Math.min(99, s.rightStickAge + dt);

        // 打点は太鼓の沈み込みに合わせる。長押しの開始と終了をなめらかにつなぐ。
        rollBlend = THREE.MathUtils.damp(rollBlend, s.isHolding ? 1 : 0, 23, dt);
        const wave = Math.sin(now * .042);
        const contact = Math.asin((.76 * clampedY + .056 - 1.62) / 1.8);
        const left = THREE.MathUtils.lerp(.16 + idleSway, contact, strike(s.leftStickAge));
        const right = THREE.MathUtils.lerp(.16 - idleSway, contact, strike(s.rightStickAge));
        leftBachi.rotation.x = THREE.MathUtils.lerp(left, THREE.MathUtils.lerp(-.1,contact,(1+wave)/2),rollBlend);
        rightBachi.rotation.x = THREE.MathUtils.lerp(right, THREE.MathUtils.lerp(-.1,contact,(1-wave)/2),rollBlend);

        // カメラ座標に固定。ウサギの関節・耳バネ物理・休符ポーズをボス戦でもそのまま活かす
        bunny.pose(s.beatPhase, s.cue, dt, camera.aspect, {
          isBoss: Boolean(boss),
          combo: s.combo,
          missAge: s.lastMiss < 0 ? -1 : Math.max(0,now-s.lastMiss)/1000,
          isHolding: s.isHolding,
          finale: s.finale,
        });
        if (!boss) {
          taikoRoot.scale.setScalar(Math.min(1, camera.aspect * 1.15));
        } else {
          const a = camera.aspect;
          taikoRoot.scale.setScalar(Math.min(1, a * (a < 1.45 ? 0.86 : 0.46)));
          taikoRoot.position.y = a < 1.45 ? -1.05 : 0.15;
          if (now >= pendingImpact.current.at) impact = pendingImpact.current;
          boss.pose(s.beatPhase, s.cue, impact.at, s.finale, block.current?.kind==='eighth_pair', dt, charge, fireAge, impact.power,
            formBeat !== undefined && s.beatPhase >= formBeat + 2);
          finisher?.update(dt, firing ? 1 : finisherChargingRef.current ? charge : -1, fireAge, hits.current, block.current, s.beatPhase);
        }
        const active = ((Math.floor(s.beatPhase) % 4) + 4) % 4;
        cheers?.update(s.beatPhase,s.peak,dt);
        gold = THREE.MathUtils.damp(gold,s.nearPerfect ? 1 : 0,7,dt);
        lanterns.forEach((l, idx) => {
          const lit = idx === active;
          const targetGlow = lit ? 1 : 0;
          const rate = lit ? 18 : 6.5;
          l.glow += (targetGlow - l.glow) * (1 - Math.exp(-dt * rate));
          const size = Math.min(0.9, camera.aspect * 0.82);
          l.group.position.set((idx - 1.5) * camera.aspect * 1.42, 2.16, -7);
          l.group.scale.setScalar(size * (0.76 + l.glow * 0.24));
          l.group.rotation.z = Math.sin(now * 0.0022 + l.phase) * 0.075;
          l.group.updateMatrix();
          capPose.makeTranslation(0,.46,0).premultiply(l.group.matrix);
          caps.setMatrixAt(idx*2,capPose);
          capPose.makeTranslation(0,-.46,0).premultiply(l.group.matrix);
          caps.setMatrixAt(idx*2+1,capPose);
          capPose.makeScale(.065,8,.065);
          capPose.setPosition(l.group.position.x,2.16+.46*l.group.scale.y+.36,-7);
          caps.setMatrixAt(8+idx,capPose);
          l.mat.color.copy(l.baseColor).lerp(goldLantern,gold);
          l.mat.emissive.copy(l.mat.color).lerp(activeLanternColor, l.glow);
          l.mat.emissiveIntensity = darkShrine ? .23 + l.glow*.68 + gold*.2 : .18 + l.glow * 1.38 + gold*.58;
        });

        caps.instanceMatrix.needsUpdate=true;

        // 床と足元の影の位置をそろえる
        const drumSize = taikoRoot.scale.x;
        const ground = taikoRoot.position.y - 1.4 * drumSize;
        floor.position.y = ground;
        floor.scale.setScalar(drumSize);
        drumGround.position.y = ground + .01;
        drumGround.scale.setScalar(drumSize);
        bunnyGround.place(bunny.root.position, bunny.root.scale.x, 1.9);
        if (boss) {
          if (!bossShaded && boss.actor.loaded()) {
            bossShaded = true;
            // Projected contact shadows stay under both characters. On mobile
            // the backplate/normal-map shading is sufficient to keep the lion dimensional.
            if (!mobileHeavy) withShadow(boss.actor.root);
          }
          bossGround.place(boss.foot(bossFoot), boss.size(), 3);
        }

        // 5. 革の震え・波紋・火花
        accents?.update(dt,s.playerHold,effectiveTier());
        drum.update(dt);
        ripples.update(dt);
        sparks.update(dt);
        fireworks.update(dt);
        venue.update(now,s.peak,effectiveTier());
        // Keep the character animation at full speed. During the eight-beat
        // transformation only, refresh dynamic shadows at most 30 times/sec.
        if (touch && formBeat !== undefined && TIERS[effectiveTier()].shadow) {
          const transforming = s.beatPhase >= formBeat && s.beatPhase < formBeat + 8;
          dirLight.shadow.autoUpdate = !transforming;
          if (transforming && now - lastShadowMs >= 32) {
            dirLight.shadow.needsUpdate = true;
            lastShadowMs = now;
          }
        }
        renderer.render(scene, camera);
        if (!ready) {
          firstDrawMs ??= now;
          if (sceneryLoaded || now - firstDrawMs >= 1200) {
            if (++warmFrames >= 2) {
              ready = true;
              onStageReady();
            }
          }
        }
      };

      rafId = requestAnimationFrame(animate);

      return () => {
        cancelAnimationFrame(rafId);
        finisher?.dispose();
        venue.dispose();
        entrance?.leave();
        entrance?.dispose();
        boss?.close();
        bunny.dispose();
        cheers?.dispose();
        resizeObserver.disconnect();
        accents?.dispose();
        ripples.dispose();
        sparks.dispose();
        surroundings.dispose();
        dirLight.dispose();
        fireworks.dispose();
        caps.dispose();
        ribs.dispose();
        shadow.dispose();
        drum.dispose();
        scene.traverse(node => {
          if (node instanceof THREE.Mesh) {
            node.geometry.dispose();
            for (const mat of [node.material].flat()) mat.dispose();
          }
        });
        renderer.dispose();
      };
    }, []);

    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      if (inputDisabledRef.current) return;
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      contacts.down(e.pointerId, e.timeStamp, onPressDown);
    };

    const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
      if (inputDisabledRef.current) return;
      e.preventDefault();
      contacts.up(e.pointerId, e.timeStamp, onPressUp);
    };

    return (
      <div
        className={`taiko-3d-stage ${isMobileLayout ? 'stage-mobile' : 'stage-desktop'} ${
          isListenTurn ? 'stage-listen-mode' : ''
        }`}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUpOrCancel}
        onPointerCancel={handlePointerUpOrCancel}
        onLostPointerCapture={handlePointerUpOrCancel}
        onContextMenu={(e) => e.preventDefault()}
      >
        {comboCutin !== null && (
          <div className="combo-cutin" aria-live="polite" key={comboCutin}
            data-tier={Math.min(3,Math.floor(comboCutin/10))}>
            <GameIcon name={comboCutin>=30?'medal':comboCutin>=20?'burst':comboCutin>=10?'star':'pet'}/>
            <strong>{comboCutin}</strong>
            <span>コンボ!!</span>
          </div>
        )}
        {/* 立体の舞台は空まで3Dで描くので、後ろの平らな絵はいらない */}
        {!(venueReady && fight && hasArena(fight.guardian.model)) && <Festival venue={venueReady} peak={fight ? 0 : peak} />}
        {fight && !(venueReady && hasArena(fight.guardian.model)) && <GuardianScenery model={fight.guardian.model}/>}
        {fight && <div className="shrine-lights" aria-hidden="true">
          <i/><i/><i/><i/>
        </div>}
        {webglFailed ? (
          <div className="taiko-fallback-pad">
            <span><GameIcon name="pet"/> {preparing ? 'じゅんび' : 'ここを たたく！'}</span>
          </div>
        ) : (
          <div ref={containerRef} className="taiko-3d-canvas-host" />
        )}

        {/* 下部操作ガイドオーバーレイ（邪魔にならない半透明ピル） */}
        {fight && onIntroEnd ? <BossIntro guardian={fight.guardian} clock={introClock} range={introRange!}
          ready={modelReady} failed={modelFailed || webglFailed} onEnd={onIntroEnd}/>
        : fight ? <BattleEffects state={fight} strike={strikeFx} fallback={modelFailed || webglFailed}/> : <div className="taiko-3d-hint-pill" aria-hidden="true">
          {preparing ? 'リズムに のって じゅんび' : isListenTurn ? (
            <>
              <GameIcon name="listen"/> <R k="今" r="いま" />は <R k="お手本" r="おてほん" />を きいてね！
            </>
          ) : isMobileLayout ? (
            <>
              <GameIcon name="taiko"/> <R k="太鼓" r="たいこ" />をタップ ＆ <R k="長押" r="ながお" />しOK！
            </>
          ) : (
            <>
              <GameIcon name="taiko"/> クリック / タッチ / スペース・F・Jキー（<R k="長押" r="ながお" />しOK）
            </>
          )}
        </div>}
      </div>
    );
  }
);

TaikoStage3D.displayName = 'TaikoStage3D';
