/* SPDX-License-Identifier: Apache-2.0 */
/**
 * print-fit.js — 0.13 MW.68: a small test piece of only the fit-critical places, printed before a long print (no DOM; Node-tested).
 * PartCraft-only: it calls the shared print3d.js / strokefont.js and writes nothing into them.
 *
 *   fitPlaces(part, build, { pickedFace })  → [{ id, kind, label, size, count, box, featureId, featureIds, full }] from the FEATURE list (holes and round cut
 *       extrudes by diameter, one place per size with the count; tapped holes and Thread features; bosses and pins; slots and tabs; printed hardware
 *       (standoff, snap clip, hinge); a picked face). `build` = the regenerate() result (mesh with triFeature, holeAxes, frames).
 *   fitPiece(M, mesh, place, { margin = 3, maxHeight = 4 }) → { ok, mesh, volume } | { ok: false, why }   the part cut by a box round the place (Manifold intersect,
 *       the kernel the split uses), closed result required (printCheck). A through hole keeps maxHeight of its depth; a thread or hook keeps its full height.
 *   fitPlate(M, pieces, { bed, gap, numbers }) → { objects, mesh, left, volume, fits } pieces on the bed in printer axes (Z up), lowest face down, a raised number
 *       where a flat top has room; `volumeRatio(plate, part)`; `fitFiles(plate, { format, name })` → one 3MF (named objects) or one STL.
 *   The Fit note: part.studies.fit = { state: 'untested'|'fits'|'tight'|'loose', place?, at, tested: { featureId: hash }, pending?, stale? }
 *       fitStale(part) → [{ featureId, name }] tested features whose inputs changed; fitView(part) → { state, place, stale, tested, pending } as to show;
 *       fitDownloaded / fitAnswer / fitSync return the new note (the caller stores it).
 * Meshes are the part's own (Y up). The plate is written Z up like the other print exports: printer (x, y, z) = (x, −z, y).
 */
import { whenOff } from './build-when.js';   // 0.14 MW.227
import { printCheck, stlBinary, zipStored } from './print3d.js';
import { textStrokes } from './strokefont.js';
import { profile, pointXY } from './sketch.js';
import { registerStudyReader, studyKeys } from './part.js';
import * as V from './vec.js';
import { t } from './i18n.js';

export const FIT_DEFAULTS = Object.freeze({ margin: 3, maxHeight: 4, gap: 4, bed: [220, 220, 250], digit: 3, raise: 0.6, maxPlaces: 200 });
export const FIT_STATES = ['untested', 'fits', 'tight', 'loose'];

const r3 = (x) => Math.round(x * 1000) / 1000;
const fmt = (x) => String(+Number(x).toFixed(3));
const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

// ---------------------------------------------------------------- the note

/** A short fingerprint (FNV-1a) of the inputs of one feature: its own fields (not the name) and the sketch it uses. */
export function fitHash(part, featureId) {
  const f = (part.features || []).find((x) => x.id === featureId);
  if (!f) return null;
  const strip = (g) => { const { name, suppressed, ...rest } = g; return rest; };   // eslint-disable-line no-unused-vars
  let s = JSON.stringify(strip(f)) + (f.suppressed ? '!' : '');
  const skId = typeof f.sketch === 'string' ? f.sketch : null, sk = skId && part.features.find((x) => x.id === skId);
  if (sk) s += '|' + JSON.stringify(strip(sk));
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}
const nameOf = (part, id) => { const f = (part.features || []).find((x) => x.id === id); return f ? f.name || f.type : id; };

