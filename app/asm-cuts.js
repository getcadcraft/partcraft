/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — no words for people here (the panel, asm-cuts-ui.js, says them). */
/**
 * asm-cuts.js — MW.782: holes, slots and rectangles cut through chosen placed copies, in the assembly only (DOM-free).
 * The record is described in asm-cuts-read.js. A cut is a tool solid standing on a face of one copy (z = out of the face); each
 * ticked copy loses it from its own mesh, in its own axes, with manifold-3d. The part meshes are never changed.
 *
 *   cutFrame(asm, builds, world, cut) → the tool's frame in assembly space (throws when the face is gone)
 *   toolSolid(M, cut, reach, keep) → Manifold in that frame
 *   cutOne(M, mesh, tools: [{ cut, matrix (into the mesh's axes) }], reach) → { mesh, removed (mm³) } | null (nothing met);
 *       throws Error with .code 'open' (not a closed solid) or 'empty' (nothing would be left)
 *   meets(M, mesh, tool) → true when the tool takes material from the mesh
 *   createCutter(M) → run(asm, builds, world) → { builds: Map(copy id → build), removed: Map(copy id → mm³),
 *       problems: [{ cut, inst, code }], meshFor(inst, baseMesh, asm, builds, world) → mesh }
 */
import * as V from './vec.js';
import { mateFrame, rigidInverse } from './assembly.js';

const SEGMENTS = 128;   // round ends: the area is within 0.04 % of the circle
const MARGIN = 1e-3;    // the tool starts this far above the face (mm), so no skin is left on it

export function cutFrame(asm, builds, world, cut) {
  const inst = asm.instances.find((i) => i.id === cut.face.inst), build = inst && builds.get(inst.part), W = inst && world.get(inst.id);
  if (!build?.mesh || !W) throw new Error('face');
  return V.matMul(W, mateFrame({ inst: inst.id, plane: cut.face.plane, at: cut.at }, build, asm.parts[inst.part].part));
}

export const toolArea = (c) => (c.shape === 'round' ? Math.PI * c.d * c.d / 4 : c.shape === 'slot' ? (c.length - c.width) * c.width + Math.PI * c.width * c.width / 4 : c.length * c.width);

function outline(c) {
  const circle = (cx, r, from, to, n) => Array.from({ length: n + 1 }, (_, k) => { const a = from + (to - from) * k / n; return [cx + r * Math.cos(a), r * Math.sin(a)]; });
  let pts;
  if (c.shape === 'round') pts = circle(0, c.d / 2, 0, 2 * Math.PI, SEGMENTS).slice(0, -1);
  else if (c.shape === 'rect') pts = [[-c.length / 2, -c.width / 2], [c.length / 2, -c.width / 2], [c.length / 2, c.width / 2], [-c.length / 2, c.width / 2]];
  else {
    const h = (c.length - c.width) / 2, r = c.width / 2;
    pts = [...circle(h, r, -Math.PI / 2, Math.PI / 2, SEGMENTS / 2), ...circle(-h, r, Math.PI / 2, 3 * Math.PI / 2, SEGMENTS / 2)];
    pts = pts.filter((p, i) => { const q = pts[(i + 1) % pts.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-9; });
  }
  const a = (c.angle || 0) * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a);
  return pts.map(([x, y]) => [x * cs - y * sn, x * sn + y * cs]);
}

export function toolSolid(M, cut, reach, keep) {
  const down = cut.depth === null || cut.depth === undefined ? reach : cut.depth;
  const cs = keep(new M.CrossSection([outline(cut)], 'NonZero'));
  return keep(keep(cs.extrude(down + MARGIN)).translate([0, 0, -down]));
}

const fail = (code) => Object.assign(new Error(code), { code });

