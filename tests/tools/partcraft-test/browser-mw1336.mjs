#!/usr/bin/env node
// gpu-with: public_html/assets/apps/partcraft/dev
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-mw1336.mjs — 0.16 MW.1336: the steps under each body in the Bodies list, on /lab/partcraft with Exact Solids: two boxes as
 * separate bodies, one filleted, a hole cut through both. In the classic layout and in a workspace layout (the list in the project
 * browser): the switch, the lists, the rest row, click / double click / keyboard / right-click menu, suppress, roll back, reload, off.
 *   node tools/partcraft-test/browser-mw1336.mjs [--state <file>] [--out <dir>]
 */
import { startHarness, cliArgs } from './browser-harness.mjs';

const { state, out } = cliArgs();
setTimeout(() => { console.log('  FAIL the run took over 7 minutes'); process.exit(1); }, 420000).unref();
const h = await startHarness({ state, out, exact: false });
const { page, ok, pc, built, shot } = h;
const setAddon = () => pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); });
const wait = (ms = 250) => page.waitForTimeout(ms);
const settle = async (ms = 700) => { await built(); await wait(ms); await built(); };
const openPart = async (text) => {
  console.log('  (open a part)'); await pc((t) => window.partcraft.openText(t, 'MW1336.partcraft.json'), text); await settle(); };
const partPanel = async () => { for (let i = 0; i < 3; i++) { await page.keyboard.press('Escape'); await wait(80); } };
const ready = async () => { await page.waitForFunction(() => window.ccExactSolids, null, { timeout: 30000 }).catch(() => {}); ok(await pc(() => !!window.ccExactSolids), 'Exact Solids is on'); };
const listed = (ul, body) => ul.locator(`[data-body-step-list="${body}"] [data-step-row]`).evaluateAll((l) => l.map((b) => b.dataset.stepRow));
const row = (ul, body, id) => ul.locator(`[data-body-step-list="${body}"] [data-step-row="${id}"]`);
const selId = () => pc(() => (window.partcraft.sel?.kind === 'feature' ? window.partcraft.sel.id : null));
const feat = (id) => pc((id) => window.partcraft.part.features.find((f) => f.id === id), id);

/** Make the part: → { json, ids } */
async function makePart() {
  const base = await pc(() => {
    const { P, S } = window.partcraft;
    const part = P.newPart('Bodies and steps');
    const sk = (draw, plane = { kind: 'base', name: 'front' }) => { const s = S.newSketch(); draw(s); return P.addFeature(part, 'sketch', { plane, sketch: s }); };
    const s1 = sk((s) => S.addRect(s, [0, 0], [40, 40]));
    const e1 = P.addFeature(part, 'extrude', { sketch: s1.id, depth: 20 });
    const s2 = sk((s) => S.addRect(s, [50, 0], [90, 40]));
    const e2 = P.addFeature(part, 'extrude', { sketch: s2.id, depth: 20, op: 'new' });
    return { json: JSON.stringify(part), ids: { s1: s1.id, e1: e1.id, s2: s2.id, e2: e2.id } };
  });
  await openPart(base.json);
  const full = await pc(({ json, ids }) => {
    const { P, S } = window.partcraft, part = JSON.parse(json);
    const fl = P.addFeature(part, 'fillet', { edges: [{ faces: [ids.e1 + '.side:l12', ids.e1 + '.side:l3'], at: [0, 0, 10] }], r: 3 });
    const s = S.newSketch(); S.addCircle(s, [20, 20], 6); S.addCircle(s, [70, 20], 6);
    const s3 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: s });
    const ho = P.addFeature(part, 'extrude', { sketch: s3.id, op: 'cut', end: 'through', reverse: true });
    const u = S.newSketch(); S.addRect(u, [0, 60], [10, 70]);
    const lone = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: u });
    return { json: JSON.stringify(part), ids: { ...ids, fl: fl.id, s3: s3.id, ho: ho.id, lone: lone.id } };
  }, base);
  await openPart(full.json);
  console.log('  part built');
  return full;
}

