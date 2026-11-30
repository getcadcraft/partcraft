/* SPDX-License-Identifier: Apache-2.0 */
/**
 * krn-build.js — PartCraft's feature history built on the kernel contract (lib/kernel → kernel/, 0.12 KRN.1 phases 3b and 3c;
 * DOM-free). With the Exact Solids add-on on, krn-worker.js calls buildExact() instead of the mesh kernel's regenerate() (kernel.js).
 *
 * On the `nurbs` engine (our own; exact topology written by kernel/shapes.js, joined by exact Booleans):
 *   extrude  blind, mid-plane, two directions, through all; up to a face, an offset from a face, a vertex, the next face; taper;
 *            picked regions; add / cut / intersect
 *   revolve  a full or a partial turn        hole  simple, counterbore, countersink, tapped (the tap drill; the thread is cosmetic)
 *   linear / circular pattern and mirror of features; a pattern or a mirror of the whole body (the contract's transform)
 *   draft    flat faces about a neutral plane (the faces' planes are turned and their corners worked out again: exact)
 *   chamfer  two distances, or a distance and an angle, on a straight edge between two flat faces whose ends are free
 * On the `smlib` engine (the body is handed over as exact topology, never as triangles, and stays there):
 *   fillet (one radius, or a radius that runs from one value to another), chamfer (one distance), shell, sweep, loft
 * The result has the shape regenerate() returns, with the same face names (`<feature>.side:<curve>`, `.start`, `.end`,
 * `.wall:<point>`, `@<pattern>#<i>`, `.blend:<k>`, `.bevel:<k>`, `.corner:<c>`, `.draft:<i>`, `<face>~<shell>`), so everything
 * that reads a rebuild reads this one. A face that merged with others in a union answers to every name it absorbed: its row's
 * `aka` lists them, and a reference made to any of them still finds it (resolveFace / resolveEdge here).
 * `stats.volume`, `.area` and `.centroid` are the engine's own measure; `krn` says which engine holds the body and how exact it is.
 *
 * What the contract cannot build is NOT built approximately here: buildExact throws Fallback({ feature, why }) and the caller
 * rebuilds the whole part on the mesh kernel and says so. A mistake in a feature (an open profile, a zero depth) is a feature error
 * as on the mesh kernel, with the same words; the body stays as it was before that feature.
 *
 * Rebuild speed (phase 3c). CHECKPOINTS, as the mesh kernel keeps them (kernel.js): the body, the tools and the per-feature tables
 * after a feature, keyed by a hash of the features up to it. A rebuild starts from the newest checkpoint whose features are
 * unchanged. A solid handle is never changed in place, so a checkpoint only keeps its handle alive; a handle is disposed when the
 * last checkpoint that names it goes (clearCheckpoints frees all). The finished part's display tables are kept with the last
 * checkpoint, so a rebuild that changed nothing draws at once. BATCHES: a feature's tools of one kind that do not touch each
 * other (a pattern's copies) are joined into one tool and applied by ONE Boolean — the same solid, one cut instead of ninety.
 * No display check is run per step; the finished body is tessellated once, and that is the check (`display_open` falls back).
 *
 *   buildExact(part, K, { upTo, progress, mesh = true, tol, checkpoints = true }) → Promise<result>
 *     K = { N (cc-nurbs), reg (kernel registry holding the `nurbs` engine),
 *           smlib() → Promise<engine> (registers and loads the smlib engine on first call: nothing is fetched before a feature needs it) }
 *   result.krn = { engine: 'nurbs' | 'smlib', method: 'exact' | 'approximate', why?, measure: { method, by }, smlib: bool (loaded),
 *                  resumed (features taken from a checkpoint), notes?: [{ feature, note }], ms: { build, tables } }
 *   result.solid = { engine, handle } stays in the worker (krn-worker.js strips it): Export › STEP reads it.
 *   clearCheckpoints(K) frees every solid the checkpoints hold.
 */
import * as V from './vec.js';
import { profile, insideLoops, loosePoints, byId, pointXY } from './sketch.js';
import { builtCount, dependsOn, FEATURE_LABELS } from './part.js';
import { profileCurves } from './brep.js';
import { regionsAt } from './brep-design.js';
import { ISO_COARSE, threadCallout as holeCallout } from './design-features.js';
import { KRN_SHARED } from './kernel.js';
import { orientLoops, groupsOf, reverseSegs, prism, revolved, moveTopo, mergeTopo, rowMajor, Refuse } from './krn-tools.js';
import { t } from './i18n.js';

const { FEATURES: KF, FeatureError, NEEDS_KEY, resolvePlane, resolveDir, sketchOf, sideCandidates, bodyRange, prefixKeys } = KRN_SHARED;
const fail = (m) => { throw new FeatureError(m); };

/** The exact kernel does not build this part: the caller falls back to the mesh kernel for the whole rebuild. */
export class Fallback extends Error {
  constructor(feature, why, vars = {}) { super('krn fallback: ' + why); this.feature = feature; this.why = why; this.vars = vars; }   // i18n-ignore: the caller words `why`
}
const OPS = { add: 'union', cut: 'subtract', intersect: 'intersect' };
/** Features this build knows; any other type falls back. */
export const KRN_BUILT = new Set(['sketch', 'plane', 'axis', 'point', 'extrude', 'revolve', 'hole', 'lpattern', 'cpattern', 'mirror', 'fillet', 'chamfer', 'shell', 'draft', 'sweep', 'loft']);

const stripSmlib = (n) => String(n).replace(/#\d+$/, '').replace(/\.f\d+$/, '');   // rows.js: #<k>; convert.js fromCcNurbs: .f<k>
const TAU = 2 * Math.PI, wrap = (a) => a - TAU * Math.floor(a / TAU);

// ------------------------------------------------------------------------------------------------ checkpoints

const CP = { K: null, list: [], held: new Map() };
const CP_MAX = 24;
const dispose = (K, b) => { if (!b) return; try { const en = b.engine === 'smlib' ? K.reg.get('smlib') : K.reg.get('nurbs'); if (en && (b.engine !== 'smlib' || en.loaded)) en.dispose(b.h); } catch { /* gone with its engine */ } };
const hold = (b) => { if (b) CP.held.set(b.h, (CP.held.get(b.h) || 0) + 1); };
function release(b) {
  if (!b) return;
  const n = (CP.held.get(b.h) || 0) - 1;
  if (n > 0) CP.held.set(b.h, n); else { CP.held.delete(b.h); dispose(CP.K, b); }
}
function cpDrop(from) { while (CP.list.length > from) release(CP.list.pop().body); }
/** Free the middle checkpoint whose neighbours are closest, so the ones left stay evenly spread (the newest two always stay). */
function cpThin() {
  const L = CP.list;
  if (L.length < 4) return false;
  let at = 1, gap = Infinity;
  for (let i = 1; i < L.length - 2; i++) { const g = L[i + 1].n - L[i - 1].n; if (g < gap) { gap = g; at = i; } }
  release(L.splice(at, 1)[0].body);
  return true;
}
/** Free every solid the checkpoints hold (the add-on switched off, the worker shut down, an engine lost its solids). */
export function clearCheckpoints() { cpDrop(0); CP.held.clear(); CP.K = null; }
export const checkpointCount = () => CP.list.length;

// ------------------------------------------------------------------------------------------------ small geometry

/** Where a 2-D point is nearest a profile segment (line, arc or circle): the distance. */
function segDist(s, p) {
  if (s.type === 'line') { const dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1], L2 = dx * dx + dy * dy || 1, u = Math.max(0, Math.min(1, ((p[0] - s.a[0]) * dx + (p[1] - s.a[1]) * dy) / L2)); return Math.hypot(p[0] - s.a[0] - u * dx, p[1] - s.a[1] - u * dy); }
  const d = Math.abs(Math.hypot(p[0] - s.c[0], p[1] - s.c[1]) - s.r);
  if (s.type === 'circle') return d;
  const a = arcOf(s), ang = Math.atan2(p[1] - s.c[1], p[0] - s.c[0]);
  if (wrap(a.sg * (ang - a.aa)) <= a.sweep + 1e-9) return d;
  return Math.min(Math.hypot(p[0] - s.a[0], p[1] - s.a[1]), Math.hypot(p[0] - s.b[0], p[1] - s.b[1]));
}
function arcOf(s) {
  const aa = Math.atan2(s.a[1] - s.c[1], s.a[0] - s.c[0]), am = Math.atan2(s.mid[1] - s.c[1], s.mid[0] - s.c[0]), ab = Math.atan2(s.b[1] - s.c[1], s.b[0] - s.c[0]);
  const sg = wrap(am - aa) < wrap(ab - aa) ? 1 : -1;
  return { sg, aa, sweep: wrap(sg * (ab - aa)) || TAU };
}
/** A sketch loop's segments as the 3-D curves the engines take ({ kind: 'line' | 'arc' | 'circle', … }). */
function curves3(segs, frame, circleCcw = true) {
  const W = (p) => V.toWorld(frame, p[0], p[1]);
  return segs.map((s) => {
    if (s.type === 'line') return { kind: 'line', a: W(s.a), b: W(s.b) };
    if (s.type === 'circle') return { kind: 'circle', c: W(s.c), x: frame.x, y: circleCcw ? frame.y : V.mul(frame.y, -1), r: s.r };
    if (s.type !== 'arc') throw new Refuse('spline_side');
    const a = arcOf(s);
    return { kind: 'arc', c: W(s.c), x: frame.x, y: V.mul(frame.y, a.sg), r: s.r, t0: a.sg * a.aa, t1: a.sg * a.aa + a.sweep };
  });
}
/** The box of 3-D curves along the world axes (a circle's and an arc's own extremes, not only their ends). */
function curveBox(list) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  const put = (p) => { for (let k = 0; k < 3; k++) { if (p[k] < min[k]) min[k] = p[k]; if (p[k] > max[k]) max[k] = p[k]; } };
  for (const c of list) {
    if (c.kind === 'line') { put(c.a); put(c.b); continue; }
    const at = (th) => V.add(c.c, V.add(V.mul(c.x, c.r * Math.cos(th)), V.mul(c.y, c.r * Math.sin(th))));
    const t0 = c.kind === 'circle' ? 0 : c.t0, t1 = c.kind === 'circle' ? TAU : c.t1;
    put(at(t0)); put(at(t1));
    for (let k = 0; k < 3; k++) for (const th of [Math.atan2(c.y[k], c.x[k]), Math.atan2(c.y[k], c.x[k]) + Math.PI]) if (wrap(th - t0) <= t1 - t0) put(at(t0 + wrap(th - t0)));
  }
  return { min, max };
}
const frameOf = (o, x, y) => ({ o, x, y, n: V.cross(x, y) });
/** The point three planes share ({ n, d }: n · p = d), or null when they have none. */
function meet3(a, b, c) {
  const den = V.dot(a.n, V.cross(b.n, c.n));
  if (Math.abs(den) < 1e-12) return null;
  return V.mul(V.add(V.add(V.mul(V.cross(b.n, c.n), a.d), V.mul(V.cross(c.n, a.n), b.d)), V.mul(V.cross(a.n, b.n), c.d)), 1 / den);
}

// ------------------------------------------------------------------------------------------------ tools: plain exact topology per feature

/** The extent of an extrude along its sketch normal (blind, two directions, mid-plane, through all): { z0, h, sign }. */
function extent(f, ctx, frame) {
  const sign = (f.op === 'cut' ? -1 : 1) * (f.reverse ? -1 : 1);
  let h = f.depth, z0;
  if (f.two && f.end === 'blind') { h = f.depth + f.depth2; z0 = sign > 0 ? -f.depth2 : -f.depth; }
  else if (f.end === 'blind') z0 = sign > 0 ? 0 : -h;
  else if (f.end === 'mid') z0 = -h / 2;
  else {
    if (f.op !== 'cut') fail(t('model.kernel.through_all_cuts'));
    const rg = bodyRange(ctx, frame);
    if (!rg) fail(t('model.kernel.nothing_to_cut'));
    const margin = 1 + 0.01 * (rg[1] - rg[0]);
    if (sign > 0) { if (rg[1] <= 1e-9) fail(t('model.kernel.nothing_to_cut_side')); z0 = 0; h = rg[1] + margin; }
    else { if (rg[0] >= -1e-9) fail(t('model.kernel.nothing_to_cut_side')); h = -rg[0] + margin; z0 = -h; }
  }
  if (!(h > 0)) fail(t('model.kernel.depth_zero'));
  return { z0, h, sign };
}

