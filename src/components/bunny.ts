import * as THREE from 'three';
import { bands, coats, hasMoonRewards, ornaments, levelOf, Progress } from '../game/adventure';
import rawData from '../data/bunny.json';
import { touch } from '../game/quality';
import { bossSkin } from './bossSkin';
import { furCoat } from './furCoat';
import type { ActionType, JudgementGrade } from '../types/music';

/** 位置・面・[個数, 色, 材質]・すき間の陰・毛足の長さ・毛の向き（tools/bunny.py が書き出す） */
type PartTuple = [number[], number[], [number, string, number][], number[], number[]?, number[]?];
interface BunnyPayload {
  pivots: Record<string, [number, number, number]>;
  parts: Record<string, PartTuple>;
}

const bunnyData = rawData as unknown as BunnyPayload;
// 画面では小さく映るので、毛の層はボスより少なくする（画質の段階ごと）
// 2層以下では毛先がまばらな白い点に見えるので、いちばん軽い段では毛を描かない
const FUR_LAYERS = [8, 4, 3, 0];
// タイトルと着せかえは大きく映るので、層を減らすとざらついて見える
const CLOSE_LAYERS = [8, 6, 5, 0];
const GLOW = 0x1a0e13; // 体と毛が影で沈まないための、ごく弱い光

export interface BunnyPoseOptions {
  isBoss?: boolean;
  isHolding?: boolean;
  finale?: boolean;
  preview?: boolean;
  combo?: number;
  missAge?: number;
}

interface Spring1D {
  pos: number;
  vel: number;
}

function stepSpring(s: Spring1D, target: number, stiffness: number, damping: number, dt: number): number {
  const force = (target - s.pos) * stiffness;
  s.vel = (s.vel + force * dt) * Math.exp(-damping * dt);
  s.pos += s.vel * dt;
  return s.pos;
}

type Angles = [number, number, number];

/** 腕の角度を、別の構えへ割合 amount だけ近づける。 */
function turnTo(angles: Angles, pose: Angles, amount: number) {
  angles.forEach((angle, i) => { angles[i] = THREE.MathUtils.lerp(angle, pose[i], amount); });
}

/** 打撃エンベロープ：打った瞬間に素早く振り下ろし（0〜24ms）、弾んで戻る */
function strikeCurve(age: number): number {
  if (age >= 0.3) return 0;
  if (age < 0.024) return age / 0.024;
  const t = (age - 0.024) / 0.276;
  return Math.exp(-t * 5.2) * Math.cos(t * Math.PI * 1.35);
}

/**
 * Blenderで生成した10関節パーツ（胴・しっぽ・頭・目・左右耳・左右腕・左右足）を組み立て、
 * バネ物理による耳・しっぽのフォロースルー、自然なまばたき、肩関節回転による太鼓演奏・応援を表現する。
 * - close：大きく映る場面（タイトル・着せかえ）用。毛の層をあまり減らさず、画質の自動調整がないので軽めの段に固定する。
 * - plain：地図のように小さく映る場面用。毛や布を描き分けず、色だけで軽く描く。
 */
