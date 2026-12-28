#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-step-pmi-write.mjs — MW.1365 in the real /lab/partcraft page: a block with a hole gets datums, frames and dimensions, the fit
 * class, basic and reference marks are set in the dimension's box, STEP AP242 is exported with the tick (the app's writer, then the Exact
 * Solids add-on's) and each file is opened again; every field is compared. AP214 greys the tick.
 *   tools/gpu-remote/run.sh --session mw1365 --lab -- tools/partcraft-test/browser-step-pmi-write.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE, remote } from '../gpu-remote/browser.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = path.join(REPO, remote ? 'tmp/shots' : 'tmp/mw1365/shots');
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d ? ' - ' + d : '')); } };

const browser = await launch({});
let ctx, page;
const problems = [];
const shot = (n) => page.screenshot({ path: path.join(SHOTS, n + '.png') });
const wait = (ms) => page.waitForTimeout(ms);
const built = () => page.waitForFunction(() => window.partcraft && !window.partcraft.inflight, null, { timeout: 90000 }).catch(() => {});
const status = () => page.evaluate(() => document.querySelector('[data-status]')?.textContent || '');

async function fresh(addon) {
  if (ctx) { await ctx.close(); await new Promise((r) => setTimeout(r, 6000)); }
  ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  await ctx.addCookies(labCookie());
  await ctx.addInitScript((on) => { try { performance.setResourceTimingBufferSize(6000); for (const [k, v] of [['cc-newhere', 'skipped'], ['cc-fit', 'never'], ['cc-tours', 'off'], ['cc-autofocus', 'off']]) localStorage.setItem(k, v); localStorage.setItem('cc-addons:partcraft', JSON.stringify({ on: on ? { 'exact-solids': true } : {} })); } catch { /* none */ } }, !!addon);
  page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) problems.push('console: ' + m.text()); });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  await page.goto(BASE + '/lab/partcraft', { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.partcraft, null, { timeout: 90000 });
  if (addon) await page.waitForFunction(() => !!window.ccExactSolids?.on, null, { timeout: 90000 }).catch(() => {});
  await built(); await wait(1500);
}

/** What the part's annotations say, each with the faces it stands on named by where they are (names differ after a re-import). */
const facts = () => page.evaluate(() => {
  const w = window.partcraft, faces = w.regen.faces;
  const where = (ref) => {
    const f = faces.filter((x) => x.name === ref.name).sort((a, b) => Math.hypot(...a.at.map((v, i) => v - ref.at[i])) - Math.hypot(...b.at.map((v, i) => v - ref.at[i])))[0];
    if (!f) return '?';
    if (f.type === 'cylinder') return 'round ' + f.r.toFixed(2);
    return 'flat ' + f.n.map((v) => Math.round(v)).join(' ').replace(/-0\b/g, '0');
  };
  const list = w.part.annotations || [];
  return {
    datums: list.filter((a) => a.kind === 'datum').map((a) => a.letter + ' on ' + where(a.on.ref)).sort(),
    frames: list.filter((a) => a.kind === 'fcf').map((a) => [a.char, a.tol, a.dia ? 'dia' : '', a.mod || '', (a.datums || []).map((d) => d.letter + (d.mod || '')).join('|'), where(a.on.ref)].join(' ')).sort(),
    dims: list.filter((a) => a.kind === 'dim').map((a) => [+a.val.toFixed(4), a.fit || '', a.basic ? 'basic' : '', a.ref ? 'ref' : '', a.plus ?? '', a.minus ?? ''].join(' ')).sort(),
    figures: [...document.querySelectorAll('[data-dim-figure]')].map((t) => t.textContent).sort(),
    boxes: document.querySelectorAll('[data-dim-basic]').length,
  };
});

