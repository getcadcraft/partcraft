/* SPDX-License-Identifier: Apache-2.0 */
/**
 * geom-heal.js — 0.16 MW.1086: repair one body on request and say what was done. No DOM, no three.js.
 *
 *   healMesh({ positions, indices }, { loose, sliver, flip, close, join }) →
 *     { ok: true, positions, indices, closed, report: { looseRemoved, looseVolume, flipped, slivers, welded, holesFilled, holesLeft,
 *                                                         crossingBefore, crossingAfter, volumeBefore, volumeAfter, removedShare } }
 *   | { ok: false, why: 'empty' | 'open' | 'novolume' | 'half', ... }     the input is never touched (new arrays are made)
 *
 *   loose   a free piece whose volume is under this share of the body's volume goes (0.001 = 0.1 %; 0 keeps every piece). The
 *           biggest piece is never removed.
 *   sliver  the smallest feature (mm), the number Check geometry uses: a face with less than sliver² area is collapsed.
 *   flip    turn each closed piece that is inside out.
 *   join    (mm; null or absent = Automatic, the fixed figure of today) points closer than this are one point, before the pieces are
 *           found; the report says how many it joined (joined) and the distance (joinDist). Above joinLimit() (one hundredth of the
 *           body's largest size) it is refused: why 'join'.
 *   close   fill the openings that are left (meshimport.js repairMesh: holes up to its own size limits).
 *
 * Order: weld · split into pieces (shared edges) · drop the small free pieces · turn the inside-out pieces · collapse slivers
 * (shortest edge joined, only where the neighbours stay a surface and no face turns over) · per piece, weld / duplicates / openings
 * through repairMesh · check again.
 *
 * Cavity rule (nesting parity): a ray from the middle of one face of a piece meets the other pieces some number of times; odd = the
 * piece lies inside another one. A piece inside another one must have negative volume (a hollow: its faces point out of the body's
 * material, it is left alone); a piece outside must have positive volume. A piece wound the other way is turned: negative and
 * outside (inside out), or positive and inside (a solid inside a solid: meant as a hollow). A hollow is handed to repairMesh turned
 * and turned back (that function turns every negative piece out, which would fill the cavity).
 *
 * Crossing faces are counted before and after (geom-check.js); they are not repaired here: no new intersection routine, and the
 * report says how many still cross.
 *
 * Face tags: this module works on positions and indices. A caller that carries a tag per face (an imported body's exact surfaces)
 * keeps the tags of untouched faces by matching them to the output faces by corners (heal-mesh.js does this): collapsed and filled faces have none.
 */
import { checkBody, weldIndex } from './geom-check.js';
import { repairMesh } from './meshimport.js';

export const DEFAULTS = { loose: 0.001, sliver: 0.01, flip: true, close: true, join: null };   // join: null = Automatic (the fixed figure below)
export const JOIN_SHARE = 0.01;   // the largest joining distance typed: this share of the body's largest size

/** The longest side of the body's box (mm) and the largest joining distance allowed for it. */
export function joinLimit(P) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { const x = P[i + k]; if (x < lo[k]) lo[k] = x; if (x > hi[k]) hi[k] = x; }
  if (lo[0] === Infinity) return 0;
  return Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) * JOIN_SHARE;
}
export const HEAL_KINDS = ['loose', 'inverted', 'sliver', 'open'];   // the faults Heal can act on

const sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];

function rayHit(o, d, a, b, c) {
  const e1 = sub(b, a), e2 = sub(c, a), h = cross(d, e2), det = dot(e1, h);
  if (Math.abs(det) < 1e-18) return -1;
  const f = 1 / det, s = sub(o, a), u = f * dot(s, h);
  if (u < 0 || u > 1) return -1;
  const q = cross(s, e1), v = f * dot(d, q);
  if (v < 0 || u + v > 1) return -1;
  return f * dot(e2, q);
}

