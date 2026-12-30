/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-paths.js — PartCraft's 2.5-axis toolpaths (DOM-free): face, 2D pocket, 2D contour, drill, chamfer,
 * plus the program (every operation in order, tool changes) and the canned-cycle expansion the posts and
 * the simulation share.
 *
 *   moves  {k:'rapid', p:[x,y,z]} | {k:'feed', p, f} | {k:'arc', p (end), c:[cx,cy], sw (signed sweep, ≤ π), f}
 *          (arcs are in the XY plane, helical when z changes) | {k:'cycle', kind drill|peck|chipbreak, init (z),
 *          f, holes:[{at:[x,y], top, z (bottom), r (R plane), q (peck), ret 'r'|'init'}]}
 *   opPath {op, tool, speeds, moves, warnings[], info{}}
 *
 * Methods (2.5-axis: the tool axis stays vertical; walls are vertical, floors flat):
 *   pocket  offset clearing from the exact region (cam-offset.offsetRegion): wall pass at r + leave, then
 *           every stepover inward until nothing is left, cut inside-out (each component's inner loops, then
 *           the loop around them; climb milling: material on the tool's right). Stepover ≤ r (50 % of D)
 *           so every point of the floor is within one tool radius of a pass (the level set argument:
 *           a point at distance δ from the walls lies δ − d_k < s ≤ r from the pass at the level d_k ≤ δ).
 *           Entry by helix (where a circle of the helix radius fits), else a ramp along the loop, or a plunge.
 *           Links between nested loops stay down when the straight move keeps r from every wall; others retract.
 *   adaptive constant-engagement clearing of the same regions (cam-adaptive.js): a helix in, passes that cut a set width w
 *           (≈ the engagement angle acos(1 − w/r)), linked down through cleared air or lifted, then the walls at r + leave
 *           (exact, from cam-offset) at every level; deeper stepdowns than a pocket (the cut is narrow). 0.4 P24.
 *   contour the exact outline offset by r + leave (outside or inside), climb by default, lead-in/out arcs on the
 *           air side, optional tabs, multiple depths.
 *   drill   holes = full cylinders along the tool axis; canned cycles G81/G83/G73 (expanded for controls
 *           without them); the R plane clears the part and the stock left by earlier operations.
 *   chamfer chamfer mill along an outline, offset so the cone cuts the asked width.
 *   face    zig-zag over the stock, overhanging its edges, down to the model top.
 *   parallel, scallop   3D finishing of the whole model (cam-finish.js).
 *   blend               3D finishing between lines of picked edges (cam-blend.js).
 *
 * 0.11 Track CAM. More operations live in their own modules: rough3d, rest3d (cam-rough3d.js), five, rotary (cam-multiaxis.js),
 * turnface … turndrill (cam-turn.js), probe (cam-probe.js). An opPath may now also carry:
 *   frame {orient, Q, key}   the operation was worked out with a tilted tool (op.orient): its moves are in the tilted frame
 *                            (work = Q · local, same origin); or frame {o} for a lathe path (where the axis is)
 *   kind  'multi' (moves carry a tool direction `a`) | 'lathe' (p = [radius, 0, z], feeds per revolution) | 'probe'
 *   moves also {k: 'probe'} (a feed that stops at the touch), {k: 'probeset'} (no motion), {k: 'thread', f: lead}
 * The stock simulation is a height map along the setup's tool axis: a tilted direction gets a height map of its own
 * (simFor), not carried over from the others; multi-axis and probing paths are not simulated; lathe paths bring their own
 * result from cam-turn.js's stock.
 */
import * as O from './cam-offset.js';
import { speeds, profile, KINDS } from './cam-tools.js';
import { materialOf } from './cam-materials.js';
import { stockLoop, machineModel, sideLimits, pinProblem, pinDiaOf, defaultParams, effectiveSetup, CLAMP_MARGIN } from './cam.js';
import { placeSections } from './cam-pattern.js';   // 0.15 MW.727
import { stickoutFix, fluteFix, overlapFix } from './cam-fixes.js';   // 0.16 MW.1039: the record beside a warning that names its remedy
import { adaptivePasses } from './cam-adaptive.js';
import { opParallel, opScallop } from './cam-finish.js';
import { opBlend } from './cam-blend.js';
import { ROUGH_OPS } from './cam-rough3d.js';
import { MULTI_OPS } from './cam-multiaxis.js';
import { TURN_OPS } from './cam-turn.js';
import { orderHoles, travelOf, inDiameterRange } from './cam-holes.js';
export { inDiameterRange };   // 0.16 MW.1013: the order the holes are drilled in
import { relieveLoop } from './cam-relief.js';   // 0.13 MW.19: dogbone / T-bone corner reliefs in the toolpath
import { loopsOf, placeLoop, scanRows, zigzag, beyond, clipLoops } from './cam-2d.js';   // 0.14 MW.275: drawings, back and forth, detail bit
import { PROBE_OPS } from './cam-probe.js';
import { opDeburr } from './cam-deburr.js';   // 0.16 MW.1783: edge breaks
import { BORE_OPS } from './cam-bore.js';   // 0.16 MW.1752: bore milling, thread milling
import { ROUND_OPS } from './cam-radial.js';   // 0.16 MW.1768: radial and spiral finishing
import { FLAT_OPS } from './cam-flats.js';
import { opWaterline } from './cam-waterline.js';   // 0.16 MW.1769
import { checkProgramFixtures, fixtureRefusal, obstacles } from './cam-fixtures.js';   // 0.16 MW.993: vises, clamps and blocks
import { createCheck, holderWarnings } from './cam-holder.js';   // 0.15 MW.822: shank and holder against the part
import { pointAtShare, shareOfPoint, arcOf, checkTab, cornerSpans, zonesOf, tabPieces, followTri, triHeight, tangentAtArc, triFloor } from './cam-tabs.js';   // 0.14 MW.472: tabs placed by hand, ramp with tabs
import { canTilt, OP_GROUPS } from './cam.js';
import { isTilted, orientKey, solveAngles, outputTransform, mulMV, kinMessage } from './cam-kin.js';
export { kinMessage };
/** 0.13 MW.19: the corner-relief options of a contour or pocket (null = none: the path is exactly as before). */
const reliefOpts = (p, tool, d, outline) => (p.reliefs === 'dogbone' || p.reliefs === 'tbone' ? { style: p.reliefs, side: p.tside || 'long', R: tool.d / 2, d, outline } : null);
/** The loop with its corner reliefs (emitted at every depth); the op's info says how many corners had one. */
function relieved(loop, ro, ctx, closed = true) {
  if (!ro) return loop;
  const r = relieveLoop(loop, ro, closed);
  if (closed && r.count) ctx.info.reliefs = Math.max(ctx.info.reliefs || 0, r.count);
  return r.loop;
}
import { t } from './i18n.js';

import { PECK_BACKOFF, expandCycle, peckSteps, HOLE_CYCLES, CYCLE_TOOL } from './cam-cycle.js';
export { PECK_BACKOFF, expandCycle };
import { leadPrim, leadClear, heightUnder, newLead, LEAD_LENGTH } from './cam-lead.js';   // 0.15 MW.742: lead kinds per end, checked against the part
const fmt = (v) => String(+Number(v).toFixed(3));

class Path {
  constructor() { this.moves = []; this.pos = null; }
  same(p) { return this.pos && Math.abs(this.pos[0] - p[0]) < 1e-9 && Math.abs(this.pos[1] - p[1]) < 1e-9 && Math.abs(this.pos[2] - p[2]) < 1e-9; }
  rapid(x, y, z) { const p = [x, y, z]; if (this.same(p)) return; this.moves.push({ k: 'rapid', p }); this.pos = p; }
  rapidZ(z) { if (this.pos) this.rapid(this.pos[0], this.pos[1], z); }
  feed(x, y, z, f) { const p = [x, y, z]; if (this.same(p)) return; this.moves.push({ k: 'feed', p, f }); this.pos = p; }
  feedZ(z, f) { this.feed(this.pos[0], this.pos[1], z, f); }
  /** One prim at z0 → z1 (lines become G1, arcs G2/G3, split ≤ 180°). */
  prim(p, z0, z1, f) {
    if (p.k === 'L') { this.feed(p.e[0], p.e[1], z1, f); return; }
    const parts = O.limitArcs([p]);
    let z = z0;
    const L = O.lengthOf(p);
    for (const q of parts) {
      const zn = parts.length === 1 ? z1 : z + (z1 - z0) * (O.lengthOf(q) / L);
      const end = [q.e[0], q.e[1], q === parts[parts.length - 1] ? z1 : zn];
      if (!this.same(end)) { this.moves.push({ k: 'arc', p: end, c: q.c.slice(), sw: q.sw, f }); this.pos = end; }
      z = zn;
    }
  }
  loop(loop, z, f) { for (const p of loop) this.prim(p, z, z, f); }
  /** Follow prims while z goes linearly from z0 to z1 over their length. */
  ramp(prims, z0, z1, f) {
    const L = prims.reduce((s, p) => s + O.lengthOf(p), 0);
    let acc = 0;
    for (const p of prims) { const a = z0 + (z1 - z0) * (acc / L); acc += O.lengthOf(p); this.prim(p, a, z0 + (z1 - z0) * (acc / L), f); }
  }
}

function levels(top, bottom, step) {
  if (!(top > bottom + 1e-9)) return [];
  const n = Math.max(1, Math.ceil((top - bottom) / step - 1e-9));
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? bottom : top - ((top - bottom) * (i + 1)) / n));
}

function heights(op, ctx, geomTop, geomBottom) {
  const p = op.params, st = ctx.model.stock.max[2];
  const top = p.top ?? geomTop ?? st;
  const bottom = (p.bottom ?? geomBottom) + (p.bottom === null ? p.bottomOff : 0);
  const clearance = lifted(ctx, st + p.clearance);
  return { clearance, retract: lifted(ctx, Math.min(clearance, st + p.retract)), feed: top + p.feedHeight, top, bottom };
}

/** Is the straight move a → b (2D) at least dmin from every wall of the region and inside it? */
function safeLink(a, b, region, dmin, grow = false) {
  const L = O.dist(a, b), n = Math.max(1, Math.ceil(L / 0.25));
  for (let i = 0; i <= n; i++) {
    const q = [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n];
    if (O.inside(region, q) === grow) return false;
    if (O.distToLoops(q, region, dmin - 1e-6) < dmin - 1e-6) return false;
  }
  return true;
}

// ---------------------------------------------------------------- 0.16 MW.1753: the floor kept for tall fixtures, triangular tabs

/** Clearance and retract heights, lifted to clear the fixtures when the setup asks for it (ctx.clampZ, work frame). */
const lifted = (ctx, z) => (ctx.clampZ === undefined ? z : Math.max(z, ctx.clampZ));
/** The height the tool returns to when an operation ends. */
const endZ = (ctx, p) => lifted(ctx, ctx.model.stock.max[2] + p.clearance);

/** The tab profile of a loop with tabs at these points (else `count` evenly spaced ones), or null when it has no triangle tabs. */
function triOf(p, tool, loop, pts, count, tabTop) {
  if (p.tabShape !== 'triangle') return null;
  const L = O.loopLength(loop), flat = tool.d;
  const centres = pts ? pts.map((c) => arcOf(loop, c)) : (p.tabWidth + flat) * count < L ? Array.from({ length: count }, (_, k) => ((k + 0.5) * L) / count) : [];
  return centres.length ? { centres, L, tw: p.tabWidth, flat, base: tabTop - p.tabHeight, peak: tabTop } : null;
}
/** Cut along prims from z0 to z1, riding up and over the triangle tabs. The climb is steeper than any ramp: it goes at the plunge feed. */
function runTri(P, prims, z0, z1, tri, sp, along, ro = null, ctx = null) {
  for (const s of followTri(prims, z0, z1, tri)) {
    P.feedZ(s.z0, sp.plunge);
    const flat = Math.abs(s.z1 - s.z0) < 1e-9;
    if (!s.lifted && flat) P.loop(relieved(s.prims, ro, ctx, false), s.z0, along);
    else P.ramp(s.prims, s.z0, s.z1, flat ? sp.feed : s.lifted ? sp.plunge : along);
  }
}
/** A run of the detail bit sampled point by point, so it stays above the triangle tabs the main bit left. */
function followFloor(P, run, zz, sp) {
  const s0 = run.prims[0].s;
  P.feedZ(Math.max(zz, run.floor(s0)), sp.plunge);
  for (const pr of run.prims) {
    const n = Math.max(1, Math.ceil(O.lengthOf(pr) / 0.25));
    for (let k = 1; k <= n; k++) {
      const q = O.pointAt(pr, k / n), z = Math.max(zz, run.floor(q));
      P.feed(q[0], q[1], z, Math.abs(z - P.pos[2]) > 1e-9 ? sp.plunge : sp.feed);
    }
  }
}

// ---------------------------------------------------------------- geometry of a selection

// ---------------------------------------------------------------- shapes of a drawing (0.14 MW.275)

