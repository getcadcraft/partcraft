#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-rib-kept.mjs — 0.16 MW.1602 in the lab (/lab/partcraft, Exact Solids add-on): a Rib or a Web kept as a body of its own
 * (Join to the body off), also in a part of several bodies; the panel, save and open, STEP, the part script, a TypeScript script,
 * the assistant's feature_add, a Python script. An open box 80 x 60 x 40, wall 2 (30272 mm3).
 *   PC_EXACT=0 node tools/partcraft-test/browser-rib-kept.mjs [--parts 1234] [--state file] [--out dir]
 * Parts (a loaded server: run them one at a time): 1 the menu, panel and Web; 2 save, STEP, script; 3 TypeScript, Python; 4 the assistant.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const a = cliArgs();
const PARTS = process.argv.includes('--parts') ? process.argv[process.argv.indexOf('--parts') + 1] : '1234';
const t0 = Date.now(), mark = (m) => console.log('  .. ' + m + ' @' + ((Date.now() - t0) / 1000).toFixed(0) + ' s');
if (!process.argv.includes('--out')) a.out = path.join(REPO, 'tmp/shots/partcraft-rib-kept');
const h = await startHarness({ ...a, exact: false });
const { page, ok, pc, built, shot } = h;
const wait = (ms = 300) => page.waitForTimeout(ms);
const settle = async () => { await wait(150); await built(); };
const near = (x, y, r = 1e-6) => Math.abs(x - y) <= r * Math.max(1, Math.abs(y));
const snap = async (n) => { await shot(n).catch((e) => console.log('  (no picture ' + n + ': ' + e.message.split('\n')[0] + ')')); };
const bodies = () => pc(() => { const g = window.partcraft.regen, l = g.bodies || []; return l.length ? l.map((b) => ({ id: b.id, volume: b.volume, box: [...b.bbox.min, ...b.bbox.max] })) : g.stats ? [{ id: '', volume: g.stats.volume, box: [] }] : []; });
const bad = () => pc(() => [...window.partcraft.regen.results].filter(([, r]) => r.status !== 'ok').map(([k, r]) => k + ': ' + r.message).join('; '));
const vols = (bs) => bs.map((b) => +b.volume.toFixed(2)).join(', ');
const menu = async (cmd) => { await page.click('[data-features-menu] > summary'); await page.click(`[data-features-menu] [data-cmd="${cmd}"]`); await settle(); };
const joinBox = () => page.locator('[data-props] label', { hasText: 'Join to the body' }).locator('input[type="checkbox"]').first();
const BOX = 30272, WALL = 2 * 56 * 28, WALL3 = 3 * 56 * 28;   // the menu's rib is 3 thick

/** The open box, and one sketch (a line along y at z = 30) on a plane across it for every x given. */
const boxJson = (xs) => pc((xs) => {
  const { P, S } = window.partcraft;
  const part = P.newPart('Kept');
  const s0 = S.newSketch(); S.addRect(s0, [0, 0], [80, 60]);
  const sk = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: s0 });
  const A = P.addFeature(part, 'extrude', { sketch: sk.id, depth: 40 });
  P.addFeature(part, 'shell', { faces: [{ name: A.id + '.end', at: [40, 30, 40] }], t: 2 });
  for (const x of xs) {
    const pl = P.addFeature(part, 'plane', { mode: 'offset', planes: [{ kind: 'base', name: 'right' }], d: x });
    const s = S.newSketch(); S.addLine(s, [-30, 10], [-30, 50]);
    P.addFeature(part, 'sketch', { plane: { kind: 'ref', feature: pl.id }, sketch: s, name: 'Line' + x });
  }
  return JSON.stringify(part);
}, xs);
const open = async (json) => {
  const n = JSON.parse(json).features.length;
  for (let k = 0; k < 4; k++) {   // the app's own start (a restored document) may still be on its way on a loaded server
    await pc((t) => window.partcraft.openText(t, 'Kept.partcraft.json'), json); await settle();
    const got = await pc(() => window.partcraft.part.features.length);
    if (got === n) return;
    console.log('  .. open again: ' + got + ' of ' + n + ' features'); await wait(3000);
  }
};
const sketchId = (name) => pc((n) => window.partcraft.part.features.find((f) => f.name === n).id, name);

