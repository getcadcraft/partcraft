/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: words go through t(); the rest are identifiers. */
/**
 * edgeprofile-mesh.js — 0.15 MW.335: the Edge profile feature on the mesh kernel (own design; DOM-free).
 * For each picked straight edge between two flat faces the bit's cutting line is placed in the plane across the edge: x into the
 * base face, y down the bit's axis (square to the base face), and the outline outside that line is swept along the edge and cut away.
 * Where two picked edges meet at a corner on the same face, both sweeps run on past the corner and are trimmed to the plane halfway
 * between them, so the profiles meet in a miter (outside and inside corners). The base face is the larger of the two (flip takes
 * the other). `cutTools` also serves the preview while the edges are picked.
 */
import * as V from './vec.js';
import * as MF from './meshfaces.js';
import { findEdge } from './brep.js';
import { bitProblem, cuttingLine, cutRegion, linePoints, sizeLabel, outwardShape, OUTWARD_KINDS } from './edgeprofile.js';
import { t } from './i18n.js';

const mm = (v) => String(+(+v).toFixed(3));
const MITER_LAP = 1e-4;   // mm

/** The removed solid for feature f on the body `B` = { mesh, triFace, faces, edges }: { m, surfs } or { error: words }. */
export function cutTools(f, ctx) { return edgeTools(f, ctx, false); }
/** 0.16 MW.1112 Outward: the ADDED solid (a foot or brim) for feature f on the body `B`: { m, surfs } or { error: words }. Same frame and miter as cutTools. */
export function addTools(f, ctx) { return edgeTools(f, ctx, true); }

