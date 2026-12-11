/* SPDX-License-Identifier: Apache-2.0 */
/**
 * print-gap-ui.js — 0.14 MW.176: the gap ladder's window and the part's Print clearance in Check for 3D printing
 * (the numbers are print-gap.js's and threads.js's).
 *   openGapLadder(ctx)    the ladder's settings, Download 3MF / STL, then "Which gap fitted?" and the remembered list
 *                         ctx = { ask, el, status, download(bytes, name, type), manifold, bed() }
 *   clearanceBox(ctx)     the part's Print clearance: typed, or one of the remembered gaps
 *                         ctx = { el, part(), set(value | null) }
 */
import * as G from './print-gap.js';
import { fitFiles } from './print-fit.js';
import { loadLists } from './print-lists.js';   // 0.14 MW.369: the names of the lists are the names the gaps are kept under
import { followers, holeFollowers, goodPrintClearance, PRINT_CLEARANCE_MAX } from './threads.js';
import { t } from './i18n.js';

const numIn = (el, value, data) => el('input', { type: 'number', className: 'pc-input', value: String(value), step: 'any', inputMode: 'decimal', dataset: data });
const row = (el, label, input) => el('label', { className: 'pc-field' }, el('span', {}, label), input);
const mm = (v) => String(+Number(v).toFixed(1));
const typed = (input) => (input.value.trim() === '' ? NaN : Number(input.value));

function ladderWindow(ctx, asked) {
  const { el } = ctx, store = G.loadGaps(), d = store.last || G.GAP_DEFAULTS, bed = ctx.bed() || G.GAP_DEFAULTS.bed;
  const from = numIn(el, d.from, { gapFrom: '' }), to = numIn(el, d.to, { gapTo: '' }), step = numIn(el, d.step, { gapStep: '' });
  const size = numIn(el, d.size, { gapSize: '' }), height = numIn(el, d.height, { gapHeight: '' });
  const settings = () => ({ from: typed(from), to: typed(to), step: typed(step), size: typed(size), height: typed(height) });
  const plan = el('p', { dataset: { gapPlan: '' }, role: 'status' });
  const fitted = el('select', { className: 'pc-select', dataset: { gapFitted: '' } });
  const printers = el('datalist', { id: 'pc-gap-printers' }), materials = el('datalist', { id: 'pc-gap-materials' });
  const printer = el('input', { type: 'text', className: 'pc-input', maxlength: '60', list: 'pc-gap-printers', autocomplete: 'off', dataset: { gapPrinter: '' } });
  const material = el('input', { type: 'text', className: 'pc-input', maxlength: '60', list: 'pc-gap-materials', autocomplete: 'off', dataset: { gapMaterial: '' } });
  const kept = ctx.choice?.();   // 0.14 MW.369: the part's printer and material start the two names
  if (kept?.printer) printer.value = kept.printer.name;
  if (kept?.material) material.value = kept.material.name;
  const said = el('p', { className: 'pc-muted', dataset: { gapSaid: '' }, role: 'status' });
  const listEl = el('ul', { className: 'pc-gap-list', dataset: { gapList: '' } });
  let made = null;

  const replan = () => {
    made = G.gapLadder(ctx.manifold, { ...settings(), bed });
    const vars = { n: G.MAX_STEPS, max: G.MAX_GAP, x: mm(made.extent?.[0] ?? 0), y: mm(made.extent?.[1] ?? 0), bx: mm(bed[0]), by: mm(bed[1]) };
    plan.textContent = made.ok ? t('pgap.plan', { n: made.gaps.length, from: G.gapLabel(made.gaps[0]), to: G.gapLabel(made.gaps.at(-1)), x: mm(made.extent[0]), y: mm(made.extent[1]) }) : t('pgap.no.' + made.why, vars);
    plan.dataset.gapPlan = made.ok ? 'ok' : made.why;
    const st = G.gapSteps(settings()), was = fitted.value;
    fitted.replaceChildren(el('option', { value: '' }, t('pgap.fitted.choose')), ...(st.ok ? st.gaps : []).map((g) => el('option', { value: String(g) }, t('pgap.mm', { gap: G.gapLabel(g) }))));
    fitted.value = [...fitted.options].some((o) => o.value === was) ? was : '';
  };
  const redraw = (gaps) => {
    const names = (k) => [...new Set(gaps.map((e) => e[k]))].map((v) => el('option', { value: v }));
    const lists = loadLists(), more = (arr, key) => [...new Set([...gaps.map((e) => e[key]), ...arr.map((x) => x.name)])].map((v) => el('option', { value: v }));
    printers.replaceChildren(...more(lists.printers, 'printer'));
    materials.replaceChildren(...more(lists.materials, 'material'));
    listEl.replaceChildren(...(gaps.length ? gaps.map((e) => {
      const remove = el('button', { type: 'button', className: 'pc-btn btn-line btn-danger btn-xs-cc', dataset: { gapRemove: '' } }, t('pgap.remove'));
      remove.addEventListener('click', () => { const s = G.loadGaps(); keep({ ...s, gaps: G.removeGap(s.gaps, e) }, t('pgap.removed', { printer: e.printer, material: e.material })); });
      return el('li', { dataset: { gapEntry: String(e.gap) } }, el('span', {}, t('pgap.entry', { gap: G.gapLabel(e.gap), printer: e.printer, material: e.material })), ' ', remove);
    }) : [el('li', { className: 'pc-muted' }, t('pgap.list.empty'))]));
  };
  const keep = (next, words) => {
    const ok = G.saveGaps(next);
    redraw(ok ? G.loadGaps().gaps : next.gaps);
    said.textContent = ok ? words : t('pgap.not_kept');
  };

  const remember = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { gapRemember: '' } }, t('pgap.remember'));
  remember.addEventListener('click', () => {
    const s = G.loadGaps(), gap = fitted.value === '' ? NaN : Number(fitted.value);
    const next = G.addGap(s.gaps, { printer: printer.value, material: material.value, gap, at: new Date().toISOString() });
    if (!next) { said.textContent = t('pgap.incomplete'); return; }
    keep({ ...s, gaps: next }, t('pgap.remembered', { gap: G.gapLabel(gap), printer: next[0].printer, material: next[0].material }));
  });
  const save = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { gapSave: '' } }, t('pgap.save'));
  save.addEventListener('click', () => {
    const gaps = G.loadGaps().gaps;
    if (!gaps.length) { said.textContent = t('pgap.list.empty'); return; }
    ctx.download(new TextEncoder().encode(G.gapListText(gaps)), 'partcraft-gaps.json', 'application/json');
    said.textContent = t('pgap.saved_list', { file: 'partcraft-gaps.json' });
  });
  const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true, dataset: { gapFile: '' } });
  const read = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { gapRead: '' } }, t('pgap.read'));
  read.addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    const f = file.files[0];
    if (!f) return;
    try {
      if (f.size > 200000) throw new Error(t('pgap.file.bad'));
      const s = G.loadGaps(), r = G.readGapFile(await f.text(), s.gaps);
      keep({ ...s, gaps: r.list }, t('pgap.read_done', { n: r.n }));
    } catch (e) { said.textContent = e.message; }
    file.value = '';
  });
  for (const i of [from, to, step, size, height]) i.addEventListener('change', replan);

  const make = el('div', {},
    el('p', { className: 'pc-note' }, t('pgap.intro')),
    row(el, t('pgap.from'), from), row(el, t('pgap.to'), to), row(el, t('pgap.step'), step), row(el, t('pgap.size'), size), row(el, t('pgap.height'), height), plan);
  const answer = el('div', { className: 'pc-gap-answer', dataset: { gapAnswer: asked ? 'asked' : 'open' } },
    el('h3', { className: 'pc-h' }, t('pgap.which.h')),
    el('p', {}, t(asked ? 'pgap.which.asked' : 'pgap.which.text')),
    row(el, t('pgap.fitted'), fitted), row(el, t('pgap.printer'), printer), row(el, t('pgap.material'), material), remember, said,
    el('h3', { className: 'pc-h' }, t('pgap.list.h')),
    el('p', { className: 'pc-muted' }, t('pgap.list.where', { n: G.MAX_GAPS })),
    listEl, el('div', { className: 'pc-gap-files' }, save, ' ', read, file), printers, materials);
  // after a download the question comes first
  const body = el('div', { className: 'pc-form pc-gap', dataset: { gapDialog: '1' } }, ...(asked ? [answer, make] : [make, answer]));
  replan();
  redraw(store.gaps);
  return { body, settings, made: () => made };
}

