/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-braille.mjs — 0.16 MW.1234: the braille feature (braille.js, braille-mesh.js) on the mesh kernel, in Node with manifold-3d.
 * The cell table letter by letter, the signs, refusals, the layout, one dome closed with its volume and height, dots apart, the feature on
 * a plate (with and without a backing plate, on the underside, too wide), file round trip and version.
 *   node tools/partcraft-test/test-braille.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const VERBOSE = process.argv.includes('--verbose');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const K = await import(DEV + 'kernel.js'), P = await import(DEV + 'part.js'), B = await import(DEV + 'braille.js'), BM = await import(DEV + 'braille-mesh.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();
const volume = (mesh) => { const I = mesh.indices, p = mesh.positions; let v = 0; for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3; v += (p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c])) / 6; } return v; };
const openEdges = (mesh) => { const m = new Map(), I = mesh.indices; for (let i = 0; i < I.length; i += 3) for (let k = 0; k < 3; k++) { const a = I[i + k], b = I[i + (k + 1) % 3], key = a < b ? a + ',' + b : b + ',' + a; m.set(key, (m.get(key) || 0) + 1); } return [...m.values()].filter((c) => c !== 2).length; };
const ys = (mesh) => { let lo = 1e9, hi = -1e9; for (let i = 1; i < mesh.positions.length; i += 3) { lo = Math.min(lo, mesh.positions[i]); hi = Math.max(hi, mesh.positions[i]); } return [lo, hi]; };
const spell = (text) => B.brailleCells(text).lines.map((l) => l.map((c) => c.join('') || '_').join(' ')).join(' / ');

// the table, cell by cell
const table = { a: '1', b: '12', c: '14', d: '145', e: '15', f: '124', g: '1245', h: '125', i: '24', j: '245', k: '13', l: '123', m: '134', n: '1345', o: '135', p: '1234', q: '12345', r: '1235', s: '234', t: '2345', u: '136', v: '1236', w: '2456', x: '1346', y: '13456', z: '1356' };
for (const [ch, d] of Object.entries(table)) ok(spell(ch) === d && spell(ch.toUpperCase()) === '6 ' + d, `letter ${ch}: ${spell(ch)}`);
[...'1234567890'].forEach((ch, i) => ok(spell(ch) === '3456 ' + table['abcdefghij'[i]], `digit ${ch}: ${spell(ch)}`));
for (const [ch, d] of Object.entries({ ',': '2', ';': '23', ':': '25', '.': '256', '!': '235', '?': '236', '\'': '3', '-': '36', ' ': '_' })) ok(spell(ch) === d, `mark ${ch}: ${spell(ch)}`);
ok(spell('Room 12') === '6 1235 135 135 134 _ 3456 1 12', 'Room 12: ' + spell('Room 12'));
ok(spell('abc') === '1 12 14', 'abc');
ok(spell('A1b') === '6 1 3456 1 56 12', 'A1b, the letter sign: ' + spell('A1b'));
ok(spell('1k') === '3456 1 13', 'a letter past j needs no letter sign');
ok(spell('3.5') === '3456 14 256 15', '3.5: ' + spell('3.5'));
ok(spell('1,000') === '3456 1 2 245 245 245', '1,000');
ok(spell('12. a') === '3456 1 12 256 _ 1', 'a period after a number ends it: ' + spell('12. a'));
ok(spell('ab\n12') === '1 12 / 3456 1 12', 'two lines');
ok(B.brailleCells('abc\n\n').lines.length === 1, 'trailing empty lines are dropped');
ok(B.brailleCells('é x @é').refused.join() === 'é,@' && B.brailleCells('é').refused.join() === 'é', 'refused: é and @, once each (composed or not)');
ok(B.brailleCells('Room 12').words[0].map((w) => w.sign || w.ch).join() === 'capital,r,o,o,m,space,number,1,2', 'words');

