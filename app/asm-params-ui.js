/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-params-ui.js — 0.14 MW.556 lane 1: the "Shared parameters" block of an assembly, with one Update for all the parts
 * that link the same file (the work is asm-params.js; the text is read by params-share.js only).
 *   createAsmParamsUi(ctx) → { section() → [block for the assembly panel], update(name) }
 *   Lane 2: the block also links a file to the assembly itself (Link file…, Unlink); formulaBox() is the formula entry of
 *   joint Offset / Angle and pattern count / spacing. Lane 3: a "Follow the file" tick per file: while the assembly is on
 *   screen and nothing is being edited, the kept file is looked at every two seconds (and on focus) and read again when it
 *   changed; each re-read is one undo step, and a file already taken is not taken again after Undo.
 * ctx: el, asm (getter), btn, commitAsm(label, fn), status, ask, idle() (the assembly may be rebuilt now).
 * The file is read once (the kept handle or path of any of the linked parts, else the person is asked for it); all parts
 * that took a change are rebuilt in one undo step.
 */
import { t } from './i18n.js';
import { getHost } from './host.js';
import { keptFile, keepFile } from './params-share-ui.js';
import { MAX_FILE, textHash, readSharedText } from './params-share.js';
import { formatNumber } from './expr.js';
import * as PU from './part-units.js';
import * as AP from './asm-params.js';

const FOLLOW_MS = 2000;

/**
 * Formula entry on a number box of a joint or a pattern: "=gap" is kept as a formula, anything else is the box's own number.
 *   formulaBox({ el, asm, input, target, key, kind, commit(fn(value, expr)), status }) → the note under the box
 */
export function formulaBox({ el, asm, input, target, key, kind, commit, status }) {
  const note = el('p', { className: 'span pc-note', dataset: { formulaNote: key } });
  input.inputMode = 'text';
  const expr = target.expr?.[key];
  if (expr !== undefined) {
    input.value = '= ' + expr;
    const r = AP.evalFormula(asm, expr, key);
    note.textContent = r.ok ? t('mw556.formula.is', { expr, value: kind === 'count' ? formatNumber(r.value) : PU.show(r.value, kind) }) : t('mw556.formula.kept', { message: r.error });
    note.classList.toggle('is-bad', !r.ok);
  } else note.hidden = true;
  input.addEventListener('change', (ev) => {
    const text = input.value.trim();
    if (!text.startsWith('=')) { input.removeAttribute('aria-invalid'); return; }   // a number: the box's own reader takes it
    ev.stopImmediatePropagation();
    const r = AP.evalFormula(asm, text, key);
    const refuse = (message) => { note.hidden = false; note.textContent = message; note.classList.add('is-bad'); input.setAttribute('aria-invalid', 'true'); status(message, true); };
    if (!r.ok) { refuse(r.error); return; }
    try { commit(r.value, r.expr); } catch (e) { refuse(e.message); }
  }, { capture: true });
  return note;
}

