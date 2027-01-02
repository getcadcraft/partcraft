#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-inventor-frames.mjs — MW.953: the tolerance frames and datum letters an Inventor part (.ipt) draws are read and
 * listed in words. Before, the Open report only counted them as not read. The file is NIST's public test part CTC-01
 * (fixtures/convert-wire-13); the forms that part does not have are text records written here in the layout of its own.
 *   node bin/test-partcraft-inventor-frames.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEV = pathToFileURL(path.join(REPO, 'public_html/assets/apps/partcraft/dev/')).href;
const I = await import(DEV + 'native-pmi/inventor.js');
const PMI = await import(DEV + 'part-pmi.js');
const { importNativePmi } = await import(DEV + 'pmi-ui.js');
const { newReport } = await import(DEV + 'open-report.js');
const I18N = await import(DEV + 'i18n.js'), { t } = I18N;
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(path.join(REPO, 'public_html/assets/apps/partcraft/dev/lang/en.json'), 'utf8')) });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) pass++; else { fail++; console.log('  FAIL ' + m + (d ? ' - ' + d : '')); } };
const same = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m, JSON.stringify(a));

// ---- the real file, as File > Open hands it over: no face to put anything on, so everything is listed
const bytes = new Uint8Array(fs.readFileSync(path.join(REPO, 'fixtures/convert-wire-13/INV_nist_ctc_01_asme1_2021.ipt')));
const part = { annotations: [] }, report = newReport({ format: 'Inventor' });
const said = await importNativePmi({ part, regen: { faces: [] }, bytes, module: 'inventor', report, t });
const FRAMES = ['Flatness 0.2', 'Perpendicularity 1.5 | A', 'Profile of a surface 0.5 | A', 'Profile of a surface 1.25 | A | B | C', 'Position 0.75 | A | B | C', 'Position 0.75 | A | B | C'];
const DIMS = ['⌀20 +0.05/-0.1', '60° ±0.5', '⌀25 ±0.15', '⌀35 34.8 … 35.2', '⌀20 +0.1/-0.05', '⌀35 +0/-0.2', '⌀35 +0.2/-0'];
same(part.pmi.list, [...DIMS, 'Datum A', 'Datum B', 'Datum C', ...FRAMES], 'the seven dimensions as before, then the three datums and the six frames in words');
same(part.pmi.left, [{ code: 'nofit', n: 7 }], 'nothing is counted as not read but the faces of the dimensions');
ok(/Tolerance frames listed: 6\. Datums listed: 3\./.test(said), 'the status line counts them', said);
ok(!/not read from this format|tolerance frames: 4|datum flags/.test(said) && /are on no face/.test(said), 'and no longer says they are not read, only that they are on no face', said);
ok(report.items.some((x) => /Tolerance frames listed: 6/.test(x.text)), 'the Open report says the same', JSON.stringify(report.items));
same(PMI.cleanPmi(JSON.parse(JSON.stringify(part.pmi))).list, part.pmi.list, 'the list is kept with the part file');

const got = await I.readInventorPmi(bytes);
same([got.gtol, got.datums, got.unread, got.dims.length], [4, 2, 0, 7], 'what was read before is read as before');