function edgeTools(f, { M, T, B, seg = 64 }, outward) {
  const err = (key, fills) => ({ error: t(key, fills) });
  const prob = bitProblem(f.bit);
  if (prob) return err(prob.key, prob.size ? { size: sizeLabel(f.bit?.kind, prob.size) } : {});
  if (!f.edges?.length) return err('edgeprofile.err.pick');
  const P = B.mesh.positions, I = B.mesh.indices;
  const pt = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  const quarter = Math.max(8, Math.ceil(seg / 4));
  if (outward && !OUTWARD_KINDS.includes(f.bit.kind)) return err('edgeprofile.err.outward_kind');
  const ow = outward ? outwardShape(f.bit, quarter) : null;   // the added region: x -W..0, y 0..H
  const line = ow ? { pieces: ow.pieces, W: ow.W, H: ow.H } : cuttingLine(f.bit), region = ow ? { side: ow.H, top: ow.W } : cutRegion(f.bit, f.depth, quarter);
  const { W, H } = line, side = region.side, top = region.top, dy = ow ? 0 : side - H;
  if (!(top > 1e-6 && side > 1e-6)) return err('edgeprofile.err.nothing');
  const faceNamed = (n) => B.faces.find((x) => x.name === n);
  const areaNamed = (n) => B.faces.reduce((s, x) => s + (x.name === n ? x.area || 0 : 0), 0);

  /** The triangles of a face that lie along the edge: the direction into the face and how far the face reaches that way. */
  const faceAt = (name, a, d, L, n) => {
    const tol = 1e-5 * Math.max(1, L), pieces = new Set();
    let u = null;
    for (let ti = 0; ti < I.length / 3; ti++) {
      const fi = B.triFace[ti];
      if (fi < 0 || B.faces[fi].name !== name) continue;
      const vs = [0, 1, 2].map((q) => pt(I[ti * 3 + q]));
      const w = vs.map((v) => V.sub(v, a));
      const on = w.map((x) => { const al = V.dot(x, d); return al >= -tol && al <= L + tol && V.len(V.sub(x, V.mul(d, al))) <= tol; });
      if (on.filter(Boolean).length !== 2) continue;
      pieces.add(fi);
      if (!u) { u = V.norm(V.cross(d, n)); if (V.dot(w[on.indexOf(false)], u) < 0) u = V.mul(u, -1); }
    }
    return u && { u, pieces };
  };
  const reach = (pieces, dir, a) => {
    let w = 0;
    for (let ti = 0; ti < I.length / 3; ti++) {
      if (!pieces.has(B.triFace[ti])) continue;
      for (let q = 0; q < 3; q++) w = Math.max(w, V.dot(V.sub(pt(I[ti * 3 + q]), a), dir));
    }
    return w;
  };

  const items = [], done = new Set();
  for (let k = 0; k < f.edges.length; k++) {
    const ref = f.edges[k], n = k + 1;
    const ei = findEdge(B.edges, ref);
    if (ei < 0) return err('edgeprofile.err.gone', { n });
    if (done.has(ei)) continue;
    done.add(ei);
    const e = B.edges[ei], f0 = faceNamed(e.faces[0]), f1 = faceNamed(e.faces[1]);
    if (e.type !== 'line' || f0?.type !== 'plane' || f1?.type !== 'plane') return err('edgeprofile.err.curved', { n });
    const ar0 = areaNamed(f0.name), ar1 = areaNamed(f1.name);
    let first = Math.abs(ar0 - ar1) > 1e-6 * Math.max(ar0, ar1) ? ar0 > ar1 : Math.abs(f0.n[1]) >= Math.abs(f1.n[1]);
    if (f.flip) first = !first;
    const [fA, fB] = first ? [f0, f1] : [f1, f0];
    const a = e.a, d = V.norm(V.sub(e.b, e.a)), L = V.len(V.sub(e.b, e.a));
    const inA = faceAt(fA.name, a, d, L, fA.n), inB = faceAt(fB.name, a, d, L, fB.n);
    if (!inA || !inB) return err('edgeprofile.err.curved', { n });
    if (V.dot(inA.u, fB.n) > -1e-6) return err(outward ? 'edgeprofile.err.outward_inside' : 'edgeprofile.err.inside', { n });
    const X = inA.u, Y = V.mul(V.norm(fA.n), -1);
    const haveA = reach(inA.pieces, X, a), haveB = reach(inB.pieces, Y, a);
    if (!outward && top > haveA * (1 + 1e-9) + 1e-6) return err('edgeprofile.err.too_wide', { n, need: mm(top), have: mm(haveA) });
    if (side > haveB * (1 + 1e-9) + 1e-6) return err('edgeprofile.err.too_deep', { n, need: mm(side), have: mm(haveB) });
    // a side face leaning outward runs away from the guide line: the outline reaches out far enough to take its nib
    const cos = V.dot(inB.u, X), sin = V.dot(inB.u, Y);
    if (outward && Math.abs(cos) > 1e-6) return err('edgeprofile.err.outward_square', { n });
    const lean = !outward && cos < -1e-9 && sin > 1e-6 ? (-cos / sin) * side : 0;
    items.push({ k, a, b: e.b, d, L, A: fA.name, side: fB.name, X, Y, lean });
  }

  const same = (p, q) => V.len(V.sub(p, q)) <= 1e-5 * Math.max(1, V.len(p));
  const solids = [], surfs = [];
  for (const it of items) {
    const eps = Math.max(0.01, 0.002 * Math.max(W, H)), x0 = -eps - it.lean, y0 = Math.min(0, dy) - eps;
    const lap = Math.min(0.05, 0.25 * Math.min(W, H));   // an outward step reaches this far INTO the body: one solid, the outside faces stay as drawn
    // the corners this edge shares with other picked edges: run past them, then trim to the plane halfway
    const ext = [0, 0], trims = [];
    [[it.a, it.d], [it.b, V.mul(it.d, -1)]].forEach(([p, dir], end) => {
      for (const o of items) {
        if (o === it || (o.A !== it.A && o.side !== it.side)) continue;
        const od = same(o.a, p) ? o.d : same(o.b, p) ? V.mul(o.d, -1) : null;
        if (!od) continue;
        const c = V.dot(dir, od);
        if (Math.abs(c) > 1 - 1e-7) continue;
        const th = Math.acos(Math.max(-1, Math.min(1, c)));
        ext[end] = Math.max(ext[end], (outward ? W + lap : W + side - x0) / Math.tan(th / 2) + 1);
        const nrm = V.norm(V.sub(dir, od));
        // a hair past the miter plane: two sweeps meeting exactly on it leave a paper-thin fin of the old corner where rounding parts
        // them. At an outside corner the other sweep already cuts all of that overlap.
        trims.push([nrm, V.dot(p, nrm) - MITER_LAP]);
      }
    });
    let loop = outward ? [...ow.poly.slice(1), [0, H], [lap, H], [lap, 0]].filter((q, i, a) => !(i && Math.hypot(q[0] - a[i - 1][0], q[1] - a[i - 1][1]) < 1e-9)) : [[x0, y0], [W, y0], ...linePoints(line.pieces, quarter, dy), [x0, side]];
    let ar = 0; for (let i = 0; i < loop.length; i++) { const q = loop[i], r = loop[(i + 1) % loop.length]; ar += q[0] * r[1] - r[0] * q[1]; }
    if (ar < 0) loop = loop.reverse();
    const Z = V.cross(it.X, it.Y), ahead = V.dot(Z, it.d) > 0;
    const O = ahead ? V.sub(it.a, V.mul(it.d, ext[0])) : V.add(it.b, V.mul(it.d, ext[1]));
    let m = T(T(new M.CrossSection([loop], 'Positive')).extrude(it.L + ext[0] + ext[1]));
    m = T(m.transform(V.basisMatrix(it.X, it.Y, Z, O)));
    for (const [nrm, off] of trims) m = T(m.trimByPlane(nrm, off));
    if (m.status() !== 'NoError' || m.isEmpty()) return err('edgeprofile.err.not_solid', { n: it.k + 1 });
    solids.push(m);
    // the faces the cut leaves, named (cylinders for the round pieces, planes for the straight ones)
    const at = (x, y) => V.add(it.a, V.add(V.mul(it.X, x), V.mul(it.Y, y)));
    const pieces = dy > 1e-9 ? [{ type: 'line', a: [W, -dy], b: [W, 0] }, ...line.pieces] : line.pieces;
    if (outward) surfs.push(MF.plane(it.A, V.mul(V.norm(it.Y), -1), at(0, 0)));   // the base face grown by W keeps its name
    pieces.forEach((p, j) => {
      if (p.type === 'arc') surfs.push(MF.cylinder(`${f.id}.blend:${it.k}-${j}`, at(p.c[0], p.c[1] + dy), it.d, p.r));
      else {
        const u = V.sub(at(p.b[0], p.b[1] + dy), at(p.a[0], p.a[1] + dy));
        if (V.len(u) > 1e-9) surfs.push(MF.plane(`${f.id}.bevel:${it.k}-${j}`, V.cross(it.d, u), at(p.a[0], p.a[1] + dy)));
      }
    });
  }
  if (outward && solids.length > 1) { const u = T(M.Manifold.union(solids)); if (u.status() !== 'NoError' || u.isEmpty()) return err('edgeprofile.err.not_solid', { n: 1 }); return { m: u, surfs }; }
  return { m: solids.length === 1 ? solids[0] : T(M.Manifold.union(solids)), surfs };
}

export function installEdgeprofileMesh(FEATURES, { fail, bodyFaces }) {
  FEATURES.edgeprofile = (f, ctx) => {
    if (!ctx.body) fail(t('edgeprofile.err.no_body'));
    const B = bodyFaces(ctx);
    const r = (f.outward ? addTools : cutTools)(f, { M: ctx.M, T: ctx.T, B, seg: ctx.part.resolution || 64 });
    if (r.error) fail(r.error);
    return { tools: [{ m: r.m, op: f.outward ? 'add' : 'cut', surfs: r.surfs }] };
  };
}