export function fitStale(part) {
  const n = part?.studies?.fit;
  if (!n || !n.tested) return [];
  return Object.entries(n.tested).filter(([id, h]) => fitHash(part, id) !== h).map(([id]) => ({ featureId: id, name: nameOf(part, id) }));
}
/** What the part shows: a tested feature that changed puts the state back to untested and names the feature. */
export function fitView(part) {
  const n = part?.studies?.fit;
  if (!n) return { state: 'untested', has: false, stale: [], tested: 0, pending: false, place: null };
  const stale = fitStale(part);
  return { state: stale.length ? 'untested' : n.state, has: true, stale, tested: Object.keys(n.tested || {}).length, pending: !!n.pending || stale.length > 0, place: n.place || null, at: n.at || null };
}
/** The reader for part.studies.fit (a file is untrusted: a clean copy or an Error). */
export function readFit(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error(t('pfit.file.bad'));
  if (!FIT_STATES.includes(raw.state)) throw new Error(t('pfit.file.bad'));
  const str = (v, n) => String(v ?? '').slice(0, n), out = { state: raw.state };
  if (raw.place) out.place = str(raw.place, 120);
  out.at = str(raw.at, 40);
  const tested = {};
  if (raw.tested && typeof raw.tested === 'object') for (const [k, v] of Object.entries(raw.tested).slice(0, 400)) if (/^[A-Za-z0-9_.-]{1,40}$/.test(k) && /^[0-9a-f]{8}$/.test(v)) tested[k] = v;
  out.tested = tested;
  if (Array.isArray(raw.places)) out.places = raw.places.slice(0, 200).map((x) => str(x, 120));
  if (raw.pending === true) out.pending = true;
  if (Array.isArray(raw.stale)) out.stale = raw.stale.slice(0, 200).map((x) => str(x, 120));
  return out;
}
if (!studyKeys().includes('fit')) registerStudyReader('fit', readFit);

const hashes = (part, ids) => Object.fromEntries(ids.map((id) => [id, fitHash(part, id)]).filter(([, h]) => h));
/** After a download: not tested yet, the places of the piece remembered. */
export function fitDownloaded(part, places, at) {
  const ids = [...new Set(places.flatMap((p) => p.featureIds || [p.featureId]).filter(Boolean))];
  return { state: 'untested', at, tested: hashes(part, ids), places: places.map((p) => p.label), pending: true };
}
/** The answer: fits / tight / loose (with the place) or 'not-tried' (nothing changes, still waiting). */
export function fitAnswer(part, answer, { place = null, at } = {}) {
  const old = part?.studies?.fit;
  if (!old) return null;
  if (answer === 'not-tried') return { ...old };
  if (!['fits', 'tight', 'loose'].includes(answer)) return null;
  const { stale, place: oldPlace, ...rest } = old;   // eslint-disable-line no-unused-vars
  return { ...rest, state: answer, ...(place ? { place } : {}), at: at || old.at, tested: hashes(part, Object.keys(old.tested || {})), pending: false };
}
/** The note as stored when a feature it tested has changed (so the file says so too); the same note when nothing changed. */
export function fitSync(part) {
  const n = part?.studies?.fit, v = fitView(part);
  if (!n || !v.stale.length) return n || null;
  return { ...n, state: 'untested', pending: false, stale: v.stale.map((s) => s.name) };
}

// ---------------------------------------------------------------- the places

