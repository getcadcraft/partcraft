#!/usr/bin/env node
// gpu-with: public_html/assets/apps/partcraft/dev
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-drawing-along-margins.mjs — 0.16 MW.1253 by real pointer input on /lab/partcraft: a plate with a side at 30 degrees,
 * a front view, a dimension along and square to that side, the angle changed, the cut deleted and attached again; then the
 * four border margins of the sheet, a refusal, undo, a second sheet, an own border, and the PDF, SVG, DXF and DWG files.
 *   node tools/partcraft-test/browser-drawing-along-margins.mjs [--mesh] [--state …] [--out dir]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Built in the page from the lab's own modules: an 80 × 40 plate with its top left corner cut off at `deg`. */
const platePart = async ({ deg }) => {
  const base = '/assets/apps/partcraft/dev/';
  const P = await import(base + 'part.js'), S = await import(base + 'sketch.js'), { solveSketch } = await import(base + 'solver.js');
  const part = P.newPart('Plate');
  const sketch = (pts) => { const sk = S.newSketch(); pts.forEach((p, i) => S.addLine(sk, p, pts[(i + 1) % pts.length])); solveSketch(sk); return P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk }); };
  P.addFeature(part, 'extrude', { sketch: sketch([[0, 0], [80, 0], [80, 40], [0, 40]]).id, depth: 10 });
  P.addFeature(part, 'extrude', { sketch: sketch([[0, 20], [20 / Math.tan(deg * Math.PI / 180), 40], [0, 40]]).id, depth: 10, op: 'cut', reverse: true });
  return P.toJSON(part);
};

