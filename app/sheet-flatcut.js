/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-flatcut.js — 0.16 MW.1523: a round shell taken as sheet metal, and cuts drawn on the flat pattern (DOM-free).
 *
 * convertRound: a picked cylinder or cone face of a thin solid becomes one 'roll' piece (the record Contour roll makes), so it
 * lies flat through rollMatcher and rollFlat with its holes and its trimmed ends. A closed tube is ripped along the ruling
 * through the picked point (with a gap, a slot that wide is cut out of the wall).
 *
 * FEATURES.sheetflatcut: the closed loops of a sketch are read as flat pattern coordinates of one piece, mapped onto its wall
 * (rollUnflat for a roll, the frame for a flat panel) and cut through the thickness along the wall's normal.
 */
import * as V from './vec.js';
import * as MF from './meshfaces.js';
import { profile, pointXY, insideLoops } from './sketch.js';
import { findFace } from './brep.js';
import { thickSection, unrollOf, rollUnflat } from './sheet-roll.js';
import { t } from './i18n.js';

const TAU = 2 * Math.PI;
const wrap = (x) => ((x % TAU) + TAU) % TAU;
const n4 = (v) => +(+v).toFixed(4);
const dot2 = (a, b) => a[0] * b[0] + a[1] * b[1];

// ---------------------------------------------------------------- the wall of a roll piece in space
const spinDir = (g, phi) => V.add(V.mul(g.er, Math.cos(phi)), V.mul(g.et, Math.sin(phi)));
const space = (g, phi, x, y) => V.add(V.add(g.o, V.mul(g.a, y)), V.mul(spinDir(g, phi), x));
/** A section curve at the fraction f (a line runs on past its ends). */
const curveAt = (s, f) => (s.type === 'line' ? [s.a[0] + (s.b[0] - s.a[0]) * f, s.a[1] + (s.b[1] - s.a[1]) * f] : [s.c[0] + s.r * Math.cos(s.a0 + s.sw * f), s.c[1] + s.r * Math.sin(s.a0 + s.sw * f)]);
/** The point of a roll's wall: angle phi, developed length y, depth h from the drawn face toward the other. */
export function wallPoint(pc, th, phi, y, h) {
  const c = pc.cuts.find((q) => y <= q.s0 + q.len) || pc.cuts[pc.cuts.length - 1];
  const f = c.len > 0 ? (y - c.s0) / c.len : 0, a = curveAt(c.a, f), b = curveAt(c.b, f), k = h / th;
  return space(pc.g, phi, a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k);
}

/**
 * A region of a parameter plane (loops in u, v), made a solid from depth h0 to h1 and bent onto the wall by map(u, v, h).
 * The mesh is divided finely enough (edges ≤ len) to follow the curve. → a manifold, or null when the region is empty.
 */
export function wrapped(ctx, cs, h0, h1, len, map) {
  if (cs.isEmpty()) return null;
  const [mn, mx] = (() => { const b = cs.bounds(); return [b.min, b.max]; })();
  const u = (mn[0] + mx[0]) / 2, v = (mn[1] + mx[1]) / 2, h = (h0 + h1) / 2, e = 1e-3;
  const d = (a, b) => V.sub(map(...b), map(...a));
  const mirrored = V.dot(V.cross(d([u - e, v, h], [u + e, v, h]), d([u, v - e, h], [u, v + e, h])), d([u, v, h - e], [u, v, h + e])) < 0;
  const straight = ctx.T(ctx.T(mirrored ? ctx.T(cs.mirror([1, 0])) : cs).extrude(h1 - h0));
  const fine = ctx.T(straight.refineToLength(len));
  return ctx.T(fine.warp((p) => { const q = map(mirrored ? -p[0] : p[0], p[1], p[2] + h0); p[0] = q[0]; p[1] = q[1]; p[2] = q[2]; }));
}
export const fineness = (radius) => Math.max(0.4, Math.min(4, Math.sqrt(8 * 0.004 * radius)));

