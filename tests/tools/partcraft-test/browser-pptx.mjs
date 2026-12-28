#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-pptx.mjs — MW.1661 on /lab/partcraft: Export › Presentation (.pptx) for a part and an assembly, the assistant tool
 * export_presentation, the view and selection left as they were, greyed in a drawing sheet, the choices kept with the document.
 *   node tools/partcraft-test/browser-pptx.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';
import { readDeck } from './pptx-read.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev') + '/';
const TMP = path.join(REPO, 'tmp/mw1661');
fs.mkdirSync(TMP, { recursive: true });
(await import(DEV + 'i18n.js')).init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js'), PR = await import(DEV + 'params.js'), A = await import(DEV + 'assembly.js');

function block(name, w, d, hole) {
  const part = P.newPart(name);
  const a = S.newSketch(); S.addRect(a, [0, 0], [w, d]);
  if (hole) S.addCircle(a, [w / 2, d / 2], hole);
  const sk = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: a });
  P.addFeature(part, 'extrude', { sketch: sk.id, depth: 10 });
  return part;
}
const part = block('Block', 40, 20, 4);
part.material = { name: 'Aluminium', density: 2.7 };
part.params = PR.emptyParams();
PR.setVar(part.params, 'width', '40'); PR.setVar(part.params, 'half', 'width/2');
const asm = A.newAssembly('Pair');
const one = A.insertPart(asm, block('Plate', 40, 20, 4));
const two = A.insertPart(asm, null, { pid: one.part });
two.place = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 60, 0, 0, 1];
const pin = A.insertPart(asm, block('Pin', 5, 5));
pin.place = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 30, 0, 1];
asm.parts[one.part].material = { name: 'Steel', density: 7.85 };
asm.parts[pin.part].material = { name: 'Brass', density: 8.5 };

const a = cliArgs();
if (!process.argv.includes('--out')) a.out = path.join(TMP, 'shots');
const h = await startHarness({ ...a, exact: false });
const { page, ok, pc, shot } = h;
const status = async () => (await h.statusText()).trim();
const openMenu = async () => { if (!(await page.$('[data-export-menu][open]'))) { await page.click('[data-export-menu] > summary'); await page.waitForTimeout(200); } };
const closeMenu = () => pc(() => { document.querySelector('[data-export-menu]').open = false; });
const openDialog = async () => { await openMenu(); await page.click('[data-export-menu] [data-cmd="export-pptx"]'); await page.waitForSelector('dialog[open] [data-pptx-form]'); };
const box = (k) => page.locator('dialog[open] [data-pptx="' + k + '"]');
const setTicks = async (want) => { for (const k of ['view-front', 'view-top', 'view-right', 'view-iso', 'view-current', 'section', 'facts', 'parameters', 'parts']) if (await box(k).count()) await box(k).setChecked(want.includes(k)); };
let nr = 0;
const save = async () => {
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }).catch(async (e) => { console.log('    status: ' + await status() + ' | ' + h.problems.join(' | ')); throw e; }), page.click('dialog[open] button[data-key="save"]')]);
  const f = path.join(TMP, ++nr + '-' + d.suggestedFilename()); await d.saveAs(f);
  return { file: d.suggestedFilename(), deck: readDeck(new Uint8Array(fs.readFileSync(f))), path: f };
};
const colors = (data) => pc(async (b64) => {
  const bm = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob());
  const c = new OffscreenCanvas(bm.width, bm.height), g = c.getContext('2d'); g.drawImage(bm, 0, 0);
  const d = g.getImageData(0, 0, bm.width, bm.height).data, set = new Set();
  for (let i = 0; i < d.length; i += 4) set.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
  return set.size;
}, Buffer.from(data).toString('base64'));
const state = () => pc(() => {
  const w = window.partcraft, v = w.view, c = v.camera;
  return JSON.stringify({ pos: c.position.toArray().map((x) => x.toFixed(4)), zoom: c.zoom.toFixed(5), q: c.quaternion.toArray().map((x) => x.toFixed(5)), section: v.section, sel: w.sel, pick: w.pick, multi: w.multi?.length || 0, undo: w.undoDepth });
});

