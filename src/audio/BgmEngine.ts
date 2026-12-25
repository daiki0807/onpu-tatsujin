import type { MeasureBanner } from '../types/music';

/** MIDIノート番号を周波数(Hz)へ変換 */
function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

type LeadVoice = 'shinobue' | 'shamisen' | 'koto' | 'electric' | 'brass';
type ArpVoice = 'koto' | 'shamisen' | 'strings';

interface StepNote {
  step: number; // 0..63 (16分音符単位、4小節=16拍)
  midi: number;
  len: number; // 16分音符数
  vel?: number;
}

interface BossThemeConfig {
  id: string;
  title: string;
  leadVoice: LeadVoice;
  subLeadVoice?: LeadVoice;
  arpVoice: ArpVoice;
  lead: StepNote[];
  arp: StepNote[];
  bass: StepNote[];
  percStyle: 'festival' | 'lantern' | 'ninja' | 'wave' | 'thunder' | 'dragon';
  wetAmount: number;
}

/** ボス専用バトルBGM定義（各64ステップ = 4小節 = 16拍ループ） */
export const BOSS_THEMES: Record<string, BossThemeConfig> = {
  // 1. ドンドン：はじまりの神社 — 勇壮な赤おに祭囃子ロック（Dヨナ抜き / Dマイナー）
  dondon: {
    id: 'dondon',
    title: '赤おに祭囃子ロック',
    leadVoice: 'shinobue',
    subLeadVoice: 'shamisen',
    arpVoice: 'shamisen',
    percStyle: 'festival',
    wetAmount: 0.24,
    lead: [
      // Bar 1 (0..15): 勇ましく始まる神社モチーフ
      { step: 0, midi: 62, len: 3, vel: 0.9 },
      { step: 3, midi: 65, len: 1, vel: 0.75 },
      { step: 4, midi: 67, len: 2, vel: 0.95 },
      { step: 6, midi: 69, len: 2, vel: 1.0 },
      { step: 8, midi: 72, len: 3, vel: 0.95 },
      { step: 11, midi: 69, len: 1, vel: 0.8 },
      { step: 12, midi: 67, len: 2, vel: 0.85 },
      { step: 14, midi: 65, len: 2, vel: 0.8 },
      // Bar 2 (16..31): プレイヤーのターンを煽る上昇フレーズ
      { step: 16, midi: 69, len: 2, vel: 0.95 },
      { step: 18, midi: 72, len: 2, vel: 0.9 },
      { step: 20, midi: 74, len: 4, vel: 1.0 },
      { step: 24, midi: 72, len: 2, vel: 0.9 },
      { step: 26, midi: 69, len: 2, vel: 0.88 },
      { step: 28, midi: 67, len: 2, vel: 0.92 },
      { step: 30, midi: 69, len: 2, vel: 0.85 },
      // Bar 3 (32..47): 掛け合い風のリズミカル展開
      { step: 32, midi: 74, len: 2, vel: 1.0 },
      { step: 34, midi: 74, len: 1, vel: 0.8 },
      { step: 35, midi: 72, len: 1, vel: 0.8 },
      { step: 36, midi: 69, len: 2, vel: 0.92 },
      { step: 38, midi: 67, len: 2, vel: 0.85 },
      { step: 40, midi: 65, len: 2, vel: 0.9 },
      { step: 42, midi: 67, len: 2, vel: 0.92 },
      { step: 44, midi: 69, len: 4, vel: 0.95 },
      // Bar 4 (48..63): 力強い決めフレーズ
      { step: 48, midi: 72, len: 2, vel: 0.95 },
      { step: 50, midi: 74, len: 2, vel: 1.0 },
      { step: 52, midi: 77, len: 3, vel: 1.0 },
      { step: 55, midi: 74, len: 1, vel: 0.85 },
      { step: 56, midi: 72, len: 2, vel: 0.9 },
      { step: 58, midi: 69, len: 2, vel: 0.9 },
      { step: 60, midi: 74, len: 4, vel: 1.0 },
    ],
    arp: [
      { step: 0, midi: 50, len: 2 }, { step: 2, midi: 57, len: 2 }, { step: 4, midi: 62, len: 2 }, { step: 6, midi: 57, len: 2 },
      { step: 8, midi: 53, len: 2 }, { step: 10, midi: 57, len: 2 }, { step: 12, midi: 60, len: 2 }, { step: 14, midi: 57, len: 2 },
      { step: 16, midi: 55, len: 2 }, { step: 18, midi: 62, len: 2 }, { step: 20, midi: 65, len: 2 }, { step: 22, midi: 62, len: 2 },
      { step: 24, midi: 57, len: 2 }, { step: 26, midi: 60, len: 2 }, { step: 28, midi: 64, len: 2 }, { step: 30, midi: 60, len: 2 },
      { step: 32, midi: 50, len: 2 }, { step: 34, midi: 57, len: 2 }, { step: 36, midi: 62, len: 2 }, { step: 38, midi: 57, len: 2 },
      { step: 40, midi: 58, len: 2 }, { step: 42, midi: 62, len: 2 }, { step: 44, midi: 65, len: 2 }, { step: 46, midi: 62, len: 2 },
      { step: 48, midi: 55, len: 2 }, { step: 50, midi: 60, len: 2 }, { step: 52, midi: 62, len: 2 }, { step: 54, midi: 60, len: 2 },
      { step: 56, midi: 57, len: 2 }, { step: 58, midi: 62, len: 2 }, { step: 60, midi: 57, len: 2 }, { step: 62, midi: 60, len: 2 },
    ],
    bass: [
      { step: 0, midi: 38, len: 4 }, { step: 4, midi: 38, len: 2 }, { step: 6, midi: 41, len: 2 },
      { step: 8, midi: 43, len: 4 }, { step: 12, midi: 45, len: 4 },
      { step: 16, midi: 43, len: 4 }, { step: 20, midi: 43, len: 2 }, { step: 22, midi: 41, len: 2 },
      { step: 24, midi: 45, len: 4 }, { step: 28, midi: 45, len: 2 }, { step: 30, midi: 48, len: 2 },
      { step: 32, midi: 38, len: 4 }, { step: 36, midi: 41, len: 4 },
      { step: 40, midi: 46, len: 4 }, { step: 44, midi: 45, len: 4 },
      { step: 48, midi: 43, len: 4 }, { step: 52, midi: 48, len: 4 },
      { step: 56, midi: 45, len: 4 }, { step: 60, midi: 38, len: 4 },
    ],
  },

  // 2. ノビール：ちょうちん通り — 宵闇の陰旋法・妖艶ちょうちん幻想曲（E陰旋法）
  nobiru: {
    id: 'nobiru',
    title: '宵闇ちょうちん幻想曲',
    leadVoice: 'shinobue',
    arpVoice: 'koto',
    percStyle: 'lantern',
    wetAmount: 0.36,
    lead: [
      // Bar 1: ゆらめく提灯の炎（E-F-A-B-C）
      { step: 0, midi: 64, len: 4, vel: 0.88 },
      { step: 4, midi: 65, len: 2, vel: 0.92 },
      { step: 6, midi: 69, len: 2, vel: 0.95 },
      { step: 8, midi: 71, len: 4, vel: 1.0 },
      { step: 12, midi: 72, len: 2, vel: 0.9 },
      { step: 14, midi: 71, len: 2, vel: 0.85 },
      // Bar 2: ふわりと伸びるフレーズ
      { step: 16, midi: 69, len: 3, vel: 0.9 },
      { step: 19, midi: 71, len: 1, vel: 0.78 },
      { step: 20, midi: 76, len: 4, vel: 1.0 },
      { step: 24, midi: 72, len: 2, vel: 0.92 },
      { step: 26, midi: 71, len: 2, vel: 0.88 },
      { step: 28, midi: 69, len: 4, vel: 0.85 },
      // Bar 3: 高音で妖しく踊る火の玉
      { step: 32, midi: 76, len: 2, vel: 0.95 },
      { step: 34, midi: 77, len: 2, vel: 1.0 },
      { step: 36, midi: 76, len: 2, vel: 0.9 },
      { step: 38, midi: 72, len: 2, vel: 0.88 },
      { step: 40, midi: 71, len: 3, vel: 0.92 },
      { step: 43, midi: 72, len: 1, vel: 0.82 },
      { step: 44, midi: 69, len: 4, vel: 0.88 },
      // Bar 4: 余韻を残す着地
      { step: 48, midi: 65, len: 2, vel: 0.9 },
      { step: 50, midi: 69, len: 2, vel: 0.92 },
      { step: 52, midi: 71, len: 2, vel: 0.96 },
      { step: 54, midi: 72, len: 2, vel: 0.95 },
      { step: 56, midi: 71, len: 2, vel: 0.9 },
      { step: 58, midi: 65, len: 2, vel: 0.86 },
      { step: 60, midi: 64, len: 4, vel: 0.92 },
    ],
    arp: [
      { step: 0, midi: 52, len: 2 }, { step: 2, midi: 59, len: 2 }, { step: 4, midi: 60, len: 2 }, { step: 6, midi: 64, len: 2 },
      { step: 8, midi: 57, len: 2 }, { step: 10, midi: 64, len: 2 }, { step: 12, midi: 65, len: 2 }, { step: 14, midi: 64, len: 2 },
      { step: 16, midi: 53, len: 2 }, { step: 18, midi: 60, len: 2 }, { step: 20, midi: 64, len: 2 }, { step: 22, midi: 69, len: 2 },
      { step: 24, midi: 52, len: 2 }, { step: 26, midi: 59, len: 2 }, { step: 28, midi: 64, len: 2 }, { step: 30, midi: 59, len: 2 },
      { step: 32, midi: 57, len: 2 }, { step: 34, midi: 64, len: 2 }, { step: 36, midi: 69, len: 2 }, { step: 38, midi: 72, len: 2 },
      { step: 40, midi: 53, len: 2 }, { step: 42, midi: 60, len: 2 }, { step: 44, midi: 65, len: 2 }, { step: 46, midi: 64, len: 2 },
      { step: 48, midi: 50, len: 2 }, { step: 50, midi: 57, len: 2 }, { step: 52, midi: 60, len: 2 }, { step: 54, midi: 65, len: 2 },
      { step: 56, midi: 52, len: 2 }, { step: 58, midi: 59, len: 2 }, { step: 60, midi: 64, len: 2 }, { step: 62, midi: 59, len: 2 },
    ],
    bass: [
      { step: 0, midi: 40, len: 6 }, { step: 6, midi: 41, len: 2 },
      { step: 8, midi: 45, len: 6 }, { step: 14, midi: 43, len: 2 },
      { step: 16, midi: 41, len: 6 }, { step: 22, midi: 40, len: 2 },
      { step: 24, midi: 40, len: 4 }, { step: 28, midi: 47, len: 4 },
      { step: 32, midi: 45, len: 6 }, { step: 38, midi: 47, len: 2 },
      { step: 40, midi: 41, len: 6 }, { step: 46, midi: 40, len: 2 },
      { step: 48, midi: 38, len: 4 }, { step: 52, midi: 41, len: 4 },
      { step: 56, midi: 47, len: 4 }, { step: 60, midi: 40, len: 4 },
    ],
  },

  // 3. タタ丸：竹やぶの道 — 疾走ニンジャ・三味線ロック（Aマイナー / ドリアン）
  tatamaru: {
    id: 'tatamaru',
    title: '竹林疾風・ニンジャビート',
    leadVoice: 'shamisen',
    subLeadVoice: 'shinobue',
    arpVoice: 'koto',
    percStyle: 'ninja',
    wetAmount: 0.2,
    lead: [
      // Bar 1: 鋭い斬撃の8分・16分リフ
      { step: 0, midi: 69, len: 2, vel: 1.0 },
      { step: 2, midi: 72, len: 1, vel: 0.85 },
      { step: 3, midi: 74, len: 1, vel: 0.9 },
      { step: 4, midi: 76, len: 2, vel: 1.0 },
      { step: 6, midi: 74, len: 2, vel: 0.9 },
      { step: 8, midi: 72, len: 2, vel: 0.95 },
      { step: 10, midi: 69, len: 2, vel: 0.9 },
      { step: 12, midi: 67, len: 2, vel: 0.88 },
      { step: 14, midi: 69, len: 2, vel: 0.92 },
      // Bar 2: 分身ダッシュの駆け上がり
      { step: 16, midi: 69, len: 1, vel: 0.9 },
      { step: 17, midi: 72, len: 1, vel: 0.85 },
      { step: 18, midi: 74, len: 2, vel: 0.95 },
      { step: 20, midi: 76, len: 2, vel: 1.0 },
      { step: 22, midi: 79, len: 2, vel: 1.0 },
      { step: 24, midi: 81, len: 3, vel: 1.0 },
      { step: 27, midi: 79, len: 1, vel: 0.88 },
      { step: 28, midi: 76, len: 2, vel: 0.92 },
      { step: 30, midi: 74, len: 2, vel: 0.9 },
      // Bar 3: キレのあるコール＆レスポンス
      { step: 32, midi: 76, len: 2, vel: 1.0 },
      { step: 34, midi: 79, len: 2, vel: 0.95 },
      { step: 36, midi: 76, len: 1, vel: 0.88 },
      { step: 37, midi: 74, len: 1, vel: 0.85 },
      { step: 38, midi: 72, len: 2, vel: 0.92 },
      { step: 40, midi: 74, len: 2, vel: 0.95 },
      { step: 42, midi: 72, len: 2, vel: 0.9 },
      { step: 44, midi: 69, len: 2, vel: 0.92 },
      { step: 46, midi: 67, len: 2, vel: 0.88 },
      // Bar 4: つむじ風フィニッシュ
      { step: 48, midi: 69, len: 2, vel: 0.95 },
      { step: 50, midi: 72, len: 2, vel: 0.95 },
      { step: 52, midi: 74, len: 1, vel: 0.9 },
      { step: 53, midi: 76, len: 1, vel: 0.95 },
      { step: 54, midi: 79, len: 2, vel: 1.0 },
      { step: 56, midi: 76, len: 2, vel: 0.95 },
      { step: 58, midi: 74, len: 2, vel: 0.9 },
      { step: 60, midi: 81, len: 4, vel: 1.0 },
    ],
    arp: [
      { step: 0, midi: 57, len: 1 }, { step: 2, midi: 64, len: 1 }, { step: 4, midi: 60, len: 1 }, { step: 6, midi: 64, len: 1 },
      { step: 8, midi: 55, len: 1 }, { step: 10, midi: 62, len: 1 }, { step: 12, midi: 59, len: 1 }, { step: 14, midi: 62, len: 1 },
      { step: 16, midi: 57, len: 1 }, { step: 18, midi: 64, len: 1 }, { step: 20, midi: 67, len: 1 }, { step: 22, midi: 64, len: 1 },
      { step: 24, midi: 52, len: 1 }, { step: 26, midi: 59, len: 1 }, { step: 28, midi: 64, len: 1 }, { step: 30, midi: 62, len: 1 },
      { step: 32, midi: 53, len: 1 }, { step: 34, midi: 60, len: 1 }, { step: 36, midi: 64, len: 1 }, { step: 38, midi: 60, len: 1 },
      { step: 40, midi: 55, len: 1 }, { step: 42, midi: 62, len: 1 }, { step: 44, midi: 67, len: 1 }, { step: 46, midi: 62, len: 1 },
      { step: 48, midi: 57, len: 1 }, { step: 50, midi: 64, len: 1 }, { step: 52, midi: 67, len: 1 }, { step: 54, midi: 64, len: 1 },
      { step: 56, midi: 52, len: 1 }, { step: 58, midi: 59, len: 1 }, { step: 60, midi: 64, len: 2 },
    ],
    bass: [
      { step: 0, midi: 45, len: 2 }, { step: 2, midi: 45, len: 2 }, { step: 4, midi: 48, len: 2 }, { step: 6, midi: 45, len: 2 },
      { step: 8, midi: 43, len: 2 }, { step: 10, midi: 43, len: 2 }, { step: 12, midi: 45, len: 2 }, { step: 14, midi: 43, len: 2 },
      { step: 16, midi: 45, len: 2 }, { step: 18, midi: 48, len: 2 }, { step: 20, midi: 50, len: 2 }, { step: 22, midi: 48, len: 2 },
      { step: 24, midi: 40, len: 2 }, { step: 26, midi: 40, len: 2 }, { step: 28, midi: 43, len: 2 }, { step: 30, midi: 40, len: 2 },
      { step: 32, midi: 41, len: 2 }, { step: 34, midi: 41, len: 2 }, { step: 36, midi: 45, len: 2 }, { step: 38, midi: 41, len: 2 },
      { step: 40, midi: 43, len: 2 }, { step: 42, midi: 43, len: 2 }, { step: 44, midi: 47, len: 2 }, { step: 46, midi: 43, len: 2 },
      { step: 48, midi: 45, len: 2 }, { step: 50, midi: 48, len: 2 }, { step: 52, midi: 50, len: 2 }, { step: 54, midi: 52, len: 2 },
      { step: 56, midi: 40, len: 2 }, { step: 58, midi: 43, len: 2 }, { step: 60, midi: 45, len: 4 },
    ],
  },

  // 4. タコキング：海べのおまつり — 豪快・荒波ソーラン・タイダルビート（Gマイナー）
  takoking: {
    id: 'takoking',
    title: '荒波ソーラン・タイダルビート',
    leadVoice: 'brass',
    subLeadVoice: 'shinobue',
    arpVoice: 'koto',
    percStyle: 'wave',
    wetAmount: 0.28,
    lead: [
      // Bar 1: 大海原のうねり（G-Bb-C-D-F）
      { step: 0, midi: 67, len: 3, vel: 1.0 },
      { step: 3, midi: 70, len: 1, vel: 0.85 },
      { step: 4, midi: 72, len: 2, vel: 0.95 },
      { step: 6, midi: 74, len: 2, vel: 1.0 },
      { step: 8, midi: 77, len: 4, vel: 1.0 },
      { step: 12, midi: 74, len: 2, vel: 0.9 },
      { step: 14, midi: 72, len: 2, vel: 0.88 },
      // Bar 2: 波しぶきを切る勇ましい返し
      { step: 16, midi: 70, len: 3, vel: 0.95 },
      { step: 19, midi: 72, len: 1, vel: 0.85 },
      { step: 20, midi: 74, len: 4, vel: 1.0 },
      { step: 24, midi: 72, len: 2, vel: 0.9 },
      { step: 26, midi: 70, len: 2, vel: 0.88 },
      { step: 28, midi: 67, len: 4, vel: 0.95 },
      // Bar 3: 大波の高まり
      { step: 32, midi: 74, len: 2, vel: 0.98 },
      { step: 34, midi: 77, len: 2, vel: 1.0 },
      { step: 36, midi: 79, len: 4, vel: 1.0 },
      { step: 40, midi: 77, len: 2, vel: 0.95 },
      { step: 42, midi: 74, len: 2, vel: 0.92 },
      { step: 44, midi: 72, len: 2, vel: 0.9 },
      { step: 46, midi: 74, len: 2, vel: 0.92 },
      // Bar 4: 豪快な大波フィニッシュ
      { step: 48, midi: 75, len: 3, vel: 0.96 },
      { step: 51, midi: 74, len: 1, vel: 0.86 },
      { step: 52, midi: 72, len: 2, vel: 0.92 },
      { step: 54, midi: 70, len: 2, vel: 0.9 },
      { step: 56, midi: 74, len: 4, vel: 1.0 },
      { step: 60, midi: 79, len: 4, vel: 1.0 },
    ],
    arp: [
      { step: 0, midi: 55, len: 2 }, { step: 2, midi: 62, len: 2 }, { step: 4, midi: 65, len: 2 }, { step: 6, midi: 62, len: 2 },
      { step: 8, midi: 58, len: 2 }, { step: 10, midi: 62, len: 2 }, { step: 12, midi: 67, len: 2 }, { step: 14, midi: 62, len: 2 },
      { step: 16, midi: 51, len: 2 }, { step: 18, midi: 58, len: 2 }, { step: 20, midi: 62, len: 2 }, { step: 22, midi: 58, len: 2 },
      { step: 24, midi: 53, len: 2 }, { step: 26, midi: 60, len: 2 }, { step: 28, midi: 65, len: 2 }, { step: 30, midi: 60, len: 2 },
      { step: 32, midi: 55, len: 2 }, { step: 34, midi: 62, len: 2 }, { step: 36, midi: 67, len: 2 }, { step: 38, midi: 62, len: 2 },
      { step: 40, midi: 53, len: 2 }, { step: 42, midi: 60, len: 2 }, { step: 44, midi: 65, len: 2 }, { step: 46, midi: 60, len: 2 },
      { step: 48, midi: 51, len: 2 }, { step: 50, midi: 58, len: 2 }, { step: 52, midi: 63, len: 2 }, { step: 54, midi: 58, len: 2 },
      { step: 56, midi: 50, len: 2 }, { step: 58, midi: 57, len: 2 }, { step: 60, midi: 62, len: 2 }, { step: 62, midi: 65, len: 2 },
    ],
    bass: [
      { step: 0, midi: 43, len: 3 }, { step: 3, midi: 43, len: 1 }, { step: 4, midi: 46, len: 2 }, { step: 6, midi: 48, len: 2 },
      { step: 8, midi: 43, len: 4 }, { step: 12, midi: 41, len: 4 },
      { step: 16, midi: 39, len: 3 }, { step: 19, midi: 39, len: 1 }, { step: 20, midi: 43, len: 4 },
      { step: 24, midi: 41, len: 4 }, { step: 28, midi: 38, len: 4 },
      { step: 32, midi: 43, len: 3 }, { step: 35, midi: 46, len: 1 }, { step: 36, midi: 48, len: 4 },
      { step: 40, midi: 41, len: 4 }, { step: 44, midi: 43, len: 4 },
      { step: 48, midi: 39, len: 4 }, { step: 52, midi: 41, len: 4 },
      { step: 56, midi: 38, len: 4 }, { step: 60, midi: 43, len: 4 },
    ],
  },

  // 5. ゴロウ：おしろの大ぶたい — 雷鳴・天守閣エレキ和ロック（Cマイナー）
  goro: {
    id: 'goro',
    title: '雷鳴・天守閣エレキ和ロック',
    leadVoice: 'electric',
    subLeadVoice: 'shamisen',
    arpVoice: 'shamisen',
    percStyle: 'thunder',
    wetAmount: 0.24,
    lead: [
      // Bar 1: 稲妻が走るヘヴィリフ（C-Eb-F-G-Bb）
      { step: 0, midi: 60, len: 3, vel: 1.0 },
      { step: 3, midi: 63, len: 1, vel: 0.9 },
      { step: 4, midi: 67, len: 2, vel: 1.0 },
      { step: 6, midi: 65, len: 2, vel: 0.92 },
      { step: 8, midi: 63, len: 3, vel: 0.95 },
      { step: 11, midi: 62, len: 1, vel: 0.85 },
      { step: 12, midi: 60, len: 2, vel: 0.95 },
      { step: 14, midi: 58, len: 2, vel: 0.9 },
      // Bar 2: 雷鳴の駆け上がり
      { step: 16, midi: 63, len: 2, vel: 0.95 },
      { step: 18, midi: 65, len: 2, vel: 0.95 },
      { step: 20, midi: 67, len: 3, vel: 1.0 },
      { step: 23, midi: 70, len: 1, vel: 0.92 },
      { step: 24, midi: 72, len: 4, vel: 1.0 },
      { step: 28, midi: 70, len: 2, vel: 0.92 },
      { step: 30, midi: 67, len: 2, vel: 0.9 },
      // Bar 3: 高圧電撃ソロ
      { step: 32, midi: 72, len: 2, vel: 1.0 },
      { step: 34, midi: 75, len: 2, vel: 1.0 },
      { step: 36, midi: 74, len: 2, vel: 0.95 },
      { step: 38, midi: 72, len: 2, vel: 0.92 },
      { step: 40, midi: 70, len: 3, vel: 0.96 },
      { step: 43, midi: 67, len: 1, vel: 0.88 },
      { step: 44, midi: 68, len: 2, vel: 0.95 },
      { step: 46, midi: 67, len: 2, vel: 0.9 },
      // Bar 4: 落雷フィニッシュ
      { step: 48, midi: 65, len: 2, vel: 0.95 },
      { step: 50, midi: 67, len: 2, vel: 0.96 },
      { step: 52, midi: 70, len: 2, vel: 1.0 },
      { step: 54, midi: 71, len: 2, vel: 1.0 },
      { step: 56, midi: 72, len: 3, vel: 1.0 },
      { step: 59, midi: 70, len: 1, vel: 0.9 },
      { step: 60, midi: 67, len: 4, vel: 1.0 },
    ],
    arp: [
      { step: 0, midi: 48, len: 2 }, { step: 2, midi: 55, len: 2 }, { step: 4, midi: 60, len: 2 }, { step: 6, midi: 55, len: 2 },
      { step: 8, midi: 51, len: 2 }, { step: 10, midi: 55, len: 2 }, { step: 12, midi: 58, len: 2 }, { step: 14, midi: 55, len: 2 },
      { step: 16, midi: 44, len: 2 }, { step: 18, midi: 51, len: 2 }, { step: 20, midi: 56, len: 2 }, { step: 22, midi: 51, len: 2 },
      { step: 24, midi: 46, len: 2 }, { step: 26, midi: 53, len: 2 }, { step: 28, midi: 58, len: 2 }, { step: 30, midi: 55, len: 2 },
      { step: 32, midi: 48, len: 2 }, { step: 34, midi: 55, len: 2 }, { step: 36, midi: 60, len: 2 }, { step: 38, midi: 55, len: 2 },
      { step: 40, midi: 44, len: 2 }, { step: 42, midi: 51, len: 2 }, { step: 44, midi: 56, len: 2 }, { step: 46, midi: 51, len: 2 },
      { step: 48, midi: 41, len: 2 }, { step: 50, midi: 48, len: 2 }, { step: 52, midi: 53, len: 2 }, { step: 54, midi: 55, len: 2 },
      { step: 56, midi: 43, len: 2 }, { step: 58, midi: 50, len: 2 }, { step: 60, midi: 55, len: 2 }, { step: 62, midi: 59, len: 2 },
    ],
    bass: [
      { step: 0, midi: 36, len: 2 }, { step: 2, midi: 36, len: 2 }, { step: 4, midi: 39, len: 2 }, { step: 6, midi: 43, len: 2 },
      { step: 8, midi: 36, len: 2 }, { step: 10, midi: 36, len: 2 }, { step: 12, midi: 34, len: 4 },
      { step: 16, midi: 32, len: 2 }, { step: 18, midi: 32, len: 2 }, { step: 20, midi: 34, len: 2 }, { step: 22, midi: 36, len: 2 },
      { step: 24, midi: 34, len: 4 }, { step: 28, midi: 31, len: 4 },
      { step: 32, midi: 36, len: 2 }, { step: 34, midi: 36, len: 2 }, { step: 36, midi: 39, len: 2 }, { step: 38, midi: 43, len: 2 },
      { step: 40, midi: 32, len: 2 }, { step: 42, midi: 32, len: 2 }, { step: 44, midi: 34, len: 4 },
      { step: 48, midi: 29, len: 2 }, { step: 50, midi: 29, len: 2 }, { step: 52, midi: 32, len: 4 },
      { step: 56, midi: 31, len: 2 }, { step: 58, midi: 31, len: 2 }, { step: 60, midi: 35, len: 4 },
    ],
  },

  tsukikage: {
    id:'tsukikage',title:'月夜の大決戦',leadVoice:'shinobue',subLeadVoice:'electric',
    arpVoice:'strings',percStyle:'dragon',wetAmount:.29,
    lead:[76,77,81,83,84,83,81,77,76,72,71,69,71,72,76,77,
          81,83,84,88,89,88,84,83,81,77,76,72,71,75,76,80]
      .map((midi,i)=>({step:i*2,midi,len:i%4===3?1:2})),
    arp:[57,53,48,52,57,50,53,52].flatMap((root,i)=>
      [root,root+7].map(midi=>({step:i*8,midi,len:8}))),
    bass:[45,41,36,40,45,38,41,40].flatMap((root,i)=>
      [0,7,12,7].map((n,j)=>({step:i*8+j*2,midi:root+n,len:2}))),
  },
  // 6. リュウガ：でんせつの太鼓 — 蒼炎の龍神シンフォニック和ロック（Dハーモニックマイナー）
  ryuga: {
    id: 'ryuga',
    title: '蒼炎の龍神・最終決戦',
    leadVoice: 'electric',
    subLeadVoice: 'brass',
    arpVoice: 'strings',
    percStyle: 'dragon',
    wetAmount: 0.34,
    lead: [
      // Bar 1: 威厳ある龍神のテーマ（D-E-F-G-A-Bb-C#）
      { step: 0, midi: 62, len: 3, vel: 1.0 },
      { step: 3, midi: 65, len: 1, vel: 0.9 },
      { step: 4, midi: 69, len: 3, vel: 1.0 },
      { step: 7, midi: 70, len: 1, vel: 0.92 },
      { step: 8, midi: 69, len: 2, vel: 0.95 },
      { step: 10, midi: 65, len: 2, vel: 0.9 },
      { step: 12, midi: 64, len: 2, vel: 0.92 },
      { step: 14, midi: 61, len: 2, vel: 0.95 },
      // Bar 2: 蒼い炎の飛翔
      { step: 16, midi: 62, len: 2, vel: 1.0 },
      { step: 18, midi: 65, len: 2, vel: 0.95 },
      { step: 20, midi: 69, len: 2, vel: 1.0 },
      { step: 22, midi: 74, len: 2, vel: 1.0 },
      { step: 24, midi: 73, len: 3, vel: 1.0 },
      { step: 27, midi: 74, len: 1, vel: 0.95 },
      { step: 28, midi: 76, len: 4, vel: 1.0 },
      // Bar 3: 最終決戦クライマックス
      { step: 32, midi: 77, len: 3, vel: 1.0 },
      { step: 35, midi: 76, len: 1, vel: 0.92 },
      { step: 36, midi: 74, len: 2, vel: 0.98 },
      { step: 38, midi: 70, len: 2, vel: 0.95 },
      { step: 40, midi: 69, len: 2, vel: 0.98 },
      { step: 42, midi: 70, len: 2, vel: 0.96 },
      { step: 44, midi: 74, len: 2, vel: 1.0 },
      { step: 46, midi: 73, len: 2, vel: 0.98 },
      // Bar 4: 伝説の咆哮フィニッシュ
      { step: 48, midi: 74, len: 2, vel: 1.0 },
      { step: 50, midi: 76, len: 2, vel: 1.0 },
      { step: 52, midi: 77, len: 2, vel: 1.0 },
      { step: 54, midi: 79, len: 2, vel: 1.0 },
      { step: 56, midi: 81, len: 3, vel: 1.0 },
      { step: 59, midi: 79, len: 1, vel: 0.92 },
      { step: 60, midi: 74, len: 4, vel: 1.0 },
    ],
    arp: [
      // 壮大なストリングス・コード（2拍ごと）
      { step: 0, midi: 50, len: 8 }, { step: 0, midi: 57, len: 8 },
      { step: 8, midi: 46, len: 8 }, { step: 8, midi: 53, len: 8 },
      { step: 16, midi: 48, len: 8 }, { step: 16, midi: 55, len: 8 },
      { step: 24, midi: 45, len: 8 }, { step: 24, midi: 52, len: 8 },
      { step: 32, midi: 46, len: 8 }, { step: 32, midi: 53, len: 8 },
      { step: 40, midi: 43, len: 8 }, { step: 40, midi: 50, len: 8 },
      { step: 48, midi: 45, len: 8 }, { step: 48, midi: 52, len: 8 },
      { step: 56, midi: 49, len: 8 }, { step: 56, midi: 57, len: 8 },
    ],
    bass: [
      { step: 0, midi: 38, len: 2 }, { step: 2, midi: 38, len: 2 }, { step: 4, midi: 38, len: 2 }, { step: 6, midi: 41, len: 2 },
      { step: 8, midi: 34, len: 2 }, { step: 10, midi: 34, len: 2 }, { step: 12, midi: 34, len: 2 }, { step: 14, midi: 36, len: 2 },
      { step: 16, midi: 36, len: 2 }, { step: 18, midi: 36, len: 2 }, { step: 20, midi: 38, len: 2 }, { step: 22, midi: 40, len: 2 },
      { step: 24, midi: 33, len: 2 }, { step: 26, midi: 33, len: 2 }, { step: 28, midi: 37, len: 4 },
      { step: 32, midi: 34, len: 2 }, { step: 34, midi: 34, len: 2 }, { step: 36, midi: 38, len: 2 }, { step: 38, midi: 34, len: 2 },
      { step: 40, midi: 31, len: 2 }, { step: 42, midi: 31, len: 2 }, { step: 44, midi: 34, len: 2 }, { step: 46, midi: 33, len: 2 },
      { step: 48, midi: 33, len: 2 }, { step: 50, midi: 33, len: 2 }, { step: 52, midi: 34, len: 2 }, { step: 54, midi: 36, len: 2 },
      { step: 56, midi: 37, len: 2 }, { step: 58, midi: 37, len: 2 }, { step: 60, midi: 38, len: 4 },
    ],
  },
};