function sizeOf(P) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { const x = P[i + k]; if (x < lo[k]) lo[k] = x; if (x > hi[k]) hi[k] = x; }
  return Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1;
}

/** Triangles of a mesh grouped into pieces that share edges: { piece: Int32Array per triangle, n, volume: [signed], count: [tris] } */
function pieces(P, I) {
  const nt = I.length / 3, parent = new Int32Array(nt).map((_, i) => i);
  const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  const first = new Map(), nv = P.length / 3;
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    const u = I[t * 3 + k], v = I[t * 3 + (k + 1) % 3];
    if (u === v) continue;
    const key = u < v ? u * nv + v : v * nv + u, o = first.get(key);
    if (o === undefined) first.set(key, t); else { const a = find(o), b = find(t); if (a !== b) parent[a] = b; }
  }
  const ids = new Map(), piece = new Int32Array(nt), volume = [], count = [];
  for (let t = 0; t < nt; t++) {
    const r = find(t); let s = ids.get(r);
    if (s === undefined) { s = ids.size; ids.set(r, s); volume.push(0); count.push(0); }
    piece[t] = s; count[s]++;
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    volume[s] += (P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c])) / 6;
  }
  return { piece, n: ids.size, volume, count };
}

/** For each piece: does a ray from the middle of one of its faces meet the other pieces an odd number of times (it lies inside one)?
 *  Returns a Set of the piece numbers inside another piece. Pieces tested: all, up to 200 (or only the negative ones above that). */
function insideOthers(P, I, pc) {
  const set = new Set(), nt = I.length / 3, d = [0.000123, 0.000457, 1];
  const all = pc.n * nt <= 4e7;
  let tested = 0;
  for (let s = 0; s < pc.n && tested < 200; s++) {
    if (!all && !(pc.volume[s] < 0)) continue;
    let t0 = -1; for (let t = 0; t < nt; t++) if (pc.piece[t] === s) { const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2]; if (a !== b && b !== c && a !== c) { t0 = t; break; } }
    if (t0 < 0) continue;
    tested++;
    const pt = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], A = pt(I[t0 * 3]), B = pt(I[t0 * 3 + 1]), C = pt(I[t0 * 3 + 2]);
    const o = [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3, (A[2] + B[2] + C[2]) / 3];
    let hits = 0;
    for (let t = 0; t < nt; t++) {
      if (pc.piece[t] === s) continue;
      if (rayHit(o, d, pt(I[t * 3]), pt(I[t * 3 + 1]), pt(I[t * 3 + 2])) > 1e-9) hits++;
    }
    if (hits % 2 === 1) set.add(s);
  }
  return set;
}

const areaOf = (P, I, t) => {
  const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
  const n = cross([P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]]);
  return Math.hypot(n[0], n[1], n[2]) / 2;
};
const normalOf = (P, I, t, I2 = I) => {
  const a = I2[t * 3] * 3, b = I2[t * 3 + 1] * 3, c = I2[t * 3 + 2] * 3;
  return cross([P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]]);
};

