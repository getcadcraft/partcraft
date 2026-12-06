/* SPDX-License-Identifier: Apache-2.0 */
/**
 * clarify-pc.js: PartCraft's side of "clarify selection" (0.13 MW.12; the list itself is clarify-pick.js, shared with ModelCraft).
 * gather = View3D.pickHits(all) through the selection filter's kinds (a face still counts as a body when only bodies are on);
 * show = light the row and make the nearer faces see-through (View3D.clarifyGhost); pick = what a click on that thing does.
 */
import { mountClarify } from './clarify-pick.js';
import * as P from './part.js';

export function mountClarifyPC({ ST, root, t, selFilter, canUse, bodyOfHit, bodyName, onPick, filterPick, edgeHover }) {
  const view = () => ST.view;
  const r1 = (x) => +x.toFixed(3);
  function gather(x, y) {
    const hits = view().pickHits(x, y, { all: true });
    const on = selFilter.isOn(), out = [], bodies = new Set();
    const bodyItem = (h, d) => {
      const b = bodyOfHit(h), key = b.id || 'c' + b.comp;
      if (bodies.has(key)) return;
      bodies.add(key);
      out.push({ icon: 'box', label: t('clarify.kind.body', { name: bodyName(b) }), hit: h, tris: b.tris, kind: 'body', d });
    };
    for (const { d, hit: h } of hits) {
      if (h.kind === 'face' && !h.inst) {
        if (on && !selFilter.allows('faces')) { bodyItem(h, d); continue; }
        const f = ST.regen?.faces?.[h.face], feat = h.feature ? P.featureById(ST.part, h.feature) : null;
        out.push({ icon: 'square', label: t('clarify.kind.face', { name: f?.name || (h.face !== undefined ? '#' + (h.face + 1) : '') }).trim(), detail: feat?.name || '', hit: h, tris: h.tris, kind: 'face', d });
        const b = bodyOfHit(h);
        if (on ? selFilter.has('bodies') : b.count > 1) bodyItem(h, d);
      } else if (h.kind === 'edge') {
        out.push({ icon: 'slash-lg', label: t('clarify.kind.edge'), hit: h, kind: 'edge', d });
      } else if (h.kind === 'point') {
        out.push({ icon: 'record-circle', label: t('clarify.kind.point'), detail: h.p.map(r1).join(', '), hit: h, kind: 'point', d });
      } else if (h.kind === 'ref') {
        const rf = P.featureById(ST.part, h.id);
        out.push({ icon: 'pencil', label: t('clarify.kind.ref', { name: rf?.name || '' }).trim(), hit: h, kind: 'ref', d });
      } else if (h.kind === 'plane') {
        out.push({ icon: 'layers', label: t('clarify.kind.plane', { name: h.name }), hit: h, kind: 'plane', d });
      }
    }
    return out;
  }
  function show(item, nearer) {
    const v = view(), seen = new Set(), tris = [];
    for (const n of nearer) if (n.tris) for (const k of n.tris) if (!seen.has(k)) { seen.add(k); tris.push(k); }
    v.clarifyGhost(tris);
    const h = item.hit;
    if (item.kind === 'face' || item.kind === 'body') v.setHover({ tris: item.tris });
    else if (item.kind === 'edge') v.setHover(edgeHover(h));
    else if (item.kind === 'point') v.setHover({ kind: 'point', p: h.p });
    else v.setHover(null);
  }
  function clear() { view().clarifyGhost(null); view().setHover(null); }
  function pick(item) {
    const h = item.hit;
    if (item.kind === 'body' || item.kind === 'point') filterPick(h);
    else onPick(h, {});
  }
  const c = mountClarify({ root, t, gather, show, clear, pick, canUse });
  return c;
}
