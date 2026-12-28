/* SPDX-License-Identifier: Apache-2.0 */
/**
 * print-study.js — 0.16 MW.1800: "Infill from study". From the von Mises stress a static study found inside the part, element by
 * element, to stronger regions (MW.647): up to three levels, each a share of the material's yield, the elements over a level
 * grouped where they touch and boxed on the bed. A level or a group that holds less than a typed share of the part's volume is
 * left out, so the peak of a few elements at a support or a sharp corner does not make a region. No page parts; Node-tested
 * (tools/partcraft-test/test-print-study.mjs). The study assumes solid material: this places material, it does not prove strength.
 *
 *   studyPlan({ elements: { centre, size, vm }, yield }, { job, levels, minSize, minShare, targets, others, max })
 *       targets: [{ laid(point) → bed point, within: the body's box on the bed, has(point) → the body holds it }]
 *       → { levels: [{ share, stress, infill, walls, part (share of volume), boxes, why }], regions, peak, merged, dropped }
 */
import { bedBox, joinBoxes } from './print-light.js';

export const LEVELS = Object.freeze([{ share: 25, infill: 30, walls: 3 }, { share: 50, infill: 50, walls: 4 }, { share: 75, infill: 70, walls: 5 }].map(Object.freeze));
export const MIN_SIZE = 4;       // mm: a smaller box is merged into its neighbour or dropped
export const MIN_SHARE = 0.5;    // % of the part's volume a level, and each group of it, must hold
export const MAX_BOXES = 12;

const num = (v, lo, hi, d) => { const n = Number(v); return v !== '' && v !== null && v !== undefined && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };

/** Up to three levels, cleaned and in rising order of their share of yield. */
export function levelsOf(list) {
  const src = Array.isArray(list) && list.length ? list.slice(0, 3) : LEVELS;
  return src.map((l, i) => ({ share: num(l?.share, 1, 200, LEVELS[i].share), infill: num(l?.infill, 0, 100, LEVELS[i].infill), walls: Math.round(num(l?.walls, 1, 20, LEVELS[i].walls)) })).sort((a, b) => a.share - b.share);
}

/** The picked elements as groups that touch: their cubes are laid on a coarse grid and the filled cells flooded. */
export function groupElements(elements, picked) {
  if (!picked.length) return [];
  const { centre: C, size: S } = elements;
  const sizes = picked.map((e) => S[e]).sort((a, b) => a - b);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const e of picked) for (let a = 0; a < 3; a++) { const x = C[3 * e + a]; if (x < lo[a]) lo[a] = x; if (x > hi[a]) hi[a] = x; }
  const cell = Math.max(sizes[sizes.length >> 1] || 1, (hi[0] - lo[0]) / 96, (hi[1] - lo[1]) / 96, (hi[2] - lo[2]) / 96, 1e-3);
  const cells = new Map(), parent = [];
  const find = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  const own = picked.map((e) => {
    const h = S[e] * 0.45, from = [0, 1, 2].map((a) => Math.floor((C[3 * e + a] - h - lo[a]) / cell)), to = [0, 1, 2].map((a) => Math.floor((C[3 * e + a] + h - lo[a]) / cell));
    let first = -1;
    for (let i = from[0]; i <= to[0]; i++) for (let j = from[1]; j <= to[1]; j++) for (let k = from[2]; k <= to[2]; k++) {
      const key = i + ',' + j + ',' + k;
      let n = cells.get(key);
      if (n === undefined) { n = parent.length; parent.push(n); cells.set(key, n); }
      if (first < 0) first = n; else parent[find(n)] = find(first);
    }
    return first;
  });
  for (const [key, n] of cells) {
    const [i, j, k] = key.split(',').map(Number);
    for (const [di, dj, dk] of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) { const m = cells.get((i + di) + ',' + (j + dj) + ',' + (k + dk)); if (m !== undefined) parent[find(m)] = find(n); }
  }
  const groups = new Map();
  picked.forEach((e, i) => { const r = find(own[i]); let g = groups.get(r); if (!g) groups.set(r, g = []); g.push(e); });
  return [...groups.values()];
}

/** The box round a group in part space, as bedBox takes it. */
function partBox({ centre: C, size: S }, group) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const e of group) for (let a = 0; a < 3; a++) { const x = C[3 * e + a], h = S[e] / 2; if (x - h < lo[a]) lo[a] = x - h; if (x + h > hi[a]) hi[a] = x + h; }
  return { c: lo.map((v, a) => (v + hi[a]) / 2), ax: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], h: lo.map((v, a) => (hi[a] - v) / 2) };
}