/** 共有ノイズバッファキャッシュ */
let sharedNoiseBuf: AudioBuffer | null = null;
function getNoise(ctx: AudioContext): AudioBuffer {
  if (sharedNoiseBuf && sharedNoiseBuf.sampleRate === ctx.sampleRate) return sharedNoiseBuf;
  const len = Math.floor(ctx.sampleRate * 0.25);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  sharedNoiseBuf = buf;
  return buf;
}

/** 篠笛（和風フルート）：柔らかな倍音＋ビブラート＋息のアタック */
function playShinobue(ctx: AudioContext, dest: AudioNode, at: number, dur: number, freq: number, vol: number): void {
  const safeVol = Math.max(0.0002, vol);
  const safeDur = Math.max(0.08, dur);

  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const g2 = ctx.createGain();
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  const env = ctx.createGain();

  osc1.type = 'triangle';
  osc1.frequency.setValueAtTime(freq, at);
  osc2.type = 'sine';
  osc2.frequency.setValueAtTime(freq * 2, at);
  g2.gain.setValueAtTime(0.24, at);

  lfo.type = 'sine';
  lfo.frequency.setValueAtTime(5.6, at);
  lfoGain.gain.setValueAtTime(freq * 0.0085, at);
  lfo.connect(lfoGain);
  lfoGain.connect(osc1.frequency);
  lfoGain.connect(osc2.frequency);

  env.gain.setValueAtTime(0.0001, at);
  env.gain.linearRampToValueAtTime(safeVol, at + Math.min(0.032, safeDur * 0.22));
  env.gain.exponentialRampToValueAtTime(safeVol * 0.68, at + safeDur * 0.72);
  env.gain.exponentialRampToValueAtTime(0.0001, at + safeDur + 0.04);

  osc1.connect(env);
  osc2.connect(g2);
  g2.connect(env);
  env.connect(dest);

  osc1.start(at);
  osc2.start(at);
  lfo.start(at);
  osc1.stop(at + safeDur + 0.06);
  osc2.stop(at + safeDur + 0.06);
  lfo.stop(at + safeDur + 0.06);
}

