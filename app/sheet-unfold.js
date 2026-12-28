/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-unfold.js — the flat pattern of a sheet metal part built by the mesh kernel (0.12 ORS4.3; DOM-free).
 *
 *   flatFromRegen(part, regen) → the same plain data as sheet-flat.js sheetFlat():
 *     { kind: 'plate'|'bent', segs: [{type: 'line', a, b} | {type: 'arc', c, r, a0, a1 (degrees, CCW)} | {type: 'circle', c, r} |
 *       {type: 'poly', pts}], bends: [{a, b, angle, r, up, name, ba, deduction, arc?: {c, r, a0, a1}}], slits: [{a, b, fid}], box: {x0, y0, x1, y1},
 *       forms: [{ kind: 'dimple'|'louver'|'bridge'|'emboss', name, fid, centre, angle, up, outline (flat polygon), circle?: {c, r} }] (0.15: formed shapes, filled back into the sheet),
 *       area, notes: [] }   (mm, 2-D; a bend along a curved edge also carries its centre line as an arc, a and b its ends)
 *
 * How: every triangle of the finished body that lies on the sheet's face A is mapped back through the sheet state the build
 * kept (sheet-mesh.js): a flat panel by its frame, a bend by the angle round its axis (angle ÷ the bend's angle × the bend
 * allowance across the flat strip). What no triangle covers was cut away, so holes and cuts come along wherever they are,
 * bends included. The outline is what is left once edges shared by two triangles cancel. The sheet's own corners are put back
 * on their exact places from the sheet state, and a round hole or edge is written as a true arc or circle from the surface it
 * was cut with. Other curves (a cut through a bend, a mitre running round a bend) stay as short straight pieces.
 */
import * as V from './vec.js';
import { insideLoops } from './sketch.js';
import { panelLocal, panelFlat, secOf, secDirs, bendFlat, faceARadius, nearLoops, clipKeep } from './sheet-mesh.js';
import { arcPoints } from './sheet-flat.js';
import { gussetFlatMarks } from './sheet-gusset.js';
import { bendIds } from './sheetmetal.js';
import { rollMatcher, rollFlat, rollKeyPoints, rollCircle } from './sheet-roll.js';   // 0.16 MW.1430
import { startsSheet } from './sheetmetal.js';
import { t } from './i18n.js';
import { snapToCuts, cutCircle } from './sheet-flatcut.js';   // 0.16 MW.1523
import { snapToProjected, onProjected, fitRun } from './sheet-projcut.js';   // 0.16 MW.1801

const DEG = 180 / Math.PI;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const cross2 = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

/** The sheet as the last built feature of the first sheet left it: { state, base } or null. */
export function sheetState(part, regen) {
  const sm = regen?.sheetmetal;
  if (!sm) return null;
  const ok = (id) => regen.results.get(id)?.status === 'ok';
  const base = part.features.find((f) => startsSheet(f) && !f.suppressed && ok(f.id) && sm.get(f.id));
  if (!base) return null;
  let state = null;
  for (const f of part.features) { const st = sm.get(f.id); if (st && st.baseId === base.id && ok(f.id)) state = st; }
  return { state, base };
}

// ---------------------------------------------------------------- which triangles are face A, and where they lie flat
/** For each piece: map(q, n) → [x, y] in the flat when the point q of a face with outward normal n is on the piece's face A. */
function matchers(state, size) {
  const th = state.t, tol = 4e-6 * size + 4e-4;
  const out = [];
  for (const pc of state.pieces) {
    if (pc.k === 'panel') {
      out.push({ pc, order: 1,
        tri(ps, n, cen) {
          if (n && -V.dot(n, pc.nB) < 0.985) return null;
          const ls = ps.map((q) => panelLocal(pc, q));
          if (ls.some((l) => Math.abs(l[2]) > tol)) return null;
          const lc = panelLocal(pc, cen), c2 = [lc[0], lc[1]];
          if (!insideLoops(pc.region, c2) && !nearLoops(pc.region, c2, tol * 4)) return null;
          return ls.map((l) => [l[0], l[1]]);
        } });
    } else if (pc.k === 'roll') {
      out.push(rollMatcher(pc, th, tol));
    } else if (!pc.virtual) {
      const RA = faceARadius(pc, th), delta = pc.theta / pc.nseg;
      const chord = 1 - Math.cos(delta / 2);
      const arcSag = pc.sec.arc ? (pc.sec.R + pc.r3 + th + (pc.length || 0)) * (1 - Math.cos(Math.PI / Math.max(8, pc.nArc || 64))) : 0;
      const sTol = pc.sec.arc ? tol / Math.max(1, pc.sec.R) + 2e-3 : tol;
      const inS = (s) => s >= pc.s0 - sTol && s <= pc.s1 + sTol;
      /** The outward normal face A should have there, in the section's (u, v). */
      const wanted = (nu, nv, s) => { const [u3, v3] = secDirs(pc.sec, s); return V.add(V.mul(u3, nu), V.mul(v3, nv)); };
      if (pc.k === 'bend') {
        out.push({ pc, order: 0,
          tri(ps, n, cen) {
            const raw = [];
            for (const q of ps) {
              const [s, u, v] = secOf(pc.sec, q);
              if (!inS(s)) return null;
              const rad = Math.hypot(u, pc.r3 - v);
              if (rad > RA + tol + arcSag || rad < RA * (1 - chord) - tol - arcSag) return null;
              let psi = Math.atan2(u, pc.r3 - v);
              if (psi < -Math.max(0.05, 3 * tol / RA)) psi += 2 * Math.PI;
              const slack = Math.min(delta / 2, 4 * (tol + arcSag) / Math.max(RA, 1e-6));
              // where a curved bend meets a faceted face, points lie on the facet's chord, a sag inside the true edge
              const onChord = pc.sec.arc && u < 0 && u >= -(arcSag + tol) && Math.abs(v - (pc.aIsV ? 0 : -th)) <= tol;
              if (onChord) { raw.push([s, null, u]); continue; }
              if (psi < -slack || psi > pc.theta + slack) return null;
              if (Math.abs(psi) * RA <= 2 * tol) psi = 0;
              if (Math.abs(psi - pc.theta) * RA <= 2 * tol) psi = pc.theta;
              // ORS4.30: a point a hair off the bend (a hole's outline crosses the bend line) keeps its true distance on the flat side it
              // is on, as the flat face beside it has it; moved onto the line it left two outlines where there is one
              if (psi < 0) { raw.push([s, null, u]); continue; }
              if (psi > pc.theta) { raw.push([s, null, pc.ba + RA * Math.tan(psi - pc.theta)]); continue; }
              raw.push([s, psi]);
            }
            if (n) {
              const [s, u, v] = secOf(pc.sec, cen), psi = Math.atan2(u, pc.r3 - v);
              const sense = pc.aIsV ? -1 : 1;   // inner face: its normal points at the axis
              if (V.dot(n, wanted(sense * Math.sin(psi), -sense * Math.cos(psi), s)) < Math.cos(Math.min(1, delta * 1.2 + 0.05))) return null;
            }
            // (a chord point keeps its true distance from the edge: negative d, as the flat face beside it has it)
            return raw.map(([s, psi, u]) => [s, psi === null ? u : pc.ba * psi / pc.theta]);
          } });
      } else {
        const th0 = pc.theta, P = [RA * Math.sin(th0), pc.r3 - RA * Math.cos(th0)], dir = [Math.cos(th0), Math.sin(th0)], nr = [Math.sin(th0), -Math.cos(th0)];
        out.push({ pc, order: 0,
          tri(ps, n, cen) {
            const raw = [];
            for (const q of ps) {
              const [s, u, v] = secOf(pc.sec, q);
              if (!inS(s)) return null;
              const off = (u - P[0]) * nr[0] + (v - P[1]) * nr[1];
              let w = (u - P[0]) * dir[0] + (v - P[1]) * dir[1];
              if (Math.abs(off) > tol + arcSag || w < -tol - arcSag || w > pc.length + tol + arcSag) return null;
              if (Math.abs(w) <= 2 * tol) w = 0;
              raw.push([s, pc.ba + Math.max(0, w)]);
            }
            if (n) {
              const [s] = secOf(pc.sec, cen), sense = pc.aIsV ? -1 : 1;
              if (V.dot(n, wanted(sense * nr[0], sense * nr[1], s)) < 0.97) return null;
            }
            return raw;
          } });
      }
    }
  }
  return out.sort((a, b) => a.order - b.order);
}

