/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: message keys and identifiers only. */
/**
 * hole-inspect.js — Inspect holes (DOM-free): every hole of the built part made by a Hole or by a Thread on a bore, with its
 * size, depth, thread and the hand of that thread.
 *
 *   inspectHoles(part, regen) → [{ n, kind, dia, depth (null = through), cbore, csink, far, thread, threadDepth,
 *                                  hand: 'right'|'left'|'', notes: [code], center, o, d, lo, hi, reach, tris: [triangle],
 *                                  stages: [{ kind, d, depth, from, angle?, thread?, threadDepth?, hand?, through? }] mouth first
 *                                  (hole-stages.js), same: 'A'|'B'… (rows with alike stages), steps: the features' names }] or null
 *   Rows of separate Hole steps on one axis of one body that touch are one row.
 *   measureHand(mesh, tris, o, d, { pitch, starts, radius }) → 'right' | 'left' | null   read from the built thread form
 *   holeCsv(header, rows) → the file's text
 *
 * The holes are the hole table's groups (drawing.js holeGroups). A body mirror's copy has no face names on the mesh kernel, so it
 * is found by reflecting the holes that existed before the mirror and keeping each reflection whose wall is really in the mesh.
 */
import * as V from './vec.js';
import { holeGroups } from './drawing.js';
import { holeThread, holeForm } from './design-features.js';
import { nameFeatures } from './part.js';
import { threadDims, threadName } from './threads.js';
import { farApplies, sinkDepth } from './hole-far.js';
import { stepSpans, profile, letters } from './hole-stages.js';

export const KINDS = { simple: 'plain', cbore: 'cbore', csink: 'csink', tapped: 'tapped', nut: 'nut', insert: 'insert', selftap: 'selftap', rivetnut: 'rivetnut' };

