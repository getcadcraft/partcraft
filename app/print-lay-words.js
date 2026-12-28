/* SPDX-License-Identifier: Apache-2.0 */
/**
 * print-lay-words.js: the words for one way to lie on the bed, and the small list to choose another of a part's ranked
 * ways (Lay all down: parts for printing, and Each body on its own in Check for 3D printing). The words are Lay it down's.
 *
 *   wayTexts(t, ways, num) → [string], one per way, in the ways' order
 *   wayPicker({ el, t, num, ways, down, label, choose(down) }) → { select, words }   `down` is the way it lies now
 */
import { wayOf } from './print-orient.js';

export function faceWords(t, w, n) {
  if (!w.side) return t(w.large ? 'app.print3d.lay.on.slant_large' : 'app.print3d.lay.on.slant', { n });
  const kind = w.large ? 'large' : w.onBed > 0.5 ? 'face' : 'side';
  return t('app.print3d.lay.' + kind + '.' + w.side);
}

export function wayTexts(t, ways, num) {
  let slant = 0;
  return ways.map((w) => t('app.print3d.lay.row', { face: faceWords(t, w, w.side ? 0 : ++slant), s: num(w.support / 100, 2), h: num(w.height), w: num(w.footprint[0]), d: num(w.footprint[1]) }));
}

export function wayPicker({ el, t, num, ways, down, label, choose }) {
  const texts = wayTexts(t, ways, num), now = wayOf(ways, down), at = now ? ways.indexOf(now) : -1;
  let slant = 0;
  const select = el('select', { className: 'pc-select', 'aria-label': label },
    ...(at < 0 ? [el('option', { value: '-1', selected: true }, t('mw1437.other_way'))] : []),
    ...ways.map((w, i) => el('option', { value: String(i), selected: i === at }, faceWords(t, w, w.side ? 0 : ++slant))));
  select.addEventListener('change', () => { const w = ways[Number(select.value)]; if (w) choose(w.down); });
  return { select, words: at < 0 ? '' : texts[at] };
}
