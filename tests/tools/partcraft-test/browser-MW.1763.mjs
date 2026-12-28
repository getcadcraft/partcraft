#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// time-limit: 280
/**
 * browser-MW.1763.mjs — on /lab/partcraft: a Simulation study's report as a web page (static, modal, flow), a result older
 * than the study, two kept results compared, saved and opened again, one removed.
 *   tools/gpu-remote/run.sh --session mw1763 --lab --timeout 280 -- tools/partcraft-test/browser-MW.1763.mjs part=1   (then part=2)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = new URL('../../public_html/assets/apps/partcraft/dev/', import.meta.url).href;
const OUT = path.join(REPO, 'tmp/mw1763/shots');
const h = await startHarness({ ...cliArgs(), out: OUT, exact: false });
const { page, ok, pc } = h;
const wait = (ms = 150) => page.waitForTimeout(ms);
const second = process.argv.includes('part=2');   // the whole run is long for one time limit: part=1 and part=2

/** A part: a sketch on the front plane (rects and circles) extruded. */
async function partText(name, depth, draw) {
  const S = await import(DEV + 'sketch.js'), P = await import(DEV + 'part.js');
  const part = P.newPart(name);
  const sk = S.newSketch(); draw(S, sk);
  const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
  P.addFeature(part, 'extrude', { sketch: s1.id, op: 'add', end: 'blind', depth });
  return P.toJSON(part);
}
const openPart = async (text, name) => {
  await pc(([t, n]) => window.partcraft.openText(t, n), [text, name]);
  if (await page.$('dialog[open] button[data-key="discard"]')) await page.click('dialog[open] button[data-key="discard"]');
  await h.built(); await wait(300);
  await page.selectOption('[data-workspace]', 'simulation');
  await wait(300);
};
/** The study set from face normals; material and size given. */
const setStudy = (spec) => pc((spec) => {
  const w = window.partcraft, faces = w.regen.faces;
  const ref = (n) => { const f = faces.find((x) => x.n && x.n[0] * n[0] + x.n[1] * n[1] + x.n[2] * n[2] > 0.999); if (!f) throw new Error('no face ' + n); return { name: f.name, at: f.at }; };
  const s = JSON.parse(JSON.stringify(spec.study));
  for (const list of [s.constraints, s.loads, s.heat, s.flow?.openings]) for (const it of list || []) if (it.normal) { it.faces = [ref(it.normal)]; delete it.normal; }
  w.host.setStudy('simulation', s, 'study');
  w.host.renderPanel();
}, spec);
const solve = async (sel) => {
  await page.click('[data-sim-solve], [data-flow-solve]', { timeout: 10000 });
  await page.waitForSelector(sel, { timeout: 90000 }).catch(async (e) => { console.log('    status: ' + await h.statusText() + ' | ' + (await page.locator('.pc-msg').allInnerTexts()).join(' | ')); throw e; });
  await wait(400);
};
/** Save report → the window it opens. */
const report = async (tag) => {
  const [pop] = await Promise.all([page.waitForEvent('popup'), page.click('[data-sim-save-report]')]);
  await pop.waitForSelector('[data-r="print"]');
  await wait(300);
  const info = await pop.evaluate(() => ({
    text: document.body.innerText,
    imgs: [...document.querySelectorAll('img')].map((i) => ({ w: i.naturalWidth, h: i.naturalHeight, cap: i.alt, png: i.src.startsWith('data:image/png') })),
    nums: Object.fromEntries([...document.querySelectorAll('[data-num]')].map((r) => [r.dataset.num, r.lastElementChild.textContent])),
    supports: document.querySelectorAll('[data-r="supports"] li').length, loads: document.querySelectorAll('[data-r="loads"] li').length,
    reactions: [...document.querySelectorAll('[data-r="reactions"] tbody tr')].map((r) => [r.dataset.row, ...[...r.querySelectorAll('td')].map((c) => Number(c.textContent))]),
    stale: !!document.querySelector('[data-r="stale"]'), scripts: document.scripts.length, save: document.querySelector('[data-r="save"]')?.download,
  }));
  await pop.screenshot({ path: path.join(OUT, tag + '.png'), fullPage: true });
  try {
    const pdf = await pop.pdf({ format: 'A4', printBackground: true, path: path.join(OUT, tag + '.pdf') });
    info.pages = (pdf.toString('latin1').match(/\/Type\s*\/Page(?![s\w])/g) || []).length;
  } catch (e) { info.pages = 0; console.log('    no PDF: ' + e.message.split('\n')[0]); }
  await pop.close();
  await wait(200);
  return info;
};
const panelMaxVm = () => page.evaluate(() => document.querySelector('[data-sim-max-vm]')?.textContent);
const depth = async (d) => { await pc((d) => { const w = window.partcraft; w.host.commit('wall', () => { w.part.features.find((f) => f.type === 'extrude').depth = d; }); }, d); await h.built(); await wait(400); };
const keep = async (name) => {
  await page.click('[data-sim-keep]');
  await page.waitForSelector('dialog[open] [data-kept-name]');
  await page.fill('dialog[open] [data-kept-name]', name);
  await page.click('dialog[open] button[data-key="keep"]');
  await page.waitForFunction((n) => (window.partcraft.part.simKept || []).some((k) => k.name === n), name);
  await wait(300);
};