const TOOLS = {
  async extrude(f, ctx) {
    const { sk, frame } = sketchOf(ctx, f.sketch);
    const pr = profile(sk, ctx.part.resolution);
    if (pr.error) fail(pr.error);
    if (!pr.loops.length) fail(t('model.kernel.no_profile_extrude'));
    if (!OPS[f.op]) throw new Refuse('new_body');
    const pc = profileCurves(sk);
    if (pc.error) fail(pc.error);
    const groups = f.regions?.length ? groupsOf(pc.loops, regionsAt(pc.loops, f.regions, fail)) : orientLoops(pc.loops);
    const name = (kind, s) => `${f.id}.${kind}${s ? ':' + s.id : ''}`;   // i18n-ignore: face names (identifiers)
    const flip = f.op === 'cut' ? -1 : 1;
    const sides = () => sideCandidates(sk, pr.loops, frame, pr.curves, f.op, (a, b, eps) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
      let nn = [dy / l, -dx / l];
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      if (insideLoops(pr.loops, [m[0] + nn[0] * eps, m[1] + nn[1] * eps])) nn = [-nn[0], -nn[1]];
      return { n: V.add(V.mul(frame.x, nn[0]), V.mul(frame.y, nn[1])), p: V.toWorld(frame, ...a) };
    });
    const at = (z) => V.add(frame.o, V.mul(frame.n, z));

    if (!['upto', 'next', 'vertex', 'offset'].includes(f.end)) {
      if (f.taper && f.two) fail(t('model.brep_design.taper_two'));
      if (f.taper && f.end === 'mid') fail(t('model.brep_design.taper_mid'));
      const { z0, h, sign } = extent(f, ctx, frame);
      // a taper leans the sides in about the sketch plane, along the extrude's own direction: at a distance w from the sketch
      // the section is drawn in by w · tan(taper) (brep-design.js extrudeExt: the same rule)
      const tn = f.taper ? Math.tan(f.taper * Math.PI / 180) * sign : 0;
      const tools = groups.map((g) => ({ topo: prism(g, frame, z0, h, name, tn ? { d0: z0 * tn, d1: (z0 + h) * tn } : {}), op: f.op }));
      // faces a sketch can sit on: the same frames the mesh kernel offers (kernel.js extrude); a tapered side is not offered
      const cand = [{ ref: { face: 'start' }, frame: V.frameFor(V.mul(frame.n, -flip), at(z0)) }, { ref: { face: 'end' }, frame: V.frameFor(V.mul(frame.n, flip), at(z0 + h)) }];
      if (!tn) cand.push(...sides());
      ctx.candidates.set(f.id, cand);
      return { tools };
    }

    // ---- up to a face, an offset from it, a vertex, the next face (brep-design.js extrudeExt: the same rules, the same names:
    // start = the cap at the sketch, end = the face it stops at)
    if (f.taper) throw new Refuse('taper_to');
    if (f.two) throw new Refuse('extrude_to_two');
    const s = (f.op === 'cut' ? -1 : 1) * (f.reverse ? -1 : 1), u = V.mul(frame.n, s);
    const polyPts = groups.flatMap((g) => [g.outer, ...g.holes]).flatMap((l) => l.segs.flatMap((sg) => (sg.type === 'circle' ? [[sg.c[0] + sg.r, sg.c[1]], [sg.c[0] - sg.r, sg.c[1]], [sg.c[0], sg.c[1] + sg.r], [sg.c[0], sg.c[1] - sg.r]] : sg.type === 'arc' ? [sg.a, sg.mid, sg.b] : [sg.a]))).map((p) => V.toWorld(frame, p[0], p[1]));
    let b = 0, clip = null;
    const toPlane = (o, n, which) => {
      const un = V.dot(u, n);
      if (Math.abs(un) < 1e-9) fail(t(which === 'next' ? 'model.brep_design.next_parallel' : 'model.brep_design.upto_parallel'));
      const ts = polyPts.map((x) => V.dot(V.sub(o, x), n) / un), lo = Math.min(...ts), hi = Math.max(...ts);
      const sc = Math.max(1, ...polyPts.map((x) => V.len(V.sub(x, frame.o))));
      if (lo <= 1e-9 * sc) fail(t(which === 'next' ? 'model.brep_design.next_behind' : 'model.brep_design.upto_behind'));
      if (hi - lo <= 1e-9 * sc) { b = lo; return; }   // parallel to the sketch: an exact depth
      b = hi * 1.02 + 1;
      clip = { o, n: V.mul(V.norm(n), un > 0 ? 1 : -1) };   // pointing away from the sketch
    };
    const long = (far, nm) => groups.map((g) => prism(g, frame, s > 0 ? 0 : -far, far, nm));
    if (f.end === 'upto' || f.end === 'offset') {
      if (!f.upto) fail(t('model.brep_design.upto_pick'));
      const tp = resolvePlane(f.upto, ctx);
      let o = tp.o;
      if (f.end === 'offset') { const side = Math.sign(V.dot(u, tp.n)) || 1; o = V.sub(tp.o, V.mul(tp.n, side * f.offset)); }
      toPlane(o, tp.n, 'upto');
    } else if (f.end === 'vertex') {
      if (!f.vertex) fail(t('model.brep_design.vertex_pick'));
      b = V.dot(V.sub(ctx.pointOf(f.vertex), frame.o), u);
      if (b <= 1e-9) fail(t('model.brep_design.vertex_behind'));
    } else {
      const r = bodyRange(ctx, frame);
      if (!r) fail(t('model.brep_design.next_no_body'));
      const far = (s > 0 ? r[1] : -r[0]) + 1 + 0.01 * (r[1] - r[0]);
      if (far <= 1e-9) fail(t('model.brep_design.next_nothing_side'));
      // the nearest flat face of the body the long prism meets (not the prism's own walls and caps)
      const pre = f.id + '.probe', hit = await ctx.common(long(far, (kind, sg) => `${pre}.${kind}${sg ? ':' + sg.id : ''}`));   // i18n-ignore: face names (identifiers)
      let best = null;
      const sc = Math.max(1, far);
      for (const fc of hit.faces) {
        if (fc.name.startsWith(pre) || !fc.ts.length) continue;
        const lo = Math.min(...fc.ts.map((p) => V.dot(V.sub(p, frame.o), u))), mid = V.dot(V.sub(fc.row.at, frame.o), u);
        if (!best || lo < best.lo - 1e-7 * sc || (Math.abs(lo - best.lo) <= 1e-7 * sc && mid < best.mid)) best = { lo, mid, fc };
      }
      if (!best) fail(t('model.brep_design.next_no_face'));
      if (best.fc.row.type !== 'plane') fail(t('model.brep_design.next_curved'));
      toPlane(best.fc.row.o, best.fc.row.n, 'next');
    }
    if (!(b > 0)) fail(t('model.brep.depth_positive'));
    let tools;
    if (!clip) tools = groups.map((g) => ({ topo: prism(g, frame, s > 0 ? 0 : -b, b, (kind, sg) => name(kind === 'side' ? 'side' : (kind === 'start') === (s > 0) ? 'start' : 'end', sg)), op: f.op }));
    else {
      // the long prism cut back to the face's plane: the half space on the sketch's side as a slab far wider than the prism
      // (exact Booleans on the nurbs engine); the cut face is the end, the prism's own far cap is gone
      const span = 4 * (b + Math.max(1, ...polyPts.map((x) => V.len(V.sub(x, clip.o))))), cf = V.frameFor(clip.n, clip.o);
      const q = [[-span, -span], [span, -span], [span, span], [-span, span]];
      const slab = prism({ outer: { segs: q.map((p, i) => ({ type: 'line', a: p, b: q[(i + 1) % 4], id: 'c' + i })), circleCcw: true }, holes: [] }, cf, -span, span, (kind, sg) => (kind === 'end' ? `${f.id}.end` : `${f.id}.clip:${kind}${sg ? sg.id : ''}`));   // i18n-ignore: face names (identifiers)
      const parts = long(b, (kind, sg) => (kind === 'side' ? name('side', sg) : (kind === 'start') === (s > 0) ? name('start') : `${f.id}.far`));   // i18n-ignore: a face name (identifier)
      tools = [];
      for (const p of parts) tools.push({ topo: await ctx.clipped(p, slab), op: f.op });
    }
    const cand = [{ ref: { face: 'start' }, frame: V.frameFor(V.mul(u, -flip), frame.o) }, { ref: { face: 'end' }, frame: clip ? V.frameFor(V.mul(clip.n, flip), clip.o) : V.frameFor(V.mul(u, flip), V.add(frame.o, V.mul(u, b))) }];
    cand.push(...sides());
    ctx.candidates.set(f.id, cand);
    return { tools };
  },

  revolve(f, ctx) {
    const { sk, frame } = sketchOf(ctx, f.sketch);
    let axis, a2, b2;
    if (f.axis && typeof f.axis === 'object') {
      const ax = resolveDir(f.axis, ctx);
      if (Math.abs(V.dot(ax.d, frame.n)) > 1e-9 || Math.abs(V.dot(V.sub(ax.o, frame.o), frame.n)) > 1e-7 * Math.max(1, V.len(V.sub(ax.o, frame.o)))) fail(t('model.kernel.axis_in_plane'));
      a2 = V.toPlane(frame, ax.o); b2 = V.toPlane(frame, V.add(ax.o, ax.d)); axis = { id: null, construction: true };
    } else {
      axis = f.axis ? byId(sk, f.axis) : sk.entities.find((e) => e.type === 'line' && e.construction);
      if (!axis || axis.type !== 'line') fail(f.axis ? t('model.kernel.axis_gone') : t('model.kernel.draw_centerline'));
      a2 = pointXY(sk, axis.p1); b2 = pointXY(sk, axis.p2);
    }
    const ul = Math.hypot(b2[0] - a2[0], b2[1] - a2[1]);
    if (ul < 1e-12) fail(t('model.kernel.axis_no_length'));
    const u = [(b2[0] - a2[0]) / ul, (b2[1] - a2[1]) / ul];
    const skNoAxis = axis.construction ? sk : { ...sk, entities: sk.entities.map((e) => (e.id === axis.id ? { ...e, construction: true } : e)) };
    let pr = profile(skNoAxis, ctx.part.resolution), pc = profileCurves(skNoAxis);
    if (pr.error && !axis.construction) { pr = profile(sk, ctx.part.resolution); pc = profileCurves(sk); }
    if (pr.error) fail(pr.error);
    if (!pr.loops.length) fail(t('model.kernel.no_profile_revolve'));
    if (pc.error) fail(pc.error);
    if (!OPS[f.op]) throw new Refuse('new_body');
    const scale = Math.max(1, ...pr.loops.flat().map((p) => Math.hypot(p[0] - a2[0], p[1] - a2[1])));
    let pos = 0, neg = 0;
    for (const p of pr.loops.flat()) {
      const s = -u[1] * (p[0] - a2[0]) + u[0] * (p[1] - a2[1]);
      if (s > 1e-7 * scale) pos++; else if (s < -1e-7 * scale) neg++;
    }
    if (pos && neg) fail(t('model.kernel.profile_crosses_axis'));
    const side = neg ? -1 : 1, n2 = [-u[1] * side, u[0] * side];
    const U3 = V.add(V.mul(frame.x, u[0]), V.mul(frame.y, u[1])), N3 = V.add(V.mul(frame.x, n2[0]), V.mul(frame.y, n2[1]));
    const A = V.toWorld(frame, ...a2);
    ctx.axes.set(f.id, { o: A, d: U3 });
    // the profile in (r, z): r from the axis, z along it; then each loop counter-clockwise there with the material on its left
    const rz = (q) => { const d = [q[0] - a2[0], q[1] - a2[1]]; return [Math.max(0, d[0] * n2[0] + d[1] * n2[1]), d[0] * u[0] + d[1] * u[1]]; };
    const rzc = (q) => { const d = [q[0] - a2[0], q[1] - a2[1]]; return [d[0] * n2[0] + d[1] * n2[1], d[0] * u[0] + d[1] * u[1]]; };
    const loops = pc.loops.map((l) => ({
      poly: l.poly.map(rz),
      // a whole circle is two half arcs (a torus's two halves keep the circle's name)
      segs: l.segs.flatMap((s) => {
        if (s.type === 'circle') { const c = rzc(s.c), p = [c[0] + s.r, c[1]], q = [c[0] - s.r, c[1]]; return [{ id: s.id, type: 'arc', a: p, b: q, c, r: s.r, mid: [c[0], c[1] + s.r] }, { id: s.id, type: 'arc', a: q, b: p, c, r: s.r, mid: [c[0], c[1] - s.r] }]; }
        return [{ ...s, a: rz(s.a), b: rz(s.b), ...(s.type === 'arc' ? { c: rzc(s.c), mid: rz(s.mid) } : {}) }];
      }),
    }));
    const angle = Math.abs(f.angle - 360) > 1e-9 ? f.angle * Math.PI / 180 : TAU;
    const tools = [];
    for (const g of orientLoops(loops)) {
      // a hole in the profile is a ring-shaped void of the same solid: every loop's faces go into one tool
      const polys = [g.outer, ...g.holes].map((loop) => loop.segs.map((s) => (s.type !== 'arc' ? { p: s.a, id: s.id } : { p: s.a, id: s.id, arc: { c: s.c, ccw: arcOf(s).sg > 0 } })));
      tools.push({ topo: revolved(polys, A, U3, N3, (i, li) => (typeof i === 'string' ? `${f.id}.${i}` : `${f.id}.side:${polys[li][i].id}`), { angle }), op: f.op });   // i18n-ignore: face names (identifiers)
    }
    ctx.candidates.set(f.id, sideCandidates(sk, pr.loops, frame, pr.curves, f.op, (a, b, eps) => {
      const d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d);
      if (Math.abs(d[0] * u[0] + d[1] * u[1]) > 1e-9 * l) return null;
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const up = insideLoops(pr.loops, [m[0] + u[0] * eps, m[1] + u[1] * eps]);
      const tt = (a[0] - a2[0]) * u[0] + (a[1] - a2[1]) * u[1];
      return { n: V.mul(U3, up ? -1 : 1), p: V.add(A, V.mul(U3, tt)) };
    }));
    return { tools };
  },

  hole(f, ctx) {
    const { sk, frame } = sketchOf(ctx, f.sketch);
    const pts = loosePoints(sk).filter((p) => !p.construction);
    if (!pts.length) fail(t('model.kernel.hole_points'));
    if (!(f.d > 0)) fail(t('model.kernel.hole_diameter_zero'));
    const thread = f.kind === 'tapped' ? ISO_COARSE[f.size] : null;
    if (f.kind === 'tapped' && !thread) fail(t('model.kernel.thread_size'));
    if (thread && f.modelled) throw new Refuse('thread_modelled');
    const sign = f.reverse ? 1 : -1;   // into the material = against the face's outward normal
    let depth = f.depth;
    if (f.through) {
      const rg = bodyRange(ctx, frame);
      if (!rg) fail(t('model.kernel.nothing_to_drill'));
      const margin = 1 + 0.01 * (rg[1] - rg[0]);
      depth = sign < 0 ? -rg[0] + margin : rg[1] + margin;
      if (depth <= margin) fail(t('model.kernel.nothing_to_drill_side'));
    }
    if (!(depth > 0)) fail(t('model.kernel.hole_depth_zero'));
    if (f.kind === 'cbore') {
      if (!(f.cboreD > f.d)) fail(t('model.kernel.cbore_wider'));
      if (!(f.cboreDepth > 0) || (!f.through && f.cboreDepth >= depth)) fail(t('model.kernel.cbore_shallower'));
    }
    if (f.kind === 'csink' && !(f.csinkD > f.d)) fail(t('model.kernel.csink_wider'));
    const r = (thread ? thread[2] : f.d) / 2, din = V.mul(frame.n, sign);   // a tapped hole is drilled at the tap drill's size
    // the hole's section in (radius, depth): one solid of revolution per point, its faces named as the mesh kernel names them
    let section;
    if (f.kind === 'cbore') section = [[0, 0, 'mouth'], [f.cboreD / 2, 0, 'cbore'], [f.cboreD / 2, f.cboreDepth, 'cfloor'], [r, f.cboreDepth, 'wall'], [r, depth, 'floor'], [0, depth, '']];
    else if (f.kind === 'csink') {
      const R = f.csinkD / 2, hc = (R - r) / Math.tan(f.csinkAngle * Math.PI / 360);
      if (!(hc > 0) || hc >= depth) throw new Refuse('csink_depth');
      section = [[0, 0, 'mouth'], [R, 0, 'csink'], [r, hc, 'wall'], [r, depth, 'floor'], [0, depth, '']];
    } else section = [[0, 0, 'mouth'], [r, 0, 'wall'], [r, depth, 'floor'], [0, depth, '']];
    const poly = section.map(([rr, z]) => ({ p: [rr, z] }));
    const tools = pts.map((p) => ({ topo: revolved(poly, V.toWorld(frame, p.x, p.y), din, frame.x, (i) => `${f.id}.${section[i][2]}:${p.id}`), op: 'cut' }));   // i18n-ignore: face names (identifiers)
    ctx.holeAxes.set(f.id, pts.map((p) => ({ o: V.toWorld(frame, p.x, p.y), d: V.mul(frame.n, -sign) })));
    if (thread) {
      // the thread is cosmetic, as the mesh kernel draws it (dashed circles, the callout on the drawing)
      ctx.threads.set(f.id, { callout: holeCallout(f), modelled: false,
        list: pts.map((p) => ({ o: V.toWorld(frame, p.x, p.y), d: V.mul(frame.n, sign), r: thread[0] / 2, depth: f.threadDepth || (f.through ? depth - 1 : depth), r0: Math.min(thread[2], thread[0] - 1.082532 * thread[1]) / 2, r1: thread[0] / 2 })) });
    }
    return { tools, count: pts.length };
  },

  async lpattern(f, ctx) {
    const { d } = resolveDir(f.dir, ctx), dir = V.mul(d, f.reverse ? -1 : 1), at = (i) => V.translation(V.mul(dir, f.spacing * i));
    if (f.bodies?.length) return ctx.copies(f, at);
    const seeds = seedTools(f, ctx), tools = [];
    for (let i = 1; i < f.count; i++) for (const sd of seeds) tools.push({ ...sd, topo: moveTopo(sd.topo, at(i), `@${f.id}#${i}`) });
    return { tools };
  },
  async cpattern(f, ctx) {
    const { o, d } = resolveDir(f.axis, ctx), full = Math.abs(f.angle - 360) < 1e-9;
    const step = (full ? 360 / f.count : f.count > 1 ? f.angle / (f.count - 1) : 0) * (f.reverse ? -1 : 1), at = (i) => V.rotationAbout(o, d, step * i);
    if (f.bodies?.length) return ctx.copies(f, at);
    const seeds = seedTools(f, ctx), tools = [];
    for (let i = 1; i < f.count; i++) for (const sd of seeds) tools.push({ ...sd, topo: moveTopo(sd.topo, at(i), `@${f.id}#${i}`) });
    return { tools };
  },
  async mirror(f, ctx) {
    const frame = resolvePlane(f.plane, ctx), M4 = V.reflection(frame.o, frame.n);
    if (f.seeds === 'body') return ctx.mirrored(f, M4);
    return { tools: seedTools(f, ctx).map((sd) => ({ ...sd, topo: moveTopo(sd.topo, M4, `@${f.id}#m`) })) };
  },
};

