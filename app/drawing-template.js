/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-template.js (0.15 MW.663): a drawing's look kept under a name, to apply to another drawing or start one from.
 * DOM-free: the record, applying it, the browser list, the file (.pctemplate.json) and a border read from an SVG file
 * or from a DWG / DXF drawing.
 *
 *   template { name, sheet, portrait, settings, title, border?, revTable? }
 * `settings` are the drawing's own keys in SETTING_KEYS, `title` the title block cells in TITLE_KEYS (the ones that are the
 * same from part to part), `border` a drawing-border.js record. Every record is checked by the part file's own reader.
 */
import { readDrawing } from './part.js';
import { readBorder, sameShape, MAX_BORDER_SEGS, MAX_BORDER_TEXTS, MAX_BORDER_WORDS, FIELDS } from './drawing-border.js';
import { cleanDxfText, cleanMtext } from './strokefont.js';
import { readSvg, MAX_BYTES } from './sketch-svg.js';
import { t } from './i18n.js';

export const SETTING_KEYS = ['projection', 'standard', 'lineGroup', 'font', 'language', 'textHeight', 'labelHeight', 'lineColors', 'colors', 'units', 'tangent', 'centers', 'autoTable', 'dimEnd', 'leaderEnd'];
export const TITLE_KEYS = ['company', 'drawnBy', 'checkedBy', 'approvedBy', 'tolerance', 'finish'];
export const STORE_KEY = 'partcraft.drawingTemplates';
export const FILE_EXT = '.pctemplate.json';
export const FILE_VERSION = 1;
export const MAX_TEMPLATES = 40, MAX_NAME = 60;
const copy = (x) => JSON.parse(JSON.stringify(x));
export const cleanName = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f]/g, '').trim().slice(0, MAX_NAME);

/** A clean template from anything (storage, a file), or null. */
export function readTemplate(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const name = cleanName(raw.name);
  if (!name) return null;
  const s = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
  const tt = raw.title && typeof raw.title === 'object' ? raw.title : {};
  const d = { section: null, detail: null, notes: [] };
  for (const k of SETTING_KEYS) if (s[k] !== undefined && s[k] !== null) d[k] = s[k];
  d.title = {};
  for (const k of TITLE_KEYS) if (typeof tt[k] === 'string') d.title[k] = tt[k];
  if (tt.logo && typeof tt.logo === 'object') d.title.logo = tt.logo;   // ORS4.42 (checked by the drawing reader below)
  if (raw.sheet !== undefined) d.sheet = raw.sheet;
  if (raw.portrait) d.portrait = true;
  if (raw.margins) d.margins = raw.margins;   // MW.1253
  if (raw.border) d.border = raw.border;
  if (raw.revTable) d.revTable = raw.revTable;
  let r;
  try { r = readDrawing(copy(d)); } catch { return null; }
  const settings = {};
  for (const k of SETTING_KEYS) if (r[k] !== undefined) settings[k] = r[k];
  return { name, sheet: r.sheet || 'a3', portrait: !!r.portrait, settings, title: r.title || {}, ...(r.margins ? { margins: r.margins } : {}), ...(r.border ? { border: r.border } : {}), ...(r.revTable ? { revTable: r.revTable } : {}) };
}

/** The template this drawing makes, under `name`. */
export const fromDrawing = (d, name) => readTemplate({ name, sheet: d.sheet || 'a3', portrait: !!d.portrait, settings: d, title: d.title || {}, border: d.border, revTable: d.revTable, margins: d.margins });

/** Put a template's look on drawing `d` (changed in place). Settings and border are replaced; title cells it has are filled. */
export function applyTemplate(d, tpl) {
  for (const k of SETTING_KEYS) { if (k === 'autoTable' && tpl.settings[k] === undefined) continue; delete d[k]; if (tpl.settings[k] !== undefined) d[k] = copy(tpl.settings[k]); }   // MW.1136: a template without the table setting leaves the drawing's own
  if (tpl.sheet === 'a3') delete d.sheet; else d.sheet = tpl.sheet;
  if (tpl.portrait) d.portrait = true; else delete d.portrait;
  if (tpl.margins) d.margins = copy(tpl.margins); else delete d.margins;   // MW.1253
  if (Object.keys(tpl.title).length) d.title = { ...(d.title || {}), ...tpl.title };
  if (tpl.border) d.border = copy(tpl.border); else delete d.border;
  if (tpl.revTable) d.revTable = copy(tpl.revTable);   // MW.1016: a template without a layout leaves the drawing's own
}

