/* SPDX-License-Identifier: Apache-2.0 */
/**
 * package-ui.js — the "Save a package" window (0.14 MW.224); the work is in package.js. The file is made in the page and saved
 * like any other export: nothing is uploaded.
 *
 *   openPackage(ctx) → Promise, resolved when the window closes
 *       ctx = { ST, el, root, status, download, fileBase, built, asmBuilt, exact, exitSketch, endPick, exportStep }
 * The window has two choices: everything (package.js), or the files for a machining quote (0.16 MW.1788, quote-pack-ui.js).
 */
import * as P from './part.js';
import * as A from './assembly.js';
import { exportCopies } from './asm-out.js';   // MW.1479
import * as PK from './package.js';
import { sourceHash } from './asm-sub.js';
import { exportRegen } from './bodies.js';
import { t } from './i18n.js';
import { stepFaceted } from './export.js';   // MW.782
import { inStepUnit } from './step-unit.js';   // MW.1740
import { assemblyMesh } from './asm-drawing.js';
import { quoteSection } from './quote-pack-ui.js';   // MW.1788

const frame = () => new Promise((done) => setTimeout(done, 0));
const baseName = (p) => String(p).split(/[\\/]/).pop();

/**
 * The files linked sub-assemblies remember, looked for in the project folder the Documents panel has open (a web page cannot
 * read any other file by its name). → [{ file, name, text | null, why?, changed? }]
 */
async function findLinks(ST, asm) {
  const vault = ST.vaultUi?.state, out = [];
  for (const want of PK.linkedFiles(asm)) {
    const row = { file: want.file, name: want.name, text: null };
    out.push(row);
    if (!vault?.fsx) { row.why = t('mw224.why.no_folder'); continue; }
    const name = baseName(want.file).toLowerCase();
    const paths = (vault.files || []).map((f) => f.path).filter((p) => baseName(p).toLowerCase() === name);
    if (!paths.length) paths.push(baseName(want.file));   // a file in the folder that the panel does not keep track of
    let unreadable = false;
    for (const path of paths) {
      let text, src;
      try {
        const bytes = await vault.fsx.read(path);
        if (!bytes) continue;
        text = new TextDecoder().decode(bytes);
        src = A.readAssembly(text);
      } catch { unreadable = true; continue; }
      const same = sourceHash(src) === want.hash;
      if (row.text === null || same) Object.assign(row, { text, changed: !same });
      if (same) break;
    }
    if (row.text === null) row.why = t(unreadable ? 'mw224.why.unreadable' : 'mw224.why.not_in_folder');
  }
  return out;
}