/** A panel's local triangle cut by its clip lines (a converted sharp corner), as a list of triangles. */
function clipTri(tri, clips) {
  let loops = [tri];
  for (const c of clips) loops = clipKeep(loops, c);
  const out = [];
  for (const l of loops) for (let i = 1; i + 1 < l.length; i++) out.push([l[0], l[i], l[i + 1]]);
  return out;
}

/** 0.16: the gussets in the flat: { rect (the strip of the sheet each one is pressed into, counter-clockwise), and what is marked there }. */
function gussetsFlat(state) {
  const out = [];
  for (const b of state.pieces) {
    if (b.k !== 'bend' || !b.gussets?.length) continue;
    for (const g of b.gussets) {
      const m = gussetFlatMarks(g, b.ba), at = ([s, d]) => bendFlat(b.fm, s, d), [s0, s1, d0, d1] = m.box;
      let rect = [[s0, d0], [s1, d0], [s1, d1], [s0, d1]].map(at);
      if (loopArea(rect.map((p) => ({ p }))) < 0) rect = rect.reverse();
      out.push({ rect, form: { kind: 'gusset', name: g.name, fid: g.fid, centre: at([g.s, b.ba / 2]), angle: 0, up: !!b.up, outline: m.outline.map(at), marks: [m.line.map(at)] } });
    }
  }
  return out;
}
/** 0.16 MW.1676: the shapes pressed across bends, in the flat: the strip each is pressed into is filled again, and what is marked there. */
function bendFormsFlat(state) {
  const out = [];
  for (const b of state.pieces) {
    if (b.k !== 'bend' || !b.forms?.length) continue;
    for (const fm of b.forms) {
      const at = ([s, d]) => bendFlat(b.fm, s, d), seg = (sg) => sg.map(at);
      let rect = fm.strip.map(at);
      if (loopArea(rect.map((p) => ({ p }))) < 0) rect = rect.reverse();
      const centre = at([fm.s, fm.d]);
      out.push({ rect, fill: fm.fill.map((tr) => tr.map(at)), cuts: (fm.cuts || []).map((sg) => ({ a: at(sg[0]), b: at(sg[1]), fid: fm.fid })),
        form: { kind: fm.shape, name: fm.name, fid: fm.fid, centre, angle: fm.angle, up: fm.up, onBend: true, outline: fm.outline.map(at),
          ...(fm.circle ? { circle: { c: centre, r: fm.circle.r } } : {}), ...(fm.marks ? { marks: fm.marks.map(seg) } : {}), ...(fm.tabs ? { tabs: fm.tabs.map(at) } : {}), ...(fm.hole ? { hole: { c: centre, r: fm.hole.r } } : {}) } });
    }
  }
  return out;
}
/** The parts of a convex polygon on each side of the line through a and b: [left, right]. */
function split(poly, a, b) {
  const side = (p) => cross2(a, b, p), left = [], right = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], sp = side(p), sq = side(q);
    if (sp >= 0) left.push(p);
    if (sp <= 0) right.push(p);
    if (sp * sq < 0) { const k = sp / (sp - sq), x = [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; left.push(x); right.push(x); }
  }
  return [left, right];
}
/** The triangle less the counter-clockwise convex quadrilaterals, as triangles. */
function lessRects(tri, rects) {
  let pieces = [tri];
  for (const r of rects) {
    const next = [];
    for (const poly of pieces) {
      if ([0, 1].some((k) => Math.max(...poly.map((p) => p[k])) <= Math.min(...r.map((p) => p[k])) || Math.min(...poly.map((p) => p[k])) >= Math.max(...r.map((p) => p[k])))) { next.push(poly); continue; }
      let inside = poly;
      for (let i = 0; i < r.length && inside.length >= 3; i++) {
        const [left, right] = split(inside, r[i], r[(i + 1) % r.length]);
        if (right.length >= 3) next.push(right);
        inside = left;
      }
    }
    pieces = next;
  }
  const out = [];
  for (const l of pieces) for (let i = 1; i + 1 < l.length; i++) out.push([l[0], l[i], l[i + 1]]);
  return out;
}

