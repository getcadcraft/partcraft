/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-pattern.js — the same part at more places (0.15 MW.727, "Pattern of the setup"). DOM-free.
 *
 *   setup.pattern = {kind 'grid' | 'list', nx, ny, dx, dy, list [[x, y]…], order 'op' | 'place', off [index…]}; absent = one place.
 *
 * Offsets are in the setup's work plane (X and Y of the program, square to the tool axis). The first place is always the part
 * where it stands (0, 0). The toolpaths are worked out once, for one place; `placeSections` then copies the program's sections
 * by shifting their moves (lines, arcs with their centres, drill cycle points). Nothing is worked out a second time.
 */
import { t } from './i18n.js';

export const PATTERN_LIMITS = { count: 50, places: 200, span: 5000, cells: 1e6 };

const num = (v, lo, hi, what) => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) throw new Error(t('mfg.study.range', { what }));
  return v;
};

/** A setup's pattern from untrusted data → the cleaned pattern. Throws with words on anything out of range. */
export function cleanPattern(j) {
  if (!j || typeof j !== 'object') throw new Error(t('mfg.study.range', { what: 'pattern' }));
  const L = PATTERN_LIMITS;
  const out = {
    kind: j.kind === 'list' ? 'list' : 'grid',
    nx: num(j.nx ?? 1, 1, L.count, 'pattern.nx'), ny: num(j.ny ?? 1, 1, L.count, 'pattern.ny'),
    dx: num(j.dx ?? 0, -L.span, L.span, 'pattern.dx'), dy: num(j.dy ?? 0, -L.span, L.span, 'pattern.dy'),
    list: [], order: j.order === 'place' ? 'place' : 'op', off: [],
  };
  if (!Number.isInteger(out.nx) || !Number.isInteger(out.ny)) throw new Error(t('mfg.study.range', { what: 'pattern.count' }));
  if (j.list !== undefined) {
    if (!Array.isArray(j.list) || j.list.length > L.places) throw new Error(t('mfg.pattern.err.many', { n: L.places }));
    out.list = j.list.map((q) => {
      if (!Array.isArray(q) || q.length !== 2) throw new Error(t('mfg.study.range', { what: 'pattern.list' }));
      return [num(q[0], -L.span, L.span, 'pattern.list'), num(q[1], -L.span, L.span, 'pattern.list')];
    });
  }
  if (out.kind === 'grid') {
    if (out.nx * out.ny > L.places) throw new Error(t('mfg.pattern.err.many', { n: L.places }));
    if ((out.nx > 1 && out.dx === 0) || (out.ny > 1 && out.dy === 0)) throw new Error(t('mfg.pattern.err.zero'));
    if (Math.abs((out.nx - 1) * out.dx) > L.span || Math.abs((out.ny - 1) * out.dy) > L.span) throw new Error(t('mfg.pattern.err.span', { n: L.span }));
  }
  const n = offsetsOf(out).length;
  if (n > L.places) throw new Error(t('mfg.pattern.err.many', { n: L.places }));
  if (Array.isArray(j.off)) out.off = [...new Set(j.off.filter((i) => Number.isInteger(i) && i >= 0 && i < n))].sort((a, b) => a - b);
  if (out.off.length >= n) out.off = out.off.filter((i) => i !== 0);   // at least one place is cut
  return out;
}

/** Every place's offset, the first (0, 0) always first; a typed place given twice counts once. */
function offsetsOf(p) {
  if (p.kind === 'grid') {
    const out = [];
    for (let j = 0; j < p.ny; j++) for (let i = 0; i < p.nx; i++) out.push([i * p.dx + 0, j * p.dy + 0]);
    return out;
  }
  const out = [[0, 0]], seen = new Set(['0,0']);
  for (const [x, y] of p.list) {
    const key = (x + 0) + ',' + (y + 0);
    if (!seen.has(key)) { seen.add(key); out.push([x + 0, y + 0]); }
  }
  return out;
}

/** → [{n (1-based), x, y, on}] */
export function placesOf(pattern) {
  const off = new Set(pattern.off || []);
  return offsetsOf(pattern).map(([x, y], i) => ({ n: i + 1, x, y, on: !off.has(i) }));
}

/** The typed places box: one "x, y" per line (commas, semicolons or spaces between) → {list} or {line (1-based, the first not read)}. */
export function parsePlaces(text) {
  const list = [];
  const lines = String(text).split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    const w = lines[i].trim().split(/[\s,;]+/).filter(Boolean);
    const v = w.map(Number);
    if (w.length !== 2 || !v.every((x) => Number.isFinite(x) && Math.abs(x) <= PATTERN_LIMITS.span)) return { line: i + 1 };
    list.push(v);
  }
  return { list };
}