// MW.1457: braille characters are given cells, built as they are
{
  let right = true;
  for (let n = 0; n < 64; n++) {
    const ch = String.fromCodePoint(0x2800 + n), c = B.brailleCells(ch), want = [1, 2, 3, 4, 5, 6].filter((d) => n & (1 << (d - 1)));
    right &&= !c.refused.length && c.lines[0].length === 1 && c.lines[0][0].join() === want.join() && (n ? c.words[0][0].cell === ch : c.words[0][0].sign === 'space') && ch.normalize('NFC') === ch;
  }
  ok(right, 'all 64 six-dot characters give their own dots, NFC leaves them alone');
  ok(spell('⠓⠊') === spell('hi') && spell('hi') === '125 24', 'pasted hi is the typed hi: ' + spell('⠓⠊'));
  ok(spell('A ⠁') === '6 1 _ 1', 'A and a given cell: ' + spell('A ⠁'));
  ok(spell('⠼⠁b') === '3456 1 12', 'given number sign and dot 1, then b with no letter sign: ' + spell('⠼⠁b'));
  ok(spell('1⠁a2') === '3456 1 1 1 3456 12', 'a given cell ends the number: ' + spell('1⠁a2'));
  ok(spell('12\u28003') === '3456 1 12 _ 3456 14', 'the blank cell is a space: ' + spell('12\u28003'));
  ok(spell('ab ⠿\n⠿9') === '1 12 _ 123456 / 123456 3456 24', 'mixed lines: ' + spell('ab ⠿\n⠿9'));
  const e = B.brailleCells('⡀a⡀⣿');
  ok(e.refused.join('') === '⡀⣿', 'eight-dot cells are refused, once each: ' + e.refused.join(' '));
  const said = B.brailleRefusal(B.brailleCells('é⡀').refused);
  ok(/No braille cell for: é ⡀/.test(said) && /⡀: braille cells with dot 7 or dot 8 are not built/.test(said), said);
  ok(!/dot 7/.test(B.brailleRefusal(['é'])), 'no eight-dot sentence without one');
  ok(B.brailleProblem({ ...B.BRAILLE_DEFAULTS.braille(), text: '\u2800\u2800' })?.[0] === 'braille.err.no_text', 'only blank cells: no text');
}

const S = B.brailleDefaultSizes();
{
  const L = B.brailleLayout(B.brailleCells('ab').lines, S);
  const at = (i) => `${L.dots[i].x},${L.dots[i].y}`;
  ok(L.dots.length === 3 && at(0) === '0.75,0.75' && at(1) === '6.75,0.75' && at(2) === '6.75,3.25', 'two cells: ' + JSON.stringify(L.dots));
  ok(L.width === 10 && L.height === 6.5, `two cells: ${L.width} x ${L.height}`);
  const two = B.brailleLayout(B.brailleCells('a\na').lines, S);
  ok(two.dots[1].y - two.dots[0].y === 10 && two.height === 16.5, 'the second line sits 10 mm below');
  const q = B.brailleLayout(B.brailleCells('q').lines, S);
  ok(q.dots.map((d) => `${d.x},${d.y}`).join(' ') === '0.75,0.75 0.75,3.25 0.75,5.75 3.25,0.75 3.25,3.25', 'dots 12345 in place');
}
// one dome
{
  const d = BM.domeTris(1.5, 0.5), mesh = { positions: d.positions, indices: d.triVerts };
  const v = volume(mesh), hand = B.domeVolume(1.5, 0.5);
  ok(openEdges(mesh) === 0, 'a dome is closed');
  ok(v > hand * 0.93 && v < hand * 1.02 + Math.PI * 0.75 * 0.75 * 0.01, `dome volume ${v.toFixed(4)} against the cap formula ${hand.toFixed(4)}`);
  let top = -1; for (let i = 2; i < d.positions.length; i += 3) top = Math.max(top, d.positions[i]);
  ok(Math.abs(top - 0.5) < 1e-6, 'the top is at the typed height');
  const tall = BM.domeTris(1.4, 0.9);
  ok(openEdges({ indices: tall.triVerts }) === 0 && volume({ positions: tall.positions, indices: tall.triVerts }) > 0, 'a dome taller than half its width is closed and right side out');
}
// dots apart at the smallest spacing with the largest dot
ok(B.brailleProblem({ ...B.BRAILLE_DEFAULTS.braille(), dotDia: 1.6, dotSpacing: 2.3, dotHeight: 0.9 }) === null, 'largest dot, smallest spacing: allowed');
ok(B.brailleProblem({ ...B.BRAILLE_DEFAULTS.braille(), dotDia: 2.6, dotSpacing: 2.5 })?.[0] === 'braille.err.touch', 'dots that would touch are refused');
ok(B.brailleWarnings({ ...S, dotDia: 2, lineSpacing: 12 }).map((w) => w.key).join() === 'dotDia,lineSpacing' && !B.brailleWarnings(S).length, 'out of range warns');

