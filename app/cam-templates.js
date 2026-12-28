/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-templates.js — 0.16 MW.1757: Manufacture operations, or a whole setup, kept under a name for the next job. DOM-free
 * (Node imports it). A template is {name, packet}: the packet of cam-copy.js with nothing picked on a part left in it, so it
 * suits any part and is applied with cam-copy.js pasteOps (samePart false). Kept in this browser only, never in the part;
 * a template file carries one to another computer.
 */
import { readPacket, packetText } from './cam-copy.js';
import { t } from './i18n.js';

export const TEMPLATE_KEY = 'partcraft.camtemplates';
export const TEMPLATE_FORMAT = 'partcraft-cam-template';
export const TEMPLATE_MAX = 100;
export const TEMPLATE_BYTES = 2.5 * 1024 * 1024;   // a template file: a packet (2 MB) and its wrapping

const store = () => { try { return globalThis.localStorage || null; } catch { return null; } };
const copy = (v) => JSON.parse(JSON.stringify(v));
export const templateName = (s) => String(s || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80).trim();
const sameName = (a, b) => templateName(a).toLocaleLowerCase() === templateName(b).toLocaleLowerCase();

/** A packet with what was picked on its part taken out (faces, edges, sketches, tab, start and pin places). */
export function bare(packet) {
  const p = copy(packet);
  for (const o of p.ops) { o.geo = { faces: [], edges: [] }; delete o.params.tabAt; delete o.params.startAt; }
  if (p.setup?.sides) delete p.setup.sides.pins;
  return p;
}

/** A stored entry → {name, packet} or null when it cannot be read. */
function readEntry(e) {
  try {
    const name = templateName(e?.name);
    return name ? { name, packet: readPacket(copy(e.packet)) } : null;
  } catch { return null; }
}
/** The store as it lies: entries we cannot read stay in `all`, so writing back never drops them. */
function openStore(storage) {
  let raw = null;
  try { raw = storage && storage.getItem(TEMPLATE_KEY); } catch { return { all: [], broken: null }; }
  if (!raw) return { all: [], broken: null };
  try {
    const j = JSON.parse(raw);
    if (Array.isArray(j?.templates)) return { all: j.templates, broken: null };
  } catch { /* not JSON */ }
  return { all: [], broken: raw };
}
function writeStore(st, storage) {
  try {
    if (!storage) return false;
    if (st.broken !== null) storage.setItem(TEMPLATE_KEY + '.damaged', st.broken);   // keep what could not be read
    storage.setItem(TEMPLATE_KEY, JSON.stringify({ version: 1, templates: st.all }));
    return true;
  } catch { return false; }   // the browser's store is full, or switched off
}
const find = (all, name) => all.findIndex((e) => sameName(e?.name, name) && readEntry(e));

/** → {list [{name, packet}], damaged (something in the store could not be read)}; never throws. */
export function savedTemplates(storage = store()) {
  const st = openStore(storage), read = st.all.map(readEntry);
  return { list: read.filter(Boolean), damaged: st.broken !== null || read.some((e) => !e) };
}
/** → {ok, why: 'name'|'empty'|'exists'|'full'|'storage', name}; `replace` overwrites one of that name. A packet too big throws. */
export function saveTemplate(name, packet, storage = store(), { replace = false } = {}) {
  const n = templateName(name);
  if (!n) return { ok: false, why: 'name' };
  if (!packet.ops.length) return { ok: false, why: 'empty' };
  const kept = bare(packet);
  packetText(kept);   // the size limit of a packet
  const st = openStore(storage), at = find(st.all, n);
  if (at >= 0 && !replace) return { ok: false, why: 'exists', name: templateName(st.all[at].name) };
  if (at < 0 && st.all.length >= TEMPLATE_MAX) return { ok: false, why: 'full' };
  if (at >= 0) st.all[at] = { name: n, packet: kept }; else st.all.push({ name: n, packet: kept });
  return writeStore(st, storage) ? { ok: true, name: n } : { ok: false, why: 'storage' };
}
/** → {ok, why: 'name'|'gone'|'exists'|'storage', name} */
export function renameTemplate(from, to, storage = store()) {
  const n = templateName(to);
  if (!n) return { ok: false, why: 'name' };
  const st = openStore(storage), at = find(st.all, from), other = find(st.all, n);
  if (at < 0) return { ok: false, why: 'gone' };
  if (other >= 0 && other !== at) return { ok: false, why: 'exists', name: templateName(st.all[other].name) };
  st.all[at] = { ...st.all[at], name: n };
  return writeStore(st, storage) ? { ok: true, name: n } : { ok: false, why: 'storage' };
}
export function deleteTemplate(name, storage = store()) {
  const st = openStore(storage), at = find(st.all, name);
  if (at < 0) return false;
  st.all.splice(at, 1);
  return writeStore(st, storage);
}
/** One template as a file (JSON text). */
export function exportTemplate(entry) {
  return JSON.stringify({ format: TEMPLATE_FORMAT, version: 1, name: templateName(entry.name), packet: entry.packet }, null, 1) + '\n';
}
/**
 * A template file as a new template, named by the file's name field, else `fallback`; a taken name gets a number, so nothing
 * is overwritten. Throws a message for a file that is not one. → {ok, why: 'full'|'storage', name}
 */
export function importTemplate(src, fallback, storage = store()) {
  if (String(src).length > TEMPLATE_BYTES) throw new Error(t('mfg.copy.err.big'));
  let j;
  try { j = JSON.parse(src); } catch { throw new Error(t('mfg.tpl.err.file')); }
  if (!j || j.format !== TEMPLATE_FORMAT) throw new Error(t('mfg.tpl.err.file'));
  if (j.version !== 1) throw new Error(t('mfg.copy.err.version'));
  const packet = readPacket(j.packet);
  const base = templateName(j.name) || templateName(fallback) || 'Template';   // i18n-ignore: a name of last resort
  const have = openStore(storage).all;
  let name = base;
  for (let n = 2; have.some((e) => sameName(e?.name, name)); n++) name = base.slice(0, 72).trim() + ' (' + n + ')';
  return saveTemplate(name, packet, storage);
}