function seedTools(f, ctx) {
  if (!f.seeds.length) fail(t('model.kernel.choose_seeds'));
  const out = [];
  for (const id of f.seeds) {
    const tl = ctx.tools.get(id), g = ctx.part.features.find((x) => x.id === id);
    if (!tl) fail(g ? t('model.kernel.seed_no_solid', { name: g.name }) : t('model.kernel.seed_no_solid_gone'));
    if (tl.some((x) => !x.topo)) throw new Refuse('seed_swept');   // a sweep's or a loft's solid lives in the smlib engine only: not copied
    out.push(...tl);
  }
  if (!out.length) fail(t('model.kernel.seeds_no_solid'));
  return out;
}

/** The engine's own refusals and failures → Fallback (the code the page words), anything else passes through. */
function refused(f, e) {
  if (e instanceof Fallback || e instanceof FeatureError) return e;
  if (e instanceof Refuse) return new Fallback(f.id, e.why, e.vars);
  if (e && typeof e.why === 'string' && !e.code) return new Fallback(f.id, e.why, e.vars || {});   // convert.js Refused
  if (e && typeof e.code === 'string' && e.code.startsWith('krn.err.')) {
    const v = e.vars || {}, why = e.code === 'krn.err.not_exact' ? (v.why || 'not_exact') : e.code === 'krn.err.failed' ? String(v.cause || 'failed').replace(/^nurbs\.err\./, '') : e.code === 'krn.err.unsupported' ? 'unsupported' : e.code.slice(8);
    return new Fallback(f.id, why, { ...(v.vars || {}), ...(v.cap ? { cap: v.cap } : {}), ...(v.status !== undefined ? { status: v.status } : {}) });
  }
  return e;
}
const boxesApart = (a, b, eps) => a.min[0] > b.max[0] + eps || b.min[0] > a.max[0] + eps || a.min[1] > b.max[1] + eps || b.min[1] > a.max[1] + eps || a.min[2] > b.max[2] + eps || b.min[2] > a.max[2] + eps;

export async function buildExact(part, K, opts = {}) {
  try { return await build(part, K, opts); } catch (e) {
    // a checkpoint's solid is gone (the smlib engine lost its solids): everything is built again from the first feature, once
    if (e && e.code === 'krn.err.handle' && CP.list.length) { clearCheckpoints(); return build(part, K, opts); }
    throw e;
  }
}