/** 三味線（鋭いバチのアタックとキレのある和ロック撥弦音） */
function playShamisen(ctx: AudioContext, dest: AudioNode, at: number, dur: number, freq: number, vol: number): void {
  const safeVol = Math.max(0.0002, vol);
  const safeDur = Math.max(0.07, Math.min(dur, 0.42));

  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const env = ctx.createGain();

  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(freq * 1.015, at);
  osc.frequency.exponentialRampToValueAtTime(freq, at + 0.02);

  filter.type = 'bandpass';
  filter.Q.setValueAtTime(1.5, at);
  filter.frequency.setValueAtTime(Math.min(4800, freq * 5.0), at);
  filter.frequency.exponentialRampToValueAtTime(Math.max(420, freq * 1.6), at + safeDur);

  env.gain.setValueAtTime(0.0001, at);
  env.gain.linearRampToValueAtTime(safeVol, at + 0.004);
  env.gain.exponentialRampToValueAtTime(0.0001, at + safeDur);

  osc.connect(filter);
  filter.connect(env);
  env.connect(dest);

  osc.start(at);
  osc.stop(at + safeDur + 0.02);
}

/** 琴（きらめく和風アルペジオ撥弦音） */
function playKoto(ctx: AudioContext, dest: AudioNode, at: number, dur: number, freq: number, vol: number): void {
  const safeVol = Math.max(0.0002, vol);
  const safeDur = Math.max(0.1, Math.min(dur * 1.35, 0.72));

  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const g2 = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  const env = ctx.createGain();

  osc1.type = 'triangle';
  osc1.frequency.setValueAtTime(freq, at);
  osc2.type = 'sawtooth';
  osc2.frequency.setValueAtTime(freq * 2, at);
  g2.gain.setValueAtTime(0.22, at);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(Math.min(5400, freq * 6.5), at);
  filter.frequency.exponentialRampToValueAtTime(Math.max(520, freq * 1.5), at + safeDur);

  env.gain.setValueAtTime(0.0001, at);
  env.gain.linearRampToValueAtTime(safeVol, at + 0.005);
  env.gain.exponentialRampToValueAtTime(0.0001, at + safeDur);

  osc1.connect(filter);
  osc2.connect(g2);
  g2.connect(filter);
  filter.connect(env);
  env.connect(dest);

  osc1.start(at);
  osc2.start(at);
  osc1.stop(at + safeDur + 0.03);
  osc2.stop(at + safeDur + 0.03);
}

