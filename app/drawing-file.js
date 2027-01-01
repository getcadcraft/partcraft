/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-file.js (0.16 MW.1433): a drawing file of its own for an assembly (DOM-free). The file holds the sheets, a link to the
 * assembly file and a snapshot of what was last drawn; it holds no part and no assembly data.
 *
 *   { format: 'partcraft-drawing', version, kind: 'drawing', name,
 *     link: { path, name, stamp: { hash, at?, size? } },
 *     sheets: [{ name, drawing }], at,          the drawings as an assembly holds them (drawing / drawingSet), `at` the one shown
 *     settings: { redraw: 'auto' | 'ask' },
 *     snapshot: [frozen | null] }              one per entry of sheets: the drawn lines of every view, the parts list rows and
 *                                               where the parts were, enough to compose the sheets without the assembly
 *
 *   isDrawingText(text) · toJSON(doc) · readDoc(textOrObject) (untrusted input)
 *   stampOf(assembly) → hash of what the views are made of (the assembly's own drawings and counters are left out)
 *   sheetsOfAsm(asm, first) / asmDrawings(sheets, at) → an assembly's drawing + drawingSet from the file's sheets and back
 *   freeze(asm, data, info, scene) → frozen · frozenData(frozen) · frozenInfo(frozen, drawing)
 *   templateOf(doc, name) · fromTemplate(tpl) · lostBalloons(sheets, asm) · outOfDateMark(sheet, text)
 */
import { readDrawing } from './part.js';
import * as A from './assembly.js';
import { hashOf } from './asm-sub.js';
import { partsRows, newPartsList } from './asm-parts-list.js';
import { listRows } from './asm-addon-rows.js';
import { hatchOf } from './drawing-cut.js';
import { usesDrawingEnds } from './drawing-ends.js';   // MW.1725
import { usesDimExtras, usesPlacedDims } from './drawing-dim-store.js';   // MW.1755, MW.1433
import { frozenDims, readKept } from './asm-dims.js';
import * as V from './vec.js';
import { t } from './i18n.js';

export const FORMAT = 'partcraft-drawing';
export const VERSION = 4;   // 4: dimensions on the parts (an older PartCraft would lose what they hold, so it refuses the file); 3: an extension line left off or a frame on a dimension (MW.1755); 2: a sheet chooses how dimension lines or leaders end (MW.1725); a file without these is still written as 1
export const SUFFIX = '.partcraft-drawing.json';
export const MAX_BYTES = 200 * 1048576;
const clone = (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x)));
export const isDrawingText = (text) => /"format"\s*:\s*"partcraft-drawing"/.test(String(text).slice(0, 400));
export const baseName = (p) => String(p || '').split(/[\\/]/).pop();

export function stampOf(asm) {
  let j = clone(asm);
  try { j = JSON.parse(A.toJSON(A.readAssembly(A.toJSON(asm)))); } catch { /* as it is */ }   // as a file of it reads back
  for (const k of ['drawing', 'drawingSet', 'version', 'seq', 'designKind', 'views_saved', 'savedViews', 'homeView', 'workedSeconds']) delete j[k];
  return hashOf(j);
}

/** The file's sheets as an assembly holds them: { drawing, drawingSet? }. */
export function asmDrawings(sheets, at = 0) {
  const out = { drawing: clone(sheets[at].drawing) };
  if (sheets.length > 1) out.drawingSet = { at, list: sheets.map((s, i) => (i === at ? { name: s.name } : { name: s.name, drawing: clone(s.drawing) })) };
  return out;
}
/** An assembly's drawings as the file's sheets: { sheets, at }. `first` names a drawing that has no list. */
export function sheetsOfAsm(asm, first) {
  if (!asm.drawingSet) return { sheets: [{ name: first, drawing: clone(asm.drawing) }], at: 0 };
  const { at, list } = asm.drawingSet;
  return { sheets: list.map((e, i) => ({ name: e.name, drawing: clone(i === at ? asm.drawing : e.drawing) })), at };
}

export function toJSON(doc) {
  return JSON.stringify({ format: FORMAT, version: doc.sheets.some((s) => usesPlacedDims(s.drawing)) ? VERSION : doc.sheets.some((s) => usesDimExtras(s.drawing)) ? 3 : doc.sheets.some((s) => usesDrawingEnds(s.drawing)) ? 2 : 1, kind: 'drawing', name: doc.name, link: doc.link, sheets: doc.sheets, at: doc.at || 0, settings: doc.settings || {}, snapshot: doc.snapshot || [], ...(doc.weldStandard ? { weldStandard: doc.weldStandard } : {}) });
}