/** The exact corners of the sheet's own pieces in the flat: rounding in the mesh is undone against them. */
function keyPoints(state) {
  const pts = [];
  for (const pc of state.pieces) {
    if (pc.k === 'panel') {
      for (const loop of pc.region) for (const [a, b] of loop) pts.push(panelFlat(pc, a, b));
    } else if (pc.k === 'roll') {
      pts.push(...rollKeyPoints(pc));
    } else if (!pc.fm.arc) {
      for (const s of [pc.s0, pc.s1]) for (const d of [0, pc.ba / 2, pc.ba]) pts.push(bendFlat(pc.fm, s, d));
    } else {
      for (const s of [pc.s0, pc.s1]) for (const d of [0, pc.ba, ...(pc.length ? [pc.ba + pc.length] : [])]) pts.push(bendFlat(pc.fm, s, d));
    }
  }
  return pts;
}

/** Points merged within M: the first one put in a place keeps its coordinates. */
function pointStore(M) {
  const cells = new Map(), pts = [], known = new Map();
  const place = (p) => {
    const cx = Math.floor(p[0] / M), cy = Math.floor(p[1] / M);
    let best = -1, bd = M;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const id of cells.get((cx + i) + ',' + (cy + j)) || []) { const d = dist(pts[id], p); if (d <= bd) { bd = d; best = id; } }
    if (best >= 0) return best;
    const id = pts.length; pts.push(p);
    const key = cx + ',' + cy; if (!cells.has(key)) cells.set(key, []); cells.get(key).push(id);
    return id;
  };
  // MW.1523: one vertex, one point: asked again, it must not land on a neighbor that was stored in between
  const add = (p) => {
    const key = p[0] + ',' + p[1];
    let id = known.get(key);
    if (id === undefined) known.set(key, id = place(p));
    return id;
  };
  return { add, pts };
}

/** Directed edges less their opposites: what is left is the outline. Edges that only partly cover each other (a strip meeting
 *  a panel cut differently) are split at every point lying on them first. */
function boundary(tris, store, M, tags = new Map()) {
  const P = store.pts;
  const count = new Map();   // "i,j" → { i, j, n, tag }
  const push = (i, j, tag) => {
    if (i === j) return;
    const back = count.get(j + ',' + i);
    if (back && back.n > 0) { back.n--; return; }
    const k = i + ',' + j, e = count.get(k);
    if (e) { e.n++; if (tag) e.tag = tag; } else count.set(k, { i, j, n: 1, tag });
  };
  for (const tr of tris) for (let k = 0; k < 3; k++) { const i = tr.ids[k], j = tr.ids[(k + 1) % 3]; push(i, j, tags.get(Math.min(i, j) + ',' + Math.max(i, j)) || null); }
  let left = [...count.values()].filter((e) => e.n > 0);
  // split at points lying inside an edge, then cancel again
  const ends = [...new Set(left.flatMap((e) => [e.i, e.j]))];
  count.clear();
  // only the points within the edge's own span are tried, along whichever axis holds fewer of them (a perforated sheet has tens of
  // thousands of ends: every point against every edge would take minutes)
  const sorted = [0, 1].map((k) => [...ends].sort((p, q) => P[p][k] - P[q][k]));
  const firstFrom = (k, v) => { let lo = 0, hi = sorted[k].length; while (lo < hi) { const m = (lo + hi) >> 1; if (P[sorted[k][m]][k] < v) lo = m + 1; else hi = m; } return lo; };
  for (const e of left) {
    const a = P[e.i], b = P[e.j], L = dist(a, b), dx = (b[0] - a[0]) / L, dy = (b[1] - a[1]) / L;
    const on = [];
    const [k, i0, i1] = [0, 1].map((x) => [x, firstFrom(x, Math.min(a[x], b[x]) - 2 * M), firstFrom(x, Math.max(a[x], b[x]) + 2 * M)]).sort((u, v) => (u[2] - u[1]) - (v[2] - v[1]))[0];
    for (let at = i0; at < i1; at++) {
      const q = sorted[k][at];
      if (q === e.i || q === e.j) continue;
      const p = P[q], s = (p[0] - a[0]) * dx + (p[1] - a[1]) * dy;
      if (s > M && s < L - M && Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) <= M) on.push([s, q]);
    }
    on.sort((x, y) => x[0] - y[0]);
    const chain = [e.i, ...on.map((x) => x[1]), e.j];
    for (let n = 0; n < e.n; n++) for (let k = 0; k + 1 < chain.length; k++) push(chain[k], chain[k + 1], e.tag);
  }
  left = [];
  for (const e of count.values()) for (let n = 0; n < e.n; n++) left.push({ i: e.i, j: e.j, tag: e.tag });
  return left;
}

