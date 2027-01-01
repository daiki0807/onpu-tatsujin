import { stops, type Progress } from './adventure';
import { guardians } from './guardians';

// 先生用の全開放。「#open=合言葉」のリンクを開いたブラウザだけ、ぼうけんの進みを最後まで進める。
// 公開リポジトリなので、合言葉そのものは書かない（ここにあるのは照合用のハッシュだけ）。
const PASS_HASH = '11d466f5e6281c90f7767788f4e3e8626ab9611c9c8fd2a53501c61a9600547d';

/** 島・ボス・着せかえがすべて使える状態にする。名前や選んだ着せかえ、今より多いXPは変えない。 */
export function openAll(p: Progress): Progress {
  return { ...p, xp: Math.max(p.xp, 120), cleared: stops.length, bossWins: guardians.length, kaguraouCleared: true };
}

export async function isOwnerLink(hash: string, expected = PASS_HASH): Promise<boolean> {
  const code = new URLSearchParams(hash.replace(/^#/, '')).get('open');
  if (!code || !globalThis.crypto?.subtle) return false;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code));
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('') === expected;
}
