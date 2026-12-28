#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
/**
 * browser-dim-name-pick.mjs: MW.1772 on the page (/lab/partcraft): click a dimension while a value box is open to put its name in.
 * Sketch box: click, accept (one undo step), the parameter drives both; Esc makes nothing; a reference dimension; a formula moves
 * into the new parameter. Extrude depth box: labels in the view, "*2" typed after the name, all sketches, sizes-on-click labels
 * come back; save and reopen.
 *   tools/gpu-remote/run.sh --session mw1772 --lab -- tools/partcraft-test/browser-dim-name-pick.mjs
 */
import fs from 'node:fs';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-autofocus', 'off'); } catch {} });
const page = await ctx.newPage(), problems = [];
page.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const pc = (fn, a) => page.evaluate(fn, a);
const built = () => pc(() => window.partcraft.built());
const settle = async () => { await page.waitForTimeout(250); await built(); };
fs.mkdirSync('tmp/shots/partcraft', { recursive: true });
const shot = (n) => page.screenshot({ path: `tmp/shots/partcraft/mw1772-${n}.png` }).catch(() => {});
await page.goto(BASE + '/lab/partcraft', { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 60000 });
await built();

/** A 40 x 25 block 10 high (Sketch1), a reference diagonal, and a second sketch 12 across. */
const make = (formula) => pc(async (formula) => {
  const P = window.partcraft.P, S = window.partcraft.S;
  const part = P.newPart('Pick'), sk = S.newSketch();
  S.addRect(sk, [0, 0], [40, 25]);
  const lines = sk.entities.filter((q) => q.type === 'line');
  const at = (l) => [S.pointXY(sk, l.p1), S.pointXY(sk, l.p2)];
  const bottom = lines.find((l) => { const [a, b] = at(l); return a[1] === 0 && b[1] === 0; });
  const left = lines.find((l) => { const [a, b] = at(l); return a[0] === 0 && b[0] === 0; });
  const top = lines.find((l) => { const [a, b] = at(l); return a[1] === 25 && b[1] === 25; });
  const w = S.addConstraint(sk, 'hdistance', [bottom.p1, bottom.p2], 40);
  const h = S.addConstraint(sk, 'vdistance', [left.p1, left.p2], 25);
  const ref = S.addConstraint(sk, 'distance', [bottom.p1, top.p1], 47.17); ref.driven = true;
  const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
  const e = P.addFeature(part, 'extrude', { sketch: s.id, op: 'add', end: 'blind', depth: 10 });
  const sk2 = S.newSketch(), a = S.addPoint(sk2, 60, 0), b = S.addPoint(sk2, 72, 0);
  S.addLine(sk2, a, b);
  const o = S.addConstraint(sk2, 'hdistance', [a, b], 12);
  const s2 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk2 });
  if (formula) part.params = { vars: [{ name: 'w', expr: '80' }], links: [{ target: s.id + '.' + w.id, expr: 'w/2' }] };
  window.partcraft.openText(P.toJSON(part), 'MW1772.partcraft.json'); await window.partcraft.built();
  return { s: s.id, e: e.id, s2: s2.id, w: w.id, h: h.id, ref: ref.id, o: o.id, sName: s.name };
}, formula);
const state = (ids) => pc((ids) => {
  const part = window.partcraft.part, f = (id) => part.features.find((q) => q.id === id);
  const c = (s, id) => f(s).sketch.constraints.find((q) => q.id === id)?.value;
  const inp = document.querySelector('[data-dim-input]');
  return {
    vars: (part.params?.vars || []).map((v) => v.name + '=' + v.expr), links: Object.fromEntries((part.params?.links || []).map((l) => [l.target, l.expr])),
    w: c(ids.s, ids.w), h: c(ids.s, ids.h), depth: f(ids.e)?.depth, undo: window.partcraft.undoDepth,
    box: inp && !inp.hidden ? inp.value : null, focus: document.activeElement?.hasAttribute('data-dim-input') ? 'dim' : document.activeElement?.dataset?.paramKey || null,
    hint: [...document.querySelectorAll('[data-dim-hint]')].filter((n) => !n.hidden).map((n) => n.textContent).join('|'),
    picks: [...document.querySelectorAll('[data-dim-pick]:not([hidden])')].map((b) => b.textContent),
    status: document.querySelector('[data-status]')?.textContent || '',
  };
}, ids);
const boxOf = (id) => pc((q) => { const e = window.partcraft.editor; e.draw(); const b = e.dimBoxes.find((k) => k.id === q); const r = e.canvas.getBoundingClientRect(); return b && [r.left + b.x + b.w / 2, r.top + b.y + b.h / 2]; }, id);
const enterSketch = async (ids) => { await pc((id) => window.partcraft.editSketch(id), ids.s); await page.waitForTimeout(500); };
const openDim = async (id) => { const p = await boxOf(id); await page.mouse.dblclick(p[0], p[1]); await page.waitForTimeout(300); };
const clickDim = async (id) => { const p = await boxOf(id); await page.mouse.click(p[0], p[1]); await page.waitForTimeout(200); };
const undo = async () => { await pc(() => window.partcraft.undoRedo(true)); await settle(); };
/** Type a new value for a parameter in the Parameters tab (the panel's own box). */
const setParam = async (name, value) => {
  await pc(() => window.partcraft.paramsUI.showTab('params'));
  const box = page.locator(`[data-params] input[aria-label*="${name}"]`);
  const n = await box.count();
  for (let i = 0; i < n; i++) { const v = await box.nth(i).inputValue(); if (v !== name) { await box.nth(i).fill(value); await box.nth(i).press('Enter'); await settle(); return true; } }
  console.log('  (parameter boxes: ' + await pc(() => [...document.querySelectorAll('[data-params] input')].map((i) => i.getAttribute('aria-label') + ':' + i.value).join(' ; ')) + ')');
  return false;
};

