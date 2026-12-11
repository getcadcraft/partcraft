/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-color.js — a color of its own for a sketch (0.14 MW.162). No DOM. The sketch feature keeps `color: '#rrggbb'`; no key
 * means the usual color. It is for telling sketches apart in the model view and the history: no export carries it, and the file
 * version does not change (an older reader opens the part without it).
 */

/** The eight offered, mid-light so each reads on a light and a dark ground. None is close to the selection orange or to the usual sketch blue. [word key, color] */
export const SWATCHES = [
  ['red', '#d93a3a'], ['olive', '#8a8a10'], ['green', '#2e9e44'], ['teal', '#0f9a9a'],
  ['sky', '#0e92cc'], ['violet', '#8a5cd6'], ['pink', '#d6479b'], ['gray', '#74808f'],
];

/** '#rrggbb' in lower case, or null for anything else. */
export const readColor = (v) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : null);

/** The sketches a color given to `id` goes to: all the sketches selected together when `id` is one of them. */
export function colorTargets(features, id, selected = []) {
  const ids = selected.length > 1 && selected.includes(id) ? selected : [id];
  return features.filter((f) => f.type === 'sketch' && ids.includes(f.id)).map((f) => f.id);
}

/** Give (or, with null, take away) the color of the sketches `ids`. → how many changed; with `dry` nothing is changed. */
export function setColor(features, ids, color, dry = false) {
  const c = color === null ? null : readColor(color);
  if (color !== null && !c) return 0;
  let n = 0;
  for (const f of features) {
    if (f.type !== 'sketch' || !ids.includes(f.id) || (f.color || null) === c) continue;
    n++;
    if (dry) continue;
    if (c) f.color = c; else delete f.color;
  }
  return n;
}