async function build(part, K, { upTo = null, progress = null, mesh: wantMesh = true, tol = null, checkpoints = true } = {}) {
  const t0 = performance.now(), E = K.reg.get('nurbs'), N = K.N;
  let S = K.reg.get('smlib'), body = null;   // body = { engine: 'nurbs' | 'smlib', h }
  if (S && !S.loaded) S = null;
  if (CP.K !== K) { clearCheckpoints(); CP.K = K; }
  let box = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  const grow = (b, pad = 0) => { for (let k = 0; k < 3; k++) { box.min[k] = Math.min(box.min[k], b.min[k] - pad); box.max[k] = Math.max(box.max[k], b.max[k] + pad); } };
  const ctx = {
    part, results: new Map(), frames: new Map(), candidates: new Map(), axes: new Map(), holeAxes: new Map(), tools: new Map(), refGeom: new Map(), threads: new Map(),
    hasBody: () => !!body, bodyBox: () => box,
  };
  let alias = new Map();   // an smlib face's stored name → the name PartCraft knows it by
  const notes = [];
  const pcName = (base) => { const n = alias.get(base); if (n !== undefined) return n; const s = stripSmlib(base); return alias.get(s) ?? s; };
  const engOf = (b) => (b.engine === 'smlib' ? S : E);
  /** Free a solid this build made, unless a checkpoint still names it. */
  const drop = (b) => { if (b && !CP.held.has(b.h)) dispose(K, b); };
  let start = null;   // the body as the feature being built found it (restored when the feature turns out to be a mistake)
  const setBody = (nb) => { if (body && body !== start && (!nb || nb.h !== body.h)) drop(body); body = nb; };

  const topoToNurbs = (topo, name = 'tool') => E.importSolid({ format: 'krn-solid', v: 1, name, 'krn.topo': topo }, { require: 'exact', measure: false }).solid;
  const topoToSmlib = (topo, name = 'tool') => S.importSolid({ format: 'krn-solid', v: 1, name, 'krn.smlib': { v: 1, vertices: topo.vertices, edges: topo.edges.map(({ c, t: tt, v }) => ({ c, t: tt, v })), faces: topo.faces.map(({ name: nm, aka, s, out, loops }) => ({ name: nm, ...(aka ? { aka } : {}), s, out, loops })) } }, { measure: false }).solid;
  const nurbsTopo = (h) => { const d = E.exportSolid(h, { as: ['krn.topo'] }); if (!d['krn.topo']) throw new Refuse((d.notes && d.notes['krn.topo']) || 'no_topology'); return d['krn.topo']; };
  /** The body in the smlib engine (handed over as exact topology), loading the engine on first use. */
  async function inSmlib() {
    if (!S) S = await K.smlib();
    if (!body || body.engine === 'smlib') return;
    const r = await K.reg.transfer(body.h, 'smlib', { prefer: ['krn.nurbs'] });
    if (r.via !== 'krn.nurbs') { dispose(K, { engine: 'smlib', h: r.solid }); throw new Refuse('handover', { via: r.via }); }
    setBody({ engine: 'smlib', h: r.solid });
  }
  /** One Boolean of the body with a tool (plain topology), in the engine that holds the body. → false when nothing is left. */
  function bool(f, r, topo, op) {
    const en = engOf(body), tool = { engine: body.engine, h: body.engine === 'smlib' ? topoToSmlib(topo) : topoToNurbs(topo) };
    let out;
    try {
      out = body.engine === 'smlib' ? en.boolean(body.h, tool.h, OPS[op], { measure: false }) : en.boolean(body.h, tool.h, OPS[op], { require: 'exact', display: false });
    } catch (e) {
      drop(tool);
      const cause = e && e.vars && e.vars.cause;
      if (cause === 'nurbs.err.bool_empty' || cause === 'bool_empty') { if (op === 'add') throw e; r.warning = t('model.kernel.nothing_left'); setBody(null); return false; }
      throw e;
    }
    drop(tool);
    setBody({ engine: body.engine, h: out.solid });
    return true;
  }
  async function apply(f, r, tools) {
    let i = 0;
    while (i < tools.length) {
      const tl = tools[i];
      if (tl.engine === 'smlib') await inSmlib();
      if (tl.h) {
        // a solid made in the smlib engine (a sweep, a loft): joined there as it is, never taken out and put back
        if (!body) { if (tl.op !== 'add') fail(t(tl.op === 'intersect' ? 'model.kernel.nothing_to_intersect' : 'model.kernel.nothing_to_cut')); setBody({ engine: 'smlib', h: tl.h }); grow(tl.box); i++; continue; }
        let out;
        try { out = S.boolean(body.h, tl.h, OPS[tl.op], { measure: false }); }
        catch (e) { dispose(K, { engine: 'smlib', h: tl.h }); const cause = e && e.vars && e.vars.cause; if (cause === 'bool_empty' && tl.op !== 'add') { r.warning = t('model.kernel.nothing_left'); setBody(null); i++; continue; } throw e; }
        dispose(K, { engine: 'smlib', h: tl.h });
        setBody({ engine: 'smlib', h: out.solid });
        if (tl.op === 'add') grow(tl.box);
        i++;
        continue;
      }
      if (!body) {
        if (tl.op !== 'add') fail(t(tl.op === 'intersect' ? 'model.kernel.nothing_to_intersect' : 'model.kernel.nothing_to_cut'));
        setBody(tl.engine === 'smlib' ? { engine: 'smlib', h: topoToSmlib(tl.topo, f.id) } : { engine: 'nurbs', h: topoToNurbs(tl.topo, f.id) });
        grow(tl.topo.box); i++;
        continue;
      }
      // a run of tools of one kind whose boxes are clear of each other is ONE tool of several shells: one Boolean, the same solid
      // (the nurbs engine; a body in smlib takes them one at a time)
      let j = i + 1;
      if (body.engine === 'nurbs' && (tl.op === 'add' || tl.op === 'cut') && tl.engine !== 'smlib') {
        const eps = 1e-6 * Math.max(1, V.len(V.sub(box.max, box.min)));
        while (j < tools.length && tools[j].op === tl.op && tools[j].engine !== 'smlib' && tools.slice(i, j).every((o) => boxesApart(o.topo.box, tools[j].topo.box, eps))) j++;
      }
      const run = tools.slice(i, j);
      let done = false;
      if (run.length > 1) {
        const before = body;
        try { done = true; if (!bool(f, r, mergeTopo(run.map((x) => x.topo)), tl.op)) { i = j; continue; } }
        catch (e) { if (e && e.code === 'krn.err.handle') throw e; done = false; if (body !== before) setBody(before); }   // the engine refused the batch: one at a time, as before
      }
      if (!done) for (const x of run) { if (!body) fail(t('model.kernel.nothing_to_cut')); if (!bool(f, r, x.topo, x.op)) break; }
      if (tl.op === 'add') for (const x of run) grow(x.topo.box);
      i = j;
    }
  }

  /** The body's rows with PartCraft's names: faces [{ row, name, aka, index }], edges [{ row, faces: [nameA, nameB], key, at, index }]. */
  function rows() {
    const en = engOf(body), smlib = body.engine === 'smlib';
    const F = en.faces(body.h).faces, Eg = en.edges(body.h).edges;
    const nm = (x) => (smlib ? pcName(x.base ?? x.name) : x.base ?? x.name);
    const faces = F.map((x, i) => ({ row: x, name: nm(x), aka: (x.aka || []).map((a) => (smlib ? pcName(a) : a)), index: x.index ?? i }));
    const nameOf = new Map(F.map((x, i) => [x.name, faces[i].name])), byRow = new Map(F.map((x, i) => [x.name, faces[i]]));
    const edges = Eg.map((x, i) => { const fs = x.faces.map((n) => nameOf.get(n) ?? n).sort(); return { row: x, faces: fs, key: fs.join('|'), at: x.at, index: x.index ?? i, base: x.faces.map((n) => (byRow.get(n) || {}).row?.base ?? n), of: x.faces.map((n) => byRow.get(n)) }; });
    return { faces, edges };
  }
  /** The face a FaceRef means now: its name, or a name it absorbed; nearest the reference's point. → the row, or null. */
  function resolveFace(R, ref) {
    let best = null, bd = Infinity;
    for (const pass of [0, 1]) {
      for (const fc of R.faces) {
        if (pass ? !fc.aka.includes(ref.name) : fc.name !== ref.name) continue;
        const d = ref.at ? V.len(V.sub(fc.row.at, ref.at)) : 0;
        if (d < bd) { bd = d; best = fc; }
      }
      if (best) return best;
    }
    return null;
  }
  /** The edge an EdgeRef means now: between faces that carry (or absorbed) its two names; nearest its point. */
  function resolveEdge(R, ref) {
    const [a, b] = ref.faces, has = (fc, n) => fc && (fc.name === n || fc.aka.includes(n));
    let best = null, bd = Infinity, exact = false;
    for (const e of R.edges) {
      const [p, q] = e.of;
      if (!((has(p, a) && has(q, b)) || (has(p, b) && has(q, a)))) continue;
      const ex = (p.name === a && q.name === b) || (p.name === b && q.name === a), d = ref.at ? V.len(V.sub(e.at, ref.at)) : 0;
      if ((ex && !exact) || (ex === exact && d < bd)) { bd = d; best = e; exact = ex; }
    }
    return best;
  }
  ctx.pointOf = (ref) => {
    if (ref.kind === 'fixed') return [...ref.p];
    if (ref.kind === 'ref') { const q = ctx.refGeom.get(ref.feature); if (!q || q.kind !== 'point') fail(t('model.kernel.point_feature_not_built')); return q.p; }
    if (ref.kind === 'sketch') { const fr = ctx.frames.get(ref.sketch), sf = part.features.find((x) => x.id === ref.sketch); if (!fr || !sf) fail(t('model.kernel.point_sketch_not_built')); const q = ref.entity === 'O' ? [0, 0] : pointXY(sf.sketch, ref.entity); return V.toWorld(fr, q[0], q[1]); }
    if (ref.kind === 'vertex') {
      if (!body) fail(t('model.brep_design.edge_gone_no_body'));
      const e = resolveEdge(rows(), ref.edge);
      if (!e) fail(t('model.brep_design.edge_gone', { a: ref.edge.faces[0], b: ref.edge.faces[1] }));
      return V.len(V.sub(e.row.a, ref.p)) <= V.len(V.sub(e.row.b, ref.p)) ? e.row.a : e.row.b;
    }
    throw new Refuse('point_ref');
  };
  /** What a long prism and the body share (up to next): the faces of that solid with the points of their edges. */
  ctx.common = async (parts) => {
    const out = [];
    for (const topo of parts) {
      const en = engOf(body), tool = { engine: body.engine, h: body.engine === 'smlib' ? topoToSmlib(topo) : topoToNurbs(topo) };
      let hit = null;
      try { hit = body.engine === 'smlib' ? en.boolean(body.h, tool.h, 'intersect', { measure: false, aka: false }) : en.boolean(body.h, tool.h, 'intersect', { require: 'exact', display: false }); }
      catch (e) { const cause = e && e.vars && e.vars.cause; if (cause !== 'nurbs.err.bool_empty' && cause !== 'bool_empty') { drop(tool); throw e; } }
      drop(tool);
      if (!hit) continue;
      const F = en.faces(hit.solid).faces, Eg = en.edges(hit.solid).edges, smlib = body.engine === 'smlib';
      for (const x of F) out.push({ name: smlib ? pcName(x.base ?? x.name) : x.base ?? x.name, row: x, ts: Eg.filter((e) => e.faces.includes(x.name)).flatMap((e) => [e.a, e.b, e.at]) });
      dispose(K, { engine: body.engine, h: hit.solid });
    }
    return { faces: out };
  };
  /** A prism cut back to a slab (both plain topology; exact, on the nurbs engine) → plain topology. */
  ctx.clipped = async (topo, slab) => {
    const a = topoToNurbs(topo), b = topoToNurbs(slab);
    let r;
    try { r = E.boolean(a, b, 'intersect', { require: 'exact', display: false }); } finally { E.dispose(a); E.dispose(b); }
    try { const tp = nurbsTopo(r.solid); return { ...tp, box: boxOfTopo(tp) }; } finally { E.dispose(r.solid); }
  };
  /** Copies of the whole body under matrixOf(i), joined to it (a pattern of the body). The copies are part of the ONE solid. */
  ctx.copies = async (f, matrixOf) => {
    if (!body) fail(t('model.kernel.nothing_to_mirror'));
    const en = engOf(body), seed = body;
    for (let i = 1; i < f.count; i++) {
      const cp = en.transform(seed.h, rowMajor(matrixOf(i)), { suffix: `@${f.id}#${i}`, measure: false });   // i18n-ignore: a face-name suffix (identifier)
      let out;
      try { out = body.engine === 'smlib' ? en.boolean(body.h, cp.solid, 'union', { measure: false }) : en.boolean(body.h, cp.solid, 'union', { require: 'exact', display: false }); } finally { dispose(K, { engine: body.engine, h: cp.solid }); }
      const keep = body === seed;
      if (keep) { const s0 = start; start = body; setBody({ engine: body.engine, h: out.solid }); start = s0; } else setBody({ engine: body.engine, h: out.solid });
    }
    if (seed !== body && seed !== start) drop(seed);
    const b0 = { min: box.min.slice(), max: box.max.slice() };
    for (let i = 1; i < f.count; i++) { const M4 = matrixOf(i); for (const x of [b0.min[0], b0.max[0]]) for (const y of [b0.min[1], b0.max[1]]) for (const z of [b0.min[2], b0.max[2]]) { const p = V.applyMat(M4, [x, y, z]); grow({ min: p, max: p }); } }
    notes.push({ feature: f.id, note: 'body_copies_one_solid' });
    return { count: f.count };
  };
  /** The body joined to its mirror image (the contract's transform with a reflection). */
  ctx.mirrored = async (f, M4) => {
    if (!body) fail(t('model.kernel.nothing_to_mirror'));
    const en = engOf(body), cp = en.transform(body.h, rowMajor(M4), { suffix: `@${f.id}#m`, measure: false });   // i18n-ignore: a face-name suffix (identifier)
    let out;
    try { out = body.engine === 'smlib' ? en.boolean(body.h, cp.solid, 'union', { measure: false }) : en.boolean(body.h, cp.solid, 'union', { require: 'exact', display: false }); } finally { dispose(K, { engine: body.engine, h: cp.solid }); }
    setBody({ engine: body.engine, h: out.solid });
    const b0 = { min: box.min.slice(), max: box.max.slice() };
    for (const x of [b0.min[0], b0.max[0]]) for (const y of [b0.min[1], b0.max[1]]) for (const z of [b0.min[2], b0.max[2]]) { const p = V.applyMat(M4, [x, y, z]); grow({ min: p, max: p }); }
    return {};
  };

  /** New faces a feature made in smlib get PartCraft's names (brep.js: .blend:<k>, .bevel:<k>, .corner:<c>, <face>~<shell>). */
  function nameNew(f, picked) {
    const pre = f.id + '.';
    let extra = picked ? picked.length : 0, corner = 0, rim = 0;
    for (const x of S.faces(body.h).faces) {
      const base = x.base ?? stripSmlib(x.name);
      if (alias.has(base) || !base.startsWith(pre)) continue;
      const rest = base.slice(pre.length);
      let nm = null;
      if (rest.startsWith('fillet:') || rest.startsWith('chamfer:')) {
        const pair = rest.slice(rest.indexOf(':') + 1), k = picked.findIndex((p) => pair === p.base[0] + '|' + p.base[1] || pair === p.base[1] + '|' + p.base[0]);
        nm = `${f.id}.${f.type === 'fillet' ? 'blend' : 'bevel'}:${k >= 0 ? k : extra++}`;   // i18n-ignore: a face name (identifier)
      } else if (rest.startsWith('corner:')) nm = `${f.id}.corner:${corner++}`;   // i18n-ignore: a face name (identifier)
      else if (rest.startsWith('inner:') || rest.startsWith('outer:')) nm = `${pcName(rest.slice(6))}~${f.id}`;
      else if (rest.startsWith('rim:')) nm = pcName(rest.slice(4));   // what is left of an opened face keeps that face's name (as on the mesh kernel)
      else if (rest.startsWith('rim#')) nm = `${f.id}.rim:${rim++}`;   // i18n-ignore: a face name (identifier)
      if (nm) alias.set(base, nm);
    }
  }

  const BODY = {
    async fillet(f) { return edgeFeature(f, 'fillet'); },
    async chamfer(f) { return f.mode === 'two' || f.mode === 'angle' ? wedgeChamfer(f) : edgeFeature(f, 'chamfer'); },
    async shell(f) {
      if (!body) fail(t('model.brep.no_body_shell'));
      if (!(f.t > 0)) fail(t('model.brep.wall_positive'));
      if (!f.faces.length) fail(t('model.brep.shell_pick_faces'));
      await inSmlib();
      const R = rows();
      const open = f.faces.map((ref) => { const fc = resolveFace(R, ref); if (!fc) fail(t('model.brep.shell_face_gone', { face: ref.name })); return fc.index; });
      const out = S.feature('shell', body.h, { open, thickness: f.outward ? -f.t : f.t, name: f.id }, { measure: false });
      if (out.reseamed) notes.push({ feature: f.id, note: 'shell_reseamed', n: out.reseamed });
      setBody({ engine: 'smlib', h: out.solid });
      if (f.outward) grow(box, f.t);
      nameNew(f, null);
      return {};
    },
    async draft(f) {
      if (!body) fail(t('model.brep_design.no_body_draft'));
      if (!f.faces.length) fail(t('model.brep_design.draft_pick_faces'));
      if (!(Math.abs(f.angle) > 0)) fail(t('model.brep_design.draft_angle_zero'));
      const neutral = resolvePlane(f.neutral, ctx), pull = f.pull ? V.norm(resolveDir(f.pull, ctx).d) : neutral.n, a = f.angle * Math.PI / 180;
      const R = rows(), smlib = body.engine === 'smlib';
      // the body's own exact topology; its faces are in the rows' order
      const topo = smlib ? S.exportSolid(body.h, { as: ['krn.smlib'] })['krn.smlib'] : nurbsTopo(body.h);
      const newPlane = new Map(), newName = new Map();
      f.faces.forEach((ref, i) => {
        const fc = resolveFace(R, ref);
        if (!fc) fail(t('model.brep_design.draft_face_gone', { face: ref.name }));
        if (newPlane.has(fc.index)) return;
        if (fc.row.type !== 'plane') { if (['cylinder', 'cone'].includes(fc.row.type)) throw new Refuse('draft_curved'); fail(t('kernel.mesh.draft_flat')); }
        const n = fc.row.n, np = V.sub(n, V.mul(pull, V.dot(n, pull)));
        if (V.len(np) < 1e-9) fail(t('model.brep_design.draft_neutral', { face: ref.name }));
        // the new normal: the face's direction square to the pull, leaned by the angle towards the pull (kernel.js draftTools: the same rule)
        const n2 = V.norm(V.add(V.mul(V.norm(np), Math.cos(a)), V.mul(pull, Math.sin(a))));
        // the hinge: where the face's plane meets the neutral plane
        const m = neutral.n, d1 = V.dot(fc.row.o, n), d2 = V.dot(neutral.o, m), nm = V.dot(n, m), den = 1 - nm * nm;
        if (Math.abs(den) < 1e-12) fail(t('model.brep_design.draft_neutral', { face: ref.name }));
        const q = V.add(V.mul(n, (d1 - d2 * nm) / den), V.mul(m, (d2 - d1 * nm) / den));
        newPlane.set(fc.index, { n: n2, d: V.dot(q, n2), o: q });
        newName.set(fc.index, `${f.id}.draft:${i}`);   // i18n-ignore: a face name (identifier)
      });
      const moved = draftTopo(topo, newPlane);
      for (const [k, nm] of newName) { if (smlib) alias.set(nm, nm); moved.faces[k] = { ...moved.faces[k], name: nm }; delete moved.faces[k].aka; }
      setBody(smlib ? { engine: 'smlib', h: topoToSmlib(moved, f.id) } : { engine: 'nurbs', h: topoToNurbs(moved, f.id) });
      box = boxOfTopo(moved);
      return {};
    },
    async sweep(f) { return sweepFeature(f); },
    async loft(f) { return loftFeature(f); },
  };
  async function edgeFeature(f, kind) {
    if (!body) fail(t(kind === 'fillet' ? 'model.brep.no_body_round' : 'model.brep.no_body_chamfer'));
    const size = kind === 'fillet' ? f.r : f.d;
    if (!(size > 0)) fail(t(kind === 'fillet' ? 'model.brep.radius_positive' : 'model.brep.distance_positive'));
    if (!f.edges.length) fail(t('model.brep.pick_edges'));
    const variable = kind === 'fillet' && typeof f.r2 === 'number';
    if (variable && !(f.r2 > 0)) fail(t('model.brep.radius_positive'));
    await inSmlib();
    const R = rows(), picked = [], seen = new Set();
    for (const ref of f.edges) {
      const e = resolveEdge(R, ref);
      if (!e) fail(t(kind === 'fillet' ? 'model.brep.round_edge_gone' : 'model.brep.chamfer_edge_gone', { a: ref.faces[0], b: ref.faces[1] }));
      if (seen.has(e.index)) continue;
      seen.add(e.index); picked.push(e);
    }
    // a radius that changes along the edge: the kernel's own variable-radius round, from r at the edge's start to r2 at its end
    // (the kernel's edge direction; Flip swaps the two). Its faces are splines: the part is reported approximate.
    const args = kind === 'fillet' ? (variable ? { radius: f.flip ? f.r2 : f.r, radius2: f.flip ? f.r : f.r2 } : { radius: size }) : { distance: size };
    const out = S.feature(kind, body.h, { edges: picked.map((p) => p.index), ...args, chain: !variable, name: f.id }, { measure: false });
    if (variable) notes.push({ feature: f.id, note: 'fillet_variable_spline' });
    setBody({ engine: 'smlib', h: out.solid });
    nameNew(f, picked);
    return { count: picked.length };
  }
  /**
   * A chamfer with two distances (or a distance and an angle): a wedge cut along a STRAIGHT edge between two FLAT faces, exact.
   * The wedge runs a little past both ends of the edge, which is right only where the body ends there (every other face at an end
   * faces away along the edge): anything else is refused, not approximated.
   */
  async function wedgeChamfer(f) {
    if (!body) fail(t('model.brep.no_body_chamfer'));
    if (!(f.d > 0)) fail(t('model.brep.distance_positive'));
    if (f.mode === 'two' && !(f.d2 > 0)) fail(t('model.brep.d2_positive'));
    if (f.mode === 'angle' && !(f.angle > 0 && f.angle < 90)) fail(t('model.brep.chamfer_angle'));
    if (!f.edges.length) fail(t('model.brep.pick_edges'));
    const R = rows(), tools = [], seen = new Set();
    const size = Math.max(1, V.len(V.sub(box.max, box.min)));
    f.edges.forEach((ref, k) => {
      const e = resolveEdge(R, ref);
      if (!e) fail(t('model.brep.chamfer_edge_gone', { a: ref.faces[0], b: ref.faces[1] }));
      if (seen.has(e.index)) return;
      seen.add(e.index);
      const [fa, fb] = e.of;
      if (e.row.type !== 'line' || !fa || !fb || fa.row.type !== 'plane' || fb.row.type !== 'plane') throw new Refuse('chamfer_mode');
      // the face the first distance is measured on: faces[0] of the reference (sorted), or faces[1] when flipped (brep.js: the same rule)
      const first = [...ref.faces].sort()[f.flip ? 1 : 0], one = fa.name === first || fa.aka.includes(first) ? fa : fb, two = one === fa ? fb : fa;
      const d1 = f.d, d2 = f.mode === 'two' ? f.d2 : f.d * Math.tan(f.angle * Math.PI / 180);
      const dir = V.norm(V.sub(e.row.b, e.row.a)), L = V.len(V.sub(e.row.b, e.row.a));
      // in each face, the direction from the edge into the face (square to the edge, in the face's plane, away from the other face)
      const into = (fc, other) => { let w = V.norm(V.cross(fc.row.n, dir)); if (V.dot(w, other.row.n) > 0) w = V.mul(w, -1); return w; };
      const w1 = into(one, two), w2 = into(two, one);
      // free ends only: every other face at an end vertex must face away along the edge
      for (const [end, away] of [[e.row.a, V.mul(dir, -1)], [e.row.b, dir]]) {
        for (const fc of R.faces) {
          if (fc === fa || fc === fb) continue;
          const touches = R.edges.some((x) => x.of.includes(fc) && (V.len(V.sub(x.row.a, end)) <= 1e-9 * size || V.len(V.sub(x.row.b, end)) <= 1e-9 * size));
          if (touches && !(fc.row.type === 'plane' && V.dot(fc.row.n, away) > 1e-9)) throw new Refuse('chamfer_mode', { why: 'end' });
        }
      }
      // the wedge's triangle in a frame whose normal runs along the edge: the corner, d1 along the first face, d2 along the second
      const m = 0.02 * L + 1e-3 * size, y0 = V.cross(dir, w1), fr = frameOf(V.sub(e.row.a, V.mul(dir, m)), w1, y0);
      const P = [[0, 0], [d1, 0], [V.dot(w2, w1) * d2, V.dot(w2, y0) * d2]];
      if (P[2][1] < 0) { P[2] = [P[2][0], P[2][1]]; }
      const ccw = (P[1][0] - P[0][0]) * (P[2][1] - P[0][1]) - (P[1][1] - P[0][1]) * (P[2][0] - P[0][0]) > 0, pts = ccw ? P : [P[0], P[2], P[1]];
      const ids = ccw ? ['leg1', 'bevel', 'leg2'] : ['leg2', 'bevel', 'leg1'];
      const segs = pts.map((p, i) => ({ type: 'line', a: p, b: pts[(i + 1) % 3], id: ids[i] }));
      tools.push({ topo: prism({ outer: { segs, circleCcw: true }, holes: [] }, fr, 0, L + 2 * m, (kind, sg) => (kind === 'side' && sg.id === 'bevel' ? `${f.id}.bevel:${k}` : `${f.id}.wedge${k}.${kind}${sg ? ':' + sg.id : ''}`)), op: 'cut' });   // i18n-ignore: face names (identifiers)
    });
    const r = {};
    await apply(f, r, tools);
    if (body && body.engine === 'smlib') for (let k = 0; k < f.edges.length; k++) alias.set(`${f.id}.bevel:${k}`, `${f.id}.bevel:${k}`);   // i18n-ignore: a face name (identifier)
    return { count: tools.length, ...(r.warning ? { warning: r.warning } : {}) };
  }

  /** A solid made in the smlib engine as a tool: it stays there (its handle), its faces get PartCraft's names through `alias`. */
  function smlibTool(h, op, rename) {
    for (const row of S.faces(h).faces) alias.set(row.base ?? row.name, rename(row.base ?? row.name, row));
    return { engine: 'smlib', op, h, box: boxOfTopo(S.topology(h)) };
  }

  /**
   * Sweep: a sketch profile along a path of lines and arcs in one plane, the profile square to the path at its start (the kernel's
   * planar-path sweep; corners of the path are mitred). The kernel carries the profile by the centre of its bounding box. So that
   * the solid is where the sketch is, the path handed over is the sketch's path moved by an EXACT rule: its parallel curve in its
   * own plane at the centre's distance to the side (lines moved sideways, arcs with a larger or smaller radius about the same
   * centres, corners mitred), lifted by the centre's height above the plane. A profile carried along that curve by its centre
   * sweeps exactly what the same profile sweeps along the sketch's path.
   */
  async function sweepFeature(f) {
    const { sk, frame } = sketchOf(ctx, f.sketch);
    const pc = profileCurves(sk);
    if (pc.error) fail(t('model.brep_design.sweep_profile_error', { why: pc.error[0].toLowerCase() + pc.error.slice(1) }));
    if (!pc.loops.length) fail(t('model.brep_design.sweep_no_loop'));
    if (f.path.some((it) => it.sketch === f.sketch)) fail(t('model.brep_design.sweep_path_same_sketch'));
    if (!OPS[f.op]) throw new Refuse('new_body');
    if (Math.abs((f.scale ?? 1) - 1) > 1e-12) throw new Refuse('sweep_scale');
    if (f.orient === 'guide' || f.orient === 'fixed') throw new Refuse('sweep_orient', { orient: f.orient });
    const path = pathOf(f.path, f.name);
    // the profile sits at one end of the path
    const sc = Math.max(1, V.len(V.sub(path.end, path.start))), off = (p) => Math.abs(V.dot(V.sub(p, frame.o), frame.n));
    let segs = path.segs;
    if (off(path.start) > 1e-6 * sc) {
      if (off(path.end) > 1e-6 * sc) fail(t('model.brep_design.sweep_profile_at_end'));
      segs = segs.slice().reverse().map((s) => (s.kind === 'line' ? { kind: 'line', a: s.b, b: s.a } : { ...s, a: s.b, b: s.a, ccw: !s.ccw }));
    }
    const P0 = segs[0].a, t0 = startTangent(segs[0], path.n);
    if (Math.abs(Math.abs(V.dot(t0, frame.n)) - 1) > 1e-9) throw new Refuse('sweep_oblique');
    if (f.orient === 'binormal') { const bn = f.binormal ? V.norm(resolveDir(f.binormal, ctx).d) : fail(t('model.brep_design.sweep_pick_binormal')); if (path.n && Math.abs(Math.abs(V.dot(bn, path.n)) - 1) > 1e-9) throw new Refuse('sweep_orient', { orient: 'binormal' }); }
    const groups = orientLoops(pc.loops), tools = [];
    await inSmlib();
    for (const g of groups) {
      const loops = [g.outer, ...g.holes], prof = loops.flatMap((l) => curves3(l.segs, frame, l.circleCcw)), flat = loops.flatMap((l) => l.segs);
      const bb = curveBox(prof), C = V.mul(V.add(bb.min, bb.max), 0.5), dC = V.sub(C, P0);
      if (Math.abs(V.dot(dC, t0)) > 1e-9 * sc) throw new Refuse('sweep_anchor');   // the box's centre is not in the profile's plane
      // the path's plane: its own when it has one (an arc, or lines that turn), else any plane through the line
      const B = path.n || V.norm(Math.abs(V.dot(dC, dC)) > 1e-18 * sc * sc && V.len(V.cross(t0, dC)) > 1e-9 * sc ? V.cross(t0, dC) : V.cross(t0, Math.abs(t0[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]));
      const left = V.cross(B, t0), dn = V.dot(dC, left), db = V.dot(dC, B);
      const moved = offsetPath(segs, B, dn, sc).map((s) => (s.kind === 'line' ? { kind: 'line', a: V.add(s.a, V.mul(B, db)), b: V.add(s.b, V.mul(B, db)) } : { ...s, c: V.add(s.c, V.mul(B, db)) }));
      const made = S.feature('sweep', null, { profile: prof, path: moved, name: f.id }, { measure: false });
      // each side face is the face one profile curve sweeps: the face's own point, carried back along the path to the sketch
      const back = pullBack(segs, B, P0);
      tools.push(smlibTool(made.solid, f.op, (nm, row) => {
        const rest = nm.startsWith(f.id + '.') ? nm.slice(f.id.length + 1) : nm;
        if (rest === 'start' || rest === 'end') return `${f.id}.${rest}`;
        let best = null, bd = Infinity;
        for (const q of back(row.at)) { const p2 = V.toPlane(frame, q); for (const sg of flat) { const d = segDist(sg, p2); if (d < bd) { bd = d; best = sg; } } }
        return best && bd <= 1e-6 * sc ? `${f.id}.side:${best.id}` : `${f.id}.side:x${rest.replace(/\W/g, '')}`;   // i18n-ignore: face names (identifiers)
      }));
    }
    const r = {};
    ctx.tools.set(f.id, [{ op: f.op }]);
    await apply(f, r, tools);
    return r.warning ? { warning: r.warning } : {};
  }
  /** The path items as one chain of 3-D lines and arcs: { segs, start, end, n (the plane's unit normal, null for one straight line) }. */
  function pathOf(items, fname) {
    const raw = [];
    for (const it of items) {
      if (it.edge) throw new Refuse('sweep_path_edge');
      const { sk, frame } = sketchOf(ctx, it.sketch), want = it.entities ? new Set(it.entities) : null, W = (p) => V.toWorld(frame, p[0], p[1]);
      let n = 0;
      for (const e of sk.entities) {
        if (want ? !want.has(e.id) : e.construction || e.type === 'point') continue;
        if (e.type === 'line') raw.push({ kind: 'line', a: W(pointXY(sk, e.p1)), b: W(pointXY(sk, e.p2)) });
        else if (e.type === 'arc') { const c = pointXY(sk, e.c), s = pointXY(sk, e.s), en = pointXY(sk, e.e); raw.push({ kind: 'arc', a: W(s), b: W(en), c: W(c), r: Math.hypot(s[0] - c[0], s[1] - c[1]), nrm: frame.n }); }   // counter-clockwise about the sketch's normal from s to e
        else if (want || ['spline', 'circle', 'ellipse', 'conic'].includes(e.type)) throw new Refuse('sweep_path', { type: e.type });   // ORS4.20
        else continue;
        n++;
      }
      if (!n) fail(t('model.brep_design.path_none', { name: fname }));
    }
    const sc = Math.max(1, ...raw.flatMap((s) => [V.len(s.a), V.len(s.b)])), tolp = 1e-6 * sc, same = (p, q) => V.len(V.sub(p, q)) <= tolp;
    const degree = (p) => raw.reduce((k, s) => k + (same(s.a, p) ? 1 : 0) + (same(s.b, p) ? 1 : 0), 0);
    for (const s of raw) for (const p of [s.a, s.b]) if (degree(p) > 2) fail(t('model.brep_design.path_branch', { at: p.map((v) => +v.toFixed(3)).join(', ') }));
    let first = 0, rev = false;
    const free = [];
    raw.forEach((s, i) => { if (degree(s.a) === 1) free.push([i, false]); if (degree(s.b) === 1) free.push([i, true]); });
    if (!free.length) throw new Refuse('sweep_path_closed');
    [first, rev] = free[0];
    const flip = (s) => ({ ...s, a: s.b, b: s.a, ...(s.kind === 'arc' ? { nrm: V.mul(s.nrm, -1) } : {}) });
    const order = [rev ? flip(raw[first]) : raw[first]], used = new Set([first]);
    while (order.length < raw.length) {
      const tip = order[order.length - 1].b, k = raw.findIndex((s, i) => !used.has(i) && (same(s.a, tip) || same(s.b, tip)));
      if (k < 0) fail(t('model.brep_design.path_gap', { n: raw.length - order.length }));
      used.add(k); order.push(same(raw[k].a, tip) ? raw[k] : flip(raw[k]));
    }
    // one plane: an arc's own, or the plane two lines that turn span; every piece must lie in it
    let n = null;
    for (const s of order) if (s.kind === 'arc' && !n) n = V.norm(s.nrm);
    if (!n) for (let i = 0; i + 1 < order.length && !n; i++) { const c = V.cross(V.sub(order[i].b, order[i].a), V.sub(order[i + 1].b, order[i + 1].a)); if (V.len(c) > 1e-9 * sc * sc) n = V.norm(c); }
    if (n) for (const s of order) for (const p of [s.a, s.b, s.c].filter(Boolean)) if (Math.abs(V.dot(V.sub(p, order[0].a), n)) > 1e-7 * sc) throw new Refuse('sweep_path_plane');
    return { segs: order.map((s) => (s.kind === 'line' ? { kind: 'line', a: s.a, b: s.b } : { kind: 'arc', a: s.a, b: s.b, c: s.c, r: s.r, ccw: !n || V.dot(s.nrm, n) > 0 })), start: order[0].a, end: order[order.length - 1].b, n };
  }
  const startTangent = (s, B) => (s.kind === 'line' ? V.norm(V.sub(s.b, s.a)) : V.norm(V.mul(V.cross(B, V.sub(s.a, s.c)), s.ccw ? 1 : -1)));
  const endTangent = (s, B) => (s.kind === 'line' ? V.norm(V.sub(s.b, s.a)) : V.norm(V.mul(V.cross(B, V.sub(s.b, s.c)), s.ccw ? 1 : -1)));
  /** The path's parallel curve at distance d to its left (in its plane, B up) as the curves the engine takes. */
  function offsetPath(segs, B, d, sc) {
    const leftAt = (s, end) => V.cross(B, end ? endTangent(s, B) : startTangent(s, B));
    const pts = [];
    for (let i = 0; i <= segs.length; i++) {
      if (i === 0) { pts.push(V.add(segs[0].a, V.mul(leftAt(segs[0], false), d))); continue; }
      if (i === segs.length) { pts.push(V.add(segs[i - 1].b, V.mul(leftAt(segs[i - 1], true), d))); continue; }
      const n1 = leftAt(segs[i - 1], true), n2 = leftAt(segs[i], false), c = V.dot(n1, n2);
      if (Math.abs(c - 1) <= 1e-9 || d === 0) pts.push(V.add(segs[i].a, V.mul(n2, d)));
      else if (segs[i - 1].kind === 'line' && segs[i].kind === 'line' && 1 + c > 1e-9) pts.push(V.add(segs[i].a, V.mul(V.add(n1, n2), d / (1 + c))));
      else throw new Refuse('sweep_corner');
    }
    return segs.map((s, i) => {
      const a = pts[i], b = pts[i + 1];
      if (s.kind === 'line') { if (!(V.dot(V.sub(b, a), V.sub(s.b, s.a)) > 1e-12 * sc * sc)) throw new Refuse('sweep_offset'); return { kind: 'line', a, b }; }
      // the left normal points to the centre of a counter-clockwise arc: its radius shrinks by d there, grows on a clockwise one
      const r = s.r - (s.ccw ? d : -d);
      if (!(r > 1e-9 * sc)) throw new Refuse('sweep_offset');
      const x = V.norm(V.sub(a, s.c)), ax = s.ccw ? B : V.mul(B, -1), sweep = wrap(Math.atan2(V.dot(V.cross(V.sub(s.a, s.c), V.sub(s.b, s.c)), ax), V.dot(V.sub(s.a, s.c), V.sub(s.b, s.c)))) || TAU;
      return { kind: 'arc', c: s.c, x, y: V.cross(ax, x), r, t0: 0, t1: sweep };
    });
  }
  /** → back(X): where a point of the swept solid started in the profile's plane, once per piece of the path it may lie beside. */
  function pullBack(segs, B, P0) {
    const rot = (v, ang) => V.add(V.add(V.mul(v, Math.cos(ang)), V.mul(V.cross(B, v), Math.sin(ang))), V.mul(B, V.dot(B, v) * (1 - Math.cos(ang))));
    const poses = [];
    let turn = 0, prev = null;
    for (const s of segs) {
      const ts = startTangent(s, B);
      if (prev) turn += Math.atan2(V.dot(V.cross(prev, ts), B), V.dot(prev, ts));   // a mitred corner turns the profile at once
      poses.push({ s, turn });
      if (s.kind === 'arc') { const va = V.sub(s.a, s.c), vb = V.sub(s.b, s.c), ax = s.ccw ? 1 : -1, sw = wrap(ax * Math.atan2(V.dot(V.cross(va, vb), B), V.dot(va, vb))) || TAU; turn += ax * sw; }
      prev = endTangent(s, B);
    }
    return (X) => poses.map(({ s, turn: q }) => {
      let Y;
      if (s.kind === 'line') { const tt = V.norm(V.sub(s.b, s.a)); Y = V.sub(X, V.mul(tt, V.dot(V.sub(X, s.a), tt))); }
      else { const er = V.norm(V.sub(s.a, s.c)), w = V.sub(X, s.c), ang = Math.atan2(V.dot(w, V.cross(B, er)), V.dot(w, er)); Y = V.add(s.c, rot(w, -ang)); }
      return V.add(P0, rot(V.sub(Y, s.a), -q));
    });
  }

  /**
   * Loft: through sketch sections (one closed loop each), on the smlib engine's skin. Ruled = straight between neighbours;
   * smooth = a spline through the sections (two sections are the same either way). Each loop is turned the same way round and
   * started at the corner nearest the first loop's start. Not built: a point or a face as a section, guide rails.
   */
  async function loftFeature(f) {
    if (f.sections.length < 2) fail(t('model.brep_design.loft_two_sections'));
    if (f.rails && f.rails.length) throw new Refuse('loft_rails');
    if (!OPS[f.op]) throw new Refuse('new_body');
    const secs = f.sections.map((s) => {
      if (s.point) throw new Refuse('loft_point');
      if (s.face) throw new Refuse('loft_face');
      const { f: sf, sk, frame } = sketchOf(ctx, s.sketch), pc = profileCurves(sk);
      if (pc.error) fail(t('model.brep_design.loft_section_error', { name: sf.name, why: pc.error }));
      if (pc.loops.length !== 1) fail(t('model.brep_design.loft_loops', { name: sf.name, n: pc.loops.length }));
      const l = pc.loops[0], c2 = l.poly.reduce((a, p) => [a[0] + p[0] / l.poly.length, a[1] + p[1] / l.poly.length], [0, 0]);
      let ar = 0;
      for (let i = 0; i < l.poly.length; i++) { const p = l.poly[i], q = l.poly[(i + 1) % l.poly.length]; ar += p[0] * q[1] - q[0] * p[1]; }
      return { sf, frame, segs: l.segs, ccw: ar > 0, centre: V.toWorld(frame, c2[0], c2[1]) };
    });
    // every loop runs counter-clockwise about the way from the first section to the last
    let D = V.sub(secs[secs.length - 1].centre, secs[0].centre);
    if (V.len(D) < 1e-9) D = secs[0].frame.n;
    for (const s of secs) {
      const want = V.dot(s.frame.n, D) > 0;
      if (s.segs.length === 1 && s.segs[0].type === 'circle') { s.circleCcw = want; continue; }
      if (s.ccw !== want) s.segs = reverseSegs(s.segs);
    }
    const W = (s, p) => V.toWorld(s.frame, p[0], p[1]), first = secs[0].segs[0].type === 'circle' ? null : W(secs[0], secs[0].segs[0].a);
    const sections = secs.map((s, i) => {
      if (s.segs.length === 1 && s.segs[0].type === 'circle') {
        // a circle starts where the first section's own x direction points, so the sections do not twist against each other
        const sg = s.segs[0], n = V.mul(s.frame.n, s.circleCcw ? 1 : -1), ref = secs[0].frame.x, x = V.norm(V.sub(ref, V.mul(n, V.dot(ref, n))));
        return [{ kind: 'circle', c: W(s, sg.c), x, y: V.cross(n, x), r: sg.r }];
      }
      if (i && first) { let k = 0, bd = Infinity; s.segs.forEach((sg, j) => { const d = V.len(V.sub(W(s, sg.a), first)); if (d < bd) { bd = d; k = j; } }); s.segs = [...s.segs.slice(k), ...s.segs.slice(0, k)]; }
      return curves3(s.segs, s.frame);
    });
    await inSmlib();
    const degree = f.ruled ? 1 : Math.min(3, sections.length - 1);
    const made = S.feature('loft', null, { sections, degree, name: f.id }, { measure: false });
    const ids = secs[0].segs.map((sg) => sg.id);
    let extra = 0;
    const tools = [smlibTool(made.solid, f.op, (nm) => {
      const rest = nm.startsWith(f.id + '.') ? nm.slice(f.id.length + 1) : nm, m = /^side:(\d+)$/.exec(rest);
      if (rest === 'start' || rest === 'end') return `${f.id}.${rest}`;
      return m && ids[+m[1]] !== undefined ? `${f.id}.side:${ids[+m[1]]}` : `${f.id}.side:x${extra++}`;   // i18n-ignore: face names (identifiers)
    })];
    const counts = secs.map((s) => s.segs.length), r = {};
    if (made.method !== 'exact') notes.push({ feature: f.id, note: 'loft_spline' });
    ctx.tools.set(f.id, [{ op: f.op }]);
    await apply(f, r, tools);
    const warning = new Set(counts).size > 1 ? t('model.brep_design.loft_sides_differ', { counts: counts.join(', ') }) : r.warning;
    return warning ? { warning } : {};
  }

  // ---------------------------------------------------------------------------------------------- the history
  const built = upTo === null ? builtCount(part) : Math.min(upTo, part.features.length);
  let first = 0, cached = null;
  const keys = checkpoints ? prefixKeys(part) : null;   // after solving the sketches, so a rebuild of an unchanged part hashes the same
  if (keys) {
    const q = CP.list.findIndex((c) => c.res !== part.resolution || c.n > keys.length || c.key !== keys[c.n - 1]);
    if (q >= 0) cpDrop(q);
    const c = CP.list.filter((x) => x.n <= built).pop();
    if (c) {
      first = c.n; body = c.body ? { ...c.body } : null; box = { min: c.box.min.slice(), max: c.box.max.slice() }; alias = new Map(c.alias);
      if (body && c.body) body = c.body;
      for (const [k, v] of c.results) ctx.results.set(k, { ...v });
      for (const k of ['frames', 'candidates', 'axes', 'holeAxes', 'tools', 'refGeom', 'threads']) for (const [a, b] of c[k]) ctx[k].set(a, b);
      notes.push(...c.notes);
      if (body && body.engine === 'smlib' && !S) S = await K.smlib();
      if (c.n === built && c.tables) cached = c;
    }
  } else if (!checkpoints) clearCheckpoints(), CP.K = K;
  let lastCp = CP.list.length ? CP.list[CP.list.length - 1] : null;
  const cpTake = (n) => {
    if (!keys || CP.list.some((c) => c.n === n)) return;
    while (CP.list.length && CP.list[CP.list.length - 1].n > n) cpDrop(CP.list.length - 1);
    while (CP.list.length >= CP_MAX && cpThin());
    const c = { n, key: keys[n - 1], res: part.resolution, body, box: { min: box.min.slice(), max: box.max.slice() }, alias: new Map(alias), notes: notes.slice(), results: new Map([...ctx.results].map(([k, v]) => [k, { ...v }])), tables: null };
    for (const k of ['frames', 'candidates', 'axes', 'holeAxes', 'tools', 'refGeom', 'threads']) c[k] = new Map(ctx[k]);
    hold(body);
    CP.list.push(c); lastCp = c;
  };

  for (let i = first; i < part.features.length; i++) {
    const f = part.features[i];
    if (progress && built) progress(Math.min(1, i / built));
    const r = { status: 'ok' };
    ctx.results.set(f.id, r);
    if (i >= built) { r.status = 'rolled'; continue; }
    if (f.suppressed) { r.status = 'suppressed'; continue; }
    const blocked = dependsOn(f).map((d) => [d, ctx.results.get(d)]).find(([, x]) => !x || x.status !== 'ok');
    if (blocked) {
      const g = part.features.find((x) => x.id === blocked[0]);
      r.status = 'skipped';
      r.message = g ? t(NEEDS_KEY[blocked[1]?.status] || 'model.kernel.needs.not_built', { name: g.name }) : t('model.kernel.needs.gone');
      continue;
    }
    if (!KRN_BUILT.has(f.type)) throw new Fallback(f.id, 'feature_type', { label: FEATURE_LABELS[f.type] || f.type });
    ctx.solveInfo = null;
    // ORS4.20: a sketch's projected edges are found among the exact body's own edges (kernel.js's sketch step asks)
    ctx.edgesNow = () => (body ? rows().edges.map((e) => ({ ...e.row, faces: e.faces, at: e.at })) : null);
    ctx.followed ||= new Map();
    start = body;
    const box0 = { min: box.min.slice(), max: box.max.slice() }, alias0 = new Map(alias), notes0 = notes.length;
    try {
      let out;
      if (TOOLS[f.type]) out = await TOOLS[f.type](f, ctx);
      else if (BODY[f.type]) out = await BODY[f.type](f);
      else out = KF[f.type](f, ctx) || {};   // sketch, plane, axis, point: kernel.js's own (no solid is made)
      if (out.solve) r.solve = out.solve;
      if (out.warning) r.warning = out.warning;
      if (out.count) r.count = out.count;
      if (out.tools) { ctx.tools.set(f.id, out.tools); await apply(f, r, out.tools); }
      if (start && (!body || body.h !== start.h)) drop(start);
    } catch (e0) {
      const e = refused(f, e0);
      // whatever this feature made is freed; the body is the one it found
      if (body && (!start || body.h !== start.h)) drop(body);
      body = start; box = box0; alias = alias0; notes.length = notes0;
      if (e instanceof Fallback) throw e;
      if (e && e.code === 'krn.err.handle') throw e;
      if (!(e instanceof FeatureError)) throw new Fallback(f.id, 'error', { error: e && e.message ? e.message : String(e) });
      // a mistake in the feature, as on the mesh kernel: it is skipped and the body stays as it was
      r.status = 'error'; r.message = e.message;
      if (f.type === 'sketch' && ctx.solveInfo) r.solve = ctx.solveInfo;
      ctx.tools.delete(f.id);
    }
    start = null;
    // keep the state after this feature when it changed the body (and after the last one built, whatever it was)
    if (keys && (i + 1 === built || !lastCp || (lastCp.body ? lastCp.body.h : null) !== (body ? body.h : null))) cpTake(i + 1);
  }
  for (const id of [...ctx.threads.keys()]) if (ctx.results.get(id)?.status !== 'ok') ctx.threads.delete(id);
  const tBuild = performance.now() - t0;
  const out = { resumed: first, ...(ctx.followed?.size ? { followed: [...ctx.followed] } : {}), results: ctx.results, mesh: null, stats: null, frames: ctx.frames, candidates: ctx.candidates, axes: ctx.axes, holeAxes: ctx.holeAxes, refGeom: ctx.refGeom, faces: null, edges: null, named: false, threads: ctx.threads,
    krn: { engine: body ? body.engine : 'nurbs', method: 'exact', smlib: !!S, resumed: first, ...(notes.length ? { notes: notes.slice() } : {}), ms: { build: tBuild, tables: 0 } }, solid: body ? { engine: body.engine, handle: body.h } : null };
  if (body && wantMesh) {
    const size = Math.max(1e-6, V.len(V.sub(box.max, box.min))), chord = tol || Math.min(0.05, Math.max(0.004, 2.5e-4 * size));
    let tb;
    if (cached && cached.tables && cached.tables.tol === chord) tb = copyTables(cached.tables);
    else {
      try { tb = tables(body, engOf(body), { tol: chord, pcName, smlib: body.engine === 'smlib' }); }
      catch (e0) { const e = refused({ id: lastBuilt(part, ctx) }, e0); if (e && e.code === 'krn.err.handle') throw e; if (e instanceof Fallback) throw e; throw new Fallback(lastBuilt(part, ctx), 'error', { error: e && e.message ? e.message : String(e) }); }
      // the finished part's tables stay with its checkpoint (a copy: the page takes the arrays it is sent)
      const c = keys && CP.list.find((x) => x.n === built);
      if (c) { for (const x of CP.list) x.tables = null; c.tables = { ...copyTables(tb), tol: chord }; }
    }
    Object.assign(out, tb);
    out.named = true;
    out.krn.method = out.stats.method; out.krn.measure = out.stats.measured;
    if (out.stats.why) out.krn.why = out.stats.why;
    out.krn.ms.tables = performance.now() - t0 - tBuild;
  }
  if (!keys && body) { /* nothing keeps the body: the caller reads result.solid and frees it (freeBuild) */ }
  return out;
}
/** Free the solid of a build made without checkpoints (krn-worker.js, after it has read result.solid). */
export function freeBuild(K, result) { if (result && result.solid && !CP.held.has(result.solid.handle)) dispose(K, { engine: result.solid.engine, h: result.solid.handle }); }

const copyTables = (tb) => ({ mesh: Object.fromEntries(Object.entries(tb.mesh).map(([k, v]) => [k, ArrayBuffer.isView(v) ? v.slice() : Array.isArray(v) ? v.slice() : v])), stats: JSON.parse(JSON.stringify(tb.stats)), faces: tb.faces.map((x) => ({ ...x })), edges: tb.edges.map((x) => ({ ...x })) });
function boxOfTopo(tp) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  const put = (p, r = 0) => { for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], p[k] - r); max[k] = Math.max(max[k], p[k] + r); } };
  for (const p of tp.vertices) put(p);
  for (const e of tp.edges) if (e.c && (e.c.kind === 'circle' || e.c.kind === 'ellipse')) put(e.c.c, Math.max(e.c.a, e.c.b));
  for (const fc of tp.faces) if (fc.s.kind === 'sphere') put(fc.s.o, fc.s.r); else if (fc.s.kind === 'torus') put(fc.s.o, fc.s.R + fc.s.r);
  return { min, max };
}

