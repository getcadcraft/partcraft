/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-form-ui.js — 0.16 MW.1504: the Form of a placed part in the instance panel of an assembly: the fields of the part's parameter
 * form (param-form-fields.js), holding this placement's values (asm-config.js setFormValue). Each change is one undo step; a slider
 * previews like the Form card (at most every 250 ms, on release once a build takes over half a second).
 *
 *   createAsmForm({ ST, el, commitAsm, rebuildAsm, asmBuilt, status, instById, highlightAsm, renderAll }) → { nodes(instance) }
 *   While a preview is held, ST.asmFormDrag is set and the instance panel is not redrawn (the slider stays under the pointer).
 */
import * as CFG from './asm-config.js';
import * as FD from './param-form-fields.js';
import * as FM from './param-form.js';
import * as PR from './params.js';
import { formatNumber } from './expr.js';
import { t } from './i18n.js';

const SLOW_MS = 500, EVERY_MS = 250;

export function createAsmForm({ ST, el, commitAsm, rebuildAsm, asmBuilt, status, instById, highlightAsm, renderAll }) {
  const folds = new Map();   // the panel's open sections, kept for this visit (the part's own state is where they start)
  let drag = null;

  const entryOf = (id) => { const i = ST.asm && instById(id); return i ? ST.asm.parts[i.part] : null; };

  /** The assembly as it was before the preview (setFormValue replaces entries; instances change part and name). */
  function restore(d) {
    if (ST.asm !== d.asm) return;
    ST.asm.parts = { ...d.parts };
    ST.asm.seq = d.seq;
    for (const s of d.insts) { s.i.part = s.part; s.i.name = s.name; }
  }
  function take() {
    const d = drag;
    drag = null;
    ST.asmFormDrag = false;
    if (d) { clearTimeout(d.timer); restore(d); }
    return d;
  }

  function preview(id, name, x, slowNote) {
    if (!drag) {
      const slow = (ST.asmBuilds.get(instById(id)?.part)?.ms || 0) > SLOW_MS;
      drag = { asm: ST.asm, id, name, parts: { ...ST.asm.parts }, seq: ST.asm.seq, insts: ST.asm.instances.map((i) => ({ i, part: i.part, name: i.name })), value: x, last: 0, busy: false, slow, timer: 0 };
    }
    const d = drag;
    d.value = x;
    if (d.slow) { slowNote.hidden = false; return; }
    if (d.busy) return;
    d.busy = true;
    d.timer = setTimeout(async () => {
      if (drag !== d || ST.asm !== d.asm) return;
      const at = d.value, t0 = d.last = performance.now();
      restore(d);
      ST.asmFormDrag = true;
      try { CFG.setFormValue(ST.asm, id, name, { expr: formatNumber(at) }); } catch { d.busy = false; return; }   // said on release
      await rebuildAsm();
      if (drag !== d) return;
      d.busy = false;
      if (performance.now() - t0 > SLOW_MS) { d.slow = true; slowNote.hidden = false; } else if (d.value !== at) preview(id, name, d.value, slowNote);
    }, Math.max(0, EVERY_MS - (performance.now() - d.last)));
  }

  /** One change as one undo step; tried on a copy first, so a refused value leaves no step. → done? */
  async function change(id, name, value, label) {
    const held = take();
    const inst = instById(id);
    if (!inst) return false;
    let ids;
    try { ids = CFG.setFormValue(structuredClone(ST.asm), id, name, value); } catch (e) { status(e.message, true); if (held) await rebuildAsm(); renderAll(); return false; }
    if (!ids.length) { if (held) rebuildAsm(); renderAll(); return true; }
    commitAsm(label, () => CFG.setFormValue(ST.asm, id, name, value));
    ST.asmSel = { kind: 'inst', id };
    renderAll(); highlightAsm();
    await asmBuilt();
    const broke = ST.asm?.joints.filter((j) => (j.a.inst === id || j.b.inst === id) && ST.asmPlace.problems.some((x) => x.joint === j.id)) || [];
    if (broke.length) status(t('mw245.broke', { joints: broke.map((j) => j.name).join(', ') }), true);
    return true;
  }

  function nodes(i) {
    const entry = ST.asm.parts[i.part], form = entry.part.paramForm;
    if (!form?.rows.length || i.mir || i.hs || entry.part.mirrored) return [];
    const id = i.id;
    const h = FD.formHelpers(() => entryOf(id)?.part || entry.part);
    const known = new Map(h.varsOf().map((v) => [v.name, v]));
    const say = (row, words) => { status(words, true); const p = document.querySelector(`[data-asm-form="${id}"] [data-pform-say="${CSS.escape(row)}"]`); if (p) { p.textContent = words; p.hidden = false; } };   // the panel may have been drawn again
    const label = (name) => t('pform.asm.undo', { name });
    const fields = FD.drawForm({
      form, known, val: h.values(), h,
      readonly: (v) => !PR.isDriving(v) || !!v.measure || !h.ownVar(v.name),
      async setNumber(row, x) {
        const name = row.label || row.name;
        const c = x === null ? { ok: false, error: t('pform.err.number', { name }) } : FM.checkValue(row, x, { label: name, unit: h.mark(row.name), show: (n) => h.shown(row.name, n) });
        if (!c.ok) { if (take()) await rebuildAsm(); renderAll(); say(row.name, c.error); return; }
        await change(id, row.name, { expr: formatNumber(x) }, label(row.name));
      },
      setText(name, words) {
        const trial = PR.cloneParams(entryOf(id).part.params);
        const r = PR.setTextValue(trial, name, words);
        if (r.ok === false) { say(name, r.error); return Promise.resolve(false); }
        return change(id, name, { text: r.to }, label(name));
      },
      preview: (name, x, slow) => preview(id, name, x, slow),
      dragging: (name) => drag?.id === id && drag.name === name,
      busy: () => !!drag,
      foldOpen: (n, row) => folds.get(id + ':' + n) ?? row.fold === 'open',
      toggleFold: (n, open) => folds.set(id + ':' + n, open),
    });
    const lost = entry.cfg?.form?.lost || [];
    const block = el('div', { className: 'pc-block pc-pform', dataset: { asmForm: id } },
      el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, form.title || t('pform.asm.head')),
      el('p', { className: 'pc-note' }, t('pform.asm.note')),
      ...fields,
      lost.length ? el('p', { className: 'pc-perr', dataset: { asmFormLost: '' } }, t('pform.asm.lost', { names: lost.join(', ') })) : null,
      el('div', { className: 'pc-actions' }, el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', disabled: !entry.cfg?.form, title: t('pform.asm.reset.title'), dataset: { asmFormReset: '' }, onclick: () => change(id, null, null, t('pform.undo.reset')) }, t('pform.reset'))));
    return [block];
  }

  return { nodes };
}
