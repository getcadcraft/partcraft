/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — a reader: it returns numbers and names from the app's own saved files; no words for a person. */
/**
 * vault-facts.js — what a PartCraft file holds, for the Documents "Save file list…" (0.16 MW.1076). Small and read-only: it parses the
 * file as part.js toJSON / assembly.js toJSON write it today and counts two things:
 *   a part      → objects = the steps of its history (features.length, the list the history panel shows)
 *   an assembly → objects = the placed parts (instances.length)
 * A file it cannot read gives null (the list leaves the cells empty and counts it). No drawing file kind exists here, so sheets stay [].
 */
export function vaultFacts(path, bytes) {
  const p = String(path).toLowerCase();
  const asm = p.endsWith('.partcraft-asm.json');
  if (!asm && !p.endsWith('.partcraft.json')) return null;
  let j;
  try { j = JSON.parse(typeof bytes === 'string' ? bytes : new TextDecoder().decode(bytes)); } catch { return null; }
  if (!j || typeof j !== 'object') return null;
  const list = asm ? j.instances : j.features;
  if (!Array.isArray(list)) return null;
  return { objects: list.length, sheets: [] };
}
