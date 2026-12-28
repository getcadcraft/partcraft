/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-addon-rows.js (0.14 MW.520): rows an add-on puts in an assembly's parts list (api.assembly.partsList, partcraft-api.js). DOM-free.
 *
 *   addRowProvider(addonId, fn) → off()     fn({ data }) → [{ kind, key, name, description, qty, unit: 'pcs' | 'mm', length? (mm) }];
 *                                           data = what that add-on keeps in the assembly (asm.addonData[addonId]), or null
 *   addonRows(asm) → the rows of every provider, or none when the assembly's Harness rows box is off (asm.harnessRows === false)
 *   hasProviders()
 * A provider is add-on code run while the list is drawn: one that throws is left out and named in the console, and what it returns is
 * cleaned here (bounded, words as plain text).
 *
 *   listRows(asm, start) → the rows as the parts lists show them, numbered from start + 1; lengthText(mm, asm) words a length
 */
import * as PU from './part-units.js';
import { t } from './i18n.js';

const providers = new Map();

/** A length as the assembly's own unit writes it (millimeters where it has none of its own). */
export const lengthText = (mm, asm) => { if (!Number.isFinite(mm)) return ''; const u = asm?.sizeUnits; return u && u.unit !== 'mm' ? PU.label(mm, u) : Math.round(mm) + ' mm'; };
export const MAX_ADDON_ROWS = 500;
const words = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').slice(0, n);
const amount = (v, max) => (Number.isFinite(v) && v >= 0 && v <= max ? v : null);

export function addRowProvider(addon, fn) {
  if (typeof fn !== 'function') throw new Error('assembly.partsList: a function that returns rows');
  const entry = { fn };
  providers.set(addon, entry);
  return () => { if (providers.get(addon) === entry) providers.delete(addon); };
}
export const hasProviders = () => providers.size > 0;

export function addonRows(asm, { all = false } = {}) {
  if (!asm || (asm.harnessRows === false && !all)) return [];
  const out = [];
  for (const [addon, p] of providers) {
    try {
      const data = asm.addonData && Object.prototype.hasOwnProperty.call(asm.addonData, addon) ? asm.addonData[addon] : null;
      const rows = p.fn({ data: data === null ? null : JSON.parse(JSON.stringify(data)) });
      for (const r of (Array.isArray(rows) ? rows : []).slice(0, MAX_ADDON_ROWS - out.length)) {
        const qty = amount(Number(r?.qty), 1e9);
        if (!r || qty === null || !words(r.name, 200)) continue;
        const length = r.length === undefined ? null : amount(Number(r.length), 1e12);
        out.push({ addon, key: addon + ':' + words(r.key, 120), kind: words(r.kind, 40), name: words(r.name, 200), description: words(r.description, 400), qty, unit: r.unit === 'mm' ? 'mm' : 'pcs', ...(length === null ? {} : { length }) });
      }
    } catch (e) { console.warn('parts list: the add-on "' + addon + '" could not give its rows', e); }
  }
  return out;
}

/** The add-ons' rows shaped as parts-list rows (asm-ui.js, asm-parts-list.js). Item numbers go on after `start`. */
export function listRows(asm, start = 0) {
  return addonRows(asm).map((r, i) => ({ pid: 'h:' + r.key, key: 'h:' + r.key, harness: true, kind: t('mw520.kind.harness'), item: start + i + 1, qty: r.qty, number: '', name: r.name, description: r.description, supplier: '', material: '', density: null, volume: null, massEach: null, massTotal: null, length: r.length === undefined ? '' : lengthText(r.length, asm) }));
}
