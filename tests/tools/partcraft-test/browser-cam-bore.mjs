#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-cam-bore.mjs — MW.1752 on /lab/partcraft, by clicks: Bore milling of a 30 mm through and a 20 mm blind hole, Thread
 * milling of an M24×3 tapped hole and an M30×2 threaded boss, the program downloaded and read back, save, reopen, undo, copy.
 *   tools/gpu-remote/run.sh --session <name> --lab -- tools/partcraft-test/browser-cam-bore.mjs
 *   node tools/partcraft-test/browser-cam-bore.mjs        (here, headless, with the staff session)
 */
import fs from 'node:fs';
import path from 'node:path';
import { startHarness } from './browser-harness.mjs';
import { cliArgs } from './browser-harness.mjs';

const PART = {"format":"partcraft","version":3,"name":"Bores","units":"mm","resolution":64,"seq":12,"rollback":null,"features":[{"id":"f1","type":"sketch","name":"Sketch1","plane":{"kind":"base","name":"top"},"sketch":{"seq":21,"entities":[{"id":"p1","type":"point","x":0,"y":0},{"id":"p2","type":"point","x":160,"y":0},{"id":"l3","type":"line","p1":"p1","p2":"p2"},{"id":"p4","type":"point","x":160,"y":0},{"id":"p5","type":"point","x":160,"y":60},{"id":"l6","type":"line","p1":"p4","p2":"p5"},{"id":"p7","type":"point","x":160,"y":60},{"id":"p8","type":"point","x":0,"y":60},{"id":"l9","type":"line","p1":"p7","p2":"p8"},{"id":"p10","type":"point","x":0,"y":60},{"id":"p11","type":"point","x":0,"y":0},{"id":"l12","type":"line","p1":"p10","p2":"p11"}],"constraints":[{"id":"k13","type":"coincident","refs":["p2","p4"]},{"id":"k14","type":"coincident","refs":["p5","p7"]},{"id":"k15","type":"coincident","refs":["p8","p10"]},{"id":"k16","type":"coincident","refs":["p11","p1"]},{"id":"k17","type":"horizontal","refs":["l3"]},{"id":"k18","type":"horizontal","refs":["l9"]},{"id":"k19","type":"vertical","refs":["l6"]},{"id":"k20","type":"vertical","refs":["l12"]}]}},{"id":"f2","type":"extrude","name":"Extrude1","sketch":"f1","op":"add","end":"blind","depth":30,"reverse":false},{"id":"f3","type":"sketch","name":"Sketch2","plane":{"kind":"face","feature":"f2","face":"end"},"sketch":{"seq":3,"entities":[{"id":"p1","type":"point","x":25,"y":30},{"id":"c2","type":"circle","c":"p1","r":15}],"constraints":[]}},{"id":"f4","type":"extrude","name":"Extrude2","sketch":"f3","op":"cut","end":"through","depth":30,"reverse":false},{"id":"f5","type":"sketch","name":"Sketch3","plane":{"kind":"face","feature":"f2","face":"end"},"sketch":{"seq":3,"entities":[{"id":"p1","type":"point","x":60,"y":30},{"id":"c2","type":"circle","c":"p1","r":10}],"constraints":[]}},{"id":"f6","type":"extrude","name":"Extrude3","sketch":"f5","op":"cut","end":"blind","depth":15,"reverse":false},{"id":"f7","type":"sketch","name":"Sketch4","plane":{"kind":"face","feature":"f2","face":"end"},"sketch":{"seq":2,"entities":[{"id":"p1","type":"point","x":95,"y":30}],"constraints":[]}},{"id":"f8","type":"hole","name":"Hole1","sketch":"f7","kind":"tapped","d":21,"depth":30,"through":true,"cboreD":11,"cboreDepth":6,"reverse":false,"size":"M24"},{"id":"f9","type":"sketch","name":"Sketch5","plane":{"kind":"face","feature":"f2","face":"end"},"sketch":{"seq":3,"entities":[{"id":"p1","type":"point","x":135,"y":30},{"id":"c2","type":"circle","c":"p1","r":15}],"constraints":[]}},{"id":"f10","type":"extrude","name":"Extrude4","sketch":"f9","op":"add","end":"blind","depth":20,"reverse":false},{"id":"f11","type":"thread","name":"Thread1","faces":[{"name":"f10.side:c2","at":[135,40,-30]}],"form":"iso","size":"M30×2","length":null,"flip":false,"modelled":false,"clearance":0.1,"hand":"right","followClearance":true}],"formatVersion":3};