// ---------------------------------------------------------------- convert a round shell
/** The mesh step in angle and the covered arcs of a set of triangles about an axis: angleOf(p) → radians. */
function coverage(tris, angleOf) {
  const spans = [];
  let step = 0;
  for (const ps of tris) {
    const a0 = angleOf(ps[0]);
    const rel = ps.map((p) => { let d = wrap(angleOf(p) - a0); if (d > Math.PI) d -= TAU; return d; });
    const lo = a0 + Math.min(...rel), w = Math.max(...rel) - Math.min(...rel);
    step = Math.max(step, w);
    const from = wrap(lo);
    if (from + w > TAU) spans.push([from, TAU], [0, from + w - TAU]); else spans.push([from, from + w]);
  }
  spans.sort((a, b) => a[0] - b[0]);
  const gaps = [];
  let end = 0;
  for (const [a, b] of spans) { if (a - end > 2e-4) gaps.push([end, a]); end = Math.max(end, b); }
  if (TAU - end > 2e-4) gaps.push([end, TAU]);
  // the arc left open may run through 0
  if (gaps.length > 1 && gaps[0][0] === 0 && gaps[gaps.length - 1][1] === TAU) { const last = gaps.pop(); gaps[0] = [last[0] - TAU, gaps[0][1]]; }
  return { step, gaps };
}

/**
 * f.face is a cylinder or cone of the body → { state piece added to st, tools, info }. lib: { fail, allowance, segCount }.
 */
