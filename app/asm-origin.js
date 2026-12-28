/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-origin.js — MW.1274: a joint's origin on a corner, the middle of a straight edge or the center of a round edge of the
 * face that was picked. DOM-free.
 *
 *   End = { inst, plane: <the face, as any joint keeps it>, origin: { at: 'vertex' | 'edge' | 'torus', on: <topo-refs reference> } }
 *
 * `origin` is the same reference a connector keeps (connectors.js placeFromRef), so it follows the part by face names. The face
 * gives the joint's directions, as for any face joint; the origin only says where on it the joint sits. No connector is made on
 * the part. An origin whose corner or edge is gone is a lost end: the joint says so and nothing moves it.
 */
import * as C from './connectors.js';
import * as TR from './topo-refs.js';
import { refForName } from './brep.js';

export const ORIGIN_REACH = 10;   // px on screen: a click further from a corner, an edge middle or a rim is a click on the face
export const usesOrigins = (asm) => !!asm.joints?.some((j) => j.a.origin || j.b.origin);
/** MW.1756: a joint on the center of a ring face (its own, higher file version). */
export const usesRingOrigins = (asm) => !!asm.joints?.some((j) => j.a.origin?.at === 'torus' || j.b.origin?.at === 'torus');

const TAU = 2 * Math.PI;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const r9 = (v) => +v.toFixed(9);

// ---------------------------------------------------------------- MW.1756: a ring (torus) face
const RING_TURN = Math.PI + 1e-3;   // a ring face offers its center only when it goes more than half way round its axis

/** The axis direction with a steady sign, so a joint does not turn over after a rebuild (the first real part of it is positive). */
const steady = (d) => { const u = unit(d); return u.find((v) => Math.abs(v) > 1e-6) < 0 ? u.map((v) => -v) : u; };

/** { c, d, R } of a ring face record, or null. The mesh kernel and OpenCascade keep `surf` (OpenCascade's face has no `axis`);
 *  the Exact Solids add-on's rows keep `axis` and `R`. */
export function ringOfFace(rec) {
  if (rec?.type !== 'torus') return null;
  const c = rec.surf?.c || rec.axis?.o, d = rec.surf?.d || rec.axis?.d, R = rec.surf?.R ?? rec.R;
  return c && d && R > 0 ? { c: [...c], d: steady(d), R } : null;
}

/** How far (radians) face `faceIndex` goes round the ring's axis: the exact face's own range, else read from its triangles. */
export function ringTurn(build, faceIndex) {
  const f = build?.faces?.[faceIndex], ring = ringOfFace(f);
  if (!ring) return 0;
  const range = f.surf?.range;
  if (range) return Math.min(TAU, range[1] - range[0]);
  const mesh = build.mesh, of = mesh?.triFace || build.triFace;
  if (!of) return 0;
  const x = unit(cross(Math.abs(ring.d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], ring.d)), y = cross(ring.d, x), angles = [];
  for (let t = 0; t < of.length; t++) {
    if (of[t] !== faceIndex) continue;
    for (let k = 0; k < 3; k++) {
      const v = mesh.indices[t * 3 + k] * 3, w = sub([mesh.positions[v], mesh.positions[v + 1], mesh.positions[v + 2]], ring.c);
      angles.push(Math.atan2(dot(w, y), dot(w, x)));
    }
  }
  if (!angles.length) return 0;
  angles.sort((a, b) => a - b);
  let gap = angles[0] + TAU - angles[angles.length - 1];
  for (let i = 1; i < angles.length; i++) gap = Math.max(gap, angles[i] - angles[i - 1]);
  return TAU - gap;
}

/** The ring a torus origin means on this build → { c, d, R }, or null when the face is gone or is no ring now. */
export function ringAt(build, origin) {
  if (!build || origin?.at !== 'torus') return null;
  const rec = TR.find('face', TR.tables(build), origin.on);
  return ringOfFace(rec);
}

/** The ring-center candidate of the face with index `faceIndex`, or null (not a ring face, or half way round or less). */
export function ringCandidate(build, faceIndex) {
  const hit = TR.tables(build).faces.find((f) => f.index === faceIndex);
  const ring = ringOfFace(build?.faces?.[faceIndex]);
  if (!hit || !ring || !(ringTurn(build, faceIndex) > RING_TURN)) return null;
  return { kind: 'ring', p: ring.c, d: ring.d, origin: { at: 'torus', on: TR.refOf('face', hit) } };
}

/** The point (part coordinates) an end's origin means on this build, or null when what it was on is gone. */
export function originPoint(build, origin) {
  if (!build) return null;
  if (origin?.at === 'torus') return ringAt(build, origin)?.c || null;   // MW.1756
  const got = C.placeFromRef(TR.tables(build), origin);
  if (!got) return null;
  return got.place.kind === 'vertex' ? got.place.p : C.placement(got.place).o;
}

/** The edge or corner record an origin means on this build, or null. */
export const originRecord = (build, origin) => (build && origin ? TR.find(origin.at, TR.tables(build), origin.on) : null);

