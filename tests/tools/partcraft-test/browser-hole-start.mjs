#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
/**
 * browser-hole-start.mjs — MW.1754 on the lab page: the Rp pipe thread (Thread, a tapped Hole, the hole table, Inspect holes) and a
 * Hole that starts on a face or plane or at an offset (picked in the panel and in the view), on the mesh kernel and with Exact Solids.
 *   tools/gpu-remote/run.sh --session mw1754 --lab --with public_html/assets/apps/partcraft/dev -- tools/partcraft-test/browser-hole-start.mjs
 */
import { startHarness, cliArgs } from './browser-harness.mjs';

const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
const { page, ctx, ok, pc, built, shot } = h;
const near = (a, b, r = 1e-6) => Math.abs(a - b) <= r * Math.max(1, Math.abs(b));
const proj3 = (p) => pc((p) => { const v = window.partcraft.view; const q = new (v.camera.position.constructor)(p[0], p[1], p[2]).project(v.camera); const r = v.canvas.getBoundingClientRect(); return [r.left + (q.x + 1) / 2 * r.width, r.top + (1 - q.y) / 2 * r.height]; }, p);
const field = (label) => page.locator(`.pc-right label:text-is("${label}") + select`);
const startSel = () => page.locator('.pc-right select:has(option[value="face"]):has(option[value="sketch"])');
const fromSel = () => page.locator('.pc-right select[aria-label="Starts from"]');
const pickFrom = () => page.locator('.pc-right .pc-slot:has(select[aria-label="Starts from"]) button').first();
const click3 = async (p) => { const s = await proj3(p); await page.mouse.click(s[0], s[1]); await built(); };
const read = (id) => pc((id) => {
  const r = window.partcraft.regen, x = r.results.get(id), th = r.threads.get(id);
  return { st: x?.status, msg: x?.message || x?.warning || '', vol: r.stats?.volume, z: r.holeAxes?.get(id)?.map((a) => a.o[2]), floor: Math.min(...r.faces.filter((f) => f.name.startsWith(id + '.floor')).map((f) => f.o[2])), callout: th?.callout, krn: r.krn ? r.krn.engine : 'mesh', radii: r.faces.filter((f) => f.type === 'cylinder').map((f) => +(f.r ?? 0).toFixed(4)) };
}, id);
const feature = (id) => pc((id) => window.partcraft.part.features.find((f) => f.id === id), id);
const status = () => h.statusText();

