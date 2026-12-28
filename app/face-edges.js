/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — no words for people here. */
/**
 * face-edges.js: the edges round a face, for Fillet and Chamfer (MW.653; DOM-free).
 *
 *   faceEdges(build, fi) → { edges: [indices], left }   every edge on the border of face fi (outer loop and holes) that the
 *     feature can take; `left` counts the border edges it cannot. build = a named build ({ faces, edges, exact? }).
 *   The mesh kernel rounds straight edges between two flat faces, full round rims between a cylinder and a flat face
 *   square to it, and arcs that run tangentially into their neighbours (kernel.js edgeTools, rim-round.js, edge-run.js);
 *   the exact kernel takes any edge between two different faces.
 *
 * faceClick.on: the "Click a face for its edges" tick (this session only; Alt+click does the same without it).
 *
 *   sheetCorners(build, fi, { state, inside }) → { edges: [indices] } | null   MW.1578: the free corner edges of the sheet-metal
 *     panel whose face A or B is fi: the straight edges through the thickness at the corners of that face. null: fi is not the
 *     face of a panel. Read from the finished body, so later cuts and notches count. Left out: holes and cut-outs inside the
 *     outline, corners on a side that carries a bend, bend reliefs. Outside (convex) corners only unless inside is true.
 * faceClick.sheet / faceClick.inside: the "Sheet corners" tick and its choice (exclusive with faceClick.on).
 */
import { rimKind } from './rim-round.js';   // MW.773
import { runsOn } from './edge-run.js';   // MW.817
import { sheetState } from './sheet-unfold.js';   // MW.1578

export const faceClick = { on: false, sheet: false, inside: false };

