/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cellgrid-mesh.js — 0.13 MW.27: the Cell grid feature on the mesh kernel.
 *   1. the outline (a sketch's closed loops, or the one flat face of the part: its outer outline less its holes) is a 2D CrossSection,
 *      taken in by `margin` (manifold's 2D offset, mitre joins);
 *   2. the lattice (cellgrid.js pitchOf) is laid over it, centred on the middle of that area and shifted by `at`, turned by `angle`;
 *   3. a cell is kept when all of it is inside (whole), or cut off at the margin (clip: a piece thinner than the wall is dropped);
 *   4. every cell outline goes into ONE cross-section, extruded once and subtracted once. The walls are named `<id>.cell:<k>` (a flat
 *      wall of a polygon cell `<id>.cell:<k>:<s>`), k counting in order of row, then column; a pocket's bottom is `<id>.cellfloor`.
 * Cells far from the edge are decided by their distance to it (no boolean); only cells near the edge are intersected one by one.
 * 0.14 MW.144 (f.sheet, Perforate): the outline lies on a flat face of the sheet; the area is also kept inside that face taken in by the
 * margin (so the margin is measured from where a bend starts), a sketch outline into a bend is refused, and the cut is as deep as the
 * sheet is thick, no deeper. On any sheet metal part the walls stay named however many there are (the flat pattern writes a round hole
 * as a true circle from the wall it was cut with); `surfs.near` keeps that matching quick.
 * cellOutlines is pure 2D (a manifold module and the outline in): the tests read it too. Round shapes are facets (Curves setting).
 */
import * as V from './vec.js';
import * as MF from './meshfaces.js';
import { profile, insideLoops } from './sketch.js';
import { cellgridProblem, hasCounts, cellGap, tc, pitchOf, cellReach, cellShape, wallOf, MAX_CELLS, poissonPoints, voronoiPolys, pointedTop } from './cellgrid.js';
import { panelPoint, panelLocal } from './sheet-mesh.js';
import { t } from './i18n.js';

const NAME_CAP = 600;       // more wall surfaces than this and the cell walls are left unnamed (matching them is the slow part)
const CAND_CAP = 60000;     // lattice places looked at before the grid is refused as far too many cells

const shoelace = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
const del = (o) => { try { o?.delete?.(); } catch { /* already gone */ } };

/** True when two segments of the loops cross or touch other than at the shared end of neighbours (an outline that crosses itself). */
export function loopsCross(loops) {
  const segs = [];
  loops.forEach((l, li) => { for (let i = 0; i < l.length; i++) segs.push({ li, i, n: l.length, a: l[i], b: l[(i + 1) % l.length] }); });
  if (segs.length > 4000) return false;   // (a face's mesh outline: trusted)
  const eps = 1e-9;
  const orient = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  for (let x = 0; x < segs.length; x++) for (let y = x + 1; y < segs.length; y++) {
    const s = segs[x], u = segs[y];
    if (s.li === u.li && (u.i === s.i + 1 || (s.i === 0 && u.i === s.n - 1))) continue;   // neighbours share an end
    if (Math.max(s.a[0], s.b[0]) < Math.min(u.a[0], u.b[0]) - eps || Math.max(u.a[0], u.b[0]) < Math.min(s.a[0], s.b[0]) - eps) continue;
    if (Math.max(s.a[1], s.b[1]) < Math.min(u.a[1], u.b[1]) - eps || Math.max(u.a[1], u.b[1]) < Math.min(s.a[1], s.b[1]) - eps) continue;
    const scale = Math.max(1, Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]), Math.hypot(u.b[0] - u.a[0], u.b[1] - u.a[1]));
    const d1 = orient(s.a, s.b, u.a), d2 = orient(s.a, s.b, u.b), d3 = orient(u.a, u.b, s.a), d4 = orient(u.a, u.b, s.b);
    const tol = eps * scale * scale;
    if (((d1 > tol && d2 < -tol) || (d1 < -tol && d2 > tol)) && ((d3 > tol && d4 < -tol) || (d3 < -tol && d4 > tol))) return true;
  }
  return false;
}

/**
 * The cells of a grid on an outline. `loops` = the outline's closed loops in 2D (even-odd: islands and holes), f = the feature's numbers,
 * opts = { T (tracks a manifold object for later deletion; default none), res (facets per turn), fail (key, values) → throws,
 *          clip (more loops the area must also stay inside, taken in by the margin: the sheet's face under a sketch outline) }.
 * Returns { cells: [{ k, i, j, c: [x, y], loops: [[x, y]...] (the cell's outline(s), counter-clockwise outer first), whole, walls, area }],
 *           insetArea, outlineArea, candidates, clipped }.
 * Throws through opts.fail: margin eats the outline, no cell fits, more than MAX_CELLS cells.
 */
