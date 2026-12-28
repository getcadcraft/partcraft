/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: labels and refusals go through t(); the rest are identifiers. */
/**
 * braille.js — 0.16 MW.1234: the braille feature's data (DOM-free; Node tests read it too). Uncontracted English braille: the cell table,
 * the layout of the dots and the file read are here; the solid is built by braille-mesh.js.
 *   braille { plane: PlaneRef (a flat face or a plane), at: [u, v] (the centre of the text block), angle (degrees, counter-clockwise seen
 *             from outside), text (lines; may name a parameter or a property of the part in braces, {Room}), dotDia, dotHeight,
 *             dotSpacing (between the dots of a cell), cellSpacing, lineSpacing (mm), plate (a backing plate under the cells),
 *             margin (mm round the dots), plateHeight (mm),
 *             grade ('2' = contracted; 'brf' = ready ASCII braille; absent = uncontracted), cells (grade '2' only: the lines of cells as
 *             translated), page (grade 'brf' only: the page that is made, from 1; absent = 1) }
 * ASCII braille (0.16 MW.1553): each character of the text is one cell of the North American ASCII braille table, nothing added, nothing
 * translated, no {name} filled in. A form feed starts a new page.
 * Contracted braille is not translated here: an add-on may register a translator (setBrailleTranslator). Its cells are kept in the feature,
 * so the part is built from them with or without the add-on (0.16 MW.1355).
 * A cell is two dots wide and three high: dots 1 2 3 down the left column, 4 5 6 down the right.
 */
import { registerParamField } from './params-part.js';
import { qrcodeText, usesNames } from './qrcode.js';   // the one {name} rule: a parameter's value, else a part property's
import { t } from './i18n.js';

export const BRAILLE_TEXT_MAX = 500;
export const BRAILLE_LINES_MAX = 20;
export const BRAILLE_CELLS_MAX = 2000;   // all lines together, for cells kept in the file
export const BRF_TEXT_MAX = 100000;      // all pages together
export const BRF_CELLS_PER_LINE = 40;    // a standard braille page
export const BRF_LINES_PER_PAGE = 25;

const cell = (s) => [...s].map(Number);
const LETTERS = {
  a: '1', b: '12', c: '14', d: '145', e: '15', f: '124', g: '1245', h: '125', i: '24', j: '245', k: '13', l: '123', m: '134', n: '1345',
  o: '135', p: '1234', q: '12345', r: '1235', s: '234', t: '2345', u: '136', v: '1236', w: '2456', x: '1346', y: '13456', z: '1356',
};
const DIGIT_LETTER = { 1: 'a', 2: 'b', 3: 'c', 4: 'd', 5: 'e', 6: 'f', 7: 'g', 8: 'h', 9: 'i', 0: 'j' };
/** Punctuation → [dots, the name of its language key]. */
const MARKS = { ',': ['2', 'comma'], ';': ['23', 'semicolon'], ':': ['25', 'colon'], '.': ['256', 'period'], '!': ['235', 'exclamation'], '?': ['236', 'question'], '\'': ['3', 'apostrophe'], '-': ['36', 'hyphen'] };
export const NUMBER_SIGN = cell('3456');
export const CAPITAL_SIGN = cell('6');
export const LETTER_SIGN = cell('56');
/** The Unicode braille block: six-dot cells are built as given; the rest of it has dots 7 or 8, which are not built. */
const BRAILLE_FIRST = 0x2800, BRAILLE_SIX_LAST = 0x283f, BRAILLE_LAST = 0x28ff;
const eightDot = (c) => c.codePointAt(0) > BRAILLE_SIX_LAST && c.codePointAt(0) <= BRAILLE_LAST;

/** The sentences that say which characters were refused (and why, for eight-dot cells). */
export const brailleRefusal = (refused) => t('braille.err.no_cell_given', { chars: refused.join(' ') })
  + (refused.some(eightDot) ? ' ' + t('braille.err.eight_dot', { chars: refused.filter(eightDot).join(' ') }) : '');

