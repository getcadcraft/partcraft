/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sim-report-ui.js — Save report, Keep this result and Compare in the Simulation workspace (page side; top level is
 * DOM-free). The workspace hands in a `source`: the result it has on screen and a way to draw its plots:
 *
 *   source() → null, or { result, study, env, stale, coarse, warnings: [words], shots(take, first) → [{canvas, caption}] }
 *     shots() sets one plot after another, calls take(legend) for each and puts the panel's own plot back;
 *     first: only the first one (what Keep stores). legend = {title, lo, hi, unit, rev}.
 */
import { reportData, reportHtml, comparisonHtml, keyNumbers, numberName, numberText, conditions, kindName } from './sim-report.js';
import { cleanKept, addKept, compareTables, LIMITS } from './sim-kept.js';
import { colormap, sig, fmt, baseName } from './sim-ui.js';
import { materialOf } from './sim.js';
import { t } from './i18n.js';

export const keptOf = (host) => cleanKept(host.part?.simKept);
const today = () => new Date().toLocaleDateString('sv-SE');   // i18n-ignore: an ISO-style date
const inStudio = () => !!(window.cadcraftStudio || window.cadcraftDesktop);
const KEEP = /^simulation-(plot|mesh|flow-(plane|surface|ghost|streams))$/;

// ---------------------------------------------------------------- pictures

/** The part of a view picture that is not the white background, on a canvas at most maxW wide, with the color scale drawn under it. */
export function compose(view, legend, maxW) {
  const W = view.width, H = view.height;
  const all = document.createElement('canvas'); all.width = W; all.height = H;
  const g = all.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.drawImage(view, 0, 0);
  const px = g.getImageData(0, 0, W, H).data;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
    const i = 4 * (y * W + x);
    if (px[i] < 248 || px[i + 1] < 248 || px[i + 2] < 248) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < 0) { x0 = 0; y0 = 0; x1 = W - 1; y1 = H - 1; }
  const pad = 8;
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(W - 1, x1 + pad); y1 = Math.min(H - 1, y1 + pad);
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
  const k = Math.min(1, maxW / cw, (maxW * 0.75) / ch);
  const w = maxW, h = Math.max(1, Math.round(ch * k)), u = Math.max(12, Math.round(maxW / 34));
  const out = document.createElement('canvas'); out.width = w; out.height = h + Math.round(u * 5.2);
  const o = out.getContext('2d');
  o.fillStyle = '#fff'; o.fillRect(0, 0, out.width, out.height);
  o.drawImage(all, x0, y0, cw, ch, Math.round((w - cw * k) / 2), 0, Math.round(cw * k), h);
  const left = Math.round(w * 0.06), span = w - 2 * left;
  o.fillStyle = '#111'; o.font = `${u}px system-ui, sans-serif`; o.textBaseline = 'top';
  o.textAlign = 'center';
  o.fillText(`${legend.title} (${legend.unit})`, w / 2, h + u * 0.4);
  const by = h + u * 1.8;
  for (let i = 0; i < span; i++) {
    const s = i / (span - 1), c = colormap(legend.rev ? 1 - s : s);
    o.fillStyle = `rgb(${c.map((v) => Math.round(v * 255)).join(',')})`; o.fillRect(left + i, by, 1.5, u);
  }
  o.fillStyle = '#111';
  [0, 0.25, 0.5, 0.75, 1].forEach((f, i) => { o.textAlign = i === 0 ? 'left' : i === 4 ? 'right' : 'center'; o.fillText(sig(legend.lo + f * (legend.hi - legend.lo)), left + f * span, by + u * 1.3); });
  return out;
}

