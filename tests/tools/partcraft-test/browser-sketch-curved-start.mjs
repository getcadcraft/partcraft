#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// gpu-with: public_html/assets/apps/partcraft/dev public_html/assets/scripts public_html/assets/vendor/manifold-3d
/**
 * browser-sketch-curved-start.mjs — MW.1351 in /lab/partcraft, by real clicks and keys: a sketch started on the round wall of
 * a cylinder opens on the main plane facing the viewer (from the front, the right, above), with the face picked first, with
 * the panel's button, one Undo; a flat face and replane are as before; a cross hole is cut; the same on Exact Solids.
 *   PC_EXACT=0 node tools/partcraft-test/browser-sketch-curved-start.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const a0 = cliArgs();
if (!process.argv.includes('--out')) a0.out = path.join(REPO, 'tmp/shots/mw1351');
const h = await startHarness({ ...a0, exact: false });
const { page, ok, pc, built, shot } = h;
const status = async () => (await h.statusText() || '').trim();
const wait = (ms = 250) => page.waitForTimeout(ms);

const sketches = () => pc(() => window.partcraft.part.features.filter((f) => f.type === 'sketch').map((f) => f.plane));
const editing = () => pc(() => (window.partcraft.mode === 'sketch' ? window.partcraft.editing : null));
const lastPlane = async () => { const s = await sketches(); return s.at(-1)?.name || s.at(-1)?.kind; };
const look = async (name) => { await pc((n) => { window.partcraft.view.view(n); window.partcraft.view.fit(); }, name); await wait(600); };
/** A screen point on a face of the cylinder's extrude: kind 'side' or 'end', the middle one of those a grid finds. */
const faceAt = (kind) => pc((k) => {
  const w = window.partcraft, cv = w.view.canvas, r = cv.getBoundingClientRect(), hits = [];
  for (let y = r.top + 10; y < r.bottom - 10; y += 7) for (let x = r.left + 10; x < r.right - 10; x += 7) {
    if (document.elementFromPoint(x, y) !== cv) continue;
    const hh = w.view.pickAt(x, y, { planes: false });
    if (hh?.kind === 'face' && (w.regen.faces?.[hh.face]?.type === 'plane') === (k === 'end')) hits.push([x, y]);
  }
  if (!hits.length) return null;
  const cx = hits.reduce((s, p) => s + p[0], 0) / hits.length, cy = hits.reduce((s, p) => s + p[1], 0) / hits.length;
  return hits.sort((p, q) => Math.hypot(p[0] - cx, p[1] - cy) - Math.hypot(q[0] - cx, q[1] - cy))[0];
}, kind);
const click = async (p) => { await page.mouse.move(p[0] - 1, p[1] - 1); await page.mouse.move(p[0], p[1]); await page.mouse.click(p[0], p[1]); await wait(600); };
const viewNormal = () => pc(() => { const s = window.partcraft.view.camState(), d = s.eye.map((v, k) => v - s.target[k]), l = Math.hypot(...d); return d.map((v) => +(v / l).toFixed(3)); });
const leave = async () => { await h.tool('exit-sketch'); await built(); await wait(400); };
const undo = async () => { await page.keyboard.press('Control+z'); await built(); await wait(400); };
const cylinder = async () => {
  await pc(() => {
    const { P, S } = window.partcraft, part = P.newPart('Pin');
    const a = S.newSketch(); S.addCircle(a, [0, 0], 20);
    const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: a });
    P.addFeature(part, 'extrude', { sketch: s1.id, depth: 60 });
    return window.partcraft.openText(JSON.stringify(part), 'Pin.partcraft.json');
  });
  await built(); await wait(400);
};
const planes = { front: ['front', 'Front plane', [0, 0, 1]], right: ['right', 'Right plane', [1, 0, 0]], top: ['top', 'Top plane', [0, 1, 0]] };

