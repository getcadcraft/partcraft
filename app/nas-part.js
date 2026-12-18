/* SPDX-License-Identifier: Apache-2.0 */
/**
 * nas-part.js — NASTRAN bulk data meshes (.nas, .bdf) in PartCraft, over ./nastran (lib/nastran). DOM-free.
 *
 *   readNas(bytes) → meshimport.js's read shape { format: 'nastran', positions, indices, unit: null, objects, notes, nas }
 *       the faces to show: solid elements' outer faces (up to 50 solid elements: one closed shell each), else the shell
 *       elements. The points stay the file's (no unit, taken as mm; Z up).
 *   addNasReport(report, nas, t)      node and element counts, and what was not read, into the Open report
 *   surfaceBdf(mesh, name) → { text, nodes, elements }   a body's triangles as shell elements, mm, Z up
 *   studyBdf({ X, conn, type, material }, name) → { text, nodes, elements }   a study's solid mesh with its element types
 */
import { readBdf, writeBdf, surfaceGroups, ELEMENTS } from './nastran/index.js';
import { addItem, setCount } from './open-report.js';

export function readNas(bytes) {
  const m = readBdf(bytes);
  let groups = surfaceGroups(m);
  const solids = groups.some((g) => g.solid);
  const shellsHidden = solids ? m.elements.filter((e) => !ELEMENTS[e.type].solid).length : 0;
  if (solids) groups = groups.filter((g) => g.solid);
  const pos = [], idx = [];
  const shared = new Map();   // shells: one point per grid, so neighbors join
  for (const g of groups) {
    const local = solids ? new Map() : shared;
    const point = (n) => {
      let v = local.get(n);
      if (v === undefined) { v = pos.length / 3; local.set(n, v); pos.push(m.nodes.xyz[3 * n], m.nodes.xyz[3 * n + 1], m.nodes.xyz[3 * n + 2]); }
      return v;
    };
    for (const f of g.faces) for (let k = 1; k + 1 < f.length; k++) idx.push(point(f[0]), point(f[k]), point(f[k + 1]));
  }
  return { format: 'nastran', positions: Float64Array.from(pos), indices: Uint32Array.from(idx), unit: null, objects: groups.length, notes: [],
    nas: { counts: m.counts, skipped: m.skipped, bad: m.bad, coordSystems: m.coordSystems, solids, shellsHidden } };
}

/** "CHEXA 2, CTETRA 10" and "MAT1 (1), RBE2 (4)" */
export const elementList = (counts) => Object.entries(counts).filter(([k]) => k !== 'nodes').map(([k, n]) => k + ' ' + n).join(', ');
export const skippedList = (skipped) => Object.entries(skipped).map(([k, n]) => k + ' (' + n + ')').join(', ');

export function addNasReport(r, nas, t) {
  for (const [k, n] of Object.entries(nas.counts)) setCount(r, k, n);
  addItem(r, 'note', 'nas.read', t('nas.read', { nodes: nas.counts.nodes, list: elementList(nas.counts) }));
  if (Object.keys(nas.skipped).length) addItem(r, 'warning', 'nas.skipped', t('nas.skipped', { list: skippedList(nas.skipped) }));
  if (nas.bad) addItem(r, 'warning', 'nas.bad', t('nas.bad', { n: nas.bad }));
  if (nas.coordSystems) addItem(r, 'warning', 'nas.cp', t('nas.note.cp', { n: nas.coordSystems }));
  if (nas.shellsHidden) addItem(r, 'note', 'nas.shells_hidden', t('nas.shells_hidden', { n: nas.shellsHidden }));
  return r;
}

// the view is Y up, the file Z up (the reverse of the mesh import's "Z up in file")
const zUp = (X, n, out) => { out.push(X[3 * n], -X[3 * n + 2], X[3 * n + 1]); };

export function surfaceBdf(mesh, name = 'part') {
  const P = mesh.positions, I = mesh.indices, at = new Map(), xyz = [], elements = [], node = new Int32Array(P.length / 3);
  for (let v = 0; v < node.length; v++) {
    const key = Math.round(P[3 * v] * 1e5) + ',' + Math.round(P[3 * v + 1] * 1e5) + ',' + Math.round(P[3 * v + 2] * 1e5);   // the view's mesh repeats points per face
    let i = at.get(key);
    if (i === undefined) { i = at.size; at.set(key, i); zUp(P, v, xyz); }
    node[v] = i;
  }
  for (let k = 0; k < I.length; k += 3) {
    const g = [node[I[k]], node[I[k + 1]], node[I[k + 2]]];
    if (g[0] !== g[1] && g[1] !== g[2] && g[0] !== g[2]) elements.push({ type: 'CTRIA3', pid: 1, g });
  }
  const text = writeBdf({ xyz, elements, props: [{ card: 'PSHELL', pid: 1, mid: 1, t: 1 }],
    comments: ['PartCraft surface mesh of ' + name + ', millimeters, Z up', 'Add MAT1 1 and the shell thickness before solving'] });   // i18n-ignore: written into the file
  return { text, nodes: at.size, elements: elements.length };
}

/** X: node coordinates (view axes, mm); conn: the node indices of every element, `type` giving its card and node count. */
export function studyBdf({ X, conn, type, size, material = null }, name = 'part') {
  const xyz = [];
  for (let n = 0; n < X.length / 3; n++) zUp(X, n, xyz);
  const elements = [];
  for (let k = 0; k < conn.length; k += size) elements.push({ type, pid: 1, g: conn.slice(k, k + size) });
  const text = writeBdf({ xyz, elements, props: [{ card: 'PSOLID', pid: 1, mid: 1 }],
    materials: material ? [{ mid: 1, E: material.E, nu: material.nu, rho: material.rho }] : [],
    comments: ['PartCraft study mesh of ' + name, 'Units: mm, N, MPa, tonne. Z up.', 'Loads and supports are not written.'] });   // i18n-ignore: written into the file
  return { text, nodes: X.length / 3, elements: elements.length };
}