export function faceEdges(build, fi) {
  const face = build?.faces?.[fi], out = { edges: [], left: 0 };
  if (!face?.name) return out;
  const flat = new Set(build.faces.filter((f) => f.type === 'plane').map((f) => f.name));
  const named = (n) => build.faces.find((f) => f.name === n);
  build.edges.forEach((e, i) => {
    if (!e.faces.includes(face.name) || e.faces[0] === e.faces[1]) return;
    const rim = rimKind(e, named(e.faces[0]), named(e.faces[1]));
    if (build.exact || (e.type === 'line' && e.faces.every((n) => flat.has(n))) || rim?.ok || (rim?.why === 'partial' && runsOn(build, i))) out.edges.push(i); else out.left++;
  });
  return out;
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const local = (p, q) => { const d = sub(q, p.o); return [dot(d, p.x), dot(d, p.y), dot(d, p.nB)]; };
const RELIEF = /\.relief:\d/;   // the face names sheet-mesh.js gives a bend's or a corner's relief

/** Even-odd: is [a, b] inside the panel's outline (holes are loops too)? */
function inLoops(loops, a, b) {
  let inside = false;
  for (const l of loops) for (let i = 0, j = l.length - 1; i < l.length; j = i++) {
    if ((l[i][1] > b) !== (l[j][1] > b) && a < ((l[j][0] - l[i][0]) * (b - l[i][1])) / (l[j][1] - l[i][1]) + l[i][0]) inside = !inside;
  }
  return inside;
}

/** MW.1578: what sheetCorners needs to know about the part's sheet, or null when the part holds no sheet metal. The exact kernel
 *  keeps no panels, only the sheet's thickness and each flange's bend. */
export function sheetOfBuild(part, build) {
  const s = sheetState(part, build);
  if (!s) return null;
  if (s.state) return s.state;
  if (!build.exact) return null;
  const sm = build.sheetmetal, base = sm.get(s.base.id);
  if (!(base?.t > 0)) return null;
  const flanges = [...sm].filter(([, m]) => m.kind === 'flange' && m.base === s.base.id);
  return { t: base.t, exact: true, ids: [s.base.id, ...flanges.map(([id]) => id)], bends: flanges.map(([, m]) => m) };
}

/** Exact kernel: a flat face with another flat face t behind it is face A or B of a panel (the clicked one is taken as A). */
function panelBehind(build, fi, state, tol) {
  const face = build.faces[fi];
  if (!face?.name || face.type !== 'plane' || !face.n || RELIEF.test(face.name)) return null;
  if (!state.ids.some((id) => face.name.startsWith(id + '.'))) return null;   // a face of the sheet, not of another body
  const n = face.n, onIt = build.edges.find((e) => e.a && e.faces.includes(face.name))?.a;
  if (!onIt) return null;
  const behind = build.faces.some((g) => g.type === 'plane' && g.n && dot(g.n, n) < -0.99999
    && build.edges.some((e) => e.a && e.faces.includes(g.name) && Math.abs(dot(sub(onIt, e.a), n) - state.t) <= tol));
  if (!behind) return null;
  const x = Math.abs(n[0]) < 0.9 ? [0, n[2], -n[1]] : [-n[2], 0, n[0]], xu = mul(x, 1 / len(x));
  const y = [n[1] * xu[2] - n[2] * xu[1], n[2] * xu[0] - n[0] * xu[2], n[0] * xu[1] - n[1] * xu[0]];
  return { o: onIt, x: xu, y, nB: mul(n, -1) };
}

/** The panel whose face A or face B the face fi is, or null. */
function panelOf(build, fi, state, tol) {
  const face = build.faces[fi], mesh = build.mesh, triFace = mesh?.triFace || build.triFace;
  if (!face?.name || face.type !== 'plane' || !face.n) return null;
  // points on the face: its triangles' centres (the face's own centre can lie in a hole)
  const pts = [];
  if (mesh?.positions && triFace) {
    const P = mesh.positions, I = mesh.indices;
    for (let t = 0; t < triFace.length && pts.length < 24; t++) {
      if (triFace[t] !== fi) continue;
      pts.push([0, 1, 2].map((k) => (P[I[t * 3] * 3 + k] + P[I[t * 3 + 1] * 3 + k] + P[I[t * 3 + 2] * 3 + k]) / 3));
    }
  }
  if (!pts.length) pts.push(face.at);
  let spare = null;
  for (const pc of state.pieces) {
    if (pc.k !== 'panel') continue;
    const d = dot(face.n, pc.nB);
    if (Math.abs(Math.abs(d) - 1) > 1e-5) continue;
    const at = d < 0 ? 0 : state.t;   // face A looks along −nB, face B along +nB
    if (pts.some((q) => Math.abs(local(pc, q)[2] - at) > tol)) continue;
    if (!pc.region?.length) { spare = spare || pc; continue; }
    if (pts.some((q) => { const l = local(pc, q); return inLoops(pc.region, l[0], l[1]); })) return pc;
  }
  return spare;
}

/** The lines, in space, where the bends leave the flat: { p, e } (both tangent lines of each straight bend). */
function bendLines(state) {
  const out = [];
  for (const m of state.bends || []) {   // exact kernel: the flange's inside and outside radius
    const radial = sub(mul(m.u, Math.sin(m.theta)), mul(m.v, Math.cos(m.theta)));
    out.push({ p: m.S0, e: m.e });
    for (const rad of [m.r, m.r + state.t]) out.push({ p: add(add(m.S0, mul(m.v, m.r)), mul(radial, rad)), e: m.e });
  }
  for (const pc of state.pieces || []) {
    if (pc.k !== 'bend' || !pc.sec || pc.sec.arc || !pc.sec.e) continue;
    const { o, e, u, v } = pc.sec;
    out.push({ p: o, e });
    const radial = sub(mul(u, Math.sin(pc.theta)), mul(v, Math.cos(pc.theta)));
    out.push({ p: add(add(o, mul(v, pc.r3)), mul(radial, pc.aIsV ? pc.r3 : pc.r3 + state.t)), e });
  }
  return out;
}

/** The outer loop of a face: of the chains its border edges make, the one that spans the most. → Set of edge indices. */
function outerLoop(build, list, panel, tol) {
  const points = [], at = (q) => { let i = points.findIndex((p) => len(sub(p, q)) <= tol); if (i < 0) i = points.push(q) - 1; return i; };
  const root = [], find = (i) => { while (root[i] !== undefined && root[i] !== i) i = root[i] = root[root[i]] ?? root[i]; return i; };
  const ends = list.filter((i) => build.edges[i].a && build.edges[i].b).map((i) => {
    const a = at(build.edges[i].a), b = at(build.edges[i].b);
    root[a] ??= a; root[b] ??= b; root[find(a)] = find(b);
    return [i, a, b];
  });
  const boxes = new Map();
  for (const [i, a, b] of ends) {
    const k = find(a), box = boxes.get(k) || { lo: [Infinity, Infinity], hi: [-Infinity, -Infinity], edges: new Set() };
    for (const q of [points[a], points[b]]) local(panel, q).slice(0, 2).forEach((x, j) => { box.lo[j] = Math.min(box.lo[j], x); box.hi[j] = Math.max(box.hi[j], x); });
    box.edges.add(i); boxes.set(k, box);
  }
  let best = null, size = -1;
  for (const box of boxes.values()) { const s = (box.hi[0] - box.lo[0]) * (box.hi[1] - box.lo[1]); if (s > size) { size = s; best = box; } }
  return best?.edges || new Set();
}

export function sheetCorners(build, fi, { state = null, inside = false } = {}) {
  if (!(state?.pieces || state?.exact) || !(state.t > 0) || !build?.faces || !build.edges) return null;
  const t = state.t, tol = 1e-3 * Math.max(1, t);
  const panel = state.exact ? panelBehind(build, fi, state, tol) : panelOf(build, fi, state, tol);
  if (!panel) return null;
  const face = build.faces[fi], byName = new Map(build.faces.map((f) => [f.name, f]));
  const border = [];
  build.edges.forEach((e, i) => { if (e.faces[0] !== e.faces[1] && e.faces.includes(face.name)) border.push(i); });
  const outer = outerLoop(build, border, panel, tol);
  const lines = bendLines(state);
  const out = [];
  build.edges.forEach((e, i) => {
    if (e.type !== 'line' || !e.a || !e.b || e.faces[0] === e.faces[1] || e.faces.includes(face.name)) return;
    const la = local(panel, e.a), lb = local(panel, e.b);
    // straight through the thickness: square to the faces, one end on A and one on B
    if (Math.abs(la[0] - lb[0]) > tol || Math.abs(la[1] - lb[1]) > tol) return;
    if (!((Math.abs(la[2]) <= tol && Math.abs(lb[2] - t) <= tol) || (Math.abs(lb[2]) <= tol && Math.abs(la[2] - t) <= tol))) return;
    const near = face.n && dot(face.n, panel.nB) < 0 ? 0 : t;
    const p = Math.abs(la[2] - near) <= tol ? e.a : e.b;
    const sides = e.faces.map((n) => byName.get(n));
    if (sides.some((f) => !f || f.type !== 'plane' || !f.n || Math.abs(dot(f.n, panel.nB)) > 1e-4 || RELIEF.test(f.name))) return;
    if (Math.abs(dot(sides[0].n, sides[1].n)) > 0.9999) return;   // two faces in one plane: no corner
    // the edge of the clicked face that runs from this corner along the first side, in the outer loop
    let along = null;
    for (const j of outer) {
      const g = build.edges[j];
      if (!g.faces.includes(sides[0].name)) continue;
      if (len(sub(g.a, p)) <= tol) along = sub(g.b, g.a); else if (len(sub(g.b, p)) <= tol) along = sub(g.a, g.b); else continue;
      break;
    }
    if (!along) return;
    // a side in the plane of a bend line carries that bend
    const lp = local(panel, p);
    if (lines.some((ln) => {
      const lq = local(panel, ln.p), ex = dot(ln.e, panel.x), ey = dot(ln.e, panel.y);
      if (Math.abs(dot(ln.e, panel.nB)) > 1e-4 || lq[2] < -tol || lq[2] > t + tol) return false;
      if (Math.abs((lp[0] - lq[0]) * ey - (lp[1] - lq[1]) * ex) > tol) return false;
      return sides.some((f) => Math.abs(dot(f.n, ln.e)) < 1e-4);
    })) return;
    if (!inside && dot(along, sides[1].n) > 0) return;   // the outline turns inwards here
    out.push(i);
  });
  return { edges: out };
}
