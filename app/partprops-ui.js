/* SPDX-License-Identifier: Apache-2.0 */
/**
 * partprops-ui.js — "Properties of the part" in the Properties panel, its field editor, and the field set file (0.14 MW.146).
 * The model and its rules are part-props.js. Every change is one undo step; nothing is rebuilt, except when a QR code takes its
 * text from a property (0.15 MW.648): no other geometry depends on one.
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import * as PP from './part-props.js';
import { codeNamesUsed } from './qrcode.js';
import { brailleNamesUsed } from './braille.js';

/** Columns… of a parts list: tick the parts' own fields to show. `found` = the names on the placed parts, `chosen` = the ones shown now.
 *  → the new list (the chosen ones first, in their order), or null when cancelled or nothing changed. */
export async function pickColumns({ ask, check }, found, chosen, note = '') {
  const low = (s) => s.toLowerCase();
  const all = [...chosen, ...found.filter((n) => !chosen.some((c) => low(c) === low(n)))];
  const on = new Set(chosen);
  const body = el('div', { className: 'pc-pp-edit', 'data-pprops-columns': '' },
    el('p', { className: 'pc-note' }, all.length ? t('pprops.cols.note') : t('pprops.cols.none')),
    ...all.map((n) => { const x = check(n, on.has(n), (v) => { if (v) on.add(n); else on.delete(n); }); x.dataset.ppropColumn = n; return x; }),
    note ? el('p', { className: 'pc-note' }, note) : '');
  const key = await ask({ title: t('pprops.cols.title'), body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['ok', t('app.btn.done'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  const next = all.filter((n) => on.has(n));
  return key === 'ok' && JSON.stringify(next) !== JSON.stringify(chosen) ? next : null;
}

/** ctx: { hist, status, renderAll, field, selectInput, check, ask, download, btn, part (getter), dirty (setter) } */
export function mountPartProps(ctx) {
  const { hist, status, renderAll, field, selectInput } = ctx;
  let report = null;   // what the last Load fields… did: { part, lines }
  let n = 0;
  const uid = () => 'pc-pp' + (++n);

  /** One change = one undo step. `fn` works on a copy first, so a refused change leaves no step behind. */
  function change(label, fn) {
    const trial = { props: ctx.part.props ? JSON.parse(JSON.stringify(ctx.part.props)) : undefined };
    let result;
    try { result = fn(trial); } catch (e) { status(e.message, true); renderAll(); return null; }
    if (JSON.stringify(trial.props || null) === JSON.stringify(ctx.part.props || null)) { renderAll(); return result; }
    const put = () => { if (trial.props) ctx.part.props = trial.props; else delete ctx.part.props; };
    report = null;
    if (codeNamesUsed(ctx.part) || brailleNamesUsed(ctx.part)) ctx.commit(label, put);
    else { hist.push(ctx.part, label); put(); ctx.dirty = true; renderAll(); }
    return result ?? true;
  }

  /** MW.1021: a worked-out value as words; it follows the part, so it is shown and never typed here. */
  const worked = (f, id) => el('output', { className: 'pc-pp-worked', id: id || uid(), 'data-pp-worked': f.id }, PP.valueTextOf(ctx.part, f));

  /** The box for a worked-out property's line, its value under it, and the codes that can be put in. */
  function lineRows(f, act) {
    const line = el('input', { type: 'text', className: 'pc-input', id: uid(), value: String(f.value), maxLength: PP.MAX_TEXT, spellcheck: false, 'data-pp-line': '' });
    const names = (ctx.part.params?.vars || []).map((v) => ['{' + v.name + '}', v.name]);
    const others = PP.fieldsOf(ctx.part).filter((x) => x.id !== f.id).map((x) => ['{prop:' + x.name + '}', t('pprops.formula.prop', { name: x.name })]);
    const insert = selectInput([['', t('pprops.formula.pick')], ...names, ...others], '', (code) => {
      if (!code) return;
      const at = line.selectionStart ?? line.value.length, end = line.selectionEnd ?? at;
      line.value = line.value.slice(0, at) + code + line.value.slice(end);
      insert.value = '';
      line.dispatchEvent(new Event('change'));
    });
    insert.dataset.ppInsert = '';
    const out = worked(f);
    line.addEventListener('change', () => act(line.value, out));
    return [...field(t('pprops.formula.line'), line), ...field(t('pprops.formula.value'), out), ...field(t('pprops.formula.insert'), insert)];
  }

  function control(f) {
    if (f.kind === 'formula') return worked(f);
    const set = (v) => change(t('pprops.undo.value', { name: f.name }), (p) => PP.setValue(p, f.id, v));
    if (f.kind === 'pick') {
      const opts = [['', t('pprops.none')], ...f.choices.map((c) => [c, c])];
      if (f.stale) opts.push([f.value, t('pprops.stale', { value: f.value })]);
      return selectInput(opts, f.value, set);
    }
    if (f.kind === 'yesno') {
      const i = el('input', { type: 'checkbox', id: uid(), checked: f.value });
      i.addEventListener('change', () => set(i.checked));
      return i;
    }
    if (f.kind === 'date') {
      const i = el('input', { type: 'date', className: 'pc-input', id: uid(), value: f.value });
      // a year typed by hand passes through 0002, 0020, 0202: wait for four figures
      i.addEventListener('change', () => { if (!i.value.startsWith('0')) set(i.value); });
      return i;
    }
    const i = el('input', { type: 'text', className: 'pc-input', id: uid(), value: String(f.value), maxLength: f.kind === 'text' ? PP.MAX_TEXT : 40, inputMode: f.kind === 'number' ? 'decimal' : 'text' });
    i.addEventListener('change', () => set(i.value));
    return i;
  }

  function block() {
    const list = PP.fieldsOf(ctx.part);
    const rows = list.flatMap((f) => { const c = control(f); c.dataset.pprop = f.name; return field(f.name, c); });
    const load = ctx.btn(t('pprops.load'), loadFields, 'pc-btn btn-line btn-xs-cc', { 'data-pprops-load': '' });
    return el('div', { className: 'pc-block', 'data-pprops': '' },
      el('p', { className: 'pc-props-sub' }, t('pprops.title')),
      list.length ? el('div', { className: 'pc-props' }, ...rows) : el('p', { className: 'pc-note', 'data-pprops-none': '' }, t('pprops.empty')),
      el('div', { className: 'pc-actions', style: 'margin-top:.4rem' },
        ctx.btn(t('pprops.edit'), openEditor, 'pc-btn btn-line btn-xs-cc', { 'data-pprops-edit': '' }),
        ctx.btn(t('pprops.save'), saveFields, 'pc-btn btn-line btn-xs-cc', { 'data-pprops-save': '', disabled: !list.length }),
        load),
      report && report.part === ctx.part ? el('p', { className: 'pc-note', 'data-pprops-report': '' }, report.lines.join(' ')) : '');
  }

  // ------------------------------------------------ the field editor
  function openEditor() {
    const body = el('div', { className: 'pc-pp-edit', 'data-pprops-editor': '' });
    const draft = { name: '', kind: 'text', choices: '' };
    const message = el('p', { className: 'pc-note', role: 'status', 'data-pprops-error': '' });
    const act = (label, fn) => {
      message.textContent = '';
      const done = change(label, (p) => { try { return fn(p); } catch (e) { message.textContent = e.message; throw e; } });
      draw();
      return done;
    };
    const kinds = PP.KINDS.map((k) => [k, t('pprops.kind.' + k)]);
    const area = (value, label) => { const a = el('textarea', { className: 'pc-input', id: uid(), rows: 4, 'aria-label': label, spellcheck: false }); a.value = value; return a; };   // a textarea has no value attribute
    function fieldEditor(f, i, count) {
      const name = el('input', { type: 'text', className: 'pc-input', id: uid(), value: f.name, maxLength: PP.MAX_NAME, 'data-pp-name': '' });
      name.addEventListener('change', () => act(t('pprops.undo.rename'), (p) => PP.renameField(p, f.id, name.value)));
      const kind = selectInput(kinds, f.kind, (v) => act(t('pprops.undo.kind'), (p) => PP.setKind(p, f.id, v)));
      kind.dataset.ppKind = '';
      const rows = [...field(t('pprops.edit.name'), name), ...field(t('pprops.edit.kind'), kind)];
      if (f.kind === 'pick') {
        const ch = area(f.choices.join('\n'), t('pprops.edit.choices'));
        ch.dataset.ppChoices = '';
        ch.addEventListener('change', () => act(t('pprops.undo.choices'), (p) => PP.setChoices(p, f.id, ch.value.split('\n'))));
        rows.push(...field(t('pprops.edit.choices'), ch));
      }
      if (f.kind === 'formula') rows.push(...lineRows(f, (text) => {   // the editor is not redrawn: the Insert list stays in reach
        message.textContent = '';
        change(t('pprops.undo.value', { name: f.name }), (p) => { try { return PP.setValue(p, f.id, text); } catch (e) { message.textContent = e.message; throw e; } });
        for (const o of body.querySelectorAll('[data-pp-worked]')) { const g = PP.fieldById(ctx.part, o.dataset.ppWorked); if (g) o.textContent = PP.valueTextOf(ctx.part, g); }
      }));
      return el('div', { className: 'pc-pp-field', 'data-pp-field': f.name }, el('div', { className: 'pc-props' }, ...rows),
        el('div', { className: 'pc-actions' },
          ctx.btn(t('pprops.edit.up'), () => act(t('pprops.undo.order'), (p) => PP.moveField(p, f.id, -1)), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { disabled: i === 0, 'data-pp-up': '' }),
          ctx.btn(t('pprops.edit.down'), () => act(t('pprops.undo.order'), (p) => PP.moveField(p, f.id, 1)), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { disabled: i === count - 1, 'data-pp-down': '' }),
          ctx.btn(t('pprops.edit.remove'), () => act(t('pprops.undo.remove'), (p) => PP.removeField(p, f.id)), 'pc-btn btn-line btn-danger btn-xs-cc pc-btn-sm', { 'data-pp-remove': '' })));
    }
    function draw() {
      const list = PP.fieldsOf(ctx.part);
      const have = new Set(list.map((f) => f.name.toLowerCase()));
      const name = el('input', { type: 'text', className: 'pc-input', id: uid(), value: draft.name, maxLength: PP.MAX_NAME, 'data-pp-new-name': '' });
      name.addEventListener('input', () => { draft.name = name.value; });
      const choices = area(draft.choices, t('pprops.edit.choices'));
      choices.dataset.ppNewChoices = '';
      choices.addEventListener('input', () => { draft.choices = choices.value; });
      const kind = selectInput(kinds, draft.kind, (v) => { draft.kind = v; draw(); });
      kind.dataset.ppNewKind = '';
      const add = () => {
        if (act(t('pprops.undo.add'), (p) => PP.addField(p, { name: draft.name, kind: draft.kind, choices: draft.choices.split('\n') }))) { draft.name = ''; draft.choices = ''; draft.kind = 'text'; draw(); }
      };
      name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
      body.replaceChildren(
        el('p', { className: 'pc-note' }, t('pprops.edit.note')),
        ...list.map((f, i) => fieldEditor(f, i, list.length)),
        el('p', { className: 'pc-props-sub' }, t('pprops.edit.new')),
        el('div', { className: 'pc-actions' }, ...PP.READY.map((k) => ctx.btn(PP.readyName(k), () => act(t('pprops.undo.add'), (p) => PP.addField(p, { name: PP.readyName(k) })), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { 'data-pp-ready': k, disabled: have.has(PP.readyName(k).toLowerCase()) }))),
        el('div', { className: 'pc-props' }, ...field(t('pprops.edit.name'), name), ...field(t('pprops.edit.kind'), kind), ...(draft.kind === 'pick' ? field(t('pprops.edit.choices'), choices) : [])),
        el('div', { className: 'pc-actions' }, ctx.btn(t('pprops.edit.add'), add, 'pc-btn btn-line btn-xs-cc', { 'data-pp-add': '' })),
        message);
    }
    draw();
    return ctx.ask({ title: t('pprops.edit.title'), body, buttons: [['done', t('app.btn.done'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  }

  // ------------------------------------------------ the field set as a file (the browser's own save and open; nothing is sent)
  function saveFields() {
    if (!PP.fieldsOf(ctx.part).length) return;
    const file = (ctx.part.name || 'part').replace(/[^A-Za-z0-9 _.-]+/g, '_').trim().slice(0, 80) + ' - fields.json';   // i18n-ignore: a file name
    ctx.download(PP.propsTemplate(ctx.part.props), file, 'application/json');
    status(t('pprops.saved', { file }));
  }
  function loadText(text) {
    let r;
    const done = change(t('pprops.undo.load'), (p) => { r = PP.loadTemplate(p, PP.readTemplate(text)); return r; });
    if (!done || !r) return;
    const lines = [t('pprops.loaded', { added: r.added.length, kept: r.kept.length })];
    if (r.mismatched.length) lines.push(t('pprops.loaded_kind', { names: r.mismatched.join(', ') }));
    if (r.full.length) lines.push(t('pprops.loaded_full', { max: PP.MAX_FIELDS, names: r.full.join(', ') }));
    report = { part: ctx.part, lines };
    status(lines.join(' '), true);
    renderAll();
  }
  function loadFields() {
    const input = el('input', { type: 'file', accept: '.json,application/json', hidden: true, 'data-pprops-file': '' });
    input.addEventListener('change', async () => {
      const f = input.files[0];
      input.remove();
      if (!f) return;
      if (f.size > 1024 * 1024) { status(t('pprops.err.template'), true); return; }
      loadText(await f.text());
    });
    input.addEventListener('cancel', () => input.remove());
    document.body.append(input);
    input.click();
  }

  return { block, openEditor, loadText };
}