export function convertRound(f, ctx, lib, { B, solid, i0, st, warnings }) {
  const { fail } = lib;
  const { trisOf, corners, vertsOf } = solid;
  const F = B.faces[i0];
  if (F.type !== 'cylinder' && F.type !== 'cone') fail(t('sheet.convert.err.round_kind'));
  const surfR = (G) => G.r ?? G.surf?.r, surfK = (G) => (G.type === 'cone' ? G.k ?? G.surf?.k : 0), axisO = (G) => (G.axis || G.surf.axis).o;
  const d = V.norm((F.axis || F.surf.axis).d), o = axisO(F), k = surfK(F);
  const size = Math.max(1, ...vertsOf(i0).map((p) => V.len(V.sub(p, o))));
  const tol = 2e-4 * Math.max(1, size / 100);
  const E1 = V.frameFor(d, o).x, E2 = V.cross(d, E1);
  const hOf = (p) => V.dot(V.sub(p, o), d);
  const radial = (p) => { const q = V.sub(p, o); return V.sub(q, V.mul(d, V.dot(q, d))); };
  const angleOf = (p) => { const r = radial(p); return Math.atan2(V.dot(r, E2), V.dot(r, E1)); };
  /** A face round the same axis → { c (its radius at h = 0), nr (+1 outward), lo, hi (along the axis) } or null. */
  const read = (gi) => {
    const G = B.faces[gi];
    if (G.type !== F.type || Math.abs(Math.abs(V.dot(V.norm((G.axis || G.surf.axis).d), d)) - 1) > 1e-6) return null;
    if (V.len(radial(axisO(G))) > Math.max(tol, 2e-3)) return null;
    let c;
    if (F.type === 'cylinder') c = surfR(G);
    else {
      if (V.dot(V.norm((G.axis || G.surf.axis).d), d) < 0 || Math.abs(surfK(G) - k) > 1e-4 * Math.max(1, k)) return null;
      c = -k * hOf(axisO(G));
    }
    let sense = 0;
    for (const q of trisOf[gi]) { const [a, b, e] = corners(q), m = V.mul(V.add(V.add(a, b), e), 1 / 3); sense += V.dot(V.cross(V.sub(b, a), V.sub(e, a)), radial(m)); }
    const hs = vertsOf(gi).map(hOf);
    return { gi, c, nr: sense < 0 ? -1 : 1, lo: Math.min(...hs), hi: Math.max(...hs) };
  };
  const me = read(i0);
  const round = B.faces.map((_, gi) => read(gi)).filter(Boolean);
  const mine = round.filter((g) => Math.abs(g.c - me.c) <= tol && g.nr === me.nr);
  const lo = Math.min(...mine.map((g) => g.lo)), hi = Math.max(...mine.map((g) => g.hi));
  // the other side of the wall: round the same axis, facing the other way, on the material side
  const others = round.filter((g) => g.nr === -me.nr && (me.c - g.c) * me.nr > tol && Math.min(g.hi, hi) - Math.max(g.lo, lo) > tol);
  if (!others.length) {
    const off = B.faces.some((G, gi) => gi !== i0 && G.type === F.type && Math.abs(V.dot(V.norm((G.axis || G.surf.axis).d), d)) > 0.99 && V.len(radial(axisO(G))) > Math.max(tol, 2e-3) && V.len(radial(axisO(G))) < Math.abs(me.c || size) / 2);
    fail(t(off ? 'sheet.convert.err.varies' : 'sheet.convert.err.no_thickness'));
  }
  const near = others.reduce((a, b) => (Math.abs(b.c - me.c) < Math.abs(a.c - me.c) ? b : a));
  const cosA = 1 / Math.sqrt(1 + k * k);
  let th = Math.abs(me.c - near.c) * cosA;
  th = Math.abs(th - Math.round(th * 1e4) / 1e4) < 2e-5 ? Math.round(th * 1e4) / 1e4 : th;
  const uneven = others.filter((g) => Math.abs(Math.abs(me.c - g.c) * cosA - th) > 2e-4 * Math.max(1, th) && Math.abs(me.c - g.c) * cosA < 4 * th);
  if (uneven.length) fail(t('sheet.convert.err.varies'));
  // a round face that runs on into flat walls is a bend of a bent sheet, which is read from one of its flat faces
  if (F.type === 'cylinder') {
    const own = new Set(mine.flatMap((g) => vertsOf(g.gi)).map((p) => p.map((x) => x.toFixed(4)).join()));
    const tangent = B.faces.some((H, hi2) => H.type === 'plane' && Math.abs(V.dot(V.norm(H.n), d)) < 1e-4
      && Math.abs(Math.abs(V.dot(V.sub(H.o, o), V.norm(H.n))) - me.c) <= tol
      && vertsOf(hi2).filter((p) => own.has(p.map((x) => x.toFixed(4)).join())).length >= 2);
    if (tangent) fail(t('sheet.convert.err.flat'));
  }
  const L = hi - lo, x0 = me.c + k * lo, x1 = me.c + k * hi;
  // the inner face's least radius: a shell closed up to a cone's tip has no room there
  const inner = Math.min(x0, x1) - (me.nr > 0 ? th * cosA : 0);
  if (!(inner >= th - tol)) fail(t('sheet.convert.err.tip', { r: n4(th) }));
  st.t = th;

  // the angle the wall covers
  const faceTris = [...mine, ...others].flatMap((g) => trisOf[g.gi].map(corners));
  const cov = coverage(mine.flatMap((g) => trisOf[g.gi].map(corners)), angleOf);
  const step = Math.max(cov.step, coverage(faceTris, angleOf).step, TAU / 2000);
  if (cov.gaps.length > 1) fail(t('sheet.convert.err.two_openings'));
  const closed = !cov.gaps.length;
  const gap = closed ? Math.max(0, f.gap || 0) : 0;
  const nr = me.nr, a = [x0, 0], b = [x1, L], side = nr > 0 ? 1 : -1;
  const axis0 = V.add(o, V.mul(d, lo));
  const res = ctx.part.resolution || 64;
  const allow = (theta, r) => lib.allowance(st, theta, r, warnings);
  const sec = thickSection([{ type: 'line', a, b, d: [(x1 - x0) / Math.hypot(x1 - x0, L), L / Math.hypot(x1 - x0, L)], len: Math.hypot(x1 - x0, L) }], { side, th, k: st.k, allow, res });
  const unroll = (theta) => unrollOf(sec, { mode: 'middle', theta, th, allow });
  let phi = closed ? TAU : TAU - (cov.gaps[0][1] - cov.gaps[0][0]);
  let un = unroll(phi), slot = 0;
  if (gap > 0) {
    if (!(gap < Math.PI * un.R)) fail(t('sheet.roll.err.gap', { gap: n4(gap) }));
    slot = gap / un.R;
    phi = TAU - slot;
    un = unroll(phi);
  }
  // which way round: the flat is face A seen from outside it, and a cone's sector runs counter-clockwise from +X
  const er0 = [1, 0], len = Math.hypot(x1 - x0, L), t0 = [(x1 - x0) / len, L / len];
  const nl = [t0[1] * side, -t0[0] * side];   // face A's outward normal in the meridian plane: away from the other face
  const at = (er) => {
    const et = V.cross(d, er), tan0 = V.add(V.mul(er, t0[0]), V.mul(d, t0[1])), nA = V.add(V.mul(er, nl[0]), V.mul(d, nl[1]));
    return Math.sign(V.dot(V.cross(et, tan0), nA)) || er0[0];
  };
  const way = at(E1) === (un.kind === 'cone' ? -1 : 1) ? 1 : -1;
  const rip = closed ? (Array.isArray(f.rip) && V.len(radial(f.rip)) > tol ? angleOf(f.rip) : 0) : 0;
  const start = closed ? rip + way * slot / 2 : way > 0 ? cov.gaps[0][1] : cov.gaps[0][0];
  const er = V.add(V.mul(E1, Math.cos(start)), V.mul(E2, Math.sin(start)));
  const et = V.mul(V.cross(d, er), way);
  const nseg = Math.max(1, Math.floor(phi / step + 1e-6));
  const piece = {
    k: 'roll', parent: null, g: { o: axis0, a: d, er, et }, phi, nseg, side, aDrawn: true, aUp: true, un, total: sec.total, fid: f.id, name: f.name,
    frame: un.kind === 'cone' ? { fo: [0, 0], turn: 1 } : { fo: [0, 0], across: [1, 0], along: [0, 1], y0: 0, yd: 1 },
    cuts: sec.pieces.map((p) => ({ a: p.a, b: p.b, s0: p.s0, len: p.len, corner: false, theta: p.theta, ri: p.ri, al: p.al })),
    r: st.r, ends: [], size: Math.max(x0, x1) + L, rollR: inner / cosA,
    ...(closed ? { tube: true, ...(gap > 0 ? {} : { closed: true }) } : {}),
  };
  st.add(piece);
  const tools = [];
  if (slot > 0) {
    const Rr = Math.max(x0, x1), m = th + 1;
    const cs = ctx.T(ctx.M.CrossSection.square([slot * Rr, sec.total + 2 * m]).translate([-slot * Rr, -m]));
    const sag = Rr * (1 - Math.cos(step / 2)), hm = Math.max(0.2 * th, 2 * sag + 0.05);
    const cut = wrapped(ctx, cs, -hm, th + hm, fineness(Math.min(x0, x1)), (u, v, h) => wallPoint(piece, th, u / Rr, v, h));
    if (cut) tools.push({ m: cut, op: 'cut', surfs: [{ ...MF.other(`${f.id}.rip`), hold: true }] });
  }
  return { tools, info: { kind: un.kind, t: th, closed, angle: n4(phi * 180 / Math.PI), ...(un.kind === 'cone' ? { r1: n4(un.s1), r2: n4(un.s2), sector: n4(phi * un.sinA * 180 / Math.PI) } : { width: n4(phi * un.R), length: n4(sec.total) }) } };
}