export const ENGRAVE_DEPTH = 0.2;   // mm below the sketch's face, when a Contour holds only open curves and strokes (0.16 MW.1777)
/** The picked shapes of op.geo.sketch in the work frame, with the depth the person typed. → {shapes (all), picked, z (top), bottom, through} */
function drawnShapes(op, ctx) {
  const { model } = ctx;
  const src = op.geo.sketch;
  const sk = ctx.sketches.find((x) => x.id === src.id);
  if (!sk) throw new Error(t('mfg.sk.gone'));
  const f = sk.frame, a = model.toM(f.o);
  const rel = (v) => { const b = model.toM([f.o[0] + v[0], f.o[1] + v[1], f.o[2] + v[2]]); return [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; };
  if (Math.abs(Math.abs(rel(f.n)[2]) - 1) > 1e-9) throw new Error(t('mfg.sk.not_square'));
  const u = rel(f.x), v = rel(f.y), map = { o: [a[0], a[1]], u: [u[0], u[1]], v: [v[0], v[1]] };
  const cache = (ctx.shared.drawn ||= new Map());
  if (!cache.has(src.id)) cache.set(src.id, loopsOf(sk.sketch));
  const found = cache.get(src.id), all = found.loops;
  const picked = src.loops.map((id) => {
    const l = all.find((x) => x.id === id) || found.chains.find((x) => x.id === id);   // 0.16 MW.1777: open curves and strokes
    if (!l) throw new Error(t('mfg.sk.shape_gone'));
    return { ...l, prims: placeLoop(l.prims, map) };
  });
  const stockTop = model.stock.max[2], stockBottom = model.stock.min[2];
  const top = op.params.top ?? stockTop;
  const bottom = src.depth === null || src.depth === undefined ? stockBottom : top - src.depth;
  const holeIn = (l) => all.filter((x) => x.parent === l.id).map((x) => placeLoop(x.prims, map));
  // 0.16 MW.1777: `face` = the height of the sketch's own plane, where an engraving's depth is measured from
  return { picked, holeIn, z: top, bottom, through: bottom <= stockBottom + 1e-6, face: a[2] };
}
/** The main operation a detail operation follows, with its tool; the detail operation's own cutting numbers laid over it. */
function detailOf(op, ctx) {
  const main = ctx.study.ops.find((o) => o.id === op.restOf && o.type === op.type && !o.restOf);
  if (!main) throw new Error(t('mfg.detail.no_main'));
  const tool = ctx.study.tools.find((x) => x.id === main.tool);
  if (!tool) throw new Error(t('mfg.detail.no_main_tool', { name: main.name }));
  if (!(ctx.tool.d < tool.d - 1e-9)) throw new Error(t('mfg.detail.not_smaller', { d: fmt(ctx.tool.d), main: fmt(tool.d) }));
  const own = op.params;
  const params = { ...main.params, clearance: own.clearance, retract: own.retract, feedHeight: own.feedHeight, stepdown: own.stepdown, rampAngle: own.rampAngle, reliefs: 'none' };
  if (op.type === 'pocket') Object.assign(params, { stepover: own.stepover, entry: own.entry, helixR: own.helixR });
  // a main operation with a finishing pass ends on the wall and floor themselves
  if (main.params.finish) Object.assign(params, { leave: 0, leaveAxial: 0, finish: false });
  return { main, tool, op: { ...op, geo: main.geo, params } };
}
/** Is a detail operation following this one (so "Main bit only" and "Detail bit only" mean something)? */
const hasDetail = (op, ctx) => ctx.study.ops.some((o) => o.restOf === op.id && o.type === op.type && !o.suppressed);

/** Down to z along a short run of prims, back and forth at the ramp angle, ending where it began (or straight down). */
function enterAlong(P, prims, z, zFrom, p, sp, ctx) {
  ctx.info.entries = (ctx.info.entries || 0) + 1;
  const L = O.loopLength(prims);
  const need = (zFrom - z) / Math.tan((p.rampAngle * Math.PI) / 180);
  let n = Math.ceil(need / Math.max(L, 1e-9));
  n += n % 2;
  if (p.entry === 'plunge' || !(n > 0) || n > 400 || L < 0.05) { P.feedZ(z, sp.plunge); return; }
  P.feedZ(zFrom, sp.plunge);
  const back = O.reverseLoop(prims);
  P.ramp(Array.from({ length: n }, (_, i) => (i % 2 ? back : prims)).flat(), zFrom, z, sp.ramp);
}
/** Open runs and loops at every depth, one entry each: the detail bit's corners. `at(z)` → the runs to cut at that depth. */
function cutRuns(P, at, zs, h, p, sp, ctx) {
  let zFrom = h.top;
  for (const z of zs) {
    for (const run of at(z)) {
      const s = run.prims[0].s, zz = run.z ?? z;
      if (!P.pos) P.rapid(s[0], s[1], h.clearance);
      P.rapidZ(h.retract);
      P.rapid(s[0], s[1], h.retract);
      const from = Math.max(zFrom, zz);
      P.rapidZ(from + p.feedHeight);
      if (run.floor) { followFloor(P, run, zz, sp); continue; }
      enterAlong(P, run.prims, zz, from, p, sp, ctx);
      P.loop(run.prims, zz, sp.feed);
    }
    zFrom = z;
  }
  if (P.pos) P.rapidZ(h.retract);
}
/** One depth of a back-and-forth pocket: the runs of straight passes, then once round the wall and each island. */
function rasterLevel(runs, core, z, zFrom, h, region, d0, ctx, P) {
  const { tool, sp } = ctx;
  const p = ctx.op.params;
  const ro = reliefOpts(p, tool, d0, region);
  const over = (s) => { P.rapidZ(h.retract); P.rapid(s[0], s[1], h.retract); P.rapidZ(zFrom + p.feedHeight); };
  let down = false;
  for (const run of runs) {
    const s = run[0][0];
    if (down && safeLink([P.pos[0], P.pos[1]], s, region, d0) && O.dist(P.pos, s) <= 2 * tool.d) P.feed(s[0], s[1], z, sp.feed);
    else { over(s); enterAlong(P, [O.line(run[0][0], run[0][1])], z, zFrom, p, sp, ctx); }
    run.forEach(([a, b]) => { P.feed(a[0], a[1], z, sp.feed); P.feed(b[0], b[1], z, sp.feed); });
    down = true;
  }
  const todo = core.slice();
  while (todo.length) {
    let bi = 0, best = null;
    todo.forEach((l, i) => { const r = O.startNearest(l, P.pos ? [P.pos[0], P.pos[1]] : l[0].s); if (!best || r.d < best.d) { best = r; bi = i; } });
    todo.splice(bi, 1);
    const s = best.loop[0].s;
    if (down && safeLink([P.pos[0], P.pos[1]], s, region, d0) && O.dist(P.pos, s) <= 2 * tool.d) P.feed(s[0], s[1], z, sp.feed);
    else { over(s); enterAlong(P, best.loop, z, zFrom, p, sp, ctx); }
    P.loop(relieved(best.loop, ro, ctx), z, sp.feed);
    down = true;
  }
  P.rapidZ(h.retract);
}
function rasterPasses(region, d0, step, ctx) {
  const core = O.offsetRegion(region, d0);
  const rows = scanRows(core, step, ctx.op.params.angle);
  ctx.info.passes = (ctx.info.passes || 0) + rows.reduce((n, r) => n + r.length, 0);
  return { core, runs: zigzag(rows, (a, b) => safeLink(a, b, region, d0)) };
}

/** Regions to pocket: [{loops, top, bottom, through, open, what}] */
function pocketRegions(op, ctx) {
  const { model } = ctx;
  if (op.geo.sketch) {
    const g = drawnShapes(op, ctx);
    // the shapes directly inside a picked shape stand as islands
    if (g.picked.some((l) => l.open)) throw new Error(t('mfg.sk.open_pocket'));   // 0.16 MW.1777
    return g.picked.map((l) => ({ loops: O.orientRegion([l.prims, ...g.holeIn(l)]), top: g.z, bottom: g.bottom, through: g.through, open: false, use: op.geo.sketch.use?.[l.id], what: t('mfg.sk.shape') }));
  }
  const out = [];
  const R = ctx.tool.d / 2;
  for (const ref of op.geo.faces) {
    const i = model.faceIndex(ref);
    if (i < 0) throw new Error(t('mfg.err.face_gone', { name: ref.name }));
    const f = model.faces[i];
    if (f.type === 'plane') {
      if (!model.isFloor(f)) throw new Error(t('mfg.pick.floor_or_hole'));
      const { z, loops } = model.faceLoops(i);
      const outer = loops.filter((l) => O.loopArea(l) > 0), inner = loops.filter((l) => O.loopArea(l) < 0);
      const keep = [];
      let open = false;
      for (const l of outer) {
        // open when the part is lower all round just outside the loop
        const lower = sampleSide(l, 0.5, -1).every((q) => !(model.heightAt(q[0], q[1]) > z + model.tol));
        if (lower) open = true; else keep.push(l);
      }
      const islands = inner.filter((l) => sampleSide(l, 0.5, -1).some((q) => model.heightAt(q[0], q[1]) > z + model.tol));
      const loops2 = open ? [stockLoop(model, R + 0.5), ...islands] : [...keep, ...islands];
      out.push({ loops: O.orientRegion(loops2), bottom: z, through: false, open, what: open ? t('mfg.region.open_face') : t('mfg.region.face') });
    } else if (f.type === 'cylinder') {
      const h = model.cylinderInfo(i);
      if (!h || !h.hole || !h.full) throw new Error(t('mfg.pick.hole_or_flat'));
      out.push({ loops: [[O.circle(h.c, h.r)]], bottom: h.bottom, through: h.through, open: false, what: t('mfg.region.hole', { d: fmt(2 * h.r) }) });
    } else throw new Error(t('mfg.pick.pocket'));
  }
  if (op.geo.edges.length) {
    const idx = op.geo.edges.map((r) => { const k = model.edgeIndex(r); if (k < 0) throw new Error(t('mfg.err.edge_gone')); return k; });
    const { z, loop } = model.edgeLoop(idx);
    out.push({ loops: O.orientRegion([loop]), bottom: z, through: false, open: false, what: t('mfg.region.edges') });
  }
  return out;
}
/** Points just off a loop: side +1 = its left, −1 = its right (outside a ccw outer loop, inside a cw hole). */
function sampleSide(loop, off, side) {
  const out = [];
  for (const p of loop) for (const t of [0.25, 0.5, 0.75]) {
    const q = O.pointAt(p, t), tg = O.tangentAt(p, t);
    out.push([q[0] - tg[1] * off * side, q[1] + tg[0] * off * side]);
  }
  return out;
}

/** Outlines to follow: [{loops (region), side, top?, bottom, through}] for contour and chamfer. */
function outlineSets(op, ctx, sideParam, withHoles) {
  const { model } = ctx;
  const out = [];
  if (op.geo.sketch) {
    const g = drawnShapes(op, ctx), src = op.geo.sketch;
    const engrave = g.picked.every((l) => l.open);   // 0.16 MW.1777: nothing with an area: cut shallow, below the sketch's face
    for (const l of g.picked) {
      if (l.open) {
        const asked = src.side?.[l.id] || sideParam;
        if (asked === 'outside' || asked === 'inside') throw new Error(t('mfg.sk.open_side'));
        const bottom = engrave ? g.face - (src.depth ?? ENGRAVE_DEPTH) : g.bottom;
        out.push({ open: true, drawn: true, chain: l.prims, loops: [], side: 'on', z: g.z, bottom, through: !engrave && g.through, depth0: engrave ? g.face - bottom : 0 });
        continue;
      }
      // by itself ('auto'): round an outline, inside a hole, outside again for a shape inside the hole
      const side = src.side?.[l.id] || (sideParam === 'auto' ? (l.depth % 2 ? 'inside' : 'outside') : sideParam);
      out.push({ loops: [l.prims], side, z: g.z, bottom: g.bottom, through: g.through, depth: l.depth, use: src.use?.[l.id], tabs: side === 'outside' || (side === 'inside' && !!g.through) || (side === 'on' && l.depth % 2 === 0) });   // 0.16 MW.1157: a window cut right through keeps its piece by tabs too
    }
    if (!engrave && out.some((x) => x.drawn) && (src.depth === null || src.depth === undefined)) ctx.warn(t('mfg.sk.open_mixed'));
    return out.sort((a, b) => (b.depth ?? Infinity) - (a.depth ?? Infinity) || 0);   // lines and letters first, while the piece is still held; then   // what is inside is cut before what holds it (stable within one depth)
  }
  // 0.14 MW.308: a side of its own for each outline picked on the solid (op.geo.sides, same order; '' or none = the operation's side)
  let oi = 0;
  const own = () => { const v = op.geo.sides?.[oi++]; return v === 'outside' || v === 'inside' || v === 'on' ? v : null; };
  for (const ref of op.geo.faces) {
    const i = model.faceIndex(ref);
    if (i < 0) throw new Error(t('mfg.err.face_gone', { name: ref.name }));
    const f = model.faces[i];
    if (f.type === 'plane') {
      if (Math.abs(Math.abs(f.n[2]) - 1) > 1e-9) throw new Error(t('mfg.pick.flat_square'));
      const { z, loops } = model.faceLoops(i);
      const outer = loops.filter((l) => O.loopArea(l) > 0);
      const side = own() || (sideParam === 'auto' ? 'outside' : sideParam);
      const use = withHoles ? loops : outer;
      if (side === 'outside') out.push({ loops: O.orientRegion(use), side, z, bottom: model.bottom, through: true });
      else for (const l of outer) out.push({ loops: [l], side, z, bottom: z, through: false });
    } else if (f.type === 'cylinder') {
      const h = model.cylinderInfo(i);
      if (!h || !h.full) throw new Error(t('mfg.pick.full_round'));
      const side = own() || (sideParam === 'auto' ? (h.hole ? 'inside' : 'outside') : sideParam);
      const through = h.hole ? h.through : Math.abs(h.bottom - model.bottom) < model.tol;
      out.push({ loops: [[O.circle(h.c, h.r)]], side, z: h.top, bottom: h.bottom, through });
    } else throw new Error(t('mfg.pick.outline_kinds'));
  }
  if (op.geo.edges.length) {
    const idx = op.geo.edges.map((r) => { const k = model.edgeIndex(r); if (k < 0) throw new Error(t('mfg.err.edge_gone')); return k; });
    const r = model.edgeLoop(idx, true);
    if (r.open) {
      const v = op.geo.sides?.[oi++];
      out.push({ open: true, chain: r.chain, loops: [], side: v === 'left' || v === 'right' || v === 'on' ? v : op.params.openSide || 'left', z: r.z, bottom: r.z, through: Math.abs(r.z - model.bottom) < model.tol });
    } else {
      const side = own() || (sideParam === 'auto' ? 'outside' : sideParam);
      // 0.16 MW.1157: an inside cut on picked edges that goes down to the part's bottom lets a piece fall, so it takes the operation's tabs like an outside one
      const lowest = (op.params.bottom ?? r.z) + (op.params.bottom === null || op.params.bottom === undefined ? op.params.bottomOff || 0 : 0);
      out.push({ loops: O.orientRegion([r.loop]), side, z: r.z, bottom: r.z, through: Math.abs(r.z - model.bottom) < model.tol, tabs: side === 'outside' || (side === 'inside' && lowest <= model.bottom + model.tol) });
    }
  }
  return out;
}

// ---------------------------------------------------------------- operations

function opFace(op, ctx, P) {
  const { model, tool, sp } = ctx;
  const p = op.params, R = tool.d / 2;
  const h = heights(op, ctx, null, model.top);
  const s = model.stock;
  const zs = levels(h.top, h.bottom, p.stepdown);
  if (!zs.length) { ctx.warn(t('mfg.face.nothing')); return; }
  // 0.16 MW.1013: 'long' = the rows run along the longer side of the stock (X when the two are alike)
  const swap = p.direction === 'y' || (p.direction === 'long' && s.max[1] - s.min[1] > s.max[0] - s.min[0] + 1e-9);
  ctx.info.along = swap ? 'y' : 'x';
  const a0 = swap ? s.min[1] : s.min[0], a1 = swap ? s.max[1] : s.max[0];
  const b0 = swap ? s.min[0] : s.min[1], b1 = swap ? s.max[0] : s.max[1];
  const step = p.stepover * tool.d;
  const n = Math.max(1, Math.ceil((b1 - b0) / step - 1e-9));
  const rows = Array.from({ length: n + 1 }, (_, i) => b0 + ((b1 - b0) * i) / n);
  const xa = a0 - R - p.overhang, xb = a1 + R + p.overhang;
  const at = (u, v, z) => (swap ? [v, u, z] : [u, v, z]);
  if (p.oneWay) {
    // 0.16 MW.1013: every row from the low end to the high end; between rows the tool lifts, goes back and feeds down
    // again outside the stock. The retract height, or the clearance height when the retract is not above the stock.
    const safe = h.retract > s.max[2] + 1e-6 ? h.retract : h.clearance;
    let first = true;
    for (const z of zs) {
      for (const v of rows) {
        const b = at(xa, v, z), e = at(xb, v, z);
        if (first) { P.rapid(b[0], b[1], h.clearance); first = false; }
        else { P.rapidZ(Math.max(safe, h.feed)); P.rapid(b[0], b[1], Math.max(safe, h.feed)); }
        P.rapidZ(h.feed);
        P.feedZ(z, sp.plunge);
        P.feed(e[0], e[1], z, sp.feed);
      }
    }
    P.rapidZ(h.clearance);
    ctx.info.rows = rows.length; ctx.info.levels = zs.length;
    return;
  }
  let order = rows.slice(), side = 0;   // side 0: the tool is at the low end of a row, 1: the high end
  const s0 = at(xa, order[0], 0);
  P.rapid(s0[0], s0[1], h.clearance);
  P.rapidZ(h.feed);
  for (const z of zs) {
    P.feedZ(z, sp.plunge);   // outside the stock
    order.forEach((v, i) => {
      side = 1 - side;
      const e = at(side ? xb : xa, v, z);
      P.feed(e[0], e[1], z, sp.feed);
      if (i < order.length - 1) { const n2 = at(side ? xb : xa, order[i + 1], z); P.feed(n2[0], n2[1], z, sp.feed); }
    });
    order = order.reverse();
  }
  P.rapidZ(h.clearance);
  ctx.info.rows = rows.length; ctx.info.levels = zs.length;
}

function opPocket(op, ctx, P) {
  const { model, tool, sp } = ctx;
  let p = op.params;
  const R = tool.d / 2;
  if (!KINDS[tool.kind].mills || tool.kind === 'chamfer') throw new Error(t('mfg.pocket.tool'));
  // 0.14 MW.275: a detail operation takes the main one's shapes, depth and allowance and cuts what the main bit left
  const dt = op.restOf ? detailOf(op, ctx) : null;
  if (dt) { op = dt.op; p = op.params; ctx.op = op; }
  let regs = pocketRegions(op, dt ? { ...ctx, tool: dt.tool } : ctx);
  if (!regs.length) throw new Error(t('mfg.pocket.pick'));
  if (dt) regs = regs.filter((r) => r.use !== 'main');
  else if (hasDetail(op, ctx)) regs = regs.filter((r) => r.use !== 'detail');
  const s = p.stepover * tool.d;
  let first = true;
  for (const reg of regs) {
    const bottom0 = reg.bottom - (reg.through ? p.breakthrough : 0);
    const h = heights(op, ctx, null, bottom0);
    const roughBottom = h.bottom + p.leaveAxial;
    const zs = levels(h.top, roughBottom, p.stepdown);
    if (!zs.length) { ctx.warn(t('cam.adaptive.warn.nothing', { what: reg.what })); continue; }
    const d0 = R + p.leave;
    if (dt && reg.use !== 'detail') {
      const rm = dt.tool.d / 2, core = O.offsetRegion(reg.loops, rm + p.leave);
      const lv = [];
      for (let d = d0; d < rm + p.leave - 1e-9 && lv.length < 10000; d += s) { const ls = O.offsetRegion(reg.loops, d); if (!ls.length) break; lv.push(ls); }
      // an open face's outer side is only the stock's edge: no corners to clean along it
      const keep = (m) => (!core.length || !O.inside(core, m)) && (!reg.open || O.distToLoops(m, [reg.loops[0]]) > 2 * rm);
      const runs = lv.reverse().flatMap((ls) => beyond(ls, core, rm - R, keep));
      if (!runs.length) continue;
      ctx.info.corners = (ctx.info.corners || 0) + runs.length;
      // the tabs of a kept middle stay: near one, the detail bit goes no deeper than the tab's top
      const tabs = ctx.shared.kept?.get(dt.main.id) || [];
      const near = (m) => tabs.some((k) => O.dist(m, k.c) < k.reach + R);
      const discs = tabs.map((k) => [O.circle(k.c, k.reach + R)]);
      const tri = tabs.length && tabs[0].t ? (q) => triFloor(tabs, q, R) : null;
      const at = (z) => (!tabs.length || z >= tabs[0].top - 1e-9 ? runs : tri ? runs.map((run) => ({ ...run, floor: tri })) : runs.flatMap((run) => [
        ...clipLoops([run.prims], discs.flat(), (m) => !near(m), run.closed),
        ...clipLoops([run.prims], discs.flat(), near, run.closed).map((r) => ({ ...r, z: tabs[0].top })),
      ]));
      cutRuns(P, at, zs, h, p, sp, ctx);
      continue;
    }
    if (p.middle === 'keep' && keepMiddle(reg, h, d0, ctx, P)) { first = false; continue; }
    const tree = offsetTree(reg.loops, d0, s);
    if (!tree.length) { ctx.warn(t('cam.adaptive.warn.fit', { d: fmt(tool.d), what: reg.what })); continue; }
    const raster = p.pattern === 'raster' ? rasterPasses(reg.loops, d0, s, ctx) : null;
    ctx.info.loops = (ctx.info.loops || 0) + (raster ? raster.core.length : countLoops(tree));
    if (first) { P.rapid(...(raster ? (raster.runs[0]?.[0][0] || raster.core[0][0].s) : firstPoint(tree)), h.clearance); first = false; }
    let zFrom = h.top;
    for (const z of zs) {
      if (raster) rasterLevel(raster.runs, raster.core, z, zFrom, h, reg.loops, d0, ctx, P);
      else clearLevel(tree, z, zFrom, h, reg.loops, d0, ctx, P);
      zFrom = z;
    }
    // finishing: a floor pass (axial stock left) or the walls at r
    if (p.finish && (p.leave > 0 || p.leaveAxial > 0)) {
      if (p.leaveAxial > 0) {
        const t2 = offsetTree(reg.loops, R, s);
        if (t2.length && raster) { const f = rasterPasses(reg.loops, R, s, ctx); rasterLevel(f.runs, f.core, h.bottom, roughBottom, h, reg.loops, R, ctx, P); }
        else if (t2.length) clearLevel(t2, h.bottom, roughBottom, h, reg.loops, R, ctx, P);
      } else {
        const walls = O.offsetRegion(reg.loops, R);
        for (const w of walls) {
          const { loop } = O.startNearest(w, P.pos);
          const start = loop[0].s;
          const near = O.closestOnPrim(start, nearestPrimOf(tree[0].loops, start));
          P.rapidZ(h.retract);
          P.rapid(near.p[0], near.p[1], h.retract);
          P.rapidZ(h.bottom + p.feedHeight);
          P.feedZ(h.bottom, sp.plunge);
          P.feed(start[0], start[1], h.bottom, sp.feed);
          P.loop(relieved(loop, reliefOpts(p, tool, R, reg.loops), ctx), h.bottom, sp.feed);
          P.feed(near.p[0], near.p[1], h.bottom, sp.feed);
        }
      }
      if (h.top - h.bottom > tool.fluteLen) ctx.warn(t('mfg.pocket.finish_deep', { depth: fmt(h.top - h.bottom), flute: fmt(tool.fluteLen) }), fluteFix(tool, h.top - h.bottom));
    }
    P.rapidZ(h.retract);
  }
  if (P.pos) P.rapidZ(endZ(ctx, p));
}
/**
 * The narrowest middle (mm) worth keeping as a blank, by the material's base: what is soft or splits wants more width to come out
 * whole. Starting figures, not test data; the operation's "Smallest middle to keep" overrides them.
 */
export const MIN_MIDDLE = { steel: 1.5, stainless: 1.5, brass: 2, aluminum: 2, plastic: 4, wood: 5 };
/**
 * A through pocket that keeps its middle: only the groove along the walls is cut (one tool wide), so the middle comes out as a
 * solid offcut instead of chips. Tabs hold it until the program has ended. → false when this region has to be cleared as usual
 * (it stops part way, there is no middle, or the groove is too short for its tabs); a warning says why.
 */
function keepMiddle(reg, h, d0, ctx, P) {
  const { model, tool, sp } = ctx;
  const p = ctx.op.params, R = tool.d / 2;
  const usual = (key) => { ctx.warn(t(key, { what: reg.what })); return false; };
  if (!reg.through && !(reg.bottom <= model.bottom + model.tol)) return usual('mfg.keep.warn.part_way');
  // even a very small middle is a usable blank, so a tight opening gives up groove width, then tab width, then tabs, before the middle
  let extra = (p.grooveWidth - 1) * tool.d;
  const big = (e, width) => O.offsetRegion(reg.loops, d0 + e + R + width / 2).length > 0;
  // the narrowest middle worth keeping: the typed figure, else the material's (never under 0.5 mm, which cannot be held)
  const mat = materialOf(ctx.setup);
  const least = Math.max(0.5, p.minMiddle > 0 ? p.minMiddle : MIN_MIDDLE[mat.base || ctx.setup.material] ?? MIN_MIDDLE.aluminum);
  if (extra > 0 && !big(extra, least)) extra = 0;
  if (!big(extra, 0.5)) return usual('mfg.keep.warn.none');
  if (!big(extra, least)) { ctx.warn(t('mfg.keep.warn.narrow', { what: reg.what, width: fmt(least) })); return false; }
  const core = O.offsetRegion(reg.loops, d0 + extra + R);
  const loops = O.offsetRegion(reg.loops, d0), inner = extra > 1e-9 ? O.offsetRegion(reg.loops, d0 + extra) : [];
  const shortest = Math.min(...[...loops, ...inner].map((l) => O.loopLength(l)));
  let tabs = p.tabs, tabW = p.tabWidth;
  if (tabs > 0 && (tabW + tool.d) * tabs >= shortest) {
    const least = Math.min(1, p.tabWidth);   // a tab narrower than 1 mm does not hold
    while (tabs > 2 && (least + tool.d) * tabs >= shortest) tabs--;
    if ((least + tool.d) * tabs >= shortest) return usual('mfg.keep.warn.short');
    tabW = Math.max(least, Math.min(p.tabWidth, (0.9 * shortest) / tabs - tool.d));
    ctx.warn(t('mfg.keep.warn.small_tabs', { what: reg.what, n: tabs, width: fmt(tabW) }));
  }
  const w = tabW + tool.d;
  if (O.inside(core, [0, 0])) ctx.warn(t('mfg.keep.warn.zero', { what: reg.what }));
  // a region picked by its bottom edges is not marked through: the tool still has to break out underneath
  const bottom = reg.through || p.bottom !== null ? h.bottom : h.bottom - p.breakthrough;
  const zs = levels(h.top, bottom, p.grooveStep > 0 ? p.grooveStep : p.stepdown);
  const tabH = p.tabHeight + Math.max(0, reg.bottom - bottom);   // the tab's thickness is measured from the part's underside
  const tabTop = bottom + tabH;
  const q = { ...p, tabHeight: tabH }, hh = { ...h, bottom };
  // the tabs sit at the same places on every pass, or a wide groove would cut through them
  const centres = tabs > 0 ? loops.flatMap((l) => Array.from({ length: tabs }, (_, k) => pointAtShare(l, (k + 0.5) / tabs))) : [];
  // One pass. It starts in the widest gap between tabs and ramps in whole laps, so every plunge and every lap ends clear of a tab,
  // and no move over a tab goes below its top.
  const pass = (path, levelsDown, zTop) => {
    const L = O.loopLength(path), slack = 1.5 * (extra + p.leave) + 0.01;
    const here = centres.filter((c) => O.distToLoops(c, [path]) <= slack);
    const zones = zonesOf(here.map((c) => arcOf(path, c)), w, L);
    let gap = 0, mid = 0, end = zones.length ? Math.max(...zones.map((z) => z.b)) - L : 0;
    for (const z of zones) { if (z.a - end > gap) { gap = z.a - end; mid = (end + z.a) / 2; } end = Math.max(end, z.b); }
    const loop = zones.length ? O.startNearest(path, pointAtShare(path, (((mid % L) + L) % L) / L)).loop
      : O.startNearest(path, P.pos ? [P.pos[0], P.pos[1]] : [model.stock.min[0], model.stock.min[1]]).loop;
    const tri = triOf({ ...q, tabWidth: tabW, tabHeight: p.tabHeight }, tool, loop, here.length ? here : null, 0, tabTop);
    const pieces = tabPieces(loop, zonesOf(here.map((c) => arcOf(loop, c)), w, L)), start = loop[0].s;
    if (!P.pos) P.rapid(start[0], start[1], h.clearance);
    P.rapidZ(h.retract);
    P.rapid(start[0], start[1], h.retract);
    P.rapidZ(zTop + p.feedHeight);
    P.feedZ(zTop, sp.plunge);
    let zFrom = zTop;
    for (const z of levelsDown) {
      const laps = Math.max(1, Math.ceil((zFrom - z) / Math.tan((p.rampAngle * Math.PI) / 180) / L - 1e-9));
      let acc = 0;
      if (tri) {
        for (let lap = 0; lap < laps; lap++) runTri(P, loop, zFrom + (z - zFrom) * (lap / laps), zFrom + (z - zFrom) * ((lap + 1) / laps), tri, sp, sp.ramp);
        runTri(P, loop, z, z, tri, sp, sp.feed);
        zFrom = z;
        continue;
      }
      for (let lap = 0; lap < laps; lap++) for (const pc of pieces) {
        const za = zFrom + (z - zFrom) * (acc / (laps * L)), zb = zFrom + (z - zFrom) * ((acc += O.loopLength(pc.prims)) / (laps * L));
        if (!pc.onTab || zb >= tabTop - 1e-9) { P.feedZ(za, sp.plunge); P.ramp(pc.prims, za, zb, sp.ramp); }
        else if (za >= tabTop - 1e-9) P.ramp(pc.prims, za, tabTop, sp.ramp);
        else { P.feedZ(tabTop, sp.plunge); P.loop(pc.prims, tabTop, sp.feed); }
      }
      for (const pc of pieces) {
        const zc = pc.onTab ? Math.max(z, tabTop) : z;
        P.feedZ(zc, sp.plunge);
        P.loop(pc.prims, zc, sp.feed);
      }
      zFrom = z;
    }
    P.rapidZ(h.retract);
  };
  if (centres.length) {   // a detail bit that follows stays above them
    const known = (ctx.shared.kept ||= new Map());
    const shaped = (c) => {
      if (p.tabShape !== 'triangle') return {};
      const lp = [...loops, ...inner].reduce((a, b) => (O.distToLoops(c, [b]) < O.distToLoops(c, [a]) ? b : a));
      return { t: tangentAtArc(lp, arcOf(lp, c)), tw: tabW, base: tabTop - p.tabHeight, peak: tabTop };
    };
    known.set(ctx.op.id, [...(known.get(ctx.op.id) || []), ...centres.map((c) => ({ c, top: tabTop, reach: (p.tabShape === 'triangle' ? tabW / 2 + 2 * R : tabW / 2 + R), ...shaped(c) }))]);
  }
  if (!inner.length) for (const l of loops) pass(l, zs, h.top);
  else zs.forEach((z, i) => { for (const l of [...inner, ...loops]) pass(l, [z], i ? zs[i - 1] : h.top); });
  if (p.finish && p.leave > 0) for (const w2 of O.offsetRegion(reg.loops, R)) pass(w2, [bottom], zs.length > 1 ? zs[zs.length - 2] : h.top);
  if (!(p.tabs > 0)) ctx.warn(t('mfg.keep.warn.loose', { what: reg.what }));
  if (h.top - bottom > tool.fluteLen) ctx.warn(t('mfg.contour.deep', { depth: fmt(h.top - bottom), flute: fmt(tool.fluteLen) }), fluteFix(tool, h.top - bottom));
  ctx.info.kept = (ctx.info.kept || 0) + core.reduce((sum, l) => sum + O.loopArea(l), 0) * Math.max(0, h.top - Math.max(reg.bottom, bottom));
  ctx.info.levels = zs.length;
  return true;
}
function insideAlong(a, b, loops) {
  const n = Math.max(1, Math.ceil(O.dist(a, b) / 0.25));
  for (let i = 1; i < n; i++) if (!O.inside(loops, [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n])) return false;
  return true;
}
function nearestPrimOf(loops, q) {
  let best = null, bd = Infinity;
  for (const l of loops) for (const p of l) { const d = O.distToPrim(q, p); if (d < bd) { bd = d; best = p; } }
  return best;
}
function firstPoint(tree) { let n = tree[0]; while (n.children.length) n = n.children[0]; return n.loops[0][0].s; }
const countLoops = (nodes) => nodes.reduce((s, n) => s + n.loops.length + countLoops(n.children), 0);

/**
 * Offset levels d0, d0 + s, … as a tree of components: node {d, loops (outer first, then its holes), children}.
 */
export function offsetTree(region, d0, s) {
  const lv = [];
  for (let k = 0; k < 10000; k++) {
    const ls = O.offsetRegion(region, d0 + k * s);
    if (!ls.length) break;
    lv.push(components(ls, d0 + k * s));
  }
  for (let k = lv.length - 1; k > 0; k--) {
    for (const c of lv[k]) {
      const q = O.pointAt(c.loops[0][0], 0);
      const parent = lv[k - 1].find((pc) => O.inside(pc.loops, q)) || lv[k - 1][0];
      parent.children.push(c);
    }
  }
  return lv[0] || [];
}
function components(loops, d) {
  const outers = loops.filter((l) => O.loopArea(l) > 0), holes = loops.filter((l) => O.loopArea(l) < 0);
  const comps = outers.map((l) => ({ d, loops: [l], children: [], area: O.loopArea(l) }));
  for (const h of holes) {
    const q = O.pointAt(h[0], 0);
    const owner = comps.filter((c) => O.inside([c.loops[0]], q)).sort((a, b) => a.area - b.area)[0];
    if (owner) owner.loops.push(h);
  }
  return comps;
}

/** Cut one depth: every component tree inside-out, with entries and links. */
function clearLevel(tree, z, zFrom, h, region, d0, ctx, P) {
  const { tool, sp } = ctx;
  const p = ctx.op.params;
  const ro = reliefOpts(p, tool, d0, region);   // 0.13 MW.19: only the wall pass (the outermost offset) has the inside corners
  let down = false;   // the tool is at z inside cleared material
  const enter = (node, loop) => {
    // retract, go over the start, come down to just above the cleared level, then helix / ramp / plunge
    const room = node.d - d0;
    let rho = p.helixR * tool.d;
    if (p.entry === 'helix' && room < rho) rho = room >= 0.1 * tool.d ? room : 0;
    const start = loop[0].s;
    P.rapidZ(h.retract);
    if (p.entry === 'helix' && rho > 0) {
      const hs = [start[0] + rho, start[1]];
      P.rapid(hs[0], hs[1], h.retract);
      P.rapidZ(zFrom + p.feedHeight);
      P.feedZ(zFrom, sp.plunge);
      const pitch = 2 * Math.PI * rho * Math.tan((p.rampAngle * Math.PI) / 180);
      const halves = Math.max(1, Math.ceil((zFrom - z) / (pitch / 2) - 1e-9));
      let zz = zFrom;
      for (let i = 0; i < halves; i++) {
        const zn = zFrom - ((zFrom - z) * (i + 1)) / halves;
        P.prim(O.arc(start, rho, i % 2 ? Math.PI : 0, Math.PI), zz, zn, sp.ramp);
        zz = zn;
      }
      P.loop([O.circle(start, rho, true, halves % 2 ? Math.PI : 0)], z, sp.feed);
      P.feed(start[0], start[1], z, sp.feed);
      ctx.info.entries = (ctx.info.entries || 0) + 1;
    } else if (p.entry !== 'plunge') {
      P.rapid(start[0], start[1], h.retract);
      P.rapidZ(zFrom + p.feedHeight);
      P.feedZ(zFrom, sp.plunge);
      const need = (zFrom - z) / Math.tan((p.rampAngle * Math.PI) / 180);
      const L = O.loopLength(loop);
      const turns = Math.floor(need / L);
      const prims = [];
      for (let i = 0; i < turns; i++) prims.push(...loop);
      const rest = need - turns * L;
      const tail = rest > 1e-9 ? O.splitAtLengths(loop, [rest])[0] : [];
      prims.push(...tail);
      P.ramp(prims, zFrom, z, sp.ramp);
      // one full loop at depth from where the ramp stopped (cleans the ramp's slope)
      const { loop: l2 } = O.startNearest(loop, [P.pos[0], P.pos[1]]);
      P.loop(node.d - d0 < 1e-9 ? relieved(l2, ro, ctx) : l2, z, sp.feed);
      ctx.info.entries = (ctx.info.entries || 0) + 1;
      return 'ramped';
    } else {
      P.rapid(start[0], start[1], h.retract);
      P.rapidZ(zFrom + p.feedHeight);
      P.feedZ(z, sp.plunge);
      ctx.info.entries = (ctx.info.entries || 0) + 1;
    }
    return 'entered';
  };
  const cutNode = (node) => {
    for (const c of node.children) cutNode(c);
    // this component's loops, nearest first
    const todo = node.loops.slice();
    while (todo.length) {
      let bi = 0, bd = Infinity, bl = null;
      todo.forEach((l, i) => { const r = O.startNearest(l, P.pos ? [P.pos[0], P.pos[1]] : l[0].s); if (r.d < bd) { bd = r.d; bi = i; bl = r.loop; } });
      todo.splice(bi, 1);
      const loop = bl;
      const start = loop[0].s;
      const here = P.pos ? [P.pos[0], P.pos[1]] : null;
      // stay down when the move keeps r from the walls and is short (a step out to the next loop) or runs
      // through this component's inside, which its inner loops have already cleared
      if (down && here && safeLink(here, start, region, d0) && (O.dist(here, start) <= 2 * tool.d + 1e-9 || insideAlong(here, start, node.loops))) {
        P.feed(start[0], start[1], z, sp.feed);
        P.loop(node.d - d0 < 1e-9 ? relieved(loop, ro, ctx) : loop, z, sp.feed);
      } else {
        const how = enter(node, loop);
        if (how !== 'ramped') P.loop(node.d - d0 < 1e-9 ? relieved(loop, ro, ctx) : loop, z, sp.feed);
      }
      down = true;
    }
  };
  for (const root of tree) { down = false; cutNode(root); }
  P.rapidZ(h.retract);
}

function opContour(op, ctx, P) {
  const { model, tool, sp } = ctx;
  let p = op.params;
  const R = tool.d / 2;
  if (!KINDS[tool.kind].mills) throw new Error(t('mfg.contour.tool'));
  const dt = op.restOf ? detailOf(op, ctx) : null;   // 0.14 MW.275
  if (dt) { op = dt.op; p = op.params; ctx.op = op; }
  let sets = outlineSets(op, ctx, p.side, p.holes);
  if (!sets.length) throw new Error(t('mfg.contour.pick'));
  if (dt) sets = sets.filter((x) => x.use !== 'main');
  else if (hasDetail(op, ctx)) sets = sets.filter((x) => x.use !== 'detail');
  let pathNo = 0;   // 0.14 MW.472: the loop index a hand-placed tab names, counted over every path of the operation
  ctx.info.outlines = sets.map((x) => ({ open: !!x.open, length: +(x.open ? O.loopLength(x.chain) : Math.max(...x.loops.map(O.loopLength))).toFixed(3), side: x.side }));   // 0.14 MW.308: for the side list in the panel
  contourDrawn(sets.filter((x) => x.drawn), op, ctx, P);   // 0.16 MW.1777
  for (const set of sets) {
    if (set.drawn) continue;
    if (set.open) { contourOpen(set, op, ctx, P); continue; }
    const onLine = set.side === 'on';
    const d = onLine ? 0 : R + p.leave;
    const grow = set.side === 'outside';
    if (dt && set.use !== 'detail') { contourCorners(set, dt, ctx, P); continue; }
    let paths = O.offsetRegion(set.loops, grow ? -d : d);
    if (!paths.length) { ctx.warn(t('mfg.contour.fit', { d: fmt(tool.d) })); continue; }
    const rawPaths = paths;   // as the offset makes them: a hand-placed tab's share is measured along these (0.14 MW.472)
    if (grow === p.climb) paths = paths.map(O.reverseLoop);   // climb: material on the right
    const bottom0 = set.bottom - (set.through ? p.breakthrough : 0);
    const h = heights(op, ctx, null, bottom0);
    const zs = levels(h.top, h.bottom, p.stepdown);
    if (!zs.length) { ctx.warn(t('mfg.contour.nothing')); continue; }
    const ro = onLine ? null : reliefOpts(p, tool, d, set.loops);   // 0.13 MW.19
    // 0.14 MW.472: a finish pass: depth passes stand `fin` off the wall, then one pass at full depth on the true outline
    const fin = !onLine && p.finish > 0 ? p.finish : 0;
    let rough = null, rawRough = null;
    if (fin > 0) {
      rawRough = O.offsetRegion(set.loops, grow ? -(d + fin) : d + fin);
      if (rawRough.length !== paths.length) { ctx.warn(t('mfg.contour.finish_fit', { amount: fmt(fin) })); rawRough = null; }
      else rough = grow === p.climb ? rawRough.map(O.reverseLoop) : rawRough;
    }
    // 0.14 MW.472: what the finished-part view draws: the outline, the cut channel (to the tool's width), the heights, the tab size
    const ptsOf = (loops) => loops.map((l) => l.flatMap((q) => O.samplePrim(q, 0.02, 1).slice(0, -1)).map((q) => [+q[0].toFixed(3), +q[1].toFixed(3)]));
    // 0.16 MW.1157: an inside cut gets a view too, marked `inside`: its outline is the opening, its channel the part left to drop
    if (!onLine) (ctx.info.cutView ||= []).push({ grow, inside: !grow, z: [h.bottom, set.z ?? h.top], tabTop: h.bottom + p.tabHeight, tabW: p.tabWidth, tabH: p.tabHeight, ...(p.tabShape === 'triangle' ? { tri: true } : {}), R, outline: ptsOf(set.loops), channel: ptsOf(O.offsetRegion(set.loops, grow ? -(d + R) : d + R)) });
    const hand = Array.isArray(p.tabAt) && p.tabAt.length ? p.tabAt : null;
    const tabsOn = (set.tabs ?? set.side === 'outside') && (hand || p.tabs > 0);
    const wTab = p.tabWidth + tool.d;
    if (h.top - h.bottom > tool.fluteLen) ctx.warn(t('mfg.contour.deep', { depth: fmt(h.top - h.bottom), flute: fmt(tool.fluteLen) }), fluteFix(tool, h.top - h.bottom));
    for (const [pi0, path0] of paths.entries()) {
      const pi = pathNo++, raw = rawPaths[pi0];
      // 0.15 MW.742: a picked start point, kept as a share of this path as the offset makes it (like a hand-placed tab)
      const picked = (p.startAt || []).find((e) => e[0] === pi);
      const startPt = picked ? pointAtShare(raw, picked[1]) : null;
      // hand-placed tabs of this path: the ones that fit (not on a corner, not touching another); the rest are said so
      let shares = null;
      if (tabsOn && hand) {
        shares = [];
        const mine = hand.filter((e) => e[0] === pi).map((e) => e[1]);
        const view = mine.map((sh) => { const why = checkTab(raw, sh, wTab, shares); if (!why) shares.push(sh); return { s: sh, why }; });
        for (const v of view) if (v.why) ctx.warn(t('mfg.tab.refused.' + v.why, { at: fmt(v.s * 100, 1) }));
        (ctx.info.tabView ||= []).push({ i: pi, cv: onLine ? -1 : ctx.info.cutView.length - 1, w: wTab, L: O.loopLength(raw), corners: cornerSpans(raw).map((c) => [+c[0].toFixed(4), +c[1].toFixed(4)]), tabs: view, pts: raw.flatMap((q) => O.samplePrim(q, 0.02, 1).slice(0, -1)).map((q) => [+q[0].toFixed(3), +q[1].toFixed(3)]) });
      }
      const pass = (path, zsL, spd, rawX, roX, isFinish, record, dWall = d) => {
        let { loop } = O.startNearest(path, startPt || (P.pos ? [P.pos[0], P.pos[1]] : [model.stock.min[0], model.stock.min[1]]));
        const air = (q) => O.inside(set.loops, q) === !grow && O.distToLoops(q, set.loops, d - 1e-6) >= d - 1e-6;
        const steadyOn = p.steady && !isFinish;   // 0.14 MW.308: one spiral to the bottom, then one flat turn (no lead: the spiral is the entry)
        const chosen = newLead(p);
        const keeper = (lp) => leadKeeper(ctx, set, lp[0].s, dWall, !grow, h.bottom);
        // 0.15 MW.742: with no start picked and a chosen lead that does not fit in full here (a corner), start mid-way along the longest side
        if (chosen && !startPt && !onLine && !steadyOn && !leadsFit(loop, ctx, p, keeper(loop), [1, -1])) {
          const long = path.reduce((a, b) => (O.lengthOf(b) > O.lengthOf(a) + 1e-9 ? b : a));
          const alt = O.startNearest(path, O.pointAt(long, 0.5)).loop;
          if (leadsFit(alt, ctx, p, keeper(alt), [1, -1])) loop = alt;
        }
        const keep = chosen ? keeper(loop) : null;
        const lead = onLine || steadyOn ? null : chosen ? leadEnds(loop, ctx, p, keep, [1, -1], record ? pi : null) : leadArcs(loop, p.lead * tool.d, air);
        if (chosen && (onLine || steadyOn) && (p.leadIn || p.leadOut)) warnOnce(ctx, t(onLine ? 'mfg.lead.on_line' : 'mfg.lead.steady'));
        const ramps = (p.ramp || p.steady) && !isFinish;
        const start = lead?.inn ? lead.inn.s : loop[0].s;
        // a path that starts on a triangle tab goes down no further than the tab's side there
        const startZ = (z) => {
          if (!tabsOn || z >= h.bottom + p.tabHeight - 1e-9) return z;
          const tri = triOf(p, tool, loop, shares ? shares.map((sh) => pointAtShare(rawX, sh)) : null, p.tabs, h.bottom + p.tabHeight);
          return tri ? Math.max(z, triHeight(tri, 0)) : z;
        };
        if (record) (ctx.info.startView ||= []).push({ i: pi, s: picked ? picked[1] : shareOfPoint(raw, loop[0].s), picked: !!picked, at: loop[0].s.map((v) => +v.toFixed(4)), pts: raw.flatMap((q) => O.samplePrim(q, 0.02, 1).slice(0, -1)).map((q) => [+q[0].toFixed(3), +q[1].toFixed(3)]) });
        if (!P.pos) P.rapid(start[0], start[1], h.clearance);
        P.rapidZ(h.retract);
        P.rapid(start[0], start[1], h.retract);
        let zFrom = isFinish ? zsL[0] : h.top;
        // the tabs: hand-placed (a point each), or by count when a ramp has to know where they are
        let spec = null;
        if (tabsOn && shares) spec = { pts: shares.map((sh) => pointAtShare(rawX, sh)), w: wTab };
        else if (tabsOn && ramps && !lead && wTab * p.tabs < O.loopLength(loop)) spec = { pts: Array.from({ length: p.tabs }, (_, k) => pointAtShare(loop, (k + 0.5) / p.tabs)), w: wTab };
        if (spec && p.tabShape === 'triangle') spec.tri = { tw: p.tabWidth, flat: tool.d, base: h.bottom, peak: h.bottom + p.tabHeight };
        if (record && tabsOn && !shares) {   // by count: say where they fall, as shares of the offset path, so the view can show them and a drag can start from them
          const L = O.loopLength(loop);
          if (wTab * p.tabs < L) (ctx.info.tabView ||= []).push({ i: pi, cv: onLine ? -1 : ctx.info.cutView.length - 1, w: wTab, L: O.loopLength(raw), corners: cornerSpans(raw).map((c) => [+c[0].toFixed(4), +c[1].toFixed(4)]), tabs: Array.from({ length: p.tabs }, (_, k) => ({ s: shareOfPoint(raw, pointAtShare(loop, (k + 0.5) / p.tabs)), why: null })), pts: raw.flatMap((q) => O.samplePrim(q, 0.02, 1).slice(0, -1)).map((q) => [+q[0].toFixed(3), +q[1].toFixed(3)]) });
        }
        const tabTop = h.bottom + p.tabHeight;
        if (steadyOn) {
          const lp = loop, L = O.loopLength(lp), zEnd = zsL[zsL.length - 1];
          P.rapidZ(zFrom + p.feedHeight);
          const drop = Math.min(p.stepdown, L * Math.tan((p.rampAngle * Math.PI) / 180));   // per turn: the step-down, or less when the ramp angle is shallower
          const turns = Math.max(1, Math.ceil((zFrom - zEnd) / Math.max(drop, 1e-9) - 1e-9));
          P.feedZ(zFrom, spd.plunge);
          if (spec && spec.pts.length && zEnd < tabTop - 1e-9) {
            rampTabs(P, lp, spec, zFrom, zEnd, turns * L, tabTop, spd);   // lifts over each tab as it goes
            cutWithTabs(P, O.startNearest(lp, [P.pos[0], P.pos[1]]).loop, zEnd, set, h, p, tool, spd, roX, record ? ctx : null, spec);
          } else {
            P.ramp(Array.from({ length: turns }, () => lp).flat(), zFrom, zEnd, spd.ramp);
            P.loop(relieved(lp, roX, ctx), zEnd, spd.feed);
          }
          ctx.info.steadyTurns = turns;
          P.rapidZ(h.retract);
          return;
        }
        zsL.forEach((z, li) => {
          if (li === 0 || (!lead && !ramps)) {
            if (li > 0) { P.rapidZ(h.retract); P.rapid(start[0], start[1], h.retract); }
            P.rapidZ(zFrom + p.feedHeight);
          }
          if (ramps && !lead) {
            // ramp along the path from where the tool is, then one full loop at depth
            const lp = O.startNearest(loop, [P.pos[0], P.pos[1]]).loop;
            const need = (zFrom - z) / Math.tan((p.rampAngle * Math.PI) / 180);
            const L = O.loopLength(lp);
            if (spec && spec.pts.length && z < tabTop - 1e-9) {
              // 0.14 MW.472: the ramp lifts over each tab (never below the tab's top there), then the loop at depth keeps them
              rampTabs(P, lp, spec, zFrom, z, need, tabTop, spd);
              cutWithTabs(P, O.startNearest(lp, [P.pos[0], P.pos[1]]).loop, z, set, h, p, tool, spd, roX, record ? ctx : null, spec);
            } else {
              const prims = [];
              for (let i = 0; i < Math.floor(need / L); i++) prims.push(...lp);
              const rest = need - Math.floor(need / L) * L;
              if (rest > 1e-9) prims.push(...O.splitAtLengths(lp, [rest])[0]);
              P.feedZ(zFrom, spd.plunge);
              P.ramp(prims, zFrom, z, spd.ramp);
              P.loop(relieved(O.startNearest(lp, [P.pos[0], P.pos[1]]).loop, roX, ctx), z, spd.feed);
            }
          } else {
            P.feedZ(startZ(z), spd.plunge);
            if (lead?.inn) P.prim(lead.inn, startZ(z), startZ(z), spd.feed);
            cutWithTabs(P, loop, z, set, h, p, tool, spd, roX, record ? ctx : null, shares ? spec : null);
            if (lead) {
              if (lead.out) P.prim(lead.out, startZ(z), startZ(z), spd.feed);
              // stay down: back along the air side to the lead-in start for the next depth
              if (li < zsL.length - 1) {
                const e = [P.pos[0], P.pos[1]];
                if (O.dist(e, start) < 1e-9 || (keep ? keep(O.line(e, start)) : safeAirLine(e, start, air))) P.feed(start[0], start[1], z, spd.feed);
                else { P.rapidZ(h.retract); P.rapid(start[0], start[1], h.retract); P.rapidZ(z + p.feedHeight); }
              }
            }
          }
          zFrom = z;
        });
        P.rapidZ(h.retract);
      };
      if (rough) {
        pass(rough[pi0], zs, sp, rawRough[pi0], null, false, false, d + fin);
        pass(path0, [h.bottom], p.finishFeed > 0 ? { ...sp, feed: p.finishFeed } : sp, raw, ro, true, true);
      } else pass(path0, zs, sp, raw, ro, false, true);
    }
    ctx.info.levels = zs.length;
  }
  if ((p.startAt || []).some((e) => e[0] >= pathNo)) ctx.warn(t('mfg.start.gone'));
  if (P.pos) P.rapidZ(endZ(ctx, p));
}
const warnOnce = (ctx, msg) => { const seen = (ctx.said ||= new Set()); if (!seen.has(msg)) { seen.add(msg); ctx.warn(msg); } };
/**
 * 0.15 MW.742: the air-side check of a lead or of the move back to it: at least `d` from the outline, on the `insideIs` side of
 * it (null = an open line: distance only), and nothing of the part under the tool higher than the cut (or than where the path
 * itself starts, at `from`).
 */
function leadKeeper(ctx, set, from, d, insideIs, bottom) {
  const { model, tool } = ctx, R = tool.d / 2, loops = set.open ? [set.chain] : set.loops;
  const wall = (q) => { const v = O.distToLoops(q, loops); return insideIs === null || O.inside(loops, q) === insideIs ? v : -v; };
  const floor = Math.max(bottom, heightUnder(model.heightAt, from, R)) + 1e-3;
  return (prim) => leadClear(prim, { wall, min: d, height: model.heightAt, R, floor });
}
/** The two leads of a path as they would be made (null = that end has none by choice). */
function tryLeads(path, ctx, p, keep, sides, keepOut = keep) {
  const { tool } = ctx, last = path[path.length - 1];
  const one = (end, kind, len, P, dir, clear) => {
    const r = leadPrim(end, kind, P, dir, kind === 'arc' ? p.lead * tool.d : len ?? LEAD_LENGTH, sides, clear);
    return r && { ...r, kind };
  };
  return [one('in', p.leadIn || 'arc', p.leadInLen, path[0].s, O.tangentAt(path[0], 0), keep), one('out', p.leadOut || 'arc', p.leadOutLen, last.e, O.tangentAt(last, 1), keepOut)];
}
const leadsFit = (path, ctx, p, keep, sides) => tryLeads(path, ctx, p, keep, sides).every((r) => !r || !r.short);
/** The lead-in and lead-out of one path by the operation's own kinds → {inn, out} (either may be null) or null. pi = the path to note, or null. */
function leadEnds(path, ctx, p, keep, sides, pi, keepOut = keep) {
  const [a, b] = tryLeads(path, ctx, p, keep, sides, keepOut).map((r, i) => {
    if (r && r.short) warnOnce(ctx, t(r.prim ? (i ? 'mfg.lead.short_out' : 'mfg.lead.short_in') : (i ? 'mfg.lead.none_out' : 'mfg.lead.none_in'), { len: fmt(r.size) }));
    return r && r.prim ? r : null;
  });
  if (pi !== null) (ctx.info.leadView ||= []).push({ i: pi, in: a && { kind: a.kind, size: +a.size.toFixed(3) }, out: b && { kind: b.kind, size: +b.size.toFixed(3) } });
  return a || b ? { inn: a ? a.prim : null, out: b ? b.prim : null } : null;
}
/** 0.14 MW.275: the detail bit round one outline: only where the main bit's pass stayed too far from the line to reach. */
function contourCorners(set, dt, ctx, P) {
  const { tool, sp } = ctx;
  const p = ctx.op.params, R = tool.d / 2, rm = dt.tool.d / 2;
  if (set.side === 'on') return;   // a cut along the line itself has no corners to clean
  const grow = set.side === 'outside';
  const main = O.offsetRegion(set.loops, grow ? -(rm + p.leave) : rm + p.leave);
  let paths = O.offsetRegion(set.loops, grow ? -(R + p.leave) : R + p.leave);
  if (grow === p.climb) paths = paths.map(O.reverseLoop);
  const runs = beyond(paths, main, rm - R);
  if (!runs.length) return;
  const h = heights(ctx.op, ctx, null, set.bottom - (set.through ? p.breakthrough : 0));
  const zs = levels(h.top, h.bottom, p.stepdown);
  if (!zs.length) return;
  ctx.info.corners = (ctx.info.corners || 0) + runs.length;
  ctx.info.levels = zs.length;
  // the tabs the main bit left stay: near one, the detail bit goes no deeper than the tab's top
  const tabs = ctx.shared.tabs?.get(dt.main.id) || [];
  const reach = p.tabWidth / 2 + rm + R, tabTop = h.bottom + p.tabHeight;
  const discs = tabs.map((c) => [O.circle(c, reach)]);
  const near = (m) => tabs.some((c) => O.dist(m, c) < reach);
  const tri = p.tabShape === 'triangle' ? tabs.filter((c) => c.t).map((c) => ({ c, t: c.t, tw: c.tw, base: c.base, peak: c.peak, reach: reach + R })) : [];
  const at = (z) => {
    if (!discs.length || z >= tabTop - 1e-9) return runs;
    if (tri.length) return runs.map((run) => ({ ...run, floor: (q) => triFloor(tri, q, R) }));
    return runs.flatMap((run) => [
      ...clipLoops([run.prims], discs.flat(), (m) => !near(m), run.closed),
      ...clipLoops([run.prims], discs.flat(), near, run.closed).map((r) => ({ ...r, z: tabTop })),
    ]);
  };
  cutRuns(P, at, zs, h, p, sp, ctx);
}
/** 0.14 MW.308: quarter-circle lead-in and lead-out at the two ends of an open path, on the `away` side of its travel (+1 left, −1 right). */
function leadOpen(path, rho, away, ctx) {
  if (!(rho > 0.01)) return null;
  const P0 = path[0].s, t0 = O.tangentAt(path[0], 0), last = path[path.length - 1], P1 = last.e, t1 = O.tangentAt(last, 1);
  const c0 = [P0[0] - t0[1] * rho * away, P0[1] + t0[0] * rho * away], c1 = [P1[0] - t1[1] * rho * away, P1[1] + t1[0] * rho * away];
  const a0 = Math.atan2(P0[1] - c0[1], P0[0] - c0[0]), a1 = Math.atan2(P1[1] - c1[1], P1[0] - c1[0]), q = (Math.PI / 2) * away;
  ctx.info.leads = (ctx.info.leads || 0) + 1;
  return { inn: O.arc(c0, rho, a0 - q, q, null, P0), out: O.arc(c1, rho, a1, q, P1, null) };
}
function safeAirLine(a, b, air) {
  const n = Math.max(1, Math.ceil(O.dist(a, b) / 0.25));
  for (let i = 0; i <= n; i++) if (!air([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n])) return false;
  return true;
}
/** Quarter-circle lead-in/out arcs on the air side (the tool's left: climb puts material on the right). */
function leadArcs(loop, rho, air) {
  for (let k = 0; k < 4 && rho > 0.01; k++, rho /= 2) {
    const P0 = loop[0].s, t0 = O.tangentAt(loop[0], 0);
    const last = loop[loop.length - 1], t1 = O.tangentAt(last, 1);
    const nA0 = [-t0[1], t0[0]], nA1 = [-t1[1], t1[0]];
    const c0 = [P0[0] + rho * nA0[0], P0[1] + rho * nA0[1]];
    const a0 = Math.atan2(P0[1] - c0[1], P0[0] - c0[0]);
    const inn = O.arc(c0, rho, a0 - Math.PI / 2, Math.PI / 2, null, P0);
    const c1 = [P0[0] + rho * nA1[0], P0[1] + rho * nA1[1]];
    const a1 = Math.atan2(P0[1] - c1[1], P0[0] - c1[0]);
    const out = O.arc(c1, rho, a1, Math.PI / 2, P0, null);
    const pts = [...O.samplePrim(inn, 0.01).slice(0, -1), ...O.samplePrim(out, 0.01).slice(1)];
    if (pts.every(air)) return { inn, out };
  }
  return null;
}
/** 0.14 MW.472: down the loop from zFrom to z over `need` of path (laps of it), lifting over each tab: never below the tab's top inside one. */
function rampTabs(P, lp, spec, zFrom, z, need, tabTop, sp) {
  const L = O.loopLength(lp), zones = zonesOf(spec.pts.map((c) => arcOf(lp, c)), spec.w, L);
  const zAt = (u) => zFrom + (z - zFrom) * (u / need);
  const laps = Array.from({ length: Math.floor(need / L) }, () => L);
  if (need - laps.length * L > 1e-9) laps.push(need - laps.length * L);
  const tri = spec.tri;
  P.feedZ(tri ? Math.max(zFrom, triHeight({ ...tri, centres: spec.pts.map((c) => arcOf(lp, c)), L }, 0)) : zFrom, sp.plunge);
  let acc = 0;
  for (const len of laps) {
    const lap = len >= L - 1e-9 ? lp : O.splitAtLengths(lp, [len])[0];
    if (tri) { runTri(P, lap, zAt(acc), zAt(acc + len), { ...tri, centres: spec.pts.map((c) => arcOf(lp, c)), L }, sp, sp.ramp); acc += len; continue; }
    for (const pc of tabPieces(lap, zones)) {
      const l = O.loopLength(pc.prims), za = zAt(acc), zb = zAt(acc + l);
      acc += l;
      if (!pc.onTab || zb >= tabTop - 1e-9) { P.ramp(pc.prims, za, zb, sp.ramp); continue; }
      if (za >= tabTop - 1e-9) P.ramp(pc.prims, za, tabTop, sp.ramp);
      else { P.feedZ(tabTop, sp.plunge); P.loop(pc.prims, tabTop, sp.feed); }
      P.feedZ(zb, sp.plunge);
    }
  }
}
function cutWithTabs(P, loop, z, set, h, p, tool, sp, ro = null, ctx = null, spec = null) {
  const tabTop = h.bottom + p.tabHeight;
  if (spec ? !spec.pts.length : !(p.tabs > 0)) { P.loop(relieved(loop, ro, ctx), z, sp.feed); return; }
  if (z >= tabTop - 1e-9 || !(set.tabs ?? set.side === 'outside')) { P.loop(relieved(loop, ro, ctx), z, sp.feed); return; }
  const tri = triOf(p, tool, loop, spec ? spec.pts : null, p.tabs, tabTop);
  if (tri) {
    if (ctx) rememberTabs(ctx, loop, tri);
    runTri(P, loop, z, z, tri, sp, sp.feed, ro, ctx);
    return;
  }
  if (spec) {   // 0.14 MW.472: tabs where the person put them
    const zones = zonesOf(spec.pts.map((c) => arcOf(loop, c)), spec.w, O.loopLength(loop));
    if (ctx) {
      const at = (ctx.shared.tabs ||= new Map());
      if (!at.has(ctx.op.id)) at.set(ctx.op.id, []);
      for (const c of spec.pts) if (!at.get(ctx.op.id).some((q) => O.dist(q, c) < 1e-6)) at.get(ctx.op.id).push(c);
    }
    for (const pc of tabPieces(loop, zones)) {
      if (pc.onTab) { P.feedZ(tabTop, sp.plunge); P.loop(relieved(pc.prims, ro, ctx, false), tabTop, sp.feed); P.feedZ(z, sp.plunge); }
      else P.loop(relieved(pc.prims, ro, ctx, false), z, sp.feed);
    }
    return;
  }
  const L = O.loopLength(loop), w = p.tabWidth + tool.d;
  if (w * p.tabs >= L) { P.loop(relieved(loop, ro, ctx), z, sp.feed); return; }
  const cuts = [];
  for (let k = 0; k < p.tabs; k++) { const c = ((k + 0.5) * L) / p.tabs; cuts.push(c - w / 2, c + w / 2); }
  const pieces = O.splitAtLengths(loop, cuts);
  if (ctx) {   // 0.14 MW.275: where the tabs are, for a detail operation that follows
    const at = (ctx.shared.tabs ||= new Map());
    if (!at.has(ctx.op.id)) at.set(ctx.op.id, []);
    for (let k = 0; k < p.tabs; k++) {
      const run = O.splitAtLengths(loop, [((k + 0.5) * L) / p.tabs])[0], c = run[run.length - 1].e;
      if (!at.get(ctx.op.id).some((q) => O.dist(q, c) < 1e-6)) at.get(ctx.op.id).push(c);
    }
  }
  pieces.forEach((pc, i) => {
    const onTab = i % 2 === 1;
    if (!pc.length) return;
    // a corner inside a tab piece is relieved at the tab's top height (the tab itself is never cut); one on a piece's end is left alone
    if (onTab) { P.feedZ(tabTop, sp.plunge); P.loop(relieved(pc, ro, ctx, false), tabTop, sp.feed); P.feedZ(z, sp.plunge); }
    else P.loop(relieved(pc, ro, ctx, false), z, sp.feed);
  });
}

/** Where the triangle tabs of an outline are, with the path's direction there, for a detail operation that follows. */
function rememberTabs(ctx, loop, tri) {
  const at = (ctx.shared.tabs ||= new Map());
  if (!at.has(ctx.op.id)) at.set(ctx.op.id, []);
  const list = at.get(ctx.op.id);
  for (const u of tri.centres) {
    const c = pointAtShare(loop, u / tri.L);
    if (!list.some((q) => O.dist(q, c) < 1e-6)) list.push(Object.assign(c.slice(), { t: tangentAtArc(loop, u), tw: tri.tw, base: tri.base, peak: tri.peak }));
  }
}

/** 0.15 MW.742: the least peck of a shrinking peck when none is typed (mm). */
export const PECK_MIN = 1;
/** The holes a Drill operation is for: the picked ones, a dowel pin set, a diameter range or one diameter. */
function drillList(op, ctx) {
  const { model } = ctx, p = op.params;
  let list = [];
  for (const ref of op.geo.faces) {
    const i = model.faceIndex(ref);
    if (i < 0) throw new Error(t('mfg.drill.gone', { name: ref.name }));
    const hI = model.cylinderInfo(i);
    if (!hI || !hI.hole || !hI.full) throw new Error(t('mfg.drill.pick_holes'));
    list.push({ ...hI, d: 2 * hI.r });
  }
  if (op.pinHoles) list = pinHoleList(ctx);   // 0.14 MW.476: the dowel holes of a two-sided job
  const lo = p.diaMin || 0, hi = p.diaMax || 0, ranged = lo > 0 || hi > 0;   // 0.15 MW.742: every hole in a diameter range
  if (!list.length && ranged) {
    if (hi > 0 && lo > hi) throw new Error(t('mfg.drill.range_order'));
    list = model.holes().filter((x) => inDiameterRange(x.d, lo, hi));
    if (!list.length) throw new Error(t('mfg.drill.range_none'));
  }
  if (!list.length && p.diameter > 0) list = model.holes().filter((x) => Math.abs(x.d - p.diameter) < 1e-3);
  if (!list.length) throw new Error(t('mfg.drill.pick'));
  return list;
}
function opDrill(op, ctx, P) {
  const { model, tool, sp } = ctx;
  const p = op.params;
  const finish = HOLE_CYCLES.includes(p.cycle) ? p.cycle : null;   // MW.1751: tap, ream or bore a hole that is drilled already
  if (finish && tool.kind !== CYCLE_TOOL[finish]) throw new Error(t('mfg.hole.need_' + finish));
  if (!finish && tool.kind !== 'drill') ctx.warn(t('mfg.drill.not_drill'));
  const pitch = finish === 'tap' ? p.pitch || tool.pitch : 0;
  if (finish === 'tap' && Math.abs(pitch - tool.pitch) > 1e-6) throw new Error(t('mfg.hole.pitch_tool', { op: fmt(pitch), tool: fmt(tool.pitch) }));
  const list = drillList(op, ctx);
  const tip = finish ? 0 : profile(tool).tip || 0;
  // 0.16 MW.1013: a chamfer at the rim: the point goes in until it is this wide at the hole's top (a plain cycle, no pecks)
  let cham = !finish && p.chamferDia > 0 ? p.chamferDia : 0;
  if (cham && !(tip > 0)) { ctx.warn(t('mfg.drill.chamfer_flat')); cham = 0; }
  if (cham > tool.d + 1e-9) throw new Error(t('mfg.drill.chamfer_wide', { dia: fmt(cham), d: fmt(tool.d) }));
  const sizes = [...new Set(list.map((x) => fmt(x.d)))];
  if (finish === 'tap') { for (const s of sizes) if (tool.d <= +s + 0.01) ctx.warn(t('mfg.hole.tap_small', { hole: s, d: fmt(tool.d) })); }
  else if (!cham) for (const s of sizes) if (Math.abs(+s - tool.d) > 0.01) ctx.warn(t('mfg.drill.size', { hole: s, d: fmt(tool.d) }));
  // the order: nearest neighbour from the stock's front-left corner unless another one is chosen (cam-holes.js)
  let how = p.order || 'near';
  if (how === 'picked' && (op.pinHoles || !op.geo.faces.length)) { how = 'near'; ctx.info.noPickOrder = true; }
  const order = orderHoles(list, how, [model.stock.min[0], model.stock.min[1]]);
  ctx.info.order = how; ctx.info.travel = travelOf(order);
  const h = heights(op, ctx, null, null);
  const kind = cham ? 'drill' : p.cycle;
  const holes = order.map((x) => {
    let bottom = cham ? x.top - (tip * cham) / tool.d : x.through ? x.bottom - p.breakthrough - (p.fullDiameter ? tip : 0) : x.bottom;
    if (finish === 'tap' && p.tapDepth > 0) {   // the thread's depth; a through hole threaded all the way goes on past it
      const end = x.top - p.tapDepth;
      if (end > x.bottom + 1e-9) bottom = end;
      else if (!x.through && end < x.bottom - 1e-9) ctx.warn(t('mfg.hole.tap_floor', { depth: fmt(p.tapDepth), hole: fmt(x.top - x.bottom) }));
    } else if (finish === 'tap' && !x.through) ctx.warn(t('mfg.hole.tap_blind'));
    const above = Math.max(x.top, ctx.stockAt(x.c[0], x.c[1], tool.d / 2 + 1));
    return { at: x.c.slice(), top: x.top, z: bottom, r: Math.min(h.retract, above + p.rPlane), q: finish || kind === 'drill' ? 0 : p.peck, ret: 'r' };
  });
  if (cham) ctx.info.chamferDepth = (tip * cham) / tool.d;
  // return to R between holes only when the move at R clears the part and the stock
  for (let i = 0; i < holes.length - 1; i++) {
    const a = holes[i], b = holes[i + 1];
    const rz = Math.min(a.r, b.r);
    if (sweptTop(a.at, b.at, tool.d / 2 + 1, ctx) > rz - 0.5 || (ctx.clampZ !== undefined && rz < ctx.clampZ - 1e-9)) a.ret = 'init';
  }
  const first = holes[0];
  P.rapid(first.at[0], first.at[1], h.clearance);
  P.rapidZ(h.retract);
  // 0.15 MW.742: a dwell at the bottom, and pecks that get shorter (no control has a canned cycle for those: the posts write them out)
  const dwell = p.dwell > 0 && finish !== 'tap' ? p.dwell : 0, reduce = !finish && kind !== 'drill' && p.peckReduce > 0 ? p.peckReduce : 0;
  const qmin = reduce ? p.peckMin ?? Math.min(PECK_MIN, p.peck) : 0;
  if (reduce && qmin > p.peck) ctx.warn(t('mfg.drill.peck_min_over', { min: fmt(qmin), peck: fmt(p.peck) }));
  // MW.1751: a tap's feed is exactly pitch × rpm, set here and not through the rounded feeds of speeds()
  if (finish === 'tap') { sp.feed = sp.plunge = pitch * sp.rpm; ctx.info.pitch = pitch; }
  if (finish) ctx.info.cycle = finish;
  P.moves.push({ k: 'cycle', kind, init: h.retract, f: sp.plunge, holes, ...(dwell ? { dwell } : {}), ...(reduce ? { reduce, qmin } : {}),
    ...(finish === 'tap' ? { pitch, ...(tool.leftHand ? { left: true } : {}) } : {}), ...(finish === 'bore' && p.boreOut === 'stop' ? { out: 'stop' } : {}) });
  if (reduce) ctx.info.pecks = peckSteps(p.peck, reduce, qmin, Math.max(...holes.map((x) => x.r - x.z))).map((v) => +v.toFixed(3));
  const last = holes[holes.length - 1];
  P.pos = [last.at[0], last.at[1], last.ret === 'r' ? last.r : h.retract];
  P.rapidZ(h.clearance);
  ctx.info.holes = holes.length;
  const deep = Math.max(...holes.map((x) => x.r - x.z));
  if (deep > tool.fluteLen) ctx.warn(t('mfg.drill.deep', { depth: fmt(deep), flute: fmt(tool.fluteLen) }), fluteFix(tool, deep));
}
/** The pin holes of a two-sided job as drill holes through the stock and pinDepth into the board; a pin that cannot be there stops the operation. */
function pinHoleList(ctx) {
  const sd = ctx.setup.sides, m = ctx.mainModel, d = pinDiaOf(sd, ctx.tool);
  const used = new Set(ctx.study.ops.filter((x) => !x.suppressed && x.type !== 'drill').map((x) => x.tool));   // the cutters that work round the pins
  const tr = Math.max(0, ...(ctx.study.tools || []).filter((x) => used.has(x.id)).map((x) => x.d / 2));
  const out = [];
  for (const q of sd.pins || []) {
    const why = pinProblem(m, sd, q, tr, d);
    if (why) throw new Error(why);
    out.push({ c: [q[0], q[1]], r: d / 2, d, top: m.stock0.max[2], bottom: m.stock0.min[2] - (sd.pinDepth ?? 6), through: false });
  }
  return out;
}
function sweptTop(a, b, r, ctx) {
  const n = Math.max(2, Math.ceil(O.dist(a, b) / 1));
  let m = -Infinity;
  for (let i = 0; i <= n; i++) {
    const q = [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n];
    for (const [dx, dy] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r], [0.7 * r, 0.7 * r], [-0.7 * r, 0.7 * r], [0.7 * r, -0.7 * r], [-0.7 * r, -0.7 * r]]) {
      m = Math.max(m, ctx.model.heightAt(q[0] + dx, q[1] + dy), ctx.stockAt(q[0] + dx, q[1] + dy, 0));
    }
  }
  return m;
}

