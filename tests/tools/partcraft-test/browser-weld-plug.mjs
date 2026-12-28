#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
/**
 * browser-weld-plug.mjs — 0.16: Weld with Bead: Plug and slot (with studs) and Along picked edges, and a weld that is not made any
 * more kept in red, on the page (/lab/partcraft, Exact Solids on).
 *   tools/gpu-remote/run.sh --session mw1264 --lab -- tools/partcraft-test/browser-weld-plug.mjs
 */
import { launch, labCookie, BASE, machine } from '../gpu-remote/browser.mjs';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const browser = await launch({ webgl: true });
const problems = [];
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-autofocus', 'off'); localStorage.removeItem('partcraft.exactKernel'); const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}) }; p.off = { ...(p.off || {}), print3d: 'user' }; delete p.on.print3d; p.on['exact-solids'] = true; localStorage.setItem(k, JSON.stringify(p)); } catch { /* no storage */ } });
const page = await ctx.newPage();
// while another change in the lab tree has an import cycle (part.js <-> export-record.js) Exact Solids cannot start: only the kernel loader's
// fetch gets a copy without it. Printed when it happens; does nothing once the cycle is gone.
await page.route(/\/dev\/export-record\.js/, async (route) => {
  const res = await route.fetch(), body = await res.text();
  if (route.request().resourceType() !== 'fetch' || !/^import \{ toJSON, readPart \} from '\.\/part\.js';/m.test(body)) return route.fulfill({ response: res, body });
  console.log('  note: import cycle part.js <-> export-record.js cut for the kernel loader');
  await route.fulfill({ response: res, body: body.replace(/^import \{ toJSON, readPart \} from '\.\/part\.js';/m, "const toJSON = () => '', readPart = () => ({});") });
});
page.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const pc = (fn, a) => page.evaluate(fn, a);
const built = async () => { await pc(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); await pc(() => window.partcraft.built()); await page.waitForTimeout(250); };
const openText = async (t) => { await pc((t) => window.partcraft.openText(t, 'Plug.partcraft.json'), t); await built(); await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(150); };
/** Lower sheet 200 x 100 x 2; on it a 3 mm sheet with a 10 mm hole and a 10 x 30 slot; a sketch of stud points on the top face. */
const sheets = () => pc(async () => {
  const { P, S } = window.partcraft, SH = await import('/assets/apps/partcraft/dev/sketch-shapes.js'), part = P.newPart('Plug'), front = { kind: 'base', name: 'front' };
  const plane = (d) => ({ kind: 'ref', feature: P.addFeature(part, 'plane', { mode: 'offset', planes: [front], d }).id });
  const extrude = (at, sk, depth, op) => { const s = P.addFeature(part, 'sketch', { plane: at, sketch: sk }); return P.addFeature(part, 'extrude', { sketch: s.id, depth, ...(op ? { op } : {}) }); };
  const low = S.newSketch(); S.addRect(low, [0, 0], [200, 100]); extrude(front, low, 2);
  const up = S.newSketch(); S.addRect(up, [0, 0], [200, 100]); S.addCircle(up, [40, 50], 5); SH.addSlotOverall(up, [85, 50], [115, 50], 10); extrude(plane(2), up, 3, 'new');
  const pts = S.newSketch(); S.addPoint(pts, 150, 20); S.addPoint(pts, 180, 20); S.addPoint(pts, 260, 20); P.addFeature(part, 'sketch', { plane: plane(5), sketch: pts });
  return P.toJSON(part);
});
/** A base [-20,180] x [-20,30] x [0,10], an upright [0,100] x [0,5] x [10,60], and a sketch line on the base's top face. */
const tee = () => pc(() => {
  const { P, S } = window.partcraft, part = P.newPart('Tee'), front = { kind: 'base', name: 'front' };
  const plane = (d) => ({ kind: 'ref', feature: P.addFeature(part, 'plane', { mode: 'offset', planes: [front], d }).id });
  const rect = (at, a, b, depth, op) => { const sk = S.newSketch(); S.addRect(sk, a, b); const s = P.addFeature(part, 'sketch', { plane: at, sketch: sk }); return P.addFeature(part, 'extrude', { sketch: s.id, depth, ...(op ? { op } : {}) }); };
  rect(front, [-20, -20], [180, 30], 10);
  rect(plane(10), [0, 0], [100, 5], 50, 'new');
  const ln = S.newSketch(); S.addLine(ln, [120, 15], [170, 15]); P.addFeature(part, 'sketch', { plane: plane(10), sketch: ln });
  return P.toJSON(part);
});
const state = () => pc(() => {
  const p = window.partcraft, f = p.part.features.find((x) => x.type === 'weld'), r = f && p.regen.results.get(f.id);
  const made = new Set((r?.weld?.joints || []).flatMap((J) => J.made || []));
  const beads = (p.regen.bodies || []).filter((b) => made.has(b.id)).map((b) => ({ v: b.volume, c: [0, 1, 2].map((k) => Math.round((b.bbox.min[k] + b.bbox.max[k]) * 50) / 100), z: [b.bbox.min[2], b.bbox.max[2]] })).sort((a, b) => a.c[0] - b.c[0]);
  return { f: f ? JSON.parse(JSON.stringify(f)) : null, status: r?.status, warning: r?.warning || '', beads, bodies: (p.regen.bodies || []).length, undo: p.undoDepth,
    joints: [...document.querySelectorAll('[data-props] [data-weld-joint]')].map((c) => ({ kind: c.dataset.weldJoint, on: c.querySelector('input').checked, text: c.textContent.trim() })),
    sum: document.querySelector('[data-props] [data-weld-sum]')?.textContent || '',
    picks: [...document.querySelectorAll('[data-props] [data-weld-pick]')].map((c) => c.querySelector('span').textContent),
    lost: [...document.querySelectorAll('[data-props] [data-weld-lost]')].map((c) => c.querySelector('span').textContent),
    red: [...p.view.overlays.keys()].filter((k) => k.startsWith('weldkept:')).length,
    status_line: document.querySelector('[data-status]')?.textContent || '' };
});
const diag = () => pc(() => { const p = window.partcraft, b = document.querySelector('[data-features-menu] [data-cmd="weld"]'), d = document.querySelector('[data-features-menu]');
  return { f: p.part.features.map((f) => f.type), name: p.part.name, bodies: (p.regen.bodies || []).map((x) => x.id), tool: p.tool, exact: p.useExact, item: b ? b.outerHTML.slice(0, 200) : null, menu: d ? { open: d.open, hidden: d.hidden } : null, status: document.querySelector('[data-status]')?.textContent, dialog: [...document.querySelectorAll('dialog[open], .modal.show')].map((x) => x.textContent.trim().slice(0, 150)) }; });