// ---- forms this part does not draw
if (!I.parseFrames) { ok(false, 'this version reads no frames'); } else {
  const SYM = 2, TXT = 1;
  /** One text record: tag, group, text, place, direction, font. */
  const record = (group, text, x, font, y = 0) => {
    const b = new Uint8Array(34 + 2 * text.length + 60), v = new DataView(b.buffer), e = 34 + 2 * text.length;
    v.setUint32(0, 0x12b, true); v.setUint32(4, 7, true); v.setUint32(22, group, true); v.setUint32(30, text.length, true);
    for (let k = 0; k < text.length; k++) v.setUint16(34 + 2 * k, text.charCodeAt(k), true);
    v.setFloat64(e, x, true); v.setFloat64(e + 8, y, true); v.setFloat64(e + 24, 1, true); v.setUint16(e + 48, 9, true); v.setUint16(e + 50, font, true);
    return b;
  };
  const read = (...rows) => { const all = rows.map((r) => record(...r)); const d = new Uint8Array(all.reduce((n, r) => n + r.length, 0)); let o = 0; for (const r of all) { d.set(r, o); o += r.length; } return I.parseFrames(I.textRecords(d)); };
  same(read([5, 'j', 0, SYM], [5, 'n', 1, SYM], [5, '.25', 2, TXT], [5, 'm', 3, SYM], [5, 'A', 4, TXT], [5, 'B', 5, TXT], [5, 'l', 6, SYM]),
    { frames: [{ char: 'position', dia: true, tol: 0.25, mod: 'M', datums: [{ letter: 'A', mod: '' }, { letter: 'B', mod: 'L' }] }], unread: 0 }, 'a diameter zone and material conditions');
  same(read([5, 'c', 0, SYM], [6, 'f', 0, SYM], [5, '.1', 1, TXT], [5, ' ', 2, TXT], [6, '.3', 1, TXT], [6, 'A', 2, TXT]).frames.map((f) => f.char + ' ' + f.tol), ['flatness 0.1', 'parallelism 0.3'], 'two frames are told apart by their group, not by their order');
  same(read([5, 'j', 0, SYM], [5, '.75', 1, TXT], [5, 'A', 2, TXT], [5, '.25', 1, TXT, -1], [5, 'A', 2, TXT, -1]), { frames: [], unread: 1 }, 'a frame with a second row is counted as not read, never read in part');
  same(read([5, 'j', 0, SYM], [5, '.75', 1, TXT], [5, 'p', 2, SYM], [5, 'A', 3, TXT]), { frames: [], unread: 1 }, 'so is a frame with a symbol that is not known here');
  same(read([5, 'c', 0, TXT], [5, '.2', 1, TXT], [6, 'A', 0, TXT], [7, 'n', 0, SYM], [7, '35.00', 1, TXT]), { frames: [], unread: 0 }, 'plain text, a datum flag and a diameter are no frames');
  same(read([5, '4X', 0, TXT], [5, 'j', 1, SYM], [5, '.75', 2, TXT], [5, 'A', 3, TXT]), { frames: [], unread: 1 }, 'and one with a text before its symbol');
  same(read([5, 'a', 0, SYM], [5, '.5°', 1, TXT], [5, 'A', 2, TXT]), { frames: [], unread: 1 }, 'a value in degrees is not taken for millimeters');
  const three = PMI.applyNative({ annotations: [] }, { faces: [] }, { dims: [], frames: [], letters: ['A', 'B', 'C'], flags: 2, datums: 3 });
  same(three.left, [{ code: 'datum', n: 1 }], 'a flag whose letter was not read is counted, also when the frames name other letters');
  const p = { annotations: [] }, made = PMI.applyNative(p, { faces: [] }, { dims: [], frames: [], framesUnread: 1, letters: [], gtol: 3, datums: 1 });
  same([made.gtol, made.datums, p.pmi.left], [3, 1, [{ code: 'gtol', n: 3 }, { code: 'datum', n: 1 }]], 'frames and flags the file names and draws in another form are still counted as not read');
}

// ---- a Creo part: nothing changes, its frames are not read and the line still says so
const creo = PMI.applyNative({ annotations: [] }, { faces: [] }, { dims: [], unread: 0, gtol: 2, datums: 1 });
same(creo.left, [{ code: 'gtol', n: 2 }, { code: 'datum', n: 1 }], 'a reader without frames counts as before');

// ---- a file is untrusted: cut off anywhere, it is answered and not thrown
for (const cut of [600, 5000, 200000, 400000]) await I.readInventorPmi(bytes.subarray(0, cut));
ok(true, 'cut files');
console.log(`partcraft inventor frames: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