/** Boundary edges → closed loops of { p, tag } (tag: of the edge leaving p). The sheet lies left of every edge. */
function chainLoops(edges, P) {
  const from = new Map();
  for (const e of edges) { if (!from.has(e.i)) from.set(e.i, []); from.get(e.i).push(e); }
  const used = new Set(), loops = [];
  for (const start of edges) {
    if (used.has(start)) continue;
    const loop = [];
    let e = start;
    while (e && !used.has(e)) {
      used.add(e);
      loop.push({ id: e.i, p: P[e.i], tag: e.tag });
      const next = (from.get(e.j) || []).filter((x) => !used.has(x));
      if (next.length <= 1) e = next[0];
      else {
        // two ways on: the one turning furthest right keeps the loops simple
        const back = Math.atan2(P[e.i][1] - P[e.j][1], P[e.i][0] - P[e.j][0]);
        const turn = (x) => { let a = Math.atan2(P[x.j][1] - P[x.i][1], P[x.j][0] - P[x.i][0]) - back; while (a <= 1e-9) a += 2 * Math.PI; return a; };
        e = next.reduce((q, x) => (turn(x) < turn(q) ? x : q));
      }
    }
    if (loop.length >= 3) loops.push(loop);
  }
  return loops;
}

const loopArea = (loop) => loop.reduce((s, v, i) => { const q = loop[(i + 1) % loop.length].p; return s + v.p[0] * q[1] - q[0] * v.p[1]; }, 0) / 2;

/** Douglas–Peucker: the points of an open run that keep every dropped point within tol of the lines kept. */
function simplify(pts, tol) {
  if (pts.length <= 2) return pts;
  const a = pts[0], b = pts[pts.length - 1], L = dist(a, b);
  let at = -1, far = tol;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    let d;
    if (L < 1e-12) d = dist(a, p);
    else {
      const k = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (L * L)));
      d = dist(p, [a[0] + k * (b[0] - a[0]), a[1] + k * (b[1] - a[1])]);
    }
    if (d > far) { far = d; at = i; }
  }
  if (at < 0) return [a, b];
  return [...simplify(pts.slice(0, at + 1), tol).slice(0, -1), ...simplify(pts.slice(at), tol)];
}

/** A run of straight points → line segments, long runs of gently turning short pieces as one polyline. */
function straightSegs(pts, tol) {
  const q = simplify(pts, tol);
  const turn = (i) => { const a = q[i - 1], b = q[i], c = q[i + 1]; return Math.abs(Math.atan2(cross2(a, b, c), (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]))); };
  const segs = [];
  let i = 0;
  while (i + 1 < q.length) {
    let j = i + 1;
    while (j + 1 < q.length && turn(j) < 15 / DEG) j++;
    if (j - i >= 4) { segs.push({ type: 'poly', pts: q.slice(i, j + 1) }); i = j; } else { segs.push({ type: 'line', a: q[i], b: q[i + 1] }); i++; }
  }
  return segs;
}

/** A loop → segments (arcs and circles where the edges say which circle they lie on) and its area. */
function loopSegs(loop, M) {
  const n = loop.length;
  const same = (a, b) => (!a && !b) || (a && b && (a.fit || b.fit ? !!(a.fit && b.fit) : dist(a.c, b.c) <= 4 * M && Math.abs(a.r - b.r) <= 4 * M));
  const onCircle = (p, c) => { const dx = p[0] - c.c[0], dy = p[1] - c.c[1], l = Math.hypot(dx, dy); return [c.c[0] + dx * c.r / l, c.c[1] + dy * c.r / l]; };
  const ang = (p, c) => (Math.atan2(p[1] - c[1], p[0] - c[0]) * DEG + 360) % 360;
  if (loop.every((v) => v.tag && !v.tag.fit && same(v.tag, loop[0].tag)) && n >= 6) {
    const c = loop[0].tag, hole = loopArea(loop) < 0;
    return { segs: [{ type: 'circle', c: c.c, r: c.r }], area: (hole ? -1 : 1) * Math.PI * c.r * c.r };
  }
  // start where the kind of edge changes (else at the sharpest corner)
  let start = loop.findIndex((v, i) => !same(v.tag, loop[(i + n - 1) % n].tag));
  if (start < 0) {
    let best = -1;
    for (let i = 0; i < n; i++) {
      const a = loop[(i + n - 1) % n].p, b = loop[i].p, c = loop[(i + 1) % n].p;
      const x = Math.abs(Math.atan2(cross2(a, b, c), (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])));
      if (x > best) { best = x; start = i; }
    }
  }
  const at = (k) => loop[(start + k) % n];
  const segs = [];
  for (let k = 0; k < n;) {
    let m = k + 1;
    while (m < n && same(at(m).tag, at(k).tag)) m++;
    const pts = [];
    for (let i = k; i <= m; i++) pts.push(at(i).p);
    const c = at(k).tag;
    if (c?.fit) {   // MW.1801: a projected outline: arcs and lines within its tolerance
      for (const g of fitRun(pts, c.fit)) segs.push(g.type === 'line' ? g : { type: 'arc', c: g.c, r: g.r, a0: ang(g.sweep > 0 ? g.from : g.to, g.c), a1: ang(g.sweep > 0 ? g.to : g.from, g.c), from: g.from, to: g.to, sweep: g.sweep });
    } else if (c) {
      let sweep = 0;
      for (let i = 0; i + 1 < pts.length; i++) sweep += Math.atan2(cross2(c.c, pts[i], pts[i + 1]), (pts[i][0] - c.c[0]) * (pts[i + 1][0] - c.c[0]) + (pts[i][1] - c.c[1]) * (pts[i + 1][1] - c.c[1]));
      const a = onCircle(pts[0], c), b = onCircle(pts[pts.length - 1], c), ccwRun = sweep > 0;
      segs.push({ type: 'arc', c: c.c, r: c.r, a0: ang(ccwRun ? a : b, c.c), a1: ang(ccwRun ? b : a, c.c), from: a, to: b, sweep });
    } else segs.push(...straightSegs(pts, M));
    k = m;
  }
  // a straight run cut in two by where the loop started
  if (segs.length > 2) {
    const first = segs[0], last = segs[segs.length - 1];
    if (first.type === 'line' && last.type === 'line' && dist(last.b, first.a) <= M) {
      const L = dist(last.a, first.b);
      if (L > M && Math.abs(cross2(last.a, first.a, first.b)) / L <= M) { first.a = last.a; segs.pop(); }
    }
  }
  let area = 0;
  const chord = (a, b) => { area += (a[0] * b[1] - b[0] * a[1]) / 2; };
  for (const s of segs) {
    if (s.type === 'line') chord(s.a, s.b);
    else if (s.type === 'poly') for (let i = 0; i + 1 < s.pts.length; i++) chord(s.pts[i], s.pts[i + 1]);
    else { chord(s.from, s.to); area += s.r * s.r * (s.sweep - Math.sin(s.sweep)) / 2; delete s.from; delete s.to; delete s.sweep; }
  }
  return { segs, area };
}

