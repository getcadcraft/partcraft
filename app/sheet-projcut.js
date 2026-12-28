/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-projcut.js — 0.16 MW.1801: Projected cut (DOM-free). The closed loops of a sketch are projected along the sketch's normal
 * onto the walls of a sheet (flat panels, straight bends, cylinder and cone rolls); what they cover on the face they meet first
 * is cut through the thickness square to that wall, and the flat pattern keeps the true outline.
 *
 * Each wall is a set of patches: a plane (parameters a, b of the panel) or a band of a cylinder or cone (angle, fraction along
 * the axis). The projection is orthographic, so a patch's shadow in sketch coordinates is found from its boundary, the outline is
 * intersected with it, and every point of the result is mapped back onto the patch exactly (line and plane, line and cone). A band
 * is split where it turns edge-on, so each part is one to one. Params per piece: panel (a, b), bend (s, d across the flat strip),
 * roll (phi × radius, developed y): the same params the cutting tool is warped through.
 */
import * as V from './vec.js';
import * as MF from './meshfaces.js';
// From sheet-mesh.js, handed over by installSheetProjcut: importing it here makes a cycle (sheet-mesh imports this file) and the exact engine does not load.
let panelPoint, panelFlat, bendFlat, clipKeep, secDirs, RMIN;
import { foldSection } from './sheet-foldmap.js';
import { rollFlat } from './sheet-roll.js';
import { wallPoint, wrapped, fineness, drawn, region } from './sheet-flatcut.js';
import { t } from './i18n.js';

const TAU = 2 * Math.PI;
const EDGE_ON = 1e-6;
const area2 = (l) => l.reduce((s, p, i) => s + p[0] * l[(i + 1) % l.length][1] - l[(i + 1) % l.length][0] * p[1], 0) / 2;
const ccw = (l) => (area2(l) < 0 ? [...l].reverse() : l);
/** A closed loop with straight steps no longer than `max`. */
function divided(loop, max) {
  const out = [];
  loop.forEach((p, i) => {
    const q = loop[(i + 1) % loop.length], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / max));
    for (let j = 0; j < n; j++) out.push([p[0] + (q[0] - p[0]) * j / n, p[1] + (q[1] - p[1]) * j / n]);
  });
  return out;
}

