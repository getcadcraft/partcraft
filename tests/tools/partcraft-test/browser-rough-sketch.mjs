#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-rough-sketch.mjs — 0.16 MW.1598: an assistant's rough sketch shown see-through before anything is built, in headless
 * Chromium at /lab/partcraft. The assistant's calls go as MCP messages through the window's own channel. Acceptance steps (a)
 * to (j) of docs/market-builds/MW.1598.md.
 *   PC_EXACT=0 node tools/partcraft-test/browser-rough-sketch.mjs [--state file] [--out dir]
 */
import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';

const DEV = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public_html/assets/apps/partcraft/dev');

export async function run(h) {
  const { page, ok, pc, built, shot } = h;
  const A = await import(pathToFileURL(DEV + '/assembly.js').href);
  page.setDefaultTimeout(120000);   // a busy server
  const settle = () => page.waitForTimeout(400);
  const call = (name, args = {}) => pc(async ([name, args]) => {
    const C = window.partcraft.control;
    const r = await C.handle({ jsonrpc: '2.0', id: Math.floor(performance.now() * 1000), method: 'tools/call', params: { name, arguments: args } }, 'mw1598', { name: 'Helper', version: '1' });
    return r.error ? { isError: true, text: r.error.message, content: [] } : { isError: !!r.result.isError, text: r.result.content.map((c) => c.text || '').join('\n'), data: r.result.structuredContent, content: r.result.content };
  }, [name, args]);
  const overlay = () => pc(() => {
    const o = window.partcraft.view3d.overlays.get('roughSketch');
    if (!o) return null;
    const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
    for (const c of o.children) if (c.userData.shape) c.traverse((m) => { const p = m.geometry?.attributes.position.array; if (p) for (let i = 0; i < p.length; i++) { min[i % 3] = Math.min(min[i % 3], p[i]); max[i % 3] = Math.max(max[i % 3], p[i]); } });
    return { ...o.userData.rough, drawnBox: { min, max }, shapeKids: o.children.filter((c) => c.userData.shape).length, labels: o.children.filter((c) => c.isSprite).map((c) => c.userData.words) };
  });
  const bar = () => pc(() => { const b = document.querySelector('[data-rough]'); return b ? { state: b.dataset.roughState, title: b.querySelector('[data-rough-title]').textContent, said: b.querySelector('[data-rough-said]')?.textContent || '', html: b.querySelectorAll('img,script').length } : null; });
  const partState = () => pc(() => JSON.stringify(window.partcraft.part) + '|' + window.partcraft.undoDepth);
  const stl = async () => {
    const [dl, r] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), call('part_export', { format: 'stl' })]);
    if (r.isError) throw new Error(r.text);
    return fs.readFileSync(await dl.path());
  };
  const picture = async (args = {}) => (await call('view_screenshot', { maxSize: 600, ...args })).content.find((c) => c.type === 'image')?.data;
  const differing = (a, b) => pc(async ([a, b]) => {
    const load = async (s) => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; };
    const x = await load(a), y = await load(b);
    let n = 0;
    for (let i = 0; i < x.length; i += 4) if (Math.abs(x[i] - y[i]) + Math.abs(x[i + 1] - y[i + 1]) + Math.abs(x[i + 2] - y[i + 2]) > 12) n++;
    return n;
  }, [a, b]);
  const SKETCH = { title: 'A tray with a round hole', shapes: [{ box: { min: [-20, -15, -10], max: [60, 35, 20] } }, { cylinder: { from: [20, 10, -10], to: [20, 10, 20], r: 10 }, hole: true }],
    sizes: [{ from: [-20, -15, 20], to: [60, -15, 20], text: '80 mm <b>wide</b>' }] };
  const change = () => call('param_set', { name: 'depth', value: 41 });
  const width = () => pc(() => window.partcraft.part.params.vars.find((v) => v.name === 'depth').expr);

  await page.evaluate(() => { try { localStorage.setItem('cadcraft.assistants.partcraft', JSON.stringify({ enabled: true, groups: ['read', 'edit', 'export'] })); } catch { /* none */ } });
  await page.reload({ waitUntil: 'load' });
  while (await page.$('[data-autosave-dialog][open] [data-autosave-discard]')) { await page.click('[data-autosave-dialog][open] [data-autosave-discard]').catch(() => {}); await page.waitForTimeout(150); }
  await page.waitForFunction(() => window.partcraft && window.partcraft.regen);
  const json = await pc(() => {
    const { P, S } = window.partcraft;
    const part = P.newPart('Block');
    const a = S.newSketch(); const r = S.addRect(a, [0, 0], [30, 20]);
    S.addConstraint(a, 'coincident', [a.entities.find((e) => e.id === r.lines[0]).p1, 'O']);
    const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: a });
    const e1 = P.addFeature(part, 'extrude', { sketch: s1.id, depth: 40 });
    part.params = { vars: [{ name: 'depth', expr: '40' }], links: [{ target: `${e1.id}.depth`, expr: 'depth' }] };
    return JSON.stringify(part);
  });
  await pc((t) => window.partcraft.openText(t, 'Block.partcraft.json'), json);
  await built(); await settle();
  const list = (await pc(async () => (await window.partcraft.control.handle({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, 'mw1598', { name: 'Helper', version: '1' })).result.tools.map((t) => t.name)));
  ok(['rough_sketch_show', 'rough_sketch_answer', 'rough_sketch_clear'].every((n) => list.includes(n)), 'the three tools are listed');

  console.log('\n== (a) a box with a hole and a size');
  await pc(() => window.partcraft.view3d.view('front'));
  await settle();
  // a spot on the block's front face, picked before the sketch is there
  const spot = await pc(() => { const v = window.partcraft.view3d; v.camera.updateMatrixWorld(); const r = v.canvas.getBoundingClientRect();
    const p = new (v.camera.position.constructor)(8, 6, 40).project(v.camera); return [r.left + (p.x + 1) / 2 * r.width, r.top + (1 - p.y) / 2 * r.height]; });
  const picked = async () => { await page.mouse.click(spot[0], spot[1]); await settle(); const s = await pc(() => JSON.stringify([window.partcraft.sel, window.partcraft.pick])); await page.keyboard.press('Escape'); await settle(); return s; };
  const pick0 = await picked();
  const stl0 = await stl(), before = await partState(), pic0 = await picture();   // an export stamps the file's time, so it goes first
  const r1 = await call('rough_sketch_show', SKETCH);
  await settle();
  ok(!r1.isError && r1.data.shapes === 2 && JSON.stringify(r1.data.box) === JSON.stringify({ min: [-20, -15, -10], max: [60, 35, 20] }), 'show: two shapes and the box: ' + r1.text.slice(0, 200));
  const o = await overlay();
  ok(o && o.shapeKids === 2 && o.holes === 1 && JSON.stringify(o.drawnBox) === JSON.stringify(r1.data.box), 'the overlay holds two shapes (one hole), its box matches: ' + JSON.stringify(o));
  ok(o.labels[0] === '80 mm <b>wide</b>', 'the size words are drawn as text');
  const b1 = await bar();
  ok(b1 && b1.state === 'waiting' && b1.title.endsWith('A tray with a round hole') && b1.html === 0, 'the bar shows the title: ' + b1?.title);
  ok((await partState()) === before, 'the part\'s JSON and the undo list are as before');
  ok(Buffer.compare(await stl(), stl0) === 0, 'the STL export has the same bytes (' + stl0.length + ')');
  await shot('rough-1-shown');

  console.log('\n== (b) a click goes through the sketch');
  const pick1 = await picked();
  ok(pick1 === pick0 && pick0 !== '[null,null]', 'a click on the face behind picks it: ' + pick1.slice(0, 120));

  console.log('\n== (g) the picture');
  const pic1 = await picture(), pic2 = await picture({ rough: true });
  const d1 = await differing(pic0, pic1), d2 = await differing(pic0, pic2);
  ok(d1 === 0, 'view_screenshot without rough has none of the sketch (' + d1 + ' pixels differ)');
  ok(d2 > 1500, 'with rough: true it has it (' + d2 + ' pixels differ)');
  ok((await pc(() => window.partcraft.view3d.overlays.get('roughSketch').visible)) === true, 'the sketch is still on screen afterwards');
  if (pic2) fs.writeFileSync(path.join(h.OUT, 'rough-1-tool-picture.png'), Buffer.from(pic2, 'base64'));

  console.log('\n== (c) Change it');
  const mid = await partState();
  await page.click('[data-rough-change]');
  await page.fill('[data-rough-words]', 'make it taller');
  await shot('rough-2-change-line');
  await page.click('[data-rough-send]');
  await settle();
  ok((await bar()).state === 'change' && /make it taller/.test((await bar()).said), 'the bar says what was sent');
  const held = await change();
  ok(held.isError && /make it taller/.test(held.text) && /rough_sketch_answer/.test(held.text), 'a change tool is refused with the words: ' + held.text.slice(0, 200));
  ok((await width()) === '40' && (await partState()) === mid, 'nothing changed: ' + (await width()) + ' ' + (await partState()).slice(-30) + ' / ' + mid.slice(-30));
  const a1 = await call('rough_sketch_answer');
  ok(a1.data.state === 'change' && a1.data.note === 'make it taller' && a1.data.note_from === 'the person', 'answer: change and the words');
  const went = await change(); await built(); await settle();
  ok(!went.isError && (await width()) === '41', 'after it is read the same call goes through: ' + went.text.slice(0, 120));
  await pc(() => document.activeElement?.blur()); await page.keyboard.press('Control+z'); await built(); await settle();

  console.log('\n== (f) a second show replaces the first; (d) Looks right');
  const r2 = await call('rough_sketch_show', { title: 'Taller', shapes: [{ box: { min: [0, 0, 0], max: [80, 80, 30] } }, { prism: { outline: [[0, 0], [20, 0], [10, 15]], plane: 'xz', from: 0, to: 30 } }, { line: { points: [[0, 90, 0], [80, 90, 0]] } }] });
  await settle();
  const o2 = await overlay();
  ok(!r2.isError && o2.shapeKids === 3 && o2.id === r2.data.id && r2.data.id !== r1.data.id && (await pc(() => document.querySelectorAll('[data-rough]').length)) === 1, 'the second sketch replaces the first: one bar, ' + o2.shapeKids + ' shapes');
  const wait = call('rough_sketch_answer', { wait: 30 });
  await page.waitForTimeout(500);
  await page.click('[data-rough-ok]');
  const a2 = await wait;
  await settle();
  ok(a2.data.state === 'ok', 'Looks right gives ok, a waiting reply comes back: ' + a2.data.state);
  ok((await overlay()).dim === true && (await bar()).state === 'ok', 'the sketch stays, fainter');
  const free = await change(); await built();
  ok(!free.isError, 'nothing is held after ok');
  await shot('rough-3-ok');
  await pc(() => document.activeElement?.blur()); await page.keyboard.press('Control+z'); await built(); await settle();

  console.log('\n== (e) Remove');
  await page.click('[data-rough-remove]');
  await settle();
  const a3 = await call('rough_sketch_answer');
  ok(a3.data.state === 'removed' && !(await overlay()) && !(await bar()), 'removed, the overlay and the bar are gone');
  const note = await change(); await built();
  ok(!note.isError && /removed your rough sketch/.test(note.text), 'the next change tool gets one notice and runs: ' + note.text.slice(-160));
  ok(!/removed your rough sketch/.test((await change()).text), 'only once');
  await built();
  await call('rough_sketch_show', SKETCH);
  ok((await call('rough_sketch_clear')).data.removed === true && !(await overlay()), 'rough_sketch_clear removes it');

  console.log('\n== (i) refusals');
  const many = await call('rough_sketch_show', { title: 'x', shapes: Array(61).fill({ box: { min: [0, 0, 0], max: [1, 1, 1] } }) });
  ok(many.isError && /60/.test(many.text), '61 shapes: ' + many.text.slice(0, 160));
  const nan = await call('rough_sketch_show', { title: 'x', shapes: [{ box: { min: [0, 'a', 0], max: [1, 1, 1] } }] });
  ok(nan.isError, 'a point that is not a number: ' + nan.text.slice(0, 160));
  const sk = await pc(() => window.partcraft.part.features.find((f) => f.type === 'sketch').id);
  await pc((id) => window.partcraft.editSketch(id), sk); await page.waitForFunction(() => window.partcraft.mode === 'sketch'); await settle();
  const insk = await call('rough_sketch_show', SKETCH);
  ok(insk.isError && /sketch is being edited/i.test(insk.text), 'with a sketch open: ' + insk.text.slice(0, 160));
  await pc(() => window.partcraft.exitSketch?.()); await built(); await settle();
  if ((await pc(() => window.partcraft.mode)) !== 'model') { await page.keyboard.press('Escape'); await settle(); }
  ok(!(await overlay()) && !(await bar()), 'no sketch was drawn by a refusal');

  console.log('\n== (h) a tab switch clears it');
  await call('rough_sketch_show', SKETCH);
  await settle();
  const second = await pc(() => { const { P } = window.partcraft; return P.toJSON(P.newPart('Other')); });
  await pc((t) => window.partcraft.openText(t, 'Other.partcraft.json'), second);
  await built(); await page.waitForTimeout(700);
  ok(!(await overlay()) && !(await bar()), 'another file in front: the sketch and bar are gone');
  ok((await call('rough_sketch_answer')).data.state === 'removed', 'answer: removed');
  await call('rough_sketch_show', SKETCH);
  await settle();
  await page.locator('[data-ptab-open]', { hasText: 'Block' }).click();
  await built(); await page.waitForTimeout(900);
  ok((await pc(() => window.partcraft.part.name)) === 'Block' && !(await overlay()) && !(await bar()), 'a tab switch clears it');

  console.log('\n== (j) an assembly: the assembly\'s coordinates');
  const blockPart = JSON.parse(json);
  const asm = A.newAssembly('Pair');
  A.insertPart(asm, blockPart);
  await pc((t) => window.partcraft.openText(t, 'Pair.partcraft-asm.json'), A.toJSON(asm));
  await page.waitForFunction(() => window.partcraft.mode === 'assembly'); await pc(() => window.partcraft.asmBuilt()); await page.waitForTimeout(800);
  const r4 = await call('rough_sketch_show', { title: 'A bracket beside it', shapes: [{ box: { min: [50, 0, 0], max: [90, 20, 40] } }] });
  await settle();
  const o4 = await overlay();
  ok(!r4.isError && o4 && JSON.stringify(o4.drawnBox) === JSON.stringify({ min: [50, 0, 0], max: [90, 20, 40] }), 'drawn at the assembly coordinates: ' + JSON.stringify(o4?.drawnBox) + ' ' + r4.text.slice(0, 100));
  await shot('rough-4-assembly');
  await page.click('[data-rough-remove]');
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { startHarness, cliArgs } = await import('./browser-harness.mjs');
  const h = await startHarness(cliArgs());
  try { await run(h); } catch (err) { await h.failed(err); }
  await h.finish();
}
