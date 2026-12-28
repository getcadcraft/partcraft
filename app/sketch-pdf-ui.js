/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-pdf-ui.js: the PDF and EPS door of the sketch's drawing insert. sketch-draw-shapes.js loads it when a file that is
 * not SVG or STEP is chosen. A PDF of several pages asks for the page first; then the outline follows the pointer as for an
 * SVG, with a width box and a scale box (1:n) that follow each other. Escape leaves; a click places (placeSvg).
 */
import * as SVG from './sketch-svg.js';
import * as PDF from './sketch-pdf.js';
import { configurePdf, openPdf } from './pdfhost.js';
import { extractPage, displaySize } from './pdf-vector.js';
import { t } from './i18n.js';
import { fmt } from './vec.js';

const PT_MM = 25.4 / 72;
const num = (v) => fmt(v, 4);

const leftText = (left) => {
  const list = Object.entries(left || {}).filter(([, n]) => n > 0).map(([k, n]) => t('sketch.pdf.left.' + k, { n }));
  return list.length ? t('sketch.pdf.left_out', { list: list.join(', ') }) : '';
};

// ---------------------------------------------------------------- the panel

function panel(ed) {
  ed.pdfBar?.remove();
  const bar = ed.canvas.ownerDocument.createElement('div');
  bar.className = 'pc-pdfbar';
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', t('sketch.pdf.panel'));
  bar.dataset.pdfBar = '';
  bar.addEventListener('keydown', (e) => {
    e.stopPropagation();   // the sketch's keys are not for these boxes
    if (e.key === 'Escape') { e.preventDefault(); ed.setTool('select'); ed.host.status(t('ui.sketch.svg.cancelled')); ed.host.refocus?.(); }
  });
  ed.canvas.after(bar);
  ed.pdfBar = bar;
  ed.pdfSync = () => sync(ed);
  return bar;
}

/** Called on every draw: the panel goes when the placing it belongs to is over. */
function sync(ed) {
  const bar = ed.pdfBar;
  if (!bar) return;
  const s = ed.step;
  if (ed.tool !== 'svgfile' || !(s?.svg?.pdf?.bar === bar || s?.pdfWait === bar)) { bar.remove(); ed.pdfBar = null; return; }
  s.svg?.pdf?.show();
}

function field(bar, labelText, name, value, size = 6) {
  const label = bar.ownerDocument.createElement('label');
  label.append(labelText + ' ');
  const inp = bar.ownerDocument.createElement('input');
  inp.type = 'text'; inp.size = size; inp.value = value; inp.dataset[name] = ''; inp.autocomplete = 'off';
  label.append(inp);
  bar.append(label);
  return inp;
}

/** The curves are read: the outline follows the pointer; width and scale stand in the panel. */
function place(ed, data, info) {
  const bar = panel(ed);
  const width = field(bar, t('sketch.pdf.width'), 'pdfWidth', num(data.size.w), 8);
  const scale = field(bar, t('sketch.pdf.scale'), 'pdfScale', PDF.scaleText(1));
  const o = { data, width: data.size.w, angle: 0, flipH: false, flipV: false, outline: SVG.outlineOf(data) };
  let shown = o.width;
  const show = () => {
    if (o.width === shown) return;   // what is being typed stays as typed
    shown = o.width; width.value = num(o.width); scale.value = PDF.scaleText(o.width / data.size.w);
  };
  const set = (w, other) => { o.width = shown = w; other.value = other === width ? num(w) : PDF.scaleText(w / data.size.w); ed.draw(); };
  const read = (s) => { const v = Number(String(s).trim().replace(',', '.')); return v > 0 && Number.isFinite(v) ? v : null; };
  width.addEventListener('input', () => { const w = read(width.value); if (w) set(w, scale); });
  scale.addEventListener('input', () => { const n = PDF.readScale(scale.value); if (n) set(data.size.w * n, width); });
  const enter = (inp, ok, why) => inp.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (!ok(inp.value)) { ed.host.status(t(why)); return; }
    ed.host.status(t('sketch.pdf.sized', { w: num(o.width), h: num(o.width * data.size.h / data.size.w), scale: PDF.scaleText(o.width / data.size.w) }));
    ed.host.refocus?.();
  });
  enter(width, (s) => !!read(s), 'model.sketch_svg.width');
  enter(scale, (s) => !!PDF.readScale(s), 'sketch.pdf.bad_scale');
  o.pdf = {
    bar, show,
    focus(typed) { width.focus(); if (typed !== null && typed !== undefined) { width.value = typed; width.setSelectionRange(typed.length, typed.length); } else width.select(); },
    op: t(info.kind === 'pdf' ? 'sketch.pdf.op.pdf' : 'sketch.pdf.op.eps'),
    done(r) {
      const what = Object.entries(r.made).filter(([, n]) => n > 0).map(([k, n]) => t('sketch.pdf.made.' + k, { n })).join(', ');
      return [t(r.loops === null ? 'sketch.pdf.done_open' : 'sketch.pdf.done', { kind: info.kind.toUpperCase(), what, w: num(r.size.w), h: num(r.size.h), loops: r.loops || 0 }), leftText(data.left)].filter(Boolean).join(' ');
    },
  };
  ed.step = { pts: [], svg: o };
  const vars = { name: info.name, n: data.count, w: num(data.size.w), h: num(data.size.h), page: info.page, pages: info.pages };
  ed.host.status([t(info.pages > 1 ? 'sketch.pdf.read_page' : 'sketch.pdf.read', vars), leftText(data.left), t('sketch.pdf.place')].filter(Boolean).join(' '));
  ed.draw();
  ed.host.refocus?.();
}