export function cellOutlines(M, loops, f, opts = {}) {
  const T = opts.T || ((o) => o);
  const res = Math.max(8, Math.min(720, Math.round(opts.res || 64)));
  const fail = opts.fail || ((key, vals) => { throw new Error(tc(key, vals)); });
  const outline = T(new M.CrossSection(loops, 'EvenOdd'));
  const outlineArea = outline.area();
  if (outline.isEmpty() || !(outlineArea > 1e-12)) fail('cellgrid.err.no_outline');
  let inset = f.margin > 0 ? T(outline.offset(-f.margin, 'Miter', 2, res)) : outline;
  if (opts.clip && !inset.isEmpty()) {
    const face = T(new M.CrossSection(opts.clip, 'EvenOdd'));
    inset = T(inset.intersect(f.margin > 0 ? T(face.offset(-f.margin, 'Miter', 2, res)) : face));
  }
  const insetArea = inset.isEmpty() ? 0 : inset.area();
  if (!(insetArea > 1e-9 * outlineArea)) fail('cellgrid.err.margin_eats', { margin: +f.margin.toPrecision(6) });
  const polys = inset.toPolygons();
  let { pu, pv, off } = pitchOf(f);
  const rc = cellReach(f);
  // 0.14 MW.293: a full turn round a wall (opts.wrapU = the circumference): a whole number of cells per row, the step grown (never shrunk) to fit
  const wrapN = opts.wrapU ? Math.floor(opts.wrapU / pu + 1e-9) : 0;
  if (opts.wrapU) {
    if (wrapN < 1) fail('cellgrid.err.wrap_small');
    if (f.layout === 'random' || f.layout === 'voronoi') fail('cellgrid.err.wrap_layout');
    if ((f.angle || 0) % 360 !== 0) fail('cellgrid.err.wrap_angle');
    const k = opts.wrapU / wrapN / pu; pu *= k; off *= k;
  }
  const typed = hasCounts(f);   // 0.16 MW.1107: a block of Holes per row x Rows, not the whole outline
  // 0.16 MW.1590: on a round wall, typed counts or a row spacing lay the block out by their own rule (below)
  const walled = !!opts.wall && (typed || f.rowPitch > 0);
  if (!opts.wall && f.rowPitch > 0) fail('cellgrid.err.row_pitch_flat');
  const est = opts.wrapU || typed || walled ? 0 : Math.round(insetArea / (pu * pv));
  if (est > 4 * MAX_CELLS) fail('cellgrid.err.too_many', { n: est.toLocaleString('en-US'), max: MAX_CELLS.toLocaleString('en-US') });

  // the middle of the area is the grid's centre; the lattice is turned by angle about it
  const bb = inset.bounds();
  const ang = (f.angle || 0) * Math.PI / 180, ca = Math.cos(ang), sa = Math.sin(ang);
  const ax = (bb.min[0] + bb.max[0]) / 2 + f.at[0], ay = (bb.min[1] + bb.max[1]) / 2 + f.at[1];
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  const ex = [], ey = [], fx = [], fy = [];   // edges as arrays (ex, ey) -> (fx, fy)
  for (const p of polys) for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length];
    ex.push(a[0]); ey.push(a[1]); fx.push(b[0]); fy.push(b[1]);
    const dx = a[0] - ax, dy = a[1] - ay, lx = dx * ca + dy * sa, ly = -dx * sa + dy * ca;
    x0 = Math.min(x0, lx); x1 = Math.max(x1, lx); y0 = Math.min(y0, ly); y1 = Math.max(y1, ly);
  }
  const jlo = Math.ceil((y0 - rc) / pv), jhi = Math.floor((y1 + rc) / pv);
  const rowOff = (j) => ((((j % 2) + 2) % 2) ? off : 0);
  let nCand = 0;
  if (walled) nCand = 0;
  else if (opts.wrapU) nCand = wrapN * Math.max(0, jhi - jlo + 1);
  else if (!typed) for (let j = jlo; j <= jhi; j++) { const o = rowOff(j); nCand += Math.max(0, Math.floor((x1 + rc - o) / pu) - Math.ceil((x0 - rc - o) / pu) + 1); if (nCand > CAND_CAP) break; }
  if (nCand > CAND_CAP) fail('cellgrid.err.too_many', { n: Math.max(est, nCand).toLocaleString('en-US'), max: MAX_CELLS.toLocaleString('en-US') });

  // classification by distance to the edge: sure inside, sure outside, or near (decided by a 2D intersection)
  const nE = ex.length;
  const place = (cx, cy) => {
    let d2 = Infinity, par = false;
    for (let e = 0; e < nE; e++) {
      const px = ex[e], py = ey[e], qx = fx[e], qy = fy[e], vx = qx - px, vy = qy - py;
      const wx = cx - px, wy = cy - py, L2 = vx * vx + vy * vy;
      let s = L2 > 0 ? (wx * vx + wy * vy) / L2 : 0; s = s < 0 ? 0 : s > 1 ? 1 : s;
      const dx = wx - s * vx, dy = wy - s * vy, q = dx * dx + dy * dy;
      if (q < d2) d2 = q;
      if ((py > cy) !== (qy > cy) && cx < px + (cy - py) / (qy - py) * vx) par = !par;
    }
    return { inside: par, dist: Math.sqrt(d2) };
  };
  const shape = cellShape(f, res);
  const shapeArea = Math.abs(shoelace(shape.poly));
  const tolR = 1e-9 * Math.max(1, rc);
  const cells = [];
  let clipped = 0;
  const thr = Math.min(wallOf(f), f.size / 2);
  const toWorld = (c, p) => [c[0] + p[0] * ca - p[1] * sa, c[1] + p[0] * sa + p[1] * ca];
  const wallsAt = (c) => shape.walls.map((w) => (w.seg
    ? { seg: [toWorld(c, w.seg[0]), toWorld(c, w.seg[1])] }
    : { cyl: toWorld(c, w.cyl), r: w.r }));
  const tryCell = (i, j, c) => {
    const pl = place(c[0], c[1]);
    if (!pl.inside && pl.dist >= rc + tolR) return;
    const poly = shape.poly.map((p) => toWorld(c, p));
    if (pl.inside && pl.dist >= rc + tolR) { cells.push({ i, j, c, loops: [poly], whole: true, walls: wallsAt(c), area: shapeArea }); return; }
    // near the edge: intersect this one cell with the area
    const cs = new M.CrossSection([poly], 'Positive');
    const inter = cs.intersect(inset);
    const a = inter.isEmpty() ? 0 : inter.area();
    if (a >= shapeArea * (1 - 1e-9)) cells.push({ i, j, c, loops: [poly], whole: true, walls: wallsAt(c), area: shapeArea });
    else if (a > 1e-9 * shapeArea && f.edge === 'clip') {
      for (const piece of inter.decompose()) {
        const er = piece.offset(-thr / 2, 'Miter', 2, res);
        const thin = er.isEmpty();
        del(er);
        if (!thin) {
          const pp = piece.toPolygons();
          const walls = [];
          for (const lp of pp) for (let q = 0; q < lp.length; q++) walls.push({ seg: [lp[q], lp[(q + 1) % lp.length]] });
          cells.push({ i, j, c, loops: pp, whole: false, walls, area: piece.area() });
          clipped++;
        }
        del(piece);
      }
    }
    del(inter); del(cs);
  };
  const upDir = (f.point ?? 90) + (f.angle || 0);
  let layoutInfo = null;
  if (walled) {
    // 0.16 MW.1590: perRow holes round the wall (the step closes the turn) or across the band (spread evenly), rowCount rows rowPitch apart
    // centred in the height; every row holds the full count, staggered rows 2, 4 ... half a step on. A count left out is as many as fit.
    const wall = wallOf(f), tol = 1e-9 * Math.max(1, rc), stag = off > 0, wrap = !!opts.wrapU;
    const xs = shape.poly.map((p) => p[0]), ys = shape.poly.map((p) => p[1]);
    const xmin = Math.min(...xs), xmax = Math.max(...xs), ymin = Math.min(...ys), ymax = Math.max(...ys), wc = xmax - xmin, hc = ymax - ymin;
    const Wi = bb.max[0] - bb.min[0], Hi = bb.max[1] - bb.min[1];
    const P0 = f.perRow > 0 ? f.perRow : 0, R0 = f.rowCount > 0 ? f.rowCount : 0, typedPv = f.rowPitch > 0;
    const rowStep = typedPv ? f.rowPitch : pv;
    const fitsGap = (dx, dy) => cellGap(f, dx, dy, res) >= wall - tol;
    const stepFor = (n) => (wrap ? opts.wrapU / n : Wi / (n + (stag ? 0.5 : 0)));
    const rowOk = (u) => fitsGap(u, 0);
    const mostInRow = () => { for (let n = Math.min(MAX_CELLS, Math.floor((wrap ? opts.wrapU : Wi) / wc + 1e-9)); n >= 1; n--) if (rowOk(stepFor(n))) return n; return 0; };
    let P = P0, step = pu;
    if (P0) {
      step = stepFor(P0);
      if (!rowOk(step)) fail(wrap ? 'cellgrid.err.wall_around' : 'cellgrid.err.wall_across', { perRow: P0, wall: +wall.toPrecision(6), max: mostInRow() });
    } else if (wrap) P = wrapN;
    else P = Math.max(0, Math.floor((Wi - wc - (stag ? step / 2 : 0)) / step + 1e-9) + 1);
    const shift = stag ? step / 2 : 0;
    const rowsFit = Hi + tol >= hc ? Math.floor((Hi - hc) / rowStep + 1e-9) + 1 : 0;
    const R = R0 || rowsFit;
    if (!(P >= 1 && R >= 1)) fail('cellgrid.err.none_fit');
    if (R > rowsFit) fail('cellgrid.err.wall_rows', { rows: R, max: rowsFit });
    if (P * R > MAX_CELLS) fail('cellgrid.err.too_many', { n: (P * R).toLocaleString('en-US'), max: MAX_CELLS.toLocaleString('en-US') });
    // neighbours between rows: beside, above and below (and two rows on, when staggered)
    const between = [];
    if (R > 1) { if (stag) { between.push([shift, rowStep], [shift - step, rowStep]); if (R > 2) between.push([0, 2 * rowStep]); } else between.push([0, rowStep]); }
    const rowsOk = (v) => between.every(([dx, dy]) => fitsGap(dx, dy * v / rowStep));
    if (!rowsOk(rowStep)) {
      let lo = rowStep, hi = 2 * (hc + wall);
      for (let k = 0; k < 50; k++) { const m = (lo + hi) / 2; if (rowsOk(m)) hi = m; else lo = m; }
      fail('cellgrid.err.wall_row_close', { pitch: +rowStep.toPrecision(6), wall: +wall.toPrecision(6), min: +(Math.ceil(hi * 1000) / 1000).toFixed(3) });
    }
    const inBand = (p) => p[0] >= bb.min[0] - 1e-6 && p[0] <= bb.max[0] + 1e-6 && p[1] >= bb.min[1] - 1e-6 && p[1] <= bb.max[1] + 1e-6;
    for (let j = 0; j < R; j++) for (let i = 0; i < P; i++) {
      const sh = j % 2 ? shift : 0;
      // local (x, y) about the grid's centre (ax, ay); round a full turn ax is the angle origin plus the shift
      const x = wrap ? i * step + sh : P0 ? -Wi / 2 + step * (i + 0.5) + sh - (xmin + xmax) / 2
        : (i - (P - 1) / 2) * step - shift / 2 + sh - (xmin + xmax) / 2;
      const y = (j - (R - 1) / 2) * rowStep - (ymin + ymax) / 2;
      const c = [ax + x * ca - y * sa, ay + x * sa + y * ca];
      const poly = shape.poly.map((p) => toWorld(c, p));
      if (!poly.every((p) => wrap ? p[1] >= bb.min[1] - 1e-6 && p[1] <= bb.max[1] + 1e-6 : inBand(p))) fail('cellgrid.err.wall_block');
      cells.push({ i, j, c, loops: [poly], whole: true, walls: wallsAt(c), area: shapeArea });
    }
    const gaps = [...(P > 1 || wrap ? [[step, 0]] : []), ...between].map(([dx, dy]) => cellGap(f, dx, dy, res));
    layoutInfo = { around: P, rows: R, gap: gaps.length ? Math.min(...gaps) : wall };
  } else if (f.layout === 'voronoi') {
    // seeds as for random, the Voronoi cell of each clipped to the area (grown by half a wall), then taken in by half a wall: the walls are even
    const D = f.size + wallOf(f), w2 = wallOf(f) / 2, bx = inset.bounds();
    const seeds = poissonPoints({ seed: f.seed ?? 1, box: [bx.min[0], bx.max[0], bx.min[1], bx.max[1]], D, max: MAX_CELLS, accept: (q) => place(q[0], q[1]).inside });
    if (seeds.length > MAX_CELLS) fail('cellgrid.err.too_many', { n: seeds.length.toLocaleString('en-US') + '+', max: MAX_CELLS.toLocaleString('en-US') });
    const outer = T(inset.offset(w2, 'Miter', 2, res));
    voronoiPolys(seeds, D).forEach((vp, n) => {
      if (vp.length < 3) return;
      const cs = T(new M.CrossSection([vp], 'Positive'));
      const piece0 = T(cs.intersect(outer));
      for (const pc of piece0.isEmpty() ? [] : piece0.decompose().map((x) => T(x))) {
        const small = T(pc.offset(-w2, 'Miter', 2, res));
        const thin = small.isEmpty() || T(small.offset(-w2, 'Miter', 2, res)).isEmpty();   // the cell is thinner than the wall: dropped
        if (!thin) {
          let cur = small;
          if (f.round > 0) { const e = T(small.offset(-f.round, 'Miter', 2, res)); cur = e.isEmpty() ? null : T(e.offset(f.round, 'Round', 2, res)); }
          for (const pp of cur ? cur.toPolygons().map((l) => [l]) : []) {
            let lp = pp[0];
            if (f.pointed) lp = pointedTop(lp, upDir, f.overhang ?? 45);
            if (lp.length < 3 || Math.abs(shoelace(lp)) < 1e-9 * D * D) continue;
            const walls = lp.map((p, q) => ({ seg: [p, lp[(q + 1) % lp.length]] }));
            const c = lp.reduce((a2, p) => [a2[0] + p[0] / lp.length, a2[1] + p[1] / lp.length], [0, 0]);
            cells.push({ i: c[0], j: c[1], c, loops: [lp], whole: true, walls, area: Math.abs(shoelace(lp)) });
          }
        }
      }
    });
  } else if (f.layout === 'random') {
    const D = 2 * rc + wallOf(f), bx = inset.bounds();
    const fits = f.edge === 'clip' ? (pl) => pl.inside || pl.dist < rc : (pl) => pl.inside && pl.dist >= rc + tolR;
    const pts = poissonPoints({ seed: f.seed ?? 1, box: [bx.min[0], bx.max[0], bx.min[1], bx.max[1]], D, max: MAX_CELLS, accept: (q) => fits(place(q[0], q[1])) });
    if (pts.length > MAX_CELLS) fail('cellgrid.err.too_many', { n: pts.length.toLocaleString('en-US') + '+', max: MAX_CELLS.toLocaleString('en-US') });
    pts.forEach((c) => tryCell(c[0], c[1], c));
    if (f.pointed) for (const q of cells) if (q.whole) {
      q.loops = q.loops.map((lp) => pointedTop(lp, upDir, f.overhang ?? 45));
      q.walls = q.loops[0].map((p, k2) => ({ seg: [p, q.loops[0][(k2 + 1) % q.loops[0].length]] }));
      q.area = Math.abs(shoelace(q.loops[0]));
    }
  } else if (typed) {
    // 0.16 MW.1107: perRow x rowCount cells at the lattice steps, the block centred on the middle of the area (turned, shifted by `at`);
    // staggered rows 2, 4 ... hold one fewer, half a step in. A count left at 0 is as many as fit at that centring. All cells are whole.
    const stag = off > 0, cap = (a, b) => Math.max(1, Math.floor((b - a) / Math.min(pu, pv)) + 3);
    const spots = (P, R) => {
      const out = [];
      for (let j = 0; j < R; j++) {
        const n = stag && j % 2 ? P - 1 : P;
        for (let i = 0; i < n; i++) out.push([i, j, (i - (n - 1) / 2) * pu, (j - (R - 1) / 2) * pv]);
      }
      return out;
    };
    const world = (s) => [ax + s[2] * ca - s[3] * sa, ay + s[2] * sa + s[3] * ca];
    const whole = (c) => {
      const pl = place(c[0], c[1]);
      if (!pl.inside) return false;
      if (pl.dist >= rc + tolR) return true;
      const poly = shape.poly.map((p) => toWorld(c, p)), cs = new M.CrossSection([poly], 'Positive'), inter = cs.intersect(inset);
      const a = inter.isEmpty() ? 0 : inter.area();
      del(inter); del(cs);
      return a >= shapeArea * (1 - 1e-9);
    };
    const ok = (P, R) => P * R <= MAX_CELLS && spots(P, R).every((s) => whole(world(s)));
    const wantP = f.perRow > 0 ? f.perRow : 0, wantR = f.rowCount > 0 ? f.rowCount : 0;
    if (wantP * wantR > MAX_CELLS) fail('cellgrid.err.too_many', { n: (wantP * wantR).toLocaleString('en-US'), max: MAX_CELLS.toLocaleString('en-US') });
    const biggest = (fixed, byRow) => {   // how many fit when the other count is `fixed` (0: one row or one column): scan up, stop at the first that does not fit
      let best = 0;
      for (let n = 1; n <= cap(byRow ? x0 : y0, byRow ? x1 : y1) && n * Math.max(1, fixed) <= MAX_CELLS; n++) { if (ok(byRow ? n : fixed || 1, byRow ? fixed || 1 : n)) best = n; else break; }
      return best;
    };
    let P = wantP, R = wantR;
    if (!P) P = biggest(R, true);
    if (!R) R = biggest(P, false);
    if (!(P >= 1 && R >= 1) || !ok(P, R)) {
      const inRow = biggest(1, true), rows = biggest(1, false);
      fail('cellgrid.err.count_fit', { perRow: wantP || P, rows: wantR || R, inRow, nRows: rows });
    }
    for (const s of spots(P, R)) { const c = world(s); tryCell(s[0], s[1], c); }
  } else {
    for (let j = jlo; j <= jhi; j++) {
      const o = rowOff(j);
      const i0 = wrapN ? 0 : Math.ceil((x0 - rc - o) / pu), i1 = wrapN ? wrapN - 1 : Math.floor((x1 + rc - o) / pu);
      for (let i = i0; i <= i1; i++) {
        const lx = i * pu + o, ly = j * pv;
        tryCell(i, j, [ax + lx * ca - ly * sa, ay + lx * sa + ly * ca]);
      }
    }
  }
  cells.sort((p, q) => p.j - q.j || p.i - q.i);
  cells.forEach((q, k) => { q.k = k; });
  if (!cells.length) fail('cellgrid.err.none_fit');
  if (cells.length > MAX_CELLS) fail('cellgrid.err.too_many', { n: cells.length.toLocaleString('en-US'), max: MAX_CELLS.toLocaleString('en-US') });
  if (opts.wrapU && !walled && cells.length) {   // the same facts for a plain grid all the way round
    const rows = new Set(cells.map((q) => q.j)).size;
    const g = [cellGap(f, pu, 0, res)];
    if (rows > 1) g.push(cellGap(f, off, pv, res), cellGap(f, off - pu, pv, res));
    layoutInfo = { around: wrapN, rows, gap: Math.min(...g) };
  }
  return { cells, insetArea, outlineArea, candidates: nCand, clipped, inset: polys, ...(layoutInfo ? { layout: layoutInfo } : {}) };
}