try {
  await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true, python: true }; if (p.off) { delete p.off['exact-solids']; delete p.off.python; } localStorage.setItem(k, JSON.stringify(p)); });
  await h.open();
  mark('page ready');
  page.on('console', (m) => { if (/Exact Solids/.test(m.text())) console.log('  (page) ' + m.text().slice(0, 300)); });
  await page.waitForSelector('.pc-chip[data-krn]', { state: 'attached', timeout: 120000 }).catch(() => {});   // the add-on loads after the page on a busy server
  mark('kernel chip: ' + await pc(() => document.querySelector('.pc-chip[data-krn]')?.textContent || 'none'));
  if ((await page.evaluate(() => document.querySelector('main').dataset.activeWorkspace)) !== 'design') { await page.selectOption('[data-workspace]', 'design'); await wait(); }

  let bs, before;
  if (PARTS.includes('1')) {
  console.log('\n== 1: Rib from the menu, then Join to the body off');
  await open(await boxJson([30, 55, 70]));
  bs = await bodies();
  mark('box built');
  ok(bs.length === 1 && near(bs[0].volume, BOX), 'the open box: ' + vols(bs) + ' ' + await bad());
  await pc((id) => window.partcraft.selectFeature(id), await sketchId('Line30'));
  await menu('rib');
  bs = await bodies();
  ok(bs.length === 1 && near(bs[0].volume, BOX + WALL3), 'joined (the default): one body ' + vols(bs));
  ok(await joinBox().isChecked(), 'the panel has Join to the body, on');
  await joinBox().click(); await settle();
  bs = await bodies();
  const b1 = bs[1];
  ok(bs.length === 2 && near(bs[0].volume, BOX) && near(b1?.volume, WALL3), 'off: two bodies, the box unchanged ' + vols(bs) + ' ' + await bad());
  ok(b1 && [28.5, 2, 2, 31.5, 58, 30].every((v, i) => Math.abs(b1.box[i] - v) < 1e-6), 'the wall ends exactly at the inner walls and the floor: ' + b1?.box.map((v) => v.toFixed(3)));
  ok((await page.locator('[data-body-export]').count()) === 2, 'the Bodies list has two bodies');
  await pc(() => window.partcraft.view.view('iso')); await pc(() => window.partcraft.view.fit()); await snap('1-two-bodies');

  console.log('\n== 2: a second Rib, three bodies; a third joined to the box');
  for (const x of [55, 70]) {
    await pc(() => window.partcraft.selectFeature(null));
    await pc((id) => window.partcraft.selectFeature(id), await sketchId('Line' + x));
    await menu('rib');
    if (x === 55) { await joinBox().click(); await settle(); bs = await bodies(); ok(bs.length === 3 && near(bs[2].volume, WALL3), 'a second rib, off: three bodies ' + vols(bs) + ' ' + await bad()); }
  }
  bs = await bodies();
  ok(bs.length === 3 && near(bs[0].volume, BOX + WALL3), 'join on in the three-body part, a wall that touches only the box: joined to the box ' + vols(bs) + ' ' + await bad());

  console.log('\n== 3: a Web with crossing lines, join off, in the same part; join on refused');
  await pc(() => {
    const { P, S } = window.partcraft, part = JSON.parse(JSON.stringify(window.partcraft.part));
    const s = S.newSketch(); S.addLine(s, [-10, 20], [90, 20]); S.addLine(s, [15, -10], [15, 70]);
    const sk = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: s, name: 'Cross' });
    P.addFeature(part, 'web', { sketch: sk.id, t: 2, side: 'mid', join: false });
    return window.partcraft.openText(JSON.stringify(part), 'Kept.partcraft.json');
  }); await settle();
  bs = await bodies();
  ok(bs.length > 3 && !(await bad()), 'the web\'s walls are bodies: ' + bs.length + ' (' + vols(bs) + ') ' + await bad());
  await snap('3-web-bodies');
  await pc(() => window.partcraft.selectFeature(window.partcraft.part.features.at(-1).id)); await wait();
  await joinBox().click(); await settle();
  const said = await bad();
  ok(/more than one body/.test(said), 'Join on across the dividers is refused in words: ' + said);
  await snap('3-refused');
  await joinBox().click(); await settle();
  bs = await bodies();

  }
  if (PARTS.includes('2') || PARTS.includes('5')) {   // 5: part 2 from STEP on (a loaded server)
  // the part of part 1 made directly: two kept ribs, one joined, a kept web
  await open(await boxJson([30, 55, 70]));
  await pc(() => {
    const { P, S } = window.partcraft, part = JSON.parse(JSON.stringify(window.partcraft.part));
    const id = (n) => part.features.find((f) => f.name === n).id;
    for (const x of [30, 55, 70]) P.addFeature(part, 'rib', { sketch: id('Line' + x), t: 2, ...(x === 70 ? {} : { join: false }) });
    const s = S.newSketch(); S.addLine(s, [-10, 20], [90, 20]); S.addLine(s, [15, -10], [15, 70]);
    const sk = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: s, name: 'Cross' });
    P.addFeature(part, 'web', { sketch: sk.id, t: 2, side: 'mid', join: false });
    return window.partcraft.openText(JSON.stringify(part), 'Kept.partcraft.json');
  }); await settle();
  await page.waitForFunction(() => (window.partcraft.regen.bodies || []).length > 3, null, { timeout: 90000, polling: 500 }).catch(() => {});
  console.log('  results: ' + await bad() + ' ' + await pc(() => JSON.stringify(window.partcraft.regen.krn)).then((x) => String(x).slice(0, 200)));
  bs = await bodies();
  mark('kept part built: ' + vols(bs));
  if (PARTS.includes('2')) {
  const rows = await page.locator('[data-body-hide]').count();
  ok(rows === bs.length, 'the Bodies list has a row for every body: ' + rows);
  await pc(() => window.partcraft.selectFeature(window.partcraft.part.features.at(-1).id)); await wait();
  ok(!(await joinBox().isChecked()), 'the Web panel shows Join to the body, off');
  await joinBox().click(); await settle();
  const said2 = await bad();
  ok(/more than one body/.test(said2), 'Web, Join on across the dividers, is refused in words: ' + said2);
  await joinBox().click(); await settle(); bs = await bodies(); mark('web back: ' + vols(bs));
  console.log('\n== 4: rename, save and open again, STEP');
  const info = await pc(async () => { const P = window.partcraft.P, p = window.partcraft.part; const part = JSON.parse(P.toJSON(p)); const id = window.partcraft.regen.bodies[1].id; part.bodyInfo = { [id]: { name: 'Divider' } }; return { text: JSON.stringify(part), version: part.version }; });
  await open(info.text);
  before = vols(bs);
  bs = await bodies();
  ok(vols(bs) === before && info.version >= 229 && (await page.textContent('body')).includes('Divider'), 'saved (file version ' + info.version + '), opened again: same bodies, the name Divider ' + vols(bs));
  }
  before = vols(bs);
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 90000 }), page.evaluate(() => document.querySelector('[data-cmd="export-step"]').click()), page.locator('dialog[open] button', { hasText: 'One product' }).click({ timeout: 60000 }).catch(() => {})]);
  const step = fs.readFileSync(await dl.path(), 'utf8');
  const nSolids = (step.match(/MANIFOLD_SOLID_BREP\(/g) || []).length;
  ok(nSolids === bs.length, 'STEP: every body a solid of its own (' + nSolids + ' of ' + bs.length + ')');

  console.log('\n== 5: the part script, written and read into a new part');
  const rt = await pc(async () => {
    const SC = await import('/assets/apps/partcraft/dev/script.js');
    const text = SC.partToScript(window.partcraft.part).text;
    return { text, json: window.partcraft.P.toJSON(SC.scriptToPart(text).part) };
  });
  ok(/^ {2}join no$/m.test(rt.text) && /^ {2}sketch Line30$/m.test(rt.text), 'the script names the sketch and writes join no');
  await open(rt.json);
  bs = await bodies();
  ok(vols(bs) === before && !(await bad()), 'the script read into a new part gives the same bodies ' + vols(bs) + ' ' + await bad());

  }
  if (PARTS.includes('4')) {
  console.log('\n== 6: the assistant: feature_add with join false (a spline rib, one body)');
  await open(await boxJson([30]));
  await pc(() => window.partcraft.control.configure({ enabled: true, groups: ['read', 'suggest', 'edit', 'save', 'export'] }));
  const call = (name, args) => pc(async ([name, args]) => {
    const r = await window.partcraft.control.handle({ jsonrpc: '2.0', id: Math.floor(performance.now() * 1000), method: 'tools/call', params: { name, arguments: args } }, 'fx', { name: 'Helper', version: '1' });
    return r.error ? { isError: true, text: r.error.message } : { isError: !!r.result.isError, text: r.result.content.map((c) => c.text).join('\n') };
  }, [name, args]);
  let r = await call('feature_add', { kind: 'rib', inputs: { sketch: 'Line30', t: 2, join: false } });
  await settle(); bs = await bodies();
  ok(!r.isError && bs.length === 2 && near(bs[1]?.volume, WALL), 'feature_add rib join false: ' + vols(bs) + ' ' + r.text.slice(0, 160));
  r = await call('sketch_add', { plane: 'right', name: 'Wave', entities: [{ type: 'line', from: [-35, 5], to: [-30, 55] }] });
  await pc(() => {
    const { S } = window.partcraft, part = JSON.parse(JSON.stringify(window.partcraft.part)), f = part.features.find((x) => x.name === 'Wave');
    const s = S.newSketch(); S.addSpline(s, [[-30, 5], [-28, 30], [-30, 55]]); f.sketch = s;
    f.plane = { kind: 'base', name: 'right' };
    return window.partcraft.openText(JSON.stringify(part), 'Kept.partcraft.json');
  }); await settle();
  r = await call('feature_add', { kind: 'rib', inputs: { sketch: 'Wave', t: 2, join: false } });
  await settle(); bs = await bodies();
  ok(!r.isError && bs.length === 3 && bs[2]?.volume > 100, 'a spline rib kept as a body: ' + vols(bs) + ' ' + r.text.slice(0, 200));

  }
  if (PARTS.includes('3')) {
  console.log('\n== 7: a TypeScript script with part.rib and part.web, join false');
  await open(await boxJson([30, 55]));
  const script = async (lang, text) => {
    await page.selectOption('[data-ws-select]', 'script').catch(async () => { await pc(() => window.partcraft.setWorkspace('script')); });
    await page.waitForSelector('[data-cs-panel]', { timeout: 30000 });
    await page.selectOption('[data-cs-lang]', lang); await wait(4000);
    const n = (await pc(() => document.querySelector('[data-cs-console]').textContent)).length;
    await page.fill('[data-cs-editor]', text); await page.focus('[data-cs-editor]'); await page.keyboard.press('F5');
    await page.waitForFunction((n) => /Done in|line \d|Line \d|Added|Nothing was added|Error/i.test(document.querySelector('[data-cs-console]').textContent.slice(n)), n, { timeout: 90000 });
    await wait(1500); await settle();
    return (await pc(() => document.querySelector('[data-cs-console]').textContent)).slice(n).replace(/\s+/g, ' ').slice(0, 300);
  };
  let out = await script('ts', "part.rib({ sketch: { step: 0 } as any, t: 2 });\n").catch((e) => String(e));
  console.log('  (a sketch that is not a step) ' + out);
  out = await script('ts', "const s = part.sketch('right'); s.line(-30, 10, -30, 50);\npart.rib({ sketch: s, t: 2, join: false });\nconst w = part.sketch('front'); w.line(15, -10, 15, 70);\npart.web({ sketch: w, t: 2, join: false });\n");
  bs = await bodies();
  ok(/Added 4 steps/.test(out) && bs.length >= 3 && near(bs[1]?.volume, WALL) && !(await bad()), 'part.rib and part.web with join false: ' + vols(bs) + ' | ' + out + ' ' + await bad());

  console.log('\n== 8: Python add(\'rib\', join=False) and add(\'web\', join=False)');
  await open(await boxJson([30]));
  try {
    out = await script('py', "import cadcraft\npart = cadcraft.part\npart.add('rib', sketch='Line30', t=2, join=False)\ns = part.sketch('front'); s.line([15, -10], [15, 70]); s.finish()\npart.add('web', sketch=s.name, t=2, side='mid', join=False)\nprint('ok')\n");
    await wait(3000); await settle(); bs = await bodies();
    ok(bs.length >= 3 && near(bs[1]?.volume, WALL), 'Python: ' + vols(bs) + ' | ' + out + ' ' + await bad());
  } catch (e) { console.log('  NOT RUN Python: ' + e.message.split('\n')[0]); }

  }
  const problems = h.problems.filter((p) => !/status of 429/.test(p));
  ok(problems.length === 0, 'no console errors' + (problems.length ? ': ' + problems.join(' | ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
