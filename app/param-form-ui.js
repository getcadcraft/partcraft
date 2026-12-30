/* SPDX-License-Identifier: Apache-2.0 */
/**
 * param-form-ui.js — 0.16 MW.1419: the Form card in the Parameters tab (the variables chosen in Set up, with labels, ranges and
 * lists; the part follows) and its Set up view. The form and its rules are param-form.js (DOM-free, Node-tested).
 *
 *   mountParamForm(host) → { open(), render(), follow(part, before, after) }
 *   host = { root, part(), mode(), rebuild(), built(), buildMs(), status(msg, keep?), change(label, fn) (one undo step, no
 *            rebuild), params: the Parameters panel (edit, setTextFrom, settleText, showTab) }
 *
 * The live follow is the Parameters tab's slider way: while a slider is dragged the value is written into the part and built,
 * at most every 250 ms (on release only once a build takes over half a second); letting go takes the preview back and makes
 * one undo step.
 */
import { el } from './ui-util.js';
import * as PR from './params.js';
import * as PP from './params-part.js';
import * as PU from './part-units.js';
import * as FM from './param-form.js';
import * as FD from './param-form-fields.js';
import { readFormPicture } from './param-form-pic.js';
import { FILE_ACCEPT } from './picture-kind.js';
import { literal, formatNumber } from './expr.js';
import { t } from './i18n.js';

const SLOW_MS = 500, EVERY_MS = 250;
const BTN = 'pc-btn btn-line btn-xs-cc pc-btn-sm';

