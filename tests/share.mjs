import assert from 'node:assert/strict';
import { build } from 'esbuild';

const { outputFiles } = await build({
  stdin: { contents: `export * from './src/data/composeCodec';`, resolveDir: process.cwd() },
  bundle: true,
  format: 'esm',
  write: false,
});
const { buildShareUrl, readSharedLink, decodeRhythmParam, generateRandomMeasures } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
);

const base = 'https://daiki0807.github.io/onpu-tatsujin/';
const open = (url) => readSharedLink(new URL(url).search);

// 作ったリズム・はやさ・音色が、読み込んだ端末でそのまま戻る
for (const instrument of ['taiko', 'marimba', 'clap']) {
  for (const count of [1, 2]) {
    for (let i = 0; i < 50; i++) {
      const rhythm = { bpm: 80 + (i % 13) * 4, measures: generateRandomMeasures(count) };
      const url = buildShareUrl(base, rhythm, instrument);
      assert(url.startsWith(base + '?'));
      assert.deepEqual(open(url), { rhythm, instrument });
    }
  }
}

// いちばん長いリズムでも、カメラで読みやすいQRの大きさに収まる
const longest = { bpm: 128, measures: Array(2).fill(Array(4).fill('ER_E')) };
assert(buildShareUrl(base, longest, 'marimba').length <= 150);

// 音色が入っていない前のURLも、これまでどおり開ける
assert.deepEqual(open(`${base}?r=100%3AQ.E2.H`), {
  rhythm: { bpm: 100, measures: [['Q', 'E2', 'H']] },
  instrument: undefined,
});

// 知らない音色は無視し、こわれたリズムは受け取らない
assert.equal(open(`${base}?r=100%3AQ.E2.H&i=piano`).instrument, undefined);
for (const bad of ['', '?r=', '?r=100', '?r=100%3AQ', '?r=999%3AQ.Q.Q.Q', '?r=100%3AQ.Q.Q.Q.constructor']) {
  assert.equal(readSharedLink(bad), null, bad);
}
assert.equal(decodeRhythmParam(null), null);

console.log('share: ok');
