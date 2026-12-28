#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-cam-deburr.mjs — MW.1783 on /lab/partcraft, by clicks: Deburr on a block with a pocket, a boss, two holes, a face
 * sloped 30° and a rounded edge: the edges found, the skipped ones counted, the simulation without a gouge, one chain left out by
 * a click and put back, a ball cutter, the program downloaded, save, reopen, and a file without Deburr keeping its version.
 *   tools/gpu-remote/run.sh --session <name> --lab -- tools/partcraft-test/browser-cam-deburr.mjs [exact]
 * Without "exact" the default kernel; with it, the exact one.
 */
import fs from 'node:fs';
import path from 'node:path';
import { startHarness, cliArgs } from './browser-harness.mjs';

const PART = {"format":"partcraft","version":2,"name":"Block","units":"mm","resolution":64,"seq":12,"rollback":null,"features":[{"id":"f1","type":"sketch","name":"Sketch1","plane":{"kind":"base","name":"top"},"sketch":{"seq":21,"entities":[{"id":"p1","type":"point","x":0,"y":0},{"id":"p2","type":"point","x":100,"y":0},{"id":"l3","type":"line","p1":"p1","p2":"p2"},{"id":"p4","type":"point","x":100,"y":0},{"id":"p5","type":"point","x":100,"y":60},{"id":"l6","type":"line","p1":"p4","p2":"p5"},{"id":"p7","type":"point","x":100,"y":60},{"id":"p8","type":"point","x":0,"y":60},{"id":"l9","type":"line","p1":"p7","p2":"p8"},{"id":"p10","type":"point","x":0,"y":60},{"id":"p11","type":"point","x":0,"y":0},{"id":"l12","type":"line","p1":"p10","p2":"p11"}],"constraints":[{"id":"k13","type":"coincident","refs":["p2","p4"]},{"id":"k14","type":"coincident","refs":["p5","p7"]},{"id":"k15","type":"coincident","refs":["p8","p10"]},{"id":"k16","type":"coincident","refs":["p11","p1"]},{"id":"k17","type":"horizontal","refs":["l3"]},{"id":"k18","type":"horizontal","refs":["l9"]},{"id":"k19","type":"vertical","refs":["l6"]},{"id":"k20","type":"vertical","refs":["l12"]}]}},{"id":"f2","type":"extrude","name":"Extrude1","sketch":"f1","op":"add","end":"blind","depth":20,"reverse":false},{"id":"f3","type":"sketch","name":"Sketch2","plane":{"kind":"base","name":"front"},"sketch":{"seq":13,"entities":[{"id":"p1","type":"point","x":82.67949192431122,"y":20},{"id":"p2","type":"point","x":100,"y":10},{"id":"l3","type":"line","p1":"p1","p2":"p2"},{"id":"p4","type":"point","x":100,"y":10},{"id":"p5","type":"point","x":110,"y":10},{"id":"l6","type":"line","p1":"p4","p2":"p5"},{"id":"p7","type":"point","x":110,"y":10},{"id":"p8","type":"point","x":110,"y":20},{"id":"l9","type":"line","p1":"p7","p2":"p8"},{"id":"p10","type":"point","x":110,"y":20},{"id":"p11","type":"point","x":82.67949192431122,"y":20},{"id":"l12","type":"line","p1":"p10","p2":"p11"}],"constraints":[]}},{"id":"f4","type":"extrude","name":"Extrude2","sketch":"f3","op":"cut","end":"blind","depth":60,"reverse":false},{"id":"f5","type":"sketch","name":"Sketch3","plane":{"kind":"face","feature":"f2","face":"end"},"sketch":{"seq":21,"entities":[{"id":"p1","type":"point","x":10,"y":15},{"id":"p2","type":"point","x":40,"y":15},{"id":"l3","type":"line","p1":"p1","p2":"p2"},{"id":"p4","type":"point","x":40,"y":15},{"id":"p5","type":"point","x":40,"y":45},{"id":"l6","type":"line","p1":"p4","p2":"p5"},{"id":"p7","type":"point","x":40,"y":45},{"id":"p8","type":"point","x":10,"y":45},{"id":"l9","type":"line","p1":"p7","p2":"p8"},{"id":"p10","type":"point","x":10,"y":45},{"id":"p11","type":"point","x":10,"y":15},{"id":"l12","type":"line","p1":"p10","p2":"p11"}],"constraints":[{"id":"k13","type":"coincident","refs":["p2","p4"]},{"id":"k14","type":"coincident","refs":["p5","p7"]},{"id":"k15","type":"coincident","refs":["p8","p10"]},{"id":"k16","type":"coincident","refs":["p11","p1"]},{"id":"k17","type":"horizontal","refs":["l3"]},{"id":"k18","type":"horizontal","refs":["l9"]},{"id":"k19","type":"vertical","refs":["l6"]},{"id":"k20","type":"vertical","refs":["l12"]}]}},{"id":"f6","type":"extrude","name":"Extrude3","sketch":"f5","op":"cut","end":"blind","depth":8,"reverse":false},{"id":"f7","type":"sketch","name":"Sketch4","plane":{"kind":"face","feature":"f2","face":"end"},"sketch":{"seq":5,"entities":[{"id":"p1","type":"point","x":52,"y":15},{"id":"c2","type":"circle","c":"p1","r":4},{"id":"p3","type":"point","x":52,"y":45},{"id":"c4","type":"circle","c":"p3","r":4}],"constraints":[]}},{"id":"f8","type":"extrude","name":"Extrude4","sketch":"f7","op":"cut","end":"blind","depth":10,"reverse":false},{"id":"f9","type":"sketch","name":"Sketch5","plane":{"kind":"face","feature":"f2","face":"end"},"sketch":{"seq":21,"entities":[{"id":"p1","type":"point","x":62,"y":42},{"id":"p2","type":"point","x":82,"y":42},{"id":"l3","type":"line","p1":"p1","p2":"p2"},{"id":"p4","type":"point","x":82,"y":42},{"id":"p5","type":"point","x":82,"y":57},{"id":"l6","type":"line","p1":"p4","p2":"p5"},{"id":"p7","type":"point","x":82,"y":57},{"id":"p8","type":"point","x":62,"y":57},{"id":"l9","type":"line","p1":"p7","p2":"p8"},{"id":"p10","type":"point","x":62,"y":57},{"id":"p11","type":"point","x":62,"y":42},{"id":"l12","type":"line","p1":"p10","p2":"p11"}],"constraints":[{"id":"k13","type":"coincident","refs":["p2","p4"]},{"id":"k14","type":"coincident","refs":["p5","p7"]},{"id":"k15","type":"coincident","refs":["p8","p10"]},{"id":"k16","type":"coincident","refs":["p11","p1"]},{"id":"k17","type":"horizontal","refs":["l3"]},{"id":"k18","type":"horizontal","refs":["l9"]},{"id":"k19","type":"vertical","refs":["l6"]},{"id":"k20","type":"vertical","refs":["l12"]}]}},{"id":"f10","type":"extrude","name":"Extrude5","sketch":"f9","op":"add","end":"blind","depth":8,"reverse":false},{"id":"f11","type":"fillet","name":"Fillet1","edges":[{"faces":["f2.end","f2.side:l3"],"at":[41.339746,20,0]}],"r":3,"run":true,"room":true}]};