/** A fresh load: wait for the first build to end and close the offer to recover unsaved work. */
async function reload(url) {
  await h.open(url); await ready();
  await settle(8000);
  const later = page.getByRole('button', { name: 'Not now' });
  if (await later.count()) { await later.first().click(); await wait(800); }
}

async function checks(layout, sel, full) {
  const { ids } = full;
  console.log(`\n== ${layout}`);
  const ul = page.locator(`${sel} [data-body-list]`).first();
  await partPanel();
  await openPart(full.json); await partPanel();
  await ul.waitFor({ timeout: 8000 });
  const bad = await pc(() => [...window.partcraft.regen.results].filter(([, r]) => r.status !== 'ok').map(([k, r]) => k + ' ' + r.message).join('; '));
  const bodies = await pc(() => window.partcraft.regen.bodies.map((b) => b.id));
  ok(!bad && bodies.length === 2, `two bodies built (${bodies.join(', ')}) ${bad}`);
  const [A, B] = bodies;
  const sw = page.locator(`${sel} [data-body-steps-switch]`).first();
  ok(await sw.count() === 1 && !(await sw.isChecked()), 'the switch is there and off');
  const before = await ul.innerHTML();
  ok(!/data-body-twist|data-body-rest/.test(before), 'off: no arrows, no extra row');
  await sw.check(); await wait();
  ok(await ul.locator('[data-body-twist]').count() === 3, 'on: an arrow on each body row and on the last row');
  ok(await ul.locator('[data-step-row]').count() === 0, 'no list is drawn until its row is opened');
  for (const b of [A, B]) { await ul.locator(`[data-body-twist="${b}"]`).click(); await wait(); }
  await ul.locator('[data-body-twist="*rest"]').click(); await wait();
  const l1 = await listed(ul, A), l2 = await listed(ul, B), rest = await listed(ul, '*rest');
  ok(l1.join() === [ids.s1, ids.e1, ids.fl, ids.s3, ids.ho].join(), `body 1: sketch, extrude, fillet, hole sketch, hole (${l1})`);
  ok(l2.join() === [ids.s2, ids.e2, ids.s3, ids.ho].join(), `body 2: its sketch and extrude and the hole (${l2})`);
  ok(rest.join() === ids.lone, `Not on a body: the unused sketch (${rest})`);
  await shot(`mw1336-${layout}-open`);

  await row(ul, A, ids.fl).click(); await wait(900);
  ok(await selId() === ids.fl, 'a click selects the fillet');
  ok(await pc((id) => document.querySelector(`[data-tree] [data-id="${id}"]`)?.getAttribute('aria-selected') === 'true', ids.fl), 'the history shows it selected');
  ok(await row(ul, A, ids.fl).count() === 1 && await row(ul, A, ids.fl).getAttribute('aria-current') === 'true', 'the list is still there with the step marked');
  await shot(`mw1336-${layout}-picked`);

  await row(ul, A, ids.fl).dblclick(); await settle();
  ok(await pc(() => window.partcraft.mode) === 'pick', 'a double click opens the fillet\'s edit panel');
  const r = page.locator(`[data-param-key="${ids.fl}.r"]`).first();
  ok(await r.count() === 1, 'the radius box is in the panel');
  if (await r.count()) { await r.fill('5'); await r.press('Enter'); await settle(); }
  ok((await feat(ids.fl)).r == 5, 'the radius is changed to 5');
  ok((await listed(ul, A)).join() === [ids.s1, ids.e1, ids.fl, ids.s3, ids.ho].join(), 'the list is still right after the rebuild');
  await partPanel(); await settle();
  await openPart(full.json); await partPanel();
  ok((await listed(ul, A)).length === 5, 'the open rows stay open for the session');

  await row(ul, B, ids.ho).click({ button: 'right' }); await wait(500);
  const menu = page.locator(`[data-step-menu="${ids.ho}"]`);
  ok(await menu.count() === 1, 'right click: the history\'s step menu');
  const words = await menu.innerText().catch(() => '');
  ok(/Suppress/.test(words) && /Roll back to here/.test(words) && /Save/.test(words), `it has Suppress, Roll back and the history's items (${words.replace(/\n+/g, ' | ')})`);
  await menu.getByText('Suppress', { exact: true }).click(); await settle();
  ok((await feat(ids.ho)).suppressed === true, 'the hole is suppressed');
  for (const b of [A, B]) ok(await row(ul, b, ids.ho).count() === 1 && /is-off/.test(await row(ul, b, ids.ho).getAttribute('class')), `shown suppressed under ${b}`);
  ok(await pc((id) => document.querySelector(`[data-tree] [data-id="${id}"]`)?.classList.contains('is-off'), ids.ho), 'and suppressed in the history');
  await shot(`mw1336-${layout}-suppressed`);
  await pc(() => window.partcraft.run?.('undo')); await page.keyboard.press('Control+z'); await settle();
  if ((await feat(ids.ho)).suppressed) { await page.keyboard.press('Control+z'); await settle(); }
  ok(!(await feat(ids.ho)).suppressed, 'undo: built again');

  await openPart(full.json); await partPanel();
  await row(ul, A, ids.fl).click({ button: 'right' }); await wait(500);
  await page.locator(`[data-step-menu="${ids.fl}"]`).getByText('Roll back to here').click(); await settle();
  ok(await row(ul, A, ids.fl).count() === 1 && /is-rolled/.test(await row(ul, A, ids.fl).getAttribute('class')), 'rolled back: the fillet is dimmed under its body');

  await openPart(full.json); await partPanel();
  await ul.locator(`[data-body-twist="${A}"]`).focus();
  await page.keyboard.press('ArrowDown');
  ok(await pc(() => document.activeElement?.dataset.stepRow) === ids.s1, 'Down: from the body row to its first step');
  for (let i = 0; i < 2; i++) await page.keyboard.press('ArrowDown');
  ok(await pc(() => document.activeElement?.dataset.stepRow) === ids.fl, 'Down goes through the steps');
  await page.keyboard.press('Enter'); await settle();
  ok(await pc(() => window.partcraft.mode) === 'pick', 'Enter edits the step');
  await partPanel(); await settle();
  await ul.locator(`[data-body-twist="${B}"]`).focus(); await page.keyboard.press('ArrowLeft'); await wait();
  ok((await listed(ul, B)).length === 0 && await pc((b) => document.activeElement?.dataset.bodyTwist === b, B), 'Left closes the body, the focus stays');
  await page.keyboard.press('ArrowRight'); await wait();
  ok((await listed(ul, B)).length === 4, 'Right opens it');
}

try {
  await setAddon();
  await h.open(); await ready();
  const full = await makePart();
  if (process.argv.includes('--after-reload')) { await openPart(full.json); await partPanel(); await page.locator('[data-props] [data-body-steps-switch]').check(); }   // the classic checks alone have their own run
  else await checks('classic', '[data-props]', full);
  await reload();
  await openPart(full.json); await partPanel();
  const sw = page.locator('[data-props] [data-body-steps-switch]');
  ok(await sw.isChecked(), 'reload: the switch is still on');
  await sw.uncheck(); await wait();
  ok(await page.locator('[data-body-twist], [data-body-rest], [data-body-step-list]').count() === 0, 'off: the list is as before');
  await shot('mw1336-off');
  await reload('/lab/partcraft?workspace=pro-cad1');
  await openPart(full.json); await wait(800);
  await checks('workspace', '[data-ws-pc-bodies]', full);
  await page.locator('[data-ws-pc-bodies] [data-body-steps-switch]').uncheck(); await wait();
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