/**
 * → { lines: [[cell, …]], words: [[{ sign } | { ch } | { cell }, …]], refused: [character, …] }. A cell is a list of dot numbers ([] is a
 * space); words names each cell in the same order (a sign's key, the letter or digit, or the braille character itself). A six-dot braille
 * character (U+2800 to U+283F) is a cell given by the person: built as it is, with no sign added. Any character with no cell is in
 * refused, once.
 */
export function brailleCells(text) {
  const lines = [], words = [], refused = [];
  const src = String(text).normalize('NFC').replace(/\r\n?/g, '\n').replace(/\n+$/, '');
  for (const line of src.split('\n')) {
    const cells = [], names = [], chars = [...line];
    const put = (dots, name) => { cells.push(dots); names.push(name); };
    let number = false, after = false;   // in a number; the character before was a digit
    for (let i = 0; i < chars.length; i++) {
      const c = chars[i];
      const code = c.codePointAt(0);
      if (code >= BRAILLE_FIRST && code <= BRAILLE_SIX_LAST) {   // bit 0 is dot 1 … bit 5 is dot 6; ends a number, so no sign follows from it
        const dots = [1, 2, 3, 4, 5, 6].filter((n) => (code - BRAILLE_FIRST) & (1 << (n - 1)));
        put(dots, dots.length ? { cell: c } : { sign: 'space' });
        number = false; after = false;
        continue;
      }
      if (/^[0-9]$/.test(c)) {
        if (!number) { put([...NUMBER_SIGN], { sign: 'number' }); number = true; }
        put(cell(LETTERS[DIGIT_LETTER[c]]), { ch: c });
        after = true;
        continue;
      }
      if (number && (c === '.' || c === ',') && /^[0-9]$/.test(chars[i + 1] || '')) { put(cell(MARKS[c][0]), { sign: MARKS[c][1] }); after = false; continue; }
      number = false;
      if (/^[A-Za-z]$/.test(c)) {
        const low = c.toLowerCase();
        if (after && low <= 'j') put([...LETTER_SIGN], { sign: 'letter' });
        if (c !== low) put([...CAPITAL_SIGN], { sign: 'capital' });
        put(cell(LETTERS[low]), { ch: low });
      } else if (c === ' ') put([], { sign: 'space' });
      else if (Object.hasOwn(MARKS, c)) put(cell(MARKS[c][0]), { sign: MARKS[c][1] });
      else if (!refused.includes(c)) refused.push(c);
      after = false;
    }
    lines.push(cells); words.push(names);
  }
  return { lines, words, refused };
}

/** North American ASCII braille: the characters 32 to 95 in the order of their cells' dot patterns (bit 0 is dot 1 … bit 5 is dot 6). */
export const BRF_TABLE = ' A1B\'K2L@CIF/MSP"E3H9O6R^DJG>NTQ,*5<-U8V.%[$+X!&;:4\\0Z7(_?W]#Y)=';
/** The cell of one character, or null when it is not ASCII braille. The codes 96 to 126 read as the code 32 lower. */
export function brfCell(ch) {
  let code = ch.codePointAt(0);
  if (code >= 96 && code <= 126) code -= 32;
  if (code < 32 || code > 95) return null;
  const mask = BRF_TABLE.indexOf(String.fromCharCode(code));
  return [1, 2, 3, 4, 5, 6].filter((n) => mask & (1 << (n - 1)));
}

/**
 * → { pages: [[[cell, …] per line] per page], refused: [{ ch, page, line }] (from 1; each character once) }. Trailing spaces and the empty
 * lines at the end of a page are dropped, and so are empty pages at the end (a file may end with a form feed).
 */
export function brfPages(text) {
  const refused = [], seen = new Set();
  const pages = String(text).normalize('NFC').replace(/\r\n?/g, '\n').split('\f').map((page, p) => page.replace(/\n+$/, '').split('\n').map((line, j) => {
    const cells = [];
    for (const ch of line.replace(/ +$/, '')) {
      const c = brfCell(ch);
      if (c) cells.push(c);
      else if (!seen.has(ch)) { seen.add(ch); refused.push({ ch, page: p + 1, line: j + 1 }); }
    }
    return cells;
  }));
  const blank = (page) => page.every((l) => !l.length);
  while (pages.length > 1 && blank(pages.at(-1)) && !refused.some((r) => r.page === pages.length)) pages.pop();
  return { pages, refused };
}