const study = { v: 1, kind: 'static', material: 'al6061', h: 2, elem: 'h8i', mesher: 'tet', modes: 4, seq: 3, constraints: [{ id: 'c1', type: 'fixed', normal: [-1, 0, 0] }, { id: 'c2', type: 'frictionless', normal: [0, -1, 0] }], loads: [{ id: 'l3', type: 'force', normal: [1, 0, 0], total: 120, dir: [0, -1, 0] }] };
try {
  if (!second) {
  console.log('== static report');
  await openPart(await partText('Bracket MW1763', 3, (S, sk) => S.addRect(sk, [0, 0], [60, 20])), 'Bracket MW1763.partcraft.json');
  await setStudy({ study });
  await wait();
  ok(await page.$('[data-sim-save-report]') === null, 'no Save report before a result');
  await solve('[data-sim-max-vm]');
  const vm = await panelMaxVm();
  const overlaysBefore = await pc(() => [...window.partcraft.view.overlays.keys()].sort().join());
  const a = await report('static');
  ok(a.text.includes('Bracket MW1763') && a.text.includes('Aluminum') && /tetrahedra/.test(a.text) && /Unknowns/.test(a.text), 'the page names the part, the material and the mesh counts');
  ok(a.supports === 2 && a.loads === 1, `two supports and one load in words (${a.supports}, ${a.loads})`);
  ok(a.imgs.length === 3 && a.imgs.every((i) => i.png && i.w >= 600 && i.h > 100), 'three pictures: ' + a.imgs.map((i) => `${i.cap} ${i.w}×${i.h}`).join(' | '));
  ok(vm && a.nums.maxVm && vm.startsWith(a.nums.maxVm.split(' ')[0]), `the highest stress is the panel's: page ${a.nums.maxVm}, panel ${vm}`);
  const sum = a.reactions.find((r) => r[0] === 'total'), load = a.reactions.find((r) => r[0] === 'load');
  ok(sum && load && [1, 2, 3].every((i) => Math.abs(sum[i] + load[i]) < 0.05), 'reactions sum to the load: ' + JSON.stringify([sum, load]));
  ok(!a.stale && a.scripts === 0 && /study report\.html$/.test(a.save), 'not stale, no script, Save link ' + a.save);
  ok(a.pages >= 1 && a.pages <= 5, 'printed to ' + a.pages + ' A4 pages');
  const after = await pc(() => ({ o: [...window.partcraft.view.overlays.keys()].sort().join(), plot: !!window.partcraft.view.overlays.get('simulation-plot'), sel: document.querySelector('[data-sim-plot]').value }));
  ok(after.o === overlaysBefore && after.plot && after.sel === 'vm', 'the view is put back as it was');
  await h.shot('static-panel');

  console.log('== a load edited without solving');
  await setStudy({ study: { ...study, loads: [{ ...study.loads[0], total: 300 }] } });
  await wait(300);
  ok(await page.isVisible('[data-sim-older]') && await page.isDisabled('[data-sim-keep]'), 'the panel says the result is older than the study; Keep is off');
  const s = await report('stale');
  ok(s.stale && /older than the study/.test(s.text) && /120 N/.test(s.text) && !/300 N/.test(s.text), 'the report says it is out of date and words the study as solved');

  console.log('== keep two results and compare');
  await setStudy({ study });
  await solve('[data-sim-max-vm]');
  const d1 = await pc(() => window.partcraft.undoDepth);
  await keep('3 mm wall');
  ok(await pc(() => window.partcraft.undoDepth) === d1, 'Keep makes no undo step');
  const size = await pc(() => window.partcraft.part.simKept[0].picture.length);
  ok(size > 1000 && size <= 24000, 'the kept picture is a JPEG of ' + size + ' characters');
  await depth(5);
  await solve('[data-sim-max-vm]');
  await keep('5 mm wall');
  await page.click('[data-sim-compare]');
  await page.waitForSelector('dialog[open] [data-kept-table="static"]');
  const cmp = await page.evaluate(() => ({ cols: [...document.querySelectorAll('[data-kept-column]')].map((c) => c.firstChild.textContent), pics: [...document.querySelectorAll('[data-kept-picture]')].filter((i) => i.naturalWidth > 50).length, diffs: [...document.querySelectorAll('[data-kept-row="maxVm"] [data-kept-diff]')].map((c) => c.dataset.keptDiff), scales: !!document.querySelector('[data-kept-scales]') }));
  ok(cmp.cols.length === 3 && cmp.cols[0].startsWith('3 mm wall') && cmp.cols[2] === 'Current result', 'two kept columns plus the current one: ' + cmp.cols.join(' | '));
  ok(cmp.diffs[0] === '' && /%\)$/.test(cmp.diffs[1]) && cmp.pics === 3 && cmp.scales, 'differences in percent and three pictures side by side: ' + JSON.stringify(cmp.diffs));
  await h.shot('compare');
  const [pop] = await Promise.all([page.waitForEvent('popup'), page.click('[data-kept-save]')]);
  await pop.waitForSelector('[data-r="compare"]');
  ok(await pop.evaluate(() => document.querySelectorAll('img').length === 3 && /5 mm wall/.test(document.body.innerText) && /%\)/.test(document.body.innerText)), 'Save comparison writes the same table as a page');
  await pop.screenshot({ path: path.join(OUT, 'comparison.png'), fullPage: true });
  await pop.close();
  await page.click('dialog[open] button[data-key="cancel"]');

  console.log('== saved and opened again; remove one');
  const text = await pc(() => window.partcraft.host.P.toJSON(window.partcraft.part));
  await openPart(text, 'again.partcraft.json');
  ok((await pc(() => (window.partcraft.part.simKept || []).map((k) => k.name).join())) === '3 mm wall,5 mm wall', 'both kept results are there after opening the saved part');
  await page.waitForSelector('[data-sim-compare]');
  await page.click('[data-sim-compare]');
  await page.click('dialog[open] [data-kept-remove="k1"]');
  ok((await pc(() => window.partcraft.part.simKept.map((k) => k.name).join())) === '5 mm wall' && (await page.$$('dialog[open] [data-kept-column]')).length === 1, 'Remove takes one column out; Compare works without a fresh result');
  await page.click('dialog[open] button[data-key="cancel"]');

  console.log('== modal report');
  await setStudy({ study: { ...study, kind: 'modal', h: 3, modes: 4 } });
  await solve('[data-sim-f1]');
  const m = await report('modal');
  ok(Object.keys(m.nums).filter((k) => k.startsWith('freq')).length === 4 && m.imgs.length === 4, `modal: ${Object.keys(m.nums).join()} and ${m.imgs.length} mode pictures`);

  } else {
  await openPart(await partText('Bracket MW1763', 5, (S, sk) => S.addRect(sk, [0, 0], [60, 20])), 'Bracket MW1763.partcraft.json');
  console.log('== buckling, heat and nonlinear reports');
  await setStudy({ study: { ...study, kind: 'buckling', h: 3, modes: 2, loads: [{ id: 'l3', type: 'force', normal: [1, 0, 0], total: 500, dir: [-1, 0, 0] }] } });
  await solve('[data-sim-lambda1]');
  const bk = await report('buckling');
  ok(bk.nums.factor1 && bk.imgs.length === 2, `buckling: factor ${bk.nums.factor1}, ${bk.imgs.length} shape pictures`);
  await setStudy({ study: { v: 1, kind: 'thermal', material: 'al6061', h: 3, elem: 'h8i', mesher: 'tet', modes: 4, seq: 5, constraints: [], loads: [], heat: [{ id: 'h4', type: 'temperature', normal: [-1, 0, 0], T: 100 }, { id: 'h5', type: 'temperature', normal: [1, 0, 0], T: 20 }] } });
  await solve('[data-sim-max-t]');
  const th = await report('thermal');
  ok(th.nums.maxT === '100 °C' && th.imgs.length === 2 && /Heat conditions/.test(th.text), `heat: ${th.nums.minT} to ${th.nums.maxT}, pictures ${th.imgs.map((i) => i.cap).join(' | ')}`);
  await setStudy({ study: { ...study, h: 6 } });   // coarse: the load is applied in increments, which takes long
  await page.selectOption('[data-sim-kind]', 'nonlinear');
  await solve('[data-sim-max-vm]');
  const nl = await report('nonlinear');
  ok(/Nonlinear/.test(nl.text) && nl.imgs.length >= 3, `nonlinear: ${nl.imgs.length} pictures (${nl.imgs.map((i) => i.cap).join(' | ')})`);

  console.log('== flow report');
  await openPart(await partText('Pipe MW1763', 30, (S, sk) => { S.addRect(sk, [-8, -8], [8, 8]); S.addCircle(sk, [0, 0], 4); }), 'Pipe.partcraft.json');
  await setStudy({ study: { v: 1, kind: 'flow', material: 'steel', h: null, elem: 'h8i', modes: 4, seq: 0, constraints: [], loads: [], flow: { v: 1, type: 'internal', fluid: 'water', h: 1, wall: 'interpolated', model: 'laminar', maxSteps: 40000, tol: 1e-6, seq: 2, openings: [{ id: 'o1', role: 'inlet', normal: [0, 0, -1], spec: 'velocity', value: 0.001 }, { id: 'o2', role: 'outlet', normal: [0, 0, 1], p: 0 }], ext: { speed: 1, dir: [1, 0, 0], up: null, down: null, side: null, refArea: null, lift: null } } } });
  await solve('[data-flow-dp]');
  const f = await report('flow');
  ok(f.nums.dp && /Pa/.test(f.nums.dp) && f.imgs.length === 2 && f.text.includes('Water') && f.imgs.every((i) => i.w >= 600), `flow: pressure drop ${f.nums.dp}, pictures ${f.imgs.map((i) => i.cap).join(' | ')}`);
  ok(await pc(() => !!window.partcraft.view.overlays.get('simulation-flow-plane')), 'the flow plot is back after the pictures');
  }
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ':\n    ' + h.problems.join('\n    ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
