const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../logic.js');

const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);

function fakeStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}

test('ストローの長さは 青6・黄8・赤10', () => {
  assert.deepEqual(L.LEN, { blue: 6, yellow: 8, red: 10 });
});

test('3色のどの組み合わせでも三角形ができる（10種類すべて）', () => {
  const ls = [6, 8, 10];
  for (const a of ls) for (const b of ls) for (const c of ls) assert.ok(L.canMake(a, b, c));
});

test('triVerts は指定した辺の長さどおり、頂点v2は上', () => {
  for (const lens of [[6, 8, 10], [10, 10, 8], [6, 6, 10], [8, 8, 8], [10, 6, 8]]) {
    const v = L.triVerts(lens);
    assert.ok(near(dist(v[0], v[1]), lens[0]));
    assert.ok(near(dist(v[1], v[2]), lens[1]));
    assert.ok(near(dist(v[2], v[0]), lens[2]));
    assert.ok(v[2].y < 0);
  }
});

test('二等辺三角形を、等しい2辺がつく頂点でつるすと、底辺が水平になる', () => {
  // e0=赤(v0v1), e1=赤(v1v2) → 等しい2辺は v1 で出会う
  const sides = ['red', 'red', 'yellow'];
  const rot = L.hangRotation(sides, 1);
  const v = L.triVerts(L.lensOf(sides));
  const r = L.rotatePts(v, rot, v[1]);
  assert.ok(near(r[0].y, r[2].y));
  assert.ok(r[0].y > r[1].y); // ぶら下がる（下にある）
});

test('3辺とも違う三角形は、どこでつるしても傾く', () => {
  const sides = ['blue', 'yellow', 'red'];
  const v = L.triVerts(L.lensOf(sides));
  for (const p of [0, 1, 2]) {
    const r = L.rotatePts(v, L.hangRotation(sides, p), v[p]);
    const others = [0, 1, 2].filter((i) => i !== p);
    assert.ok(Math.abs(r[others[0]].y - r[others[1]].y) > 0.5);
  }
});

test('正三角形はどの頂点でつるしても水平', () => {
  const sides = ['blue', 'blue', 'blue'];
  const v = L.triVerts(L.lensOf(sides));
  for (const p of [0, 1, 2]) {
    const r = L.rotatePts(v, L.hangRotation(sides, p), v[p]);
    const o = [0, 1, 2].filter((i) => i !== p);
    assert.ok(near(r[o[0]].y, r[o[1]].y));
  }
});

test('closeChain：だいたいの鎖から、ぴったりの三角形（同じ向き）を作る', () => {
  const S = 18;
  // 正しい 6-8-10 を、時計回り・反時計回りそれぞれ少しずらして作る
  for (const flip of [1, -1]) {
    const lens = [6, 8, 10];
    const v = L.triVerts(lens).map((p) => ({ x: 200 + p.x * S, y: 200 + flip * p.y * S }));
    const P = [{ x: v[0].x + 8, y: v[0].y - 5 }, v[1], v[2], { x: v[0].x - 6, y: v[0].y + 4 }];
    const res = L.closeChain(P, ['blue', 'yellow', 'red']);
    const pts = L.placeClosed(res, S);
    assert.ok(near(dist(pts[0], pts[1]), 6 * S, 1e-6));
    assert.ok(near(dist(pts[1], pts[2]), 8 * S, 1e-6));
    assert.ok(near(dist(pts[2], pts[0]), 10 * S, 1e-6));
    // 実際の位置とほぼ同じところに置かれる
    assert.ok(dist(pts[1], v[1]) < 10);
    assert.ok(dist(pts[2], v[2]) < 10);
    // sides と rot で描いた形も、同じ辺の色の並び（どちらかの向き）になる
    assert.equal([...res.sides].sort().join(), ['blue', 'red', 'yellow'].join());
  }
});

