/* SPDX-License-Identifier: Apache-2.0 */
/**
 * refs-repick-ui.js — MW.946: the list "References to re-pick" under the model tree. A step's face or edge that is no longer
 * there is listed with what could take its place; choosing one puts it into the step (one undo step). Hidden when none is lost.
 */
import { t } from './i18n.js';
import { lostRefs, rePicked, applyStamps } from './lineage.js';
import { namer } from './topo-names.js';
import { findEdge, findFace } from './brep.js';

const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) { if (k === 'className') e.className = v; else e.setAttribute(k, v); }
  e.append(...kids.filter((x) => x !== null && x !== undefined));
  return e;
};
const num = (v) => String(+v.toFixed(2));

export function mountRepick({ ST, tree, commit, selectFeature }) {
  const box = h('div', { className: 'pc-repick', 'data-repick': '', role: 'region', 'aria-label': t('ui.repick.title') });
  box.hidden = true;
  tree.after(box);
  let open = true;

  const gone = (name) => !ST.part.features.some((f) => name.startsWith(f.id + '.'));
  const label = (say, ref, point = false) => {
    const faces = ref.faces || [ref.name];
    const lines = ref.lines || [ref.line];
    const words = faces.map((n, i) => (lines[i] ? t('ui.repick.piece', { face: say(n), by: [...new Set(lines[i].split('/').slice(1).filter((s) => !s.startsWith('#')).map((s) => (gone(s) ? t('ui.repick.gone_step') : say(s))))].join(', ') }) : say(n))).join(' | ');
    return point ? t('ui.repick.at', { what: words, x: num(ref.at[0]), y: num(ref.at[1]), z: num(ref.at[2]) }) : words;
  };

  function show(kind, ref) {
    const r = ST.regen;
    if (!ref || !r) { ST.view.setHighlight(null); return; }
    if (kind === 'edge') { const i = findEdge(r.edges || [], ref); ST.view.setHighlight(i >= 0 ? { kind: 'edge', a: r.edges[i].a, b: r.edges[i].b } : null); return; }
    const i = findFace(r.faces || [], ref), tris = [];
    if (i >= 0) r.mesh?.triFace?.forEach((f, k) => { if (f === i) tris.push(k); });
    ST.view.setHighlight(tris.length ? { tris } : null);
  }

  function choose(item, candidate) {
    ST.view.setHighlight(null);
    commit(t('ui.repick.undo'), () => {
      const i = ST.part.features.findIndex((f) => f.id === item.feature);
      const g = i >= 0 && rePicked(ST.part.features[i], item, candidate);
      if (g) Object.assign(ST.part.features[i], g);
    });
  }

  function render() {
    // a new pick learns which piece of a split face it is on, from the rebuild that used it
    if (ST.regen?.results) applyStamps(ST.part, ST.regen.results);
    const list = ST.mode === 'assembly' || ST.mode === 'sketch' ? [] : lostRefs(ST.part, ST.regen);
    box.hidden = !list.length;
    box.replaceChildren();
    if (!list.length) return;
    const say = namer(ST.part);
    const head = h('button', { type: 'button', className: 'pc-repick-head', 'aria-expanded': String(open), 'data-repick-head': '' },
      h('span', { className: 'pc-repick-title' }, t('ui.repick.title')), h('span', { className: 'pc-repick-n' }, String(list.length)),
      h('i', { className: 'bi ' + (open ? 'bi-chevron-down' : 'bi-chevron-up'), 'aria-hidden': 'true' }));
    head.addEventListener('click', () => { open = !open; render(); });
    box.append(head);
    if (!open) return;
    box.append(h('p', { className: 'pc-note' }, t('ui.repick.note')));
    for (const item of list) {
      const f = ST.part.features.find((x) => x.id === item.feature);
      const name = h('button', { type: 'button', className: 'pc-repick-feature', 'data-repick-feature': item.feature }, f?.name || item.feature);
      name.addEventListener('click', () => selectFeature(item.feature));
      const row = h('div', { className: 'pc-repick-row', 'data-repick-row': item.kind }, name,
        h('span', { className: 'pc-repick-lost' }, t(item.kind === 'edge' ? 'ui.repick.lost_edge' : 'ui.repick.lost_face', { what: label(say, item.ref) })));
      const words = item.candidates.map((c) => label(say, c));
      item.candidates.forEach((c, k) => {
        const b = h('button', { type: 'button', className: 'pc-btn pc-btn-sm btn-line btn-xs-cc pc-repick-cand', 'data-repick-cand': String(k) },
          words.indexOf(words[k]) !== words.lastIndexOf(words[k]) ? label(say, c, true) : words[k]);
        b.addEventListener('mouseenter', () => show(item.kind, c));
        b.addEventListener('focus', () => show(item.kind, c));
        b.addEventListener('mouseleave', () => ST.view.setHighlight(null));
        b.addEventListener('click', () => choose(item, c));
        row.append(b);
      });
      if (!item.candidates.length) row.append(h('span', { className: 'pc-note' }, t('ui.repick.none')));
      box.append(row);
    }
  }
  return { render };
}
