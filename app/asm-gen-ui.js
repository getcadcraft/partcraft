/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-gen-ui.js — the page side of a sub-assembly built by a script (0.16 MW.1669): Insert > Generated sub-assembly, the dialog made
 * from the script's declared values with the result shown in the view while a value changes, and Edit values / Edit script / Break
 * link on the group. The logic is in asm-gen.js; the script runs in its own sealed worker (cs-client.js) and only records.
 *
 *   createAsmGen(ctx) → { insert(), edit(gid, { script }), breakLink(gid), section(group), menu(group) }
 *   ctx = { ST, root, el, btn, ask, status, commitAsm, rebuildAsm, renderAll, highlightAsm, placeBeside, buildPart, makeEngine() }
 *
 * While the dialog is open the assembly on the screen is a copy with the preview in it; the real one is put back before anything is
 * committed, and Cancel leaves nothing.
 */
import * as A from './assembly.js';
import * as G from './asm-gen.js';
import * as SUB from './asm-sub.js';
import * as V from './vec.js';
import { makeSavedStore } from './script-feature-saved.js';
import { gw } from './asm-gen-words.js';
import { t } from './i18n.js';

const RUN_MS = 20000, PREVIEW_RUN_MS = 6000, DELAY_MS = 300, MAX_FILE = G.MAX_SCRIPT_TEXT;
const EXT = { craft: 'craft', lua: 'lua', python: 'py', ts: 'ts' };
const langOfFile = (name) => (/\.lua$/i.test(name) ? 'lua' : /\.py$/i.test(name) ? 'python' : /\.ts$/i.test(name) ? 'ts' : 'craft');

