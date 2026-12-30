#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-face-kinds.mjs — MW.1759, on /lab/partcraft: Surface analysis › Face kinds (mesh kernel and exact kernel) and
 * Section view › Through picks (part and assembly), with real clicks in the view. No console errors.
 *   tools/gpu-remote/run.sh --session mw1759 --lab -- tools/partcraft-test/browser-face-kinds.mjs
 */
// gpu-with: public_html/assets/apps/partcraft/dev
import { startHarness, cliArgs } from './browser-harness.mjs';

async function kinds(h, exact) {
  const { page, ok, pc, built, shot } = h;
  const label = exact ? 'exact kernel' : 'mesh kernel';
  console.log('\n== face kinds, ' + label);
  await pc(async (exact) => {
    const B = '/assets/apps/partcraft/dev/';
    const P = await import(B + 'part.js'), S = await import(B + 'sketch.js');
    const part = P.newPart('Kinds'), front = { kind: 'base', name: 'front' };
    const sketch = (plane, draw) => { const sk = S.newSketch(); draw(sk); return P.addFeature(part, 'sketch', { plane, sketch: sk }); };
    P.addFeature(part, 'extrude', { sketch: sketch(front, (sk) => { S.addRect(sk, [0, 0], [40, 30]); S.addCircle(sk, [20, 15], 5); }).id, depth: 10 });
    P.addFeature(part, 'revolve', { sketch: sketch(front, (sk) => { S.addLine(sk, [60, 0], [60, 20], { construction: true }); S.addLine(sk, [60, 0], [70, 0]); S.addLine(sk, [70, 0], [64, 20]); S.addLine(sk, [64, 20], [60, 20]); S.addLine(sk, [60, 20], [60, 0]); }).id });
    P.addFeature(part, 'revolve', { sketch: sketch(front, (sk) => { S.addLine(sk, [90, -10], [90, 30], { construction: true }); S.addArc(sk, [90, 10], [90, 2], [90, 18]); S.addLine(sk, [90, 18], [90, 2]); }).id });
    if (exact) {
      const up = { kind: 'ref', feature: P.addFeature(part, 'plane', { mode: 'offset', planes: [front], d: 25 }).id };
      const a = sketch(front, (sk) => S.addCircle(sk, [120, 10], 10)), b = sketch(up, (sk) => S.addRect(sk, [114, 4], [126, 16]));
      P.addFeature(part, 'loft', { sections: [{ sketch: a.id }, { sketch: b.id }] });
    } else P.addFeature(part, 'revolve', { sketch: sketch(front, (sk) => { S.addLine(sk, [120, 0], [120, 20], { construction: true }); S.addLine(sk, [120, 0], [130, 0]); S.addSpline(sk, [[130, 0], [125, 8], [132, 14], [126, 20]]); S.addLine(sk, [126, 20], [120, 20]); S.addLine(sk, [120, 20], [120, 0]); }).id });
    window.partcraft.openText(P.toJSON(part), 'Kinds.partcraft.json');
  }, exact);
  await built();
  await pc(async () => {
    const B = '/assets/apps/partcraft/dev/';
    const BR = await import(B + 'brep.js'), P = await import(B + 'part.js');
    const e = window.partcraft.regen.edges.find((x) => x.type === 'line' && [x.a, x.b].every((p) => Math.abs(p[0]) < 1e-6 && Math.abs(p[1]) < 1e-6));
    window.partcraft.commit('Fillet', () => P.addFeature(window.partcraft.part, 'fillet', { edges: [BR.edgeRef(e)], r: 3 }));
  });
  await built();
  const bad = await pc(() => [...window.partcraft.regen.results.values()].filter((r) => r.status !== 'ok').map((r) => r.status + ' ' + r.message));
  ok(!bad.length, 'the part builds: ' + bad.join(' | '));
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); });
  const views = async (cmd) => { await page.click('details:has([data-cmd="view-section"]) > summary'); await page.click(`[data-cmd="${cmd}"]`); await page.waitForTimeout(200); };
  const tinted = () => pc(() => !!window.partcraft.view.mesh?.material.vertexColors);
  const legend = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-kind-class]')].map((e) => [e.dataset.kindClass, Number(e.querySelector('[data-kind-count]').dataset.kindCount)])));
  await views('view-facekinds');
  await page.waitForSelector('[data-draft][data-analysis="kind"]');
  const got = await legend();
  const want = await pc(() => { const m = window.partcraft.view.data, f = window.partcraft.regen.faces, seen = new Set(m.triFace), out = {}; for (const i of seen) if (f[i]) out[f[i].type] = (out[f[i].type] || 0) + 1; return out; });
  ok(await tinted() && JSON.stringify(Object.entries(got).sort()) === JSON.stringify(Object.entries(want).sort()), `the part is colored and the legend counts match the faces: ${JSON.stringify(got)}`);
  ok(got.plane > 0 && got.cylinder > 0 && got.cone > 0 && got.sphere > 0 && (exact ? got.spline > 0 : got.other > 0), 'flat, cylinder, cone, sphere and ' + (exact ? 'free-form' : 'other (the turned spline)') + ' are there');
  await page.mouse.move(700, 450);
  await shot('kinds-' + (exact ? 'exact' : 'mesh'));
  await page.click('[data-kind-select="cylinder"]'); await page.waitForTimeout(200);
  const status = await h.statusText();
  const sel = await pc(() => window.partcraft.view.marks?.length ?? 0);
  ok(status.includes(`Selected faces: ${got.cylinder} (Cylinder)`), `a click on Cylinder selects the cylinder faces (status "${status.trim()}", ${sel} marks)`);
  await shot('kinds-selected-' + (exact ? 'exact' : 'mesh'));
  await page.selectOption('[data-analysis-mode]', 'zebra'); await page.waitForTimeout(200);
  await page.selectOption('[data-analysis-mode]', 'kind'); await page.waitForTimeout(200);
  ok(JSON.stringify(await legend()) === JSON.stringify(got) && await tinted(), 'another mode and back keeps it');
  await pc(() => window.partcraft.commit('Hole', () => { const f = window.partcraft.part.features.find((x) => x.type === 'sketch'); f.sketch.entities.find((e) => e.type === 'circle').r = 6; }));
  await built(); await page.waitForTimeout(200);
  ok(JSON.stringify(await legend()) === JSON.stringify(got) && await tinted(), 'a rebuild keeps it');
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  if (await page.$('[data-draft-close]')) await page.click('[data-draft-close]');
  ok(!(await page.$('[data-draft]')) && !(await tinted()), 'closing it brings the part’s own color back');
}

