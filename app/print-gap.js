/* SPDX-License-Identifier: Apache-2.0 */
/**
 * print-gap.js — 0.14 MW.176: the gap ladder (a small print that finds the gap a printer and material need) and the list of
 * gaps that fitted (no DOM; Node-tested). The gap is per side, the same meaning as a modeled thread's Clearance: a round hole
 * is size + 2·gap across, a slot size/2 + 2·gap wide.
 *
 *   gapSteps({ from, to, step })   → { ok, gaps } | { ok: false, why: 'range' | 'many' }
 *   gapLadder(M, opts)             → { ok, objects, mesh, gaps, holes, slots, extent } | { ok: false, why: 'range' | 'many' | 'size' | 'bed' | 'error', extent? }
 *       objects = the plate (holes, slots, raised numbers), a loose pin of `size` with a grip, a tab size/2 thick with a grip:
 *       printer axes (Z up), lying on z = 0 beside each other; print-fit.js's fitFiles() writes them (3MF, STL).
 *   The list: [{ printer, material, gap, at }], newest first, one per printer and material, at most MAX_GAPS.
 *       addGap · removeGap · gapListText (the saved file) · readGapFile (merged into a list, or an Error) · loadGaps · saveGaps
 */
import { printCheck } from './print3d.js';
import { FIT_DEFAULTS, textSolid, meshOut, mergeMeshes } from './print-fit.js';
import { t } from './i18n.js';

export const GAP_DEFAULTS = Object.freeze({ from: 0.05, to: 0.4, step: 0.05, size: 8, height: 4, bed: FIT_DEFAULTS.bed });
export const MAX_STEPS = 12;
export const MAX_GAP = 2;
export const MAX_GAPS = 50;
export const GAP_KEY = 'partcraft.gaps';
const SEG = 128;   // a multiple of 4: the corners lie on the two axes, so a hole measures its diameter across
const WALL = 2.5, EDGE = 2, BESIDE = 4;

const round6 = (v) => Math.round(v * 1e6) / 1e6;
const finite = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

export function gapSteps({ from = GAP_DEFAULTS.from, to = GAP_DEFAULTS.to, step = GAP_DEFAULTS.step } = {}) {
  if (!(finite(from, 0, MAX_GAP) && finite(to, 0, MAX_GAP) && finite(step, 0.01, MAX_GAP) && to >= from)) return { ok: false, why: 'range' };
  const n = Math.floor((to - from) / step + 1e-6) + 1;
  if (n > MAX_STEPS) return { ok: false, why: 'many', n };
  return { ok: true, gaps: Array.from({ length: n }, (_, i) => round6(from + i * step)) };
}
/** "0.20"; a third decimal only when the number has one. */
export const gapLabel = (g) => (Math.abs(g * 100 - Math.round(g * 100)) < 1e-6 ? Number(g).toFixed(2) : Number(g).toFixed(3));

export function gapLadder(M, opts = {}) {
  const { size = GAP_DEFAULTS.size, height = GAP_DEFAULTS.height, bed = GAP_DEFAULTS.bed, digit = FIT_DEFAULTS.digit, raise = FIT_DEFAULTS.raise } = opts;
  const st = gapSteps(opts);
  if (!st.ok) return st;
  if (!(finite(size, 4, 40) && finite(height, 2, 20))) return { ok: false, why: 'size' };
  const gaps = st.gaps, maxGap = gaps[gaps.length - 1];
  const made = [];
  const keep = (m) => { made.push(m); return m; };
  try {
    const texts = gaps.map((g) => textSolid(M, gapLabel(g), digit, height - 0.2, height + raise));
    for (const x of texts) keep(x.m);
    const labelW = Math.max(...texts.map((x) => x.w)), textH = texts[0].h;
    const pitch = Math.max(size + 2 * maxGap, labelW) + WALL;
    const width = 2 * EDGE + pitch * gaps.length;
    // from the front edge: the numbers, the row of holes, the row of slots
    const textY = EDGE;
    const holeY = textY + textH + WALL / 2 + size / 2 + maxGap;
    const slotY = holeY + size / 2 + maxGap + WALL + size / 4 + maxGap;
    const depth = slotY + size / 4 + maxGap + EDGE + 0.5;
    // the pin and the tab, behind the plate
    const grip = size + 6, gripH = 3, reach = height + 4;
    const extent = [Math.max(width, 2 * grip + BESIDE), depth + BESIDE + grip, Math.max(height + raise, gripH + reach)];
    if (!(extent[0] <= bed[0] && extent[1] <= bed[1] && extent[2] <= (bed[2] ?? Infinity))) return { ok: false, why: 'bed', extent };

    const slab = keep(M.Manifold.cube([width, depth, height]));
    const cuts = [], holes = [], slots = [];
    gaps.forEach((g, i) => {
      const x = EDGE + pitch * (i + 0.5), d = round6(size + 2 * g), w = round6(size / 2 + 2 * g), l = round6(size + 2 * g);
      const round = keep(M.Manifold.cylinder(height + 2, d / 2, d / 2, SEG));
      cuts.push(keep(round.translate([x, holeY, -1])));
      const box = keep(M.Manifold.cube([l, w, height + 2]));
      cuts.push(keep(box.translate([x - l / 2, slotY - w / 2, -1])));
      holes.push({ gap: g, d, x, y: holeY });
      slots.push({ gap: g, w, l, x, y: slotY });
    });
    let plate = slab;
    for (const c of cuts) plate = keep(plate.subtract(c));
    texts.forEach((tx, i) => {
      const x = EDGE + pitch * (i + 0.5) - tx.w / 2;
      plate = keep(plate.add(keep(tx.m.translate([x + tx.sw / 2, textY + tx.sw / 2, 0]))));
    });

    const y0 = depth + BESIDE;
    const knob = keep(M.Manifold.cylinder(gripH, grip / 2, grip / 2, SEG));
    const shaft = keep(M.Manifold.cylinder(reach + 0.5, size / 2, size / 2, SEG));
    const pin = keep(keep(knob.add(keep(shaft.translate([0, 0, gripH - 0.5])))).translate([grip / 2, y0 + grip / 2, 0]));
    const bar = keep(M.Manifold.cube([grip, size / 2 + 4, gripH]));
    const blade = keep(M.Manifold.cube([size, size / 2, reach + 0.5]));
    const tab = keep(keep(bar.add(keep(blade.translate([(grip - size) / 2, 2, gripH - 0.5])))).translate([grip + BESIDE, y0, 0]));

    const objects = [['plate', plate], ['pin', pin], ['tab', tab]].map(([kind, man], i) => {
      const mesh = meshOut(man);
      if (man.status() !== 'NoError' || !printCheck(mesh).ok) throw new Error('open');   // i18n-ignore: caught below, said as why: 'error'
      return { kind, index: i + 1, name: t('pgap.obj.' + kind), mesh };
    });
    return { ok: true, objects, mesh: mergeMeshes(objects.map((o) => o.mesh)), gaps, size, height, holes, slots, extent };
  } catch {
    return { ok: false, why: 'error' };
  } finally {
    for (const m of made) m.delete?.();
  }
}