/** Slivers and faces of no area: the shortest edge of each is joined. Returns the new index list (a copy) and how many faces went. */
function collapseSlivers(P, I0, minSize) {
  const I = Uint32Array.from(I0), nt = I.length / 3, lim = minSize * minSize;
  const live = new Uint8Array(nt).fill(1), at = new Map();
  const link = (v, t) => { let s = at.get(v); if (!s) at.set(v, s = new Set()); s.add(t); };
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) link(I[t * 3 + k], t);
  const small = (t) => I[t * 3] === I[t * 3 + 1] || I[t * 3 + 1] === I[t * 3 + 2] || I[t * 3] === I[t * 3 + 2] || areaOf(P, I, t) < lim;
  const order = [];
  for (let t = 0; t < nt; t++) if (small(t)) order.push([areaOf(P, I, t), t]);
  order.sort((x, y) => x[0] - y[0]);
  const before = order.length;
  const neighbours = (v) => { const s = new Set(); for (const t of at.get(v) || []) for (let k = 0; k < 3; k++) s.add(I[t * 3 + k]); s.delete(v); return s; };
  for (const [, t] of order) {
    if (!live[t] || !small(t)) continue;
    const c = [I[t * 3], I[t * 3 + 1], I[t * 3 + 2]];
    if (c[0] === c[1] || c[1] === c[2] || c[0] === c[2]) { live[t] = 0; for (const v of c) at.get(v)?.delete(t); continue; }
    const len = (x, y) => Math.hypot(P[x * 3] - P[y * 3], P[x * 3 + 1] - P[y * 3 + 1], P[x * 3 + 2] - P[y * 3 + 2]);
    const edges = [[c[0], c[1]], [c[1], c[2]], [c[2], c[0]]].sort((e, f) => len(...e) - len(...f));
    for (const [u, v] of edges) {   // keep u, join v to it; try the next edge when the neighbourhood does not allow it
      const both = [...(at.get(u) || [])].filter((x) => live[x] && at.get(v)?.has(x));
      const apex = new Set(); for (const x of both) for (let k = 0; k < 3; k++) { const w = I[x * 3 + k]; if (w !== u && w !== v) apex.add(w); }
      const nu = neighbours(u), nv = neighbours(v); nu.delete(v); nv.delete(u);
      let common = 0; for (const w of nu) if (nv.has(w)) common++;
      if (common !== apex.size || both.length > 2) continue;   // the neighbours would pinch: leave it
      const moved = [...(at.get(v) || [])].filter((x) => live[x] && !both.includes(x));
      let turns = false;
      for (const x of moved) {
        const n0 = normalOf(P, I, x), J = Uint32Array.of(...[0, 1, 2].map((k) => (I[x * 3 + k] === v ? u : I[x * 3 + k])));
        const n1 = normalOf(P, J, 0);
        if (dot(n0, n1) < 0) { turns = true; break; }
      }
      if (turns) continue;
      for (const x of both) { live[x] = 0; for (let k = 0; k < 3; k++) at.get(I[x * 3 + k])?.delete(x); }
      for (const x of moved) { for (let k = 0; k < 3; k++) if (I[x * 3 + k] === v) I[x * 3 + k] = u; link(u, x); }
      at.delete(v);
      break;
    }
  }
  const out = []; let gone = 0;
  for (let t = 0; t < nt; t++) { if (live[t]) out.push(I[t * 3], I[t * 3 + 1], I[t * 3 + 2]); else gone++; }
  let after = 0; const res = Uint32Array.from(out);
  for (let t = 0; t < res.length / 3; t++) if (res[t * 3] === res[t * 3 + 1] || res[t * 3 + 1] === res[t * 3 + 2] || res[t * 3] === res[t * 3 + 2] || areaOf(P, res, t) < lim) after++;
  return { I: res, gone, fixed: Math.max(0, before - after) };
}

function compact(P, I) {
  const map = new Int32Array(P.length / 3).fill(-1), pos = [], out = new Uint32Array(I.length);
  for (let i = 0; i < I.length; i++) { const v = I[i]; if (map[v] < 0) { map[v] = pos.length / 3; pos.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); } out[i] = map[v]; }
  return { P: Float64Array.from(pos), I: out };
}

const unsigned = (P, I) => { let v = 0; const pc = pieces(P, I); for (let s = 0; s < pc.n; s++) v += pc.volume[s]; return v; };

/** The faults of a checkBody result that Heal can act on, as { kind: count }. */
export function healable(rep) {
  const out = {};
  for (const f of rep.faults || []) if (HEAL_KINDS.includes(f.kind)) out[f.kind] = f.count;
  if (!rep.closed && !out.open) out.open = 1;
  return out;
}