try {
  console.log('\n== a part: the menu and the window');
  await pc((t) => window.partcraft.openText(t, 'Block.partcraft.json'), P.toJSON(part));
  await pc(() => window.partcraft.built()); await page.waitForTimeout(500);
  await pc(() => { const v = window.partcraft.view; v.view('front'); v.fit(); v.setSection({ n: [1, 0, 0], c: 30, caps: true }); });
  await page.locator('[data-tree] >> text=/Extrude/').first().click().catch(() => {});
  await page.waitForTimeout(400);
  const before = await state();
  ok(!!JSON.parse(before).sel && !!JSON.parse(before).section, 'a feature is selected and a section is on');
  await openMenu();
  const item = await page.$eval('[data-export-menu] [data-cmd="export-pptx"]', (b) => ({ text: b.textContent, off: b.disabled, seen: b.getClientRects().length > 0 }));
  ok(item.text === 'Presentation (.pptx)…' && !item.off && item.seen, 'Export menu has Presentation (.pptx)…');
  await closeMenu();
  await openDialog();
  ok((await box('title').inputValue()) === 'Block' && (await box('subtitle').inputValue()).includes('2026'), 'Title and Subtitle start as the name and the date: ' + await box('subtitle').inputValue());
  ok((await box('parameters').count()) === 1 && (await box('parts').count()) === 0, 'Parameters offered, no parts list for a part');
  await setTicks(['view-front', 'view-iso', 'facts']);
  await shot('mw1661-1-window');
  let r = await save();
  ok(r.file === 'Block.pptx' && r.deck.slides.length === 4, 'Front, Angled, Facts: 4 slides: ' + r.deck.slides.map((s) => s.title).join(' | '));
  ok(/Presentation saved: Block\.pptx, 4 slides\./.test(await status()), 'status: ' + await status());
  const pictureSlides = r.deck.slides.slice(1).filter((s) => s.pictures.length);
  const counts = [];
  for (const s of pictureSlides) counts.push(await colors(s.pictures[0].data));
  ok(pictureSlides.length === 2 && counts.every((n) => n > 4), '2 picture slides, not blank (colors ' + counts.join(', ') + ')');
  ok(r.deck.slides[0].pictures.length === 1, 'the title slide has a picture');
  const facts = Object.fromEntries(r.deck.slides[3].rows);
  const panel = await pc(() => [...document.querySelectorAll('[data-facts] dt')].map((dt) => [dt.textContent.trim(), dt.nextElementSibling.textContent.trim()]));
  const P2 = Object.fromEntries(panel);
  ok(facts['Size (X × Y × Z)'] === P2['Size (X × Y × Z)'] && facts.Volume === P2.Volume, 'size and volume as the panel: ' + facts['Size (X × Y × Z)'] + ', ' + facts.Volume);
  ok(/ g$/.test(facts.Mass) && facts.Material === 'Aluminium', 'mass and material: ' + facts.Mass + ' ' + facts.Material);
  ok((await state()) === before, 'view, section, selection and undo as before: ' + (await state()).slice(0, 80));
  for (let i = 0; i < 2; i++) fs.writeFileSync(path.join(TMP, 'slide-picture-' + i + '.png'), pictureSlides[i].pictures[0].data);

  console.log('\n== choices kept with the document; every picture, section, parameters, notes, 4:3');
  ok(await pc(() => JSON.stringify(window.partcraft.part.pptx.views) === '["front","iso"]' && /"pptx"/.test(window.partcraft.P.toJSON(window.partcraft.part))), 'the choices are in the part');
  await openDialog();
  ok((await box('view-front').isChecked()) && !(await box('view-top').isChecked()), 'the window opens with them');
  await setTicks(['view-front', 'view-top', 'view-right', 'view-iso', 'view-current', 'section', 'facts', 'parameters']);
  await box('plane').selectOption('front');
  await box('shape').selectOption('4:3');
  await box('size').fill('400');
  await box('notes').fill('Say hello & <welcome>');
  await box('title').fill('My block');
  r = await save();
  const titles = r.deck.slides.map((s) => s.title);
  ok(titles.join('|') === 'My block|Front|Top|Right|Angled view|The view as it is|Section|Facts|Parameters', titles.join(' | '));
  ok(r.deck.size[0] === 9144000 && r.deck.slides[0].notes === 'Say hello & <welcome>', '4:3 and the notes');
  ok(JSON.stringify(r.deck.slides[8].rows) === JSON.stringify([['Name', 'Value', 'Formula'], ['width', '40', '40'], ['half', '20', 'width/2']]), 'parameters: ' + JSON.stringify(r.deck.slides[8].rows));
  const dims = (d) => { const v = Buffer.from(d); return [v.readUInt32BE(16), v.readUInt32BE(20)]; };
  ok(r.deck.slides.flatMap((s) => s.pictures).every((p) => Math.max(...dims(p.data)) === 400), 'picture size 400');
  fs.writeFileSync(path.join(TMP, 'slide-front.png'), r.deck.slides[1].pictures[0].data);
  fs.writeFileSync(path.join(TMP, 'slide-section.png'), r.deck.slides[6].pictures[0].data);
  ok((await state()) === before, 'view still as before');

  console.log('\n== opened again from its own file');
  await pc(() => window.partcraft.openText(window.partcraft.P.toJSON(window.partcraft.part), 'Block.partcraft.json'));
  await pc(() => window.partcraft.built()); await page.waitForTimeout(300);
  ok(await pc(() => window.partcraft.part.pptx?.shape === '4:3' && window.partcraft.part.pptx.title === 'My block'), 'choices survive save and open');

  console.log('\n== the assistant tool');
  const call = (args) => pc((x) => window.partcraft.control.call('export_presentation', x).then((r) => ({ r }), (e) => ({ e: String(e.message || e) })), args);
  ok((await call({})).e === undefined && /needs the export permission/.test(JSON.stringify((await call({})).r)), 'without the export permission it is refused in words');
  await pc(() => window.partcraft.control.configure({ enabled: true, groups: ['read', 'edit', 'export'] }));
  const got = page.waitForEvent('download', { timeout: 30000 }).catch(() => null);
  const out = await call({ views: ['front', 'iso'], include: ['facts'], slides_extra: [{ title: 'How it is made', bullets: ['Saw the bar', 'Drill the hole'], notes: 'n' }, { title: 'To decide', text: 'Finish?' }] });
  console.log('    reply: ' + JSON.stringify(out).slice(0, 600));
  const d = await got;
  ok(!out.e && !out.r?.isError, 'tool call: ' + (out.e || JSON.stringify(out.r).slice(0, 220)));
  const f = path.join(TMP, 'tool-' + d.suggestedFilename()); await d.saveAs(f);
  const td = readDeck(new Uint8Array(fs.readFileSync(f)));
  ok(td.slides.map((s) => s.title).join('|') === 'Block|Front|Angled view|Facts|How it is made|To decide' && td.slides[4].texts.includes('Drill the hole'), 'the same deck plus two text slides: ' + td.slides.map((s) => s.title).join(' | '));
  ok(/\.pptx/.test(JSON.stringify(await call({ path: '/tmp/x.pdf' }))), 'a wrong path ending is refused');

  console.log('\n== a drawing sheet: greyed');
  await pc(() => window.partcraft.enterDrawing()); await page.waitForTimeout(1500);
  ok((await pc(() => window.partcraft.mode)) === 'drawing', 'a drawing sheet is open');
  const grey = await pc(() => { const m = document.querySelector('[data-export-menu]'); m.open = true; const b = m.querySelector('[data-cmd="export-pptx"]'); return new Promise((done) => setTimeout(() => done({ off: b.disabled, why: b.title || b.dataset.bsTitle || '' }), 200)); });
  await shot('mw1661-4-drawing');
  ok(grey.off && /drawing sheet is open/.test(grey.why), 'greyed with the reason: ' + grey.why);
  ok(/drawing sheet/.test(JSON.stringify(await call({}))), 'the tool says so too');
  await pc(() => { document.querySelector('[data-export-menu]').open = false; window.partcraft.leaveDrawing(); });
  await page.waitForTimeout(800);

  console.log('\n== an assembly');
  await pc((t) => window.partcraft.openText(t, 'Pair.partcraft-asm.json'), A.toJSON(asm));
  await pc(() => window.partcraft.asmBuilt()); await page.waitForTimeout(900);
  const asmBefore = await state();
  await openMenu();
  ok(!(await page.$eval('[data-export-menu] [data-cmd="export-pptx"]', (b) => b.disabled)), 'offered for an assembly');
  await closeMenu();
  await openDialog();
  ok((await box('parts').count()) === 1 && (await box('parameters').count()) === 0, 'Parts list offered');
  await setTicks(['view-iso', 'facts', 'parts']);
  await shot('mw1661-2-asm-window');
  r = await save();
  const last = r.deck.slides.at(-1);
  ok(r.file === 'Pair.pptx' && last.title === 'Parts list', 'the deck ends with the parts list: ' + r.deck.slides.map((s) => s.title).join(' | '));
  const rows = last.rows.slice(1).map((x) => x[1] + ' x' + x[2]);
  const bom = await pc(() => [...document.querySelectorAll('table[data-bom] tbody tr[data-bom-row]')].map((tr) => tr.children[3].textContent.trim() + ' x' + tr.children[1].textContent.trim()));
  ok(rows.join('|') === 'Plate x2|Pin x1' && (!bom.length || bom.join('|') === rows.join('|')), 'rows ' + JSON.stringify(last.rows) + '  panel ' + bom.join(', '));
  console.log('    facts: ' + JSON.stringify(r.deck.slides.find((s) => s.title === 'Facts').rows));
  ok((await state()) === asmBefore, 'assembly view and undo as before');
  fs.writeFileSync(path.join(TMP, 'slide-asm.png'), r.deck.slides[1].pictures[0].data);
  await shot('mw1661-3-asm-done');

  const bad = h.problems.filter((q) => !/GPU stall|WebGL.*performance|GL Driver Message|GPUsage|ReadPixels|favicon/i.test(q));
  ok(bad.length === 0, 'no console errors' + (bad.length ? ': ' + bad.slice(0, 6).join(' | ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