/** エレキ和ロックリード（ゴロウ・リュウガ用の鋭くカッコいいデチューン・リード） */
function playElectricLead(ctx: AudioContext, dest: AudioNode, at: number, dur: number, freq: number, vol: number): void {
  const safeVol = Math.max(0.0002, vol);
  const safeDur = Math.max(0.08, dur);

  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const env = ctx.createGain();

  osc1.type = 'sawtooth';
  osc1.frequency.setValueAtTime(freq, at);
  osc1.detune.setValueAtTime(-7, at);

  osc2.type = 'sawtooth';
  osc2.frequency.setValueAtTime(freq, at);
  osc2.detune.setValueAtTime(7, at);

  filter.type = 'lowpass';
  filter.Q.setValueAtTime(2.6, at);
  filter.frequency.setValueAtTime(Math.min(4200, freq * 5.8), at);
  filter.frequency.exponentialRampToValueAtTime(Math.max(680, freq * 2.1), at + safeDur);

  env.gain.setValueAtTime(0.0001, at);
  env.gain.linearRampToValueAtTime(safeVol, at + 0.01);
  env.gain.exponentialRampToValueAtTime(safeVol * 0.65, at + safeDur * 0.72);
  env.gain.exponentialRampToValueAtTime(0.0001, at + safeDur + 0.03);

  osc1.connect(filter);
  osc2.connect(filter);
  filter.connect(env);
  env.connect(dest);

  osc1.start(at);
  osc2.start(at);
  osc1.stop(at + safeDur + 0.05);
  osc2.stop(at + safeDur + 0.05);
}