const { state } = cliArgs();
const exact = process.argv.includes('exact');
const h = await startHarness({ state, exact });
const { page, ok, pc, built, tool, shot } = h;
const tag = exact ? 'x' : 'm';
const study = () => pc(() => window.partcraft.part.studies?.manufacture);
const ops = async () => (await study()).ops;
const waitResult = async () => { await page.waitForTimeout(600); await page.waitForFunction(() => !!document.querySelector('[data-mgouges]') && !/Generating/.test(document.querySelector('[data-mprogram]')?.textContent || ''), null, { timeout: 90000 }); };
const gouges = () => pc(() => document.querySelector('[data-mgouges]').dataset.mgouges);
const text = (sel) => pc((s) => document.querySelector(s)?.textContent || '', sel);
const version = () => pc(async () => {
  const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/partcraft\/dev\/part\.js/.test(n));
  const P = await import(url);
  const s = P.toJSON(window.partcraft.part);
  return typeof s === 'string' ? s : JSON.stringify(s);
});
// a screen point the view picks as a straight edge of the pocket mouth or another long top edge
const edgePoint = () => pc(() => {
  const pcw = window.partcraft, view = pcw.view, THREE = pcw.host.THREE, rg = pcw.regen;
  const rect = view.canvas.getBoundingClientRect();
  const list = rg.edges.map((e, i) => ({ e, i })).filter(({ e }) => e.type === 'line' && Math.abs(e.a[1] - 20) < 1e-6 && Math.abs(e.b[1] - 20) < 1e-6 && Math.abs(Math.hypot(e.b[0] - e.a[0], e.b[2] - e.a[2]) - 30) < 1e-3);   // the pocket's mouth
  for (const { e, i } of list) for (const u of [0.5, 0.35, 0.65, 0.2, 0.8]) {
    const w = [0, 1, 2].map((k) => e.a[k] + (e.b[k] - e.a[k]) * u);
    const v = new THREE.Vector3(...w).project(view.camera);
    const sx = rect.left + (v.x + 1) / 2 * rect.width, sy = rect.top + (1 - v.y) / 2 * rect.height;
    if (document.elementFromPoint(sx, sy) !== view.canvas) continue;
    const hit = view.pickAt(sx, sy, { edges: true });
    if (hit && hit.kind === 'edge' && hit.edge === i) return { x: sx, y: sy };
  }
  return null;
});