export async function openGapLadder(ctx) {
  let asked = false, out = null;
  for (;;) {
    const w = ladderWindow(ctx, asked);
    const key = await ctx.ask({ title: t('pgap.title'), body: w.body, buttons: [['cancel', t('app.btn.close'), 'pc-btn btn-line btn-xs-cc'], ['stl', t('pgap.stl'), 'pc-btn btn-line btn-xs-cc'], ['3mf', t('pgap.3mf'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    if (key !== 'stl' && key !== '3mf') return out;
    const made = w.made();
    if (!made.ok) { ctx.status(t('pgap.refused'), true); continue; }
    out = fitFiles(made, { format: key, name: t('pgap.file.name'), suffix: '' });
    ctx.download(out.data, out.name, key === '3mf' ? 'model/3mf' : 'model/stl');
    G.saveGaps({ gaps: G.loadGaps().gaps, last: w.settings() });
    ctx.status(t('pgap.downloaded', { file: out.name }));
    asked = true;
  }
}

export function clearanceBox(ctx) {
  const { el } = ctx;
  const now = ctx.part().printClearance;
  const input = el('input', { type: 'number', className: 'pc-input', min: '0', max: String(PRINT_CLEARANCE_MAX), step: '0.01', inputMode: 'decimal', value: now === undefined ? '' : String(now), dataset: { printClearance: '' } });
  const said = el('p', { className: 'pc-muted', dataset: { clearanceSaid: '' }, role: 'status' });
  const state = () => {
    const p = ctx.part(), n = followers(p).filter((f) => f.type === 'thread' ? f.modelled : true).length + holeFollowers(p).length;   // 0.14 MW.552: holes too
    said.textContent = p.printClearance === undefined ? t('pgap.clear.none') : t('pgap.clear.set', { gap: String(p.printClearance), n });
  };
  const set = (v) => { ctx.set(v); input.value = v === null ? '' : String(v); state(); };
  input.addEventListener('change', () => {
    if (input.value.trim() === '' && !input.validity.badInput) { set(null); return; }
    const v = typed(input);
    if (!goodPrintClearance(v)) { said.textContent = t('pgap.clear.bad', { max: PRINT_CLEARANCE_MAX }); return; }
    set(v);
  });
  const uses = G.loadGaps().gaps.map((e) => {
    const b = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { useGap: String(e.gap) } }, t('pgap.use', { gap: G.gapLabel(e.gap), printer: e.printer, material: e.material }));
    b.addEventListener('click', () => set(e.gap));
    return b;
  });
  state();
  return el('div', { className: 'pc-print-gap', dataset: { printGap: '' } },
    el('h3', { className: 'pc-h' }, t('pgap.clear.h')),
    el('label', {}, t('pgap.clear.label') + ' ', input),
    uses.length ? el('div', { className: 'pc-gap-uses' }, ...uses) : null,
    said,
    el('p', { className: 'pc-muted' }, t('pgap.clear.how')));
}