const sizeOfBox = (b) => b.h.map((v) => r3(2 * v));
/** A box round a point: centre, three unit axes (the third is the way out), half sizes. */
const orient = (c, ax, h, dir = false) => ({ c, ax, h, dir });
function axesFor(out) {
  const w = unit(out), a = Math.abs(w[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const u = unit(V.cross(a, w)), v = V.cross(w, u);
  return [u, v, w];
}
const aligned = (lo, hi, margin) => orient([0, 1, 2].map((k) => (lo[k] + hi[k]) / 2), [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [0, 1, 2].map((k) => (hi[k] - lo[k]) / 2 + margin));
/** Bounding box of the triangles one feature made. */
function featureBox(mesh, id) {
  if (!mesh?.featIds || !mesh.triFeature) return null;
  const k = mesh.featIds.indexOf(id);
  if (k < 0) return null;
  const P = mesh.positions, I = mesh.indices, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  let n = 0;
  for (let tr = 0; tr < mesh.triFeature.length; tr++) {
    if (mesh.triFeature[tr] !== k) continue;
    n++;
    for (let j = 0; j < 3; j++) for (let a = 0; a < 3; a++) { const x = P[I[tr * 3 + j] * 3 + a]; if (x < lo[a]) lo[a] = x; if (x > hi[a]) hi[a] = x; }
  }
  return n ? { lo, hi } : null;
}
function meshBox(mesh) {
  const P = mesh.positions, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let a = 0; a < 3; a++) { if (P[i + a] < lo[a]) lo[a] = P[i + a]; if (P[i + a] > hi[a]) hi[a] = P[i + a]; }
  return { lo, hi };
}
/** How far the part reaches from a point against the way out (the depth of a through hole). */
function reach(mesh, o, out) {
  const P = mesh.positions;
  let m = 0;
  for (let i = 0; i < P.length; i += 3) { const d = (P[i] - o[0]) * out[0] + (P[i + 1] - o[1]) * out[1] + (P[i + 2] - o[2]) * out[2]; if (d < m) m = d; }
  return -m;
}
const sketchOfFeature = (part, f) => { const s = typeof f.sketch === 'string' ? part.features.find((x) => x.id === f.sketch) : null; return s && s.sketch ? s : null; };

/** Round and other loops of an extrude's sketch: { circles: [{ c, r }], loops, round } (sketch coordinates). */
function profileOf(sk) {
  const live = sk.entities.filter((e) => !e.construction && e.type !== 'point');
  const circles = live.filter((e) => e.type === 'circle').map((e) => ({ c: pointXY(sk, e.c), r: e.r }));
  const pr = profile(sk, 32);
  return { circles, round: live.length > 0 && circles.length === live.length, loops: pr.error ? [] : pr.loops };
}
const loopSize = (loop) => { const xs = loop.map((p) => p[0]), ys = loop.map((p) => p[1]); return [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)]; };

export function fitPlaces(part, build, { margin = FIT_DEFAULTS.margin, maxHeight = FIT_DEFAULTS.maxHeight, pickedFace = null, joints = null, each = false } = {}) {   // each (MW.1640): one place for every hole or feature, not one per size
  const out = [], groups = new Map();
  const mesh = build?.mesh;
  if (!part || !mesh || !mesh.indices?.length) return out;
  const whole = meshBox(mesh), wsize = [0, 1, 2].map((k) => whole.hi[k] - whole.lo[k]);
  const group = (kind, key, label, d, featureId, make) => {
    if (each) key += '@' + out.length;
    let g = groups.get(key);
    if (!g) { g = { id: key, kind, label, d, count: 0, featureIds: [], make, full: kind === 'thread' }; groups.set(key, g); out.push(g); }
    g.count++;
    if (!g.featureIds.includes(featureId)) g.featureIds.push(featureId);
    g.featureId = g.featureIds[0];
  };
  const holeBox = (o, outv, rad, depthFull) => {
    const [u, v, w] = axesFor(outv), top = 0.5, below = depthFull == null ? maxHeight : depthFull;
    const hz = (top + below) / 2;
    return orient([0, 1, 2].map((k) => o[k] + w[k] * (top - below) / 2), [u, v, w], [rad + margin, rad + margin, hz], true);
  };
  let solids = 0;
  const idle = whenOff(part);   // 0.14 MW.227
  for (const f of part.features) {
    if (f.suppressed || idle.has(f.id)) continue;
    if (f.type === 'hole') {
      const pts = build.holeAxes?.get(f.id);
      if (!pts || !pts.length) continue;
      const tapped = f.kind === 'tapped';
      const label = tapped ? t('pfit.place.thread', { size: f.size || 'M' + fmt(f.d) }) : t('pfit.place.hole', { d: fmt(f.d) });
      const rad = Math.max(f.d, f.kind === 'cbore' ? f.cboreD || 0 : 0, f.kind === 'csink' ? f.csinkD || 0 : 0, f.kind === 'nut' ? 2 * (f.nutAF || 0) / Math.sqrt(3) : 0) / 2;
      for (const p of pts) {
        const key = (tapped ? 'thread:' + (f.size || f.d) : 'hole:' + fmt(f.d)) + (f.kind === 'cbore' ? ':cb' + fmt(f.cboreD) : '');
        group(tapped ? 'thread' : 'hole', key, label, f.d, f.id, () => holeBox(p.o, p.d, rad, tapped ? Math.min(reach(mesh, p.o, p.d), (f.threadDepth || (f.through ? Infinity : f.depth) || Infinity) + 1) : null));
      }
    } else if (f.type === 'extrude' && (f.op === 'cut' || f.op === 'add')) {
      const skf = sketchOfFeature(part, f), frame = skf && build.frames?.get(skf.id);
      if (!skf || !frame) continue;
      const pr = profileOf(skf.sketch);
      const fb = featureBox(mesh, f.id);
      if (f.op === 'add') {
        const first = solids === 0;
        solids++;
        if (first || !fb) continue;
        const size = [0, 1, 2].map((k) => fb.hi[k] - fb.lo[k]);
        if (Math.max(...size) > 0.8 * Math.max(...wsize) && size.filter((s) => s > 0.5 * Math.max(...wsize)).length >= 2) continue;   // the body of the part
        if (pr.round && pr.circles.length) {
          for (const c of pr.circles) {
            const d = 2 * c.r;
            group('boss', 'boss:' + fmt(d), t(d <= 6 ? 'pfit.place.pin' : 'pfit.place.boss', { d: fmt(d) }), d, f.id, () => aligned(fb.lo, fb.hi, margin));
          }
        } else if (pr.loops.length === 1) {
          const [a, b] = loopSize(pr.loops[0]).sort((x, y) => y - x);
          if (b <= 12) group('tab', 'tab:' + fmt(a) + 'x' + fmt(b), t('pfit.place.tab', { a: fmt(a), b: fmt(b) }), b, f.id, () => aligned(fb.lo, fb.hi, margin));
        }
      } else {
        const sign = -(f.reverse ? -1 : 1);   // the cut runs along n·sign; the way out is against it
        if (pr.round && pr.circles.length) {
          for (const c of pr.circles) {
            const o = V.toWorld(frame, c.c[0], c.c[1]), outv = V.mul(frame.n, -sign);
            group('hole', 'hole:' + fmt(2 * c.r), t('pfit.place.hole', { d: fmt(2 * c.r) }), 2 * c.r, f.id, () => holeBox(o, outv, c.r, null));
          }
        } else if (pr.loops.length === 1) {
          const [a, b] = loopSize(pr.loops[0]).sort((x, y) => y - x);
          if (b <= 12 && a >= 2 * b) {
            const cxy = pr.loops[0].reduce((s, p) => [s[0] + p[0] / pr.loops[0].length, s[1] + p[1] / pr.loops[0].length], [0, 0]);
            const o = V.toWorld(frame, cxy[0], cxy[1]), outv = V.mul(frame.n, -sign), [u, v, w] = axesFor(outv);
            const rad = a / 2;
            group('slot', 'slot:' + fmt(a) + 'x' + fmt(b), t('pfit.place.slot', { a: fmt(a), b: fmt(b) }), b, f.id, () => orient([0, 1, 2].map((k) => o[k] + w[k] * (0.5 - maxHeight) / 2), [u, v, w], [rad + margin, rad + margin, (0.5 + maxHeight) / 2], true));
          }
        }
      }
    } else if (f.type === 'thread') {
      const fb = featureBox(mesh, f.id);
      if (fb) group('thread', 'thread:' + f.id, t('pfit.place.thread', { size: f.size && f.size !== 'auto' ? f.size : f.name || t('pfit.place.thread_plain') }), 0, f.id, () => aligned(fb.lo, fb.hi, margin));
    } else if (f.type === 'hardware') {
      const fb = featureBox(mesh, f.id);
      if (fb) group('hardware', 'hardware:' + f.id, t('pfit.place.hardware.' + (f.kind || 'standoff')), 0, f.id, () => aligned(fb.lo, fb.hi, margin));
    }
  }
  const res = out.map((g) => {
    const box = g.make();
    return { id: g.id, kind: g.kind, label: g.count > 1 ? t('pfit.place.count', { label: g.label, n: g.count }) : g.label, size: sizeOfBox(box), count: g.count, box, featureId: g.featureId, featureIds: g.featureIds, full: g.full || g.kind === 'hardware' };
  });
  if (pickedFace && pickedFace.point && pickedFace.normal) {
    const [u, v, w] = axesFor(pickedFace.normal), half = Math.max(2, Math.min(pickedFace.half || 8, 15)), below = maxHeight, top = 0.5;
    const box = orient([0, 1, 2].map((k) => pickedFace.point[k] + w[k] * (top - below) / 2), [u, v, w], [half + margin, half + margin, (top + below) / 2], true);
    res.push({ id: 'face:' + pickedFace.point.map(fmt).join(','), kind: 'face', label: t('pfit.place.face'), size: sizeOfBox(box), count: 1, box, featureId: null, featureIds: [], full: false });
  }
  if (joints && joints.length) res.push(...jointPlaces(joints, { margin }));
  return res.slice(0, FIT_DEFAULTS.maxPlaces);
}

/** 0.14 MW.68: the joints a Split leaves (print-split.js's result.joints, each with the world box lo/hi of where its pieces touch) as
 *  fit places: a block round each joint, so the mating faces and their connectors print together as a small pair. */
export function jointPlaces(joints, { margin = FIT_DEFAULTS.margin } = {}) {
  const out = [];
  for (const j of joints || []) {
    if (!j || !Array.isArray(j.lo) || !Array.isArray(j.hi) || !j.lo.every(Number.isFinite) || !j.hi.every(Number.isFinite)) continue;
    const box = aligned(j.lo, j.hi, margin);
    const conn = (j.connectors && j.connectors.length) ? ' ' + t('pfit.place.joint.with', { n: j.connectors.length }) : '';
    out.push({ id: 'joint:' + j.label, kind: 'joint', label: t('pfit.place.joint', { a: j.a, b: j.b }) + conn, size: sizeOfBox(box), count: 1, box, featureId: null, featureIds: [], full: false });
  }
  return out;
}

// ---------------------------------------------------------------- one piece

function manifoldOf(M, mesh) {
  const P = mesh.positions, I = mesh.indices, key = new Map(), verts = [], idx = [];
  const vid = (i) => {
    const k = [P[3 * i], P[3 * i + 1], P[3 * i + 2]].map((x) => Math.round(x * 1e5)).join(',');
    let n = key.get(k);
    if (n === undefined) { n = verts.length / 3; key.set(k, n); verts.push(P[3 * i], P[3 * i + 1], P[3 * i + 2]); }
    return n;
  };
  for (let k = 0; k < I.length; k += 3) { const a = vid(I[k]), b = vid(I[k + 1]), c = vid(I[k + 2]); if (a !== b && b !== c && a !== c) idx.push(a, b, c); }
  const m = new M.Mesh({ numProp: 3, vertProperties: new Float32Array(verts), triVerts: new Uint32Array(idx) });
  m.merge();
  const man = new M.Manifold(m);
  if (man.status() !== 'NoError' || man.isEmpty()) { man.delete?.(); throw Object.assign(new Error('open'), { code: 'open' }); }
  return man;
}
export const meshOut = (man) => {
  const g = man.getMesh(), np = g.numProp, nv = g.vertProperties.length / np, positions = new Float64Array(nv * 3);
  for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) positions[i * 3 + k] = g.vertProperties[i * np + k];
  return { positions, indices: new Uint32Array(g.triVerts) };
};
export function meshVolume(mesh) {
  const P = mesh.positions, I = mesh.indices;
  let v = 0;
  for (let k = 0; k < I.length; k += 3) {
    const a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3;
    v += (P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c])) / 6;
  }
  return v;
}