async function setUp() {
  const json = await page.evaluate(() => {
    const { P, S } = window.partcraft, part = P.newPart('Tolerances'), sk = S.newSketch();
    S.addRect(sk, [0, 0], [60, 40]); S.addCircle(sk, [25, 20], 5);
    const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
    P.addFeature(part, 'extrude', { sketch: s1.id, depth: 20 });
    return P.toJSON(part);
  });
  // the app refuses to open another part while a build runs (the add-on's first build takes a while): ask again until it is open
  for (let i = 0; i < 40; i++) {
    await built();
    await page.evaluate((t) => window.partcraft.openText(t, 'Tolerances.partcraft.json'), json);
    await wait(1500);
    if (await page.evaluate(() => window.partcraft.part.name === 'Tolerances' && window.partcraft.part.features.length === 2)) break;
  }
  await built(); await wait(1500);
  if (await page.evaluate(() => !!window.ccExactSolids?.on)) await page.waitForFunction(() => !!window.partcraft.regen?.krn && window.partcraft.regen.faces?.length > 0 && window.partcraft.regen.stats?.volume > 0 && !window.partcraft.inflight, null, { timeout: 90000 }).catch(async () => console.log('    no exact build: ' + await status()));
  await wait(1000);
  console.log('    faces: ' + await page.evaluate(() => JSON.stringify({ krn: window.partcraft.regen?.krn?.method || window.partcraft.regen?.krn?.fallback || null, faces: (window.partcraft.regen?.faces || []).map((f) => f.type + (f.n ? ' ' + f.n.map(Math.round).join('') : '')) })));
  const marked = await page.evaluate(async () => {
    const at = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((u) => new RegExp('/partcraft/[^?]*/' + n + '\\.js').test(u));
    const A = await import(at('part-annotations')), TR = await import(at('topo-refs'));
    const w = window.partcraft, part = w.part, tbl = TR.tables(w.regen);
    const flat = (ax, sign) => tbl.faces.find((f) => f.type === 'plane' && Math.round(f.n[ax]) === sign);
    const hole = tbl.faces.find((f) => f.type === 'cylinder');
    const ref = (f) => ({ kind: 'face', ref: TR.refOf('face', f) }), on = (f) => ({ on: ref(f), at: [...f.at] });
    const bottom = flat(1, -1), top = flat(1, 1), sideB = flat(0, -1), side2 = flat(0, 1), endC = flat(2, -1), end2 = flat(2, 1);
    const errs = [];
    const run = (a) => { if (a.error) errs.push(a.error); return a; };
    for (const [L, f] of [['A', bottom], ['B', sideB], ['C', endC]]) run(A.addAnnotation(part, { kind: 'datum', ...on(f), letter: L }));
    run(A.addAnnotation(part, { kind: 'fcf', ...on(top), char: 'flatness', tol: 0.05, datums: [] }));
    run(A.addAnnotation(part, { kind: 'fcf', ...on(hole), char: 'position', tol: 0.1, dia: true, mod: 'M', datums: ['A', 'B', 'C'].map((letter) => ({ letter, mod: '' })) }));
    run(A.addAnnotation(part, { kind: 'fcf', ...on(side2), char: 'perpendicularity', tol: 0.02, datums: [{ letter: 'A', mod: '' }] }));
    const dia = run(A.addDimension(part, w.regen, { mode: 'diameter', refs: [ref(hole)] }));
    const basic = run(A.addDimension(part, w.regen, { mode: 'distance', refs: [ref(sideB), ref(hole)] }));
    const edge = tbl.edges.find((e) => e.type === 'line' && Math.abs(e.a[1] - e.b[1]) > 19);
    const len = run(A.addDimension(part, w.regen, { mode: 'length', refs: [{ kind: 'edge', ref: TR.refOf('edge', edge) }] }));
    run(A.addDimension(part, w.regen, { mode: 'distance', refs: [ref(endC), ref(end2)], plus: 0.1, minus: -0.2 }));
    const { P } = w;
    for (let i = 0; i < 40 && window.partcraft.inflight; i++) await new Promise((r) => setTimeout(r, 500));
    await w.openText(P.toJSON(part), 'Tolerances.partcraft.json');
    
    return { errs, dia: dia.id, basic: basic.id, len: len.id };
  });
  ok(marked.errs.length === 0, 'the block is annotated', marked.errs.join('; '));
  await built(); await wait(2500);
  await page.evaluate(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); });
  return marked;
}

async function box(id, fill) {
  await page.dblclick(`[data-annot-item="${id}"]`);
  await page.waitForSelector('[data-annot-dialog="dim"]');
  await fill((n) => page.locator(`[data-annot-dialog] [data-annot="${n}"]`));
  await page.click('[data-annot-apply]'); await wait(600);
}