/** `d` started again from a template (in place): views, dimensions, notes and added sheets go; title block and revisions stay. */
export function newFromTemplate(d, tpl) {
  const keep = { title: d.title, revisions: d.revisions, revTable: d.revTable, status: d.status };
  for (const k of Object.keys(d)) delete d[k];
  Object.assign(d, { section: null, detail: null, notes: [], rings: true });
  for (const [k, v] of Object.entries(keep)) if (v !== undefined) d[k] = v;
  applyTemplate(d, tpl);
}

/** Does the drawing hold anything that starting again would remove? */
export const hasWork = (d) => !!(d && (d.section || d.detail || d.scale || ['notes', 'views', 'dims', 'marks', 'items', 'ordinates', 'sheets', 'breaks', 'breakouts'].some((k) => d[k]?.length) || (d.layout && Object.keys(d.layout).length)));

// ---------------------------------------------------------------- the browser list and the file
export function readList(raw) {
  const out = [];
  if (!Array.isArray(raw)) return out;
  for (const r of raw.slice(0, MAX_TEMPLATES)) {
    const tpl = readTemplate(r);
    if (tpl && !out.some((q) => q.name === tpl.name)) out.push(tpl);
  }
  return out;
}
const store = () => { try { return globalThis.localStorage || null; } catch { return null; } };
export function loadUser(storage = store()) { try { return readList(JSON.parse(storage?.getItem(STORE_KEY) || '[]')); } catch { return []; } }
export function saveUser(list, storage = store()) {
  try { if (!storage) return false; storage.setItem(STORE_KEY, JSON.stringify(list)); return true; } catch { return false; }   // full or private window: this visit keeps it
}
export const toFileText = (list) => JSON.stringify({ app: 'PartCraft', kind: 'drawing-templates', version: FILE_VERSION, templates: copy(list) }, null, 1);
export function readFileText(text) {
  let j; try { j = JSON.parse(text); } catch { throw new Error(t('draw.template.err.file')); }
  if (!j || j.kind !== 'drawing-templates' || j.app !== 'PartCraft' || !Array.isArray(j.templates)) throw new Error(t('draw.template.err.file'));
  if (!(j.version >= 1 && j.version <= FILE_VERSION)) throw new Error(t('draw.template.err.version'));
  const list = readList(j.templates);
  if (!list.length) throw new Error(t('draw.template.err.file'));
  return list;
}

// ---------------------------------------------------------------- a border from an SVG file
const r6 = (v) => Math.round(v * 1e6) / 1e6;
const HEAVY = 0.4;   // a stroke at least this wide (mm on the sheet) takes the border pen

/** The points of one curve of readSvg (line, Bezier, ellipse piece). */
function points(q) {
  if (q.k === 'line') return [q.a, q.b];
  if (q.k === 'bez') {
    const at = (s) => { let P = q.P; while (P.length > 1) P = P.slice(1).map((p, i) => [P[i][0] + (p[0] - P[i][0]) * s, P[i][1] + (p[1] - P[i][1]) * s]); return P[0]; };
    return Array.from({ length: 25 }, (_, i) => at(i / 24));
  }
  const n = Math.max(2, Math.ceil((q.t1 - q.t0) / (Math.PI / 36) - 1e-9));
  return Array.from({ length: n + 1 }, (_, i) => { const a = q.t0 + (q.t1 - q.t0) * i / n; return [q.c[0] + q.u[0] * Math.cos(a) + q.v[0] * Math.sin(a), q.c[1] + q.u[1] * Math.cos(a) + q.v[1] * Math.sin(a)]; });
}

