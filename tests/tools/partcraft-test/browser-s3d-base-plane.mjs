#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// time-limit: 300
/**
 * browser-s3d-base-plane.mjs — 3D sketch on /lab/partcraft: a click in empty space lands on the base plane facing the view,
 * through the last point (MW.1566); the square and the hint, the 5 degree margin, Alt, a chosen plane, a circle and a drag.
// gpu-with: public_html/assets/apps/partcraft/dev
 *   node tools/partcraft-test/browser-s3d-base-plane.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const h = await startHarness({ ...cliArgs(), out: path.join(REPO, 'tmp/mw1566/shots'), exact: false });
const { page, ok, pc } = h;
const J = (v) => JSON.stringify(v);
/** Turn the view: `deg` from the front toward the top. */
const tip = async (deg) => {
  await pc((a) => { const v = window.partcraft.view; const d = v.camera.position.clone().set(0, Math.sin(a), Math.cos(a)); v.lookAlong(d, d.clone().set(0, 1, 0)); }, deg * Math.PI / 180);
  await page.waitForTimeout(300);
};
const box = () => page.locator('[data-s3d-layer]').boundingBox();
/** The page position `dx, dy` pixels from where the origin is on screen. */
const off = async (dx, dy) => {
  const [x, y] = await pc(() => window.partcraft.sketch3d.screen([0, 0, 0]));
  const b = await box();
  return [b.x + x + dx, b.y + y + dy];
};
const hover = async (dx, dy) => { const [x, y] = await off(dx, dy); await page.mouse.move(x, y, { steps: 3 }); await page.waitForTimeout(60); };
const click = async (dx, dy) => { await hover(dx, dy); const [x, y] = await off(dx, dy); await page.mouse.click(x, y); await page.waitForTimeout(120); };
const sk = () => pc(() => { const s = window.partcraft.sketch3d.sketch; return { pts: s.points.map((p) => [p.x, p.y, p.z]), rels: s.constraints.map((c) => c.type), lines: s.lines.length }; });
const hint = () => page.textContent('[data-s3d-hint]');
const square = () => page.evaluate(() => document.querySelector('[data-s3d-layer] [data-base-plane]')?.getAttribute('data-base-plane') ?? null);
const open = async () => { await page.click('.pc-tools [data-cmd="sketch3d"]'); await page.waitForSelector('[data-s3d-panel]'); };
const cancel = async () => { await page.click('[data-s3d="cancel"]'); await page.waitForTimeout(150); };
const viewDir = () => pc(() => { const v = window.partcraft.view.camera; const d = v.getWorldDirection(v.position.clone()); return [d.x, d.y, d.z]; });
const WHERE = [[170, -100], [80, 150], [-90, 110]];
/** The origin, then three clicks in empty space. */
const four = async () => { await click(0, 0); for (const w of WHERE) await click(...w); return sk(); };
try {
  await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); await window.partcraft.openText(P.toJSON(P.newPart('Base plane')), 'Base.partcraft.json'); });
  await h.built();

  // as it was: exactly facing the view, the Z of the points runs away
  await open();
  await tip(10);
  const choices = await page.$$eval('[data-s3d-plane] option', (l) => l.map((o) => [o.value, o.textContent]));
  ok(J(choices.slice(0, 3).map((c) => c[0])) === J(['base', 'view', 'front']) && choices[0][1] === 'Base plane facing the view' && choices[1][1] === 'Exactly facing the view', 'Draw on: the two new choices first: ' + J(choices));
  ok(await page.inputValue('[data-s3d-plane]') === 'base', 'it starts at Base plane facing the view');
  await page.selectOption('[data-s3d-plane]', 'view');
  let s = await four();
  ok(s.pts.length === 4 && s.pts.some((p) => Math.abs(p[2]) > 1), 'Exactly facing the view at 10 degrees: Z differs: ' + J(s.pts.map((p) => +p[2].toFixed(3))));
  await page.keyboard.press('Escape');
  await cancel();

  // (a) (b)
  await open();
  await tip(10);
  await click(0, 0);
  await hover(...WHERE[0]);
  let words = await hint();
  ok(/parallel to the Front plane, through the last point/.test(words) && await square() === 'front', 'the hint names Front and the square is drawn: ' + words);
  ok(await page.locator('[data-s3d-layer] [data-snap]').count() === 0, 'no ring in empty space');
  await h.shot('mw1566-front');
  for (const w of WHERE) await click(...w);
  s = await sk();
  ok(s.pts.length === 4 && s.pts.every((p) => Math.abs(p[2]) < 1e-9) && s.lines === 3, 'four points, all with the same Z: ' + J(s.pts));
  ok(s.rels.length === 0, 'the new kind adds no relation: ' + J(s.rels));
  await hover(0, 0);
  ok(await square() === null && !/plane/.test(await hint()), 'the square and the plane\'s name go when a point is caught: ' + await hint());

  // (c) toward the top: the margin, then Top
  await tip(10); await hover(150, -60); await tip(47); await hover(151, -60);
  ok(await square() === 'front', '47 degrees (Top closer by 4): still Front: ' + await hint());
  await tip(56); await hover(150, -60);
  words = await hint();
  ok(/Top plane/.test(words) && await square() === 'top', '56 degrees: Top: ' + words);
  await tip(44); await hover(150, -61);
  ok(await square() === 'top', 'back to 44 degrees (Front closer by 2): Top is kept');
  await tip(60);
  const before = (await sk()).pts.at(-1);
  await click(190, 40);
  let last = (await sk()).pts.at(-1);
  ok(Math.abs(last[1] - before[1]) < 1e-9 && Math.abs(last[2] - before[2]) > 1, 'the next point keeps the last Y: ' + J([before, last]));
  await h.shot('mw1566-top');

  // (d) Alt: exactly facing the view
  const from = (await sk()).pts.at(-1);
  await page.keyboard.down('Alt'); await click(-90, 130); await page.keyboard.up('Alt');
  last = (await sk()).pts.at(-1);
  const n = await viewDir(), d = last.map((v, i) => v - from[i]);
  ok(Math.abs(d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) < 1e-6 && Math.abs(d[1]) > 1 && Math.abs(d[2]) > 1, 'Alt click lands exactly facing the view: ' + J(d));
  await page.keyboard.press('Escape');

  // a point dragged in empty space keeps to the same plane
  await page.click('[data-s3d="select"]');
  const was = (await sk()).pts.at(-1);
  const [px, py] = await pc((p) => window.partcraft.sketch3d.screen(p), was);
  const b = await box();
  await page.mouse.move(b.x + px, b.y + py); await page.mouse.down(); await page.mouse.move(b.x + px + 70, b.y + py + 50, { steps: 6 }); await page.mouse.up();
  const now = (await sk()).pts.at(-1);
  ok(Math.abs(now[1] - was[1]) < 1e-9 && Math.hypot(now[0] - was[0], now[2] - was[2]) > 1, 'a dragged point stays in the Top direction: ' + J([was, now]));

  // (f) a circle drawn in empty space lies in the named plane
  await page.click('[data-s3d="circle"]');
  await hover(-220, 120);
  ok(await square() === 'top', 'the circle tool shows the square too: ' + await hint());
  await click(-220, 120);
  await hover(-150, 160);
  words = await hint();
  ok(/Top plane, through the center/.test(words), 'the radius is set in the same plane: ' + words);
  await click(-150, 160);
  const ring = await pc(async () => { const S = await import('/assets/apps/partcraft/dev/sketch3d.js'); const s = window.partcraft.sketch3d.sketch; const c = S.curvesOf(s)[0]; if (!c) return null; const g = S.curveGeometry(s, c.id); return { n: g.n, r: g.r }; });
  ok(ring && Math.abs(Math.abs(ring.n[1]) - 1) < 1e-9 && ring.r > 1, 'the circle lies parallel to the Top plane: ' + J(ring));
  ok(!(await sk()).rels.includes('onplane'), 'and adds no relation');
  await h.shot('mw1566-circle');

  // (e) a chosen plane works as before and adds its relation
  await page.selectOption('[data-s3d-plane]', 'front');
  await page.click('[data-s3d="line"]');
  await click(230, 120); await click(260, -150);
  s = await sk();
  ok(Math.abs(s.pts.at(-1)[2]) < 1e-9 && s.rels.includes('onplane') && await square() === null, 'Front plane chosen: on the plane, with On plane: ' + J([s.pts.at(-1), s.rels]));
  ok(/on the chosen plane/.test(await hint()), 'and the old words: ' + await hint());
  await page.keyboard.press('Escape');
  await page.click('[data-s3d="finish"]'); await h.built();
  ok(await pc(() => window.partcraft.part.features.some((f) => f.type === 'sketch3d')), 'Finish adds the step');
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
  await h.finish();
} catch (e) { await h.failed(e); await h.finish(); }
