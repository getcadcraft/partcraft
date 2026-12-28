#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: public_html/assets/apps/partcraft/dev
/**
 * browser-view-figure.mjs — 0.16 MW.1337 in the lab: /lab/partcraft, an L-shaped bracket stands in for the view cube (turns with the view,
 * clicked for Top and Front, saved with the part, back to the cube, the deleted body), a body of a part with two bodies (Exact Solids), the
 * cost of 600 triangles, and ModelCraft's cube unchanged.
 *   tools/gpu-remote/run.sh --session mw1337 --lab --timeout 600 -- tools/partcraft-test/browser-view-figure.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const a = cliArgs();
if (!process.argv.includes('--out')) a.out = path.join(REPO, 'tmp/mw1337/shots');
const h = await startHarness({ ...a, exact: false });
const { page, ok, pc, built, shot } = h;
const wait = (ms = 250) => page.waitForTimeout(ms);
const view = () => pc(() => window.partcraft.cubeView().dir.map((x) => +x.toFixed(3)));
const near = (p, q) => p.every((x, i) => Math.abs(x - q[i]) < 0.02);
const fig = () => pc(() => {
  const el = window.partcraft.viewCube.el, r = el.querySelector('svg').getBoundingClientRect();
  return { on: el.dataset.vcFigure === '1', faces: [...el.querySelectorAll('.vc-face')].filter((f) => f.getAttribute('display') !== 'none').length,
    polys: [...el.querySelectorAll('.vc-fig-poly')].filter((p) => p.getAttribute('display') !== 'none').map((p) => p.getAttribute('points')), box: [r.x, r.y, r.width, r.height].map(Math.round) };
});
/** A screen point over the figure where the cube says it is the side `key`. */
async function sidePoint(key) {
  const pts = await pc(() => [...window.partcraft.viewCube.el.querySelectorAll('.vc-fig-poly')].filter((p) => p.getAttribute('display') !== 'none').flatMap((p) => {
    const m = p.getScreenCTM(), n = p.points.numberOfItems, q = [...Array(n)].map((_, i) => p.points.getItem(i).matrixTransform(m));
    const c = q.reduce((s, v) => [s[0] + v.x / n, s[1] + v.y / n], [0, 0]);
    return [c, ...q.map((v) => [(v.x + 2 * c[0]) / 3, (v.y + 2 * c[1]) / 3])];
  }));
  for (const [x, y] of pts) {
    await page.mouse.move(x, y);
    const got = await pc(() => [window.partcraft.viewCube.el.dataset.vcHot, window.partcraft.viewCube.el.querySelector('.vc-figure title')?.textContent]);
    if (got[0] === key) return { x, y, title: got[1] };
  }
  return null;
}
const iso = async () => { await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await wait(700); };
const bracket = () => pc(() => {
  const { P, S } = window.partcraft, part = P.newPart('Bracket'), sk = S.newSketch();
  const pts = [[0, 0], [60, 0], [60, 10], [10, 10], [10, 50], [0, 50]];
  pts.forEach((p, i) => S.addLine(sk, p, pts[(i + 1) % pts.length]));
  const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk }).id;
  P.addFeature(part, 'extrude', { sketch: s, depth: 20 });
  return P.toJSON(part);
});
const openText = async (json) => { await pc((t) => window.partcraft.openText(t, 'Bracket.partcraft.json'), json); await built(); await wait(500); };