/** Draw the source's plots into canvases: the view shows the plot alone on white, and is put back as it was. */
function pictures(host, source, maxW, first = false) {
  const { view, THREE } = host;
  if (!view?.frame || !view.scene) return [];
  const others = () => [...[...(view.overlays || new Map())].filter(([name]) => !KEEP.test(name)).map(([, o]) => o), view.planes, view.refs, view.extra, ...(view.marks || []), view.hl, view.hover].filter((o) => o && o.visible);
  const background = view.scene.background, ink = view.edges?.material.color.clone();
  const hidden = new Set();
  try {
    view.scene.background = new THREE.Color('#ffffff');
    view.edges?.material.color.set('#1d232b');
    return source.shots((legend) => {
      for (const o of others()) { o.visible = false; hidden.add(o); }
      return view.frame((canvas) => compose(canvas, legend, maxW), 'iso');
    }, first);
  } catch (e) { console.warn('study report picture', e); return []; } finally {
    for (const o of hidden) o.visible = true;
    view.scene.background = background;
    if (ink) view.edges?.material.color.copy(ink);
    view.renderNow?.();
  }
}

/** A JPEG data URL no longer than LIMITS.picture: lower quality first, then smaller. '' when it cannot be made. */
export function smallJpeg(canvas, limit = LIMITS.picture) {
  let c = canvas;
  for (let size = 0; size < 6; size++) {
    for (const q of [0.82, 0.65, 0.5]) { const url = c.toDataURL('image/jpeg', q); if (url.length <= limit) return url.startsWith('data:image/jpeg') ? url : ''; }
    const n = document.createElement('canvas'); n.width = Math.round(c.width * 0.8); n.height = Math.round(c.height * 0.8);
    n.getContext('2d').drawImage(c, 0, 0, n.width, n.height); c = n;
  }
  return '';
}

// ---------------------------------------------------------------- the pages

/** A page in a window of its own with Print and Save, or the file alone where no window opens (Studio, a blocker). win: opened inside the click. */
function showPage(host, win, html, file) {
  const blob = new Blob([html], { type: 'text/html' });
  if (!win) { host.downloadBlob(file, blob, 'text/html'); host.status(t('study.report.saved', { name: file })); return; }
  const doc = win.document;
  doc.open(); doc.write(html); doc.close();
  const bar = doc.createElement('div'), print = doc.createElement('button'), save = doc.createElement('a');
  bar.className = 'bar';
  print.type = 'button'; print.textContent = t('study.report.print'); print.dataset.r = 'print'; print.addEventListener('click', () => win.print());
  save.textContent = t('study.report.save'); save.href = URL.createObjectURL(blob); save.download = file; save.dataset.r = 'save';
  bar.append(print, save);
  doc.body.prepend(bar);
  host.status(t('study.report.opened'));
}
const openWindow = () => (inStudio() ? null : window.open('', '_blank'));

export function saveReport(host, source) {
  const src = source();
  if (!src) { host.status(t('study.report.no_result')); return; }
  const win = openWindow();   // in the click itself, or a pop-up blocker stops it
  const data = reportData({ ...src, partName: host.part.name || 'Part', date: today() });
  const pics = pictures(host, src, 640).map((p) => ({ caption: p.caption, src: p.canvas.toDataURL('image/png') }));
  showPage(host, win, reportHtml(data, { pictures: pics }), `${baseName(host)} study report.html`);   // i18n-ignore: file name
}

// ---------------------------------------------------------------- keeping

/** The study in words, for a column head: kind, material, element size, then the supports and loads. */
export function studyWords(study, result) {
  const m = result.material?.name || (study.kind === 'flow' ? result.fluid?.name : materialOf(study.material)?.name) || '';
  const h = result.kind === 'flow' ? result.mesh?.h : result.summary?.h;
  return [kindName(study.kind), m, Number.isFinite(h) ? t('study.kept.elem_size', { h: fmt(h) }) : '', ...conditions(study).flatMap((g) => g.lines)].filter(Boolean).join(' · ');
}

/** MW.1799: a kept result of a study with load cases says which case it is (the worst of all has no loads of its own to list). */
function keptWords(src) {
  if (!src.shownName) return studyWords(src.study, src.result);
  const study = src.result.worst ? { ...src.study, loads: [] } : src.study;
  return `${t('study.kept.case_words', { name: src.shownName })} · ${studyWords(study, src.result)}`;
}
const keptItem = (src, name, picture, shows) => ({ name, when: new Date().toISOString(), kind: src.result.kind, words: keptWords(src), nums: keyNumbers(src.result).map(({ id, n, v, unit }) => ({ id, ...(n ? { n } : {}), v, unit })), picture, shows });

