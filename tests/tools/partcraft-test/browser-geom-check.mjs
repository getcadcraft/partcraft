#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
/**
 * browser-geom-check.mjs — 0.14 MW.228 on the page (https://getcadcraft.com/lab/partcraft, the default mesh kernel):
 * Export › Check geometry. 1 the flange: "No faults found", volume = the part's. 2 an STL of two cubes through each other and an STL
 * with a loose shell inside: the panel lists crossing faces / loose pieces with counts, Show paints and turns the view, Esc clears.
 * 3 an STL with a hole and a flipped face: opens closed, the panel shows "When it was opened". 4 an STL that cannot close: the
 * import box lists the opening and draws its rim. 5 the after-rebuild setting is remembered, a size change leaves no Problems line.
 *   PC_EXACT=0 node tools/partcraft-test/browser-geom-check.mjs [--state <file>] [--out <dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FX = path.join(HERE, 'fixtures');
const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
const { page, ctx, ok, pc, built, shot } = h;

async function dismissRecover() {
  for (let i = 0; i < 3 && await page.locator('dialog[data-autosave-dialog][open]').count(); i++) {
    await page.keyboard.press('Escape');
    if (await page.locator('dialog[data-autosave-dialog][open]').count()) await page.locator('dialog[data-autosave-dialog][open] [data-autosave-discard]').first().click().catch(() => {});
    await page.waitForTimeout(200);
  }
}
const empty = async () => { const P = await import('../../public_html/assets/apps/partcraft/dev/part.js'); await pc(([t]) => window.partcraft.openText(t, 'Empty.partcraft.json'), [P.toJSON(P.newPart('Empty'))]); await built(); };
async function openStl(name, key = 'new') {
  await dismissRecover(); await empty();
  await page.setInputFiles('input[data-file]', path.join(FX, name));
  await page.waitForSelector('dialog.pc-dialog[open]', { timeout: 20000 });
  const text = await page.locator('dialog.pc-dialog[open]').last().innerText();
  const dom = await page.evaluate(() => ({ openings: document.querySelector('[data-geom-openings]')?.dataset.geomOpenings || null, rims: !!document.querySelector('[data-geom-rims]') }));
  if (key) { await page.locator('dialog.pc-dialog[open] button[data-key="' + key + '"]').click(); await built(); } 
  return { text, ...dom };
}
async function openPanel() {
  await dismissRecover();
  const left = await page.evaluate(() => [...document.querySelectorAll('dialog[open]')].map((d) => d.innerText.slice(0, 300).replace(/\n+/g, ' | ')));
  if (left.length) { console.log('  note: a dialog is open before the panel: ' + left.join(' // ')); await page.keyboard.press('Escape'); await page.waitForTimeout(400); }
  await page.click('[data-export-menu] > summary');
  await page.click('[data-export-menu] [data-cmd="export-geom"]');
  await page.waitForSelector('dialog.pc-dialog [data-geom-panel]', { timeout: 60000 });
  await page.waitForTimeout(300);
  return page.evaluate(() => ({ text: document.querySelector('[data-geom-panel]').innerText, faults: [...document.querySelectorAll('[data-geom-fault]')].map((b) => [b.dataset.geomFault, Number(b.dataset.geomCount)]), clean: !!document.querySelector('[data-geom-clean]') }));
}
const painted = () => pc(() => { const v = window.partcraft.view; const c = v.mesh?.geometry.getAttribute('color'); let n = 0; if (c && v.plotted) for (let i = 0; i < c.count; i += 3) if (c.getX(i) > 0.9 && c.getY(i) < 0.3) n++; return { plotted: !!v.plotted, tris: n, overlay: v.overlays.has('geomcheck'), zoom: v.camera.zoom }; });
const close = async () => { await page.keyboard.press('Escape'); await page.waitForTimeout(200); };

try {
  await ctx.addInitScript(() => localStorage.setItem('cc-autofocus', 'off'));
  await h.open();
  const F = h.F;
  console.log('\n== 1 the flange');
  await dismissRecover();
  await pc((t) => window.partcraft.openText(t, 'Flange.partcraft.json'), JSON.stringify(F.flange().part));
  await built();
  const vol = await pc(() => window.partcraft.regen.stats.volume);
  let d = await openPanel();
  const m = /volume ([0-9.e+-]+)/.exec(d.text);
  ok(d.clean && /No faults found: closed/.test(d.text), 'a clean part reads "No faults found: closed"');
  ok(m && Math.abs(Number(m[1]) - vol) / vol < 1e-3, 'with the part\'s volume (' + (m && m[1]) + ' vs ' + vol.toFixed(2) + ')');
  ok(/left off above 45000 triangles/.test(d.text), 'the panel states the size limit of the after-rebuild check');
  await shot('geom-check-clean');
  await close();

  console.log('\n== 2 crossing cubes and a loose shell');
  const a = await openStl('gc-crossing-cubes.stl');
  ok(a.rims === false, 'the crossing cubes file opens as a body');
  d = await openPanel();
  const cross = d.faults.find((f) => f[0] === 'selfcross');
  ok(cross && cross[1] > 0, 'crossing faces listed with a count (' + JSON.stringify(d.faults) + ')');
  const z0 = (await painted()).zoom;
  await page.click('[data-geom-fault="selfcross"]');
  await page.waitForTimeout(300);
  let p = await painted();
  ok(p.plotted && p.tris > 0, 'Show paints the crossing faces (' + p.tris + ' triangles)');
  ok(p.zoom !== z0, 'and turns the view to them (zoom ' + z0.toFixed(2) + ' → ' + p.zoom.toFixed(2) + ')');
  await shot('geom-check-crossing');
  await close();
  p = await painted();
  ok(!p.plotted && !p.overlay, 'closing the panel clears the paint');
  await openStl('gc-loose-shell.stl');
  d = await openPanel();
  const loose = d.faults.find((f) => f[0] === 'loose');
  ok(loose && loose[1] === 1, 'a loose shell: loose 1 (' + JSON.stringify(d.faults) + ')');
  if (loose) { await page.click('[data-geom-fault="loose"]'); await page.waitForTimeout(300); p = await painted(); ok(p.plotted && p.tris > 0, 'Show paints the loose piece (' + p.tris + ')'); }
  await close();

  console.log('\n== 3 a hole filled and a face turned on opening');
  const o = await openStl('gc-hole-flip.stl');
  ok(/closes|closed/i.test(o.text), 'the file opens closed: ' + o.text.split('\n').filter((l) => /hole|turned|flip/i.test(l)).join(' | '));
  d = await openPanel();
  ok(/When it was opened/.test(d.text) && /1 hole/i.test(d.text) && /1 triangle turned/i.test(d.text), 'the panel shows "When it was opened": 1 hole filled, 1 triangle turned');
  ok(d.clean, 'and the body checks clean');
  await close();

  console.log('\n== 4 a file that cannot be closed');
  const c = await openStl('gc-open-box.stl', 'cancel');
  ok(c.openings !== null && Number(c.openings) >= 1 && c.rims, 'the import box lists the opening and draws its rim (' + c.openings + ' opening)');
  ok(/Opening 1: rim/.test(c.text), 'with its size');
  await shot('geom-check-openings');

  console.log('\n== 5 the setting and a rebuild');
  await dismissRecover();
  await pc((t) => window.partcraft.openText(t, 'Flange.partcraft.json'), JSON.stringify(F.flange().part));
  await built();
  d = await openPanel();
  const on = await page.isChecked('[data-geom-after]');
  ok(on, 'Check bodies after each rebuild is on by default');
  await page.uncheck('[data-geom-after]'); await close();
  ok(await pc(() => JSON.parse(localStorage.getItem('partcraft.settings') || '{}').checkAfterRebuild === false), 'switched off: remembered in the settings');
  d = await openPanel(); ok(!(await page.isChecked('[data-geom-after]')), 'and still off when the panel opens again');
  await page.check('[data-geom-after]'); await close();
  ok(await pc(() => JSON.parse(localStorage.getItem('partcraft.settings') || '{}').checkAfterRebuild === true), 'switched on again: remembered');
  await pc(() => { const f = window.partcraft.part.features[0]; window.partcraft.part.features[0] = f; return window.partcraft.rebuild?.(); });
  await built();
  const probs = await pc(() => (window.ccProblems?.list?.() || window.ccProblems?.all?.() || []).filter?.((x) => /geom/.test(x.id || x.code || '')).length ?? 0);
  ok(probs === 0, 'a rebuild of a sound part leaves no geometry line in Problems');
  const fired = await pc(async () => {   // the default kernel cannot make an open body, so the line is tried on a made one (a cube with a side left out)
    const GU = await import('/assets/apps/partcraft/dev/geom-check-ui.js');
    const pos = new Float32Array([0,0,0, 1,0,0, 1,1,0, 0,1,0, 0,0,1, 1,0,1, 1,1,1, 0,1,1]), idx = new Uint32Array([0,2,1, 0,3,2, 4,5,6, 4,6,7, 0,1,5, 0,5,4, 1,2,6, 1,6,5]);
    const part = window.partcraft.part, mk = () => ({ mesh: { positions: pos, indices: idx } });
    return { on: GU.quickProblems(part, mk(), { checkAfterRebuild: true }).length, off: GU.quickProblems(part, mk(), { checkAfterRebuild: false }).length };
  });
  ok(fired.on === 1 && fired.off === 0, 'an open body adds one Problems line with the setting on, none with it off (' + JSON.stringify(fired) + ')');

  console.log('\n== 6 surfaces and gaps (0.16 MW.1374)');
  const P = await import('../../public_html/assets/apps/partcraft/dev/part.js');
  const N = await import('../../public_html/assets/apps/partcraft/dev/nurbs/index.js');
  const plane = (a, b, c, d) => ({ degU: 1, degV: 1, knotsU: [0, 0, 1, 1], knotsV: [0, 0, 1, 1], cvs: [[a, d], [b, c]], w: null });
  const flat = (x0, x1) => plane([x0, 0, 0], [x1, 0, 0], [x1, 50, 0], [x0, 50, 0]);
  const withSurfaces = async (list, base = null) => {
    await dismissRecover();
    let d = N.doc.newDoc(); for (const x of list) d = N.doc.add(d, 'surface', x).doc;
    const part = base ? JSON.parse(base) : JSON.parse(P.toJSON(P.newPart('Surfaces')));
    part.studies = { ...(part.studies || {}), nurbs: d };
    await pc((t) => window.partcraft.openText(t, 'Surfaces.partcraft.json'), JSON.stringify(part));
    await built();
  };
  const panel = () => page.evaluate(() => { const s = document.querySelector('[data-geom-surfaces]'), m = s?.querySelector('[data-geom-surf-summary]'); return { has: !!s, text: s?.innerText || '', free: Number(m?.dataset.geomFree), gaps: Number(m?.dataset.geomGaps), widest: Number(m?.dataset.geomWidest), joined: Number(m?.dataset.geomJoined), closes: document.querySelector('[data-geom-closes]')?.dataset.geomCloses ?? null, rows: [...document.querySelectorAll('[data-geom-gap]')].map((b) => ({ kind: b.dataset.geomGap, widest: Number(b.dataset.gapWidest), mean: Number(b.dataset.gapMean), length: Number(b.dataset.gapLength) })), cross: document.querySelectorAll('[data-geom-surf-fault="selfcross"]').length, note: document.querySelector('[data-geom-surf-note]')?.innerText || '' }; });
  const overlay = () => pc(() => { const o = window.partcraft.view.overlays.get('geomcheck'); let tri = 0, lines = 0; o?.traverse((x) => { if (x.isMesh) tri += x.geometry.getAttribute('position').count / 3; if (x.isLineSegments) lines++; }); return { on: !!o, tri, lines }; });
  const items = () => pc(() => window.partcraft.surfaces.snapshot()?.items.length ?? 0);

  await withSurfaces([flat(0, 30), flat(30.2, 60)]);
  d = await openPanel(); let sp = await panel();
  ok(sp.has && sp.gaps === 1 && Math.abs(sp.rows[0].widest - 0.2) < 0.005 && Math.abs(sp.rows[0].mean - 0.2) < 0.005 && Math.abs(sp.rows[0].length - 50) < 0.1, 'two patches 0.2 apart: ' + sp.text.split('\n').slice(1, 6).join(' | '));
  ok(sp.free === 6, 'six free edges (' + sp.free + ')');
  await page.click('[data-geom-gap]'); await page.waitForTimeout(500);
  let o2 = await overlay();
  ok(o2.on && o2.tri > 10 && o2.lines === 1, 'Show paints a band between the edges (' + o2.tri + ' triangles)');
  await shot('geom-surfaces-gap');
  const aside = await page.evaluate(() => { const r = document.querySelector('[data-geom-surfaces]').closest('dialog').getBoundingClientRect(); return { right: r.right, mid: window.innerWidth / 2 }; });
  ok(aside.right < aside.mid, 'the panel steps aside so the paint shows (' + Math.round(aside.right) + ' px)');
  await page.click('[data-geom-free-edge]'); await page.waitForTimeout(300);
  ok((await overlay()).on, 'a free edge is drawn');
  await page.click('[data-geom-join]'); await page.waitForTimeout(800);
  sp = await panel();
  ok(sp.gaps === 0 && /one/i.test(sp.note), 'Join at this distance: no gap left (' + sp.note + ')');
  await shot('geom-surfaces-joined');
  await close();
  ok(await items() === 1, 'one surface item after Join');
  await page.waitForSelector('[data-nurbs-panel]');
  await page.click('[data-nurbs-undo]').catch(async () => { await page.click('[data-nurbs-panel] button:has-text("Undo")'); });
  await page.waitForTimeout(400);
  ok(await items() === 2, 'one Undo in the Surfaces panel brings both back');
  d = await openPanel(); ok((await panel()).gaps === 1, 'opened from the Surfaces workspace too'); await close();

  await withSurfaces([flat(0, 30), flat(30, 60)]);
  d = await openPanel(); sp = await panel();
  ok(sp.gaps === 0 && sp.joined === 1, 'touching patches: no gap, 1 joined'); await close();
  await withSurfaces([flat(0, 30), plane([30, 0, 0], [60, 0, 0], [60, 50, 0], [30.5, 50, 0])]);
  d = await openPanel(); sp = await panel();
  ok(sp.gaps === 1 && Math.abs(sp.rows[0].widest - 0.5) < 0.01 && Math.abs(sp.rows[0].mean - 0.25) < 0.01, 'wedge: widest ' + sp.rows[0]?.widest.toFixed(3) + ' mean ' + sp.rows[0]?.mean.toFixed(3));
  await page.click('[data-geom-gap]'); await page.waitForTimeout(400); await shot('geom-surfaces-wedge'); await close();
  await withSurfaces([flat(0, 30), flat(100, 130)]);
  d = await openPanel(); sp = await panel();
  ok(sp.gaps === 0 && sp.free === 8, 'far patch: 8 free edges, no gap'); await close();
  const eight = [[0, 0], [20, 20], [20, 0], [0, 20]];
  await withSurfaces([{ degU: 1, degV: 1, knotsU: [0, 0, 1 / 3, 2 / 3, 1, 1], knotsV: [0, 0, 1, 1], cvs: eight.map(([x, y]) => [[x, y, 0], [x, y, 10]]), w: null }]);
  d = await openPanel(); sp = await panel();
  ok(sp.cross === 1, 'a surface through itself is listed as crossing');
  await page.click('[data-geom-surf-fault="selfcross"]'); await page.waitForTimeout(400);
  ok((await overlay()).tri > 0, 'and painted'); await shot('geom-surfaces-cross'); await close();

  const a2 = 0.1 * Math.SQRT1_2, L = 40 - a2;
  await withSurfaces([plane([a2, a2, 0], [L, a2, 0], [L, L, 0], [a2, L, 0]), plane([a2, a2, 40], [L, a2, 40], [L, L, 40], [a2, L, 40]), plane([a2, 0, a2], [L, 0, a2], [L, 0, L], [a2, 0, L]),
    plane([a2, 40, a2], [L, 40, a2], [L, 40, L], [a2, 40, L]), plane([0, a2, a2], [0, L, a2], [0, L, L], [0, a2, L]), plane([40, a2, a2], [40, L, a2], [40, L, L], [40, a2, L])]);
  d = await openPanel(); sp = await panel();
  ok(sp.gaps === 12 && sp.free === 0 && sp.closes === '', 'box of six patches: 12 gaps, "would close into a solid" (' + sp.gaps + ', widest ' + sp.widest.toFixed(3) + ')');
  await shot('geom-surfaces-box');
  await page.click('[data-geom-join-all]'); await page.waitForTimeout(1200);
  sp = await panel();
  ok(sp.gaps === 0 && sp.closes === 'solid' && /solid/i.test(sp.note), 'Join all: one solid (' + sp.note + ')');
  await close();
  ok(await pc(() => window.partcraft.surfaces.snapshot().solids?.length === 1), 'the Surfaces panel has one solid');

  await withSurfaces([flat(0, 30), flat(30.2, 60)], JSON.stringify(F.flange().part));
  d = await openPanel(); sp = await panel();
  ok(d.clean && sp.gaps === 1, 'a part with solids and surfaces lists both');
  ok(!(await page.isChecked('[data-geom-after-surfaces]')), 'Check surfaces too is off by default');
  await page.check('[data-geom-after-surfaces]'); await close();
  ok(await pc(() => JSON.parse(localStorage.getItem('partcraft.settings') || '{}').checkSurfacesToo === true), 'ticked: remembered');
  const line = await pc(async () => { const GU = await import('/assets/apps/partcraft/dev/geom-check-ui.js'); const part = window.partcraft.part, regen = window.partcraft.regen; return { on: GU.quickProblems(part, regen, { checkSurfacesToo: true }).filter((x) => x.code === 'geom.surfaces').length, off: GU.quickProblems(part, regen, {}).filter((x) => x.code === 'geom.surfaces').length }; });
  ok(line.on === 1 && line.off === 0, 'one Problems line with the tick, none without (' + JSON.stringify(line) + ')');
  d = await openPanel(); await page.uncheck('[data-geom-after-surfaces]'); await close();
  await dismissRecover();
  await pc((t) => window.partcraft.openText(t, 'Flange.partcraft.json'), JSON.stringify(F.flange().part)); await built();
  d = await openPanel();
  ok(d.clean && !(await panel()).has && !(await page.$('[data-geom-after-surfaces]')), 'a part with only solids shows the panel as before');
  await close();
  ok(h.problems.length === 0, 'no console errors (' + h.problems.slice(0, 3).join(' | ') + ')');
} catch (e) { ok(false, 'run failed: ' + (e && e.stack || e)); }
await h.finish();