export function fitPiece(M, mesh, place, { margin = FIT_DEFAULTS.margin, maxHeight = FIT_DEFAULTS.maxHeight, whole = null } = {}) {
  void margin; void maxHeight;   // the box was sized with these in fitPlaces
  let part = null, box = null, cut = null;
  try {
    part = whole || manifoldOf(M, mesh);
    const { c, ax, h } = place.box;
    box = M.Manifold.cube([2 * h[0], 2 * h[1], 2 * h[2]], true).transform([...ax[0], 0, ...ax[1], 0, ...ax[2], 0, c[0], c[1], c[2], 1]);
    cut = part.intersect(box);
    if (cut.isEmpty() || cut.status() !== 'NoError') return { ok: false, why: 'empty' };
    const m = meshOut(cut), chk = printCheck(m);
    if (!chk.ok) return { ok: false, why: 'open' };
    return { ok: true, mesh: m, volume: meshVolume(m) };
  } catch (e) {
    return { ok: false, why: e && e.code ? e.code : 'error' };
  } finally { if (!whole) part?.delete?.(); box?.delete?.(); cut?.delete?.(); }
}
/** All pieces of a list of places: { pieces: [{ place, mesh, volume }], left: [{ place, why }] }. */
export function fitPieces(M, mesh, places, opts = {}) {
  const pieces = [], left = [];
  let whole = null;
  try {
    whole = manifoldOf(M, mesh);
    for (const place of places) {
      const r = fitPiece(M, mesh, place, { ...opts, whole });
      if (r.ok) pieces.push({ place, mesh: r.mesh, volume: r.volume }); else left.push({ place, why: r.why });
    }
  } catch (e) { for (const place of places) left.push({ place, why: e && e.code ? e.code : 'error' }); } finally { whole?.delete?.(); }
  return { pieces, left };
}

