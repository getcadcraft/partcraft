/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-sysclip-ui.js — MW.1322: the browser side of sketch-sysclip.js. A sketch copy also goes to the system clipboard as DXF
 * text, and Paste in a sketch looks there for a newer drawing copy. A browser that refuses is said in words, never thrown.
 */
import { DRAWING_TYPE, MAX_JSON, MAX_TEXT, dxfTextOf, readSystem, chooseSystem, textMark } from './sketch-sysclip.js';
import { t } from './i18n.js';

const MARK_KEY = 'partcraft.clipboard.system';   // when this browser last copied in PartCraft, and what it wrote outside

export function makeSysClip() {
  let mark = null, saidRefused = false;
  const load = () => {
    try {
      const m = JSON.parse(localStorage.getItem(MARK_KEY) || 'null');
      return m && Number.isFinite(m.at) ? { at: m.at, wrote: typeof m.wrote === 'string' ? m.wrote.slice(0, 40) : '' } : null;
    } catch { return null; }
  };
  const save = (m) => { mark = m; try { localStorage.setItem(MARK_KEY, JSON.stringify(m)); } catch { /* this tab keeps it */ } };
  const current = () => load() || mark;

  /** Every PartCraft copy is noted (the newer of it and a drawing's copy is the one pasted). */
  function noteCopy() { save({ at: Date.now(), wrote: current()?.wrote || '' }); }

  /** Writes a sketch clip to the system clipboard (call inside the key or click). → '' or, once a session, the line that it was refused. */
  async function write(clip) {
    let text = '';
    try { text = dxfTextOf(clip); } catch { return ''; }
    if (!text || text.length > MAX_TEXT) return '';
    const at = Date.now();
    save({ at, wrote: textMark(text) });   // noted at once: a paste right after the copy already knows its own text
    try {
      const nav = navigator.clipboard;
      if (nav?.write && typeof ClipboardItem !== 'undefined') await nav.write([new ClipboardItem({ 'text/plain': new Blob([text], { type: 'text/plain' }) })]);
      else if (nav?.writeText) await nav.writeText(text);
      else throw new Error('no clipboard');
      return '';
    } catch {
      if (current()?.at === at) save({ at, wrote: '' });
      if (saidRefused) return '';
      saidRefused = true;
      return t('app.sysclip.write_refused');
    }
  }

  /** What the system clipboard holds of a drawing → { sys } (sys may be null) | { refused: true }. */
  async function read() {
    try {
      const nav = navigator.clipboard;
      const forms = { custom: '', svg: '', text: '' };
      const take = async (item, type, max) => { const b = await item.getType(type); return b.size > max ? '' : b.text(); };
      if (nav?.read) {
        for (const item of await nav.read()) {
          if (item.types.includes(DRAWING_TYPE)) forms.custom ||= await take(item, DRAWING_TYPE, MAX_JSON);
          if (item.types.includes('image/svg+xml')) forms.svg ||= await take(item, 'image/svg+xml', MAX_TEXT);
          if (item.types.includes('text/plain')) forms.text ||= await take(item, 'text/plain', MAX_TEXT);
        }
      } else if (nav?.readText) forms.text = await nav.readText();
      else return { refused: true };
      return { sys: readSystem(forms) };
    } catch { return { refused: true }; }
  }

  return { noteCopy, write, read, newer: (sys, own) => chooseSystem(sys, own, current()) };
}

/** "2 objects left out (text, dimension)", or ''. */
export function leftOutWords(left) {
  if (!left?.n) return '';
  return t('app.sysclip.left_out', { n: left.n, types: left.types.map((k) => t('app.sysclip.type.' + k)).join(', ') });
}
