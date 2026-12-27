/** 画質の段階。数字が大きいほど軽い。 */
export const TIERS = [
  { ratio: 1.7, shadow: true },
  { ratio: 1.35, shadow: true },
  { ratio: 1.25, shadow: false },
  { ratio: .8, shadow: false }, // 画素が等倍の端末でも軽くなるよう、1より小さくする
] as const;

const SLOW = 20.5;      // これより1コマが長い（約49fps未満）と重いとみなす
const VERY_SLOW = 36;  // 28fps未満なら2段まとめて下げ、曲の前の4拍のうちに落ち着かせる
const STUCK = 90;       // 11fps未満なら、最も軽い段まで一度に下げる
const WARMUP = 25;      // 読み込みや切り替え直後のカクつきは数えない
const WINDOW = 40;
// 重い端末ではコマ数がたまるのを待たず、この時間（ミリ秒）で判断する
const WARMUP_MS = 700;
const WINDOW_MS = 1300;
const FEWEST = 5;
const HITCH = 250;
const STALL = 50;       // 60fpsで約3コマ分。単発の停止は画質の変更理由にしない
const LONG_STALL = 120; // 1期間に1度でも、3期間続けば周期的な停止
const AWAY = 1000;      // これより長い1コマは、画面が隠れていたとみなす

// 曲をまたいで引き継ぎ、毎回カクつきながら下げ直すのを防ぐ
// 指で操作する端末は画素が細かく非力なことが多いので、一段軽い画質から始める
export const touch = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;
let remembered = { tier: touch ? 1 : 0, settled: false };

/** 描画が遅い端末で、画質を1段ずつ下げる。戻して行ったり来たりはしない。 */
export class QualityGovernor {
  tier: number;
  private skip = WARMUP;
  private skipped = 0;
  private frames: number[] = [];
  private span = 0;
  private verySlowFrames = 0;
  private first = 0;
  private previousStalls = false;
  private longStallWindows = 0;
  private settled: boolean;

  constructor(start = remembered.tier, settled = remembered.settled) {
    this.tier = start;
    this.settled = settled;
  }

  /** 1コマの時間（ミリ秒）を渡す。画質を変えるべきときだけ true を返す。 */
  sample(ms: number): boolean {
    // 画面が隠れていたあとの長い1コマは無視する
    if ((this.settled && this.tier === TIERS.length - 1) || !Number.isFinite(ms) || ms <= 0 || ms > AWAY) return false;
    if (this.skip > 0) {
      this.skipped += ms;
      if (--this.skip && this.skipped < WARMUP_MS) return false;
      this.skip = this.skipped = 0;
      return false;
    }
    this.frames.push(ms);
    this.span += ms;
    if (ms > VERY_SLOW) this.verySlowFrames++;
    // 30fps付近では必ず40コマを見る。時間だけで打ち切ると、停止が多いほど
    // 40コマに届かず、30fps固定と取り違えて重い設定へ戻ってしまう。
    const early = this.span >= WINDOW_MS && this.frames.length >= FEWEST
      && this.verySlowFrames * 2 >= this.frames.length;
    if (!early && this.frames.length < WINDOW) return false;
    const sorted = this.frames.sort((a, b) => a - b);
    const middle = sorted[sorted.length >> 1];
    // ときどき遅れるだけのときは、読み込みなどの長い停止を除いた平均で見る
    const usual = sorted.filter(v => v <= HITCH);
    const kept = usual.slice(0, Math.floor(usual.length * .9));
    // 遅い上位10%に隠れる停止を、頻度の高いものと長いものに分けて検出。
    const stalls = sorted.length >= WINDOW && sorted[sorted.length - 2] >= STALL;
    this.longStallWindows = sorted[sorted.length - 1] >= LONG_STALL ? this.longStallWindows + 1 : 0;
    const recurring = (stalls && this.previousStalls) || this.longStallWindows >= 3;
    this.previousStalls = stalls;
    const mean = early || !kept.length ? middle : kept.reduce((sum, v) => sum + v, 0) / kept.length;
    this.frames = [];
    this.span = 0;
    this.verySlowFrames = 0;
    // 30fps近辺で単発の停止を観測したら、繰り返すか確認するまで画質を維持。
    const capped = middle >= 30 && middle <= VERY_SLOW && mean <= VERY_SLOW;
    if (capped && (stalls || this.longStallWindows) && !recurring) return false;
    if (this.settled) {
      // 30fps固定と判定した後でも、重いボス戦等でさらに遅くなれば調整を再開。
      if (mean <= VERY_SLOW && !recurring) return false;
      this.settled = false;
      this.first = 0;
    }
    if (mean <= SLOW && !recurring) return false;
    if (this.tier < TIERS.length - 1) {
      this.first ||= mean;
      this.tier = Math.min(TIERS.length - 1, this.tier + (mean > STUCK ? 3 : mean > VERY_SLOW ? 2 : 1));
    } else {
      this.settled = true;
      // 最低まで下げても速くならないなら、原因は画質ではない（省電力の30fpsなど）
      // 比べる元がない（最低から始まった）ときは戻さない
      // それでも28fpsに届かない端末は、重い画質に戻すとさらにカクつくので戻さない
      const helped = !this.first || mean < this.first * .9 || mean > VERY_SLOW || recurring;
      remembered = { tier: helped ? this.tier : 1, settled: true };
      if (helped) return false;
      this.tier = 1;
      return true;
    }
    // 30fpsを保ったまま引っかかりが消えた段では、それ以上下げない。
    this.settled = capped && recurring;
    remembered = { tier: this.tier, settled: this.settled };
    this.previousStalls = false;
    this.longStallWindows = 0;
    this.skip = WARMUP;
    return true;
  }
}
