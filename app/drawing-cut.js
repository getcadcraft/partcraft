/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-cut.js (0.14 MW.178): what a section of an assembly drawing does to each part — its hatch, and whether it is cut
 * at all. DOM-free; the geometry is drawing.js, the panel drawing-cut-ui.js.
 *
 *   drawing.cut = {                  absent on a drawing saved before this: every part cut and hatched alike, as then
 *     each?: true                    every part has a hatch of its own, by its place in the parts list
 *     fasteners?: true               standard screws, nuts and washers are left uncut
 *     uncut?: [part id…]             parts left uncut in every section
 *     views?: { view id: [part id…] }          a section with its own list instead of `uncut`
 *     hatch?: { part id: { pattern?, angle, spacing } }   chosen by hand (spacing: paper mm between the lines)
 *   }
 *
 * The automatic table: 45°, 135°, 30°, 120°, 60°, 150°, then the same with the spacing times 1.5, then times 2.25, then
 * round again. No random numbers: the same part has the same hatch in every section, today and after a reload.
 */
export const HATCH_ANGLES = [45, 135, 30, 120, 60, 150];
export const HATCH_SPACING = 2.5;   // paper mm: what every section used before
export const PLAIN_PATTERN = 'ANSI31';   // plain parallel lines
export const SPACING_RANGE = [0.5, 50];

export function autoHatch(place) {
  const i = Number.isInteger(place) && place > 0 ? place - 1 : 0;
  return { angle: HATCH_ANGLES[i % 6], spacing: HATCH_SPACING * 1.5 ** (Math.floor(i / 6) % 3), pattern: PLAIN_PATTERN };
}

/** The hatch of a part: by hand, else automatic, else as before this. */
export function hatchOf(cut, pid, place) {
  const own = cut?.hatch?.[pid];
  if (own) return { pattern: PLAIN_PATTERN, ...own };
  return cut?.each ? autoHatch(place) : { angle: 45, spacing: HATCH_SPACING, pattern: PLAIN_PATTERN };
}

/** The part ids a section view leaves uncut. `fastenerIds`: the parts the assembly knows as standard fasteners. */
export function uncutFor(cut, viewId, fastenerIds = []) {
  if (!cut) return new Set();
  return new Set([...(cut.views?.[viewId] ?? cut.uncut ?? []), ...(cut.fasteners ? fastenerIds : [])]);
}

/** What the section geometry depends on (hatch choices only change the drawing of it). */
export const cutKey = (cut) => (cut ? [true, !!cut.fasteners, cut.uncut || [], cut.views || {}] : false);

/** Keep drawing.cut free of empty lists. An empty cut object stays: it says the parts are hatched one by one. */
export function tidyCut(d) {
  const c = d.cut;
  if (!c) return;
  for (const k of ['each', 'fasteners']) if (!c[k]) delete c[k];
  if (c.uncut && !c.uncut.length) delete c.uncut;
  for (const k of ['views', 'hatch']) if (c[k] && !Object.keys(c[k]).length) delete c[k];
  if (!Object.keys(c).length) delete d.cut;
}

const KEY = /^[A-Za-z0-9_-]{1,40}$/;
const VIEW = /^(section|detail|front|top|right|iso|v[1-9]\d{0,4})$/;
const MAX_PARTS = 2000;
const ids = (v) => (Array.isArray(v) ? [...new Set(v.filter((k) => typeof k === 'string' && KEY.test(k)))].slice(0, MAX_PARTS) : []);

/** drawing.cut of a file → a clean copy or null. Never a reason to refuse the file. */
export function readCut(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};
  if (raw.each === true) out.each = true;
  if (raw.fasteners === true) out.fasteners = true;
  const uncut = ids(raw.uncut);
  if (uncut.length) out.uncut = uncut;
  const views = {};
  for (const [k, v] of Object.entries(raw.views || {}).slice(0, 80)) if (VIEW.test(k) && Array.isArray(v)) views[k] = ids(v);
  if (Object.keys(views).length) out.views = views;
  const hatch = {};
  for (const [k, h] of Object.entries(raw.hatch || {}).slice(0, MAX_PARTS)) {
    if (!KEY.test(k) || !h || typeof h !== 'object' || !Number.isFinite(h.angle) || Math.abs(h.angle) > 360 || !Number.isFinite(h.spacing) || h.spacing < SPACING_RANGE[0] || h.spacing > SPACING_RANGE[1]) continue;
    hatch[k] = { angle: h.angle, spacing: h.spacing, ...(typeof h.pattern === 'string' && /^[A-Z0-9_-]{1,31}$/.test(h.pattern) && h.pattern !== PLAIN_PATTERN ? { pattern: h.pattern } : {}) };
  }
  if (Object.keys(hatch).length) out.hatch = hatch;
  return Object.keys(out).length ? out : null;
}

/** Boundary segments [[x1,y1,x2,y2]…] (any order) → closed loops [[x,y,x,y…]…] for the pattern hatcher. */
export function loopsOfSegs(segs) {
  const key = (x, y) => Math.round(x * 1e5) + ',' + Math.round(y * 1e5);
  const at = new Map();
  segs.forEach((s, i) => { for (const e of [0, 2]) { const k = key(s[e], s[e + 1]); if (!at.has(k)) at.set(k, []); at.get(k).push([i, e]); } });
  const used = new Uint8Array(segs.length), loops = [];
  for (let first = 0; first < segs.length; first++) {
    if (used[first]) continue;
    used[first] = 1;
    const start = key(segs[first][0], segs[first][1]), loop = [segs[first][0], segs[first][1]];
    let x = segs[first][2], y = segs[first][3];
    while (key(x, y) !== start) {
      const next = (at.get(key(x, y)) || []).find(([i]) => !used[i]);
      if (!next) break;
      used[next[0]] = 1;
      loop.push(x, y);
      const o = next[1] ? 0 : 2;
      x = segs[next[0]][o]; y = segs[next[0]][o + 1];
    }
    if (loop.length >= 6) loops.push(loop);
  }
  return loops;
}