/** 勇壮ブラス（タコキング・リュウガ用の力強いホーン・ブラス） */
function playBrass(ctx: AudioContext, dest: AudioNode, at: number, dur: number, freq: number, vol: number): void {
  const safeVol = Math.max(0.0002, vol);
  const safeDur = Math.max(0.1, dur);

  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const env = ctx.createGain();

  osc1.type = 'sawtooth';
  osc1.frequency.setValueAtTime(freq, at);
  osc2.type = 'square';
  osc2.frequency.setValueAtTime(freq * 0.5, at);

  const g2 = ctx.createGain();
  g2.gain.setValueAtTime(0.28, at);

  filter.type = 'lowpass';
  filter.Q.setValueAtTime(1.4, at);
  filter.frequency.setValueAtTime(Math.max(500, freq * 1.4), at);
  filter.frequency.linearRampToValueAtTime(Math.min(3400, freq * 4.5), at + Math.min(0.055, safeDur * 0.3));
  filter.frequency.exponentialRampToValueAtTime(Math.max(600, freq * 2.0), at + safeDur);

  env.gain.setValueAtTime(0.0001, at);
  env.gain.linearRampToValueAtTime(safeVol, at + 0.025);
  env.gain.exponentialRampToValueAtTime(safeVol * 0.72, at + safeDur * 0.75);
  env.gain.exponentialRampToValueAtTime(0.0001, at + safeDur + 0.04);

  osc1.connect(filter);
  osc2.connect(g2);
  g2.connect(filter);
  filter.connect(env);
  env.connect(dest);

  osc1.start(at);
  osc2.start(at);
  osc1.stop(at + safeDur + 0.06);
  osc2.stop(at + safeDur + 0.06);
}