export async function openPackage(ctx) {
  const { ST, el, status, download } = ctx;
  if (document.querySelector('dialog[data-package]')) return;
  if (ST.mode === 'sketch') ctx.exitSketch();
  if (ST.mode === 'pick') ctx.endPick();
  const isAsm = ST.mode === 'assembly' || !!ST.asmDraw?.active;
  await (isAsm ? ctx.asmBuilt() : ctx.built());
  if (!isAsm) ST.shellKit?.stampSave?.();   // as Save does
  const asm = isAsm ? ST.asm : null, part = isAsm ? null : ST.part;
  const base = isAsm ? PK.safeName(asm.name, 'assembly') : ctx.fileBase();
  const doc = isAsm
    ? { type: 'assembly', base, asm, main: A.toJSON(asm), links: await findLinks(ST, asm) }
    : { type: 'part', base, part, main: P.toJSON(part) };

  const exact = ST.useExact ? ctx.exact : null;
  const env = {
    M: ST.M,
    world: isAsm ? ST.asmPlace.world : null,
    regen: async (pid) => (pid === null ? ST.regen : ST.asmBuilds.get(pid)),
    step: async (pid) => {
      if (pid === null) {   // the open part: Export › STEP, with the text handed over instead of saved
        let text = null;
        await ctx.exportStep('AP242', { sink: (s) => { text = s; }, choice: { includeReference: false } });
        if (!text) throw new Error(t('mw224.why.step'));
        return inStepUnit(text, part);   // MW.1740: a sink's text is in millimeters; the file in the package is in the part's unit
      }
      const p = asm.parts[pid];
      const regen = ST.asmBuilds.get(pid), own = P.readPart(p.part);
      const F = await import('./step-face-names.js'), on = F.facePref.get().names && regen?.mesh;   // MW.1378
      if (exact) { const { text } = await exact.call('step', { part: p.part, schema: 'AP242' }); return inStepUnit(on ? F.nameByPlace(text, regen, F.faceNames(own, regen).labels).text : text, own); }   // MW.1740
      const { stepExact } = await import('./step-exact.js');
      const shown = exportRegen(own, regen);
      return inStepUnit(stepExact(shown, p.name || 'part', { segments: own.resolution || 64, faceNames: on ? F.faceNames(own, shown).labels : null }).text, own);   // MW.1740
    },
    split: isAsm && asm.cuts?.length ? (a, builds) => ST.cuts.split(a, builds, ST.asmPlace.world) : null,   // MW.782
    // MW.782: with assembly cuts the whole STEP is written from the facets, so the cuts are in it
    asmStep: isAsm && asm.cuts?.length ? async () => inStepUnit(stepFaceted(null, asm.name, { solids: exportCopies(asm).instances.map((i) => ({ name: i.name, color: i.color || '#9aa3ad', ...assemblyMesh([{ mesh: ST.cuts.buildOf(i, ST.asmBuilds.get(i.part)).mesh, matrix: ST.asmPlace.world.get(i.id) }]) })) }).text, asm)
      : isAsm && exact ? async () => inStepUnit((await exact.call('asmStep', { name: asm.name, schema: 'AP242', items: exportCopies(asm).instances.map((i) => ({ part: asm.parts[i.part].part, matrix: ST.asmPlace.world.get(i.id) })) })).text, asm) : null,
    exactViews: exact ? (p, drawing) => exact.call('drawing', { part: p, drawing }) : null,
    flat: exact ? (p) => exact.call('sheetFlat', { part: p }) : null,
  };
  const list = PK.packageList(doc);
  return showWindow(ctx, { doc, env, list, base, el, status, download });
}

