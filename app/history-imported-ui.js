/* SPDX-License-Identifier: Apache-2.0 */
/**
 * history-imported-ui.js — the "Imported history" group of the history tree (history-imported.js): read-only steps, their
 * panel, the selected sketch drawn in the model, Copy, and Use in a new sketch.
 *
 *   mountImported(ctx) → { treeLis(), panel(), lines(color), sketch(), copy(), use() }
 *   Selection: ST.sel = { kind: 'imported', i }    (i = the step's number in part.imported.steps)
 */
import * as P from './part.js';
import * as V from './vec.js';
import * as S from './sketch.js';
import * as C from './clipboard.js';
import { el } from './ui-util.js';
import { t } from './i18n.js';

export function mountImported(ctx) {
  const { ST, commit, built, status, renderAll, renderTree, focusNode } = ctx;
  let open = true;

  const step = () => (ST.sel?.kind === 'imported' ? ST.part.imported?.steps[ST.sel.i] || null : null);
  /** The selected step's read sketch, or null. */
  const sketch = () => { const s = step(); return s && s.sketch !== null ? ST.part.imported.sketches[s.sketch] || null : null; };
  const frameOf = (plane) => (plane.kind === 'base' ? V.BASE_PLANES[plane.name] : V.frameFor(plane.n, plane.o));

  function select(i) {
    if (ST.mode !== 'model') return;
    ST.sel = { kind: 'imported', i }; ST.pick = null; ST.multi = []; ST.hsel = [];
    ST.view.setHighlight(null); ST.view.setPlaneState(null, null);
    renderAll();
    focusNode(`.pc-node[data-imported="${i}"]`);
  }

  function treeLis() {
    const h = ST.part.imported;
    if (!h) return [];
    // i18n-ignore: icon class names
    const head = el('button', { type: 'button', role: 'treeitem', className: 'pc-node', dataset: { importedFolder: '1' }, 'aria-expanded': String(open), title: t('imported.folder_note'), onclick: () => { open = !open; renderTree(); focusNode('[data-imported-folder]'); } },
      el('i', { className: 'bi bi-clock-history', 'aria-hidden': 'true' }), el('span', { className: 'pc-node-name' }, t('imported.folder')), el('span', { className: 'pc-node-val' }, String(h.steps.length)),
      el('span', { className: 'pc-node-flag' }, el('i', { className: 'bi bi-chevron-' + (open ? 'down' : 'up'), 'aria-hidden': 'true' })));
    const kids = el('ul', { role: 'group', className: 'pc-fgroup', hidden: !open }, ...h.steps.map((s, i) => {
      const isSketch = s.type === 'Sketch';
      // i18n-ignore: icon class names
      return el('li', { role: 'none' }, el('button', { type: 'button', role: 'treeitem', className: 'pc-node', dataset: { imported: String(i) }, title: s.dims.join(', ') || s.type, 'aria-selected': String(ST.sel?.kind === 'imported' && ST.sel.i === i), onclick: () => select(i) },
        el('i', { className: 'bi bi-' + (isSketch ? 'vector-pen' : 'box'), 'aria-hidden': 'true' }), el('span', { className: 'pc-node-name' }, s.name),
        el('span', { className: 'pc-node-val' }, isSketch && s.sketch === null ? t('imported.not_read') : s.dims[0] || ''), el('span')));
    }));
    return [el('li', { role: 'none', className: 'pc-folder-li' }, head, kids), el('li', { role: 'none', className: 'pc-tree-sep' })];
  }

  function panel() {
    const s = step();
    if (!s) return null;
    const sk = sketch();
    const nodes = [];
    if (sk) {
      const curves = sk.sketch.entities.filter((e) => e.type !== 'point').length;
      const plane = sk.plane.kind === 'base' ? V.PLANE_NAMES[sk.plane.name] : t('imported.plane_own');
      nodes.push(el('p', { className: 'pc-note' }, t('imported.sketch_note', { n: curves, plane })));
    } else nodes.push(el('p', { className: 'pc-note' }, s.type === 'Sketch' ? t('imported.sketch_missing') : t('imported.step_note', { type: s.type })));
    if (s.dims.length) nodes.push(el('h3', { className: 'pc-h' }, t('imported.dims')), el('ul', { dataset: { importedDims: '' } }, ...s.dims.map((d) => el('li', {}, d))));
    if (sk) {
      nodes.push(el('div', { className: 'pc-actions' },
        el('button', { type: 'button', className: 'pc-btn btn-plot btn-xs-cc is-primary', dataset: { importedUse: '' }, onclick: () => use() }, t('imported.use')),
        el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { importedCopy: '' }, onclick: () => copy() }, t('imported.copy'))));
    }
    return { head: s.name, nodes };
  }

  /** The selected sketch as lines in the model. */
  function lines(color) {
    const s = sketch();
    if (!s) return [];
    const F = frameOf(s.plane), sk = s.sketch, W = (p) => V.toWorld(F, p[0], p[1]);
    const out = [];
    for (const e of sk.entities) {
      let pts = null;
      if (e.type === 'line') pts = [S.pointXY(sk, e.p1), S.pointXY(sk, e.p2)];
      else if (e.type === 'circle') { pts = S.tessCircle(S.pointXY(sk, e.c), e.r, 64); pts.push(pts[0]); }
      else if (e.type === 'arc') pts = S.tessArc(sk, e, 64);
      if (pts) out.push({ pts: pts.map(W), dashed: !!e.construction, color, nopick: true });
    }
    return out;
  }

  /** Puts the sketch on the clipboard, to paste into any sketch. */
  function copy() {
    const s = sketch();
    if (!s) return;
    const clip = C.copySketch(s.sketch, s.sketch.entities.map((e) => e.id));
    if (!clip) return;
    ctx.setClip(clip);
    renderAll();
    status(t('imported.copied', { name: s.name }), true);
  }

  async function use() {
    const s = sketch();
    if (!s || ST.mode !== 'model') return;
    const f = commit(t('imported.undo_use'), () => {
      const made = P.addFeature(ST.part, 'sketch', { plane: { ...s.plane }, sketch: S.clone(s.sketch) });
      if (!ST.part.features.some((g) => g !== made && g.name === s.name)) made.name = s.name.slice(0, 60);
      return made;
    });
    ST.sel = { kind: 'feature', id: f.id };
    renderAll();
    status(t('imported.used', { name: s.name, made: f.name }), true);
    await built();
  }

  return { treeLis, panel, lines, sketch, copy, use };
}