/**
 * Draft on plain exact topology: the picked flat faces get their new planes (newPlane: Map(face number → { n, d, o })); every
 * corner one of them touches is the point its three planes now share, and every edge between moved corners the straight line
 * between them. Exact for what it takes: at every such corner exactly three faces meet and all three are flat, and every edge
 * there is straight. Anything else is refused (`draft_corner`, `draft_edge`), and a corner that would turn an edge round
 * (`draft_fold`): nothing is approximated.
 */
function draftTopo(topo, newPlane) {
  const nv = topo.vertices.length, at = Array.from({ length: nv }, () => new Set()), users = topo.edges.map(() => new Set());
  topo.faces.forEach((fc, k) => fc.loops.forEach((L) => L.forEach((ce) => { const e = topo.edges[Math.abs(ce) - 1]; users[Math.abs(ce) - 1].add(k); at[e.v[0]].add(k); at[e.v[1]].add(k); })));
  const planeOf = (k) => { if (newPlane.has(k)) return newPlane.get(k); const fc = topo.faces[k]; if (fc.s.kind !== 'plane') return null; return { n: fc.s.n, d: V.dot(fc.s.o, fc.s.n) }; };
  const vertices = topo.vertices.map((p, v) => {
    const fs = [...at[v]];
    if (!fs.some((k) => newPlane.has(k))) return p;
    if (fs.length !== 3) throw new Refuse('draft_corner', { faces: fs.length });
    const pl = fs.map(planeOf);
    if (pl.some((x) => !x)) throw new Refuse('draft_corner', { curved: true });
    const q = meet3(pl[0], pl[1], pl[2]);
    if (!q) throw new Refuse('draft_corner', { parallel: true });
    return q;
  });
  const edges = topo.edges.map((e, i) => {
    const a = vertices[e.v[0]], b = vertices[e.v[1]];
    if (a === topo.vertices[e.v[0]] && b === topo.vertices[e.v[1]] && ![...users[i]].some((k) => newPlane.has(k))) return e;
    if (!e.c || e.c.kind !== 'line') throw new Refuse('draft_edge', { kind: e.c && e.c.kind });
    const d = V.sub(b, a), L = V.len(d);
    if (!(L > 1e-9) || V.dot(d, e.c.d) <= 0) throw new Refuse('draft_fold');
    return { c: { kind: 'line', p: a, d: V.mul(d, 1 / L) }, t: [0, L], v: e.v.slice() };
  });
  const faces = topo.faces.map((fc, k) => {
    const pl = newPlane.get(k);
    if (!pl) return fc;
    // the face's outward normal is the new normal: a frame with that normal, out = 1
    const fr = V.frameFor(pl.n, pl.o);
    return { ...fc, s: { kind: 'plane', o: pl.o, x: fr.x, y: fr.y, n: V.cross(fr.x, fr.y) }, out: V.dot(V.cross(fr.x, fr.y), pl.n) > 0 ? 1 : -1 };
  });
  return { vertices, edges, faces };
}

