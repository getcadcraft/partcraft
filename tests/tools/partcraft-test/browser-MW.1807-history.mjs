#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-MW.1807-history.mjs — makes the parts `partcraft history` and `deps` are checked against in https://getcadcraft.com/lab/partcraft
 * and saves them with the app's own Save: a plate (sketch, extrude, hole sketch on its top face, hole, pattern, fillet; `width` drives
 * a sketch dimension and the depth), the same with the hole suppressed and the bar above the fillet, and an assembly of three parts with
 * two joints. Saved files land in tmp/mw1807/; the commands are then run on them.
 *   tools/gpu-remote/run.sh --session mw1807 --lab -- tools/partcraft-test/browser-MW.1807-history.mjs [ip=<server>]
 * (CC_LAB_COOKIE_FIXED = an own test account's session, so other runs do not sign this one out)
 */
import fs from 'node:fs';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + JSON.stringify(d).slice(0, 700) + ')' : '')); } };
fs.mkdirSync('tmp/mw1807', { recursive: true });
// ip=<the server holding this lab>: the workstation's Chrome goes there when the public name points elsewhere
const ip = process.argv.find((x) => x.startsWith('ip='))?.slice(3);
const browser = await launch(ip && process.env.CC_GPU_REMOTE === '1' ? { args: ['--host-resolver-rules=MAP getcadcraft.com ' + ip, '--ignore-certificate-errors'] } : {});
const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 }, serviceWorkers: 'block', acceptDownloads: true });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('cc-fit', 'never'); localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-tours', 'off'); delete window.showSaveFilePicker; delete window.showOpenFilePicker; window.showSaveFilePicker = undefined; } catch (e) { /* */ } });
const page = await ctx.newPage(); const errs = [];
page.on('pageerror', (e) => { errs.push(e.message); console.log('  [pageerror] ' + e.message.slice(0, 200)); });
page.on('console', (m) => { if (m.type() === 'error') console.log('  [console] ' + m.text().slice(0, 250)); });
await page.goto(BASE + '/lab/partcraft', { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.partcraft, null, { timeout: 90000 }).catch(async (e) => { await page.screenshot({ path: 'tmp/mw1807/notready.png' }); console.log('  not ready: ' + await page.evaluate(() => location.href + ' | ' + document.title + ' | ' + document.body.innerText.slice(0, 400))); throw e; });
await page.evaluate(() => window.partcraft.ready);
await page.getByRole('button', { name: 'Not now' }).click({ timeout: 3000 }).catch(() => {});

const save = async (file) => {
  await page.evaluate(() => document.activeElement?.blur());
  const wait = page.waitForEvent('download', { timeout: 20000 });
  await page.keyboard.press('Control+s');
  const answer = page.locator('dialog[open] .is-primary').first();
  await answer.click({ timeout: 2500 }).catch(() => {});
  const d = await wait;
  await d.saveAs('tmp/mw1807/' + file);
  console.log('  saved ' + file + ' (the app named it ' + d.suggestedFilename() + ', ' + fs.statSync('tmp/mw1807/' + file).size + ' bytes)');
};
const built = () => page.evaluate(() => window.partcraft.built());
const facts = () => page.evaluate(() => { const p = window.partcraft; return { features: p.part.features.map((f) => [f.name, f.suppressed ? 'suppressed' : p.regen?.results.get(f.id)?.status]), rollback: p.part.rollback }; });

await page.evaluate(async () => {
  const { P, S } = window.partcraft, PR = await import('/assets/apps/partcraft/dev/params.js'), PP = await import('/assets/apps/partcraft/dev/params-part.js');
  const part = P.newPart('Plate'), sk = S.newSketch();
  const rect = S.addRect(sk, [0, 0], [40, 20]);
  const dim = S.addConstraint(sk, 'distance', [rect.lines[0]], 40);
  const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
  const e1 = P.addFeature(part, 'extrude', { sketch: s1.id, depth: 10 });
  const spots = S.newSketch(); S.addPoint(spots, 8, 8);
  const s2 = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: e1.id, face: 'end' }, sketch: spots });
  const hole = P.addFeature(part, 'hole', { sketch: s2.id, d: 4, through: true });
  P.addFeature(part, 'lpattern', { seeds: [hole.id], dir: { kind: 'world', axis: 'x' }, count: 3, spacing: 10 });
  P.addFeature(part, 'fillet', { edges: [{ faces: [e1.id + '.end', e1.id + '.side:' + rect.lines[0]], at: [20, 10, 0] }], r: 2 });
  const p = PP.paramsOf(part);
  PR.setVar(p, 'width', '40');
  PR.setLink(p, PP.partAdapter, part, s1.id + '.' + dim.id, 'width');
  PR.setLink(p, PP.partAdapter, part, e1.id + '.depth', 'width/4');
  await window.partcraft.built();
  await window.partcraft.openText(P.toJSON(part), 'Plate.partcraft.json');
  await window.partcraft.built();
});
await built();
let f = await facts();
ok(f.features.length === 6 && f.features.every((x) => x[1] === 'ok'), 'the plate builds in the lab: six steps, all built', f);
await page.screenshot({ path: 'tmp/mw1807/plate.png' });
const tree = await page.evaluate(() => [...document.querySelectorAll('.pc-node-name')].map((e) => e.textContent));
ok(['Sketch1', 'Extrude1', 'Sketch2', 'Hole1', 'LPattern1', 'Fillet1'].every((n) => tree.some((x) => x === n || x === '(−) ' + n)), 'the app’s tree names the six steps', tree);
await save('plate.partcraft.json');

