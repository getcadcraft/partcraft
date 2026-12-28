/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — a reader: it returns numbers and names from the app's own saved files; the word for an unnamed sheet is handed in. */
/**
 * vault-facts.js — what a PartCraft file holds, for the Documents "Save file list…" (0.16 MW.1076, MW.1310). Small and read-only: it parses
 * the file as part.js toJSON / assembly.js toJSON write it today:
 *   a part      → objects = the steps of its history (features.length, the list the history panel shows)
 *   an assembly → objects = the placed parts (instances.length)
 *   sheets      → the sheets of every drawing in the file (the one on screen, `drawing`, and the others of `drawingSet`), in tab order;
 *                 a sheet's own name, else words.sheet(n); with several drawings each name starts with its drawing's name
 *   created, description → the file's own (0.16 MW.1490, file-info.js); a file without them gives empty cells, nothing is guessed
 *   plates      → the number of plates of the last downloaded print layout (part.print.plates, asm.print.plates) and their names as the
 *                 print window shows them (words.plate(n)); none downloaded → empty
 * A file it cannot read gives null (empty cells, counted).
 */
import { cleanCreated, cleanDescription, cleanPlates } from './file-info.js';
import { standardText } from './part-props.js';

const sheetsOfDrawing = (d, sheet) => (d && typeof d === 'object'
  ? [null, ...(Array.isArray(d.sheets) ? d.sheets : [])].map((s, i) => (typeof s?.name === 'string' && s.name ? s.name : sheet(i + 1))) : []);

const ownDescription = (j) => { try { return cleanDescription(standardText(j, 'description')); } catch { return ''; } };

export function vaultFacts(path, bytes, words = {}) {
  const sheet = words.sheet || ((n) => 'Sheet ' + n);
  const plate = words.plate || ((n) => 'Plate ' + n);
  const p = String(path).toLowerCase();
  const asm = p.endsWith('.partcraft-asm.json');
  if (!asm && !p.endsWith('.partcraft.json')) return null;
  let j;
  try { j = JSON.parse(typeof bytes === 'string' ? bytes : new TextDecoder().decode(bytes)); } catch { return null; }
  if (!j || typeof j !== 'object') return null;
  const list = asm ? j.instances : j.features;
  if (!Array.isArray(list)) return null;
  const set = Array.isArray(j.drawingSet?.list) && j.drawingSet.list.length > 1 ? j.drawingSet : null;
  const names = set
    ? set.list.flatMap((e, i) => sheetsOfDrawing(i === set.at ? j.drawing : e?.drawing, sheet).map((n) => String(e?.name || i + 1) + ': ' + n))
    : sheetsOfDrawing(j.drawing, sheet);
  const plates = cleanPlates(j.print?.plates);
  return { objects: list.length, sheets: names.length, sheetNames: names, created: cleanCreated(j.created),
    description: cleanDescription(j.description) || (asm ? '' : ownDescription(j)),   // else the part's own "Description" property
    plates: plates || '', plateNames: Array.from({ length: plates }, (_, i) => plate(i + 1)) };
}
