/* SPDX-License-Identifier: Apache-2.0 */
/**
 * lipgroove-mesh.js — 0.14 MW.148: the Lip and groove feature on the mesh kernel.
 *   1. the rim is one flat face that is a ring: its outer loop and its one opening (boxlid-mesh.js faceRing);
 *   2. the band is the difference of two 2D offsets (manifold's, mitre joins) of one of those loops:
 *        inner   from the opening outward by the width
 *        outer   from the outside inward by the width
 *        middle  centred half the narrowest wall width out from the opening (the middle of an even wall)
 *      A groove's band is the gap wider on each side. On the inner or outer side its open edge lies the gap past the wall face, so
 *      the cut is a step there and no thin skin is left;
 *   3. the solid is the band lofted between levels. Taper moves each corner along its mitre, so the sides lean into the band;
 *      a lip's chamfer is a last 45 degree level. A groove's open edge does not lean;
 *   4. a lip is added to the part, a groove is cut from it, each in one step. Faces: `<id>.top` / `<id>.floor`, flat walls
 *      `<id>.wall:<loop>:<k>`, chamfers `<id>.chamfer:<loop>:<k>`.
 * Round corners are facets (Curves setting).
 */
import * as V from './vec.js';
import * as MF from './meshfaces.js';
import { faceRing } from './boxlid-mesh.js';
import { loopsCross } from './cellgrid-mesh.js';
import { lipgrooveProblem, wallBeside, cutSizes, MIN_WALL_LEFT } from './lipgroove.js';
import { t } from './i18n.js';

const SINK = 0.001;    // a lip starts this far under the rim (and a groove's cut this far above it), so they join cleanly
const TOL = 0.005;     // facets and float32 positions: a wall this close to the typed number counts as that number
const RAYS = 256;

const shoelace = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
const R = (v) => +Number(v).toFixed(2);   // facets of a round corner make a wall a few thousandths thinner than typed

/** Shortest distance between two closed loops (vertices of each against the edges of the other). */
export function loopGap(a, b) {
  let best = Infinity;
  for (const [pts, loop] of [[a, b], [b, a]]) {
    for (const p of pts) for (let i = 0; i < loop.length; i++) {
      const q = loop[i], s = loop[(i + 1) % loop.length], vx = s[0] - q[0], vy = s[1] - q[1], L2 = vx * vx + vy * vy;
      let u = L2 > 0 ? ((p[0] - q[0]) * vx + (p[1] - q[1]) * vy) / L2 : 0;
      u = u < 0 ? 0 : u > 1 ? 1 : u;
      const d = Math.hypot(p[0] - q[0] - u * vx, p[1] - q[1] - u * vy);
      if (d < best) best = d;
    }
  }
  return best;
}

/** A loop without points on top of each other. */
function tidy(loop) {
  const out = [];
  for (const p of loop) if (!out.length || Math.hypot(p[0] - out[out.length - 1][0], p[1] - out[out.length - 1][1]) > 2e-4) out.push(p);
  while (out.length > 3 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) <= 2e-4) out.pop();
  return out;
}

/** The loop's corners moved d into the band (the band is on the left of every edge). null when an edge would turn round. */
function lean(loop, d) {
  if (!(d > 0)) return loop;
  const n = loop.length;
  const normals = loop.map((p, i) => { const q = loop[(i + 1) % n], len = Math.hypot(q[0] - p[0], q[1] - p[1]); return [-(q[1] - p[1]) / len, (q[0] - p[0]) / len]; });
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = normals[(i + n - 1) % n], b = normals[i], k = 1 + a[0] * b[0] + a[1] * b[1];
    if (k < 0.1) return null;
    out.push([loop[i][0] + d * (a[0] + b[0]) / k, loop[i][1] + d * (a[1] + b[1]) / k]);
  }
  for (let i = 0; i < n; i++) {
    const p = loop[i], q = loop[(i + 1) % n], r = out[i], s = out[(i + 1) % n];
    if (!((q[0] - p[0]) * (s[0] - r[0]) + (q[1] - p[1]) * (s[1] - r[1]) > 0)) return null;
  }
  return out;
}

/** A facet of a round corner: as long as a neighbour, with small turns at both its ends. */
function isFacet(loop, i, res) {
  const n = loop.length, at = (k) => loop[(k + n) % n];
  const dir = (k) => [at(k + 1)[0] - at(k)[0], at(k + 1)[1] - at(k)[1]];
  const turn = (a, b) => Math.abs(Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]));
  const e = dir(i), p = dir(i - 1), q = dir(i + 1), len = Math.hypot(...e), most = 1.6 * 2 * Math.PI / res;
  const small = (x) => x > 1e-4 && x <= most;
  return (small(turn(p, e)) || small(turn(e, q))) && turn(p, e) <= most && turn(e, q) <= most && (len <= 1.6 * Math.hypot(...p) || len <= 1.6 * Math.hypot(...q));
}

