/* SPDX-License-Identifier: Apache-2.0 */
/**
 * print-colors-choice.js — "Colors: keep | one color" before PartCraft writes a 3MF (0.14 MW.319). The section itself is
 * print-colors-ui.js (ModelCraft's, synced); merging is print3d.js mergeColors.
 *
 *   chooseColors3mf({ ask, el, t, colors, quiet }) → null (cancelled) | { of(color) → '#rrggbb' | null, names, oneColor }
 *     colors  one entry per object to be written ('#rrggbb' or null); with no color at all nothing is asked
 *     count   the key of the line beside each color ({n}): objects, or triangles when faces carry colors (0.15 MW.746)
 *     → also filaments { '#rrggbb': number } (0.15 MW.746), keyed by the color written
 *     design  { get, set } the part's own filament numbers (0.15 MW.796, print-colors-ui.js); set is called when the window closed
 *     quiet   ask nothing and take the choice remembered in this browser (Export on every save)
 */
import { colorsSection } from './print-colors-ui.js';
import { mergeColors } from './print3d.js';
import { colourGroups } from './export.js';
import { printObjectsSection } from './print-objects-ui.js';   // 0.16 MW.1302
import { objectsMode } from './print-objects.js';   // 0.16 MW.1761

const HEX = /^#[0-9a-f]{6}$/i;

export async function chooseColors3mf({ ask, el, t, colors, quiet = false, count = 'app.export.3mf.colors.objects', design = null, rows = [] }) {   // rows (MW.1359): more lines for the window
  const counts = new Map();
  for (const c of colors) if (HEX.test(c || '')) counts.set(c.toLowerCase(), (counts.get(c.toLowerCase()) || 0) + 1);
  const list = [...counts].map(([color, n]) => ({ color, n }));
  if (!list.length) {
    if (rows.length && !quiet && await ask({ title: t('app.export.3mf.colors.title'), body: el('div', {}, ...rows), buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['export', t('app.export.3mf.colors.export'), 'pc-btn btn-plot btn-xs-cc is-primary']] }) !== 'export') return null;
    return { of: (c) => c, names: null, oneColor: false, filaments: null };
  }
  const section = colorsSection({ el, t, list, count, storeKey: 'pc.print3mf.colors', design });
  if (!quiet) {
    const key = await ask({ title: t('app.export.3mf.colors.title'), body: rows.length ? el('div', {}, section.node, ...rows) : section.node, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['export', t('app.export.3mf.colors.export'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    section.keep(key === 'export');   // 0.15 MW.796
    if (key !== 'export') return null;
  }
  const o = section.read(), map = !o.oneColor && o.mergeTo ? mergeColors(list, o.mergeTo) : null;
  const of = (c) => { if (o.oneColor || !HEX.test(c || '')) return null; const k = map?.get(c.toLowerCase()) || c.toLowerCase(); return o.colorMap?.[k] || k; };   // colorMap: MW.1446, snapped to a spool
  return { of, names: o.oneColor ? null : o.colorNames, oneColor: o.oneColor, filaments: o.oneColor ? null : o.filaments };
}

// MW.1761: an assembly's 3MF: each part its own object (as before) or all as one. Kept in this browser, like the Colors choice.
const ASM_KEY = 'pc.print3mf.asm_objects';
export const asmAsOne = () => { try { return localStorage.getItem(ASM_KEY) === 'one'; } catch { return false; } };

/** The two choices for the assembly's window → { node, keep() } (keep writes the choice; call it when the window was not cancelled). */
export function asmObjectsRow({ el, t }) {
  let mode = asmAsOne() ? 'one' : 'each';
  const row = (m) => { const radio = el('input', { type: 'radio', name: 'pc-asm-objects', value: m, checked: mode === m, dataset: { asmObjects: m }, onchange: () => { if (radio.checked) mode = m; } }); return el('label', { className: 'pc-check' }, radio, t('mw1761.asm.' + m)); };
  return {
    node: el('div', { role: 'radiogroup', 'aria-label': t('mw1761.asm.title') }, el('h3', { className: 'mc-prep-h' }, t('mw1761.asm.title')), row('each'), row('one')),
    keep() { try { localStorage.setItem(ASM_KEY, mode); } catch { /* storage refused: this export only */ } return mode === 'one'; },
  };
}

/** The part's 3MF with the choice made: → { objects, colorNames } for export.js threeMf, or null (cancelled). `objects` null = the mesh as it always was. */
export async function partColors3mf({ ask, el, t, mesh, objects, name, quiet = false, design = null, rows = [], together = null, bodies = null }) {   // bodies (MW.1761) () → one object per body, used when `objects` puts bodies together and the choice wants them apart   // together (MW.1302) { get, set }: the part's choice of bodies printed as one object; null = never grouped
  let list = objects || colourGroups(mesh)?.map((g) => ({ name, ...g })) || null;   // the colors a STEP file gave
  const apart = together && bodies ? bodies() : null;
  if (!list && apart?.length > 1) list = [{ name, color: null, positions: mesh.positions, indices: mesh.indices }];   // MW.1761: one mesh as before, bodies the choice can set apart
  if (!list) return (await chooseColors3mf({ ask, el, t, colors: [], quiet, rows })) && { objects: null, colorNames: null };
  const perFace = list.some((o) => o.triColors);   // 0.15 MW.746: then the window counts triangles
  const colors = perFace ? list.flatMap((o) => (o.triColors ? o.triColors.map((x) => x || o.color) : new Array(o.indices.length / 3).fill(o.color))) : list.map((o) => o.color);
  let chosen = together ? together.get() : null;
  const shown = apart && apart.length > list.length ? apart : list;
  const groups = together && shown.length > 1 ? printObjectsSection({ el, t, objects: shown, name, design: { get: together.get, set: (v) => { chosen = v; together.set(v); } } }) : null;   // MW.1302: under Colors
  const see = shown.some((o) => o.alpha < 1) ? [el('p', { className: 'mc-note', dataset: { printSee: '' } }, t('mw1761.see_note'))] : [];
  const c = await chooseColors3mf({ ask, el, t, colors, quiet, design, rows: [...see, ...(groups ? [groups.node] : []), ...rows], ...(perFace ? { count: 'app.print3d.colors.tris' } : {}) });
  groups?.keep();
  if (!c) return null;
  const made = (o) => ({ ...o, color: c.of(o.color), ...(o.triColors ? { triColors: o.triColors.map((x) => c.of(x)) } : {}) });
  // MW.1761: "each" and "one" are lists of bodies; "as set up" is today's list
  const mode = objectsMode(chosen), from = groups && mode !== 'setup' ? shown : list;
  const entries = groups ? groups.entries(from) : list, grouped = entries.some((e) => e.parts);
  if (c.oneColor && !grouped && !(groups && mode === 'each')) return { objects: [{ name, color: null, positions: mesh.positions, indices: mesh.indices }], colorNames: null };
  return { objects: entries.map((e) => (e.parts ? { ...e, parts: e.parts.map(made) } : made(e))), colorNames: c.names, filaments: c.filaments };
}
