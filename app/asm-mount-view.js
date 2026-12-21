/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — no words for people here. */
/**
 * asm-mount-view.js — MW.1082: the assembly as the screws of a mount must see it: the member WITH the holes the mount cut in it.
 * Hole sets plan from the parts' own builds, which have no holes in the member; the cut copy has them as plain triangles of no face.
 * cutView gives those triangles a cylinder face, so the fastener planner reads them as holes (DOM-free).
 *
 *   cutView(asm, builds, world, cutBuilds) → { asm, builds }   copies of both, where a cut copy has its own part key
 *       `cutBuilds`: Map(copy id → build) from asm-cuts.js createCutter()(…).builds
 */
import * as V from './vec.js';
import { cutFrame } from './asm-cuts.js';
import { rigidInverse } from './assembly.js';

function withHoles(build, axes) {
  const mesh = build.mesh;
  if (!mesh?.triFace || !axes.length) return build;
  const P = mesh.positions, I = mesh.indices, tf = Int32Array.from(mesh.triFace), faces = [...(build.faces || [])];
  const first = faces.length;
  for (const a of axes) faces.push({ type: 'cylinder', axis: { o: a.o, d: a.d }, r: a.r, name: null });
  for (let t = 0; t < I.length / 3; t++) {
    if (tf[t] !== -1) continue;
    const q = [0, 1, 2].map((k) => [P[I[3 * t + k] * 3], P[I[3 * t + k] * 3 + 1], P[I[3 * t + k] * 3 + 2]]);
    for (let k = 0; k < axes.length; k++) {
      const a = axes[k];
      if (q.every((p) => { const w = V.sub(p, a.o); return Math.abs(V.len(V.sub(w, V.mul(a.d, V.dot(w, a.d)))) - a.r) < 0.01 * a.r + 1e-4; })) { tf[t] = first + k; break; }
    }
  }
  return { ...build, faces, mesh: { ...mesh, triFace: tf } };
}

export function cutView(asm, builds, world, cutBuilds) {
  if (!cutBuilds?.size) return { asm, builds };
  const parts = { ...asm.parts }, out = new Map(builds);
  const instances = asm.instances.map((i) => {
    const cb = cutBuilds.get(i.id), W = world.get(i.id);
    if (!cb || !W) return i;
    const inv = rigidInverse(W), axes = [];
    for (const c of asm.cuts || []) {
      if (c.shape !== 'round' || !c.parts.includes(i.id)) continue;
      try {
        const F = cutFrame(asm, builds, world, c), o = V.applyMat(inv, [F[12], F[13], F[14]]), d = V.norm(V.applyDir(inv, [F[8], F[9], F[10]]));
        axes.push({ o, d, r: c.d / 2 });
      } catch { /* its face is gone: no hole to read */ }
    }
    const pid = i.part + '~' + i.id;
    parts[pid] = asm.parts[i.part];
    out.set(pid, withHoles(cb, axes));
    return { ...i, part: pid };
  });
  return { asm: { ...asm, instances, parts }, builds: out };
}