const lastBuilt = (part, ctx) => { let id = null; for (const f of part.features) { const r = ctx.results.get(f.id); if (r && r.status === 'ok' && f.type !== 'sketch') id = f.id; } return id || (part.features[0] && part.features[0].id); };

/** The feature a face belongs to in the view (as the mesh kernel's triFeature): the last pattern, mirror or shell in its name, else its maker. */
function featureOf(name) {
  let last = null;
  for (const m of String(name).matchAll(/[@~](f\d+)/g)) last = m[1];
  if (last) return last;
  const m = /^(f\d+)\./.exec(name);
  return m ? m[1] : null;
}

function distToRow(e, p) {
  if (e.type === 'circle' && e.circ) {
    const d = V.sub(p, e.circ.c), h = V.dot(d, e.circ.n), rad = V.len(V.sub(d, V.mul(e.circ.n, h)));
    return Math.hypot(h, rad - e.circ.r) + (e.len < 2 * Math.PI * e.circ.r * 0.999 ? 1e-3 * Math.min(V.len(V.sub(p, e.at)), V.len(V.sub(p, e.a)), V.len(V.sub(p, e.b))) : 0);
  }
  if (e.type === 'line') { const ab = V.sub(e.b, e.a), L2 = V.dot(ab, ab) || 1, s = Math.max(0, Math.min(1, V.dot(V.sub(p, e.a), ab) / L2)); return V.len(V.sub(p, V.add(e.a, V.mul(ab, s)))); }
  return Math.min(V.len(V.sub(p, e.at)), V.len(V.sub(p, e.a)), V.len(V.sub(p, e.b)));
}

