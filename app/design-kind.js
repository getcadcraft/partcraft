/* SPDX-License-Identifier: Apache-2.0 */
/**
 * design-kind.js — 0.15 MW.392: whether a design is a part, an assembly, or a part with its assembly. DOM-free, no words.
 * The file holds `designKind: "both"` when the person chose Part and assembly; nothing else is written, so a part file is a
 * part and an assembly file an assembly by what they hold (older files and files of other programs the same way).
 *
 *   cleanKind(v)               'part' | 'assembly' | 'both' | null
 *   partKind(part)             'part' | 'both'            (a part file cannot be an assembly by itself)
 *   asmKind(asm)               'assembly' | 'both'
 *   mark(doc, kind)            sets or removes designKind on a part or an assembly; → true when it changed
 *   kindFromName(name)         from a PartCraft file name, or null
 *   readPrefs / writePrefs     New's last choice and "do not ask", in this browser
 *   noteKind / kindOfName      name → kind of the files opened or saved here (for the lists, which only know names)
 */
export const KINDS = ['part', 'assembly', 'both'];
export const PREFS_KEY = 'partcraft.newKind';
export const NAMES_KEY = 'partcraft.docKinds';
const MAX_NAMES = 200;

export const cleanKind = (v) => (KINDS.includes(v) ? v : null);
export const partKind = (part) => (part?.designKind === 'both' ? 'both' : 'part');
export const asmKind = (asm) => (asm?.designKind === 'both' ? 'both' : 'assembly');

export function mark(doc, kind) {
  const want = kind === 'both';
  if (!!doc.designKind === want) return false;
  if (want) doc.designKind = 'both'; else delete doc.designKind;
  return true;
}

export function kindFromName(name) {
  const n = String(name || '').toLowerCase();
  if (n.endsWith('.partcraft-asm.json') || n.endsWith('.sldasm')) return 'assembly';
  if (n.endsWith('.partcraft.json') || n.endsWith('.sldprt')) return 'part';
  return null;
}

const readJSON = (store, key) => { try { const v = JSON.parse(store.getItem(key) || 'null'); return v && typeof v === 'object' ? v : null; } catch { return null; } };
const writeJSON = (store, key, v) => { try { store.setItem(key, JSON.stringify(v)); } catch { /* private window: this visit only */ } };

export function readPrefs(store) {
  const v = readJSON(store, PREFS_KEY);
  return { kind: cleanKind(v?.kind) || 'part', ask: v?.ask !== false };
}
export const writePrefs = (store, prefs) => writeJSON(store, PREFS_KEY, { kind: cleanKind(prefs.kind) || 'part', ask: prefs.ask !== false });

const names = (store) => { const v = readJSON(store, NAMES_KEY); return Array.isArray(v) ? v.filter((x) => Array.isArray(x) && typeof x[0] === 'string' && cleanKind(x[1])) : []; };
export function noteKind(store, name, kind) {
  if (!name || !cleanKind(kind)) return;
  writeJSON(store, NAMES_KEY, [[String(name), kind], ...names(store).filter((x) => x[0] !== name)].slice(0, MAX_NAMES));
}
export const kindOfName = (store, name) => names(store).find((x) => x[0] === name)?.[1] || kindFromName(name);