/** The page that is made, from 0: the stored one, kept inside the pages there are. */
export const brfPage = (f, count) => Math.min(Math.max((f.page || 1) - 1, 0), count - 1);

/** The sentences that name the characters ASCII braille does not have. */
export function brfRefusal(refused, pages) {
  return refused.slice(0, 5).map(({ ch, page, line }) => {
    const code = ch.codePointAt(0);
    const name = ch === '\t' ? t('braille.word.tab') : code < 32 || code === 127 || /\s|\p{C}|\p{M}/u.test(ch) ? 'U+' + code.toString(16).toUpperCase().padStart(4, '0') : ch;
    return t(pages > 1 ? 'braille.err.brf_char_page' : 'braille.err.brf_char', { char: name, page, line });
  }).join(' ');
}

/** Whether `cells` is lines of cells a file or a translator may hold: each cell its raised dots 1 to 6, rising. */
export function goodCells(cells) {
  if (!Array.isArray(cells) || cells.length > BRAILLE_LINES_MAX) return false;
  let total = 0;
  return cells.every((line) => Array.isArray(line) && (total += line.length) <= BRAILLE_CELLS_MAX
    && line.every((c) => Array.isArray(c) && c.length <= 6 && c.every((d, i) => Number.isInteger(d) && d >= 1 && d <= 6 && (!i || d > c[i - 1]))));
}

/** The lines of cells a braille feature is built from. */
export function brailleLines(f) {
  if (f.grade === '2') return f.cells;
  if (f.grade !== 'brf') return brailleCells(f.text).lines;
  const { pages } = brfPages(f.text);
  return pages[brfPage(f, pages.length)];
}

// The one translator for contracted braille, set by an add-on: translate(text) → { ok, cells, why? } (or a promise of it).
let translator = null;
/** → off() */
export function setBrailleTranslator(fn) {
  if (typeof fn !== 'function') throw new Error('braille.translator: a function');   // i18n-ignore: an error for the add-on's developer
  translator = fn;
  return () => { if (translator === fn) translator = null; };
}
export const brailleTranslator = () => translator;

/** The text as contracted cells → { cells } or { why: the sentence that refuses it }. */
export async function brailleContract(text) {
  const src = String(text).normalize('NFC').replace(/\r\n?/g, '\n').replace(/\n+$/, '');
  if (!translator) return { why: t('braille.ui.need_addon') };
  if (usesNames(src)) return { why: t('braille.err.contract_names') };
  const long = { why: t('braille.err.too_long', { max: BRAILLE_TEXT_MAX, lines: BRAILLE_LINES_MAX }) };
  if (String(text).length > BRAILLE_TEXT_MAX || src.split('\n').length > BRAILLE_LINES_MAX) return long;
  let r;
  try { r = await translator(src); } catch (e) { console.warn('braille translator failed:', e); return { why: t('braille.err.contract_failed') }; }   // i18n-ignore
  if (!r?.ok) return { why: String(r?.why || t('braille.err.contract_failed')) };
  if (!goodCells(r.cells)) return { why: t('braille.err.contract_failed') };
  if (!r.cells.some((l) => l.some((c) => c.length))) return { why: t('braille.err.no_text') };
  return { cells: r.cells.map((l) => l.map((c) => [...c])) };
}

