#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-tree-isolate.mjs — MW.1274 Isolate from the tree of a part at https://getcadcraft.com/lab/partcraft, by real clicks.
 *   tools/gpu-remote/run.sh --session mw1274 --lab --timeout 600 -- tools/partcraft-test/browser-tree-isolate.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE, machine } from '../gpu-remote/browser.mjs';
import { build } from './mw1274-part.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(REPO, 'tmp/mw1274/shots'); fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const near = (a, b, e = 1e-3) => !!a && a.every((v, i) => Math.abs(v - b[i]) < e);
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-autofocus', 'off'); localStorage.removeItem('partcraft.exactKernel'); localStorage.setItem('cc-workspace', 'standard'); } catch { /* private */ } });
// three bodies need the Exact Solids add-on, switched on the way a person's choice is kept
await ctx.addInitScript(() => { try { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); } catch { /* private */ } });
const page = await ctx.newPage();
page.setDefaultTimeout(30000);
const problems = [];
let limited = 0;
page.on('console', (m) => { if (m.type() === 'error' && /429|Too Many/.test(m.text())) limited++; if (m.type() === 'error' && !/\/api\/(library|account)\//.test(m.location()?.url || '') && !/429|Too Many/.test(m.text())) problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const pc = (fn, a) => page.evaluate(fn, a);
const settle = async () => { await pc(() => window.partcraft.built()); await page.waitForTimeout(300); await pc(() => window.partcraft.built()); };
const noRecover = async () => { await page.waitForTimeout(600); await pc(() => document.querySelector('dialog[data-autosave-dialog]')?.close()); };
const shot = async (n) => { await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, n + '.png') }); };
try {
  await page.goto(BASE + '/lab/partcraft', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 60000 });
  await pc(() => window.partcraft.exactReady());
  await settle(); await noRecover();
  console.log('machine: ' + await machine(page));
  const made = await pc(async (src) => {
    const HF = await import('/assets/apps/partcraft/dev/history-folders.js');
    const { P, S, bodies } = window.partcraft;
    const r = (0, eval)('(' + src + ')')(P, S, HF);
    return { text: P.toJSON(r.part), ids: r.ids };
  }, build.toString());
  const ids = made.ids;
  await page.waitForFunction(() => window.partcraft.regen, null, { timeout: 60000 });
  await pc((t) => window.partcraft.openText(t, 'isolate.partcraft.json'), made.text);
  if (await page.$('dialog[open] button[data-key="discard"]')) await page.click('dialog[open] button[data-key="discard"]');
  await settle(); await noRecover();
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); });
  await page.waitForTimeout(400);
  /** What the view shows: bodies, sketches drawn, reference shapes, base planes. */
  const state = () => pc(() => {
    const pc_ = window.partcraft, v = pc_.view, r = pc_.regen, hid = v._hidden?.faces || new Set();
    const bodies = (r.bodies || []).map((b) => b.id).filter((id) => r.faceBody.some((x, i) => x === id && !hid.has(i)));
    return {
      bodies, allBodies: (r.bodies || []).map((b) => b.id),
      sketches: [...new Set(v.extra.children.map((l) => l.userData.sketch).filter(Boolean))].sort(),
      refs: [...new Set(v.refs.children.map((o) => o.userData.ref).filter(Boolean))],
      planes: v.planes.visible ? v.planes.children.filter((g) => g.userData.plane && g.visible).map((g) => g.userData.plane) : [],
      eyes: [...document.querySelectorAll('[data-sk-hide]')].map((b) => b.dataset.skHide + ':' + b.getAttribute('aria-pressed')),
      doc: pc_.P.toJSON(pc_.part), undo: pc_.undoDepth,
      line: document.querySelector('[data-isolate-line]')?.textContent || '',
      button: document.querySelector('[data-isolate]')?.dataset.isolate || '',
    };
  });
  const row = (id) => `[data-tree] button[data-id="${id}"]`;
  const menuItem = async () => { await page.getByRole('menuitem', { name: 'Isolate', exact: true }).click(); await page.waitForTimeout(400); };
  const start = await state();
  ok(start.allBodies.length === 3, 'the part has three bodies (' + start.allBodies.length + ')');
  // hide the second body with its eye in the Bodies list, so there is a hidden body to get back
  const eyes = await pc(() => [...document.querySelectorAll('[data-body-row]')].length);
  ok(eyes === 3, 'three rows in the Bodies list (' + eyes + ')');
  await pc(async () => { const B = await import('/assets/apps/partcraft/dev/bodies.js'); const p = window.partcraft; p.commit; B.setBodiesHidden(p.part, [p.regen.bodies[1].id], true); p.view.setHidden(B.hiddenGeometry(p.part, p.regen)); });
  const before = await state();
  ok(before.bodies.length === 2 && before.button === 'on', 'before: two bodies shown, the Isolate button is there');
  await shot('isolate-before');
  await page.click(row(ids.e1));
  await page.click(row(ids.freeA), { modifiers: ['Control'] });
  await page.click(row(ids.freeA), { button: 'right' });
  await menuItem();
  let s = await state();
  ok(s.bodies.length === 1 && s.bodies[0] === before.allBodies[0] && s.sketches.join() === ids.freeA && !s.refs.length && !s.planes.length, 'right-click Isolate: only the first body and the sketch (' + JSON.stringify([s.bodies, s.sketches, s.refs, s.planes]) + ')');
  ok(s.line === 'Isolated: 2 shown' && s.button === 'off', 'the button shows a cross and the line says 2 shown (' + s.line + ')');
  ok(s.doc === before.doc && s.undo === before.undo && s.eyes.join() === before.eyes.join(), 'the file, Undo and the eyes are as before');
  const reach = await pc(() => { const b = document.querySelector('[data-isolate="off"]'), r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); });
  if (!reach) console.log(await pc(() => { const out = []; for (let e = document.querySelector('[data-isolate-bar]'); e && e !== document.body; e = e.parentElement) { const c = getComputedStyle(e), r = e.getBoundingClientRect(); out.push([e.tagName, e.className, c.overflowY, c.position, c.top, Math.round(r.top), Math.round(r.height), e.scrollTop].join(' ')); } const b = document.querySelector('[data-isolate="off"]').getBoundingClientRect(), hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); out.push('covered by ' + hit.tagName + '.' + hit.className + ' in ' + hit.parentElement.className); for (const c of document.querySelector('.pc-panel.pc-left').children) out.push('child ' + c.className + ' ' + getComputedStyle(c).position + ' ' + c.offsetHeight); return out.join('\n'); }));
  ok(reach, 'the button with the cross is in view and nothing covers it, after working further down the tree');
  await shot('isolate-on');
  await page.click('[data-isolate="off"]');
  await page.waitForTimeout(400);
  s = await state();
  ok(s.bodies.join() === before.bodies.join() && s.sketches.join() === before.sketches.join() && !s.line && s.doc === before.doc, 'the cross: everything as before, the hidden body still hidden');
  // the button at the top of the tree, then Esc
  await page.click(row(ids.e3));
  await page.click('[data-isolate="on"]');
  await page.waitForTimeout(400);
  s = await state();
  ok(s.bodies.join() === before.allBodies[2] && !s.sketches.length, 'the button isolates the selected step (' + s.bodies + ')');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  s = await state();
  ok(s.bodies.join() === before.bodies.join() && !s.line, 'Esc leaves Isolate');
  // a folder
  await page.click('[data-tree] [data-folder]', { button: 'right' });
  await menuItem();
  s = await state();
  ok(s.bodies.join() === before.allBodies[2] && s.sketches.join() === ids.s3, 'a folder: its body and its sketch (' + JSON.stringify([s.bodies, s.sketches]) + ')');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  // the reference plane, then a base plane
  await page.click(row(ids.plane), { button: 'right' });
  await menuItem();
  s = await state();
  ok(!s.bodies.length && s.refs.join() === ids.plane && !s.sketches.length, 'the reference plane alone (' + JSON.stringify([s.bodies, s.refs]) + ')');
  await shot('isolate-plane');
  await page.keyboard.press('Escape');
  await page.click('[data-tree] [data-plane="top"]', { button: 'right' });
  await menuItem();
  s = await state();
  ok(!s.bodies.length && s.planes.join() === 'top', 'a base plane alone (' + s.planes + ')');
  // another part opened: the isolate ends
  await pc((t) => window.partcraft.openText(t, 'again.partcraft.json'), made.text);
  if (await page.$('dialog[open] button[data-key="discard"]')) await page.click('dialog[open] button[data-key="discard"]');
  await settle(); await noRecover();
  s = await state();
  ok(!s.line && s.bodies.length === 3, 'opening another part ends Isolate (' + s.bodies.length + ' bodies)');

} catch (e) { fail++; console.log('  FAIL ' + e.stack); await shot('error').catch(() => {}); }
ok(!problems.length, 'no console errors (' + problems.slice(0, 4).join(' / ') + ')');
if (limited) console.log('note: ' + limited + ' rate-limited requests');
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