/**
 * The display mesh and the tables of the finished body, read through the contract only: tessellate (with the face of each
 * triangle), faces, edges, measure. This tessellation is also the one display check of the whole rebuild.
 */
function tables(body, en, { tol, pcName, smlib }) {
  const F = en.faces(body.h).faces, Eg = en.edges(body.h).edges, m = en.measure(body.h);
  const tm = en.tessellate(body.h, { tol });
  if (!tm.closed || !tm.mesh.triFace) throw new Refuse('display_open');
  const P = tm.mesh.positions, I = tm.mesh.indices, slot = new Map(F.map((x, i) => [x.index ?? i, i]));
  const TF = Int32Array.from(tm.mesh.triFace, (v) => slot.get(v) ?? -1);
  const nm = (n) => (smlib ? pcName(n) : n);
  const names = F.map((x) => nm(x.base ?? x.name));
  const positions = Float32Array.from(P), indices = Uint32Array.from(I), nt = indices.length / 3;
  // each face's point: the middle of its triangles (as meshfaces.js), and the feature each triangle shows as
  const acc = F.map(() => [0, 0, 0, 0]), featIds = [], triFeature = new Int32Array(nt).fill(-1), featAt = new Map();
  const faceFeat = names.map((n) => { const id = featureOf(n); if (!id) return -1; let k = featAt.get(id); if (k === undefined) { k = featIds.length; featIds.push(id); featAt.set(id, k); } return k; });
  const pt = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  const bmin = [Infinity, Infinity, Infinity], bmax = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { if (P[i + k] < bmin[k]) bmin[k] = P[i + k]; if (P[i + k] > bmax[k]) bmax[k] = P[i + k]; }
  for (let ti = 0; ti < nt; ti++) {
    const fi = TF[ti];
    if (fi < 0) continue;
    triFeature[ti] = faceFeat[fi];
    const a = pt(indices[ti * 3]), b = pt(indices[ti * 3 + 1]), c = pt(indices[ti * 3 + 2]), ar = V.len(V.cross(V.sub(b, a), V.sub(c, a))) / 2, q = acc[fi];
    q[0] += ar * (a[0] + b[0] + c[0]) / 3; q[1] += ar * (a[1] + b[1] + c[1]) / 3; q[2] += ar * (a[2] + b[2] + c[2]) / 3; q[3] += ar;
  }
  const faces = F.map((x, i) => {
    const row = { name: names[i], type: x.type, area: x.area, at: acc[i][3] > 0 ? [acc[i][0] / acc[i][3], acc[i][1] / acc[i][3], acc[i][2] / acc[i][3]] : x.at.slice() };
    for (const k of ['n', 'o', 'axis', 'r', 'k', 'c', 'R']) if (x[k] !== undefined) row[k] = x[k];
    if (row.area === undefined || row.area === null) row.area = acc[i][3];
    // the other names this face answers to (faces that merged into it): a reference to any of them means this face
    if (x.aka && x.aka.length) { const aka = [...new Set(x.aka.map(nm))].filter((n) => n !== row.name); if (aka.length) row.aka = aka; }
    return row;
  });
  const rowIndex = new Map(F.map((x, i) => [x.name, i]));
  const pairs = new Map();
  const edges = Eg.map((x, j) => {
    const fi = x.faces.map((n) => rowIndex.get(n)), fs = fi.map((k) => names[k] ?? '?').sort();
    const key = Math.min(fi[0], fi[1]) + '|' + Math.max(fi[0], fi[1]);
    if (!pairs.has(key)) pairs.set(key, []);
    pairs.get(key).push(j);
    const row = { faces: fs, key: fs.join('|'), at: x.at, a: x.a, b: x.b, len: x.len, type: x.type };
    if (x.circ) row.circ = x.circ;
    return row;
  });
  // the edges the view draws: every mesh edge between triangles of two faces, on the edge row of that pair it lies along
  const half = new Map(), segs = [], segEdge = [];
  for (let ti = 0; ti < nt; ti++) for (let k = 0; k < 3; k++) {
    const a = indices[ti * 3 + k], b = indices[ti * 3 + (k + 1) % 3], key = a < b ? a * 4294967296 + b : b * 4294967296 + a, o = half.get(key);
    if (o === undefined) { half.set(key, ti); continue; }
    const fa = TF[o], fb = TF[ti];
    if (fa === fb || fa < 0 || fb < 0) continue;
    const list = pairs.get(Math.min(fa, fb) + '|' + Math.max(fa, fb));
    if (!list) continue;
    const pa = pt(a), pb = pt(b);
    let best = list[0];
    if (list.length > 1) { const mid = V.mul(V.add(pa, pb), 0.5); let bd = Infinity; for (const j of list) { const d = distToRow(Eg[j], mid); if (d < bd) { bd = d; best = j; } } }
    segs.push(pa[0], pa[1], pa[2], pb[0], pb[1], pb[2]); segEdge.push(best);
  }
  // connected pieces and handles, from the closed mesh
  const nv = positions.length / 3, par = new Int32Array(nv).map((_, i) => i), find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  const used = new Uint8Array(nv);
  for (let ti = 0; ti < nt; ti++) { const a = indices[ti * 3], b = indices[ti * 3 + 1], c = indices[ti * 3 + 2]; used[a] = used[b] = used[c] = 1; par[find(a)] = find(b); par[find(b)] = find(c); }
  let comps = 0, uv = 0;
  for (let i = 0; i < nv; i++) if (used[i]) { uv++; if (find(i) === i) comps++; }
  const genus = comps - (uv - half.size + nt) / 2;
  const mesh = { positions, indices, triFeature, featIds, triFace: TF };
  if (!TF.includes(-1)) Object.assign(mesh, { edgeSegs: Float32Array.from(segs), segEdge: Int32Array.from(segEdge) });
  const stats = { volume: m.volume, area: m.area, centroid: m.centroid || null, genus, tris: nt, bodies: comps, bbox: { min: bmin, max: bmax }, faces: faces.length, edges: edges.length,
    method: m.method, measured: { method: m.method, by: m.by || (smlib ? 'kernel' : 'nurbs') }, tol };
  // an smlib body that holds a spline edge or face is a B-rep but not certified to 1e-9: said, never hidden
  if (smlib) { const sp = Eg.filter((x) => x.type === 'curve').length + F.filter((x) => x.type === 'other').length; if (sp) { stats.spline = sp; if (m.method !== 'exact') stats.why = 'spline_geometry'; } }
  return { mesh, stats, faces, edges };
}