/** Where a line (point p, unit d) runs inside the outline: → [min, max] of the distance along it between lo and hi, or null. */
function insideSpan(p, d, lo, hi, polys) {
  const hits = [];
  for (const poly of polys) for (let i = 0; i + 1 < poly.length; i++) {
    const a = poly[i], b = poly[i + 1], ex = b[0] - a[0], ey = b[1] - a[1], den = d[0] * ey - d[1] * ex;
    if (Math.abs(den) < 1e-12) continue;
    const k = ((a[0] - p[0]) * d[1] - (a[1] - p[1]) * d[0]) / den;
    if (k < 0 || k >= 1) continue;
    hits.push(((a[0] - p[0]) * ey - (a[1] - p[1]) * ex) / den);
  }
  hits.sort((x, y) => x - y);
  let from = Infinity, to = -Infinity;
  for (let i = 0; i + 1 < hits.length; i += 2) {
    const a = Math.max(lo, hits[i]), b = Math.min(hi, hits[i + 1]);
    if (b - a > 1e-6) { from = Math.min(from, a); to = Math.max(to, b); }
  }
  return to > from ? [from, to] : null;
}

export function flatFromRegen(part, regen) {
  const found = sheetState(part, regen);
  if (!found) throw new Error(t('sheet.flat.no_base'));
  const { state, base } = found;
  const notes = [];
  if (part.features.filter((f) => startsSheet(f) && !f.suppressed && !state.absorbed?.includes(f.id)).length > 1) notes.push(t('sheet.flat.first_base', { name: base.name }));
  const mesh = regen.mesh;
  if (!mesh) throw new Error(t('sheet.flat.no_base'));
  const P = mesh.positions, I = mesh.indices, nt = I.length / 3;
  const pt = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  const bb = regen.stats?.bbox;
  const size = Math.max(1, bb ? Math.max(...bb.max.map(Math.abs), ...bb.min.map(Math.abs)) : 100);
  const M = Math.max(4e-3, 6e-6 * size);
  const match = matchers(state, size);
  // the triangle across each edge (for the round face a hole or an edge was cut with)
  const across = new Map();
  for (let q = 0; q < nt; q++) for (let k = 0; k < 3; k++) {
    const a = I[q * 3 + k], b = I[q * 3 + (k + 1) % 3];
    across.set(a + ',' + b, q);
  }
  const store = pointStore(M);
  for (const k of keyPoints(state)) store.add(k);
  const tris = [], owner = new Int32Array(nt).fill(-1), flats = [];
  for (let q = 0; q < nt; q++) {
    const ids = [I[q * 3], I[q * 3 + 1], I[q * 3 + 2]], ps = ids.map(pt);
    const cr = V.cross(V.sub(ps[1], ps[0]), V.sub(ps[2], ps[0])), l = V.len(cr);
    const longest = Math.max(V.len(V.sub(ps[1], ps[0])), V.len(V.sub(ps[2], ps[1])), V.len(V.sub(ps[0], ps[2])));
    if (!(l > 1e-5 * longest * longest) && l < 1e-6) continue;   // a needle: its edges are covered by its neighbours'
    const n = l > 1e-4 * longest * longest ? V.mul(cr, 1 / l) : null;
    const cen = V.mul(V.add(V.add(ps[0], ps[1]), ps[2]), 1 / 3);
    for (let m = 0; m < match.length; m++) {
      const hit = match[m].tri(ps, n, cen);
      if (!hit) continue;
      owner[q] = m; flats[q] = hit;
      break;
    }
  }
  /** The circle an edge of face A lies on in the flat, from the face across it (or, for a curved flange, its own arc). */
  const circleOf = (m, q, k, raw, flatPts) => {
    const { pc } = match[m];
    const a = I[q * 3 + k], b = I[q * 3 + (k + 1) % 3];
    const o = across.get(b + ',' + a);
    if (o === undefined || owner[o] >= 0) return null;
    if (pc.k === 'roll') return rollCircle(pc, raw[k], raw[(k + 1) % 3]);
    if (pc.k !== 'panel') {
      if (pc.fm.arc && Math.abs(raw[k][1] - raw[(k + 1) % 3][1]) <= M) return { c: pc.fm.fc, r: pc.fm.R + pc.fm.sg * raw[k][1] };
      return null;
    }
    const fi = mesh.triFace ? mesh.triFace[o] : -1;
    const face = fi >= 0 ? regen.faces[fi] : null;
    if (!face || face.type !== 'cylinder' || Math.abs(Math.abs(V.dot(V.norm(face.axis.d), pc.nB)) - 1) > 1e-6) return null;
    const la = panelLocal(pc, face.axis.o);
    const c = panelFlat(pc, la[0], la[1]);
    const ra = dist(flatPts[k], c), rb = dist(flatPts[(k + 1) % 3], c);
    return Math.abs(ra - face.r) <= 3 * M && Math.abs(rb - face.r) <= 3 * M ? { c, r: face.r } : null;
  };
  // the circle an edge lies on, by its two points, so it outlives a triangle being cut at a converted corner
  const tagged = new Map();
  const tag = (flatPts, circles) => circles.forEach((c, k) => {
    if (!c) return;
    const i = store.add(flatPts[k]), j = store.add(flatPts[(k + 1) % 3]);
    tagged.set(Math.min(i, j) + ',' + Math.max(i, j), c);
  });
  // 0.16: gussets. The sheet was whole where one is pressed: what the mesh still shows there is left out and each strip filled.
  const gussets = gussetsFlat(state), pressed = bendFormsFlat(state), strips = [...gussets.map((g) => g.rect), ...pressed.map((p) => p.rect)];
  const addTri = (flatPts) => {
    const area = cross2(flatPts[0], flatPts[1], flatPts[2]);
    if (Math.abs(area) < 1e-10) return;
    const ids = flatPts.map((p) => store.add(p));
    tris.push({ ids: area > 0 ? ids : [ids[0], ids[2], ids[1]] });
  };
  // MW.1523: cuts drawn on the flat stay exactly as drawn: points beside them are put on them
  const cuts = state.flatCuts || [], cutTol = Math.max(0.02, 2 * M);
  for (const c of cuts) for (const p of c.corners) store.add(p);
  // MW.1801: a projected outline belongs to its own piece only
  const drawnCuts = cuts.filter((c) => !c.proj), projected = cuts.filter((c) => c.proj);
  const snap = (p, piece) => {
    let q = drawnCuts.length ? snapToCuts(drawnCuts, p, cutTol) : p;
    for (const c of projected) {
      const k = c.circles.find((o) => o.piece === piece && Math.abs(Math.hypot(q[0] - o.c[0], q[1] - o.c[1]) - o.r) <= cutTol);
      if (k) { const l = Math.hypot(q[0] - k.c[0], q[1] - k.c[1]); q = [k.c[0] + (q[0] - k.c[0]) * k.r / l, k.c[1] + (q[1] - k.c[1]) * k.r / l]; }
      else q = snapToProjected(c, piece, q, cutTol);
    }
    return q;
  };
  for (let q = 0; q < nt; q++) {
    const m = owner[q];
    if (m < 0) continue;
    const { pc } = match[m];
    for (const raw of flats[q].many || [flats[q]]) {
      let flatPts = raw.map(([a, b]) => (pc.k === 'panel' ? panelFlat(pc, a, b) : pc.k === 'roll' ? rollFlat(pc, a, b) : bendFlat(pc.fm, a, b)));
      if (cuts.length) flatPts = flatPts.map((p) => snap(p, pc.id));
      const circles = flats[q].many ? [null, null, null] : [0, 1, 2].map((k) => circleOf(m, q, k, raw, flatPts));
      tag(flatPts, circles);
      if (pc.k === 'panel' && pc.clips?.length && raw.some(([a, b]) => pc.clips.some((c) => c.na * a + c.nb * b > c.c + 1e-9))) {
        for (const part3 of clipTri(raw, pc.clips)) addTri(part3.map(([a, b]) => panelFlat(pc, a, b)));
      } else if (strips.length) lessRects(flatPts, strips).forEach(addTri);
      else addTri(flatPts);
    }
  }
  for (const [a, b, c, d] of gussets.map((g) => g.rect)) { addTri([a, b, c]); addTri([a, c, d]); }
  for (const p of pressed) for (const tri of p.fill) addTri(tri);
  // 0.15: formed shapes. The wall inside a footprint is not face A any more (it stands out or sinks), but the sheet was whole there
  // before it was formed: fill each footprint back in the panel's own flat frame, with the same outline the tools were cut by.
  const forms = [], formCuts = [];
  for (const pc of state.pieces) {
    if (pc.k !== 'panel' || !pc.forms?.length) continue;
    for (const fm of pc.forms) {
      if (fm.ghost) continue;   // MW.1676: where a shape on a bend runs onto this wall (drawn with its bend)
      const c = fm.centre, pts = fm.outline;
      if (!insideLoops(pc.region, c) && !nearLoops(pc.region, c, 4e-3)) continue;
      const cen = pts.reduce((q, p) => [q[0] + p[0] / pts.length, q[1] + p[1] / pts.length], [0, 0]);
      if (fm.hole) {   // 0.16: a flanged hole: the sheet round the pre-punch hole only (a real hole of the flat outline)
        const inner = pts.map((p) => { const d = Math.hypot(p[0] - c[0], p[1] - c[1]) || 1; return [c[0] + (p[0] - c[0]) * fm.hole.r / d, c[1] + (p[1] - c[1]) * fm.hole.r / d]; });
        for (let i = 0; i < pts.length; i++) {
          const j = (i + 1) % pts.length;
          addTri([panelFlat(pc, ...pts[i]), panelFlat(pc, ...pts[j]), panelFlat(pc, ...inner[j])]); addTri([panelFlat(pc, ...pts[i]), panelFlat(pc, ...inner[j]), panelFlat(pc, ...inner[i])]);
        }
      } else if (fm.fill) {   // 0.16: a knockout: the disc and the slit's ring (the tabs keep their own metal)
        for (const tri of fm.fill) addTri(tri.map((p) => panelFlat(pc, ...p)));
      } else if (fm.shape === 'own') {   // 0.16: a shape of your own: any simple outline, cut into triangles by ears
        for (const tri of earClip(pts)) addTri(tri.map((p) => panelFlat(pc, ...p)));
      } else {
        for (let i = 0; i < pts.length; i++) addTri([panelFlat(pc, ...cen), panelFlat(pc, ...pts[i]), panelFlat(pc, ...pts[(i + 1) % pts.length])]);
      }
      const centre = panelFlat(pc, ...c), seg2 = (sg) => sg.map((p) => panelFlat(pc, ...p));
      for (const [pa, pb] of fm.cuts || []) formCuts.push({ a: panelFlat(pc, ...pa), b: panelFlat(pc, ...pb), fid: fm.fid });
      forms.push({ kind: fm.shape, name: fm.name, fid: fm.fid, centre, angle: fm.angle, up: fm.up, outline: pts.map((p) => panelFlat(pc, ...p)),
        ...(fm.circle ? { circle: { c: centre, r: fm.circle.r } } : {}),
        ...(fm.marks ? { marks: fm.marks.map(seg2) } : {}), ...(fm.tabs ? { tabs: fm.tabs.map((p) => panelFlat(pc, ...p)) } : {}),
        ...(fm.hole ? { hole: { c: centre, r: fm.hole.r } } : {}) });
    }
  }
  forms.push(...gussets.map((g) => g.form));
  for (const p of pressed) { forms.push(p.form); formCuts.push(...p.cuts); }
  // converted sharp corners have no bend in the solid: the strip is as wide as the allowance, along each edge on the cut line
  for (const bend of state.pieces.filter((p) => p.k === 'bend' && p.virtual)) {
    const parent = state.pieces.find((p) => p.id === bend.clipOf);
    const clip = parent?.clips.find((c) => c.bend === bend.id);
    if (!clip) continue;
    const lineEdges = [];
    for (const e of boundary(tris, store, M)) {
      const a = store.pts[e.i], b = store.pts[e.j];
      // on the cut line of the parent: the bend's own d = 0 line in the flat, within its run
      const k = (p) => { const d = [p[0] - bend.fm.fo[0], p[1] - bend.fm.fo[1]]; return [d[0] * bend.fm.fs[0] + d[1] * bend.fm.fs[1], d[0] * bend.fm.fd[0] + d[1] * bend.fm.fd[1]]; };
      const A = k(a), B = k(b);
      if (Math.abs(A[1]) <= M && Math.abs(B[1]) <= M && Math.min(A[0], B[0]) >= bend.s0 - 4 * M && Math.max(A[0], B[0]) <= bend.s1 + 4 * M) lineEdges.push([a, b]);
    }
    for (const [a, b] of lineEdges) {
      const off = [bend.fm.fd[0] * bend.ba, bend.fm.fd[1] * bend.ba], a2 = [a[0] + off[0], a[1] + off[1]], b2 = [b[0] + off[0], b[1] + off[1]];
      addTri([a, b, b2]); addTri([a, b2, a2]);
    }
  }
  if (!tris.length) throw new Error(t('sheet.flat.nothing'));
  const edges = boundary(tris, store, M, tagged);
  if (cuts.length) for (const e of edges) e.tag ||= cutCircle(cuts, store.pts[e.i], store.pts[e.j]);   // MW.1523
  if (projected.length) for (const e of edges) e.tag ||= onProjected(projected, store.pts[e.i], store.pts[e.j], cutTol);   // MW.1801
  const loops = chainLoops(edges, store.pts).filter((l) => {
    let per = 0;
    for (let i = 0; i < l.length; i++) per += dist(l[i].p, l[(i + 1) % l.length].p);
    return Math.abs(loopArea(l)) > per * M;   // a sliver where two pieces meet is not a hole
  }).sort((a, b) => Math.abs(loopArea(b)) - Math.abs(loopArea(a)));
  const segs = [], polys = [];
  let area = 0;
  for (const l of loops) {
    const r = loopSegs(l, M);
    segs.push(...r.segs); area += r.area;
    polys.push([...l.map((v) => v.p), l[0].p]);
  }
  const xs = [], ys = [];
  for (const s of segs) for (const p of s.type === 'line' ? [s.a, s.b] : s.type === 'poly' ? s.pts : arcPoints(s)) { xs.push(p[0]); ys.push(p[1]); }
  const box = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
  const outers = loops.filter((l) => loopArea(l) > 0).length;
  if (outers > 1) notes.push(t('sheet.flat.pieces', { n: outers }));
  const overlap = overlaps(polys, M);   // 0.14 MW.294: the Check panel reads it
  if (overlap) notes.push(t('sheet.flat.overlap'));
  // the bend lines: the middle of each strip, as far as there is metal
  const bends = [];
  for (const b of state.pieces.filter((p) => p.k === 'bend')) {
    const facts = { angle: +(b.theta * DEG).toFixed(9), r: b.r, up: !!b.up, name: b.bendName, ba: b.ba, deduction: b.deduction ?? null, from: b.from, fid: b.fid, ...(b.ownK !== undefined ? { ownK: b.ownK } : {}) };
    if (b.fm.arc) {
      const rr = b.fm.R + b.fm.sg * b.ba / 2, p0 = bendFlat(b.fm, b.s0, b.ba / 2), p1 = bendFlat(b.fm, b.s1, b.ba / 2);
      const ang = (p) => (Math.atan2(p[1] - b.fm.fc[1], p[0] - b.fm.fc[0]) * DEG + 360) % 360;
      const turnsCcw = b.fm.fa0[0] * b.fm.fa1[1] - b.fm.fa0[1] * b.fm.fa1[0] > 0;
      bends.push({ a: p0, b: p1, arc: { c: b.fm.fc, r: rr, a0: ang(turnsCcw ? p0 : p1), a1: ang(turnsCcw ? p1 : p0) }, ...facts });
      continue;
    }
    const mid = bendFlat(b.fm, 0, b.ba / 2), dl = Math.hypot(...b.fm.fs), d = [b.fm.fs[0] / dl, b.fm.fs[1] / dl];
    // a hair off the exact line, so an outline edge along it does not hide the crossing
    const span = insideSpan([mid[0], mid[1]], d, ...(b.centre || [b.s0, b.s1]), polys);
    if (span) bends.push({ a: [mid[0] + d[0] * span[0], mid[1] + d[1] * span[0]], b: [mid[0] + d[0] * span[1], mid[1] + d[1] * span[1]], ...facts });
  }
  // MW.1430: rolls: the bends of their sections, the start and end lines, and what an unrolled section stretches
  const rollMarks = [];
  for (const pc of state.pieces.filter((p) => p.k === 'roll')) {
    let no = 0;
    pc.cuts.forEach((c) => {
      if (!c.al) return;
      const y = c.s0 + c.len / 2;
      bends.push({ a: rollFlat(pc, 0, y), b: rollFlat(pc, pc.phi, y), angle: +(c.theta * DEG).toFixed(9), r: c.ri, up: !!pc.aUp === !!pc.aDrawn, name: `${pc.name} ${++no}`, ba: c.al.ba, deduction: c.al.deduction ?? null, from: c.al.from, fid: pc.fid });   // i18n-ignore: a bend's name
    });
    for (const phi of [0, pc.phi]) rollMarks.push({ a: rollFlat(pc, phi, 0), b: rollFlat(pc, phi, pc.total), r: pc.un.markR, roll: true, fid: pc.fid, name: pc.name });
    if (pc.un.stretch > 5e-4 || pc.un.shrink > 5e-4) notes.push(t('sheet.roll.flat_stretch', { name: pc.name, stretch: +pc.un.stretch.toFixed(2), shrink: +pc.un.shrink.toFixed(2) }));
  }
  if (state.notes.includes('curved')) notes.push(t('sheet.flat.curved'));
  if (state.notes.includes('formed')) notes.push(t('sheet.loft.flat_formed'));   // 0.16 MW.1431
  if (state.notes.includes('sharp')) notes.push(t('sheet.flat.sharp'));
  const miss = state.pieces.filter((p) => p.k === 'bend' && state.table && p.from === 'k').length;
  if (miss) notes.push(t('sheet.flat.no_row', { n: miss }));
  // material added by features that are not sheet metal can hide part of the sheet's face
  const added = part.features.slice(part.features.indexOf(base) + 1).filter((f) => !f.suppressed && regen.results.get(f.id)?.status === 'ok'
    && ((['extrude', 'revolve'].includes(f.type) && f.op !== 'cut') || ['sweep', 'pipe', 'loft', 'rib', 'member', 'import', 'mirror', 'shell', 'draft'].includes(f.type)));
  if (added.length) notes.push(t('sheet.flat.added', { names: added.map((f) => f.name).join(', ') }));
  bendIds(bends);
  return { ...(rollMarks.length ? { rollMarks } : {}), kind: state.kind === 'bent' ? 'bent' : 'plate', segs, bends, slits: [...slitLines(part, regen, state), ...formCuts], forms, box, area, notes, overlap };
}