try {
  await ctx.addInitScript(() => localStorage.setItem('cc-autofocus', 'off'));
  await h.open();
  const P = await import('../../public_html/assets/apps/partcraft/dev/part.js');
  const S = await import('../../public_html/assets/apps/partcraft/dev/sketch.js');
  const front = { kind: 'base', name: 'front' };
  const sketchOn = (part, plane, draw) => { const sk = S.newSketch(); draw(sk); return P.addFeature(part, 'sketch', { plane, sketch: sk }); };
  const open = async (text) => { await pc(([t]) => window.partcraft.openText(t, 'MW1754.partcraft.json'), [text]); await built(); await pc(() => window.partcraft.view.view('iso')); await page.waitForTimeout(300); };
  const select = async (id) => { await pc((id) => window.partcraft.selectFeature(id), id); await built(); await page.waitForTimeout(100); };
  /** 60 x 40, 30 high; the half x 30..60 stepped down to 18; a counterbored 6 mm hole over the step. */
  function stepped(point = [45, 20]) {
    const part = P.newPart('Step');
    const e1 = P.addFeature(part, 'extrude', { sketch: sketchOn(part, front, (s) => S.addRect(s, [0, 0], [60, 40])).id, op: 'add', end: 'blind', depth: 30 });
    const top = { kind: 'face', feature: e1.id, face: 'end' };
    const cs = sketchOn(part, top, (s) => S.addRect(s, [30, 0], [60, 40]));
    const cut = P.addFeature(part, 'extrude', { sketch: cs.id, op: 'cut', end: 'blind', depth: 12 });
    const hs = sketchOn(part, top, (s) => S.addPoint(s, ...point));
    const hole = P.addFeature(part, 'hole', { sketch: hs.id, kind: 'cbore', d: 6, cboreD: 11, cboreDepth: 4, depth: 10, through: false });
    return { part, hole, cut, e1 };
  }
  const WANT = Math.PI * (5.5 * 5.5 * 4 + 9 * 6), BLOCK = 60 * 40 * 30 - 30 * 40 * 12;

  async function startSuite(label) {
    console.log(`\n== ${label}: Start on the step, picked in the view`);
    const q = stepped();
    await open(P.toJSON(q.part));
    ok((JSON.parse(P.toJSON(q.part))).version < 256, `[${label}] a plain hole keeps its old file version (${JSON.parse(P.toJSON(q.part)).version})`);
    await select(q.hole.id);
    ok(await startSel().count() === 1, `[${label}] the Hole panel has a Start list`);
    await startSel().selectOption('face'); await built();
    let r = await read(q.hole.id);
    ok(r.st !== 'ok' && /Pick the face or plane/.test(r.msg) && !(await feature(q.hole.id)).startFace, `[${label}] no face picked yet: "${r.msg}"`);
    await pickFrom().click();
    await click3([52, 8, 18]);
    r = await read(q.hole.id);
    const f = await feature(q.hole.id);
    ok(r.st === 'ok' && f.startFace?.kind === 'face' && near(r.z[0], 18) && near(r.floor, 8, 1e-4), `[${label}] picked the step: starts at z ${r.z}, bottom ${r.floor} (${r.krn}) ${r.msg}`);
    ok(label === 'mesh' ? r.krn === 'mesh' : r.krn !== 'mesh', `[${label}] built by the ${r.krn} kernel`);
    ok(near(BLOCK - r.vol, WANT, 0.01), `[${label}] removed ${(BLOCK - r.vol).toFixed(1)} of ${WANT.toFixed(1)} mm³`);
    await shot(`hs-${label}-1-face`);
    await select(q.cut.id);
    await pc((id) => { const p = window.partcraft; const t = JSON.parse(p.P.toJSON(p.part)); t.features.find((g) => g.id === id).depth = 16; return p.openText(JSON.stringify(t), 'MW1754.partcraft.json'); }, q.cut.id);
    await built(); r = await read(q.hole.id);
    ok(r.st === 'ok' && near(r.z[0], 14) && near(r.floor, 4, 1e-4), `[${label}] the step height changes to 14: the hole follows (starts ${r.z}, bottom ${r.floor})`);

    console.log(`\n== ${label}: Offset, under the surface, slanted`);
    await open(P.toJSON(stepped().part));
    await select(q.hole.id);
    await startSel().selectOption('offset'); await built();
    const off = page.getByLabel('Start offset (mm)', { exact: true });
    await off.fill('12'); await off.press('Enter'); await built();
    r = await read(q.hole.id);
    ok(r.st === 'ok' && near(r.z[0], 18) && near(BLOCK - r.vol, WANT, 0.01), `[${label}] offset 12 typed: starts at ${r.z}, removed ${(BLOCK - r.vol).toFixed(1)}`);
    await off.fill('-5'); await off.press('Enter'); await built();
    r = await read(q.hole.id);
    ok(r.st === 'ok' && near(r.z[0], 35), `[${label}] offset -5 goes 5 mm out from the sketch plane: starts at ${r.z}`);
    const u = stepped([15, 20]);
    Object.assign(u.hole, { start: 'offset', startOffset: 12 });
    await open(P.toJSON(u.part));
    r = await read(u.hole.id);
    ok(r.st === 'ok' && near(BLOCK - r.vol, WANT + Math.PI * 30.25 * 12, 0.01), `[${label}] a start under the top is cut back to the top: removed ${(BLOCK - r.vol).toFixed(1)} of ${(WANT + Math.PI * 30.25 * 12).toFixed(1)}`);
    await select(u.hole.id);
    await startSel().selectOption('face'); await built();
    await fromSel().selectOption('base:right'); await built();
    r = await read(u.hole.id);
    ok(r.st !== 'ok' && /not parallel/.test(r.msg), `[${label}] a face that is not parallel is refused: "${r.msg}"`);
  }

  await startSuite('mesh');

  console.log('\n== a curved face is refused');
  {
    const q = stepped();
    const bs = sketchOn(q.part, { kind: 'face', feature: q.e1.id, face: 'end' }, (s) => S.addCircle(s, [15, 20], 8));
    P.addFeature(q.part, 'extrude', { sketch: bs.id, op: 'add', end: 'blind', depth: 12 });
    q.part.features.splice(q.part.features.findIndex((f) => f.id === q.hole.id), 1);
    q.part.features.push(q.hole);
    await open(P.toJSON(q.part));
    await select(q.hole.id);
    await startSel().selectOption('face'); await built();
    await pickFrom().click();
    const c = await pc(() => window.partcraft.regen.faces.find((f) => f.type === 'cylinder' && f.r > 7));
    await click3([15 + 8 * Math.SQRT1_2, 20 - 8 * Math.SQRT1_2, 36]);
    const s = await status();
    ok(!!c && /cannot start on a curved face/.test(s) && !(await feature(q.hole.id)).startFace, `status: "${s}"`);
    await page.keyboard.press('Escape');
  }

  console.log('\n== save, reopen, undo, Keep placing');
  {
    const q = stepped();
    Object.assign(q.hole, { start: 'face', startFace: { kind: 'face', feature: q.cut.id, face: 'start' } });
    await open(P.toJSON(q.part));
    const saved = await pc(() => { const p = window.partcraft; return p.P.toJSON(p.part); });
    await h.open();
    await open(saved);
    let r = await read(q.hole.id);
    ok(JSON.parse(saved).version === 256 && r.st === 'ok' && near(r.z[0], 18), `saved as file version ${JSON.parse(saved).version}, page reloaded, starts at ${r.z}`);
    await select(q.hole.id);
    await startSel().selectOption('sketch'); await built();
    r = await read(q.hole.id);
    ok(near(r.z[0], 30) && !(await feature(q.hole.id)).startFace, `back to the sketch plane: starts at ${r.z}`);
    await pc(() => window.partcraft.undoRedo(true)); await built();
    r = await read(q.hole.id);
    ok(near(r.z[0], 18), `undo: starts at ${r.z} again`);
    await select(q.hole.id);
    const tick = () => page.locator('input[data-keep-tick="hole"]').first();
    if (await tick().isChecked()) { await tick().uncheck(); await built(); await select(q.hole.id); }   // the shared test sign-in may remember it ticked
    await tick().check(); await built(); await page.waitForTimeout(400);
    const n0 = await pc(() => window.partcraft.part.features.length);
    await click3([10, 10, 30]);
    const made = await pc((n) => window.partcraft.part.features.slice(n).find((f) => f.type === 'hole'), n0);
    ok(made?.start === 'face' && made.startFace?.feature === q.cut.id, `Keep placing: the next hole keeps its start ${JSON.stringify(made?.startFace)}`);
    if (made) { r = await read(made.id); ok(r.st === 'ok' && near(r.z[0], 18), `and starts at ${r.z} ${r.msg}`); }
    await shot('hs-2-keep');
    const done = page.locator('[data-keep-done]').first();
    if (await done.isVisible()) await done.click();
    await select(q.hole.id);
    if (await tick().isChecked()) await tick().uncheck();   // left as it was found
    await page.keyboard.press('Escape');
    await built();
  }

  console.log('\n== Rp: a Thread on a Ø19 bore and on a shaft');
  const block = () => { const p = P.newPart('Fitting'); const e1 = P.addFeature(p, 'extrude', { sketch: sketchOn(p, front, (s) => S.addRect(s, [0, 0], [40, 40])).id, depth: 16 }); return { p, e1 }; };
  const topOf = (e1) => ({ kind: 'face', feature: e1.id, face: 'end' });
  async function threadOn(at) {
    await page.keyboard.press('Escape');
    await page.click('[data-features-menu] > summary'); await page.click('[data-features-menu] [data-cmd="thread"]'); await built();
    await page.waitForFunction(() => window.partcraft.mode === 'pick');
    await click3(at);
    await h.tool('pick-done'); await built();
    return (await pc(() => window.partcraft.part.features.at(-1))).id;
  }
  {
    const { p, e1 } = block();
    P.addFeature(p, 'extrude', { sketch: sketchOn(p, topOf(e1), (s) => S.addCircle(s, [20, 20], 9.5)).id, op: 'cut', end: 'through', depth: 5 });
    await open(P.toJSON(p));
    const c = await pc(() => window.partcraft.regen.faces.find((f) => f.type === 'cylinder'));
    ok(!!c, 'the bore is there');
    const id = await threadOn([20 - 9.5 * Math.SQRT1_2, 20 - 9.5 * Math.SQRT1_2, 13]);
    const forms = await field('Form').locator('option').allTextContents();
    ok(forms.includes('Rp pipe thread (parallel, bore, 55°)'), 'Form offers Rp');
    await field('Form').selectOption('rp'); await built();
    await field('Size').selectOption('Rp 1/2'); await built();
    const r = await read(id), minor = await page.locator('.pc-right [data-thread-minor]').textContent();
    ok(r.st === 'ok' && /^Rp 1\/2, thread /.test(r.callout) && minor === 'Minor diameter: 18.631 mm', `"${r.callout}", "${minor}" ${r.msg}`);
    await shot('hs-3-rp-bore');
    const q = block();
    P.addFeature(q.p, 'extrude', { sketch: sketchOn(q.p, topOf(q.e1), (s) => S.addCircle(s, [20, 20], 10.5)).id, depth: 14 });
    await open(P.toJSON(q.p));
    const sid = await threadOn([20 + 10.5 * Math.SQRT1_2, 20 - 10.5 * Math.SQRT1_2, 24]);
    await field('Form').selectOption('rp'); await built();
    const rs = await read(sid);
    ok(rs.st !== 'ok' && /Rp is the thread of a hole/.test(rs.msg), `on the shaft: "${rs.msg}"`);
  }

  console.log('\n== Rp: a tapped hole, the hole table, Inspect holes');
  {
    const { p, e1 } = block();
    const hole = P.addFeature(p, 'hole', { sketch: sketchOn(p, topOf(e1), (s) => S.addPoint(s, 20, 20)).id, kind: 'tapped', d: 6, size: 'M6', threadDepth: null, through: true, csinkD: 12, csinkAngle: 90 });
    await open(P.toJSON(p));
    await select(hole.id);
    await page.locator('.pc-right select:has(option[value="acme"])').selectOption('rp'); await built();
    await page.locator('.pc-right select:has(option[value="Rp 1/2"])').selectOption('Rp 1/2'); await built();
    const r = await read(hole.id);
    ok(r.st === 'ok' && r.callout === 'Rp 1/2, thread through' && r.radii.some((x) => Math.abs(x - 18.631 / 2) < 1e-3), `"${r.callout}", bore radius ${r.radii}`);
    ok(/minor diameter of the thread/.test(await page.locator('.pc-right').textContent()), 'the panel says it is bored at the minor diameter');
    const item = page.locator('.pc-tools [data-cmd="view-holes"]').first();
    if (!(await item.isVisible())) await page.locator('[data-views-menu] summary').first().click();
    await item.click();
    await page.waitForSelector('[data-holes]', { timeout: 20000 });
    const rows = await page.$$eval('[data-hole-row]', (rs) => rs.map((x) => x.textContent));
    ok(rows.length === 1 && /18\.631/.test(rows[0]) && /Rp 1\/2/.test(rows[0]), `Inspect holes: ${rows}`);
    await shot('hs-4-inspect');
    await page.keyboard.press('Escape');
    await h.tool('drawing'); await page.waitForTimeout(900);
    await page.locator('.pc-right label', { hasText: /^Hole table$/ }).first().locator('xpath=following-sibling::*[1]/descendant-or-self::select[1]').selectOption('top').catch(() => {});
    await built(); await page.waitForTimeout(900);
    const sheet = (await page.locator('.pc-stage, svg').allTextContents()).join(' ');
    ok(/Rp 1\/2/.test(sheet) && /Hole table/.test(sheet), 'the drawing\'s hole table and callout say Rp 1/2');
    await shot('hs-5-drawing');
    await h.tool('dr-back'); await built();
  }

  console.log('\n== Exact Solids on');
  await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); });
  await h.open();
  await pc(() => window.partcraft.exactReady && window.partcraft.exactReady());
  await startSuite('exact');
  await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); if (p.on) delete p.on['exact-solids']; localStorage.setItem(k, JSON.stringify(p)); });
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ':\n    ' + h.problems.join('\n    ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