// ---------------------------------------------------------------- the surfaces
/** The bend's cross-section frame as a surface of revolution about its axis, for the face at depth h from face A. */
function bendBand(pc, th, h) {
  const s = pc.sec, m = pc.aIsV ? h : th - h, rho = pc.r3 + m;
  return { O: V.add(s.o, V.mul(s.v, pc.r3)), A: s.e, e1: V.mul(s.v, -1), e2: s.u, z0: pc.s0, z1: pc.s1, r0: rho, r1: rho };
}
/** The bands of a roll: each cut of its section, arcs divided into cones within 0.002 mm. → [{ y0, y1, f0, f1, cut }] */
function rollBands(pc) {
  const out = [];
  for (const c of pc.cuts) {
    let n = 1;
    for (const s of [c.a, c.b]) if (s.type !== 'line') n = Math.max(n, Math.ceil(Math.abs(s.sw) / (2 * Math.acos(Math.max(-1, 1 - 0.002 / s.r)))));
    for (let j = 0; j < n; j++) out.push({ y0: c.s0 + c.len * j / n, y1: c.s0 + c.len * (j + 1) / n });
  }
  return out.filter((b) => b.y1 - b.y0 > 1e-9);
}
function rollBand(pc, th, h, b) {
  const g = pc.g, at = (y) => { const d = V.sub(wallPoint(pc, th, 0, y, h), g.o); return [V.dot(d, g.er), V.dot(d, g.a)]; };
  // (a hair inside the band: wallPoint takes the earlier cut at a boundary)
  const e = Math.min(1e-7, (b.y1 - b.y0) * 1e-6), [r0, z0] = at(b.y0 + e), [r1, z1] = at(b.y1 - e);
  return { O: g.o, A: g.a, e1: g.er, e2: g.et, z0, z1, r0, r1 };
}
const bandPoint = (S, th, tau) => V.add(V.add(S.O, V.mul(S.A, S.z0 + (S.z1 - S.z0) * tau)), V.mul(V.add(V.mul(S.e1, Math.cos(th)), V.mul(S.e2, Math.sin(th))), S.r0 + (S.r1 - S.r0) * tau));
/** The angles in (a, b) where the band is seen edge-on along d. */
function silhouettes(S, d, a, b) {
  const dz = S.z1 - S.z0, dr = S.r1 - S.r0, l = Math.hypot(dz, dr), C = V.dot(S.e1, d), Sn = V.dot(S.e2, d), R = Math.hypot(C, Sn);
  if (!(l > 0) || R < EDGE_ON || Math.abs(dz) / l < EDGE_ON) return [];
  const c = dr * V.dot(S.A, d) / (dz * R);
  if (Math.abs(c) > 1 + 1e-9) return [];
  const base = Math.atan2(Sn, C), w = Math.acos(Math.max(-1, Math.min(1, c)));
  const out = [];
  for (const x of [base + w, base - w]) for (let k = -2; k <= 2; k++) { const q = x + k * TAU; if (q > a + 1e-7 && q < b - 1e-7 && !out.some((o) => Math.abs(o - q) < 1e-7)) out.push(q); }
  return out.sort((x, y) => x - y);
}
/** Is the band edge-on at the angle th? */
function edgeOnAt(S, d, th) {
  const dz = S.z1 - S.z0, dr = S.r1 - S.r0, l = Math.hypot(dz, dr);
  return l > 0 && Math.abs(dz * V.dot(V.add(V.mul(S.e1, Math.cos(th)), V.mul(S.e2, Math.sin(th))), d) - dr * V.dot(S.A, d)) / l < 1e-4;
}
/** The point of the band [a, b] that the line q + λ·d meets → { th, tau, lam } or null. A line just past the edge of the shadow
 *  takes the nearest point. */
function hitBand(S, q, d, a, b) {
  const dz = S.z1 - S.z0, rel = V.sub(q, S.O), qa = V.dot(rel, S.A), da = V.dot(d, S.A);
  const qw = V.sub(rel, V.mul(S.A, qa)), dw = V.sub(d, V.mul(S.A, da));
  const roots = [];
  if (Math.abs(dz) < 1e-9) { if (Math.abs(da) > 1e-12) roots.push((S.z0 - qa) / da); }
  else {
    const m = (S.r1 - S.r0) / dz, r = S.r0 + m * (qa - S.z0), rd = m * da;
    const A = V.dot(dw, dw) - rd * rd, B = 2 * (V.dot(qw, dw) - r * rd), C = V.dot(qw, qw) - r * r;
    if (Math.abs(A) < 1e-14) { if (Math.abs(B) > 1e-14) roots.push(-C / B); }
    else { const disc = B * B - 4 * A * C, sq = Math.sqrt(Math.max(0, disc)); roots.push((-B - sq) / (2 * A), (-B + sq) / (2 * A)); }
  }
  let best = null;
  for (const lam of roots) {
    const w = V.add(qw, V.mul(dw, lam)), z = qa + da * lam;
    let th = Math.atan2(V.dot(w, S.e2), V.dot(w, S.e1));
    const mid = (a + b) / 2;
    while (th - mid > Math.PI) th -= TAU;
    while (mid - th > Math.PI) th += TAU;
    const tau = Math.abs(dz) < 1e-9 ? (Math.hypot(...w) - S.r0) / (S.r1 - S.r0) : (z - S.z0) / dz;
    const off = Math.max(0, a - th, th - b) * Math.max(S.r0, S.r1) + Math.max(0, -tau, tau - 1) * Math.hypot(dz, S.r1 - S.r0);
    if (!best || off < best.off - 1e-9) best = { th: Math.min(b, Math.max(a, th)), tau: Math.min(1, Math.max(0, tau)), lam, off };
  }
  return best;
}