function solidOf(M, mesh, keep, oid) {
  const nt = mesh.indices.length / 3, faceID = new Uint32Array(nt);
  for (let t = 0; t < nt; t++) faceID[t] = t;
  try {
    const gl = new M.Mesh({ numProp: 3, vertProperties: Float32Array.from(mesh.positions), triVerts: Uint32Array.from(mesh.indices), faceID, runIndex: new Uint32Array([0, nt * 3]), runOriginalID: new Uint32Array([oid]) });
    gl.merge();
    const m = keep(new M.Manifold(gl));
    if (m.status() !== 'NoError' || m.isEmpty()) throw fail('open');
    return m;
  } catch (e) { throw e.code === 'open' ? e : fail('open'); }
}

/** Smooth shading over the rounded surfaces: a corner's normal is the average of its vertex's faces within 35° of its own. */
function cornerNormals(P, I) {
  const nt = I.length / 3, fn = new Float64Array(nt * 3), at = new Map();
  for (let t = 0; t < nt; t++) {
    const a = I[3 * t] * 3, b = I[3 * t + 1] * 3, c = I[3 * t + 2] * 3;
    const u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], v = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
    fn.set(V.cross(u, v), t * 3);
    for (let k = 0; k < 3; k++) { const i = I[3 * t + k]; if (!at.has(i)) at.set(i, []); at.get(i).push(t); }
  }
  const unit = (t) => V.norm([fn[3 * t], fn[3 * t + 1], fn[3 * t + 2]]), out = new Float32Array(nt * 9), limit = Math.cos(35 * Math.PI / 180);
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    const own = unit(t), sum = [0, 0, 0];
    for (const o of at.get(I[3 * t + k])) if (V.dot(unit(o), own) >= limit) for (let c = 0; c < 3; c++) sum[c] += fn[3 * o + c];   // weighted by area
    out.set(V.norm(sum), t * 9 + k * 3);
  }
  return out;
}

function withTools(M, mesh, tools, reach, fn) {
  const live = [], keep = (x) => { live.push(x); return x; };
  try {
    const oid = M.Manifold.reserveIDs(1), solid = solidOf(M, mesh, keep, oid);
    const made = tools.map((t) => keep(toolSolid(M, t.cut, reach, keep).transform(t.matrix)));
    return fn({ solid, made, keep, oid });
  } finally { for (const x of live) x.delete(); }
}

export function meets(M, mesh, tool, reach) {
  return withTools(M, mesh, [tool], reach, ({ solid, made, keep }) => keep(solid.intersect(made[0])).volume() > toolArea(tool.cut) * 2 * MARGIN);
}

export function cutOne(M, mesh, tools, reach) {
  return withTools(M, mesh, tools, reach, ({ solid, made, keep, oid }) => {
    let res = solid, hit = 0;
    for (let k = 0; k < made.length; k++) {
      if (!(keep(res.intersect(made[k])).volume() > toolArea(tools[k].cut) * 2 * MARGIN)) continue;
      res = keep(res.subtract(made[k]));
      hit++;
    }
    if (!hit) return null;
    if (res.status() !== 'NoError') throw fail('open');
    const removed = solid.volume() - res.volume();
    if (res.isEmpty() || !(res.volume() > 1e-9)) throw fail('empty');
    const gm = res.getMesh(), np = gm.numProp, nv = gm.vertProperties.length / np;
    const positions = new Float32Array(nv * 3);
    for (let v = 0; v < nv; v++) for (let c = 0; c < 3; c++) positions[v * 3 + c] = gm.vertProperties[v * np + c];
    const indices = Uint32Array.from(gm.triVerts), nt = indices.length / 3;
    // which face and feature of the part each triangle left was (−1 = a wall of the cut)
    const triFace = new Int32Array(nt).fill(-1), triFeature = new Int32Array(nt).fill(-1);
    for (let r = 0; r < gm.runOriginalID.length; r++) {
      if (gm.runOriginalID[r] !== oid) continue;
      for (let t = gm.runIndex[r] / 3; t < gm.runIndex[r + 1] / 3; t++) {
        const from = gm.faceID[t];
        if (mesh.triFace) triFace[t] = mesh.triFace[from];
        if (mesh.triFeature) triFeature[t] = mesh.triFeature[from];
      }
    }
    const out = { positions, indices, cornerNormals: cornerNormals(positions, indices) };
    if (mesh.triFace) out.triFace = triFace;
    if (mesh.triFeature) { out.triFeature = triFeature; out.featIds = mesh.featIds; }
    return { mesh: out, removed };
  });
}

