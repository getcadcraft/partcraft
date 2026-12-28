#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-edge-convert.mjs — Change to chamfer / Change to fillet (0.16 MW.1232) on the page: a box, two edges picked by clicks
 * and rounded to 3 with a hole after the fillet; the fillet selected in the history and changed to a chamfer (same entry, the
 * volume of a chamfer made by hand), Undo; a chamfer with distances 2 and 4 to a fillet with radii 2 and 4; an angle chamfer;
 * the disabled button with its reason on a full round, a fillet by width and a corner chamfer; an equation that moves with the
 * size; a later feature that stops building, named in the status line; then one change with Exact Solids, if it loads.
 *   node tools/partcraft-test/browser-edge-convert.mjs [--state <file>] [--out <dir>]
 */
import { startHarness, cliArgs } from './browser-harness.mjs';

const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
const { page, ok, pc, built, tool, shot, F } = h;
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;
const proj3 = (p) => pc((p) => { const v = window.partcraft.view; const q = new (v.camera.position.constructor)(p[0], p[1], p[2]).project(v.camera); const r = v.canvas.getBoundingClientRect(); return [r.left + (q.x + 1) / 2 * r.width, r.top + (1 - q.y) / 2 * r.height]; }, p);
const volume = async () => { await built(); return pc(() => window.partcraft.regen.stats.volume); };
const feature = (id) => pc((id) => window.partcraft.part.features.find((f) => f.id === id), id);
const result = (id) => pc((id) => window.partcraft.regen.results.get(id), id);
const openPart = async (part) => { await pc((t) => window.partcraft.openText(t, 'Block.partcraft.json'), JSON.stringify(part)); await built(); };
const select = async (id) => { await page.click(`.pc-tree [data-id="${id}"]`); await built(); };
const button = () => page.locator('.pc-right [data-edge-convert]');
const change = async () => { await button().click(); await built(); await page.waitForTimeout(150); return (await h.statusText()).trim(); };