// ---------------------------------------------------------------- the pieces of the sheet as patches
const nameOf = (pc) => pc.bendName || pc.name || pc.id;
/** → { patches: [{ pc, shadow: [loops in sketch coords], back(uv) → { p: params, lam } }], edges: [lines seen edge-on] } */
function patchesOf(st, pc, F, d, th) {
  const patches = [], edges = [];
  const uv = (p) => { const r = V.sub(p, F.o); return [V.dot(r, F.x), V.dot(r, F.y)]; };
  const origin = (q) => V.add(F.o, V.add(V.mul(F.x, q[0]), V.mul(F.y, q[1])));
  /** A line seen edge-on, kept only when some of it lies ahead of the sketch plane. */
  const edge = (p, q) => { if (Math.max(V.dot(V.sub(p, F.o), d), V.dot(V.sub(q, F.o), d)) > -1e-6) edges.push({ pc, a: uv(p), b: uv(q) }); };
  if (pc.k === 'panel') {
    let loops = pc.region;
    for (const c of pc.clips || []) loops = clipKeep(loops, c);
    if (!loops.length) return { patches, edges };
    const nd = V.dot(pc.nB, d);
    if (Math.abs(nd) < EDGE_ON) {
      for (const h of [0, th]) for (const l of loops) l.forEach((p, i) => { const q = l[(i + 1) % l.length]; edge(panelPoint(pc, p[0], p[1], h), panelPoint(pc, q[0], q[1], h)); });
      return { patches, edges };
    }
    const h = nd > 0 ? 0 : th;
    patches.push({ pc, step: 1e9,
      shadow: loops.map((l) => l.map(([a, b]) => uv(panelPoint(pc, a, b, h)))), rule: 'EvenOdd',
      back(q) {
        const o = origin(q), lam = (h - V.dot(V.sub(o, pc.o), pc.nB)) / nd, r = V.sub(V.add(o, V.mul(d, lam)), pc.o);
        return { p: [V.dot(r, pc.x), V.dot(r, pc.y)], lam };
      } });
    return { patches, edges };
  }
  const bands = pc.k === 'bend' ? [{ a: 0, b: pc.theta, at: (h) => bendBand(pc, th, h), param: (psi, tau) => [pc.s0 + (pc.s1 - pc.s0) * tau, pc.ba * psi / pc.theta] }]
    : rollBands(pc).map((b) => ({ a: 0, b: pc.phi, at: (h) => rollBand(pc, th, h, b), param: (phi, tau) => [phi * rollRadius(pc), b.y0 + (b.y1 - b.y0) * tau] }));
  for (const band of bands) {
    const S0 = band.at(0), cuts = [band.a, ...silhouettes(S0, d, band.a, band.b), band.b];
    for (let i = 0; i + 1 < cuts.length; i++) {
      const a = cuts[i], b = cuts[i + 1], mid = (a + b) / 2;
      // the face the projection meets first: A when the way into the metal from A goes along the projection
      const into = V.sub(bandPoint(band.at(th), mid, 0.5), bandPoint(S0, mid, 0.5)), nd = V.dot(into, d) / th;
      if (Math.abs(nd) < EDGE_ON) {
        for (const x of [a, mid, b]) edge(bandPoint(S0, x, 0), bandPoint(S0, x, 1));
        continue;
      }
      const S = band.at(nd > 0 ? 0 : th);
      const n = Math.max(24, Math.ceil((b - a) / TAU * 720));
      // closer steps toward the ends, where a band may turn edge-on
      const angles = Array.from({ length: n + 1 }, (_, k) => a + (b - a) * (1 - Math.cos(Math.PI * k / n)) / 2);
      const loop = [...angles.map((x) => uv(bandPoint(S, x, 0))), ...angles.slice().reverse().map((x) => uv(bandPoint(S, x, 1)))];
      if (Math.abs(area2(loop)) < 1e-9) continue;
      patches.push({ pc, step: 0.15, shadow: [loop], rule: 'NonZero',
        back(q) {
          const h = hitBand(S, origin(q), d, a, b);
          return h && { p: band.param(h.th, h.tau), lam: h.lam };
        } });
    }
    for (const x of cuts) for (const h of [0, th]) { const S = band.at(h); if (edgeOnAt(S, d, x)) edge(bandPoint(S, x, 0), bandPoint(S, x, 1)); }
  }
  return { patches, edges };
}
/** The radius a roll's angle is measured with in its parameter plane. */
function rollRadius(pc) {
  return Math.max(...pc.cuts.flatMap((c) => [c.a, c.b]).flatMap((s) => (s.type === 'line' ? [s.a[0], s.b[0]] : [s.c[0] + s.r, s.c[0] - s.r])));
}
/** Walls a Projected cut does not take: bends along a curved edge. → their shadow loops (quads). */
function curvedShadow(pc, F, th) {
  const uv = (p) => { const r = V.sub(p, F.o); return [V.dot(r, F.x), V.dot(r, F.y)]; };
  const at = (s, psi, m, run) => {
    const rho = pc.r3 + m, u = rho * Math.sin(psi) + Math.cos(psi) * run, v = pc.r3 - rho * Math.cos(psi) + Math.sin(psi) * run;
    const [U, W] = secDirs(pc.sec, s);
    const centre = V.add(pc.sec.o, V.mul(V.add(V.mul(pc.sec.a0, Math.cos(s)), V.mul(V.cross(pc.sec.v, pc.sec.a0), Math.sin(s))), pc.sec.R));
    return V.add(centre, V.add(V.mul(U, u), V.mul(W, v)));
  };
  const out = [], ns = 48, np = 6;
  for (const m of [0, th]) for (let i = 0; i < ns; i++) for (let j = 0; j < np; j++) {
    const s = (k) => pc.s0 + (pc.s1 - pc.s0) * k / ns;
    const q = (k, l) => (pc.k === 'cleg' ? uv(at(s(k), pc.theta, m, pc.length * l / np)) : uv(at(s(k), pc.theta * l / np, m, 0)));
    const loop = [q(i, j), q(i + 1, j), q(i + 1, j + 1), q(i, j + 1)];
    if (Math.abs(area2(loop)) > 1e-9) out.push(ccw(loop));
  }
  return out;
}

