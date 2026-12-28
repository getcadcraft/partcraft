/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mirror-build.js — the opposite hand of a built part (0.14 MW.232; DOM-free). A part with `mirrored: true` is built from its
 * features and then mirrored in its own YZ plane (x → −x): new geometry with the triangles wound the other way round, so faces
 * still point out and every placement of it stays a proper (turn and move) matrix.
 *
 *   mirrorMaps(r)  the frames, axes, hole axes, threads and reference geometry of a build (r: any object holding those maps)
 *   mirrorBuild(r) → r with its mesh, faces, edges, box and the maps above mirrored (changed in place; the mesh arrays are new)
 *
 * Sketch frames (r.frames) keep mapping a sketch's (u, v) onto the mirrored points, so they are left-handed afterwards; the
 * frames mates are made on (candidates, planes, reference planes) are made again right-handed.
 */
import * as V from './vec.js';

const M = (p) => [-p[0], p[1], p[2]];
const mp = (p) => (Array.isArray(p) ? M(p) : p);
const mf = (f) => (f && f.n ? V.frameFor(M(f.n), M(f.o)) : f);
const mapAll = (map, fn) => { if (map) for (const [k, v] of [...map]) map.set(k, fn(v)); };
const axis = (a) => (a && a.o ? { ...a, o: mp(a.o), d: mp(a.d) } : a);

export function mirrorMaps(r) {
  mapAll(r.frames, (f) => (f && f.x ? { ...f, o: M(f.o), x: M(f.x), y: M(f.y), n: M(f.n), ...(f.round ? { round: { ...f.round, mirrored: !f.round.mirrored } } : {}) } : f));   // MW.1526: a round place mirrors its wrap
  mapAll(r.axes, axis);
  mapAll(r.holeAxes, (list) => list.map(axis));
  mapAll(r.refGeom, (g) => (!g ? g : { ...g, ...(g.o ? { o: mp(g.o) } : {}), ...(g.d ? { d: mp(g.d) } : {}), ...(g.p ? { p: mp(g.p) } : {}), ...(g.frame ? { frame: mf(g.frame) } : {}) }));
  mapAll(r.threads, (th) => (th?.list ? { ...th, list: th.list.map((z) => ({ ...z, ...(z.o ? { o: mp(z.o) } : {}), ...(z.d ? { d: mp(z.d) } : {}) })) } : th));
}

const flipX = (a) => { if (!a) return a; const out = a.slice(); for (let i = 0; i < out.length; i += 3) out[i] = -out[i]; return out; };

export function mirrorBuild(r) {
  if (!r) return r;
  mirrorMaps(r);
  mapAll(r.candidates, (list) => list.map((c) => (c.frame ? { ...c, frame: mf(c.frame) } : c)));
  if (r.mesh) {
    const mesh = { ...r.mesh, positions: flipX(r.mesh.positions) };
    const I = r.mesh.indices.slice();
    for (let i = 0; i < I.length; i += 3) { const a = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = a; }
    mesh.indices = I;
    if (mesh.normals) mesh.normals = flipX(mesh.normals);
    if (mesh.edgeSegs) mesh.edgeSegs = flipX(mesh.edgeSegs);
    r.mesh = mesh;
  }
  for (const f of r.faces || []) {
    if (f.n) f.n = mp(f.n);
    if (f.o) f.o = mp(f.o);
    if (f.at) f.at = mp(f.at);
    if (f.axis) f.axis = axis(f.axis);
    if (f.surf) f.surf = { ...f.surf, ...(f.surf.o ? { o: mp(f.surf.o) } : {}), ...(f.surf.d ? { d: mp(f.surf.d) } : {}), ...(f.surf.c ? { c: mp(f.surf.c) } : {}) };
  }
  for (const e of r.edges || []) {
    for (const k of ['at', 'a', 'b']) if (e[k]) e[k] = mp(e[k]);
    if (e.circ) e.circ = { ...e.circ, c: mp(e.circ.c), n: mp(e.circ.n) };
  }
  if (r.sheets) r.sheets = r.sheets.map((sh) => { const I = sh.indices.slice(); for (let i = 0; i < I.length; i += 3) { const a = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = a; } return { ...sh, positions: flipX(sh.positions), indices: I }; });   // MW.1688: surface bodies
  const box = r.stats?.bbox;
  if (box) r.stats = { ...r.stats, bbox: { min: [-box.max[0], box.min[1], box.min[2]], max: [-box.min[0], box.max[1], box.max[2]] } };
  return r;
}
