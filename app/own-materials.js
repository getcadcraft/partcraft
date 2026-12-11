/* SPDX-License-Identifier: Apache-2.0 */
/**
 * own-materials.js — a person's own material cards (DOM-free): the card and its checks, the stress-strain table, the file
 * (JSON of our own, versioned, and CSV), and the list kept in this browser (localStorage "partcraft.materials").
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
export const partMaterial = (card) => { const c = readCard(card); return { name: c.name, density: c.density / 1000, card: c }; };

/* ---- the file ---- */
export const toJson = (cards) => JSON.stringify({ format: FORMAT, version: VERSION, materials: cards.map(readCard) }, null, 1);
const CSV_COLS = ['name', 'density', 'E', 'E2', 'use', 'nu', 'yield', 'tensile', 'k', 'cp', 'alpha', ...[...FIELDS, 'E2'].map((k) => 'src_' + k)];
const csvCell = (v) => { const s = v === undefined ? '' : String(v); return /[",\n\r]/.test(s) || /^[=+@-]/.test(s) && Number.isNaN(Number(s)) ? '"' + s.replace(/"/g, '""') + '"' : s; };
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
        const v = (r[i] ?? '').trim(); if (v === '') return;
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