await page.evaluate(async () => {
  const { P } = window.partcraft, part = P.readPart(P.toJSON(window.partcraft.part));
  part.features[3].suppressed = true; part.rollback = 5;
  await window.partcraft.openText(P.toJSON(part), 'Rolled.partcraft.json');
});
await built();
f = await facts();
ok(f.rollback === 5 && f.features[3][1] === 'suppressed', 'hole suppressed, bar above the fillet', f);
await save('rolled.partcraft.json');

await page.evaluate(async () => {
  const { P, S } = window.partcraft, A = await import('/assets/apps/partcraft/dev/assembly.js'), V = await import('/assets/apps/partcraft/dev/vec.js');
  const box = (name) => { const q = P.newPart(name), sk = S.newSketch(); S.addRect(sk, [0, 0], [10, 10]); P.addFeature(q, 'extrude', { sketch: P.addFeature(q, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }).id, depth: 10 }); return q; };
  const asm = A.newAssembly('Stack');
  const a = A.insertPart(asm, box('Block')), b = A.insertPart(asm, null, { pid: a.part, place: V.translation([20, 0, 0]) }), c = A.insertPart(asm, box('Cap'), { place: V.translation([40, 0, 0]) });
  const end = (i) => ({ inst: i.id, plane: { kind: 'face', feature: asm.parts[i.part].part.features[1].id, face: 'end' } });
  A.addJoint(asm, 'rigid', end(a), end(b)); A.addJoint(asm, 'revolute', end(b), end(c));
  await window.partcraft.openText(A.toJSON(asm), 'Stack.partcraft-asm.json');
});
await page.waitForTimeout(4000);
const names = await page.evaluate(() => [...document.querySelectorAll('.pc-node-name')].map((e) => e.textContent));
ok(['Block', 'Cap<1>', 'Rigid1', 'Revolute1'].every((n) => names.includes(n)), 'the assembly opens in the lab: two Blocks in one group, the Cap, two joints', names);
await page.screenshot({ path: 'tmp/mw1807/stack.png' });
await save('stack.partcraft-asm.json');

ok(!errs.length, 'no page errors', errs);
console.log(`${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
