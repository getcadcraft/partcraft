/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-items-draw.js (0.12 ORS4.13, ORS4.14): the sheet geometry of the added things (drawing-items.js), of the assembly's
 * parts list and balloons, and of revision tags. DOM-free. CadCraft's own code does the text codes (draftkit/mtext.js), the
 * tables (draftkit/tables.js) and the hatch patterns and areas (draftkit/hatch.js).
 *
 *   composeItems(drawing, { maps, sheetId, home(sheetRef) → sheet id, viewHome(viewId) → sheet id, model, paper:[W,H], asm, fill(text, isNote) })
 *     → { strokes:[{width,dash,segs}], fills, texts, images:[{id,x,y,w,h,data}], items:[{id,kind,view,box,lost,anchor?}] }
 *   asm (assembly drawings): { rows: partsRows(…), numberOf(inst) → item number | null, pointOn(item, map) → [x,y] | null,
 *       tableFloor: the y the parts list stands on by default }
 *   hatchAreaAt(segs, [x, y]) → loops | null     the closed area round a point made by straight lines, with its islands
 *   tableGeometry(record, x, y) → { segs, texts, w, h }   a table with its top left corner at (x, y)
 *   pictureSize(px, py, maxW) → [w, h]
 */
import { parse } from './draftkit/mtext.js';
import { layout, tableFromRows } from './draftkit/tables.js';
import { hatchLines, boundaryAt, patternNames } from './draftkit/hatch.js';
import { charAdvance } from './font.js';
import { noteAt } from './drawing-dims.js';
import { putEnd, resolveLeader, sheetEnds } from './drawing-ends.js';   // MW.1725
import { bodyHideTest } from './drawing-body-hide.js';   // MW.1580
import { t } from './i18n.js';
import { withFastenerHeading, listCols } from './asm-parts-list.js';
import { configRecord, assemblyRecord } from './drawing-config-table.js';   // 0.14 MW.245
import { bodyListRecord } from './drawing-body-list.js';

export { patternNames };
export const textWidth = (s, h, bold = false) => [...String(s)].reduce((a, ch) => a + charAdvance(ch), 0) * h / 1000 * (bold ? 1.08 : 1);
const measure = (s, h) => textWidth(s, h);
const LINE = 1.5;   // line spacing in text heights
export const PEN_STYLES = { visible: { width: 0.5, dash: null }, thin: { width: 0.18, dash: null }, hidden: { width: 0.25, dash: [2, 1] }, chain: { width: 0.18, dash: [8, 1.5, 1.5, 1.5] } };

// ---------------------------------------------------------------- text with CadCraft's format codes
/**
 * An MTEXT string → lines of runs [{ s, h, u, o, k, bold, italic, stack }] with each line's width and height, wrapped at `w` mm when given.
 * Underline, overline, strike, stacked fractions and height changes are drawn; fonts, colors and width factors are
 * read past (the sheet has one font; an item has one color, MW.178).
 */
export function textLines(raw, h, { w = null, bold = false, italic = false } = {}) {
  const lines = [{ runs: [], w: 0, h }];
  const last = () => lines[lines.length - 1];
  const put = (run, rw) => { const L = last(); L.runs.push({ ...run, x: L.w, w: rw }); L.w += rw; L.h = Math.max(L.h, run.h); };
  // the three symbols a drafter types with %% (degrees, diameter, plus or minus)
  const typed = String(raw).replace(/%%([dcp])/gi, (m, c) => ({ d: '°', c: 'Ø', p: '±' })[c.toLowerCase()]);
  for (const g of parse(typed).segs) {
    if (g.para) { lines.push({ runs: [], w: 0, h }); continue; }
    const rh = h * (g.st.h ? (g.st.h.rel ?? g.st.h.abs / h) : 1);
    const style = { h: rh, u: !!g.st.u, o: !!g.st.o, k: !!g.st.k, bold: bold || !!g.st.b, ...(italic || g.st.i ? { italic: true } : {}) };
    if (g.stack) {
      const { num = '', den = '' } = g.stack, small = rh * 0.7;
      const rw = Math.max(textWidth(num, small), textWidth(den, small)) + 0.8;
      if (w && last().w + rw > w && last().runs.length) lines.push({ runs: [], w: 0, h });
      put({ ...style, s: '', stack: { num: String(num), den: String(den), bar: g.stack.sep !== '^' } }, rw);
      continue;
    }
    if (!w) { put({ ...style, s: g.text }, textWidth(g.text, rh, style.bold)); continue; }
    let held = '';
    const flush = () => { if (held) put({ ...style, s: held }, textWidth(held, rh, style.bold)); held = ''; };
    for (const word of g.text.split(/(\s+)/)) {
      if (!word) continue;
      if (last().w + textWidth(held + word.trimEnd(), rh, style.bold) > w && (held.trim() || last().runs.length)) { held = held.trimEnd(); flush(); lines.push({ runs: [], w: 0, h }); if (!word.trim()) continue; }
      held += word;
    }
    flush();
  }
  return lines;
}