/** The sizes: default, the usual range [lo, hi] (outside it: a warning) and the limits a value is refused beyond. */
export const BRAILLE_SIZES = {
  dotDia: { d: 1.5, lo: 1.4, hi: 1.6, min: 0.2, max: 20 },
  dotHeight: { d: 0.5, lo: 0.3, hi: 0.9, min: 0.05, max: 10 },
  dotSpacing: { d: 2.5, lo: 2.3, hi: 2.6, min: 0.3, max: 30 },
  cellSpacing: { d: 6, lo: 6, hi: 7.6, min: 0.5, max: 100 },
  lineSpacing: { d: 10, lo: 10, hi: 11.5, min: 1, max: 200 },
};
export const BRAILLE_PLATE = { margin: { d: 3, min: 0, max: 100 }, plateHeight: { d: 0.6, min: 0.05, max: 100 } };
export const brailleDefaultSizes = () => Object.fromEntries(Object.entries(BRAILLE_SIZES).map(([k, v]) => [k, v.d]));

/**
 * Dot centres for the cells: x to the right and y down the lines, from the top left corner of the block (the box round the dot bases).
 * → { dots: [{ x, y, line, cell, dot }], width, height, longest (cells in the longest line) }
 */
export function brailleLayout(lines, sizes) {
  const { dotDia: d, dotSpacing: s, cellSpacing: cw, lineSpacing: lh } = sizes, dots = [];
  let longest = 0;
  lines.forEach((cells, j) => {
    longest = Math.max(longest, cells.length);
    cells.forEach((c, k) => {
      for (const n of c) dots.push({ x: d / 2 + k * cw + (n > 3 ? s : 0), y: d / 2 + j * lh + ((n - 1) % 3) * s, line: j, cell: k, dot: n });
    });
  });
  return { dots, width: longest ? (longest - 1) * cw + s + d : 0, height: lines.length ? (lines.length - 1) * lh + 2 * s + d : 0, longest };
}

/** The volume of one dome (a spherical cap) of base diameter d and height h. */
export const domeVolume = (d, h) => Math.PI * h * (3 * (d / 2) ** 2 + h * h) / 6;

/** The sizes outside their usual range: [{ key, lo, hi }]. */
export const brailleWarnings = (f) => Object.entries(BRAILLE_SIZES).filter(([k, v]) => f[k] < v.lo - 1e-9 || f[k] > v.hi + 1e-9).map(([k, v]) => ({ key: k, lo: v.lo, hi: v.hi }));

/** The one thing wrong with the values, as [language key, values, the whole message when it is more than the key's], or null (the face is tested at build time). */
export function brailleProblem(f) {
  const fin = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo - 1e-12 && v <= hi;
  if (typeof f.text !== 'string') return ['braille.err.no_text'];
  let c;
  if (f.grade === 'brf') {
    if (f.text.length > BRF_TEXT_MAX) return ['braille.err.brf_long', { max: BRF_TEXT_MAX }];
    const b = brfPages(f.text);
    if (b.refused.length) return ['braille.err.brf_char', {}, brfRefusal(b.refused, b.pages.length)];
    for (const [p, page] of b.pages.entries()) {
      const cells = page.reduce((a, l) => Math.max(a, l.length), 0);
      if (page.length > BRF_LINES_PER_PAGE || cells > BRF_CELLS_PER_LINE) return ['braille.err.brf_size', { page: p + 1, lines: page.length, cells, maxLines: BRF_LINES_PER_PAGE, maxCells: BRF_CELLS_PER_LINE }];
    }
    c = { lines: b.pages[brfPage(f, b.pages.length)] };
  } else {
    if (f.text.length > BRAILLE_TEXT_MAX || f.text.split('\n').length > BRAILLE_LINES_MAX) return ['braille.err.too_long', { max: BRAILLE_TEXT_MAX, lines: BRAILLE_LINES_MAX }];
    if (f.grade === '2' && !goodCells(f.cells)) return ['braille.err.contract_failed'];
    c = f.grade === '2' ? { lines: f.cells, refused: [] } : brailleCells(f.text);
    if (c.refused.length) return ['braille.err.no_cell_given', { chars: c.refused.join(' ') }, brailleRefusal(c.refused)];
  }
  if (!c.lines.some((l) => l.some((x) => x.length))) return ['braille.err.no_text'];
  for (const [k, v] of Object.entries({ ...BRAILLE_SIZES, ...BRAILLE_PLATE })) if (!fin(f[k], v.min, v.max)) return ['braille.err.size', { min: v.min, max: v.max, what: t('braille.field.' + k) }];
  if (!fin(f.angle, -3600, 3600)) return ['braille.err.angle'];
  if (f.dotDia >= Math.min(f.dotSpacing, f.cellSpacing - f.dotSpacing, f.lineSpacing - 2 * f.dotSpacing) - 0.05) return ['braille.err.touch'];
  return null;
}

