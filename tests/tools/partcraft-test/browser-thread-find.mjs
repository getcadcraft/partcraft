#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: public_html/assets/apps/partcraft/dev public_html/assets/scripts public_html/assets/vendor/manifold-3d
/**
 * browser-thread-find.mjs — 0.16 MW.1427: Find threads on the lab page (the mesh kernel). An M8 bolt made by our own Thread is
 * written as STL and as STEP and opened through Open: the status line offers the search, the card lists M8, a click paints it,
 * Save as CSV, Make plain with a thread note (triangles, shank, thread), undo, the drawing callout, save and open again.
 *   node tools/partcraft-test/browser-thread-find.mjs [--state file] [--out dir]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const src = (rel) => pathToFileURL(path.join(DEV, rel)).href;
const args = cliArgs();
if (!process.argv.includes('--out')) args.out = path.join(HERE, '../../tmp/shots/partcraft-thread-find');
const TMP = path.join(args.out, 'files');
fs.mkdirSync(TMP, { recursive: true });

// the files: an M8 × 1.25 bolt (12 long) with a modeled thread, as STL and as STEP
(await import(src('i18n.js'))).init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const P = await import(src('part.js')), K = await import(src('kernel.js')), S = await import(src('sketch.js'));
const X = await import(src('export.js')), SE = await import(src('step-exact.js'));
const { default: Module } = await import(pathToFileURL(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js')).href);
const M = await Module(); M.setup();
{
  const part = P.newPart('bolt'), sk = S.newSketch(); S.addCircle(sk, [0, 0], 4);
  const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
  P.addFeature(part, 'extrude', { sketch: s.id, depth: 8 });
  const face = K.regenerate(part, M, { checkpoints: false }).faces.find((f) => f.type === 'cylinder');
  P.addFeature(part, 'thread', { faces: [{ name: face.name, at: face.at }], modelled: true, size: 'M8' });
  const r = K.regenerate(part, M, { checkpoints: false });
  fs.writeFileSync(path.join(TMP, 'bolt.stl'), Buffer.from(X.stlBinary({ positions: r.mesh.positions, indices: r.mesh.indices }, 'bolt')));
  fs.writeFileSync(path.join(TMP, 'bolt.step'), SE.stepExact(r, 'bolt', { segments: 64 }).text);
}
{
  // an M8 nut (8 high) as STEP, and a plate with twelve modeled M8 tapped holes as STL
  const part = P.newPart('nut'), sk = S.newSketch(); S.addCircle(sk, [0, 0], 7); S.addCircle(sk, [0, 0], 3.3235);
  const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
  P.addFeature(part, 'extrude', { sketch: s.id, depth: 8 });
  const face = K.regenerate(part, M, { checkpoints: false }).faces.find((f) => f.type === 'cylinder' && Math.abs(f.r - 3.3235) < 1e-3);
  P.addFeature(part, 'thread', { faces: [{ name: face.name, at: face.at }], modelled: true, size: 'M8' });
  fs.writeFileSync(path.join(TMP, 'nut.step'), SE.stepExact(K.regenerate(part, M, { checkpoints: false }), 'nut', { segments: 64 }).text);
  const F = await import(pathToFileURL(path.join(HERE, 'fixtures.mjs')).href);
  const p = P.newPart('twelve'), b = F.blockSketch(80, 60);
  const s1 = P.addFeature(p, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: b.sk });
  const e1 = P.addFeature(p, 'extrude', { sketch: s1.id, depth: 10 });
  const pts = S.newSketch(); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) S.addPoint(pts, 10 + 20 * i, 10 + 20 * j);
  const s2 = P.addFeature(p, 'sketch', { plane: { kind: 'face', feature: e1.id, face: 'end' }, sketch: pts });
  P.addFeature(p, 'hole', { sketch: s2.id, kind: 'tapped', d: 8, size: 'M8', threadDepth: null, through: true, csinkD: 12, csinkAngle: 90, modelled: true });
  const r = K.regenerate(p, M, { checkpoints: false });
  fs.writeFileSync(path.join(TMP, 'twelve.stl'), Buffer.from(X.stlBinary({ positions: r.mesh.positions, indices: r.mesh.indices }, 'twelve')));
}

const h = await startHarness({ ...args, exact: false });
const { page, ok, pc, built, shot } = h;
page.on('response', (r) => { if (r.status() === 429) console.log('  note: 429 ' + r.url()); });
const opened = async (name) => {
  await page.setInputFiles('[data-file]', path.join(TMP, name));
  await page.waitForSelector('[data-mesh-import]', { timeout: 60000 });
  await page.click('.pc-dialog button[data-key="new"]');
  await page.waitForFunction(() => window.partcraft.part.features.length === 1, null, { timeout: 60000 });
  await built();
};
const state = () => pc(() => { const p = window.partcraft, r = p.regen; return { types: p.part.features.map((f) => f.type), tris: r.mesh.indices.length / 3, vol: r.stats.volume, bad: [...r.results.values()].filter((x) => x.status !== 'ok').map((x) => x.message), radii: [...new Set(r.faces.filter((f) => f.type === 'cylinder').map((f) => +f.r.toFixed(4)))], threads: [...r.threads.values()].flatMap((t) => t.list.map((x) => [x.name, x.external, x.hand, +x.depth.toFixed(2)])) }; });

try {
  console.log('\n== Find threads');
  await page.addInitScript(() => { try { localStorage.removeItem('cc-workspace'); localStorage.removeItem('cc-workspace-app'); } catch { /* no storage */ } });
  await h.open();
  if ((await page.evaluate(() => document.querySelector('main').dataset.activeWorkspace)) !== 'design') { await page.selectOption('[data-workspace]', 'design'); await page.waitForTimeout(300); }

  for (const file of ['bolt.step', 'bolt.stl']) {
    await opened(file);
    await page.waitForSelector('[data-thread-offer]', { timeout: 60000 });
    ok((await page.textContent('[data-thread-offer]')) === 'Find threads…' && /1 modeled thread found/.test(await h.statusText()), `${file}: the status line offers the search: ${(await h.statusText()).trim()}`);
    await shot('threadfind-offer-' + file.replace('.', '-'));
    await page.click('[data-thread-offer]');
    await page.waitForSelector('[data-threadfind]');
    const rows = await page.$$eval('[data-thread-row]', (l) => l.map((r) => [...r.cells].slice(1).map((c) => c.textContent)));
    ok(rows.length === 1 && rows[0][0] === 'Outside' && rows[0][1] === 'M8×1.25' && rows[0][7] === '1', `${file}: one row: ${JSON.stringify(rows)}`);
  }
  await page.click('[data-thread-row="1"]');
  const marks = await page.evaluate(() => (window.partcraft.view3d.marks || []).map((m) => m.geometry.attributes.position.count / 3));
  ok(marks.length === 1 && marks[0] > 1000, `a click paints the thread (${marks} triangles)`);
  await shot('threadfind-row');
  const dl = page.waitForEvent('download');
  await page.click('[data-thread-csv]');
  const d = await dl, csv = path.join(args.out, d.suggestedFilename());
  await d.saveAs(csv);
  const lines = fs.readFileSync(csv, 'utf8').trim().split('\r\n');
  ok(lines.length === 2 && /M8×1\.25/.test(lines[1]), `CSV ${d.suggestedFilename()}: ${lines[1]}`);
  // the menu command opens and closes the card
  await page.click('[data-thread-close]');
  const item = page.locator('.pc-tools [data-cmd="view-threadfind"]').first();
  if (!(await item.isVisible())) await page.locator('[data-views-menu] summary').first().click();
  await item.click();
  await page.waitForSelector('[data-threadfind]');
  ok(true, 'the menu command opens the card');
  const before = await state();
  await page.click('[data-thread-tick="1"]');
  await page.click('[data-thread-plain]');
  await page.waitForFunction(() => window.partcraft.part.features.length === 3, null, { timeout: 60000 });
  await built(); await page.waitForTimeout(500);
  const after = await state();
  ok(after.types.join() === 'import,plainthread,thread' && !after.bad.length, `history: ${after.types} ${after.bad}`);
  ok(after.tris < 0.2 * before.tris, `triangles ${before.tris} → ${after.tris}`);
  ok(after.radii.join() === '4' && after.vol > Math.PI * 6.647 ** 2 / 4 * 8 && after.vol < Math.PI * 16 * 8 + 0.01, `the shank is a cylinder of 8: radii ${after.radii}, volume ${after.vol.toFixed(2)}`);
  ok(after.threads.length === 1 && after.threads[0][0] === 'M8×1.25' && after.threads[0][1] === true && Math.abs(after.threads[0][3] - 8) < 0.1, `cosmetic thread: ${JSON.stringify(after.threads)}`);
  ok(/Triangles: \d+ before, \d+ after/.test(await page.textContent('[data-thread-tris]')) && /No modeled thread/.test(await page.textContent('[data-threadfind]')), 'the card says the triangles before and after, and no thread is left');
  await shot('threadfind-plain');
  await pc(() => window.partcraft.undoRedo(true)); await built();
  const undone = await state();
  ok(undone.types.join() === 'import' && undone.tris === before.tris, `one Undo takes the thread's steps back: ${undone.types}`);
  // the assistant tools on the same part
  const call = (name, a = {}) => pc(async ([name, a]) => {
    const r = await window.partcraft.control.handle({ jsonrpc: '2.0', id: Math.floor(performance.now() * 1000), method: 'tools/call', params: { name, arguments: a } }, 'mw1427', { name: 'test', version: '1' });
    if (r.error) return { isError: true, text: r.error.message };
    return { isError: !!r.result.isError, text: r.result.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n'), data: r.result.structuredContent };
  }, [name, a]);
  await pc(() => window.partcraft.control.configure({ enabled: true, groups: ['read', 'edit'] }));
  const found = await call('part_find_threads');
  ok(!found.isError && found.data?.threads?.length === 1 && found.data.threads[0].size === 'M8', `part_find_threads: ${found.text?.slice(0, 200)}`);
  const made = await call('part_plain_threads', { threads: [1] });
  await built();
  ok(!made.isError && made.data?.made?.length === 1 && (await state()).types.join() === 'import,plainthread,thread', `part_plain_threads: ${made.text?.slice(0, 200)}`);
  // save and open again
  const text = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  await pc((t) => window.partcraft.openText(t, 'bolt.partcraft.json'), text); await built(); await page.waitForTimeout(500);
  const again = await state();
  ok(again.types.join() === 'import,plainthread,thread' && Math.abs(again.vol - after.vol) < 1e-6 && again.threads[0]?.[0] === 'M8×1.25', 'saved and opened again the same');
  // properties of the step
  await page.locator('[data-feature-id]').filter({ hasText: 'MakePlain' }).first().click().catch(() => console.log('  note: no tree row by that selector'));
  await page.waitForTimeout(500);
  await shot('threadfind-props');
  // the drawing shows the callout
  await h.tool('drawing');
  await page.waitForFunction(() => window.partcraft.mode === 'drawing', null, { timeout: 60000 });
  await page.waitForTimeout(4000);
  const callout = await page.evaluate(() => [...document.querySelectorAll('svg text')].map((x) => x.textContent).filter((s) => /M8/.test(s)));
  await shot('threadfind-drawing');
  console.log('  note: drawing texts with M8: ' + JSON.stringify(callout));
  // the nut, then twelve threads timed
  await h.open();
  await opened('nut.step');
  await page.waitForSelector('[data-thread-offer]', { timeout: 60000 });
  await page.click('[data-thread-offer]');
  await page.click('[data-thread-tick="1"]');
  await page.click('[data-thread-plain]');
  await page.waitForFunction(() => window.partcraft.part.features.length === 3, null, { timeout: 60000 });
  await built(); await page.waitForTimeout(500);
  const nut = await state();
  ok(nut.types.join() === 'import,plainthread,thread' && !nut.bad.length && nut.radii.some((x) => x > 3.1 && x < 3.5) && nut.threads[0]?.[0] === 'M8×1.25' && nut.threads[0][1] === false, `nut: tap drill hole with a tapped note: radii ${nut.radii}, ${JSON.stringify(nut.threads)}, triangles ${nut.tris}`);
  await shot('threadfind-nut');
  await h.open();
  await opened('twelve.stl');
  await pc(() => window.partcraft.control.configure({ enabled: true, groups: ['read'] }));
  const t0 = Date.now(), twelve = await call('part_find_threads'), ms = Date.now() - t0;
  ok(!twelve.isError && twelve.data?.threads?.length === 12 && twelve.data.threads.every((t) => t.size === 'M8') && ms < 5000, `twelve threads in ${ms} ms (${(await state()).tris} triangles): ${twelve.data?.threads?.length}`);
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
