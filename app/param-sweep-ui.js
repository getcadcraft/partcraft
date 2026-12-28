/* SPDX-License-Identifier: Apache-2.0 */
/**
 * param-sweep-ui.js — the "Parameter sweep" dialog of the Parameters tab (0.14 MW.263). DOM through ui-util el(); the work is
 * param-sweep.js. The dialog stays open while it runs; closing it (or Stop) ends the run after the variant being built.
 *
 *   openParamSweep({ root, status, download, fileBase(), part(), buildPart(part) → regen, massProps?(part),
 *                    saveSettings(settings), apply(values, name) → { ok, error? }, saveConfigs(list of values) → names | null })
 */
import { el } from './ui-util.js';
import * as SW from './param-sweep.js';
import { formatNumber } from './expr.js';
import { paramSources, sourceText, sourceTitle } from './params-uses.js';   // 0.16 MW.1568
import { t } from './i18n.js';
import { commaRows, says, shownList } from './decimal-comma.js';   // MW.1746
import { orderedParams } from './params-groups.js';

const COL = () => ({ volume: t('psweep.col.volume'), mass: t('psweep.col.mass'), area: t('psweep.col.area'), sizeX: t('psweep.col.sizex'), sizeY: t('psweep.col.sizey'), sizeZ: t('psweep.col.sizez'), comX: t('psweep.col.comx'), comY: t('psweep.col.comy'), comZ: t('psweep.col.comz') });
const show = (v) => (v === null || v === undefined ? '—' : formatNumber(Math.abs(v) < 1e-9 ? 0 : Number(v.toPrecision(7))));
const nameOf = (names, r) => names.map((n) => `${n} ${SW.valueText(r.values[n])}`).join(', ');
const svgUrl = (svg) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);

/** The variant pack's picture with heavier lines, so that it reads at thumbnail size. */
const bolder = (svg, k) => svg.replace(/stroke-width="([^"]+)"/, (m, w) => `stroke-width="${Number(w) * k}"`);

/** The pictures of several rows at one scale: every viewBox as large as the largest, each around its own middle. */
export function sameScale(svgs) {
  const re = /viewBox="([^"]+)"/;
  const boxes = svgs.map((s) => (re.exec(s)?.[1] || '0 0 1 1').split(/\s+/).map(Number));
  const W = Math.max(...boxes.map((b) => b[2])), H = Math.max(...boxes.map((b) => b[3]));
  return svgs.map((s, i) => { const [x, y, w, h] = boxes[i]; return s.replace(re, `viewBox="${x + w / 2 - W / 2} ${y + h / 2 - H / 2} ${W} ${H}"`); });
}