/** Just the centres, [x, y] in order of row then column (for the tests and the panel's count). */
export const cellCentres = (M, loops, f, opts) => cellOutlines(M, loops, f, opts).cells.map((q) => q.c);

/**
 * The closed outline loops of the triangles of the faces in `mine` (indexes into B.faces, all in one plane through `o`), in 2D axes
 * X, Y of that plane. axes (optional) = { X, Y } to use. → { real: [loops] (outer and holes; [] when nothing), n (outward), X, Y,
 * sample (the middle of the biggest triangle: a point that is surely on the face) }
 */
export function outlineOf(B, mine, o, axes = null) {
  const P = B.mesh.positions, I = B.mesh.indices;
  const vert = (v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]];
  let nn = [0, 0, 0], big3 = 0, sample = null;
  const cnt = new Map(), dir = new Map();
  for (let ti = 0; ti < I.length / 3; ti++) {
    if (!mine.has(B.triFace[ti])) continue;
    const a = vert(I[ti * 3]), b = vert(I[ti * 3 + 1]), c = vert(I[ti * 3 + 2]);
    const cr = V.cross(V.sub(b, a), V.sub(c, a));
    nn = V.add(nn, cr);
    if (V.len(cr) > big3) { big3 = V.len(cr); sample = V.mul(V.add(V.add(a, b), c), 1 / 3); }
    for (let k = 0; k < 3; k++) {
      const u = I[ti * 3 + k], v = I[ti * 3 + (k + 1) % 3], key = u < v ? u + ',' + v : v + ',' + u;
      cnt.set(key, (cnt.get(key) || 0) + 1); dir.set(key, [u, v]);
    }
  }
  if (V.len(nn) < 1e-12) return { real: [], n: null, X: null, Y: null, sample: null };
  const n = V.norm(nn);
  const X = axes ? axes.X : V.norm(Math.abs(n[0]) < 0.9 ? V.cross(n, [1, 0, 0]) : V.cross(n, [0, 1, 0])), Y = axes ? axes.Y : V.cross(n, X);
  const next = new Map();
  for (const [key, c] of cnt) if (c === 1) { const [u, v] = dir.get(key); next.set(u, v); }
  const loops = [], used = new Set();
  for (const st of next.keys()) {
    if (used.has(st)) continue;
    const loop = [];
    for (let v = st, g = 0; v !== undefined && !used.has(v) && g < next.size + 1; v = next.get(v), g++) {
      used.add(v);
      const w = V.sub(vert(v), o);
      loop.push([V.dot(w, X), V.dot(w, Y)]);
    }
    if (loop.length >= 3) loops.push(loop);
  }
  const big = Math.max(...loops.map((l) => Math.abs(shoelace(l))), 0);
  return { real: loops.filter((l) => Math.abs(shoelace(l)) > 1e-6 * big), n, X, Y, sample };
}