try {
  await h.open();
  await pc((t) => window.partcraft.openText(t, 'Block.partcraft.json'), JSON.stringify(PART));
  await built();
  const errs = await pc(() => [...window.partcraft.regen.results.values()].filter((r) => r.status === 'error').map((r) => r.message));
  ok(!errs.length, 'the acceptance part builds in the lab ' + errs.join(' '));
  const info = await pc(() => ({ exact: !!window.partcraft.regen.exact, faces: window.partcraft.regen.faces.length, edges: window.partcraft.regen.edges.length, round: window.partcraft.regen.faces.filter((f) => f.type === 'cylinder').length }));
  ok(info.exact === exact, 'kernel: ' + JSON.stringify(info));
  const plain = JSON.parse(await version()).version;
  await page.selectOption('[data-workspace]', 'manufacture');
  await page.click('[data-mnew]');
  await page.waitForFunction(() => !!window.partcraft.part.studies?.manufacture);
  await page.click('[data-mtab="ops"]');
  await pc(() => { const v = window.partcraft.view; v.view('iso'); v.fit(); });
  await page.waitForTimeout(500);

  console.log('\n== deburr with the 90° chamfer mill');
  ok(await page.isVisible('.pc-tools [data-cmd="manufacture-deburr"]'), 'the toolbar has Deburr');
  const rows = await pc(() => new Set([...document.querySelectorAll('.pc-tools [data-cmd^="manufacture-"]')].map((b) => Math.round(b.getBoundingClientRect().top))).size);
  ok(rows === 1, `the Manufacture toolbar buttons stay on one row (${rows})`);
  await tool('manufacture-deburr');
  await waitResult();
  let o = (await ops())[0];
  ok(o.type === 'deburr' && o.tool === 'ch90' && o.params.breakWidth === 0.2 && o.params.sharp === 30 && o.params.holes === true, 'added with the chamfer mill, 0.2 mm, 30°, holes on: ' + JSON.stringify([o.tool, o.params.breakWidth, o.params.sharp]));
  const facts = async () => (await pc(() => [...document.querySelectorAll('[data-mdeburrfound],[data-mdeburrunder],[data-mdeburrvertical],[data-mdeburrshallow],[data-mdeburrover],[data-mdeburrtrimmed]')].map((x) => x.textContent))).join(' | ');
  console.log('  facts: ' + await facts());
  ok(await page.isVisible('[data-mdeburrfound]') && await page.isVisible('[data-mdeburrunder]') && await page.isVisible('[data-mdeburrtrimmed]'), 'edges found, underside edges and trimmed chains are said');
  ok((await gouges()) === '0', 'the simulation reports no gouge (' + await gouges() + ')');
  ok(await page.isVisible('[data-mparam="breakWidth"]') && await page.isVisible('[data-mparam="sharp"]') && await page.isVisible('[data-mparam="holes"]') && await page.isVisible('[data-mpick]'), 'edge break, sharpness limit, holes and Leave out are there');
  await shot(tag + '1-deburr');
  const count = async () => Number((await text('[data-mdeburrfound]')).match(/\d+/)[0]);
  const all = await count();

  console.log('\n== leave a chain out');
  await page.click('[data-mpick]');
  const p = await edgePoint();
  ok(!!p, 'a top edge found on screen');
  if (p) {
    await page.mouse.click(p.x, p.y); await waitResult();
    o = (await ops())[0];
    ok(o.geo.edges.length > 0 && (await count()) === all - o.geo.edges.length, `a click left out ${o.geo.edges.length} edges: ${all} → ${await count()}`);
    await shot(tag + '2-left-out');
    await page.mouse.click(p.x, p.y); await waitResult();
    ok((await ops())[0].geo.edges.length === 0 && (await count()) === all, 'a second click puts the chain back');
    await page.mouse.click(p.x, p.y); await waitResult();
  }
  await page.click('[data-mpick]');
  const leftN = (await ops())[0].geo.edges.length;

  console.log('\n== save, reopen');
  const saved = await version();
  const v = JSON.parse(saved).version;
  ok(v >= 271 && plain < 271, `a file with Deburr is version ${v}, without it ${plain}`);
  const before = JSON.stringify(await ops());
  await pc((t) => window.partcraft.openText(t, 'Block2.partcraft.json'), saved);
  await built();
  ok(JSON.stringify(await ops()) === before && leftN > 0, 'reopened: the operation and its left-out chain are as they were');
  await page.selectOption('[data-workspace]', 'manufacture');
  await page.click('[data-mtab="ops"]');
  await page.locator('.pc-list [data-mop]').first().click();
  await waitResult();
  await page.click('[data-mdeburrall]');
  await waitResult();
  ok((await ops())[0].geo.edges.length === 0, 'Put all back clears the list');

  console.log('\n== the program and the stock');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-mpost]')]);
  const file = path.join(h.OUT, tag + '-deburr.nc');
  await dl.saveAs(file);
  const g = fs.readFileSync(file, 'utf8'), lines = g.split('\n').filter((l) => /^(N\d+ )?(G0?1 )?[XYZ]-?\d/.test(l) || /^(N\d+ )?G0?1 /.test(l));
  ok(lines.length > 40, `the program has ${lines.length} cutting lines`);
  // stock as the part (no margin), so the picture shows the breaks
  await pc(() => { const pcw = window.partcraft, st = JSON.parse(JSON.stringify(pcw.part.studies.manufacture)); st.setup.stock = { ...st.setup.stock, side: 0, top: 0, bottom: 0 }; st.ops[0].params.breakWidth = 1; pcw.host.setStudy('manufacture', st, 'stock'); });
  await page.click('[data-mtab="setup"]'); await page.click('[data-mtab="ops"]');
  await page.locator('.pc-list [data-mop]').first().click();
  await page.locator('[data-mparam="tolerance"]').fill('0.02'); await page.press('[data-mparam="tolerance"]', 'Tab');
  await waitResult();
  ok((await gouges()) === '0', 'a 1 mm break: no gouge (' + await gouges() + ')');
  await page.locator('[data-mplay]').focus(); await page.keyboard.press('End'); await page.waitForTimeout(500);
  await page.locator('[data-mshowstock]').check().catch(() => {});
  await page.waitForTimeout(1200);
  await shot(tag + '3-stock');

  console.log('\n== a ball cutter');
  await page.locator('select:has(option[value="bm6"])').first().selectOption('bm6');
  await waitResult();
  ok((await ops())[0].tool === 'bm6' && (await count()) > 0 && (await gouges()) === '0', `ball Ø6: ${await count()} edges, gouges ${await gouges()}`);
  ok(!(await page.isVisible('[data-mparam="tipOffset"]')), 'the tip offset is not shown for a ball');
  console.log('  facts: ' + await facts());
  await shot(tag + '4-ball');
  ok(!h.problems.length, 'no console errors ' + h.problems.join(' | '));
} catch (e) { await h.failed(e); }
await h.finish();
