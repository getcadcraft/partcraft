#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-mw-1180-1223.mjs — 0.16 MW.1180 on the lab page (mesh kernel): the Views menu's Hold line widths on a sheet at 1:1 with two edges
 * 0.3 mm apart and a hidden line: widths on screen the same at 100, 800 and 25 %, a clear gap between the near edges, dash lengths kept on
 * the sheet, Thin lines and it switching each other off, what exports unchanged, kept in this browser and not in the drawing.
 *   node tools/partcraft-test/browser-mw-1180-1223.mjs [--state <file>] [--out <dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { startHarness, cliArgs } from './browser-harness.mjs';

const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
const { page, ok, pc, built } = h;
const TMP = path.join(out, 'mw1180');
fs.mkdirSync(TMP, { recursive: true });
const DEV = new URL('../../public_html/assets/apps/partcraft/dev/', import.meta.url).href;
const S = await import(DEV + 'sketch.js');
const P = await import(DEV + 'part.js');
const PX = 96 / 25.4;

// a side profile run 60 mm along X: a 0.3 mm step on top, and a groove in the bottom (a hidden line from the front)
function stepPart() {
  const p = P.newPart('Step');
  const sk = S.newSketch();
  const pts = [[0, 0], [5, 0], [5, 6], [7, 6], [7, 0], [12, 0], [12, 30], [4, 30], [4, 29.7], [0, 29.7]];
  for (let i = 0; i < pts.length; i++) S.addLine(sk, pts[i], pts[(i + 1) % pts.length]);
  const a = P.addFeature(p, 'sketch', { plane: { kind: 'base', name: 'right' }, sketch: sk });
  P.addFeature(p, 'extrude', { sketch: a.id, op: 'add', depth: 60 });
  p.drawing = { scale: 1 };
  return p;
}
const k = () => pc(() => Number(/matrix\(([-\d.e]+)/.exec(document.querySelector('.pc-sheet-svg > g').getAttribute('transform'))[1]));
// every ink path: its paper width, its computed width on screen (computed user units × the zoom), its dashes
const inks = async () => {
  const kk = await k();
  return pc((z) => [...document.querySelectorAll('.pc-sheet-svg .pc-sheet-ink')].map((e) => {
    const cs = getComputedStyle(e);
    return { paper: Number(e.dataset.paperWidth ?? e.getAttribute('stroke-width')), px: parseFloat(cs.strokeWidth) * z, dash: e.getAttribute('stroke-dasharray'), effect: cs.vectorEffect, cap: cs.strokeLinecap };
  }), kk);
};
const menu = async (cmd) => {
  if (!(await pc(() => document.querySelector('[data-views-menu]').open))) await page.click('[data-views-menu] summary');
  await page.click(`[data-views-menu] [data-cmd="${cmd}"]`);
  await pc(() => { document.querySelector('[data-views-menu]').open = false; });
};
const pressed = () => pc(() => ['dr-thinlines', 'dr-holdwidths'].map((c) => document.querySelector(`[data-cmd="${c}"]`).getAttribute('aria-pressed')).join());
// zoom the sheet to a target (px per mm) about the point (cx, cy) with the sheet's own wheel (×1.15) and +/- keys (×1.25)
async function zoomTo(target, cx, cy) {
  const kk = await k();
  let best = null;
  for (let a = -30; a <= 30; a++) for (let b = -18; b <= 18; b++) {   // fewest steps among the near hits: long runs would meet the limits
    const err = Math.abs(Math.log((kk * 1.15 ** a * 1.25 ** b) / target)), cost = err + 0.0002 * (Math.abs(a) + Math.abs(b));
    if (!best || cost < best.cost) best = { a, b, cost };
  }
  await pc(([a, b, x, y]) => {
    const s = document.querySelector('.pc-sheet-svg');
    const wheel = (n) => { for (let i = 0; i < Math.abs(n); i++) s.dispatchEvent(new WheelEvent('wheel', { deltaY: n > 0 ? -100 : 100, ctrlKey: true, clientX: x, clientY: y, bubbles: true, cancelable: true })); };
    const key = (n) => { for (let i = 0; i < Math.abs(n); i++) s.dispatchEvent(new KeyboardEvent('keydown', { key: n > 0 ? '+' : '-', bubbles: true, cancelable: true })); };
    // the order that stays inside the zoom's limits: outward steps last when zooming in, and first when zooming out
    if (a >= 0) { wheel(a); key(b); } else { key(b); wheel(a); }
  }, [best.a, best.b, cx, cy]);
  await page.waitForTimeout(200);
  return k();
}
// the dark runs down a one-column strip of the screen: the lines that cross it, as [start, length] in CSS pixels
async function darkRuns(x, y0, y1) {
  const png = (await page.screenshot({ clip: { x, y: y0, width: 1, height: y1 - y0 }, scale: 'css' })).toString('base64');
  return pc(async (b64) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, 1, img.height).data, runs = [];
    for (let i = 0; i < img.height; i++) {
      if (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2] > 450) continue;
      const last = runs[runs.length - 1];
      if (last && last[0] + last[1] === i) last[1]++; else runs.push([i, 1]);
    }
    return runs;
  }, png);
}
// the two near edges on screen: horizontal ink segments 0.3 mm apart, as sheet coordinates
const nearEdges = () => pc(() => {
  const rows = [];
  for (const e of document.querySelectorAll('.pc-sheet-svg .pc-sheet-ink')) {
    if (e.getAttribute('stroke-dasharray')) continue;
    let prev = null;
    for (const m of e.getAttribute('d').matchAll(/([ML])([-\d.]+) ([-\d.]+)/g)) {
      const p = [Number(m[2]), Number(m[3])];
      if (m[1] === 'L' && prev && Math.abs(p[1] - prev[1]) < 1e-6 && Math.abs(p[0] - prev[0]) > 30) rows.push({ y: p[1], x: (p[0] + prev[0]) / 2 });
      prev = p;
    }
  }
  for (const a of rows) for (const b of rows) if (Math.abs(b.y - a.y - 0.3) < 0.01 && Math.abs(a.x - b.x) < 1) return { x: a.x, y: a.y, y2: b.y };
  return null;
});
const onScreen = (x, y) => pc(([sx, sy]) => {
  const g = document.querySelector('.pc-sheet-svg > g');
  const q = new DOMPoint(sx, sy).matrixTransform(g.getScreenCTM());
  return [q.x, q.y];
}, [x, y]);
const exported = async (cmd) => {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), h.tool(cmd)]);
  return fs.readFileSync(await dl.path()).toString('latin1');
};
// exports write the time (the stamp, the headers) and DWG a new random id each time: both are held still so two can be compared byte for byte
const stopClock = () => pc(() => {
  const R = Date, at = R.UTC(2026, 0, 2, 3, 4, 5);
  window.__Date = R;
  window.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(at); } static now() { return at; } };
  crypto.getRandomValues = (a) => a.fill(7);
});

