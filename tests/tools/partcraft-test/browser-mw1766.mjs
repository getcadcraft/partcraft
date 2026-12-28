#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-mw1766.mjs — MW.1766 on the lab page: a glued joint is named in the assembly instructions (panel, Assemble, PDF, web
 * page, a chosen way, save and reopen), and Shell, Offset face and Move face refused for their size offer the largest that fits.
 *   node tools/partcraft-test/browser-mw1766.mjs --part glue|std|exact [--state <file>] [--out <dir>]
 */
// gpu-with: public_html/assets/apps/partcraft/dev public_html/assets/vendor/manifold-3d/current
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { startHarness, cliArgs } from './browser-harness.mjs';
import { makeOrderKit } from './test-asm-order.mjs';

const { state, out } = cliArgs();
const PART = process.argv[process.argv.indexOf('--part') + 1] || 'glue';
const EXACT = PART === 'exact';
const addon = (ctx) => ctx.addInitScript((on) => { try { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}) }; if (on) p.on['exact-solids'] = true; else delete p.on['exact-solids']; localStorage.setItem(k, JSON.stringify(p)); } catch { /* no storage */ } }, EXACT);
const h = await startHarness({ state, out, exact: false, init: addon });
const { page, ok, pc, built, shot } = h;
const DEV = '../../public_html/assets/apps/partcraft/dev/';
const kit = await makeOrderKit(null);   // part files are made here; the page builds them
const { A, P, SP, prism, at, end } = kit;
const S = await import(DEV + 'sketch.js'), K = await import(DEV + 'kernel.js'), B = await import(DEV + 'brep.js');
const { default: Module } = await import('../../public_html/assets/vendor/manifold-3d/current/manifold.js');
const M = await Module(); M.setup();

const download = async (click, name) => {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), click()]);
  const f = path.join(h.OUT, name);
  await dl.saveAs(f);
  return f;
};
const pdfText = (file) => {
  const b = fs.readFileSync(file), s = b.toString('latin1');
  let text = '';
  const re = /<< \/Length (\d+) \/Filter \/FlateDecode >>\nstream\n/g;
  for (let m; (m = re.exec(s));) text += zlib.inflateSync(b.subarray(m.index + m[0].length, m.index + m[0].length + Number(m[1]))).toString('latin1');
  return text;
};

