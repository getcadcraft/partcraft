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
 * cellOutlines is pure 2D (a manifold module and the outline in): the tests read it too. Round shapes are facets (Curves setting).
 */
import * as V from './vec.js';
import * as MF from './meshfaces.js';
import { profile } from './sketch.js';
import { cellgridProblem, pitchOf, cellReach, cellShape, MAX_CELLS } from './cellgrid.js';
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
 * opts = { T (tracks a manifold object for later deletion; default none), res (facets per turn), fail (key, values) → throws }.
 * Returns { cells: [{ k, i, j, c: [x, y], loops: [[x, y]...] (the cell's outline(s), counter-clockwise outer first), whole, walls, area }],
 *           insetArea, outlineArea, candidates, clipped }.
 * Throws through opts.fail: margin eats the outline, no cell fits, more than MAX_CELLS cells.
 */
export function cellOutlines(M, loops, f, opts = {}) {
  const T = opts.T || ((o) => o);
  const res = Math.max(8, Math.min(720, Math.round(opts.res || 64)));
  const fail = opts.fail || ((key, vals) => { throw new Error(t(key, vals || {})); });
  const outline = T(new M.CrossSection(loops, 'EvenOdd'));
  const outlineArea = outline.area();
  if (outline.isEmpty() || !(outlineArea > 1e-12)) fail('cellgrid.err.no_outline');
  const inset = f.margin > 0 ? T(outline.offset(-f.margin, 'Miter', 2, res)) : outline;
  const insetArea = inset.isEmpty() ? 0 : inset.area();
  if (!(insetArea > 1e-9 * outlineArea)) fail('cellgrid.err.margin_eats', { margin: +f.margin.toPrecision(6) });
  const polys = inset.toPolygons();
  const { pu, pv, off } = pitchOf(f);
  const rc = cellReach(f);
  const est = Math.round(insetArea / (pu * pv));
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
  for (let j = jlo; j <= jhi; j++) { const o = rowOff(j); nCand += Math.max(0, Math.floor((x1 + rc - o) / pu) - Math.ceil((x0 - rc - o) / pu) + 1); if (nCand > CAND_CAP) break; }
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
  const thr = Math.min(f.wall, f.size / 2);
  const toWorld = (c, p) => [c[0] + p[0] * ca - p[1] * sa, c[1] + p[0] * sa + p[1] * ca];
  const wallsAt = (c) => shape.walls.map((w) => (w.seg
    ? { seg: [toWorld(c, w.seg[0]), toWorld(c, w.seg[1])] }
    : { cyl: toWorld(c, w.cyl), r: w.r }));
  for (let j = jlo; j <= jhi; j++) {
    const o = rowOff(j);
    for (let i = Math.ceil((x0 - rc - o) / pu); i <= Math.floor((x1 + rc - o) / pu); i++) {
      const lx = i * pu + o, ly = j * pv;
      const c = [ax + lx * ca - ly * sa, ay + lx * sa + ly * ca];
      const pl = place(c[0], c[1]);
      if (!pl.inside && pl.dist >= rc + tolR) continue;
      const poly = shape.poly.map((p) => toWorld(c, p));
      if (pl.inside && pl.dist >= rc + tolR) { cells.push({ i, j, c, loops: [poly], whole: true, walls: wallsAt(c), area: shapeArea }); continue; }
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
    }
  }
  cells.sort((p, q) => p.j - q.j || p.i - q.i);
  cells.forEach((q, k) => { q.k = k; });
  if (!cells.length) fail('cellgrid.err.none_fit');
  if (cells.length > MAX_CELLS) fail('cellgrid.err.too_many', { n: cells.length.toLocaleString('en-US'), max: MAX_CELLS.toLocaleString('en-US') });
  return { cells, insetArea, outlineArea, candidates: nCand, clipped, inset: polys };
}

/** Just the centres, [x, y] in order of row then column (for the tests and the panel's count). */
export const cellCentres = (M, loops, f, opts) => cellOutlines(M, loops, f, opts).cells.map((q) => q.c);

export function installCellgridMesh(FEATURES, { fail, sketchOf, bodyFaces, findFace }) {
  /** The one flat face's loops (all of them: the outer outline and its holes) in its own 2D axes, and the frame; fails in words. */
  function faceLoops(f, ctx) {
    const B = bodyFaces(ctx);
    const ref = f.faces[0];
    const fi = ref ? findFace(B.faces, ref) : -1;
    if (fi < 0) fail(t('cellgrid.err.face_gone', { face: ref?.name || '' }));
    const fc = B.faces[fi];
    if (fc.type !== 'plane') fail(t('cellgrid.err.face_flat'));
    const P = B.mesh.positions, I = B.mesh.indices;
    // the face as one: same name, same plane (a face the kernel split into pieces); its outward normal is the triangles'
    const mine = new Set();
    B.faces.forEach((q, i) => { if (q.name === fc.name && q.type === 'plane' && q.n && V.dot(q.n, fc.n) > 0.9999 && Math.abs(V.dot(V.sub(q.o, fc.o), fc.n)) < 1e-4) mine.add(i); });
    const vert = (v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]];
    let nn = [0, 0, 0];
    const cnt = new Map(), dir = new Map();
    for (let ti = 0; ti < I.length / 3; ti++) {
      if (!mine.has(B.triFace[ti])) continue;
      const a = vert(I[ti * 3]), b = vert(I[ti * 3 + 1]), c = vert(I[ti * 3 + 2]);
      nn = V.add(nn, V.cross(V.sub(b, a), V.sub(c, a)));
      for (let k = 0; k < 3; k++) {
        const u = I[ti * 3 + k], v = I[ti * 3 + (k + 1) % 3], key = u < v ? u + ',' + v : v + ',' + u;
        cnt.set(key, (cnt.get(key) || 0) + 1); dir.set(key, [u, v]);
      }
    }
    if (V.len(nn) < 1e-12) fail(t('cellgrid.err.face_gone', { face: ref.name }));
    const n = V.norm(nn);
    const X = V.norm(Math.abs(n[0]) < 0.9 ? V.cross(n, [1, 0, 0]) : V.cross(n, [0, 1, 0])), Y = V.cross(n, X);
    const next = new Map();
    for (const [key, c] of cnt) if (c === 1) { const [u, v] = dir.get(key); next.set(u, v); }
    const loops = [], used = new Set();
    for (const st of next.keys()) {
      if (used.has(st)) continue;
      const loop = [];
      for (let v = st, g = 0; v !== undefined && !used.has(v) && g < next.size + 1; v = next.get(v), g++) {
        used.add(v);
        const w = V.sub(vert(v), fc.o);
        loop.push([V.dot(w, X), V.dot(w, Y)]);
      }
      if (loop.length >= 3) loops.push(loop);
    }
    const big = Math.max(...loops.map((l) => Math.abs(shoelace(l))), 0);
    const real = loops.filter((l) => Math.abs(shoelace(l)) > 1e-6 * big);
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
    return { loops: turned, frame: { x: V.add(V.mul(X, ct), V.mul(Y, st)), y: V.add(V.mul(X, -st), V.mul(Y, ct)), n, o: [...fc.o] } };
  }

  FEATURES.cellgrid = (f, ctx) => {
    const prob = cellgridProblem(f);
    if (prob) fail(t(prob[0], prob[1] || {}));
    if (!ctx.body) fail(t('cellgrid.err.no_body'));
    const hasFace = Array.isArray(f.faces) && f.faces.length === 1;
    if (!f.sketch && !hasFace) fail(t('cellgrid.err.no_source'));
    if (f.sketch && hasFace) fail(t('cellgrid.err.two_sources'));
    const t0 = Date.now();
    const M = ctx.M, T = ctx.T;
    const res = Math.max(8, Math.min(720, Math.round(ctx.part.resolution || 64)));
    let loops, frame;
    if (f.sketch) {
      const s = sketchOf(ctx, f.sketch);
      const pr = profile(s.sk, res);
      if (pr.error) fail(pr.error);
      if (!pr.loops.length) fail(t('cellgrid.err.no_outline'));
      if (loopsCross(pr.loops)) fail(t('cellgrid.err.crossing'));
      loops = pr.loops; frame = s.frame;
    } else ({ loops, frame } = faceLoops(f, ctx));
    const L = cellOutlines(M, loops, f, { T, res, fail: (key, vals) => fail(t(key, vals || {})) });
    const { cells } = L;

    // the height of the cut: through the part (measured from the plane) or the typed depth
    const bb = ctx.body.boundingBox();
    let lo = Infinity, hi = -Infinity;
    for (const x of [bb.min[0], bb.max[0]]) for (const y of [bb.min[1], bb.max[1]]) for (const z of [bb.min[2], bb.max[2]]) {
      const d = V.dot(V.sub([x, y, z], frame.o), frame.n);
      lo = Math.min(lo, d); hi = Math.max(hi, d);
    }
    const goIn = f.side === 'in' || f.side === 'both', goOut = f.side === 'out' || f.side === 'both';
    if (!((goIn && -lo > 1e-9) || (goOut && hi > 1e-9))) fail(t('cellgrid.err.off_part'));
    const through = f.end === 'through';
    const zIn = goIn ? (through ? Math.max(0, -lo) + 1 : f.depth) : 0;
    const zOut = goOut ? (through ? Math.max(0, hi) + 1 : f.depth) : 0;

    const all = [];
    for (const c of cells) for (const lp of c.loops) all.push(lp);
    const cross = T(new M.CrossSection(all, 'Positive'));
    if (cross.isEmpty()) fail(t('cellgrid.err.none_fit'));
    const prism = T(T(T(cross.extrude(zIn + zOut)).translate([0, 0, -zIn])).transform(V.frameMatrix(frame)));
    if (prism.status() !== 'NoError' || prism.isEmpty()) fail(t('cellgrid.err.not_solid'));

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
    const wallCount = cells.reduce((n, c) => n + c.walls.length, 0);
    const named = wallCount <= NAME_CAP;
    if (named) {
      for (const c of cells) c.walls.forEach((w, s) => {
        const nm = c.walls.length === 1 && w.cyl ? `${f.id}.cell:${c.k}` : `${f.id}.cell:${c.k}:${s}`;   // i18n-ignore: face names (identifiers)
        if (w.seg) { const a = at3(w.seg[0]), b = at3(w.seg[1]); if (V.len(V.sub(b, a)) > 1e-9) surfs.push(MF.span(MF.plane(nm, V.cross(V.sub(b, a), frame.n), a), a, b)); }
        else surfs.push(MF.cylinder(nm, at3(w.cyl), frame.n, w.r));
      });
    }
    if (!through) {
      if (zIn > 0) surfs.push(MF.plane(`${f.id}.cellfloor`, frame.n, V.add(frame.o, V.mul(frame.n, -zIn))));   // i18n-ignore: a face name (identifier)
      if (zOut > 0) surfs.push(MF.plane(`${f.id}.cellceil`, frame.n, V.add(frame.o, V.mul(frame.n, zOut))));   // i18n-ignore: a face name (identifier)
    }
    const openArea = cells.reduce((a, c) => a + c.area, 0);
    const info = {
      cells: cells.length, open: +(100 * openArea / L.insetArea).toPrecision(6), openArea, insetArea: L.insetArea, clipped: L.clipped,
      wall: f.margin > 0 ? Math.min(f.wall, f.margin) : f.wall, named, source: f.sketch ? 'sketch' : 'face', ms: Date.now() - t0,
    };
    return { info, tools: [{ m: prism, op: 'cut', surfs }] };
  };
}