const at = (p, x, y) => (p.length > 2 ? [p[0] + x, p[1] + y, p[2]] : [p[0] + x, p[1] + y]);
/** One move moved by (x, y) in the work plane: its end, an arc's centre, a drill cycle's points. */
export function shiftMove(m, x, y) {
  const out = { ...m };
  if (m.p) out.p = at(m.p, x, y);
  if (m.c) out.c = at(m.c, x, y);
  if (m.holes) out.holes = m.holes.map((h) => ({ ...h, at: at(h.at, x, y) }));
  return out;
}

/**
 * The program's sections copied to every place that is on. A section with moves is copied; a probing step is run once, on the
 * part where it stands; a manual G-code step is written once (order 'op') or once per place (order 'place'). Failed and
 * switched-off sections stay single. A copied section carries `place` {n, of, x, y}; all but the first of an operation carry
 * `copy` and no warnings or info.
 */
export function placeSections(paths, places, order) {
  const on = places.filter((p) => p.on), of = places.length;
  const copies = (ph) => ph.op.type !== 'probe' && ph.moves && ph.moves.length;
  const seen = new Set();
  const copy = (ph, pl) => {
    const first = !seen.has(ph.op.id);
    seen.add(ph.op.id);
    const moves = pl.x || pl.y ? ph.moves.map((m) => shiftMove(m, pl.x, pl.y)) : ph.moves;
    const breaks = ph.breaks && (pl.x || pl.y) ? ph.breaks.map((q) => ({ ...q, a: [q.a[0] + pl.x, q.a[1] + pl.y, q.a[2]], b: [q.b[0] + pl.x, q.b[1] + pl.y, q.b[2]] })) : ph.breaks;   // MW.1783
    return { ...ph, moves, ...(breaks ? { breaks } : {}), place: { n: pl.n, of, x: pl.x, y: pl.y }, ...(first ? {} : { copy: true, warnings: [], info: {}, fixes: undefined }) };
  };
  const out = [];
  if (order === 'place') {
    on.forEach((pl, k) => {
      for (const ph of paths) {
        if (copies(ph)) out.push(copy(ph, pl));
        else if (ph.kind === 'manual') out.push({ ...ph, place: { n: pl.n, of, x: pl.x, y: pl.y }, ...(k ? { copy: true } : {}) });
        else if (!k) out.push(ph);
      }
    });
  } else for (const ph of paths) {
    if (copies(ph)) for (const pl of on) out.push(copy(ph, pl));
    else out.push(ph);
  }
  return out;
}

/** The boxes the part takes at the places that are on: which places lie outside the stock, and whether two parts overlap. */
export function placeProblems(box, stock, places) {
  const on = places.filter((p) => p.on), e = 1e-6;
  const outside = on.filter((p) => box.min[0] + p.x < stock.min[0] - e || box.max[0] + p.x > stock.max[0] + e || box.min[1] + p.y < stock.min[1] - e || box.max[1] + p.y > stock.max[1] + e).map((p) => p.n);
  const w = box.max[0] - box.min[0], h = box.max[1] - box.min[1];
  let overlap = false;
  for (let i = 0; i < on.length && !overlap; i++) for (let j = i + 1; j < on.length; j++) if (Math.abs(on[i].x - on[j].x) < w - e && Math.abs(on[i].y - on[j].y) < h - e) { overlap = true; break; }
  return { outside, overlap };
}

/**
 * The model the stock simulation of every place uses: the grown stock, and the part's height taken at every place that is on.
 * `model` is cam.js machineModel's, with `plate` and `places`.
 */
export function placedModel(model) {
  const on = model.places.filter((p) => p.on), box = model.box;
  const xs = on.map((p) => p.x), ys = on.map((p) => p.y);
  const big = {
    min: [box.min[0] + Math.min(...xs), box.min[1] + Math.min(...ys), box.min[2]],
    max: [box.max[0] + Math.max(...xs), box.max[1] + Math.max(...ys), box.max[2]],
  };
  const heightAt = (x, y) => {
    let m = -Infinity;
    for (const p of on) {
      const u = x - p.x, v = y - p.y;
      if (u < box.min[0] - 1e-6 || u > box.max[0] + 1e-6 || v < box.min[1] - 1e-6 || v > box.max[1] + 1e-6) continue;
      const z = model.heightAt(u, v);
      if (z > m) m = z;
    }
    return m;
  };
  return { ...model, stock: model.plate, box: big, heightAt };
}

/** The simulation's grid cell for the grown stock: one part's cell where that stays within the cell budget, coarser where not. */
export function placedCell(stock, one) {
  const w = stock.max[0] - stock.min[0], h = stock.max[1] - stock.min[1];
  return Math.max(one, Math.sqrt((w * h) / PATTERN_LIMITS.cells));
}
