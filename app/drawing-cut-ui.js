/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-cut-ui.js (0.14 MW.178): the panel of an assembly drawing's section hatches and parts left uncut, on the sheet and on
 * a selected section view. The store is drawing-cut.js.
 */
import * as C from './drawing-cut.js';
import { patternNames } from './drawing-items-draw.js';
import { addedView } from './drawing-model.js';
import { el } from './ui-util.js';
import { t } from './i18n.js';

export function mountDrawingCut({ ctx, bodies = () => [], commitDrawing, renderProps, field, numInput, selectInput, check, btn }) {
  const change = (label, fn) => commitDrawing(label, (d) => { d.cut = d.cut || {}; fn(d.cut, d); C.tidyCut(d); }, { refetch: true });
  const toggled = (list, pid, on) => (on ? [...new Set([...(list || []), pid])] : (list || []).filter((k) => k !== pid));
  const marked = (node, data) => { Object.assign(node.dataset, data); return node; };
  // 0.14 MW.554: a part drawing has bodies where an assembly drawing has parts (the key is the body's id)
  const parts = (d) => { if (!ctx.asm) return bodies().map((b) => ({ pid: b.id, name: b.name, hatch: C.hatchOf(d.cut, b.id, b.place), fastener: false })); const info = ctx.asm.info(d); return info.bom.map((r) => ({ pid: r.pid, name: r.name, hatch: info.hatchFor(r.pid), fastener: !!ctx.asm.scene?.fasteners.includes(r.pid) })); };   // MW.1433: no scene without the assembly

  function hatchForm(d, p) {
    const own = d.cut?.hatch?.[p.pid];
    const set = (patch) => change(t('draw.cut.undo.hatch'), (c) => {
      const h = { angle: p.hatch.angle, spacing: p.hatch.spacing, pattern: p.hatch.pattern, ...patch };
      if (h.pattern === C.PLAIN_PATTERN) delete h.pattern;
      c.hatch = { ...(c.hatch || {}), [p.pid]: h };
    });
    const auto = btn(t('draw.cut.automatic'), () => change(t('draw.cut.undo.hatch'), (c) => { if (c.hatch) delete c.hatch[p.pid]; }), 'pc-btn btn-line btn-xs-cc', { disabled: !own, dataset: { cutAuto: p.pid } });
    return el('div', { className: 'pc-props', dataset: { cutForm: p.pid } },
      ...field(t('draw.item.pattern'), marked(selectInput(patternNames().map((k) => [k, k]), p.hatch.pattern, (v) => set({ pattern: v })), { cutPattern: p.pid })),
      ...field(t('draw.item.angle'), marked(numInput(p.hatch.angle, (v) => set({ angle: v }), { min: -360, max: 360, kind: 'angle' }), { cutAngle: p.pid })),
      ...field(t('draw.cut.spacing'), marked(numInput(p.hatch.spacing, (v) => set({ spacing: v }), { min: C.SPACING_RANGE[0], max: C.SPACING_RANGE[1] }), { cutSpacing: p.pid })),
      el('span', { className: 'k' }, ''), el('span', { className: 'v' }, auto));
  }

  /** The sheet panel's block. */
  function sheetBlock(d) {
    if (!ctx.asm && bodies().length < 2) {   // MW.554: the default kernel keeps one solid
      return el('div', { className: 'pc-block', dataset: { cutBlock: 'one' } }, el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('draw.cut.body_head')), el('p', { className: 'pc-note' }, ctx.regen?.faceBody ? t('draw.cut.one_body') : t('draw.cut.one_solid')));
    }
    const each = check(t(ctx.asm ? 'draw.cut.each' : 'draw.cut.body_each'), !!d.cut?.each, (v) => change(t('draw.cut.undo.each'), (c) => { c.each = v; }));
    const fast = check(t('draw.cut.fasteners'), !!d.cut?.fasteners, (v) => change(t('draw.cut.undo.uncut'), (c) => { c.fasteners = v; }));
    const rows = parts(d).map((p) => {
      const held = !!d.cut?.fasteners && p.fastener;
      const uncut = check(t('draw.cut.uncut'), held || !!d.cut?.uncut?.includes(p.pid), (v) => change(t('draw.cut.undo.uncut'), (c) => { c.uncut = toggled(c.uncut, p.pid, v); }));
      uncut.querySelector('input').disabled = held;
      uncut.dataset.cutUncut = p.pid;
      const open = ctx.drawingState.cutPart === p.pid;
      const words = t(d.cut?.hatch?.[p.pid] ? 'draw.cut.by_hand' : 'draw.cut.auto_words', { angle: p.hatch.angle, spacing: p.hatch.spacing });
      const edit = btn(words, () => { ctx.drawingState.cutPart = open ? null : p.pid; renderProps(); }, 'pc-linkbtn', { dataset: { cutEdit: p.pid } });
      edit.setAttribute('aria-expanded', String(open));
      return el('li', { style: 'display:block', dataset: { cutRow: p.pid } }, el('div', {}, el('strong', {}, p.name), ' ', edit), uncut, open ? hatchForm(d, p) : '');
    });
    return el('div', { className: 'pc-block', dataset: { cutBlock: '1' } },
      el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t(ctx.asm ? 'draw.cut.head' : 'draw.cut.body_head')),
      marked(each, { cutEach: '1' }), ...(ctx.asm ? [marked(fast, { cutFasteners: '1' })] : []),
      el('ul', { className: 'pc-list', style: 'display:block' }, ...rows),
      el('p', { className: 'pc-note' }, t(ctx.asm ? 'draw.cut.note' : 'draw.cut.body_note')));
  }

  /** A selected view that is cut: its own list of uncut parts, or null for a view that is not cut. */
  function viewBlock(d, id) {
    const isCut = id === 'section' || addedView(d, id)?.type === 'section' || (d.breakouts || []).some((b) => b.of === id);
    if (!isCut) return null;
    const own = d.cut?.views?.[id];
    const sw = check(t('draw.cut.view_own'), !!own, (v) => change(t('draw.cut.undo.uncut'), (c) => {
      const all = { ...(c.views || {}) };
      if (v) all[id] = [...(c.uncut || [])]; else delete all[id];
      c.views = all;
    }));
    return el('div', { className: 'pc-block', dataset: { cutViewBlock: id } },
      el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('draw.cut.view_head')),
      marked(sw, { cutViewOwn: '1' }),
      ...(own ? parts(d).map((p) => {
        const held = !!d.cut.fasteners && p.fastener;
        const c = check(p.name, held || own.includes(p.pid), (v) => change(t('draw.cut.undo.uncut'), (cc) => { cc.views = { ...cc.views, [id]: toggled(cc.views[id], p.pid, v) }; }));
        c.querySelector('input').disabled = held;
        return marked(c, { cutViewPart: p.pid });
      }) : []));
  }

  return { sheetBlock, viewBlock };
}
