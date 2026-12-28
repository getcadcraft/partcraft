/* SPDX-License-Identifier: Apache-2.0 */
/**
 * largest-fit.js — MW.1712: a fillet or chamfer too large for the part is refused, and this finds the largest size that
 * fits. Pure: the caller gives `build(partCopy, upTo)`, the engine the person has on; nothing here touches the live part.
 * Also the mark for chamfers saved before this rule (they build as they were saved until the size is edited).
 */
import * as V from './vec.js';
import { fitWords } from './largest-fit-words.js';
import { t } from './i18n.js';

/** Refusal codes a FeatureError may carry in info.code when a SIZE does not fit. */
export const SIZE_CODES = new Set(['round_no_fit', 'chamfer_no_fit', 'rim_no_fit', 'rim_shared', 'shell_no_fit', 'offset_no_fit', 'move_no_fit']);   // the last three: MW.1766
/** MW.1766: the features the search takes. */
export const SIZE_FEATURES = new Set(['fillet', 'chamfer', 'shell', 'offsetface', 'moveface']);

/** The sizes of a fillet or chamfer as one string: an older file's one keeps the old rule only while this is unchanged. */
export const chamferSizes = (f) => JSON.stringify([f.mode || '', f.d, f.d2 ?? null, f.d3 ?? null, f.angle ?? null, !!f.flip, f.r ?? null, f.r2 ?? null, !!f.swap]);
export const oldChamfer = (f) => typeof f.asSaved === 'string' && f.asSaved === chamferSizes(f);

/** MW.1712: a straight-edge chamfer must stay on the faces beside it, and two on opposite sides of one face share its width.
 *  `rows` as in checkRoundFits; `d` is the chamfer's first (driving) distance. Returns the refusal, or null when all fit. */
export function chamferRoom(rows, d, round = false) {
  const tol = 1e-9;
  let ratio = Infinity, why = null;
  const say = (v) => String(Math.round(v * 100) / 100);
  for (const r of rows) if (r.s > r.reach * (1 + tol)) { const q = r.reach / r.s; if (q < ratio) { ratio = q; why = { one: true, room: r.reach, size: r.of ?? r.s }; } }
  for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) {
    const p = rows[i], q = rows[j];
    if (p.face !== q.face || V.dot(p.u, q.u) > -0.99) continue;
    const gap = V.dot(V.sub(q.a, p.a), p.u);
    if (gap > 0 && p.s + q.s > gap * (1 + tol)) { const k = gap / (p.s + q.s); if (k < ratio) { ratio = k; why = { one: false, room: gap, size: Math.max(p.of ?? p.s, q.of ?? q.s) }; } }
  }
  if (!why) return null;
  const max = Math.floor(d * ratio * 100 + 1e-6) / 100;
  if (round) return { message: t(why.one ? 'kernel.mesh.round_too_big' : 'kernel.mesh.round_too_big_two', { size: say(why.size), room: say(why.room), max: say(max) }), info: { code: 'round_no_fit', max, ratio } };
  return { message: fitWords(why.one ? 'kernel.mesh.chamfer_too_big' : 'kernel.mesh.chamfer_too_big_two', { size: say(why.size), room: say(why.room), max: say(max) }), info: { code: 'chamfer_no_fit', max, ratio } };
}

/** The fields a size search scales together by one factor; the first one is the driving value. */
export function sizeKeys(f) {
  if (f.type === 'chamfer') {
    if (f.mode === 'corner') return f.three ? ['d', 'd2', 'd3'] : ['d'];
    return f.mode === 'two' ? ['d', 'd2'] : ['d'];
  }
  // MW.1766: a Shell's typed wall (faces with a wall of their own keep it), Offset face's distance, and Move face's distance along a direction
  if (f.type === 'shell') return ['t'];
  if (f.type === 'offsetface') return f.to ? [] : ['distance'];
  if (f.type === 'moveface') return f.turn || f.copy || typeof f.dir === 'object' && f.dir?.v ? [] : ['distance'];
  if (f.type !== 'fillet') return [];
  if (f.by === 'width') return ['w'];
  if (typeof f.r2 === 'number') return ['r', 'r2'];
  return f.d2 !== undefined ? ['r', 'd2'] : ['r'];
}

