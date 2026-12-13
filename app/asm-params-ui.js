/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-params-ui.js — 0.14 MW.556 lane 1: the "Shared parameters" block of an assembly, with one Update for all the parts
 * that link the same file (the work is asm-params.js; the text is read by params-share.js only).
 *   createAsmParamsUi(ctx) → { section() → [block for the assembly panel], update(name) }
 * ctx: el, asm (getter), btn, commitAsm(label, fn), status, ask.
 * The file is read once (the kept handle or path of any of the linked parts, else the person is asked for it); all parts
 * that took a change are rebuilt in one undo step.
 */
import { t } from './i18n.js';
import { getHost } from './host.js';
import { keptFile, keepFile } from './params-share-ui.js';
import { MAX_FILE, textHash } from './params-share.js';
import * as AP from './asm-params.js';

export function createAsmParamsUi(ctx) {
  const { el } = ctx;
  const asm = () => ctx.asm;

  /** The linked file's text from a kept handle or path (no prompt: `ask` false), or null. */
  async function readKept(file, ask) {
    const fh = getHost({ app: 'partcraft' });
    for (const pid of file.pids) {
      const shared = asm().parts[pid].part.params.shared;
      const rec = await keptFile(shared.id);
      if (!rec) continue;
      try {
        let f;
        if (rec.path) { if (fh.kind !== 'desktop') continue; f = await fh.pathFile(rec.path); }
        else {
          const h = rec.handle;
          let ok = h.queryPermission ? await h.queryPermission({ mode: 'read' }) : 'granted';
          if (ok === 'prompt' && ask && h.requestPermission) ok = await h.requestPermission({ mode: 'read' });
          if (ok !== 'granted') continue;
          f = await h.getFile();
        }
        if (f.size > MAX_FILE) continue;
        return { text: await f.text(), rec };
      } catch { /* moved or refused: ask */ }
    }
    return null;
  }
  async function pick() {
    const fh = getHost({ app: 'partcraft' });
    const [f] = await fh.openFile({ types: [{ description: t('share.types'), extensions: ['.csv'] }], title: t('share.types') });
    if (!f) return null;
    fh.recent?.refused?.(f);
    if (f.size > MAX_FILE) { ctx.status(t('share.err.big'), true); return null; }
    return { text: await f.text(), rec: f.path ? { path: f.path } : f.handle ? { handle: f.handle } : null };
  }

  /** Update every placed part that links the file `name`: read once, one undo step. */
  async function update(name) {
    const file = AP.sharedFiles(asm()).find((f) => f.name === name);
    if (!file) return null;
    const got = (await readKept(file, true)) || (await pick());
    if (!got) return null;
    const plan = AP.planUpdate(asm(), name, got.text);
    if (!plan.ok) { ctx.status(plan.error === 'none' ? t('mw556.none') : plan.error, true); return plan; }
    if (got.rec) for (const pid of file.pids) await keepFile(asm().parts[pid].part.params.shared.id, got.rec);
    if (!plan.parts.length) { ctx.status(t('mw556.unchanged', { file: name })); return plan; }
    let done = null;
    ctx.commitAsm(t('mw556.undo.update', { file: name }), () => { done = AP.applyUpdate(asm(), plan); });
    const values = plan.changes.slice(0, 6).map((c) => t('mw556.change', { name: c.name, was: c.was || '-', now: c.now || '-' })).join('; ') + (plan.changes.length > 6 ? ' …' : '');
    ctx.status(t('mw556.updated', { file: name, n: done.rebuilt.length, values: values || t('mw556.no_values') }), !!done.errors.length);
    return { ...plan, done };
  }

  function section() {
    const files = AP.sharedFiles(asm());
    if (!files.length) return [];
    return [el('div', { className: 'pc-block', 'data-asm-shared': '' },
      el('span', { className: 'pc-props-sub' }, t('mw556.title')),
      ...files.map((f) => el('div', { className: 'pc-actions', 'data-asm-shared-file': f.name },
        el('span', { className: 'pc-note' }, t('mw556.file', { file: f.name, n: f.count })),
        ctx.btn(t('mw556.update'), () => { update(f.name).catch((e) => ctx.status(e.message, true)); }, 'pc-btn btn-line btn-xs-cc', { 'data-asm-shared-update': f.name }))),
      el('p', { className: 'pc-note' }, t('mw556.note')))];
  }
  return { section, update, hash: textHash };
}
