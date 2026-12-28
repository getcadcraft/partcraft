/* SPDX-License-Identifier: Apache-2.0 */
/**
 * loft-openings-ui.js — 0.16 MW.1771: the Loft panel's part for sections with openings: how many are carried through, and, for two
 * or more, which loop of each section makes which opening. The choice is kept on the feature only once it differs from the
 * pairing by position (loft-openings.js).
 */
import { t } from './i18n.js';
import * as V from './vec.js';
import { profileCurves } from './brep.js';
import { nestLoops, loopCentre, autoPairing, pairingFor } from './loft-openings.js';

/** Each section's outline centre and openings, or null while they cannot be paired (a section without, a face, a point). */
function sectionsOf(f, before) {
  const out = [];
  for (const s of f.sections) {
    const g = s.sketch && before(f).find((q) => q.id === s.sketch);
    if (!g) return null;
    if (g.type !== 'sketch') { out.push({ name: g.name, centre: [0, 0], holes: [] }); continue; }
    let pc;
    try { pc = profileCurves(g.sketch); } catch { return null; }
    if (pc.error || !pc.loops.length) return null;
    const polys = pc.loops.map((l) => l.poly), nest = nestLoops(polys);
    if (nest.code) return null;
    out.push({ name: g.name, centre: loopCentre(polys[nest.outer]), holes: nest.holes.map((i) => loopCentre(polys[i])) });
  }
  return out;
}

export function openingsBlock(host, f, { before, set }) {
  const { el } = host;
  const secs = f.sections.length > 1 && sectionsOf(f, before);
  const n = secs ? secs[0].holes.length : 0;
  if (!n || secs.some((s) => s.holes.length !== n)) return null;
  const pairing = pairingFor(f.holes, secs);
  const nodes = [el('p', { className: 'pc-note', dataset: { loftOpenings: String(n) } }, t(n === 1 ? 'ui.design.loft.open_one' : 'ui.design.loft.open_many', { n }))];
  if (n > 1) {
    const label = (s, i) => t('ui.design.loft.open_loop', { x: V.fmt(s.holes[i][0], 2), y: V.fmt(s.holes[i][1], 2) });
    const swap = (k, at, to) => set(f, t('ui.design.loft.open_undo'), (g) => {
      const next = pairing.map((o) => o.slice()), other = next.findIndex((o) => o[at] === to);
      [next[k][at], next[other][at]] = [next[other][at], next[k][at]];
      if (JSON.stringify(next) === JSON.stringify(autoPairing(secs))) delete g.holes; else g.holes = next;
    });
    nodes.push(el('p', { className: 'pc-props-sub' }, t('ui.design.loft.open_title')));
    pairing.forEach((opening, k) => {
      const grid = [];
      secs.forEach((s, at) => {
        const sel = host.selectInput(s.holes.map((_, i) => [String(i), label(s, i)]), String(opening[at]), (v) => swap(k, at, +v));
        sel.dataset.loftOpening = `${k}:${at}`;
        sel.setAttribute('aria-label', t('ui.design.loft.open_pick', { n: k + 1, name: s.name }));
        grid.push(...host.field(s.name, sel));
      });
      nodes.push(el('p', { className: 'pc-muted' }, t('ui.design.loft.open_item', { n: k + 1 })), el('div', { className: 'pc-props' }, ...grid));
    });
  }
  if (f.rails?.length || (!f.closed && (f.startCond || f.endCond))) nodes.push(el('p', { className: 'pc-note' }, t('ui.design.loft.open_outside')));
  return el('div', { className: 'pc-block', dataset: { loftOpeningsBlock: '' } }, ...nodes);
}