// ---------------------------------------------------------------- the remembered list

const clean = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 60);
const pair = (e) => e.printer.toLowerCase() + '\u0000' + e.material.toLowerCase();

/** One entry of untrusted input, or null. */
export function cleanGap(e) {
  if (!e || typeof e !== 'object') return null;
  const printer = clean(e.printer), material = clean(e.material);
  if (!printer || !material || !finite(e.gap, 0, MAX_GAP)) return null;
  return { printer, material, gap: e.gap, at: /^\d{4}-\d\d-\d\d[0-9T:.Z+-]{0,20}$/.test(e.at) ? e.at : '' };
}
/** Newest first, one per printer and material (the newest), at most MAX_GAPS. Entries of the same time keep their order. */
export function cleanGaps(list) {
  const seen = new Set(), out = [];
  const all = (Array.isArray(list) ? list.slice(0, 1000) : []).map(cleanGap).filter(Boolean);
  all.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  for (const e of all) {
    if (seen.has(pair(e))) continue;
    seen.add(pair(e)); out.push(e);
    if (out.length === MAX_GAPS) break;
  }
  return out;
}
/** The list with this answer on top (it replaces an older one for the same printer and material); null when the entry is not complete. */
export function addGap(list, entry) {
  const e = cleanGap(entry);
  if (!e) return null;
  return [e, ...cleanGaps(list).filter((x) => pair(x) !== pair(e))].slice(0, MAX_GAPS);
}
export const removeGap = (list, entry) => cleanGaps(list).filter((x) => pair(x) !== pair(entry));

export const gapListText = (list) => JSON.stringify({ format: 'partcraft-gaps', version: 1, gaps: cleanGaps(list) }, null, 1) + '\n';
/** A saved file merged into the list (for the same printer and material the newer answer stays) → { list, n } or an Error with words. */
export function readGapFile(text, list = []) {
  let j = null;
  if (typeof text === 'string' && text.length <= 200000) { try { j = JSON.parse(text); } catch { /* said below */ } }
  if (!j || j.format !== 'partcraft-gaps' || !Array.isArray(j.gaps)) throw new Error(t('pgap.file.bad'));
  const got = cleanGaps(j.gaps);
  if (!got.length) throw new Error(t('pgap.file.empty'));
  return { list: cleanGaps([...got, ...cleanGaps(list)]), n: got.length };
}

/** From the browser's storage: { gaps, last } (last = the settings of the ladder downloaded last). */
export function loadGaps(storage = globalThis.localStorage) {
  try {
    const v = JSON.parse(storage.getItem(GAP_KEY) || '{}'), l = v.last;
    return { gaps: cleanGaps(v.gaps), last: l && gapSteps(l).ok && finite(l.size, 4, 40) && finite(l.height, 2, 20) ? { from: l.from, to: l.to, step: l.step, size: l.size, height: l.height } : null };
  } catch { return { gaps: [], last: null }; }
}
/** → false when the browser keeps nothing (a private window, storage off). */
export function saveGaps({ gaps, last }, storage = globalThis.localStorage) {
  try { storage.setItem(GAP_KEY, JSON.stringify({ gaps: cleanGaps(gaps), ...(last ? { last } : {}) })); return true; } catch { return false; }
}