console.log('\n== sketch box');
let ids = await make(false);
const W = () => ids.s + '.' + ids.w, H = () => ids.s + '.' + ids.h;
await enterSketch(ids);
let s0 = await state(ids);
await openDim(ids.h);
let s = await state(ids);
ok(s.box !== null && parseFloat(s.box) === 25 && /Click a dimension/.test(s.hint), `height box open with the hint ("${s.box}", "${s.hint}")`);
await clickDim(ids.w); s = await state(ids); await shot('a-sketch');
ok(/_width$/.test(s.box || '') && s.focus === 'dim' && !s.vars.length && s.undo === s0.undo, `click on the width: the box reads ${s.box}, keeps the focus, nothing made yet (undo ${s.undo})`);
const name = s.box;
await page.keyboard.press('Enter'); await settle(); s = await state(ids);
ok(s.vars.join() === name + '=40mm' && s.w === 40 && s.h === 40 && s.links[W()] === name && s.links[H()] === name && s.undo === s0.undo + 1, `accepted: ${s.vars}, both 40 (${s.w}, ${s.h}), one undo step (${s.undo - s0.undo})`);
ok(s.hint === '', 'the hint goes with the box');
await pc(() => window.partcraft.exitSketch()); await settle();
ok(await setParam(name, '50mm'), 'parameter box found');
s = await state(ids);
ok(s.w === 50 && s.h === 50, `parameter 50: both follow (${s.w}, ${s.h})`);
await undo(); await undo(); s = await state(ids);
ok(!s.vars.length && !Object.keys(s.links).length && s.w === 40 && s.h === 25, `Undo takes it back (${s.vars}, ${s.w}, ${s.h})`);

await enterSketch(ids); s0 = await state(ids);
await openDim(ids.h); await clickDim(ids.w); await page.keyboard.press('Escape'); await settle(); s = await state(ids);
ok(!s.vars.length && s.h === 25 && s.undo === s0.undo && s.box === null, `Esc after the click: no parameter (${s.vars.length}, h ${s.h})`);
// the same name typed by hand later makes nothing
await openDim(ids.h); await page.keyboard.type(name); await page.keyboard.press('Escape'); await settle();
await openDim(ids.h); await clickDim(ids.ref); s = await state(ids); await shot('d-reference');
ok(/reference dimension/i.test(s.status) && parseFloat(s.box) === 25 && s.focus === 'dim', `reference dimension: "${s.status}"`);
await page.keyboard.press('Escape'); await settle();
await pc(() => window.partcraft.exitSketch()); await settle();