// ---------------------------------------------------------------- the feature
/** The kernel's part: FEATURES.sheetprojcut. lib = { fail, stateFor, edit, store, sketchOf }. */
export function installSheetProjcut(FEATURES, lib) {
  ({ panelPoint, panelFlat, bendFlat, clipKeep, secDirs, RMIN } = lib);
  const { fail, stateFor, edit, store, sketchOf } = lib;
  FEATURES.sheetprojcut = (f, ctx) => {
    if (!f.sketch) fail(t('sheet.projcut.err.empty'));
    const st = edit(stateFor(ctx, f), f), th = st.t;
    if (!ctx.body) fail(t('sheet.projcut.err.off'));
    const { sk, frame } = sketchOf(ctx, f.sketch);
    const cut = drawn(sk, fail);
    const loops = cut.loops;
    const F = { o: frame.o, x: frame.x, y: frame.y }, d = V.mul(V.norm(frame.n), f.flip ? 1 : -1);
    const T = ctx.T, CS = ctx.M.CrossSection;
    const outline = T(region(ctx, loops));
    const poly = (ls, rule = 'NonZero') => T(new CS(rule === 'NonZero' ? ls.map(ccw) : ls, rule));
    const meets = (a, b) => T(a.intersect(b)).area() > 1e-6;

    let patches = [];
    const edges = [];
    let cover = null;   // everything the walls hide, seen along the projection
    for (const pc of st.pieces) {
      const feature = ctx.part.features.find((x) => x.id === pc.feat);
      if (pc.k === 'cleg' || (pc.k === 'bend' && pc.sec?.arc)) {
        const q = curvedShadow(pc, F, th);
        if (q.length && meets(outline, poly(q))) fail(t('sheet.projcut.err.curved', { name: nameOf(pc) }));
        continue;
      }
      if (pc.k === 'bend' && pc.virtual) continue;
      if (pc.k !== 'panel' && pc.k !== 'bend' && pc.k !== 'roll') continue;
      const got = patchesOf(st, pc, F, d, th);
      for (const p of got.patches) {
        const whole = poly(p.shadow, p.rule);
        cover = cover ? T(cover.add(whole)) : whole;
        const cs = T(outline.intersect(whole));
        if (cs.area() <= 1e-7) continue;
        if (feature?.type === 'sheetloft') fail(t('sheet.projcut.err.loft', { name: feature.name }));
        patches.push({ ...p, cs });
      }
      edges.push(...got.edges);
    }
    // the outline reaching over a wall that runs along the projection has no one face to set its shape
    const inner = T(outline.offset(-0.01, 'Round'));
    const innerPolys = inner.toPolygons();
    const within = (q) => innerPolys.reduce((n, l) => n + (pointIn(l, q) ? 1 : 0), 0) % 2 === 1;
    /** The representative point of a region and the depth of a patch there. */
    const sample = (cs) => { const s = T(cs.offset(-1e-3, 'Miter')); const l = (s.isEmpty() ? cs : s).toPolygons()[0]; return l && l[0]; };
    patches = patches.filter((p) => { const q = sample(p.cs), h = q && p.back(q); return h && h.lam > -1e-6; });
    // (an edge-on line with wall on both sides of it is hidden behind that wall and shapes nothing)
    const covered = cover ? T(cover.offset(0.001, 'Round').offset(-0.001, 'Round')).toPolygons() : [];
    const behindWall = (q) => covered.reduce((n, l) => n + (pointIn(l, q) ? 1 : 0), 0) % 2 === 1;
    for (const e of edges) {
      const l = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
      if (!(l > 1e-6)) continue;
      const nx = -(e.b[1] - e.a[1]) / l * 0.005, ny = (e.b[0] - e.a[0]) / l * 0.005;
      for (let i = 1; i < 16; i++) {
        const q = [e.a[0] + (e.b[0] - e.a[0]) * i / 16, e.a[1] + (e.b[1] - e.a[1]) * i / 16];
        if (within(q) && !(behindWall([q[0] + nx, q[1] + ny]) && behindWall([q[0] - nx, q[1] - ny]))) fail(t('sheet.projcut.err.edge_on', { name: nameOf(e.pc) }));
      }
    }
    if (f.through === 'first') {
      const before = patches.map((p) => p.cs);
      for (let i = 0; i < patches.length; i++) for (let j = 0; j < patches.length; j++) {
        if (i === j) continue;
        const both = T(before[i].intersect(before[j]));
        if (both.area() <= 1e-6) continue;
        for (const part of both.decompose()) {
          const one = T(part), q = sample(one);
          if (!q) continue;
          const a = patches[i].back(q), b = patches[j].back(q);
          // wall i lies behind wall j here (more than the wall apart, so two faces of one wall never count)
          if (a && b && a.lam > b.lam + 1e-6) patches[i].cs = T(patches[i].cs.subtract(T(one.offset(1e-5, 'Miter'))));
        }
      }
      patches = patches.filter((p) => p.cs.area() > 1e-6);
    }
    if (!patches.length) fail(t('sheet.projcut.err.off'));

    // each patch's part of the outline, mapped into its piece's parameters
    const byPiece = new Map();
    for (const p of patches) {
      for (const l of p.cs.toPolygons()) {
        if (Math.abs(area2(l)) < 1e-7) continue;
        const pts = divided(l, p.step).map((q) => p.back(q)?.p).filter(Boolean);
        const clean = pts.filter((q, i) => { const r = pts[(i + pts.length - 1) % pts.length]; return Math.hypot(q[0] - r[0], q[1] - r[1]) > 1e-7; });
        if (clean.length < 3) continue;
        // the sense in the parameter plane follows the patch, holes keep the opposite one
        const sense = paramSense(p, l);
        if (!byPiece.has(p.pc)) byPiece.set(p.pc, []);
        byPiece.get(p.pc).push(sense < 0 ? clean.reverse() : clean);
      }
    }
    const tools = [], by = {}, flatParts = [];
    for (const [pc, ls] of byPiece) {
      // outer loops counter-clockwise, holes clockwise; parts of one piece are joined
      const cs = T(T(new CS(ls, 'NonZero')).offset(2e-5, 'Miter'));
      if (cs.isEmpty()) continue;
      let flatOfParam, tool;
      const sheetName = nameOf(pc);
      if (pc.k === 'panel') {
        for (const fm of pc.forms || []) if (meets(cs, poly([fm.outline]))) fail(t('sheet.projcut.err.formed', { name: fm.name }));
        flatOfParam = (q) => panelFlat(pc, q[0], q[1]);
        const hm = 0.2 * th;
        tool = wrapped(ctx, cs, -hm, th + hm, 1e6, (a, b, h) => panelPoint(pc, a, b, h));
      } else if (pc.k === 'bend') {
        if (pc.r3 <= RMIN * th * 1.5 && pc.theta > 3) fail(t('sheet.projcut.err.hem', { name: sheetName }));
        for (const g of pc.gussets || []) if (meets(cs, poly([[[g.s - g.width / 2, 0], [g.s + g.width / 2, 0], [g.s + g.width / 2, pc.ba], [g.s - g.width / 2, pc.ba]]]))) fail(t('sheet.projcut.err.formed', { name: g.name }));
        for (const fm of pc.forms || []) if (meets(cs, poly([fm.strip]))) fail(t('sheet.projcut.err.formed', { name: fm.name }));
        flatOfParam = (q) => bendFlat(pc.fm, q[0], q[1]);
        const hm = Math.max(0.01 * th, Math.min(0.2 * th, 0.5 * pc.r3)), s = pc.sec;
        tool = wrapped(ctx, cs, -hm, th + hm, fineness(pc.r3 + th), (x, y, h) => {
          const [u, w] = foldSection(pc, y, pc.aIsV ? h : th - h);
          return V.add(V.add(V.add(s.o, V.mul(s.e, x)), V.mul(s.u, u)), V.mul(s.v, w));
        });
      } else {
        const Rr = rollRadius(pc);
        flatOfParam = (q) => rollFlat(pc, q[0] / Rr, q[1]);
        const sag = Rr * (1 - Math.cos(pc.phi / pc.nseg / 2)), hm = Math.max(0.2 * th, 2 * sag + 0.05);
        tool = wrapped(ctx, cs, -hm, th + hm, fineness(Rr), (u, v, h) => wallPoint(pc, th, u / Rr, v, h));
      }
      if (!tool || tool.isEmpty()) continue;
      tools.push(tool);
      const flat = cs.toPolygons().map((l) => divided(l, 0.25).map(flatOfParam));
      by[pc.id] = { segs: flat.flatMap((l) => l.map((p, i) => [p, l[(i + 1) % l.length]])) };
      flatParts.push(...flat.map((l) => T(new CS([ccw(l)], 'Positive'))).map((m, i) => ({ m, hole: area2(flat[i]) * flipSign(flatOfParam) < 0 })));
    }
    if (!tools.length) fail(t('sheet.projcut.err.off'));
    const before = T(ctx.body);
    let after = before;
    for (const tool of tools) after = T(after.subtract(tool));
    if (!(before.volume() - after.volume() > 1e-9 * Math.max(1, before.volume()))) fail(t('sheet.projcut.err.off'));
    const count = (m) => m.decompose().map((x) => T(x)).length;
    if (count(after) > count(before)) fail(t('sheet.projcut.err.apart'));

    // the outline in the flat: the pieces' parts joined into closed loops
    let flat = null, holes = null;
    for (const p of flatParts) { if (p.hole) holes = holes ? T(holes.add(p.m)) : p.m; else flat = flat ? T(flat.add(p.m)) : p.m; }
    if (holes) flat = T(flat.subtract(holes));
    const joined = T(T(flat.offset(2e-4, 'Round')).offset(-2e-4, 'Round')).toPolygons().filter((l) => Math.abs(area2(l)) > 1e-4);
    // a wall that keeps its sketch circle true in the flat: a flat panel square to the projection
    const circles = [];
    for (const pc of byPiece.keys()) {
      if (pc.k !== 'panel' || Math.abs(Math.abs(V.dot(pc.nB, d)) - 1) > 1e-9 || !by[pc.id]) continue;
      for (const k of cut.circles) {
        const c = V.sub(V.add(F.o, V.add(V.mul(F.x, k.c[0]), V.mul(F.y, k.c[1]))), pc.o);
        circles.push({ piece: pc.id, c: panelFlat(pc, V.dot(c, pc.x), V.dot(c, pc.y)), r: k.r });
      }
    }
    const tol = f.tol > 0 ? f.tol : 0.005;
    st.flatCuts = [...(st.flatCuts || []), { fid: f.id, proj: true, by, circles, lines: [], corners: [], loops: joined, tol }];
    const warning = store(ctx, f, st);
    const surf = { ...MF.other(`${f.id}.cut`), hold: true };
    return { tools: tools.map((m) => ({ m, op: 'cut', surfs: [surf] })), warning, info: { projcut: { loops: joined.length, walls: byPiece.size, outline: joined } } };
  };
}
/** +1 or −1: whether a map of the parameter plane keeps the sense of turning. */
function flipSign(map) {
  const o = map([0, 0]), a = map([1e-3, 0]), b = map([0, 1e-3]);
  return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]) < 0 ? -1 : 1;
}
/** Whether a patch's map from sketch coordinates to parameters mirrors: +1 keeps the loop's sense, −1 reverses it, as a factor
 *  to reverse the mapped loop so that outer loops come out counter-clockwise. */
