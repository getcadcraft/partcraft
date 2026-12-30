/* SPDX-License-Identifier: Apache-2.0 */
/**
 * quote-pack-ui.js — the "For a machining quote" choice inside Save a package (0.16 MW.1788); the work is in quote-pack.js.
 * Nothing is uploaded.
 *
 *   quoteSection({ doc, env, el, cost, onState }) → { node, start(), save({ name, version, onProgress, signal }) → out,
 *       blocked(), defaultName() }   onState() is called whenever what may be saved, or the default file name, changes.
 */
import * as P from './part.js';
import * as Q from './quote-pack.js';
import { exportCopies } from './asm-out.js';
import { fontKinds, FONT_FILES } from './report/doc-pdf.js';
import { readTtf } from './report/pdf-font.js';
import { sizeText } from './package.js';
import { t } from './i18n.js';

const frame = () => new Promise((done) => setTimeout(done, 0));

/** The fonts the summary's words need beyond the built-in ones; one that cannot be loaded leaves those letters to the built-in faces. */
async function fontsFor(summary) {
  const out = [];
  for (const kind of fontKinds(JSON.stringify(Q.summaryBlocks(summary, { findings: 40, frames: 30, threads: 30, materials: 30, dims: Q.TIGHTEST })))) {
    try {
      const res = await fetch('/assets/vendor/' + FONT_FILES[kind]);
      if (res.ok) out.push(readTtf(new Uint8Array(await res.arrayBuffer())));
    } catch { /* offline: the built-in fonts */ }
  }
  return out;
}

/** The app's own default rule set for the check, as the Check for machining window reads it. */
const appSet = () => { try { return Q.startSet(JSON.parse(localStorage.getItem('partcraft.settings') || '{}').makeDefault); } catch { return Q.startSet(); } };

