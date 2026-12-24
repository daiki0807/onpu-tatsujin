# プレイヤーHP（ハート）実装計画

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ボス戦で、自分の番に失敗したブロックごとにハートが1つ減り、0になったらその場で負けにする。

**Architecture:** ダメージは判定済みの target から都度数える。`judgeFight`（`src/game/guardians.ts`）に `damage`・`hearts`・`ko` を足し、勝利条件に `!ko` を加える。`GameScreen` は毎フレーム `ko` を見て、ボス戦の段階に `'ko'` を足して演出と結果画面への移行を行う。

**Tech Stack:** React 18 + TypeScript + Vite、テストは `node tests/*.mjs`（esbuild でバンドルして assert）。

**Spec:** `プレイヤーHP設計図.md`

## Global Constraints

- ハート数：ドンドン5、ノビール3、タタ丸3、タコキング3、ゴロウ3、リュウガ4。
- 1ブロック（同じ `visualId` の target 群）につき最大1ダメージ。お手本（`isTeacher`）では減らない。
- 失敗の判定は `judgeFight` 内の `ok()` の否定（`grade==='miss'`、または長押しが `durationBeats*.8` 未満）。判定済み（`status==='judged'`）の target だけを見る。
- 勝利条件は今のまま（`hits>=goal && skills>0 && taps>0`）に `!ko` を足すだけ。
- 画面の文言はひらがな中心：「やられた…」「ハートが なくなった！」。
- `prefers-reduced-motion` では画面を揺らさない。
- `docs/` はPagesの出力先（ビルドで消える）なので、計画・設計は直下に置く。
- `.boss-hp i` はHPゲージ用のスタイルが当たるので、ハートに `<i>` を使わない。

## Review Focus

- KOと勝利条件が同時に満たされる（ドンドン：5ブロック失敗でも残り11成功＝goal）→ 負けになるべき。Task 1 のテストで固定。
- 長押し中（`status==='holding'`）のブロック → まだ減らない。Task 1 の「判定済みだけ」で担保（テスト：holding の target を miss 扱いしない）。
- KO直後のタップ・長押し離し → 何も起きない（`finishedRef` で弾く）。Task 2 でブラウザ確認。
- KO演出中に画面を離れる（戻る）→ タイマーが残らない。Task 2 でアンマウント時に clear。
- 全部成功したとき → ハートは1つも減らない。Task 1 の既存ループに `damage===0` を足す。

---

### Task 1: ハートの計算（`judgeFight` 拡張）

**Files:**
- Modify: `src/game/guardians.ts`（`definitions` に `hearts`、`judgeFight` に `damage/hearts/ko`）
- Test: `tests/guardians.mjs`

**Interfaces:**
- Produces: `Guardian.hearts: number`、`judgeFight(g,targets,ended)` の戻り値に `damage: number`（失敗ブロック数、上限なし）、`hearts: number`（`g.hearts`）、`ko: boolean`（`damage>=g.hearts`）。`won` は `ended && !ko && hits>=g.goal && skills>0 && taps>0`。`FightOutcome` 型は戻り値から自動で広がる。

- [ ] **Step 1: 失敗するテストを書く**（`tests/guardians.mjs` の各ボスのループ内、`play` の結果 `targets` を使う）

```js
const HEARTS={ドンドン:5,ノビール:3,タタ丸:3,タコキング:3,ゴロウ:3,リュウガ:4};
assert.equal(g.hearts,HEARTS[g.name]);
assert.equal(result.fight.damage,0); assert(!result.fight.ko);
const blocks=[...new Set(targets.filter(t=>!t.isTeacher).map(t=>t.visualId))];
const fail=(ids)=>targets.map(t=>ids.includes(t.visualId)?{...t,grade:'miss'}:t);
// グループ全部外しても1
assert.equal(judgeFight(g,fail([blocks[0]]),false).damage,1);
// お手本は減らない
assert.equal(judgeFight(g,targets.map(t=>t.isTeacher?{...t,status:'judged',grade:'miss'}:t),false).damage,0);
// 判定前（holding/pending）は減らない
assert.equal(judgeFight(g,targets.map(t=>t.visualId===blocks[0]?{...t,status:'holding',grade:undefined}:t),false).damage,0);
// ハート数-1 ではKOしない、ハート数でKOし勝てない
assert(!judgeFight(g,fail(blocks.slice(0,g.hearts-1)),true).ko);
const ko=judgeFight(g,fail(blocks.slice(-g.hearts)),true);
assert(ko.ko); assert(!ko.won);
// 何もしない演奏はKO
assert(play(g.chart,scale,mode,true).result.fight.ko);
```

`blocks.slice(-g.hearts)` は後ろのブロックを落とすので、わざ（前半にある focus）が残り、KOでなければ勝てる状態を作る（Review Focus 1）。

- [ ] **Step 2: 失敗を確かめる** — Run: `node tests/guardians.mjs` / Expected: `g.hearts` の assert で FAIL。