const pointOf = (P, i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
/** A point's distance from the axis (o, d) and its place along it. */
function polar(p, o, d) {
  const v = V.sub(p, o), h = V.dot(v, d);
  return [V.len(V.sub(v, V.mul(d, h))), h];
}
/** The axis line written one way: d's first non-zero part positive, o the foot from the origin; flip = the places along it changed sign. */
function canonical(o, d) {
  let u = V.norm(d), flip = false;
  if (u[0] < -1e-9 || (Math.abs(u[0]) <= 1e-9 && (u[1] < -1e-9 || (Math.abs(u[1]) <= 1e-9 && u[2] < 0)))) { u = V.mul(u, -1); flip = true; }
  const h = V.dot(o, u);
  return { o: V.sub(o, V.mul(u, h)), d: u, shift: h, flip };
}
const sameLine = (a, b) => V.len(V.sub(a.o, b.o)) < 1e-3 && Math.abs(V.dot(a.d, b.d)) > 1 - 1e-8;
const touch = (a, b, tol) => a.lo <= b.hi + tol && b.lo <= a.hi + tol;

/** The extent along the axis and the farthest radius of some triangles. */
function extent(mesh, tris, o, d) {
  let lo = Infinity, hi = -Infinity, reach = 0;
  for (const t of tris) for (let k = 0; k < 3; k++) {
    const [r, h] = polar(pointOf(mesh.positions, mesh.indices[t * 3 + k]), o, d);
    if (h < lo) lo = h;
    if (h > hi) hi = h;
    if (r > reach) reach = r;
  }
  return { lo, hi, reach };
}

/** The triangles lying wholly within `reach` of the axis between lo and hi: the hole's own surfaces (highlight and presence). */
function trisNear(mesh, o, d, reach, lo, hi, tol) {
  const out = [], n = mesh.indices.length / 3, P = mesh.positions, I = mesh.indices;
  for (let t = 0; t < n; t++) {
    let inside = true;
    for (let k = 0; k < 3 && inside; k++) {
      const [r, h] = polar(pointOf(P, I[t * 3 + k]), o, d);
      inside = r <= reach + tol && h >= lo - tol && h <= hi + tol;
    }
    if (inside) out.push(t);
  }
  return out;
}

/** Is there a wall of radius r (to rMax for a thread) round this axis in the mesh? */
function hasWall(mesh, o, d, r, rMax, lo, hi, tol) {
  const sag = r * 0.02, threaded = rMax > r + tol, P = mesh.positions, I = mesh.indices;
  let found = 0;
  for (const t of trisNear(mesh, o, d, rMax, lo, hi, tol)) {
    const q = [0, 1, 2].map((k) => pointOf(P, I[t * 3 + k]));
    if (q.some((p) => polar(p, o, d)[0] < r - sag - tol)) continue;
    if (!threaded) {
      const nv = V.cross(V.sub(q[1], q[0]), V.sub(q[2], q[0]));
      if (Math.abs(V.dot(nv, d)) > 0.5 * V.len(nv)) continue;
    }
    if (++found >= 3) return true;
  }
  return false;
}

/**
 * The hand of the thread form cut round the axis: the vertices on the groove's root (the farthest from the axis, at the thread's
 * major radius) keep z/P − n·θ/2π constant on a right-hand thread and z/P + n·θ/2π on a left-hand one (n starts). Whichever
 * phase gathers is the hand; null when neither does.
 */
export function measureHand(mesh, tris, o, d, { pitch, starts = 1, radius }) {
  const a = V.norm(d), x = V.norm(Math.abs(a[0]) < 0.9 ? V.cross(a, [1, 0, 0]) : V.cross(a, [0, 1, 0])), y = V.cross(a, x);
  const seen = new Set(), pts = [];
  let top = 0;
  for (const t of tris) for (let k = 0; k < 3; k++) {
    const i = mesh.indices[t * 3 + k];
    if (seen.has(i)) continue;
    seen.add(i);
    const v = V.sub(pointOf(mesh.positions, i), o), z = V.dot(v, a), q = V.sub(v, V.mul(a, z)), r = V.len(q);
    if (r > radius) continue;
    if (r > top) top = r;
    pts.push([r, z, Math.atan2(V.dot(q, y), V.dot(q, x))]);
  }
  const band = 0.03 * pitch, sum = [[0, 0], [0, 0]];
  let n = 0;
  for (const [r, z, th] of pts) {
    if (r < top - band) continue;
    n++;
    [-1, 1].forEach((s, k) => { const ph = 2 * Math.PI * z / pitch + s * starts * th; sum[k][0] += Math.cos(ph); sum[k][1] += Math.sin(ph); });
  }
  if (n < 12) return null;
  const [right, left] = sum.map(([c, s]) => Math.hypot(c, s) / n);
  if (Math.max(right, left) < 0.5 || Math.abs(right - left) < 0.25) return null;
  return right > left ? 'right' : 'left';
}

/** A tapped hole's thread as the list writes it. */
function tappedThread(f) {
  const form = holeForm(f.size), g = threadDims(form, f.size, false);
  if (!g || !holeThread(f.size)) return null;
  return { name: threadName(form, f.size, false), hand: 'right', pitch: g.p, starts: 1, major: g.d, modelled: !!f.modelled, clearance: f.modelled ? f.clearance ?? 0.1 : 0,
    depth: f.threadDepth && (f.through || f.threadDepth < f.depth) ? f.threadDepth : null };
}

export function inspectHoles(part, regen) {
  const groups = holeGroups(part, regen, { perCopy: true });
  if (!groups || !regen.mesh?.triFace) return null;
  const mesh = regen.mesh, index = new Map(part.features.map((f, i) => [f.id, i]));
  const box = regen.stats?.bbox, size = box ? V.len(V.sub(box.max, box.min)) : 100, tol = 2e-5 * size + 1e-5;
  const faceTris = new Map();
  for (let t = 0; t < mesh.triFace.length; t++) { const f = mesh.triFace[t]; if (f >= 0) { let l = faceTris.get(f); if (!l) faceTris.set(f, l = []); l.push(t); } }
  const born = (fid, suffix) => Math.max(index.get(fid) ?? 0, ...nameFeatures('x' + suffix).map((id) => index.get(id) ?? 0));
  const planes = part.features.map((f, i) => ({ f, i, plane: mirrorPlaneOf(part, regen, f) })).filter((m) => m.plane);

  // the hole features' holes; faces of one hole that do not touch along the axis are two copies only when a mirror crosses that axis
  let list = [];
  for (const g of groups) {
    const parts = g.faces.map((i) => extent(mesh, faceTris.get(i) || [], g.o, g.d)).filter((e) => e.lo <= e.hi).sort((a, b) => a.lo - b.lo);
    if (!parts.length) continue;
    const splits = planes.some((m) => Math.abs(V.dot(m.plane.n, g.d)) > 1 - 1e-8);
    const spans = [];
    for (const e of parts) {
      const last = spans[spans.length - 1];
      if (last && (!splits || touch(last, e, tol))) { last.hi = Math.max(last.hi, e.hi); last.lo = Math.min(last.lo, e.lo); last.reach = Math.max(last.reach, e.reach); } else spans.push({ ...e });
    }
    const hf = part.features[index.get(g.fid)], thread = hf.kind === 'tapped' ? tappedThread(hf) : null;
    for (const s of spans) list.push({ fid: g.fid, born: born(g.fid, g.suffix), o: g.o, d: g.d, r: g.r, pt: g.pt, ...s, thread });
  }
  // two copies that landed on each other are one hole
  const merged = [];
  for (const h of list) {
    const k = merged.find((m) => m.fid === h.fid && sameLine(m, h) && touch(m, h, tol));
    if (k) { k.lo = Math.min(k.lo, h.lo); k.hi = Math.max(k.hi, h.hi); k.reach = Math.max(k.reach, h.reach); k.born = Math.min(k.born, h.born); } else merged.push(h);
  }
  list = merged;

  // Thread features on bores: the thread of the hole they are on, or a threaded hole of their own (a bore from a sketch cut)
  for (const [fid, th] of regen.threads || []) {
    const f = part.features[index.get(fid)];
    if (!f || f.type !== 'thread') continue;
    for (const it of th.list) {
      if (it.external !== false) continue;
      const c = canonical(it.o, it.d), span = (len) => { const a = c.flip ? -c.shift : c.shift, b = c.flip ? a - len : a + len; return { lo: Math.min(a, b), hi: Math.max(a, b) }; };
      const run = span(it.depth), thread = { name: it.name, hand: it.hand, pitch: it.pitch, starts: it.starts || 1, major: it.major, modelled: !!it.modelled, clearance: it.modelled ? f.clearance ?? 0.1 : 0, depth: null };
      let hit = false;
      for (const h of list) {
        if (!sameLine(h, c) || !(Math.min(h.hi, run.hi) - Math.max(h.lo, run.lo) > tol)) continue;
        hit = true; h.born = Math.max(h.born, index.get(fid));
        h.thread = { ...thread, depth: it.depth < h.hi - h.lo - tol ? it.depth : null };
        h.run = run; h.runDir = c.flip ? -1 : 1;
      }
      if (hit) continue;
      const bore = span(it.bore ?? it.depth);
      list.push({ fid: null, born: index.get(fid), o: c.o, d: c.d, r: it.face, ...bore, reach: Math.max(it.face, it.major / 2 + thread.clearance),
        thread: { ...thread, depth: it.depth < (it.bore ?? it.depth) - tol ? it.depth : null }, boreDepth: it.open ? null : it.bore ?? it.depth,
        run, runDir: c.flip ? -1 : 1 });
    }
  }

  // a Hole step whose own bore was taken up by another step's (a countersink or a thread added to a hole) has no group of its own
  const holeF = new Map(part.features.filter((f) => f.type === 'hole').map((f) => [f.id, f]));
  const grouped = new Set(list.map((h) => h.fid));
  for (const f of holeF.values()) {
    if (grouped.has(f.id) || !(regen.threads?.has?.(f.id) || regen.faces.some((fr) => fr?.name && nameFeatures(fr.name).includes(f.id)))) continue;
    const thread = f.kind === 'tapped' ? tappedThread(f) : null;
    for (const a of regen.holeAxes?.get?.(f.id) || []) {
      const host = list.find((h) => h.fid !== f.id && onLine(h, a.o, a.d));
      if (!host) continue;
      list.push({ fid: f.id, ghost: host, born: index.get(f.id), o: host.o, d: host.d, r: (thread ? holeThread(f.size)[2] : f.d) / 2, lo: host.lo, hi: host.hi, reach: host.reach, thread });
    }
  }

  // each step's cuts, as places along its own axis (p0 the mouth side)
  for (const h of list) stepPlaces(part, regen, mesh, h, h.fid ? holeF.get(h.fid) : null, tol);

  // body mirrors, in feature order: the reflection of each earlier hole, where its wall is really there
  for (const m of planes) {
    const { o: po, n } = m.plane, add = [];
    for (const h of list) {
      if (!(h.born < m.i)) continue;
      const dir = (v) => V.sub(v, V.mul(n, 2 * V.dot(v, n)));
      const c = canonical(V.add(po, dir(V.sub(h.o, po))), dir(h.d));
      const a = c.flip ? -(h.lo + c.shift) : h.lo + c.shift, b = c.flip ? -(h.hi + c.shift) : h.hi + c.shift;
      const place = (x) => (c.flip ? -(x + c.shift) : x + c.shift);
      // h.d reflected is c.d or its opposite: places keep their order, or turn round
      const copy = { ...h, born: m.i, o: c.o, d: c.d, lo: Math.min(a, b), hi: Math.max(a, b), spans: h.spans.map((s) => ({ ...s, p0: place(s.p0), p1: place(s.p1) })), copy: true };
      if ([...list, ...add].some((x) => sameLine(x, copy) && touch(x, copy, tol))) continue;
      const rMax = h.thread?.modelled ? Math.max(h.r, h.thread.major / 2 + h.thread.clearance) : h.r;
      if (hasWall(mesh, copy.o, copy.d, h.r, rMax, copy.lo, copy.hi, tol)) add.push(copy);
    }
    list.push(...add);
  }

  const rows = list.map((h) => {
    const f = h.fid ? holeF.get(h.fid) : null, notes = [];
    const gap = f && f.followHole === true && f.kind !== 'tapped' && f.holeGap > 0 ? f.holeGap : 0;
    const thread = h.thread;
    const tris = trisNear(mesh, h.o, h.d, h.reach, h.lo, h.hi, tol);
    let hand = '';
    if (thread) {
      hand = thread.hand;
      const found = thread.modelled && !regen.exact ? measureHand(mesh, tris, h.o, h.d, { pitch: thread.pitch, starts: thread.starts, radius: thread.major / 2 + thread.clearance + tol }) : null;
      if (found) {
        hand = found;
        if (found !== thread.hand) notes.push(found === 'left' ? 'left_callout_right' : 'right_callout_left');
      } else notes.push(thread.modelled && !regen.exact ? 'unread' : 'callout');
    }
    const farCut = !!f && farApplies(f) && !!regen.results?.get?.(f.id)?.far?.includes(h.pt);
    return {
      fid: h.fid, ghost: !!h.ghost, spans: h.spans.map((s) => (s.kind === 'thread' ? { ...s, hand: hand || s.hand } : s)),
      feature: f ? f.name : part.features[h.born]?.name || '', order: f ? index.get(f.id) : h.born,
      kind: f ? (thread ? 'tapped' : KINDS[f.kind] || 'plain') : 'tapped', dia: f && (f.kind === 'cbore' || f.kind === 'csink' || f.kind === 'nut') ? Math.min(2 * h.r - 2 * gap, f.d) : 2 * h.r - 2 * gap,
      depth: f ? (f.through ? null : f.depth) : h.boreDepth,
      cbore: f?.kind === 'cbore' ? { d: f.cboreD, depth: f.cboreDepth } : null,
      csink: f?.kind === 'csink' ? { d: f.csinkD, angle: f.csinkAngle } : null,
      far: farCut ? (f.far === 'cbore' ? { type: 'cbore', d: f.farD, depth: f.farDepth } : { type: 'csink', d: f.farD, angle: f.farAngle }) : null,
      thread: thread?.name || '', threadDepth: thread?.depth ?? null, hand, notes,
      o: h.o, d: h.d, lo: h.lo, hi: h.hi, reach: h.reach, center: V.add(h.o, V.mul(h.d, (h.lo + h.hi) / 2)), tris,
    };
  });
  const out = joinSteps(rows, mesh, regen, tol);
  const c = (r, k) => Math.round(r.center[k] * 1e4);
  out.sort((a, b) => a.order - b.order || c(b, 1) - c(a, 1) || c(a, 0) - c(b, 0) || c(a, 2) - c(b, 2));
  const same = letters(out);
  out.forEach((r, i) => { r.n = i + 1; r.same = same[i]; });
  return out;
}

const COS = Math.cos(0.1 * Math.PI / 180), OFF = 0.01;
/** Is the line through p along u the hole h's line (0.01 mm, 0.1 degree)? */
const onLine = (h, p, u) => Math.abs(V.dot(h.d, V.norm(u))) >= COS && polar(p, h.o, h.d)[0] <= OFF;

/** Is there a floor (a flat face square to the axis, inside the bore) at the place x? */
function floorAt(mesh, tris, o, d, x, r, tol) {
  return tris.some((t) => {
    const q = [0, 1, 2].map((k) => polar(pointOf(mesh.positions, mesh.indices[t * 3 + k]), o, d));
    return q.every(([rr, hh]) => Math.abs(hh - x) <= tol && rr <= r + tol);
  });
}

/**
 * h.spans = the cuts of h's step as places along h.d. The mouth is the step's sketch point where h is on it; a pattern copy takes
 * the open end of a blind hole, else the wider end, else the way the first copy was drilled.
 */
function stepPlaces(part, regen, mesh, h, f, tol) {
  const gap = f && f.followHole === true && f.kind !== 'tapped' && f.holeGap > 0 ? f.holeGap : 0;
  // the step's own drill size: another step may have taken its bore's face, leaving only its counterbore in the group
  const dia = !f ? 2 * h.r : f.kind === 'tapped' ? holeThread(f.size)?.[2] ?? f.d : f.d;
  const farCut = !!f && farApplies(f) && !!regen.results?.get?.(f.id)?.far?.includes(h.pt);
  const through = f ? !!f.through : h.boreDepth === null;
  const sink = f?.kind === 'csink' ? sinkDepth(f.csinkD, dia, f.csinkAngle) : 0;
  const farSink = farCut && f.far === 'csink' ? sinkDepth(f.farD, dia, f.farAngle) : 0;
  const axes = f ? regen.holeAxes?.get?.(f.id) || [] : [];
  const at = axes.find((a) => onLine(h, a.o, a.d));
  let dir, mouth;
  if (at) { dir = V.dot(at.d, h.d) > 0 ? -1 : 1; mouth = V.dot(V.sub(at.o, h.o), h.d); }
  else if (!f) { dir = h.runDir; mouth = dir > 0 ? h.run.lo : h.run.hi; }
  else {
    const tris = trisNear(mesh, h.o, h.d, h.reach, h.lo, h.hi, tol);
    const lo = !through && floorAt(mesh, tris, h.o, h.d, h.lo, h.r, tol), hi = !through && floorAt(mesh, tris, h.o, h.d, h.hi, h.r, tol);
    const wideAt = (x) => extentAt(mesh, tris, h.o, h.d, x, tol);
    const wider = wideAt(h.lo) - wideAt(h.hi);
    if (lo !== hi) dir = hi ? 1 : -1;
    else if (Math.abs(wider) > 10 * tol && (f.kind === 'cbore' || f.kind === 'nut' || farCut)) dir = (wider > 0) === (f.kind === 'cbore' || f.kind === 'nut') ? 1 : -1;
    else dir = axes[0] && V.dot(axes[0].d, h.d) > 0 ? -1 : 1;
    mouth = (dir > 0 ? h.lo : h.hi) - dir * sink;
  }
  const length = f ? (through ? ((dir > 0 ? h.hi : h.lo) - mouth) * dir + farSink : f.depth) : h.boreDepth ?? (dir > 0 ? h.hi - mouth : mouth - h.lo);
  let thread = null;
  if (h.thread) {
    let from = 0, to = f?.threadDepth && (f.through || f.threadDepth < f.depth) ? f.threadDepth : length;
    if (h.run) [from, to] = [(h.run.lo - mouth) * dir, (h.run.hi - mouth) * dir].sort((a, b) => a - b);
    thread = { name: h.thread.name, hand: h.thread.hand, from: Math.max(0, from), to };
  }
  const far = farCut ? { type: f.far, d: f.farD, depth: f.farDepth, angle: f.farAngle, at: length - (f.far === 'cbore' ? f.farDepth : farSink) } : null;
  h.spans = stepSpans({ f, dia, length, through, thread, far }).map(({ x0, x1, ...s }) => ({ ...s, p0: mouth + dir * x0, p1: mouth + dir * x1 }));
}

/** The farthest radius of the hole's surface points at the place x. */
function extentAt(mesh, tris, o, d, x, tol) {
  let reach = 0;
  for (const t of tris) for (let k = 0; k < 3; k++) {
    const [r, h] = polar(pointOf(mesh.positions, mesh.indices[t * 3 + k]), o, d);
    if (Math.abs(h - x) <= 10 * tol && r > reach) reach = r;
  }
  return reach;
}

/** Rows of separate Hole steps on one line of one body whose reaches touch are one hole; every row gets its stages. */
function joinSteps(rows, mesh, regen, tol) {
  const body = (r) => (regen.faceBody && r.tris.length ? regen.faceBody[mesh.triFace[r.tris[0]]] : undefined);
  const gap = Math.max(tol, OFF);
  const ends = (a, b) => [b.lo, b.hi].map((x) => V.dot(V.sub(V.add(b.o, V.mul(b.d, x)), a.o), a.d)).sort((p, q) => p - q);
  const joins = (a, b) => {
    if (a.fid === null || b.fid === null || a.fid === b.fid) return false;
    if (!onLine(a, V.add(b.o, V.mul(b.d, (b.lo + b.hi) / 2)), b.d)) return false;
    const [lo, hi] = ends(a, b), ba = body(a), bb = body(b);
    return a.lo <= hi + gap && lo <= a.hi + gap && (a.ghost || b.ghost || ba === bb);
  };
  const sets = [];
  for (const r of rows) {
    const hit = sets.filter((s) => s.some((q) => joins(q, r)));
    const set = [...hit.flat(), r];
    for (const s of hit) sets.splice(sets.indexOf(s), 1);
    sets.push(set);
  }
  return sets.filter((s) => s.some((r) => !r.ghost)).map((set) => {
    set.sort((a, b) => a.order - b.order);
    const head = set.find((r) => !r.ghost);
    const along = (r, x) => V.dot(V.sub(V.add(r.o, V.mul(r.d, x)), head.o), head.d);
    // mouth first along the earliest step's own way in
    const first = set[0].spans[0], way = first && along(set[0], first.p1) < along(set[0], first.p0) ? -1 : 1;
    let spans = set.flatMap((r) => r.spans.map(({ p0, p1, ...s }) => {
      const [x0, x1] = [along(r, p0) * way, along(r, p1) * way].sort((a, b) => a - b);
      return { ...s, x0, x1 };
    }));
    const start = Math.min(...spans.map((s) => s.x0)), end = Math.max(...spans.map((s) => s.x1)) - start;
    spans = spans.map((s) => ({ ...s, x0: s.x0 - start, x1: s.x1 - start }));
    const stages = profile(spans);
    for (const s of stages) if (s.through) s.depth = end;
    const { fid, ghost, spans: _, ...base } = head;
    if (set.length === 1) return { ...base, steps: [base.feature], stages };
    const real = set.filter((r) => !r.ghost);
    const lo = Math.min(...real.map((r) => ends(head, r)[0])), hi = Math.max(...real.map((r) => ends(head, r)[1]));
    const first1 = (k) => set.find((r) => r[k])?.[k] ?? null;
    const threaded = set.find((r) => r.thread);
    const steps = [...new Set(set.map((r) => r.feature))];
    return {
      ...base, feature: steps.join(' + '), steps, order: set[0].order,
      kind: threaded ? 'tapped' : set.find((r) => r.kind !== 'plain')?.kind || 'plain',
      dia: Math.min(...set.map((r) => r.dia)),
      depth: set.some((r) => r.depth === null) ? null : Math.max(...set.map((r) => r.depth)),
      cbore: first1('cbore'), csink: first1('csink'), far: first1('far'),
      thread: threaded?.thread || '', threadDepth: threaded?.threadDepth ?? null, hand: threaded?.hand || '',
      notes: [...new Set(set.flatMap((r) => r.notes))],
      lo, hi, reach: Math.max(...real.map((r) => r.reach)), center: V.add(head.o, V.mul(head.d, (lo + hi) / 2)),
      tris: [...new Set(real.flatMap((r) => r.tris))], stages,
    };
  });
}

/** A body mirror's plane in the built part's coordinates, or null when f is not one that built. */
function mirrorPlaneOf(part, regen, f) {
  if (f.type !== 'mirror' || f.seeds !== 'body') return null;
  const res = regen.results?.get?.(f.id);
  if (res?.status !== 'ok') return null;
  const base = { right: [1, 0, 0], top: [0, 1, 0], front: [0, 0, 1] };
  let p = res.mirrorPlane || (f.plane?.kind === 'base' && base[f.plane.name] ? { o: [0, 0, 0], n: base[f.plane.name] } : null);
  if (!p) return null;
  if (part.mirrored) p = { o: [-p.o[0], p.o[1], p.o[2]], n: [-p.n[0], p.n[1], p.n[2]] };   // the part's opposite hand (mirror-build.js)
  return { o: p.o, n: V.norm(p.n) };
}

/** The list as CSV (RFC 4180; a cell a spreadsheet would read as a formula is written as text). Starts with a byte order mark for Ø and ×. */
export function holeCsv(header, rows) {
  const cell = (v) => {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s;
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  return '﻿' + [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
