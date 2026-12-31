/* SPDX-License-Identifier: Apache-2.0 */
/**
 * step-open-as-ui.js — MW.1170: File > Open (or one file dropped) on a STEP file that holds an assembly asks "Open as": one part
 * (as before) or an assembly, with the file's own tree under it. The reading is step-batch.js (the same project Open many STEP
 * files makes from that one file, its sub-assemblies kept); the hand-over is step-batch-ui.js's, which registers itself here.
 */
import { t } from './i18n.js';
import { el } from './ui-util.js';

const MAIN = 'pc-btn btn-plot btn-xs-cc is-primary';

const MAX_BYTES = 60 * 1024 * 1024;   // importStep refuses a bigger file and says so
let host = null;
/** step-batch-ui.js: { openProject(out), settings, persist(), status(text) } */
export function setStepOpenHost(h) { host = h; }

/**
 * The "Open as" rows and the tree for the Open box of a STEP file. -> null when the file is not an assembly, else
 * { node, mount() (after the box is shown), isAssembly(), keep() (remember the choice), open() (read and hand over) }.
 * `node` goes first in the box's body; with An assembly chosen the rest of that body (it is about one part) is hidden, and of the
 * buttons only Cancel / Close and the one with data-key="new" stay (made if the box has none).
 */
export async function openAsSection(f, { hasPart }) {
  if (!host || f.size > MAX_BYTES) return null;
  const SB = await import('./step-batch.js');
  const bytes = f.bytes ? await f.bytes() : new Uint8Array(await f.arrayBuffer());   // a host file (host.js) or a File
  const o = SB.outlineOf(bytes);
  if (!o.assembly) return null;
  const addon = window.ccAddons?.importerFor?.(f.name);   // an add-on reads the file and gives no placements: one part only
  let as = !addon && host.settings.stepOpenAs === 'assembly' ? 'assembly' : 'part';
  let out = null, reading = null;

  const radio = (value, label) => {
    const i = el('input', { type: 'radio', name: 'pcStepOpenAs', value, checked: as === value, disabled: value === 'assembly' && !!addon, className: 'form-check-input', dataset: { stepAs: value } });
    return el('label', { className: 'form-check d-block' }, i, ' ', el('span', { className: 'form-check-label' }, label));
  };
  const lines = o.lines.map((x) => el('li', { style: 'padding-left:' + (x.depth * 1.25) + 'rem' }, x.name + (x.count > 1 ? ' ' + t('step.open.as.times', { n: x.count }) : '')));
  if (o.more) lines.push(el('li', { className: 'pc-muted' }, t('step.open.as.more', { n: o.more })));
  const note = el('p', { className: 'pc-note', dataset: { stepAsNote: '' }, 'aria-live': 'polite' });
  const warns = el('ul', { className: 'pc-sb-warn', dataset: { stepAsWarn: '' } });
  const node = el('div', { dataset: { stepOpenAs: '' } },
    el('fieldset', { className: 'mb-2' }, el('legend', { className: 'fs-6' }, t('step.open.as.legend')), radio('part', t('step.open.as.part')), radio('assembly', t('step.open.as.assembly'))),
    ...(addon ? [el('p', { className: 'pc-note', dataset: { stepAsAddon: '' } }, t('step.open.as.addon'))] : []),
    el('p', { className: 'pc-note', dataset: { stepAsCounts: '' } }, t('step.open.as.counts', { parts: o.parts, placements: o.placements })),
    el('ul', { className: 'list-unstyled overflow-auto', style: 'max-height:14rem', dataset: { stepAsTree: '' }, 'aria-label': t('step.open.as.tree_label') }, ...lines),
    note, warns);

  const words = (w) => (w.text ? w.text : t(w.key, w.vars || {}));
  let changed = null;   // what the box looked like for one part: put back when the choice goes back
  const show = () => {
    const dlg = node.closest('dialog');
    if (!dlg) return;
    const foot = dlg.querySelector('.pc-dialog-foot');
    if (!changed && as === 'assembly') {
      let go = foot.querySelector('button[data-key="new"]');
      const made = !go;
      if (made) { go = el('button', { type: 'button', dataset: { key: 'new' } }); foot.append(go); }
      const others = [...foot.querySelectorAll('button[data-key]')].filter((b) => b !== go && b.dataset.key !== 'cancel' && !b.hidden);
      const cancel = foot.querySelector('button[data-key="cancel"]');
      const rest = [...node.parentElement.children].filter((c) => c !== node && !c.hidden);
      changed = { go, made, others, rest, label: go.textContent, cls: go.className, cancel, cancelCls: cancel?.className };
      for (const x of [...others, ...rest]) x.hidden = true;
      go.textContent = t('step.open.as.open_assembly'); go.className = MAIN;
      if (cancel) cancel.className = 'pc-btn btn-line btn-xs-cc';
    } else if (changed && as !== 'assembly') {
      for (const x of [...changed.others, ...changed.rest]) x.hidden = false;
      if (changed.made) changed.go.remove(); else { changed.go.textContent = changed.label; changed.go.className = changed.cls; changed.go.disabled = false; }
      if (changed.cancel) changed.cancel.className = changed.cancelCls;
      changed = null;
    }
    note.textContent = ''; warns.replaceChildren();
    if (as !== 'assembly') return;
    changed.go.disabled = !out?.asm;
    if (!out) { note.textContent = t('step.open.as.reading'); read(); return; }
    const r = out.results[0];
    if (!out.asm) note.textContent = r?.why ? words(r.why) : t('step.batch.cannot_read');
    for (const w of r?.warnings || []) warns.append(el('li', {}, words(w)));
  };
  const read = () => (reading ||= new Promise((r) => setTimeout(r, 30)).then(async () => {
    const name = o.top || f.name.replace(/\.(step|stp|p21)$/i, '');
    try { out = await SB.openMany([{ name: f.name, size: f.size, bytes: () => bytes }], { name, tree: true, partNames: host.settings.stepPartNames }); }
    catch (err) { out = { asm: null, results: [{ why: { text: String(err && err.message ? err.message : err) }, warnings: [] }], counts: {} }; }
    show();
  }));
  node.addEventListener('change', (e) => { if (e.target.name === 'pcStepOpenAs') { as = e.target.value; show(); } });
  return {
    node, mount: show, isAssembly: () => as === 'assembly',
    keep: () => { if (!addon) { host.settings.stepOpenAs = as; host.persist(); } },
    open: async () => { await read(); if (out?.asm) await host.openProject(out); },
  };
}

/**
 * The exact-kernel path, which has no box of its own for a new part: -> null: not an assembly (go on as before) |
 * 'done' (cancelled, or opened as an assembly) | 'add' | 'new' (one part, into this part or a new one).
 */
export async function askStepOpenAs({ ask, ctx }, f) {
  const hasPart = ctx.mode !== 'assembly' && ctx.part.features.length > 0;   // with an assembly in front the part behind it is not on screen
  const s = await openAsSection(f, { hasPart });
  if (!s) return null;
  const buttons = [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'],
    ...(hasPart ? [['add', t('app.step.add_to_part'), 'pc-btn btn-line btn-xs-cc']] : []),
    ['new', hasPart ? t('app.step.new_part') : t('step.open.as.open_part'), MAIN]];
  const answered = ask({ title: t('app.step.import_title', { name: f.name }), body: el('div', {}, s.node), buttons });
  s.mount();
  const choice = await answered;
  if (choice === 'cancel') return 'done';
  s.keep();
  if (!s.isAssembly()) return choice;
  await s.open();
  return 'done';
}