export async function keepResult(host, source) {
  const src = source();
  if (!src) { host.status(t('study.report.no_result')); return; }
  if (src.stale) { host.status(t('study.kept.stale'), true); return; }
  if (keptOf(host).length >= LIMITS.count) { host.status(t('study.kept.full', { n: LIMITS.count }), true); return; }
  const { el } = host;
  const input = el('input', { type: 'text', className: 'pc-input', maxLength: LIMITS.name, id: 'pc-kept-name', value: (t('study.kept.default_name', { n: keptOf(host).length + 1 }) + (src.shownName ? ' – ' + src.shownName : '')).slice(0, LIMITS.name), dataset: { keptName: '1' } });
  input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); input.closest('dialog')?.querySelector('button[data-key="keep"]')?.click(); } });
  const body = el('div', {}, el('label', { htmlFor: 'pc-kept-name' }, t('study.kept.name')), input, el('p', { className: 'pc-note' }, t('study.kept.in_file')));
  const answer = await host.ask({ title: t('study.kept.keep'), body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['keep', t('study.kept.keep_button'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  if (answer !== 'keep') return;
  const now = source();
  if (!now || now.result !== src.result) { host.status(t('study.report.no_result'), true); return; }   // solved again while the box was open
  const shot = pictures(host, now, 360, true)[0];
  const made = addKept(keptOf(host), keptItem(now, input.value, shot ? smallJpeg(shot.canvas) : '', shot ? shot.caption : ''));
  if (made.error) { host.status(made.error === 'full' ? t('study.kept.full', { n: LIMITS.count }) : t('study.kept.need_name'), true); return; }
  host.keepData(() => { host.part.simKept = made.list; });
  host.renderPanel();
  host.status(t('study.kept.done', { name: made.list[made.list.length - 1].name }));
}

// ---------------------------------------------------------------- comparing

/** The kept results and, when there is a fresh one, the result on screen. */
function columnsOf(host, src) {
  const kept = keptOf(host);
  if (src && !src.stale) {
    const shot = pictures(host, src, 360, true)[0];
    kept.push({ ...keptItem(src, t('study.kept.current'), shot ? smallJpeg(shot.canvas) : '', shot ? shot.caption : ''), id: 'now' });
  }
  return kept;
}

const signed = (v) => (v > 0 ? '+' : '') + numberText(v, '');
/** compareTables() with the words of every row and cell. */
export function wordTables(columns, base) {
  return compareTables(columns, base).map((tb) => ({
    ...tb,
    rows: tb.rows.map((row) => ({
      ...row, name: numberName(row),
      cells: row.cells.map((c) => ({ ...c, text: numberText(c.v, row.unit), diff: c.diff === null ? '' : signed(c.diff) + (row.unit ? ' ' + row.unit : '') + (c.pct === null ? '' : ` (${signed(+c.pct.toFixed(1))} %)`) })),
    })),
  }));
}
const pictureList = (columns) => columns.filter((c) => c.picture).map((c) => ({ src: c.picture, caption: `${c.name}: ${c.shows}` }));

export async function compare(host, source) {
  const { el } = host;
  let src = source();
  let columns = columnsOf(host, src), base = null;
  const body = el('div', { dataset: { keptCompare: '1' }, style: 'overflow:auto;max-height:65vh' });
  const draw = () => {
    body.textContent = '';
    if (!columns.length) { body.append(el('p', { className: 'pc-note' }, t('study.kept.none'))); return; }
    const tables = wordTables(columns, base);
    for (const tb of tables) {
      const pick = el('select', { className: 'pc-input', style: 'width:auto', dataset: { keptBase: tb.kind }, 'aria-label': t('study.kept.base_choose') }, ...tb.columns.map((c, i) => el('option', { value: c.id, ...(i === tb.base ? { selected: true } : {}) }, c.name)));
      pick.addEventListener('change', () => { base = pick.value; draw(); });
      const head = el('tr', {}, el('th', {}), ...tb.columns.map((c, i) => el('th', { dataset: { keptColumn: c.id }, style: 'text-align:start;vertical-align:top;padding:0 .6rem' },
        el('div', {}, c.name + (i === tb.base ? ' · ' + t('study.kept.base') : '')),
        c.id === 'now' ? '' : el('button', { type: 'button', className: 'btn-line btn-danger btn-xs-cc', dataset: { keptRemove: c.id }, onclick: () => remove(c) }, t('study.kept.remove')))));
      const cell = (x, data) => el('td', { dataset: data, style: 'padding:.15rem .6rem;vertical-align:top' }, ...x);
      body.append(el('p', { className: 'pc-props-sub' }, kindName(tb.kind)), el('label', {}, t('study.kept.base_choose') + ' ', pick),
        el('table', { className: 'pc-table', dataset: { keptTable: tb.kind } }, el('thead', {}, head), el('tbody', {},
          el('tr', {}, el('th', { scope: 'row', style: 'text-align:start;vertical-align:top' }, t('study.kept.study')), ...tb.columns.map((c) => cell([el('small', {}, c.words)], {}))),
          ...tb.rows.map((row) => el('tr', { dataset: { keptRow: row.id + (row.n || '') } }, el('th', { scope: 'row', style: 'text-align:start;vertical-align:top' }, row.name),
            ...row.cells.map((c) => cell([el('div', {}, c.text), c.diff ? el('small', {}, c.diff) : ''], { keptDiff: c.diff })))),
          el('tr', {}, el('th', {}), ...tb.columns.map((c) => cell([c.picture ? el('img', { src: c.picture, alt: `${c.name}: ${c.shows}`, style: 'max-width:220px;height:auto;display:block', dataset: { keptPicture: c.id } }) : ''], {}))))));
    }
    body.append(el('p', { className: 'pc-note', dataset: { keptScales: '1' } }, t('study.kept.scales')),
      el('button', { type: 'button', className: 'btn-line btn-xs-cc', dataset: { keptSave: '1' }, onclick: () => {
        const win = openWindow();
        showPage(host, win, comparisonHtml({ partName: host.part.name || 'Part', date: today(), tables: wordTables(columns, base), pictures: pictureList(columns) }), `${baseName(host)} study comparison.html`);   // i18n-ignore: file name
      } }, t('study.kept.save')));
  };
  const remove = (c) => {
    const left = keptOf(host).filter((k) => k.id !== c.id);
    host.keepData(() => { if (left.length) host.part.simKept = left; else delete host.part.simKept; });
    columns = columns.filter((k) => k.id !== c.id);
    host.status(t('study.kept.removed', { name: c.name }));
    draw();
  };
  draw();
  await host.ask({ title: t('study.kept.compare_title'), body, wide: true, buttons: [['cancel', t('study.kept.close'), 'pc-btn btn-line btn-xs-cc']] });
  host.renderPanel();
}

/** The block under the results: Save report and Keep for a fresh result, Compare whenever something is kept. */
export function reportBlock(host, K, el, source, has) {
  const n = keptOf(host).length;
  if (!has && !n) return '';
  const b = el('div', { className: 'pc-block', dataset: { simReport: '1' } }, el('p', { className: 'pc-props-sub' }, t('study.report.block')));
  const stale = has ? source()?.stale : false;
  if (stale) b.append(el('div', { className: 'pc-msg', dataset: { simOlder: '1' } }, el('p', {}, t('study.report.stale'))));
  const acts = el('div', { className: 'pc-actions' });
  if (has) acts.append(K.btn(t('study.report.button'), () => saveReport(host, source), 'pc-btn btn-line btn-xs-cc', { dataset: { simSaveReport: '1' }, title: t('study.report.button_title') }),
    K.btn(t('study.kept.keep'), () => keepResult(host, source), 'pc-btn btn-line btn-xs-cc', { disabled: stale, dataset: { simKeep: '1' } }));
  if (n) acts.append(K.btn(t('study.kept.compare', { n }), () => compare(host, source), 'pc-btn btn-line btn-xs-cc', { dataset: { simCompare: '1' } }));
  b.append(acts);
  return b;
}
