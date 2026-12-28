/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: no words a person reads are made here. */
/**
 * 3dm-text.js — the user text a part keeps from its .3dm file(s), gathered for saving (0.16 MW.1340). DOM-free.
 *
 *   partText(part)  → { all [{ key, value }] (every object's text, for one saved object), doc [{ key, value }], objects n }
 *       A key that two objects hold with different values is written as "Object name · key" for each, so nothing is lost.
 *   apartObjects(part, MI, name) → { parts [{ name, layer, positions, indices, userText }] (mm, Z up), layers [names] } when the
 *       body is still only the opened file(s), each as it came in (no other feature shapes it); else null.
 */
import { isZero, stepMaps } from './import-place.js';   // 0.16 MW.1648
const imports = (part) => part.features.slice(0, part.rollback === null || part.rollback === undefined ? part.features.length : Math.min(part.rollback, part.features.length))
  .filter((f) => f.suppressed !== true);
const withText = (f) => f.type === 'import' && f.mesh && (f.userText || f.docText);

const docOf = (list) => {
  const doc = new Map();
  for (const f of list) for (const e of f.docText || []) if (!doc.has(e.key)) doc.set(e.key, e.value);
  return [...doc].map(([key, value]) => ({ key, value }));
};

/** The object a user text entry came from (two imports each number their own objects). */
const whose = (fi, e) => fi + '/' + (e.obj ?? e.name);

export function partText(part) {
  const list = imports(part).filter(withText);
  const byKey = new Map(), objects = new Set(), entries = [];
  list.forEach((f, fi) => {
    for (const e of f.userText || []) {
      const id = whose(fi, e);
      objects.add(id);
      entries.push({ id, e });
      if (!byKey.has(e.key)) byKey.set(e.key, new Set());
      byKey.get(e.key).add(e.value);
    }
  });
  const order = [...objects], all = new Map();
  for (const { id, e } of entries) {
    let key = byKey.get(e.key).size > 1 ? (e.name || 'Object ' + (order.indexOf(id) + 1)) + ' · ' + e.key : e.key;
    while (all.has(key) && all.get(key) !== e.value) key += ' (2)';
    all.set(key, e.value);
  }
  return { all: [...all].map(([key, value]) => ({ key, value })), doc: docOf(list), objects: objects.size };
}

/** Features that add no solid and change none. */
const QUIET = new Set(['sketch', 'plane', 'axis', 'point', 'refplane', 'refaxis', 'refpoint', 'csys']);

export function apartObjects(part, MI, name = 'part') {
  const list = imports(part);
  const bodies = list.filter((f) => !QUIET.has(f.type));
  if (!bodies.length || !bodies.some(withText)) return null;
  if (!bodies.every((f) => f.type === 'import' && f.mesh && !f.fixed && f.userParts && (f.op || 'add') === 'add' && f.reference !== true && !(f.refSolids && f.refSolids.length))) return null;
  const parts = [], layers = [];
  for (const f of bodies) {
    const { positions: P, indices: I } = MI.decodeMesh(f.mesh);
    if (f.userParts.reduce((n, x) => n + x.tris, 0) !== I.length / 3) return null;
    const s = MI.UNITS[f.units] ?? 1, zup = f.up !== 'y', { at: placed } = stepMaps(f, s);
    let at = 0;
    for (const o of f.userParts) {
      const seen = new Map(), positions = [], indices = [];
      for (let k = at * 3; k < (at + o.tris) * 3; k++) {
        const v = I[k];
        let i = seen.get(v);
        if (i === undefined) {
          i = seen.size; seen.set(v, i);
          const x = P[v * 3] * s, y = P[v * 3 + 1] * s, z = P[v * 3 + 2] * s;
          if (isZero(f.place)) { if (zup) positions.push(x, y, z); else positions.push(x, -z, y); }
          else { const q = placed(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); positions.push(q[0], -q[2], q[1]); }   // MW.1648: placed (Y up), written Z up
        }
        indices.push(i);
      }
      at += o.tris;
      if (o.layer && !layers.includes(o.layer)) layers.push(o.layer);
      parts.push({ name: o.name || name, layer: o.layer, positions, indices, userText: (f.userText || []).filter((e) => e.obj === o.obj).map((e) => ({ key: e.key, value: e.value })) });
    }
  }
  return { parts, layers };
}