/** Draw lines of runs with their top left corner at (x, y). → { texts, segs (thin), w, h } */
function drawText(lines, x, y) {
  const texts = [], segs = [];
  let top = y, wide = 0;
  for (const L of lines) {
    const base = top - L.h * 0.85;
    // MW.1282: in a line that mixes faces a word's leading space becomes its place (a screen or a CAD reader may drop the space)
    const mixed = L.runs.length > 1 && L.runs.some((r) => r.bold || r.italic);
    for (const r of L.runs) {
      const rx = x + r.x;
      const lead = mixed && r.s ? r.s.length - r.s.trimStart().length : 0;
      // MW.1282: `styled` marks a bold or italic run of a note, so that the DXF and DWG writers keep its style
      const look = { bold: r.bold, ...(r.italic ? { italic: true } : {}), ...(r.bold || r.italic ? { styled: true } : {}) };
      if (r.stack) {
        const small = r.h * 0.7, mid = base + r.h * 0.35;
        texts.push({ x: rx + r.w / 2, y: mid + 0.35, size: small, text: r.stack.num, anchor: 'middle', ...look });
        texts.push({ x: rx + r.w / 2, y: mid - small * 0.85, size: small, text: r.stack.den, anchor: 'middle', ...look });
        if (r.stack.bar) segs.push([rx + 0.2, mid, rx + r.w - 0.2, mid]);
      } else if (r.s && r.s.length > lead) texts.push({ x: rx + (lead ? textWidth(r.s.slice(0, lead), r.h, r.bold) : 0), y: base, size: r.h, text: r.s.slice(lead), anchor: 'start', ...look });
      if (r.u) segs.push([rx, base - r.h * 0.18, rx + r.w, base - r.h * 0.18]);
      if (r.o) segs.push([rx, base + r.h * 0.88, rx + r.w, base + r.h * 0.88]);
      if (r.k) segs.push([rx, base + r.h * 0.35, rx + r.w, base + r.h * 0.35]);
    }
    wide = Math.max(wide, L.w);
    top -= L.h * LINE;
  }
  return { texts, segs, w: Math.max(wide, 2), h: y - top - lines[lines.length - 1].h * (LINE - 1.1) };
}

// ---------------------------------------------------------------- tables (CadCraft's engine)
export function tableGeometry(rec, x, y) {
  const g = layout(rec, { measure });
  const texts = [], segs = g.lines.map((l) => [x + l.x1, y + l.y1, x + l.x2, y + l.y2]);
  for (const q of g.texts) {
    const rows = String(q.s).split('\n'), step = q.h * LINE;
    const blockH = q.h + (rows.length - 1) * step;
    const first = q.va === 'top' ? q.y - q.h * 0.85 : q.va === 'bottom' ? q.y + blockH - q.h * 0.85 : q.y + blockH / 2 - q.h * 0.85;
    const kind = rec.kinds[q.r];
    rows.forEach((s, i) => { if (s) texts.push({ x: x + q.x, y: y + first - i * step, size: q.h, text: s, anchor: q.ha === 'left' ? 'start' : q.ha === 'right' ? 'end' : 'middle', bold: kind !== 'd' }); });
  }
  return { segs, texts, w: g.w, h: g.h, geo: g };
}

const cut = (s, n) => (String(s).length > n ? String(s).slice(0, n - 1) + '…' : String(s));
const WIDEST = { length: 16, size: 32, name: 48, description: 56, supplier: 32, orderNo: 32, material: 32, number: 32 };
/** The assembly's parts list as a table record: the header on top, one row each. */
export function partsRecord(rows, cols) {
  const head = cols.map((c) => (c.startsWith('p:') ? cut(c.slice(2), 24).replace(/^=/, ' =') : t('draw.pl.col.' + c)));   // 0.14 MW.146: a part field's column is headed by its name
  const body = rows.map((r) => cols.map((c) => cut(c === 'item' ? r.item : r[c] ?? '', WIDEST[c] || 24).replace(/^=/, ' =')));   // a part's words are words: a leading "=" is not a formula
  const rec = tableFromRows([head, ...body], { h: 2.5, header: true, measure });
  return rec;
}

