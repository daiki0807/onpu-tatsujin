import { prefersReducedMotion } from '../game/motion';
import { makeBunny } from './bunny';
import type { Progress } from '../game/adventure';
import { mountFestival } from './festivalVenue';
import { makeSparks } from './sparks';
import { makeRipples } from './ripples';
import { castKeyShadow, festivalEnvironment, prepareRenderer, shadowCatcher, withShadow } from './stageLight';
import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { soundEngine } from '../audio/SoundEngine';

import { mountTaiko, rebound, strike } from './taikoModel';

/**
 * タイトル画面の主役となるインタラクティブ3D和太鼓ショーケース
 * 左右に構えた2本の檜バチ（重なり・貫通ゼロ）がリズムよく揺れ、タップで交互に鼓面を叩いて波紋と火花が弾ける
 */
export const TitleHero3D: React.FC<{progress:Progress}> = ({progress}) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const hitQueueRef = useRef<number>(0);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const foyer=host.closest<HTMLElement>('.foyer')!;
    const measure = () => {
      foyer.toggleAttribute('data-tall',foyer.clientWidth < 1.12*foyer.clientHeight);
      foyer.style.setProperty('--h',foyer.clientHeight / 100+'px');
    };
    const sizing=new ResizeObserver(measure);
    sizing.observe(foyer);
    measure();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      host.classList.add('drum-fallback');
      return ()=>{sizing.disconnect();host.classList.remove('drum-fallback');};
    }

    const w = host.clientWidth || 640;
    const h = host.clientHeight || 220;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.3));
    renderer.setSize(w, h);
    prepareRenderer(renderer);
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, w / Math.max(1, h), 0.1, 60);
    camera.position.set(0, 2.42, 5.55);
    camera.lookAt(0, 0.24, 0);
    scene.add(camera);
    const bunny = makeBunny(progress,{showMiniDrum:true,close:true});
    camera.add(bunny.root);
    const still = prefersReducedMotion();
    const fireworks = makeSparks(camera,108,.076,{firework:true});
    let nextBurst = .15, beat = 0, previousBeat = -1;
    let portrait = false, drumX = 0, drumY = 0;
    function layout() {
      const aspect = camera.aspect;
      portrait = aspect < 1.12;
      const scale = portrait ? Math.min(.41,aspect*.54) : Math.min(.84,aspect*.43);
      stageGroup.scale.setScalar(scale);
      drumX = aspect*(portrait ? .35 : .94);
      drumY = portrait ? .14 : .19;
      ground.position.set(drumX,drumY-1.17*scale,0);
      hitLight.position.x=drumX;
      keyLight.target.position.x=drumX;
      keyLight.position.x=drumX+4;
    }
    const venue = mountFestival(camera,false);
    const surroundings = festivalEnvironment(renderer);
    scene.environment = surroundings.texture;
    scene.environmentIntensity = .62;

    scene.add(new THREE.HemisphereLight(0xfff7ed, 0x312e81, .7));
    const keyLight = new THREE.DirectionalLight(0xfff1d2, 1.85);
    keyLight.position.set(4, 7, 5);
    castKeyShadow(keyLight, 3.6, 512);
    scene.add(keyLight,keyLight.target);
    const ground = shadowCatcher(2.9, .55);
    ground.position.y = -.98;
    scene.add(ground);

    const warmRim = new THREE.PointLight(0xf97316, 1.8, 12);
    warmRim.position.set(-3, 2, 2);
    scene.add(warmRim);

    const hitLight = new THREE.PointLight(0xfde047, 0, 8);
    hitLight.position.set(0, 1.8, 1.2);
    scene.add(hitLight);

    // 3D和太鼓ステージルート（正面見下ろし角で鼓面を見やすく配置）
    const stageGroup = new THREE.Group();
    stageGroup.rotation.x = 0.34;
    scene.add(stageGroup);

    // 太鼓本体グループ（バネ弾性とゆっくりした回転を担当。バチとは独立させることでバチが裏へ回ったり重なったりしない）
    const drumSpinGroup = new THREE.Group();
    stageGroup.add(drumSpinGroup);

    const drum = mountTaiko(drumSpinGroup, .83, { color: progress.taikoColor, shape: progress.taikoShape });
    const {skinMat} = drum;

    // 黒漆風の太鼓台（下部の安定感）
    const standMat = new THREE.MeshStandardMaterial({ color: 0x1e1b4b, roughness: 0.38, metalness: 0.22 });
    const legGeo = new THREE.BoxGeometry(0.17, 0.85, 1.22);
    for (const sx of [-0.95, 0.95]) {
      const leg = new THREE.Mesh(legGeo, standMat);
      leg.position.set(sx, -0.46, 0);
      withShadow(leg);
      stageGroup.add(leg);
    }

    // 左右に独立して構える2本のテーパー付き檜バチ（互いに交差せず、鼓面 y=0.63 を絶対に貫通しない）
    const stickShaftGeo = new THREE.CylinderGeometry(0.046, 0.068, 1.48, 16);
    const stickTipGeo = new THREE.SphereGeometry(0.046, 12, 12);
    const stickPommelGeo = new THREE.SphereGeometry(0.068, 12, 12);
    const stickGripGeo = new THREE.CylinderGeometry(0.071, 0.073, 0.36, 16);
    const stickMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.34, metalness: 0.02 });
    const gripMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.46 });
    const tasselBandMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.75, roughness: 0.25 });
    const bandGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.045, 16);

    const createShowcaseBachi = (side: -1 | 1) => {
      const pivot = new THREE.Group();
      pivot.rotation.order = 'YXZ';
      pivot.position.set(side * 1.14, 1.32, 1.06);
      pivot.rotation.y = side * 0.46;

      // ローカル -Z 方向へ伸びるバチ（先端中心 z = -1.34）
      const shaft = new THREE.Mesh(stickShaftGeo, stickMat);
      shaft.rotation.x = -Math.PI / 2;
      shaft.position.z = -0.6;

      const tip = new THREE.Mesh(stickTipGeo, stickMat);
      tip.position.z = -1.34;

      const grip = new THREE.Mesh(stickGripGeo, gripMat);
      grip.rotation.x = -Math.PI / 2;
      grip.position.z = -0.02;

      const band = new THREE.Mesh(bandGeo, tasselBandMat);
      band.rotation.x = -Math.PI / 2;
      band.position.z = -0.2;

      const pommel = new THREE.Mesh(stickPommelGeo, gripMat);
      pommel.position.z = 0.16;

      pivot.add(shaft, tip, grip, band, pommel);
      withShadow(pivot);
      stageGroup.add(pivot);
      return pivot;
    };

    const leftBachi = createShowcaseBachi(-1);
    const rightBachi = createShowcaseBachi(1);

    // タップ時の波紋リング＆火花パーティクル
    const ripples = makeRipples(stageGroup);
    const sparks = makeSparks(stageGroup,48,.065,{bounce:{y:.66,radius:1.15}});

    const spawnHitEffect = (side: -1 | 1) => {
      ripples.emit(0xfde047, side * .3, .68, .02, 2.1, .48, .85);
      // 太鼓はゆっくり回っているので、打点を革の向きに合わせて戻す
      const spin = -drumSpinGroup.rotation.y, hx = side * .61, hz = .04;
      drum.hit(hx * Math.cos(spin) + hz * Math.sin(spin), hz * Math.cos(spin) - hx * Math.sin(spin), 0xfde047, 1);
      sparks.emit(0xfde047, .13, side * .61, .71, .04, 0, 0, 0, 5);

      for (let i = 0; i < 10; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 1.3 + Math.random() * 1.9;
        sparks.emit(i % 2 ? 0xfb923c : 0xfde047, .45,
          side * .61 + Math.cos(ang) * .15, .68, .04 + Math.sin(ang) * .15,
          Math.cos(ang) * spd, 2.2 + Math.random() * 1.8, Math.sin(ang) * spd, .5 + Math.random() * .7);
      }
    };

    // 周囲を漂う金色の光粒（ボケ演出）
    const orbs = new THREE.InstancedMesh(
      new THREE.SphereGeometry(.028,8,8),
      new THREE.MeshBasicMaterial({transparent:true,opacity:.78,depthWrite:false}),22
    );
    orbs.frustumCulled=false;
    orbs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i=0; i<orbs.count; i++) {
      orbs.setColorAt(i,new THREE.Color(i%2 ? 0xffb464 : 0xffea86));
    }
    const orbPose=new THREE.Matrix4();
    scene.add(orbs);

    layout();
    const ro = new ResizeObserver(() => {
      if (!host) return;
      const nw = host.clientWidth;
      const nh = host.clientHeight;
      if (nw <= 0 || nh <= 0) return;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      layout();
      venue.layout();
      renderer.setSize(nw, nh);
    });
    ro.observe(host);

    let rafId = 0;
    let prev = performance.now();
    const spring = {drumScaleY:1, drumScaleVel:0};
    let drumTiltZ = 0;
    let flash = 0;
    let leftAge = 99;
    let rightAge = 99;
    let nextSide: 0 | 1 = 0;

    let visible = true;
    const observer = new IntersectionObserver(([entry])=>{visible=entry.isIntersecting});
    observer.observe(host);
    const animate = (time: number) => {
      rafId = requestAnimationFrame(animate);
      if (!visible || (time-prev < 15 && !hitQueueRef.current)) return;
      const dt = THREE.MathUtils.clamp((time - prev) / 1000, 0, .05);
      prev = time;
      const now = still ? 0 : time;
      const aspect=camera.aspect;
      if (!still) {
        beat+=dt*1.55;
        if (Math.floor(beat)!==previousBeat) {
          previousBeat=Math.floor(beat);
          bunny.triggerStrike();
        }
        nextBurst-=dt;
        if (nextBurst<=0) {
          const side = Math.random()<.5 ? 1 : -1;
          const x = aspect*(portrait ? side*2.22 : 1.15 + side*.7);
          const color = side>0 ? 0xffb334 : 0x4bdaff;
          for(let i=0;i<52;i++){
            const radius = i%2 ? 1.9 : 1.32;
            fireworks.emit(i%3 ? color : 0xffebb8,1.15,x,1.56,-9,
              radius*Math.cos(i*2.4),radius*Math.sin(i*2.4)+.42,0);
          }
          nextBurst=2.25;
        }
      }
      fireworks.update(dt);
      camera.position.x = .37*Math.sin(now*.00045);
      camera.lookAt(0,.24,0);

      while (hitQueueRef.current > 0) {
        hitQueueRef.current -= 1;
        const side: -1 | 1 = nextSide === 0 ? -1 : 1;
        if (nextSide === 0) leftAge = 0;
        else rightAge = 0;
        nextSide = nextSide === 0 ? 1 : 0;
        spring.drumScaleY = .97;
        spring.drumScaleVel = -.32;
        drumTiltZ = side * .018;
        flash = 2.2;
        spawnHitEffect(side);
        if(!still) {
          bunny.triggerCheer();
          nextBurst=Math.min(.08,nextBurst);
        }
      }

      // 太鼓胴のみ滑らかに回転し、ステージ全体は心地よく呼吸浮遊する
      drumSpinGroup.rotation.y = Math.sin(now * .00068) * .36;
      stageGroup.position.set(drumX,drumY + Math.sin(now * .0022) * .028,0);
      bunny.pose(beat,undefined,dt,aspect,{preview:true});
      bunny.root.scale.setScalar(portrait ? Math.min(.30,aspect*.38) : Math.min(.49,aspect*.32));
      bunny.root.position.set(aspect*(portrait ? -.71 : .045),portrait ? -.36 : -.77,-4);
      bunny.root.rotation.y+=.23;
      stageGroup.rotation.y = Math.sin(now * 0.0011) * 0.12;

      // バネ弾性によるリアルな太鼓の伸縮
      const clampedY = rebound(spring, dt);
      const squashXZ = 1 + (1 - clampedY) * 0.36;
      drumSpinGroup.scale.set(squashXZ, clampedY, squashXZ);

      drumTiltZ *= Math.pow(0.006, dt);
      stageGroup.rotation.z = drumTiltZ;

      flash = Math.max(0, flash - dt * 6.5);
      hitLight.intensity = flash;
      skinMat.emissiveIntensity = 0.07 + flash * 0.16;

      leftAge = Math.min(99, leftAge + dt);
      rightAge = Math.min(99, rightAge + dt);
      const groove = Math.sin(now * .0046) * .055;
      const contact = Math.asin((.76 * .83 * clampedY + .046 - 1.32) / 1.34);
      leftBachi.rotation.x = THREE.MathUtils.lerp(.025 + groove, contact, strike(leftAge));
      rightBachi.rotation.x = THREE.MathUtils.lerp(.025 - groove, contact, strike(rightAge));

      drum.update(dt);
      ripples.update(dt);
      sparks.update(dt);

      for (let i=0; i<orbs.count; i++) {
        const angle=i/orbs.count*Math.PI*2 + now*(.00022+i%3*.00012);
        orbPose.makeTranslation(
          Math.cos(angle)*(2.05+i%4*.62),
          -.3+i%5*.42+Math.sin(now*.0022+angle)*.25,
          Math.sin(angle)*.65-1.9
        );
        orbs.setMatrixAt(i,orbPose);
      }
      orbs.instanceMatrix.needsUpdate=true;
      venue.update(now,5);
      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      sizing.disconnect();
      ro.disconnect();
      observer.disconnect();
      bunny.dispose();
      fireworks.dispose();
      ripples.dispose();
      surroundings.dispose();
      keyLight.dispose();
      sparks.dispose();
      orbs.dispose();
      venue.dispose();
      ground.geometry.dispose();
      ground.material.dispose();
      for (const g of [
        legGeo,
        stickShaftGeo,
        stickTipGeo,
        stickPommelGeo,
        stickGripGeo,
        bandGeo,
        orbs.geometry,
      ]) {
        g.dispose();
      }
      for (const m of [standMat, stickMat, gripMat, tasselBandMat, orbs.material]) {
        m.dispose();
      }
      drum.dispose();
      renderer.dispose();
    };
  }, [progress]);

  const handleTapDrum = async () => {
    hitQueueRef.current = Math.min(4, hitQueueRef.current + 1);
    await soundEngine.unlock();
    soundEngine.playTaikoDon();
  };

  return (
    <div
      className="title-hero-3d-wrap"
      role="button" tabIndex={0} aria-label="太鼓をたたく"
      onKeyDown={e=>{if(e.key===' ' || e.key==='Enter'){e.preventDefault(); if(!e.repeat) void handleTapDrum();}}}
      onClick={handleTapDrum}
      title="タップして和太鼓の音をためしてみよう！"
    >
      <div ref={hostRef} className="title-hero-3d-canvas" />

    </div>
  );
};
