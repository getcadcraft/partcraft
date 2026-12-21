/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-slide.js — "Slide until it touches" (0.16 MW.1034; DOM-free): a part moved by hand along a typed direction stops where it
 * first meets another part. Nothing in the assembly is changed: the caller applies `share × move` as one Move.
 *
 *   slideTouch(asm, builds, M, { inst, move: [dx, dy, dz], budgetMs = 2000, world? })
 *     → { distance, share (0..1 of the typed move), stopped, a, b, resting: [[a, b]], overlapping: [[a, b]], blocked, timedOut, within, boxOnly, looks }
 *   slideSteps(...) is the same search as a generator (it yields { looks } after each look so a window can paint and hear Stop);
 *     gen.return() lets go of the solids.
 * Looked at: pairs with one part in the moving set (the part and everything held to it, as Move moves them) and one outside. Pairs
 * that already overlap at the start refuse the slide; pairs that only touch are `resting` and stop it only if it goes into them.
 * Pairs Clash lists as a thread never stop it. Hidden pairs follow the Clash filters. Errors are codes: err.code 'slide.*'.
 */
import { placeAll, interference, filterClashes, freeIds } from './assembly.js';
import { freeSet } from './asm-groups.js';
import { boxOf, bboxOf } from './asm-place.js';

export const TOUCH_TOL = 1e-3, MIN_STEPS = 24, MAX_STEPS = 400, HALVINGS = 14;
const pk = (a, b) => (a < b ? a + '|' + b : b + '|' + a);
const fail = (code) => { const e = new Error(code); e.code = code; return e; };
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const shift = (W, d) => { const m = [...W]; m[12] += d[0]; m[13] += d[1]; m[14] += d[2]; return m; };

export function* slideSteps(asm, builds, M, { inst, move, budgetMs = 2000, world = null } = {}) {
  const me = asm.instances.find((i) => i.id === inst);
  if (!me) throw fail('slide.no_part');
  if (!Array.isArray(move) || move.length !== 3 || !move.every(Number.isFinite)) throw fail('slide.none');
  const L = Math.hypot(...move);
  if (!(L > 1e-9)) throw fail('slide.none');
  if (me === asm.instances[0] || !freeIds(asm).has(inst)) throw fail('slide.fixed');
  const set = freeSet(asm, inst);
  if (asm.instances[0] && set.has(asm.instances[0].id)) throw fail('slide.fixed');
  const w0 = world || placeAll(asm, builds).world;
  const res = (o) => ({ distance: 0, share: 0, stopped: false, a: null, b: null, resting: [], overlapping: [], blocked: false, timedOut: false, within: 0, boxOnly: false, looks: 0, ...o });
  const unit = move.map((v) => v / L);
  // boxes: the swept box of the moving set against the box of each part outside
  const boxes = new Map();
  for (const i of asm.instances) {
    const b = builds.get(i.part), W = w0.get(i.id);
    if (b?.mesh && W) boxes.set(i.id, boxOf(bboxOf(b), W));
  }
  const pad = 0.01, mover = [...set].filter((id) => boxes.has(id));
  const sweep = { min: [0, 1, 2].map(() => Infinity), max: [0, 1, 2].map(() => -Infinity) };
  const whole = { min: sweep.min.slice(), max: sweep.max.slice() };
  for (const id of mover) {
    const b = boxes.get(id);
    for (let c = 0; c < 3; c++) {
      sweep.min[c] = Math.min(sweep.min[c], b.min[c], b.min[c] + move[c]); sweep.max[c] = Math.max(sweep.max[c], b.max[c], b.max[c] + move[c]);
      whole.min[c] = Math.min(whole.min[c], b.min[c]); whole.max[c] = Math.max(whole.max[c], b.max[c]);
    }
  }
  const near = [];
  for (const [id, b] of boxes) if (!set.has(id) && [0, 1, 2].every((c) => b.max[c] >= sweep.min[c] - pad - TOUCH_TOL && b.min[c] <= sweep.max[c] + pad + TOUCH_TOL)) near.push(id);
  if (!mover.length || !near.length) return res({ distance: L, share: 1, boxOnly: true });
  // steps: no longer than half the moving set's extent along the move
  const extent = [0, 1, 2].reduce((s, c) => s + Math.abs(unit[c]) * (whole.max[c] - whole.min[c]), 0);
  const n = Math.max(MIN_STEPS, Math.min(MAX_STEPS, Math.ceil(L / Math.max(extent / 2, 1e-6))));
  const keep = new Set([...mover, ...near]);
  const sub = { ...asm, instances: asm.instances.filter((i) => keep.has(i.id)) };
  const cache = new Map(), t0 = now();
  let looks = 0, resting = new Set();
  const look = (s) => {
    const d = move.map((v) => v * s), world = new Map(w0);
    for (const id of mover) world.set(id, shift(w0.get(id), d));
    looks++;
    return filterClashes(asm, interference(sub, builds, world, M, { touch: true, touchTol: TOUCH_TOL, cache })).shown
      .filter((c) => c.kind !== 'thread' && set.has(c.a) !== set.has(c.b));
  };
  const stops = (list) => list.filter((c) => !(c.kind === 'touch' && resting.has(pk(c.a, c.b))));
  const over = () => now() - t0 > budgetMs;
  try {
    const first = look(0);
    const overlapping = first.filter((c) => c.kind !== 'touch').map((c) => [c.a, c.b]);
    if (overlapping.length) return res({ overlapping, looks });
    resting = new Set(first.map((c) => pk(c.a, c.b)));
    const restList = first.map((c) => [c.a, c.b]);
    yield { looks };
    let lo = 0, hi = 1, hit = null, hiTouch = false;
    for (let k = 1; k <= n; k++) {
      if (over()) return res({ resting: restList, timedOut: true, looks });
      const h = stops(look(k / n));
      yield { looks };
      if (h.length) { hit = h[0]; hi = k / n; hiTouch = h.every((c) => c.kind === 'touch'); break; }
      lo = k / n;
    }
    if (!hit) return res({ distance: L, share: 1, resting: restList, looks });
    for (let k = 0; k < HALVINGS; k++) {
      if (over()) return res({ resting: restList, timedOut: true, looks });
      const mid = (lo + hi) / 2, h = stops(look(mid));
      yield { looks };
      if (h.length) { hi = mid; hit = h[0]; hiTouch = h.every((c) => c.kind === 'touch'); } else lo = mid;
    }
    // end on the touching side when that side only touches (within the Clash check's tolerance), so Clash lists the pair as touching; never inside
    let end = lo > 0 && hiTouch ? hi : lo;
    if (end * L <= 2 * TOUCH_TOL && resting.has(pk(hit.a, hit.b))) end = 0;   // resting on it already: the sliver before it would sink in is not a move
    return res({ distance: end * L, share: end, stopped: true, a: hit.a, b: hit.b, resting: restList, blocked: end === 0, within: (hi - lo) * L, looks });
  } finally { for (const m of cache.values()) { try { m.delete(); } catch { /* gone */ } } cache.clear(); }
}

/** The whole search at once (Node tests, and callers that need no painting between looks). */
export function slideTouch(asm, builds, M, opts) {
  const g = slideSteps(asm, builds, M, opts);
  for (;;) { const r = g.next(); if (r.done) return r.value; }
}

/** The moving set's ids (what Move moves with the part). */
export const movingSet = (asm, inst) => freeSet(asm, inst);