async function glue() {
  console.log('\n== MW.1766 glue');
  const post = () => { const part = P.newPart('post'), sk = S.newSketch(); S.addCircle(sk, [0, 0], 5); const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }); P.addFeature(part, 'extrude', { sketch: s.id, depth: 10 }); return part; };
  const asm = A.newAssembly('Box');
  const base = A.insertPart(asm, prism('base', 60, 40, 10, [[0, 0, 5]]));
  const pin = A.insertPart(asm, post());
  const lid = A.insertPart(asm, prism('lid', 60, 40, 4, [[-20, 0, 1.7], [20, 0, 1.7]]));
  const j = A.addJoint(asm, 'rigid', end(base.id, [0, 0, 0], true), end(pin.id, [0, 0, 0], false));
  A.addJoint(asm, 'rigid', end(base.id, [0, 10, 0], true), end(lid.id, [0, 0, 0], false));
  let pid = null;
  for (const x of [-20, 20]) pid = A.insertPart(asm, pid ? null : SP.makeTemplate('iso4017', 'M3'), { pid, place: at(x, 14, 0) }).part;
  const plain = JSON.parse(A.toJSON(asm)).version;
  const wait = async () => { await pc(() => window.partcraft.asmBuilt()); await page.waitForTimeout(500); };
  const open = async (json, name) => { await pc(([s, n]) => window.partcraft.openText(s, n), [json, name]); await wait(); };
  const hows = () => page.$$eval('[data-order-list] > li', (l) => l.map((x) => [x.querySelector('div')?.textContent || '', x.querySelector('[data-order-how]')?.textContent || '']));
  const saved = () => pc(async () => (await import('/assets/apps/partcraft/dev/assembly.js')).toJSON(window.partcraft.asm));
  await open(A.toJSON(asm), 'Box.partcraft-asm.json');
  ok(JSON.parse(await saved()).version === plain && plain < 47, `without the mark the file keeps its version (${plain})`);
  await page.click(`[data-joint="${j.id}"]`);
  await page.locator('[data-joint-glued] input').check(); await wait();
  await page.locator('[data-joint-glue="glue"]').fill('wood glue'); await page.locator('[data-joint-glue="glue"]').press('Enter'); await wait();
  await page.locator('[data-joint-glue="glueNote"]').fill('clamp 30 minutes'); await page.locator('[data-joint-glue="glueNote"]').press('Enter'); await wait();
  const file = JSON.parse(await saved()), jj = file.joints.find((x) => x.id === j.id);
  ok(jj.glued === true && jj.glue === 'wood glue' && jj.glueNote === 'clamp 30 minutes' && file.version === 47, 'the joint panel marks it; saved as version ' + file.version);
  await shot('mw1766-1-joint');
  await open(JSON.stringify(file), 'Box1.partcraft-asm.json');   // nothing selected: the Assemble button shows
  await page.click('[data-order-start]'); await page.waitForTimeout(2000);
  let steps = await hows();
  const line = 'Glue post to base: spread wood glue on the faces that meet. Note: clamp 30 minutes';
  ok(steps[1]?.[1] === line, 'Assemble, step 2: ' + JSON.stringify(steps));
  await page.click('[data-order-go="1"]'); await page.waitForTimeout(2000);
  await shot('mw1766-2-assemble');
  const pdf = pdfText(await download(() => page.click('[data-order-pdf]'), 'mw1766-order.pdf'));
  ok(pdf.includes('You need: wood glue') && pdf.includes('Glue post to base'), 'the PDF read back names the glue at the front and in the step');
  await page.selectOption('[data-order-how-pick]', 'press'); await wait();
  ok((await hows())[1][1] === 'Press it in.', 'Press fit chosen by hand wins: ' + (await hows())[1][1]);
  await page.selectOption('[data-order-how-pick]', ''); await wait();
  ok((await hows())[1][1] === line, 'Worked out brings the glue line back');
  await page.click('[data-order-make]');
  await page.waitForFunction(() => window.partcraft.workspace === 'illustrate' && window.partcraft.WS.getWorkspace('illustrate')._state.doc, null, { timeout: 30000 });
  await page.waitForTimeout(800);
  const html = fs.readFileSync(await download(() => page.click('[data-il-ins-html], [data-il-ins-html="1"]'), 'mw1766.html'), 'utf8');
  ok(html.includes('You need: wood glue (1 step)') && html.includes(line), 'the web page says the same and lists the glue at the front');
  await page.selectOption('[data-workspace]', 'design'); await wait();
  // a chosen way, saved and reopened
  await open(JSON.stringify(file), 'Box2.partcraft-asm.json');
  await page.click('[data-order-start]'); await page.waitForTimeout(1500);
  await page.click('[data-order-go="1"]'); await page.waitForTimeout(1500);
  await page.selectOption('[data-order-how-pick]', 'press'); await wait();
  const kept = await saved();
  await open(kept, 'Box3.partcraft-asm.json');
  await page.click('[data-order-start]'); await page.waitForTimeout(1500);
  steps = await hows();
  const back = JSON.parse(await saved());
  ok(steps[1][1] === 'Press it in.' && back.joints.find((x) => x.id === j.id).glue === 'wood glue' && back.version === 47, 'save and reopen keeps the choice and the glue');
}