export function createAsmGen(ctx) {
  const { ST, el, btn, ask, status, commitAsm } = ctx;
  let engine = null, open = null, examples = null, warm = false;

  const eng = () => (engine ||= ctx.makeEngine());
  /** One run at a time, stopped at the limit (the worker is then started again for the next). */
  async function run(job, ms) {
    const e = eng();
    if (!warm) { try { await e.info(); warm = true; } catch { /* the run says what is wrong */ } }   // the worker's own start is not charged to the script
    let timer, late = false;
    const stop = new Promise((ok) => { timer = setTimeout(() => { late = true; e.stop(); warm = false; ok({ ok: false, timeout: true, error: { message: gw('mw1669.ui.slow'), line: 0 } }); }, ms); });
    let r;
    try { r = await Promise.race([G.runScript(e, job), stop]); if (!late) await e.clear().catch(() => {}); }
    catch (err) { r = { ok: false, error: { message: String((err && err.message) || err), line: 0 } }; }
    clearTimeout(timer);
    return r;
  }

  async function loadExamples() {
    if (examples) return examples;
    const base = new URL('./subassemblies/', import.meta.url);
    try {
      const index = await (await fetch(new URL('index.json', base))).json();
      examples = await Promise.all(index.scripts.map(async (s) => ({ id: s.id, lang: s.lang, title: gw('mw1669.ex.' + s.id), text: await (await fetch(new URL(s.file, base))).text() })));
    } catch { return []; }
    return examples;
  }
  const savedScripts = () => {
    let store;
    try { store = makeSavedStore({ storage: globalThis.localStorage }); } catch { return []; }
    return store.list().filter((x) => /\basm_part\b/.test(x.text)).map((x) => ({ id: 'saved-' + x.id, lang: x.lang, title: x.name, text: x.text }));
  };

  // ---------------------------------------------------------------- the dialog
  async function dialog({ gid = null, showScript = false } = {}) {
    if (open || !ST.asm) return;
    const real = ST.asm;
    const group = gid ? SUB.subById(real, gid) : null;
    const sources = gid ? [] : [...await loadExamples(), ...savedScripts()];
    if (open || ST.asm !== real) return;
    let cur = group ? { lang: group.gen.lang, text: group.gen.text, title: group.gen.title } : sources[0] || { lang: 'craft', text: '', title: gw('mw1669.ui.title') };
    let values = group ? { ...group.gen.values } : {};
    let last = null, seq = 0, timer = 0, busy = false, again = false, showing = false, closed = false, framed = false;

    const note = el('p', { className: 'pc-note', role: 'status', dataset: { genNote: '' } });
    const lostNote = el('p', { className: 'pc-note is-bad', dataset: { genLost: '' }, hidden: true });
    const spin = el('span', { className: 'spinner-border spinner-border-sm', hidden: true, dataset: { genBusy: '' }, 'aria-hidden': 'true' });
    const form = el('div', { className: 'pc-block pc-props', dataset: { genForm: '' } });
    const okBtn = el('button', { type: 'button', className: 'pc-btn btn-plot btn-xs-cc is-primary', dataset: { genOk: '' } }, t('app.btn.ok'));
    const cancelBtn = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { genCancel: '' } }, t('app.btn.cancel'));
    const area = el('textarea', { className: 'pc-input', rows: 14, spellcheck: false, dataset: { genScript: '' }, 'aria-label': gw('mw1669.ui.script') });
    area.style.cssText = 'width:100%;font-family:var(--af-mono,monospace);white-space:pre';
    const langSel = el('select', { className: 'pc-input', dataset: { genLang: '' }, 'aria-label': gw('mw1669.ui.language') }, ...G.LANGS.map((l) => el('option', { value: l }, t('scriptfeat.lang.' + l))));
    const applyBtn = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { genApply: '' } }, gw('mw1669.ui.apply'));
    const scriptBox = el('details', { open: showScript }, el('summary', {}, gw('mw1669.ui.script')), langSel, area, el('div', { className: 'pc-actions' }, applyBtn));
    let pick = null, file = null;
    const head = [];
    if (!gid) {
      pick = el('select', { className: 'pc-input', id: 'pc-gen-source', dataset: { genSource: '' } }, ...sources.map((s) => el('option', { value: s.id }, s.title)));
      file = el('input', { type: 'file', className: 'pc-input', id: 'pc-gen-file', accept: '.craft,.lua,.py,.ts,.m,.txt', dataset: { genFile: '' } });
      head.push(el('div', { className: 'pc-block pc-props' }, el('label', { className: 'k', for: 'pc-gen-source' }, gw('mw1669.ui.source')), pick,
        el('label', { className: 'k', for: 'pc-gen-file' }, gw('mw1669.ui.file')), file));
    }
    const dlg = el('dialog', { className: 'pc-dialog pc-dialog-aside pc-gen-dialog', 'aria-labelledby': 'pc-gen-h', dataset: { genDialog: '' } },
      el('div', { className: 'pc-dialog-head' }, el('h2', { className: 'pc-h', id: 'pc-gen-h' }, gid ? gw('mw1669.ui.edit', { name: group.name }) : gw('mw1669.ui.title'))),
      el('div', { className: 'pc-dialog-text' }, ...head, form, scriptBox, el('div', {}, spin, note), lostNote),
      el('div', { className: 'pc-dialog-foot' }, cancelBtn, okBtn));
    dlg.style.cssText = 'max-height:92vh;overflow:auto';

    const say = (text, bad = false) => { note.textContent = text || ''; note.classList.toggle('is-bad', bad); };
    const setBusy = (on) => { spin.hidden = !on; };
    const job = () => ({ lang: cur.lang, text: cur.text, values, kernel: ST.M });
    const stamp = () => JSON.stringify([cur.lang, cur.text, values]);
    const opts = () => ({ lang: cur.lang, text: cur.text, title: cur.title, values: last.values, gid, ...(gid ? {} : { at: V.translation([last.dx || 0, 0, 0]) }) });

    async function putReal() {
      if (!showing) return;
      showing = false;
      ST.asm = real; ST.asmPlace = null;
      await ctx.rebuildAsm(); ctx.renderAll();
    }
    async function showPreview() {
      const copy = JSON.parse(JSON.stringify(real));
      G.applyRecord(copy, last.record, opts());
      showing = true;
      ST.asm = copy; ST.asmPlace = null; ST.asmSel = null;
      await ctx.rebuildAsm();
      if (!framed) { framed = true; ST.view.view('iso'); }
    }
    /** Where a new one goes: beside what is there (the lowest X of the new parts is worked out from their builds). */
    async function beside(record) {
      if (!real.instances.length) return 0;
      const src = G.sourceFromRecord(record).src;
      const builds = new Map();
      for (const [pid, p] of Object.entries(src.parts)) builds.set(pid, await ctx.buildPart(p.part));
      const world = A.placeAll(src, builds).world;
      let lo = Infinity;
      for (const i of src.instances) {
        const b = builds.get(i.part)?.stats?.bbox;
        if (b) for (let c = 0; c < 8; c++) lo = Math.min(lo, V.applyMat(world.get(i.id), [c & 1 ? b.max[0] : b.min[0], c & 2 ? b.max[1] : b.min[1], c & 4 ? b.max[2] : b.min[2]])[0]);
      }
      return ctx.placeBeside() + 20 - (Number.isFinite(lo) ? lo : 0);
    }

    /** Run the script with the values as they are now and show the result; a failure keeps the last good one. */
    async function preview(ms = PREVIEW_RUN_MS) {
      if (busy) { again = true; return; }
      busy = true; setBusy(true); okBtn.disabled = true;
      try {
        do {
          again = false;
          const mine = ++seq, asked = stamp();
          let r = await run(job(), ms);
          if (r.timeout && ms < RUN_MS) r = await run(job(), RUN_MS);   // a slow script: the last result stays, with the busy mark
          if (closed || mine !== seq) return;
          if (!r.ok) { say(r.error.line ? gw('mw1669.ui.failed_line', { line: r.error.line, message: String(r.error.message).replace(/\.$/, '') }) : r.error.message, true); last = last && { ...last, stale: true }; continue; }
          try {
            const dx = gid ? 0 : await beside(r.record);
            last = { record: r.record, values: r.values, asked, dx };
            const lost = G.lostBy(real, r.record, opts());
            lostNote.hidden = !lost.length;
            lostNote.textContent = lost.length ? gw('mw1669.ui.lost', { names: lost.join(', ') }) : '';
            if (closed) return;
            await showPreview();
            say(gw('mw1669.ui.made', { parts: r.record.parts.length, joints: r.record.joints.length }));
          } catch (err) { say(err.message, true); last = null; }
        } while (again && !closed);
      } finally { busy = false; setBusy(false); okBtn.disabled = false; }
    }
    const later = () => { clearTimeout(timer); timer = setTimeout(() => preview(), DELAY_MS); };

    function drawForm() {
      const p = G.parseDeclared(cur.lang, cur.text);
      form.textContent = '';
      if (!p.ok) { say(t('scriptfeat.fail.' + p.code, { where: p.line ? t('scriptfeat.where', { line: p.line }) : '', message: p.name || '', name: p.name || '' }), true); return; }
      const now = G.valuesFor(p.inputs, values);
      for (const d of p.inputs) {
        const id = 'pc-gen-v-' + d.key;
        const label = d.key.replace(/_/g, ' ');
        let node;
        if (d.type === 'boolean') node = el('input', { type: 'checkbox', id, checked: now[d.key], dataset: { genValue: d.key } });
        else if (d.type === 'select') node = el('select', { className: 'pc-input', id, dataset: { genValue: d.key } }, ...d.options.map((o) => el('option', { value: o, selected: o === now[d.key] }, o)));
        else if (d.type === 'text') node = el('input', { type: 'text', className: 'pc-input', id, value: now[d.key], dataset: { genValue: d.key } });
        else node = el('input', { type: 'number', className: 'pc-input', id, value: String(now[d.key]), ...(d.min !== undefined ? { min: d.min, max: d.max } : {}), step: d.step || (d.type === 'integer' ? 1 : 'any'), dataset: { genValue: d.key } });
        node.addEventListener(d.type === 'number' || d.type === 'integer' || d.type === 'text' ? 'input' : 'change', () => {
          if (d.type === 'boolean') values = { ...values, [d.key]: node.checked };
          else if (d.type === 'select' || d.type === 'text') values = { ...values, [d.key]: node.value };
          else {
            const n = Number(node.value);
            if (node.value === '' || !Number.isFinite(n) || (d.min !== undefined && (n < d.min || n > d.max)) || (d.type === 'integer' && !Number.isInteger(n))) return;
            values = { ...values, [d.key]: n };
          }
          later();
        });
        form.append(el('label', { className: 'k', for: id }, label), node);
      }
    }
    function load(source) {
      cur = { lang: source.lang, text: source.text, title: source.title };
      area.value = cur.text; langSel.value = cur.lang;
      drawForm();
    }

    pick?.addEventListener('change', () => { const s = sources.find((x) => x.id === pick.value); if (s) { values = {}; last = null; load(s); preview(); } });
    file?.addEventListener('change', async () => {
      const f = file.files[0];
      if (!f) return;
      if (f.size > MAX_FILE) { say(gw('mw1669.err.bad_script'), true); return; }
      values = {}; last = null;
      load({ lang: langOfFile(f.name), text: (await f.text()).replace(/^﻿/, ''), title: f.name.replace(/\.[^.]+$/, '').slice(0, 60) });
      preview();
    });
    applyBtn.addEventListener('click', () => { cur = { ...cur, lang: langSel.value, text: area.value }; drawForm(); preview(); });

    open = dlg;
    const done = new Promise((resolve) => {
      let result = 'cancel';
      cancelBtn.addEventListener('click', () => dlg.close());
      okBtn.addEventListener('click', async () => {
        clearTimeout(timer);
        if (area.value !== cur.text || langSel.value !== cur.lang) { cur = { ...cur, lang: langSel.value, text: area.value }; drawForm(); }
        while (busy) await new Promise((r) => setTimeout(r, 50));
        if (!last || last.stale || last.asked !== stamp()) await preview(RUN_MS);
        if (!last || last.stale || last.asked !== stamp()) return;   // the error is on the screen; the dialog stays
        result = 'ok'; dlg.close();
      });
      dlg.addEventListener('close', () => resolve(result));
    });
    ctx.root.append(dlg);
    dlg.showModal();
    load(cur);
    preview();
    const how = await done;
    closed = true; clearTimeout(timer); open = null;
    dlg.remove();
    if (engine && busy) { engine.stop(); warm = false; }
    await putReal();
    if (how !== 'ok' || ST.asm !== real) { if (framed) ctx.highlightAsm(); return; }
    const o = opts(), record = last.record;
    try { G.applyRecord(JSON.parse(JSON.stringify(real)), record, o); } catch (err) { status(err.message); return; }   // tried on a copy first
    const r = commitAsm(gw(gid ? 'mw1669.undo.edit' : 'mw1669.undo.insert'), () => G.applyRecord(ST.asm, record, o));
    ST.asmSel = { kind: 'sub', id: r.group.id };
    ctx.renderAll(); ctx.highlightAsm();
    status(gw(gid ? 'mw1669.ui.rebuilt' : 'mw1669.ui.inserted', { name: r.group.name, n: SUB.subMembers(ST.asm, r.group.id).length }) + (r.lostJoints.length ? ' ' + gw('mw1669.ui.lost_done', { names: r.lostJoints.join(', ') }) : ''), true);
  }

  async function insert() {
    if (!ST.asm) return;
    await dialog({});
  }

  /** Edit values / Edit script: hand edits inside are asked about first, never overwritten silently. */
  async function edit(gid, { script = false } = {}) {
    const g = ST.asm && SUB.subById(ST.asm, gid);
    if (!g?.gen) return;
    if (g.parent) { status(gw(G.nestedGen(ST.asm, gid) ? 'mw1669.err.nested' : 'mw1669.err.inner')); return; }
    if (G.changedByHand(ST.asm, gid)) {
      const go = await ask({ title: gw('mw1669.ui.hand_title'), text: gw('mw1669.ui.hand_text', { name: g.name }),
        buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['break', gw('mw1669.ui.break'), 'pc-btn btn-line btn-xs-cc'], ['again', gw('mw1669.ui.rebuild'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
      if (go === 'break') { breakLink(gid); return; }
      if (go !== 'again') return;
    }
    await dialog({ gid, showScript: script });
  }

  function breakLink(gid) {
    const g = ST.asm && SUB.subById(ST.asm, gid);
    if (!g?.gen) return;
    commitAsm(gw('mw1669.undo.break'), () => G.breakLink(ST.asm, gid));
    status(gw('mw1669.ui.broken', { name: g.name }));
  }

  /** The buttons in the group's Properties panel, and the items of its menu in the tree. */
  const actions = (g) => [['genEdit', gw('mw1669.ui.edit_values'), () => edit(g.id), 'bi-sliders'], ['genScriptEdit', gw('mw1669.ui.edit_script'), () => edit(g.id, { script: true }), 'bi-code-slash'], ['genBreak', gw('mw1669.ui.break'), () => breakLink(g.id), 'bi-x-octagon']];
  const section = (g) => el('div', { className: 'pc-block' },
    el('p', { className: 'pc-note', dataset: { genAbout: '' } }, gw('mw1669.ui.about', { title: g.gen.title, lang: t('scriptfeat.lang.' + g.gen.lang) })),
    el('div', { className: 'pc-actions' }, ...actions(g).map(([key, label, act]) => btn(label, act, 'pc-btn btn-line btn-xs-cc', { dataset: { [key]: '' } }))));
  const menu = (g) => (g.gen ? actions(g).map(([, label, act, icon]) => [label, icon, act]) : []);

  return { insert, edit, breakLink, section, menu, dialogOpen: () => !!open };
}