/** 壮大ストリングス（リュウガ最終決戦用の厚みあるパッド） */
function playStrings(ctx: AudioContext, dest: AudioNode, at: number, dur: number, freq: number, vol: number): void {
  const safeVol = Math.max(0.0002, vol);
  const safeDur = Math.max(0.16, dur);

  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const env = ctx.createGain();

  osc1.type = 'sawtooth';
  osc1.frequency.setValueAtTime(freq, at);
  osc1.detune.setValueAtTime(-9, at);
  osc2.type = 'triangle';
  osc2.frequency.setValueAtTime(freq * 2, at);
  osc2.detune.setValueAtTime(8, at);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(1650, at);

  env.gain.setValueAtTime(0.0001, at);
  env.gain.linearRampToValueAtTime(safeVol, at + Math.min(0.12, safeDur * 0.35));
  env.gain.setValueAtTime(safeVol * 0.85, at + Math.max(0.12, safeDur - 0.1));
  env.gain.exponentialRampToValueAtTime(0.0001, at + safeDur + 0.06);

  osc1.connect(filter);
  osc2.connect(filter);
  filter.connect(env);
  env.connect(dest);

  osc1.start(at);
  osc2.start(at);
  osc1.stop(at + safeDur + 0.08);
  osc2.stop(at + safeDur + 0.08);
}

/** グルーヴベース（太鼓の帯域を邪魔しないタイトな低音） */
function playBass(ctx: AudioContext, dest: AudioNode, at: number, dur: number, freq: number, vol: number): void {
  const safeVol = Math.max(0.0002, vol);
  const safeDur = Math.max(0.08, dur);

  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const env = ctx.createGain();

  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, at);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(520, at);

  env.gain.setValueAtTime(0.0001, at);
  env.gain.linearRampToValueAtTime(safeVol, at + 0.01);
  env.gain.exponentialRampToValueAtTime(safeVol * 0.55, at + safeDur * 0.65);
  env.gain.exponentialRampToValueAtTime(0.0001, at + safeDur + 0.02);

  osc.connect(filter);
  filter.connect(env);
  env.connect(dest);

  osc.start(at);
  osc.stop(at + safeDur + 0.04);
}

