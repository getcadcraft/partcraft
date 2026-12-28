/* SPDX-License-Identifier: Apache-2.0 */
/**
 * new-design-defaults.js — 0.15 MW.675: the open design's settings kept as the start of every new design. DOM-free, no words.
 * The record lives in PartCraft's settings (localStorage partcraft.settings, key `newDesignDefaults`), so profiles and their
 * exported files carry it. Nothing in the part file changes. Keys this version does not know are ignored.
 *
 *   { v: 1, sizeUnits?, measureUnits?, material?, printClearance?, sketchGrid?, weldStandard?, grid, autoRel, offerDefine, sketchMarks, dimDraw }
 *   (sizeUnits, measureUnits, material, printClearance absent = millimeters / none; sketchGrid { step (mm), every }, a grid
 *   spacing of one's own, absent = the spacing follows the zoom)
 *
 *   take(part, { grid, settings })          → a record of the part's settings, the grid and the Sketching ticks
 *   clean(raw)                              → a record holding only what is valid, or null
 *   applyPart(part, rec, readMaterial)      the part's own settings, onto a new part (0.15 MW.796: or the open one; no material
 *                                           saved leaves the part's material, no clearance saved leaves its clearance, no grid
 *                                           spacing saved leaves its spacing)
 *   TICKS                                   the Sketching ticks a record holds
 */
import { readUnits } from './drawing-units.js';
import { readGrid } from './sketch-grid.js';
import { readWeldStandard } from './gdt.js';

export const TICKS = ['autoRel', 'offerDefine', 'sketchMarks', 'dimDraw'];
const MAX_GAP = 2;               // mm per side: threads.js PRINT_CLEARANCE_MAX
const MAX_DENSITY = 25;          // g/cm³: bom.js MAX_DENSITY
const MAX_CARD = 3000;           // characters of a material card's JSON
const copy = (v) => JSON.parse(JSON.stringify(v));
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

function material(m) {
  if (!isObj(m) || typeof m.name !== 'string' || !m.name.trim() || typeof m.density !== 'number' || !Number.isFinite(m.density) || m.density <= 0 || m.density > MAX_DENSITY) return null;
  const out = { name: m.name.slice(0, 60), density: m.density };
  if (isObj(m.card) && JSON.stringify(m.card).length <= MAX_CARD) out.card = copy(m.card);
  return out;
}

export function clean(raw) {
  if (!isObj(raw) || raw.v !== 1) return null;
  const out = { v: 1 };
  const size = readUnits(raw.sizeUnits, true);
  if (size && (size.unit !== 'mm' || size.places !== undefined)) out.sizeUnits = size;
  const measure = readUnits(raw.measureUnits, true);
  if (measure) out.measureUnits = measure;
  const m = material(raw.material);
  if (m) out.material = m;
  const gap = raw.printClearance;
  if (typeof gap === 'number' && Number.isFinite(gap) && gap >= 0 && gap <= MAX_GAP) out.printClearance = gap;
  const spacing = readGrid(raw.sketchGrid);
  if (spacing) out.sketchGrid = spacing;
  const weld = readWeldStandard(raw.weldStandard);   // MW.1605
  if (weld) out.weldStandard = weld;
  for (const k of ['grid', ...TICKS]) if (typeof raw[k] === 'boolean') out[k] = raw[k];
  return out;
}

export function take(part, { grid = false, settings = {} } = {}) {
  const raw = { v: 1, sizeUnits: part.sizeUnits, measureUnits: part.measureUnits, material: part.material, printClearance: part.printClearance, sketchGrid: part.sketchGrid, weldStandard: part.weldStandard, grid: !!grid };
  for (const k of TICKS) raw[k] = settings[k];
  return clean(raw);
}

export function applyPart(part, rec, readMaterial) {
  const r = clean(rec);
  if (!r) return part;
  if (r.sizeUnits) part.sizeUnits = r.sizeUnits; else delete part.sizeUnits;   // the saved unit wins over the unit picked last
  if (r.measureUnits) part.measureUnits = r.measureUnits; else delete part.measureUnits;
  if (r.material) { try { part.material = readMaterial(r.material); } catch { /* a damaged card: no material */ } }
  if (r.printClearance !== undefined) part.printClearance = r.printClearance;
  if (r.sketchGrid) part.sketchGrid = r.sketchGrid;
  if (r.weldStandard) part.weldStandard = r.weldStandard;   // MW.1605: none saved leaves the design's
  return part;
}