export function createAsmParamsUi(ctx) {
  const { el } = ctx;
  const asm = () => ctx.asm;

  const linkIds = (file) => [...(file.asm ? [asm().shared.id] : []), ...file.pids.map((pid) => asm().parts[pid].part.params.shared.id)];
  const seen = new Map();   // file name → hash of the text last taken (or found unchanged): Undo must not be taken back by Follow

  /** The linked file's text from a kept handle or path (no prompt: `ask` false), or null. */
  async function readKept(file, ask) {
    const fh = getHost({ app: 'partcraft' });
    for (const id of linkIds(file)) {
      const rec = await keptFile(id);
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
    return { text: await f.text(), name: f.name, rec: f.path ? { path: f.path } : f.handle ? { handle: f.handle } : null };
  }

  /** Put the text of the file `name` into everything that links it, as one undo step; the status line says what changed. */
  function takeText(name, text, label, key) {
    const plan = AP.planUpdate(asm(), name, text);
    if (!plan.ok) { ctx.status(plan.error === 'none' ? t('mw556.none') : plan.error, true); return plan; }
    seen.set(name, plan.hash);
    if (!plan.parts.length && !plan.own) return plan;
    let done = null;
    ctx.commitAsm(t(label, { file: name }), () => { done = AP.applyUpdate(asm(), plan); });
    const values = AP.changeWords(plan.changes);
    const failed = done.errors.length ? ' ' + t('mw556.failed', { list: done.errors.slice(0, 3).map((e) => (e.name ? e.name + ': ' : '') + e.message).join('; ') }) : '';
    ctx.status(t(key, { file: name, n: done.rebuilt.length, values: values || t('mw556.no_values') }) + failed, !!done.errors.length);
    return { ...plan, done };
  }

  /** Update all that links the file `name`: read once, one undo step. */
  async function update(name) {
    const file = AP.sharedFiles(asm()).find((f) => f.name === name);
    if (!file) return null;
    const got = (await readKept(file, true)) || (await pick());
    if (!got) return null;
    const ids = linkIds(file);
    const plan = takeText(name, got.text, 'mw556.undo.update', 'mw556.updated');
    if (plan.ok && got.rec) for (const id of ids) await keepFile(id, got.rec);
    if (plan.ok && !plan.parts.length && !plan.own) ctx.status(t('mw556.unchanged', { file: name }));
    return plan;
  }

  async function link() {
    const target = asm();
    const got = await pick();
    if (!got || asm() !== target) return;
    const id = Math.random().toString(36).slice(2, 12).padEnd(10, '0');
    const r = readSharedText(got.text, got.name, id);
    if (!r.ok) { ctx.status(r.error, true); return; }
    if (got.rec) await keepFile(id, got.rec);
    seen.set(r.shared.name, r.shared.hash);
    ctx.commitAsm(t('mw556.undo.link'), () => { asm().shared = r.shared; });
    ctx.status(t('mw556.linked', { file: r.shared.name, n: r.shared.vars.length })
      + (r.bad.length ? ' ' + t('mw556.left_out', { list: r.bad.slice(0, 5).map((b) => t('share.report.bad_line', { line: b.line, name: b.name || '?', why: b.why })).join('; ') }) : ''), !!r.bad.length);
  }
  function unlink() {
    const name = asm().shared.name;
    ctx.commitAsm(t('mw556.undo.unlink'), () => AP.unlinkAsm(asm()));
    ctx.status(t('mw556.unlinked', { file: name }));
  }

  // ---------------------------------------------------------------- Follow the file (lane 3)
  async function setFollow(name, on) {
    ctx.commitAsm(t('mw556.undo.follow'), () => {
      const list = new Set(asm().follow || []);
      if (on) list.add(name); else list.delete(name);
      if (list.size) asm().follow = [...list]; else delete asm().follow;
    });
    if (!on) return;
    seen.delete(name);
    const file = AP.sharedFiles(asm()).find((f) => f.name === name);
    const got = file && (await readKept(file, true));   // a click: the browser may ask for permission here
    if (!got) ctx.status(t('mw556.follow.none', { file: name }), true); else await look();
  }
  let looking = false, typing = null, held = false;   // a box half typed in, or the pointer held down (a slider or a drag)
  document.addEventListener('input', (e) => { if (e.target.matches?.('input, textarea')) typing = e.target; }, true);   // i18n-ignore: a selector
  document.addEventListener('change', () => { typing = null; }, true);
  window.addEventListener('pointerdown', () => { held = true; }, true);
  for (const ev of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(ev, () => { held = false; }, true);
  const busy = () => held || (typing && typing === document.activeElement) || !ctx.idle();
  /** One look at every followed file. Nothing happens while something else is being edited or typed. */
  async function look() {
    const a = asm();
    if (looking || !a?.follow?.length || document.hidden || busy()) return;
    looking = true;
    try {
      for (const name of a.follow) {
        const file = AP.sharedFiles(a).find((f) => f.name === name);
        if (!file) continue;
        const got = await readKept(file, false);
        if (!got || asm() !== a || busy()) continue;
        const hash = textHash(got.text);
        if (seen.get(name) === hash) continue;
        takeText(name, got.text, 'mw556.undo.followed', 'mw556.followed');
        seen.set(name, hash);
      }
    } finally { looking = false; }
  }
  const run = () => { look().catch((e) => ctx.status(e.message, true)); };
  setInterval(run, FOLLOW_MS);
  window.addEventListener('focus', run);

  function row(f) {
    const tick = el('input', { type: 'checkbox', checked: !!asm().follow?.includes(f.name), dataset: { asmSharedFollow: f.name } });
    tick.addEventListener('change', () => { setFollow(f.name, tick.checked).catch((e) => ctx.status(e.message, true)); });
    const away = el('p', { className: 'pc-note', hidden: true, dataset: { asmSharedAway: f.name } }, t('mw556.away'));
    readKept(f, false).then((got) => { away.hidden = !!got; }, () => { away.hidden = false; });
    return el('div', { className: 'pc-block', 'data-asm-shared-file': f.name },
      el('p', { className: 'pc-note' }, f.asm ? (f.count ? t('mw556.file_both', { file: f.name, n: f.count }) : t('mw556.file_asm', { file: f.name, n: asm().shared.vars.length })) : t('mw556.file', { file: f.name, n: f.count })),
      f.asm ? el('p', { className: 'pc-note', dataset: { asmSharedNames: '' } }, asm().shared.vars.map((v) => v.name).slice(0, 30).join(', ')) : null,
      away,
      el('label', { className: 'pc-check' }, tick, ' ' + t('mw556.follow')),
      el('div', { className: 'pc-actions' },
        ctx.btn(t('mw556.update'), () => { update(f.name).catch((e) => ctx.status(e.message, true)); }, 'pc-btn btn-line btn-xs-cc', { 'data-asm-shared-update': f.name }),
        f.asm ? ctx.btn(t('mw556.unlink'), unlink, 'pc-btn btn-line btn-xs-cc', { 'data-asm-shared-unlink': '' }) : null));
  }
  function section() {
    const files = AP.sharedFiles(asm());
    return [el('div', { className: 'pc-block', 'data-asm-shared': '' },
      el('span', { className: 'pc-props-sub' }, t('mw556.title')),
      ...files.map(row),
      asm().shared ? null : el('div', { className: 'pc-actions' }, ctx.btn(t('mw556.link'), () => { link().catch((e) => ctx.status(e.message, true)); }, 'pc-btn btn-line btn-xs-cc', { 'data-asm-shared-link': '' })),
      el('p', { className: 'pc-note' }, t(files.length ? 'mw556.note' : 'mw556.note_empty')))];
  }
  return { section, update, look };
}