async function picks(h) {
  const { page, ok, pc, built, shot } = h;
  console.log('\n== section through picks, part');
  await pc(async () => {
    const B = '/assets/apps/partcraft/dev/';
    const P = await import(B + 'part.js'), S = await import(B + 'sketch.js');
    const part = P.newPart('Box'), sk = S.newSketch();
    S.addRect(sk, [0, 0], [40, 30]);
    const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
    P.addFeature(part, 'extrude', { sketch: s.id, depth: 20 });
    P.addFeature(part, 'point', { mode: 'xyz', p: [20, 45, 20] });
    window.partcraft.openText(P.toJSON(part), 'Box.partcraft.json');
  });
  await built();
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); window.partcraft.view.zoomBy?.(0.8); });
  await page.waitForTimeout(250);
  const screen = (w) => pc((w) => { const v = window.partcraft.view, r = v.canvas.getBoundingClientRect(), p = new v.camera.position.constructor(...w).project(v.camera); return [r.left + (p.x + 1) / 2 * r.width, r.top + (1 - p.y) / 2 * r.height]; }, w);
  const click = async (w) => { const p = await screen(w); await page.mouse.move(p[0], p[1]); await page.waitForTimeout(80); await page.mouse.click(p[0], p[1]); await page.waitForTimeout(200); };
  const state = () => pc(() => { const s = window.partcraft.section, v = window.partcraft.view; return { n: v.section?.n, c: v.section?.c, base: s.state.base, way: s.picks.way, collect: s.picks.collect, items: s.picks.items.length, why: s.picks.why, card: !!document.querySelector('[data-section]') }; });
  const on = (s, p) => Math.abs(s.n[0] * p[0] + s.n[1] * p[1] + s.n[2] * p[2] - s.c) < 1e-3;
  const eye = () => pc(() => { const v = window.partcraft.view, d = v.camera.getWorldDirection(v.camera.position.clone()); return [-d.x, -d.y, -d.z]; });
  const why = async () => (await page.$('[data-section-why]')) ? page.textContent('[data-section-why]') : '';
  const way = async (w) => { await page.click(`[data-section-through="${w}"]`); await page.waitForTimeout(150); };

  await pc(() => document.activeElement?.blur()); await page.keyboard.press('x'); await page.waitForSelector('[data-section]');
  const start = await state();
  await way('three');
  let s = await state();
  ok(s.collect && s.n === undefined && /points: 3/.test(await page.textContent('[data-section-need]')), '3 points: the cut is off while picking and the card says what is left');
  await shot('picks-collect');
  const three = [[40, 30, 0], [0, 30, 20], [40, 0, 20]];
  await click(three[0]); await click(three[1]);
  ok((await page.$$('[data-section-chip]')).length === 2, 'two picks show as chips');
  await click(three[2]);
  s = await state();
  const e = await eye();
  ok(!s.collect && s.base === 'face' && s.n && three.every((p) => on(s, p)) && s.n.every((x) => Math.abs(x) > 0.2) && s.n[0] * e[0] + s.n[1] * e[1] + s.n[2] * e[2] > 0, `three corners of the box: the diagonal cut, the near side away (n ${s.n?.map((x) => x.toFixed(3))})`);
  await shot('picks-three-corners');
  const c0 = s.c, n0 = s.n;
  await page.check('[data-section-flip]'); s = await state();
  ok(s.n.every((x, i) => Math.abs(x + n0[i]) < 1e-9) && Math.abs(s.c + c0) < 1e-9, 'Flip cuts away the other side');
  await page.uncheck('[data-section-flip]');
  await page.fill('[data-section-at]', String(+(c0 - 5).toFixed(3))); await page.press('[data-section-at]', 'Enter'); s = await state();
  ok(Math.abs(s.c - (c0 - 5)) < 0.01, 'the depth moves the plane along its normal');
  await page.click('[data-section-close]'); await page.waitForTimeout(150);
  await pc(() => document.activeElement?.blur()); await page.keyboard.press('x'); await page.waitForSelector('[data-section]');
  s = await state();
  ok(s.base === 'face' && Math.abs(s.c - (c0 - 5)) < 0.01 && s.n.every((x, i) => Math.abs(x - n0[i]) < 1e-9), 'closed and opened again: the plane is kept');

  await way('edgepoint');
  await click([20, 30, 20]);     // the top front edge
  await click([40, 0, 0]);       // the opposite corner at the bottom back
  s = await state();
  ok(!s.collect && s.items === 2 && [[0, 30, 20], [40, 30, 20], [40, 0, 0]].every((p) => on(s, p)), `an edge and the opposite corner (why: ${await why()})`);
  await shot('picks-edge-point');

  await way('edges');
  await click([20, 30, 20]); await click([20, 30, 0]);
  s = await state();
  ok(!s.collect && [[0, 30, 20], [40, 30, 0]].every((p) => on(s, p)) && Math.abs(Math.abs(s.n[1]) - 1) < 1e-6, `two parallel edges: the plane through both (n ${s.n?.map((x) => x.toFixed(3))}, ${await why()})`);
  await way('edges');
  await click([20, 30, 20]); await click([40, 15, 0]);
  s = await state();
  ok(s.collect && /neither cross nor run parallel/.test(await why()), 'two skew edges are refused: ' + await why());
  await shot('picks-skew');
  await page.click('[data-section-unpick="1"]'); await page.waitForTimeout(150);
  ok((await page.$$('[data-section-chip]')).length === 1 && !(await why()), 'a chip can be removed');
  await click([40, 30, 10]);
  s = await state();
  ok(!s.collect && [[0, 30, 20], [40, 30, 20], [40, 30, 0]].every((p) => on(s, p)), `two crossing edges: the top (${await why()})`);

  await way('three');
  await click([20, 45, 20]);
  ok(/Point/.test((await page.textContent('[data-section-chips]')) || ''), 'a reference point can be picked: ' + await page.$eval('[data-section-chips]', (x) => x.textContent).catch(() => '—'));
  await click([0, 30, 20]); await click([40, 30, 20]);
  s = await state();
  ok(!s.collect && [[20, 45, 20], [0, 30, 20], [40, 30, 20]].every((p) => on(s, p)), `a reference point and two corners (${await why()})`);

  const before = await state();
  await way('three');
  await click([0, 0, 20]);
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  s = await state();
  ok(s.card && !s.collect && s.way === null && s.items === 0 && s.n && Math.abs(s.c - before.c) < 1e-9, 'Esc leaves picking first: the card and the cut stay');
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  ok(!(await state()).card, 'a second Esc closes the section');
  await page.keyboard.press('Escape');
  return start;
}