// on a part
const plate = () => { const part = P.newPart('B'); P.addFeature(part, 'shape', { kind: 'box', length: 80, width: 30, height: 3 }); return part; };
const [y0, y1] = ys(K.regenerate(plate(), M).mesh), base = 7200;
const TOP = { kind: 'fixed', n: [0, 1, 0], o: [0, y1, 0] };
const make = (props) => { const part = plate(); const f = P.addFeature(part, 'braille', { plane: TOP, ...props }); const r = K.regenerate(part, M); return { part, f, r, x: r.results.get(f.id) }; };
{
  const part = P.newPart('D'); const f = P.addFeature(part, 'braille', {});
  ok(f.name === 'Braille1' && f.dotDia === 1.5 && f.dotHeight === 0.5 && f.dotSpacing === 2.5 && f.cellSpacing === 6 && f.lineSpacing === 10 && f.plate === false && f.margin === 3 && f.plateHeight === 0.6, 'defaults');
}
const dot = volume({ positions: BM.domeTris(1.5, 0.5).positions, indices: BM.domeTris(1.5, 0.5).triVerts }) - 16 / 2 * Math.sin(2 * Math.PI / 16) * 0.5625 * 0.01;
{
  const { x, r } = make({ text: 'a' });
  ok(x.status === 'ok', 'one cell builds: ' + (x.message || ''));
  ok(openEdges(r.mesh) === 0 && Math.abs(volume(r.mesh) - base - dot) < 1e-3, `one dot adds ${(volume(r.mesh) - base).toFixed(4)} (dome ${dot.toFixed(4)})`);
  ok(Math.abs(ys(r.mesh)[1] - y1 - 0.5) < 1e-5, 'the dot stands 0.5 up');
}
{
  const { x, r } = make({ text: 'Room 12' }), n = B.brailleLayout(B.brailleCells('Room 12').lines, S).dots.length;
  const b = x.info?.braille;
  ok(x.status === 'ok' && b.dots === n && b.width === 52 && b.height === 6.5 && b.cells[0] === 9, `Room 12: ${n} dots, ${b?.width} x ${b?.height}`);
  ok(Math.abs(volume(r.mesh) - base - n * dot) < 0.01 && openEdges(r.mesh) === 0, 'all dots joined, closed');
  const under = make({ text: 'Room 12', plane: { kind: 'fixed', n: [0, 1, 0], o: [0, y0, 0] } });
  ok(under.x.status === 'ok' && under.x.info.braille.dir === -1 && Math.abs(ys(under.r.mesh)[0] - (y0 - 0.5)) < 1e-5 && Math.abs(volume(under.r.mesh) - base - n * dot) < 0.01, 'on the underside the dots stand downward: ' + (under.x.message || ''));
  const p = make({ text: 'Room 12', plate: true });
  const slab = volume(p.r.mesh) - base - n * dot, full = 58 * 12.5 * 0.6;
  ok(p.x.status === 'ok' && openEdges(p.r.mesh) === 0 && slab > full - 3 && slab <= full + 1e-6, `backing plate ${slab.toFixed(2)} of ${full} mm3 (rounded corners): ${p.x.message || ''}`);
  ok(Math.abs(ys(p.r.mesh)[1] - y1 - 1.1) < 1e-5, 'the dots stand on the plate');
  const up = make({ text: 'Room 12', plate: true, plane: { kind: 'fixed', n: [0, 1, 0], o: [0, y0, 0] } });
  ok(up.x.status === 'ok' && openEdges(up.r.mesh) === 0 && Math.abs(ys(up.r.mesh)[0] - (y0 - 1.1)) < 1e-5, 'backing plate on the underside: ' + (up.x.message || ''));
  const turned = make({ text: 'Room 12', angle: 7, at: [1, -1] });
  ok(turned.x.status === 'ok' && openEdges(turned.r.mesh) === 0, 'turned and moved: ' + (turned.x.message || ''));
}
const bad = (props, re, why) => { const { x, r } = make(props); ok(x.status === 'error' && re.test(x.message) && Math.abs(volume(r.mesh) - base) < 1e-3, `${why}: ${x.message || x.status}`); };
bad({ text: 'café' }, /No braille cell for: é/, 'a character with no cell');
bad({ text: '' }, /Type some text/, 'no text');
bad({ text: 'abcdefghijklmnop' }, /16 cells.*13 fit/, 'too wide');
bad({ text: 'a\nb\nc\nd' }, /4 lines.*3 fit/, 'too tall');
bad({ text: 'abc', at: [38, 0] }, /runs off/, 'off the face');
bad({ text: 'Room {No}' }, /No/, 'a name with no value');
{
  const part = plate(); part.params = { vars: [{ name: 'No', expr: '12' }] };
  const f = P.addFeature(part, 'braille', { plane: TOP, text: 'Room {No}' });
  const r = K.regenerate(part, M), x = r.results.get(f.id);
  ok(x.status === 'ok' && x.info.braille.text === 'Room 12', 'a parameter in braces: ' + (x.message || x.info?.braille?.text));
}
// MW.1457: the same solid from typed and from pasted cells; eight-dot builds nothing; the file keeps the characters
{
  const typed = make({ text: 'hi' }), given = make({ text: '⠓⠊' });
  ok(given.x.status === 'ok' && volume(given.r.mesh) === volume(typed.r.mesh) && given.r.mesh.positions.join() === typed.r.mesh.positions.join(), 'pasted hi and typed hi: the same solid');
  ok(B.brailleLayout(B.brailleCells('⠓⠊').lines, S).dots.length === 5, 'five dots');
  bad({ text: '⡀' }, /⡀: braille cells with dot 7 or dot 8/, 'an eight-dot cell');
  bad({ text: '⠿'.repeat(16) }, /16 cells.*13 fit/, 'too many given cells');
  ok(B.brailleProblem({ ...B.BRAILLE_DEFAULTS.braille(), text: '⠿⠿', cellSpacing: 4 })?.[0] === 'braille.err.touch', 'given cells that would touch are refused');
  const full = make({ text: '⠿'.repeat(13) });
  ok(full.x.status === 'ok' && full.x.info.braille.dots === 78, '13 full cells build (the text limit counts characters): ' + (full.x.message || ''));
  const json = P.toJSON(given.part), back = P.readPart(JSON.parse(json));
  ok(back.features.at(-1).text === '⠓⠊', 'file round trip keeps the characters');
  const long = make({ text: '⠁'.repeat(B.BRAILLE_TEXT_MAX) });
  ok(P.readPart(JSON.parse(P.toJSON(long.part))).features.at(-1).text.length === B.BRAILLE_TEXT_MAX, '500 braille characters read back');
}
// the file
{
  const { part } = make({ text: 'Room 12\nok', plate: true, angle: 5, dotDia: 1.6 });
  const json = P.toJSON(part), version = JSON.parse(json).version, back = P.readPart(JSON.parse(json));
  ok(version === P.fileVersion(part) && version >= 160, 'file version ' + version);
  const stable = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort()) : x));
  ok(stable(back.features.at(-1)) === stable(part.features.at(-1)), 'round trip');
  const j = JSON.parse(json); j.features.at(-1).junk = 1;
  ok(!('junk' in P.readPart(j).features.at(-1)), 'unknown keys dropped');
  for (const [k, v] of [['dotDia', 'x'], ['dotHeight', -1], ['text', 5], ['plate', 'yes'], ['at', [0]]]) {
    const m = JSON.parse(json); m.features.at(-1)[k] = v;
    let said = ''; try { P.readPart(m); } catch (e) { said = e.message; }
    ok(/braille/i.test(said), `bad ${k} refused: ${said}`);
  }
}
// MW.1355: contracted braille. The cells are kept in the feature (made up here: no translator library); the text is not read for them.
{
  const CELLS = [[[2, 3, 4, 6], [], [1, 3]], [[1, 2, 3, 4]]];
  const g = make({ text: 'the knowledge\npeople', grade: '2', cells: CELLS });
  ok(g.x.status === 'ok' && g.x.info.braille.dots === 10 && g.x.info.braille.cells.join() === '3,1' && g.x.info.braille.width === 16, 'grade 2 is built from its cells: ' + (g.x.message || JSON.stringify(g.x.info?.braille)));
  ok(volume(g.r.mesh) - base > 10 * 0.45 * 0.9 && openEdges(g.r.mesh) === 0, 'ten domes, closed');
  ok(B.brailleLines(g.part.features.at(-1)) === g.part.features.at(-1).cells && B.brailleLines({ text: 'ab' }).join('/') === '1,1,2', 'the lines a feature is built from');
  const odd = make({ text: 'é {No} @', grade: '2', cells: [[[1]]] });
  ok(odd.x.status === 'ok' && odd.x.info.braille.dots === 1, 'the text of grade 2 is not translated or filled in: ' + (odd.x.message || ''));
  bad({ text: 'x', grade: '2', cells: [[[]]] }, /Type some text/, 'grade 2 with blank cells only');
  const json = P.toJSON(g.part), back = P.readPart(JSON.parse(json)), bf = back.features.at(-1);
  ok(P.fileVersion(g.part) >= 200 && JSON.parse(json).version === P.fileVersion(g.part), 'contracted braille has its own file version ' + JSON.parse(json).version);
  ok(bf.grade === '2' && JSON.stringify(bf.cells) === JSON.stringify(CELLS), 'grade and cells round trip');
  for (const [why, k, v] of [['grade 3', 'grade', '3'], ['cells missing', 'cells', undefined], ['dot 7', 'cells', [[[7]]]], ['dots out of order', 'cells', [[[2, 1]]]], ['a repeated dot', 'cells', [[[1, 1]]]], ['21 lines', 'cells', Array(21).fill([[1]])], ['too many cells', 'cells', [Array(B.BRAILLE_CELLS_MAX + 1).fill([1])]], ['not a list', 'cells', 'abc']]) {
    const m = JSON.parse(json); m.features.at(-1)[k] = v;
    let said = ''; try { P.readPart(m); } catch (e) { said = e.message; }
    ok(/braille/i.test(said), `${why} refused: ${said}`);
  }
  const m = JSON.parse(json); m.features.at(-1).grade = '1';
  const one = P.readPart(m).features.at(-1);
  ok(!('grade' in one) && !('cells' in one), 'grade 1 carries no grade or cells');
  ok(P.fileVersion(make({ text: 'ab' }).part) < 200, 'uncontracted braille keeps its version');
}
// MW.1355: the translator an add-on registers
{
  ok((await B.brailleContract('the')).why.startsWith('Contracted (the add-on is needed'), 'no translator: a sentence');
  const seen = [], off = B.setBrailleTranslator(async (s) => { seen.push(s); return s === 'no' ? { ok: false, why: 'nope' } : s === 'bad' ? { ok: true, cells: [[[9]]] } : { ok: true, cells: [[[2, 3, 4, 6]]] }; });
  ok((await B.brailleContract('the\r\n')).cells.join('/') === '2,3,4,6' && seen[0] === 'the', 'trailing line breaks dropped, cells returned');
  ok(/name in braces/.test((await B.brailleContract('Room {Room}')).why) && seen.length === 1, 'a name in braces is refused before the translator');
  ok(/too long/.test((await B.brailleContract('a'.repeat(501))).why) && /too long/.test((await B.brailleContract('a\n'.repeat(21) + 'a')).why), 'text limits');
  ok((await B.brailleContract('no')).why === 'nope' && /could not be turned/.test((await B.brailleContract('bad')).why), 'a refusal and bad cells');
  off();
  ok(B.brailleTranslator() === null, 'taken away');
}
// MW.1553: ready ASCII braille (BRF)
{
  // the published table, character by character (dots), in the order space, letters, digits, marks
  const T = { ' ': '', ',': '6', ';': '56', ':': '156', '.': '46', '!': '2346', '(': '12356', ')': '23456', '?': '1456', '*': '16', '/': '34', '#': '3456', '&': '12346', '%': '146', '$': '1246', '+': '346', '-': '36', '=': '123456', '<': '126', '>': '345', "'": '3', '"': '5', '@': '4', '^': '45', _: '456', '[': '246', ']': '12456', '\\': '1256' };
  for (const [k, v] of Object.entries(table)) T[k.toUpperCase()] = v;
  [...'1234567890'].forEach((d, i) => { T[d] = ['2', '23', '25', '256', '26', '235', '2356', '236', '35', '356'][i]; });
  ok(Object.keys(T).length === 64 && Object.keys(T).every((c) => c.charCodeAt(0) >= 32 && c.charCodeAt(0) <= 95), 'the 64 characters 32 to 95');
  for (const [c, d] of Object.entries(T)) ok(B.brfCell(c)?.join('') === d, `ASCII braille ${c}: ${B.brfCell(c)?.join('')} is ${d}`);
  ok(new Set(Object.keys(T).map((c) => B.brfCell(c).join(''))).size === 64 && B.BRF_TABLE.length === 64 && new Set(B.BRF_TABLE).size === 64, '64 distinct cells: every pattern');
  for (let c = 96; c <= 126; c++) ok(B.brfCell(String.fromCharCode(c)).join() === B.brfCell(String.fromCharCode(c - 32)).join(), `code ${c} reads as ${c - 32}`);
  ok([9, 10, 31, 127, 233, 0x2801].every((c) => B.brfCell(String.fromCharCode(c)) === null), 'tab, controls, accents and braille characters are not in the table');
  const flat = (t) => B.brfPages(t).pages.map((p) => p.map((l) => l.map((c) => c.join('') || '_').join(' ')));
  ok(flat(',HELLO #AB')[0][0] === '6 125 15 123 123 135 _ 3456 1 12', ',HELLO #AB: ' + flat(',HELLO #AB')[0][0]);
  ok(flat('hello')[0][0] === flat('HELLO')[0][0] && flat('{W}')[0][0] === '246 2456 12456', 'lower case; braces are cells');
  ok(flat('A  \r\n\r\nB\r\n\f')[0].join('|') === '1||12' && flat('A  \r\n\r\nB\r\n\f').length === 1, 'trailing spaces dropped, empty line kept, ending form feed makes no page');
  ok(JSON.stringify(flat('a\n\fb\n\f\f')) === '[["1"],["12"]]' && flat('a\f\fb').length === 3, 'pages');
  const r = B.brfPages('ab\nc\u00e9\f\té').refused;
  ok(r.length === 2 && r[0].ch === 'é' && r[0].line === 2 && r[0].page === 1 && r[1].page === 2, 'refused with page and line, once each');
  ok(B.brfRefusal(r, 2) === '“é” (page 1, line 2) is not an ASCII braille character. “tab” (page 2, line 1) is not an ASCII braille character.', B.brfRefusal(r, 2));
  ok(B.brailleNamesUsed({ features: [{ type: 'braille', grade: 'brf', text: '{W}' }] }) === false && B.brailleNamesUsed({ features: [{ type: 'braille', text: '{W}' }] }) === true, 'no names in ASCII braille');

  const two = make({ grade: 'brf', text: ',HELLO #AB' });
  ok(two.x.status === 'ok' && two.x.info.braille.cells.join() === '10' && two.x.info.braille.width === 58 && openEdges(two.r.mesh) === 0, 'ten cells built: ' + (two.x.message || JSON.stringify(two.x.info?.braille)));
  const uni = make({ text: 'HELLO' }), five = make({ grade: 'brf', text: 'HELLO' });
  ok(uni.x.info.braille.cells.join() === '10' && five.x.info.braille.cells.join() === '5', 'the grades differ: uncontracted writes capital signs');
  const w = make({ grade: 'brf', text: '{W}' });
  ok(w.x.status === 'ok' && w.x.info.braille.cells.join() === '3', 'braces are built, no filling: ' + (w.x.message || ''));
  bad({ grade: 'brf', text: 'café' }, /“é” \(line 1\) is not an ASCII braille character/, 'ASCII braille, an accent');
  bad({ grade: 'brf', text: '⠁' }, /is not an ASCII braille character/, 'a braille character');
  bad({ grade: 'brf', text: 'a'.repeat(41) }, /Page 1 has 1 lines and up to 41 cells a line.*25 lines of 40/, '41 cells');
  bad({ grade: 'brf', text: 'a\n'.repeat(25) + 'a' }, /Page 1 has 26 lines/, '26 lines');
  bad({ grade: 'brf', text: 'a\f' + 'a'.repeat(41) }, /Page 2 has/, 'a large second page');
  bad({ grade: 'brf', text: '   ' }, /Type some text/, 'blank');
  const pg = make({ grade: 'brf', text: 'a\fbb', page: 2 });
  ok(pg.x.status === 'ok' && pg.x.info.braille.cells.join() === '2', 'page 2 is made: ' + (pg.x.message || ''));
  ok(make({ grade: 'brf', text: 'a', page: 9 }).x.info.braille.cells.join() === '1', 'a page past the end reads as the last');

  const long = Array(25).fill('='.repeat(40)).join('\r\n') + '\r\n\f' + 'ab';
  const g = make({ grade: 'brf', text: long.replace(/\r/g, ''), page: 2 });
  const json = P.toJSON(g.part), back = P.readPart(JSON.parse(json)), bf = back.features.at(-1);
  ok(JSON.parse(json).version === 219 && P.fileVersion(g.part) === 219, 'file version ' + JSON.parse(json).version);
  ok(bf.grade === 'brf' && bf.page === 2 && bf.text === long.replace(/\r/g, ''), 'grade, text (over 500 characters and 20 lines) and page round trip');
  for (const [why, k, v] of [['page 0', 'page', 0], ['page 1.5', 'page', 1.5], ['page text', 'page', '2'], ['too long', 'text', 'a'.repeat(B.BRF_TEXT_MAX + 1)], ['grade BRF', 'grade', 'BRF']]) {
    const m = JSON.parse(json); m.features.at(-1)[k] = v;
    let said = ''; try { P.readPart(m); } catch (e) { said = e.message; }
    ok(/braille/i.test(said), `${why} refused: ${said}`);
  }

  // a full page of 1000 cells on a large enough plate: the build time (25 lines of 40 full cells is the worst case)
  for (const [name, line] of [['full cells', '='.repeat(40)], ['text', 'THE QUICK BROWN FOX JUMPS OVER THE LAZY ']]) {
    const part = P.newPart('F'); P.addFeature(part, 'shape', { kind: 'box', length: 260, width: 260, height: 3 });
    const top = ys(K.regenerate(part, M).mesh)[1];
    P.addFeature(part, 'braille', { grade: 'brf', text: Array(25).fill(line).join('\n'), plate: true, plane: { kind: 'fixed', n: [0, 1, 0], o: [0, top, 0] } });
    const t0 = performance.now(), r = K.regenerate(part, M), ms = performance.now() - t0, x = r.results.get(part.features.at(-1).id);
    ok(x.status === 'ok' && x.info.braille.cells.length === 25 && openEdges(r.mesh) === 0, `a full page (${name}) builds: ${x.message || x.info.braille.dots + ' dots'}`);
    console.log(`  full page, ${name}: ${x.info?.braille.dots} dots, ${r.mesh.indices.length / 3} triangles, ${(ms / 1000).toFixed(2)} s`);
  }
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