/** Distance along dir from p to the first triangle of the mesh, or Infinity. */
function ray(mesh, p, dir) {
  const P = mesh.positions, I = mesh.indices;
  let best = Infinity;
  for (let k = 0; k < I.length; k += 3) {
    const i = I[k] * 3, j = I[k + 1] * 3, m = I[k + 2] * 3;
    const e1 = [P[j] - P[i], P[j + 1] - P[i + 1], P[j + 2] - P[i + 2]], e2 = [P[m] - P[i], P[m + 1] - P[i + 1], P[m + 2] - P[i + 2]];
    const h = V.cross(dir, e2), det = V.dot(e1, h);
    if (Math.abs(det) < 1e-12) continue;
    const s = [p[0] - P[i], p[1] - P[i + 1], p[2] - P[i + 2]], u = V.dot(s, h) / det;
    if (u < -1e-9 || u > 1 + 1e-9) continue;
    const q = V.cross(s, e1), v = V.dot(dir, q) / det;
    if (v < -1e-9 || u + v > 1 + 1e-9) continue;
    const d = V.dot(e2, q) / det;
    if (d > 1e-9 && d < best) best = d;
  }
  return best;
}

export function installLipgrooveMesh(FEATURES, { fail, bodyFaces, findFace }) {
  FEATURES.lipgroove = (f, ctx) => {
    const prob = lipgrooveProblem(f);
    if (prob) fail(t(prob[0], prob[1] || {}));
    if (!ctx.body) fail(t('lipgroove.err.no_body'));
    const M = ctx.M, T = ctx.T;
    const res = Math.max(8, Math.min(720, Math.round(ctx.part.resolution || 64)));

    // 1. the rim
    const B = bodyFaces(ctx);
    const ref = f.faces[0];
    const fi = ref ? findFace(B.faces, ref) : -1;
    if (fi < 0) fail(t('lipgroove.err.rim_gone', { face: ref?.name || '' }));
    const fc = B.faces[fi];
    if (fc.type !== 'plane') fail(t('lipgroove.err.rim_flat'));
    const ring = faceRing(B, fc);
    const { n, X, Y, o } = ring;
    // a ring: the first loop runs one way round (the outside), the second the other (a hole in it)
    if (ring.loops.length !== 2 || !(shoelace(ring.loops[0]) > 0 && shoelace(ring.loops[1]) < 0)) fail(t('lipgroove.err.rim_ring', { n: Math.max(0, ring.loops.length - 1) }));
    const outer = ring.loops[0], inner = [...ring.loops[1]].reverse();
    const wall = loopGap(outer, inner);
    if (f.width > wall + TOL) fail(t('lipgroove.err.wide', { width: R(f.width), wall: R(wall) }));
    const groove = f.mode === 'groove';
    const left = wallBeside(f, { wall });
    if (groove) {
      for (const side of ['inside', 'outside']) if (left[side] !== null && left[side] < MIN_WALL_LEFT - TOL) fail(t('lipgroove.err.thin', { left: R(Math.max(0, left[side])), min: MIN_WALL_LEFT, wall: R(wall) }));
    }

    // 2. the band
    const Co = T(new M.CrossSection([outer], 'Positive')), Ci = T(new M.CrossSection([inner], 'Positive'));
    const off = (c, d) => (d === 0 ? c : T(c.offset(d, 'Miter', 2, res)));
    const g = groove ? f.gap : 0, over = Math.max(f.gap, 0.01), w = f.width, a = (wall - w) / 2;
    let lo, hi, mid;
    if (f.side === 'inner') { lo = off(Ci, groove ? -over : 0); hi = off(Ci, w + g); mid = off(Ci, (w + g) / 2); }
    else if (f.side === 'outer') { hi = off(Co, groove ? over : 0); lo = off(Co, -w - g); mid = off(Co, -(w + g) / 2); }
    else { lo = off(Ci, a - g); hi = off(Ci, a + w + g); mid = off(Ci, a + w / 2); }
    const band = T(hi.subtract(lo));
    const loops = (band.isEmpty() ? [] : band.toPolygons()).map((l) => tidy(l.map((p) => [p[0], p[1]])))
      .filter((l) => l.length >= 3 && Math.abs(shoelace(l)) > 1e-4);
    if (loops.length !== 2 || !(shoelace(loops[0]) * shoelace(loops[1]) < 0)) fail(t('lipgroove.err.crosses'));
    loops.sort((p, q) => shoelace(q) - shoelace(p));   // the outer edge of the band, then its inner edge

    // 3. the levels: z along the rim's normal, d = how far the sides have leaned into the band there
    const tan = Math.tan(f.taper * Math.PI / 180);
    let levels;
    if (groove) {
      const D = f.height + f.gap;
      levels = [{ z: -D, d: D * tan }, { z: 0, d: 0 }, { z: SINK * 10, d: 0 }];
    } else {
      const h = f.height, c = f.chamfer;
      levels = [{ z: -SINK, d: 0 }, { z: 0, d: 0 }];
      if (c > 0) levels.push({ z: h - c, d: (h - c) * tan });
      levels.push({ z: h, d: h * tan + c });
    }
    // a groove's open edge (the inner edge on the inner side, the outer on the outer side) does not lean
    const leans = loops.map((_, j) => !groove || f.side === 'middle' || (f.side === 'inner' ? j === 0 : j === 1));
    const at = levels.map((lv) => loops.map((l, j) => (leans[j] ? lean(l, lv.d) : l)));
    if (at.some((ls) => ls.some((l) => !l) || (loopsCross(ls)))) fail(t('lipgroove.err.crosses'));

    // the solid between the levels, as a triangle mesh in the rim's own axes
    const verts = [], tris = [];
    const base = [];   // base[level][loop] = first vertex number
    at.forEach((ls, k) => { base.push(ls.map((l) => { const first = verts.length / 3; for (const p of l) verts.push(p[0], p[1], levels[k].z); return first; })); });
    for (let k = 0; k + 1 < at.length; k++) loops.forEach((l, j) => {
      const m = l.length, A = base[k][j], Bq = base[k + 1][j];
      for (let i = 0; i < m; i++) { const q = (i + 1) % m; tris.push(A + i, A + q, Bq + q, A + i, Bq + q, Bq + i); }
    });
    for (const [k, up] of [[0, false], [at.length - 1, true]]) {
      const order = [];
      at[k].forEach((l, j) => l.forEach((_, i) => order.push(base[k][j] + i)));
      for (const tr of M.triangulate(at[k])) { const [p, q, r] = [order[tr[0]], order[tr[1]], order[tr[2]]]; if (up) tris.push(p, q, r); else tris.push(p, r, q); }
    }
    let solid;
    try { solid = T(new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: Float32Array.from(verts), triVerts: Uint32Array.from(tris) }))); } catch { fail(t('lipgroove.err.not_solid')); }
    const frame = { x: X, y: Y, n, o };
    const tool = T(solid.transform(V.frameMatrix(frame)));
    if (tool.status() !== 'NoError' || tool.isEmpty() || !(tool.volume() > 0)) fail(t('lipgroove.err.not_solid'));

    // how tall the wall is under a groove: rays down from the rim along the middle of the groove
    let warning = null, tall = null;
    if (groove) {
      const pts = [];
      for (const l of mid.toPolygons()) for (let i = 0; i < l.length; i++) { const p = l[i], q = l[(i + 1) % l.length]; for (let s = 0; s < 4; s++) pts.push([p[0] + (q[0] - p[0]) * s / 4, p[1] + (q[1] - p[1]) * s / 4]); }
      const step = Math.max(1, Math.ceil(pts.length / RAYS)), down = V.mul(n, -1);
      for (let i = 0; i < pts.length; i += step) {
        const p = V.add(V.toWorld(frame, pts[i][0], pts[i][1]), V.mul(down, SINK));
        const d = ray(B.mesh, p, down);
        if (Number.isFinite(d)) tall = Math.min(tall ?? Infinity, d + SINK);
      }
      const D = f.height + f.gap;
      if (tall === null) warning = t('lipgroove.warn.height');
      else if (D > tall - TOL) fail(t('lipgroove.err.deep', { depth: R(D), tall: R(tall) }));
    }

    // 4. one piece before, one piece after
    const count = (m) => { if (m.isEmpty()) return 0; const parts = m.decompose(); const c = parts.length; for (const p of parts) p.delete?.(); return c; };
    const before = count(ctx.body);
    const result = T(groove ? ctx.body.subtract(tool) : ctx.body.add(tool));
    const after = count(result);
    if (after > before) fail(t(groove ? 'lipgroove.err.splits' : 'lipgroove.err.loose'));

    // names
    const surfs = [];
    const w3 = (k, j, i) => { const p = at[k][j][i]; return V.add(V.toWorld(frame, p[0], p[1]), V.mul(n, levels[k].z)); };
    const end = groove ? 0 : at.length - 1;
    surfs.push({ ...MF.plane(`${f.id}.${groove ? 'floor' : 'top'}`, n, w3(end, 0, 0)), noSpread: true });   // i18n-ignore: face names (identifiers)
    const bands = groove ? [[0, 'wall']] : [[1, 'wall'], ...(f.chamfer > 0 ? [[2, 'chamfer']] : [])];
    loops.forEach((l, j) => {
      let named = 0;
      for (let i = 0; i < l.length && named < 120; i++) {
        if (isFacet(l, i, res)) continue;
        const q = (i + 1) % l.length;
        for (const [k, what] of bands) {
          const a3 = w3(k, j, i), b3 = w3(k, j, q), c3 = w3(k + 1, j, q);
          const nm = V.cross(V.sub(b3, a3), V.sub(c3, a3));
          if (!(V.len(nm) > 1e-12)) continue;
          surfs.push({ ...MF.span(MF.plane(`${f.id}.${what}:${j}:${i}`, nm, a3), a3, b3), noSpread: true });   // i18n-ignore: face names (identifiers)
        }
        named++;
      }
    });

    const cut = cutSizes(f);
    const info = {
      mode: f.mode, side: f.side, wall, inside: left.inside, outside: left.outside, tall,
      width: groove ? cut.width : f.width, depth: groove ? cut.depth : f.height,
    };
    return { info, ...(warning ? { warning } : {}), tools: [{ m: tool, op: groove ? 'cut' : 'add', surfs }] };
  };
}