const gap = (a, b) => Math.hypot(...[0, 1, 2].map((k) => Math.max(0, a.min[k] - b.max[k], b.min[k] - a.max[k])));
const union = (a, b) => ({ min: a.min.map((v, k) => Math.min(v, b.min[k])), max: a.max.map((v, k) => Math.max(v, b.max[k])) });
const longest = (b) => Math.max(...[0, 1, 2].map((k) => b.max[k] - b.min[k]));

/** A box under `min` mm on every side goes into a neighbour no farther than `min`, else it is dropped. */
export function tidyBoxes(list, min) {
  const boxes = list.slice();
  let merged = 0, dropped = 0;
  for (let i = boxes.length - 1; i >= 0; i--) {
    if (longest(boxes[i]) >= min) continue;
    let best = -1;
    for (let j = 0; j < boxes.length; j++) if (j !== i && gap(boxes[i], boxes[j]) <= min && (best < 0 || gap(boxes[i], boxes[j]) < gap(boxes[i], boxes[best]))) best = j;
    if (best >= 0) { boxes[best] = union(boxes[best], boxes[i]); merged++; } else dropped++;
    boxes.splice(i, 1);
  }
  return { boxes, merged, dropped };
}

function regionOfStudy(box, walls, infill) {
  const lo = box.min.map((v) => Math.floor(v * 100 + 1e-6) / 100), hi = box.max.map((v) => Math.ceil(v * 100 - 1e-6) / 100), r2 = (v) => Math.round(v * 100) / 100;
  const z = Math.max(0, lo[2]);
  return { kind: 'box', x: r2((lo[0] + hi[0]) / 2), y: r2((lo[1] + hi[1]) / 2), z, w: r2(Math.max(1, hi[0] - lo[0])), d: r2(Math.max(1, hi[1] - lo[1])), h: r2(Math.max(0.1, hi[2] - z)), walls, infill, study: true };
}

export function studyPlan({ elements, yield: yieldStress }, { job, levels, minSize = MIN_SIZE, minShare = MIN_SHARE, targets = [], max = MAX_BOXES } = {}) {
  const n = elements?.vm?.length || 0, wanted = levelsOf(levels), min = num(minSize, 0, 100, MIN_SIZE), share = num(minShare, 0, 20, MIN_SHARE) / 100;
  const nowWalls = Math.round(num(job?.walls, 1, 20, 2)), nowInfill = num(job?.infill, 0, 100, 15);
  const vol = (e) => elements.size[e] ** 3;
  let total = 0, peak = 0;
  for (let e = 0; e < n; e++) { total += vol(e); if (elements.vm[e] > peak) peak = elements.vm[e]; }
  const out = { levels: [], regions: [], peak, yield: yieldStress, merged: 0, dropped: 0 };
  // first what every level would give, then the room shared out from the strongest down
  const found = wanted.map((l) => {
    const stress = yieldStress * l.share / 100, infill = Math.max(l.infill, nowInfill), walls = Math.max(l.walls, nowWalls);
    const row = { share: l.share, stress, infill, walls, part: 0, boxes: 0, why: null }, list = [];
    const picked = [];
    let over = 0;
    for (let e = 0; e < n; e++) if (elements.vm[e] >= stress) { picked.push(e); over += vol(e); }
    row.part = total ? over / total : 0;
    if (!picked.length) row.why = 'none';
    else if (row.part < share) row.why = 'few';
    else if (infill === nowInfill && walls === nowWalls) row.why = 'already';
    else {
      for (const group of groupElements(elements, picked)) {
        if (group.reduce((s, e) => s + vol(e), 0) < share * total) continue;
        const box = partBox(elements, group);
        for (const t of targets) {
          if (t.has && !t.has(box.c)) continue;
          const b = bedBox(box, t.laid, 0, t.within || null);
          if (b) list.push(b);
        }
      }
      if (!list.length) row.why = 'few';
    }
    return { row, list };
  });
  let room = Math.max(0, Math.min(MAX_BOXES, max));
  for (let i = found.length - 1; i >= 0; i--) {
    const { row, list } = found[i];
    if (!list.length) continue;
    const tidy = tidyBoxes(list, min);
    out.merged += tidy.merged; out.dropped += tidy.dropped;
    if (!tidy.boxes.length) { row.why = 'small'; continue; }
    const keep = found.slice(0, i).filter((f) => f.list.length).length, here = Math.min(room, Math.max(1, room - keep));
    if (here < 1) { row.why = 'room'; continue; }
    const joined = joinBoxes(tidy.boxes, here);
    out.merged += joined.merged;
    row.boxes = joined.boxes.length; room -= row.boxes;
    out.regions.push(...joined.boxes.map((b) => regionOfStudy(b, row.walls, row.infill)));   // strongest first: the first region wins where boxes overlap
  }
  out.levels = found.map((f) => f.row);
  return out;
}