const { state } = cliArgs();
const h = await startHarness({ state, exact: false });
const { page, ok, pc, built, tool, shot } = h;
const study = () => pc(() => window.partcraft.part.studies?.manufacture);
const ops = () => pc(() => window.partcraft.part.studies.manufacture.ops);
const waitResult = async () => { await page.waitForTimeout(600); await page.waitForFunction(() => !!document.querySelector('[data-mgouges]') && !/Generating/.test(document.querySelector('[data-mprogram]')?.textContent || ''), null, { timeout: 150000 }); };
// a screen point that the view picks as the round face of radius r about the upright axis at x (its wall or, for a hole, its rim)
const roundPoint = (x, r) => pc(({ x, r }) => {
  const pcw = window.partcraft, view = pcw.view, THREE = pcw.host.THREE, rg = pcw.regen;
  const i = rg.faces.findIndex((f) => f.type === 'cylinder' && Math.abs(f.r - r) < 0.05 && Math.abs(f.axis.o[0] - x) < 0.01);
  if (i < 0) return null;
  const c = rg.faces[i].axis.o, rect = view.canvas.getBoundingClientRect(), box = rg.stats.bbox;
  const zc = c[2], tries = [];
  for (const y of [29, 28, 26, 23, 20, 18, 33, 36, 40, 45, 48]) for (let a = 0; a < 360; a += 10) tries.push([x + r * Math.cos(a * Math.PI / 180), y, zc + r * Math.sin(a * Math.PI / 180)]);
  for (const w of tries) {
    if (w[1] > box.max[1] + 1e-6) continue;
    const v = new THREE.Vector3(...w).project(view.camera);
    const sx = rect.left + (v.x + 1) / 2 * rect.width, sy = rect.top + (1 - v.y) / 2 * rect.height;
    if (document.elementFromPoint(sx, sy) !== view.canvas) continue;
    const hit = view.pickAt(sx, sy, { edges: false });
    if (hit && hit.kind === 'face' && hit.face === i) return { x: sx, y: sy };
  }
  return null;
}, { x, r });
const pick = async (x, r, what) => {
  const p = await roundPoint(x, r);
  ok(!!p, what + ' found on screen');
  if (p) { await page.mouse.click(p.x, p.y); await page.waitForTimeout(300); }
};
const param = async (k, v) => { await page.fill(`[data-mparam="${k}"]`, String(v)); await page.press(`[data-mparam="${k}"]`, 'Tab'); await page.waitForTimeout(250); };
const toolOf = async (id) => { await page.locator(`select:has(option[value="${id}"])`).first().selectOption(id); await page.waitForTimeout(250); };
const program = async (name) => {
  await waitResult();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-mpost]')]);
  const file = path.join(h.OUT, name);
  await dl.saveAs(file);
  return fs.readFileSync(file, 'utf8');
};

