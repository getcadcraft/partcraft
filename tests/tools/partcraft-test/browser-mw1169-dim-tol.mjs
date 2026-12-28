#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-mw1169-dim-tol.mjs — a tolerance on a sketch dimension, in the lab by clicks and keys.
 *   tools/gpu-remote/run.sh --session mw1169 --lab -- tools/partcraft-test/browser-mw1169-dim-tol.mjs --remote   (the workstation)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export async function run(h) {
  const { page, ok, pc, built, shot } = h;
  const wait = (ms = 200) => page.waitForTimeout(ms);
  const status = () => h.statusText();

  console.log('\n== a sketch on Top: 40 x 20, a circle of 8, two lines at an angle; extruded');
  const json = await pc(() => {
    const { P, S } = window.partcraft;
    const part = P.newPart('Tolerance');
    const a = S.newSketch(); const r = S.addRect(a, [0, 0], [40, 20]);
    S.addConstraint(a, 'coincident', [a.entities.find((e) => e.id === r.lines[0]).p1, 'O']);
    S.addConstraint(a, 'distance', [r.lines[0]]); S.addConstraint(a, 'distance', [r.lines[1]]);
    const c = S.addCircle(a, [20, 10], 4); S.addConstraint(a, 'diameter', [c.id]);
    const l1 = S.addLine(a, [50, 0], [62, 0], { construction: true }), l2 = S.addLine(a, [50, 0], [60, 10], { construction: true });
    S.addConstraint(a, 'angle', [l1.id, l2.id]);
    const d = S.addConstraint(a, 'distance', [r.lines[3]]); d.driven = true;
    const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: a });
    P.addFeature(part, 'extrude', { sketch: s1.id, depth: 10 });
    return JSON.stringify(part);
  });
  const open = async (text) => { await pc((t) => window.partcraft.openText(t, 'Tolerance.partcraft.json'), text); await built(); };
  const edit = async () => { await pc(() => window.partcraft.editSketch(window.partcraft.part.features.find((f) => f.type === 'sketch').id)); await wait(500); await pc(() => { window.partcraft.editor.setView({ cx: 30, cy: 10, s: 9 }); window.partcraft.editor.draw(); }); await wait(200); };
  await open(json); await edit();
  const sk = () => pc(() => { const w = window.partcraft; return JSON.parse(JSON.stringify(w.part.features.find((f) => f.type === 'sketch').sketch)); });
  const dims = async () => (await sk()).constraints.filter((c) => c.value !== undefined && c.type !== 'fix');
  const [d40, d20, dia, ang, ref] = (await dims()).map((c) => c.id);
  const dim = async (id) => (await sk()).constraints.find((c) => c.id === id);
  const boxOf = (id) => pc((q) => { const e = window.partcraft.editor; e.draw(); const b = e.dimBoxes.find((k) => k.id === q); const r = e.canvas.getBoundingClientRect(); return b && [r.left + b.x + b.w / 2, r.top + b.y + b.h / 2, b.w]; }, id);
  const dbl = async (id) => { await pc(() => { window.partcraft.editor.setTool('select'); window.partcraft.editor.sel.clear(); window.partcraft.editor.draw(); }); const [x, y] = await boxOf(id); await page.mouse.dblclick(x, y); await page.waitForSelector('[data-sk-tol-box]', { timeout: 8000 }); await wait(); };
  const box = (k) => page.locator(`[data-sk-tol="${k}"]`);
  const gone = () => page.waitForSelector('[data-sk-tol-box]', { state: 'detached', timeout: 8000 });
  const depth = () => pc(() => window.partcraft.hist?.undoStack?.length ?? null);
  const undo = async () => { await pc(() => document.activeElement?.blur()); await page.keyboard.press('Control+z'); await wait(350); };
  const redo = async () => { await pc(() => document.activeElement?.blur()); await page.keyboard.press('Control+y'); await wait(350); };
  const geom = async () => JSON.stringify((await sk()).entities);

  console.log('== goal 1: the 40 takes plus and minus');
  const g0 = await geom(), w0 = (await boxOf(d40))[2];
  await dbl(d40);
  ok(await page.inputValue('[data-dim-input]') === '40', 'the value box holds 40 as before');
  ok(await box('kind').inputValue() === '' && !(await box('plus').isVisible()) && !(await box('dec').isVisible()), 'Tolerance is None and one line is added');
  ok(await page.evaluate(() => document.activeElement?.matches('[data-dim-input]')), 'the value box keeps the focus');
  await shot('tol-1-none');
  await box('kind').selectOption('pm');
  await box('plus').fill('+0.1'); await box('minus').fill('-0.05');
  await shot('tol-2-pm');
  await box('minus').press('Enter'); await gone(); await wait();
  let c = await dim(d40);
  ok(c.tol?.plus === 0.1 && c.tol?.minus === -0.05 && c.value === 40, 'kept on the dimension: ' + JSON.stringify(c));
  ok(await geom() === g0, 'the geometry did not move');
  ok((await boxOf(d40))[2] > w0 + 20, 'the figure in the sketch grew by the tolerance');
  const list = await page.evaluate(() => document.querySelector('[data-props]').textContent);
  ok(list.includes('40 +0.1 −0.05'), 'the panel list reads 40 +0.1 −0.05');
  await shot('tol-3-figure');
  await undo();
  ok(!(await dim(d40)).tol && (await dim(d40)).value === 40, 'one undo step takes the tolerance away');
  await redo();
  ok((await dim(d40)).tol?.plus === 0.1, 'redo brings it back');

  console.log('== goal 2: limits replace it; an upper below the lower is refused');
  if (!(await pc(() => window.partcraft.editing))) await edit();
  await dbl(d40);
  ok(await box('kind').inputValue() === 'pm' && await box('plus').inputValue() === '0.1' && await box('minus').inputValue() === '-0.05', 'the boxes show what it has');
  await box('kind').selectOption('lim');
  await box('upper').fill('39.9'); await box('lower').fill('40.1'); await box('lower').press('Enter'); await wait(300);
  const why = await page.locator('[data-sk-tol-why]').textContent();
  ok(why === 'The upper limit is below the lower limit.' && (await dim(d40)).tol.plus === 0.1, 'refused, and the box stays: ' + why);
  await shot('tol-4-refused');
  await box('upper').fill('40.1'); await box('lower').fill('39.9'); await box('lower').press('Enter'); await gone(); await wait();
  c = await dim(d40);
  ok(c.tol.upper === 40.1 && c.tol.lower === 39.9 && c.tol.plus === undefined, 'limits replace plus and minus: ' + JSON.stringify(c.tol));
  await dbl(d40); await box('kind').selectOption(''); await box('kind').press('Escape'); await gone(); await wait();
  ok((await dim(d40)).tol.upper === 40.1, 'Escape drops the change');
  await dbl(d40); await box('kind').selectOption('pm'); await box('plus').fill('0.1'); await box('minus').fill('0.05');
  await page.mouse.click(...(await pc(() => { const r = window.partcraft.editor.canvas.getBoundingClientRect(); return [r.left + 30, r.bottom - 30]; }))); await gone(); await wait();
  ok((await dim(d40)).tol.plus === 0.1 && (await dim(d40)).tol.minus === 0.05, 'a click elsewhere accepts');

  console.log('== value and tolerance together: one step');
  await dbl(d40);
  await page.fill('[data-dim-input]', '44'); await box('plus').fill('0.2'); await page.press('[data-dim-input]', 'Enter'); await gone(); await wait(400);
  ok((await dim(d40)).value === 44 && (await dim(d40)).tol.plus === 0.2, 'both are set');
  await undo();
  ok((await dim(d40)).value === 40 && (await dim(d40)).tol.plus === 0.1, 'one undo takes both back');
  if (!(await pc(() => window.partcraft.editing))) await edit();
  await dbl(d40); await box('kind').selectOption('pm'); await box('minus').fill('-0.05'); await box('minus').press('Enter'); await gone(); await wait();

  console.log('== goal 3: the diameter, an angle and a reference dimension');
  await dbl(dia); await box('kind').selectOption('lim'); await box('upper').fill('8.1'); await box('lower').fill('7.9'); await box('lower').press('Enter'); await gone(); await wait();
  ok((await dim(dia)).tol.upper === 8.1, 'the diameter takes limits');
  await dbl(ang); await box('kind').selectOption('pm'); await box('plus').fill('0.5'); await box('minus').fill('-0.5'); await box('dec').selectOption('1'); await box('minus').press('Enter'); await gone(); await wait();
  c = await dim(ang);
  ok(c.tol.plus === 0.5 && c.dec === 1, 'the angle takes degrees and decimals');
  await dbl(ref);
  ok(await page.locator('[data-dim-input]').isHidden(), 'a reference dimension shows the tolerance boxes without a value box: ' + JSON.stringify(await pc(() => ({ ed: window.partcraft.editing, st: document.querySelector('[data-status]')?.textContent, dims: window.partcraft.part.features.find((f) => f.type === 'sketch').sketch.constraints.filter((c) => c.driven).map((c) => c.id), box: !!document.querySelector('[data-sk-tol-box]') }))) + ' ref=' + ref);
  await box('kind').selectOption('pm'); await box('plus').fill('0.3'); await box('plus').press('Enter'); await gone(); await wait();
  ok((await dim(ref)).tol?.plus === 0.3 && (await dim(ref)).driven === true, 'and takes a tolerance');
  await pc(() => window.partcraft.editor.draw()); await shot('tol-5-all');
  ok((await pc(() => document.body.textContent.includes('Fully defined'))) || /fully/i.test(await status()), 'the sketch still reads fully defined or says nothing against it: ' + await status());
  await dbl(d20); await page.press('[data-dim-input]', 'Enter'); await gone(); await wait();
  ok(!(await dim(d20)).tol && !(await dim(d20)).dec, 'accepting a dimension without touching the list adds nothing');

  console.log('== goal 4: save and reopen');
  const saved = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  await open(saved); await edit();
  ok((await dim(d40)).tol.minus === -0.05 && (await dim(dia)).tol.lower === 7.9 && (await dim(ang)).dec === 1, 'the tolerances are there after reopening');

  console.log('== goal 5: the drawing');
  await open(saved);
  await h.tool('drawing');
  await page.waitForFunction(() => window.partcraft.mode === 'drawing' && window.partcraft.drawing?.sheet, null, { timeout: 60000 });
  const settled = async () => { await wait(200); await built(); await page.waitForFunction(() => window.partcraft.drawing?.sheet && window.partcraft.drawing.data && !window.partcraft.drawing.pending, null, { timeout: 30000 }); await wait(200); };
  const items = () => pc(() => window.partcraft.drawing.sheet.dims.map((q) => ({ id: q.id, text: q.text, box: q.box })));
  await settled();
  await page.locator('[data-props] [data-dim="modeldims"]').first().click(); await settled();
  let t = (await items()).map((q) => q.text);
  ok(t.includes('40 +0.1 / -0.05'), 'the 40 comes in with its tolerance: ' + t.join(' | '));
  ok(t.includes('Ø8.1 / Ø7.9'), 'the diameter with its limits');
  await shot('tol-6-drawing');
  const change = async (plus) => { await pc(([id, plus]) => { window.partcraft.commit('Tolerance', () => { window.partcraft.part.features.find((f) => f.type === 'sketch').sketch.constraints.find((k) => k.id === id).tol = { plus, minus: -plus }; }); }, [d40, plus]); await settled(); await wait(500); await settled(); };
  await change(0.2);
  t = (await items()).map((q) => q.text);
  ok(t.includes('40 ±0.2'), 'a later change of the sketch tolerance follows: ' + t.join(' | '));
  const item = (await items()).find((q) => q.text === '40 ±0.2');
  const p = await pc(([x, y]) => { const g = document.querySelector('[data-sheet] svg g').getScreenCTM(); const q = new DOMPoint(x, y).matrixTransform(g); return [q.x, q.y]; }, [(item.box[0] + item.box[2]) / 2, (item.box[1] + item.box[3]) / 2]);
  await page.mouse.click(p[0], p[1]); await wait(400);
  const panel = (n) => page.locator(`[data-props] [data-dim="${n}"]`).first();
  const sel = (n) => page.locator(`[data-props] [data-dim="${n}"] select, [data-props] select[data-dim="${n}"]`).first();
  ok(await sel('tol').inputValue() === 'sym', 'the drawing dimension\'s panel shows the inherited tolerance');
  await sel('tol').selectOption(''); await settled();
  t = (await items()).map((q) => q.text);
  ok(t.includes('40') && !t.includes('40 ±0.2'), 'None chosen on the drawing stays off: ' + t.join(' | '));
  await change(0.3);
  ok((await items()).some((q) => q.text === '40'), 'and stays off after another change in the sketch');
  ok(!h.problems.filter((x) => !/429/.test(x)).length, 'no errors on the page: ' + h.problems.filter((x) => !/429/.test(x)).join(' | '));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  if (process.argv.includes('--remote')) {
    // the workstation: the shared launcher, the lab session cookie from run.sh --lab
    const { launch, labCookie, BASE, machine } = await import('../gpu-remote/browser.mjs');
    const { exactInit, quietInit } = await import('./browser-harness.mjs');
    const OUT = path.join(REPO, 'tmp/shots/mw1169'); fs.mkdirSync(OUT, { recursive: true });
    let pass = 0, fail = 0;
    const say = (line) => { console.log(line); fs.appendFileSync(path.join(OUT, 'results.txt'), line + '\n'); };   // a file too: the last lines of a piped run can be lost
    fs.rmSync(path.join(OUT, 'results.txt'), { force: true });
    const ok = (c, m) => { if (c) { pass++; say('  ok   ' + m); } else { fail++; say('  FAIL ' + m); } };
    const exact = process.argv.includes('--exact');
    const browser = await launch({ webgl: true });
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    await ctx.addCookies(labCookie());
    await quietInit(ctx);
    if (exact) await exactInit(ctx); else await ctx.addInitScript(() => { try { localStorage.removeItem('partcraft.exactKernel'); } catch { /* no storage */ } });
    const page = await ctx.newPage();
    const problems = [];
    page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
    page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
    await page.goto(BASE + '/lab/partcraft', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 60000 });
    if (exact) await page.evaluate(() => window.partcraft.exactReady()); else await page.evaluate(() => window.partcraft.built());
    const h = { page, ok, problems, BASE, pc: (fn, a) => page.evaluate(fn, a), built: () => page.evaluate(() => window.partcraft.built()),
      shot: async (n) => { await page.waitForTimeout(150); await page.screenshot({ path: path.join(OUT, n + (exact ? '-exact' : '') + '.png') }); },
      tool: (c) => page.click(`.pc-tools [data-cmd="${c}"]`), statusText: () => page.textContent('[data-status]') };
    try { console.log('machine: ' + await machine(await browser.newPage())); await run(h); } catch (e) { fail++; say('  FAIL ' + (e.stack || e.message)); await page.screenshot({ path: path.join(OUT, 'zz-failure.png') }).catch(() => {}); }
    await browser.close();
    say(`\n${pass} passed, ${fail} failed`);
    process.exitCode = fail ? 1 : 0;
  } else {
    const { startHarness, cliArgs } = await import('./browser-harness.mjs');
    const h = await startHarness(cliArgs());
    try { await run(h); } catch (err) { await h.failed(err); }
    await h.finish();
  }
}
