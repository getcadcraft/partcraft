#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-print-warp.mjs — MW.1641 on the page: the Warp estimate of Check for 3D printing on a flat plate 150 × 40 × 4 mm: Work it out,
 * Show (the part drawn, the step slider, the bed from below), ABS bends more, laid on its edge and Compare, the assistant tool.
 *   node tools/partcraft-test/browser-print-warp.mjs [--part main|tool|edge] [--state <file>] [--out <dir>]
 * One run works the plate out two or three times; the parts keep each run short on a loaded machine.
 */
import { startHarness, cliArgs } from './browser-harness.mjs';

const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
const { page, ok, pc, built } = h;
const LONG = 900000;
const part = process.argv.includes('--part') ? process.argv[process.argv.indexOf('--part') + 1] : 'main';
const openCheck = async () => {
  await page.click('[data-export-menu] > summary');
  await page.click('[data-export-menu] [data-cmd="export-print"]');
  await page.waitForSelector('dialog.pc-dialog [data-print-warp] [data-warp-work]', { timeout: 120000 });
};
const lineInfo = () => page.evaluate(() => { const p = document.querySelector('[data-print-warp] [data-warp-bend]'); return p ? { bend: Number(p.dataset.warpBend), loose: p.dataset.warpLoose, text: document.querySelector('[data-print-warp]').textContent } : null; });
const work = async () => {
  const t0 = Date.now();
  await page.click('[data-print-warp] [data-warp-work]');
  await page.waitForSelector('[data-print-warp] [data-warp-show], [data-print-warp] [data-warp-error]', { timeout: LONG });
  await page.waitForSelector('[data-print-warp] [data-warp-busy]', { state: 'hidden', timeout: LONG });
  console.log('  (worked out in ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s)');
  return lineInfo();
};
/** How many pixels of a canvas are painted, and how far the drawn part reaches. */
const painted = (sel) => page.evaluate((sel) => { const c = document.querySelector(sel), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0, hue = new Set(); for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { n++; hue.add((d[i] >> 6) + '-' + (d[i + 1] >> 6) + '-' + (d[i + 2] >> 6)); } return { n, colors: hue.size }; }, sel);
const closeTop = async () => { await page.locator('dialog.pc-warp-dialog button[data-key="cancel"]').click(); await page.waitForSelector('dialog.pc-warp-dialog', { state: 'detached' }); };