const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
export function readDoc(raw) {
  let j = raw;
  if (typeof raw === 'string') { try { j = JSON.parse(raw); } catch { throw new Error(t('mw1433.err.bad')); } }
  if (!j || j.format !== FORMAT || j.kind !== 'drawing') throw new Error(t('mw1433.err.bad'));
  if (!Number.isInteger(j.version) || j.version < 1) throw new Error(t('mw1433.err.bad'));
  if (j.version > VERSION) throw new Error(t('mw1433.err.newer'));
  const l = j.link;
  if (!l || typeof l.path !== 'string' || !l.path || !/^[0-9a-f]{16}$/.test(l.stamp?.hash || '')) throw new Error(t('mw1433.err.bad'));
  if (!Array.isArray(j.sheets) || !j.sheets.length || j.sheets.length > 20) throw new Error(t('mw1433.err.bad'));
  const sheets = j.sheets.map((s) => ({ name: str(s?.name, 60), drawing: readDrawing(s?.drawing) }));
  const at = Number.isInteger(j.at) && j.at >= 0 && j.at < sheets.length ? j.at : 0;
  const stamp = { hash: l.stamp.hash, ...(typeof l.stamp.at === 'string' ? { at: str(l.stamp.at, 40) } : {}), ...(Number.isFinite(l.stamp.size) ? { size: l.stamp.size } : {}) };
  return {
    name: str(j.name, 120) || t('mw1433.name'),
    link: { path: str(l.path, 300), name: str(l.name, 120), stamp },
    sheets, at, settings: { redraw: j.settings?.redraw === 'ask' ? 'ask' : 'auto' },
    ...(j.weldStandard === 'iso' || j.weldStandard === 'aws' ? { weldStandard: j.weldStandard } : {}),   // MW.1605: the assembly's, kept for a drawing drawn from its snapshot
    snapshot: sheets.map((_, i) => readFrozen(Array.isArray(j.snapshot) ? j.snapshot[i] : null)),
  };
}

// ---------------------------------------------------------------- the snapshot
const nums = (a, n) => Array.isArray(a) && a.length === n && a.every((v) => Number.isFinite(v));
/** A snapshot from a file: its shape checked, else none (the drawing then needs its assembly). */
function readFrozen(f) {
  if (!f || typeof f !== 'object' || !f.data || typeof f.data.views !== 'object' || !f.data.views || !Array.isArray(f.bom) || !Array.isArray(f.inst)) return null;
  for (const view of Object.values(f.data.views)) {
    if (!view || !Array.isArray(view.visible) || !view.box || ![view.box.u0, view.box.v0, view.box.u1, view.box.v1].every((v) => Number.isFinite(v))) return null;
  }
  if (!f.inst.every((i) => i && typeof i.id === 'string' && nums(i.w, 16) && nums(i.s, 16))) return null;
  return { ...f, dims: readKept(f.dims) };
}

const round = (k, v) => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1e9) / 1e9 : ArrayBuffer.isView(v) ? Array.from(v) : v);
/** What was drawn, kept: `data` the views, `info` the assembly's rows (asm-sheet.js asmInfo), `scene` where the parts are. */
export function freeze(asm, data, info, scene) {
  const made = { ...data };
  delete made.shadePic; delete made.flatSegs; delete made.flatParts;
  const inst = scene.instances.map((i) => ({ id: i.id, part: i.part, name: String(asm.instances.find((q) => q.id === i.id)?.name || i.id), key: info.keyOf(i.id), w: Array.from(scene.world.get(i.id)), s: Array.from(scene.shown.get(i.id)) }));
  return JSON.parse(JSON.stringify({ name: asm.name, data: made, bom: info.bom.map((r) => (r.props instanceof Map ? { ...r, props: [...r.props] } : r)), more: listRows(asm), trails: info.trails || [], inst, dims: info.dims?.kept(data) || {} }, round));
}

export const frozenData = (f) => clone(f.data);

