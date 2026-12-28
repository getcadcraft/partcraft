#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-sketch-pdf.mjs: a PDF page or an EPS drawing as sketch curves (sketch-pdf.js), with hand-made files.
 *   node tools/partcraft-test/test-sketch-pdf.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { MM, makePdf, makeEps, drawing, EXTRAS } from './sketch-pdf-fixtures.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const I18N = await import(DEV + 'i18n.js');
I18N.init({ strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const PDF = await import(DEV + 'sketch-pdf.js');
const SV = await import(DEV + 'sketch-svg.js');
const S = await import(DEV + 'sketch.js');
const { extractPage } = await import(DEV + 'pdf-vector.js');
const pdfjs = await import(pathToFileURL(path.join(REPO, 'tools/markupcraft-test/node_modules/pdfjs-dist/legacy/build/pdf.mjs')).href);

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const near = (a, b, tol = 0.001) => Math.abs(a - b) <= tol;
const open = (bytes) => pdfjs.getDocument({ data: bytes.slice(), verbosity: 0, isEvalSupported: false }).promise;
const page = async (bytes, i = 1, o) => PDF.pageData(await extractPage(pdfjs, await (await open(bytes)).getPage(i)), o);
const insert = (data, width = null) => { const sk = S.newSketch(); const r = SV.addSvg(sk, data, [0, 0], width); return { sk, r }; };
const code = (f) => { try { f(); return null; } catch (e) { return e; } };
/** The entities without the loose cubic: the spline whose ends no other curve uses. */
const loose = (sk) => {
  const uses = {};
  for (const e of sk.entities) for (const id of e.type === 'spline' ? [e.pts[0], e.pts[e.pts.length - 1]] : e.type === 'line' ? [e.p1, e.p2] : []) uses[id] = (uses[id] || 0) + 1;
  return sk.entities.filter((e) => !(e.type === 'spline' && uses[e.pts[0]] === 1 && uses[e.pts[e.pts.length - 1]] === 1));
};

console.log('== the PDF page');
const one = makePdf([{ content: drawing() + '\n' + EXTRAS }]);
const d = await page(one, 1, { clips: 1 });
ok(near(d.size.w, 40) && near(d.size.h, 20), `size ${d.size.w} × ${d.size.h}`);
ok(d.count === 9, 'curves ' + d.count);
ok(d.left.text === 1 && d.left.pictures === 1 && d.left.shaded === 1 && d.left.clipping === 1, 'left out ' + JSON.stringify(d.left));
const a = insert(d);
ok(a.r.made.line === 4 && a.r.made.spline === 5 && !a.r.made.circle, 'made ' + JSON.stringify(a.r.made));
ok(a.r.loops === null, 'the open curve keeps the profile open: ' + a.r.loops);
{
  const sk = a.sk; sk.entities = loose(sk);
  const pr = S.profile(sk, 64);
  ok(!pr.error && pr.loops.length === 2, 'without the open curve: rectangle and circle close: ' + (pr.error || pr.loops.length));
}
const big = await page(one, 1, { scale: 50 });
ok(near(big.size.w, 2000, 0.05), '1:50 → ' + big.size.w);
ok(near(insert(d, 2000).r.size.h, 1000, 0.05), 'width 2000 keeps the ratio');

console.log('== filled then stroked as two paints; a white page; pages');
const twice = await page(makePdf([{ content: '0 0 595 842 re 1 g f 10 10 72 72 re f 10 10 72 72 re S' }]));
ok(twice.count === 4 && near(twice.size.w, 25.4) && near(twice.size.h, 25.4), `72 pt square once, 25.4 mm: ${twice.count} ${twice.size.w}`);
const three = makePdf([{ content: '10 10 72 72 re S' }, { content: drawing(), w: 100 * MM, h: 50 * MM }, { content: '' }]);
ok((await open(three)).numPages === 3, 'three pages');
ok((await page(three, 2)).count === 9, 'page 2');
const empty = await page(three, 3).catch((e) => e);
ok(empty.code === 'nothing', 'empty page: ' + empty.message);
const locked = await open(makePdf([{ content: drawing() }], { locked: true })).catch((e) => e);
ok(locked?.name === 'PasswordException', 'password: ' + locked?.name);
const many = await page(makePdf([{ content: Array.from({ length: 5001 }, (_, i) => `${i % 100 * 3} ${Math.floor(i / 100) * 3} 2 2 re`).join(' ') + ' S' }])).catch((e) => e);
ok(many.code === 'too_many' && /20004/.test(many.message), 'cap: ' + many.message);

console.log('== the EPS');
const e = PDF.epsData(makeEps());
ok(near(e.size.w, 40) && near(e.size.h, 20), `size ${e.size.w} × ${e.size.h}`);
const b = insert(e);
ok(b.r.made.line === 4 && b.r.made.spline === 5, 'made ' + JSON.stringify(b.r.made));
ok(e.left.text === 1 && e.left.clipping === 1, 'left out ' + JSON.stringify(e.left));
b.sk.entities = loose(b.sk);
ok(S.profile(b.sk, 64).loops?.length === 2, 'EPS loops');
const sq = PDF.epsData(new TextEncoder().encode('%!PS-Adobe-3.0 EPSF-3.0\n0 0 moveto 72 0 lineto 72 72 lineto 0 72 lineto closepath stroke\n'));
ok(near(sq.size.w, 25.4) && near(sq.size.h, 25.4), `72 point square ${sq.size.w}`);
ok(code(() => PDF.epsData(new TextEncoder().encode('%!PS\nshowpage\n')))?.code === 'nothing', 'empty EPS');

console.log('== kinds and scales');
const bytes = (s) => new TextEncoder().encode(s);
ok(PDF.sniff(one, 'a.pdf') === 'pdf' && PDF.sniff(makeEps(), 'a.eps') === 'eps' && PDF.sniff(bytes('<?xml?><svg xmlns="x">'), 'a.txt') === 'svg' && PDF.sniff(bytes('hello'), 'a.pdf') === null, 'sniff');
ok(PDF.readScale('1:50') === 50 && PDF.readScale('50') === 50 && PDF.readScale('2:1') === 0.5 && PDF.readScale('1:0') === null && PDF.readScale('x') === null, 'scales');
ok(PDF.scaleText(50) === '1:50' && PDF.scaleText(0.5) === '2:1' && PDF.scaleText(1) === '1:1', 'scale text');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