/** The step the search works in: 0.01 mm, or three significant figures for a size under 1 mm. */
export const sizeStep = (v) => (v >= 1 ? 0.01 : 10 ** (Math.floor(Math.log10(v)) - 2));
const clean = (v) => Number(v.toPrecision(12));

/** The values of every size field when the driving one is `n` steps: {r: 3.1} or {d: 4, d2: 8}. A negative size stays negative (MW.1766). */
export function sizesAt(f, n, q) {
  const keys = sizeKeys(f), first = f[keys[0]], v = clean((first < 0 ? -n : n) * q), out = { [keys[0]]: v };
  for (const k of keys.slice(1)) out[k] = Number((f[k] * (v / first)).toFixed(6));
  return out;
}

/** Did the feature build a true result: status ok and its round or bevel faces there for every picked edge (or corner)? */
export function builtTrue(part, f, r) {
  const res = r?.results?.get(f.id);
  if (!res || res.status !== 'ok') return false;
  if (f.type === 'offsetface' || f.type === 'moveface') return closedMesh(r.mesh);   // MW.1766
  if (f.type === 'shell') return closedMesh(r.mesh) && wallsMade(f, r);
  const names = (r.faces || []).flatMap((x) => [x.name, ...(x.aka || [])]).filter((n) => typeof n === 'string' && n.startsWith(f.id + '.'));
  const made = (k) => names.some((n) => new RegExp(`\\.(blend|bevel)[^:]*:${k}(?!\\d)`).test(n));
  const list = f.type === 'chamfer' && f.mode === 'corner' ? f.corners : f.edges;
  if (!list?.length) return names.some((n) => /\.(blend|bevel)/.test(n));
  const seen = new Set();
  return list.every((ref, k) => { const key = JSON.stringify(ref); if (seen.has(key)) return true; seen.add(key); return made(k); });
}

const fellBack = (r) => !!r?.krn?.fallback;

/** MW.1766: a closed body: every edge of the triangles (welded by place) is walked as often one way as the other. */
export function closedMesh(mesh) {
  const P = mesh?.positions, I = mesh?.indices;
  if (!I?.length) return false;
  const ids = new Map(), at = new Int32Array(P.length / 3);
  for (let i = 0; i < at.length; i++) {
    const k = Math.fround(P[i * 3]) + ',' + Math.fround(P[i * 3 + 1]) + ',' + Math.fround(P[i * 3 + 2]);
    let id = ids.get(k);
    if (id === undefined) ids.set(k, (id = ids.size));
    at[i] = id;
  }
  const net = new Map();
  for (let ti = 0; ti < I.length; ti += 3) for (let k = 0; k < 3; k++) {
    const u = at[I[ti + k]], v = at[I[ti + (k + 1) % 3]];
    if (u === v) continue;
    const key = u < v ? u * ids.size + v : v * ids.size + u;
    net.set(key, (net.get(key) || 0) + (u < v ? 1 : -1));
  }
  for (const n of net.values()) if (n !== 0) return false;
  return true;
}

/** MW.1766: two walls that face away from each other, one behind the other, are thicker together than the part is between them
 *  (an engine may still hand back a body for that, with the hollow crossed over). Flat walls that have an inner face only. */
function wallsCross(f, r) {
  const faces = r.faces || [], P = r.mesh?.positions, I = r.mesh?.indices, of = r.mesh?.triFace;
  if (!of) return false;
  const inner = new Set(faces.map((x) => x.name).filter((n) => typeof n === 'string' && n.endsWith('~' + f.id)));
  const walls = [];
  faces.forEach((x, i) => {
    if (x.type !== 'plane' || !x.n || !inner.has(x.name + '~' + f.id)) return;
    walls.push({ i, n: V.norm(x.n), o: x.o || x.at, t: f.walls?.find((w) => w.name === x.name)?.t ?? f.t, lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] });
  });
  const byFace = new Map(walls.map((w) => [w.i, w]));
  for (let ti = 0; ti < of.length; ti++) {
    const w = byFace.get(of[ti]);
    if (w) for (let k = 0; k < 3; k++) for (let a = 0; a < 3; a++) { const v = P[I[ti * 3 + k] * 3 + a]; w.lo[a] = Math.min(w.lo[a], v); w.hi[a] = Math.max(w.hi[a], v); }
  }
  for (let i = 0; i < walls.length; i++) for (let j = i + 1; j < walls.length; j++) {
    const p = walls[i], q = walls[j];
    if (!p.o || !q.o || V.dot(p.n, q.n) > -1 + 1e-6) continue;
    const gap = V.dot(V.sub(p.o, q.o), p.n);
    // one behind the other: their extents overlap across the two directions that lie in them
    const over = [0, 1, 2].every((a) => Math.abs(p.n[a]) > 0.5 || Math.min(p.hi[a], q.hi[a]) - Math.max(p.lo[a], q.lo[a]) > 1e-6);
    if (gap > 1e-6 && over && p.t + q.t >= gap - 1e-9) return true;
  }
  return false;
}

