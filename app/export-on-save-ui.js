/* SPDX-License-Identifier: Apache-2.0 */
/**
 * export-on-save-ui.js — the dialog and the line under Save for "Export on every save" (0.14 MW.590; DWG, When and Write now 0.17 MW.1175;
 * the rules are in export-on-save.js).
 *
 *   mountExportOnSave({ ST, el, ask, status, t, hist, host, makers, fileBase }) → { open, afterSave, clear, watch }
 *     makers.step() / .stl() / .3mf() / .pdf() / .dxf() / .dwg(): run the Export menu's own writer; the file it would download is caught (ST.capture).
 *     dwg() returns the sheets' names, one for each file.
 *     host: the shell's file host (folderOf for Studio, pickFolder for a browser that keeps a folder)
 *   open()        the dialog (Export menu › Export on every save…)
 *   afterSave(r)  after a real Save (not the automatic copy): writes the chosen formats beside the part, says so on the line; never throws
 *   watch()       with When on a status: says on the line that the next save will write, and takes it back after an undo
 *
 * The status the drawing had at the last save (or when the file was opened) is kept on the document's undo history, never in the file:
 * it is read just before the first change (hist.push) and again at each save.
 */
import { FORMATS, WHEN, DEFAULT_PATTERN, cleanExportOnSave, runExportOnSave, statusSnapshot, dueNow } from './export-on-save.js';
import { statusWord } from './drawing-status.js';

const bytesOf = async (b) => (typeof b === 'string' ? new TextEncoder().encode(b) : b instanceof Blob ? new Uint8Array(await b.arrayBuffer()) : b instanceof Uint8Array ? b : new Uint8Array(b));
const extOf = (name) => (/\.([A-Za-z0-9]+)$/.exec(String(name)) || [])[1]?.toLowerCase() || '';

