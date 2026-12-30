#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// gpu-with: public_html/assets/apps/partcraft/dev
/**
 * browser-round-refs.mjs — MW.1246 on the page as it ships (https://getcadcraft.com/lab/partcraft), through the panels and with
 * real picks in the view: an axis Parallel through a point, a Revolve about a world axis, a Helix on a cylinder and on a cone
 * face, a Coil cut on it. Run with the mesh kernel, then again (the parts that build a reference) with Exact Solids on.
 *   tools/gpu-remote/run.sh --session mw1246 --lab -- tools/partcraft-test/browser-round-refs.mjs
 */
import { startHarness, cliArgs } from './browser-harness.mjs';

const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
const { page, ctx, ok, pc, built, shot } = h;
const PI = Math.PI;
const near = (a, b, t = 1e-3) => Math.abs(a - b) <= t;
const f3 = (v) => (Array.isArray(v) ? v.map(f3).join(', ') : typeof v === 'number' ? +v.toFixed(4) : v);

const settle = async () => { await built(); await page.waitForTimeout(250); };
const read = () => pc(() => {
  const r = window.partcraft.regen;
  return {
    vol: r.stats?.volume ?? null, min: r.stats?.bbox.min, max: r.stats?.bbox.max,
    results: Object.fromEntries([...r.results].map(([id, x]) => [id, { status: x.status, message: x.message || '' }])),
    refs: Object.fromEntries([...(r.refGeom || [])].map(([id, g]) => [id, { kind: g.kind, o: g.o, d: g.d, dims: g.dims, start: g.start, end: g.end, pts: g.pts }])),
    faces: (r.faces || []).map((x) => x.type),
    features: window.partcraft.part.features.map((x) => ({ ...JSON.parse(JSON.stringify(x)), sketch: typeof x.sketch === 'string' ? x.sketch : undefined })),
  };
});
const setView = async (v) => { await pc((v) => { window.partcraft.view.view(v); }, v); await page.waitForTimeout(800); };
const toPage = (w) => pc((w) => { const v = window.partcraft.view, r = v.canvas.getBoundingClientRect(), p = new v.camera.position.constructor(...w).project(v.camera); return [r.left + (p.x + 1) / 2 * r.width, r.top + (1 - p.y) / 2 * r.height]; }, w);
const clickAt = async (w) => { const [x, y] = await toPage(w); await page.mouse.click(x, y); await settle(); };
const slot = async (key) => { await page.locator(`[data-props] [data-slot="${key}"]`).first().click(); await page.waitForTimeout(250); };
const choose = async (label, v) => { await page.locator('[data-props]').getByLabel(label, { exact: true }).selectOption(v); await settle(); };
const menu = async (cmd) => {
  if (await page.locator(`[data-features-menu] [data-cmd="${cmd}"]`).isVisible().catch(() => false)) await page.click(`[data-features-menu] [data-cmd="${cmd}"]`);
  else { await page.click('[data-features-menu] summary'); await page.click(`[data-features-menu] [data-cmd="${cmd}"]`); }
  await settle();
};
const statusLine = () => page.textContent('[data-status]');

await ctx.addInitScript(() => localStorage.setItem('cc-autofocus', 'off'));
const DEV = '../../public_html/assets/apps/partcraft/dev/';
const P = await import(DEV + 'part.js');
const S = await import(DEV + 'sketch.js');
const front = { kind: 'base', name: 'front' };
// a file is refused while the engine is still starting ("Wait until the part has finished building"): ask again
const load = async (part, name) => {
  const text = typeof part === 'string' ? part : P.toJSON(part), n = JSON.parse(text).features.length;
  for (let i = 0; i < 20; i++) {
    await pc(([t, nm]) => window.partcraft.openText(t, nm + '.partcraft.json'), [text, name]);
    await settle();
    if (await pc((k) => window.partcraft.part.features.length === k, n)) return;
    await page.waitForTimeout(1500);
  }
  throw new Error('the part did not open: ' + await statusLine());
};
const sketch = (part, draw, plane = front) => { const sk = S.newSketch(); draw(sk); return P.addFeature(part, 'sketch', { plane, sketch: sk }); };
const block = (w) => {
  const part = P.newPart('Block');
  const s = sketch(part, (k) => { S.addRect(k, [0, 0], [w, 30]); S.addCircle(k, [15, 15], 6); });
  P.addFeature(part, 'extrude', { sketch: s.id, depth: 10 });
  return part;
};
const cylinder = (d) => {
  const part = P.newPart('Cyl');
  const s = sketch(part, (k) => S.addCircle(k, [0, 0], d / 2));
  P.addFeature(part, 'extrude', { sketch: s.id, depth: 60 });
  return part;
};
const cone = () => {
  const part = P.newPart('Cone');
  const c = [[0, 0], [20, 0], [10, 30], [0, 30]];
  const s = sketch(part, (k) => c.forEach((p, i) => S.addLine(k, p, c[(i + 1) % c.length])));
  P.addFeature(part, 'revolve', { sketch: s.id, axis: { kind: 'world', axis: 'y' }, angle: 360 });
  return part;
};
const wallPoint = (r, z, a) => [r * Math.cos(a), r * Math.sin(a), z];