export function healMesh(mesh, options = {}) {
  const o = { ...DEFAULTS, ...options };
  const P0 = mesh.positions, I0 = mesh.indices;
  if (!I0 || !I0.length) return { ok: false, why: 'empty' };
  const diag = sizeOf(P0), tol = Math.max(1e-9, diag * 1e-7);
  const before = checkBody({ positions: P0, indices: I0 }, { minSize: o.sliver });
  const crossingBefore = before.faults.find((f) => f.kind === 'selfcross')?.count || 0;
  // 1. weld, then split into pieces
  // join (0.16 MW.1141): a distance typed by the person; null / absent = Automatic = `tol` above, exactly as before
  const typed = o.join !== null && o.join !== undefined;
  if (typed) {
    if (!(Number.isFinite(o.join) && o.join > 0)) return { ok: false, why: 'join', limit: joinLimit(P0), join: o.join };
    const lim = joinLimit(P0);
    if (o.join > lim * (1 + 1e-9)) return { ok: false, why: 'join', limit: lim, join: o.join };
  }
  const wAuto = weldIndex(P0, I0, tol);
  let w = wAuto, joined = 0;
  if (typed && o.join > tol) {
    w = weldIndex(P0, I0, o.join);
    joined = Math.max(0, wAuto.P.length / 3 - w.P.length / 3);
    // a face that lost its area through the joining (two corners became one) goes; it is never left as a sliver
    const keepI = [];
    for (let t = 0; t < w.I.length; t += 3) { const a = w.I[t], b = w.I[t + 1], c = w.I[t + 2]; if (a !== b && b !== c && a !== c) keepI.push(a, b, c); }
    w = { P: w.P, I: Uint32Array.from(keepI) };
    if (!w.I.length) return { ok: false, why: 'novolume' };
  }
  let P = w.P, I = w.I;
  const welded = Math.max(0, P0.length / 3 - wAuto.P.length / 3);
  let pc = pieces(P, I);
  const inside = insideOthers(P, I, pc);   // pieces that lie inside another piece
  const wrong = (s) => (pc.volume[s] > 0 ? inside.has(s) : !inside.has(s));   // right way out but inside a piece (should be a hollow) | inside out and not a hollow
  const net = (() => { let v = 0; for (let s = 0; s < pc.n; s++) v += inside.has(s) ? -Math.abs(pc.volume[s]) : Math.abs(pc.volume[s]); return v; })();
  if (!(net > 1e-12 * diag * diag * diag)) return { ok: false, why: 'novolume' };
  let big = -1; for (let s = 0; s < pc.n; s++) if (!inside.has(s) && (big < 0 || Math.abs(pc.volume[s]) > Math.abs(pc.volume[big]))) big = s;
  // 2. small free pieces go (never the biggest, never a hollow)
  const drop = new Set(); let looseVolume = 0;
  if (o.loose > 0) for (let s = 0; s < pc.n; s++) if (s !== big && !inside.has(s) && Math.abs(pc.volume[s]) < o.loose * net) { drop.add(s); looseVolume += Math.abs(pc.volume[s]); }
  if (looseVolume > net * 0.5) return { ok: false, why: 'half', share: looseVolume / net };
  // 3. turn the pieces that are wound the wrong way for where they lie
  const turn = new Set();
  if (o.flip) for (let s = 0; s < pc.n; s++) if (!drop.has(s) && wrong(s)) turn.add(s);
  const keep = [];
  for (let t = 0; t < I.length / 3; t++) {
    const s = pc.piece[t];
    if (drop.has(s)) continue;
    if (turn.has(s)) keep.push(I[t * 3], I[t * 3 + 2], I[t * 3 + 1]); else keep.push(I[t * 3], I[t * 3 + 1], I[t * 3 + 2]);
  }
  I = Uint32Array.from(keep);
  // 4. slivers
  const sl = collapseSlivers(P, I, o.sliver);
  I = sl.I;
  { const c = compact(P, I); P = c.P; I = c.I; }
  // 5. per piece: weld, duplicates, openings (a cavity goes through turned, and comes back turned)
  pc = pieces(P, I);
  const outP = [], outI = [], tried = { holesFilled: 0, holesLeft: 0, welded };
  for (let s = 0; s < pc.n; s++) {
    const sel = []; for (let t = 0; t < I.length / 3; t++) if (pc.piece[t] === s) sel.push(t);
    const isCav = pc.volume[s] < 0;   // a hollow goes through repairMesh turned (it turns every negative piece out), and comes back turned
    let ii = []; for (const t of sel) ii.push(...(isCav ? [I[t * 3], I[t * 3 + 2], I[t * 3 + 1]] : [I[t * 3], I[t * 3 + 1], I[t * 3 + 2]]));
    const c = compact(P, Uint32Array.from(ii));
    let m = { positions: c.P, indices: c.I };
    if (o.close) {
      try { const r = repairMesh({ positions: c.P, indices: c.I }); m = { positions: r.positions, indices: r.indices }; tried.holesFilled += r.report.holesFilled || 0; tried.holesLeft += r.report.holesLeft || 0; tried.welded += r.report.welded || 0; }
      catch { /* an empty piece: it goes */ m = { positions: new Float64Array(0), indices: new Uint32Array(0) }; }
    }
    const base = outP.length / 3;
    for (let i = 0; i < m.positions.length; i++) outP.push(m.positions[i]);
    for (let i = 0; i < m.indices.length; i += 3) {
      if (isCav) outI.push(m.indices[i] + base, m.indices[i + 2] + base, m.indices[i + 1] + base);
      else outI.push(m.indices[i] + base, m.indices[i + 1] + base, m.indices[i + 2] + base);
    }
  }
  const positions = Float64Array.from(outP), indices = Uint32Array.from(outI);
  if (!indices.length) return { ok: false, why: 'novolume' };
  const after = checkBody({ positions, indices }, { minSize: o.sliver, welded: true });
  if (!after.closed || !(after.volume > 0)) return { ok: false, why: after.closed ? 'novolume' : 'open', openEdges: after.faults.find((f) => f.kind === 'open')?.count || 0 };
  const volumeBefore = before.volume != null ? before.volume : unsigned(w.P, w.I);
  const removed = Math.max(0, net - after.volume);
  if (removed > net * 0.5) return { ok: false, why: 'half', share: removed / net };
  const flipped = [...turn].length;
  const crossingAfter = after.faults.find((f) => f.kind === 'selfcross')?.count || 0;
  return {
    ok: true, positions, indices, closed: after.closed,
    report: {
      looseRemoved: drop.size, looseVolume, flipped, slivers: sl.fixed, welded: tried.welded, holesFilled: tried.holesFilled, holesLeft: tried.holesLeft,
      crossingBefore, crossingAfter, volumeBefore, volumeAfter: after.volume, removedShare: net > 0 ? looseVolume / net : 0,
      ...(typed ? { joined, joinDist: o.join } : {}),
    },
  };
}

/** The report as lines for the dialog / the history: [{ key, vars }] (the words are in lang/en.json, app.heal.line.*). */
export function healLines(r) {
  const out = [];
  if (r.looseRemoved) out.push({ key: 'app.heal.line.loose', vars: { n: r.looseRemoved, share: (r.removedShare * 100).toFixed(r.removedShare < 0.0001 ? 4 : 2) } });
  if (r.joinDist && r.joined) out.push({ key: 'app.heal.line.joined', vars: { n: r.joined, d: r.joinDist } });
  if (r.flipped) out.push({ key: 'app.heal.line.flipped', vars: { n: r.flipped } });
  if (r.slivers) out.push({ key: 'app.heal.line.slivers', vars: { n: r.slivers } });
  if (r.holesFilled) out.push({ key: 'app.heal.line.filled', vars: { n: r.holesFilled } });
  out.push({ key: 'app.heal.line.left', vars: { n: r.holesLeft || 0 } });
  if (r.crossingAfter) out.push({ key: 'app.heal.line.cross', vars: { n: r.crossingAfter } });
  return out;
}