// ---------------------------------------------------------------- cut on the flat
/** The pieces a cut can be drawn on: rolls first, then flat panels. */
export const flatPieces = (state) => [...state.pieces.filter((p) => p.k === 'roll'), ...state.pieces.filter((p) => p.k === 'panel')];

/** Loops (polygons) of a sketch with their lines and circles → { loops, circles, lines, corners }. */
export function drawn(sketch, fail) {
  const pr = profile(sketch, 720);
  if (pr.error) fail(pr.error);
  if (!pr.loops.length) fail(t('sheet.flatcut.err.empty'));
  const circles = [], lines = [], corners = [];
  for (const e of sketch.entities) {
    if (e.construction) continue;
    if (e.type === 'circle') circles.push({ c: pointXY(sketch, e.c), r: e.r });
    else if (e.type === 'arc') { const c = pointXY(sketch, e.c), s = pointXY(sketch, e.s); circles.push({ c, r: Math.hypot(s[0] - c[0], s[1] - c[1]) }); corners.push(s, pointXY(sketch, e.e)); }
    else if (e.type === 'line') { const a = pointXY(sketch, e.p1), b = pointXY(sketch, e.p2); lines.push([a, b]); corners.push(a, b); }
  }
  return { loops: pr.loops, circles, lines, corners };
}

