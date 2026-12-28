/* SPDX-License-Identifier: Apache-2.0 */
/**
 * step-batch-ui.js — "Open many STEP files" (0.12 SU.615, session cmp-partcraft): the dialog over step-batch.js.
 * File > Open many STEP files (or drop two or more STEP files on the stage): pick files, a folder (Studio's folder dialog, or
 * the browser's), or a zip; each file is read in turn with a progress list; the report says per file opened, opened with
 * warnings, or failed and why; "Open the project" makes the one assembly. mountStepBatch(mc) is called once by init().
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import * as A from './assembly.js';
import { setStepOpenHost } from './step-open-as-ui.js';   // MW.1170: File > Open > An assembly
import { filePicker, fromFile } from './file-pick.js';   // MW.382: the picker, shared with Several files

const isStepish = (n) => /\.(step|stp|zip)$/i.test(n);

export function mountStepBatch(mc) {
  const { ST, status, openText, confirmDiscard, closeAssembly, download, settings, persist } = mc;
  let busy = false;

  function reasonText(why) {
    if (!why) return t('step.batch.cannot_read');
    return why.text ? why.text : why.key ? t(why.key, why.vars || {}) : t('step.batch.cannot_read');   // an add-on importer's refusal is already a sentence
  }
  const warnText = (w) => (w.text ? w.text : t(w.key, w.vars || {}));
  /** 0.12: with an add-on registered for STEP files, each file goes through its importer (one after another, its busy card with Stop); null = this app's own reader. */
  function addonReader(dlg) {
    const imp = window.ccAddons?.importerFor?.('x.step');
    if (!imp) return null;
    return async (name, bytes) => {
      // the shell's busy card opens in the page; a modal dialog is above the page, so its card stack is made inside this dialog
      if (!document.getElementById('shell-busy-stack')) dlg.append(el('div', { id: 'shell-busy-stack', className: 'shell-busy-stack' }));
      const base = String(name).split('/').pop();
      try { return await imp.read(new File([bytes], base)); } finally {
        const stack = document.getElementById('shell-busy-stack');
        if (stack && stack.parentElement === dlg && !stack.children.length) stack.remove();
      }
    };
  }

  function report(out, projectName) {
    const rows = [['file', 'result', 'details']];
    for (const r of out.results) rows.push([r.name, r.status, r.why ? reasonText(r.why) : r.warnings.map((w) => t(w.key, w.vars || {})).join(' | ')]);
    for (const s of out.skipped) rows.push([s.name, 'skipped', t('step.batch.skipped_' + s.why)]);
    const q = (v) => '"' + String(v).replace(/"/g, '""') + '"';
    return projectName + '\r\n' + rows.map((r) => r.map(q).join(',')).join('\r\n') + '\r\n';
  }

  async function openManySteps(preset = null) {
    if (busy) return;
    if (!(await confirmDiscard())) return;
    busy = true;
    const SB = await import('./step-batch.js');
    let inputs = preset || [];
    let out = null, stop = false, running = false;
    const dlg = el('dialog', { className: 'pc-dialog pc-dialog-wide', 'aria-labelledby': 'pc-sb-h', dataset: { stepBatch: '' } });
    const rowsEl = el('ul', { className: 'pc-sb-rows list-unstyled', dataset: { sbRows: '' } });
    const bar = el('div', { className: 'progress', role: 'progressbar', 'aria-label': t('step.batch.progress_label'), hidden: true }, el('div', { className: 'progress-bar', style: 'width:0%' }));
    const summary = el('p', { className: 'pc-note', dataset: { sbSummary: '' }, 'aria-live': 'polite' });
    const nameIn = el('input', { type: 'text', className: 'form-control', value: t('step.batch.project_default'), maxLength: 100, dataset: { sbName: '' }, 'aria-label': t('step.batch.project_name') });
    // how the parts are named; kept with PartCraft's other small choices. An add-on reader makes one part per file, so no choice then
    const namesIn = el('select', { className: 'form-select', dataset: { sbPartNames: '' }, 'aria-describedby': 'pc-sb-names-help' },
      el('option', { value: 'auto' }, t('step.batch.names_auto')), el('option', { value: 'solid' }, t('step.batch.names_solid')), el('option', { value: 'file' }, t('step.batch.names_file')));
    const namesHelp = el('p', { className: 'pc-note', id: 'pc-sb-names-help', dataset: { sbNamesHelp: '' } });
    const sayNames = () => { namesHelp.textContent = t('step.batch.names_' + namesIn.value + '_help'); };
    namesIn.value = settings.stepPartNames;
    sayNames();
    namesIn.addEventListener('change', () => { settings.stepPartNames = namesIn.value; persist(); sayNames(); if (out) unread(); });
    const pick = filePicker({ accept: '.step,.stp,.zip', keep: isStepish, host: () => mc.fileHost, folderId: 'partcraft-step-batch',
      buttons: { files: t('step.batch.pick_files'), folder: t('step.batch.pick_folder') },
      dataset: { files: 'sbPickFiles', folder: 'sbPickFolder', filesInput: 'sbFiles', folderInput: 'sbFolderInput' },
      onList: (list) => setInputs(list), onEmptyFolder: () => { summary.textContent = t('step.batch.folder_empty'); } });
    const { bFiles, bFolder, filesIn, folderIn } = pick;
    const bRun = el('button', { type: 'button', className: 'pc-btn btn-plot btn-xs-cc is-primary', disabled: true, dataset: { key: 'run', sbRun: '' } }, t('step.batch.read'));
    const bOpen = el('button', { type: 'button', className: 'pc-btn btn-plot btn-xs-cc is-primary', hidden: true, dataset: { key: 'open', sbOpen: '' } }, t('step.batch.open_project'));
    const bSave = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', hidden: true, dataset: { key: 'report', sbReport: '' } }, t('step.batch.save_report'));
    const bStop = el('button', { type: 'button', className: 'pc-btn btn-line btn-danger btn-xs-cc', hidden: true, dataset: { key: 'stop', sbStop: '' } }, t('step.batch.stop'));
    const bClose = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { key: 'cancel', sbClose: '' } }, t('app.btn.cancel'));
    const viaAddon = !!window.ccAddons?.importerFor?.('x.step');   // 0.12: an add-on reads the files (one part per file, names and colours kept)
    const intro = el('p', { className: 'pc-note' }, t(viaAddon ? 'step.batch.intro_addon' : 'step.batch.intro'));
    const facts = el('p', { className: 'pc-note' }, t(viaAddon ? 'step.batch.what_comes_addon' : 'step.batch.what_comes'));

    const draw = (states = new Map()) => {
      rowsEl.replaceChildren();
      const names = out ? out.results.map((r) => r.name) : states.size ? [...states.keys()] : inputs.map((i) => i.name);   // while reading, a zip is already its STEP files
      if (!names.length) { rowsEl.append(el('li', { className: 'pc-muted' }, t('step.batch.none_picked'))); return; }
      const shown = names.slice(0, 600);
      for (const n of shown) {
        const r = out && out.results.find((x) => x.name === n);
        const state = r ? r.status : states.get(n) || 'queued';
        const word = { queued: t('step.batch.st_queued'), reading: t('step.batch.st_reading'), opened: t('step.batch.st_opened'), warnings: t('step.batch.st_warnings'), failed: t('step.batch.st_failed') }[state];
        const icon = { queued: 'bi-hourglass', reading: 'bi-arrow-repeat', opened: 'bi-check-circle', warnings: 'bi-exclamation-triangle', failed: 'bi-x-circle' }[state];
        const li = el('li', { className: 'pc-sb-row st-' + state, dataset: { sbRow: n, status: state } },
          el('i', { className: 'bi ' + icon, 'aria-hidden': 'true' }), ' ', el('strong', {}, n), ' ', el('span', { className: 'pc-muted' }, word));
        if (r && r.status === 'failed') li.append(el('div', { className: 'pc-sb-why', dataset: { sbWhy: '' } }, reasonText(r.why)));
        if (r && r.status !== 'failed') {
          const bits = [t('step.batch.row_facts', { solids: r.solids, faces: r.faces, products: r.products })];
          li.append(el('div', { className: 'pc-muted' }, bits.join(' ')));
          if (r.tree && r.tree.length > 1) li.append(el('details', { dataset: { sbTree: '' } }, el('summary', {}, t('step.batch.tree', { n: r.tree.length })),
            el('ul', { className: 'list-unstyled' }, ...r.tree.slice(0, 200).map((x) => el('li', { style: 'padding-left:' + (x.depth * 1.25) + 'rem' }, x.name + (x.count > 1 ? ' ×' + x.count : ''))))));
          if (r.warnings.length) li.append(el('ul', { className: 'pc-sb-warn', dataset: { sbWarn: '' } }, ...r.warnings.map((w) => el('li', {}, warnText(w)))));
        }
        rowsEl.append(li);
      }
      if (names.length > shown.length) rowsEl.append(el('li', { className: 'pc-muted' }, t('step.batch.more_rows', { n: names.length - shown.length })));
    };

    const setInputs = async (list) => {
      const expanded = [];
      for (const f of list) expanded.push(f);
      inputs = inputs.concat(expanded);
      unread();
    };
    /** What was read no longer fits (more files, another way of naming): read again. */
    const unread = () => {
      out = null; bOpen.hidden = true; bSave.hidden = true; summary.textContent = '';
      bRun.hidden = false; bRun.disabled = !inputs.length; bClose.textContent = t('app.btn.cancel');
      draw();
    };
    const run = async () => {
      if (running || !inputs.length) return;
      running = true; stop = false;
      bRun.hidden = true; bFiles.disabled = true; bFolder.disabled = true; nameIn.disabled = true; namesIn.disabled = true; bStop.hidden = false; bStop.disabled = false; bar.hidden = false;
      const states = new Map();
      const fill = bar.firstElementChild;
      try {
        out = await SB.openMany(inputs, {
          name: nameIn.value.trim() || t('step.batch.project_default'),
          partNames: namesIn.value,
          shouldStop: () => stop,
          addon: addonReader(dlg),
          onProgress: (e) => {
            if (e.phase === 'start') { for (const n of e.files) states.set(n, 'queued'); out = null; draw(states); }
            else if (e.phase === 'reading') { states.set(e.name, 'reading'); fill.style.width = Math.round((e.index / e.total) * 100) + '%'; draw(states); rowsEl.querySelector('.st-reading')?.scrollIntoView({ block: 'nearest' }); }
            else if (e.phase === 'read') { states.set(e.name, e.result.status); fill.style.width = Math.round(((e.index + 1) / e.total) * 100) + '%'; }
          },
        });
      } catch (err) {
        summary.textContent = t('step.batch.run_failed', { why: String(err && err.message ? err.message : err) });
        running = false; bStop.hidden = true; bRun.hidden = false; bFiles.disabled = false; bFolder.disabled = false; nameIn.disabled = false; namesIn.disabled = false;
        return;
      }
      running = false; bStop.hidden = true; bar.hidden = true; bFiles.disabled = false; bFolder.disabled = false; nameIn.disabled = false; namesIn.disabled = false;
      const c = out.counts;
      summary.textContent = t('step.batch.summary', { files: c.files, opened: c.opened, warnings: c.warnings, failed: c.failed, parts: c.parts, instances: c.instances })
        + (out.skipped.length ? ' ' + t('step.batch.skipped_n', { n: out.skipped.length }) : '') + (stop || out.stopped ? ' ' + t('step.batch.stopped') : '');
      draw();
      bSave.hidden = false;
      bOpen.hidden = !out.asm; bOpen.disabled = !out.asm;
      bRun.hidden = true; bClose.textContent = t('app.btn.close');
      status(summary.textContent);
    };
    bRun.addEventListener('click', run);
    bStop.addEventListener('click', () => { stop = true; bStop.disabled = true; document.querySelector('#shell-busy-stack [data-shell-busy-stop]')?.click(); });   // the file being read by an add-on stops too
    bSave.addEventListener('click', () => { if (out) download(new TextEncoder().encode(report(out, nameIn.value || t('step.batch.project_default'))), 'step-batch-report.csv', 'text/csv'); });
    // files dropped on the dialog
    dlg.addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
    dlg.addEventListener('drop', async (e) => { e.preventDefault(); if (running) return; await setInputs(pick.fromDrop(e.dataTransfer?.files)); });

    dlg.append(
      el('div', { className: 'pc-dialog-head' }, el('h2', { className: 'pc-h', id: 'pc-sb-h' }, t('step.batch.title'))),
      el('div', { className: 'pc-dialog-text' }, intro, facts,
        el('div', { className: 'd-flex flex-wrap gap-2 mb-2' }, bFiles, bFolder, filesIn, folderIn),
        el('label', { className: 'pc-mesh-row' }, el('span', {}, t('step.batch.project_name')), nameIn),
        ...(viaAddon ? [] : [el('label', { className: 'pc-mesh-row mt-2' }, el('span', {}, t('step.batch.part_names')), namesIn), namesHelp]),
        bar, summary, rowsEl),
      el('div', { className: 'pc-dialog-foot' }, bClose, bStop, bSave, bRun, bOpen));
    dlg.addEventListener('click', (e) => { const b = e.target.closest('button[data-key]'); if (b && (b.dataset.key === 'cancel')) dlg.close(); });
    dlg.addEventListener('cancel', (e) => { if (running) { e.preventDefault(); } });
    document.querySelector('[data-partcraft]').append(dlg);
    draw();
    if (inputs.length) bRun.disabled = false;
    dlg.showModal();
    const choice = await new Promise((done) => {
      dlg.addEventListener('close', () => done('cancel'), { once: true });
      bOpen.addEventListener('click', () => { dlg.close(); done('open'); });
    });
    dlg.remove(); busy = false;
    if (choice !== 'open' || !out || !out.asm) return;
    await openProject(out);
  }

  /** The read files' assembly becomes the open project (a new one, not saved yet). Also File > Open > An assembly (MW.1170). */
  async function openProject(out) {
    if (ST.mode === 'assembly' && !(await closeAssembly())) return;
    const asm = out.asm;
    await openText(A.toJSON(asm), asm.name.replace(/[^A-Za-z0-9 _.-]+/g, '_') + '.partcraft-asm.json');
    ST.asmDirty = true;   // a new project that is not a file on disk yet
    status(t('step.batch.opened', { name: asm.name, parts: out.counts.parts, instances: out.counts.instances }));
  }

  /** Two or more STEP files (or a zip) dropped on the stage: the batch dialog with them. */
  const accepts = (files) => files.length > 1 && files.every((f) => isStepish(f.name));
  const dropped = (files) => openManySteps(files.map((f) => fromFile(f)));
  ST.stepBatch = { accepts, dropped };
  setStepOpenHost({ openProject, settings, persist });
  return { openManySteps };
}
