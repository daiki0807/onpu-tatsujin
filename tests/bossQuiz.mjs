import assert from 'node:assert/strict';
import { build } from 'esbuild';

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/game/guardians';
      export * from './src/game/bossQuiz';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: 'esm',
  write: false,
});

const { guardians, buildBossQuiz, QUIZ_META_BY_KIND } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
);

// 決定論的疑似乱数（再現性のある検証）
function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

// 全11種のメタデータ欠落チェック
assert.equal(Object.keys(QUIZ_META_BY_KIND).length, 11);
for (const [kind, meta] of Object.entries(QUIZ_META_BY_KIND)) {
  assert(meta.nameSegments.length > 0, `Missing nameSegments for ${kind}`);
  assert(meta.meaningSegments.length > 0, `Missing meaningSegments for ${kind}`);
  assert(meta.hintSegments.length > 0, `Missing hintSegments for ${kind}`);
}

// 全6ボス × 10シードで出題ルールを網羅検証
for (const g of guardians) {
  const appeared = new Set(g.chart.blocks.filter((b) => !b.isTeacher).map((b) => b.kind));
  const expectedCount = g.model === 'dondon' ? 2 : 3;

  for (let seed = 1; seed <= 10; seed++) {
    const questions = buildBossQuiz(g, undefined, makeRng(seed * 97 + g.index));

    // 1. 問題数（ドンドン2問・他3問）
    assert.equal(questions.length, expectedCount, `${g.name}: unexpected question count`);

    // 2. 重複出題なし ＆ 登場音符のみから出題
    const qKinds = questions.map((q) => q.kind);
    assert.equal(new Set(qKinds).size, qKinds.length, `${g.name}: duplicate question kind`);
    for (const k of qKinds) {
      assert(appeared.has(k), `${g.name}: non-appeared kind ${k} in quiz`);
    }

    // 3. 最終問題は必ずボスのfocus音符
    assert.equal(qKinds[qKinds.length - 1], g.focus, `${g.name}: last question must be focus`);

    // 4. 各問題の3択が重複なく正解を1つ含む
    for (const q of questions) {
      assert.equal(q.choices.length, 3, `${g.name}/${q.kind}: must have 3 choices`);
      const choiceKinds = q.choices.map((c) => c.kind);
      assert.equal(new Set(choiceKinds).size, 3, `${g.name}/${q.kind}: duplicate choice`);
      assert.equal(
        choiceKinds.filter((c) => c === q.kind).length,
        1,
        `${g.name}/${q.kind}: must contain exactly 1 correct answer`
      );
      assert(q.hintSegments.length > 0, `${g.name}/${q.kind}: missing hint`);
    }
  }
}

// 5. 苦戦音符（miss > 0 / good > 0）優先ロジックの検証
// リュウガ（登場9種）で quarter_rest に miss=1 を与えると、確実に前半2問に入る
const ryuga = guardians.find((g) => g.model === 'ryuga');
for (let seed = 1; seed <= 10; seed++) {
  const qs = buildBossQuiz(
    ryuga,
    { quarter_rest: { kind: 'quarter_rest', total: 4, perfect: 2, good: 1, miss: 1 } },
    makeRng(seed * 31)
  );
  const frontKinds = qs.slice(0, 2).map((q) => q.kind);
  assert(
    frontKinds.includes('quarter_rest'),
    `Expected struggled kind quarter_rest in front questions, got ${frontKinds.join(',')}`
  );
  assert.equal(qs[2].kind, 'sixteenth_quad');
}

console.log('BossQuiz: all guardians × 10 seeds, focus ordering, 3 unique choices, struggled-note priority OK');
