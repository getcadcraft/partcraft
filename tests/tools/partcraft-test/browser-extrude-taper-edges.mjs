#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-extrude-taper-edges.mjs — on the lab page: a taper on only the picked edges of an Extrude's outline, chosen in the panel and
 * picked by clicking in the view; a wall clicked to add and drop it; a pocket with one ramp; a thin wall; the refusals; undo, save, reopen.
 *   tools/gpu-remote/run.sh --session <name> --lab -- tools/partcraft-test/browser-extrude-taper-edges.mjs
 */
import { startHarness, cliArgs } from './browser-harness.mjs';

const h = await startHarness({ ...cliArgs(), exact: false });
const { page, ctx, ok, pc, built, shot, nearRel } = h;
const settle = async () => { await built(); await page.waitForTimeout(300); await built(); };
const vol = () => pc(() => window.partcraft.regen.stats?.volume ?? null);
const last = () => pc(() => { const f = window.partcraft.part.features.at(-1), r = window.partcraft.regen.results.get(f.id); return { id: f.id, taper: f.taper ?? null, edges: f.taperEdges ?? null, status: r?.status, message: r?.message || '' }; });
const sides = () => pc(() => window.partcraft.part.features.at(-2).sketch.entities.filter((e) => e.type === 'line').map((e) => e.id));
const panelText = () => pc(() => document.querySelector('[data-props]')?.textContent || '');
const rowText = () => pc(() => document.body.innerText);
const open = async (build, name = 'Edges') => {
  await pc(() => window.partcraft.selectFeature(null));
  const json = typeof build === 'string' ? build : await pc(build);
  await pc(([t, n]) => window.partcraft.openText(t, n), [json, name + '.partcraft.json']);
  await settle();
  await select();
};
const select = async () => {
  await pc(() => { const p = window.partcraft; p.selectFeature(p.part.features.at(-1).id); p.view.view('iso'); p.view.fit(); });
  await page.waitForTimeout(350);
};
const type = async (field, value) => {
  const id = (await last()).id, sel = `input[data-param-key="${id}.${field}"]`;
  await page.locator(sel).first().fill(String(value));
  await page.locator(sel).first().press('Enter');
  await settle();
};
/** The screen place of the middle of a line of the sketch the last extrude uses. */
const lineAt = (id, up = 0) => pc(([lid, h]) => {
  const p = window.partcraft, f = p.part.features.at(-1), s = p.part.features.find((g) => g.id === f.sketch).sketch, fr = p.regen.frames.get(f.sketch);
  const e = s.entities.find((x) => x.id === lid), a = s.entities.find((x) => x.id === e.p1), b = s.entities.find((x) => x.id === e.p2);
  const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, w = [0, 1, 2].map((i) => fr.o[i] + fr.x[i] * x + fr.y[i] * y + fr.n[i] * h);
  const cam = p.view.camera, v = new (cam.position.constructor)(...w).project(cam), box = p.view.canvas.getBoundingClientRect();
  return [box.left + (v.x + 1) / 2 * box.width, box.top + (1 - v.y) / 2 * box.height];
}, [id, up]);
const clickWall = async (id) => { const [x, y] = await lineAt(id, 10); await page.mouse.click(x, y); await settle(); };
const clickLine = async (id) => { const [x, y] = await lineAt(id); await page.mouse.click(x, y); await settle(); };
const chooseOn = async (v) => { await page.locator('[data-props] select[data-taper-on]').selectOption(v); await settle(); };
const arm = async () => { const b = page.locator('[data-props] button[data-slot="taperEdges"]'); if (!(await b.getAttribute('class')).includes('is-primary')) await b.click(); await page.waitForTimeout(200); };
const block = () => {
  const { P, S } = window.partcraft, part = P.newPart('Edges');
  const a = S.newSketch(); S.addRect(a, [0, 0], [60, 40]);
  const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: a });
  P.addFeature(part, 'extrude', { sketch: s.id, depth: 20 });
  return P.toJSON(part);
};
const tn = Math.tan(10 * Math.PI / 180), d = 20 * tn;
const wedge = 60 * 20 * (80 - d) / 2;
const topSize = () => pc(() => { const v = window.partcraft.regen.mesh.positions; const all = []; for (let i = 0; i < v.length; i += 3) all.push([v[i], v[i + 1], v[i + 2]]); const ext = [0, 1, 2].map((k) => Math.max(...all.map((p) => p[k])) - Math.min(...all.map((p) => p[k]))); const up = ext.indexOf(Math.min(...ext)), hi = Math.max(...all.map((p) => p[up])), top = all.filter((p) => Math.abs(p[up] - hi) < 1e-3); return [0, 1, 2].filter((k) => k !== up).map((k) => Math.max(...top.map((p) => p[k])) - Math.min(...top.map((p) => p[k]))).sort((a, b) => b - a); });