/** MW.1766: a Shell made inner walls, and every face picked with a wall of its own has one at that thickness. */
function wallsMade(f, r) {
  const faces = r.faces || [], named = (n) => faces.filter((x) => x.name === n || x.aka?.includes(n));
  if (!faces.some((x) => typeof x.name === 'string' && x.name.endsWith('~' + f.id))) return false;
  if (!f.outward && wallsCross(f, r)) return false;
  return (f.walls || []).every((w) => {
    const inner = named(w.name + '~' + f.id);
    if (!inner.length) return false;
    const outer = named(w.name)[0], at = (x) => x.o || x.at;
    if (!outer?.n || !at(outer) || !inner.some(at)) return true;
    return inner.some((x) => at(x) && Math.abs(Math.abs(V.dot(V.sub(at(x), at(outer)), outer.n)) - w.t) <= 0.01 + 1e-3 * w.t);
  });
}

/**
 * The largest size for which `featureId` builds a true result. `build(copy, upTo)` answers as the kernel's regenerate();
 * `current` is the rebuild on screen (a trial that needs the other engine when the screen's did not is not a fit).
 * Returns { values, value, trials, ms } — or { reason: 'none' | 'stopped' | 'gone', trials, ms }.
 */
export async function largestThatFits({ part, featureId, build, current = null, info = null, stopped = () => false, limit = 14 }) {
  const t0 = Date.now(), at = part.features.findIndex((x) => x.id === featureId), f0 = part.features[at];
  let trials = 0;
  const done = (o) => ({ ...o, trials, ms: Date.now() - t0 });
  const typed = f0 && sizeKeys(f0).length ? f0[sizeKeys(f0)[0]] : 0;
  // MW.1766: a face moved inward is a negative distance: its size is searched from zero toward it
  if (!(Math.abs(typed) > 0)) return done({ reason: 'gone' });
  const base = structuredClone(part);
  const first = Math.abs(typed), q = sizeStep(first);
  const attempt = async (n) => {
    trials++;
    const copy = structuredClone(base), f = copy.features[at];
    Object.assign(f, sizesAt(f0, n, q));
    delete f.asSaved;
    const r = await build(copy, at + 1);
    return builtTrue(copy, f, r) && (fellBack(current) || !fellBack(r));
  };
  const answer = (n) => { const values = sizesAt(f0, n, q); return done({ values, value: values[sizeKeys(f0)[0]] }); };
  const top = Math.ceil(first / q - 1e-9);
  let lo = 0, hi = top;
  // a refusal with a closed form gives the factor on every size: one build checks it
  const ratio = info?.ratio;
  if (ratio > 0 && ratio < 1) {
    const n = Math.floor((first * ratio) / q + 1e-6);
    if (n >= 1) {
      if (stopped()) return done({ reason: 'stopped' });
      if (await attempt(n)) return answer(n);
      // an engine may not build the size that ends exactly on the far edge: one step less is then the answer
      if (n > 1 && await attempt(n - 1)) return answer(n - 1);
      hi = Math.max(1, n - 1);
    }
  }
  while (hi - lo > 1 && trials < limit - 1) {
    if (stopped()) return done({ reason: 'stopped' });
    const mid = Math.floor((lo + hi) / 2);
    if (await attempt(mid)) lo = mid; else hi = mid;
  }
  if (lo < 1) return done({ reason: 'none' });
  // fit may not be monotonic: the value 1 percent below is tried too, and the lower one that verifies is the answer
  const under = Math.floor(lo * 0.99);
  if (under >= 1 && under < lo) {
    if (stopped()) return done({ reason: 'stopped' });
    if (await attempt(under)) return answer(under);
  }
  return answer(lo);
}
