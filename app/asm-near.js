/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-near.js — 0.16 MW.1196: Find nearby for one part of an assembly: every other part within a distance of it, nearest first. DOM-free.
 * It is a question put to the Clearance check (asm-clearance.js): the pairs are the chosen part with every other part, one gap; the
 * numbers are the Clearance check's. A part that touches or overlaps the chosen one is a row with distance 0 and touching true.
 *
 *   nearParts(asm, builds, world, M, id, distance, { only = null }) → { rows: [{ id, name, distance, touching, kind, pointA, pointB }] nearest first,
 *                                                                    checked, skipped: [names], error? : 'bad' | 'toofar' | 'nopart' }
 *     distance in mm; above MAX_GAP is refused with error 'toofar' (the limit of the Clearance check); `only`: a Set of instance ids
 *     that are shown (hidden parts are left out), or null for every part. pointA lies on the chosen part, pointB on the other one.
 */
import { checkClearance, clashPoints, goodGap, MAX_GAP } from './asm-clearance.js';

export function nearParts(asm, builds, world, M, id, distance, { only = null } = {}) {
  const me = asm.instances.find((i) => i.id === id);
  if (!me) return { rows: [], checked: 0, skipped: [], error: 'nopart' };
  if (typeof distance === 'number' && distance > MAX_GAP) return { rows: [], checked: 0, skipped: [], error: 'toofar' };
  if (!goodGap(distance)) return { rows: [], checked: 0, skipped: [], error: 'bad' };
  const others = asm.instances.filter((i) => i.id !== id && (!only || only.has(i.id)));
  const r = checkClearance(asm, builds, world, M, { pairs: others.map((o) => ({ a: id, b: o.id, gap: distance })) });
  const name = new Map(asm.instances.map((i) => [i.id, i.name]));
  const rows = [];
  for (const x of r.rows) {
    const flip = x.a !== id;
    rows.push({ id: flip ? x.a : x.b, name: name.get(flip ? x.a : x.b), distance: x.distance, touching: false, kind: 'clearance', pointA: flip ? x.pointB : x.pointA, pointB: flip ? x.pointA : x.pointB });
  }
  const at = r.touching.length ? clashPoints(asm, builds, world, M, r.touching) : [];
  for (const c of r.touching) {
    const flip = c.a !== id, other = flip ? c.a : c.b, p = at.find((z) => z.a === c.a && z.b === c.b)?.at || null;
    rows.push({ id: other, name: name.get(other), distance: 0, touching: true, kind: c.kind, pointA: p, pointB: p });
  }
  rows.sort((p, q) => p.distance - q.distance || (p.name < q.name ? -1 : p.name > q.name ? 1 : 0));
  return { rows, checked: r.checked, skipped: r.skipped.map((s) => name.get(s)).filter((n) => n !== name.get(id)) };
}
