// 三角形のなかま分け — 形の計算と、データ・保存（DOMに触れない）
(function () {
  'use strict';

  const KEY = 'sankaku-nakama:v1';
  const COLORS = ['blue', 'yellow', 'red'];
  const LEN = { blue: 6, yellow: 8, red: 10 }; // cm
  const COLOR_NAME = { blue: 'あお', yellow: 'きいろ', red: 'あか' };
  const MAX_TRI = 15;
  const MAX_BOX = 5;
  const FIRST_BOXES = 2;

  // ---------- 形の計算 ----------
  // 辺 e0=v0→v1, e1=v1→v2, e2=v2→v0。v0=(0,0), v1=(L0,0)、v2 は上（画面座標で y が負）。
  function triVerts(lens) {
    const [L0, L1, L2] = lens;
    const x = (L0 * L0 + L2 * L2 - L1 * L1) / (2 * L0);
    const y = -Math.sqrt(Math.max(0, L2 * L2 - x * x));
    return [{ x: 0, y: 0 }, { x: L0, y: 0 }, { x, y }];
  }
  const lensOf = (sides) => sides.map((c) => LEN[c]);
  const canMake = (a, b, c) => a + b > c && b + c > a && c + a > b;

  function centroid(pts) {
    return { x: (pts[0].x + pts[1].x + pts[2].x) / 3, y: (pts[0].y + pts[1].y + pts[2].y) / 3 };
  }

  // 画面座標（y下向き）で deg だけ時計回りに回す
  function rotatePts(pts, deg, c) {
    const r = (deg * Math.PI) / 180, cos = Math.cos(r), sin = Math.sin(r);
    return pts.map((p) => {
      const dx = p.x - c.x, dy = p.y - c.y;
      return { x: c.x + dx * cos - dy * sin, y: c.y + dx * sin + dy * cos };
    });
  }

  const normDeg = (d) => { let a = ((d % 360) + 540) % 360 - 180; return a === -180 ? 180 : a; };

  // 頂点 pivot でつるしたとき、重心が真下に来る向き（基本形からの回転角）
  function hangRotation(sides, pivot) {
    const v = triVerts(lensOf(sides));
    const g = centroid(v);
    const th = (Math.atan2(g.y - v[pivot].y, g.x - v[pivot].x) * 180) / Math.PI;
    return normDeg(90 - th);
  }

  // 3本のストローの鎖 P0-P1-P2-P3（P0 と P3 がほぼ重なる）を、ぴったりの三角形にする。
  // colors[i] はストロー i（P_i→P_{i+1}）の色。
  // 返り値 { sides, rot, verts }：verts はストロー0,1,2 の始点（=三角形の頂点）の画面座標。
  function closeChain(P, colors) {
    const A = { x: (P[0].x + P[3].x) / 2, y: (P[0].y + P[3].y) / 2 };
    const B = P[1], C = P[2];
    const cross = (B.x - A.x) * (C.y - B.y) - (B.y - A.y) * (C.x - B.x);
    let sides, from, rotTo;
    if (cross < 0) { sides = [colors[0], colors[1], colors[2]]; rotTo = B; }
    else { sides = [colors[2], colors[1], colors[0]]; rotTo = C; }
    const rot = normDeg((Math.atan2(rotTo.y - A.y, rotTo.x - A.x) * 180) / Math.PI);
    const base = triVerts(lensOf(sides));
    const now = centroid([A, B, C]);
    // 基本形を rot 回し、重心を今の位置へ（scale は呼び出し側で lens に掛けておく前提ではないので、後で合わせる）
    from = base;
    const g = centroid(from);
    const r = rotatePts(from, rot, g);
    // 基本形の頂点 → 鎖の頂点の対応
    // cross<0: v0=A, v1=B, v2=C ／ それ以外: v0=A, v1=C, v2=B
    const map = cross < 0 ? [0, 1, 2] : [0, 2, 1];
    return { sides, rot, unit: r, center: now, map };
  }

  // closeChain の結果を、1cm=scale px で画面に置いた頂点 [A,B,C] にする
  function placeClosed(res, scale) {
    const g = centroid(res.unit);
    const pts = res.unit.map((p) => ({ x: res.center.x + (p.x - g.x) * scale, y: res.center.y + (p.y - g.y) * scale }));
    return [pts[res.map[0]], pts[res.map[1]], pts[res.map[2]]];
  }

  // ---------- データ ----------
  let seq = 0;
  const newId = (p) => `${p}${Date.now().toString(36)}${(seq++).toString(36)}`;

  function emptyState() {
    const boxes = [];
    for (let i = 0; i < FIRST_BOXES; i++) boxes.push({ id: newId('b'), name: '', items: [] });
    return { triangles: [], boxes, buildMode: 'finger', showLen: false };
  }

  const findTri = (s, id) => s.triangles.find((t) => t.id === id);
  const boxOf = (s, id) => s.boxes.find((b) => b.items.includes(id)) || null;
  const shelfIds = (s) => s.triangles.filter((t) => !boxOf(s, t.id)).map((t) => t.id);

  function addTriangle(s, sides, rot) {
    if (s.triangles.length >= MAX_TRI) return null;
    if (!Array.isArray(sides) || sides.length !== 3 || !sides.every((c) => COLORS.includes(c))) return null;
    const t = { id: newId('t'), sides: sides.slice(), rot: normDeg(rot || 0), hang: null };
    s.triangles.push(t);
    return t;
  }

  function removeTriangle(s, id) {
    s.triangles = s.triangles.filter((t) => t.id !== id);
    for (const b of s.boxes) b.items = b.items.filter((x) => x !== id);
  }

  function addBox(s) {
    if (s.boxes.length >= MAX_BOX) return null;
    const b = { id: newId('b'), name: '', items: [] };
    s.boxes.push(b);
    return b;
  }

  // 箱をけすと、中の三角形は置き場にもどる
  function removeBox(s, boxId) {
    if (s.boxes.length <= 1) return false;
    s.boxes = s.boxes.filter((b) => b.id !== boxId);
    return true;
  }

  function renameBox(s, boxId, name) {
    const b = s.boxes.find((x) => x.id === boxId);
    if (b) b.name = String(name).slice(0, 20);
  }

  // boxId が null なら置き場へ
  function moveTo(s, triId, boxId) {
    if (!findTri(s, triId)) return;
    for (const b of s.boxes) b.items = b.items.filter((x) => x !== triId);
    if (boxId) {
      const b = s.boxes.find((x) => x.id === boxId);
      if (b) b.items.push(triId);
    }
  }

  function rotateTri(s, id, deg) {
    const t = findTri(s, id);
    if (!t) return;
    t.hang = null;
    t.rot = normDeg(t.rot + deg);
  }

  function setHang(s, id, pivot) {
    const t = findTri(s, id);
    if (t) t.hang = pivot === null || pivot === undefined ? null : pivot;
  }

  // ---------- 保存 ----------
  function isValid(s) {
    if (!s || !Array.isArray(s.triangles) || !Array.isArray(s.boxes)) return false;
    if (s.triangles.length > MAX_TRI || s.boxes.length < 1 || s.boxes.length > MAX_BOX) return false;
    const ids = new Set();
    for (const t of s.triangles) {
      if (!t || typeof t.id !== 'string' || !Array.isArray(t.sides) || t.sides.length !== 3) return false;
      if (!t.sides.every((c) => COLORS.includes(c)) || typeof t.rot !== 'number') return false;
      if (!(t.hang === null || [0, 1, 2].includes(t.hang))) return false;
      ids.add(t.id);
    }
    for (const b of s.boxes) {
      if (!b || typeof b.id !== 'string' || typeof b.name !== 'string' || !Array.isArray(b.items)) return false;
      if (!b.items.every((x) => ids.has(x))) return false;
    }
    return ['finger', 'select'].includes(s.buildMode) && typeof s.showLen === 'boolean';
  }

  function saveState(storage, s) {
    try { storage.setItem(KEY, JSON.stringify(s)); return true; } catch (e) { return false; }
  }

  function loadState(storage) {
    try {
      const raw = storage.getItem(KEY);
      if (raw === null) return null;
      const s = JSON.parse(raw);
      return isValid(s) ? s : null;
    } catch (e) { return null; }
  }

  function clearState(storage) {
    try { storage.removeItem(KEY); } catch (e) { /* なにもしない */ }
  }

  const api = {
    KEY, COLORS, LEN, COLOR_NAME, MAX_TRI, MAX_BOX,
    triVerts, lensOf, canMake, centroid, rotatePts, normDeg, hangRotation, closeChain, placeClosed,
    emptyState, findTri, boxOf, shelfIds, addTriangle, removeTriangle, addBox, removeBox, renameBox, moveTo,
    rotateTri, setHang, isValid, saveState, loadState, clearState,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.SankakuLogic = api;
})();
