/* SPDX-License-Identifier: Apache-2.0 */
/**
 * export-on-save-ui.js — the dialog and the line under Save for "Export on every save" (0.14 MW.590; the rules are in export-on-save.js).
 *
 *   mountExportOnSave({ ST, el, ask, status, t, hist, host, makers, fileBase }) → { open, afterSave, clear }
 *     makers.step() / .stl() / .3mf() / .pdf() / .dxf(): run the Export menu's own writer; the file it would download is caught (ST.capture)
 *     host: the shell's file host (folderOf for Studio, pickFolder for a browser that keeps a folder)
 *   open()        the dialog (Export menu › Export on every save…)
 *   afterSave(r)  after a real Save (not the automatic copy): writes the chosen formats beside the part, says so on the line; never throws
 */
import { FORMATS, DEFAULT_PATTERN, cleanExportOnSave, runExportOnSave } from './export-on-save.js';

const bytesOf = async (b) => (typeof b === 'string' ? new TextEncoder().encode(b) : b instanceof Blob ? new Uint8Array(await b.arrayBuffer()) : b instanceof Uint8Array ? b : new Uint8Array(b));
const extOf = (name) => (/\.([A-Za-z0-9]+)$/.exec(String(name)) || [])[1]?.toLowerCase() || '';

export function mountExportOnSave({ ST, el, ask, status, t, hist, host, makers, fileBase, threads }) {
  let lineEl = null;

  const showLine = (text, { off = false, bad = false } = {}) => {
    if (!lineEl) {
      lineEl = el('div', { className: 'pc-note pc-export-line', role: 'status', dataset: { exportOnSaveLine: '1' }, style: 'margin:.25rem .5rem;display:flex;gap:.5rem;align-items:center' });
      const anchor = document.querySelector('[data-status]');
      if (anchor && anchor.parentElement) anchor.insertAdjacentElement('afterend', lineEl); else document.body.append(lineEl);
    }
    lineEl.replaceChildren(el('span', { dataset: { exportOnSaveText: '1' }, className: bad ? 'is-bad' : '' }, text));
    lineEl.hidden = !text;
    if (off) lineEl.append(el('button', { type: 'button', className: 'pc-linkbtn', dataset: { exportOnSaveOff: '1' }, onclick: () => { switchOff(); } }, t('eos.switch_off')));
  };
  const clear = () => { if (lineEl) { lineEl.hidden = true; lineEl.replaceChildren(); } };

  function setSetting(cfg) {   // an undo step; the part file carries it (version 54) only while it is on
    hist.push(ST.part, t('eos.undo'));
    if (cfg && cfg.on) ST.part.exportOnSave = cfg; else delete ST.part.exportOnSave;
    ST.dirty = true;
    window.ccWorkspaceEngine?.refresh?.();
  }
  function switchOff() { setSetting(null); showLine(t('eos.switched_off')); }

  /** Where the files go: Studio keeps the part's own folder; a browser keeps a folder handle for the session (asked once). */
  async function folder(askNow) {
    if (host.kind === 'desktop' || host.desktop) {
      const f = ST.saveTarget ? host.folderOf?.(ST.saveTarget) : null;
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
      const run = makers[format];
      if (!run) throw new Error(t('eos.no_maker', { format: format.toUpperCase() }));
      await run();
      const got = ST.capture.slice();
      if (!got.length) throw new Error(t('eos.nothing_made', { format: format.toUpperCase() }));
      const out = [];
      for (const g of got) out.push({ bytes: await bytesOf(g.bytes), ext: extOf(g.name) || format, sheet: format === 'pdf' ? 'Sheet1' : '' });   // i18n-ignore: a file name part
      return out;
    } finally { ST.capture = null; }
  }

  async function afterSave(r) {
    try {
      const cfg = cleanExportOnSave(ST.part?.exportOnSave);
      if (!cfg || !cfg.on || ST.mode === 'assembly') { clear(); return; }
      if (r && r.ok === false) return;
      let dir;
      try { dir = await folder(true); } catch (e) { showLine(t('eos.failed_all', { reason: e.message }), { off: true, bad: true }); return; }
      showLine(t('eos.writing'), { off: false });
      ST.captureNote = null;   // a thread the kernel could not cut (export-threads-ui.js)
      const res = await runExportOnSave(cfg, {
        name: fileBase() || ST.part.name || 'part', produce, write: async (file, bytes) => { await dir.write(file, bytes); },
      });
      const wrote = res.files.filter((f) => f.ok).map((f) => f.file), bad = res.files.filter((f) => !f.ok);
      const secs = (res.ms / 1000).toFixed(1);
      const parts = [];
      if (wrote.length) parts.push(t('eos.wrote', { files: wrote.join(', '), secs }));
      for (const b of bad) parts.push(t('eos.failed_one', { what: b.file || b.format.toUpperCase(), reason: b.error }));
      if (ST.captureNote) { parts.push(ST.captureNote); ST.captureNote = null; }
      showLine(parts.join(' ') || t('eos.wrote_none'), { off: true, bad: bad.length > 0 });
    } catch (e) { showLine(t('eos.failed_all', { reason: String((e && e.message) || e) }), { off: true, bad: true }); }   // the save itself is already done
  }

  async function open() {
    if (ST.mode === 'assembly') { status(t('eos.part_only'), true); return; }
    const cur = cleanExportOnSave(ST.part.exportOnSave) || { on: false, formats: ['step'], pattern: DEFAULT_PATTERN };
    const on = el('input', { type: 'checkbox', checked: cur.on, dataset: { eosOn: '1' } });
    const ticks = FORMATS.map((f) => el('input', { type: 'checkbox', checked: cur.formats.includes(f), value: f, dataset: { eosFormat: f } }));
    const pattern = el('input', { type: 'text', className: 'pc-input', value: cur.pattern, maxLength: 120, dataset: { eosPattern: '1' } });
    const cut = threads?.row({ on: !!cur.cutThreads, clearance: cur.threadClearance ?? threads.chosen().clearance });
    const body = el('div', { className: 'pc-form', dataset: { exportOnSave: '1' } },
      el('p', { className: 'pc-note' }, t('eos.intro')),
      el('label', { className: 'pc-field' }, on, el('span', {}, t('eos.also_write'))),
      ...FORMATS.map((f, i) => el('label', { className: 'pc-field' }, ticks[i], el('span', {}, t('eos.fmt.' + f)))),
      el('label', { className: 'pc-field' }, el('span', {}, t('eos.pattern')), pattern),
      el('p', { className: 'pc-note' }, t('eos.folder_note')), cut?.node);
    const key = await ask({ title: t('eos.title'), body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['save', t('eos.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    if (key !== 'save') return;
    const choice = cut ? cut.value() : null;
    if (cut && !choice) return;
    // a part with no cosmetic thread shows the row greyed: what was set before is kept
    const gone = !threads?.count();
    const next = cleanExportOnSave({ on: on.checked, formats: ticks.filter((c) => c.checked).map((c) => c.value), pattern: pattern.value,
      cutThreads: gone ? cur.cutThreads : choice?.on, threadClearance: gone ? cur.threadClearance : choice?.clearance });
    if (on.checked && !next.formats.length) { status(t('eos.none_ticked'), true); return; }
    setSetting(next);
    if (next.on) {
      try { await folder(true); status(t('eos.on_said', { formats: next.formats.map((f) => f.toUpperCase()).join(', ') })); }
      catch (e) { status(e.message, true); }
    } else status(t('eos.switched_off'));
  }

  return { open, afterSave, clear };
}
