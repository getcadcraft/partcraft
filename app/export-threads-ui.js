/* SPDX-License-Identifier: Apache-2.0 */
/**
 * export-threads-ui.js — the choice "Cut cosmetic threads in the file" (export-threads.js holds the rules).
 *
 *   mountThreadExport({ ST, el, t, ask, status, root, allThreadSizes, prepare }) →
 *     open()           Export menu › Cut cosmetic threads in the file…: the choice on its own
 *     row()            the choice as dialog rows → { node, value() → { on, clearance } }
 *     source(given?)   what an export writes from → { part, regen, cut, note } or null (canceled, or it cannot be done: said).
 *                      With cosmetic threads and no `given` it asks first; during Export on every save it takes the part's setting.
 *     count()          how many threads would be cut
 * The threaded copy is rebuilt in a mesh kernel worker of its own, so the page answers and Cancel stops it.
 */
import { buildThreaded, cosmeticThreads, startClearance, goodClearance, ThreadExportError, THREAD_WARN_COUNT, CLEARANCE_MAX } from './export-threads.js';
import { computeWorker } from './compute-worker.js';
import { readSize } from './typed-size.js';

export function mountThreadExport({ ST, el, t, ask, status, root, allThreadSizes, prepare }) {
  const count = () => (ST.part && ST.regen ? cosmeticThreads(ST.part, ST.regen).count : 0);
  const chosen = () => ({ on: !!ST.threadCut?.on, clearance: ST.threadCut?.clearance ?? startClearance(ST.part) });
  let last = null;   // the last threaded build, for the next format of the same part (Export on every save)

  function row(from = chosen()) {
    const n = count();
    const on = el('input', { type: 'checkbox', checked: n > 0 && from.on, disabled: !n, dataset: { threadCutOn: '' } });
    const gap = el('input', { type: 'text', className: 'pc-input', value: String(from.clearance), inputMode: 'decimal', autocomplete: 'off', dataset: { threadCutClearance: '' } });
    const gapRow = el('label', { className: 'pc-field' }, el('span', {}, t('thread.export.clearance')), gap);
    const notes = el('div', {},
      el('p', { className: 'pc-note', dataset: { threadCutCount: String(n) } }, t(n === 1 ? 'thread.export.count_one' : 'thread.export.count', { n })),
      el('p', { className: 'pc-muted' }, t('thread.export.slow')),
      n > THREAD_WARN_COUNT ? el('p', { className: 'pc-note', dataset: { threadCutMany: '' } }, t('thread.export.many', { n })) : null,
      el('p', { className: 'pc-muted' }, t('thread.export.step_facets')));
    const node = el('div', { className: 'pc-form', dataset: { threadCut: '' } },
      el('label', { className: 'pc-check' }, on, t('thread.export.label')),
      n ? gapRow : null,
      n ? notes : el('p', { className: 'pc-muted', dataset: { threadCutNone: '' } }, t('thread.export.none')));
    const show = () => { gapRow.hidden = notes.hidden = !on.checked; };
    on.addEventListener('change', show);
    if (n) show();
    /** → the choice, or null when the clearance is not a usable number (said) */
    const value = () => {
      if (!on.checked) return { on: false, clearance: from.clearance };
      const text = gap.value.trim(), r = readSize(/^\d+,\d+$/.test(text) ? text.replace(',', '.') : text);
      if (!r.ok || !goodClearance(r.value)) { status(t('app.input.number_from_to', { min: 0, max: CLEARANCE_MAX }), true); return null; }
      return { on: true, clearance: r.value };
    };
    return { node, value };
  }

  /** Keep what was chosen for the next export of this session (no change to the part). */
  const keep = (c) => { ST.threadCut = { on: c.on, clearance: c.clearance === startClearance(ST.part) ? null : c.clearance }; };

  async function dialog(go) {
    const r = row();
    const none = !count();
    const key = await ask({ title: t('thread.export.title'), body: r.node, buttons: none && !go ? [['cancel', t('app.btn.close'), 'pc-btn btn-plot btn-xs-cc is-primary']]
      : [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['go', t(go ? 'thread.export.go' : 'app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    if (key !== 'go') return null;
    const c = r.value();
    if (c && !none) keep(c);
    return c;
  }

  async function open() {
    if (ST.mode === 'assembly') { status(t('thread.export.part_only'), true); return; }
    const c = await dialog(false);
    if (c) status(t(c.on ? 'thread.export.on_said' : 'thread.export.off_said'));
  }

  /** The progress window while the copy is built: → { close(), signal (rejects on Cancel), pct(f) } */
  function progress(n) {
    const bar = el('progress', { max: 1, style: 'width:100%' });
    const stop = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { threadCutCancel: '' } }, t('app.btn.cancel'));
    const dlg = el('dialog', { className: 'pc-dialog', 'aria-labelledby': 'pc-threadcut-h', dataset: { threadCutBusy: '' } },
      el('div', { className: 'pc-dialog-head' }, el('h2', { className: 'pc-h', id: 'pc-threadcut-h' }, t('thread.export.busy_title'))),
      el('div', { className: 'pc-dialog-text' }, el('p', {}, t(n === 1 ? 'thread.export.busy_one' : 'thread.export.busy', { n })), bar),
      el('div', { className: 'pc-dialog-foot' }, stop));
    let cancel;
    const signal = new Promise((res, rej) => { cancel = () => rej(new ThreadExportError(t('thread.export.canceled'))); });
    signal.catch(() => {});
    stop.addEventListener('click', () => cancel());
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); cancel(); });
    root.append(dlg); dlg.showModal(); stop.focus();
    return { signal, pct: (f) => { bar.value = f; }, close: () => { dlg.close(); dlg.remove(); } };
  }

  async function build(clearance) {
    if (last && last.of === ST.regen && last.clearance === clearance) return last.made;
    const part = ST.part, regen = ST.regen;
    const win = progress(cosmeticThreads(part, regen).count);
    const worker = computeWorker(['mesh-kernel-worker.js'], { name: 'PartCraft threaded export' });   // i18n-ignore: a worker's name for developer tools
    let here = false;   // the worker cannot run: build on the page
    const t0 = performance.now();
    try {
      const made = await buildThreaded({ part, regen, clearance, build: async (copy) => {
        prepare?.(copy);
        const upTo = copy.rollback ?? null;
        if (!here) {
          const call = worker.call('meshRegen', { part: copy, upTo, manifoldUrl: import.meta.resolve('manifold-3d'), threadSizes: allThreadSizes() }, { onProgress: win.pct });
          call.catch(() => {});
          try { return await Promise.race([call, win.signal]); } catch (err) {
            if (err instanceof ThreadExportError || !ST.M) throw err;
            console.warn('the threaded export builds on the page', err);   // i18n-ignore: a developer's console line
            here = true;
          }
        }
        const { regenerate } = await import('./kernel.js');
        await new Promise((r) => setTimeout(r, 30));
        return regenerate(copy, ST.M, { upTo, checkpoints: 'read' });
      } });
      made.ms = performance.now() - t0;
      last = { of: regen, clearance, made };
      return made;
    } finally { worker.terminate(); win.close(); }
  }

  async function source(given = null) {
    const plain = () => ({ part: ST.part, regen: ST.regen, cut: 0, note: '' });
    const n = count();
    if (!n) return plain();
    const saving = !!ST.capture;   // Export on every save catches the file: the part's own setting, no question
    let c = given;
    const kept = ST.captureCfg || ST.part.exportOnSave;   // MW.1175: Write now uses the settings the dialog shows
    if (!c && saving) c = { on: !!kept?.cutThreads, clearance: kept?.threadClearance ?? startClearance(ST.part) };
    if (!c) c = await dialog(true);
    if (!c) return null;
    if (!c.on) return plain();
    try {
      const made = await build(c.clearance);
      const said = [t(made.cut === 1 ? 'thread.export.done_one' : 'thread.export.done', { n: made.cut, gap: String(c.clearance) })];
      if (made.refused.length) said.push(t('thread.export.refused', { list: made.refused.map((x) => x.name + (x.why ? ' (' + x.why.replace(/\.$/, '') + ')' : '')).join(', ') }));
      const note = said.join(' ');
      if (saving && made.refused.length) ST.captureNote = said[1];
      // the part copy is made afresh from the open part (colors and names as they are now); the build is the threaded one
      return { part: made.part, regen: made.regen, cut: made.cut, refused: made.refused, ms: made.ms, note: ' ' + note };
    } catch (err) {
      if (saving) throw err;
      status(err instanceof ThreadExportError ? err.message : t('thread.export.failed', { error: err && err.message ? err.message : String(err) }), true);
      return null;
    }
  }

  return { open, row, source, count, chosen };
}