export async function run(h) {
  const { page, ok, pc, built, shot, tool } = h;
  const wait = (ms = 250) => page.waitForTimeout(ms);
  const settled = async () => { await wait(500); await pc(() => window.partcraft.built()); await wait(500); };
  await h.ctx.addInitScript(() => { try { localStorage.removeItem('cc-workspace-app'); } catch { /* no storage */ } });
  const openDrawing = async () => {
    await pc(() => { const d = document.querySelector('[data-autosave-dialog]'); if (d) { d.close?.(); d.remove(); } });
    if ((await page.evaluate(() => document.querySelector('main').dataset.activeWorkspace)) !== 'design') { await page.selectOption('[data-workspace]', 'design'); await wait(300); }
    await tool('drawing');
    await page.waitForFunction(() => window.partcraft.mode === 'drawing' && window.partcraft.drawing?.sheet, null, { timeout: 60000 });
    await settled();
  };
  const load = async (json) => { await h.open(); await pc((t) => window.partcraft.openText(t, 'Plate.partcraft.json'), json); await built(); await openDrawing(); };
  const onPage = (x, y) => pc(([x, y]) => { const g = document.querySelector('[data-sheet] svg g').getScreenCTM(); return [g.a * x + g.c * y + g.e, g.b * x + g.d * y + g.f]; }, [x, y]);
  const screen = async (u, v) => onPage(...(await pc(([u, v]) => window.partcraft.drawing.sheet.maps.front.toSheet(u, v), [u, v])));
  const click = async (u, v) => { await page.mouse.click(...await screen(u, v)); await wait(400); };
  const dim = () => pc(() => { const d = window.partcraft.drawing, it = d.sheet.dims[0], m = window.partcraft.part.drawing.dims?.[0]; return it && { id: it.id, text: it.text, dir: it.dir, lost: it.lost, lostRefs: it.lostRefs, type: m.type, square: !!m.dir?.square }; });
  const status = () => pc(() => document.querySelector('[data-status]').textContent);
  const panel = () => pc(() => document.querySelector('[data-props]').textContent);
  const kind = async (v) => { await page.selectOption('[data-props] select[data-dim="type"]', v); await wait(400); };
  const lit = () => pc(() => { const l = document.querySelector('[data-sheet] svg .pc-sheet-axis'); return l ? [+l.getAttribute('x1'), +l.getAttribute('y1'), +l.getAttribute('x2'), +l.getAttribute('y2')] : null; });
  const near = (a, b, t = 0.02) => Math.abs(a - b) <= t;
  const along = (deg) => 80 * Math.cos(deg * Math.PI / 180) + 40 * Math.sin(deg * Math.PI / 180);
  const square = (deg) => Math.abs(40 * Math.cos(deg * Math.PI / 180) - 80 * Math.sin(deg * Math.PI / 180));
  const figure = (s) => parseFloat(String(s).replace(',', '.'));
  const edgeMid = (deg) => [10 / Math.tan(deg * Math.PI / 180), 30];
  const save = async (press, name) => {
    const dl = page.waitForEvent('download', { timeout: 45000 }); dl.catch(() => {});
    try { await press(); const f = path.join(h.OUT, name); await (await dl).saveAs(f); return f; } catch (e) {
      await shot('mw1253-fail-' + name.replace(/\W/g, '-'));
      console.log('    download ' + name + ': status "' + await status() + '"; panel ' + (await panel()).slice(0, 600) + '; problems ' + JSON.stringify(h.problems));
      throw e;
    }
  };

  console.log('\n== along and square to a slanted edge (MW.1253)');
  await load(await page.evaluate(platePart, { deg: 30 }));
  const vol = await pc(() => window.partcraft.regen.stats.volume);
  ok(near(vol, (3200 - 10 * 20 / Math.tan(Math.PI / 6)) * 10, 0.1), 'the plate has its corner cut off: ' + vol.toFixed(1) + ' mm³');
  await page.click('[data-dims-menu] > summary');
  await page.click('[data-dims-menu] [data-cmd="dr-dim"]'); await wait(300);
  await click(0, 0); await click(80, 40); await click(75, 55);
  await settled();
  let d = await dim();
  ok(!!d && ['h', 'v', 'aligned'].includes(d.type), 'two corners and a place make a dimension (' + JSON.stringify(d) + ')');
  const options = await pc(() => [...document.querySelectorAll('[data-props] select[data-dim="type"] option')].map((o) => o.textContent));
  ok(options.join('|') === 'Level|Upright|Aligned|Along an edge|Square to an edge', 'the kind choice: ' + options.join(', '));
  await kind('along');
  ok(/measure along/.test(await status()), 'it asks for the edge: ' + await status());
  await page.mouse.move(...await screen(...edgeMid(30))); await wait(400);
  ok(!!(await lit()), 'the edge under the pointer is lit: ' + JSON.stringify(await lit()));
  await shot('mw1253-pick-edge');
  await click(...edgeMid(30));
  d = await dim();
  ok(d.type === 'along' && !d.square && near(figure(d.text), along(30)), `along the side at 30 degrees it reads ${d.text} (${along(30).toFixed(3)})`);
  ok(near(Math.abs(d.dir[0]), Math.cos(Math.PI / 6), 1e-3) && near(Math.abs(d.dir[1]), 0.5, 1e-3), 'the dimension line runs at 30 degrees: ' + d.dir);
  ok(/Direction: along the picked edge/.test(await panel()), 'the panel says the direction');
  await shot('mw1253-along');
  await kind('square'); d = await dim();
  ok(d.square && near(figure(d.text), square(30)), `square to it: ${d.text} (${square(30).toFixed(3)})`);
  await shot('mw1253-square');
  await kind('along'); d = await dim();
  const withDim = await pc(() => JSON.parse(window.partcraft.P.toJSON ? window.partcraft.P.toJSON(window.partcraft.part) : JSON.stringify(window.partcraft.part)));

  // the angle of the side changes to 40 degrees
  const changed = (deg, drop = false) => {
    const j = JSON.parse(JSON.stringify(withDim));
    const sketches = j.features.filter((f) => f.type === 'sketch'), tri = sketches[1];
    if (drop) { const i = j.features.indexOf(tri); j.features = j.features.filter((f, k) => k !== i && k !== i + 1); }
    else {
      const was = 20 / Math.tan(Math.PI / 6), is = 20 / Math.tan(deg * Math.PI / 180);
      const walk = (o) => { if (Array.isArray(o)) { if (o.length === 2 && near(o[0], was, 1e-3) && near(o[1], 40, 1e-3)) o[0] = is; else o.forEach(walk); } else if (o && typeof o === 'object') { if (near(o.x, was, 1e-3) && near(o.y, 40, 1e-3)) o.x = is; Object.values(o).forEach(walk); } };
      walk(tri);
    }
    return JSON.stringify(j);
  };
  await load(changed(40)); d = await dim();
  ok(d.type === 'along' && !d.lost && near(figure(d.text), along(40)), `the side at 40 degrees: it reads ${d.text} (${along(40).toFixed(3)})`);
  ok(near(Math.abs(d.dir[1]), Math.sin(40 * Math.PI / 180), 1e-3), 'and the line turned with it: ' + d.dir);

  // the cut deleted
  await load(changed(30, true)); d = await dim();
  ok(d.lost && /\(\?\)$/.test(d.text) && d.lostRefs.join() === '2', `the cut deleted: ${d.text}, lost ${d.lostRefs}`);
  ok(near(Math.abs(d.dir[0]), Math.cos(Math.PI / 6), 1e-3), 'it stays where it was');
  ok(await pc(() => !!document.querySelector('[data-draw-lost]')), 'listed as lost');
  await shot('mw1253-lost');
  await page.click(`[data-dim-row="${d.id}"] button`); await wait(400);
  ok(/its edge is gone/.test(await panel()), 'its panel says the edge is gone');
  await page.click('[data-props] [data-dim="attach"]'); await wait(300);
  ok(/new edge/.test(await status()), 'Attach again asks for an edge: ' + await status());
  await click(40, 0);
  d = await dim();
  ok(!d.lost && d.type === 'along' && near(figure(d.text), 80), `attached to the bottom edge it reads ${d.text}`);

  console.log('\n== files with the dimension');
  await load(JSON.stringify(withDim));
  const want = (await dim()).text;
  const files = async (tag) => {
    const out = { pdf: await save(() => page.click('[data-props] button:has-text("Export PDF")'), tag + '.pdf') };
    for (const k of ['svg', 'dxf', 'dwg']) out[k] = await save(() => page.click(`[data-props] [data-sheet-format="${k}"]`), tag + '.' + k);
    return out;
  };
  let f = await files('mw1253-dim');
  ok(fs.statSync(f.pdf).size > 1000 && fs.statSync(f.dwg).size > 1000 && fs.readFileSync(f.svg, 'utf8').includes(want) && fs.readFileSync(f.dxf, 'utf8').includes(want), `PDF, SVG, DXF and DWG written; SVG and DXF read ${want}`);

  console.log('\n== margins of the border (MW.1253)');
  const sheet = () => pc(() => { const s = window.partcraft.drawing.sheet, b = s.strokes.find((q) => q.width === 0.7).segs; const xs = b.flatMap((g) => [g[0], g[2]]), ys = b.flatMap((g) => [g[1], g[3]]); const c = Object.values(s.titleCells)[0]; return { w: s.w, h: s.h, box: [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], cellX: c?.x, views: JSON.stringify(s.viewBoxes) }; });
  const field = (k) => page.locator(`[data-props] [data-draw="margin-${k}"]`);
  const type = async (k, v) => { await field(k).fill(String(v)); await field(k).press('Enter'); await wait(700); };
  const shown = async () => Promise.all(['l', 'r', 't', 'b'].map((k) => field(k).inputValue()));
  const was = await sheet();
  ok((await shown()).join() === '10,10,10,10', 'the four fields show the built-in border: ' + await shown());
  await type('l', 20);
  let now = await sheet();
  ok(now.box[0] === 20 && now.box[1] === was.box[1] && near(now.cellX, was.cellX) && now.views === was.views, `Left 20: the border's left line at ${now.box[0]} mm, views in place`);
  await type('r', 30); await type('t', 15); await type('b', 25);
  now = await sheet();
  ok(now.box.join() === [20, now.w - 30, 25, now.h - 15].join() && near(now.cellX, was.cellX - 20) && now.views === was.views, 'all four: ' + now.box + '; the title block follows, views in place');
  await shot('mw1253-margins');
  await type('l', 300);
  ok((await sheet()).box[0] === 20 && /less than half/.test(await status()) && (await shown())[0] === '20', 'a margin past half the sheet is refused: ' + await status());
  await page.click('[data-status]'); await page.keyboard.press('Control+z'); await wait(800);
  ok((await sheet()).box[2] === 10, 'one Undo takes the last margin back: ' + (await sheet()).box);
  await page.keyboard.press('Control+y'); await wait(800);
  f = await files('mw1253-margins');
  const svg = fs.readFileSync(f.svg, 'utf8');
  ok(svg !== fs.readFileSync(path.join(h.OUT, 'mw1253-dim.svg'), 'utf8') && fs.statSync(f.pdf).size > 1000 && fs.statSync(f.dwg).size > 1000 && /\n 10\r?\n20(\.0)?\r?\n/.test(fs.readFileSync(f.dxf, 'utf8')), 'PDF, SVG, DXF and DWG show the new border (DXF has a point at x 20)');
  await page.click('[data-props] [data-draw="sheet-add"]'); await settled();
  ok((await shown()).join() === '10,10,10,10', 'a second sheet has the built-in margins of its own: ' + await shown());
  const kept = await pc(() => JSON.stringify(window.partcraft.part));
  await load(kept);
  ok((await shown()).join() === '20,30,15,25', 'saved with the drawing and opened again: ' + await shown());

  // a border of its own
  const own = JSON.parse(kept);
  own.drawing.border = { name: 'own.svg', w: 420, h: 297, lines: [[5, 5, 415, 5, 1], [415, 5, 415, 292, 1], [415, 292, 5, 292, 1], [5, 292, 5, 5, 1]], texts: [] };
  await load(JSON.stringify(own));
  const off = await pc(() => [...document.querySelectorAll('[data-props] [data-draw^="margin-"]')].map((i) => i.disabled));
  ok(off.length === 4 && off.every(Boolean) && /Edit border/.test(await pc(() => document.querySelector('[data-props] [data-margins-note]').textContent)), 'with a border of your own the four fields are off, and the note names Edit border');
  ok((await sheet()).box[0] === 5, 'and the own border is drawn');
  await shot('mw1253-own-border');
  const app = h.problems.filter((p) => !/status of 429|Too Many Requests/.test(p));
  ok(app.length === 0, 'no console errors' + (app.length ? ': ' + app.join(' | ') : ''));
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { startHarness, cliArgs } = await import('./browser-harness.mjs');
  const h = await startHarness({ ...cliArgs(), exact: process.env.PC_EXACT !== '0' && !process.argv.includes('--mesh') });   // the Exact Solids kernel, as the page ships; --mesh: the reference kernel
  try { await run(h); } catch (err) { await h.failed(err); }
  await h.finish();
}