/** Straight steps no longer than `max`. */
function divided(loop, max) {
  const out = [];
  loop.forEach((p, i) => {
    const q = loop[(i + 1) % loop.length], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / max));
    for (let j = 0; j < n; j++) out.push([p[0] + (q[0] - p[0]) * j / n, p[1] + (q[1] - p[1]) * j / n]);
  });
  return out;
}

/** The loops as one region: overlapping loops join, a loop wholly inside another leaves an island. */
export function region(ctx, loops) {
  const area = (l) => l.reduce((s, p, i) => s + p[0] * l[(i + 1) % l.length][1] - l[(i + 1) % l.length][0] * p[1], 0) / 2;
  const inside = (a, b) => a.every((p) => insideLoops([b], p));
  const depth = loops.map((a, i) => loops.filter((b, j) => j !== i && Math.abs(area(b)) > Math.abs(area(a)) && inside(a, b)).length);
  let out = null;
  for (let level = 0; level <= Math.max(...depth); level++) {
    for (let i = 0; i < loops.length; i++) {
      if (depth[i] !== level) continue;
      const cs = ctx.T(new ctx.M.CrossSection([area(loops[i]) < 0 ? [...loops[i]].reverse() : loops[i]], 'Positive'));
      out = !out ? cs : ctx.T(level % 2 ? out.subtract(cs) : out.add(cs));
    }
  }
  return out;
}