/** 軽快な高域パーカッション（太鼓の打音と混同しないハイハット・チャンチキ・拍子木） */
/** 第二形態の低い大太鼓（ピッチが下がる短いサイン波） */
function playLowDrum(ctx: AudioContext, dest: AudioNode, at: number, vol: number): void {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(120, at);
  osc.frequency.exponentialRampToValueAtTime(48, at + 0.22);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
  osc.connect(g);
  g.connect(dest);
  osc.start(at);
  osc.stop(at + 0.32);
}

function playPerc(
  ctx: AudioContext,
  dest: AudioNode,
  at: number,
  kind: 'hat' | 'chanchiki' | 'rim' | 'suzu',
  vol: number
): void {
  const safeVol = Math.max(0.0002, vol);
  if (kind === 'hat') {
    const src = ctx.createBufferSource();
    src.buffer = getNoise(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(6800, at);
    const g = ctx.createGain();
    g.gain.setValueAtTime(safeVol, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.042);
    src.connect(hp);
    hp.connect(g);
    g.connect(dest);
    src.start(at);
    src.stop(at + 0.05);
    return;
  }

  if (kind === 'chanchiki') {
    // 祭り鉦（チャンチキ）の明るい金属音
    const freqs = [1568, 2349, 3136];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, at);
      g.gain.setValueAtTime(safeVol * (idx === 0 ? 0.6 : 0.25), at);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.085);
      osc.connect(g);
      g.connect(dest);
      osc.start(at);
      osc.stop(at + 0.095);
    });
    return;
  }

  if (kind === 'suzu') {
    // 神楽鈴のきらめき
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(3520, at);
    g.gain.setValueAtTime(safeVol, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.12);
    osc.connect(g);
    g.connect(dest);
    osc.start(at);
    osc.stop(at + 0.13);
    return;
  }

  // rim（拍子木・締太鼓フチ）
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(1680, at);
  osc.frequency.exponentialRampToValueAtTime(1180, at + 0.025);
  g.gain.setValueAtTime(safeVol, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.04);
  osc.connect(g);
  g.connect(dest);
  osc.start(at);
  osc.stop(at + 0.048);
}

function triggerLeadVoice(
  ctx: AudioContext,
  dest: AudioNode,
  voice: LeadVoice,
  at: number,
  dur: number,
  freq: number,
  vol: number
): void {
  switch (voice) {
    case 'shinobue':
      playShinobue(ctx, dest, at, dur, freq, vol);
      break;
    case 'shamisen':
      playShamisen(ctx, dest, at, dur, freq, vol);
      break;
    case 'koto':
      playKoto(ctx, dest, at, dur, freq, vol);
      break;
    case 'electric':
      playElectricLead(ctx, dest, at, dur, freq, vol);
      break;
    case 'brass':
      playBrass(ctx, dest, at, dur, freq, vol);
      break;
  }
}

/**
 * メニュー画面用のリッチな和風お祭りBGM（篠笛＋琴アルペジオ＋ベース＋祭り鉦）
 * ルックアヘッド・スケジューリングでジッターなく再生し、停止関数を返す
 */
export function startFestivalMenuBgm(
  ctx: AudioContext,
  connectOutput: (node: AudioNode, wetAmount: number) => void
): () => void {
  const bus = ctx.createGain();
  bus.gain.setValueAtTime(0.82, ctx.currentTime);
  connectOutput(bus, 0.24);

  // BPM 124 の8分音符 = 0.2419秒、32ステップ（4小節）ループ
  const stepSec = 60 / 124 / 2;

  const leadNotes: (number | null)[] = [
    // Bar 1: C5 D5 E5 - G5 A5 G5 E5
    72, 74, 76, null, 79, 81, 79, 76,
    // Bar 2: D5 E5 G5 - E5 D5 C5 -
    74, 76, 79, null, 76, 74, 72, null,
    // Bar 3: A5 G5 E5 G5 A5 C6 A5 G5
    81, 79, 76, 79, 81, 84, 81, 79,
    // Bar 4: E5 G5 A5 G5 E5 D5 C5 -
    76, 79, 81, 79, 76, 74, 72, null,
  ];
  const kotoNotes: (number | null)[] = [
    60, 67, 64, 67, 60, 67, 64, 67,
    55, 62, 59, 62, 60, 67, 64, 67,
    57, 64, 60, 64, 53, 60, 57, 60,
    55, 62, 59, 62, 60, 64, 67, null,
  ];
  const bassNotes: (number | null)[] = [
    48, null, 43, null, 48, null, 45, null,
    43, null, 47, null, 48, null, 43, null,
    45, null, 48, null, 41, null, 45, null,
    43, null, 47, null, 48, null, 43, null,
  ];

  let nextStep = 0;
  let nextTime = ctx.currentTime + 0.08;
  let stopped = false;

  const schedule = () => {
    if (stopped || ctx.state !== 'running') return;
    try {
      const lookAhead = ctx.currentTime + 0.22;
      if (nextTime < ctx.currentTime - 0.1) {
        nextTime = ctx.currentTime + 0.04;
      }
      while (nextTime < lookAhead) {
        const s = nextStep % 32;
        const t = nextTime;

        const lm = leadNotes[s];
        if (lm !== null) {
          const isHeld = leadNotes[(s + 1) % 32] === null;
          playShinobue(ctx, bus, t, stepSec * (isHeld ? 1.85 : 0.92), midiToHz(lm), 0.048);
        }

        const km = kotoNotes[s];
        if (km !== null) {
          playKoto(ctx, bus, t, stepSec * 1.2, midiToHz(km), 0.032);
        }

        const bm = bassNotes[s];
        if (bm !== null) {
          playBass(ctx, bus, t, stepSec * 1.75, midiToHz(bm), 0.068);
        }

        // お祭りリズム（チャンチキ・軽快な拍子木）
        if (s % 4 === 2) {
          playPerc(ctx, bus, t, 'chanchiki', 0.028);
        } else if (s % 4 === 0) {
          playPerc(ctx, bus, t, 'rim', 0.022);
        } else if (s % 2 === 1) {
          playPerc(ctx, bus, t, 'hat', 0.015);
        }

        nextStep += 1;
        nextTime += stepSec;
      }
    } catch {
      // ignore
    }
  };

  const timer = window.setInterval(schedule, 60);
  schedule();

  return () => {
    if (stopped) return;
    stopped = true;
    window.clearInterval(timer);
    try {
      bus.gain.setTargetAtTime(0, ctx.currentTime, 0.025);
      window.setTimeout(() => {
        try {
          bus.disconnect();
        } catch {
          // ignore
        }
      }, 140);
    } catch {
      // ignore
    }
  };
}

/**
 * ボス専用バトルBGMをゲームの拍時計（startAudioSec / secPerBeat）に完全同期して再生する。
 * お手本ターンは音量をやや抑え、プレイヤーのターンと後半で熱量を上げる。
 */
