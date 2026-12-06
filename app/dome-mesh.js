/* SPDX-License-Identifier: Apache-2.0 */
/**
 * dome-mesh.js — 0.13 MW.43: the Dome feature on the mesh kernel (DOM-free).
 *
 * For each picked flat face: its boundary loops (outer edge and holes) are read from the body's mesh; a closed lens is built between
 * the face and the height field of dome.js (z = height · f(d / dmax), d = the distance to the nearest edge of the face). The lens
 * shares the face's edge vertices exactly, so adding it (a dome) or cutting it away (a dish, the lens on the inside) leaves no gap.
 *   - a circular face (one loop, all its corners on one circle): rings of equal angle on the ellipse, so the dome is smooth;
 *   - any other face: the face's own triangles split in a fine grid (spacing from the Curves setting), every vertex lifted by the law.
 * A dish is refused in words when it would reach the far side of the part; the smallest wall left is reported.
 * Result info: { domes: [{ face, height, volume (signed change, mm³), wall (mm, dishes) | null, ring: circle? }], ms }.
 */
import * as V from './vec.js';
import { findFace } from './brep.js';
import * as MF from './meshfaces.js';
import { domeProblem, domeShare } from './dome.js';
import { t } from './i18n.js';

const MAX_TRIS = 240000;

