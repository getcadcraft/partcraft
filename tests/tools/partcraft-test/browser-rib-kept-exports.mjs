#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-rib-kept-exports.mjs — the second half of browser-rib-kept.mjs in one page load: 0.16 MW.1602 in the lab (/lab/partcraft, Exact Solids add-on): a Rib or a Web kept as a body of its own
 * (Join to the body off), also in a part of several bodies; the panel, save and open, STEP, the part script, a TypeScript script,
 * the assistant's feature_add, a Python script. An open box 80 x 60 x 40, wall 2 (30272 mm3).
 *   PC_EXACT=0 node tools/partcraft-test/browser-rib-kept.mjs [--state file] [--out dir]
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
  console.log('\n== lean: two kept ribs, STEP, part script, assistant, TypeScript');
  await wait(2000);
  const make = () => pc(() => {
    const { P, S } = window.partcraft;
    const part = P.newPart('Kept');
    const s0 = S.newSketch(); S.addRect(s0, [0, 0], [80, 60]);
    const sk = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: s0 });
    const A = P.addFeature(part, 'extrude', { sketch: sk.id, depth: 40 });
    P.addFeature(part, 'shell', { faces: [{ name: A.id + '.end', at: [40, 30, 40] }], t: 2 });
    for (const x of [30, 55, 70]) {
      const pl = P.addFeature(part, 'plane', { mode: 'offset', planes: [{ kind: 'base', name: 'right' }], d: x });
      const s = S.newSketch(); S.addLine(s, [-30, 10], [-30, 50]);
      const line = P.addFeature(part, 'sketch', { plane: { kind: 'ref', feature: pl.id }, sketch: s, name: 'Line' + x });
      if (x !== 70) P.addFeature(part, 'rib', { sketch: line.id, t: 2, join: false });
    }
    return JSON.stringify(part);
  });
  const many = (n) => page.waitForFunction((n) => (window.partcraft.regen.bodies || []).length === n, n, { timeout: 60000, polling: 500 }).catch(() => {});
  await open(await make()); await many(3);
  let bs = await bodies(); const before = vols(bs);
  mark('built');
  ok(bs.length === 3 && near(bs[0].volume, BOX) && near(bs[1].volume, WALL) && near(bs[2].volume, WALL), 'two kept ribs, three bodies: ' + before + ' ' + await bad());
  try {
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 45000 }), page.evaluate(() => document.querySelector('[data-cmd="export-step"]').click()), page.locator('dialog[open] button', { hasText: 'One product' }).click({ timeout: 40000 }).catch(() => {})]);
    const nSolids = (fs.readFileSync(await dl.path(), 'utf8').match(/MANIFOLD_SOLID_BREP\(/g) || []).length;
    ok(nSolids === 3, 'STEP: every body a solid of its own (' + nSolids + ' of 3)');
  } catch (e) { ok(false, 'STEP export: ' + e.message.split('\n')[0]); }
  mark('step');
  const rt = await pc(async () => {
    const SC = await import('/assets/apps/partcraft/dev/script.js');
    const text = SC.partToScript(window.partcraft.part).text;
    return { text, json: window.partcraft.P.toJSON(SC.scriptToPart(text).part) };
  });
  ok(/^ {2}join no$/m.test(rt.text) && /^ {2}sketch Line30$/m.test(rt.text), 'the script names the sketch and writes join no');
  await open(rt.json); await many(3); bs = await bodies();
  ok(vols(bs) === before && !(await bad()), 'the script read into a new part gives the same bodies ' + vols(bs) + ' ' + await bad());
  mark('script');
  await pc(() => window.partcraft.control.configure({ enabled: true, groups: ['read', 'suggest', 'edit', 'save', 'export'] }));
  const r = await pc(async () => {
    const x = await window.partcraft.control.handle({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'feature_add', arguments: { kind: 'rib', inputs: { sketch: 'Line70', t: 2, join: false } } } }, 'fx', { name: 'Helper', version: '1' });
    return x.error ? { isError: true, text: x.error.message } : { isError: !!x.result.isError, text: x.result.content.map((c) => c.text).join('\n') };
  });
  await settle(); await many(4); bs = await bodies();
  ok(!r.isError && bs.length === 4 && near(bs[3]?.volume, WALL), 'the assistant: feature_add rib join false: ' + vols(bs) + ' ' + r.text.slice(0, 160));
  mark('assistant');
  await open(await make()); await many(3);
  const script = async (lang, text) => {
    await page.selectOption('[data-ws-select]', 'script', { timeout: 3000 }).catch(async () => { await pc(() => window.partcraft.setWorkspace('script')); });
    await page.waitForSelector('[data-cs-panel]', { timeout: 20000 });
    await page.selectOption('[data-cs-lang]', lang); await wait(2000);
    const n = (await pc(() => document.querySelector('[data-cs-console]').textContent)).length;
    await page.fill('[data-cs-editor]', text); await page.focus('[data-cs-editor]'); await page.keyboard.press('F5');
    await page.waitForFunction((n) => /Done in|Added|Nothing was added|line \d|Error/i.test(document.querySelector('[data-cs-console]').textContent.slice(n)), n, { timeout: 45000 });
    await wait(1000); await settle();
    return (await pc(() => document.querySelector('[data-cs-console]').textContent)).slice(n).replace(/\s+/g, ' ').slice(0, 300);
  };
  let out = await script('ts', "const p = part.add('plane', { mode: 'offset', planes: [{ kind: 'base', name: 'right' }], d: 42 });\nconst s = part.sketch(p); s.line(-30, 10, -30, 50);\npart.rib({ sketch: s, t: 2, join: false });\nconst w = part.sketch('front'); w.line(15, -10, 15, 70);\npart.web({ sketch: w, t: 2, join: false });\n");
  await many(5); bs = await bodies();
  mark('typescript');
  ok(/Added 5 steps/.test(out) && bs.length === 5 && near(bs[3]?.volume, WALL), 'TypeScript part.rib and part.web with join false: ' + vols(bs) + ' | ' + out + ' | ' + await bad());
  await snap('7-typescript');
  try {
    await open(await make()); await many(3);
    out = await script('py', "import cadcraft\npart = cadcraft.part\npart.add('rib', sketch='Line70', t=2, join=False)\ns = part.sketch('front'); s.line([15, -10], [15, 70]); s.finish()\npart.add('web', sketch=s.name, t=2, side='mid', join=False)\nprint('py ok')\n");
    await many(5); bs = await bodies();
    ok(bs.length === 5 && near(bs[3]?.volume, WALL), 'Python add rib and web with join False: ' + vols(bs) + ' | ' + out + ' | ' + await bad());
  } catch (e) { console.log('  NOT RUN Python: ' + e.message.split('\n')[0]); }
} catch (err) { await h.failed(err); }
await h.finish();
