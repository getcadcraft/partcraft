#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-loft-match.mjs — MW.1770: matching points of a loft, in /lab/partcraft with Exact Solids: points picked and dragged with
 * the mouse in the view, Esc, the refusals, a lost corner, save and reopen.
 *   node tools/partcraft-test/browser-loft-match.mjs [--state <file>] [--out <dir>]
 */
import { startHarness, cliArgs } from './browser-harness.mjs';

const h = await startHarness({ ...cliArgs(), exact: false });
const { page, ok, pc, built, shot, problems } = h;
const wait = (ms = 400) => page.waitForTimeout(ms);
const openPart = async (build, arg) => {
  await pc(() => window.partcraft.selectFeature(null));
  const json = await pc(build, arg);
  for (let k = 0; k < 14 && (await page.locator('[data-ptab-close]').count()) > 4; k++) { await page.locator('[data-ptab-close]').first().dispatchEvent('click'); await wait(300); const d = page.locator('dialog[open] button', { hasText: 'Discard changes' }); if (await d.count()) { await d.first().click(); await wait(300); } }
  await pc((t) => { window.__old = window.partcraft.regen; return window.partcraft.openText(t, 'Match.partcraft.json'); }, json);
  await built();
  await page.waitForFunction(() => { const p = window.partcraft; return p.regen !== window.__old && p.part.features.every((f) => p.regen.results.has(f.id)); }, null, { timeout: 45000 });
  await built(); await wait();
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); });
  await wait();
};
const loft = () => pc(() => { const P = window.partcraft, f = P.part.features.find((g) => g.type === 'loft'), r = P.regen.results.get(f.id); return { ...JSON.parse(JSON.stringify(f)), status: r?.status, message: r?.message || '', volume: P.regen.stats?.volume ?? null }; });
const select = async () => { await pc(() => window.partcraft.selectFeature(window.partcraft.part.features.find((g) => g.type === 'loft').id)); await wait(700); };
const status = async () => (await h.statusText()) || '';
const items = () => pc(() => [...document.querySelectorAll('[data-loft-match] li .grow')].map((e) => e.textContent.trim()));
const marks = () => pc(() => window.partcraft.view.overlays.get('loft-match')?.userData.marks?.points.length ?? null);
/** Screen place of a point of section k (0, 1) at sketch coordinates (u, v). */
const at = (k, u, v) => pc(([n, x, y]) => {
  const P = window.partcraft, view = P.view, sk = P.part.features.filter((g) => g.type === 'sketch')[n], fr = P.regen.frames.get(sk.id);
  const p = [0, 1, 2].map((i) => fr.o[i] + fr.x[i] * x + fr.y[i] * y);
  const q = new view.camera.position.constructor(...p).project(view.camera), box = view.canvas.getBoundingClientRect();
  return { x: box.left + (q.x + 1) / 2 * box.width, y: box.top + (1 - q.y) / 2 * box.height };
}, [k, u, v]);
const click = async (k, u, v) => { const p = await at(k, u, v); await page.mouse.move(p.x, p.y); await wait(150); await page.mouse.click(p.x, p.y); await wait(500); };
const addLine = async () => { await page.locator('[data-loft-match-add]:visible').first().click(); await wait(500); };
/** A part of two sketches (regular polygons of n sides, radius 10, turned by `turn`; n = 0: a circle), 30 apart, and a loft. */
const two = (o) => {
  const { P, S } = window.partcraft, part = P.newPart('Match');
  const draw = (n, turn) => { const s = S.newSketch(); if (!n) S.addCircle(s, [0, 0], 10); else { const ids = Array.from({ length: n }, (_, i) => { const a = turn + 2 * Math.PI * i / n; return S.addPoint(s, 10 * Math.cos(a), 10 * Math.sin(a)); }); ids.forEach((id, i) => S.addLine(s, id, ids[(i + 1) % n])); } return s; };
  const a = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: draw(o.a, o.ta || 0) });
  const pl = P.addFeature(part, 'plane', { mode: 'offset', planes: [{ kind: 'base', name: 'top' }], d: 30 });
  const b = P.addFeature(part, 'sketch', { plane: { kind: 'ref', feature: pl.id }, sketch: draw(o.b, o.tb || 0) });
  P.addFeature(part, 'loft', { sections: [{ sketch: a.id }, { sketch: b.id }], op: 'add', ruled: true, ...(o.more || {}) });
  return JSON.stringify(part);
};
const R = 10, pt = (n, i, turn = 0) => [R * Math.cos(turn + 2 * Math.PI * i / n), R * Math.sin(turn + 2 * Math.PI * i / n)];
const vol = (deg) => (30 / 6) * 200 * (2 + 4 * Math.cos((deg * Math.PI) / 360) ** 2);

