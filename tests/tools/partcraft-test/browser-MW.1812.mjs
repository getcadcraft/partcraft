#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// time-limit: 280
/**
 * browser-MW.1812.mjs — on /lab/partcraft: in a 3D sketch, Turn and Circular pattern about a straight model edge or a reference
 * axis picked in the view.
 *   tools/gpu-remote/run.sh --session mw1812 --lab --timeout 280 -- tools/partcraft-test/browser-MW.1812.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const h = await startHarness({ ...cliArgs(), out: path.join(REPO, 'tmp/mw1812/shots'), exact: false });
const { page, ok, pc } = h;
const wait = (ms = 150) => page.waitForTimeout(ms);
const settle = async () => { await h.built(); await wait(300); };
const status = async () => (await page.textContent('[data-status]')).trim();
const s3 = () => pc(() => { const w = window.partcraft; const s = w.sketch3d.sketch || w.regen.results.get(w.part.features.find((f) => f.type === 'sketch3d').id).sketch3d; return JSON.parse(JSON.stringify(s)); });
const at = async (p) => { const [x, y] = await pc((q) => window.partcraft.sketch3d.screen(q), p); const box = await page.locator('[data-s3d-layer]').boundingBox(); return [box.x + x, box.y + y]; };
const hover = async (p) => { const [x, y] = await at(p); await page.mouse.move(x - 3, y - 3); await page.mouse.move(x, y, { steps: 3 }); await wait(120); };
const click3 = async (p, shift = false) => { await hover(p); const [x, y] = await at(p); if (shift) await page.keyboard.down('Shift'); await page.mouse.click(x, y); if (shift) await page.keyboard.up('Shift'); await wait(); };
const lit = (kind) => page.$$eval(`[data-s3d-layer] [data-s3d-axis="${kind}"]`, (n) => n.length);
const note = async () => (await page.textContent('[data-s3d-copy-note]')).trim();
const axisValue = () => page.$eval('[data-s3d-field="axis"]', (e) => e.options[e.selectedIndex].textContent);
const pts = async () => (await s3()).points.map((p) => [p.x, p.y, p.z]);
const same = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-9);
const has = (list, p) => list.some((q) => same(q, p));

const edit = async () => {
  const id = await pc(() => window.partcraft.part.features.find((f) => f.type === 'sketch3d').id);
  await page.dblclick(`.pc-tree [data-id="${id}"]`); await settle();
  await page.click('.pc-tools [data-cmd="view-iso"]').catch(() => {});
  await wait(700);
  for (let i = 0; i < 14; i++) {
    const box = await page.locator('[data-s3d-layer]').boundingBox(), ps = [];
    for (const p of [[-5, 0, 5], [70, 0, -35], [70, 30, 5], [-5, 30, -35]]) ps.push(await at(p));
    if (ps.every(([x, y]) => x > box.x + 340 && x < box.x + box.width - 20 && y > box.y + 20 && y < box.y + box.height - 20)) break;
    await page.mouse.move(box.x + box.width * 0.65, box.y + box.height * 0.5); await page.mouse.wheel(0, 120); await wait(200);
  }
};

try {
  await pc(async () => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch3d.js'), SK = await import('/assets/apps/partcraft/dev/sketch.js');
    const part = P.newPart('Axis pick'), box = SK.newSketch(); SK.addRect(box, [0, 0], [40, 30]);
    const b = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: box });
    P.addFeature(part, 'extrude', { sketch: b.id, depth: 20 });
    const ring = SK.newSketch(); SK.addCircle(ring, [20, 15], 8);
    const r = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: ring });
    P.addFeature(part, 'extrude', { sketch: r.id, depth: 30 });
    P.addFeature(part, 'axis', { mode: 'fixed', o: [65, 0, 0], d: [0, 1, 0] });
    const s = S.newSketch3d(), p = [[45, 0, 0], [50, 0, 0], [50, 0, 5], [50, 10, 5]].map((q) => S.addPoint(s, q));
    for (let i = 0; i < 3; i++) S.addLine(s, p[i], p[i + 1]);
    P.addFeature(part, 'sketch3d', { sketch3d: s });
    await window.partcraft.openText(P.toJSON(part), 'AxisPick.partcraft.json');
  });
  await settle();
  ok(await pc(() => [...window.partcraft.regen.results.values()].every((r) => r.status === 'ok')), 'the box, the round boss, the axis step and the 3D sketch build');
  await edit();
  // three quarters along: in the isometric view the third line's middle lies exactly over another line's end
  const pickAll = async (p) => { for (let i = 0; i < 3; i++) await click3(p[i].map((v, k) => v + (p[i + 1][k] - v) * (i === 2 ? 0.75 : 0.5)), i > 0); };
  await pickAll([[45, 0, 0], [50, 0, 0], [50, 0, 5], [50, 10, 5]]);

  console.log('== Turn about a picked edge');
  await page.click('[data-s3d="turn"]'); await wait();
  ok(await page.$('[data-s3d-field="through"]'), 'about Z (the usual choice): the Through box is there');
  await page.selectOption('[data-s3d-field="axis"]', 'pick'); await wait();
  ok(!(await page.$('[data-s3d-field="through"]')) && /Click a straight edge/.test(await note()), 'Pick in the view: no Through box; the note says what to click');
  const before = await pts(), n0 = (await s3()).lines.length;
  await hover([40, 10, 0]);
  ok(await lit('hover') === 1, 'the upright edge lights up under the pointer');
  await h.shot('a-hover-edge');
  await page.keyboard.press('Escape'); await wait();
  ok(await axisValue() === 'Z' && await page.$('[data-s3d-copy="turn"]') && await lit('hover') === 0, 'Esc lets go of the pick, the card stays');
  await page.selectOption('[data-s3d-field="axis"]', 'pick'); await wait();
  await click3([28, 30, -15]);
  ok(/curved, so it cannot be an axis/.test(await status()) && await axisValue() === 'Pick in the view', 'a round edge is refused: ' + await status());
  await click3([40, 10, 0]);
  ok(/, edge$/.test(await axisValue()) && !(await page.$('[data-s3d-field="through"]')) && await lit('picked') === 1, 'the click takes the edge; the card names it: ' + await axisValue());
  ok((await s3()).lines.length === n0 && JSON.stringify(await pts()) === JSON.stringify(before) && await page.$('[data-s3d-layer] [data-preview]'), 'nothing was drawn or moved by the clicks; the preview shows');
  await h.shot('a-preview');
  await page.click('[data-s3d="copy-ok"]'); await wait(300);
  let p = await pts();
  ok([[40, 0, -5], [40, 0, -10], [45, 0, -10], [45, 10, -10]].every((q) => has(p, q)), 'Turn 90 about the upright edge at x = 40, z = 0 is an exact quarter turn: ' + JSON.stringify(p));

  console.log('== Turn about a reference axis step');
  await page.click('[data-s3d="turn"]'); await wait();
  await page.selectOption('[data-s3d-field="axis"]', 'pick'); await wait();
  const axisMid = await pc(() => { const w = window.partcraft; const g = w.regen.refGeom.get(w.part.features.find((f) => f.type === 'axis').id); return [0, 1, 2].map((k) => g.o[k] + g.d[k] * 24); });
  await hover(axisMid);
  ok(await lit('hover') === 1, 'the axis step lights up');
  await click3(axisMid);
  ok((await axisValue()).startsWith('Axis'), 'the card names the step: ' + await axisValue());
  await page.fill('[data-s3d-field="angle"]', '180'); await wait();
  await page.click('[data-s3d="copy-ok"]'); await wait(300);
  p = await pts();
  ok([[90, 0, 5], [90, 0, 10], [85, 0, 10], [85, 10, 10]].every((q) => has(p, q)), 'half a turn about the axis at x = 65: ' + JSON.stringify(p));
  await page.click('[data-s3d="undo"]'); await wait(250);
  await page.click('[data-s3d="finish"]'); await settle();
  const turnedOnly = await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); return [JSON.parse(P.toJSON(window.partcraft.part)).version, P.VERSION]; });
  ok(turnedOnly[0] < turnedOnly[1], `only Turn used: written as version ${turnedOnly[0]}, not ${turnedOnly[1]}`);

  console.log('== Circular pattern about a model edge');
  await edit();
  await click3([42.5, 0, -10]);
  await page.click('[data-s3d="circular"]'); await wait();
  await page.selectOption('[data-s3d-field="axis"]', 'pick'); await wait();
  await click3([40, 10, 0]);
  ok(/, edge$/.test(await axisValue()), 'the pattern takes the edge: ' + await axisValue());
  await page.fill('[data-s3d-field="n"]', '4'); await wait(300);
  await page.click('[data-s3d="copy-ok"]'); await wait(300);
  let s = await s3();
  ok(s.patterns?.length === 1 && s.patterns[0].axis.kind === 'edge' && s.patterns[0].axis.ref.faces && s.lines.length === 6, `4 copies about the edge: ${s.lines.length} lines, the record keeps the edge`);
  await h.shot('c-pattern');
  await page.click('[data-s3d="finish"]'); await settle();
  const saved = await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); return P.toJSON(window.partcraft.part); });
  ok(JSON.parse(saved).version === turnedOnly[1], `with the pattern the file says version ${JSON.parse(saved).version}`);
  await pc((t) => window.partcraft.openText(t, 'AxisPick2.partcraft.json'), saved); await settle();
  let now = await s3();
  ok(JSON.stringify(now.patterns) === JSON.stringify(s.patterns) && now.lines.length === 6, 'saved and reopened: the pattern is kept');
  const midpoints = (sk) => sk.lines.map((l) => { const a = sk.points.find((q) => q.id === l.a), b = sk.points.find((q) => q.id === l.b); return [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2].map((v) => +v.toFixed(6)); });
  const wider = JSON.parse(saved);
  for (const e of wider.features[0].sketch.entities) if (e.type === 'point' && Math.abs(e.x - 40) < 1e-9) e.x = 44;
  await pc((t) => window.partcraft.openText(t, 'AxisPick3.partcraft.json'), JSON.stringify(wider)); await settle();
  now = await s3();
  const o = now.patterns?.[0].axis.o, m0 = midpoints(s), m1 = midpoints(now), rec = now.patterns?.[0];
  const lineOfCopy = (sk, k) => midpoints(sk)[sk.lines.findIndex((l) => l.id === rec.copies[k].ids.find((id) => id?.startsWith('L')))];
  const orig = midpoints(now)[now.lines.findIndex((l) => l.id === rec?.of.find((id) => id.startsWith('L')))];
  const half = rec && lineOfCopy(now, 1);
  ok(o && Math.abs(o[0] - 44) < 1e-9 && Math.abs(half[0] - (2 * 44 - orig[0])) < 1e-6 && Math.abs(half[2] + orig[2]) < 1e-6 && JSON.stringify(m0) !== JSON.stringify(m1),
    `the box is 4 wider: the axis is at x = ${o?.[0]}, the copy half way round at ${JSON.stringify(half)} opposite ${JSON.stringify(orig)}`);
  await h.shot('c-follow');

  console.log('== The step that made the edge is deleted');
  const lines0 = now.lines.length;
  const ext = await pc(() => window.partcraft.part.features.find((f) => f.type === 'extrude').id);
  await page.click(`.pc-tree [data-id="${ext}"]`); await wait(200);
  await page.keyboard.press('Delete'); await wait(400);
  if (await page.$('dialog[open]')) { console.log('     dialog: ' + (await page.textContent('dialog[open]')).replace(/\s+/g, ' ').slice(0, 300)); await page.click('dialog[open] button.is-primary, dialog[open] button[data-key="ok"], dialog[open] button[data-key="delete"]'); }
  await settle();
  const after = await pc(() => { const w = window.partcraft, f = w.part.features.find((x) => x.type === 'sketch3d'); if (!f) return null; const r = w.regen.results.get(f.id); return { has: w.part.features.map((x) => x.type), status: r.status, warning: r.warning, patterns: r.sketch3d?.patterns?.length || 0, lines: r.sketch3d?.lines.length }; });
  ok(after && !after.has.slice(0, 2).includes('extrude') && after.status === 'ok' && !after.patterns && after.lines === lines0, `the 3D sketch stays, the pattern ends, ${after?.lines} lines remain (steps: ${after?.has.join(' ')})`);
  ok(/axis edge or axis step is gone: 1/.test(after?.warning || ''), 'the message: ' + after?.warning);
  const shown = await pc(() => [...document.querySelectorAll('.pc-tree [title], .pc-tree [data-warning], [data-status], .toast, .alert')].map((e) => (e.getAttribute('title') || '') + ' ' + e.textContent).filter((t) => /axis edge or axis step is gone/.test(t)).length);
  ok(shown >= 1, 'the message is shown on screen: ' + shown);
  await h.shot('d-deleted');
  ok(!h.problems.length, 'no console errors' + (h.problems.length ? ': ' + h.problems.slice(0, 3).join(' | ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
