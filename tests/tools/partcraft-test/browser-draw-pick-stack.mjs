#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
/**
 * browser-draw-pick-stack.mjs: MW.1579 on the lab page https://getcadcraft.com/lab/partcraft (headless Chromium, the mesh
 * kernel). A block 60 × 40 × 20 with a blind pocket 30 × 20 × 10 from the top, its front view: edges lie over each other; the
 * mark "1 of 2", Tab, the list (Shift+L, held click), a dimension to the hidden pocket floor, the part edited, hidden lines
 * off, the Ordinate tool's own Tab, a datum symbol.   node tools/partcraft-test/browser-draw-pick-stack.mjs [--out <dir>]
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const a = cliArgs();
if (!process.argv.includes('--out')) a.out = path.join(REPO, 'tmp/mw1579/shots');
const EXACT = process.argv.includes('--exact');   // the exact (OpenCascade) kernel instead of the mesh one
const h = await startHarness({ ...a, exact: EXACT });
const { page, ok, pc, built, shot, tool } = h;
const wait = (ms = 180) => page.waitForTimeout(ms);
const settled = async () => { await wait(150); await built(); await page.waitForFunction(() => window.partcraft.drawing?.sheet && window.partcraft.drawing.data && !window.partcraft.drawing.pending, null, { timeout: 30000 }); await wait(100); };
const toScreen = (x, y) => pc(([x, y]) => { const g = document.querySelector('[data-sheet] svg g').getScreenCTM(); const p = new DOMPoint(x, y).matrixTransform(g); return [p.x, p.y]; }, [x, y]);
const sheetOf = (id, u, v) => pc(([id, u, v]) => window.partcraft.drawing.sheet.maps[id].toSheet(u, v), [id, u, v]);
const screenOf = async (u, v) => toScreen(...(await sheetOf('front', u, v)));
const over = async (u, v) => { const p = await screenOf(u, v); await page.mouse.move(p[0] + 6, p[1] + 30); await page.mouse.move(p[0], p[1], { steps: 4 }); await wait(); return p; };
const clickAt = async (u, v) => { const p = await over(u, v); await page.mouse.click(p[0], p[1]); await wait(); };
const off = async (u, v, dx, dy) => { const s = await sheetOf('front', u, v); const p = await toScreen(s[0] + dx, s[1] + dy); await page.mouse.move(p[0], p[1], { steps: 3 }); await page.mouse.click(p[0], p[1]); await settled(); };
const menu = async (cmd) => { await page.click('[data-dims-menu] > summary'); await page.click(`[data-dims-menu] [data-cmd="dr-${cmd}"]`); await wait(250); };
const mark = () => page.evaluate(() => document.querySelector('[data-pick-mark]')?.textContent || null);
const edge = () => page.evaluate(() => document.querySelector('[data-pick-edge]')?.getAttribute('data-pick-edge') || null);
const status = () => h.statusText();
const dims = () => pc(() => window.partcraft.drawing.sheet.dims.map((q) => ({ id: q.id, text: q.text, lost: !!q.lost })));
const refsOfLast = () => pc(() => window.partcraft.part.drawing.dims.at(-1).refs);
const rows = () => page.$$eval('[data-clarify-row]', (els) => els.map((e) => e.textContent.trim()));
const enter = async () => { await tool('drawing'); await page.waitForFunction(() => window.partcraft.mode === 'drawing' && window.partcraft.drawing?.sheet, null, { timeout: 30000 }); await settled(); };

try {
  await h.open();
  const json = await pc(() => {
    const { P, S } = window.partcraft; const part = P.newPart('Pocket');
    const a = S.newSketch(); S.addRect(a, [0, 0], [60, 40]);
    const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: a }); const e1 = P.addFeature(part, 'extrude', { sketch: s1.id, depth: 20 });
    const b = S.newSketch(); S.addRect(b, [15, 10], [45, 30]);
    const s2 = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: e1.id, face: 'end' }, sketch: b });
    P.addFeature(part, 'extrude', { sketch: s2.id, depth: 10, op: 'cut', end: 'blind' });
    return P.toJSON(part);
  });
  await pc((t) => window.partcraft.openText(t, 'Pocket.partcraft.json'), json); await built();
  await enter();
  await page.selectOption('[data-props] [data-draw="sheet-size"]', 'a3'); await settled();
  await page.selectOption('[data-props] [data-draw="sheet-scale"]', '2'); await settled();

  console.log('\n== the mark and Tab on the top line');
  await menu('dim');
  await over(5, 20);
  ok((await mark()) === '1 of 2', 'over the top line beside the pocket the mark says 1 of 2: ' + await mark());
  ok((await edge()) === 'seen' && /^visible edge, front, .*\|/.test(await status()), 'the front edge is drawn thick; the status names it: ' + await status());
  await page.keyboard.press('Tab');
  ok((await mark()) === '2 of 2' && (await edge()) === 'hidden' && /^hidden edge, behind, /.test(await status()), 'Tab: the hidden edge behind, drawn dashed: ' + await status());
  await shot('1-tab');
  await page.keyboard.press('Shift+Tab');
  ok((await mark()) === '1 of 2', 'Shift+Tab steps back');
  await page.keyboard.press('Tab');
  await over(5, 27);
  ok((await mark()) === null && (await edge()) === null, 'away from the line the mark is gone');
  await over(5, 20);
  ok((await mark()) === '1 of 2', 'and coming back it starts again at the first');
  await clickAt(5, 20); await clickAt(5, 0); await off(5, 10, -16, 0);
  ok((await dims()).at(-1)?.text === '20', 'click the top line, then the bottom line: a height dimension ' + (await dims()).at(-1)?.text);

  console.log('\n== the hidden pocket floor');
  await menu('dim');
  await over(22, 10);
  ok((await mark()) === '1 of 2' && (await edge()) === 'hidden' && /^hidden edge/.test(await status()), 'the floor line: two edges, hidden: ' + await status());
  await clickAt(22, 10); await clickAt(22, 0); await off(30, 5, 80, 0);
  const floorId = (await dims()).at(-1).id;
  ok((await dims()).at(-1).text === '10', 'hidden floor line to the bottom: ' + (await dims()).at(-1).text);

  console.log('\n== the list');
  await menu('dim');
  await over(5, 20);
  await page.keyboard.press('Shift+L');
  const r = await rows();
  ok(r.length === 2 && /^front · .*visible edge · 60 mm$/.test(r[0]) && /^behind · .*hidden edge · 60 mm$/.test(r[1]), 'Shift+L lists front and back edge: ' + JSON.stringify(r));
  ok(/drawn thick/.test(await page.textContent('.cl-foot')), 'the foot of the list speaks of the drawing');
  await page.keyboard.press('ArrowDown');
  ok((await edge()) === 'hidden', 'pointing at a row draws that edge (dashed when hidden)');
  await shot('2-list');
  await page.keyboard.press('Enter'); await wait(300);
  ok((await rows()).length === 0, 'choosing closes the list');
  await clickAt(5, 0); await off(5, 10, -26, 0);
  const back = await refsOfLast();
  const front = await pc(() => window.partcraft.part.drawing.dims[0].refs);
  ok(back[0].faces.join() !== front[0].faces.join(), 'the stored anchor holds the back face: ' + back[0].faces.join(' ') + ' (front was ' + front[0].faces.join(' ') + ')');
  const faceZ = await pc((names) => window.partcraft.regen.faces.filter((f) => names.includes(f.name) && f.type === 'plane').map((f) => Math.round(f.at[2])), back[0].faces);
  ok(faceZ.includes(-40), 'one of its faces is the back face of the block (z = -40): ' + faceZ.join());

  console.log('\n== the held click');
  await menu('dim');
  const n0 = (await dims()).length;
  const p = await over(5, 20);
  await page.mouse.down(); await wait(800);
  ok((await rows()).length === 2, 'a held click opens the list');
  await page.mouse.up(); await wait(250);
  ok((await rows()).length === 2 && (await dims()).length === n0, 'letting go places nothing and keeps the list');
  await page.keyboard.press('Escape'); await wait(150);
  ok((await rows()).length === 0, 'Esc closes it');
  await page.keyboard.press('Escape'); await wait(200);

  console.log('\n== the part is edited');
  await pc(() => window.partcraft.leaveDrawing());
  await pc(() => window.partcraft.commit('Deeper', () => { const x = window.partcraft.part.features.filter((f) => f.type === 'extrude'); x[0].depth = 30; x[1].depth = 12; }));
  await built(); await enter();
  let d = await dims();
  ok(d.every((q) => !q.lost) && d[0].text === '30' && d[1].text === '18' && d[2].text === '30', 'block 30, pocket 12: the dimensions follow their own edges: ' + d.map((q) => q.text).join(' | '));

  console.log('\n== hidden lines off');
  await pc(() => window.partcraft.leaveDrawing());
  await pc(() => window.partcraft.commit('No hidden', () => { window.partcraft.part.drawing.hiddenEdges = 'off'; }));
  await built(); await enter();
  d = await dims();
  ok(d.find((q) => q.id === floorId)?.text === '18' && !d.find((q) => q.id === floorId).lost, 'the dimension to the pocket floor stays and reads the same');
  await menu('dim');
  await over(5, 30);
  await page.keyboard.press('Tab');
  ok((await mark()) === '2 of 2' && (await edge()) === 'hidden', 'Tab still reaches the hidden edge');
  await shot('3-no-hidden-lines');
  await page.keyboard.press('Escape'); await wait(200);

  console.log('\n== the Ordinate tool keeps its Tab');
  await menu('dimordinate');
  await clickAt(0, 0);
  const s0 = await sheetOf('front', 30, 0), away = await toScreen(s0[0], s0[1] - 30);
  await page.mouse.move(away[0], away[1], { steps: 3 }); await wait();
  const before = await status();
  await page.keyboard.press('Tab'); await wait();
  ok((await mark()) === null && (await status()) !== before && /measur/i.test(await status()), 'away from a stack Tab takes the other axis: ' + await status());
  await page.keyboard.press('Escape'); await wait(200);

  console.log('\n== a symbol takes the chosen edge too');
  await tool('dr-datum').catch(async () => { await page.click('[data-cmd="dr-datum"]'); });
  await wait(250);
  await over(5, 30);
  ok((await mark()) === '1 of 2', 'Datum: the mark over the top line');
  await page.keyboard.press('Tab');
  await page.mouse.down(); await page.mouse.up(); await wait(300);
  const note = await pc(() => window.partcraft.part.drawing.notes.at(-1));
  ok(note?.kind === 'datum' && note.ref && note.ref.faces.join() !== front[0].faces.join(), 'the datum holds the back edge: ' + note?.ref?.faces?.join(' '));
  await shot('4-datum');

  console.log('\n== a leader note takes the chosen edge');
  await page.evaluate(() => document.querySelector('[data-cmd="dr-leader"]').click());
  await wait(250);
  await over(5, 30);
  ok((await mark()) === '1 of 2', 'Leader: the mark over the top line');
  await page.keyboard.press('Tab');
  await page.mouse.down(); await page.mouse.up(); await wait(200);
  await off(5, 30, 20, 16);
  const lead = await pc(() => window.partcraft.part.drawing.items.filter((q) => q.kind === 'leader').at(-1));
  ok(lead?.ref && lead.ref.faces.join() === note.ref.faces.join(), 'the leader holds the back edge: ' + lead?.ref?.faces?.join(' '));

  const problems = h.problems.filter((q) => !/status of 429/.test(q));
  ok(problems.length === 0, 'no console errors' + (problems.length ? ': ' + problems.join(' | ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