function opChamfer(op, ctx, P) {
  const { tool, sp } = ctx;
  const p = op.params;
  if (tool.kind !== 'chamfer') throw new Error(t('mfg.chamfer.tool'));
  const beta = (tool.angle / 2) * Math.PI / 180, rt = tool.tipD / 2;
  const depth = p.width / Math.tan(beta);
  const off = rt + p.tipOffset * Math.tan(beta);
  if (rt + (depth + p.tipOffset) * Math.tan(beta) > tool.d / 2 + 1e-9) throw new Error(t('mfg.chamfer.small', { width: fmt(p.width), tip: fmt(p.tipOffset), d: fmt(tool.d) }));
  const sets = outlineSets(op, ctx, 'outside', p.holes);
  if (sets.some((x) => x.open)) throw new Error(t('mfg.edges.not_closed'));   // 0.14 MW.308: open lines are for Contour
  if (!sets.length) throw new Error(t('mfg.chamfer.pick'));
  for (const set of sets) {
    // the chamfer sits on the selection's top edge: a face's own height, a round face's top
    const zt = set.z - depth - p.tipOffset;
    const grow = set.side === 'outside';
    let paths = O.offsetRegion(set.loops, grow ? -off : off);
    paths = grow ? paths.map(O.reverseLoop) : paths;
    const h = heights(op, ctx, null, zt);
    for (const path0 of paths) {
      const { loop } = O.startNearest(path0, P.pos ? [P.pos[0], P.pos[1]] : loopStart(path0));
      const s = loop[0].s;
      if (!P.pos) P.rapid(s[0], s[1], h.clearance);
      P.rapidZ(h.retract);
      P.rapid(s[0], s[1], h.retract);
      P.rapidZ(Math.max(set.z, zt) + p.feedHeight);
      P.feedZ(zt, sp.plunge);
      P.loop(loop, zt, sp.feed);
      P.rapidZ(h.retract);
    }
  }
  if (P.pos) P.rapidZ(endZ(ctx, p));
  ctx.info.depth = depth;
}
const loopStart = (l) => l[0].s;

