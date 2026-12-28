/* SPDX-License-Identifier: Apache-2.0 */
/**
 * weld-mesh.js — the Weld step on the mesh engine (0.16 MW.1690): Bead: Along a path and Along picked edges, the two modes
 * that need no solid topology, so a sheet metal part (built by the mesh engine) can be welded. Each bead is a body of its own
 * beside the part (ctx.apart), never joined to it. The other modes are for solid bodies (kernel.js says so on the step).
 */
import { t } from './i18n.js';
import { wa } from './weld-path-words.js';
import * as V from './vec.js';
import * as MF from './meshfaces.js';
import * as SF from './sweep-frames.js';
import * as WP from './weld-path.js';
import { findEdge } from './brep.js';
import { pointXY } from './sketch.js';
import { pickedStretches, beadSection, tackSpans, stitchSpans, WELD_MAX_BEADS } from './weld-joints.js';
import { orderJoints } from './weld-order.js';
import { listBodies } from './body-shells.js';

/** Is this a Weld step the mesh engine builds? */
export const meshWeld = (f) => f.type === 'weld' && f.plug !== true && (f.along !== undefined || f.picked === true);

export function installWeldMesh(FEATURES, { fail, sketchOf }) {
  FEATURES.weld = (f, ctx) => {
    if (f.stitch === true && !(f.stitchPitch >= f.stitchLength)) fail(t('model.bodies.weld.pitch_short'));
    const { M } = ctx, apart = [];
    let beads = 0, total = 0, capped = false, count = 0;
    /** One bead from positions and triangles: a body of its own. ends[k]: 0 a side, 1 the start, 2 the end. */
    const add = (positions, indices, ids, start, end) => {
      const oid = M.Manifold.reserveIDs(1);
      let m;
      try { m = ctx.T(new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: Float32Array.from(positions), triVerts: Uint32Array.from(indices), faceID: Uint32Array.from(ids), runIndex: new Uint32Array([0, indices.length]), runOriginalID: new Uint32Array([oid]) }))); } catch { return null; }
      if (m.status() !== 'NoError' || m.isEmpty()) return null;
      const name = `${f.id}.weld${++count}`, id = count === 1 ? f.id : `${f.id}:${count}`;   // i18n-ignore: face names (identifiers)
      apart.push({ m, oid, surfs: [MF.other(`${name}:side`), MF.plane(`${name}:start`, start.n, start.o), MF.plane(`${name}:end`, end.n, end.o)], faceHint: 3, body: id });
      return id;
    };
    const off = new Set(f.off), list = [], process = {};
    const numbered = () => { const place = new Map(orderJoints(list, f.order).map((J, i) => [J.key, i + 1])); for (const J of list) J.n = place.get(J.key) ?? null; };

    if (f.along !== undefined) {
      const { curves, lost } = WP.pathCurves(f.along, (sid) => {
        const g = ctx.part.features.find((x) => x.id === sid), r = g && ctx.results.get(sid);
        if (!g || r?.status !== 'ok') return null;
        if (g.type === 'sketch3d') { const sk = r.sketch3d || g.sketch3d; return sk ? { sk, space: true } : null; }
        return g.type === 'sketch' ? sketchOf(ctx, sid) : null;
      });
      const { chains, branched } = WP.chains(curves), sec = WP.section({ shape: f.alongShape, d: f.alongD, leg: f.leg, turn: f.alongTurn }), tight = [];
      for (const c of chains) {
        const J = { key: c.key, kind: 'path', bodies: [], length: c.length, on: !off.has(c.key), ids: c.curves.map((x) => x.id), sketch: c.curves[0].sketch };
        list.push(J);
        if (!J.on) continue;
        const built = [], mark = apart.length, before = { beads, total, count };
        let bad = false;
        for (const [from, to] of WP.weldSpans(f, c.length, WELD_MAX_BEADS - beads + 1)) {
          if (beads >= WELD_MAX_BEADS) { capped = true; break; }
          const whole = from <= 0 && to >= c.length * (1 - 1e-9), closed = c.closed && whole;
          let mesh, tube;
          try { tube = WP.tube(whole ? c.pieces : WP.cutPieces(c.pieces, from, to), c.normal, sec, closed); if (tube.bad) { bad = true; break; } mesh = WP.tubeMesh(tube, sec, closed); } catch (e) { if (!(e instanceof SF.SweepProblem)) throw e; bad = true; break; }
          const sides = mesh.indices.length / 3 - mesh.ends, per = sec.pts.length - 2;
          const ids = Array.from({ length: mesh.indices.length / 3 }, (_, k) => (k < sides ? 0 : (k - sides) % 2 === 0 ? 1 : 2));
          const s0 = tube.frames.first, last = tube.frames.samples[tube.frames.samples.length - 1], s1 = last[last.length - 1];
          const id = add(mesh.positions, mesh.indices, ids, { o: s0.p, n: V.mul(s0.t, -1) }, { o: s1.p, n: s1.t });
          if (!id || per < 1) { bad = true; break; }
          built.push(id); beads++; total += to - from;
        }
        if (bad) { tight.push(c.key); apart.length = mark; ({ beads, total, count } = before); J.refused = 'tight'; } else J.made = built;
      }
      for (const c of branched) list.push({ key: c.key, kind: 'path', bodies: [], length: c.length, on: true, refused: 'branch', ids: [c.id], sketch: c.sketch });
      numbered();
      return { apart, weld: { joints: list, beads, total, along: true, curves: curves.map((c) => ({ key: c.key, sketch: c.sketch, id: c.id, length: c.length })), missing: [] }, ...WP.weldWarning(t, wa, f, { curves, lost, tight, branched, capped }) };
    }

    // Along picked edges: the flat faces of the part's own body, read from its triangles and their names
    const own = ctx.body;
    if (!own) fail(t('model.bodies.weld.need'));
    const nf = ctx.ownNames(own), P = nf.positions, I = nf.indices;
    const vert = (i) => [P[3 * i], P[3 * i + 1], P[3 * i + 2]];
    const parts = listBodies(ctx.part, { mesh: nf }), bodyOfTri = new Map();
    parts.forEach((b) => { for (const k of b.tris) bodyOfTri.set(k, b.id); });
    const byId = new Map();
    for (let k = 0; k < nf.triFace.length; k++) {
      const face = nf.faces[nf.triFace[k]], id = bodyOfTri.get(k) || parts[0]?.id;
      if (!face || !id) continue;
      let b = byId.get(id);
      if (!b) byId.set(id, b = { id, tris: [], at: new Map() });
      const tri = [vert(I[3 * k]), vert(I[3 * k + 1]), vert(I[3 * k + 2])];
      b.tris.push(tri);
      let F = b.at.get(nf.triFace[k]);
      if (!F) b.at.set(nf.triFace[k], F = { name: face.name, flat: face.type === 'plane', n: face.type === 'plane' ? V.norm(face.n) : null, o: tri[0], tris: [], edges: [] });
      F.tris.push(tri);
    }
    const all = [...byId.values()].map((b) => ({ id: b.id, tris: b.tris, faces: [...b.at.values()] }));
    const missing = [], seen = new Map();
    let welds = 0;
    const passes = f.passes > 1 ? f.passes : 1;
    f.picks.forEach((p, i) => {
      let ends = null, key;
      if (p.sketch) {
        const sk = ctx.part.features.find((g) => g.id === p.sketch)?.sketch, line = ctx.results.get(p.sketch)?.status === 'ok' && sk?.entities.find((x) => x.id === p.line && x.type === 'line');
        if (line) { const { frame } = sketchOf(ctx, p.sketch), at = (id) => V.toWorld(frame, ...pointXY(sk, id)); ends = [at(line.p1), at(line.p2)]; }
        key = `pick|sketch|${p.sketch}|${p.line}`;
      } else {
        const k = findEdge(nf.edges, p.edge), e = k >= 0 ? nf.edges[k] : null;
        if (e && e.type === 'line') ends = [e.a, e.b];
        key = `pick|edge|${p.body}|${p.edge.faces.join('&')}`;
      }
      const n = (seen.get(key) || 0) + 1;
      seen.set(key, n);
      if (n > 1) key += `|${n}`;
      const got = ends && pickedStretches(all, ends[0], ends[1], { gap: f.gap, leg: f.leg });
      if (!got) { missing.push({ pick: i, key, why: ends ? 'face' : 'gone' }); return; }
      const J = { key, kind: got.kind, bodies: got.bodies, length: got.stretches.reduce((m, s) => m + s.t1 - s.t0, 0), pick: i, on: !off.has(key) };
      list.push(J);
      if (!J.on) return;
      const made = [];
      for (const s of got.stretches) {
        const L = s.t1 - s.t0;
        const spans = f.stitch === true ? stitchSpans(s.t0, s.t1, f.stitchLength, f.stitchPitch, 0, s.t0, s.t1, WELD_MAX_BEADS - beads + 1) : f.tacks ? tackSpans(L, f.tackLength, f.pitch) : [[0, L]];
        for (const [from, to] of spans) {
          const np = s.kind === 'fillet' ? passes : 1;
          if (beads + np > WELD_MAX_BEADS) { capped = true; break; }
          for (let pass = 1; pass <= np; pass++) {
            const sec = beadSection(s, from, to, f, pass, np), mesh = prismMesh(sec, to - from);
            const id = add(mesh.positions, mesh.indices, mesh.ids, { o: sec.frame.o, n: V.mul(sec.frame.n, -1) }, { o: V.add(sec.frame.o, V.mul(sec.frame.n, to - from)), n: sec.frame.n });
            if (id) { made.push(id); beads++; }
          }
          welds++; total += to - from;
        }
      }
      J.made = made;
    });
    numbered();
    const warn = [...(capped ? [t('model.bodies.weld.capped')] : []), ...(missing.length ? [t('model.bodies.weld.pick_missing', { n: missing.length })] : []), ...(!f.picks.length ? [t('model.bodies.weld.pick_none')] : [])];
    return { apart, weld: { joints: list, beads, total, missing, ...(passes > 1 ? { passes, welds } : {}), ...process }, ...(warn.length ? { warning: warn.join(' ') } : {}) };
  };
}