try {
  console.log('\n== Warp estimate (MW.1641)');
  const plate = await pc(async () => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
    const p = P.newPart('Plate');
    const a = S.newSketch(); S.addRect(a, [0, 0], [150, 40]);
    const f = P.addFeature(p, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: a });
    P.addFeature(p, 'extrude', { sketch: f.id, op: 'add', end: 'blind', depth: 4 });
    return JSON.stringify(p);
  });
  await pc((t) => window.partcraft.openText(t, 'Plate.partcraft.json'), plate); await built();
  await openCheck();
  const size = await page.textContent('dialog.pc-dialog');
  ok(/150/.test(size) && /Warp estimate/.test(size), '1: Check for 3D printing has the Warp estimate line');
  if (part === 'main') {
  const pla = await work();
  console.log('  line: ' + await page.textContent('[data-print-warp]'));
  ok(pla && pla.bend > 0.3 && pla.bend < 5 && /largest bend off the bed/.test(pla.text) && /[Cc]orners (likely|not likely)/.test(pla.text), '2: Work it out: ' + (pla && pla.text));
  await h.shot('warp-01-line');
  await page.click('[data-print-warp] [data-warp-show]');
  await page.waitForSelector('dialog.pc-warp-dialog canvas[data-warp="part"]');
  const drawn = await painted('dialog.pc-warp-dialog canvas[data-warp="part"]'), bed = await painted('dialog.pc-warp-dialog canvas[data-warp="bed"]');
  ok(drawn.n > 3000 && drawn.colors >= 3, '3: the part drawn and colored: ' + JSON.stringify(drawn));
  ok(bed.n > 3000 && bed.colors >= 2, '3: the bed from below: ' + JSON.stringify(bed));
  const note = await page.textContent('dialog.pc-warp-dialog [data-warp="note"]');
  ok(/estimate/.test(note) && /leaves out/.test(note), '3: says it is an estimate and what it leaves out');
  await h.shot('warp-02-window');
  const steps = [];
  const max = Number(await page.getAttribute('dialog.pc-warp-dialog [data-warp="slider"]', 'max'));
  for (let k = 1; k <= max; k++) {
    await page.fill('dialog.pc-warp-dialog [data-warp="slider"]', String(k));
    steps.push(Number(await page.getAttribute('dialog.pc-warp-dialog [data-warp="stepsaid"]', 'data-bend')));
    if (k === 1) await h.shot('warp-03-step1');
  }
  ok(max >= 2 && steps[0] < 0.1 * steps[max - 1] && steps.every((v, i) => !i || v >= steps[i - 1]), '4: the slider shows the bend growing band by band: ' + steps.map((v) => v.toFixed(2)).join(' '));
  for (const [sel, v] of [['view', 'on'], ['color', 'stress']]) await page.selectOption(`dialog.pc-warp-dialog [data-warp="${sel}"]`, v);
  ok(/MPa/.test(await page.textContent('dialog.pc-warp-dialog [data-warp="legend"]')), '4: on the bed, colored by stress');
  await h.shot('warp-04-onbed');
  await page.selectOption('dialog.pc-warp-dialog [data-warp="view"]', 'off');
  await page.selectOption('dialog.pc-warp-dialog [data-warp="color"]', 'bend');
  // ABS
  await page.click('dialog.pc-warp-dialog details[data-warp="settings"] > summary');
  await page.selectOption('dialog.pc-warp-dialog [data-warp="material"]', 'ABS');
  await page.click('dialog.pc-warp-dialog [data-warp="again"]');
  await page.waitForSelector('dialog.pc-warp-dialog [data-warp="comparebtn"]', { timeout: LONG });
  await page.click('dialog.pc-warp-dialog [data-warp="comparebtn"]');
  let cols = await page.$$eval('dialog.pc-warp-dialog [data-warp-col]', (l) => l.map((c) => Number(c.dataset.bend)));
  ok(cols.length === 2 && cols[1] > 1.5 * cols[0], '5: ABS bends more, Compare holds both: ' + cols.map((v) => v.toFixed(2)).join(' → '));
  await h.shot('warp-05-compare-abs');
  await closeTop();
  const abs = await lineInfo();
  ok(abs && abs.loose === '1' && abs.bend === cols[1], '5: the line carries the ABS result: ' + (abs && abs.text));
  await page.locator('dialog.pc-dialog button[data-key="cancel"]').click();
  } else if (part === 'tool') {
  const flat = await work();
  ok(flat && flat.bend > 0, '6: Work it out: ' + (flat && flat.bend));
  await page.locator('dialog.pc-dialog button[data-key="cancel"]').click();
  // the assistant: same figures, and print_check carries them
  const tool = await pc(async () => { const c = window.partcraft.control; c.configure({ enabled: true, groups: ['read'] }); const a = await c.call('print_warp_estimate', { material: 'PLA' }), b = await c.call('print_check', {}); c.configure({ enabled: false }); return { a: a.structuredContent, ae: a.isError ? a.content : null, b: b.structuredContent }; });
  ok(tool.a && Math.abs(tool.a.bendMm - flat.bend) < 2e-3 * flat.bend && tool.a.estimate === true, '6: print_warp_estimate returns the same largest bend: ' + (tool.ae ? JSON.stringify(tool.ae) : tool.a.bendMm + ' / ' + flat.bend));
  ok(tool.b?.warp?.bendMm === tool.a?.bendMm, '6: print_check carries it: ' + tool.b?.warp?.bendMm);
  } else {
  const flat = await work();
  ok(flat && flat.bend > 0, '7: flat first: ' + (flat && flat.bend));
  // coarser cubes for both ways, so the wall (many more bands) stays quick
  await page.click('[data-print-warp] [data-warp-show]');
  await page.click('dialog.pc-warp-dialog details[data-warp="settings"] > summary');
  await page.fill('dialog.pc-warp-dialog [data-warp="cell"]', '2');
  await page.dispatchEvent('dialog.pc-warp-dialog [data-warp="cell"]', 'change');
  await page.click('dialog.pc-warp-dialog [data-warp="again"]');
  await page.waitForSelector('dialog.pc-warp-dialog [data-warp="comparebtn"]', { timeout: LONG });
  await closeTop();
  const coarse = await lineInfo();
  await page.locator('dialog.pc-dialog button[data-key="cancel"]').click();
  // on its edge: lay it down another way (the part keeps it), work it out again, Compare
  await pc(() => { const p = window.partcraft.part; (p.print ||= {}).down = [0, 0, 1]; });
  await openCheck();
  const before = await lineInfo();
  ok(before && /as it was, or lay, before/.test(before.text), '7: the old result is marked as from before');
  const edge = await work();
  ok(edge && edge.bend !== coarse.bend, '7: on its edge: ' + (edge && edge.text));
  await page.click('[data-print-warp] [data-warp-show]');
  await page.click('dialog.pc-warp-dialog [data-warp="comparebtn"]');
  const texts = await page.$$eval('dialog.pc-warp-dialog [data-warp-col] p', (l) => l.map((p) => p.textContent));
  ok(texts.length === 2 && /lying as drawn/.test(texts[0]) && /laid on another side/.test(texts[1]), '7: Compare shows both ways: ' + texts.join(' | '));
  await h.shot('warp-06-compare-edge');
  await closeTop();
  await page.locator('dialog.pc-dialog button[data-key="cancel"]').click();
  }
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join('; ') : ''));
} catch (e) { await h.failed(e); }
await h.finish();