export function startBossBattleBgm(
  ctx: AudioContext,
  connectOutput: (node: AudioNode, wetAmount: number) => void,
  model: string,
  startAudioSec: number,
  secPerBeat: number,
  totalBeats: number,
  banners?: MeasureBanner[],
  formBeat?: number
): () => void {
  const theme = BOSS_THEMES[model === 'kaguraou' ? 'ryuga' : model] ?? BOSS_THEMES.dondon;
  const bus = ctx.createGain();
  bus.gain.setValueAtTime(0.9, ctx.currentTime);
  connectOutput(bus, theme.wetAmount);

  // 16分音符 = 0.25拍単位で全拍をスケジュール
  const totalSteps = Math.ceil(totalBeats * 4);
  const stepDur = secPerBeat / 4;

  // 高速参照用にステップ別マップを構築
  const leadMap = new Map<number, StepNote[]>();
  const arpMap = new Map<number, StepNote[]>();
  const bassMap = new Map<number, StepNote[]>();
  for (const n of theme.lead) {
    const list = leadMap.get(n.step) ?? [];
    list.push(n);
    leadMap.set(n.step, list);
  }
  for (const n of theme.arp) {
    const list = arpMap.get(n.step) ?? [];
    list.push(n);
    arpMap.set(n.step, list);
  }
  for (const n of theme.bass) {
    const list = bassMap.get(n.step) ?? [];
    list.push(n);
    bassMap.set(n.step, list);
  }

  const prepBars = banners?.filter(b => b.type === 'prepare') ?? [];

  let cursor = 0;
  let stopped = false;

  const schedule = () => {
    if (stopped || ctx.state !== 'running') return;
    try {
      const now = ctx.currentTime;
      const lookAhead = now + 0.35;

      while (cursor < totalSteps) {
        const beat = cursor / 4;
        const at = startAudioSec + beat * secPerBeat;
        if (at > lookAhead) break;
        const turn = banners?.find(b => beat >= b.startBeat && beat < b.endBeat);
        if (turn?.type === 'prepare') { cursor++; continue; }
        const prepBeats = prepBars.reduce((n,b) => n + (beat >= b.endBeat ? b.endBeat - b.startBeat : 0), 0);
        const stepInLoop = (cursor - prepBeats * 4) % 64;
        cursor += 1;

        if (at < now - 0.04) continue;
        const playAt = Math.max(now, at);

        // 変身タイム（8拍）：メロディを止め、低い大太鼓だけで盛り上げる
        if (formBeat !== undefined && beat >= formBeat && beat < formBeat + 8) {
          const rel = beat - formBeat;
          if (rel === 2) playLowDrum(ctx, bus, playAt, 0.5);
          else if (rel < 2 && cursor % 4 === 1) playLowDrum(ctx, bus, playAt, 0.16 + rel * 0.06);
          else if (rel >= 6) playLowDrum(ctx, bus, playAt, 0.12 + (rel - 6) * 0.12);
          else if (rel > 2 && cursor % 4 === 1) playLowDrum(ctx, bus, playAt, 0.2);
          continue;
        }

        const playerTurn = !turn || turn.type === 'play';
        const secondHalf = formBeat !== undefined ? beat >= formBeat + 8 : beat >= totalBeats * 0.5;
        // 第二形態：拍頭に低い大太鼓を重ねる
        if (formBeat !== undefined && secondHalf && stepInLoop % 4 === 0) {
          playLowDrum(ctx, bus, playAt, playerTurn ? 0.3 : 0.2);
        }
        // お手本ターンは先生の太鼓が聴きやすいように控えめ、プレイヤーのターンで盛り上げる
        const leadGain = (playerTurn ? 0.115 : 0.072) * (secondHalf ? 1.12 : 1.0);
        const arpGain = (playerTurn ? 0.068 : 0.048) * (secondHalf ? 1.1 : 1.0);
        const bassGain = playerTurn ? 0.13 : 0.095;

        // 1. リードメロディ
        const leads = leadMap.get(stepInLoop);
        if (leads) {
          for (const n of leads) {
            const dur = n.len * stepDur * 0.94;
            const v = leadGain * (n.vel ?? 1);
            triggerLeadVoice(ctx, bus, theme.leadVoice, playAt, dur, midiToHz(n.midi), v);
            // 後半＆プレイヤーターンではサブリードを重ねてクライマックス感を演出
            if (theme.subLeadVoice && secondHalf && playerTurn) {
              triggerLeadVoice(ctx, bus, theme.subLeadVoice, playAt, dur * 0.85, midiToHz(n.midi), v * 0.45);
            }
          }
        }

        // 2. アルペジオ／バッキング
        const arps = arpMap.get(stepInLoop);
        if (arps) {
          for (const n of arps) {
            const dur = n.len * stepDur * 0.95;
            if (theme.arpVoice === 'koto') {
              playKoto(ctx, bus, playAt, dur, midiToHz(n.midi), arpGain);
            } else if (theme.arpVoice === 'shamisen') {
              playShamisen(ctx, bus, playAt, dur, midiToHz(n.midi), arpGain * 0.92);
            } else {
              playStrings(ctx, bus, playAt, dur, midiToHz(n.midi), arpGain * 0.95);
            }
          }
        }

        // 3. ベースライン
        const basses = bassMap.get(stepInLoop);
        if (basses) {
          for (const n of basses) {
            playBass(ctx, bus, playAt, n.len * stepDur * 0.92, midiToHz(n.midi), bassGain);
          }
        }

        // 4. ボス別の高域パーカッション（太鼓と混ざらない軽快なグルーヴ）
        const sub = stepInLoop % 16;
        const percScale = playerTurn ? 1.0 : 0.65;
        switch (theme.percStyle) {
          case 'festival':
            if (sub % 4 === 2) playPerc(ctx, bus, playAt, 'chanchiki', 0.042 * percScale);
            if (sub % 2 === 0) playPerc(ctx, bus, playAt, 'hat', 0.022 * percScale);
            break;
          case 'lantern':
            if (sub === 0 || sub === 8) playPerc(ctx, bus, playAt, 'suzu', 0.04 * percScale);
            if (sub % 4 === 2) playPerc(ctx, bus, playAt, 'hat', 0.02 * percScale);
            break;
          case 'ninja':
            if (sub % 2 === 1) playPerc(ctx, bus, playAt, 'hat', 0.032 * percScale);
            if (sub === 4 || sub === 12) playPerc(ctx, bus, playAt, 'rim', 0.042 * percScale);
            break;
          case 'wave':
            if (sub === 0 || sub === 6 || sub === 12) playPerc(ctx, bus, playAt, 'chanchiki', 0.038 * percScale);
            if (sub % 2 === 0) playPerc(ctx, bus, playAt, 'hat', 0.026 * percScale);
            break;
          case 'thunder':
            if (sub % 2 === 0) playPerc(ctx, bus, playAt, 'hat', 0.035 * percScale);
            if (sub === 4 || sub === 12) playPerc(ctx, bus, playAt, 'rim', 0.05 * percScale);
            if (secondHalf && (sub === 14 || sub === 15)) playPerc(ctx, bus, playAt, 'hat', 0.038 * percScale);
            break;
          case 'dragon':
            playPerc(ctx, bus, playAt, 'hat', (sub % 4 === 0 ? 0.036 : 0.022) * percScale);
            if (sub === 4 || sub === 12) playPerc(ctx, bus, playAt, 'rim', 0.048 * percScale);
            if (sub === 0 && secondHalf) playPerc(ctx, bus, playAt, 'chanchiki', 0.045 * percScale);
            break;
        }
      }

      if (cursor >= totalSteps) {
        window.clearInterval(timer);
      }
    } catch {
      // ignore
    }
  };

  const timer = window.setInterval(schedule, 50);
  schedule();

  return () => {
    if (stopped) return;
    stopped = true;
    window.clearInterval(timer);
    try {
      bus.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
      window.setTimeout(() => {
        try {
          bus.disconnect();
        } catch {
          // ignore
        }
      }, 160);
    } catch {
      // ignore
    }
  };
}