export function makeBunny(p: Progress, options?: { showMiniDrum?: boolean; plain?: boolean; close?: boolean }) {
  const level = levelOf(p.xp);
  const unlocked = hasMoonRewards(p);
  const legendary = unlocked && p.legendaryCoat;
  const showDrum = options?.showMiniDrum ?? level >= 3;

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.03,
    emissive: GLOW,
  });

  const geometries: THREE.BufferGeometry[] = [];
  const extraMaterials: THREE.Material[] = [material];

  function buildPartMesh(name: string): THREE.Mesh {
    const [positions, indices, runs, shade, coat, flow] = bunnyData.parts[name];
    const colors: number[] = [];
    const count = positions.length / 3;
    const skin = new Uint8Array(count * 4), spine = new Int16Array(count * 4);
    let at = 0;
    const silk = legendary && ['torso', 'armL', 'armR'].includes(name);
    for (const [n, hex, kind] of runs) {
      const dye = hex === '1b689f' ? (silk ? '311266' : coats[p.coat])
        : hex === 'ed3b42' ? (silk ? 'e82059' : bands[p.band]) : hex;
      const c = new THREE.Color('#' + dye);
      for (let i = 0; i < n; i++, at++) {
        colors.push(c.r, c.g, c.b);
        skin.set([kind, shade[at], 0, coat?.[at] ?? 0], at * 4);
        spine.set([0, 32767, 0, (flow?.[at] ?? 0) * 327.67], at * 4);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.scale(0.001, 0.001, 0.001);
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    if (!options?.plain) {
      geo.setAttribute('_skin', new THREE.BufferAttribute(skin, 4));
      geo.setAttribute('_spine', new THREE.BufferAttribute(spine, 4, true));
    }
    geo.setIndex(indices);
    geo.computeVertexNormals();
    geometries.push(geo);
    const mesh = new THREE.Mesh(geo, material);
    mesh.name = name;
    return mesh;
  }

  function pivotVec(name: string): THREE.Vector3 {
    const [x, y, z] = bunnyData.pivots[name];
    return new THREE.Vector3(x * 0.001, y * 0.001, z * 0.001);
  }

  function createJoint(name: string, parentPivot?: THREE.Vector3) {
    const group = new THREE.Group();
    const worldPivot = pivotVec(name);
    group.position.copy(worldPivot);
    if (parentPivot) group.position.sub(parentPivot);
    group.add(buildPartMesh(name));
    return { group, worldPivot };
  }

  const root = new THREE.Group();
  const bodyRig = new THREE.Group();
  root.add(bodyRig);

  // 足（bodyRig直下）
  const footL = createJoint('footL');
  const footR = createJoint('footR');
  bodyRig.add(footL.group, footR.group);

  // 胴体（腰ピボット）
  const torso = createJoint('torso');
  bodyRig.add(torso.group);

  // しっぽ・左右の腕・頭（胴体の子階層：胴体の傾きに自然追従し、肩が絶対に外れない）
  const tail = createJoint('tail', torso.worldPivot);
  const armL = createJoint('armL', torso.worldPivot);
  const armR = createJoint('armR', torso.worldPivot);
  armL.group.rotation.order = 'YXZ';
  armR.group.rotation.order = 'YXZ';
  const head = createJoint('head', torso.worldPivot);
  torso.group.add(tail.group, armL.group, armR.group, head.group);

  // 目・左右の耳（頭の子階層：うなずき・首かしげに追従しつつ耳がバネで揺れる）
  const eyes = createJoint('eyes', head.worldPivot);
  const earL = createJoint('earL', head.worldPivot);
  const earR = createJoint('earR', head.worldPivot);
  head.group.add(eyes.group, earL.group, earR.group);

  const item = ornaments[p.ornament ?? 0];
  if (unlocked && p.crown) head.group.add(buildPartMesh('crown'));
  else if (item?.part && item.level<=level) head.group.add(buildPartMesh(item.part));
  if (legendary) {
    torso.group.add(buildPartMesh('legend'));
    armL.group.add(buildPartMesh('armLTrim'));
    armR.group.add(buildPartMesh('armRTrim'));
  } else {
    torso.group.add(buildPartMesh('hem'));
    if (level>=4) torso.group.add(buildPartMesh('brocade'));
  }

  // Lv.3以上：手元のミニ和太鼓＋左右の手に握る可愛いミニ檜バチ
  let miniDrumBody: THREE.Group | null = null;
  let miniSkinMat: THREE.MeshStandardMaterial | null = null;
  const miniBachis: THREE.Group[] = [];

  if (showDrum) {
    const drumStand = new THREE.Group();
    drumStand.position.set(0, 0.21, 0.62);
    drumStand.rotation.x = 0.26;

    miniDrumBody = new THREE.Group();
    drumStand.add(miniDrumBody);

    const skinGeo = new THREE.CylinderGeometry(0.306, 0.306, 0.03, 32);
    miniSkinMat = new THREE.MeshStandardMaterial({
      color: 0xffe9b5,
      roughness: 0.48,
      emissive: new THREE.Color(0xfbbf24),
      emissiveIntensity: 0,
    });
    const standLegGeo = new THREE.CylinderGeometry(0.032, 0.04, 0.2, 8);
    const standLegMat = new THREE.MeshStandardMaterial({ color: 0x2c1824, roughness: 0.5 });

    geometries.push(skinGeo, standLegGeo);
    extraMaterials.push(miniSkinMat, standLegMat);

    const head = new THREE.Mesh(skinGeo, miniSkinMat);
    head.position.y = 0.122;
    miniDrumBody.add(buildPartMesh('drum'), head);

    for (const sx of [-0.18, 0.18]) {
      const leg = new THREE.Mesh(standLegGeo, standLegMat);
      leg.position.set(sx, -0.14, 0);
      leg.rotation.z = sx * 0.28;
      drumStand.add(leg);
    }
    root.add(drumStand);

    const bachiShaftGeo = new THREE.CylinderGeometry(0.022, 0.03, 0.34, 10);
    const bachiTipGeo = new THREE.SphereGeometry(0.024, 8, 8);
    const bachiMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.36 });
    geometries.push(bachiShaftGeo, bachiTipGeo);
    extraMaterials.push(bachiMat);

    for (const [s, armJoint] of [
      [-1, armL],
      [1, armR],
    ] as const) {
      const holder = new THREE.Group();
      holder.rotation.order = 'YXZ';
      // 腕ローカル空間での手のひら中心 (s*0.10, -0.22, 0.26) から前方のミニ太鼓中央へ向ける
      holder.position.set(s * 0.095, -0.225, 0.27);
      holder.rotation.set(1.66, -s * 0.34, 0);
      const shaft = new THREE.Mesh(bachiShaftGeo, bachiMat);
      shaft.position.y = 0.16;
      const tip = new THREE.Mesh(bachiTipGeo, bachiMat);
      tip.position.y = 0.33;
      holder.add(shaft, tip);
      armJoint.group.add(holder);
      miniBachis.push(holder);
    }
  }

  // 毛並みと、布・金・つやの描き分け。映り込みは、それぞれの舞台の明かり（scene.environment）を使う
  const skin = options?.plain ? undefined : bossSkin(material, null);
  const fur = options?.plain ? undefined : furCoat(root, options?.close ? CLOSE_LAYERS : FUR_LAYERS);
  if (fur) fur.material.emissive.setHex(GLOW);

  /** 画質の段階（game/quality.ts）に合わせる。 */
  function detail(tier: number) {
    skin?.detail(tier, fur?.detail(tier));
  }
  if (options?.close) detail(touch ? 2 : 1);

  // アニメーション内部状態（減衰バネ・まばたき・左右交互打撃・喜びジャンプ）
  let breath = 0;
  let dance = 0;
  let quiet = 0;
  let reach = 0;
  let cheerAge = 99;
  let leftStrikeAge = 99;
  let rightStrikeAge = 99;
  let nextPaw: 0 | 1 = 0;
  let drumSquash = 0;
  let drumFlash = 0;
  let prevHop = 0;
  let lastAutoStrikeKey = '';

  // まばたきタイマー（自然でランダムな間隔）
  let blinkCountdown = 1.8 + Math.random() * 2.2;
  let blinkAge = 99;

  const earPitchL: Spring1D = { pos: 0, vel: 0 };
  const earPitchR: Spring1D = { pos: 0, vel: 0 };
  const earRollL: Spring1D = { pos: 0, vel: 0 };
  const earRollR: Spring1D = { pos: 0, vel: 0 };
  const tailWag: Spring1D = { pos: 0, vel: 0 };
  const torsoSquash: Spring1D = { pos: 0, vel: 0 };

  function triggerStrike(grade: JudgementGrade | 'neutral' = 'neutral') {
    if (nextPaw === 0) {
      leftStrikeAge = 0;
    } else {
      rightStrikeAge = 0;
    }
    nextPaw = nextPaw === 0 ? 1 : 0;
    drumSquash = grade === 'perfect' ? 1.0 : 0.72;
    drumFlash = grade === 'perfect' ? 1.0 : 0.6;
    // バッチリ判定時はしっぽと耳も嬉しそうに弾む
    if (grade === 'perfect') {
      earPitchL.vel -= 2.2;
      earPitchR.vel -= 2.0;
      tailWag.vel += (nextPaw === 0 ? 1 : -1) * 5.5;
    }
  }

  function triggerCheer() {
    cheerAge = 0;
    blinkAge = 0;
    earPitchL.vel -= 3.5;
    earPitchR.vel -= 3.2;
  }

  function pose(
    beat: number,
    cue: ActionType | undefined,
    dt: number,
    aspect: number,
    opts: BunnyPoseOptions = {}
  ) {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    const smooth = 1 - Math.exp(-safeDt * 14);

    skin?.advance(safeDt);
    breath += safeDt*2.8;
    const miss = opts.missAge ?? -1;
    const encourage = miss>=0 && miss<1 ? Math.sin(miss*Math.PI)**2 : 0;
    dance += (THREE.MathUtils.smoothstep(opts.combo ?? 0, 3, 15)-dance)*smooth;
    const isRest = cue === 'rest';
    const isHold = Boolean(opts.isHolding || cue === 'hold');
    quiet += ((isRest ? 1 : 0) - quiet) * smooth;
    reach += ((isHold ? 1 : 0) - reach) * smooth;

    // 外部からの打撃通知がない場面（音だけ等）でも、tap拍の頭で自然に連動
    if (cue === 'tap' && beat >= 0) {
      const subStep = Math.floor(beat * 2);
      const key = `${subStep}`;
      const frac = beat * 2 - subStep;
      if (frac < 0.22 && key !== lastAutoStrikeKey && leftStrikeAge > 0.08 && rightStrikeAge > 0.08) {
        lastAutoStrikeKey = key;
        if (level >= 3) triggerStrike('neutral');
      }
    }

    leftStrikeAge = Math.min(99, leftStrikeAge + safeDt);
    rightStrikeAge = Math.min(99, rightStrikeAge + safeDt);
    cheerAge = Math.min(99, cheerAge + safeDt);
    drumSquash = Math.max(0, drumSquash - safeDt * 7.5);
    drumFlash = Math.max(0, drumFlash - safeDt * 5.5);

    // まばたき更新
    blinkCountdown -= safeDt;
    if (blinkCountdown <= 0) {
      blinkAge = 0;
      blinkCountdown = 2.4 + Math.random() * 2.8;
    }
    if (blinkAge < 1) blinkAge += safeDt;
    const blinkAmount =
      blinkAge < 0.13 ? Math.sin((blinkAge / 0.13) * Math.PI) : 0;
    eyes.group.scale.y = Math.max(0.08, 1 - blinkAmount * 0.92);

    // 1. リズムに同期した重心バウンス（拍の頭でしっかりクッション着地し、裏拍で軽やかに浮く）
    const activeGroove = (1 - quiet * 0.92) * (opts.finale ? 1.35 : 1);
    const beatFrac = ((beat % 1) + 1) % 1;
    // 滑らかなコサイン曲線（V字折り返しのカクつきゼロ）
    const bounceWave = 0.5 - 0.5 * Math.cos(beatFrac * Math.PI * 2);
    const cheerHop = cheerAge < 0.52 ? Math.sin((cheerAge / 0.52) * Math.PI) * 0.22 : 0;
    const baseHopAmp = opts.preview
      ? 0.035
      : level >= 2
      ? opts.isBoss
        ? 0.095
        : 0.135
      : 0.05;
    const hop = bounceWave * (baseHopAmp+.068*dance) * activeGroove + cheerHop;
    const hopVel = (hop - prevHop) / safeDt;
    prevHop = hop;

    // 1拍ごとの心地よい左右重心スウェイ
    const sway = Math.sin(beat * Math.PI) * activeGroove;
    const nod = Math.cos(beat * Math.PI * 2) * activeGroove;

    // 着地クッション＆ジャンプ伸びの微細なスクワッシュ＆ストレッチ（頭は逆補正して丸さを保つ）
    const targetSquash = THREE.MathUtils.clamp(-hopVel * 0.045 - (1 - bounceWave) * 0.025 * activeGroove, -0.07, 0.08);
    const sq = stepSpring(torsoSquash, targetSquash, 190, 14, safeDt);

    if (opts.preview) {
      root.scale.setScalar(1);
      root.position.set(0, 0, 0);
      const cheerSpin = cheerAge < 0.52 ? Math.sin((cheerAge / 0.52) * Math.PI) * 0.28 : 0;
      root.rotation.set(0, Math.sin(beat * 0.9) * 0.16 + cheerSpin, 0);
    } else {
      const portrait = aspect < 1.45;
      let size = Math.min(0.42, aspect * 0.28);
      let posX = -aspect * (portrait ? 1.18 : 1.04);
      // Keep the guide below the left grip when the drum fills a narrow stage.
      let baseY = portrait ? -1.05 : -0.89;
      if (opts.isBoss) {
        if (portrait) {
          size *= 1.24;
          posX = -0.97 * aspect;
          baseY = 0.12;
        } else {
          baseY = -1.04;
        }
      }
      root.scale.setScalar(size);
      root.position.set(posX, baseY, -4);
      root.rotation.set(0, 0.2, 0);
    }

    bodyRig.position.y = hop;
    bodyRig.rotation.z = sway * (.065 + dance*.11);
    bodyRig.position.x = sway*dance*.088;

    // 胴体の呼吸・前傾・長押し時の胸張り
    const torsoScaleY = 1 - sq + .016*Math.sin(breath);
    const torsoScaleXZ = 1 + sq * 0.55;
    torso.group.scale.set(torsoScaleXZ, torsoScaleY, torsoScaleXZ);
    torso.group.rotation.x =
      0.04 * nod +
      quiet * 0.12 -
      reach * 0.11 +
      (leftStrikeAge < 0.12 || rightStrikeAge < 0.12 ? 0.05 : 0);
    torso.group.rotation.y = sway * 0.08;

    // 頭は胴体の非等方スケールを打ち消して常にまんまる可愛い輪郭を維持
    head.group.scale.set(1 / torsoScaleXZ, 1 / torsoScaleY, 1 / torsoScaleXZ);
    head.group.rotation.x = 0.065 * nod + .2*encourage*Math.sin(miss*13) + quiet * 0.15 - reach * 0.16;
    head.group.rotation.z = -.18*encourage -sway * 0.075 - quiet * 0.05;
    head.group.rotation.y = sway * 0.06;

    // 2. 左右の耳のバネ物理フォロースルー（上昇時は後ろに寝て、着地でふわんと前に弾む）
    const earTargetPitch =
      THREE.MathUtils.clamp(-hopVel * 0.22, -0.34, 0.34) +
      0.05 * nod +
      quiet * 0.18 -
      reach * 0.12;
    const earTargetRollL = .064*Math.sin(breath) + -sway * 0.12 - reach * 0.1 - (opts.finale ? 0.12 * bounceWave : 0);
    const earTargetRollR = -.064*Math.sin(breath+.23) + -sway * 0.12 + reach * 0.1 + (opts.finale ? 0.12 * bounceWave : 0);

    // 左右でわずかにバネ定数を変えて、生き物らしい非対称の柔らかさを出す
    earL.group.rotation.x = stepSpring(earPitchL, earTargetPitch, 165, 9.2, safeDt);
    earR.group.rotation.x = stepSpring(earPitchR, earTargetPitch, 148, 8.6, safeDt);
    earL.group.rotation.z = stepSpring(earRollL, earTargetRollL, 140, 9.0, safeDt);
    earR.group.rotation.z = stepSpring(earRollR, earTargetRollR, 132, 8.5, safeDt);

    // しっぽのぷりぷり追従
    const tailTarget = sway * 0.35 + (opts.finale || reach > 0.3 ? Math.sin(beat * Math.PI * 4) * 0.28 : 0);
    tail.group.rotation.y = stepSpring(tailWag, tailTarget, 180, 10, safeDt);
    tail.group.rotation.x = -0.1 + bounceWave * 0.14;

    // 足のジャンプ蹴り出し＆着地クッション
    const footPitch = THREE.MathUtils.clamp(hop * 2.1, 0, 0.36);
    footL.group.rotation.x = footPitch + sway * 0.06;
    footR.group.rotation.x = footPitch - sway * 0.06;

    // 3. 肩関節でつながった自然な両腕アニメーション（分離・めり込みゼロ）
    const sL = strikeCurve(leftStrikeAge);
    const sR = strikeCurve(rightStrikeAge);

    // 腕の角度 [x, y, z]。基本の構え（小太鼓あり時はバチを構え、なし時はリズムに合わせて可愛く振る）
    const angleL: Angles = showDrum ? [-0.34 + sway * 0.12, 0.24, -0.06] : [-0.16 + sway * 0.24, 0.1, -0.08 - bounceWave * 0.08];
    const angleR: Angles = showDrum ? [-0.34 - sway * 0.12, -0.24, 0.06] : [-0.16 - sway * 0.24, -0.1, 0.08 + bounceWave * 0.08];

    // 打撃アクション（左右交互にスナップよく振り下ろし！）
    const snap = showDrum ? 0.42 : -0.45;
    angleL[0] += sL * snap;
    angleR[0] += sR * snap;

    if (!showDrum) {
      angleL[0] -= .88*dance*Math.max(0,sway);
      angleR[0] += .88*dance*Math.min(0,sway);
    }
    angleR[0] -= encourage*(.92 + .24*Math.sin(miss*22));
    angleR[2] += encourage*.52;

    // 長押し（hold）またはフィナーレ：小太鼓持ちなら高速交互ロール、素手なら可愛い両手バンザイ応援！
    const cheerBlend = Math.max(reach, opts.finale ? 0.9 : 0, cheerAge < 0.45 ? Math.sin((cheerAge / 0.45) * Math.PI) : 0);
    if (cheerBlend > 0.001) {
      if (showDrum && reach > 0.25 && !opts.finale && !opts.preview) {
        // 小太鼓をトントントンと高速交互ロール！
        const roll = Math.sin(beat * Math.PI * 8) * 0.22;
        angleL[0] = THREE.MathUtils.lerp(angleL[0], -0.16 + roll, reach);
        angleR[0] = THREE.MathUtils.lerp(angleR[0], -0.16 - roll, reach);
      } else {
        const wave = Math.sin(beat * Math.PI * 4) * 0.1;
        turnTo(angleL, [-1.36 + wave, -0.22, -0.56], cheerBlend);
        turnTo(angleR, [-1.36 - wave, 0.22, 0.56], cheerBlend);
      }
    }

    // 休符（rest・「うん！」）：胸の前で両手をピタッと揃えてお行儀よく待つポーズ
    if (quiet > 0.001) {
      turnTo(angleL, [-0.46, 0.62, 0.05], quiet);
      turnTo(angleR, [-0.46, -0.62, -0.05], quiet);
    }

    armL.group.rotation.set(...angleL);
    armR.group.rotation.set(...angleR);

    // 休符で胸に手を当てるとき、ミニバチが互いにぶつからないよう自然に下向きへ収める
    for (const bachi of miniBachis) bachi.rotation.x = 1.66 + quiet * 0.38;

    // ミニ太鼓の弾み＆発光
    if (miniDrumBody && miniSkinMat) {
      const rollPulse = showDrum && reach > 0.3 ? 0.04 * Math.abs(Math.sin(beat * Math.PI * 8)) : 0;
      const sy = 1 - drumSquash * 0.14 - rollPulse;
      const sxz = 1 + drumSquash * 0.09 + rollPulse * 0.6;
      miniDrumBody.scale.set(sxz, sy, sxz);
      miniSkinMat.emissiveIntensity = Math.max(drumFlash * 0.45, reach * 0.28);
    }
  }

  function dispose() {
    skin?.dispose();
    fur?.dispose();
    for (const g of geometries) g.dispose();
    for (const m of extraMaterials) m.dispose();
  }

  return { root, detail, pose, triggerStrike, triggerCheer, dispose };
}
