/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — key names written into files for other programs; no words on screen. */
/**
 * print-filaments.js — MW.1359: ONE filament list for a print file, from the material of each body and the colors painted on
 * faces. DOM-free; Node-tested.
 *
 * The rule: a filament is a pair of material and color. A body's own color is the one most of its triangles have (none counts).
 * Bodies are read in order: each body's base filament first, then its other colors, so three bodies of three materials are
 * filaments 1, 2, 3, and two bodies of one material and color share one. A color the person gave a filament number keeps that
 * number when it is free; a number nothing uses is filled with the first material, so the numbers stay.
 *
 *   filamentList(bodies [{ material, colors: [color | null] per triangle }], { printer, numbers })
 *       → { list: [{ material, color, preset: { prusa, orca }, type }], objects: [slot], tris: [Int32Array] }
 *   filamentKeys(list, { printer, nozzle }) → { ini: {}, json: {} }     for slicer-keep.js mergeParts `force`
 */
import { presetName, filamentType } from './print-lists.js';

export const MAX_SLOTS = 32;
const NONE = '#c8c8c8';

export function filamentList(bodies, { printer = null, numbers = null } = {}) {
  const keys = [], info = new Map();
  const keyOf = (material, color) => (material?.name || '').toLowerCase() + '|' + (color || '');
  const note = (material, color) => { const k = keyOf(material, color); if (!info.has(k)) { info.set(k, { material, color }); keys.push(k); } return k; };
  const bases = [], tris = [];
  for (const b of bodies) {
    const n = new Map();
    for (const c of b.colors) { const v = c ? c.toLowerCase() : ''; n.set(v, (n.get(v) || 0) + 1); }
    const base = [...n].sort((a, c) => c[1] - a[1])[0]?.[0] || '';
    bases.push(note(b.material, base));
    tris.push(b.colors.map((c) => note(b.material, c ? c.toLowerCase() : base)));
  }
  const slots = [], at = new Map();
  for (const k of keys) {
    const n = numbers?.[info.get(k).color];
    if (Number.isInteger(n) && n >= 1 && n <= MAX_SLOTS && !slots[n - 1]) { slots[n - 1] = k; at.set(k, n - 1); }
  }
  let free = 0;
  for (const k of keys) {
    if (at.has(k)) continue;
    while (slots[free]) free++;
    const i = Math.min(free, MAX_SLOTS - 1);
    slots[i] ||= k; at.set(k, i);
  }
  const list = Array.from({ length: slots.length }, (_, i) => {
    const e = info.get(slots[i] ?? keys[0]);
    const m = e?.material || null;
    return { material: m, color: slots[i] && e.color ? e.color : null, preset: { prusa: presetName(m, printer, 'prusa'), orca: presetName(m, printer, 'orca') }, type: filamentType(m) || 'PLA' };
  });
  return { list, objects: bases.map((k) => at.get(k)), tris: tris.map((t) => Int32Array.from(t, (k) => at.get(k))) };
}

const quoted = (s) => (/[\s;"\\]/.test(s) ? '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"' : s);

export function filamentKeys(list, { printer = null, nozzle = null } = {}) {
  const colors = list.map((f) => (f.color || NONE).toUpperCase()), types = list.map((f) => f.type);
  const ini = { filament_settings_id: list.map((f) => quoted(f.preset.prusa)).join(';'), filament_type: types.join(';'), filament_colour: colors.join(';') };
  const json = { filament_settings_id: list.map((f) => f.preset.orca), filament_type: types, filament_colour: colors };
  if (printer?.name) {
    const d = String(nozzle ?? printer.nozzle ?? printer.nozzles?.[0] ?? 0.4), id = printer.name + (printer.suffix ? ' ' + printer.suffix : '') + ' ' + d + ' nozzle';
    Object.assign(ini, { printer_settings_id: id, printer_model: printer.name, nozzle_diameter: d });
    Object.assign(json, { printer_settings_id: id, printer_model: printer.name, nozzle_diameter: [d] });
  }
  return { ini, json };
}