/** How much wider than the cutter a drilled hole has to be for it to go down in it (mm on the diameter). */
export const HOLE_ROOM = 0.2;
/**
 * The holes the Drill operations before this one have drilled, as entries: [{ c, r (the drill's), full }], full = the depth the
 * drill's whole diameter reaches. Chamfer spots open only a rim and are left out, as is anything drilled from another side.
 */
function drilledHoles(op, ctx) {
  const out = [], ops = ctx.study.ops;
  for (const d of ops.slice(0, Math.max(0, ops.findIndex((o) => o.id === op.id)))) {
    if (d.type !== 'drill' || d.suppressed || (d.side === 'b') !== (op.side === 'b') || isTilted(d.orient)) continue;
    const tool = ctx.study.tools.find((x) => x.id === d.tool);
    if (!tool || tool.kind === 'chamfer' || tool.d < ctx.tool.d + HOLE_ROOM - 1e-9) continue;
    const tip = profile(tool).tip || 0, p = d.params;
    if (p.chamferDia > 0 && tip > 0) continue;
    let list;
    try { list = drillList(d, { ...ctx, tool, op: d }); } catch { continue; }   // that operation says what is wrong with it
    for (const x of list) {
      const z = x.through ? x.bottom - p.breakthrough - (p.fullDiameter ? tip : 0) : x.bottom;
      out.push({ c: x.c.slice(), r: tool.d / 2, full: z + tip });
    }
  }
  return out;
}
function opAdaptive(op, ctx, P) {
  const { model, tool, sp } = ctx;
  const p = op.params, R = tool.d / 2, w = p.engagement * tool.d;
  if (!KINDS[tool.kind].mills || tool.kind === 'chamfer') throw new Error(t('cam.adaptive.err.tool'));
  const regs = pocketRegions(op, ctx);
  if (!regs.length) throw new Error(t('cam.adaptive.err.pick'));
  const drilled = p.entry === 'drilled';
  if (drilled && ((ctx.twoSided && op.side === 'b') || isTilted(op.orient))) throw new Error(t('cam.adaptive.err.drilled_frame'));
  const holes = drilled ? drilledHoles(op, ctx) : [];
  let started = false;
  for (const reg of regs) {
    const bottom0 = reg.bottom - (reg.through ? p.breakthrough : 0);
    const h = heights(op, ctx, null, bottom0);
    const zs = levels(h.top, h.bottom + p.leaveAxial, p.stepdown);
    if (!zs.length) { ctx.warn(t('cam.adaptive.warn.nothing', { what: reg.what })); continue; }
    // the holes that stand far enough from this region's walls, the roomiest first
    const wallGap = (x) => O.distToLoops(x.c, reg.loops);
    const here = holes.filter((x) => O.inside(reg.loops, x.c) && wallGap(x) >= R + p.leave - 1e-6).sort((a, b) => wallGap(b) - wallGap(a));
    const made = new Map();
    const passesFor = (hole) => {
      if (!made.has(hole)) made.set(hole, adaptivePasses(reg.loops, { R, w, leave: p.leave, helixR: p.helixR * tool.d, entry: hole }));
      return made.get(hole);
    };
    const holeAt = (z) => here.find((x) => x.full <= z + 1e-6) || null;
    let A;
    try { A = passesFor(holeAt(zs[0])); } catch { ctx.warn(t('cam.adaptive.warn.fit', { d: fmt(tool.d), what: reg.what })); continue; }
    ctx.info.passes = (ctx.info.passes || 0) + A.passes.length;
    ctx.info.engagement = { w, angle: Math.acos(1 - Math.min(1, w / R)) * 180 / Math.PI, cell: A.cell };
    if (drilled && zs.some((z) => !holeAt(z))) ctx.warn(t('cam.adaptive.warn.no_hole', { what: reg.what, d: fmt(tool.d) }));
    const walls = O.offsetRegion(reg.loops, R + p.leave);
    let zFrom = h.top;
    for (const z of zs) {
      const hole = holeAt(z);
      A = passesFor(hole);
      const c = A.entry.c, er = A.entry.r, start = [c[0] + er, c[1]];
      // in: down a drilled hole, else a helix at the entry (else a plunge where it is farthest from the walls)
      if (!started) { P.rapid(start[0], start[1], h.clearance); started = true; } else { P.rapidZ(h.retract); P.rapid(start[0], start[1], h.retract); }
      P.rapidZ((hole ? z : zFrom) + p.feedHeight);
      if (hole) { P.feedZ(z, sp.plunge); ctx.info.drilled = (ctx.info.drilled || 0) + 1; }
      else if (er > 0.05) {
        const pitch = 2 * Math.PI * er * Math.tan((p.rampAngle * Math.PI) / 180), dz = zFrom + p.feedHeight - z, turns = Math.max(1, Math.ceil(dz / pitch));
        const circ = O.circle(c, er, true, 0);
        P.ramp(Array.from({ length: turns }, () => circ), zFrom + p.feedHeight, z, sp.plunge);
        P.loop([circ], z, sp.feed);
      } else P.feedZ(z, sp.plunge);
      // the passes
      A.passes.forEach((lp, i) => {
        if (i === 0 || A.links[i - 1] === 'down') P.feed(lp[0][0], lp[0][1], z, sp.feed);
        else { P.rapidZ(h.retract); P.rapid(lp[0][0], lp[0][1], h.retract); P.rapidZ(zFrom + p.feedHeight); P.feedZ(z, sp.plunge); }   // rapid only through the level above (cleared), feed the last part
        for (const q of (A.closed[i] ? [...lp.slice(1), lp[0]] : lp.slice(1))) P.feed(q[0], q[1], z, sp.feed);
      });
      // the walls at r + leave (exact)
      for (const wl of walls) {
        const { loop } = O.startNearest(wl, P.pos);
        const s0 = loop[0].s;
        if (safeLink([P.pos[0], P.pos[1]], s0, reg.loops, R + p.leave)) P.feed(s0[0], s0[1], z, sp.feed);
        else { P.rapidZ(h.retract); P.rapid(s0[0], s0[1], h.retract); P.rapidZ(zFrom + p.feedHeight); P.feedZ(z, sp.plunge); }
        P.loop(loop, z, sp.feed);
      }
      zFrom = z;
    }
    P.rapidZ(h.retract);
  }
  if (P.pos) P.rapidZ(endZ(ctx, p));
}

