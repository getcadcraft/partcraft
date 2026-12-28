#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
/**
 * browser-s3329.mjs — the solid modelling stress test of suggestion s-3329 in the lab page https://getcadcraft.com/lab/partcraft
 * (the arithmetic is in test-krn-s3329.mjs; this is the same parts built by the page itself). Two passes in one run:
 *   mesh kernel   every edge of a box rounded: eight balls at the corners, no "mitered" warning; a plate with 12 holes shelled in seconds
 *   Exact Solids  two touching holes and a hole touching a wall: built exactly (no drop to the mesh kernel), the cut says the wall has no
 *                 thickness; a sweep that runs through itself: an error on the step that says where, the page stays usable
 *   tools/gpu-remote/run.sh --session s3329 --lab --with public_html/assets/apps/partcraft/dev --timeout 600 -- tools/partcraft-test/browser-s3329.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ARGS = process.argv.slice(2);
export async function run(h, { addon = false } = {}) {
  const { page, pc, built } = h;
  if (addon) await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); });
  await h.open();
  console.log(addon ? '  pass: Exact Solids add-on' : '  pass: default (mesh) engine');
  const make = (kind) => {
    const { P, S } = window.partcraft;
    const part = P.newPart('S3329');
    const top = { kind: 'base', name: 'top' }, front = { kind: 'base', name: 'front' };
    const sk = (plane, draw) => { const s = S.newSketch(); draw(s); return P.addFeature(part, 'sketch', { plane, sketch: s }); };
    const ext = (draw, depth, more = {}) => P.addFeature(part, 'extrude', { sketch: sk(top, draw).id, depth, ...more });
    if (kind === 'box') ext((s) => S.addRect(s, [0, 0], [40, 30]), 20);
    if (kind === 'plate') ext((s) => { S.addRect(s, [0, 0], [80, 60]); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) S.addCircle(s, [10 + i * 20, 10 + j * 20], 4); }, 10);
    if (kind === 'twoHoles') { ext((s) => S.addRect(s, [0, 0], [40, 20]), 10); ext((s) => S.addCircle(s, [12, 10], 4), 10, { op: 'cut', reverse: true }); ext((s) => S.addCircle(s, [20, 10], 4), 10, { op: 'cut', reverse: true }); }
    if (kind === 'holeWall') { ext((s) => S.addRect(s, [0, 0], [40, 20]), 10); ext((s) => S.addCircle(s, [5, 10], 5), 10, { op: 'cut', reverse: true }); }
    if (kind === 'crossing') { const pr = sk(top, (s) => S.addCircle(s, [0, 0], 3)), pa = sk(front, (s) => S.addSpline(s, [[0, 0], [0, 30], [25, 40], [30, 20], [10, 15], [-15, 25]])); P.addFeature(part, 'sweep', { sketch: pr.id, path: [{ sketch: pa.id }], op: 'add', orient: 'corrected', binormal: null, guide: null, scale: 1 }); }
    return P.toJSON(part);
  };
  const load = async (kind) => {
    if (addon) await page.waitForFunction(() => window.ccExactSolids?.on);
    await built();
    const json = await pc(make, kind);
    await pc((t) => window.partcraft.openText(t, 'S3329.partcraft.json'), json);
    await built();
    await page.waitForFunction(() => window.partcraft.part.name === 'S3329' && !!window.partcraft.regen, null, { timeout: 90000 });
  };
  const state = () => pc(() => { const p = window.partcraft, r = p.regen; const kinds = {}; for (const f of r.faces || []) kinds[f.type || 'none'] = (kinds[f.type || 'none'] || 0) + 1; return { volume: r.stats?.volume, kinds, engine: r.krn?.engine || 'mesh', fallback: r.krn?.fallback ? (r.krn.fallback.why || true) : null, steps: p.part.features.map((f) => { const x = r.results.get(f.id) || {}; return { type: f.type, status: x.status, warning: x.warning || '', message: x.message || '' }; }) }; });
  const PI = Math.PI;
  if (!addon) {
    await load('box');
    await pc(() => { const p = window.partcraft, P = p.P, id = p.part.features[1].id; const fs = p.regen.faces.filter((f) => f.name.startsWith(id + '.')); const es = []; for (let i = 0; i < fs.length; i++) for (let j = i + 1; j < fs.length; j++) if (Math.abs(fs[i].n[0] * fs[j].n[0] + fs[i].n[1] * fs[j].n[1] + fs[i].n[2] * fs[j].n[2]) < 0.5) es.push({ faces: [fs[i].name, fs[j].name].sort() }); p.commit('Fillet', () => P.addFeature(p.part, 'fillet', { edges: es, r: 5 })); });
    await built();
    let s = await state(), last = s.steps[s.steps.length - 1];
    h.ok(last.type === 'fillet' && last.status === 'ok' && !last.warning && s.kinds.sphere === 8 && s.kinds.cylinder === 12 && s.kinds.plane === 6, `every edge of a box rounded: 12 rounds, 8 balls at the corners, no warning (${JSON.stringify(s.kinds)}, ${last.status}${last.warning ? ': ' + last.warning : ''}${last.message ? ': ' + last.message : ''})`);
    const want = 30 * 20 * 10 + 2 * 5 * (30 * 20 + 30 * 10 + 20 * 10) + PI * 25 * 60 + 4 / 3 * PI * 125;
    h.ok(Math.abs(s.volume - want) / want < 2e-3 && s.volume < want, `its volume ${s.volume.toFixed(2)} against ${want.toFixed(2)} for true rounds and balls`);
    await h.shot('s3329-box-rounded');
    await load('plate');
    const t0 = Date.now();
    await pc(() => { const p = window.partcraft, P = p.P, id = p.part.features[1].id; p.commit('Shell', () => P.addFeature(p.part, 'shell', { faces: [{ name: id + '.end' }], t: 2 })); });
    await built();
    await page.waitForFunction(() => window.partcraft.part.features.length === 3 && window.partcraft.regen.results.get(window.partcraft.part.features[2].id), null, { timeout: 120000 });
    s = await state(); last = s.steps[s.steps.length - 1];
    const ms = Date.now() - t0;
    h.ok(last.type === 'shell' && last.status === 'ok' && ms < 15000, `a plate with 12 holes shelled in ${ms} ms (it was about a minute) (${last.status}${last.message ? ': ' + last.message : ''})`);
    h.ok(s.kinds.cylinder === 24, `each hole's wall and its moved wall are one face each (${JSON.stringify(s.kinds)})`);
    await h.shot('s3329-plate-shelled');
  } else {
    for (const [kind, want, label] of [['twoHoles', 8000 - 320 * PI, 'two touching holes'], ['holeWall', 8000 - 250 * PI, 'a hole touching a wall']]) {
      await load(kind);
      await page.waitForFunction(() => window.partcraft.regen.krn, null, { timeout: 90000 });
      const s = await state();
      h.ok(s.engine !== 'mesh' && !s.fallback && s.steps.every((x) => x.status === 'ok'), `${label}: built by Exact Solids, no drop to the mesh kernel (engine ${s.engine}${s.fallback ? ', fallback ' + s.fallback : ''})`);
      h.ok(Math.abs(s.volume - want) / want < 1e-9, `${label}: volume ${s.volume} = ${want} by arithmetic`);
      h.ok(s.steps.some((x) => /no thickness/.test(x.warning)), `${label}: the cut says the wall has no thickness there`);
      await h.shot('s3329-' + kind);
    }
    await load('crossing');
    await page.waitForFunction(() => { const p = window.partcraft, f = p.part.features[p.part.features.length - 1]; return !!p.regen.results.get(f.id); }, null, { timeout: 60000 });
    const s = await state(), last = s.steps[s.steps.length - 1];
    h.ok(last.type === 'sweep' && last.status === 'error' && /run into each other.* mm along the path at \(/.test(last.message), `a sweep that runs through itself ends with the place: ${last.status}: ${last.message}`);
    await load('holeWall');
    h.ok((await state()).steps.every((x) => x.status === 'ok'), 'the page builds the next part after it');
  }
  const bad = h.problems.filter((p) => !/status of 429/i.test(p));
  h.ok(bad.length === 0, 'no console errors' + (bad.length ? ': ' + bad.join(' | ') : ''));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { startHarness, cliArgs } = await import('./browser-harness.mjs');
  const passes = ARGS.includes('--addon') ? [true] : ARGS.includes('--mesh') ? [false] : [false, true];
  for (const [i, addon] of passes.entries()) {
    const h = await startHarness({ ...cliArgs(), exact: false });
    try { await run(h, { addon }); } catch (err) { await h.failed(err); }
    if (i === passes.length - 1) await h.finish();
    await h.browser.close();
  }
}