export function installDomeMesh(FEATURES, { fail, bodyFaces }) {
  FEATURES.dome = (f, ctx) => {
    const prob = domeProblem(f);
    if (prob) fail(t(prob));
    if (!ctx.body) fail(t('dome.err.no_body'));
    if (!f.faces.length) fail(t('dome.err.pick'));
    const t0ms = Date.now();
    const B = bodyFaces(ctx), Pp = B.mesh.positions, I = B.mesh.indices, M = ctx.M, T = ctx.T;
    const res = Math.max(16, Math.min(720, Math.round(ctx.part.resolution || 64)));
    const dish = f.height < 0, H = f.height;
    const crown = f.shape === 'flat' ? f.crown || 0 : 0;
    const vert = (i) => [Pp[i * 3], Pp[i * 3 + 1], Pp[i * 3 + 2]];
    const tools = [], info = [];
    const seen = new Set();

    f.faces.forEach((ref, fi0) => {
      const fi = findFace(B.faces, ref);
      if (fi < 0) fail(t('dome.err.face_gone', { face: ref.name }));
      if (seen.has(fi)) return;
      seen.add(fi);
      if (B.faces[fi].type !== 'plane') fail(t('dome.err.not_flat', { face: ref.name }));
      const tris = [];
      for (let ti = 0; ti < I.length / 3; ti++) if (B.triFace[ti] === fi) tris.push([I[ti * 3], I[ti * 3 + 1], I[ti * 3 + 2]]);
      if (!tris.length) fail(t('dome.err.face_gone', { face: ref.name }));
      // the face's outward normal as the mesh has it, and its plane axes
      let nn = [0, 0, 0];
      for (const [a, b, c] of tris) nn = V.add(nn, V.cross(V.sub(vert(b), vert(a)), V.sub(vert(c), vert(a))));
      const n = V.norm(nn), o = vert(tris[0][0]);
      const e1 = V.norm(V.cross(n, Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), e2 = V.cross(n, e1);
      const q2 = (p) => [V.dot(V.sub(p, o), e1), V.dot(V.sub(p, o), e2)];

      // boundary: directed edges whose reverse is not in the face
      const dir = new Set();
      for (const [a, b, c] of tris) { dir.add(a + ':' + b); dir.add(b + ':' + c); dir.add(c + ':' + a); }
      const next = new Map(), bset = new Set(), bedges = [];
      for (const key of dir) {
        const [a, b] = key.split(':').map(Number);
        if (!dir.has(b + ':' + a)) { (next.get(a) || next.set(a, []).get(a)).push(b); bset.add(Math.min(a, b) + ':' + Math.max(a, b)); bedges.push([a, b]); }
      }
      if (!bedges.length) fail(t('dome.err.no_edge', { face: ref.name }));
      const loops = [], used = new Set();
      for (const [a0, b0] of bedges) {
        if (used.has(a0 + ':' + b0)) continue;
        const loop = [a0]; let a = a0, b = b0;
        for (let guard = 0; guard < bedges.length + 2; guard++) {
          used.add(a + ':' + b);
          if (b === a0) break;
          loop.push(b);
          const cand = (next.get(b) || []).filter((x) => !used.has(b + ':' + x));
          if (!cand.length) break;
          a = b; b = cand[0];
        }
        loops.push(loop);
      }
      const segs = [];
      for (const loop of loops) for (let i = 0; i < loop.length; i++) { const p = q2(vert(loop[i])), q = q2(vert(loop[(i + 1) % loop.length])); segs.push([p[0], p[1], q[0] - p[0], q[1] - p[1]]); }
      const dist = (x, y) => {
        let best = Infinity;
        for (const [px, py, dx, dy] of segs) {
          const l2 = dx * dx + dy * dy;
          const u = l2 > 0 ? Math.max(0, Math.min(1, ((x - px) * dx + (y - py) * dy) / l2)) : 0;
          best = Math.min(best, Math.hypot(x - px - u * dx, y - py - u * dy));
        }
        return best;
      };

      const pos = [], tri = [];
      const addV = (p) => { pos.push(p[0], p[1], p[2]); return pos.length / 3 - 1; };
      let ring = false, dmax = 0;
      const outer = loops.length === 1 ? loops[0] : null;
      let ctr = null, R = 0;
      if (outer && outer.length >= 8) {   // a circular face?
        const c = V.mul(outer.map(vert).reduce((s, p) => V.add(s, p), [0, 0, 0]), 1 / outer.length);
        const rs = outer.map((i) => V.len(V.sub(vert(i), c)));
        const r0 = rs.reduce((s, x) => s + x, 0) / rs.length;
        if (r0 > 0 && rs.every((x) => Math.abs(x - r0) < 1e-4 * r0)) { ring = true; ctr = c; R = r0; }
      }
      const wallPts = [];   // [x,y,z] on the face plane and the depth there, for the dish check
      const solid = [];
      if (ring) {
        const N = outer.length, K = Math.max(4, Math.ceil(res / 4));
        // vertex 0..: the face's own vertices keep their indices (mesh positions copied in place)
        const base = new Map();
        for (const i of outer) base.set(i, addV(vert(i)));
        for (const tr of tris) for (const i of tr) if (!base.has(i)) base.set(i, addV(vert(i)));   // a centre vertex of the face's own triangles
        const rows = [outer.map((i) => base.get(i))];
        dmax = R;
        for (let k = 1; k <= K; k++) {
          const phi = Math.PI / 2 * k / K, s = 1 - Math.cos(phi), tt = s * (1 - crown), rho = 1 - tt;
          const z = H * Math.sin(phi);
          if (k === K && crown === 0) { rows.push([addV(V.add(ctr, V.mul(n, z)))]); break; }
          rows.push(outer.map((i) => { const p = vert(i), q = V.add(V.add(ctr, V.mul(V.sub(p, ctr), rho)), V.mul(n, z)); wallPts.push([V.add(ctr, V.mul(V.sub(p, ctr), rho)), z]); return addV(q); }));
        }
        const flatBottom = tris.map(([a, b, c]) => [base.get(a), base.get(b), base.get(c)]);
        for (let k = 0; k + 1 < rows.length; k++) {
          const A = rows[k], Bk = rows[k + 1];
          for (let i = 0; i < N; i++) {
            const j = (i + 1) % N;
            if (Bk.length === 1) tri.push([A[i], A[j], Bk[0]]);
            else { tri.push([A[i], A[j], Bk[j]]); tri.push([A[i], Bk[j], Bk[i]]); }
          }
        }
        const last = rows[rows.length - 1];
        if (last.length > 1) { const cap = addV(V.add(ctr, V.mul(n, H * Math.sin(Math.PI / 2)))); for (let i = 0; i < N; i++) tri.push([last[i], last[(i + 1) % N], cap]); wallPts.push([ctr, H]); }
        else wallPts.push([ctr, H]);
        solid.push(...flatBottom);
      } else {
        // the grid: every triangle of the face split n by n; n from the largest edge and the target spacing
        let maxEdge = 0, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
        for (const tr of tris) for (let k = 0; k < 3; k++) { const p = vert(tr[k]), q = vert(tr[(k + 1) % 3]); maxEdge = Math.max(maxEdge, V.len(V.sub(p, q))); const a = q2(p); x0 = Math.min(x0, a[0]); x1 = Math.max(x1, a[0]); y0 = Math.min(y0, a[1]); y1 = Math.max(y1, a[1]); }
        let dEst = 0;
        for (let gx = 0; gx <= 8; gx++) for (let gy = 0; gy <= 8; gy++) {   // a rough dmax to set the spacing
          const x = x0 + (x1 - x0) * gx / 8, y = y0 + (y1 - y0) * gy / 8;
          if (tris.some(([a, b, c]) => inTri(q2(vert(a)), q2(vert(b)), q2(vert(c)), [x, y]))) dEst = Math.max(dEst, dist(x, y));
        }
        let nsub = Math.max(2, Math.ceil(maxEdge / Math.max(1e-9, (dEst || maxEdge) / (res / 4))));
        while (nsub > 2 && tris.length * nsub * nsub * 2 > MAX_TRIS) nsub = Math.floor(nsub * 0.8);
        if (tris.length * nsub * nsub * 2 > MAX_TRIS * 2) fail(t('dome.err.too_fine', { face: ref.name }));
        const bverts = new Set(loops.flat());
        const edgeKey = (a, b, k) => (a < b ? a + ':' + b + ':' + k : b + ':' + a + ':' + (nsub - k));
        const pts = [];   // [x, y, z0 world, isBoundary]
        const idOf = new Map();
        const get = (key, mk, onB) => { let i = idOf.get(key); if (i === undefined) { i = pts.length; pts.push({ p: mk(), b: onB }); idOf.set(key, i); } return i; };
        const grid = [];
        for (const [a, b, c] of tris) {
          const A = vert(a), Bv = vert(b), C = vert(c);
          const row = [];
          for (let i = 0; i <= nsub; i++) {
            row[i] = [];
            for (let j = 0; i + j <= nsub; j++) {
              const k = nsub - i - j;
              let key, onB = false;
              const mk = () => V.add(V.add(V.mul(A, k / nsub), V.mul(Bv, i / nsub)), V.mul(C, j / nsub));
              if (i === 0 && j === 0) key = 'v' + a;
              else if (j === 0 && k === 0) key = 'v' + b;
              else if (i === 0 && k === 0) key = 'v' + c;
              else if (j === 0) { key = 'e' + edgeKey(a, b, i); onB = bset.has(Math.min(a, b) + ':' + Math.max(a, b)); }
              else if (k === 0) { key = 'e' + edgeKey(b, c, j); onB = bset.has(Math.min(b, c) + ':' + Math.max(b, c)); }
              else if (i === 0) { key = 'e' + edgeKey(c, a, k); onB = bset.has(Math.min(c, a) + ':' + Math.max(c, a)); }
              else key = 'i' + grid.length + ':' + i + ':' + j;
              if (key[0] === 'v') onB = bverts.has(+key.slice(1));
              row[i][j] = get(key, mk, onB);
            }
          }
          grid.push(row);
        }
        for (const pt of pts) pt.z = pt.b ? 0 : dist(...q2(pt.p));
        dmax = pts.reduce((s, pt) => Math.max(s, pt.z), 0);
        if (!(dmax > 0)) fail(t('dome.err.no_edge', { face: ref.name }));
        const low = pts.map((pt) => addV(pt.p));
        const top = pts.map((pt, k) => (pt.b ? low[k] : addV(V.add(pt.p, V.mul(n, H * domeShare(f.shape, crown, pt.z / dmax))))));
        pts.forEach((pt, k) => { if (!pt.b) wallPts.push([pt.p, top[k] === low[k] ? 0 : H * domeShare(f.shape, crown, pt.z / dmax)]); });
        for (const row of grid) for (let i = 0; i < nsub; i++) for (let j = 0; i + j < nsub; j++) {
          const quad = [[i, j], [i + 1, j], [i, j + 1]];
          const tA = quad.map(([a, b]) => row[a][b]);
          tri.push(tA.map((k) => top[k])); solid.push(tA.map((k) => low[k]));
          if (i + j + 1 < nsub) { const tB = [[i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => row[a][b]); tri.push(tB.map((k) => top[k])); solid.push(tB.map((k) => low[k])); }
        }
      }
      // the dish must leave a wall
      let wall = null;
      if (dish) {
        const cand = [];
        for (let ti = 0; ti < I.length / 3; ti++) {
          if (B.triFace[ti] === fi) continue;
          const a = vert(I[ti * 3]), b = vert(I[ti * 3 + 1]), c = vert(I[ti * 3 + 2]);
          const nt = V.cross(V.sub(b, a), V.sub(c, a));
          if (V.dot(nt, n) < -1e-12 * Math.max(1, V.len(nt))) cand.push([a, b, c]);
        }
        const step = Math.max(1, Math.ceil(wallPts.length * Math.max(1, cand.length) / 3e7));
        const d = V.mul(n, -1);
        wall = Infinity;
        for (let wi = 0; wi < wallPts.length; wi += step) {
          const [p, z] = wallPts[wi];
          let hit = Infinity;
          for (const [a, b, c] of cand) {
            const th = rayTri(p, d, a, b, c);
            if (th !== null && th > 1e-7 && th < hit) hit = th;
          }
          if (hit < Infinity) wall = Math.min(wall, hit - Math.abs(z));
        }
        if (wall === Infinity) wall = null;
        if (wall !== null && wall <= 1e-6) fail(t('dome.err.breaks_through', { face: ref.name, depth: String(+Math.abs(H).toFixed(3)), wall: String(+(wall + Math.abs(H)).toFixed(3)) }));
      }
      // the lens: the top surface (facing outward) and the flat underside (the face itself)
      const all = [];
      for (const tr of tri) all.push(dish ? [tr[0], tr[2], tr[1]] : tr);
      for (const tr of solid) all.push(dish ? tr : [tr[0], tr[2], tr[1]]);
      // every triangle says which named surface it is on (manifold's faceID): the dome surface is 0, the flat underside (it vanishes in the union) 1
      const oid = M.Manifold.reserveIDs(1), triVerts = Uint32Array.from(all.flat());
      const faceID = new Uint32Array(all.length).fill(1).fill(0, 0, tri.length);
      let m;
      try { m = T(new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: Float32Array.from(pos), triVerts, faceID, runIndex: new Uint32Array([0, triVerts.length]), runOriginalID: new Uint32Array([oid]) }))); } catch { fail(t('dome.err.not_solid')); }
      if (m.status() !== 'NoError' || m.isEmpty() || !(m.volume() > 0)) fail(t('dome.err.not_solid'));
      const surfs = [MF.other(`${f.id}.dome:${fi0}`)]; // i18n-ignore: mesh face-group identifier, not shown
      tools.push({ m, op: dish ? 'cut' : 'add', surfs, oid, faceHint: surfs.length });
      info.push({ face: ref.name, height: H, volume: (dish ? -1 : 1) * m.volume(), wall, round: ring, dmax });
    });
    if (!tools.length) fail(t('dome.err.pick'));
    return { tools, info: { domes: info, ms: Date.now() - t0ms } };
  };
}

function inTri(a, b, c, p) {
  const d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
  if (Math.abs(d) < 1e-18) return false;
  const l1 = ((b[1] - c[1]) * (p[0] - c[0]) + (c[0] - b[0]) * (p[1] - c[1])) / d, l2 = ((c[1] - a[1]) * (p[0] - c[0]) + (a[0] - c[0]) * (p[1] - c[1])) / d;
  return l1 >= -1e-9 && l2 >= -1e-9 && 1 - l1 - l2 >= -1e-9;
}

/** Distance along the ray (origin p, unit direction d) to triangle abc, or null. */
function rayTri(p, d, a, b, c) {
  const e1 = V.sub(b, a), e2 = V.sub(c, a), h = V.cross(d, e2), det = V.dot(e1, h);
  if (Math.abs(det) < 1e-18) return null;
  const f = 1 / det, s = V.sub(p, a), u = f * V.dot(s, h);
  if (u < -1e-9 || u > 1 + 1e-9) return null;
  const q = V.cross(s, e1), v = f * V.dot(d, q);
  if (v < -1e-9 || u + v > 1 + 1e-9) return null;
  return f * V.dot(e2, q);
}
