/* SPDX-License-Identifier: Apache-2.0 */
/**
 * host.js — the Fields add-on's adapter for PartCraft (copied from tools/emfields/src/em-fields/hosts/partcraft.js by tools/emfields/sync.mjs).
 * The calculators need nothing from the part, so the adapter is only the app's status line. A host that can draw (a wire antenna in the
 * 3D view, a lens section as a sketch) adds that here, not in the panel.
 */
export function makeHost(api) {
  return { id: 'partcraft', status: (text) => { try { if (text) api.status(text); } catch { /* no status line */ } } };
}