try {
  console.log('\n== 1. the bracket in place of the cube');
  await h.open();
  await openText(await bracket());
  await iso();
  const cube = await fig();
  ok(!cube.on && cube.faces === 3, 'starts with the cube: ' + cube.faces + ' faces');
  await shot('01-cube');
  const use = page.locator('[data-body-figure]').first();
  await use.scrollIntoViewIfNeeded();
  ok((await use.textContent()).trim() === 'Use as the view cube', 'the Part panel offers Use as the view cube');
  await use.click(); await wait(300);
  let f = await fig();
  ok(f.on && f.faces === 0 && f.polys.length >= 4 && f.box.join() === cube.box.join(), `the bracket is drawn in the same place and size (${f.polys.length} sides, ${f.box})`);
  ok((await page.locator('[data-body-figure]').first().textContent()).trim() === 'Back to the cube', 'the button now says Back to the cube');
  await shot('02-figure');

  console.log('\n== 2. it turns with the part; a drag on it orbits');
  const d0 = await view();
  const cv = await pc(() => { const r = window.partcraft.view.canvas.getBoundingClientRect(); return [r.x + r.width * 0.2, r.y + r.height * 0.75]; });
  await page.mouse.move(...cv); await page.mouse.down(); await page.mouse.move(cv[0] + 160, cv[1] - 40, { steps: 8 }); await page.mouse.up(); await wait(600);
  const d1 = await view(), f1 = await fig();
  ok(!near(d0, d1) && f1.polys.join('|') !== f.polys.join('|'), 'orbiting the part turns the small bracket');
  await shot('03-orbited');
  const p = await sidePoint('front') || await sidePoint('right') || await sidePoint('top');
  await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.move(p.x + 50, p.y + 10, { steps: 6 }); await page.mouse.up(); await wait(500);
  ok(!near(await view(), d1), 'dragging on the small bracket orbits the view');

  console.log('\n== 3. click a side');
  await iso();
  const top = await sidePoint('top');
  ok(top && top.title === 'Top', 'pointing at its top side names Top');
  await page.mouse.click(top.x, top.y); await wait(900);
  ok(near(await view(), [0, -1, 0]) || near(await view(), [0, 0, -1]), 'clicking it goes to Top: ' + await view());
  const dirTop = await pc(() => window.partcraft.viewCube.el.dataset.vcView);
  ok(dirTop === 'top', 'the cube says the view is ' + dirTop);
  await shot('04-top');
  await iso();
  const front = await sidePoint('front');
  ok(front && front.title === 'Front', 'pointing at the front side names Front');
  await page.mouse.click(front.x, front.y); await wait(900);
  ok((await pc(() => window.partcraft.viewCube.el.dataset.vcView)) === 'front', 'clicking it goes to Front: ' + await view());
  await shot('05-front');

  console.log('\n== 4. Home, the compass, save and open again');
  await page.click('.cc-vc [data-vc-home]'); await wait(900);
  const home = await view();
  ok(!near(home, [0, 0, -1]), 'Home leaves the front view: ' + home);
  const letter = await pc(() => { const c = [...window.partcraft.viewCube.el.querySelectorAll('.vc-letter-hit')].find((e) => e.dataset.vcLetter === 'e' && e.getAttribute('display') !== 'none'); const r = c.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  await page.mouse.click(...letter); await wait(900);
  ok(!near(await view(), home), 'the compass letter still turns the view');
  const saved = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  const key = JSON.parse(saved).viewCubeBody;
  ok(key === 'f0' || /^f\d/.test(key), 'the part file holds the choice: ' + key);
  await h.open(); await openText(saved); await iso();
  f = await fig();
  ok(f.on && f.faces === 0, 'saved, reloaded and opened: the bracket is still the cube');
  await shot('06-reopened');

  console.log('\n== 5. back to the cube; the body deleted');
  const r = await pc(() => { const b = window.partcraft.viewCube.el.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; });
  await page.mouse.click(...r, { button: 'right' }); await wait(300);
  const back = page.locator('[data-home-act="figureBack"]');
  ok(await back.count() === 1, 'the cube\'s own menu has Back to the cube');
  await back.click(); await wait(300);
  f = await fig();
  ok(!f.on && f.faces === 3 && !f.polys.length && (await pc(() => window.partcraft.part.viewCubeBody)) === undefined, 'the cube is back');
  await shot('07-back');
  await page.locator('[data-body-figure]').first().click(); await wait(300);
  await pc(() => window.partcraft.commit('delete', () => { const p = window.partcraft.part; p.features = p.features.filter((x) => x.type !== 'extrude'); }));
  await wait(1500);
  f = await fig();
  const line = await pc(() => document.body.innerText.includes('The body that stood in for the view cube is gone'));
  ok(!f.on && f.faces > 0 && line, 'deleted: the cube is back and the status line says so');
  await shot('08-deleted');

  console.log('\n== one body of two (Exact Solids)');
  await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); });
  await h.open();
  const two = await pc((text) => {
    const { P, S } = window.partcraft, part = P.readPart(text), sk = S.newSketch();
    S.addCircle(sk, [40, 30], 8);
    const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk }).id;
    P.addFeature(part, 'extrude', { sketch: s, depth: 20, op: 'new' });
    return P.toJSON(part);
  }, await bracket());
  await openText(two);
  await page.waitForFunction(() => (window.partcraft.regen?.bodies || []).length >= 2, null, { timeout: 90000 });
  await iso();
  const ids = await pc(() => window.partcraft.regen.bodies.map((b) => b.id));
  const pin = page.locator(`[data-body-figure="${ids[1]}"]`);
  await pin.scrollIntoViewIfNeeded(); await pin.click(); await wait(400);
  f = await fig();
  ok(f.on && f.polys.length > 10 && (await pc(() => window.partcraft.part.viewCubeBody)) === ids[1], `the second body (${ids[1]}) stands in: ${f.polys.length} sides`);
  await shot('09-pin');
  await pc(() => window.partcraft.commit('delete', () => { const p = window.partcraft.part; p.features.splice(-2); }));
  await wait(2500);
  f = await fig();
  ok(!f.on && f.faces > 0, 'that body deleted: the cube is back');

  console.log('\n== 600 triangles while turning');
  const cost = await pc(async () => {
    const VC = await import('/assets/apps/partcraft/dev/viewcube.js');
    const host = document.createElement('div'); host.style.cssText = 'position:fixed;left:200px;top:200px;width:400px;height:400px;z-index:99'; document.body.append(host);
    let a = 0;
    const cube = VC.mountViewCube(host, { getView: () => ({ dir: [Math.cos(a), Math.sin(a), -0.6], up: [0, 0, 1] }), setView() {} });
    const nu = 20, nv = 15, positions = [], indices = [];   // a torus: 600 triangles, not convex
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const u = (i / nu) * 2 * Math.PI, v = (j / nv) * 2 * Math.PI; positions.push((3 + Math.cos(v)) * Math.cos(u), (3 + Math.cos(v)) * Math.sin(u), Math.sin(v)); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = j * nu + i, q = j * nu + (i + 1) % nu, r = ((j + 1) % nv) * nu + i, s = ((j + 1) % nv) * nu + (i + 1) % nu; indices.push(p, q, s, p, s, r); }
    let t = performance.now(); const took = cube.setFigure({ positions, indices }); const build = performance.now() - t;
    const frames = [];
    for (let i = 0; i < 60; i++) { await new Promise((r) => requestAnimationFrame(r)); a += 0.1; t = performance.now(); cube.update(); host.getBoundingClientRect(); frames.push(performance.now() - t); }
    const shown = host.querySelectorAll('.vc-fig-poly').length;
    cube.destroy(); host.remove();
    frames.sort((x, y) => x - y);
    return { took, build: Math.round(build), median: +frames[30].toFixed(1), worst: +frames[59].toFixed(1), shown, n: indices.length / 3 };
  });
  ok(cost.took && cost.n === 600 && cost.median < 16, 'redraw cost ' + JSON.stringify(cost));

  console.log('\n== 6. ModelCraft: the cube as before');
  await page.goto(new URL('/lab/modelcraft', page.url()).href, { waitUntil: 'load' });
  await page.waitForSelector('.cc-vc .vc-face', { state: 'attached', timeout: 60000 }); await wait(2500);
  const mc = await page.evaluate(() => { const e = document.querySelector('.cc-vc'); return { faces: [...e.querySelectorAll('.vc-face')].filter((f) => f.getAttribute('display') !== 'none').length, fig: !!e.querySelector('.vc-figure'), labels: [...e.querySelectorAll('.vc-label')].map((t) => t.textContent).join(), view: e.dataset.vcView }; });
  ok(mc.faces >= 1 && !mc.fig, 'ModelCraft shows the cube ' + JSON.stringify(mc));
  await shot('10-modelcraft');

} catch (e) { ok(false, 'run: ' + (e.stack || e.message)); }
await h.finish();