/** Slit bend reliefs: at each offset end of a slit edge flange, an open cut line from the plate's edge inward, square to the
 *  edge and as long as the rectangular relief is deep (bend radius + thickness). The solid and the outline do not change. */
function slitLines(part, regen, state) {
  const out = [];
  for (const f of part.features) {
    if (f.type !== 'sheetflange' || f.relief !== 'slit' || f.suppressed || regen.results.get(f.id)?.status !== 'ok') continue;
    for (const id of state.flanges[f.id] || []) {   // one wall, or one a segment
      const bend = state.pieces.find((p) => p.id === id);
      if (!bend || bend.fm.arc) continue;
      const { fm } = bend, l = Math.hypot(...fm.fd), deep = bend.r + state.t;   // fd points out of the plate
      (bend.slitEnds || []).forEach((cutHere, k) => {
        if (!cutHere) return;
        const a = bendFlat(fm, k ? bend.s1 : bend.s0, 0);
        out.push({ a, b: [a[0] - fm.fd[0] / l * deep, a[1] - fm.fd[1] / l * deep], fid: f.id });
      });
    }
  }
  return out;
}

/** Does the outline cross itself (two parts of the sheet lying on each other in the flat)? */
function overlaps(polys, M) {
  const segs = [];
  for (const poly of polys) for (let i = 0; i + 1 < poly.length; i++) segs.push([poly[i], poly[i + 1]]);
  if (segs.length > 4000) return false;
  segs.sort((a, b) => Math.min(a[0][0], a[1][0]) - Math.min(b[0][0], b[1][0]));
  const side = (a, b, p) => { const l = dist(a, b); const x = cross2(a, b, p) / l; return x > 2 * M ? 1 : x < -2 * M ? -1 : 0; };
  for (let i = 0; i < segs.length; i++) {
    const [a, b] = segs[i], maxX = Math.max(a[0], b[0]);
    for (let j = i + 1; j < segs.length; j++) {
      const [c, d] = segs[j];
      if (Math.min(c[0], d[0]) > maxX) break;
      if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return true;
    }
  }
  return false;
}