const addWeld = async () => {
  for (let i = 0; i < 3; i++) {
    await page.click('[data-features-menu] > summary'); await page.click('[data-features-menu] [data-cmd="weld"]'); await built();
    if (await page.locator('[data-props] [data-weld-run]').count()) return;
    console.log('  note: ' + JSON.stringify(await diag()));
    await page.keyboard.press('Escape'); await page.waitForTimeout(4000);
  }
};
const select = async () => { const id = await pc(() => window.partcraft.part.features.find((f) => f.type === 'weld').id); if (!(await page.locator('[data-props] [data-weld-run]').count())) await page.click(`.pc-tree [data-id="${id}"]`); await built(); };
const typeBox = async (sel, v) => { const b = page.locator(sel).first(); await b.fill(String(v)); await b.press('Enter'); await built(); };
/** Click in the view where the point (mm) is seen. */
const clickAt = async (p) => {
  const at = await pc((p) => { const v = window.partcraft.view, cam = v.camera, box = v.canvas.getBoundingClientRect(), q = cam.position.clone().set(p[0], p[1], p[2]).project(cam); return [box.left + (q.x + 1) / 2 * box.width, box.top + (1 - q.y) / 2 * box.height]; }, p);
  await page.mouse.move(at[0], at[1]); await page.waitForTimeout(80); await page.mouse.click(at[0], at[1]); await built();
};
/** Move the upright's start plane (10 mm up = on the base). */
const lift = async (d) => { await pc((d) => { const p = window.partcraft; p.part.features.find((x) => x.type === 'plane' && (x.d === 10 || x.d === 40)).d = d; p.rebuild(); }, d); await built(); await select(); };
try {
  await page.goto(BASE + '/lab/partcraft', { waitUntil: 'load', timeout: 90000 });
  await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 180000 });
  await pc(() => window.partcraft.exactReady());

  console.log('plug, slot and stud welds');
  await openText(await sheets());
  await page.waitForTimeout(3000);
  await addWeld();
  await page.locator('[data-props] [data-weld-run]').selectOption('plug'); await built();
  let s = await state();
  const opts = await pc(() => [...document.querySelectorAll('[data-props] [data-weld-run] option')].map((o) => o.textContent));
  ok(opts.slice(-3).join() === 'Plug and slot,Along picked edges,Along a path', 'Bead offers ' + opts.join(', '));
  const texts = s.joints.map((j) => j.text).sort().join(' | ');
  ok(s.status === 'ok' && texts === 'Plug weld, Ø10 | Slot weld, 10 × 30' && s.joints.every((j) => j.on), `list: ${texts} ${s.warning}`);
  ok(s.beads.length === 2 && s.beads.every((b) => Math.abs(b.z[0] - 2) < 0.01 && Math.abs(b.z[1] - 5) < 0.01), 'full thickness: ' + JSON.stringify(s.beads.map((b) => b.z)));
  await typeBox('[data-props] [data-weld-plug-depth]', 2); s = await state();
  ok(s.f.plugDepth === 2 && s.beads.every((b) => Math.abs(b.z[0] - 2) < 0.01 && Math.abs(b.z[1] - 4) < 0.01), 'fill depth 2: ' + JSON.stringify(s.beads.map((b) => b.z)));
  await page.locator('[data-props] [data-weld-stud-sketch]').selectOption({ index: 1 }); await built(); s = await state();
  ok(s.joints.filter((j) => j.text === 'Stud, Ø6 × 20').length === 2 && s.beads.length === 4 && /1 stud points not on a face/.test(s.sum), `studs: ${s.joints.map((j) => j.text).join(' | ')}; "${s.sum}"`);
  ok(s.beads.filter((b) => Math.abs(b.v - Math.PI * 9 * 20) < 0.5 && Math.abs(b.z[1] - 25) < 0.01).length === 2, 'two round bodies 6 across and 20 long on the face');
  await page.screenshot({ path: 'tmp/mw1264-plug.png' });
  await page.locator('[data-props] [data-weld-joint] input').first().click(); await built(); s = await state();
  ok(s.beads.length === 3, 'an unticked entry gets no bead');
  let txt = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  await openText(await tee()); await openText(txt); await select(); s = await state();
  ok(JSON.parse(txt).version === 178 && s.f.plug === true && s.beads.length === 3, `saved (version ${JSON.parse(txt).version}) and opened again: ${s.beads.length} welds`);

  console.log('along picked edges');
  await openText(await tee());
  await addWeld();
  await page.locator('[data-props] [data-weld-run]').selectOption('picked'); await built(); s = await state();
  ok(s.picks.length === 0 && s.beads.length === 0 && /Nothing is picked yet/.test(s.warning), 'no picks yet: ' + s.warning);
  await page.locator('[data-props] [data-weld-pick-start]').click(); await built();
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(300);
  await clickAt([60, 5, 10]); s = await state();
  ok(s.f.picks.length === 1 && s.picks.length === 1, `clicked the upright's foot edge: ${JSON.stringify(s.f.picks)} "${s.status_line}"`);
  await clickAt([60, 5, 60]); s = await state();
  ok(s.f.picks.length === 2, `clicked its top edge: ${s.f.picks.length} picks`);
  await clickAt([60, 5, 60]); s = await state();
  ok(s.f.picks.length === 1, 'a second click drops it');
  await clickAt([60, 5, 60]);
  await page.screenshot({ path: 'tmp/mw1264-picking.png' });
  await page.locator('[data-props] [data-weld-pick-start]').click(); await built(); await select(); s = await state();
  ok(s.joints.map((j) => j.kind).sort().join() === 'edge,fillet' && s.beads.length === 2 && Math.abs(s.beads.reduce((m, b) => Math.max(m, b.v), 0) - 866) < 80, `fillet at the foot, round bead on top: ${s.joints.map((j) => j.text).join(' | ')} ${s.beads.map((b) => b.v.toFixed(1))}`);
  await page.locator('[data-props] [data-weld-pick-sketch]').selectOption(await pc(() => window.partcraft.part.features.filter((f) => f.type === 'sketch').at(-1).id)); await built(); s = await state();
  ok(s.picks.length === 3 && s.beads.length === 3, `the sketch line on the base: ${s.picks.join(' | ')}`);
  await page.locator('[data-props] [data-weld-pick-along]').selectOption('tacks'); await built(); s = await state();
  ok(s.f.tacks === true && s.f.picked === true && s.beads.length > 3, `tacks along the picks: ${s.beads.length}`);
  await page.locator('[data-props] [data-weld-pick-along]').selectOption('full'); await built();
  await page.screenshot({ path: 'tmp/mw1264-picked.png' });
  await page.locator('[data-props] [data-weld-pick-remove="1"]').click(); await built(); s = await state();
  ok(s.picks.length === 2 && s.beads.length === 2 && s.red === 0 && s.lost.length === 0, 'a removed pick leaves nothing in red');
  txt = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  await openText(await sheets()); await openText(txt); await select(); s = await state();
  ok(s.f.picks.length === 2 && s.beads.length === 2, `saved and opened again with its picks: ${s.picks.join(' | ')}`);

  console.log('a weld that is not made any more stays in red');
  await openText(await tee());
  await addWeld(); s = await state();
  const n = s.beads.length, ids = s.bodies;
  ok(n >= 2 && s.red === 0 && s.lost.length === 0, `${n} fillet welds, nothing red`);
  await lift(40); s = await state();
  ok(s.beads.length === 0 && s.red === n && s.lost.length === n && s.lost.every((x) => /^Weld \d+ \(Fillet, .+ and .+\): not made, the two faces no longer meet\.$/i.test(x)), `${s.red} red shapes: ${s.lost.join(' | ')}`);
  ok(s.bodies === ids - n, `the red shape is not a body: ${s.bodies} bodies`);
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(300);
  await page.screenshot({ path: 'tmp/mw1264-red.png' });
  await lift(10); s = await state();
  ok(s.beads.length === n && s.red === 0 && s.lost.length === 0, 'moved back: new beads, no red');
  await lift(40); s = await state();
  await page.locator('[data-props] [data-weld-lost-remove]').first().click(); await built(); s = await state();
  ok(s.red === n - 1 && s.lost.length === n - 1, `Remove drops one: ${s.red} left`);
  txt = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  await openText(txt); await select(); s = await state();
  ok(s.red === 0 && s.lost.length === 0, 'saved and opened again: no red shape');
  ok(await pc(async () => (await (await fetch('/assets/apps/partcraft/dev/help/help.js')).text()).includes('Plug and slot')), 'the compiled help has Plug and slot');
  ok(problems.length === 0, 'no console errors' + (problems.length ? ': ' + problems.join(' | ') : ''));
} catch (e) { console.log('  problems: ' + problems.join(' | ').slice(0, 2000)); ok(false, e.stack || String(e)); await page.screenshot({ path: 'tmp/mw1264-failure.png' }).catch(() => {}); }
console.log('  ' + await machine(page).catch(() => ''));
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