export function mountParamForm(host) {
  const box = host.root.querySelector('[data-param-form]');
  const opener = host.root.querySelector('[data-param-form-open]');
  let open = false;
  let opened = null;          // the part the card was opened on
  let start = new Map();      // name → { expr } | { text }: the values as the card opened (Reset)
  let draft = null;           // Set up: { title, rows: [...] } with the numbers as typed text
  let drag = null;            // the slider being dragged

  const H = FD.formHelpers(() => host.part());
  const { varsOf: vars, ownVar: own, shown, mark, readIn, values } = H;

  function snapshot() {
    for (const v of host.part().params?.vars || []) if (!start.has(v.name)) start.set(v.name, v.kind ? { text: v.text } : { expr: v.expr });
  }
  function close() {
    open = false; draft = null; endDrag();
    box.hidden = true; box.replaceChildren();
    opener.setAttribute('aria-expanded', 'false');
  }
  function openCard() {
    host.params.showTab('params');
    open = true; opened = host.part(); start = new Map(); draft = null;
    snapshot();
    opener.setAttribute('aria-expanded', 'true');
    render();
    box.querySelector('button, input, select')?.focus({ preventScroll: true });
    box.scrollIntoView({ block: 'nearest' });
  }
  opener.addEventListener('click', () => { if (open && !box.closest('[hidden]')) { close(); return; } openCard(); });

  /** An edit of the parameters (called inside its undo step): the form's rows follow renames and lose deleted variables. */
  function follow(part, before, after) {
    const had = before?.vars || [], has = after?.vars || [];
    if (had.length === has.length) had.forEach((v, i) => { if (v.name !== has[i].name && start.has(v.name)) start.set(has[i].name, start.get(v.name)); });
    if (!part.paramForm) return;
    const next = FM.followParams(part.paramForm, before, after);
    if (next !== part.paramForm) part.paramForm = next;
  }

  // ---------------------------------------------------------------- the live follow
  function endDrag() {
    const d = drag;
    drag = null;
    if (d) { clearTimeout(d.timer); restore(d); host.rebuild?.(); }
  }
  /** Put the live part back as it was when the drag began (the preview is not an undo step). */
  function restore(d) {
    const part = host.part();
    if (part !== d.part) return;
    const v = PR.varByName(part.params, d.name);
    if (v) v.expr = d.expr;
    PP.applyPartParams(part);
    part.features.forEach((f, i) => { const was = d.features.get(f.id); if (was && JSON.stringify(was) !== JSON.stringify(f)) part.features[i] = was; });
  }
  function preview(name, x, slowNote) {
    const part = host.part();
    if (!drag) {
      const v = own(name);
      if (!v) return;
      drag = { name, part, expr: v.expr, features: new Map(part.features.filter((f) => f.type !== 'import').map((f) => [f.id, structuredClone(f)])), value: x, last: 0, busy: false, slow: (host.buildMs?.() || 0) > SLOW_MS, timer: 0 };
    }
    const d = drag;
    d.value = x;
    if (d.slow) { slowNote.hidden = false; return; }
    if (d.busy || host.mode() !== 'model' || !host.rebuild) return;
    d.busy = true;
    d.timer = setTimeout(async () => {
      if (drag !== d || host.part() !== d.part) return;
      const at = d.value, t0 = d.last = performance.now();
      PR.varByName(part.params, name).expr = formatNumber(at);
      PP.applyPartParams(part);
      host.rebuild();
      await host.built?.();
      if (drag !== d) return;
      d.busy = false;
      if (performance.now() - t0 > SLOW_MS) { d.slow = true; slowNote.hidden = false; } else if (d.value !== at) preview(name, d.value, slowNote);
    }, Math.max(0, EVERY_MS - (performance.now() - d.last)));
  }
  /** A number is set (slider let go, box, list): checked, then one undo step, as the Parameters tab's value box sets it. */
  function setNumber(row, x) {
    const d = drag;
    drag = null;
    if (d) { clearTimeout(d.timer); restore(d); }
    const v = own(row.name);
    let done = false, refused = '';
    if (v && x !== null) {
      const c = FM.checkValue(row, x, { label: row.label || row.name, unit: mark(row.name), show: (n) => shown(row.name, n) });
      if (!c.ok) refused = c.error;
      else if (literal(v.expr) !== x) {
        const r = host.params.edit(t('ui.params.undo.change', { name: row.name }), (p) => PR.driveVar(p, row.name, x));
        if (r.ok === false) refused = r.error; else done = true;
      }
    } else if (v) refused = t('pform.err.number', { name: row.label || row.name });
    if (!done) { if (d) host.rebuild?.(); render(); }
    if (refused) { host.status(refused, true); const say = box.querySelector(`[data-pform-say="${CSS.escape(row.name)}"]`); if (say) { say.textContent = refused; say.hidden = false; } }
  }
  function reset() {
    const names = new Set((host.part().paramForm?.rows || []).filter((r) => r.kind === 'var').map((r) => r.name));
    const changed = [...names].filter((n) => { const v = own(n), s = start.get(n); return v && s && (v.kind ? v.text !== s.text : v.expr !== s.expr); });
    if (!changed.length) { host.status(t('pform.reset.none')); return; }
    const r = host.params.edit(t('pform.undo.reset'), (p) => {
      for (const n of changed) {
        const v = PR.varByName(p, n), s = start.get(n);
        const done = v.kind ? PR.setTextValue(p, n, s.text) : literal(s.expr) !== null ? PR.driveVar(p, n, literal(s.expr)) : PR.setVar(p, n, s.expr);
        if (done.ok === false) return done;
      }
      return { ok: true };
    });
    if (r.ok === false) { host.status(r.error, true); return; }
    host.params.settleText();
    host.status(t('pform.reset.done', { n: changed.length }));
  }

  // ---------------------------------------------------------------- the card
  const foldOpen = (i, r) => r.fold === 'open';
  /** A section's state is kept with the part (no undo step: it changes nothing but the card). */
  function toggleFold(i, isOpen) {
    const r = host.part().paramForm?.rows[i];
    if (!r || r.kind !== 'heading' || !r.fold || (r.fold === 'open') === isOpen) return;
    r.fold = isOpen ? 'open' : 'closed';
    host.touch?.();
  }
  function fields(form, known, val) {
    return FD.drawForm({
      form, known, val, h: H,
      readonly: (v) => !PR.isDriving(v) || !!v.measure || !own(v.name),
      setNumber, setText: (name, s) => host.params.setTextFrom(name, s),
      preview, dragging: (name) => drag?.name === name, busy: () => !!drag,
      foldOpen, toggleFold,
      useWhen: host.useWhen ? (name) => host.useWhen(name) : null,
    });
  }

  function card() {
    const form = host.part().paramForm, known = new Map(vars().map((v) => [v.name, v])), val = values();
    const rows = form ? fields(form, known, val) : [];
    return [
      el('p', { className: 'pc-props-sub', style: 'margin-top:0', dataset: { pformTitle: '' } }, form?.title || t('pform.title')),
      ...(rows.length ? rows : [el('p', { className: 'pc-muted', dataset: { pformNone: '' } }, t('pform.none'))]),
      el('div', { className: 'pc-actions' },
        el('button', { type: 'button', className: BTN, onclick: setup, dataset: { pformSetup: '' } }, t('pform.setup')),
        rows.length ? el('button', { type: 'button', className: BTN, onclick: reset, title: t('pform.reset.title'), dataset: { pformReset: '' } }, t('pform.reset')) : null,
        el('button', { type: 'button', className: BTN, onclick: () => { close(); opener.focus(); }, dataset: { pformClose: '' } }, t('pform.close'))),
    ];
  }

  // ---------------------------------------------------------------- Set up
  const typed = (name, x) => (x === undefined ? '' : shown(name, x));
  const toDraft = (r) => (r.kind === 'heading' ? { ...r } : { kind: 'var', name: r.name, tick: !!r.tick, pic: r.pic || '', pics: { ...(r.pics || {}) }, label: r.label || '', hint: r.hint || '', min: typed(r.name, r.min), max: typed(r.name, r.max), step: typed(r.name, r.step), sizes: (r.sizes || []).map((s) => shown(r.name, s)).join(', ') });
  function setup() {
    const form = host.part().paramForm;
    draft = { title: form?.title || '', columns: form?.columns === 2 ? 2 : 1, picture: form?.picture || '', rows: (form?.rows || []).map(toDraft), error: '' };
    drawSetup('[data-pform-add]');
    box.scrollIntoView({ block: 'nearest' });
  }
  function drawSetup(focus) {
    const known = new Map(vars().map((v) => [v.name, v]));
    const used = new Set(draft.rows.filter((r) => r.kind === 'var' && !r.fresh).map((r) => r.name));
    const free = [...known.keys()].filter((n) => !used.has(n));
    const field = (row, key, words, i, max = 80) => {
      const inp = el('input', { type: 'text', className: 'pc-input', value: row[key] || '', maxLength: max, autocomplete: 'off', dataset: { pformField: key } });
      inp.addEventListener('input', () => { row[key] = inp.value; });
      inp.addEventListener('keydown', (e) => e.stopPropagation());
      return el('label', { className: 'pc-pform-field' }, el('span', { className: 'pc-muted' }, words), inp);
    };
    const move = (i, by) => { const [r] = draft.rows.splice(i, 1); draft.rows.splice(i + by, 0, r); drawSetup(`[data-pform-edit="${i + by}"] [data-pform-move="${by}"]`); };
    const tickBox = (words, checked, set, data) => {
      const box = el('input', { type: 'checkbox', checked, dataset: data });
      box.addEventListener('change', () => set(box.checked));
      return el('label', { className: 'pc-pform-tick' }, box, el('span', {}, words));
    };
    const items = draft.rows.map((row, i) => {
      const what = row.kind === 'heading' ? t('pform.heading') : row.fresh ? t('pform.tick.new') : row.name;
      const v = row.kind === 'var' ? known.get(row.name) : null;
      const tool = (icon, words, fn, data, off = false) => el('button', { type: 'button', className: 'pc-btn btn-line btn-icon-cc pc-btn-sm', title: words, 'aria-label': words, disabled: off, onclick: fn, dataset: data }, el('i', { className: 'bi ' + icon, 'aria-hidden': 'true' }));
      return el('li', { className: 'pc-pform-edit', dataset: { pformEdit: String(i), pformName: row.kind === 'var' ? row.name : '' } },
        el('div', { className: 'pc-pform-head' }, el('strong', {}, what),
          tool('bi-arrow-up', t('pform.up', { name: what }), () => move(i, -1), { pformMove: '-1' }, i === 0),
          tool('bi-arrow-down', t('pform.down', { name: what }), () => move(i, 1), { pformMove: '1' }, i === draft.rows.length - 1),
          tool('bi-x-lg', t('pform.remove', { name: what }), () => { draft.rows.splice(i, 1); drawSetup('[data-pform-add]'); }, { pformRemove: '' })),
        ...(row.kind === 'heading' ? [field(row, 'text', t('pform.heading_text'), i),
            tickBox(t('pform.fold'), !!row.fold, (on) => { if (on) row.fold = 'closed'; else delete row.fold; }, { pformFold: '' })]
          : [el('div', { className: 'pc-pform-fields' }, row.fresh ? field(row, 'name', t('pform.tick.name'), i, 60) : null, field(row, 'label', t('pform.label'), i), field(row, 'hint', t('pform.hint'), i, 200),
              ...(v && !v.kind && !row.tick ? [field(row, 'min', t('pform.min'), i), field(row, 'max', t('pform.max'), i), field(row, 'step', t('pform.step'), i), field(row, 'sizes', t('pform.sizes'), i, 800)] : [])),
            v && !v.kind && !row.fresh ? tickBox(t('pform.tick.as'), row.tick, (on) => { row.tick = on; drawSetup(`[data-pform-edit="${i}"] [data-pform-tickas]`); }, { pformTickas: '' }) : null,
            picChoice(row.pic, t('pform.pic.row'), (p) => { row.pic = p; }, 384, { pformPic: '' }, i),
            ...(v?.kind === 'choice' ? v.choices.map((c) => picChoice(row.pics[c], t('pform.pic.option', { name: c }), (p) => { if (p) row.pics[c] = p; else delete row.pics[c]; }, 384, { pformOptionPic: c }, i)) : [])]));
    });
    const add = el('select', { className: 'pc-select', 'aria-label': t('pform.add'), disabled: !free.length || draft.rows.length >= FM.FORM_LIMITS.rows, dataset: { pformAdd: '' } },
      el('option', { value: '', selected: true }, t('pform.add')), ...free.map((n) => el('option', { value: n }, n)));
    add.addEventListener('change', () => { if (!add.value) return; draft.rows.push(toDraft({ kind: 'var', name: add.value })); drawSetup('[data-pform-add]'); });
    const title = el('input', { type: 'text', className: 'pc-input', value: draft.title, maxLength: 80, dataset: { pformTitleBox: '' } });
    title.addEventListener('input', () => { draft.title = title.value; });
    title.addEventListener('keydown', (e) => e.stopPropagation());
    const picks = host.part().webPage?.picks || [];
    box.replaceChildren(...[
      el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('pform.setup.title')),
      el('label', { className: 'pc-pform-field' }, el('span', { className: 'pc-muted' }, t('pform.name')), title),
      tickBox(t('pform.columns'), draft.columns === 2, (on) => { draft.columns = on ? 2 : 1; }, { pformColumns: '' }),
      picChoice(draft.picture, t('pform.pic.top'), (p) => { draft.picture = p; }, 640, { pformTopPic: '' }),
      el('ul', { className: 'pc-pform-list' }, ...items),
      el('div', { className: 'pc-actions' }, add,
        el('button', { type: 'button', className: BTN, disabled: draft.rows.length >= FM.FORM_LIMITS.rows, onclick: () => { draft.rows.push({ ...toDraft({ kind: 'var', name: '', tick: true }), fresh: true, name: '' }); drawSetup(`[data-pform-edit="${draft.rows.length - 1}"] input`); }, dataset: { pformAddTick: '' } }, t('pform.add_tick')),
        el('button', { type: 'button', className: BTN, disabled: draft.rows.length >= FM.FORM_LIMITS.rows, onclick: () => { draft.rows.push({ kind: 'heading', text: '' }); drawSetup(`[data-pform-edit="${draft.rows.length - 1}"] input`); }, dataset: { pformAddHeading: '' } }, t('pform.add_heading')),
        picks.length ? el('button', { type: 'button', className: BTN, onclick: fill, title: t('pform.fill.title'), dataset: { pformFill: '' } }, t('pform.fill')) : null),
      free.length || draft.rows.length ? null : el('p', { className: 'pc-muted' }, t('pform.no_vars')),
      el('p', { className: 'pc-perr', role: 'alert', hidden: !draft.error, dataset: { pformError: '' } }, draft.error),
      el('div', { className: 'pc-actions' },
        el('button', { type: 'button', className: 'pc-btn btn-plot btn-xs-cc is-primary', onclick: done, dataset: { pformDone: '' } }, t('pform.done')),
        el('button', { type: 'button', className: BTN, onclick: () => { draft = null; render(); box.querySelector('[data-pform-setup]')?.focus(); }, dataset: { pformCancel: '' } }, t('ui.params.cancel'))),
    ].filter(Boolean));
    if (focus) box.querySelector(focus)?.focus({ preventScroll: true });
  }
  /** Choose or remove one picture of the form being set up; over a cap it is refused in words and nothing changes. */
  function picChoice(now, words, set, side, data, at) {
    const input = el('input', { type: 'file', accept: FILE_ACCEPT, hidden: true, dataset: data });
    input.addEventListener('change', async () => {
      const file = input.files?.[0], mine = draft;
      if (!file) return;
      try {
        const pic = await readFormPicture(file, side);
        if (draft !== mine) return;
        const was = now;
        set(pic);
        const refused = FM.pictureRefusal(shape());
        if (refused) { set(was || ''); draft.error = refused; } else draft.error = '';
      } catch (e) { if (draft !== mine) return; draft.error = e.message; }
      drawSetup(at === undefined ? '[data-pform-done]' : `[data-pform-edit="${at}"] button`);
      if (draft.error) host.status(draft.error, true);
    });
    const key = Object.keys(data)[0];
    return el('div', { className: 'pc-pform-picrow' },
      now ? el('img', { src: now, alt: '', className: 'pc-pform-thumb' }) : null,
      el('button', { type: 'button', className: BTN, onclick: () => input.click(), dataset: { pformPicChoose: data[key] } }, words),
      now ? el('button', { type: 'button', className: BTN, onclick: () => { set(''); drawSetup(at === undefined ? '[data-pform-done]' : `[data-pform-edit="${at}"] button`); }, dataset: { pformPicRemove: data[key] } }, t('pform.pic.remove')) : null,
      input);
  }
  /** The draft's pictures in the shape pictureRefusal counts. */
  const shape = () => ({ picture: draft.picture, rows: draft.rows.map((r) => ({ pic: r.pic, pics: r.pics })) });
  function fill() {
    const known = new Set(vars().map((v) => v.name));
    let n = 0;
    for (const r of FM.fromWebPage(host.part().webPage)) {
      if (!known.has(r.name)) continue;
      const at = draft.rows.findIndex((x) => x.kind === 'var' && x.name === r.name);
      const next = toDraft(r);
      if (at >= 0) draft.rows[at] = { ...draft.rows[at], min: next.min, max: next.max, step: next.step, sizes: '' };
      else if (draft.rows.length < FM.FORM_LIMITS.rows) draft.rows.push(next);
      n++;
    }
    drawSetup('[data-pform-fill]');
    host.status(t('pform.fill.done', { n }));
  }
  /** The draft as a form, or the words for what is wrong in it. */
  function read() {
    const rows = [];
    for (const d of draft.rows) {
      if (d.kind === 'heading') { rows.push(d); continue; }
      const vn = d.name.trim();
      const name = d.label.trim() || vn, out = { kind: 'var', name: vn, label: d.label, hint: d.hint, pic: d.pic, pics: d.pics };
      if (d.tick) { if (!vn) throw new Error(t('pform.err.tick_name')); out.tick = true; rows.push(out); continue; }
      const num = (s) => { if (!String(s).trim()) return undefined; const x = readIn(d.name, s); if (x === null) throw new Error(t('pform.err.number', { name })); return x; };
      const sizes = String(d.sizes || '').split(/[,;]+/).map((s) => s.trim()).filter(Boolean);
      if (sizes.length > FM.FORM_LIMITS.sizes) throw new Error(t('pform.err.many_sizes', { name, max: FM.FORM_LIMITS.sizes }));
      if (sizes.length) out.sizes = sizes.map(num);
      else {
        out.min = num(d.min); out.max = num(d.max); out.step = num(d.step);
        if (out.min !== undefined && out.max !== undefined && !(out.min < out.max)) throw new Error(t('pform.err.order', { name }));
        if (out.step !== undefined && !(out.step > 0)) throw new Error(t('pform.err.step', { name }));
      }
      rows.push(out);
    }
    return { title: draft.title, columns: draft.columns, picture: draft.picture, rows };
  }
  function done() {
    let form, raw, made = [];
    const fail = (e) => { draft.error = e; drawSetup('[data-pform-done]'); };
    try { raw = read(); } catch (e) { fail(e.message); return; }
    const have = new Set(vars().map((v) => v.name));
    made = [...new Set(raw.rows.filter((r) => r.kind === 'var' && r.tick && !have.has(r.name)).map((r) => r.name))];
    const refused = FM.pictureRefusal(raw);
    if (refused) { fail(refused); return; }
    const label = t('pform.undo.setup');
    if (made.length) {   // the new switches (0) and the form are one undo step
      let problem = '';
      const r = host.params.edit(label, (p) => {
        for (const n of made) { const x = PR.setVar(p, n, '0'); if (x.ok === false) { problem = x.error; return x; } }
        form = FM.cleanParamForm(raw, p).form;
        return { ok: true, also: (part) => { if (form) part.paramForm = form; else delete part.paramForm; } };
      });
      if (r.ok === false) { fail(problem || r.error); return; }
    } else {
      form = FM.cleanParamForm(raw, host.part().params).form;
      if (JSON.stringify(form) !== JSON.stringify(host.part().paramForm || null)) {
        host.change(label, () => { if (form) host.part().paramForm = form; else delete host.part().paramForm; });
      }
    }
    draft = null;
    snapshot();
    render();
    box.querySelector('[data-pform-setup]')?.focus({ preventScroll: true });
    box.scrollIntoView({ block: 'nearest' });
  }

  function render() {
    if (!open) return;
    if (host.part() !== opened || host.mode() === 'assembly') { drag = null; close(); return; }   // MW.1504: a placed part has its own form, in its panel
    box.hidden = false;
    if (drag) return;
    if (draft) { if (!box.querySelector('[data-pform-done]')) drawSetup(); return; }
    const a = box.ownerDocument.activeElement;
    const held = a && box.contains(a) ? ['pformTile', 'pform', 'pformSlider', 'pformSetup', 'pformReset', 'pformClose'].find((k) => a.dataset[k] !== undefined) : null;
    const key = held ? a.dataset[held] : null;
    box.replaceChildren(...card());
    if (held) box.querySelector(`[data-${held.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
  }

  return { open: openCard, render, follow };
}