try {
  const P = await import('../../public_html/assets/apps/partcraft/dev/part.js');
  const S = await import('../../public_html/assets/apps/partcraft/dev/sketch.js');
  const block = () => {
    const part = P.newPart('Block');
    const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: F.blockSketch(60, 40).sk });
    P.addFeature(part, 'extrude', { sketch: s1.id, depth: 20 });
    return part;
  };
  const holeAfter = (part) => {
    const sk = S.newSketch(); S.addPoint(sk, 30, 20);
    const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
    return P.addFeature(part, 'hole', { sketch: s.id, d: 8, through: true, reverse: true });
  };

  console.log('\n== box, fillet 3 on two edges by clicks, then a hole');
  await openPart(block());
  await pc(() => window.partcraft.view.view('iso'));
  await page.waitForTimeout(150);
  const vert = await pc(() => window.partcraft.regen.edges.map((e, i) => ({ i, at: e.at, faces: e.faces, side: e.faces.every((n) => n.includes('.side:')) })).filter((e) => e.side));
  const e1 = vert.find((e) => near(e.at[0], 0, 1e-4) && near(e.at[2], 0, 1e-4)), e2 = vert.find((e) => near(e.at[0], 60, 1e-4) && near(e.at[2], 0, 1e-4));
  const clickEdge = async (at, shift) => { const [x, y] = await proj3(at); if (shift) await page.keyboard.down('Shift'); await page.mouse.click(x, y); if (shift) await page.keyboard.up('Shift'); await page.waitForTimeout(40); };
  await clickEdge(e1.at, false);
  await clickEdge(e2.at, true);
  await tool('fillet');
  await built();
  const rIn = page.locator('.pc-right [data-param-key$=".r"]');
  await rIn.fill('3'); await rIn.press('Enter');
  await built();
  const fid = await pc(() => window.partcraft.part.features.at(-1).id);
  // the hole after it: added to the part the clicks made
  const made = await pc(() => JSON.parse(JSON.stringify(window.partcraft.part)));
  const withHole = P.readPart(made);
  const hole = holeAfter(withHole);
  await openPart(JSON.parse(P.toJSON(withHole)));
  const vFillet = await volume();
  ok((await result(fid)).status === 'ok' && (await result(hole.id)).status === 'ok' && (await feature(fid)).edges.length === 2, `box, Fillet1 r 3 on two edges, then a hole: ${vFillet.toFixed(3)} mm³`);

  const byHand = block();
  P.addFeature(byHand, 'chamfer', { edges: (await feature(fid)).edges, d: 3 });
  holeAfter(byHand);
  await openPart(byHand);
  const vHand = await volume();
  await openPart(JSON.parse(P.toJSON(withHole)));

  console.log('\n== fillet → chamfer');
  await select(fid);
  ok((await button().textContent()).trim() === 'Change to chamfer' && !(await button().isDisabled()) && /same edges/.test(await button().getAttribute('title')), 'the fillet\'s properties show Change to chamfer');
  await shot('ec-1-fillet');
  const order = await pc(() => window.partcraft.part.features.map((f) => f.id).join());
  let said = await change();
  let f = await feature(fid);
  ok(f.type === 'chamfer' && f.d === 3 && f.name === 'Chamfer1' && f.edges.length === 2 && (await pc(() => window.partcraft.part.features.map((x) => x.id).join())) === order, 'the same entry is Chamfer1, distance 3, two edges, still before the hole');
  ok(said === 'Fillet changed to a chamfer of 3 mm', 'status line: ' + said);
  const vCh = await volume();
  ok(near(vCh, vHand) && (await result(hole.id)).status === 'ok' && !near(vCh, vFillet, 1), `rebuilt: ${vCh.toFixed(3)} mm³, a chamfer made by hand gives ${vHand.toFixed(3)}`);
  ok(/Chamfer1/.test(await page.textContent(`.pc-tree [data-id="${fid}"]`)) && (await button().textContent()).trim() === 'Change to fillet', 'the history and the properties say chamfer now');
  await shot('ec-2-chamfer');
  await page.keyboard.press('Control+z');
  await built();
  f = await feature(fid);
  ok(f.type === 'fillet' && f.r === 3 && f.name === 'Fillet1' && near(await volume(), vFillet), 'one Undo: the fillet is back');

  console.log('\n== chamfer with distances 2 and 4 → fillet');
  const two = block();
  const edges = (await feature(fid)).edges;
  const c2 = P.addFeature(two, 'chamfer', { edges, d: 2, mode: 'two', d2: 4, angle: 45, flip: false });
  await openPart(two);
  await select(c2.id);
  said = await change();
  f = await feature(c2.id);
  const r2 = await result(c2.id);
  ok(f.type === 'fillet' && f.r === 2 && f.r2 === 4 && f.name === 'Fillet1', 'a fillet with radii 2 and 4');
  ok((await page.inputValue('.pc-right [data-param-key$=".r2"]')) === '4', 'the properties show the end radius 4');
  ok(r2.status === 'error' && said.startsWith('Chamfer changed to a fillet with radii 2 and 4 mm') && said.includes(r2.message), 'without Exact Solids it does not build, and the status line says so: ' + said);
  await shot('ec-3-two-radii');

  console.log('\n== distance and angle → fillet');
  const ang = block();
  const c3 = P.addFeature(ang, 'chamfer', { edges, d: 2, mode: 'angle', angle: 30, d2: 2, flip: false });
  await openPart(ang);
  await select(c3.id);
  said = await change();
  f = await feature(c3.id);
  ok(f.type === 'fillet' && f.r === 2 && f.angle === undefined && said === 'Chamfer changed to a fillet of radius 2 mm; its angle of 30° was dropped', 'angle dropped and said: ' + said);

  console.log('\n== refusals');
  for (const [label, type, props, want] of [
    ['full round', 'fillet', { edges: [], r: 2, full: [] }, /full round/i],
    ['fillet by width', 'fillet', { edges, r: 2, by: 'width', w: 3 }, /sized by width/],
    ['corner chamfer', 'chamfer', { edges: [], d: 2, mode: 'corner', corners: [] }, /corner chamfer/i],
  ]) {
    const p = block();
    const g = P.addFeature(p, type, props);
    await openPart(p);
    await select(g.id);
    const title = await button().getAttribute('title');
    ok((await button().isDisabled()) && want.test(title), `${label}: disabled, "${title}"`);
  }
  await shot('ec-4-refused');

  console.log('\n== an equation moves with the size; a later feature that stops building is named');
  const eq = block();
  const g = P.addFeature(eq, 'fillet', { edges, r: 3 });
  eq.params = { vars: [{ name: 'size', expr: '3' }], links: [{ target: g.id + '.r', expr: 'size' }] };
  await openPart(eq);
  await select(g.id);
  said = await change();
  let links = await pc(() => window.partcraft.part.params.links.map((l) => l.target + '=' + l.expr));
  ok((await feature(g.id)).d === 3 && links.join() === `${g.id}.d=size`, `the equation drives the distance now: ${links}; status: ${said}`);
  // a second chamfer on the edge between the first one's bevel face and the top: that face is renamed by the change
  const later = block();
  const a = P.addFeature(later, 'chamfer', { edges: [edges[0]], d: 6 });
  await openPart(later);
  const onBevel = await pc(() => { const e = window.partcraft.regen.edges.find((x) => x.faces.some((n) => /\.bevel:/.test(n)) && x.faces.some((n) => /\.end$/.test(n))); return e ? { faces: [...e.faces], at: [...e.at] } : null; });
  const second = P.addFeature(later, 'chamfer', { edges: [onBevel], d: 1 });
  await openPart(later);
  ok((await result(second.id)).status === 'ok', 'the later chamfer builds on the bevel face\'s edge');
  await select(a.id);
  said = await change();
  const res = await result(second.id);
  ok((await result(a.id)).status === 'ok' && res.status === 'error' && said === `Chamfer changed to a fillet of radius 6 mm. A later feature no longer builds: ${second.name}: ${res.message}`, 'the later feature is named: ' + said);
  await shot('ec-5-later');

  console.log('\n== with Exact Solids, if it loads');
  await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); });
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 30000 });
  await built();
  const on = await pc(() => !!(window.ccExactSolids && window.ccExactSolids.on));
  console.log(`  note: Exact Solids active: ${on}; kernel state: ${await pc(() => window.partcraft.exact.state)}`);
  if (on) {
    await openPart(two);
    await pc(() => window.partcraft.exactReady());
    await built();
    await select(c2.id);
    said = await change();
    console.log(`  note: two distances → two radii there: ${(await result(c2.id)).status}; ${said}`);
    await shot('ec-6-exact');
  }
  await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); delete p.on?.['exact-solids']; localStorage.setItem(k, JSON.stringify(p)); });
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