try {
  const exactItem = page.getByRole('menuitem', { name: /Exact Solids/ }).or(page.locator('button, a, li', { hasText: /^\s*Exact Solids\s*$/ })).first();
  for (let k = 0; k < 6; k++) {
    await wait(2000);
    await page.click('[data-kernel]');
    if (await exactItem.isVisible()) break;
    await page.keyboard.press('Escape');
  }
  await exactItem.click();
  await page.waitForFunction(() => !!window.ccExactSolids && window.partcraft.regen.krn, null, { timeout: 90000 });
  await built();

  console.log('\n== (a) a square to a turned square');
  await openPart(two, { a: 4, b: 4, tb: Math.PI / 6 });
  await select();
  let f = await loft();
  ok(f.status === 'ok' && Math.abs(f.volume - vol(30)) < 1e-4 * vol(30), 'no line, the nearest corners: ' + f.volume + ' ' + vol(30));
  ok(!f.match && (await items()).length === 0, 'no lines yet');
  await shot('match-a-none');
  await addLine();
  ok(/Click the point on Sketch1 \(1 of 2\)/.test(await status()), 'asks for the first section: ' + await status());
  await page.keyboard.press('Escape'); await wait(400);
  ok(/not added/.test(await status()) && !(await loft()).match, 'Esc leaves picking, nothing added: ' + await status());
  await select();
  await addLine();
  await click(0, ...pt(4, 0));
  ok(/Sketch2 \(2 of 2\)/.test(await status()), 'then the second: ' + await status());
  await click(1, ...pt(4, 3, Math.PI / 6));
  await built(); await wait(700);
  f = await loft();
  ok(JSON.stringify(f.match) === '[[{"corner":0},{"corner":3}]]', 'corners snapped: ' + JSON.stringify(f.match));
  ok(f.status === 'ok' && Math.abs(f.volume - vol(60)) < 1e-4 * vol(60), 'turned 60 the other way: ' + f.status + ' ' + f.message + ' ' + f.volume + ' ' + vol(60));
  ok((await items()).join() === 'Line 1' && (await marks()) === 2, 'listed, two dots: ' + await items() + ' ' + await marks());
  await shot('match-a-line');

  console.log('\n== (e) drag a dot');
  let p = await at(1, ...pt(4, 3, Math.PI / 6)), q = await at(1, ...pt(4, 0, Math.PI / 6));
  await page.mouse.move(p.x, p.y); await wait(200); await page.mouse.down(); await page.mouse.move((p.x + q.x) / 2, (p.y + q.y) / 2, { steps: 4 }); await page.mouse.move(q.x, q.y, { steps: 6 });
  ok(JSON.stringify((await loft()).match) === '[[{"corner":0},{"corner":3}]]', 'nothing changes before the release');
  await page.mouse.up(); await built(); await wait(900);
  f = await loft();
  ok(JSON.stringify(f.match) === '[[{"corner":0},{"corner":0}]]' && f.status === 'ok' && Math.abs(f.volume - vol(30)) < 1e-4 * vol(30), 'the loft follows: ' + JSON.stringify(f.match) + ' ' + f.volume);
  await page.keyboard.press('Control+z'); await built(); await wait(900);
  ok(JSON.stringify((await loft()).match) === '[[{"corner":0},{"corner":3}]]', 'undo puts the dot back');

  console.log('\n== (f) save, reopen, versions');
  await select();
  const saved = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  const v1 = (await loft()).volume, top = await pc(() => window.partcraft.P.VERSION);
  ok(JSON.parse(saved).version === 264 || JSON.parse(saved).version > 263, 'file version ' + JSON.parse(saved).version);
  await openPart((t) => t, saved);
  f = await loft();
  ok(f.status === 'ok' && JSON.stringify(f.match) === '[[{"corner":0},{"corner":3}]]' && Math.abs(f.volume - v1) < 1e-9 * v1, 'reopened equal: ' + f.volume);
  const newer = await pc(([t, v]) => { try { window.partcraft.P.readPart(JSON.stringify({ ...JSON.parse(t), version: v })); return 'read'; } catch (e) { return e.message; } }, [saved, top + 1]);
  ok(/newer/i.test(newer), 'a reader that is older than the file says so: ' + newer);
  await select();
  await page.locator('[data-loft-match-remove="1"]:visible').first().click(); await built(); await wait(900);
  const plain = await pc(() => JSON.parse(window.partcraft.P.toJSON(window.partcraft.part)).version);
  ok(!(await loft()).match && plain < 264 && Math.abs((await loft()).volume - vol(30)) < 1e-4 * vol(30), 'line removed, old version again: ' + plain);

  console.log('\n== (b) a triangle to a square');
  await openPart(two, { a: 3, b: 4, more: { ruled: false, startCond: { kind: 'square', strength: 1 } } });
  await select();
  f = await loft();
  ok(f.status === 'error' && /3, 4/.test(f.message), 'refused without a line: ' + f.message);
  for (const [i, j] of [[0, 0], [1, 1], [2, 2]]) { await select(); await addLine(); await click(0, ...pt(3, i)); await click(1, ...pt(4, j)); await built(); await wait(900); }
  f = await loft();
  ok(f.match?.length === 3 && f.status === 'error' && /matching lines 3 and 1/i.test(f.message), 'three lines: ' + f.message);
  await select(); await addLine();
  const a = pt(3, 2), b = pt(3, 0);
  await click(0, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
  await click(1, ...pt(4, 3));
  await built(); await wait(900);
  f = await loft();
  ok(JSON.stringify(f.match?.[3]) === '[{"side":2,"t":0.5},{"corner":3}]' && f.status === 'ok' && f.volume > 0, 'built with the mid-side point: ' + JSON.stringify(f.match?.[3]) + ' ' + f.status + ' ' + f.message);
  await select();
  ok((await marks()) === 8, 'eight dots ' + await marks());
  await shot('match-b');

  console.log('\n== (c) a circle to a hexagon');
  await openPart(two, { a: 0, b: 6 });
  await select();
  const bare = (await loft()).volume;
  await addLine(); await click(0, R, 0); await click(1, ...pt(6, 0)); await built(); await wait(900);
  await select(); await addLine(); await click(0, -R, 0); await click(1, ...pt(6, 3)); await built(); await wait(900);
  f = await loft();
  ok(f.match?.length === 2 && f.match[0][0].side === 0 && Math.abs(f.match[1][0].t - 0.5) < 0.02 && f.status === 'ok', 'two lines: ' + JSON.stringify(f.match) + ' ' + f.status + ' ' + f.message);
  ok(f.volume > 30 * 259 && f.volume < 30 * 315, 'volume between the prisms: ' + f.volume + ' (without lines ' + bare + ')');
  await select();
  await shot('match-c');

  console.log('\n== (d) crossing lines, and a lost corner');
  await openPart(two, { a: 4, b: 4, more: { match: [[{ corner: 0 }, { corner: 0 }], [{ corner: 1 }, { corner: 2 }], [{ corner: 2 }, { corner: 1 }]] } });
  await select();
  f = await loft();
  ok(f.status === 'error' && /matching lines cross/i.test(f.message), 'crossing refused: ' + f.message);
  await shot('match-d');
  await openPart(two, { a: 4, b: 4, more: { match: [[{ corner: 0 }, { corner: 3 }]] } });
  await pc(() => window.partcraft.commit('Triangle', () => {
    const P = window.partcraft, sk = P.part.features.filter((g) => g.type === 'sketch')[1], s = P.S.newSketch();
    const ids = [0, 1, 2].map((i) => P.S.addPoint(s, 10 * Math.cos(2 * Math.PI * i / 3), 10 * Math.sin(2 * Math.PI * i / 3)));
    ids.forEach((id, i) => P.S.addLine(s, id, ids[(i + 1) % 3]));
    sk.sketch = s;
  }));
  await built(); await wait(900); await select();
  f = await loft();
  ok(f.status === 'error' && /no point on Sketch2/.test(f.message), 'lost corner said: ' + f.message);
  ok(/Line 1: no point on Sketch2/.test((await items()).join()), 'and on the line: ' + await items());
  await page.locator('[data-loft-match-repick="1"]:visible').first().click(); await wait(500);
  ok(/Sketch2 \(1 of 1\)/.test(await status()), 'only the missing section is asked: ' + await status());
  await click(1, ...pt(3, 0)); await built(); await wait(900);
  f = await loft();
  ok(f.status === 'ok' || /sides/.test(f.message), 'picked again: ' + f.status + ' ' + f.message);
  ok(f.match[0][1].corner === 0, 'the new corner is kept ' + JSON.stringify(f.match));

  const own = problems.filter((x) => !/status of 404/.test(x));
  ok(!own.length, 'no console or page errors ' + own.join(' | '));
} catch (e) {
  ok(false, 'threw ' + (e.stack || e));
  await shot('match-threw');
}
await h.finish();