console.log('\n== extrude depth box');
const depthBox = () => page.locator(`[data-props] input[data-param-key="${ids.e}.depth"]`);
await pc((id) => { window.partcraft.paramsUI.showTab('props'); window.partcraft.selectFeature(id); }, ids.e); await settle();
s0 = await state(ids);
await depthBox().click(); await page.waitForTimeout(300); s = await state(ids); await shot('c-panel');
ok(s.picks.length === 3 && /Click a dimension/.test(s.hint), `depth box focused: the sketch's dimensions show (${s.picks.join(' ')})`);
await page.locator(`[data-dim-pick="${ids.s}.${ids.ref}"]`).click(); s = await state(ids);
ok(/reference dimension/i.test(s.status) && s.focus === ids.e + '.depth', `reference label: refused, box keeps the focus`);
await page.locator('[data-dim-all]').click(); await page.waitForTimeout(200); s = await state(ids); await shot('c-all');
ok(s.picks.length === 4 && s.focus === ids.e + '.depth', `sizes of all sketches: 4 labels (${s.picks.join(' ')}), box keeps the focus`);
await page.locator('[data-dim-all]').click(); await page.waitForTimeout(200);
await page.locator(`[data-dim-pick="${W()}"]`).click(); await page.waitForTimeout(200); s = await state(ids);
const typed = await depthBox().inputValue();
ok(typed === name && s.focus === ids.e + '.depth' && !s.vars.length, `click: the box reads ${typed}, nothing made yet`);
await page.keyboard.type('*2'); await page.keyboard.press('Enter'); await settle(); s = await state(ids); await shot('c-done');
ok(s.depth === 80 && s.vars.join() === name + '=40mm' && s.links[ids.e + '.depth'] === name + '*2' && s.undo === s0.undo + 1, `accepted: depth ${s.depth} = ${s.links[ids.e + '.depth']}, one undo step (${s.undo - s0.undo})`);
ok(!s.picks.length && !s.hint, 'labels and hint gone');
ok(await setParam(name, '30mm'), 'parameter box found');
s = await state(ids);
ok(s.w === 30 && s.depth === 60, `parameter 30: width ${s.w}, depth ${s.depth}`);
const saved = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
fs.writeFileSync('tmp/shots/partcraft/mw1772-saved.partcraft.json', saved);
await pc((t) => window.partcraft.openText(t, 'MW1772.partcraft.json'), saved); await settle(); s = await state(ids);
ok(s.vars.join() === name + '=30mm' && s.depth === 60 && s.links[W()] === name && JSON.parse(saved).version !== undefined, `save and reopen: ${s.vars}, depth ${s.depth}, file version ${JSON.parse(saved).version}`);

console.log('\n== put back what was shown');
ids = await make(false);
await pc((id) => { window.partcraft.paramsUI.showTab('props'); window.partcraft.selectFeature(id); }, ids.e); await settle();
await depthBox().click(); await page.waitForTimeout(300);
await page.locator(`[data-dim-pick="${W()}"]`).click(); await page.keyboard.press('Escape'); await settle(); s = await state(ids);
ok(!s.vars.length && s.depth === 10 && !s.picks.length && !s.hint, `Esc in the panel box: no parameter, depth ${s.depth}, labels gone`);

console.log('\n== a formula moves into the parameter');
ids = await make(true);
await enterSketch(ids); s0 = await state(ids);
await openDim(ids.h); await clickDim(ids.w); s = await state(ids);
const n2 = s.box;
await page.keyboard.press('Enter'); await settle(); s = await state(ids);
ok(s.vars.join() === 'w=80,' + n2 + '=w/2' && s.links[W()] === n2 && s.links[H()] === n2 && s.h === 40 && s.undo === s0.undo + 1, `formula: ${s.vars}, links ${Object.values(s.links)}, height ${s.h}`);
await openDim(ids.ref); await page.waitForTimeout(100);
await pc(() => window.partcraft.exitSketch()); await settle();

ok(!problems.length, 'no page errors: ' + problems.join(' | '));
console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