- [ ] **Step 3: 実装** — `definitions` の各要素に `hearts` を追加（値は Global Constraints）。`judgeFight` で、`!t.isTeacher && t.status==='judged' && !ok(t)` の target の `visualId` を `Set` に集めて `damage=set.size`。

- [ ] **Step 4: 通ることを確かめる** — Run: `for f in tests/*.mjs; do node $f || echo FAIL $f; done` / Expected: FAIL 行なし。

- [ ] **Step 5: コミット** — `git add src/game/guardians.ts tests/guardians.mjs && git commit -m "ボス戦にプレイヤーのハート（失敗ブロック数）を追加"`

### Task 2: KOの流れ（その場で負け）

**Files:**
- Modify: `src/components/Battle.tsx`（`BossPhase` に `'ko'`、`TurnGuide` に「やられた…」）
- Modify: `src/components/GameScreen.tsx`（tick 内のKO検知、タイマー、アンマウント時の clear）
- Modify: `src/audio/SoundEngine.ts`（`playPlayerHurt(): void`、`playPlayerDown(): void`）

**Interfaces:**
- Consumes: `judgeFight(...).ko`、`.damage`（Task 1）。
- Produces: `BossPhase` の `'ko'`。`fight.phase==='ko'` を Task 3 の演出が使う。

- [ ] **Step 1:** `SoundEngine` に `playPlayerHurt`（短い被弾音。既存の `'boom'`/`'parry'` を低めの rate で）と `playPlayerDown`（少し長い沈む音）を追加。どちらも既存メソッドと同じく try/catch で包む。
- [ ] **Step 2:** `GameScreen` の tick で、`boss && !finishedRef.current && bossPhaseRef.current==='rhythm'` のとき `judgeFight(boss,engine.targets,false)` を見る。
  - `damage` が前回より増えたら `playPlayerHurt()`（前回値は ref）。
  - `ko` なら次を行い、tick を `return`：`finishedRef.current=true`、scheduler・melody・ボスBGM・長押し音を止める（勝利時の処理と同じ）、`setBossPhase('ko')`・`bossPhaseRef.current='ko'`、`playPlayerDown()`、`koTimerRef` に1500ms（reduced-motion は800ms）後の `finishRef.current(engine.buildResultData())` を入れる。
- [ ] **Step 3:** `koTimerRef` をアンマウント時の clear（`finisherTimerRef` と同じ場所）に足す。
- [ ] **Step 4:** `TurnGuide` で `phase==='ko'` のとき「やられた…」を表示。
- [ ] **Step 5:** Run: `npm run build` と全テスト / Expected: 型エラーなし・FAILなし。
- [ ] **Step 6:** コミット。

### Task 3: ハート表示と被弾演出

**Files:**
- Modify: `src/components/GameScreen.tsx`（ボスHPの近くにハート列）
- Modify: `src/components/Battle.tsx`（`BattleEffects` に被弾フラッシュとKO演出）
- Modify: `src/styles/battle.css`

**Interfaces:**
- Consumes: `fight.damage`、`fight.hearts`、`fight.phase`（Task 1・2）。

- [ ] **Step 1:** ハート列：`<span className="player-hearts" role="img" aria-label={'のこり ハート '+left}>` の中に `hearts` 個のSVGハート。`left=max(0,hearts-damage)`。失ったものは `data-lost`、残り1のときは列に `data-pinch`。`<i>` は使わない。
- [ ] **Step 2:** 被弾：`damage` をkeyにした `.player-hurt`（画面の縁が赤く光る）を `BattleEffects` に出す。揺れはゲーム画面のコンテナに短いクラスを付ける（reduced-motion では揺れなし）。KO時は `.player-down`（暗転＋「やられた…」）。
- [ ] **Step 3:** CSS：ハートが割れるアニメ、ピンチの脈打ち、赤い縁、揺れ、暗転。`@media (prefers-reduced-motion: reduce)` で揺れと脈打ちを止める。
- [ ] **Step 4:** Run: `npm run build` / Expected: 成功。
- [ ] **Step 5:** コミット。

### Task 4: 結果画面の理由

**Files:**
- Modify: `src/components/ResultScreen.tsx:152-156`

- [ ] **Step 1:** `boss.ko` のとき、理由の行を「ハートが なくなった！ ミスを へらして もういちど」にする（見出し「もういちど ちょうせん！」は今のまま）。KOでない負けは今の文言のまま。
- [ ] **Step 2:** Run: `npm run build` と全テスト / Expected: 成功。
- [ ] **Step 3:** コミット。

### Task 5: ブラウザで確かめる

- [ ] `npm run dev` で開き、ドンドンとタタ丸で次を確認：全部成功でハートが減らない／わざと外すとハートが割れて赤く光る／残り1で脈打つ／0で「やられた…」→ 結果画面に「ハートが なくなった！」／KO後に叩いても何も起きない。
- [ ] コンソールにエラーがないこと。
