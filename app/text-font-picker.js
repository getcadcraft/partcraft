/* SPDX-License-Identifier: Apache-2.0 */
/**
 * text-font-picker.js — the font list of a sketch text (0.15 MW.655): the shared dropdown (draftkit/font-picker.js: search box, keyboard,
 * each name in its own face) with PartCraft's fonts: those that come with the app first, then this computer's once the person allows it.
 *   textFontPicker({ el, id, label, font, family, onPick, sample, keep, onClose })  → { root, isOpen(), refreshSample() }
 *   onPick({ font, family: '', file: '' }), onPick({ family }) or onPick({ file, fileName }) (MW.708: a font file the part keeps). sample() (MW.702) gives the text's words: each row writes them in its font;
 *   keep(node) is the words box, which leaves the list open so the rows can follow the typing.
 */
import { createFontPicker, setFontSources } from './draftkit/font-picker.js';
import { faceOf } from './draftkit/font-list.js';
import { FAMILIES, cleanFamily } from './sketch-text.js';
import { BUNDLED, fontFile, localFonts, canReadLocalFonts } from './text-font.js';
import { findFontFile, fromB64 } from './text-font-file.js';   // 0.15 MW.708
import { t } from './i18n.js';

const LOCAL = 'local:';
const FILE = 'file:';
const faces = new Set();
/** MW.708: the face a part's font file is shown in (made from its bytes once). */
function fileFace(e) {
  const name = 'PC file ' + e.id;
  if (!faces.has(e.id) && globalThis.FontFace && document.fonts) {
    faces.add(e.id);
    try { const face = new FontFace(name, fromB64(e.data)); document.fonts.add(face); face.load().catch(() => {}); } catch { /* the row then shows in the page's own face */ }
  }
  return `"${name}", sans-serif`;
}
const cssName = (k) => 'PC ' + BUNDLED[k].name;

let ready = false;
function setUp() {
  if (ready) return;
  ready = true;
  // the faces the bundled names are drawn in (the files the letters are made from)
  if (globalThis.FontFace && document.fonts) {
    for (const k of FAMILIES) {
      const face = new FontFace(cssName(k), `url("${BUNDLED[k].base}${fontFile(k, false, false)}")`);
      document.fonts.add(face);   // loaded when a row is drawn in it (there are many)
    }
  }
  if (canReadLocalFonts()) {
    setFontSources({ localFonts: async () => { const lc = await localFonts(); return lc.state === 'unsupported' ? null : lc.list; } });
  }
}

const bundledItem = (k) => ({ value: k, label: `${t('app.sketch.text.font.' + k)} (${BUNDLED[k].name})`, face: `"${cssName(k)}", sans-serif` });

export function textFontPicker({ el, id, label, font, family = '', file = '', fileName = '', files = [], onPick, sample, keep, onClose }) {
  setUp();
  const words = {   // the dropdown's own words, in PartCraft's language file
    'tstyle.fontpick.search.label': t('app.sketch.text.fontpick.search'), 'tstyle.fontpick.search.hint': t('app.sketch.text.fontpick.search'),
    'tstyle.fontpick.search.none': t('app.sketch.text.fontpick.none'), 'tstyle.fontpick.g.builtin': t('app.sketch.text.fontpick.bundled'),
    'tstyle.fontpick.g.system': t('app.sketch.text.fontpick.computer'), 'tstyle.fontpick.g.common': t('app.sketch.text.fontpick.files'), 'tstyle.fontpick.local': t('app.sketch.text.fontpick.show_computer'),
    'tstyle.fontpick.local.asking': t('app.sketch.text.fontpick.asking'), 'tstyle.fontpick.local.refused': t('app.sketch.text.fontpick.refused'),
  };
  const picker = createFontPicker({
    el, t: (k) => words[k] || '', id, label, value: file ? FILE + file : family ? LOCAL + family : font, builtinValue: 'sans', other: false,
    sample, keep, onClose,
    groups: (system) => [
      { key: 'builtin', items: FAMILIES.map(bundledItem) },
      { key: 'common', items: files.map((e) => ({ value: FILE + e.id, label: e.name, face: fileFace(e) })) },   // MW.708: the part's font files
      { key: 'system', items: [...new Set(system.map(cleanFamily).filter(Boolean))].map((f) => ({ value: LOCAL + f, label: f, face: faceOf(f) })) },
    ].filter((g) => g.items.length),
    describe: (v) => {
      if (v.startsWith(FILE)) { const e = findFontFile(v.slice(FILE.length)); return { text: e ? e.name : fileName, face: e ? fileFace(e) : '' }; }
      if (v.startsWith(LOCAL)) return { text: v.slice(LOCAL.length), face: faceOf(v.slice(LOCAL.length)) };
      const it = bundledItem(FAMILIES.includes(v) ? v : 'sans');
      return { text: it.label, face: it.face };
    },
    onPick: (v) => onPick(v.startsWith(FILE) ? { file: v.slice(FILE.length), fileName: findFontFile(v.slice(FILE.length))?.name || '', family: '' }
      : v.startsWith(LOCAL) ? { family: v.slice(LOCAL.length), file: '' } : { font: v, family: '', file: '' }),
  });
  picker.root.classList.add('pc-text-font');
  return picker;
}