export function quoteSection({ doc, env, el, onState }) {
  const isAsm = doc.type === 'assembly';
  const all = isAsm
    ? Object.keys(exportCopies(doc.asm).parts).map((pid) => {
      const part = P.readPart(doc.asm.parts[pid].part);
      return { pid, part, name: doc.asm.parts[pid].name || part.name || pid, main: P.toJSON(part) };
    })
    : [{ pid: null, part: doc.part, name: doc.part.name, main: doc.main }];
  const set = appSet(), steps = new Map(), facts = new Map(), qty = new Map();
  let checking = false, started = false, serial = 0;

  const check = (key, label, attrs = {}) => {
    const box = el('input', { type: 'checkbox', dataset: { quoteKind: key }, ...attrs });
    return { box, row: el('label', { className: 'pc-check' }, box, el('span', {}, label)) };
  };
  const hasDrawing = () => chosen().some((x) => x.part.drawing);
  const hasSheet = () => chosen().some((x) => Q.isSheetPart(x.part));
  const boxes = {
    step: check('step', t('quote.row.step'), { checked: true, disabled: true }),
    drawing: check('drawing', t('quote.row.drawing'), { checked: true }),
    flat: check('flat', t('quote.row.flat'), { checked: true }),
    summary: check('summary', t('quote.row.summary'), { checked: true }),
    native: check('native', t('quote.row.native'), { checked: false }),
  };
  const which = isAsm ? el('select', { className: 'pc-input', id: 'pc-quote-which', dataset: { quoteWhich: '' } },
    el('option', { value: '' }, t('quote.asm.each')), ...all.map((x) => el('option', { value: x.pid }, x.name))) : null;
  const chosen = () => (which && which.value ? all.filter((x) => x.pid === which.value) : all);

  const qtyBox = el('div', { className: 'pc-pkg-group', dataset: { quoteQtys: '' } });
  const list = el('ul', { className: 'pc-pkg-list', dataset: { quotePre: '' }, 'aria-live': 'polite' });
  const node = el('div', { dataset: { quoteSection: '' }, hidden: true },
    el('p', { className: 'pc-muted' }, t('quote.lead')),
    isAsm ? el('div', { className: 'pc-pkg-group' }, el('label', { htmlFor: 'pc-quote-which' }, t('quote.asm.which')), which) : null,
    el('div', { className: 'pc-pkg-group' }, ...Object.values(boxes).map((b) => b.row)),
    qtyBox,
    el('div', { className: 'pc-pkg-group' }, el('h3', { className: 'pc-pkg-h' }, t('quote.pre.title')), list));

  function rows() {
    boxes.drawing.row.hidden = !hasDrawing();
    boxes.flat.row.hidden = !hasSheet();
    qtyBox.replaceChildren(...chosen().map((x, n) => {
      const id = 'pc-quote-qty-' + n;
      const input = el('input', { type: 'text', inputmode: 'numeric', className: 'pc-input', id, maxlength: '10', value: qty.get(x.pid) || '', dataset: { quoteQty: x.pid ?? 'part' } });
      input.addEventListener('input', () => { qty.set(x.pid, input.value); draw(); });
      const from = Q.costQty(x.part);
      const link = from === null ? null : el('button', { type: 'button', className: 'btn btn-link btn-sm p-0', dataset: { quoteCost: x.pid ?? 'part' } }, t('quote.qty.cost', { n: from }));
      link?.addEventListener('click', () => { input.value = String(from); qty.set(x.pid, input.value); draw(); });
      return el('div', {}, el('label', { htmlFor: id }, isAsm ? t('quote.qty.for', { name: x.name }) : t('quote.qty')), input, link);
    }));
  }

  /** Every check line of the chosen parts, from what has been worked out so far. */
  function lines() {
    const out = [];
    for (const x of chosen()) {
      const f = facts.get(x.pid);
      if (!f) continue;
      const summary = f.summary && { ...f.summary, quantity: Q.readQty(qty.get(x.pid)) };
      for (const l of Q.quotePreflight(x.part, f.regen, { summary, stepError: f.stepError, flatError: f.flatError })) out.push({ ...l, name: x.name });
    }
    return out;
  }
  const blocked = () => checking || !started || chosen().some((x) => !facts.has(x.pid)) || lines().some((l) => l.level === 'stop');

  function draw() {
    const found = lines();
    const items = found.map((l) => {
      const text = t(l.key, l.params), stop = l.level === 'stop';
      return el('li', { className: stop ? 'text-danger' : '', dataset: { quoteLine: l.id, quoteLevel: l.level } },
        el('strong', {}, t(stop ? 'quote.pre.stops' : 'quote.pre.warns') + ' '), isAsm ? t('quote.pre.for', { name: l.name, text }) : text);
    });
    if (checking) items.push(el('li', { className: 'pc-muted', dataset: { quoteChecking: '' } }, t('quote.pre.checking')));
    else if (!items.length) items.push(el('li', { className: 'pc-muted', dataset: { quoteOk: '' } }, t('quote.pre.ok')));
    list.replaceChildren(...items);
    onState();
  }

  const stepOf = async (pid) => {
    if (!steps.has(pid)) steps.set(pid, await Q.stepFor(env, pid));
    return steps.get(pid);
  };

  async function look(x) {
    const regen = await env.regen(x.pid), f = { regen };
    if (!regen?.mesh?.indices?.length) return f;
    try { await stepOf(x.pid); } catch (e) { f.stepError = e?.message || String(e); }
    if (Q.isSheetPart(x.part)) { try { await Q.flatText(x.part, regen, env.flat); } catch (e) { f.flatError = e?.message || String(e); } }
    f.summary = Q.quoteSummary(x.part, regen, { set, sheets: await Q.drawingSheets(x.part, regen, env.M) });
    return f;
  }

  async function run() {
    const my = ++serial;
    checking = true; draw();
    for (const x of chosen()) {
      if (facts.has(x.pid)) continue;
      await frame();
      if (my !== serial || !node.isConnected) return;
      try { facts.set(x.pid, await look(x)); } catch (e) { facts.set(x.pid, { regen: null }); console.warn(e); }
    }
    if (my !== serial) return;
    checking = false; draw();
  }

  which?.addEventListener('change', () => { rows(); run(); });
  for (const b of Object.values(boxes)) b.box.addEventListener('change', () => onState());

  return {
    node,
    blocked,
    defaultName() {
      const list_ = chosen();
      return (isAsm && list_.length > 1 ? doc.base : Q.stemOf(list_[0].part, list_[0].name)) + '-quote.zip';
    },
    start() {
      if (!started) { started = true; rows(); }
      run();
    },
    async save({ name, version, onProgress, signal }) {
      const parts = new Set(Object.entries(boxes).filter(([, b]) => b.box.checked).map(([k]) => k));
      parts.add('step');
      const items = chosen().map((x) => ({ ...x, qty: qty.get(x.pid) || '' }));
      return Q.buildQuotePackage(items, { ...env, step: stepOf }, { parts, name, date: new Date(), version, set, fonts: fontsFor, onProgress, signal });
    },
    sizeText,
  };
}
