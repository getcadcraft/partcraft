#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-quote-pack.mjs — 0.16 MW.1788 (Save a package, "For a machining quote") in PartCraft on /lab: a bracket with a
 * material, two threaded holes and a drawing; the list of checks; the saved zip and the words of its summary page; the count the
 * Check for machining window shows; a part with no material and no drawing; a sheet metal part; an assembly; "Everything".
 *   tools/gpu-remote/run.sh --session mw1788 --lab --with public_html/assets/apps/partcraft/dev --with public_html/assets/vendor/manifold-3d -- tools/partcraft-test/browser-quote-pack.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { startHarness, cliArgs } from './browser-harness.mjs';

const h = await startHarness({ ...cliArgs(), exact: false });
const { page, ok } = h;
page.setDefaultTimeout(30000);
const DEV = new URL('../../public_html/assets/apps/partcraft/dev/', import.meta.url).href;

/** A stored (uncompressed) zip → { name: Buffer }, in order. */
const unzip = (file) => {
  const b = fs.readFileSync(file), out = {};
  for (let at = 0; b.readUInt32LE(at) === 0x04034b50;) {
    const size = b.readUInt32LE(at + 18), n = b.readUInt16LE(at + 26), x = b.readUInt16LE(at + 28), start = at + 30 + n + x;
    out[b.subarray(at + 30, at + 30 + n).toString()] = b.subarray(start, start + size);
    at = start + size;
  }
  return out;
};
/** The words of a doc-pdf page (uncompressed text operators). */
const words = (pdf) => [...pdf.toString('latin1').matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map((m) => m[1].replace(/\\(\d{3})/g, (_, o) => String.fromCharCode(parseInt(o, 8))).replace(/\\(.)/g, '$1')).join(' ');

try {
  const P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js'), A = await import(DEV + 'assembly.js');
  const bracket = ({ material = true, drawing = true } = {}) => {
    const part = P.newPart('Bracket');
    const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: h.F.blockSketch(60, 40).sk });
    P.addFeature(part, 'extrude', { sketch: s.id, depth: 10 });
    const pts = S.newSketch(); S.addPoint(pts, 15, 20); S.addPoint(pts, 45, 20);
    const s2 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: pts });
    P.addFeature(part, 'hole', { sketch: s2.id, kind: 'tapped', size: 'M8', d: 6.8, depth: 10, through: true, reverse: true, csinkD: 12, csinkAngle: 90 });
    const pk = S.newSketch(); S.addRect(pk, [25, 4], [35, 14]);   // a square pocket: its sharp inside corners are findings
    const s3 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: pk });
    P.addFeature(part, 'extrude', { sketch: s3.id, depth: 5, op: 'cut', reverse: true });
    if (material) part.material = { name: 'Aluminum 6061', density: 2.7 };
    if (drawing) part.drawing = { section: null, detail: null, notes: [], rings: true, title: { tolerance: 'ISO 2768-m', finish: 'Ra 3.2' } };
    return part;
  };
  const sheet = () => {
    const part = P.newPart('Panel');
    const sk = S.newSketch(); S.addRect(sk, [0, 0], [60, 40]);
    const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
    P.addFeature(part, 'sheetbase', { sketch: s.id, t: 2, r: 2, k: 0.44 });
    part.material = { name: 'Steel', density: 7.85 };
    return part;
  };
  const openText = async (text, name) => {
    let done = false;
    const opening = page.evaluate(async ([txt, n]) => { await window.partcraft.openText(txt, n); await window.partcraft.built(); if (window.partcraft.mode === 'assembly') await window.partcraft.asmBuilt(); }, [text, name]).finally(() => { done = true; });
    while (!done) {
      const b = page.locator('dialog[open] button', { hasText: /Discard/ });
      if (await b.count().catch(() => 0)) await b.first().click().catch(() => {});
      await page.waitForTimeout(150);
    }
    await opening;
  };
  const openWindow = async (choice = 'quote') => {
    await page.click('[data-export-menu] > summary');
    await page.click('[data-cmd="save-package"]');
    await page.waitForSelector('dialog[data-package][open]');
    if (choice) await page.selectOption('[data-package-choice]', choice);
  };
  const checked = () => page.waitForFunction(() => document.querySelector('[data-quote-pre] li') && !document.querySelector('[data-quote-checking]'), null, { timeout: 60000 });
  const lines = () => page.$$eval('[data-quote-line]', (els) => els.map((e) => e.dataset.quoteLevel + ':' + e.dataset.quoteLine));
  const shown = () => page.$$eval('[data-quote-kind]', (els) => els.filter((e) => !e.closest('label').hidden).map((e) => e.dataset.quoteKind + (e.checked ? '+' : '-')).join(' '));
  const save = async (file) => {
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('dialog[data-package] button[data-key="save"]')]);
    const zip = path.join(h.OUT, file);
    await dl.saveAs(zip);
    await page.waitForSelector('dialog[data-package]', { state: 'detached' });
    return { files: unzip(zip), suggested: dl.suggestedFilename() };
  };

  console.log('\n== the machining window\'s count for the bracket');
  await openText(P.toJSON(bracket()), 'Bracket.partcraft.json');
  await page.click('[data-export-menu] > summary');
  await page.click('[data-cmd="export-make-machining"]');
  await page.click('[data-mc-run]');
  const count = await (await page.waitForSelector('[data-mc-failed]')).getAttribute('data-mc-failed');
  ok(Number(count) > 0, 'Check for machining finds ' + count);

  console.log('\n== the bracket, for a quote');
  await openWindow();
  await checked();
  ok((await shown()) === 'step+ drawing+ summary+ native-', 'STEP, drawing, summary ticked; the part file off; no flat pattern: ' + await shown());
  ok((await lines()).join() === 'warn:quantity', 'only the quantity is missing: ' + (await lines()));
  await page.fill('[data-quote-qty="part"]', '25');
  ok((await lines()).length === 0 && await page.locator('[data-quote-ok]').count() === 1, 'quantity 25 typed: nothing to warn about');
  await h.shot('quote-bracket');
  const one = await save('quote-bracket.zip');
  const names = Object.keys(one.files);
  ok(one.suggested === 'Bracket-quote.zip' && names.join('|') === 'Bracket-quote/part.step|Bracket-quote/drawing.pdf|Bracket-quote/summary.pdf|Bracket-quote/CONTENTS.txt', 'the four files: ' + one.suggested + ' ' + names.join(', '));
  const text = words(one.files['Bracket-quote/summary.pdf']);
  console.log('    summary page: ' + text);
  for (const w of ['Aluminum 6061', '60 mm', '40 mm', '10 mm', 'Mass', ' g', 'M8', '2', 'ISO 2768-m', 'Ra 3.2', '25', 'Problems found: ' + count, 'Machining, general', 'Advice from the part', 'none on the model']) ok(text.includes(w), 'the summary says "' + w + '"');
  ok((one.files['Bracket-quote/summary.pdf'].toString('latin1').match(/\/Type \/Page\b(?!s)/g) || []).length === 1, 'one page');
  ok(one.files['Bracket-quote/drawing.pdf'].subarray(0, 5).toString() === '%PDF-' && one.files['Bracket-quote/part.step'].subarray(0, 13).toString() === 'ISO-10303-21;', 'a PDF drawing and a STEP file');

  console.log('\n== words outside the built-in fonts');
  const greek = bracket(); greek.material = { name: 'Αλουμίνιο Алюминий', density: 2.7 };
  await openText(P.toJSON(greek), 'Greek.partcraft.json');
  await openWindow();
  await checked();
  const g = await save('quote-greek.zip');
  ok(/\/FontFile2/.test(g.files['Bracket-quote/summary.pdf'].toString('latin1')), 'a font is embedded for Greek and Cyrillic words');
  await openText(P.toJSON(bracket()), 'Bracket.partcraft.json');

  console.log('\n== Everything is as before');
  await openWindow(null);
  ok(await page.locator('[data-package-everything]').isVisible() && !(await page.locator('[data-quote-section]').isVisible()), 'the dialog opens on Everything');
  const all = await save('everything.zip');
  ok(Object.keys(all.files).join('|') === 'CONTENTS.txt|Bracket.partcraft.json|drawings/Bracket.pdf' && all.suggested === 'Bracket-package.zip', 'the same package as before: ' + Object.keys(all.files).join(', '));
  await openWindow();
  await checked();
  await page.selectOption('[data-package-choice]', 'all');
  ok(await page.inputValue('[data-package-name]') === 'Bracket-package.zip' && await page.locator('dialog[data-package] button[data-key="save"]').isEnabled(), 'back to Everything: its name and Save');
  await page.click('dialog[data-package] button[data-key="cancel"]');

  console.log('\n== no material, no drawing');
  await openText(P.toJSON(bracket({ material: false, drawing: false })), 'Bare.partcraft.json');
  await openWindow();
  await checked();
  await page.fill('[data-quote-qty="part"]', '1');
  ok((await lines()).join() === 'warn:material,warn:drawing', 'two warnings: ' + (await lines()));
  await h.shot('quote-bare');
  const bare = await save('quote-bare.zip');
  ok(Object.keys(bare.files).join('|') === 'Bracket-quote/part.step|Bracket-quote/summary.pdf|Bracket-quote/CONTENTS.txt', 'still saves: ' + Object.keys(bare.files).join(', '));
  ok(/drawing\.pdf: The part has no drawing/.test(bare.files['Bracket-quote/CONTENTS.txt'].toString()), 'CONTENTS.txt says why there is no drawing');

  console.log('\n== the cost study\'s quantity, and no solid body');
  const costed = bracket(); costed.studies = { cost: { process: 'cnc', qty: 40 } };
  await openText(P.toJSON(costed), 'Costed.partcraft.json');
  await openWindow();
  await checked();
  ok(await page.inputValue('[data-quote-qty="part"]') === '', 'the quantity starts empty even with a cost study');
  await page.click('[data-quote-cost="part"]');
  ok(await page.inputValue('[data-quote-qty="part"]') === '40' && (await lines()).length === 0, 'the link puts 40 in the box');
  await page.click('dialog[data-package] button[data-key="cancel"]');
  await openText(P.toJSON(P.newPart('Empty')), 'Empty.partcraft.json');
  await openWindow();
  await checked();
  ok((await lines()).join() === 'stop:no_solid' && await page.locator('dialog[data-package] button[data-key="save"]').isDisabled(), 'no solid body: a stop, Save is greyed: ' + (await lines()));
  await h.shot('quote-stop');
  await page.click('dialog[data-package] button[data-key="cancel"]');

  console.log('\n== sheet metal');
  await openText(P.toJSON(sheet()), 'Panel.partcraft.json');
  await openWindow();
  await checked();
  ok(/flat\+/.test(await shown()), 'the flat pattern is offered and ticked: ' + await shown());
  const panel = await save('quote-panel.zip');
  const dxf = panel.files['Panel-quote/flat.dxf'];
  ok(dxf && /SECTION/.test(dxf.toString()) && /OUTLINE/.test(dxf.toString()), 'flat.dxf is in: ' + Object.keys(panel.files).join(', '));

  console.log('\n== an assembly: a folder per part');
  const asm = A.newAssembly('Frame');
  const post = bracket({ drawing: false }); post.name = 'Post';
  A.insertPart(asm, bracket(), {});
  A.insertPart(asm, post, { place: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 100, 0, 0, 1] });
  await openText(A.toJSON(asm), 'Frame.partcraft-asm.json');
  await openWindow();
  await checked();
  ok(await page.locator('[data-quote-which]').isVisible() && await page.locator('[data-quote-qty]').count() === 2, 'one package for each part, a quantity box each');
  ok((await lines()).join() === 'warn:quantity,warn:drawing,warn:quantity', 'the checks name each part: ' + (await lines()));
  await h.shot('quote-assembly');
  const asmOut = await save('quote-asm.zip');
  const an = Object.keys(asmOut.files);
  ok(an.includes('Bracket-quote/summary.pdf') && an.includes('Post-quote/summary.pdf') && an.includes('Bracket-quote/drawing.pdf') && !an.includes('Post-quote/drawing.pdf') && an.includes('Post-quote/part.step'), 'a folder per part: ' + an.join(', '));
  ok(asmOut.suggested === 'Frame-quote.zip', 'named for the assembly: ' + asmOut.suggested);

  ok(h.problems.length === 0, 'no page errors: ' + h.problems.join(' | '));
} catch (e) {
  ok(false, 'threw: ' + (e.stack || e));
  await h.shot('quote-failed').catch(() => {});
}
await h.finish();