const OPS = { waterline: opWaterline, face: opFace, pocket: opPocket, adaptive: opAdaptive, contour: opContour, drill: opDrill, chamfer: opChamfer, deburr: opDeburr, parallel: opParallel, scallop: opScallop, blend: opBlend, ...ROUGH_OPS, ...MULTI_OPS, ...TURN_OPS, ...PROBE_OPS, ...BORE_OPS, ...ROUND_OPS, ...FLAT_OPS };

/** Can the machine in Setup hold the tool the way this path asks? → a message, or null when it can. */
export function kinProblem(path, machine) {
  try {
    if (path.kind === 'multi') {
      let prev = null;
      for (const m of path.moves) if (m.a) prev = solveAngles(machine, m.a, prev);
      outputTransform(machine, prev || {});
    } else if (path.frame && path.frame.Q) {
      const ang = solveAngles(machine, mulMV(path.frame.Q, [0, 0, 1]));
      outputTransform(machine, ang);
    }
    return null;
  } catch (e) { return kinMessage(e); }
}

// ---------------------------------------------------------------- program

/**
 * 0.16 MW.1753: the lowest height (work frame) a setup that keeps its moves above the clamps allows: the tallest fixture top
 * plus the margin. undefined = the switch is off, there is no fixture, or this kind of setup is not checked against them.
 */