/** A round edge as points along it (only the arc it has): for measuring the pointer's distance on screen. */
export function rimPoints(edge, n = 64) {
  const { c, r } = edge.circ, z = unit(edge.circ.n);
  const x = unit(cross(Math.abs(z[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], z)), y = cross(z, x);
  const angle = (p) => Math.atan2(dot(sub(p, c), y), dot(sub(p, c), x));
  let from = 0, sweep = TAU;
  if (Math.hypot(...sub(edge.a, edge.b)) > 1e-6 * Math.max(1, r)) {   // an arc: from a to b, the way that passes `at`
    const a = angle(edge.a), turn = (p) => ((angle(p) - a) % TAU + TAU) % TAU;
    const toB = turn(edge.b);
    from = a; sweep = turn(edge.at) <= toB ? toB : toB - TAU;
  }
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = from + sweep * i / n;
    return [0, 1, 2].map((k) => c[k] + r * (Math.cos(t) * x[k] + Math.sin(t) * y[k]));
  });
}

/**
 * What a joint can sit on around the face with index `faceIndex` of a build: corners, straight-edge middles, round-edge centers.
 * On a round face (a hole's wall) the round edges where it meets a flat face, with that flat face.
 * → [{ kind: 'corner' | 'middle' | 'center', p, face (the flat face's record), origin, rim? }]
 */
export function originCandidates(build, faceIndex) {
  const tbl = TR.tables(build);
  const hit = tbl.faces.find((f) => f.index === faceIndex);
  if (!hit) return [];
  const flat = (f) => f && f.type === 'plane' && f.n;
  const flatAcross = (e) => e.faces.filter((n) => n !== hit.name).map((n) => TR.find('face', tbl, { name: n, at: e.at })).find(flat) || null;
  const out = [];
  const add = (kind, face, at, rec, extra) => {
    const got = C.placeFromRef(tbl, { at, on: TR.refOf(at, rec) });
    if (!got) return;
    out.push({ kind, face, p: got.place.kind === 'vertex' ? got.place.p : C.placement(got.place).o, origin: { at, on: got.on }, ...extra });
  };
  const edges = tbl.edges.filter((e) => e.faces.includes(hit.name));
  for (const e of edges) {
    const face = flat(hit) ? hit : flatAcross(e);
    if (!face) continue;
    if (e.circ) add('center', face, 'edge', e, { rim: rimPoints(e) });
    else if (flat(hit) && e.type === 'line') add('middle', face, 'edge', e);
  }
  if (flat(hit)) {
    const ids = new Set(edges.map((e) => e.index));
    for (const v of tbl.vertices) {
      // a corner of the outline: where two edges of this face meet (a full circle's own seam point is not one)
      const mine = v.edges.filter((i, k) => ids.has(i) && v.edges.indexOf(i) === k);
      if (mine.length >= 2) add('corner', hit, 'vertex', v);
    }
  }
  return out;
}

/** Distance from a point to a segment on screen. */
function segPx(x, y, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
  const k = l > 0 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l)) : 0;
  return Math.hypot(x - a[0] - k * dx, y - a[1] - k * dy);
}

/**
 * The candidate under the pointer, or null. `screen(p)` → [x, y] on screen (or null when behind the eye). A corner or an edge
 * middle is taken near the point itself; a round edge anywhere near its rim or its center. Nearest wins; a corner wins a tie.
 */
export function snapOrigin(candidates, screen, x, y, reach = ORIGIN_REACH) {
  let best = null, bd = Infinity;
  const rank = { corner: 0, middle: 1, center: 2 };
  for (const c of candidates) {
    const q = screen(c.p);
    let d = q ? Math.hypot(q[0] - x, q[1] - y) : Infinity;
    if (c.rim) {
      let prev = screen(c.rim[0]);
      for (let i = 1; i < c.rim.length; i++) {
        const next = screen(c.rim[i]);
        if (prev && next) d = Math.min(d, segPx(x, y, prev, next));
        prev = next;
      }
    }
    if (d <= reach && (d < bd - 0.5 || (d <= bd + 0.5 && best && rank[c.kind] < rank[best.kind]))) { best = c; bd = d; }
  }
  return best;
}

/** The joint end for a candidate on instance `instId`: the flat face by name (as a face joint keeps it) and the origin on it. */
export function originEnd(instId, c) {
  // MW.1756: a ring has no flat face of its own: the plane is only where the ring stood (as for a connector), the origin holds it
  if (c.kind === 'ring') return { inst: instId, plane: { kind: 'fixed', o: c.p.map(r9), n: c.d.map((v) => +v.toFixed(12)) }, origin: c.origin };
  const plane = c.face.name ? refForName(c.face.name) : { kind: 'fixed', o: c.p.map(r9), n: c.face.n.map((v) => +v.toFixed(12)) };
  return { inst: instId, plane, origin: c.origin };
}

/** A file's `origin` (untrusted) → the clean one, or null. */
export function readOrigin(raw) {
  if (!raw || (raw.at !== 'vertex' && raw.at !== 'edge' && raw.at !== 'torus')) return null;
  const on = TR.cleanRef(raw.at === 'torus' ? 'face' : raw.at, raw.on);
  return on ? { at: raw.at, on } : null;
}