async function round(label) {
  console.log(`\n== ${label}: Sketch, then click the wall`);
  await cylinder();
  // MW.1526: a cylinder now holds a sketch itself: Sketch and a click on its wall open the face laid flat
  await look('front');
  const q = await faceAt('side');
  ok(!!q, 'the round wall is on screen');
  await page.keyboard.press('Escape'); await wait();
  await h.tool('sketch'); await click(q);
  ok((await editing()) && (await lastPlane()) === 'round', `a sketch is open on the ${await lastPlane()} face`);
  ok((await status()).includes('Flat view of the round face'), 'status: ' + await status());
  await shot(`${label}-flat`);
  await leave();
  const count = (await sketches()).length;
  await undo();
  ok((await sketches()).length === count - 1, 'one Undo takes the new sketch away');

  console.log(`\n== ${label}: the face picked first`);
  await look('right');
  let p = await faceAt('side');
  await page.keyboard.press('Escape'); await wait();
  await click(p);
  ok((await editing()) === null && (await page.locator('[data-sketch-facing]').count()) === 1, 'the panel of the curved face has the button: ' + (await page.locator('[data-sketch-facing]').textContent().catch(() => '')));
  await shot(`${label}-panel`);
  await page.locator('[data-sketch-facing]').click(); await wait(800);
  ok((await editing()) && (await lastPlane()) === 'right', `the button: sketch on ${await lastPlane()}`);
  ok((await status()).includes('the sketch is on Right plane'), 'status: ' + await status());
  await leave(); await undo();
  await look('front');
  p = await faceAt('side');
  await page.keyboard.press('Escape'); await wait();
  await click(p);
  await page.keyboard.press('s'); await wait(800);
  ok((await editing()) && (await lastPlane()) === 'round', `S with the face picked: sketch on the ${await lastPlane()} face`);
  await leave(); await undo();
}

try {
  h.problems.length = 0;
  await round('mesh');

  console.log('\n== a cross hole');
  await cylinder();
  await look('right');
  const wallR = await faceAt('side');
  await page.keyboard.press('Escape'); await wait();
  await click(wallR);
  await page.locator('[data-sketch-facing]').click(); await wait(800);
  ok((await lastPlane()) === 'right', 'sketch on Right');
  await pc(() => { const w = window.partcraft; w.editor.host.commit('circle', (sk) => { w.S.addCircle(sk, [0, 30], 8); }); w.editor.draw(); });
  await leave();
  const before = await pc(() => window.partcraft.regen.stats.volume);
  await pc(async () => {
    const w = window.partcraft, part = w.P.readPart(JSON.parse(w.P.toJSON(w.part)));
    const sk = part.features.filter((f) => f.type === 'sketch').at(-1);
    w.P.addFeature(part, 'extrude', { sketch: sk.id, op: 'cut', end: 'mid', depth: 50 });
    await w.openText(w.P.toJSON(part), 'Pin.partcraft.json');
  });
  await built(); await wait(600);
  const after = await pc(() => ({ v: window.partcraft.regen.stats.volume, bad: [...window.partcraft.regen.results.values()].filter((r) => r.status === 'error').length }));
  // a hole 16 across through a 40 pin takes a little under π·8²·40 = 8042 mm³
  ok(after.bad === 0 && before - after.v > 7000 && before - after.v < 8100, `cut through: a cross hole (volume ${before.toFixed(0)} -> ${after.v.toFixed(0)} mm³, ${after.bad} failed steps)`);
  await look('right'); await shot('cross-hole');

  console.log('\n== a flat face and replane, as before');
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await wait(600);
  const end = await faceAt('end');
  await page.keyboard.press('Escape'); await wait();
  await h.tool('sketch'); await click(end);
  const fp = (await sketches()).at(-1);
  ok((await editing()) && fp.kind === 'face', 'a flat face: the sketch is on the face (' + fp.kind + ')');
  await leave(); await undo();
  const planesBefore = JSON.stringify(await sketches());
  const node = await pc(() => window.partcraft.part.features.filter((f) => f.type === 'sketch')[0].id);
  await look('front');
  const wall = await faceAt('side');
  await page.keyboard.press('Escape'); await wait();
  await page.click(`.pc-tree [data-id="${node}"]`); await wait();
  await h.tool('sketch'); await built();
  await page.click('[data-sketch-menu] > summary'); await page.click('[data-sketch-menu] [data-cmd="sketch-replane"]'); await wait(600);
  await click(wall);
  ok((await editing()) === null && JSON.stringify(await sketches()) === planesBefore, 'replane, curved face clicked: nothing moved or added');
  ok((await status()).includes('That face is curved. Pick a flat face or a plane'), 'status: ' + await status());
  await shot('replane-refused');
  await page.keyboard.press('Escape'); await wait();

  console.log('\n== Exact Solids');
  await page.click('[data-kernel]');
  await page.getByRole('menuitem', { name: /Exact Solids/ }).or(page.locator('button, a, li', { hasText: /^\s*Exact Solids\s*$/ })).first().click();
  await wait(2500);
  await round('exact');

  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
