/* SPDX-License-Identifier: Apache-2.0 */
/**
 * heal-engines.js — 0.16 MW.1187: the small registry of repair engines Heal can use. The seam for a second engine (an add-on registers its own).
 *   addHealer({ id, label, available(), heal(input, opts) })   label: a word key or a plain name; heal(input, opts) → the shape healFaces returns
 *   healers()  → the registered healers (in order of registration)
 *   usable()   → those whose available() is true: the Heal form shows an Engine choice only when more than one is usable (nothing shows today)
 * This row registers `own` (cc-nurbs heal.js: our own routine, always there).
 */
const list = [];
export function addHealer(h) {
  if (!h || typeof h.id !== 'string' || typeof h.heal !== 'function') throw new Error('healer: id and heal() are needed');   // i18n-ignore: a developer message
  const i = list.findIndex((x) => x.id === h.id);
  const entry = { id: h.id, label: h.label || h.id, available: typeof h.available === 'function' ? h.available : () => true, heal: h.heal };
  if (i >= 0) list[i] = entry; else list.push(entry);
  return entry;
}
export const healers = () => list.slice();
export const usable = () => list.filter((h) => { try { return !!h.available(); } catch { return false; } });
export const healerById = (id) => list.find((h) => h.id === id) || null;

addHealer({
  id: 'own', label: 'app.heal.exact.engine_own',
  available: () => true,
  heal: async (items, opts) => { const N = await import('./nurbs/index.js'); return N.heal.healFaces(items, opts); },
});