export function mountExportOnSave({ ST, el, ask, status, t, hist, asmHist, host, makers, fileBase, threads }) {
  // MW.1511: an assembly carries the same setting; its undo steps and its "saved" state are its own
  const isAsm = () => ST.mode === 'assembly';
  const theDoc = () => (isAsm() ? ST.asm : ST.part);
  const theHist = () => (isAsm() ? asmHist : hist);
  const theName = () => (isAsm() ? (ST.asm.name || 'assembly').replace(/[^A-Za-z0-9 _.-]+/g, '_').trim().slice(0, 80) || 'assembly' : fileBase() || ST.part.name || 'part');
  let lineEl = null;
  let dueShown = false, running = 0, queue = Promise.resolve();   // one export at a time: ST.capture is one list

  const showLine = (text, { off = false, bad = false } = {}) => {
    if (!lineEl) {
      lineEl = el('div', { className: 'pc-note pc-export-line', role: 'status', dataset: { exportOnSaveLine: '1' }, style: 'margin:.25rem .5rem;display:flex;gap:.5rem;align-items:center' });
      const anchor = document.querySelector('[data-status]');
      if (anchor && anchor.parentElement) anchor.insertAdjacentElement('afterend', lineEl); else document.body.append(lineEl);
    }
    dueShown = false;
    lineEl.replaceChildren(el('span', { dataset: { exportOnSaveText: '1' }, className: bad ? 'is-bad' : '' }, text));
    lineEl.hidden = !text;
    if (off) lineEl.append(el('button', { type: 'button', className: 'pc-linkbtn', dataset: { exportOnSaveOff: '1' }, onclick: () => { switchOff(); } }, t('eos.switch_off')));
  };
  const clear = () => { dueShown = false; if (lineEl) { lineEl.hidden = true; lineEl.replaceChildren(); } };

  // ---- the status at the last save or the opening (MW.1175)
  const baseline = () => theHist().h.eosBase ?? statusSnapshot(theDoc());
  const keepBaseline = () => { if (theHist().h.eosBase === undefined) theHist().h.eosBase = statusSnapshot(theDoc()); };
  /** MW.1511: a status the rule waits for is written at once, from the document as it stands; the next save writes it again. */
  function watch() {
    if (running || !theDoc()) return;
    const cfg = cleanExportOnSave(theDoc().exportOnSave);
    if (!cfg || !cfg.on || !cfg.when || ST.mode === 'sketch' || ST.mode === 'pick') return;
    const h = theHist().h, now = statusSnapshot(theDoc());
    const due = dueNow(cfg, { statusBefore: h.eosWritten ?? baseline(), statusNow: now });
    if (!due.due) return;
    h.eosWritten = now;   // asked once for this status; if it fails, the next save tries again
    writeOnStatus(cfg, due);
  }
  async function writeOnStatus(cfg, due) {
    const unsaved = t(isAsm() ? 'eos.asm_due_status_unsaved' : 'eos.due_status_unsaved');
    running++;   // held over the folder question too
    try {
      const dir = await folder(true);
      await inTurn(async () => {
        showLine(t('eos.writing'));
        const { res, wrote, said, secs } = await writeAll(cfg, dir);
        const head = [t('eos.wrote_status', { status: statusWord(due.status) || t('draw.maturity.panel.none') })];
        if (wrote.length) head.push(t('eos.wrote', { files: wrote.join(', '), secs }), unsaved);
        showLine([...head, ...said].join(' '), { off: true, bad: res.failed > 0 });
      });
    } catch (e) { showLine(t('eos.failed_all', { reason: String((e && e.message) || e) }), { off: true, bad: true }); }
    finally { running--; setTimeout(watch, 0); }   // the status may have changed again meanwhile
  }
  // every change and every undo is looked at once it is done; push is called before the change, so the first one still sees the file's status
  for (const [stack, mine] of [[hist, () => ST.part], [asmHist, () => ST.asm]]) {
    for (const name of ['push', 'undo', 'redo']) {
      if (!stack) continue;
      const own = stack[name].bind(stack);
      stack[name] = (doc, ...rest) => { if (doc === mine() && theDoc() === doc) keepBaseline(); const r = own(doc, ...rest); setTimeout(watch, 0); return r; };
    }
  }

  function setSetting(cfg, keep) {   // an undo step; the part file carries it (version 54, an assembly 38) only while it is on
    const d = theDoc();
    theHist().push(d, t('eos.undo'));
    if (cfg && cfg.on) d.exportOnSave = cfg; else delete d.exportOnSave;
    if (!isAsm()) { if (keep === true) delete d.keepExportDesigns; else if (keep === false) d.keepExportDesigns = false; }   // MW.1439: absent = on
    if (isAsm()) ST.asmDirty = true; else ST.dirty = true;
    window.ccWorkspaceEngine?.refresh?.();
  }
  function switchOff() { setSetting(null); showLine(t('eos.switched_off')); }

  /** Where the files go: Studio keeps the part's own folder; a browser keeps a folder handle for the session (asked once). */
  async function folder(askNow) {
    if (host.kind === 'desktop' || host.desktop) {
      const target = isAsm() ? ST.asmFile : ST.saveTarget;
      const f = target ? host.folderOf?.(target) : null;
      if (f && f.writable !== false) return f;
      throw new Error(t('eos.needs_saved'));
    }
    if (ST.exportFolder) return ST.exportFolder;
    if (askNow) {
      const f = await host.pickFolder({ write: true, id: 'partcraft-export', title: t('eos.pick_folder') });
      if (f) { ST.exportFolder = f; return f; }
    }
    throw new Error(t('eos.needs_folder'));
  }

  /** Run one of the Export menu's writers with the download caught: → [{bytes, ext, name}] */
  async function produce(format) {
    ST.capture = [];
    try {
      const run = isAsm() ? makers.asm && (() => makers.asm(format)) : makers[format];
      if (!run) throw new Error(t('eos.no_maker', { format: format.toUpperCase() }));
      const made = await run();
      const got = ST.capture.slice();
      if (!got.length) throw new Error(t('eos.nothing_made', { format: format.toUpperCase() }));
      const out = [];
      for (const [i, g] of got.entries()) {
        out.push({ bytes: await bytesOf(g.bytes), ext: extOf(g.name) || format, ...(Array.isArray(made) ? { sheet: made[i] || '', perSheet: true } : { sheet: format === 'pdf' ? 'Sheet1' : '' }) });   // i18n-ignore: a file name part
      }
      return out;
    } finally { ST.capture = null; }
  }

  /** Write the formats of `cfg` into `dir`. → {res, wrote (names), said (the failures and notes)} */
  async function writeAll(cfg, dir, force = false) {
    running++;
    ST.captureNote = null;   // a thread the kernel could not cut (export-threads-ui.js)
    ST.captureCfg = cfg;
    try {
      const res = await runExportOnSave(cfg, {
        name: theName(), produce, force, write: async (file, bytes) => { await dir.write(file, bytes); },
      });
      const wrote = res.files.filter((f) => f.ok).map((f) => f.file);
      const said = res.files.filter((f) => !f.ok).map((b) => t('eos.failed_one', { what: b.file || b.format.toUpperCase(), reason: b.error }));
      if (ST.captureNote) { said.push(ST.captureNote); ST.captureNote = null; }
      return { res, wrote, said, secs: (res.ms / 1000).toFixed(1) };
    } finally { running--; ST.captureCfg = null; }
  }
  const inTurn = (job) => { const p = queue.then(job); queue = p.catch(() => {}); return p; };

  /** What this save does is decided now, from the status as saved; the writing waits for an export still running. */
  function afterSave(r) {
    if (r && r.ok === false) return queue;
    if (!theDoc()) return queue;
    const doc = theHist().h, before = baseline(), now = statusSnapshot(theDoc());
    doc.eosBase = now; doc.eosWritten = now;
    return inTurn(async () => {
      try {
        const cfg = cleanExportOnSave(theDoc()?.exportOnSave);
        if (!cfg || !cfg.on) { clear(); return; }
        const due = dueNow(cfg, { statusBefore: before, statusNow: now });
        if (!due.due) { showLine(t(due.why === 'unchanged' ? 'eos.nothing_due' : 'eos.nothing_due_released'), { off: true }); return; }
        const again = () => { doc.eosBase = before; };   // nothing or not all was written: the next save tries again
        let dir;
        try { dir = await folder(true); } catch (e) { again(); showLine(t('eos.failed_all', { reason: e.message }), { off: true, bad: true }); return; }
        showLine(t('eos.writing'), { off: false });
        const { res, wrote, said, secs } = await writeAll(cfg, dir);
        if (res.failed) again();
        const head = [];
        if (due.status) head.push(t('eos.wrote_status', { status: statusWord(due.status) || t('draw.maturity.panel.none') }));
        if (wrote.length) head.push(t('eos.wrote', { files: wrote.join(', '), secs }));
        showLine([...head, ...said].join(' ') || t('eos.wrote_none'), { off: true, bad: res.failed > 0 });
      } catch (e) { doc.eosBase = before; showLine(t('eos.failed_all', { reason: String((e && e.message) || e) }), { off: true, bad: true }); }   // the save itself is already done
    });
  }

  /** Write the ticked formats now, save or no save. → the sentence for the dialog and the line. */
  async function writeNow(cfg) {
    if (running) return { text: t('eos.busy'), bad: true };
    if (!cfg?.formats.length) return { text: t('eos.none_ticked'), bad: true };
    running++;   // held over the folder question too
    try {
      const dir = await folder(true);
      return await inTurn(async () => {
        showLine(t('eos.writing'));
        const { res, wrote, said, secs } = await writeAll(cfg, dir, true);
        const text = [...(wrote.length ? [t('eos.wrote_now', { files: wrote.join(', '), secs })] : []), ...said].join(' ') || t('eos.wrote_none');
        showLine(text, { off: !!theDoc().exportOnSave, bad: res.failed > 0 });
        return { text, bad: res.failed > 0 };
      });
    } catch (e) {
      const text = String((e && e.message) || e);
      showLine(text, { off: !!theDoc().exportOnSave, bad: true });
      return { text, bad: true };
    } finally { running--; }
  }

  async function open() {
    const asm = isAsm();
    const cur = cleanExportOnSave(theDoc().exportOnSave) || { on: false, formats: ['step'], pattern: DEFAULT_PATTERN };
    const on = el('input', { type: 'checkbox', checked: cur.on, dataset: { eosOn: '1' } });
    const ticks = FORMATS.map((f) => el('input', { type: 'checkbox', checked: cur.formats.includes(f), value: f, dataset: { eosFormat: f } }));
    const pattern = el('input', { type: 'text', className: 'pc-input', value: cur.pattern, maxLength: 120, dataset: { eosPattern: '1' } });
    const cut = asm ? null : threads?.row({ on: !!cur.cutThreads, clearance: cur.threadClearance ?? threads.chosen().clearance });
    const when = el('select', { className: 'pc-input', dataset: { eosWhen: '1' } }, ...WHEN.map((w) => el('option', { value: w }, t('eos.when.' + w))));
    when.value = cur.when || 'save';
    // the settings the dialog shows now; null: the thread row said why not
    const shown = (isOn) => {
      const choice = cut ? cut.value() : null;
      if (cut && !choice) return null;
      // a part with no cosmetic thread shows the row greyed: what was set before is kept
      const gone = asm || !threads?.count();
      return cleanExportOnSave({ on: isOn, formats: ticks.filter((c) => c.checked).map((c) => c.value), pattern: pattern.value, when: when.value,
        cutThreads: gone ? cur.cutThreads : choice?.on, threadClearance: gone ? cur.threadClearance : choice?.clearance });
    };
    const saidNow = el('p', { className: 'pc-note', role: 'status', dataset: { eosSaid: '1' } });
    saidNow.hidden = true;
    const now = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { eosNow: '1' }, onclick: async () => {
      const cfg = shown(true);
      if (!cfg) return;
      now.disabled = true;
      saidNow.hidden = false; saidNow.className = 'pc-note'; saidNow.textContent = t('eos.writing');
      const r = await writeNow(cfg);
      saidNow.textContent = r.text; saidNow.className = 'pc-note' + (r.bad ? ' is-bad' : '');
      now.disabled = false;
    } }, t('eos.write_now'));
    const keepBox = el('input', { type: 'checkbox', checked: ST.part.keepExportDesigns !== false, dataset: { eosKeepDesign: '1' } });   // MW.1439: for every export, by hand too
    const body = el('div', { className: 'pc-form', dataset: { exportOnSave: '1' } },
      el('p', { className: 'pc-note' }, t(asm ? 'eos.asm_intro' : 'eos.intro')),
      el('p', { className: 'pc-note', dataset: { eosWhat: asm ? 'assembly' : 'part' } }, t(asm ? 'eos.asm_note' : 'eos.dxf_note')),
      el('label', { className: 'pc-field' }, on, el('span', {}, t('eos.also_write'))),
      ...FORMATS.map((f, i) => el('label', { className: 'pc-field' }, ticks[i], el('span', {}, t(f === 'dxf' ? 'eos.fmt.dxf_sheets' : 'eos.fmt.' + f)))),
      el('label', { className: 'pc-field' }, el('span', {}, t('eos.pattern')), pattern),
      // an assembly drawing has no status box, so the choice is only shown where a file already carries one
      asm && !cur.when ? null : el('label', { className: 'pc-field' }, el('span', {}, t('eos.when.label')), when),
      el('p', { className: 'pc-note' }, t(asm ? 'eos.asm_folder_note' : 'eos.folder_note')), cut?.node,
      el('div', { className: 'pc-actions' }, now), saidNow,
      asm ? null : el('label', { className: 'pc-field' }, keepBox, el('span', {}, t('eos.keep_design'))),
      asm ? null : el('p', { className: 'pc-note' }, t('eos.keep_design.note')));
    const key = await ask({ title: t('eos.title'), body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['save', t('eos.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    if (key !== 'save') return;
    const next = shown(on.checked);
    if (!next) return;
    if (on.checked && !next.formats.length) { status(t('eos.none_ticked'), true); return; }
    setSetting(next, keepBox.checked);
    watch();
    if (next.on) {
      try { await folder(true); status(t(asm ? 'eos.asm_on_said' : 'eos.on_said', { formats: next.formats.map((f) => f.toUpperCase()).join(', ') })); }
      catch (e) { status(e.message, true); }
    } else if (cur.on) status(t('eos.switched_off'));   // MW.1439: Keep with it off before changed only the design setting
  }

  return { open, afterSave, clear, watch };
}