/**
 * The border an SVG file makes on a W × H sheet (mm) → { border, left: { pictures, words, fonts } }. The file's page (its
 * viewBox) is stretched to the sheet; Error when it has no page size or its shape differs by more than 2 %.
 */
export function borderFromSvg(text, W, H, name = '') {
  if (String(text).length > MAX_BYTES) throw new Error(t('draw.border.err.big'));
  const svg = readSvg(text), page = svg.page;
  if (!page) throw new Error(t('draw.border.err.no_page'));
  if (!sameShape(page.w, page.h, W, H)) throw new Error(t('draw.border.err.shape', { w: +page.w.toFixed(1), h: +page.h.toFixed(1), W: +W.toFixed(1), H: +H.toFixed(1) }));
  const kx = W / page.w, ky = H / page.h, k = Math.min(kx, ky);
  const X = (x) => r6((x + svg.origin[0]) * kx), Y = (y) => r6((y + svg.origin[1] + page.h) * ky);
  const wide = new Set();
  for (const s of svg.strokes) if (s.w * k >= HEAVY) for (let i = s.from; i < s.to; i++) wide.add(i);
  const lines = [];
  svg.curves.forEach((q, i) => {
    const p = points(q);
    for (let j = 1; j < p.length; j++) {
      if (lines.length >= MAX_BORDER_SEGS) throw new Error(t('draw.border.err.lines', { max: MAX_BORDER_SEGS }));
      lines.push([X(p[j - 1][0]), Y(p[j - 1][1]), X(p[j][0]), Y(p[j][1]), wide.has(i) ? 1 : 0]);
    }
  });
  const anchors = { center: 'middle', right: 'end' };
  const texts = svg.texts.slice(0, MAX_BORDER_TEXTS).map((q) => ({ x: X(q.x), y: Y(q.y), size: r6(q.em * k), text: q.text, anchor: anchors[q.align] || 'start', ...(q.bold ? { bold: true } : {}), ...(Math.abs(q.angle) > 1e-9 ? { rot: r6(q.angle) } : {}) }));
  const border = readBorder({ name, w: W, h: H, lines, texts });
  if (!border) throw new Error(t('draw.border.err.empty'));
  const words = Object.values(svg.textSkipped).reduce((a, n) => a + n, 0) + Math.max(0, svg.texts.length - texts.length);
  return { border, left: { pictures: svg.skipped.image || 0, words, fonts: svg.fontsNamed } };
}

// ---------------------------------------------------------------- a border from a DWG or DXF drawing (0.15 MW.749)
export const MAX_CAD_ENTITIES = 100000;
const CAD_UNIT_MM = { 1: 25.4, 2: 304.8, 3: 1609344, 4: 1, 5: 10, 6: 1000, 7: 1e6, 8: 25.4e-6, 9: 0.0254, 10: 914.4, 11: 1e-7, 12: 1e-6, 13: 0.001, 14: 100, 15: 1e4, 16: 1e5 };   // $INSUNITS
const CAP = 0.718;            // cap height of the sheet font as a part of its size: a drawing's text height is the cap height
const CAD_MARGIN = 10;        // mm left round a border that has to be scaled
const TAU = 2 * Math.PI;
const FIELD_RE = new RegExp('(?<!\\\\)\\{(' + FIELDS.join('|') + '|(?:prop|param):[^{}\\\\;]*)\\}', 'g');   // MW.1021: property and parameter codes too
const mulM = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const apM = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const isFrame = (e) => !e.invisible && e.type !== 'VIEWPORT';

/** The space the border is read from: the layout that holds drawing things (a title block usually lives there), else model. */
function cadSpace(model) {
  const paper = model.blocks.filter((b) => /^\*paper_space/i.test(b.name))
    .map((b) => ({ b, n: b.entities.filter(isFrame).length, solid: b.entities.some((e) => isFrame(e) && e.type === 'INSERT') }))
    .filter((q) => q.solid || q.n >= 4).sort((a, b) => b.n - a.n)[0];
  if (paper) return { block: paper.b, layout: (model.layouts || []).find((l) => l.block === paper.b.record) || { name: paper.b.name } };
  return { block: model.blocks.find((b) => /^\*model_space$/i.test(b.name)), layout: null };
}

