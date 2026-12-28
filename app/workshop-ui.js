/* SPDX-License-Identifier: Apache-2.0 */
/**
 * workshop-ui.js — 0.16 MW.1776: the block "My workshop" under Properties > New designs: a tick for each kind of machine, a row
 * for each ticked one (name, working size typed here or taken from a set-up printer or machine, note), the materials on hand,
 * one line of the person's own rule, and the workshop as a file. The record is workshop.js.
 *   mountWorkshop({ status, download(bytes, name, type), storage?, stores() → { printers, machines } }) → { block(), refresh() }
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import * as PU from './part-units.js';
import * as W from './workshop.js';

const FLAT = ['laser', 'cutter', 'saw'];   // no height to their working size

export function mountWorkshop(ctx) {
  const storage = ctx.storage || globalThis.localStorage;
  let root = null;
  const stores = () => ctx.stores();
  const read = () => W.load(storage);
  const keep = (ws) => { if (!W.save(ws, storage)) ctx.status(t('ws.status.not_kept')); };
  /** Change the record; `redraw` when rows appear or go (typing in a box keeps the box). */
  function change(fn, redraw = false) { const ws = read(); fn(ws); keep(ws); if (redraw) render(); }

  const unit = () => (PU.isMm() ? 'mm' : PU.markOf() || 'in');
  const button = (words, fn, data, extra = '') => { const b = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc' + extra, dataset: data }, words); b.addEventListener('click', fn); return b; };
  const field = (words, control, cls = '') => el('label', { className: 'pc-ws-field' + cls }, el('span', {}, words), control);
  function textBox(value, max, data, done) {
    const i = el('input', { type: 'text', className: 'field-cc', maxLength: max, dataset: data });
    i.value = value;
    i.addEventListener('change', () => done(i.value));
    return i;
  }
  function sizeBox(mm, data, done) {
    const i = el('input', { type: 'number', className: 'field-cc', min: '0', step: 'any', dataset: data });
    PU.boxFor(i, mm || '', 'len');
    if (i.type !== 'text') i.value = mm ? String(mm) : '';
    i.addEventListener('change', () => { const v = i.value.trim() === '' ? 0 : PU.boxMm(i.value, 'len'); done(Number.isFinite(v) && v > 0 ? v : 0); });
    return i;
  }
  function select(options, value, data, done) {
    const s = el('select', { className: 'field-cc', dataset: data }, ...options.map(([v, words]) => el('option', { value: v }, words)));
    s.value = value;
    s.addEventListener('change', () => done(s.value));
    return s;
  }

  // ---- one ticked machine
  function toolRow(tool, index, resolved) {
    const kind = tool.kind, set = (fn, redraw) => change((ws) => { const x = ws.tools[index]; if (x) fn(x); }, redraw);
    const store = W.LINK_STORE[kind];
    const names = !store ? [] : store === 'printlists' ? (stores().printers || []).map((p) => p.name) : (stores().machines || []).filter((m) => m.kind === kind).map((m) => m.name);
    const out = [field(t('ws.name'), textBox(tool.name, W.LIMITS.name, { wsName: kind }, (v) => set((x) => { x.name = v; })))];
    if (store && (names.length || tool.link)) {
      const gone = tool.link && !names.some((n) => n.toLowerCase() === tool.link.name.toLowerCase());
      const options = [['', t('ws.from.typed')], ...names.map((n) => [n, t(store === 'printlists' ? 'ws.from.printer' : 'ws.from.machine', { name: n })]), ...(gone ? [[tool.link.name, t('ws.from.gone', { name: tool.link.name })]] : [])];
      const value = tool.link ? names.find((n) => n.toLowerCase() === tool.link.name.toLowerCase()) || tool.link.name : '';
      out.push(field(t('ws.from'), select(options, value, { wsLink: kind }, (v) => set((x) => {
        x.link = v ? { store, name: v } : null;
        if (!v) return;
        // the size it has now is also kept as the typed one (only where nothing was typed): used when the record is renamed or deleted
        const now = W.resolve({ tools: [{ ...x, on: true }] }, stores())[0];
        if (now.sizeFrom === 'linked') x.size = { x: x.size.x || now.size.x, y: x.size.y || now.size.y, z: x.size.z || now.size.z };
      }, true))));
    }
    const axes = FLAT.includes(kind) ? ['x', 'y'] : ['x', 'y', 'z'];
    if (resolved?.sizeFrom === 'linked') {
      out.push(el('p', { className: 'pc-note', dataset: { wsSize: 'linked' } }, t('ws.size.linked', { size: axes.map((a) => PU.show(resolved.size[a])).join(' × '), unit: unit() })));
    } else {
      if (resolved?.sizeFrom === 'missing') out.push(el('p', { className: 'pc-note pc-ws-warn', dataset: { wsSize: 'missing' } }, t('ws.size.missing', { name: tool.link.name })));
      out.push(el('div', { className: 'pc-ws-grid' }, ...axes.map((a) => field(t('ws.size.' + a, { unit: unit() }), sizeBox(tool.size[a], { wsAxis: kind + ':' + a }, (v) => set((x) => { x.size[a] = v; }))))));
    }
    out.push(field(t('ws.note'), textBox(tool.note, W.LIMITS.note, { wsNote: kind }, (v) => set((x) => { x.note = v; }))));
    return el('div', { className: 'pc-ws-item', dataset: { wsTool: kind } }, ...out);
  }

  function toolsBlock(ws) {
    const shown = W.resolve(ws, stores());
    let at = 0;   // resolve() lists the ticked tools in the record's order
    const resolved = ws.tools.map((x) => (x.on ? shown[at++] : null));
    return W.KINDS.map((kind) => {
      const mine = ws.tools.map((x, i) => [x, i]).filter(([x]) => x.kind === kind);
      const on = mine.some(([x]) => x.on);
      const tick = el('input', { type: 'checkbox', dataset: { wsTick: kind } });
      tick.checked = on;
      tick.addEventListener('change', () => change((w) => {
        const have = w.tools.filter((x) => x.kind === kind);
        if (!have.length && tick.checked) w.tools.push({ kind, on: true, name: '', size: { x: 0, y: 0, z: 0 }, link: null, note: '' });
        else for (const x of have) x.on = tick.checked;
      }, true));
      return el('div', {}, el('label', { className: 'pc-check' }, tick, el('span', {}, t('ws.kind.' + kind))),
        ...mine.filter(([x]) => x.on).map(([x, i]) => toolRow(x, i, resolved[i])));
    });
  }

  // ---- the materials on hand
  function materialRow(m, index) {
    const set = (fn) => change((ws) => { const x = ws.materials[index]; if (x) fn(x); });
    const count = el('input', { type: 'number', className: 'field-cc', min: '0', step: '1', dataset: { wsMat: 'count' } });
    count.value = m.count ? String(m.count) : '';
    count.addEventListener('change', () => set((x) => { x.count = Math.max(0, Math.round(Number(count.value)) || 0); }));
    const name = textBox(m.name, W.LIMITS.name, { wsMat: 'name' }, (v) => { if (v.trim()) set((x) => { x.name = v; }); else name.value = m.name; });
    return el('div', { className: 'pc-ws-item', dataset: { wsMaterial: String(index) } },
      field(t('ws.mat.name'), name),
      el('div', { className: 'pc-ws-grid' },
        field(t('ws.mat.form'), select(W.FORMS.map((f) => [f, t('ws.form.' + f)]), m.form, { wsMat: 'form' }, (v) => set((x) => { x.form = v; }))),
        field(t('ws.mat.thickness', { unit: unit() }), sizeBox(m.thickness, { wsMat: 'thickness' }, (v) => set((x) => { x.thickness = v; }))),
        field(t('ws.mat.count'), count),
        field(t('ws.mat.w', { unit: unit() }), sizeBox(m.w, { wsMat: 'w' }, (v) => set((x) => { x.w = v; }))),
        field(t('ws.mat.l', { unit: unit() }), sizeBox(m.l, { wsMat: 'l' }, (v) => set((x) => { x.l = v; })))),
      field(t('ws.note'), textBox(m.note, W.LIMITS.note, { wsMat: 'note' }, (v) => set((x) => { x.note = v; }))),
      el('div', { className: 'pc-actions' }, button(t('ws.mat.remove'), () => change((ws) => { ws.materials.splice(index, 1); }, true), { wsMatRemove: String(index) }, ' btn-danger')));
  }
  function addMaterial() {
    change((ws) => {
      if (ws.materials.length >= W.LIMITS.materials) { ctx.status(t('ws.status.full', { n: W.LIMITS.materials })); return; }
      ws.materials.push({ name: t('ws.mat.new', { n: ws.materials.length + 1 }), form: 'sheet', thickness: 0, w: 0, l: 0, count: 0, note: '' });
    }, true);
  }

  // ---- the file
  function exportFile() { ctx.download(new TextEncoder().encode(W.fileText(W.withSizes(read(), stores()))), W.FILE_NAME, 'application/json'); ctx.status(t('ws.status.exported', { name: W.FILE_NAME })); }
  function importFile() {
    const pick = el('input', { type: 'file', accept: '.json,application/json', hidden: true, dataset: { wsFile: '' } });
    pick.addEventListener('change', async () => {
      const f = pick.files?.[0];
      pick.remove();
      if (!f) return;
      try {
        if (f.size > W.LIMITS.bytes) throw new Error('too large');
        keep(W.readFile(await f.text()));
        render();
        ctx.status(t('ws.status.imported'));
      } catch { ctx.status(t('ws.status.bad_file')); }
    });
    (root || document.body).append(pick);
    pick.click();
  }

  function render() {
    if (!root) return;
    const ws = read();
    root.replaceChildren(
      el('p', { className: 'pc-props-sub' }, t('ws.title')),
      el('p', { className: 'pc-note' }, t('ws.intro')),
      ...toolsBlock(ws),
      el('p', { className: 'pc-props-sub' }, t('ws.materials')),
      ...ws.materials.map(materialRow),
      el('div', { className: 'pc-actions' }, button(t('ws.mat.add'), addMaterial, { wsMatAdd: '' })),
      field(t('ws.rule'), textBox(ws.rule, W.LIMITS.rule, { wsRule: '' }, (v) => change((w) => { w.rule = v; }))),
      el('div', { className: 'pc-actions' }, button(t('ws.export'), exportFile, { wsExport: '' }), button(t('ws.import'), importFile, { wsImport: '' })),
      el('p', { className: 'pc-note' }, t('ws.sent')));
  }
  function block() { root = el('div', { className: 'pc-block pc-ws', dataset: { workshopBlock: '' } }); render(); return root; }
  const refresh = () => { if (root?.isConnected) render(); };
  // a printer or machine renamed in a dialog shows as soon as the dialog closes
  globalThis.document?.addEventListener('close', refresh, true);
  return { block, refresh };
}