function paramSense(p, loop) {
  const l = ccwProbe(loop);
  const a = p.back(l), b = p.back([l[0] + 1e-3, l[1]]), c = p.back([l[0], l[1] + 1e-3]);
  if (!a || !b || !c) return 1;
  return (b.p[0] - a.p[0]) * (c.p[1] - a.p[1]) - (b.p[1] - a.p[1]) * (c.p[0] - a.p[0]) < 0 ? -1 : 1;
}
/** A point a little inside the loop's centre of its points (where the map of the patch is regular). */
function ccwProbe(loop) {
  const c = loop.reduce((s, q) => [s[0] + q[0] / loop.length, s[1] + q[1] / loop.length], [0, 0]);
  const p = loop[Math.floor(loop.length / 3)];
  return [p[0] + (c[0] - p[0]) * 0.01, p[1] + (c[1] - p[1]) * 0.01];
}
function pointIn(loop, p) {
  let in_ = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const a = loop[i], b = loop[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) in_ = !in_;
  }
  return in_;
}

// ---------------------------------------------------------------- the flat pattern (sheet-unfold.js)
/** Arcs and lines through a run of points, every point within tol of what is drawn. */
export function fitRun(pts, tol) {
  const circle = (a, b, c) => {
    const bx = b[0] - a[0], by = b[1] - a[1], cx = c[0] - a[0], cy = c[1] - a[1], D = 2 * (bx * cy - by * cx);
    if (Math.abs(D) < 1e-12) return null;
    const x = (cy * (bx * bx + by * by) - by * (cx * cx + cy * cy)) / D, y = (bx * (cx * cx + cy * cy) - cx * (bx * bx + by * by)) / D;
    return { c: [a[0] + x, a[1] + y], r: Math.hypot(x, y) };
  };
  const fits = (i, j) => {
    const k = circle(pts[i], pts[(i + j) >> 1], pts[j]);
    if (!k || k.r > 1e5) return null;
    let sweep = 0;
    for (let n = i; n <= j; n++) {
      if (Math.abs(Math.hypot(pts[n][0] - k.c[0], pts[n][1] - k.c[1]) - k.r) > tol) return null;
      if (n === j) break;
      const a = [pts[n][0] - k.c[0], pts[n][1] - k.c[1]], b = [pts[n + 1][0] - k.c[0], pts[n + 1][1] - k.c[1]];
      const step = Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]);
      // one way round, and the chord between two points within tol of the arc
      if (step * sweep < 0 || k.r * (1 - Math.cos(step / 2)) > tol) return null;
      sweep += step;
    }
    return Math.abs(sweep) < 1.9 * Math.PI ? { ...k, sweep } : null;
  };
  const straight = (i, j) => {
    const a = pts[i], b = pts[j], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let n = i + 1; n < j; n++) if (!(L > 0) || Math.abs((pts[n][0] - a[0]) * (b[1] - a[1]) - (pts[n][1] - a[1]) * (b[0] - a[0])) / L > Math.min(tol, 1e-3)) return false;
    return true;
  };
  const longest = (i, ok) => {
    let lo = i + 1, step = 1;
    while (lo + step < pts.length && ok(i, lo + step)) { lo += step; step *= 2; }
    for (; step >= 1; step >>= 1) if (lo + step < pts.length && ok(i, lo + step)) lo += step;
    return lo;
  };
  const out = [];
  for (let i = 0; i + 1 < pts.length;) {
    const line = longest(i, straight);
    const arc = i + 2 < pts.length && fits(i, i + 2) ? longest(i, (a, b) => b - a >= 2 && !!fits(a, b)) : i;
    if (arc > line && arc - i >= 4) { out.push({ type: 'arc', ...fits(i, arc), from: pts[i], to: pts[arc] }); i = arc; }
    else { out.push({ type: 'line', a: pts[i], b: pts[line] }); i = line; }
  }
  return out;
}
/** For the flat pattern: a point of a piece's face A within tol of that piece's part of a projected outline, put on it. */
export function snapToProjected(c, piece, p, tol) {
  const own = c.by[piece];
  if (!own) return p;
  let best = null, bd = tol;
  for (const [a, b] of own.segs) {
    if (Math.min(a[0], b[0]) - tol > p[0] || Math.max(a[0], b[0]) + tol < p[0] || Math.min(a[1], b[1]) - tol > p[1] || Math.max(a[1], b[1]) + tol < p[1]) continue;
    const ex = b[0] - a[0], ey = b[1] - a[1], L2 = ex * ex + ey * ey, s = L2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / L2)) : 0;
    const q = [a[0] + ex * s, a[1] + ey * s], d = Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (d <= bd) { bd = d; best = q; }
  }
  return best || p;
}
/** The projected outline an edge of the flat lies on → { fit: tol } or null. */
export function onProjected(flatCuts, a, b, tol) {
  const near = (c, p) => c.loops.some((l) => l.some((q, i) => {
    const r = l[(i + 1) % l.length], ex = r[0] - q[0], ey = r[1] - q[1], L2 = ex * ex + ey * ey, s = L2 > 0 ? Math.max(0, Math.min(1, ((p[0] - q[0]) * ex + (p[1] - q[1]) * ey) / L2)) : 0;
    return Math.hypot(p[0] - q[0] - ex * s, p[1] - q[1] - ey * s) <= tol;
  }));
  for (const c of flatCuts) if (c.proj && near(c, a) && near(c, b) && near(c, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])) return { fit: c.tol };
  return null;
}