async function exportStep(schema, file, tick = true) {
  await page.evaluate((c) => document.querySelector(`[data-cmd="${c}"]`).click(), schema === 'AP214' ? 'export-step214' : 'export-step');
  await page.waitForSelector('dialog[open] [data-step-pmi]', { timeout: 30000 });
  await shot(file + '-ask');
  const state = await page.evaluate(() => { const b = document.querySelector('[data-step-pmi]'); return { checked: b.checked, disabled: b.disabled, text: document.querySelector('[data-step-pmi-box]').textContent }; });
  if (!tick) await page.uncheck('dialog[open] [data-step-pmi]');
  const down = page.waitForEvent('download', { timeout: 90000 });
  await page.click('dialog[open] button[data-key="save"]');
  const d = await down, to = path.join(SHOTS, file + '.step');
  await d.saveAs(to);
  await wait(800);
  return { state, path: to, text: fs.readFileSync(to, 'utf8'), said: await status() };
}

async function reopen(file) {
  await fresh(false);
  await page.setInputFiles('[data-file]', file);
  await page.waitForSelector('dialog [data-mesh-import]', { timeout: 90000 });
  await page.click('dialog[open] button[data-key="new"]');
  await wait(1000);
  if (await page.locator('button[data-key="discard"]').count()) await page.click('button[data-key="discard"]');
  await page.waitForFunction(() => window.partcraft.part.annotations?.length, null, { timeout: 90000 });
  await built(); await wait(1500);
}

async function round(addon, name) {
  console.log('\n== ' + name);
  await fresh(addon);
  if (addon) ok(await page.evaluate(() => !!window.ccExactSolids?.on), 'Exact Solids is on');
  const ids = await setUp();
  await box(ids.dia, async (f) => { await f('fit').fill('H7'); });
  await box(ids.basic, async (f) => { await f('basic').check(); });
  await box(ids.len, async (f) => { await f('ref').check(); });
  const before = await facts();
  await shot(name + '-1-part');
  console.log('  figures: ' + before.figures.join(' | '));
  ok(before.figures.some((x) => x === 'Ø10 H7') && before.figures.includes('25') && before.figures.includes('(20)') && before.boxes >= 1, 'the view shows the fit, the boxed basic size and the reference in brackets', JSON.stringify([before.figures, before.boxes]));
  const out = await exportStep('AP242', name + '-with');
  ok(out.state.checked && !out.state.disabled, 'the tick is on for AP242');
  console.log('  said: ' + out.said);
  ok(/3 datums, 3 tolerances, 4 dimensions/.test(out.said) && !/Left out/.test(out.said), 'the line says what was written, nothing left out');
  if (addon) ok(!/PartCraft exact solid/.test(out.text) && !/written from the mesh/i.test(out.said), 'the add-on wrote the file');
  const plain = await exportStep('AP242', name + '-without', false);
  const strip = (s) => s.replace(/FILE_NAME\([^;]*;/, '');
  const a = strip(out.text), b = strip(plain.text), cut = b.lastIndexOf('ENDSEC;');
  ok(a.startsWith(b.slice(0, cut)) && /DATUM_FEATURE/.test(out.text) && !/DATUM_FEATURE/.test(plain.text), 'without the tick the solid is the same text and there is no data');
  await reopen(out.path);
  const after = await facts();
  await page.evaluate(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); });
  await wait(500);
  await shot(name + '-2-reopened');
  for (const k of ['datums', 'frames', 'dims']) ok(JSON.stringify(after[k]) === JSON.stringify(before[k]), k + ' come back: ' + JSON.stringify(after[k]), 'was ' + JSON.stringify(before[k]));
}

try {
  if (!process.argv.includes('--addon-only')) await round(false, 'app-writer');
  await round(true, 'exact-solids');
  console.log('\n== AP214');
  await fresh(false);
  await setUp();
  await page.evaluate(() => document.querySelector('[data-cmd="export-step214"]').click());
  await page.waitForSelector('dialog[open] [data-step-pmi]', { timeout: 30000 });
  ok(await page.evaluate(() => { const b = document.querySelector('[data-step-pmi]'); return b.disabled && !b.checked && /AP242/.test(document.querySelector('[data-step-pmi-box]').textContent); }), 'with AP214 the tick is greyed and says why');
  await shot('ap214');
  await page.click('dialog[open] button[data-key="cancel"]');
} catch (e) { fail++; console.log('  FAIL stopped: ' + e.message); try { await shot('stopped'); console.log('  status: ' + await status()); } catch { /* gone */ } }
ok(problems.length === 0, 'no console or page errors', problems.slice(0, 6).join(' ; '));
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