export function clampFloor(study, model) {
  const s = study.setup;
  if (!s.clampClear || !s.fixtures?.length || model.sheet || fixtureRefusal(study, OP_GROUPS)) return undefined;
  return Math.max(...obstacles(s.fixtures, model.origin).map((o) => o.max[2])) + (s.clampMargin ?? CLAMP_MARGIN);
}

/**
 * Every operation's toolpath, in order. `sim` (cam-sim.js Sim, optional) is run after each operation so later
 * ones see the stock that is left (drill R planes). → {model, paths:[opPath | {op, error}], warnings}
 */
export function generateProgram(study, regen, { sim = null, model = null, only = null, extraOps = {}, simFor = null, cell3d = 0, progress = null } = {}) {
  model = model || machineModel(regen, effectiveSetup(study));
  let paths = [];
  const shared = {};
  const tilted = new Map();   // orientKey → {model, sim}
  let sideB = null;   // 0.14 MW.476: the turned model of side B, made when an operation asks for it
  const lim = study.setup.sides && !model.sheet ? sideLimits(model, study.setup.sides) : null;
  // 0.14 MW.476: the pin holes come first on side A, as an operation of their own (not in the study's list)
  let pinOp = null;
  if (lim && study.setup.sides.pins && study.setup.sides.pins.length && (!only || only.includes('pin-holes'))) {
    const sd = study.setup.sides, tl = study.tools.find((x) => x.id === sd.pinTool) || study.tools.find((x) => x.kind === 'drill');
    pinOp = { id: 'pin-holes', type: 'drill', name: t('mfg.sides.pin_op'), tool: tl ? tl.id : null, side: 'a', pinHoles: true, params: { ...defaultParams('drill'), cycle: 'drill', breakthrough: 0, fullDiameter: false }, geo: { faces: [], edges: [] } };
  }
  // 0.15 MW.822: each milling or drilling operation is simulated and, move by move, its shank and holder are checked
  let before = null;   // the last tool and point, so the move from one operation to the next with the same tool is checked too
  const checkAndRun = (res, m, sm) => {
    const kind = OP_GROUPS[res.op.type], last = before;
    before = null;
    if (kind !== 'mill' && kind !== 'multi') { if (sm) res.sim = sm.run(res); return; }
    // 0.16 MW.1752: a thread mill with a holder but no shank diameter typed has its usual narrow neck behind the teeth
    const tl = res.tool.kind === 'threadmill' && res.tool.holder && res.tool.holder.shankD === null ? { ...res.tool, holder: { ...res.tool.holder, shankD: 0.65 * res.tool.d } } : res.tool, tilted = kind === 'multi' || !!(res.frame && res.frame.Q);
    const segs = tl.holder && !tilted && res.moves.length ? segments([res], last && last.tool === tl.id && last.m === m ? last.at : null) : null;
    let check = null;
    if (segs) { check = createCheck({ tool: tl, model: m, sim: sm, segs }); }
    if (sm) res.sim = sm.run(res, null, check ? { segs, after: (s) => check.step(s) } : null);
    else if (check) for (const s of segs) check.step(s);
    if (check) {
      res.holder = check.done();
      const base = res.warnings.length;
      res.warnings.push(...holderWarnings(res.holder));
      const sf = stickoutFix(tl, res.holder);   // 0.16 MW.1039: the first sentence is the stickout one when the status is a hit
      if (sf && res.holder.status === 'hit') (res.fixes ||= []).push({ at: base, fix: sf });
    } else if (!tl.holder) res.holder = { status: 'none' };
    else if (tilted) { res.holder = { status: 'unchecked', reason: 'tilted' }; res.warnings.push(t('mfg.holder.tilted')); }
    if (!tilted && segs && segs.length) before = { tool: tl.id, m, at: segs[segs.length - 1].b };
  };
  // 0.16 MW.1753: keep clearance, retract and every rapid above the tallest fixture, where the fixtures are checked at all
  const clampZ = model.sheet ? undefined : clampFloor(study, model);
  // 0.14 MW.476: with two sides every side A operation comes before the first of side B (the stock is turned once)
  const list = pinOp ? [pinOp, ...study.ops] : study.ops;
  for (const op of (lim ? [...list].sort((a, b) => (a.side === 'b') - (b.side === 'b')) : list)) {
    if (op.suppressed) { paths.push({ op, suppressed: true, moves: [], warnings: [] }); continue; }
    if (only && !only.includes(op.id)) continue;
    // 0.15 MW.725: the person's own lines: a section of the program at its place, with no moves (the post writes it)
    if (op.type === 'manual') { paths.push({ op, kind: 'manual', name: op.name, lines: op.lines || [], moves: [], warnings: [] }); continue; }
    const tool = study.tools.find((t) => t.id === op.tool);
    if (!tool) { paths.push({ op, error: t('mfg.op.choose_tool'), moves: [], warnings: [] }); continue; }
    const warnings = [], fixes = [];
    const ctx0 = { warn: (msg, fix) => { warnings.push(msg); if (fix) fixes.push({ at: warnings.length - 1, fix }); } };
    const sp = speeds(tool, materialOf(study.setup), study.setup.machine);
    if (sp.clamped === 'max' && !sp.lathe) warnings.push(t('mfg.speed.clamped', { rpm: study.setup.machine.maxRpm }));
    let m = model, sm = sim, frame = null, opx = op;
    try {
      if (lim) {
        const b = op.side === 'b';
        if (b && (OP_GROUPS[op.type] !== 'mill' || isTilted(op.orient))) throw new Error(t('mfg.sides.refused'));
        if (b) { sideB ||= { model: machineModel(regen, study.setup, null, 'b') }; sideB.sim ||= sim ? sim.turnedSim(sideB.model, study.setup.sides.about) : simFor ? simFor(sideB.model) : null; m = sideB.model; sm = sideB.sim; }
        // each side cuts no deeper than the split plus the overlap: the operation's own bottom, when it is higher, stays
        const floor = b ? lim.floorB : lim.floorA;
        // a ball only clears round the part's side if each cut goes its radius past the split: say so (the two cuts leave a web)
        if (tool.kind === 'ball' && ['parallel', 'scallop', 'blend', 'radial', 'spiral', 'waterline'].includes(op.type) && study.setup.sides.overlap < tool.d / 2 - 1e-9) { ctx0.warn(t('mfg.sides.overlap_ball', { r: tool.d / 2, overlap: study.setup.sides.overlap }), overlapFix(tool, study.setup.sides.overlap)); }
        if (OP_GROUPS[op.type] === 'mill' && op.type !== 'drill' && !BORE_OPS[op.type] && (op.params.bottom === null || op.params.bottom === undefined || op.params.bottom < floor)) opx = { ...op, params: { ...op.params, bottom: floor, bottomOff: 0 } };
      }
      // 0.14 MW.275: with no solid there are only the drawing's shapes to cut
      if (model.sheet && (op.type === 'pocket' || op.type === 'contour') && !op.restOf && !op.geo.sketch) throw new Error(t('mfg.sk.pick_first'));
      if (model.sheet && (!(op.geo.sketch || op.restOf) || isTilted(op.orient))) throw new Error(t('mfg.sk.needs_solid'));
      if (!(lim && op.side === 'b') && canTilt(op.type) && isTilted(op.orient)) {
        const key = orientKey(op.orient);
        if (!tilted.has(key)) { const tm = machineModel(regen, study.setup, op.orient); tilted.set(key, { model: tm, sim: simFor ? simFor(tm) : null }); }
        m = tilted.get(key).model; sm = tilted.get(key).sim;
        frame = { orient: { tilt: op.orient.tilt, turn: op.orient.turn }, Q: m.Q, key };
      }
    } catch (e) { paths.push({ op, tool, speeds: sp, error: e.message, moves: [], warnings }); continue; }
    const stockTop = m.stock.max[2];
    const simNow = sm;
    const ctx = {
      model: m, mainModel: model, tool, sp, op: opx, twoSided: !!lim, ...(clampZ !== undefined && !frame ? { clampZ } : {}), info: {}, warn: ctx0.warn, setup: study.setup, shared, cell3d, study, sketches: regen?.sketches || [], ...(progress ? { progress: (f) => progress((study.ops.indexOf(op) + f) / Math.max(1, study.ops.length)) } : {}),
      hasSim: !!simNow, simCell: simNow ? simNow.cell : 0, stockAt: (x, y, r) => (simNow ? simNow.maxIn(x, y, r) : stockTop),
    };
    const P = new Path();
    const fn = OPS[op.type] || extraOps[op.type];
    try {
      if (!fn) throw new Error(t('mfg.op.not_built'));
      fn(opx, ctx, P);
      const res = { op, tool, speeds: ctx.sp, moves: P.moves, warnings, info: ctx.info, ...(fixes.length ? { fixes } : {}) };
      if (ctx.pathKind) res.kind = ctx.pathKind;
      if (frame) res.frame = frame; else if (ctx.frame) res.frame = ctx.frame;
      if (ctx.tip) res.tip = ctx.tip;
      if (res.moves.length && (res.kind === 'multi' || (res.frame && res.frame.Q))) { const why = kinProblem(res, study.setup.machine); if (why) warnings.push(why); }
      if (ctx.breaks) res.breaks = ctx.breaks;   // MW.1783: the edge breaks are meant, not gouges
      if (ctx.noSim) res.noSim = true;   // 0.16 MW.1752: not part of the stock picture
      if (ctx.simResult) res.sim = ctx.simResult;
      else checkAndRun(res, m, ctx.noSim ? null : simNow);
      paths.push(res);
    } catch (e) {
      paths.push({ op, tool, speeds: ctx.sp, error: e.message, moves: [], warnings });
    }
  }
  // 0.15 MW.727: the same part at more places: the finished sections are copied, and the program's stock is the whole plate
  if (model.places) { paths = placeSections(paths, model.places, model.order); model = { ...model, stock: model.plate, one: model.stock }; }
  // 0.16 MW.993: every move, at every place, against the fixtures, which stand once
  if (!model.sheet) checkProgramFixtures(paths, { fixtures: study.setup.fixtures, origin: model.origin, groups: OP_GROUPS, segmentsOf: segments, refused: fixtureRefusal(study, OP_GROUPS) });
  return { model, paths, setup: study.setup, tools: study.tools, tilted, lathe: shared.lathe || null, sideB };
}
/** What keeps two paths' coordinates apart: a tilted frame or a lathe path has coordinates of its own. */
export const frameKey = (ph) => (ph.kind === 'lathe' ? 'lathe' : ph.frame && ph.frame.key ? ph.frame.key : '');