// ---------------------------------------------------------------- the plate

/** A piece to printer axes (Z up) with its way out turned to +Z, lowest face on z = 0, and the corner at the origin. */
function toBed(piece) {
  const P = piece.mesh.positions, n = P.length / 3, Q = new Float64Array(P.length);
  for (let i = 0; i < n; i++) { Q[i * 3] = P[i * 3]; Q[i * 3 + 1] = -P[i * 3 + 2]; Q[i * 3 + 2] = P[i * 3 + 1]; }
  const w0 = piece.place.box.ax[2], w = [w0[0], -w0[2], w0[1]];
  if (piece.place.box.dir) {
    // turn w onto +z (Rodrigues; half a turn about x when it points down)
    const c = w[2];
    let R;
    if (c > 1 - 1e-9) R = [1, 0, 0, 0, 1, 0, 0, 0, 1];
    else if (c < -1 + 1e-9) R = [1, 0, 0, 0, -1, 0, 0, 0, -1];
    else {
      const ax = unit([w[1], -w[0], 0]), s = Math.hypot(w[0], w[1]), k = 1 - c;
      const [x, y, z] = ax;
      R = [c + x * x * k, x * y * k - z * s, x * z * k + y * s, y * x * k + z * s, c + y * y * k, y * z * k - x * s, z * x * k - y * s, z * y * k + x * s, c + z * z * k];
    }
    for (let i = 0; i < n; i++) {
      const x = Q[i * 3], y = Q[i * 3 + 1], z = Q[i * 3 + 2];
      Q[i * 3] = R[0] * x + R[1] * y + R[2] * z; Q[i * 3 + 1] = R[3] * x + R[4] * y + R[5] * z; Q[i * 3 + 2] = R[6] * x + R[7] * y + R[8] * z;
    }
  }
  if (!piece.place.box.dir) {   // a place without a way out: its shortest side goes up, so it stands on its widest face
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { if (Q[i * 3 + k] < mn[k]) mn[k] = Q[i * 3 + k]; if (Q[i * 3 + k] > mx[k]) mx[k] = Q[i * 3 + k]; }
    const ext = [0, 1, 2].map((k) => mx[k] - mn[k]), k = ext[2] <= ext[0] + 1e-9 && ext[2] <= ext[1] + 1e-9 ? 2 : ext[0] <= ext[1] ? 0 : 1;
    if (k !== 2) for (let i = 0; i < n; i++) {
      const x = Q[i * 3], y = Q[i * 3 + 1], z = Q[i * 3 + 2];
      if (k === 0) { Q[i * 3] = -z; Q[i * 3 + 2] = x; } else { Q[i * 3 + 1] = -z; Q[i * 3 + 2] = y; }
    }
  }
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const v = (Q[i * 3 + k] = Math.round(Q[i * 3 + k] * 1e7) / 1e7); if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) Q[i * 3 + k] -= lo[k];
  return { positions: Q, indices: piece.mesh.indices, size: [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]] };
}
export function textSolid(M, text, h, z0, z1) {
  const sw = Math.max(0.5, h * 0.17), { lines, width } = textStrokes(text, { h });
  const polys = [];
  for (const l of lines) for (let i = 0; i + 1 < l.length; i++) {
    const p = l[i], q = l[i + 1];
    let dx = q[0] - p[0], dy = q[1] - p[1];
    const len = Math.hypot(dx, dy);
    if (len < 1e-9) { dx = 1; dy = 0; } else { dx /= len; dy /= len; }
    const r = sw / 2, nx = -dy * r, ny = dx * r, ex = dx * r, ey = dy * r;
    polys.push([[p[0] - ex - nx, p[1] - ey - ny], [q[0] + ex - nx, q[1] + ey - ny], [q[0] + ex + nx, q[1] + ey + ny], [p[0] - ex + nx, p[1] - ey + ny]]);
  }
  if (!polys.length) return null;
  const cs = M.CrossSection.ofPolygons(polys, 'NonZero'), clean = cs.simplify(0.01);
  const m = M.Manifold.extrude(clean, z1 - z0).translate([0, 0, z0]);
  cs.delete?.(); clean.delete?.();
  return { m, w: width + sw, h: h + sw, sw };
}
/** Raise `text` on the flat top of a piece where a free square of its size exists: returns the new mesh or null. */
function numbered(M, bedPiece, text, { digit, raise }) {
  let man = null, sl = null, txt = null, res = null;
  try {
    man = manifoldOf(M, bedPiece);
    const top = bedPiece.size[2];
    txt = textSolid(M, text, digit, top - 0.2, top + raise);
    if (!txt) return null;
    sl = man.slice(top - 0.05);
    const bb = sl.bounds(), step = 0.5, pad = 0.4;
    for (let y = bb.min[1] + pad; y + txt.h <= bb.max[1] - pad + 1e-9; y += step) for (let x = bb.min[0] + pad; x + txt.w <= bb.max[0] - pad + 1e-9; x += step) {
      const rect = M.CrossSection.square([txt.w + 2 * pad, txt.h + 2 * pad]).translate([x - pad, y - pad]), diff = rect.subtract(sl), free = diff.isEmpty();
      rect.delete?.(); diff.delete?.();
      if (!free) continue;
      const placed = txt.m.translate([x + txt.sw / 2, y + txt.sw / 2, 0]);
      res = man.add(placed);
      placed.delete?.();
      if (res.status() !== 'NoError') { res.delete?.(); res = null; return null; }
      const out = meshOut(res), chk = printCheck(out);
      return chk.ok ? { mesh: out } : null;
    }
    return null;
  } catch { return null; } finally { man?.delete?.(); sl?.delete?.(); txt?.m?.delete?.(); res?.delete?.(); }
}