/** The triangles of a bead's straight section (weld-joints.js) extruded by L, facing out. ids: 0 sides, 1 start, 2 end. */
export function prismMesh({ frame, segs }, L) {
  const pts = [];
  for (const g of segs) {
    if (g.type !== 'arc') { pts.push(g.a); continue; }
    const at = (p) => Math.atan2(p[1] - g.c[1], p[0] - g.c[0]), turn = (a) => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    const a0 = at(g.a), toMid = turn(at(g.mid) - a0), toEnd = turn(at(g.b) - a0), sweep = toMid <= toEnd ? toEnd : toEnd - 2 * Math.PI;
    for (let i = 0; i < 16; i++) { const a = a0 + sweep * i / 16; pts.push([g.c[0] + g.r * Math.cos(a), g.c[1] + g.r * Math.sin(a)]); }
  }
  // counter-clockwise in (x, y), with x × y = the direction of travel
  if (pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) < 0) pts.reverse();
  if (V.dot(V.cross(frame.x, frame.y), frame.n) < 0) pts.reverse();
  const n = pts.length, positions = [], indices = [], ids = [];
  for (const z of [0, L]) for (const [a, b] of pts) positions.push(...V.add(V.add(frame.o, V.mul(frame.x, a)), V.add(V.mul(frame.y, b), V.mul(frame.n, z))));
  const tri = (a, b, c, id) => { indices.push(a, b, c); ids.push(id); };
  for (let j = 0; j < n; j++) { const k = (j + 1) % n; tri(j, k, n + k, 0); tri(j, n + k, n + j, 0); }
  for (let j = 1; j + 1 < n; j++) { tri(0, j + 1, j, 1); tri(n, n + j, n + j + 1, 2); }
  return { positions, indices, ids };
}