/**
 * Straight and arc segments of a program, canned cycles expanded: [{k rapid|feed|arc, a, b, c?, sw?, f, op}]
 * (the simulation, the 3D overlay, the cycle time and the tests read this).
 */
export function segments(paths, start = null) {
  const out = [];
  let pos = start, key = null;
  for (const ph of paths) {
    if (!ph.moves || !ph.moves.length) continue;
    // no joining move between paths whose coordinates are not the same frame (a tilted direction, a lathe path)
    const fk = frameKey(ph);
    if ((key !== null && fk !== key) || ph.turnStart) pos = null;   // 0.14 MW.476: nor across the turn of the stock
    key = fk;
    const fr = ph.frame || null;
    let halt = false;   // MW.1757: a dwell or a spindle stop came before the next move
    for (const m0 of ph.moves) {
      if (m0.k === 'probeset') continue;
      const list = m0.k === 'cycle' ? expandCycle(m0) : [m0];
      for (const m of list) {
        if (m.k === 'dwell' || m.k === 'spindle') { halt = true; continue; }   // 0.15 MW.742: no motion (the cycle time counts a dwell)
        if (!pos) { pos = m.p; continue; }
        let sg;
        if (m.k === 'arc') sg = { k: 'arc', a: pos, b: m.p, c: m.c, sw: m.sw, f: m.f, op: ph.op.id };
        else sg = { k: m.k === 'rapid' ? 'rapid' : 'feed', a: pos, b: m.p, f: m.f, op: ph.op.id };
        if (fr) sg.fr = fr;
        if (ph.copy) sg.copy = true;   // 0.15 MW.727: drawn lighter
        if (m.a) sg.ta = m.a;
        if (m.k === 'probe' || m.k === 'thread') sg.was = m.k;
        if (halt) { sg.halt = true; halt = false; }
        if (m0.k === 'cycle' && m0.kind === 'tap' && m.k === 'feed') sg.tap = true;   // MW.1757: fed by the spindle
        out.push(sg);
        pos = m.p;
      }
    }
  }
  return out;
}

