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

const HEX = /^#[0-9a-f]{6}$/i;

export async function chooseColors3mf({ ask, el, t, colors, quiet = false, count = 'app.export.3mf.colors.objects', design = null }) {
  const counts = new Map();
  for (const c of colors) if (HEX.test(c || '')) counts.set(c.toLowerCase(), (counts.get(c.toLowerCase()) || 0) + 1);
  const list = [...counts].map(([color, n]) => ({ color, n }));
  if (!list.length) return { of: (c) => c, names: null, oneColor: false, filaments: null };
  const section = colorsSection({ el, t, list, count, storeKey: 'pc.print3mf.colors', design });
  if (!quiet) {
    const key = await ask({ title: t('app.export.3mf.colors.title'), body: section.node, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['export', t('app.export.3mf.colors.export'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    section.keep(key === 'export');   // 0.15 MW.796
    if (key !== 'export') return null;
  }
  const o = section.read(), map = !o.oneColor && o.mergeTo ? mergeColors(list, o.mergeTo) : null;
  const of = (c) => (o.oneColor || !HEX.test(c || '') ? null : map?.get(c.toLowerCase()) || c.toLowerCase());
  return { of, names: o.oneColor ? null : o.colorNames, oneColor: o.oneColor, filaments: o.oneColor ? null : o.filaments };
}

/** The part's 3MF with the choice made: → { objects, colorNames } for export.js threeMf, or null (cancelled). `objects` null = the mesh as it always was. */
export async function partColors3mf({ ask, el, t, mesh, objects, name, quiet = false, design = null }) {
  const list = objects || colourGroups(mesh)?.map((g) => ({ name, ...g })) || null;   // the colors a STEP file gave
  if (!list) return { objects: null, colorNames: null };
  const perFace = list.some((o) => o.triColors);   // 0.15 MW.746: then the window counts triangles
  const colors = perFace ? list.flatMap((o) => (o.triColors ? o.triColors.map((x) => x || o.color) : new Array(o.indices.length / 3).fill(o.color))) : list.map((o) => o.color);
  const c = await chooseColors3mf({ ask, el, t, colors, quiet, design, ...(perFace ? { count: 'app.print3d.colors.tris' } : {}) });
  if (!c) return null;
  if (c.oneColor) return { objects: [{ name, color: null, positions: mesh.positions, indices: mesh.indices }], colorNames: null };
  return { objects: list.map((o) => ({ ...o, color: c.of(o.color), ...(o.triColors ? { triColors: o.triColors.map((x) => c.of(x)) } : {}) })), colorNames: c.names, filaments: c.filaments };
}