test('closeChain の sides/rot で描くと、画面上の三角形と重なる', () => {
  const S = 18;
  const P0 = { x: 100, y: 300 };
  const v = L.triVerts([10, 10, 8]).map((p) => ({ x: P0.x + p.x * S, y: P0.y - p.y * S })); // 裏返し
  const res = L.closeChain([v[0], v[1], v[2], v[0]], ['red', 'red', 'yellow']);
  const placed = L.placeClosed(res, S);
  const base = L.triVerts(L.lensOf(res.sides)).map((p) => ({ x: p.x * S, y: p.y * S }));
  const drawn = L.rotatePts(base, res.rot, L.centroid(base));
  const g1 = L.centroid(drawn), g2 = L.centroid(placed);
  const moved = drawn.map((p) => ({ x: p.x - g1.x + g2.x, y: p.y - g1.y + g2.y }));
  for (const p of placed) assert.ok(moved.some((q) => dist(p, q) < 1e-6));
});

test('三角形は15個まで', () => {
  const s = L.emptyState();
  for (let i = 0; i < 15; i++) assert.ok(L.addTriangle(s, ['red', 'red', 'red'], 0));
  assert.equal(L.addTriangle(s, ['red', 'red', 'red'], 0), null);
  assert.equal(s.triangles.length, 15);
});

test('同じ組み合わせも作れる', () => {
  const s = L.emptyState();
  L.addTriangle(s, ['blue', 'blue', 'red'], 0);
  assert.ok(L.addTriangle(s, ['blue', 'blue', 'red'], 0));
});

test('箱は最初2つ、5つまで。最後の1つはけせない', () => {
  const s = L.emptyState();
  assert.equal(s.boxes.length, 2);
  L.addBox(s); L.addBox(s); L.addBox(s);
  assert.equal(L.addBox(s), null);
  while (s.boxes.length > 1) assert.ok(L.removeBox(s, s.boxes[0].id));
  assert.equal(L.removeBox(s, s.boxes[0].id), false);
});

test('箱へ入れる・置き場へもどす・箱をけすと置き場へ', () => {
  const s = L.emptyState();
  const t = L.addTriangle(s, ['red', 'red', 'yellow'], 0);
  const [b1, b2] = s.boxes;
  L.moveTo(s, t.id, b1.id);
  assert.deepEqual(L.shelfIds(s), []);
  L.moveTo(s, t.id, b2.id);
  assert.deepEqual(b1.items, []);
  assert.deepEqual(b2.items, [t.id]);
  L.removeBox(s, b2.id);
  assert.deepEqual(L.shelfIds(s), [t.id]);
});

test('三角形をけすと箱からも消える', () => {
  const s = L.emptyState();
  const t = L.addTriangle(s, ['red', 'red', 'yellow'], 0);
  L.moveTo(s, t.id, s.boxes[0].id);
  L.removeTriangle(s, t.id);
  assert.deepEqual(s.boxes[0].items, []);
});

test('まわすと、つるしは解除される', () => {
  const s = L.emptyState();
  const t = L.addTriangle(s, ['red', 'red', 'yellow'], 0);
  L.setHang(s, t.id, 1);
  L.rotateTri(s, t.id, 15);
  assert.equal(t.hang, null);
  assert.equal(t.rot, 15);
});

test('保存して読みこむ／こわれたデータは無視', () => {
  const st = fakeStorage();
  const s = L.emptyState();
  const t = L.addTriangle(s, ['blue', 'yellow', 'red'], 30);
  L.moveTo(s, t.id, s.boxes[1].id);
  L.renameBox(s, s.boxes[1].id, 'とがっている');
  L.saveState(st, s);
  assert.deepEqual(L.loadState(st), s);
  st.setItem(L.KEY, '{"triangles":"x"}');
  assert.equal(L.loadState(st), null);
  st.setItem(L.KEY, 'こわれた');
  assert.equal(L.loadState(st), null);
  L.clearState(st);
  assert.equal(L.loadState(st), null);
});