try {
  await ctx.addInitScript(() => localStorage.setItem('cc-autofocus', 'off'));
  await h.open();
  console.log('\n== 1. 60 × 40 on Top, 20 deep, Taper 10, Only picked edges, one long side');
  await open(block);
  await type('taper', 10);
  const all = await vol();
  ok(/Taper applies to/.test(await panelText()), 'the choice appears under Taper');
  await chooseOn('picked');
  ok(/Nothing is picked yet/.test(await panelText()) && nearRel(await vol(), all, 1e-9), 'Only picked with nothing picked: the note, and every edge still leans');
  const [bottom, right, top, left] = await sides();
  await arm();
  await clickLine(bottom);
  let r = await last();
  ok(r.status === 'ok' && JSON.stringify(r.edges) === JSON.stringify([bottom]), `clicked a long side: picks ${JSON.stringify(r.edges)} ${r.message}`);
  ok(nearRel(await vol(), wedge, 1e-4), `volume ${await vol()} = ${wedge}`);
  let t = await topSize();
  ok(Math.abs(t[0] - 60) < 1e-3 && Math.abs(t[1] - (40 - d)) < 1e-3, `top face ${t[0].toFixed(4)} × ${t[1].toFixed(4)} (60 × ${(40 - d).toFixed(4)})`);
  ok(/Line L1/.test(await panelText()), 'the list shows the picked line by the name the view uses');
  ok(/taper 10° on 1 edge(?!s)/.test(await rowText()), 'the history row says taper 10° on 1 edge');
  await shot('mw1358-1-one-edge');

  console.log('\n== 2. a second edge, and dropped again by clicking it');
  await arm();
  await clickLine(top);
  ok((await last()).edges?.length === 2 && nearRel(await vol(), 60 * 20 * (80 - 2 * d) / 2, 1e-6), `two opposite sides: ${await vol()}`);
  await shot('mw1358-2-two-edges');
  await clickLine(top);
  ok((await last()).edges?.length === 1 && nearRel(await vol(), wedge, 1e-6), 'clicked again: dropped');
  await clickWall(right);
  ok((await last()).edges?.includes(right), `a click on a side wall picks its line: ${JSON.stringify((await last()).edges)}`);
  await clickWall(right);
  ok((await last()).edges?.length === 1, 'and a second click on the wall drops it');
  for (const id of [right, top, left]) await clickLine(id);
  ok((await last()).edges?.length === 4 && nearRel(await vol(), all, 1e-9), `all four picked: the same as All edges (${await vol()})`);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  console.log('\n== 3. All edges, undo, redo, the angle, save and reopen');
  await chooseOn('all');
  ok((await last()).edges === null && nearRel(await vol(), all, 1e-9), 'All edges drops the list');
  await page.keyboard.press('Control+z'); await settle();
  ok((await last()).edges?.length === 4, 'undo brings the four picks back');
  for (let i = 0; i < 3; i++) { await page.keyboard.press('Control+z'); await settle(); }   // the three picks of the loop above
  ok((await last()).edges?.length === 1, `undone back to one pick: ${JSON.stringify((await last()).edges)}`);
  await page.keyboard.press('Control+y'); await settle();
  ok((await last()).edges?.length === 2, 'redo');
  await page.keyboard.press('Control+z'); await settle();
  await select();
  await type('taper', 15);
  ok(nearRel(await vol(), 60 * 20 * (80 - 20 * Math.tan(15 * Math.PI / 180)) / 2, 1e-6), 'the angle edited to 15');
  await type('taper', 10);
  const saved = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  await open(block);
  ok((await last()).edges === null, 'a part with no picks opens as before');
  await open(saved, 'Back');
  r = await last();
  ok(r.edges?.length === 1 && nearRel(await vol(), wedge, 1e-4), `reopened: ${await vol()}`);

  console.log('\n== 4. too large, and the picked line deleted');
  await type('taper', 65);
  r = await last();
  ok(r.status === 'error' && /taper is too large/.test(r.message), `refused: "${r.message}"`);
  await type('taper', 10);
  const gone = JSON.parse(saved);
  gone.features[0].sketch.entities = gone.features[0].sketch.entities.filter((e) => e.id !== bottom);
  gone.features[0].sketch.constraints = gone.features[0].sketch.constraints.filter((c) => !c.refs.includes(bottom));   // as the sketch editor does on Delete
  await open(JSON.stringify(gone), 'Gone');
  r = await last();
  ok(r.status === 'error' && r.message.includes(`(${bottom}) is no longer`), `the step says which edge is gone: "${r.message}"`);
  await shot('mw1358-4-gone');

  console.log('\n== 5. a pocket 10 deep, taper −30 on one short edge, picked on its wall');
  await open(() => {
    const { P, S } = window.partcraft, part = P.newPart('Pocket');
    const a = S.newSketch(); S.addRect(a, [-10, -10], [70, 50]);
    const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: a });
    const e1 = P.addFeature(part, 'extrude', { sketch: s1.id, depth: 20 });
    const b = S.newSketch(); S.addRect(b, [0, 0], [60, 40]);
    const s2 = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: e1.id, face: 'end' }, sketch: b });
    P.addFeature(part, 'extrude', { sketch: s2.id, op: 'cut', depth: 10 });
    return P.toJSON(part);
  }, 'Pocket');
  const short = (await sides())[1];
  await type('taper', -30);
  await chooseOn('picked');
  await arm();
  await clickLine(short);
  r = await last();
  const t30 = 10 * Math.tan(30 * Math.PI / 180);
  ok(r.status === 'ok' && JSON.stringify(r.edges) === JSON.stringify([short]) && nearRel(await vol(), 80 * 60 * 20 - 40 * 10 * (120 + t30) / 2, 1e-4), `one ramp: ${await vol()} ${JSON.stringify(r.edges)} ${r.message}`);
  await shot('mw1358-5-pocket');

  console.log('\n== 6. thin extrude 2 mm, one edge, both skins');
  await open(block);
  await type('taper', 2);
  await page.locator('[data-props]').getByLabel('Thin wall').first().check(); await settle();
  await chooseOn('picked');
  await arm();
  await clickLine((await sides())[0]);
  r = await last();
  const s = 20 * Math.tan(2 * Math.PI / 180), area = (u) => 60 * (40 - u) - 56 * (36 + u);
  ok(r.status === 'ok' && nearRel(await vol(), 20 * (area(0) + area(s)) / 2, 1e-4), `thin wall: ${await vol()} = ${20 * (area(0) + area(s)) / 2} ${r.message}`);
  await shot('mw1358-6-thin');

  const bad = h.problems.filter((p) => !/status of 429/.test(p));
  ok(!bad.length, 'no console errors' + (bad.length ? ': ' + bad.join(' | ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
