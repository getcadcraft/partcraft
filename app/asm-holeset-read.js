/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-holeset-read.js — the light half of hole sets (0.14 MW.232; DOM-free): placing the screws, dropping and reading them.
 * The finding of the holes and the stacks is asm-holeset.js. A file with a hole set is assembly file version 12.
 *
 *   asm.holeSets = [{ id: 'h<n>', name, inst: instance id (the part the holes are in), seed: { key, at: [x,y,z], n: [x,y,z] }
 *       (the first hole: its wall's face name, its mouth and the way the head points, part coordinates),
 *       holes: 'pattern' (the holes made with it) | 'face' (same size and kind on that face), off: [hole keys left empty],
 *       opts: { series, screw, size, length, headWasher, nutWasher, past, engage, thread, clearance },
 *       items: [{ key, sig, insts: [instance ids, marked `hs`], rel: [matrices in the part's coordinates] }],
 *       repeat?: { source: instance id } }]
 * A set with `repeat` (0.14 MW.557, asm-holeset.js addRepeat) is not a stack of fasteners: it carries copies of one part (the source,
 * joined to the seed hole) to every other matching hole, the copy at hole k placed as the source is placed at the seed, moved by the
 * distance between the two mouths. Its items have one part each (sig 'repeat'), opts are unused. A file with one is assembly version 16.
 */
import * as V from './vec.js';

export const MAX_HOLESETS = 200, MAX_HOLES = 500;
export const holeSetOf = (asm, instId) => (asm.holeSets || []).find((s) => s.items.some((i) => i.insts.includes(instId))) || null;

export function forgetHoleSet(asm, set) {
  asm.holeSets = asm.holeSets.filter((x) => x !== set);
  if (!asm.holeSets.length) delete asm.holeSets;
  for (const i of asm.instances) if (i.hs === set.id) delete i.hs;
}

/** removeInstance: the part with the holes takes its screws with it; a screw removed alone leaves the set. */
export function holeSetDrop(asm, instId) {
  const out = [];
  for (const s of [...(asm.holeSets || [])]) {
    if (s.inst === instId || s.repeat?.source === instId) { const ids = s.items.flatMap((i) => i.insts); forgetHoleSet(asm, s); out.push(...ids); continue; }   // 0.14 MW.557: a repeated part's source takes its copies too
    for (const item of s.items) { const k = item.insts.indexOf(instId); if (k >= 0) { item.insts.splice(k, 1); item.rel.splice(k, 1); item.sig = ''; } }
  }
  return out;
}

export function placeHoleSets(asm, world) {
  if (!asm.holeSets?.length) return;
  const index = new Map(asm.instances.map((i) => [i.id, i]));
  for (const s of asm.holeSets) {
    const on = index.get(s.inst);
    if (!on) continue;
    const W = world.get(on.id) || on.place;
    for (const item of s.items) item.insts.forEach((id, k) => {
      const i = index.get(id);
      if (!i) return;
      const w = V.matMul(W, item.rel[k]);
      world.set(id, w);
      i.place = [...w];
    });
  }
}

const num = (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e9;
const nums = (v, n) => Array.isArray(v) && v.length === n && v.every(num);
const word = (v, n = 200) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, n) : '');

export function readOpts(o) {
  const r = o && typeof o === 'object' ? o : {};
  return {
    series: r.series === 'inch' ? 'inch' : 'metric', screw: word(r.screw, 40) || null, size: word(r.size, 40) || null, length: num(r.length) && r.length > 0 ? r.length : null,
    headWasher: r.headWasher !== false, nutWasher: r.nutWasher !== false, past: num(r.past) ? r.past : 2, engage: num(r.engage) ? r.engage : 1,
    thread: r.thread === true, clearance: num(r.clearance) ? r.clearance : 0.2,
  };
}

/** The hole sets of an untrusted file; marks their parts (`hs`). A set that cannot be read is left out (its parts are plain). */
export function readHoleSets(raw, asm, take, notes = null) {
  if (!Array.isArray(raw)) return [];
  const index = new Map(asm.instances.map((i) => [i.id, i]));
  const used = new Set(), out = [];
  for (const r of raw.slice(0, MAX_HOLESETS)) {
    try {
      if (!index.get(r.inst) || !r.seed || !nums(r.seed.at, 3) || !nums(r.seed.n, 3) || (r.holes !== 'pattern' && r.holes !== 'face') || !Array.isArray(r.items) || r.items.length > MAX_HOLES) throw new Error('bad');
      const mine = new Set();
      const items = r.items.map((i) => {
        if (!i || !Array.isArray(i.insts) || !Array.isArray(i.rel) || i.insts.length !== i.rel.length || i.insts.length > 8 || !i.rel.every((m) => nums(m, 16))) throw new Error('bad');
        for (const id of i.insts) {
          const x = index.get(id);
          if (!x || id === r.inst || x.pat || x.mir || used.has(id) || mine.has(id)) throw new Error('bad');
          mine.add(id);
        }
        return { key: word(i.key), sig: word(i.sig, 600), insts: [...i.insts], rel: i.rel.map((m) => [...m]) };
      });
      const set = { id: take(r.id, /^h\d{1,9}$/), name: word(r.name, 60) || r.id, inst: r.inst, seed: { key: word(r.seed.key), at: [...r.seed.at], n: V.norm(r.seed.n) },
        holes: r.holes, off: (Array.isArray(r.off) ? r.off : []).slice(0, MAX_HOLES).map((k) => word(k)).filter(Boolean), opts: readOpts(r.opts), items };
      if (r.repeat !== undefined) {   // 0.14 MW.557
        const src = r.repeat && typeof r.repeat === 'object' ? index.get(r.repeat.source) : null;
        if (!src || src.id === r.inst || mine.has(src.id) || src.pat || src.mir || src.hs || items.some((i) => i.insts.length !== 1)) throw new Error('bad');
        set.repeat = { source: src.id };
      }
      for (const id of mine) { used.add(id); index.get(id).hs = set.id; }
      out.push(set);
    } catch { if (notes) notes.dropped++; }
  }
  return out;
}
