#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
/**
 * browser-mw1497-repair.mjs — 0.16 MW.1497 in the lab: Sketch > Merge regions, Fit to lines and arcs, Remove doubles on overlaps.
 *   tools/gpu-remote/run.sh --session mw1497 --lab --timeout 600 -- tools/partcraft-test/browser-mw1497-repair.mjs --remote
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

export async function run(h) {
  const { page, ok, pc, built, shot, nearRel } = h;
  const wait = (ms = 80) => page.waitForTimeout(ms);
  const tool = (cmd) => page.click(`[data-cmd="${cmd}"]:visible`);
  const status = async () => (await page.textContent('[data-status]')).trim();
  h.problems.length = 0; await h.open();
  const sk2page = (p) => pc((q) => { const e = window.partcraft.editor; const r = e.canvas.getBoundingClientRect(); const [x, y] = e.toScreen(q); return [r.left + x, r.top + y]; }, p);
  const clickSk = async (p) => { const [x, y] = await sk2page(p); await page.mouse.move(x - 1, y - 1); await page.mouse.move(x, y); await page.mouse.click(x, y); await wait(); };
  const sk = () => pc(() => { const w = window.partcraft; return JSON.parse(JSON.stringify(w.part.features.find((x) => x.id === w.editing).sketch)); });
  const curves = async () => (await sk()).entities.filter((e) => e.type !== 'point');
  const types = async () => (await curves()).map((e) => e.type).sort().join(' ');
  const menu = async (cmd) => { await page.click('[data-sketch-menu] > summary'); await page.click(`[data-sketch-menu] [data-cmd="${cmd}"]`); await wait(200); };
  const esc = async () => { await page.keyboard.press('Escape'); await wait(); };
  const draw = async (key, ...pts) => { await page.keyboard.press(key); for (const p of pts) await clickSk(p); for (let i = 0; i < 3 && await pc(() => window.partcraft.editor.tool !== 'select' || !!window.partcraft.editor.step); i++) await esc(); };
  const select = async (p) => { await pc(() => { window.partcraft.editor.setTool('select'); window.partcraft.editor.sel.clear(); }); await clickSk(p); };
  const newSketch = async (view) => {
    await page.click('[data-cmd="new"]');
    if (await page.$('dialog[open]')) await page.click('dialog[open] button[data-key="discard"]');
    await page.waitForFunction(() => window.partcraft.part.features.length === 0);
    await page.click('[data-plane="top"]');
    await tool('sketch');
    await page.waitForFunction(() => window.partcraft.mode === 'sketch');
    await pc((v) => window.partcraft.editor.setView(v), view);
  };
  const extrude = async () => {
    await tool('exit-sketch'); await built();
    await tool('extrude'); await built();
    return pc(() => ({ v: window.partcraft.regen.stats?.volume, d: window.partcraft.part.features.at(-1).depth }));
  };
  const undoRedo = async (before, after, what) => {
    await tool('undo'); await wait(400);
    ok((await curves()).length === before, `${what}: one undo, ${before} curves`);
    await tool('redo'); await wait(400);
    ok((await curves()).length === after, `${what}: redo, ${after} curves`);
  };

  if (!process.argv.includes('--tail')) {   // --tail: only the command search and ribbon part
  console.log('\n== the menu');
  await newSketch({ cx: 30, cy: 15, s: 9 });
  await page.click('[data-sketch-menu] > summary');
  const items = await page.$$eval('[data-sketch-menu] [data-cmd]', (n) => n.map((b) => b.textContent.trim()));
  const at = items.indexOf('Close with a line');
  ok(items[at + 1] === 'Merge regions' && items[at + 2] === 'Fit to lines and arcs', items.slice(at, at + 3).join(' | '));
  await pc(() => { document.querySelector('[data-sketch-menu]').open = false; });

  console.log('\n== Merge regions: two rectangles and a circle');
  await draw('r', [0, 0], [40, 20]);
  await draw('r', [30, 10], [60, 30]);
  await draw('c', [0, 10], [5, 10]);
  let n = (await curves()).length;
  ok(n === 9, `drawn: ${n} curves`);
  await menu('sk-merge-regions');
  const said = await status();
  let m = (await curves()).length;
  ok(/Outlines merged: 3\./.test(said), said);
  await undoRedo(n, m, 'merge');
  await menu('sk-check-profile');
  ok(/closed|0 open ends|no open/i.test(await status()), 'Check open ends: ' + await status());
  await shot('mw1497-merged');
  let st = await extrude();
  const area = 800 + 600 - 100 + Math.PI * 25 / 2;
  ok(st.v && nearRel(st.v, area * st.d, 1e-4), `extruded ${st.v?.toFixed(2)} mm³ at depth ${st.d}; union ${area.toFixed(3)} × depth = ${(area * st.d).toFixed(2)}`);

  console.log('\n== Fit: 72 short lines to a circle');
  await newSketch({ cx: 10, cy: 0, s: 40 });
  await pc(() => { const w = window.partcraft, S = w.S; w.editor.host.commit('fixture', (s) => {
    const poly = (P) => { const L = []; for (let i = 0; i < P.length; i++) L.push(S.addLine(s, i ? L[i - 1].p2 : P[0], P[(i + 1) % P.length])); S.addConstraint(s, 'coincident', [L.at(-1).p2, L[0].p1]); };
    poly(Array.from({ length: 72 }, (_, i) => [10 * Math.cos(2 * Math.PI * i / 72), 10 * Math.sin(2 * Math.PI * i / 72)]));
    const P = [], R = 1.5, X = 16;
    for (let i = 0; i < 6; i++) P.push([X + i * 8 / 6, -R]);
    for (let i = 0; i < 14; i++) { const a = -Math.PI / 2 + Math.PI * i / 14; P.push([X + 8 + R * Math.cos(a), R * Math.sin(a)]); }
    for (let i = 0; i < 6; i++) P.push([X + 8 - i * 8 / 6, R]);
    for (let i = 0; i < 14; i++) { const a = Math.PI / 2 + Math.PI * i / 14; P.push([X + R * Math.cos(a), R * Math.sin(a)]); }
    poly(P);
  }); window.partcraft.editor.draw(); });
  ok((await curves()).length === 112, '72 + 40 lines');
  await menu('sk-fit-arcs');
  ok(/Pick a chain/.test(await status()), 'nothing picked: ' + await status());
  const card = async () => (await page.textContent('[data-fit-said]')).trim();
  const fitAt = async (p, expect) => {
    await select(p);
    await menu('sk-fit-arcs');
    if (!await page.$('[data-fit-card]')) console.log('  no card; selected ' + await pc(() => [...window.partcraft.editor.sel].join()) + '; ' + await status());
    await page.waitForFunction(() => !/Working/.test(document.querySelector('[data-fit-said]')?.textContent || 'Working'));
    const msg = await card(), tol = await page.inputValue('[data-fit-tol]');
    const far = Number(/moved: ([0-9.]+) mm/.exec(msg)?.[1]);
    ok(msg.startsWith(expect) && far < 0.01, `at ${tol}: ${msg}`);
  };
  await fitAt([10 * Math.cos(Math.PI / 72) * Math.cos(Math.PI / 72), 10 * Math.cos(Math.PI / 72) * Math.sin(Math.PI / 72)], 'Curves: 72 before, 1 after.');
  await shot('mw1497-fit-preview');
  await page.click('[data-fit-ok]'); await wait(300);
  ok((await curves()).length === 41 && (await curves()).filter((e) => e.type === 'circle').length === 1, 'one circle and the 40 slot lines');
  await undoRedo(112, 41, 'circle fit');
  await fitAt([16 + 2, -1.5], 'Curves: 40 before, 4 after.');
  await page.press('[data-fit-tol]', 'Enter'); await wait(300);
  ok(await types() === 'arc arc circle line line', 'left: ' + await types());
  await undoRedo(41, 5, 'slot fit');
  st = await extrude();
  const both = Math.PI * 100 + 8 * 3 + Math.PI * 2.25;
  ok(st.v && nearRel(st.v, both * st.d, 3e-3), `extruded ${st.v?.toFixed(2)} (circle + slot ${(both * st.d).toFixed(2)})`);

  console.log('\n== Fit: a spline');
  await newSketch({ cx: 15, cy: 2, s: 22 });
  await pc(() => { const w = window.partcraft, S = w.S; w.editor.host.commit('fixture', (s) => {
    const sp = S.addSpline(s, [[0, 0], [10, 6], [20, -2], [30, 4]]);
    const a = S.addLine(s, sp.pts[3], [30, -8]), b = S.addLine(s, a.p2, [0, -8]); S.addLine(s, b.p2, sp.pts[0]);
  }); window.partcraft.editor.draw(); });
  const spline = (await curves()).find((e) => e.type === 'spline');
  await pc((id) => { const e = window.partcraft.editor; e.setTool('select'); e.sel = new Set([id]); e.host.changed(); }, spline.id);
  await menu('sk-fit-arcs');
  await page.waitForFunction(() => !/Working/.test(document.querySelector('[data-fit-said]')?.textContent || 'Working'));
  let msg = await card();
  const got = /Curves: (\d+) before, (\d+) after\. Largest distance moved: ([0-9.]+) mm/.exec(msg);
  ok(got && +got[2] > 4 && +got[3] <= 0.01, msg);
  await shot('mw1497-fit-spline');
  await page.click('[data-fit-ok]'); await wait(400);
  ok(!(await curves()).some((e) => e.type === 'spline') && (await curves()).length === +got[2], 'spline replaced: ' + (await curves()).length + ' curves');
  await undoRedo(4, +got[2], 'spline fit');
  st = await extrude();
  ok(st.v > 0, `extruded ${st.v?.toFixed(2)}`);

  console.log('\n== Remove doubles: a line half over another');
  await newSketch({ cx: 15, cy: 8, s: 20 });
  await draw('l', [0, 0], [20, 0]);
  await draw('l', [10, 0], [30, 0]);
  await draw('l', [30, 0], [30, 15]);
  await draw('l', [30, 15], [0, 15]);
  await draw('l', [0, 15], [0, 0]);
  n = (await curves()).length;
  await menu('sk-remove-doubles');
  msg = (await page.textContent('[data-doubles-said]')).trim();
  ok(/shortened: 1\./.test(msg), 'card: ' + msg);
  await page.click('[data-doubles-ok]'); await wait(300);
  ok((await curves()).length === n && /shortened: 1\./.test(await status()), 'applied: ' + await status());
  const xs = async () => { const s = await sk(); const l = s.entities.filter((e) => e.type === 'line')[1]; return [l.p1, l.p2].map((id) => +s.entities.find((e) => e.id === id).x.toFixed(6)).sort((a, b) => a - b).join(); };
  ok(await xs() === '20,30', 'the second line now runs from ' + await xs());
  await tool('undo'); await wait(300); ok(await xs() === '10,30', 'one undo');
  await tool('redo'); await wait(300); ok(await xs() === '20,30', 'redo');
  st = await extrude();
  ok(st.v && nearRel(st.v, 450 * st.d, 1e-4), `extruded ${st.v?.toFixed(2)} (30 × 15 × ${st.d})`);

  }
  console.log('\n== command search and the ribbon layout');
  await newSketch({ cx: 15, cy: 8, s: 20 });
  const found = (x) => pc((n) => [...document.querySelectorAll('[role="option"], [data-palette] li, dialog[open] li')].filter((e) => e.offsetParent !== null).map((e) => e.textContent.trim()).filter((q) => q.includes(n)), x);
  for (const name of ['Merge regions', 'Fit to lines and arcs']) {
    await page.keyboard.press('Control+k'); await wait(200); await page.keyboard.type(name); await wait(300);
    const hit = await found(name);
    ok(hit.length > 0, 'command search finds ' + name + ': ' + hit[0]);
    await esc(); await wait(200);
  }
  await pc(() => { const w = window.partcraft, S = w.S; w.editor.host.commit('fixture', (q) => { S.addCircle(q, [0, 0], 5); S.addCircle(q, [6, 0], 5); }); window.partcraft.editor.setTool('select'); window.partcraft.editor.sel.clear(); window.partcraft.editor.draw(); });
  ok((await curves()).length === 2, 'two circles, mode ' + await pc(() => window.partcraft.mode));
  await page.keyboard.press('Control+k'); await wait(200); await page.keyboard.type('Merge regions'); await wait(300);
  await page.keyboard.press('Enter'); await wait(600);
  ok(await types() === 'arc arc', `run from command search: ${await types()}; status "${await status()}"`);
  await pc(() => localStorage.setItem('partcraft.input', JSON.stringify({ style: 'feature', custom: [], tab: 0 })));
  await h.open();
  const dom = (sel) => pc((q) => document.querySelector(q).click(), sel);
  await dom('[data-cmd="new"]'); await wait(400);
  if (await page.$('dialog[open]')) await page.click('dialog[open] button[data-key="discard"]');
  await page.waitForFunction(() => window.partcraft.part.features.length === 0);
  await dom('[data-plane="top"]'); await wait(200); await dom('[data-cmd="sketch"]');
  await page.waitForFunction(() => window.partcraft.mode === 'sketch');
  await wait(500);
  const tabs = page.getByRole('tab', { name: /^Sketch$/ }).filter({ visible: true });
  if (await tabs.count()) await tabs.first().click();
  await wait(400);
  await shot('mw1497-ribbon');
  // the ribbon's "more" of a group is its name at the foot of the group
  await page.getByText('Check the sketch', { exact: true }).filter({ visible: true }).first().click(); await wait(500);
  for (const name of ['Merge regions', 'Fit to lines and arcs']) ok(await page.getByText(name, { exact: true }).filter({ visible: true }).count() > 0, 'ribbon, Check the sketch, more: ' + name);
  await shot('mw1497-ribbon-more'); await esc();
  await pc(() => localStorage.removeItem('partcraft.input'));

  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { startHarness, cliArgs } = await import('./browser-harness.mjs');
  const a = cliArgs();
  if (!process.argv.includes('--out')) a.out = path.join(REPO, 'tmp/mw1497/shots');
  const h = await startHarness({ ...a, exact: false });
  try { await run(h); } catch (err) { await h.failed(err); }
  await h.finish();
}