/** The sheets as the features before f left them (one state per base flange). */
function sheetsBefore(ctx, f) {
  const out = new Map();
  for (const g of ctx.part.features) {
    if (g.id === f.id) break;
    const st = ctx.sheetmetal?.get(g.id);
    if (st && ctx.results.get(g.id)?.status === 'ok') out.set(st.baseId, st);
  }
  return [...out.values()];
}

/** The flat pieces of a sheet lying in the plane of `frame`: { panels, into (unit, from that face into the sheet) }, or null. */
function panelsAt(st, frame) {
  const tol = 1e-4 * Math.max(1, st.t);
  const panels = [];
  let into = null;
  for (const p of st.pieces) {
    if (p.k !== 'panel' || Math.abs(Math.abs(V.dot(p.nB, frame.n)) - 1) > 1e-5) continue;
    const h = panelLocal(p, frame.o)[2];
    const dir = Math.abs(h) <= tol ? p.nB : Math.abs(h - st.t) <= tol ? V.mul(p.nB, -1) : null;
    if (!dir || (into && V.dot(into, dir) < 0)) continue;
    into = dir; panels.push(p);
  }
  return panels.length ? { panels, into } : null;
}
const onPanel = (panels, q) => panels.some((p) => { const l = panelLocal(p, q); return insideLoops(p.region, [l[0], l[1]]); });

/** The two lines a straight bend starts at, as { a, b (3D ends), into (unit: from the flat face into the bend) }. */
function bendLines(b) {
  const { o, e, u, v } = b.sec;
  const radial = V.sub(V.mul(u, Math.sin(b.theta)), V.mul(v, Math.cos(b.theta)));
  const tan = V.add(V.mul(u, Math.cos(b.theta)), V.mul(v, Math.sin(b.theta)));
  const end = V.add(V.add(o, V.mul(v, b.r3)), V.mul(radial, b.r3));
  return [[o, u], [end, V.mul(tan, -1)]].map(([q, into]) => ({ a: V.add(q, V.mul(e, b.s0)), b: V.add(q, V.mul(e, b.s1)), into }));
}

/** Which of a large grid's wall surfaces can hold a point (their indexes, in the order they were pushed: a cell's walls in turn), so
 *  that naming thousands of walls does not try every surface on every triangle. Surfaces pushed after the walls are always offered. */
function nearLookup(cells, frame, reach) {
  const size = Math.max(2 * reach, 1e-6), pad = 1e-3 * size;
  const buckets = new Map();
  let idx = 0;
  for (const c of cells) for (const w of c.walls) {
    let x0, x1, y0, y1;
    if (w.seg) {
      const [a, b] = w.seg;
      if (!(Math.hypot(b[0] - a[0], b[1] - a[1]) > 1e-9)) continue;   // (no surface was made for it)
      x0 = Math.min(a[0], b[0]); x1 = Math.max(a[0], b[0]); y0 = Math.min(a[1], b[1]); y1 = Math.max(a[1], b[1]);
    } else { x0 = w.cyl[0] - w.r; x1 = w.cyl[0] + w.r; y0 = w.cyl[1] - w.r; y1 = w.cyl[1] + w.r; }
    for (let i = Math.floor((x0 - pad) / size); i <= Math.floor((x1 + pad) / size); i++) for (let j = Math.floor((y0 - pad) / size); j <= Math.floor((y1 + pad) / size); j++) {
      const key = i + ',' + j, l = buckets.get(key);
      if (l) l.push(idx); else buckets.set(key, [idx]);
    }
    idx++;
  }
  const walls = idx;
  return (q, total) => {
    const d = V.sub(q, frame.o), u = V.dot(d, frame.x), v = V.dot(d, frame.y);
    const out = [...(buckets.get(Math.floor(u / size) + ',' + Math.floor(v / size)) || [])];
    for (let k = walls; k < total; k++) out.push(k);
    return out;
  };
}

