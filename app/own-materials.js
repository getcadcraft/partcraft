/* SPDX-License-Identifier: Apache-2.0 */
/**
 * own-materials.js — a person's own material cards (DOM-free): the card and its checks, the stress-strain table, the file
 * (JSON of our own, versioned, and CSV), and the list kept in this browser (localStorage "partcraft.materials").
 *
 * Cards are also kept as library files in a folder the person picks (the end of this file).
 *
 * A card: { name, density kg/m³, E MPa, E2? MPa (across), use? 'along'|'across', nu, yield MPa, tensile? MPa, curve? [[strain %, stress MPa]…],
 *   k?, cp?, alpha?, src? { <field>: free text } }. Checks are the limits of materials.js (CARD_LIMITS); a value out of range throws a
 * message that names the range. A card is a copy once a part or study uses it: the part file keeps it (part.material.card).
 * The studies stay linear and isotropic: studyMaterial() gives them one E (the picked direction); the curve and tensile strength are kept.
 */
import { t } from './i18n.js';
import { CARD_LIMITS as L } from './materials.js';

export const FORMAT = 'partcraft-materials', VERSION = 1, STORE_KEY = 'partcraft.materials', MAX_POINTS = 200, MAX_CARDS = 200;
const FIELDS = ['density', 'E', 'nu', 'yield', 'tensile', 'k', 'cp', 'alpha'];
const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
const fmtN = (v) => String(Number(v.toPrecision(6)));

/** One number within its limits, or a message naming the range. */
function num(v, key, what = key) {
  const [lo, hi, unit] = L[key];
  if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) throw new Error(t('mat.own.range', { what: t('mat.own.f.' + String(what).toLowerCase()), lo: fmtN(lo), hi: fmtN(hi), unit }));
  return v;
}

/** A pasted or typed table → [[strain %, stress MPa]…] or throws. Tab, semicolon, spaces or one comma between the two values; a decimal comma is read when
 *  the line has a tab, semicolon or space between the values. Lines starting with a letter (a header) are skipped. */