/** The kernel's part: FEATURES.sheetflatcut. lib = { fail, stateFor, edit, store, sketchOf }. */
export function installSheetFlatcut(FEATURES, lib) {
  const { fail, stateFor, edit, store, sketchOf } = lib;
  FEATURES.sheetflatcut = (f, ctx) => {
    if (!f.sketch) fail(t('sheet.flatcut.err.empty'));
    const st = edit(stateFor(ctx, f), f), th = st.t;
    const pc = f.piece ? st.pieces.find((p) => p.id === f.piece && (p.k === 'roll' || p.k === 'panel')) : flatPieces(st)[0];
    if (!pc) fail(t('sheet.flatcut.err.piece'));
    if (!ctx.body) fail(t('sheet.flatcut.err.empty'));
    const { sk } = sketchOf(ctx, f.sketch);
    const cut = drawn(sk, fail);
    const loops = cut.loops.map((l) => divided(l, 1));
    let tool = null;
    if (pc.k === 'roll') {
      const radii = pc.cuts.flatMap((c) => [c.a, c.b]).flatMap((s) => (s.type === 'line' ? [s.a[0], s.b[0]] : [s.c[0] + s.r, s.c[0] - s.r]));
      const Rr = Math.max(...radii), Rmin = Math.max(th, Math.min(...radii));
      const open = TAU - pc.phi;
      const param = loops.map((l) => l.map((p) => rollUnflat(pc, p)));
      if (pc.tube) {
        const slack = 1e-7;
        if (param.some((l) => l.some(([phi]) => phi < -slack || phi > pc.phi + slack))) fail(t('sheet.flatcut.err.seam'));
      }
      // trimmed to the piece's own angle and length, with a little over so that the cut goes clean through an edge
      const over = Math.max(0, Math.min(0.5 / Rr, open / 3)), m = th + 0.5;
      const domain = ctx.T(ctx.M.CrossSection.square([(pc.phi + 2 * over) * Rr, pc.total + 2 * m]).translate([-over * Rr, -m]));
      const cs = ctx.T(region(ctx, param.map((l) => l.map(([phi, y]) => [phi * Rr, y]))).intersect(domain));
      const sag = Rr * (1 - Math.cos(pc.phi / pc.nseg / 2)), hm = Math.max(0.2 * th, 2 * sag + 0.05);
      tool = wrapped(ctx, cs, -hm, th + hm, fineness(Rmin), (u, v, h) => wallPoint(pc, th, u / Rr, v, h));
    } else {
      const local = loops.map((l) => l.map((p) => { const q = [p[0] - pc.flat.fo[0], p[1] - pc.flat.fo[1]]; return [dot2(q, pc.flat.fx), dot2(q, pc.flat.fy)]; }));
      const own = ctx.T(ctx.T(new ctx.M.CrossSection(pc.region, 'EvenOdd')).offset(0.05, 'Miter'));
      const cs = ctx.T(region(ctx, local).intersect(own)), hm = 0.2 * th;
      tool = wrapped(ctx, cs, -hm, th + hm, 1e6, (a, b, h) => V.add(pc.o, V.add(V.mul(pc.x, a), V.add(V.mul(pc.y, b), V.mul(pc.nB, h)))));
    }
    if (!tool || tool.isEmpty()) fail(t('sheet.flatcut.err.off'));
    const before = ctx.T(ctx.body), after = ctx.T(before.subtract(tool));
    if (!(before.volume() - after.volume() > 1e-9 * Math.max(1, before.volume()))) fail(t('sheet.flatcut.err.off'));
    const parts = (m) => m.decompose().map((x) => ctx.T(x)).length;
    if (parts(after) > parts(before)) fail(t('sheet.flatcut.err.apart'));
    st.flatCuts = [...(st.flatCuts || []), { piece: pc.id, fid: f.id, circles: cut.circles, lines: cut.lines, corners: cut.corners }];
    const warning = store(ctx, f, st);
    return { tools: [{ m: tool, op: 'cut', surfs: [{ ...MF.other(`${f.id}.cut`), hold: true }] }], warning, info: { flatcut: { loops: cut.loops.length, piece: pc.name || pc.id } } };
  };
}

/** For the flat pattern: a point of face A within `tol` of a drawn cut put exactly on it. */
export function snapToCuts(flatCuts, p, tol) {
  for (const c of flatCuts) for (const q of c.corners) if (Math.hypot(p[0] - q[0], p[1] - q[1]) <= tol) return [...q];
  for (const c of flatCuts) {
    for (const k of c.circles) {
      const dx = p[0] - k.c[0], dy = p[1] - k.c[1], l = Math.hypot(dx, dy);
      if (l > 0 && Math.abs(l - k.r) <= tol) return [k.c[0] + dx * k.r / l, k.c[1] + dy * k.r / l];
    }
    for (const [a, b] of c.lines) {
      const ex = b[0] - a[0], ey = b[1] - a[1], L2 = ex * ex + ey * ey, s = ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / L2;
      if (s > 0 && s < 1 && Math.abs((p[0] - a[0]) * ey - (p[1] - a[1]) * ex) / Math.sqrt(L2) <= tol) return [a[0] + ex * s, a[1] + ey * s];
    }
  }
  return p;
}
/** The drawn circle both ends of an edge (and its middle, within its bulge) lie on, or null. */
export function cutCircle(flatCuts, a, b) {
  for (const c of flatCuts) for (const k of c.circles) {
    const on = (p) => Math.abs(Math.hypot(p[0] - k.c[0], p[1] - k.c[1]) - k.r) <= 1e-6 * Math.max(1, k.r);
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l > 0 && l < k.r && on(a) && on(b)) return { c: k.c, r: k.r };
  }
  return null;
}