async function run(exactOn) {
  const tag = exactOn ? 'Exact Solids on' : 'mesh kernel';
  let r;
  if (exactOn) console.log('  kernel: ' + await pc(() => JSON.stringify({ on: !!window.ccExactSolids?.on, krn: window.partcraft.regen?.krn?.engine || null })));

  console.log(`\n== an axis Parallel through a point (${tag})`);
  await load(block(40), 'Block');
  await menu('axis');
  await choose('Type', 'par');
  r = await read();
  const axId = r.features.find((f) => f.type === 'axis').id;
  await choose('Direction', 'world:z');
  await setView('iso');
  await slot('points0');
  if (exactOn) await page.waitForFunction(() => window.partcraft.regen?.krn && !window.partcraft.regen.krn.fallback, null, { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(500);
  await clickAt([40, 27, 10]);   // on the top edge, near the corner (40, 30, 10)
  console.log('  status after the corner pick: ' + await statusLine() + ' · ' + await pc(() => JSON.stringify({ krn: window.partcraft.regen?.krn?.engine || null, fallback: window.partcraft.regen?.krn?.fallback || null, edges: window.partcraft.regen?.edges?.length ?? null, named: !!window.partcraft.regen?.named, exact: !!window.partcraft.regen?.exact })));
  r = await read();
  let ax = r.refs[axId];
  ok(r.results[axId].status === 'ok' && ax && near(ax.o[0], 40) && near(ax.o[1], 30) && near(Math.abs(ax.d[2]), 1), `through the corner picked, along Z: o ${f3(ax?.o)}, d ${f3(ax?.d)} ${r.results[axId].message}`);
  await shot(`rr-1-axis-${exactOn ? 'exact' : 'mesh'}`);
  const saved = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  const j = JSON.parse(saved);
  const wider = JSON.parse(P.toJSON(block(55)));
  j.features[0] = wider.features[0];
  await load(JSON.stringify(j), 'Block55');
  r = await read();
  ax = r.refs[axId];
  ok(r.results[axId].status === 'ok' && near(ax.o[0], 55) && near(ax.o[1], 30), `the block made 55 wide: the axis follows to ${f3(ax?.o)} ${r.results[axId].message}`);
  // a straight edge as the direction
  await pc((id) => window.partcraft.selectFeature(id), axId);
  await setView('iso');
  await slot('axis');
  await clickAt([55, 15, 10]);   // the top edge along Y
  r = await read();
  const fa = r.features.find((f) => f.id === axId);
  ax = r.refs[axId];
  ok(r.results[axId].status === 'ok' && near(Math.abs(ax.d[1]), 1) && fa.edge && !fa.axis, `a straight edge picked as the direction: d ${f3(ax?.d)}, kept as an edge of the part; status "${await statusLine()}"`);
  const shown = await page.locator('[data-props]').getByLabel('Direction', { exact: true }).evaluate((s) => s.options[s.selectedIndex].text);
  ok(/^Edge: /.test(shown), 'the panel says: ' + shown);
  await choose('Direction', 'world:x');
  r = await read();
  ok(near(Math.abs(r.refs[axId].d[0]), 1) && !r.features.find((f) => f.id === axId).edge, 'choosing World X again drops the edge');

  console.log(`\n== Revolve about a world axis (${tag})`);
  const prof = P.newPart('Prof');
  const sk = sketch(prof, (k) => S.addRect(k, [5, 0], [8, 10]));
  P.addFeature(prof, 'axis', { mode: 'par', axis: { kind: 'world', axis: 'y' }, points: [{ kind: 'fixed', p: [2, 0, 0] }] });
  await load(prof, 'Prof');
  await pc((id) => window.partcraft.selectFeature(id), sk.id);
  await pc(() => window.partcraft.run('revolve'));
  await settle();
  r = await read();
  const rv = r.features.find((f) => f.type === 'revolve');
  ok(!!rv, 'a Revolve is made from a sketch with no centerline: ' + (rv ? r.results[rv.id].message || 'built' : await statusLine()));
  await pc((id) => window.partcraft.selectFeature(id), rv.id);
  await settle();
  const list = await page.locator('[data-props]').getByLabel('Axis', { exact: true }).evaluate((s) => [...s.options].map((o) => o.text));
  const at = list.indexOf('World X');
  ok(at > 0 && list[at + 1] === 'World Y' && list[at + 2] === 'World Z' && list.length > at + 3 && list.slice(1, at).length === 4, 'the Axis list: ' + list.join(' | '));
  await choose('Axis', 'world:y');
  r = await read();
  ok(r.results[rv.id].status === 'ok' && near(r.vol, PI * (64 - 25) * 10, 0.01 * PI * 39 * 10), `World Y: revolved, ${f3(r.vol)} mm3 against ${f3(PI * 39 * 10)}`);
  await shot(`rr-2-revolve-${exactOn ? 'exact' : 'mesh'}`);
  await choose('Axis', 'world:z');
  r = await read();
  ok(r.results[rv.id].message === 'World Z is not in the plane of this sketch. Choose an axis that lies in the sketch plane.', 'World Z: ' + r.results[rv.id].message);
  await choose('Axis', 'ref:' + r.features.find((f) => f.type === 'axis').id);
  r = await read();
  ok(r.results[rv.id].status === 'ok' && near(r.vol, PI * (36 - 9) * 10, 0.01 * PI * 27 * 10), `the parallel axis through x 2: ${f3(r.vol)} against ${f3(PI * 27 * 10)} ${r.results[rv.id].message}`);

  console.log(`\n== a Helix on a cylinder face (${tag})`);
  await load(cylinder(30), 'Cyl');
  await menu('helix');
  r = await read();
  const hx = r.features.find((f) => f.type === 'helix').id;
  await pc(() => window.partcraft.view.view('front'));
  await setView('iso');
  await slot('axis');
  ok(/wall of a cylinder or cone/.test(await statusLine()), 'the status line: ' + await statusLine());
  // the point of the wall that faces the camera, low down and then high up
  const facing = await pc(() => { const c = window.partcraft.view.camera.position; return Math.atan2(c.y, c.x); });
  await clickAt(wallPoint(15, 8, facing));
  r = await read();
  let f = r.features.find((x) => x.id === hx), g = r.refs[hx];
  const radial = (p) => Math.hypot(p[0], p[1]);
  ok(f.axis?.kind === 'face' && r.results[hx].status === 'ok' && g.pts.every((p) => near(radial(p), 15, 1e-4)) && near(g.start[2], 0) && near(g.end[2], f.pitch * f.turns), `picked low on the wall: end ${f.axis?.end}, radius ${f3(g?.dims.radius)}, z ${f3(g?.start[2])} to ${f3(g?.end[2])} ${r.results[hx].message} status "${await statusLine()}"`);
  const panel = await pc(() => ({ nums: [...document.querySelectorAll('[data-props] [data-from-face]')].map((e) => { const i = e.parentElement.querySelector('input'); return [i.value, i.disabled, e.textContent]; }), pitch: !!document.querySelector('[data-props] input:not([disabled])') }));
  ok(panel.nums.length === 2 && panel.nums[0].join() === '15,true,from the face' && panel.nums[1].join() === '0,true,from the face', 'radius and taper shown disabled: ' + JSON.stringify(panel.nums));
  const row = (await page.locator(`.pc-tree [data-id="${hx}"]`).first().textContent()).replace(/\s+/g, ' ');
  ok(/On a face, pitch/.test(row), 'the history says: ' + row.trim());
  await shot(`rr-3-helix-cyl-${exactOn ? 'exact' : 'mesh'}`);
  await slot('axis');
  await clickAt(wallPoint(15, 52, facing));
  r = await read(); g = r.refs[hx];
  ok(r.features.find((x) => x.id === hx).axis.end === 1 && near(g.start[2], 60) && near(g.end[2], 60 - f.pitch * f.turns), `picked high: starts at the top, z ${f3(g.start[2])} to ${f3(g.end[2])}`);
  const turns = page.locator('[data-props]').getByLabel('Turns', { exact: true });
  await turns.fill('40'); await turns.dispatchEvent('change'); await settle();
  r = await read(); g = r.refs[hx];
  const capNote = await page.locator('[data-helix-capped]').textContent().catch(() => '');
  ok(near(g.dims.height, 60) && /Cut off at the end of the face/.test(capNote), `40 turns: height ${f3(g.dims.height)}, the panel says "${capNote}"`);
  await turns.fill('10'); await turns.dispatchEvent('change'); await settle();
  // the cylinder made 40 across
  const j2 = JSON.parse(await pc(() => window.partcraft.P.toJSON(window.partcraft.part)));
  j2.features[0] = JSON.parse(P.toJSON(cylinder(40))).features[0];
  await load(JSON.stringify(j2), 'Cyl40');
  r = await read(); g = r.refs[hx];
  ok(r.results[hx].status === 'ok' && g.pts.every((p) => near(radial(p), 20, 1e-4)), `the cylinder is 40 across: the helix follows, radius ${f3(g.dims.radius)}`);
  // a Coil cut on it
  const before = r.vol;
  await menu('coil');
  r = await read();
  const cl = r.features.find((x) => x.type === 'coil').id;
  await pc((id) => window.partcraft.selectFeature(id), cl);
  await choose('Helix', hx);
  await choose('Operation', 'cut');
  r = await read();
  ok(r.results[cl].status === 'ok' && before - r.vol > 100, `a Coil cut on that helix: ${f3(before - r.vol)} mm3 removed from the wall ${r.results[cl].message}`);
  await setView('iso');
  await shot(`rr-4-groove-${exactOn ? 'exact' : 'mesh'}`);
  // a flat face is refused at the pick
  await pc((id) => window.partcraft.selectFeature(id), hx);
  await slot('axis');
  await clickAt([0, 0, 60]);
  ok(/Pick the wall of a cylinder or a cone/.test(await statusLine()), 'a flat face: "' + await statusLine() + '"');
  await page.keyboard.press('Escape');

  console.log(`\n== a Helix on a cone face (${tag})`);
  await load(cone(), 'Cone');
  await menu('helix');
  r = await read();
  const hc = r.features.find((x) => x.type === 'helix').id;
  await setView('front');
  const onSlope = (p) => near(Math.hypot(p[0], p[2]), 20 - p[1] / 3, 1e-3);
  for (const [y, from, sign] of [[5, 0, 1], [25, 30, -1]]) {
    await pc((id) => window.partcraft.selectFeature(id), hc);
    await slot('axis');
    await clickAt([3, y, 20 - y / 3]);
    r = await read(); g = r.refs[hc];
    const fc = r.features.find((x) => x.id === hc), to = from + sign * fc.pitch * fc.turns;
    ok(r.results[hc].status === 'ok' && g?.pts?.every(onSlope) && near(g.start[1], from) && near(g.end[1], to), `picked at height ${y}: from y ${f3(g?.start[1])} to ${f3(g?.end[1])}, taper ${f3(g?.dims.taper)} deg, on the slope ${r.results[hc].message} "${await statusLine()}"`);
  }
  await setView('iso');
  await shot(`rr-5-helix-cone-${exactOn ? 'exact' : 'mesh'}`);
}

try {
  await h.open();
  await run(false);
  console.log('\n== Exact Solids on');
  await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); });
  await h.open();
  const later = page.getByRole('button', { name: 'Not now' });
  if (await later.waitFor({ timeout: 4000 }).then(() => true, () => false)) await later.click();
  await page.waitForFunction(() => window.ccExactSolids?.on, null, { timeout: 45000 }).catch(() => {});
  ok(await pc(() => !!(window.ccExactSolids && window.ccExactSolids.on)), 'the Exact Solids add-on is on');
  await run(true);
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ':\n    ' + h.problems.join('\n    ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