/** MW.1021: a typed table with the codes in its cells filled; formulas are left alone and a value never becomes one. */
function filledTable(rec, fill) {
  const cell = (s) => {
    if (typeof s !== 'string' || !s.includes('{') || s.startsWith('=')) return s;
    const out = fill(s, false);
    return out.startsWith('=') ? ' ' + out : out;
  };
  return { ...rec, cells: rec.cells.map((row) => row.map((x) => (typeof x === 'string' ? cell(x) : x && typeof x === 'object' ? { ...x, s: cell(x.s) } : x))) };
}

// ---------------------------------------------------------------- hatching
/** The closed area round `p` made by the straight lines `segs` [[x1,y1,x2,y2]], islands included, or null. */
export function hatchAreaAt(segs, p) {
  const r = boundaryAt(segs.map((s) => ({ type: 'line', x1: s[0], y1: s[1], x2: s[2], y2: s[3] })), { x: p[0], y: p[1] });
  return r.loops || null;
}
/** The pattern's lines inside loops given in sheet millimetres (ISO sheet: the metric pattern definitions). */
export function hatchSegs(loops, pattern, scale, angle, patdef = null) {   // patdef (ORS4.42): a .pat file's own lines, in sheet millimetres
  const prims = hatchLines({ type: 'hatch', loops, pattern, pscale: scale, pangle: angle * Math.PI / 180, piso: true, solid: false, ...(patdef ? { patdef } : {}) }, null);
  return prims ? prims.map((q) => [q.x1, q.y1, q.x2, q.y2]) : null;
}

export function pictureSize(px, py, maxW = 80) {
  const k = Math.min(maxW / Math.max(1, px), maxW / Math.max(1, py));
  return [Math.max(1, +(px * k).toFixed(2)), Math.max(1, +(py * k).toFixed(2))];
}

// ---------------------------------------------------------------- the whole list
const circle = (cx, cy, r, n = 40) => Array.from({ length: n }, (_, i) => {
  const a = 2 * Math.PI * i / n, b = 2 * Math.PI * (i + 1) / n;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a), cx + r * Math.cos(b), cy + r * Math.sin(b)];
});
const head = (fills, tip, from) => {
  const L = Math.hypot(tip[0] - from[0], tip[1] - from[1]);
  if (!(L > 1e-9)) return;
  const ux = (tip[0] - from[0]) / L, uy = (tip[1] - from[1]) / L, a = 3, w = 0.9;
  fills.push({ pts: [tip, [tip[0] - ux * a - uy * w, tip[1] - uy * a + ux * w], [tip[0] - ux * a + uy * w, tip[1] - uy * a - ux * w]] });
};
const dot = (fills, p, r = 0.6) => fills.push({ pts: Array.from({ length: 12 }, (_, k) => [p[0] + r * Math.cos(k * Math.PI / 6), p[1] + r * Math.sin(k * Math.PI / 6)]) });
const boxOfSegs = (segs) => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of segs) { x0 = Math.min(x0, s[0], s[2]); y0 = Math.min(y0, s[1], s[3]); x1 = Math.max(x1, s[0], s[2]); y1 = Math.max(y1, s[1], s[3]); }
  return [x0, y0, x1, y1];
};
export const BALLOON_R = 4;