/** Flatten an arc or ellipse piece c + u cos a + v sin a (block coordinates), then through m. */
function arcPoints(q, n) {
  return Array.from({ length: n + 1 }, (_, i) => { const a = q.a0 + q.sweep * i / n; return apM(q.m, q.c[0] + q.r * Math.cos(a), q.c[1] + q.r * Math.sin(a)); });
}

/**
 * The border a drawing (dwg/read.js readDwg, or dxfread's readDxfModel) makes on a W × H sheet (mm)
 * → { border, scale, centred, unitless, layout, left: { hatch, picture, dimension, fill, viewport, hidden, tilted, words,
 * other: { TYPE: n }, fonts: [] } }. Real size when the drawing fits the sheet, else scaled to it with a 10 mm margin.
 * Error over the limits or when nothing can be used.
 */
export function borderFromModel(model, W, H, name = '') {
  if (!model || !Array.isArray(model.blocks)) throw new Error(t('draw.border.err.cad_empty'));
  const space = cadSpace(model);
  const left = { hatch: 0, picture: 0, dimension: 0, fill: 0, viewport: 0, hidden: 0, tilted: 0, words: 0, other: {}, fonts: [] };
  const units = CAD_UNIT_MM[Number(model.header?.INSUNITS) || 0];
  const paper = space.layout?.paper;
  const unit = units ?? (paper && paper.w > 0 ? (paper.units === 1 ? 1 : paper.units === 0 ? 25.4 : 1) : null);
  const k = unit ?? 1;
  const blocks = new Map(model.blocks.map((b) => [String(b.name).toUpperCase(), b]));
  const layers = new Map((model.tables?.layers || []).map((l) => [l.name, l]));
  const styles = new Map((model.tables?.styles || []).map((s) => [s.name, s]));
  const fonts = new Set(), lines = [], arcs = [], texts = [];
  let budget = MAX_CAD_ENTITIES, segs = 0;
  const tooMany = () => new Error(t('draw.border.err.cad_lines', { max: MAX_BORDER_SEGS }));
  const addText = (q) => {
    if (texts.length >= MAX_BORDER_TEXTS) throw new Error(t('draw.border.err.cad_texts', { max: MAX_BORDER_TEXTS }));
    texts.push(q);
  };
  const line = (m, a, b, heavy, width) => {
    const p = apM(m, a[0], a[1]), q = apM(m, b[0], b[1]);
    if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-9) return;
    if (++segs > MAX_BORDER_SEGS) throw tooMany();
    lines.push({ a: p, b: q, heavy, width });
  };
  const arc = (m, c, r, a0, sweep, heavy, width) => {
    if (!(r > 0) || !(sweep > 0)) return;
    if (arcs.length >= MAX_BORDER_SEGS) throw tooMany();
    arcs.push({ m, c, r, a0, sweep, heavy, width });
  };
  const weight = (e, ctx) => {
    let w = e.lineweight ?? -1;
    if (w === -2) return ctx.weight;
    if (w === -1) w = layers.get(e.layer === '0' && ctx.layer ? ctx.layer : e.layer)?.lineweight ?? -3;
    return w;
  };

  /** A TEXT, ATTRIB or ATTDEF. `value` is what it shows. */
  const word = (e, m, value) => {
    const h = e.height, rot = e.rotation || 0;
    const clean = cleanDxfText(value);
    if (!clean.trim()) return;
    if (!(h > 0)) { left.words++; return; }
    const hA = e.hAlign || 0, vA = e.vAlign || 0;
    const at = (hA || vA) && hA !== 3 && hA !== 5 && e.align ? e.align : e.insert;   // aligned / fit text starts at its insert
    const down = hA === 4 || vA === 2 ? 0.5 : vA === 3 ? 1 : vA === 1 ? -0.25 : 0;
    const dx = Math.cos(rot), dy = Math.sin(rot);
    const p = apM(m, at.x + dy * h * down, at.y - dx * h * down);
    const d = [m[0] * dx + m[2] * dy, m[1] * dx + m[3] * dy], upv = [-m[0] * dy + m[2] * dx, -m[1] * dy + m[3] * dx];
    addText({ x: p[0], y: p[1], h: h * Math.abs(d[0] * upv[1] - d[1] * upv[0]) / (Math.hypot(d[0], d[1]) || 1), rot: Math.atan2(d[1], d[0]), text: clean, anchor: hA === 1 || hA === 4 ? 'middle' : hA === 2 ? 'end' : 'start' });
    const font = styles.get(e.style)?.font; if (font) fonts.add(font);
  };
  const mtext = (e, m) => {
    const h = e.height;
    // braces group formatting in multiline text, so a bare {title} would be lost: a field name keeps its braces
    const raw = cleanMtext(String(e.value ?? '').replace(FIELD_RE, '\\{$1\\}'));
    if (!raw.trim()) return;
    if (!(h > 0)) { left.words++; return; }
    const x = e.xAxis || { x: 1, y: 0 }, len = Math.hypot(x.x, x.y) || 1, dx = x.x / len, dy = x.y / len;
    const rows = [], per = e.width > 0 ? Math.max(1, Math.floor(e.width / (h / CAP * 0.5))) : Infinity;
    for (const para of raw.split('\n')) {
      if (para.length <= per * 1.15) { rows.push(para); continue; }
      let row = '';
      for (const w of para.split(' ')) { if (row && (row + ' ' + w).length > per) { rows.push(row); row = w; } else row = row ? row + ' ' + w : w; }
      rows.push(row);
    }
    const step = h * 5 / 3 * (e.lineSpacing || 1), total = h + step * (rows.length - 1), attach = e.attach || 1;
    const col = (attach - 1) % 3, band = Math.floor((attach - 1) / 3);   // 0 top, 1 middle, 2 bottom
    const first = band === 0 ? -h : band === 1 ? total / 2 - h : total - h;
    const d = [m[0] * dx + m[2] * dy, m[1] * dx + m[3] * dy], upv = [-m[0] * dy + m[2] * dx, -m[1] * dy + m[3] * dx];
    const size = h * Math.abs(d[0] * upv[1] - d[1] * upv[0]) / (Math.hypot(d[0], d[1]) || 1);
    rows.forEach((text, i) => {
      if (!text.trim()) return;
      const up = first - step * i, p = apM(m, e.insert.x - dy * up, e.insert.y + dx * up);
      addText({ x: p[0], y: p[1], h: size, rot: Math.atan2(d[1], d[0]), text, anchor: col === 1 ? 'middle' : col === 2 ? 'end' : 'start' });
    });
    const font = styles.get(e.style)?.font; if (font) fonts.add(font);
  };
  /** An attribute's words: a tag that names a title block field is filled from the drawing, else its own value. */
  const attribute = (e, m) => {
    const tag = String(e.tag || '').trim().toLowerCase().replace(/[ -]+/g, '_');
    const value = FIELDS.includes(tag) ? '{' + tag + '}' : e.value || e.mtext?.value || '';
    word(e, m, value);
  };

  const walk = (entities, T, ctx) => {
    for (const e of entities) {
      if (--budget < 0) throw new Error(t('draw.border.err.cad_entities', { max: MAX_CAD_ENTITIES }));
      if (e.invisible) continue;
      const layer = e.layer === '0' && ctx.layer ? ctx.layer : e.layer;
      const L = layers.get(layer), isInsert = e.type === 'INSERT' || e.type === 'MINSERT';
      if (L && (L.frozen || (!isInsert && (L.off || L.plot === false)))) { if (e.type !== 'VIEWPORT') left.hidden++; continue; }
      const ex = e.extrusion;
      const flat = !ex || (Math.abs(ex.x) < 1e-9 && Math.abs(ex.y) < 1e-9);
      // LINE, MTEXT and SPLINE are in world coordinates; the rest in the entity's own plane, mirrored in x when it looks down
      const M = ex && flat && ex.z < 0 && !['LINE', 'MTEXT', 'SPLINE', 'ELLIPSE'].includes(e.type) ? mulM(T, [-1, 0, 0, 1, 0, 0]) : T;
      if (!flat && e.type !== 'LINE') { left.tilted++; continue; }
      const lw = weight(e, ctx), heavy = lw >= HEAVY * 100;
      if (isInsert) {
        const b = blocks.get(String(e.block).toUpperCase());
        if (!b || ctx.depth >= 8 || b.flags & 4) { left.other.INSERT = (left.other.INSERT || 0) + 1; continue; }   // missing, too deep, or an outside file
        const sx = e.scale?.x ?? 1, sy = e.scale?.y ?? 1, c = Math.cos(e.rotation || 0), s = Math.sin(e.rotation || 0), base = b.base || { x: 0, y: 0 };
        const cols = e.type === 'MINSERT' ? Math.max(1, e.cols) : 1, rows = e.type === 'MINSERT' ? Math.max(1, e.rows) : 1;
        for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
          if (--budget < 0) throw new Error(t('draw.border.err.cad_entities', { max: MAX_CAD_ENTITIES }));
          const ox = q * (e.colSpacing || 0), oy = r * (e.rowSpacing || 0);
          const own = [c * sx, s * sx, -s * sy, c * sy, 0, 0];
          own[4] = e.insert.x + c * ox - s * oy - (own[0] * base.x + own[2] * base.y);
          own[5] = e.insert.y + s * ox + c * oy - (own[1] * base.x + own[3] * base.y);
          walk(b.entities.filter((q2) => q2.type !== 'ATTDEF' || (q2.flags & 2)), mulM(M, own), { depth: ctx.depth + 1, layer, weight: lw });
        }
        for (const a of e.attribs || []) if (!a.invisible && !(a.flags & 1)) attribute(a, T);   // an insert's attributes are where the insert is, not in the block
        continue;
      }
      switch (e.type) {
        case 'LINE': line(T, [e.start.x, e.start.y], [e.end.x, e.end.y], heavy, 0); break;
        case 'CIRCLE': arc(M, [e.center.x, e.center.y], e.radius, 0, TAU, heavy, 0); break;
        case 'ARC': { let sweep = (e.endAngle - e.startAngle) % TAU; if (sweep <= 0) sweep += TAU; arc(M, [e.center.x, e.center.y], e.radius, e.startAngle, sweep, heavy, 0); break; }
        case 'LWPOLYLINE': case 'POLYLINE_2D': case 'POLYLINE_3D': {
          const vs = e.vertices || [], n = e.closed ? vs.length : vs.length - 1;
          for (let i = 0; i < n; i++) {
            const a = vs[i], b = vs[(i + 1) % vs.length], width = Math.max(e.constantWidth || 0, a.startWidth || 0, a.endWidth || 0);
            const bulge = e.type === 'POLYLINE_3D' ? 0 : a.bulge || 0, d = Math.hypot(b.x - a.x, b.y - a.y);
            if (Math.abs(bulge) < 1e-9 || d < 1e-12) { line(M, [a.x, a.y], [b.x, b.y], heavy, width); continue; }
            const off = (1 - bulge * bulge) / (4 * bulge), c = [(a.x + b.x) / 2 - (b.y - a.y) * off, (a.y + b.y) / 2 + (b.x - a.x) * off];
            const from = bulge > 0 ? a : b;
            arc(M, c, d * (1 + bulge * bulge) / (4 * Math.abs(bulge)), Math.atan2(from.y - c[1], from.x - c[0]), 4 * Math.atan(Math.abs(bulge)), heavy, width);
          }
          break;
        }
        case 'TEXT': word(e, M, e.value); break;
        case 'ATTRIB': attribute(e, M); break;
        case 'ATTDEF': if (ctx.depth) word(e, M, e.value); else attribute(e, M); break;   // in a block only the constant ones get here
        case 'MTEXT': mtext(e, T); break;
        case 'HATCH': left.hatch++; break;
        case 'IMAGE': case 'OLE2FRAME': case 'PDFUNDERLAY': left.picture++; break;
        case 'SOLID': case 'TRACE': case 'WIPEOUT': left.fill++; break;
        case 'VIEWPORT': if (e.id !== 1) left.viewport++; break;
        case 'POINT': break;
        default:
          if (String(e.type).startsWith('DIMENSION') || e.type === 'ARC_DIMENSION') left.dimension++;
          else { const ty = e.type === 'UNKNOWN' ? e.dxfName || 'UNKNOWN' : e.type; left.other[ty] = (left.other[ty] || 0) + 1; }
      }
    }
  };
  if (space.block) walk(space.block.entities, [1, 0, 0, 1, 0, 0], { depth: 0, layer: null, weight: -3 });

  // ---- the size: extents in millimeters, then real size when it fits the sheet, else fitted
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const grow = (p) => { if (Number.isFinite(p[0]) && Number.isFinite(p[1])) { x0 = Math.min(x0, p[0] * k); y0 = Math.min(y0, p[1] * k); x1 = Math.max(x1, p[0] * k); y1 = Math.max(y1, p[1] * k); } };
  for (const g of lines) { grow(g.a); grow(g.b); }
  for (const q of arcs) for (const p of arcPoints(q, Math.max(2, Math.ceil(q.sweep / (Math.PI / 36))))) grow(p);
  for (const q of texts) { grow([q.x, q.y]); grow([q.x, q.y + q.h]); }
  if (!(x1 >= x0)) throw new Error(t('draw.border.err.cad_empty'));
  const ew = x1 - x0, eh = y1 - y0;
  const asIs = ew <= W + 0.5 && eh <= H + 0.5 && (unit !== null || ew >= W / 2 || eh >= H / 2);
  const fit = Math.min(ew > 0 ? (W - 2 * CAD_MARGIN) / ew : Infinity, eh > 0 ? (H - 2 * CAD_MARGIN) / eh : Infinity);
  const scale = asIs || !Number.isFinite(fit) ? 1 : fit;
  // where it was drawn, when that is a place on this sheet with a margin from the corner (or the whole sheet); else centred
  const keepPlace = scale === 1 && x0 >= -0.5 && y0 >= -0.5 && x1 <= W + 0.5 && y1 <= H + 0.5 && ((x0 > 0.5 && y0 > 0.5) || (ew > W - 1 && eh > H - 1));
  const ox = keepPlace ? 0 : (W - ew * scale) / 2 - x0 * scale, oy = keepPlace ? 0 : (H - eh * scale) / 2 - y0 * scale;
  const s = k * scale, X = (x) => r6(x * s + ox), Y = (y) => r6(y * s + oy);

  const out = [];
  const put = (a, b, g) => {
    const wide = g.width > 0 && g.width * s >= HEAVY;
    if (out.length >= MAX_BORDER_SEGS) throw tooMany();
    out.push([X(a[0]), Y(a[1]), X(b[0]), Y(b[1]), g.heavy || wide ? 1 : 0]);
  };
  for (const g of lines) put(g.a, g.b, g);
  for (const q of arcs) {
    const R = q.r * Math.max(Math.hypot(q.m[0], q.m[1]), Math.hypot(q.m[2], q.m[3])) * s;   // radius on the sheet, mm
    const step = Math.min(Math.PI / 8, 2 * Math.acos(Math.max(0, 1 - 0.02 / R)));           // within 0.02 mm of the arc
    const p = arcPoints(q, Math.max(1, Math.min(720, Math.ceil(q.sweep / step - 1e-9))));
    for (let i = 1; i < p.length; i++) put(p[i - 1], p[i], q);
  }
  const words = [];
  for (const q of texts) {
    const size = r6(q.h * s / CAP), x = X(q.x), y = Y(q.y), rot = r6(q.rot * 180 / Math.PI);
    if (!(size >= 0.1 && size <= 500)) { left.words++; continue; }
    words.push({ x, y, size, text: q.text.slice(0, MAX_BORDER_WORDS), anchor: q.anchor, ...(Math.abs(rot) > 1e-6 ? { rot } : {}) });
  }
  const border = readBorder({ name, w: W, h: H, lines: out, texts: words });
  if (!border) throw new Error(t('draw.border.err.cad_empty'));
  left.fonts = [...fonts].sort();
  return { border, scale, centred: !keepPlace, unitless: unit === null, layout: space.layout?.name || '', left };
}