async function fit() {
  const prefix = EXACT ? 'exact' : 'std';
  console.log(`\n== MW.1766 size that fits (${prefix})`);
  const regen = (p) => K.regenerate(p, M, { checkpoints: false });
  const block = () => { const part = P.newPart('Block'), sk = S.newSketch(); S.addRect(sk, [0, 0], [40, 30]); const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }); P.addFeature(part, 'extrude', { sketch: s.id, depth: 20 }); return part; };
  const stepped = () => { const part = P.newPart('Step'), sk = S.newSketch(), pts = [[0, 0], [40, 0], [40, 10], [20, 10], [20, 20], [0, 20]]; for (let i = 0; i < pts.length; i++) S.addLine(sk, pts[i], pts[(i + 1) % pts.length]); const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk }); P.addFeature(part, 'extrude', { sketch: s.id, depth: 30 }); return part; };
  const flatAt = (part, y) => B.faceRef(regen(part).faces.find((x) => x.type === 'plane' && x.n?.[1] > 0.9 && Math.abs((x.at || x.o)[1] - y) < 1e-6));
  const settle = async () => { await built(); await page.waitForTimeout(500); await built(); };
  const openPart = async (part, name) => { part.name = name; await pc((t) => window.partcraft.openText(t, 'T.partcraft.json'), JSON.stringify(part)); await settle(); };
  const feat = (id) => pc((id) => ({ f: window.partcraft.part.features.find((x) => x.id === id), r: window.partcraft.regen.results.get(id), fb: window.partcraft.regen.krn?.fallback?.why || null, krn: !!window.partcraft.regen.krn }), id);
  const go = () => page.locator('.pc-right [data-largest-fit-go]');
  // Exact Solids builds the 12 mm shell of this box (walls and floor 12) and hands back the solid for thicker ones without a
  // refusal (as before this row), so there is no Shell button to press there
  const cases = [
    ...(EXACT ? [] : [['Shell', block, 'shell', (p) => ({ faces: [flatAt(p, 20)], t: 12 }), 't', (v) => v > 9.7 && v < 10]]),
    ['Offset face', stepped, 'offsetface', (p) => ({ faces: [flatAt(p, 10)], distance: -15 }), 'distance', (v) => v < -9.7 && v > -10],
    ['Move face', stepped, 'moveface', (p) => ({ faces: [flatAt(p, 10)], dir: 'normal', distance: -15 }), 'distance', (v) => v < -9.7 && v > -10],
  ];
  let n = 0;
  for (const [label, make, type, more, key, want] of cases) {
    const part = make(), f = P.addFeature(part, type, more(part));
    await openPart(part, label);
    await page.click(`.pc-tree [data-id="${f.id}"]`); await settle();
    let s = await feat(f.id);
    ok(s.r.status === 'error' && (await go().count()) === 1, `${label} ${f[key]} refused with a button (${s.r.info?.code}, ${s.krn ? 'exact' : 'mesh'} ${s.fb || ''}): ${s.r.message}`);
    await shot(`mw1766-${prefix}-${++n}-refused`);
    const t0 = Date.now();
    await go().first().click();
    await page.waitForFunction((id) => window.partcraft.regen.results.get(id)?.status === 'ok', f.id, { timeout: 90000 }).catch(() => {});
    await settle(); s = await feat(f.id);
    ok(s.r.status === 'ok' && want(s.f[key]), `${label}: the button set ${s.f[key]} and it builds, ${Date.now() - t0} ms; status: ${await h.statusText()}`);
    await shot(`mw1766-${prefix}-${n}-fixed`);
    await page.keyboard.press('Control+z'); await settle(); s = await feat(f.id);
    ok(s.r.status === 'error' && s.f[key] === f[key], `${label}: one Undo returns ${s.f[key]}`);
  }
  if (!EXACT) {
    let part = block(), f = P.addFeature(part, 'shell', { faces: [flatAt(part, 20)], t: 12 });
    f.walls = [{ ...B.faceRef(regen(block()).faces.find((x) => x.n?.[0] > 0.9)), t: 3 }];
    await openPart(part, 'Walls'); await page.click(`.pc-tree [data-id="${f.id}"]`); await settle();
    const s = await feat(f.id);
    ok((await page.locator('[data-largest-fit-walls]').count()) === 1, `a shell with its own walls says only the main wall changes (${s.r.message})`);
    await shot('mw1766-std-walls');
    part = stepped(); f = P.addFeature(part, 'moveface', { faces: [flatAt(part, 10)], dir: { v: [0, -15, 0] }, distance: 1 });
    await openPart(part, 'XYZ'); await page.click(`.pc-tree [data-id="${f.id}"]`); await settle();
    ok((await feat(f.id)).r.status === 'error' && (await go().count()) === 0, 'Move face by X, Y, Z has no button');
    part = block(); f = P.addFeature(part, 'shell', { faces: [flatAt(part, 20)], t: 12 });
    await openPart(part, 'Tool');
    await pc(() => window.partcraft.control.configure({ enabled: true, groups: ['read', 'edit'] }));
    const got = JSON.stringify(await pc(async (id) => { const r = await window.partcraft.control.handle({ jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'feature_largest_fit', arguments: { feature: id } } }, 'mw1766', { name: 'Helper', version: '1' }); return r.result?.structuredContent ?? r; }, f.id));
    ok(/"value":9\.8/.test(got) && (await feat(f.id)).f.t === 12, 'feature_largest_fit answers for a Shell without setting it: ' + got.slice(0, 160));
  }
}

try {
  await h.open();
  await (PART === 'glue' ? glue() : fit());
} catch (e) { ok(false, 'stopped: ' + (e.stack || e.message)); await shot('mw1766-stopped').catch(() => {}); }
const real = h.problems.filter((p) => !/status of 404/.test(p));   // every /lab page asks for /lab/host.json, which is not there
ok(!real.length, 'no page errors: ' + real.slice(0, 4).join(' | '));
await h.finish();