export function composeItems(drawing, { maps, sheetId, sheetOfRef, sheetOfView, model = null, paper, asm = null, partsFloor = 10, partsCorner = null, fill = null }) {   // partsCorner (MW.1253): the border's right and top
  const strokes = new Map(), fills = [], texts = [], images = [], items = [], guides = [];
  let ink = null;   // MW.178: the color of the item being drawn (null = black)
  const layer = (width, dash = null) => { const k = width + '|' + (dash || '') + (ink ? '|' + ink : ''); if (!strokes.has(k)) strokes.set(k, { width, dash, segs: [], ...(ink ? { color: ink } : {}) }); return strokes.get(k).segs; };
  const frame = (x0, y0, x1, y1, segs) => segs.push([x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]);
  const revs = drawing.revisions || [];
  /** Where an item stands: { map } for one on a view of this sheet, { map: null } on this sheet, or null (elsewhere). */
  const here = (q) => {
    if (q.view) return sheetOfView(q.view) === sheetId ? { map: maps[q.view] || null, onView: true } : null;
    return sheetOfRef(q.sheet) === sheetId ? { map: null, onView: false } : null;
  };

  const hid = bodyHideTest(drawing, model), bodyHidden = [];   // MW.1580
  for (const q of drawing.items || []) {
    const at = here(q);
    if (!at) continue;
    if (hid.item(q)) { bodyHidden.push({ id: q.id, view: q.view, kind: q.kind, ...(q.kind === 'leader' ? { text: String(q.s || '').slice(0, 40) } : {}) }); continue; }
    const said = (s) => (fill ? fill(s, true) : s);   // MW.1021: the words as shown; the item keeps its codes
    if (at.onView && !at.map) { items.push({ id: q.id, kind: q.kind, view: q.view, box: null, missing: true }); continue; }
    const m = at.map, toSheet = (p) => (m ? m.toSheet(p[0], p[1]) : p);
    const entry = { id: q.id, kind: q.kind, view: q.view || null, box: null };
    ink = q.color || null;
    const fills0 = fills.length, texts0 = texts.length;
    if (q.kind === 'guide') {   // MW.79: an alignment line is drawn on screen only (sheet.guides); it adds no stroke, so no export carries it
      const shown = !drawing.hideGuides && !q.hidden;
      guides.push({ id: q.id, a: q.a, b: q.b, spacing: q.spacing || 'free', hidden: !shown });
      if (shown) entry.box = [Math.min(q.a[0], q.b[0]), Math.min(q.a[1], q.b[1]), Math.max(q.a[0], q.b[0]), Math.max(q.a[1], q.b[1])];
      entry.a = q.a; entry.b = q.b;
      items.push(entry);
      continue;
    }
    if (q.kind === 'note') {
      const lines = textLines(said(q.s), q.h, { w: q.w || null, bold: q.bold, italic: q.italic });
      const g = drawText(lines, q.at[0], q.at[1]);
      texts.push(...g.texts); layer(0.18).push(...g.segs);
      const w = q.w || g.w, box = [q.at[0], q.at[1] - g.h, q.at[0] + w, q.at[1]];
      if (q.frame) frame(box[0] - 1.5, box[1] - 1.2, box[2] + 1.5, box[3] + 1.2, layer(0.25));
      entry.box = box;
    } else if (q.kind === 'leader') {
      const held = noteAt(q, model, m);   // a leader put on an edge goes where the edge goes
      const a = m.toSheet(held.at[0], held.at[1]);
      const P = [a[0] + q.off[0], a[1] + q.off[1]];
      const lines = textLines(said(q.s), q.h, { bold: q.bold, italic: q.italic });
      const right = q.off[0] >= 0;
      const size = drawText(lines, 0, 0);
      const x = right ? P[0] : P[0] - size.w, y = P[1] + lines[0].h * 0.5;
      const g = drawText(lines, x, y);
      texts.push(...g.texts); layer(0.18).push(...g.segs);
      const box = [x, y - g.h, x + g.w, y];
      const elbow = [right ? P[0] - 1 : P[0] + 1, P[1]], knee = [right ? P[0] - 4 : P[0] + 4, P[1]];
      layer(0.25).push([a[0], a[1], knee[0], knee[1]], [knee[0], knee[1], elbow[0], elbow[1]]);
      const end = resolveLeader(q.head, sheetEnds(drawing, sheetId), drawing);   // MW.1725
      if (end === 'arrow') head(fills, a, knee); else if (end === 'dot') dot(fills, a);
      else { const d = Math.hypot(a[0] - knee[0], a[1] - knee[1]); if (d > 1e-9) putEnd(fills, layer(0.25), end, a, [(a[0] - knee[0]) / d, (a[1] - knee[1]) / d], { L: 3, w: 0.9 }); }
      if (q.frame) frame(box[0] - 1, box[1] - 1, box[2] + 1, box[3] + 1, layer(0.25));
      Object.assign(entry, { box, anchor: a }, held.lost ? { lost: true } : {});
    } else if (q.kind === 'table') {
      const made = q.cfg?.asm ? (asm?.bom ? assemblyRecord(asm.bom, q.cfg, { measure }) : null) : q.cfg && model?.part ? configRecord(model.part, q.cfg, { measure }) : null;   // 0.14 MW.245: from the part as it is now
      const lines = q.bodies && model?.regen?.mesh ? model.bodies.rows() : null;   // the bodies list, from the part as it is now
      const list = lines?.length ? bodyListRecord(lines, { h: q.table.style.data.h, measure }) : null;
      if (lines && !list) entry.lost = true;   // fewer than two bodies: the saved lines are drawn and the panel says so
      const g = tableGeometry(made?.rec || list || (fill ? filledTable(q.table, fill) : q.table), q.at[0], q.at[1]);
      texts.push(...g.texts); layer(0.25).push(...g.segs);
      if (made && made.marked >= 0) { frame(q.at[0], q.at[1] + g.geo.rowY[made.marked + 1], q.at[0] + g.w, q.at[1] + g.geo.rowY[made.marked], layer(0.6)); entry.marked = made.marked; }
      entry.box = [q.at[0], q.at[1] - g.h, q.at[0] + g.w, q.at[1]];
      entry.geo = g.geo;
    } else if (q.kind === 'hatch') {
      const loops = q.loops.map((l) => { const out = []; for (let i = 0; i + 1 < l.length; i += 2) out.push(...toSheet([l[i], l[i + 1]])); return out; });
      const segs = hatchSegs(loops, q.pattern, q.scale, q.angle, q.patdef || null);
      const edge = loops.flatMap((l) => Array.from({ length: l.length / 2 }, (_, i) => { const j = (i + 1) % (l.length / 2); return [l[2 * i], l[2 * i + 1], l[2 * j], l[2 * j + 1]]; }));
      if (segs) layer(0.13).push(...segs); else entry.dense = true;   // too dense to draw: the outline is drawn and the panel says so
      if (q.outline || !segs) layer(0.25).push(...edge);
      entry.box = boxOfSegs(edge);
    } else if (q.kind === 'picture') {
      images.push({ id: q.id, x: q.at[0], y: q.at[1], w: q.w, h: q.h, data: q.data });
      entry.box = [q.at[0], q.at[1], q.at[0] + q.w, q.at[1] + q.h];
    } else if (q.kind === 'sketch') {
      const p = q.pts.map(toSheet), pen = PEN_STYLES[q.pen], segs = [];
      let ends = null;
      if (q.shape === 'rect') frame(p[0][0], p[0][1], p[1][0], p[1][1], segs);
      else if (q.shape === 'circle') segs.push(...circle(p[0][0], p[0][1], Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]), 96));
      else {
        for (let i = 0; i + 1 < p.length; i++) segs.push([p[i][0], p[i][1], p[i + 1][0], p[i + 1][1]]);
        if (q.closed && p.length > 2) segs.push([p[p.length - 1][0], p[p.length - 1][1], p[0][0], p[0][1]]);
        else ends = [[p[0], p[1]], [p[p.length - 1], p[p.length - 2]]];
      }
      layer(pen.width, pen.dash).push(...segs);
      if (ends && q.ends !== 'none') { head(fills, ends[1][0], ends[1][1]); if (q.ends === 'both') head(fills, ends[0][0], ends[0][1]); }
      entry.box = boxOfSegs(segs);
      entry.segs = segs;
    } else if (q.kind === 'revtag') {
      const c = toSheet(q.at), row = q.rid ? revs.find((r) => r.rid === q.rid) : null;
      const letter = q.rid ? row?.rev || '?' : asm?.nextRev ?? drawing.nextRevLetter ?? nextLetterOf(revs);
      const R = 4.6, tri = [[c[0], c[1] + R * 1.25], [c[0] - R * 1.08, c[1] - R * 0.63], [c[0] + R * 1.08, c[1] - R * 0.63]];
      const segs = tri.map((v, i) => [v[0], v[1], tri[(i + 1) % 3][0], tri[(i + 1) % 3][1]]);
      layer(0.35, q.rid ? null : [1.2, 0.8]).push(...segs);   // a tag waiting to be issued is drawn broken
      texts.push({ x: c[0], y: c[1] - 1.1, size: letter.length > 2 ? 2.2 : 3.2, text: letter, anchor: 'middle', bold: true });
      Object.assign(entry, { box: boxOfSegs(segs), text: letter, pending: !q.rid }, q.rid && !row ? { lost: true } : {});
    } else if (q.kind === 'balloon') {
      const own = q.body !== undefined ? model?.bodies : null;   // 0.15 FX.1026: a balloon on a body of a part
      const live = own ? own.pointOn(q, m) : asm ? asm.pointOn(q, m) : null;
      const a = live || m.toSheet(q.at[0], q.at[1]);
      const n = own ? own.numberOf(q.body) : asm ? asm.numberOf(q.inst) : null;
      const lost = !live || n === null;
      const c = [a[0] + q.off[0], a[1] + q.off[1]], label = n === null ? '?' : String(n);
      const r = Math.max(BALLOON_R, textWidth(label, 3.5, true) / 2 + 1.2);
      layer(0.18).push(...circle(c[0], c[1], r));
      const d = Math.hypot(a[0] - c[0], a[1] - c[1]);
      if (d > r) layer(0.18).push([c[0] + (a[0] - c[0]) / d * r, c[1] + (a[1] - c[1]) / d * r, a[0], a[1]]);
      dot(fills, a);
      texts.push({ x: c[0], y: c[1] - 1.25, size: 3.5, text: label, anchor: 'middle', bold: true });
      Object.assign(entry, { box: [c[0] - r, c[1] - r, c[0] + r, c[1] + r], anchor: a, text: label, ...(q.body !== undefined ? { body: q.body } : { inst: q.inst }) }, lost ? { lost: true } : {});
    }
    if (ink) for (const [list, from] of [[fills, fills0], [texts, texts0]]) for (let i = from; i < list.length; i++) list[i] = { ...list[i], color: ink };
    items.push(entry);
  }
  ink = null;

  // an exploded assembly drawing's trail lines, on the isometric view
  if (asm?.trails?.length && maps.iso?.basis) {
    const segs = layer(PEN_STYLES.chain.width, PEN_STYLES.chain.dash);
    for (const pts of asm.trails) for (let i = 0; i + 1 < pts.length; i++) segs.push([...maps.iso.modelToSheet(pts[i]), ...maps.iso.modelToSheet(pts[i + 1])]);
  }

  // the assembly's parts list: it grows upward from its lower right corner, above the title block until it is dragged
  const pl = drawing.partsList;
  let parts = null;
  if (asm && pl && !pl.hidden && sheetOfRef(pl.sheet || 's1') === sheetId && asm.rows.length) {
    const [W] = paper;
    const at = pl.at || [partsCorner ? partsCorner[0] : W - 10, partsFloor];
    const room = (partsCorner ? partsCorner[1] : paper[1] - 10) - at[1];
    let rows = withFastenerHeading(asm.rows, pl, t('fast.heading')), more = 0;   // 0.14 MW.142
    const fit = Math.max(2, Math.floor(room / 4.2) - 1);
    if (rows.length > fit) { more = rows.length - (fit - 1); rows = rows.slice(0, fit - 1); }
    const rec = partsRecord(more ? [...rows, { item: '', qty: '', number: '', name: t('draw.pl.more', { n: more }), description: '', supplier: '', orderNo: '', material: '', mass: '' }] : rows, listCols(pl, asm.rows));
    const g0 = tableGeometry(rec, 0, 0);
    const x = at[0] - g0.w, y = at[1] + g0.h;
    const g = tableGeometry(rec, x, y);
    texts.push(...g.texts); layer(0.25).push(...g.segs);
    parts = { id: 'pl', kind: 'partslist', box: [x, at[1], at[0], y], rows: rows.length, more };
    items.push(parts);
  }
  return { strokes: [...strokes.values()].filter((s) => s.segs.length), fills, texts, images, items, parts, guides, bodyHidden };
}

/** The letter after the last revision, without importing the sheet engine (drawing.js nextRevision does the same). */
export function nextLetterOf(revs) {
  const last = revs?.length ? String(revs[revs.length - 1].rev || '') : '';
  if (!last) return 'A';
  if (/^\d+$/.test(last)) return String(Number(last) + 1);
  if (/^[A-Z]+$/.test(last)) {
    const a = last.split('');
    for (let i = a.length - 1; i >= 0; i--) { if (a[i] !== 'Z') { a[i] = String.fromCharCode(a[i].charCodeAt(0) + 1); return a.join(''); } a[i] = 'A'; }
    return 'A' + a.join('');
  }
  return last + '1';
}
