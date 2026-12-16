/* SPDX-License-Identifier: Apache-2.0 */
/**
 * measure-section.js (0.15 MW.736): the arcs and circles of the outline a Section view cuts, for Measure. DOM-free.
 *
 *   sectionArcs(build, section, matrix?) → [{ c, r, n, full, across(p) , pts, exact }]  all in part coordinates
 *       section = view3d's { n, c } (world, unit n); matrix places the part (column-major). pts = the arc as a polyline.
 *       The outline is cut from the facets (sketch-section.js cutMesh) and fitted (fitChains). On Exact Solids an arc that
 *       lies on a cylinder whose axis is square to the cut takes that cylinder's own centre and radius (exact: true);
 *       every other arc is a fit to the facets (exact: false).
 *   acrossOf(arc, p) → the point of the circle straight across its centre from p.
 */
import * as V from './vec.js';
import { cutMesh, fitChains } from './sketch-section.js';
import { exactEdges } from './measure.js';

const TAU = 2 * Math.PI;

/** Drop the points that lie on the straight line between their neighbours: a cut crosses each facet's diagonal too, and
 *  those points sit inside the true circle (on a chord), which would shrink the fitted radius. */
function corners(pts, closed, eps) {
  const off = (p, a, b) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
    return L > 0 ? Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / L : Math.hypot(p[0] - a[0], p[1] - a[1]);
  };
  let list = pts.filter((p, i) => !i || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > eps);
  if (closed && list.length > 1 && Math.hypot(list[0][0] - list[list.length - 1][0], list[0][1] - list[list.length - 1][1]) <= eps) list = list.slice(0, -1);
  const keep = [];
  for (let i = 0; i < list.length; i++) {
    const prev = keep.length ? keep[keep.length - 1] : (closed ? list[list.length - 1] : null);
    const next = i + 1 < list.length ? list[i + 1] : (closed ? (keep[0] || list[0]) : null);
    if (prev && next && off(list[i], prev, next) <= eps) continue;
    keep.push(list[i]);
  }
  return keep;
}

export function acrossOf(arc, p) {
  const d = V.sub(p, arc.c), inPlane = V.sub(d, V.mul(arc.n, V.dot(d, arc.n)));
  return V.sub(arc.c, V.mul(V.norm(inPlane), arc.r));
}

export function sectionArcs(build, section, matrix = null) {
  const mesh = build?.mesh;
  if (!mesh?.indices?.length || !section) return [];
  const M = matrix || [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  // the plane in part coordinates: n·(R p + t) = c  →  (Rᵀn)·p = c − n·t
  const w = section.n;
  const nl = V.norm([M[0] * w[0] + M[1] * w[1] + M[2] * w[2], M[4] * w[0] + M[5] * w[1] + M[6] * w[2], M[8] * w[0] + M[9] * w[1] + M[10] * w[2]]);
  const cl = section.c - (w[0] * M[12] + w[1] * M[13] + w[2] * M[14]);
  const frame = V.frameFor(nl, V.mul(nl, cl));
  let size = 1e-9;
  for (let i = 0; i < mesh.positions.length; i++) size = Math.max(size, Math.abs(mesh.positions[i]));
  const eps = 2e-6 * size;
  const chains = cutMesh(mesh, frame).map((ch) => ({ closed: ch.closed, pts: corners(ch.pts, ch.closed, eps) })).filter((ch) => ch.pts.length > 1);
  if (!chains.length) return [];
  const all = chains.flatMap((ch) => ch.pts);
  const to3 = (u, v) => V.toWorld(frame, u, v);
  const out = [];
  for (const g of fitChains(chains)) {
    if (g.kind !== 'arc' && g.kind !== 'circle') continue;
    const r2 = g.kind === 'circle' ? g.r : Math.hypot(g.s[0] - g.c[0], g.s[1] - g.c[1]);
    let a0 = 0, sweep = TAU;
    if (g.kind === 'arc') {
      a0 = Math.atan2(g.s[1] - g.c[1], g.s[0] - g.c[0]);
      sweep = ((Math.atan2(g.e[1] - g.c[1], g.e[0] - g.c[0]) - a0) % TAU + TAU) % TAU || TAU;
    }
    // an arc is told by four corners of the outline at least: any three points lie on some circle
    const tol = 2e-3 * Math.max(r2, 1e-9);
    const on = all.filter((p) => {
      if (Math.abs(Math.hypot(p[0] - g.c[0], p[1] - g.c[1]) - r2) > tol) return false;
      const a = ((Math.atan2(p[1] - g.c[1], p[0] - g.c[0]) - a0) % TAU + TAU) % TAU;
      return a <= sweep + 1e-3 || a >= TAU - 1e-3;
    }).length;
    if (on < 4) continue;
    let c = to3(g.c[0], g.c[1]), r = r2, exact = false;
    if (exactEdges(build)) {
      let best = null;
      for (const f of build.faces || []) {
        if (f.type !== 'cylinder' || !f.axis) continue;
        const d = V.norm(f.axis.d), along = V.dot(d, nl);
        if (Math.abs(along) < 1 - 1e-9) continue;
        const p = V.add(f.axis.o, V.mul(d, (cl - V.dot(nl, f.axis.o)) / along));
        const miss = V.len(V.sub(p, c)) + Math.abs(f.r - r);
        if (miss <= 0.02 * r && (!best || miss < best.miss)) best = { miss, p, r: f.r };
      }
      if (best) { c = best.p; r = best.r; exact = true; }
    }
    const steps = Math.max(8, Math.ceil(sweep / (TAU / 96)));
    const centre2 = g.c, pts = [];
    for (let i = 0; i <= steps; i++) { const a = a0 + sweep * i / steps; pts.push(to3(centre2[0] + r2 * Math.cos(a), centre2[1] + r2 * Math.sin(a))); }
    out.push({ c, r, n: nl, full: g.kind === 'circle', pts, exact });
  }
  return out;
}