export function frozenInfo(f, drawing) {
  const pl = drawing.partsList || newPartsList();
  const bom = f.bom.map((r) => (Array.isArray(r.props) ? { ...r, props: new Map(r.props) } : r));
  const rows = partsRows(pl, bom, f.more || []);
  const byPart = new Map(partsRows({ ...pl, fasteners: undefined }, bom).map((r) => [r.key, r.item]));
  const insts = new Map(f.inst.map((i) => [i.id, i]));
  const keyOf = (id) => insts.get(id)?.key ?? null;
  return {
    bom, rows, listed: new Set(rows.map((r) => r.key)), keyOf, trails: f.trails || [], dims: frozenDims(f, drawing),
    numberOf: (id) => { const k = keyOf(id); return k ? byPart.get(k) ?? null : null; },
    hatchFor: (pid) => hatchOf(drawing.cut, pid, byPart.get(pid)),
    pointOn: (q, map) => (insts.has(q.inst) && map.basis ? map.modelToSheet(V.applyMat(map.id === 'iso' ? insts.get(q.inst).s : insts.get(q.inst).w, q.p)) : null),
  };
}

// ---------------------------------------------------------------- templates, balloons, the mark
const itemsOf = (d) => d.items || [];
/** The sheets without anything that hangs on one assembly's parts. Balloons are remembered by view and put on again. */
export function templateOf(doc, name) {
  return {
    name: str(name, 60),
    sheets: doc.sheets.map((s) => {
      const d = clone(s.drawing);
      const balloonViews = [...new Set(itemsOf(d).filter((q) => q.kind === 'balloon' && q.view).map((q) => q.view))];
      if (d.items) d.items = d.items.filter((q) => q.kind !== 'balloon' && q.inst === undefined);
      if (usesPlacedDims(d)) { d.dims = d.dims.filter((m) => !m.refs?.some((a) => a.inst !== undefined)); d.notes = (d.notes || []).filter((n) => n.dim === undefined || d.dims.some((m) => m.id === n.dim)); if (!d.dims.length) delete d.dims; }
      if (d.partsList) d.partsList = { ...newPartsList(), ...(d.partsList.cols ? { cols: clone(d.partsList.cols) } : {}), ...(d.partsList.props ? { props: clone(d.partsList.props) } : {}), ...(d.partsList.widths ? { widths: clone(d.partsList.widths) } : {}), ...(d.partsList.at ? { at: clone(d.partsList.at) } : {}), ...(d.partsList.fasteners !== undefined ? { fasteners: clone(d.partsList.fasteners) } : {}) };
      delete d.explode;
      return { name: s.name, drawing: d, balloonViews };
    }),
  };
}
export function readTemplate(raw) {
  try {
    if (!raw || !Array.isArray(raw.sheets) || !raw.sheets.length) return null;
    return { name: str(raw.name, 60), sheets: raw.sheets.slice(0, 20).map((s) => ({ name: str(s.name, 60), drawing: readDrawing(s.drawing), balloonViews: (Array.isArray(s.balloonViews) ? s.balloonViews : []).filter((v) => typeof v === 'string').slice(0, 20) })) };
  } catch { return null; }
}

/** Balloons that find no part in `asm`: [{ sheet (drawing name), id, inst }]. */
export function lostBalloons(sheets, asm) {
  const have = new Set(asm.instances.map((i) => i.id));
  return sheets.flatMap((s) => itemsOf(s.drawing).filter((q) => q.kind === 'balloon' && q.inst !== undefined && !have.has(q.inst)).map((q) => ({ sheet: s.name, id: q.id, inst: q.inst })));
}

/** The "out of date" line across the top of a composed sheet (screen, PDF, SVG and DXF draw sheet.texts). */
export function outOfDateMark(sheet, text) {
  if (sheet.texts.some((x) => x.outOfDate)) return sheet;
  sheet.texts.push({ x: sheet.w / 2, y: sheet.h - 8, size: 5, text, anchor: 'middle', bold: true, outOfDate: true });
  return sheet;
}

/** The parts of a drawing that changing needs the assembly (editing of views is off without it). */
export const viewShape = (d) => JSON.stringify(['views', 'layout', 'section', 'detail', 'breaks', 'breakouts', 'scale', 'cut', 'explode', 'partsList', 'sheets', 'tangent', 'hiddenEdges', 'projection', 'sheet', 'portrait'].map((k) => d?.[k] ?? null));