/** 0.16: a simple polygon (counter-clockwise or not) cut into triangles by ear clipping: [[p, q, r]]. */
function earClip(pts) {
  let idx = pts.map((_, i) => i);
  const A = pts.reduce((s, p, i) => s + (p[0] * pts[(i + 1) % pts.length][1] - pts[(i + 1) % pts.length][0] * p[1]), 0);
  if (A < 0) idx.reverse();
  const cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const out = [];
  let guard = idx.length * idx.length + 10;
  while (idx.length > 3 && guard-- > 0) {
    let cut = false;
    for (let k = 0; k < idx.length; k++) {
      const i0 = idx[(k + idx.length - 1) % idx.length], i1 = idx[k], i2 = idx[(k + 1) % idx.length], a = pts[i0], b = pts[i1], c = pts[i2];
      if (cr(a, b, c) <= 1e-12) continue;
      if (idx.some((j) => j !== i0 && j !== i1 && j !== i2 && cr(a, b, pts[j]) >= -1e-12 && cr(b, c, pts[j]) >= -1e-12 && cr(c, a, pts[j]) >= -1e-12)) continue;
      out.push([a, b, c]); idx.splice(k, 1); cut = true; break;
    }
    if (!cut) break;
  }
  if (idx.length === 3) out.push(idx.map((i) => pts[i]));
  return out;
}