async function assembly(h) {
  const { page, ok, pc, shot } = h;
  console.log('\n== section through picks, assembly');
  await h.tool('asm-new'); await pc(() => window.partcraft.asmBuilt());
  await h.tool('asm-insert-copy'); await pc(() => window.partcraft.asmBuilt());
  await page.waitForTimeout(400);
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); });
  await page.waitForTimeout(300);
  const places = await pc(() => window.partcraft.asm.instances.map((i) => i.place.slice(12, 15)));
  const screen = (w) => pc((w) => { const v = window.partcraft.view, r = v.canvas.getBoundingClientRect(), p = new v.camera.position.constructor(...w).project(v.camera); return [r.left + (p.x + 1) / 2 * r.width, r.top + (1 - p.y) / 2 * r.height]; }, w);
  const click = async (w) => { const p = await screen(w); await page.mouse.move(p[0], p[1]); await page.waitForTimeout(80); await page.mouse.click(p[0], p[1]); await page.waitForTimeout(200); };
  const at = (i, p) => p.map((v, k) => v + places[i][k]);   // the copies are placed without turning
  const state = () => pc(() => { const s = window.partcraft.section, v = window.partcraft.view; return { n: v.section?.n, c: v.section?.c, collect: s.picks.collect, why: s.picks.why, chips: s.picks.items.map((i) => i.label) }; });
  const on = (s, p) => Math.abs(s.n[0] * p[0] + s.n[1] * p[1] + s.n[2] * p[2] - s.c) < 1e-3;
  await pc(() => document.activeElement?.blur()); await page.keyboard.press('x'); await page.waitForSelector('[data-section]');
  await page.click('[data-section-through="three"]'); await page.waitForTimeout(150);
  // corners of both placed copies, all on faces turned to the viewer
  const three = [at(0, [0, 30, 20]), at(1, [40, 30, 20]), at(1, [40, 0, 20])];
  for (const p of three) await click(p);
  let s = await state();
  ok(!s.collect && s.n && three.every((p) => on(s, p)), `assembly: three corners of two placed copies (${s.chips.join('; ')}; ${s.why})`);
  await shot('picks-assembly');
  await page.click('[data-section-through="edges"]'); await page.waitForTimeout(150);
  await click(at(0, [20, 30, 20])); await click(at(1, [20, 30, 0]));
  s = await state();
  ok(!s.collect && s.n && [at(0, [0, 30, 20]), at(1, [40, 30, 0])].every((p) => on(s, p)), `assembly: one edge of each copy (${s.chips.join('; ')}; ${s.why}; copies at ${JSON.stringify(places)})`);
  await page.click('[data-section-through="edgepoint"]'); await page.waitForTimeout(150);
  await click(at(1, [20, 0, 20])); await click(at(1, [40, 30, 0]));
  s = await state();
  ok(!s.collect && s.n && [at(1, [0, 0, 20]), at(1, [40, 30, 0])].every((p) => on(s, p)), `assembly: an edge and a corner of a copy (${s.why})`);
  await shot('picks-assembly-edge-point');
  await page.click('[data-section-close]');
  await h.tool('asm-close'); await page.waitForTimeout(300);
}

const { state, out } = cliArgs();
let fails = 0, passes = 0;   // two pages, one total
const count = (x) => { const o = x.ok; x.ok = (c, m) => { if (c) passes++; else fails++; o(c, m); }; return x; };
let h = count(await startHarness({ state, out, exact: false }));
try {
  await kinds(h, false);
  await picks(h);
  await assembly(h);
  h.ok(h.problems.length === 0, 'no console errors (mesh kernel)' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
  await h.ctx.close();
  const first = h;
  h = count(await startHarness({ state, out, exact: true }));
  await kinds(h, true);
  h.ok(h.problems.length === 0, 'no console errors (exact kernel)' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
  await first.browser.close();
} catch (err) { fails++; await h.failed(err); }
await h.browser.close();
console.log(`\nTOTAL ${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