function showWindow(ctx, { doc, env, list, base, el, status, download }) {
  const isAsm = doc.type === 'assembly';
  const cache = new Map(), failed = new Map(), sizeCells = new Map();
  const of = (...kinds) => list.entries.filter((e) => kinds.includes(e.kind));
  const parts = isAsm ? list.entries.filter((e) => e.key.startsWith('part:')) : [];
  const links = of('link', 'link_changed'), drawings = of('drawing', 'asm_drawing');

  const check = (attrs, label, more = null) => {
    const box = el('input', { type: 'checkbox', ...attrs });
    return { box, row: el('label', { className: 'pc-check' }, box, el('span', {}, label), more) };
  };
  const sizeCell = (e) => { const c = el('span', { className: 'pc-muted pc-pkg-size', dataset: { packageSize: e.key } }); sizeCells.set(e.key, c); return c; };
  const rows = (items) => el('ul', { className: 'pc-pkg-list' }, ...items);
  const line = (e) => el('li', { dataset: { packageRow: e.key } }, el('span', {}, e.path), ' ', sizeCell(e));

  const main = check({ checked: true, disabled: true, dataset: { packageKind: 'main' } }, t(isAsm ? 'mw224.row.assembly' : 'mw224.row.part'));
  const sections = [el('div', { className: 'pc-pkg-group' }, main.row, rows([line(list.entries[0])]))];

  let partsBox = null, linksBox = null, drawingsBox = null;
  if (parts.length) {
    const c = check({ checked: true, dataset: { packageKind: 'parts' } }, t('mw224.row.parts', { n: parts.length }));
    partsBox = c.box;
    sections.push(el('div', { className: 'pc-pkg-group' }, c.row, rows(parts.map(line))));
  }
  if (links.length || list.missing.length) {
    const c = check({ checked: links.length > 0, disabled: !links.length, dataset: { packageKind: 'links' } }, t('mw224.row.links', { n: links.length + list.missing.length }));
    linksBox = c.box;
    sections.push(el('div', { className: 'pc-pkg-group' }, c.row, rows([
      ...links.map((e) => el('li', { dataset: { packageRow: e.key } }, el('span', {}, e.path), ' ', sizeCell(e), e.kind === 'link_changed' ? el('div', { className: 'pc-muted' }, t('mw224.link.changed')) : null)),
      ...list.missing.map((m) => el('li', { dataset: { packageMissing: '' } }, el('span', {}, m.what), el('div', { className: 'pc-muted' }, m.why))),
    ])));
  }
  const drawingChecks = [];
  if (drawings.length) {
    const all = check({ checked: true, dataset: { packageKind: 'drawings' } }, t('mw224.row.drawings', { n: drawings.length }));
    drawingsBox = all.box;
    sections.push(el('div', { className: 'pc-pkg-group' }, all.row, rows(drawings.map((e) => {
      const c = check({ checked: true, dataset: { packageDrawing: e.key } }, e.path, sizeCell(e));
      drawingChecks.push({ key: e.key, box: c.box });
      return el('li', { dataset: { packageRow: e.key } }, c.row);
    }))));
  } else sections.push(el('p', { className: 'pc-muted', dataset: { packageNoDrawings: '' } }, t('mw224.no_drawings')));

  const neutral = ['step', 'stl', '3mf'].map((kind) => {
    const c = check({ checked: false, dataset: { packageKind: kind } }, t('mw224.neutral.' + kind));
    const items = list.entries.filter((e) => e.kind === kind && !(kind === 'step' && e.key === 'step:whole' && !env.asmStep));
    const ul = rows(items.map(line));
    ul.hidden = true;
    return { kind, box: c.box, items, ul, node: el('div', {}, c.row, ul, kind === 'step' && isAsm && !env.asmStep ? el('p', { className: 'pc-muted pc-pkg-why', dataset: { packageStepWhy: '' } }, t('mw224.step.parts_only')) : null) };
  });
  sections.push(el('div', { className: 'pc-pkg-group' }, el('h3', { className: 'pc-pkg-h' }, t('mw224.neutral.title')), ...neutral.map((n) => n.node)));

  const name = el('input', { type: 'text', className: 'pc-input', id: 'pc-pkg-name', value: base + '-package.zip', maxlength: '90', spellcheck: 'false', dataset: { packageName: '' } });
  const total = el('p', { className: 'pc-pkg-total', role: 'status', dataset: { packageTotal: '' } });
  const progress = el('p', { className: 'pc-muted', role: 'status', dataset: { packageProgress: '' } });
  const cancel = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { key: 'cancel' } }, t('app.btn.cancel'));
  const save = el('button', { type: 'button', className: 'pc-btn btn-plot btn-xs-cc is-primary', dataset: { key: 'save' } }, t('mw224.save'));
  // MW.1788: "Everything" (the package as before) or "For a machining quote"
  const choice = el('select', { className: 'pc-input', id: 'pc-pkg-choice', dataset: { packageChoice: '' } },
    el('option', { value: 'all' }, t('quote.choice.all')), el('option', { value: 'quote' }, t('quote.choice.quote')));
  const everything = el('div', { dataset: { packageEverything: '' } }, el('p', { className: 'pc-muted' }, t('mw224.lead')), ...sections);
  const isQuote = () => choice.value === 'quote';
  let ownName = false;
  name.addEventListener('input', () => { ownName = true; });
  const quote = quoteSection({ doc, env, el, onState: () => {
    if (!isQuote() || saving) return;
    save.disabled = quote.blocked();
    if (!ownName) name.value = quote.defaultName();
  } });
  const dlg = el('dialog', { className: 'pc-dialog pc-dialog-wide pc-pkg', 'aria-labelledby': 'pc-pkg-title', dataset: { package: '' } },
    el('div', { className: 'pc-dialog-head' }, el('h2', { className: 'pc-h', id: 'pc-pkg-title' }, t('mw224.title'))),
    el('div', { className: 'pc-dialog-text' },
      el('label', { htmlFor: 'pc-pkg-choice' }, t('quote.choice')), choice,
      el('label', { htmlFor: 'pc-pkg-name' }, t('mw224.name')), name,
      everything, quote.node),
    el('div', { className: 'pc-pkg-foot' }, total, progress),
    el('div', { className: 'pc-dialog-foot' }, cancel, save));

  /** The entries ticked now. */
  const chosen = () => {
    const keys = new Set(['main']);
    if (partsBox?.checked) for (const e of parts) keys.add(e.key);
    if (linksBox?.checked) for (const e of links) keys.add(e.key);
    for (const d of drawingChecks) if (d.box.checked) keys.add(d.key);
    for (const n of neutral) if (n.box.checked) for (const e of n.items) keys.add(e.key);
    return keys;
  };
  const showTotals = () => {
    const keys = chosen();
    let bytes = 0, ready = 0;
    for (const e of list.entries) {
      const have = cache.get(e.key), cell = sizeCells.get(e.key);
      if (cell) cell.textContent = have ? PK.sizeText(have.length) : failed.has(e.key) ? failed.get(e.key) : '';
      if (!keys.has(e.key)) continue;
      if (have) { bytes += have.length; ready++; } else if (failed.has(e.key)) ready++;
    }
    total.textContent = t(ready < keys.size ? 'mw224.total_working' : 'mw224.total', { n: keys.size, size: PK.sizeText(bytes) });
  };

  let saving = false, saved = false, closed = false, running = null;
  const abort = new AbortController();
  /** Sizes of what is ticked, one file at a time. */
  async function measure() {
    if (running) return;
    running = (async () => {
      for (;;) {
        await frame();
        if (closed || saving || isQuote()) break;
        const keys = chosen(), e = list.entries.find((x) => keys.has(x.key) && !cache.has(x.key) && !failed.has(x.key));
        if (!e) break;
        try { await PK.entryBytes(e, env, cache); } catch (err) { failed.set(e.key, err?.message || String(err)); }
        if (!closed) showTotals();
      }
      running = null;
    })();
  }

  dlg.addEventListener('change', (ev) => {
    if (ev.target === choice) {
      const q = isQuote();
      everything.hidden = q; quote.node.hidden = !q; total.hidden = q;
      save.disabled = q;
      if (!ownName) name.value = q ? quote.defaultName() : base + '-package.zip';
      if (q) { quote.start(); return; }
    }
    if (isQuote()) return;
    if (ev.target === drawingsBox) for (const d of drawingChecks) d.box.checked = drawingsBox.checked;
    else if (drawingsBox && drawingChecks.some((d) => d.box === ev.target)) {
      const on = drawingChecks.filter((d) => d.box.checked).length;
      drawingsBox.checked = on > 0;
      drawingsBox.indeterminate = on > 0 && on < drawingChecks.length;
    }
    for (const n of neutral) n.ul.hidden = !n.box.checked;
    showTotals();
    measure();
  });
  cancel.addEventListener('click', () => dlg.close());
  save.addEventListener('click', async () => {
    saving = true;
    for (const f of dlg.querySelectorAll('input, button, select')) if (f !== cancel) f.disabled = true;
    try {
      await running;
      const version = document.querySelector('[data-about-version]')?.textContent?.trim() || '';
      const onProgress = async (n, of_, path) => { progress.textContent = t('mw224.progress', { n, total: of_, path }); await frame(); };
      const out = isQuote()
        ? await quote.save({ name: name.value, version, onProgress, signal: abort.signal })
        : await PK.buildPackage(doc, { keys: chosen(), name: name.value, date: new Date(), version }, env, { list, cache, signal: abort.signal, onProgress });
      if (closed) return;
      download(out.zip, out.name, 'application/zip');
      saved = true;
      dlg.close();
      status(t('mw224.done', { file: out.name, n: out.files.length }) + (out.missing.length ? ' ' + t(isQuote() ? 'quote.done_missing' : 'mw224.done_missing', { n: out.missing.length }) : ''), true);
    } catch (err) {
      if (err?.name === 'AbortError') return;
      progress.textContent = t('mw224.failed', { error: err?.message || String(err) });
      saving = false;
      cancel.focus();
    }
  });

  return new Promise((done) => {
    const back = document.activeElement;
    dlg.addEventListener('close', () => {
      closed = true;
      abort.abort();
      dlg.remove();
      if (saving && !saved) status(t('mw224.cancelled'));
      (back && back.isConnected && back !== document.body ? back : ctx.root).focus?.({ preventScroll: true });
      done();
    });
    ctx.root.append(dlg);
    dlg.showModal();
    cancel.focus();
    showTotals();
    measure();
  });
}