export function installCellgridMesh(FEATURES, { fail, sketchOf, bodyFaces, findFace }) {
  /**
   * 0.14 MW.144: a Perforate's outline on its sheet. loops/frame as the cut will use them, `sample` a point on the picked face (else the
   * outline is a sketch's). → { zIn, zOut (the cut's reach either side of the plane: the sheet's thickness), clip? (the face under a
   * sketch outline) }; fails in words when the outline is not on a face of the sheet or reaches into a bend.
   */
  function onSheet(f, ctx, loops, frame, sample) {
    const states = sheetsBefore(ctx, f);
    if (!states.length) fail(t('cellgrid.err.no_sheet'));
    let found = null;
    for (const st of states) {
      const at = panelsAt(st, frame);
      if (!at) continue;
      if (sample) { if (onPanel(at.panels, sample)) { found = { st, ...at }; break; } continue; }
      found ||= { st, ...at };
    }
    if (!found) fail(t('cellgrid.err.sheet_face'));
    const { st, panels, into } = found;
    const e = 0.004 * st.t;   // a hair past both faces; less than the gap of a closed hem, so nothing behind the sheet is cut
    const deep = V.dot(into, frame.n) < 0;
    const out = { zIn: deep ? st.t + e : e, zOut: deep ? e : st.t + e };
    if (sample) return out;   // a picked face ends where its bends start: the margin is measured from there
    const B = bodyFaces(ctx), M = ctx.M, T = ctx.T;
    const mine = new Set();
    B.faces.forEach((q, i) => { if (q.type === 'plane' && q.n && -V.dot(q.n, into) > 0.9999 && Math.abs(V.dot(V.sub(q.o, frame.o), frame.n)) < 1e-4 * Math.max(1, st.t)) mine.add(i); });
    const face = outlineOf(B, mine, frame.o, { X: frame.x, Y: frame.y }).real;
    if (!face.length) fail(t('cellgrid.err.sheet_face'));
    const outline = T(new M.CrossSection(loops, 'EvenOdd')), metal = T(new M.CrossSection(face, 'EvenOdd'));
    const to2 = (q) => { const d = V.sub(q, frame.o); return [V.dot(d, frame.x), V.dot(d, frame.y)]; };
    const tol = 1e-3 * Math.max(1, st.t);
    const across = [];   // ORS4.30: the bends the outline runs over, laid flat (the sheet is read unrolled past the bend line)
    for (const b of st.pieces) {
      if (b.k !== 'bend' || b.virtual || !b.sec || b.sec.arc) continue;
      for (const ln of bendLines(b)) {
        const h = Math.abs(V.dot(V.sub(ln.a, frame.o), frame.n));
        if (Math.abs(V.dot(ln.into, frame.n)) > 1e-5 || (h > tol && Math.abs(h - st.t) > tol)) continue;
        const mid = V.mul(V.add(ln.a, ln.b), 0.5);
        if (!onPanel(panels, V.sub(mid, V.mul(ln.into, tol)))) continue;   // another plane's bend that happens to be level
        const W = b.r3 + st.t, far = V.mul(ln.into, W);
        let quad = [ln.a, ln.b, V.add(ln.b, far), V.add(ln.a, far)].map(to2);
        if (shoelace(quad) < 0) quad = quad.reverse();
        const over = T(T(outline.intersect(T(new M.CrossSection([quad], 'Positive')))).subtract(metal));
        if (!over.isEmpty() && over.area() > 1e-5 * V.len(V.sub(ln.b, ln.a))) across.push(unrolled(st, b, ln, to2, frame));
      }
    }
    if (!across.length) return { ...out, clip: face };
    // the metal laid flat: the face, each bend the outline runs over (as long as its bend allowance), and the flat part beyond it
    let flat = metal;
    for (const a of across) {
      flat = T(flat.add(T(new M.CrossSection([a.strip], 'Positive'))));
      for (const lp of a.beyond) flat = T(flat.add(T(new M.CrossSection(lp, 'EvenOdd'))));
    }
    // a second bend past that flat part is not crossed
    for (const a of across) {
      for (const q of a.stops) {
        const over = T(T(outline.intersect(T(new M.CrossSection([q], 'Positive')))).subtract(T(new M.CrossSection(face, 'EvenOdd'))));
        if (!over.isEmpty() && over.area() > 1e-3) fail(t('cellgrid.err.in_bend'));
      }
    }
    return { ...out, clip: flat.toPolygons(), across, th: st.t, eps: e };
  }

  /**
   * ORS4.30: one bend beside the face a sketch outline is drawn on, unrolled into that face's plane. ln = the bend's line on the face's
   * side ({ a, b, into }), to2 = a 3D point in the outline's own axes. → { strip (the bend, as wide as its allowance), beyond (the loops
   * of the flat part past it), stops (strips of the bends past that part), line2, into2, along2, s0, s1, bend, from: 'start' | 'end' }
   */
  function unrolled(st, b, ln, to2, frame) {
    const { o, e, u, v } = b.sec;
    const fromStart = V.dot(ln.into, u) > 0.99999;
    const tan = V.add(V.mul(u, Math.cos(b.theta)), V.mul(v, Math.sin(b.theta)));
    const radial = V.sub(V.mul(u, Math.sin(b.theta)), V.mul(v, Math.cos(b.theta)));
    const C = V.add(o, V.mul(v, b.r3));
    const end = V.add(C, V.mul(radial, b.r3));
    const flatAt = (along, dist) => to2(V.add(V.add(ln.a, V.mul(e, along - b.s0)), V.mul(ln.into, dist)));
    const ccw = (q) => (shoelace(q) < 0 ? [...q].reverse() : q);
    const strip = ccw([flatAt(b.s0, 0), flatAt(b.s1, 0), flatAt(b.s1, b.ba), flatAt(b.s0, b.ba)]);
    // the flat part past the bend: the leg for a bend reached from its start, the panel the bend grew from for one reached from its end
    const past = st.pieces.filter((p) => p.k === 'panel' && (fromStart ? p.parent === b.id : p.id === b.parent));
    const dist = (q) => b.ba + (fromStart ? V.dot(V.sub(q, end), tan) : -V.dot(V.sub(q, o), u));
    const beyond = past.map((p) => (p.region || []).map((l) => l.map(([x, y]) => { const q = panelPoint(p, x, y); return flatAt(V.dot(V.sub(q, o), e), dist(q)); })));
    const stops = [];
    for (const p of past) for (const c of st.pieces) {
      if (c.k !== 'bend' || c === b || c.virtual || !c.sec || c.sec.arc || (c.parent !== p.id && p.parent !== c.id)) continue;
      for (const l2 of bendLines(c)) {
        if (Math.abs(V.dot(l2.into, p.nB)) > 1e-5 || !onPanel([p], V.sub(V.mul(V.add(l2.a, l2.b), 0.5), V.mul(l2.into, 1e-3 * st.t)))) continue;
        const reach = c.r3 + st.t;
        stops.push(ccw([l2.a, l2.b, V.add(l2.b, V.mul(l2.into, reach)), V.add(l2.a, V.mul(l2.into, reach))].map((q) => flatAt(V.dot(V.sub(q, o), e), dist(q)))));
      }
    }
    return { strip, beyond, stops, ln, fromStart, b, o, e, u, v, C, end, tan, radial };
  }

  /**
   * ORS4.30: the cells that run over a bend, as solids wrapped round it. The prism is cut into strips at the bend's own segment lines
   * (so its faces lie on the bend's facets) and each strip is mapped from the flat onto the sheet: the face part unmoved, the bend at
   * the angle (distance past the line ÷ allowance) × the bend's angle, the part beyond on its own plane. → a Manifold
   */
  function wrapCells(ctx, a, loops, frame, th, eps) {
    const M = ctx.M, T = ctx.T, { b, ln, fromStart } = a;
    const X = frame.x, Y = frame.y;
    const to2 = (q) => { const d = V.sub(q, frame.o); return [V.dot(d, X), V.dot(d, Y)]; };
    const i2 = [V.dot(ln.into, X), V.dot(ln.into, Y)], a2 = to2(ln.a);
    const past = (x, y) => (x - a2[0]) * i2[0] + (y - a2[1]) * i2[1];   // distance past the bend line, in the flat
    const n = Math.max(1, b.nseg || 8), step = b.ba / n;
    /** A place s along the developed strip from the bend's start, at the radius rho → the point, on the bend's own facets. */
    const rim = (k, rho) => { const f = (b.theta * k) / n; return V.add(a.C, V.mul(V.sub(V.mul(a.u, Math.sin(f)), V.mul(a.v, Math.cos(f))), rho)); };
    const at = (s, rho) => {
      if (s <= 0) return V.add(V.add(a.C, V.mul(a.v, -rho)), V.mul(a.u, s));
      if (s >= b.ba) return V.add(rim(n, rho), V.mul(a.tan, s - b.ba));
      const k = Math.min(n - 1, Math.floor(s / step)), f = s / step - k;
      return V.add(V.mul(rim(k, rho), 1 - f), V.mul(rim(k + 1, rho), f));
    };
    const place = (x, y, h) => {
      const p = V.add(V.add(frame.o, V.mul(X, x)), V.mul(Y, y));
      const along = V.dot(V.sub(p, a.o), a.e), d = past(x, y), s = fromStart ? d : b.ba - d;
      return V.add(at(s, b.r3 - eps + h * (th + 2 * eps)), V.mul(a.e, along));
    };
    // which way up keeps the solid right side out: the handedness of the map on the flat part
    const x0 = a2[0] - i2[0], y0 = a2[1] - i2[1], p0 = place(x0, y0, 0);
    const flip = V.dot(V.cross(V.sub(place(x0 + 1, y0, 0), p0), V.sub(place(x0, y0 + 1, 0), p0)), V.sub(place(x0, y0, 1), p0)) < 0;
    const cross = T(new M.CrossSection(loops, 'Positive'));
    const bb = cross.bounds(), far = 2 * [bb.min[0], bb.max[0]].reduce((m, x) => Math.max(m, ...[bb.min[1], bb.max[1]].map((y) => Math.hypot(x - a2[0], y - a2[1]))), 0) + 4 * b.ba + 10;
    const side = [-i2[1], i2[0]];
    const band = (d0, d1) => {
      const q = [[d0, -1], [d0, 1], [d1, 1], [d1, -1]].map(([d, k]) => [a2[0] + i2[0] * d + side[0] * k * far, a2[1] + i2[1] * d + side[1] * k * far]);
      return T(new M.CrossSection([shoelace(q) < 0 ? q.reverse() : q], 'Positive'));
    };
    const cuts = [-far];
    for (let k = 0; k <= n; k++) cuts.push(k * step);
    cuts.push(b.ba + far);
    const lap = 2e-5 * Math.max(1, th);
    const solids = [];
    for (let k = 0; k + 1 < cuts.length; k++) {
      const part = T(cross.intersect(band(cuts[k] - lap, cuts[k + 1] + lap)));
      if (part.isEmpty()) continue;
      // straight pieces of a strip stay straight; only the corners move (every strip is one flat face of the sheet)
      solids.push(T(T(part.extrude(1)).warp((q) => {
        let d = past(q[0], q[1]);
        const near = Math.round(d / step) * step;
        let x = q[0], y = q[1];
        if (Math.abs(d - near) <= 2 * lap && near >= -lap && near <= b.ba + lap) { x += i2[0] * (near - d); y += i2[1] * (near - d); }
        const w = place(x, y, flip ? 1 - q[2] : q[2]);
        q[0] = w[0]; q[1] = w[1]; q[2] = w[2];
      })));
    }
    if (!solids.length) return null;
    const out = solids.length === 1 ? solids[0] : T(M.Manifold.union(solids));
    if (out.status() !== 'NoError' || out.isEmpty() || !(out.volume() > 0)) fail(t('cellgrid.err.not_solid'));
    return out;
  }

  /** The one flat face's loops (all of them: the outer outline and its holes) in its own 2D axes, and the frame; fails in words. */
  function faceLoops(f, ctx) {
    const B = bodyFaces(ctx);
    const ref = f.faces[0];
    const fi = ref ? findFace(B.faces, ref) : -1;
    if (fi < 0) fail(t('cellgrid.err.face_gone', { face: ref?.name || '' }));
    const fc = B.faces[fi];
    if (fc.type !== 'plane') fail(t('cellgrid.err.face_flat'));
    // the face as one: same name, same plane (a face the kernel split into pieces); its outward normal is the triangles'
    const mine = new Set();
    B.faces.forEach((q, i) => { if (q.name === fc.name && q.type === 'plane' && q.n && V.dot(q.n, fc.n) > 0.9999 && Math.abs(V.dot(V.sub(q.o, fc.o), fc.n)) < 1e-4) mine.add(i); });
    const { real, n, X, Y, sample } = outlineOf(B, mine, fc.o);
    if (!real.length) fail(t('cellgrid.err.face_gone', { face: ref.name }));
    // the rows run along the longest straight edge of the outer outline (not along whatever axis the face was given)
    const outer = real.reduce((m, l) => (Math.abs(shoelace(l)) > Math.abs(shoelace(m)) ? l : m), real[0]);
    let best = 0, th = 0;
    for (let i = 0; i < outer.length; i++) {
      const p = outer[i], q = outer[(i + 1) % outer.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (len > best * (1 + 1e-9)) { best = len; th = Math.atan2(q[1] - p[1], q[0] - p[0]); }
    }
    const ct = Math.cos(th), st = Math.sin(th);
    const turned = real.map((l) => l.map(([u, v]) => [u * ct + v * st, -u * st + v * ct]));
    return { loops: turned, frame: { x: V.add(V.mul(X, ct), V.mul(Y, st)), y: V.add(V.mul(X, -st), V.mul(Y, ct)), n, o: [...fc.o] }, sample };
  }

  /**
   * 0.14 MW.293: the picked round wall (a cylinder face, outer or inner) unrolled to a rectangle: u = arc length round the wall at its
   * radius (from the angle origin), v = height along the axis. The grid is laid on that rectangle (a full turn wraps with a whole number of
   * cells), then every cell outline is put back on the wall and cut along the local radial direction, through the wall (to the far wall
   * of the part) or to the pocket depth. Walls of cells are left unnamed.
   */
  function cutWall(f, ctx, B, fi) {
    if (f.perRow > 0 || f.rowCount > 0 || f.rowPitch > 0) f.onWall = true;   // 0.16 MW.1590: the file version reads it (part.js)
    else delete f.onWall;
    const fc = B.faces[fi], M = ctx.M, T = ctx.T;
    const d = V.norm(fc.axis.d), o = fc.axis.o, r = fc.r;
    if (!(r > 1e-9)) fail(t('cellgrid.err.face_curved'));
    const coax = (q) => q.type === 'cylinder' && Math.abs(Math.abs(V.dot(V.norm(q.axis.d), d)) - 1) < 1e-6 && V.len(V.cross(V.sub(q.axis.o, o), d)) < 1e-5 * Math.max(1, r);
    const mine = new Set();
    B.faces.forEach((q, i) => { if (coax(q) && q.name === fc.name && Math.abs(q.r - r) < 1e-6 * Math.max(1, r)) mine.add(i); });
    const X = V.norm(Math.abs(d[0]) < 0.9 ? V.cross(d, [1, 0, 0]) : V.cross(d, [0, 1, 0])), Y = V.cross(d, X);
    const P = B.mesh.positions, I = B.mesh.indices;
    const ths = [];
    let z0 = Infinity, z1 = -Infinity, outward = 0;
    for (let ti = 0; ti < I.length / 3; ti++) {
      if (!mine.has(B.triFace[ti])) continue;
      const vs = [0, 1, 2].map((k) => [P[I[ti * 3 + k] * 3], P[I[ti * 3 + k] * 3 + 1], P[I[ti * 3 + k] * 3 + 2]]);
      const cr = V.cross(V.sub(vs[1], vs[0]), V.sub(vs[2], vs[0]));
      const mid = V.mul(V.add(V.add(vs[0], vs[1]), vs[2]), 1 / 3), w = V.sub(mid, o), rad = V.sub(w, V.mul(d, V.dot(w, d)));
      outward += V.dot(cr, rad) / Math.max(V.len(rad), 1e-12);
      for (const v of vs) {
        const q = V.sub(v, o), h = V.dot(q, d), rr = V.sub(q, V.mul(d, h));
        z0 = Math.min(z0, h); z1 = Math.max(z1, h);
        ths.push(Math.atan2(V.dot(rr, Y), V.dot(rr, X)));
      }
    }
    if (!ths.length) fail(t('cellgrid.err.face_gone', { face: f.faces[0].name }));
    const outer = outward > 0;
    // the turn the face covers: all of it, or from the start of its arc (the biggest gap in the angles marks the open side)
    ths.sort((a, b) => a - b);
    const uniq = ths.filter((a, i) => i === 0 || a - ths[i - 1] > 1e-7);
    const gaps = uniq.map((a, i) => { const nx = i + 1 < uniq.length ? uniq[i + 1] : uniq[0] + 2 * Math.PI; return [nx - a, i]; });
    const big = gaps.reduce((m, g) => (g[0] > m[0] ? g : m), gaps[0]);
    const sorted = gaps.map((g) => g[0]).sort((a, b) => a - b), med = sorted[Math.floor(sorted.length / 2)];
    const full = big[0] < Math.max(2.5 * med, 0.2) || uniq.length < 3 && false;
    const th0 = full ? 0 : uniq[(big[1] + 1) % uniq.length];
    const spanDeg = full ? 360 : (2 * Math.PI - big[0]) * 180 / Math.PI;
    const a0 = Math.max(0, f.fromAngle ?? 0), a1 = Math.min(spanDeg, f.toAngle ?? 360);
    if (!(a1 - a0 > 1e-6)) fail(t('cellgrid.err.band_empty'));
    const h0 = z0 + Math.max(0, f.fromH ?? 0), h1 = (f.toH ?? 0) > 0 ? Math.min(z1, z0 + f.toH) : z1;
    if (!(h1 - h0 > 1e-6)) fail(t('cellgrid.err.band_empty'));
    const wrap = full && a0 <= 1e-9 && a1 >= 360 - 1e-9;
    const C = 2 * Math.PI * r;
    const u0 = wrap ? -4 * C : a0 * Math.PI / 180 * r, u1 = wrap ? 4 * C : a1 * Math.PI / 180 * r;
    const res = Math.max(8, Math.min(720, Math.round(ctx.part.resolution || 64)));
    const t0 = Date.now();
    const L = cellOutlines(M, [[[u0, h0], [u1, h0], [u1, h1], [u0, h1]]], f, { T, res, wrapU: wrap ? C : 0, wall: true, fail: (key, vals) => fail(tc(key, vals)) });
    const { cells } = L;
    // the radial reach of the cut
    const goIn = f.side === 'in' || f.side === 'both';
    if (!goIn) fail(t('cellgrid.err.off_part'));
    let maxU = 0;
    for (const c of cells) for (const lp of c.loops) { let lo = Infinity, hi = -Infinity; for (const q of lp) { lo = Math.min(lo, q[0]); hi = Math.max(hi, q[0]); } maxU = Math.max(maxU, hi - lo); }
    const half = Math.min(maxU / r, 2 * Math.PI) / 2 + Math.PI / res;
    if (half > 1.3) fail(t('cellgrid.err.wall_cell_wide'));
    const secant = 1 / Math.cos(half);
    let rho0, rho1;
    const radii = B.faces.filter((q) => coax(q) && q !== fc).map((q) => q.r);
    if (outer) {
      const rin = Math.max(0, ...radii.filter((x) => x < r - 1e-6));
      rho1 = r * secant + 1e-3 * r + 0.01;
      rho0 = f.end === 'through' ? (rin > 0 ? rin - 0.25 * (r - rin) : 0.1 * r) : r - f.depth;
    } else {
      const bigR = radii.filter((x) => x > r + 1e-6);
      let rout = bigR.length ? Math.min(...bigR) : 0;
      if (!rout) { for (let i = 0; i < P.length; i += 3) { const q = V.sub([P[i], P[i + 1], P[i + 2]], o), h = V.dot(q, d); rout = Math.max(rout, V.len(V.sub(q, V.mul(d, h)))); } }
      rho0 = Math.max(0.05 * r, r - 0.01 - 1e-3 * r);
      rho1 = f.end === 'through' ? rout * secant + 0.25 * (rout - r) + 0.01 : r + f.depth;
    }
    if (!(rho0 >= 0 && rho1 > rho0 + 1e-6) || (f.end === 'depth' && outer && f.depth >= r)) fail(t('cellgrid.err.off_part'));
    // the cell outlines, edges cut short enough that the facets follow the wall
    const maxDu = r * 2 * Math.PI / res;
    const fine = (lp) => {
      const out = [];
      for (let i = 0; i < lp.length; i++) {
        const a = lp[i], b = lp[(i + 1) % lp.length], n = Math.max(1, Math.ceil(Math.abs(b[0] - a[0]) / maxDu));
        for (let k = 0; k < n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
      }
      return out;
    };
    const all = [];
    for (const c of cells) for (const lp of c.loops) all.push(fine(lp));
    const cross = T(new M.CrossSection(all, 'Positive'));
    if (cross.isEmpty()) fail(t('cellgrid.err.none_fit'));
    const warped = T(T(cross.extrude(1)).warp((v) => {
      const th = th0 + v[0] / r, rho = rho0 + v[2] * (rho1 - rho0), z = v[1];
      const cs = Math.cos(th), sn = Math.sin(th);
      v[0] = o[0] + z * d[0] + rho * (cs * X[0] + sn * Y[0]);
      v[1] = o[1] + z * d[1] + rho * (cs * X[1] + sn * Y[1]);
      v[2] = o[2] + z * d[2] + rho * (cs * X[2] + sn * Y[2]);
    }));
    if (warped.status() !== 'NoError' || warped.isEmpty()) fail(t('cellgrid.err.not_solid'));
    // one cut; the part must stay one piece
    if (f.end === 'through') {
      const bp = ctx.body.decompose(), before = bp.length;
      bp.forEach((q) => del(q));
      const cut = T(ctx.body.subtract(warped));
      const parts = cut.isEmpty() ? [] : cut.decompose();
      const after = parts.length;
      parts.forEach((q) => del(q));
      if (after > before) fail(t('cellgrid.err.splits', { n: after }));
    }
    const openArea = cells.reduce((a, c) => a + c.area, 0);
    // round a full turn the rectangle above is several turns long: the open share is of one turn's area
    const bandArea = wrap ? C * (L.insetArea / (u1 - u0 - 2 * f.margin)) : L.insetArea;
    const between = L.layout ? L.layout.gap : wallOf(f);
    const info = {
      cells: cells.length, sheet: false, open: +(100 * openArea / bandArea).toPrecision(6), openArea, insetArea: bandArea, clipped: L.clipped,
      wall: f.margin > 0 ? Math.min(between, f.margin) : between, named: false, source: 'wall', wrapped: wrap, ms: Date.now() - t0,
      ...(L.layout ? { around: L.layout.around, rows: L.layout.rows, gap: L.layout.gap } : {}),
    };
    return { info, tools: [{ m: warped, op: 'cut', surfs: [] }] };
  }

  FEATURES.cellgrid = (f, ctx) => {
    const prob = cellgridProblem(f);
    if (prob) fail(tc(prob[0], prob[1]));
    if (!ctx.body) fail(t('cellgrid.err.no_body'));
    const hasFace = Array.isArray(f.faces) && f.faces.length === 1;
    if (!f.sketch && !hasFace) fail(t('cellgrid.err.no_source'));
    if (f.sketch && hasFace) fail(t('cellgrid.err.two_sources'));
    if (hasFace && !f.sheet) {   // 0.14 MW.293: a round wall of a tube
      const B0 = bodyFaces(ctx), ref = f.faces[0], fi0 = findFace(B0.faces, ref);
      if (fi0 >= 0 && B0.faces[fi0].type === 'cylinder') return cutWall(f, ctx, B0, fi0);
      if (fi0 >= 0 && B0.faces[fi0].type === 'cone') fail(t('cellgrid.err.face_cone'));
      if (fi0 >= 0 && B0.faces[fi0].type !== 'plane') fail(t('cellgrid.err.face_curved'));
    }
    delete f.onWall;   // not on a round wall
    const t0 = Date.now();
    const M = ctx.M, T = ctx.T;
    const res = Math.max(8, Math.min(720, Math.round(ctx.part.resolution || 64)));
    let loops, frame, sample = null;
    if (f.sketch) {
      const s = sketchOf(ctx, f.sketch);
      const pr = profile(s.sk, res);
      if (pr.error) fail(pr.error);
      if (!pr.loops.length) fail(t('cellgrid.err.no_outline'));
      if (loopsCross(pr.loops)) fail(t('cellgrid.err.crossing'));
      loops = pr.loops; frame = s.frame;
    } else ({ loops, frame, sample } = faceLoops(f, ctx));
    const sheet = f.sheet ? onSheet(f, ctx, loops, frame, sample) : null;   // 0.14 MW.144
    const L = cellOutlines(M, loops, f, { T, res, clip: sheet?.clip, fail: (key, vals) => fail(tc(key, vals)) });
    const { cells } = L;

    // the height of the cut: through the part (measured from the plane) or the typed depth
    const bb = ctx.body.boundingBox();
    let lo = Infinity, hi = -Infinity;
    for (const x of [bb.min[0], bb.max[0]]) for (const y of [bb.min[1], bb.max[1]]) for (const z of [bb.min[2], bb.max[2]]) {
      const d = V.dot(V.sub([x, y, z], frame.o), frame.n);
      lo = Math.min(lo, d); hi = Math.max(hi, d);
    }
    const goIn = f.side === 'in' || f.side === 'both', goOut = f.side === 'out' || f.side === 'both';
    if (!sheet && !((goIn && -lo > 1e-9) || (goOut && hi > 1e-9))) fail(t('cellgrid.err.off_part'));
    const through = f.end === 'through';
    const zIn = sheet ? sheet.zIn : goIn ? (through ? Math.max(0, -lo) + 1 : f.depth) : 0;
    const zOut = sheet ? sheet.zOut : goOut ? (through ? Math.max(0, hi) + 1 : f.depth) : 0;

    // ORS4.30: which cells run over a bend (one bend each), and past which of its flat parts they lie
    const over = new Map(), flatCells = [];
    for (const c of cells) {
      let hit = null;
      for (const a of sheet?.across || []) {
        const d = c.loops.flat().map(([x, y]) => { const p = V.add(V.add(frame.o, V.mul(frame.x, x)), V.mul(frame.y, y)); return [V.dot(V.sub(p, a.ln.a), a.ln.into), V.dot(V.sub(p, a.o), a.e)]; });
        if (!d.some(([past, along]) => past > 1e-6 && along > a.b.s0 - 1e-6 && along < a.b.s1 + 1e-6)) continue;
        if (hit) fail(t('cellgrid.err.in_bend'));
        hit = a;
      }
      if (hit) (over.get(hit) || over.set(hit, []).get(hit)).push(c); else flatCells.push(c);
    }
    const all = [];
    for (const c of flatCells) for (const lp of c.loops) all.push(lp);
    let prism = null;
    if (all.length) {
      const cross = T(new M.CrossSection(all, 'Positive'));
      if (cross.isEmpty()) fail(t('cellgrid.err.none_fit'));
      prism = T(T(T(cross.extrude(zIn + zOut)).translate([0, 0, -zIn])).transform(V.frameMatrix(frame)));
    }
    for (const [a, list] of over) {
      const wrapped = wrapCells(ctx, a, list.flatMap((c) => c.loops), frame, sheet.th, sheet.eps);
      if (wrapped) prism = prism ? T(prism.add(wrapped)) : wrapped;
    }
    if (!prism || prism.status() !== 'NoError' || prism.isEmpty()) fail(t('cellgrid.err.not_solid'));

    // one cut; the part must stay one piece (a through grid can set a middle free)
    if (through) {
      const bp = ctx.body.decompose(), before = bp.length;
      bp.forEach((p) => del(p));
      const cut = T(ctx.body.subtract(prism));
      const parts = cut.isEmpty() ? [] : cut.decompose();
      const after = parts.length;
      parts.forEach((p) => del(p));
      if (after > before) fail(t('cellgrid.err.splits', { n: after }));
    }

    // names: the cell walls (while there are few enough to match), and the bottom of a pocket
    const at3 = (p, z = 0) => V.toWorld(frame, p[0], p[1]);
    const surfs = [];
    const wallCount = flatCells.reduce((n, c) => n + c.walls.length, 0);
    // on a sheet the walls are always named: the flat pattern reads a round hole's circle from its wall (0.14 MW.144)
    const named = wallCount <= NAME_CAP || !!ctx.sheetmetal?.size;
    if (named) {
      for (const c of flatCells) c.walls.forEach((w, s) => {
        const nm = c.walls.length === 1 && w.cyl ? `${f.id}.cell:${c.k}` : `${f.id}.cell:${c.k}:${s}`;   // i18n-ignore: face names (identifiers)
        if (w.seg) { const a = at3(w.seg[0]), b = at3(w.seg[1]); if (V.len(V.sub(b, a)) > 1e-9) surfs.push(MF.span(MF.plane(nm, V.cross(V.sub(b, a), frame.n), a), a, b)); }
        else surfs.push(MF.cylinder(nm, at3(w.cyl), frame.n, w.r));
      });
    }
    if (named && wallCount > NAME_CAP) surfs.near = nearLookup(flatCells, frame, cellReach(f));
    if (!through) {
      if (zIn > 0) surfs.push(MF.plane(`${f.id}.cellfloor`, frame.n, V.add(frame.o, V.mul(frame.n, -zIn))));   // i18n-ignore: a face name (identifier)
      if (zOut > 0) surfs.push(MF.plane(`${f.id}.cellceil`, frame.n, V.add(frame.o, V.mul(frame.n, zOut))));   // i18n-ignore: a face name (identifier)
    }
    const openArea = cells.reduce((a, c) => a + c.area, 0);
    const info = {
      cells: cells.length, sheet: !!sheet, open: +(100 * openArea / L.insetArea).toPrecision(6), openArea, insetArea: L.insetArea, clipped: L.clipped,
      wall: f.margin > 0 ? Math.min(wallOf(f), f.margin) : wallOf(f), named, source: f.sketch ? 'sketch' : 'face', ms: Date.now() - t0,
      ...(over.size ? { across: cells.length - flatCells.length, bends: over.size } : {}),
    };
    return { info, tools: [{ m: prism, op: 'cut', surfs }] };
  };
}
