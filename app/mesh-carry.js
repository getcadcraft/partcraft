/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mesh-carry.js — MW.1534: a large opened mesh goes to the mesh kernel's worker once, not with every rebuild (DOM-free).
 * A part's import step holds its mesh as two long strings (tens of megabytes at a million triangles); postMessage would copy
 * them each time. The page sends each such mesh with a number the first time and then the number alone; the worker keeps the
 * meshes of the part it built last. A mesh object never changes once made, so the object is its own identity.
 *
 *   carrier() → { bigTris(part) → n, pack(part, worker) → part to post }   the page's side; a new worker starts again from nothing
 *   unpacker() → (part) → part                                          the worker's side
 */
export const CARRY_TRIS = 100000;   // smaller meshes are sent as they are

const carried = (f) => f.type === 'import' && f.mesh && f.mesh.nt >= CARRY_TRIS;

export function carrier() {
  const ids = new WeakMap(), sent = new WeakMap();   // mesh → number; worker → the numbers it holds
  let next = 0;
  return {
    /** Triangles of the meshes this part builds into its solid. */
    bigTris: (part) => part.features.reduce((n, f) => n + (f.type === 'import' && !f.suppressed && f.reference !== true && f.mesh ? f.mesh.nt || 0 : 0), 0),
    pack(part, worker) {
      if (!part.features.some(carried)) { sent.delete(worker); return part; }
      const has = sent.get(worker) || new Set(), now = new Set();
      const features = part.features.map((f) => {
        if (!carried(f)) return f;
        let id = ids.get(f.mesh);
        if (id === undefined) ids.set(f.mesh, (id = ++next));
        now.add(id);
        return { ...f, mesh: has.has(id) || f.mesh === undefined ? { carried: id } : { ...f.mesh, carry: id } };
      });
      sent.set(worker, now);
      return { ...part, features };
    },
  };
}

export function unpacker() {
  let kept = new Map();
  return (part) => {
    const now = new Map();
    for (const f of part.features) {
      if (f.type !== 'import' || !f.mesh) continue;
      if (f.mesh.carried !== undefined) { const m = kept.get(f.mesh.carried) || now.get(f.mesh.carried); if (!m) throw new Error('mesh-carry: a mesh was not sent'); f.mesh = m; now.set(m.carry, m); }   // i18n-ignore: developer error
      else if (f.mesh.carry !== undefined) now.set(f.mesh.carry, f.mesh);
    }
    kept = now;
    return part;
  };
}
