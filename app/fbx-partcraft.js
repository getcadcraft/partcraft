/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: names written into the file ("Part"), never shown. */
/**
 * fbx-partcraft.js — a part or an assembly as FBX binary 7.4 (0.13 ORS5.2, lane mw-fbx). DOM-free; the file itself is written by
 * cc-fbx (./fbx-write.js, a copy of lib/fbx/fbx-write.js written by tools/fbx/sync.mjs).
 *
 *   partFbx(part, regen, { name }) → { bytes, report }
 *   assemblyFbx(asm, builds, world, { name }) → { bytes, report }
 *     builds = Map(part id → regenerate() result with .mesh {positions, indices}), world = Map(instance id → 4×4 column-major,
 *     millimetres, Y up) — the same inputs as usd-partcraft.js
 *
 * PartCraft works in millimetres with Y up: the file is Y up and says millimetres (UnitScaleFactor 0.1), so the numbers are the
 * model's own. A part is one mesh node named after it. An assembly is a root node (its name) with a node per placement named after
 * the instance, each using its part's one Geometry (parts used twice stay one Geometry). The built mesh carries no normals, so they
 * are made here: a corner takes the area-weighted average of the faces round its point that lie within 30 degrees of its own face,
 * so flat faces stay flat and round ones smooth, and a vertex is split where two corners differ. The material is one per part,
 * named after the part's material (else "Part"), base colour a light steel grey (0.6, 0.62, 0.65) as the USD export gives it;
 * the model has no colours of its own. No texture coordinates (the solid has none).
 */
import { writeFbx, unitOf } from './fbx-write.js';

const CREASE = Math.cos((30 * Math.PI) / 180);
const GREY = [0.6, 0.62, 0.65];

/** A built mesh (positions mm, Y up; indices) → split vertices with their normals: { positions, normals, indices }, in metres. */
export function withNormals(mesh) {
  const P = mesh.positions, I = mesh.indices, nt = I.length / 3, nv = P.length / 3;
  const fn = new Float64Array(nt * 3);   // area-weighted (not unit) face normals
  for (let t = 0; t < nt; t++) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    fn[t * 3] = uy * vz - uz * vy; fn[t * 3 + 1] = uz * vx - ux * vz; fn[t * 3 + 2] = ux * vy - uy * vx;
  }
  const inc = Array.from({ length: nv }, () => []);
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) inc[I[t * 3 + k]].push(t);
  const unit = (t) => { const l = Math.hypot(fn[t * 3], fn[t * 3 + 1], fn[t * 3 + 2]) || 1; return [fn[t * 3] / l, fn[t * 3 + 1] / l, fn[t * 3 + 2] / l]; };
  const un = Array.from({ length: nt }, (_, t) => unit(t));
  const positions = [], normals = [], indices = [], keys = new Map();
  for (let t = 0; t < nt; t++) {
    for (let k = 0; k < 3; k++) {
      const v = I[t * 3 + k];
      let sx = 0, sy = 0, sz = 0;
      for (const o of inc[v]) { const d = un[t][0] * un[o][0] + un[t][1] * un[o][1] + un[t][2] * un[o][2]; if (d >= CREASE) { sx += fn[o * 3]; sy += fn[o * 3 + 1]; sz += fn[o * 3 + 2]; } }
      const l = Math.hypot(sx, sy, sz) || 1;
      const n = [sx / l, sy / l, sz / l];
      const key = v + '|' + n.map((x) => Math.round(x * 1e5)).join(',');
      let i = keys.get(key);
      if (i === undefined) { i = positions.length / 3; keys.set(key, i); positions.push(P[v * 3] / 1000, P[v * 3 + 1] / 1000, P[v * 3 + 2] / 1000); normals.push(n[0], n[1], n[2]); }
      indices.push(i);
    }
  }
  return { positions, normals, indices };
}

const metresOf = (M) => { const m = M.slice(); m[12] /= 1000; m[13] /= 1000; m[14] /= 1000; return m; };
const ident = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

function finish(scene, creator = 'PartCraft') {
  const r = writeFbx({ ...scene, up: 'Y', unit: unitOf('mm') }, { date: new Date(), creator, outUp: 'Y' });
  return { bytes: r.bytes, report: { meshes: r.report.meshes, triangles: r.report.triangles, nodes: r.report.nodes, materials: r.report.materials, units: r.report.units, unitScaleFactor: r.report.unitScaleFactor } };
}

export function partFbx(part, regen, { name = 'Part' } = {}) {
  if (!regen?.mesh) throw new Error('partFbx: the part has no solid');   // i18n-ignore: the caller checks first
  const label = part?.name || name;
  const mat = { id: 'part', name: part?.material?.name || 'Part', color: GREY };
  const mesh = { id: 'body', name: label, ...withNormals(regen.mesh) };
  return finish({ name: label, materials: [mat], meshes: [mesh], nodes: [{ name: label, parent: -1, matrix: ident, mesh: 'body', materials: ['part'] }] });
}

export function assemblyFbx(asm, builds, world, { name = 'Assembly' } = {}) {
  const materials = [], meshes = [], nodes = [{ name: asm.name || name, parent: -1, matrix: ident }];
  const have = new Set();
  for (const [pid, entry] of Object.entries(asm.parts)) {
    const built = builds.get(pid);
    if (!built?.mesh) continue;
    const inner = entry.part && typeof entry.part === 'object' ? entry.part : entry;
    const label = entry.name || inner.name || pid;
    const m = inner.material || entry.material;
    materials.push({ id: 'm' + pid, name: m?.name || 'Part', color: GREY });
    meshes.push({ id: 'p' + pid, name: label, ...withNormals(built.mesh) });
    have.add(pid);
  }
  for (const inst of asm.instances) {
    const M = world.get(inst.id);
    if (!have.has(inst.part) || !M) continue;
    const e = asm.parts[inst.part];
    nodes.push({ name: inst.name || e?.name || e?.part?.name || 'Part', parent: 0, matrix: metresOf(M), mesh: 'p' + inst.part, materials: ['m' + inst.part] });
  }
  return finish({ name: asm.name || name, materials, meshes, nodes });
}