try {
  await h.open();
  await pc((t) => window.partcraft.openText(t, 'Bores.partcraft.json'), JSON.stringify(PART));
  await built();
  const errs = await pc(() => [...window.partcraft.regen.results.values()].filter((r) => r.status === 'error').map((r) => r.message));
  ok(!errs.length, 'the acceptance part builds in the lab ' + errs.join(' '));
  await page.selectOption('[data-workspace]', 'manufacture');
  await page.click('[data-mnew]');
  await page.waitForFunction(() => !!window.partcraft.part.studies?.manufacture);
  // a 10 mm and a 20 mm end mill of our own, made in the Tools tab from the starter tools
  await page.click('[data-mtab="tools"]');
  await shot('0-tools');
  await page.click('[data-mtab="ops"]');
  await pc(() => { const v = window.partcraft.view; v.view('iso'); v.fit(); });
  await page.waitForTimeout(700);

  console.log('\n== bore milling');
  ok(await page.isVisible('.pc-tools [data-cmd="manufacture-bore"]') && await page.isVisible('.pc-tools [data-cmd="manufacture-threadmill"]'), 'the toolbar has Bore mill and Thread mill');
  await tool('manufacture-bore');
  await page.waitForSelector('[data-mpick][aria-pressed="true"]');
  await pick(25, 15, 'the 30 mm hole');
  await pick(60, 10, 'the 20 mm hole');
  ok((await ops())[0].geo.faces.length === 2, 'both holes picked');
  await page.click('[data-mpick]');
  // the 6 mm starter mill set to 10 mm
  await page.click('[data-mtab="tools"]');
  await page.locator('.pc-list :text("T1 ")').first().click();
  await page.waitForTimeout(200);
  const dia = page.getByLabel('Diameter', { exact: false }).first();
  await dia.fill('10'); await dia.press('Tab'); await page.waitForTimeout(250);
  const flute = page.getByLabel('Flute length', { exact: false }).first();
  await flute.fill('35'); await flute.press('Tab'); await page.waitForTimeout(250);
  ok((await study()).tools.find((t) => t.id === 'em6').d === 10, 'T1 is now a 10 mm end mill');
  await page.click('[data-mtab="ops"]');
  await page.locator('.pc-list [data-mop]').first().click();
  await toolOf('em6');
  await waitResult();
  ok(await page.isVisible('[data-mborepath]'), 'the panel says the diameters milled: ' + (await page.textContent('[data-mborepath]')));
  ok((await pc(() => document.querySelector('[data-mgouges]').dataset.mgouges)) === '0', 'the simulation leaves no gouge');
  ok(await page.isVisible('[data-mparam="finishAllow"]') && await page.isVisible('[data-mparam="springPass"]') && await page.isVisible('[data-mparam="diaMin"]'), 'the bore settings are there');
  await shot('1-bore-path');
  const g = await program('bore.nc');
  const helical = g.split('\n').filter((l) => /^(N\d+ )?G0?[23] .*Z/.test(l));
  ok(helical.length > 20, `the program has ${helical.length} G2/G3 moves with Z`);
  ok(/G0?3 /.test(g) && !/\nG0?2 /.test(g), 'climb: counter-clockwise only');
  // a 20 mm cutter on the 20 mm hole is refused
  await page.click('[data-mtab="tools"]');
  await page.locator('.pc-list :text("T1 ")').first().click();
  await dia.fill('20'); await dia.press('Tab'); await page.waitForTimeout(300);
  await page.click('[data-mtab="ops"]');
  await page.locator('.pc-list [data-mop]').first().click();
  await page.waitForFunction(() => /too wide/.test(document.body.innerText), null, { timeout: 120000 });
  ok(true, 'a 20 mm cutter is refused: ' + (await pc(() => document.body.innerText.match(/[^\n]*too wide[^\n]*/)[0])));
  await shot('2-refused');
  await page.click('[data-mtab="tools"]');
  await page.locator('.pc-list :text("T1 ")').first().click();
  await dia.fill('10'); await dia.press('Tab'); await page.waitForTimeout(300);
  await page.click('[data-mtab="ops"]');
  await waitResult();
  // finished view
  await page.locator('[data-mplay]').focus(); await page.keyboard.press('End'); await page.waitForTimeout(600);
  await page.locator('[data-mshowstock]').check().catch(() => {});
  await page.waitForTimeout(1200);
  await shot('3-stock');

  console.log('\n== thread milling in the M24 hole');
  await tool('manufacture-threadmill');
  await page.waitForSelector('[data-mpick][aria-pressed="true"]');
  await pick(95, 10.5, 'the tapped hole');
  let o = (await ops())[1];
  ok(o && o.params.diameter === 24 && o.params.pitch === 3 && o.params.length > 20 && o.params.hand === 'right', 'size, pitch and length fill in from the part: ' + JSON.stringify(o && [o.params.diameter, o.params.pitch, o.params.length]));
  await page.click('[data-mpick]');
  ok((await study()).tools.some((t) => t.kind === 'threadmill'), 'a thread mill came with the operation');
  await waitResult();
  ok(await page.isVisible('[data-mthreadfrom]') && await page.isVisible('[data-mthreadnosim]'), 'the panel says where the size is from and that the stock picture leaves it out');
  ok(/24/.test(await page.textContent('[data-mthreadpath]')), 'runs on the major diameter: ' + (await page.textContent('[data-mthreadpath]')));
  ok((await page.locator('[data-mgroove]').count()) === 0, 'no Groove as a body for a thread');
  ok(Math.abs((await ops())[1].params.length - 30) < 0.01, 'thread length is the hole depth, 30');
  await shot('4-thread-hole');

  console.log('\n== thread milling on the boss');
  await tool('manufacture-threadmill');
  await page.waitForSelector('[data-mpick][aria-pressed="true"]');
  await pick(135, 15, 'the boss');
  await page.click('[data-mpick]');
  o = (await ops())[2];
  ok(o && o.params.diameter === 30 && o.params.pitch === 2 && Math.abs(o.params.length - 20) < 0.01, 'boss: M30 × 2 and 20 long: ' + JSON.stringify(o && [o.params.diameter, o.params.pitch, o.params.length]));
  await waitResult();
  ok(/27\.5/.test(await page.textContent('[data-mthreadpath]')), 'outside, on the minor diameter: ' + (await page.textContent('[data-mthreadpath]')));
  await shot('5-thread-boss');
  const g2 = await program('all.nc');
  // the M24 hole is at X = its place in the work frame; count the full turns by their Z step
  const turns = (text) => { let z = null; const steps = []; for (const l of text.split('\n')) { const m = l.match(/Z(-?[\d.]+)/); if (m) { if (/^(N\d+ )?G0?[23] /.test(l) && z !== null) steps.push(+(Math.abs(+m[1] - z)).toFixed(3)); z = +m[1]; } } return steps; };
  const s = turns(g2);
  ok(s.filter((v) => Math.abs(v - 1.5) < 2e-3).length > 10, 'half turns 1.5 mm apart in Z (3 mm a turn) in the hole');
  ok(s.filter((v) => Math.abs(v - 1) < 2e-3).length > 10, 'half turns 1 mm apart in Z (2 mm a turn) on the boss');
  // left hand reverses the boss
  const zs = () => pc(() => window.partcraft.part.studies.manufacture.ops[2].params.hand);
  await page.selectOption('[data-mparam="hand"]', 'left');
  await page.waitForTimeout(300);
  ok((await zs()) === 'left', 'left hand set on the boss');
  const g3 = await program('left.nc');
  ok(g3 !== g2, 'left hand changes the program');

  console.log('\n== lines-only post');
  await page.click('[data-mtab="setup"]');
  await page.locator('select:has(option[value="heidenhain"])').first().selectOption('heidenhain');
  await page.click('[data-mtab="ops"]');
  const hh = await program('lines.h');
  ok((hh.match(/ L X/g) || []).length > 500, 'the post with lines only writes the helices as short lines');
  await page.click('[data-mtab="setup"]');
  await page.locator('select:has(option[value="heidenhain"])').first().selectOption('grbl');
  await page.click('[data-mtab="ops"]');

  console.log('\n== undo, save, reopen, copy');
  const before = JSON.stringify((await study()).ops);
  await page.locator('[data-mtab="ops"]').focus(); await page.keyboard.press('Control+z'); await page.waitForTimeout(500);
  ok((await study()).setup.machine.post === 'heidenhain', 'undo takes the last change back');
  await page.locator('[data-mtab="ops"]').focus(); await page.keyboard.press('Control+Shift+z'); await page.waitForTimeout(500);
  const saved = await pc(async () => {
    const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/partcraft\/dev\/part\.js/.test(n));
    const P = await import(url);
    return P.toJSON(window.partcraft.part);
  });
  const text = typeof saved === 'string' ? saved : JSON.stringify(saved);
  ok(JSON.parse(text).version >= 257, 'saved as file version ' + JSON.parse(text).version);
  await pc((t) => window.partcraft.openText(t, 'Bores2.partcraft.json'), text);
  await built();
  ok(JSON.stringify((await study()).ops) === before, 'reopened: the three operations are as they were');
  await page.selectOption('[data-workspace]', 'manufacture');
  await page.click('[data-mtab="ops"]');
  await page.locator('.pc-list [data-mop]').first().click();
  await page.click('[data-mcopy]');
  await pc((t) => window.partcraft.openText(t, 'Other.partcraft.json'), JSON.stringify(PART));
  await built();
  await page.selectOption('[data-workspace]', 'manufacture');
  await page.click('[data-mnew]');
  await page.click('[data-mtab="ops"]');
  await page.click('[data-mpaste]');
  if (await page.isVisible('[data-mpasteok]')) await page.click('[data-mpasteok]');
  await page.waitForTimeout(600);
  const pasted = await ops();
  ok(pasted.length === 1 && pasted[0].type === 'bore', 'the bore operation pasted into another part: ' + JSON.stringify(pasted.map((x) => [x.type, x.geo.faces.length])));
  await shot('6-pasted');
  ok(!h.problems.length, 'no console errors ' + h.problems.join(' | '));
} catch (e) { await h.failed(e); }
await h.finish();