export function openParamSweep(h) {
  const part = h.part();
  const params = SW.sweepable(orderedParams(part), part);   // listing order (0.15 MW.673); picture parameters after the numbers (MW.690)
  if (!params.length) { h.status(t('psweep.no_params'), true); return; }
  let uid = 0;
  const sources = paramSources(part);   // 0.16 MW.1568: what each parameter drives, beside its name
  const field = (label, input) => { input.id = 'pc-psw-' + (++uid); return el('div', { className: 'pc-psw-field' }, el('label', { htmlFor: input.id }, label), input); };

  // ------------------------------------------------------------ the two parameter lines
  const kept = part.paramSweep?.specs || [];
  const line = (n) => {
    const had = kept[n] && params.some((p) => p.name === kept[n].name) ? kept[n] : null;
    const first = n === 0;
    const sel = el('select', { className: 'pc-select', dataset: { pswParam: String(n) } },
      first ? null : el('option', { value: '' }, t('psweep.param2_none')),
      ...params.map((p) => el('option', { value: p.name }, `${p.name} (${SW.valueText(p.value)})`)));
    sel.value = had ? had.name : first ? params[0].name : '';
    const mode = el('select', { className: 'pc-select', dataset: { pswMode: String(n) } }, el('option', { value: 'range' }, t('psweep.mode.range')), el('option', { value: 'list' }, t('psweep.mode.list')));
    mode.value = had?.mode || 'range';
    const box = (key, value, extra = {}) => el('input', { type: 'text', className: 'pc-input', value, autocomplete: 'off', spellcheck: false, dataset: { [key]: String(n) }, ...extra });
    const start = box('pswStart', had?.start ?? '', { inputMode: 'decimal' }), end = box('pswEnd', had?.end ?? '', { inputMode: 'decimal' });
    const steps = box('pswSteps', had?.steps || '5', { inputMode: 'numeric' }), list = box('pswList', shownList(had?.list), { placeholder: t('psweep.list_ph'), maxLength: 2000 });
    const range = el('div', { className: 'pc-psw-range' }, field(t('psweep.start'), start), field(t('psweep.end'), end), field(t('psweep.steps'), steps));
    const listBox = el('div', { className: 'pc-psw-range' }, field(says(t('psweep.list')), list));
    const rest = el('div', { className: 'pc-psw-rest' }, field(t('psweep.mode'), mode), range, listBox);
    const picOf = () => params.find((x) => x.name === sel.value)?.pictures;   // 0.15 MW.690: a picture parameter steps through its drawings
    const picNote = el('p', { className: 'pc-muted', hidden: true, dataset: { pswPictures: String(n) } });
    rest.append(picNote);
    const drives = el('small', { className: 'pc-cfgsrc', dataset: { pswSource: String(n) } });
    const sync = () => { const src = sel.value ? sources.get(sel.value) : null; drives.textContent = sourceText(src); drives.title = sel.value ? sourceTitle(src) : ''; const pics = picOf(); rest.hidden = !sel.value; picNote.hidden = !pics; mode.parentElement.hidden = !!pics; range.hidden = !!pics || mode.value !== 'range'; listBox.hidden = !!pics || mode.value !== 'list'; picNote.textContent = pics ? t('picparam.sweep_all', { n: pics.length, names: pics.join(', ') }) : ''; };
    // an untouched range starts at the parameter's value and goes to twice it
    const suggest = () => { const p = params.find((x) => x.name === sel.value); if (p && !p.pictures && !had) { start.value = formatNumber(p.value); end.value = formatNumber(p.value ? p.value * 2 : 10); } };
    sel.addEventListener('change', () => { suggest(); sync(); plan(); });
    mode.addEventListener('change', () => { sync(); plan(); });
    for (const i of [start, end, steps, list]) i.addEventListener('input', () => plan());
    suggest(); sync();
    const pick = field(t(first ? 'psweep.param1' : 'psweep.param2'), sel);
    pick.append(drives);
    return { row: el('div', { className: 'pc-psw-line' }, pick, rest), spec: () => (sel.value ? { name: sel.value, mode: mode.value, start: start.value, end: end.value, steps: steps.value, list: commaRows(list.value) } : null), inputs: [sel, mode, start, end, steps, list] };
  };

  const countLine = el('p', { className: 'pc-psw-count', role: 'status', dataset: { pswCount: '' } });
  const runBtn = el('button', { type: 'button', className: 'pc-btn btn-plot btn-xs-cc is-primary', dataset: { pswRun: '' } }, t('psweep.run'));
  const stopBtn = el('button', { type: 'button', className: 'pc-btn btn-line btn-danger btn-xs-cc', dataset: { pswStop: '' }, disabled: true }, t('psweep.stop'));
  const progress = el('p', { className: 'pc-psw-progress', role: 'status', 'aria-live': 'polite', dataset: { pswProgress: '' } });
  let lines = [];
  const specs = () => lines.map((l) => l.spec()).filter(Boolean);
  let signal = null;
  function plan() {
    if (!lines.length) return null;
    const p = SW.sweepPlan(h.part().params, specs(), SW.SWEEP_MAX, h.part());
    countLine.textContent = !p.ok ? p.errors.join(' ') : p.capped ? t('psweep.capped', { n: p.rows.length, total: p.total }) : t('psweep.count', { n: p.rows.length });
    countLine.classList.toggle('pc-perr', !p.ok);
    runBtn.disabled = !!signal || !p.ok;
    return p;
  }
  lines = params.length > 1 ? [line(0), line(1)] : [line(0)];

  // ------------------------------------------------------------ the table
  let names = [], results = [], sort = { key: 'index', dir: 1 };
  const picked = new Set(), cache = new Map();
  const wrap = el('div', { className: 'pc-psw-wrap', hidden: true });
  const notes = el('p', { className: 'pc-muted', hidden: true, dataset: { pswNotes: '' } });
  const compare = el('div', { className: 'pc-psw-compare', hidden: true, dataset: { pswCompare: '' } });
  const compareBtn = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { pswCompareOpen: '' } }, t('psweep.compare'));
  const applyBtn = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { pswApply: '' } }, t('psweep.apply'));
  const configBtn = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { pswConfig: '' } }, t('psweep.save_config'));
  const csvBtn = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { pswCsv: '' } }, t('psweep.csv'));

  const chosen = () => results.filter((r) => r.ok && picked.has(r.index));
  function buttons() {
    const n = chosen().length;
    compareBtn.disabled = n < 2;
    applyBtn.disabled = n !== 1 || !!signal;
    const pics = chosen().some((r) => Object.values(r.values).some((v) => typeof v === 'string'));
    configBtn.disabled = n < 1 || !!signal || pics;   // a configuration holds numbers, not the drawing chosen (MW.690)
    configBtn.title = pics ? t('picparam.no_config') : '';
    csvBtn.disabled = !results.length || !!signal;
  }

  function rowEl(r, hasCond) {
    let c = cache.get(r.index);
    if (c) return c;
    const name = nameOf(names, r);
    const tick = el('input', { type: 'checkbox', disabled: !r.ok, 'aria-label': t('psweep.pick_row', { name }), dataset: { pswPick: String(r.index) } });
    tick.addEventListener('change', () => { if (tick.checked) picked.add(r.index); else picked.delete(r.index); buttons(); if (!compare.hidden) showCompare(); });
    const cells = [el('td', {}, tick), el('td', {}, r.ok && r.svg ? el('img', { className: 'pc-psw-pic', src: svgUrl(bolder(r.svg, 2.5)), alt: t('psweep.picture_alt', { name }) }) : null),
      ...names.map((n) => el('td', { className: 'pc-psw-num', dataset: { pswValue: n } }, SW.valueText(r.values[n])))];
    const measures = new Map();
    if (r.ok) {
      for (const key of SW.MEASURES) { const td = el('td', { className: 'pc-psw-num', dataset: { pswCol: key } }, show(r[key])); measures.set(key, td); cells.push(td); }
      if (hasCond) cells.push(el('td', { dataset: { pswCol: 'conditions' } }, !r.conditions ? '' : r.conditions.ok ? t('psweep.cond.ok') : el('span', { className: 'pc-perr' }, t('psweep.cond.no', { what: r.conditions.failed.join('; ') }))));
    } else {
      cells.push(el('td', { colSpan: SW.MEASURES.length + (hasCond ? 1 : 0), className: 'pc-psw-why', dataset: { pswWhy: '' } }, r.feature ? t('psweep.failed_feature', { feature: r.feature, message: r.message }) : t('psweep.failed', { message: r.message })));
    }
    const tr = el('tr', { className: r.ok ? '' : 'is-failed', dataset: { pswRow: String(r.index) } }, ...cells);
    if (r.ok && r.adjusted) cells[cells.length - 1].append(el('div', { className: 'pc-muted' }, t('psweep.adjusted', { what: r.adjusted })));
    c = { tr, measures };
    cache.set(r.index, c);
    return c;
  }

  function table() {
    wrap.hidden = !results.length;
    if (!results.length) { wrap.replaceChildren(); notes.hidden = true; return; }
    const hasCond = !!h.part().expects?.length;
    const head = (key, label, src = null) => el('th', { scope: 'col', 'aria-sort': sort.key !== key ? 'none' : sort.dir > 0 ? 'ascending' : 'descending' },
      el('button', { type: 'button', className: 'pc-psw-sort', title: t('psweep.sort', { column: label }), dataset: { pswSort: key }, onclick: () => { sort = { key, dir: sort.key === key ? -sort.dir : 1 }; table(); wrap.querySelector(`[data-psw-sort="${CSS.escape(key)}"]`)?.focus(); } },
        label, sort.key === key ? el('i', { className: 'bi ' + (sort.dir > 0 ? 'bi-arrow-up' : 'bi-arrow-down'), 'aria-hidden': 'true' }) : null),
      src ? el('small', { className: 'pc-cfgsrc', title: sourceTitle(src), dataset: { pswHeadSource: key.slice(2) } }, sourceText(src)) : null);
    const ext = SW.extremes(results);
    const rows = SW.sortResults(results, sort.key, sort.dir).map((r) => {
      const c = rowEl(r, hasCond);
      for (const [key, td] of c.measures) { const e = SW.isExtreme(ext, key, r[key]); td.classList.toggle('is-min', e === 'min'); td.classList.toggle('is-max', e === 'max'); }
      return c.tr;
    });
    const col = COL();
    const x = wrap.scrollLeft, y = wrap.scrollTop;
    wrap.replaceChildren(el('table', { className: 'pc-psw-table', dataset: { pswTable: '' } },
      el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, el('span', { className: 'visually-hidden' }, t('psweep.col.pick'))), el('th', { scope: 'col' }, t('psweep.col.picture')),
        ...names.map((n) => head('p:' + n, n, sources.get(n))), ...SW.MEASURES.map((k) => head(k, col[k])), hasCond ? el('th', { scope: 'col' }, t('psweep.col.conditions')) : null)),
      el('tbody', {}, ...rows)));
    wrap.scrollLeft = x; wrap.scrollTop = y;
    notes.hidden = false;
    notes.textContent = t('psweep.legend') + (results.some((r) => r.ok && r.mass === null) ? ' ' + t('psweep.no_material') : '');
  }

  function showCompare() {
    const list = SW.sortResults(chosen(), sort.key, sort.dir).filter((r) => r.svg);
    if (list.length < 2) { compare.hidden = true; compare.replaceChildren(); return; }
    const pics = sameScale(list.map((r) => r.svg));
    const col = COL();
    compare.hidden = false;
    compare.replaceChildren(el('p', { className: 'pc-props-sub' }, t('psweep.compare.title')), el('div', { className: 'pc-psw-pics' }, ...list.map((r, i) => {
      const name = nameOf(names, r);
      return el('figure', {}, el('img', { src: svgUrl(pics[i]), alt: t('psweep.picture_alt', { name }) }),
        el('figcaption', {}, el('strong', {}, name), ...['mass', 'volume'].filter((k) => r[k] !== null).map((k) => el('div', {}, `${col[k]}: ${show(r[k])}`))));
    })));
  }

  function lock(on) {
    for (const l of lines) for (const i of l.inputs) i.disabled = on;
    stopBtn.disabled = !on;
    if (on) runBtn.disabled = true; else plan();
    buttons();
  }

  async function run() {
    const p = plan();
    if (!p?.ok || signal) return;
    h.saveSettings({ specs: specs() });
    signal = { aborted: false };
    names = p.names; results = []; sort = { key: 'index', dir: 1 };
    picked.clear(); cache.clear();
    compare.hidden = true; compare.replaceChildren();
    table(); lock(true); stopBtn.focus();
    const tick = () => new Promise((r) => setTimeout(r, 0));
    progress.classList.remove('pc-perr');
    progress.textContent = t('psweep.progress', { done: 1, total: p.rows.length });
    try {
      await tick();
      const out = await SW.runSweep(h.part(), p.rows, {
        build: h.buildPart, massProps: h.massProps, signal,
        onRow: async (r, i, total) => {
          if (!dlg.isConnected) return;
          results.push(r); table(); buttons();
          if (i + 1 < total) progress.textContent = t('psweep.progress', { done: i + 2, total });
          await tick();
        },
      });
      progress.textContent = out.stopped ? t('psweep.stopped', { n: out.results.length, total: p.rows.length }) : t('psweep.done', { ok: out.results.filter((r) => r.ok).length, total: p.rows.length });
    } catch (e) {
      progress.textContent = t('psweep.failed_run', { error: e.message });
      progress.classList.add('pc-perr');
    }
    signal = null;
    lock(false);
    if (dlg.isConnected) runBtn.focus();
  }

  runBtn.addEventListener('click', run);
  stopBtn.addEventListener('click', () => { if (signal) signal.aborted = true; });
  compareBtn.addEventListener('click', () => { showCompare(); compare.scrollIntoView({ block: 'start' }); });
  applyBtn.addEventListener('click', () => {
    const [r] = chosen();
    if (!r) return;
    // the values asked for (a rule may change them again as it is applied, as it did when the row was built)
    const res = h.apply(r.values, nameOf(names, r));
    progress.classList.toggle('pc-perr', !res.ok);
    progress.textContent = res.ok ? t('psweep.applied', { name: nameOf(names, r) }) : res.error;
  });
  configBtn.addEventListener('click', () => {
    const saved = h.saveConfigs(SW.sortResults(chosen()).map((r) => r.values));
    if (saved) { progress.classList.remove('pc-perr'); progress.textContent = t('psweep.saved', { names: saved.join('; ') }); }
  });
  csvBtn.addEventListener('click', () => {
    const file = `${h.fileBase()} sweep.csv`;   // i18n-ignore: a file name
    h.download(SW.sweepCsv(names, results), file, 'text/csv');
    progress.classList.remove('pc-perr');
    progress.textContent = t('psweep.csv_saved', { file });
  });

  const closeBtn = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { pswClose: '' } }, t('psweep.close'));
  const dlg = el('dialog', { className: 'pc-dialog pc-dialog-wide', 'aria-labelledby': 'pc-psw-h', dataset: { psweep: '' } },
    el('div', { className: 'pc-dialog-head' }, el('h2', { className: 'pc-h', id: 'pc-psw-h' }, t('psweep.title'))),
    el('div', { className: 'pc-dialog-text' },
      el('p', { className: 'pc-muted', style: 'margin-top:0' }, t('psweep.intro')),
      ...lines.map((l) => l.row),
      countLine,
      el('div', { className: 'pc-actions' }, runBtn, stopBtn),
      progress, wrap, notes, compare),
    el('div', { className: 'pc-dialog-foot' }, compareBtn, applyBtn, configBtn, csvBtn, closeBtn));
  closeBtn.addEventListener('click', () => dlg.close());
  // Escape during a run stops it and keeps the rows; a second Escape closes
  dlg.addEventListener('cancel', (e) => { if (signal && !signal.aborted) { e.preventDefault(); signal.aborted = true; } });
  dlg.addEventListener('keydown', (e) => e.stopPropagation());   // the app's single-key shortcuts stay out
  const back = document.activeElement;
  dlg.addEventListener('close', () => { if (signal) signal.aborted = true; dlg.remove(); if (back?.isConnected) back.focus({ preventScroll: true }); });
  h.root.append(dlg);
  dlg.showModal();
  plan(); buttons();
  (runBtn.disabled ? lines[0].inputs[0] : runBtn).focus();
}