export function fitPlate(M, pieces, { bed = FIT_DEFAULTS.bed, gap = FIT_DEFAULTS.gap, numbers = true, digit = FIT_DEFAULTS.digit, raise = FIT_DEFAULTS.raise } = {}) {
  const objects = [], left = [];
  let x = gap, y = gap, rowH = 0, vol = 0, no = 0;
  for (const p of pieces) {
    let b = toBed(p), numberOn = false;
    no++;
    if (numbers) {
      const nm = numbered(M, b, String(no), { digit, raise });
      if (nm) { b = { positions: nm.mesh.positions, indices: nm.mesh.indices, size: [b.size[0], b.size[1], b.size[2] + raise] }; numberOn = true; }
    }
    if (x + b.size[0] + gap > bed[0] && x > gap) { x = gap; y += rowH + gap; rowH = 0; }
    if (x + b.size[0] + gap > bed[0] || y + b.size[1] + gap > bed[1] || b.size[2] > bed[2]) { left.push({ place: p.place, why: 'bed' }); no--; continue; }
    const P = b.positions, Q = new Float64Array(P.length);
    for (let i = 0; i < P.length; i += 3) { Q[i] = P[i] + x; Q[i + 1] = P[i + 1] + y; Q[i + 2] = P[i + 2]; }
    const mesh = { positions: Q, indices: b.indices };
    const lo = [x, y], size = b.size;
    objects.push({ n: numberOn ? no : null, index: no, name: `${no} ${p.place.label}`, label: p.place.label, place: p.place, mesh, at: [r3(lo[0]), r3(lo[1])], size: size.map(r3), numbered: numberOn, volume: meshVolume(mesh) });
    vol += meshVolume(mesh);
    x += b.size[0] + gap; rowH = Math.max(rowH, b.size[1]);
  }
  const mesh = mergeMeshes(objects.map((o) => o.mesh));
  const hi = [0, 0, 0];
  for (const o of objects) for (let k = 0; k < 3; k++) hi[k] = Math.max(hi[k], (o.at[k] ?? 0) + o.size[k]);
  return { objects, left, mesh, volume: vol, fits: objects.length > 0 && hi[0] <= bed[0] && hi[1] <= bed[1] && hi[2] <= bed[2], extent: [hi[0], hi[1], objects.length ? Math.max(...objects.map((o) => o.size[2])) : 0] };
}
export function mergeMeshes(list) {
  let nv = 0, ni = 0;
  for (const m of list) { nv += m.positions.length; ni += m.indices.length; }
  const positions = new Float64Array(nv), indices = new Uint32Array(ni);
  let ov = 0, oi = 0;
  for (const m of list) { positions.set(m.positions, ov); for (let k = 0; k < m.indices.length; k++) indices[oi + k] = m.indices[k] + ov / 3; ov += m.positions.length; oi += m.indices.length; }
  return { positions, indices };
}
/** The test as a share of the part's volume (plate volume ÷ part volume). */
export const volumeRatio = (plate, partVolume) => (partVolume > 0 ? plate.volume / partVolume : 0);