export function parseCurve(text) {
  const pts = [];
  for (const raw of String(text ?? '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || /^[A-Za-z#"]/.test(line)) continue;
    let parts;
    if (/[\t;]/.test(line)) parts = line.split(/[\t;]+/);
    else if (/\s/.test(line)) parts = line.split(/\s+/);
    else parts = line.split(',');
    parts = parts.map((p) => p.trim()).filter((p) => p !== '');
    if (parts.length !== 2) throw new Error(t('mat.own.curve.line', { line: clean(line, 40) }));
    const [a, b] = parts.map((p) => (/^[+-]?\d+([.,]\d+)?([eE][+-]?\d+)?$/.test(p) ? Number(p.replace(',', '.')) : NaN));
    pts.push([a, b]);
  }
  return checkCurve(pts);
}
export function checkCurve(pts) {
  if (!Array.isArray(pts) || pts.length < 2 || pts.length > MAX_POINTS) throw new Error(t('mat.own.curve.count', { max: MAX_POINTS }));
  let last = -1;
  const out = pts.map((p) => {
    if (!Array.isArray(p) || p.length !== 2) throw new Error(t('mat.own.curve.count', { max: MAX_POINTS }));
    const s = num(p[0], 'strain', 'strain'), y = num(p[1], 'stress', 'stress');
    if (s <= last) throw new Error(t('mat.own.curve.order'));
    last = s; return [s, y];
  });
  return out;
}
export const curveText = (curve) => (curve || []).map(([s, y]) => `${s}\t${y}`).join('\n');

/** A card from untrusted input (a form, a file, the kept list, a part file) → a clean card or throws. */
export function readCard(c) {
  if (!c || typeof c !== 'object' || Array.isArray(c)) throw new Error(t('mat.own.bad_card'));
  const name = clean(c.name, 60);
  if (!name) throw new Error(t('mat.own.no_name'));
  const out = { name, density: num(c.density, 'density'), E: num(c.E, 'E'), nu: num(c.nu, 'nu'), yield: num(c.yield, 'yield') };
  const has = (v) => v !== undefined && v !== null && v !== '';
  if (has(c.E2)) { out.E2 = num(c.E2, 'E', 'E2'); out.use = c.use === 'across' ? 'across' : 'along'; }
  if (has(c.tensile)) out.tensile = num(c.tensile, 'tensile');
  for (const k of ['k', 'cp', 'alpha']) if (has(c[k])) out[k] = num(c[k], k);
  if (Array.isArray(c.curve) && c.curve.length) out.curve = checkCurve(c.curve);
  if (c.src && typeof c.src === 'object') {
    const src = {};
    for (const k of [...FIELDS, 'E2', 'curve']) { const v = clean(c.src[k], 300); if (v) src[k] = v; }
    if (Object.keys(src).length) out.src = src;
  }
  return out;
}

/** The E the studies use. */
export const studiedE = (card) => (card.E2 !== undefined && card.use === 'across' ? card.E2 : card.E);
/** The line the report carries when two stiffness values exist, else ''. */
export const studiedNote = (card) => (card.E2 !== undefined ? t('mat.own.studied', { dir: t('mat.own.dir.' + (card.use === 'across' ? 'across' : 'along')), E: fmtN(studiedE(card)) }) : '');
/** The sources, as one line for the report: "density: x; E: y". */
export const sourcesText = (card) => Object.entries(card.src || {}).map(([k, v]) => `${t('mat.own.f.' + k.toLowerCase())}: ${v}`).join('; ');

/** What a study takes (materials.js's custom shape, plus the notes the report prints). */
export function studyMaterial(card) {
  const c = readCard(card);
  const m = { name: c.name, E: studiedE(c), nu: c.nu, density: c.density, yield: c.yield };
  for (const k of ['k', 'cp', 'alpha', 'tensile']) if (c[k] !== undefined) m[k] = c[k];
  const src = sourcesText(c), note = studiedNote(c);
  if (src) m.sources = src.slice(0, 600);
  if (note) m.studied = note;
  return m;
}
/** What the part stores as its material: { name, density g/cm³, card }. */
export const partMaterial = (card, lib = null) => { const c = readCard(card); return { name: c.name, density: c.density / 1000, card: c, ...(lib ? { lib } : {}) }; };

/* ---- a copy that is out of date (0.16 MW.1273) ----
 * A part or a body keeps a copy of its card ({ name, density, card, lib?: the library's file name, kept?: stamp }). The card it came from is
 * the one of the same name in that library, or in this browser's list when it has no library. No such card (deleted, renamed, the folder not
 * open) is not "out of date". `kept` is the stamp of the newer card the person chose to leave: no mark until the card changes again. */
export function cardStamp(card) {
  let h = 0xcbf29ce484222325n;
  for (const ch of JSON.stringify(readCard(card))) h = BigInt.asUintN(64, (h ^ BigInt(ch.codePointAt(0))) * 0x100000001b3n);
  return h.toString(16);
}
/** The card as it is now when the material's copy is out of date, else null. */
export function newerCard(material, cards = loadCards(), libs = shelf.libs) {
  const own = material?.card;
  if (!own) return null;
  const is = JSON.stringify(own), equal = (c) => JSON.stringify(c) === is;
  const pool = material.lib ? libs.filter((l) => l.file === material.lib).flatMap((l) => l.cards) : cards;
  const named = pool.filter((c) => sameName(c.name, own.name));
  if (!named.length || named.some(equal) || (!material.lib && libs.some((l) => l.cards.some(equal)))) return null;
  return cardStamp(named[0]) === material.kept ? null : named[0];
}
/** The bodies with a material of their own whose card has changed → [{ id, card: the card now }]. */
export const staleBodyCards = (part, { cards = loadCards(), libs = shelf.libs } = {}) =>
  Object.entries(part?.bodyInfo || {}).flatMap(([id, e]) => { const card = newerCard(e.material, cards, libs); return card ? [{ id, card }] : []; });
/** The material after Update (the card now) and after Keep (the copy stays, the newer card is noted). */
export const updatedMaterial = (material, card) => partMaterial(card, material.lib);
export const keptMaterial = (material, card) => ({ ...material, kept: cardStamp(card) });

/* ---- the file ---- */
export const toJson = (cards) => JSON.stringify({ format: FORMAT, version: VERSION, materials: cards.map(readCard) }, null, 1);
const CSV_COLS = ['name', 'density', 'E', 'E2', 'use', 'nu', 'yield', 'tensile', 'k', 'cp', 'alpha', ...[...FIELDS, 'E2'].map((k) => 'src_' + k)];
const csvCell = (v) => { let s = v === undefined ? '' : String(v); if (/^'*[=+\-@\t\r]/.test(s) && !/^-?\d+([.,]\d+)?([eE][+-]?\d+)?$/.test(s)) s = "'" + s; return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const unguard = (s) => s.replace(/^'(?='*[=+\-@\t\r])/, '');   // the ' toCsv puts before a formula character
export function toCsv(cards) {
  const rows = cards.map(readCard).map((c) => CSV_COLS.map((k) => csvCell(k.startsWith('src_') ? c.src?.[k.slice(4)] : c[k])).join(','));
  return [CSV_COLS.join(','), ...rows].join('\r\n') + '\r\n';
}
function csvRows(text) {
  const rows = []; let row = [], cell = '', q = false;
  const s = String(text).replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) { if (ch === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && s[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some((x) => x !== '')) rows.push(row); row = []; }
    else cell += ch;
  }
  row.push(cell); if (row.some((x) => x !== '')) rows.push(row);
  return rows;
}
/** A file's text (JSON or CSV) → { cards, refused: [{ name, why }] }. A whole-file problem throws. */
export function readFile(text) {
  const txt = String(text ?? '');
  let raw;
  if (/^\s*[{[]/.test(txt)) {
    let j; try { j = JSON.parse(txt); } catch { throw new Error(t('mat.own.file.bad')); }
    if (!j || j.format !== FORMAT || !Array.isArray(j.materials)) throw new Error(t('mat.own.file.bad'));
    if (!Number.isInteger(j.version) || j.version > VERSION) throw new Error(t('mat.own.file.newer'));
    raw = j.materials;
  } else {
    const rows = csvRows(txt);
    if (rows.length < 2 || !rows[0].includes('name')) throw new Error(t('mat.own.file.bad'));
    const head = rows[0].map((h) => h.trim());
    raw = rows.slice(1).map((r) => {
      const c = { src: {} };
      head.forEach((h, i) => {
        const v = unguard(r[i] ?? '').trim(); if (v === '') return;
        if (h.startsWith('src_')) c.src[h.slice(4)] = v;
        else if (h === 'name' || h === 'use') c[h] = v;
        else c[h] = /^[+-]?\d+([.,]\d+)?([eE][+-]?\d+)?$/.test(v) ? Number(v.replace(',', '.')) : NaN;
      });
      return c;
    });
  }
  if (raw.length > MAX_CARDS) throw new Error(t('mat.own.file.many', { max: MAX_CARDS }));
  const cards = [], refused = [];
  raw.forEach((c, i) => { try { cards.push(readCard(c)); } catch (e) { refused.push({ name: clean(c && c.name, 60) || '#' + (i + 1), why: e.message }); } });
  return { cards, refused };
}

/* ---- the list kept in this browser ---- */
const store = () => { try { return globalThis.localStorage || null; } catch { return null; } };
export function loadCards(storage = store()) {
  try { const j = JSON.parse(storage.getItem(STORE_KEY) || '[]'); return (Array.isArray(j) ? j : []).slice(0, MAX_CARDS).flatMap((c) => { try { return [readCard(c)]; } catch { return []; } }); } catch { return []; }
}
export function saveCards(cards, storage = store()) { try { storage.setItem(STORE_KEY, JSON.stringify(cards)); return true; } catch { return false; } }
export const sameName = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** Put a card in the list (replacing the one of the same name, or `was`). → the new list. */
export function putCard(cards, card, was = null) {
  const i = cards.findIndex((c) => sameName(c.name, was ?? card.name));
  return i >= 0 ? cards.map((c, j) => (j === i ? card : c)) : [...cards, card];
}

/* ---- material libraries in a folder the person picks (MW.777) ----
 * A library is one `.json` file of the format above at the top of the folder; its name is the file's name. Several folders can be on the
 * shelf at once (MW.804); a library is known by `key` (folder id / file name), so equal names in two folders stay apart. The folder is a host.js
 * HostFolder ({name, list, read, write}). A file that is not a library is skipped and counted, and never written. A card the checks
 * refuse stays in its file exactly as it is: it is written back with every save. Before a write the file is read again; if it is not
 * what the person was looking at, `ask('changed' | 'broken' | 'gone')` decides, and a yes puts the one change into the file as it is now. */
export const LIB_MAX_FILES = 200, LIB_MAX_BYTES = 2000000;
/** The open folders [{ id, folder, label, skipped }], their libraries [{ key, dir, at, file, name, cards, kept, text }] (`dir` the folder's id,
 *  `at` its label), how many .json files were skipped in all, and the library a card was last picked from. */
export const shelf = { folders: [], libs: [], skipped: 0, picked: null };
const libName = (file) => file.replace(/\.json$/i, '');
const byName = (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });

/** A file's text → { cards, kept: [entries the checks refuse] } or null when it is not a library of this version. */
export function readLibrary(text) {
  let j; try { j = JSON.parse(String(text).replace(/^﻿/, '')); } catch { return null; }
  if (!j || j.format !== FORMAT || !Array.isArray(j.materials) || !Number.isInteger(j.version) || j.version > VERSION || j.materials.length > MAX_CARDS) return null;
  const cards = [], kept = [];
  for (const c of j.materials) { try { cards.push(readCard(c)); } catch { kept.push(c); } }
  return { cards, kept };
}
export const libraryJson = (cards, kept = []) => JSON.stringify({ format: FORMAT, version: VERSION, materials: [...cards.map(readCard), ...kept] }, null, 1);
/** A typed library name → its file name, or null when nothing usable is left of it. */
export function libraryFile(name) {
  const s = clean(String(name ?? '').replace(/[\\/:*?"<>|]/g, ' '), 60).replace(/\.json$/i, '').replace(/^[.\s]+|[.\s]+$/g, '');
  return s ? s + '.json' : null;
}
const topFiles = async (folder) => (await folder.list({ depth: 0 })).filter((f) => !f.includes('/'));
const decode = async (folder, file) => new TextDecoder('utf-8', { ignoreBOM: true }).decode(await folder.read(file));
/** The file's text now, or null when it is no longer in the folder. */
export const fileText = async (folder, file) => ((await topFiles(folder)).includes(file) ? decode(folder, file) : null);

export async function scanFolder(folder) {
  const files = (await topFiles(folder)).filter((f) => /\.json$/i.test(f));
  const libs = [];
  let skipped = Math.max(0, files.length - LIB_MAX_FILES);
  for (const file of files.slice(0, LIB_MAX_FILES)) {
    let lib = null, text = '';
    try { const bytes = await folder.read(file); if (bytes.length <= LIB_MAX_BYTES) { text = new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes); lib = readLibrary(text); } } catch { lib = null; }
    if (lib) libs.push({ file, name: libName(file), ...lib, text }); else skipped++;
  }
  return { libs: libs.sort(byName), skipped };
}
/** A folder's name as the list shows it: the name, or "name (2)" when a folder of that name is there already. */
export function freeLabel(name, taken) {
  let label = name;
  for (let n = 2; taken.includes(label); n++) label = `${name} (${n})`;
  return label;
}
export const shelfDir = (id) => shelf.folders.find((d) => d.id === id) || null;
const dirOf = (folder) => shelf.folders.find((d) => d.folder === folder) || null;
const recount = () => { shelf.skipped = shelf.folders.reduce((n, d) => n + d.skipped, 0); };
/** The folder's place on the shelf, made (or its handle replaced, for the same id) when needed. */
function placeDir(folder, id, label) {
  let d = id === undefined ? dirOf(folder) : shelfDir(id);
  if (!d) {
    d = { id: id ?? Math.max(0, ...shelf.folders.map((x) => x.id)) + 1, folder, label: label ?? freeLabel(folder.name, shelf.folders.map((x) => x.label)), skipped: 0 };
    shelf.folders = [...shelf.folders, d].sort((a, b) => a.id - b.id);
  }
  d.folder = folder;
  return d;
}
const asLib = (d, lib) => ({ ...lib, dir: d.id, at: d.label, key: d.id + '/' + lib.file });
const inOrder = (a, b) => a.dir - b.dir || byName(a, b);
/** Read a folder and put it on the shelf beside the others (`id`, `label`: the ones it is remembered under). A folder already there is read afresh. */
export async function openShelf(folder, { id, label } = {}) {
  const found = await scanFolder(folder);
  const d = placeDir(folder, id, label);
  d.skipped = found.skipped;
  shelf.libs = [...shelf.libs.filter((l) => l.dir !== d.id), ...found.libs.map((l) => asLib(d, l))].sort(inOrder);
  recount();
  return d;
}
/** Take a folder off the shelf. Nothing on disk is touched. */
export function dropFolder(id) {
  shelf.folders = shelf.folders.filter((d) => d.id !== id);
  shelf.libs = shelf.libs.filter((l) => l.dir !== id);
  recount();
}
export const shelfLib = (key) => shelf.libs.find((l) => l.key === key) || null;
/** What a library is headed by: its name, and its folder's when more than one folder is open. */
export const libTitle = (l) => (shelf.folders.length > 1 ? t('mat.lib.head', { lib: l.name, folder: l.at }) : l.name);
/** A library file as a message names it: with its folder when more than one is open. */
export const fileTitle = (l) => (shelf.folders.length > 1 ? l.at + '/' + l.file : l.file);
const putLib = (folder, lib) => { const l = asLib(placeDir(folder), lib); shelf.libs = [...shelf.libs.filter((x) => x.key !== l.key), l].sort(inOrder); return l; };

export async function createLibrary(folder, name) {
  const file = libraryFile(name);
  if (!file) throw new Error(t('mat.lib.no_name'));
  if ((await topFiles(folder)).some((f) => sameName(f, file))) throw new Error(t('mat.lib.taken', { file }));
  const text = libraryJson([]);
  await folder.write(file, text);
  return putLib(folder, { file, name: libName(file), cards: [], kept: [], text });
}

/** Write one change into a library: a card put (`was` = the name it replaces, null for a new one) or `remove`d by name.
 *  `seen` = the file's text the person's change was made from. → { ok, lib } (ok false: they chose to leave the file as it is). */
export async function writeLibrary(folder, file, { card = null, was = null, remove = null, seen, ask }) {
  const now = await fileText(folder, file);
  const read = now === null ? null : readLibrary(now);
  if (now !== seen) {
    const yes = await ask(now === null ? 'gone' : read ? 'changed' : 'broken');
    if (!yes) {
      if (read) return { ok: false, lib: putLib(folder, { file, name: libName(file), ...read, text: now }) };
      shelf.libs = shelf.libs.filter((l) => !(l.file === file && l.dir === dirOf(folder)?.id));
      return { ok: false, lib: null };
    }
  }
  const base = read || readLibrary(seen) || { cards: [], kept: [] };
  let cards;
  if (remove !== null) cards = base.cards.filter((c) => !sameName(c.name, remove));
  else {
    if (base.cards.some((c) => sameName(c.name, card.name) && !(was && sameName(c.name, was)))) throw new Error(t('mat.own.name_taken', { name: card.name }));
    cards = putCard(base.cards, card, was);
  }
  if (cards.length + base.kept.length > MAX_CARDS) throw new Error(t('mat.own.file.many', { max: MAX_CARDS }));
  const text = libraryJson(cards, base.kept);
  await folder.write(file, text);
  return { ok: true, lib: putLib(folder, { file, name: libName(file), cards, kept: base.kept, text }) };
}

/* the entry in the library a card was last picked from comes first, so two equal cards stay where they were taken */
const firstPicked = (list) => list.find((x) => x.lib && x.lib === shelf.picked) || list[0];
/** Where a part's card is among the person's cards: { lib: null | library key, i } — the same values first, else (this browser's list only,
 *  where a name is one card) the same name; null if neither. A folder card of the same name with other values is another card. */
export function findCard(own, cards, libs = shelf.libs) {
  if (!own) return null;
  const mine = cards.map((c, i) => ({ lib: null, i, c }));
  const want = JSON.stringify(own);
  const hit = firstPicked([...mine, ...libs.flatMap((l) => l.cards.map((c, i) => ({ lib: l.key, i, c })))].filter((x) => JSON.stringify(x.c) === want))
    || mine.find((x) => x.c.name === own.name);
  return hit ? { lib: hit.lib, i: hit.i } : null;
}
/** Does a study's material carry this card's values? */
export function studyMatches(mat, card) {
  const m = studyMaterial(card);
  return ['name', 'E', 'nu', 'density', 'yield'].every((k) => m[k] === mat[k]);
}
/** The folder card a study's material was taken from: { lib, i } or null. */
export function findStudyCard(mat, libs = shelf.libs) {
  const hit = firstPicked(libs.flatMap((l) => l.cards.map((c, i) => ({ lib: l.key, i, c }))).filter((x) => studyMatches(mat, x.c)));
  return hit ? { lib: hit.lib, i: hit.i } : null;
}
