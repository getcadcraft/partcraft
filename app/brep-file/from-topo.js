/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: cc-brep is a standalone library; its errors are codes (the app words them). */
/**
 * from-topo.js — cc-brep (0.13 MW.3): the Exact Solids kernel's plain topology ('krn.topo', kernel/shapes.js: planes, cylinders, cones, spheres and tori bounded by
 * lines, circles and ellipses, every loop counter-clockwise about its face's outward normal) as the model write.js writes as a .brep. DOM-free.
 *
 *   modelFromTopo(topo) → { vertices, edges: Map, faces, solids }   (write.js's model; BrepWriteError 'edge_kind' for a curve it cannot write)
 * Several closed shells in one topology (shells that do not touch) become one solid each, found through the edges their faces share.
 */
import * as V from '../vec.js';
import { BrepWriteError } from './write.js';

const TAU = 2 * Math.PI;

export function modelFromTopo(topo) {
  if (!topo || !Array.isArray(topo.faces) || !Array.isArray(topo.edges) || !Array.isArray(topo.vertices)) throw new BrepWriteError('no_solid');
  const edges = new Map();
  topo.edges.forEach((e, i) => {
    const c = e.c, t0 = e.t[0];
    let t1 = e.t[1];
    if (c.kind === 'line') { const d = V.norm(c.d); edges.set(i, { kind: 'line', v0: e.v[0], v1: e.v[1], p: V.add(c.p, V.mul(d, t0)), d, len: t1 - t0, dev: 0 }); return; }
    if (c.kind === 'circle' || c.kind === 'ellipse') {
      if (!(t1 > t0)) t1 += TAU;
      edges.set(i, { kind: c.kind, v0: e.v[0], v1: e.v[1], c: c.c, x: V.norm(c.x), y: V.norm(c.y), a: c.a, b: c.b === undefined ? c.a : c.b, t0, t1, dev: 0 });
      return;
    }
    throw new BrepWriteError('edge_kind', String(c.kind));
  });
  const faces = topo.faces.map((f) => {
    const s = f.s, loops = f.loops.map((L) => L.map((code) => [Math.abs(code) - 1, code > 0]));
    let surf;
    if (s.kind === 'plane') surf = { type: 'plane', o: s.o, n: V.norm(s.n) };
    else if (s.kind === 'cylinder') surf = { type: 'cylinder', o: s.o, d: V.norm(s.z), r: s.r };
    else if (s.kind === 'sphere') surf = { type: 'sphere', o: s.o, r: s.r };
    else if (s.kind === 'torus') surf = { type: 'torus', o: s.o, d: V.norm(s.z), R: s.R, r: s.r };
    else if (s.kind === 'cone') {
      // the apex is `o`; the axis points into the cone (towards the wide end); h0 = how far along it the reference circle sits: the mean height of the face's corners
      let z = V.norm(s.z), sum = 0, n = 0;
      for (const L of loops) for (const [ei, fwd] of L) { const e = topo.edges[ei]; const p = topo.vertices[fwd ? e.v[0] : e.v[1]]; sum += V.dot(V.sub(p, s.o), z); n++; }
      if (n && sum < 0) { z = V.mul(z, -1); sum = -sum; }
      surf = { type: 'cone', o: s.o, d: z, k: Math.tan(Math.abs(s.a)), h0: n && sum > 0 ? sum / n : 1 };
    } else throw new BrepWriteError('edge_kind', 'surface ' + s.kind);
    return { surf, same: f.out === 1, loops };
  });
  // the solids: faces joined through their edges
  const up = faces.map((_, i) => i);
  const find = (x) => { while (up[x] !== x) { up[x] = up[up[x]]; x = up[x]; } return x; };
  const owner = new Map();
  faces.forEach((f, i) => { for (const L of f.loops) for (const [ei] of L) { const o = owner.get(ei); if (o === undefined) owner.set(ei, i); else { const a = find(o), b = find(i); if (a !== b) up[b] = a; } } });
  const groups = new Map();
  faces.forEach((_, i) => { const r = find(i); const g = groups.get(r); if (g) g.push(i); else groups.set(r, [i]); });
  return { vertices: topo.vertices.map((p) => [...p]), edges, faces, solids: [...groups.values()].map((fs) => ({ faces: fs, voids: [] })) };
}