try {
  console.log('\n== Hold line widths (MW.1180)');
  await pc(([t, n]) => window.partcraft.openText(t, n), [P.toJSON(stepPart()), 'Step.partcraft.json']); await built();
  await h.tool('drawing');
  await page.waitForFunction(() => window.partcraft.mode === 'drawing' && window.partcraft.drawing?.sheet, null, { timeout: 40000 });
  await page.waitForTimeout(800);
  const widths = await pc(() => [...new Set(window.partcraft.drawing.sheet.strokes.filter((s) => s.segs.length).map((s) => s.width + (s.dash ? ' dashed' : '')))]);
  console.log('    sheet widths: ' + widths.join(', ') + '; scale ' + (await pc(() => window.partcraft.drawing.sheet.scale)));
  ok(widths.includes('0.5') && widths.includes('0.25 dashed'), 'the sheet has a 0.5 mm outline and 0.25 mm hidden lines');
  const edge = await nearEdges();
  ok(!!edge, 'two long edges 0.3 mm apart on paper: ' + JSON.stringify(edge));
  const title = await pc(() => { const b = document.querySelector('[data-cmd="dr-holdwidths"]'); return { text: b.textContent.trim(), tip: b.getAttribute('title') || b.getAttribute('data-bs-title') || b.getAttribute('data-bs-original-title') || b.getAttribute('data-cc-tip'), next: b.previousElementSibling?.dataset.cmd }; });
  ok(title.text === 'Hold line widths' && /paper/.test(title.tip || '') && title.next === 'dr-thinlines', 'the menu item sits beside Thin lines with a tooltip: ' + JSON.stringify(title));
  ok((await pressed()) === 'false,false', 'both off by default: ' + (await pressed()));

  const box = await page.locator('.pc-sheet-svg').boundingBox();
  const centre = async () => {   // put the near edges in the middle of the stage by a right drag
    for (let i = 0; i < 2; i++) {
      const [x, y] = await onScreen(edge.x, edge.y + 0.15);
      const tx = box.x + box.width / 2, ty = box.y + box.height / 2;
      const dx = tx - x, dy = ty - y;
      if (Math.hypot(dx, dy) < 2) return;
      await page.mouse.move(tx, ty); await page.mouse.down({ button: 'right' }); await page.mouse.move(tx + dx, ty + dy, { steps: 2 }); await page.mouse.up({ button: 'right' });
    }
  };
  await centre();
  const zoomMid = async (t) => { const [x, y] = await onScreen(edge.x, edge.y + 0.15); return zoomTo(t, x, y); };

  // 100 %: nothing changes
  const k100 = await zoomMid(PX);
  await centre();
  const before100 = await inks();
  await page.screenshot({ path: path.join(TMP, '01-100-off.png') });
  await menu('dr-holdwidths');
  await page.waitForFunction(() => document.querySelector('.pc-sheet-svg').hasAttribute('data-held'));
  const after100 = await inks();
  await page.screenshot({ path: path.join(TMP, '02-100-on.png') });
  console.log('    k at 100 %: ' + k100.toFixed(3) + ' (' + PX.toFixed(3) + ')');
  ok(Math.abs(k100 / PX - 1) < 0.01 && after100.every((s, i) => Math.abs(s.px - before100[i].px) < 0.03), 'at 100 % every width is what it was: ' + after100.map((s) => s.px.toFixed(2)).join());
  ok((await pressed()) === 'false,true', 'aria-pressed shows it on: ' + (await pressed()));
  const held = (list) => list.every((s) => Math.abs(s.px - s.paper * PX) < 0.03 && s.effect !== 'non-scaling-stroke');
  const outline = (list) => list.find((s) => s.paper === 0.5 && !s.dash).px, hidden = (list) => list.find((s) => s.paper === 0.25 && s.dash).px;

  // 800 %
  const k800 = await zoomMid(8 * PX);
  await centre();
  let l = await inks();
  console.log('    k at 800 %: ' + k800.toFixed(2) + ', outline ' + outline(l).toFixed(2) + ' px, hidden ' + hidden(l).toFixed(2) + ' px');
  ok(held(l) && Math.abs(outline(l) - 1.89) < 0.05 && Math.abs(hidden(l) / outline(l) - 0.5) < 0.03, 'at 800 % the outline is 1.89 px and the hidden line half of it');
  const dash = l.find((s) => s.dash)?.dash, d0 = before100.find((s) => s.dash)?.dash;
  ok(dash === d0, 'dashes keep their lengths on the sheet (' + dash + ' mm, ' + (Number(dash.split(' ')[0]) * k800).toFixed(0) + ' px on screen)');
  const [ex, ey] = await onScreen(edge.x, edge.y + 0.15);
  let runs = await darkRuns(Math.round(ex), Math.round(ey - 20), Math.round(ey + 20));
  const gap = runs.length >= 2 ? runs[1][0] - runs[0][0] - runs[0][1] : 0;
  ok(runs.length === 2 && gap >= 4, 'pixels: two separate lines with a clear gap at 800 %: ' + JSON.stringify(runs) + ' gap ' + gap + ' px');
  await page.screenshot({ path: path.join(TMP, '03-800-on.png') });
  await menu('dr-holdwidths');
  l = await inks();
  runs = await darkRuns(Math.round(ex), Math.round(ey - 20), Math.round(ey + 20));
  ok(Math.abs(outline(l) - 0.5 * k800) < 0.1 && runs.length === 1, 'off: the lines grow with the zoom (' + outline(l).toFixed(1) + ' px) and the two edges run together: ' + JSON.stringify(runs));
  await page.screenshot({ path: path.join(TMP, '04-800-off.png') });
  await menu('dr-holdwidths');

  // 25 %
  const k25 = await zoomMid(PX / 4);
  l = await inks();
  console.log('    k at 25 %: ' + k25.toFixed(3) + ', outline ' + outline(l).toFixed(2) + ' px, hidden ' + hidden(l).toFixed(2) + ' px');
  ok(held(l) && Math.abs(outline(l) - 1.89) < 0.05 && Math.abs(hidden(l) - 0.945) < 0.05, 'at 25 % the widths on screen are the same again');
  ok(l.filter((s) => s.dash).every((s) => s.cap === 'butt'), 'dashed ends are flat far out, so the gaps stay open');
  await page.screenshot({ path: path.join(TMP, '05-25-on.png') });

  // the border and title block are sheet lines too
  ok(l.some((s) => s.paper === 0.7) && l.some((s) => s.paper === 0.18), 'border (0.7) and thin lines (0.18) are held as well: ' + [...new Set(l.map((s) => s.paper + '→' + s.px.toFixed(2)))].join(' '));
  // a redraw (a dimension pass) keeps the rule
  await h.tool('dr-modeldims').catch(() => {});
  await page.waitForTimeout(800);
  l = await inks();
  ok(held(l), 'lines drawn after a redraw are held too (' + l.length + ' paths)');

  // the exports are what they were
  await h.tool('dr-modeldims').catch(() => {});
  await page.keyboard.press('Control+z'); await page.keyboard.press('Control+z'); await page.waitForTimeout(800);
  await stopClock();
  const on = {};
  for (const c of ['dr-pdf', 'dr-dxf', 'dr-dwg']) on[c] = await exported(c);
  const again = await exported('dr-dwg');   // the same state twice: what differs here is the writer's own, not the button's
  console.log('    two DWG exports with the button on are ' + (again === on['dr-dwg'] ? 'identical' : 'not identical'));
  await menu('dr-holdwidths');
  ok(await pc(() => !document.querySelector('.pc-sheet-svg').hasAttribute('data-held')), 'switched off for the second set of exports');
  const off2 = {};
  for (const c of ['dr-pdf', 'dr-dxf', 'dr-dwg']) off2[c] = await exported(c);
  for (const c of Object.keys(on)) {
    let i = 0; while (i < on[c].length && on[c][i] === off2[c][i]) i++;
    ok(on[c].length > 500 && on[c] === off2[c], c + ' is byte-identical with the button on and off (' + on[c].length + ' / ' + off2[c].length + ' bytes' + (on[c] === off2[c] ? '' : ', first differs at ' + i + ': ' + JSON.stringify(on[c].slice(i - 80, i + 40)) + ' vs ' + JSON.stringify(off2[c].slice(i - 80, i + 40))) + ')');
  }
  await menu('dr-holdwidths');

  // Thin lines and Hold line widths switch each other off
  await menu('dr-thinlines');
  ok((await pressed()) === 'true,false' && (await pc(() => !document.querySelector('.pc-sheet-svg').hasAttribute('data-held'))), 'Thin lines on switches Hold off: ' + (await pressed()));
  l = await inks();
  ok(l.every((s) => s.effect === 'non-scaling-stroke'), 'and the lines are hair lines');
  await menu('dr-holdwidths');
  ok((await pressed()) === 'false,true' && held(await inks()), 'Hold on switches Thin lines off: ' + (await pressed()));

  // kept for the person, not in the drawing
  ok(await pc(() => !/holdWidths|paperWidth/.test(JSON.stringify(window.partcraft.part))), 'nothing about it is in the drawing data');
  ok(await pc(() => JSON.parse(localStorage.getItem('partcraft.settings')).holdWidths === true), 'kept in this browser\'s settings');
  await h.open();
  await pc(([t, n]) => window.partcraft.openText(t, n), [P.toJSON(stepPart()), 'Step.partcraft.json']); await built();
  await h.tool('drawing');
  await page.waitForFunction(() => window.partcraft.mode === 'drawing' && window.partcraft.drawing?.sheet, null, { timeout: 40000 });
  await page.waitForTimeout(800);
  ok((await pressed()) === 'false,true' && held(await inks()), 'still on after a reload');
  await menu('dr-holdwidths');
  l = await inks();
  const kk = await k();
  ok(l.every((s) => Math.abs(s.px - s.paper * kk) < 0.03), 'off again: the sheet\'s own widths');
  ok(!h.problems.length, 'no console errors ' + h.problems.join(' | '));
} catch (err) { await h.failed(err); }
await h.finish();