const xmlEsc = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const num = (v) => String(+Number(v).toFixed(5));
/** One file: 3MF with a named object per piece, or one STL of the whole plate. `suffix` ends the file's name (the gap ladder: print-gap.js). */
export function fitFiles(plate, { format = 'stl', name = 'part', suffix = '-fit-test' } = {}) {
  const base = (String(name || 'part').replace(/[^\p{L}\p{N}._ -]+/gu, '_').trim() || 'part') + suffix;
  if (format !== '3mf') return { name: base + '.stl', data: stlBinary(plate.mesh) };
  const out = ['<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">\n <metadata name="Title">' + xmlEsc(base) + '</metadata>\n <metadata name="Application">PartCraft</metadata>\n <resources>\n'];
  plate.objects.forEach((o, i) => {
    const P = o.mesh.positions, I = o.mesh.indices;
    out.push(`  <object id="${i + 1}" type="model" name="${xmlEsc(o.name)}">\n   <mesh>\n    <vertices>\n`);
    for (let k = 0; k < P.length; k += 3) out.push(`     <vertex x="${num(P[k])}" y="${num(P[k + 1])}" z="${num(P[k + 2])}"/>\n`);
    out.push('    </vertices>\n    <triangles>\n');
    for (let k = 0; k < I.length; k += 3) out.push(`     <triangle v1="${I[k]}" v2="${I[k + 1]}" v3="${I[k + 2]}"/>\n`);
    out.push('    </triangles>\n   </mesh>\n  </object>\n');
  });
  out.push(' </resources>\n <build>\n' + plate.objects.map((o, i) => `  <item objectid="${i + 1}"/>\n`).join('') + ' </build>\n</model>\n');
  const types = '<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>\n';
  const rels = '<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>\n';
  return { name: base + '.3mf', data: zipStored([{ name: '[Content_Types].xml', data: types }, { name: '_rels/.rels', data: rels }, { name: '3D/3dmodel.model', data: out.join('') }]) };
}
