/* SPDX-License-Identifier: Apache-2.0 */
/**
 * host.js — the Safety and requirements add-on's adapter for PartCraft (copied from tools/safety/src/safety/hosts/partcraft.js by
 * tools/safety/sync.mjs). 0.12 EC.22.
 *
 * Where the safety file lives: IN THE PART FILE, as this add-on's own data (api.file, part.addonData.safety). Save, Open and the part's history
 * carry it; every change is one undo step and does not rebuild the solid. A PartCraft without api.file cannot keep it in the part: the panel
 * then keeps a copy in this browser only and says so.
 */
export function makeHost(api) {
  const t = api.t, has = !!(api.file && typeof api.file.get === 'function' && typeof api.file.set === 'function');
  return {
    id: 'partcraft',
    file: {
      kept: has, where: t(has ? 'safety.part.where' : 'safety.part.nofile'),
      load: () => (has ? api.file.get() : null),
      save: (value, label) => { if (has) api.file.set(value, label); },
      onChange: (fn) => (api.part && typeof api.part.onChange === 'function' ? api.part.onChange(() => fn()) : null),
    },
    notes: [], actions: [],
  };
}