/** Far enough for "through all": past every corner of every placed part. */
export function reachOf(asm, builds, world, from) {
  let far = 0;
  for (const i of asm.instances) {
    const b = builds.get(i.part)?.stats?.bbox, W = world.get(i.id);
    if (!b || !W) continue;
    for (const x of [b.min[0], b.max[0]]) for (const y of [b.min[1], b.max[1]]) for (const z of [b.min[2], b.max[2]]) far = Math.max(far, V.len(V.sub(V.applyMat(W, [x, y, z]), from)));
  }
  return far + 10;
}

export function createCutter(M) {
  const cache = new WeakMap();   // base mesh → Map(tools key → result or error)
  const toolsFor = (asm, builds, world, inst, problems) => {
    const tools = [];
    let reach = 0;
    const W = world.get(inst.id);
    for (const cut of asm.cuts || []) {
      if (!W || !cut.parts.includes(inst.id)) continue;
      let F;
      try { F = cutFrame(asm, builds, world, cut); } catch { problems?.push({ cut: cut.id, inst: inst.id, code: 'face' }); continue; }
      reach = Math.max(reach, reachOf(asm, builds, world, [F[12], F[13], F[14]]));
      tools.push({ cut, matrix: V.matMul(rigidInverse(W), F) });
    }
    return { tools, reach };
  };
  function one(mesh, tools, reach) {
    const key = JSON.stringify(tools.map(({ cut, matrix }) => [cut.shape, cut.d, cut.length, cut.width, cut.angle, cut.depth ?? 'all ' + Math.ceil(reach / 100), ...matrix.map((v) => Math.round(v * 1e7))]));
    let of = cache.get(mesh);
    if (!of) cache.set(mesh, of = new Map());
    if (!of.has(key)) {
      if (of.size > 40) of.clear();
      try { of.set(key, { res: cutOne(M, mesh, tools, Math.ceil(reach / 100) * 100) }); } catch (e) { of.set(key, { code: e.code === 'empty' ? 'empty' : 'open' }); }
    }
    return of.get(key);
  }
  /** `baseMesh` with the copy's cuts made in it (itself when there are none, or when they cannot be made). */
  function meshFor(inst, baseMesh, asm, builds, world) {
    if (!asm.cuts?.length || !baseMesh?.indices?.length) return baseMesh;
    const { tools, reach } = toolsFor(asm, builds, world, inst);
    return (tools.length && one(baseMesh, tools, reach).res?.mesh) || baseMesh;
  }
  function run(asm, builds, world) {
    const out = { builds: new Map(), removed: new Map(), problems: [], meshFor };
    if (!asm.cuts?.length) return out;
    for (const inst of asm.instances) {
      const base = builds.get(inst.part);
      if (!base?.mesh?.indices?.length) continue;
      const { tools, reach } = toolsFor(asm, builds, world, inst, out.problems);
      if (!tools.length) continue;
      const got = one(base.mesh, tools, reach);
      if (got.code) { for (const t of tools) out.problems.push({ cut: t.cut.id, inst: inst.id, code: got.code }); continue; }
      if (!got.res) continue;
      out.removed.set(inst.id, got.res.removed);
      // the copy as the assembly has it: the part's own stays as built. No exact solid here, so measuring uses the facets.
      out.builds.set(inst.id, { ...base, mesh: got.res.mesh, cut: true, faceBody: undefined, stats: base.stats && { ...base.stats, volume: base.stats.volume - got.res.removed, exact: false } });
    }
    return out;
  }
  run.meshFor = meshFor;
  return run;
}