export const BRAILLE_LABELS = { get braille() { return t('model.feature.braille'); } };
export const BRAILLE_BASE = { braille: 'Braille' };
export const BRAILLE_DEFAULTS = { braille: () => ({ plane: { kind: 'base', name: 'top' }, at: [0, 0], angle: 0, text: 'abc', ...brailleDefaultSizes(), plate: false, margin: BRAILLE_PLATE.margin.d, plateHeight: BRAILLE_PLATE.plateHeight.d }) };
const label = (key) => ({ get label() { return t('braille.field.' + key); } });
for (const [k, v] of Object.entries({ ...BRAILLE_SIZES, ...BRAILLE_PLATE })) registerParamField('braille', k, { ...label(k), kind: 'length', min: v.min, max: v.max });
registerParamField('braille', 'angle', { ...label('angle'), kind: 'angle', min: -3600, max: 3600 });

/** The text with each {name} filled in → { text, missing }. */
export const brailleText = qrcodeText;
export const brailleNamesUsed = (part) => part.features.some((f) => f.type === 'braille' && f.grade !== 'brf' && usesNames(f.text));

/** Read one braille feature from a file (untrusted); `c` is part.js's reader context. Throws Error with a plain message. */
export function readBraille(f, g, c) {
  const need = (ok) => { if (!ok) throw new Error(t('braille.file.bad', { name: g.name })); };
  const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  const brf = f.grade === 'brf';
  need(typeof f.text === 'string' && (brf ? f.text.length <= BRF_TEXT_MAX : f.text.length <= BRAILLE_TEXT_MAX && f.text.split('\n').length <= BRAILLE_LINES_MAX));
  need(!brf || f.page === undefined || (Number.isInteger(f.page) && f.page >= 1 && f.page <= BRF_TEXT_MAX));
  need(Array.isArray(f.at) && f.at.length === 2 && f.at.every((v) => num(v, -1e9, 1e9)) && num(f.angle, -3600, 3600) && typeof f.plate === 'boolean');
  for (const [k, v] of Object.entries({ ...BRAILLE_SIZES, ...BRAILLE_PLATE })) need(num(f[k], v.min, v.max));
  need(f.grade === undefined || f.grade === '1' || brf || (f.grade === '2' && goodCells(f.cells)));
  let plane;
  try { plane = c.readPlane(f.plane, c.ids, c.types); } catch (e) { throw new Error(t('braille.file.bad_plane', { name: g.name, problem: String(e.message).replace(/\.$/, '') })); }
  Object.assign(g, { plane, at: [...f.at], angle: f.angle, text: f.text, plate: f.plate });
  for (const k of Object.keys({ ...BRAILLE_SIZES, ...BRAILLE_PLATE })) g[k] = f[k];
  if (f.grade === '2') { g.grade = '2'; g.cells = f.cells.map((l) => l.map((c) => [...c])); }
  if (brf) { g.grade = 'brf'; if (f.page > 1) g.page = f.page; }
}

/** Feature ids a braille feature depends on: the face it stands on. */
export function brailleDeps(f, nameFeatures) {
  if (f.type !== 'braille' || f.plane?.kind !== 'face') return [];
  const d = new Set([f.plane.feature]);
  if (f.plane.name) nameFeatures(f.plane.name).forEach((x) => d.add(x));
  return [...d];
}

export const usesBraille = (part) => part.features.some((f) => f.type === 'braille');
export const usesBrfBraille = (part) => part.features.some((f) => f.type === 'braille' && f.grade === 'brf');   // 0.16 MW.1553
export const usesContractedBraille = (part) => part.features.some((f) => f.type === 'braille' && f.grade === '2');