/** Points along one segment (arcs sampled at chord tolerance tol). */
export function segPoints(s, tol = 0.01) {
  if (s.k !== 'arc') return [s.a, s.b];
  const r = Math.hypot(s.a[0] - s.c[0], s.a[1] - s.c[1]);
  const a0 = Math.atan2(s.a[1] - s.c[1], s.a[0] - s.c[0]);
  const da = r > tol ? 2 * Math.acos(Math.max(-1, 1 - tol / r)) : Math.PI / 4;
  const n = Math.max(2, Math.ceil(Math.abs(s.sw) / da));
  const out = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + (s.sw * i) / n;
    out.push(i === n ? s.b : [s.c[0] + r * Math.cos(a), s.c[1] + r * Math.sin(a), s.a[2] + ((s.b[2] - s.a[2]) * i) / n]);
  }
  return out;
}
export const segLength = (s) => {
  if (s.k !== 'arc') return Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1], s.b[2] - s.a[2]);
  const r = Math.hypot(s.a[0] - s.c[0], s.a[1] - s.c[1]);
  return Math.hypot(Math.abs(s.sw) * r, s.b[2] - s.a[2]);
};

/** 0.16 MW.1777: the open curves and letter strokes of a sketch, on the line. The nearest end comes next (either way round), a path that
 *  starts where the last one ended is run on without lifting, and each path is cut whole, every depth, before the tool leaves it. */
function contourDrawn(sets, op, ctx, P) {
  if (!sets.length) return;
  const { tool, sp } = ctx, p = op.params, left = sets.slice();
  if (p.leadIn || p.leadOut) warnOnce(ctx, t('mfg.lead.on_line'));
  let at = P.pos ? [P.pos[0], P.pos[1]] : null, downAt = null, cut = 0, lifts = 0;
  while (left.length) {
    let best = 0, rev = false, bd = Infinity;
    left.forEach((s, i) => {
      if (!at) return;
      const a = O.dist(at, s.chain[0].s), b = O.dist(at, s.chain[s.chain.length - 1].e);
      if (a < bd - 1e-9) { bd = a; best = i; rev = false; }
      if (b < bd - 1e-9) { bd = b; best = i; rev = true; }
    });
    const set = left.splice(best, 1)[0], path = rev ? O.reverseLoop(set.chain) : set.chain;
    const h = heights(op, ctx, null, set.bottom - (set.through ? p.breakthrough : 0));
    const zs = levels(h.top, h.bottom, p.stepdown);
    if (!zs.length) { ctx.warn(t('mfg.contour.nothing')); continue; }
    if (h.top - h.bottom > tool.fluteLen) ctx.warn(t('mfg.contour.deep', { depth: fmt(h.top - h.bottom), flute: fmt(tool.fluteLen) }), fluteFix(tool, h.top - h.bottom));
    const s0 = path[0].s, end = path[path.length - 1].e;
    const run = zs.length === 1 && downAt !== null && Math.abs(downAt - zs[0]) < 1e-9 && at && O.dist(at, s0) < 1e-6;
    let zFrom = h.top;
    zs.forEach((z, li) => {
      if (!(run && li === 0)) {
        if (P.pos) P.rapidZ(h.retract); else P.rapid(s0[0], s0[1], h.clearance);
        P.rapid(s0[0], s0[1], h.retract);
        P.rapidZ(zFrom + p.feedHeight);
        P.feedZ(z, sp.plunge);
        lifts++;
      }
      P.loop(path, z, sp.feed);
      zFrom = z;
    });
    at = [end[0], end[1]]; downAt = zs[zs.length - 1]; cut++;
    ctx.info.levels = zs.length;
    ctx.info.engraveZ = downAt;
    if (set.depth0 > 0) ctx.info.engraveDepth = Math.max(ctx.info.engraveDepth || 0, set.depth0);   // the simulator does not call these gouges
  }
  if (P.pos) P.rapidZ(heights(op, ctx, null, 0).retract);
  ctx.info.strokes = cut; ctx.info.lifts = lifts;
}

/** 0.14 MW.308: Contour along an open line of edges, on its left or right (seen along the direction of travel), or on the line. */
function contourOpen(set, op, ctx, P) {
  const { tool, sp } = ctx;
  const p = op.params, R = tool.d / 2;
  const d = set.side === 'on' ? 0 : R + p.leave;
  // the direction of travel: the order of the picks, or the other way with Reverse; left and right are seen along it
  const travel = p.reverse ? O.reverseLoop(set.chain) : set.chain;
  let path;
  if (d === 0) path = travel;
  else {
    const r = O.offsetOpen(set.side === 'left' ? travel : O.reverseLoop(travel), d);
    if (r.error) { ctx.warn(t(r.error === 'vanishes' ? 'mfg.open.vanishes' : 'mfg.open.broken', { d: fmt(tool.d) })); return; }
    path = set.side === 'left' ? r.path : O.reverseLoop(r.path);
  }
  const h = heights(op, ctx, null, set.bottom - (set.through ? p.breakthrough : 0));
  const zs = levels(h.top, h.bottom, p.stepdown);
  if (!zs.length) { ctx.warn(t('mfg.contour.nothing')); return; }
  if (h.top - h.bottom > tool.fluteLen) ctx.warn(t('mfg.contour.deep', { depth: fmt(h.top - h.bottom), flute: fmt(tool.fluteLen) }), fluteFix(tool, h.top - h.bottom));
  // lead-in and lead-out arcs at the two ends, curving away from the line (not with a ramp, and not on the line itself)
  const away = set.side === 'left' ? 1 : -1, own = !!(p.leadIn || p.leadOut), none = set.side === 'on' || p.steady || p.ramp;
  if (own && none) warnOnce(ctx, t(set.side === 'on' ? 'mfg.lead.on_line' : 'mfg.lead.steady'));
  const lead = none ? null : own ? leadEnds(path, ctx, p, leadKeeper(ctx, set, path[0].s, d, null, h.bottom), [away], 0, leadKeeper(ctx, set, path[path.length - 1].e, d, null, h.bottom)) : leadOpen(path, p.lead * tool.d, away, ctx);
  const s0 = lead?.inn ? lead.inn.s : path[0].s, L = O.loopLength(path);
  (ctx.info.openPaths ||= []).push({ side: set.side, length: +L.toFixed(3), from: s0.map((v) => +v.toFixed(4)), to: path[path.length - 1].e.map((v) => +v.toFixed(4)) });
  if (!P.pos) P.rapid(s0[0], s0[1], h.clearance);
  P.rapidZ(h.retract);
  P.rapid(s0[0], s0[1], h.retract);
  if (p.steady) {
    // back and forth along the line, down all the way, then one flat pass in the direction of travel
    const zEnd = zs[zs.length - 1], drop = Math.min(p.stepdown, L * Math.tan((p.rampAngle * Math.PI) / 180));
    let n = Math.max(1, Math.ceil((h.top - zEnd) / Math.max(drop, 1e-9) - 1e-9));
    n += n % 2;
    const back = O.reverseLoop(path);
    P.rapidZ(h.top + p.feedHeight);
    P.feedZ(h.top, sp.plunge);
    P.ramp(Array.from({ length: n }, (_, i) => (i % 2 ? back : path)).flat(), h.top, zEnd, sp.ramp);
    P.loop(path, zEnd, sp.feed);
    ctx.info.steadyTurns = n;
  } else {
    let zFrom = h.top;
    zs.forEach((z, li) => {
      if (li > 0) { P.rapidZ(h.retract); P.rapid(s0[0], s0[1], h.retract); }
      P.rapidZ(zFrom + p.feedHeight);
      if (p.ramp) enterAlong(P, path, z, zFrom, p, sp, ctx); else P.feedZ(z, sp.plunge);
      if (lead?.inn) P.prim(lead.inn, z, z, sp.feed);
      P.loop(path, z, sp.feed);
      if (lead?.out) P.prim(lead.out, z, z, sp.feed);
      zFrom = z;
    });
  }
  P.rapidZ(h.retract);
  ctx.info.levels = zs.length;
}