// ---------------------------------------------------------------- PDF

async function readPage(pdfjs, page) {
  const list = await page.getOperatorList();
  let clips = 0;
  for (const f of list.fnArray) if (f === pdfjs.OPS.clip || f === pdfjs.OPS.eoClip) clips++;
  return PDF.pageData(await extractPage(pdfjs, page), { clips });
}

const nothingSay = (name, e) => [t('sketch.pdf.nothing_in', { name }), leftText(e.left)].filter(Boolean).join(' ');

async function openPdfFile(ed, f, bytes, current, leave) {
  configurePdf({ root: document.querySelector('[data-partcraft]') });
  const [pdfjs, doc] = await Promise.all([import('pdfjs-dist'), openPdf({ bytes })]);
  if (!current()) return;
  const bring = async (n) => readPage(pdfjs, await doc.getPage(n));
  const pages = doc.numPages;
  if (pages === 1) {
    let data;
    try { data = await bring(1); } catch (e) { if (current()) leave(e.code === 'nothing' ? nothingSay(f.name, e) : e.message); return; }
    if (current()) place(ed, data, { kind: 'pdf', name: f.name, page: 1, pages });
    return;
  }
  const bar = panel(ed);
  const page = field(bar, t('sketch.pdf.page'), 'pdfPage', '1', 4);
  const info = bar.ownerDocument.createElement('span');
  info.dataset.pdfPageInfo = '';
  const go = bar.ownerDocument.createElement('button');
  go.type = 'button'; go.className = 'btn-line btn-sm-cc'; go.textContent = t('sketch.pdf.bring'); go.dataset.pdfBring = '';
  bar.append(info, go);
  ed.step = { pts: [], pdfWait: bar };
  const valid = () => { const n = Number(page.value.trim()); return Number.isInteger(n) && n >= 1 && n <= pages ? n : null; };
  const describe = async () => {
    const n = valid();
    if (!n) { info.textContent = t('sketch.pdf.of', { pages }); return; }
    const pg = await doc.getPage(n);
    if (valid() !== n) return;
    const [w, h] = displaySize(pg.view, pg.rotate || 0);
    info.textContent = t('sketch.pdf.of_size', { pages, w: fmt(w * PT_MM, 1), h: fmt(h * PT_MM, 1) });
  };
  let busy = false;
  const run = async () => {
    const n = valid();
    if (!n) { ed.host.status(t('sketch.pdf.bad_page', { page: page.value.trim(), pages })); return; }
    if (busy) return;
    busy = true;
    try {
      const data = await bring(n);
      if (current() && ed.step?.pdfWait === bar) place(ed, data, { kind: 'pdf', name: f.name, page: n, pages });
    } catch (e) {
      if (current()) ed.host.status(e.code === 'nothing' ? nothingSay(f.name, e) : e.message);   // another page may do
    } finally { busy = false; }
  };
  page.addEventListener('input', describe);
  page.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); run(); } });
  go.addEventListener('click', run);
  await describe();
  ed.host.status(t('sketch.pdf.pick_page', { name: f.name, pages }));
  ed.draw();
  page.focus(); page.select();
}

// ---------------------------------------------------------------- the chosen file

/** Read a chosen file that is a PDF or an EPS. → 'svg' when it turns out to be an SVG (the caller reads it), else null. */
export async function open(ed, f, current, leave) {
  if (f.size > PDF.MAX_FILE_BYTES) { leave(t('sketch.pdf.too_big', { mb: PDF.MAX_FILE_BYTES / 1048576 })); return null; }
  try {
    const bytes = new Uint8Array(await f.arrayBuffer());
    const kind = PDF.sniff(bytes, f.name);
    if (!current()) return null;
    if (kind === 'svg') return 'svg';
    if (kind === 'eps') {
      let data;
      try { data = PDF.epsData(bytes); } catch (e) { leave(e.code === 'nothing' ? nothingSay(f.name, e) : e.message); return null; }
      place(ed, data, { kind: 'eps', name: f.name, page: 1, pages: 1 });
    } else if (kind === 'pdf') await openPdfFile(ed, f, bytes, current, leave);
    else leave(t('sketch.pdf.not_one', { name: f.name }));
  } catch (e) {
    if (current()) leave(e?.name === 'PasswordException' ? t('sketch.pdf.password') : e?.code ? e.message : t('sketch.pdf.bad_pdf'));
  }
  return null;
}
