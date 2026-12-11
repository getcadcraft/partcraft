/* SPDX-License-Identifier: Apache-2.0 */
/**
 * refpic-file.js: how the part file keeps reference pictures (0.14 MW.206). DOM-free; the geometry is ./refpic.js (lib/refpic).
 *
 *   part.refpics    = [ { id, img, name, iw, ih, plane, cx, cy, width, angle, flipH, flipV, opacity, locked, hidden } ]   where each lies
 *   part.refpicData = [ { id, data } ]   the pictures themselves (data: URLs), named by `img`
 *
 * The two are apart because undo keeps one chunk per list element (part.js HISTORY_SPEC): moving or fading a picture then costs a few
 * hundred bytes a step instead of the picture's megabytes. Pictures are never part of the solid, a drawing or an export. A file with
 * pictures says version 9 (part.js fileVersion), so a released PartCraft refuses it and does not drop them without a word.
 */
import * as R from './refpic.js';

export const usesRefPics = (part) => !!(part.refpics && part.refpics.length);

/** The part's pictures as lib/refpic wants them: each with its `data` (and `img`, the name of that data). */
export function picsOf(part) {
  const data = new Map((part.refpicData || []).map((d) => [d.id, d.data]));
  return (part.refpics || []).map((p) => ({ ...p, data: data.get(p.img) }));
}

/** Put a list from picsOf() (changed) back into the part; data nobody names is left out, an empty list removes both keys. */
export function setPics(part, pics) {
  if (!pics.length) { delete part.refpics; delete part.refpicData; return; }
  const data = new Map();
  part.refpics = pics.map(({ data: d, ...rest }) => { data.set(rest.img, d); return rest; });
  part.refpicData = [...data].map(([id, d]) => ({ id, data: d }));
}

const IMG_ID = /^[A-Za-z0-9_-]{1,32}$/;
let lastDropped = 0;
/** How many pictures the last file read left out (once: the panel says it in words). */
export const takeDropped = () => { const n = lastDropped; lastDropped = 0; return n; };

/** An untrusted file's two lists -> { refpics, refpicData, dropped } (what lib/refpic cleanPics will not take is left out). */
export function readRefPics(rawPics, rawData) {
  const data = new Map();
  if (Array.isArray(rawData)) for (const d of rawData.slice(0, R.MAX_PICS * 2)) if (d && IMG_ID.test(d.id) && typeof d.data === 'string') data.set(d.id, d.data);
  const list = Array.isArray(rawPics) ? rawPics : [];
  const seen = new Set(), imgOf = new Map();
  const joined = [];
  let bad = 0;
  for (const p of list) {
    if (!p || typeof p !== 'object' || seen.has(p.id) || !IMG_ID.test(p.img) || !data.has(p.img)) { bad++; continue; }
    seen.add(p.id); imgOf.set(p.id, p.img);
    joined.push({ ...p, data: data.get(p.img) });
  }
  const r = R.cleanPics(joined);
  const out = {};
  setPics(out, r.pics.map((p) => ({ ...p, img: imgOf.get(p.id) })));
  lastDropped = bad + r.dropped.length;
  return { refpics: out.refpics || null, refpicData: out.refpicData || null, dropped: lastDropped };
}
