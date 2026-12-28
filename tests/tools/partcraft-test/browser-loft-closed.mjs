#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-loft-closed.mjs — MW.1662 in headless Chromium at /lab/partcraft with Exact Solids: a loft end set to Curvature to the
 * faces on a neck (the panel shows the measures), Closed ticked on four sections (a ring; Start and End greyed with the reason;
 * one undo step; save and reload; STEP), and a sweep with Profile position At the start of the path.
 *   node tools/partcraft-test/browser-loft-closed.mjs [--state <file>] [--out <dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { startHarness, cliArgs } from './browser-harness.mjs';

const args = cliArgs();
const init = async (ctx) => ctx.addInitScript(() => { localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('cc-addons:partcraft', JSON.stringify({ on: { 'exact-solids': true } })); });
const h = await startHarness({ ...args, exact: false, init, width: 900, height: 600 });
const only = process.env.PART || 'ends,step,reload,ring,sweep', want = (k) => only.includes(k);
const t0 = Date.now(), at = (w) => console.log(`    [${((Date.now() - t0) / 1000).toFixed(0)} s] ${w}`);
const { page, ok, pc, built, shot, nearRel } = h;
const PI = Math.PI;
const open = async (build) => {
  await pc(() => window.partcraft.selectFeature(null));
  const json = await pc(build);
  await pc((t) => window.partcraft.openText(t, 'Ring.partcraft.json'), json);
  await built();
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); });
  at('opened: ' + await pc(() => window.partcraft.part.name + ' ' + window.partcraft.part.features.map((f) => f.type).join(',') + ' | ' + (document.querySelector('dialog[open]')?.textContent || '').trim().slice(0, 200)));
};
const res = (type) => pc((ty) => { const f = window.partcraft.part.features.findLast((x) => x.type === ty), r = window.partcraft.regen.results.get(f.id); return { id: f.id, f, status: r?.status, message: r?.message || '', ends: r?.loftEnds || null, volume: window.partcraft.regen.stats?.volume, bodies: window.partcraft.regen.bodies?.length, faces: window.partcraft.regen.mesh ? true : false }; }, type);
const select = async (type) => { await pc((ty) => window.partcraft.selectFeature(window.partcraft.part.features.findLast((x) => x.type === ty).id), type); };
const settle = async () => { await built(); await page.waitForTimeout(500); at('rebuilt ' + await pc(() => document.querySelector('[data-status]')?.textContent || '')); };
const undo = async () => { await pc(() => document.activeElement?.blur()); await page.keyboard.press('Control+z'); await settle(); };
const redo = async () => { await pc(() => document.activeElement?.blur()); await page.keyboard.press('Control+y'); await settle(); };
const step = async (name) => {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.evaluate(() => document.querySelector('[data-cmd="export-step"]').click())]);
  const file = path.join(args.out, name + '.step');
  await dl.saveAs(file);
  const text = fs.readFileSync(file, 'utf8'), count = (re) => (text.match(re) || []).length;
  return { solids: count(/=\s*MANIFOLD_SOLID_BREP\s*\(/g), shells: count(/=\s*CLOSED_SHELL\s*\(/g), faces: count(/=\s*ADVANCED_FACE\s*\(/g) };
};

/* the first build after a load starts the exact kernel: a part cannot be opened until it is done */
const ready = async () => { await pc(() => window.partcraft.exactReady()); await built(); };
try {
  await page.waitForFunction(() => !!window.ccExactSolids?.on, null, { timeout: 90000 }).catch(() => {});
  ok(await pc(() => !!window.ccExactSolids?.on), 'Exact Solids is on');
  await ready(); at('first build done');

  let r;
  if (want('ends')) {
  console.log('\n== curvature end on a cylinder neck');
  await open(() => {
    const { P, S } = window.partcraft, part = P.newPart('Neck');
    const sk = (plane, r) => { const s = S.newSketch(); S.addCircle(s, [0, 0], r); return P.addFeature(part, 'sketch', { plane, sketch: s }).id; };
    const at = (d) => ({ kind: 'ref', feature: P.addFeature(part, 'plane', { mode: 'offset', planes: [{ kind: 'base', name: 'top' }], d }).id });
    P.addFeature(part, 'extrude', { sketch: sk({ kind: 'base', name: 'top' }, 10), op: 'add', end: 'blind', depth: 10 });
    const a = sk(at(10), 10), b = sk(at(30), 20);
    P.addFeature(part, 'loft', { op: 'add', sections: [{ sketch: a }, { sketch: b }] });
    return JSON.stringify(part);
  });
  await select('loft');
  await page.waitForSelector('[data-props] [data-loft-cond="startCond"]');
  await page.selectOption('[data-props] [data-loft-cond="startCond"]', 'tangent'); await settle();
  const vt = (await res('loft')).volume;
  await page.selectOption('[data-props] [data-loft-cond="startCond"]', 'curvature'); await settle();
  r = await res('loft');
  const m = await pc(() => { const e = document.querySelector('[data-props] [data-loft-measure="start"]'); return e ? { angle: +e.dataset.angle, dk: +e.dataset.dk, text: e.textContent } : null; });
  ok(r.status === 'ok' && r.f.startCond.kind === 'curvature' && Math.abs(r.volume - vt) > 1, `Curvature to the faces builds (${r.status} ${r.message}, ${r.volume?.toFixed(1)} mm³, tangent was ${vt?.toFixed(1)})`);
  ok(m && m.angle < 0.1 && m.dk < 0.001, `the panel shows the measures: ${m?.text}`);
  await pc(() => window.partcraft.view.view('front')); await pc(() => window.partcraft.view.fit());
  await shot('mw1662-curvature');
  await undo(); ok((await res('loft')).f.startCond.kind === 'tangent', 'Ctrl+Z: back to Tangent in one step');
  await redo(); ok((await res('loft')).f.startCond.kind === 'curvature', 'Ctrl+Y: Curvature again');

  }
  if (want('step')) {
  console.log('\n== closed loft: STEP, save and reload');
  await open(() => {
    const { P, S } = window.partcraft, part = P.newPart('Ring');
    const ids = [['front', 40], ['right', 40], ['front', -40], ['right', -40]].map(([name, x]) => { const s = S.newSketch(); S.addCircle(s, [x, 0], 10); return P.addFeature(part, 'sketch', { plane: { kind: 'base', name }, sketch: s }).id; });
    P.addFeature(part, 'loft', { op: 'add', sections: ids.map((sketch) => ({ sketch })), closed: true });
    return JSON.stringify(part);
  });
  const torus = 2 * PI * PI * 40 * 100;
  const st = await step('mw1662-ring'); at('step');
  ok(st.shells === 1 && st.faces === 8, `STEP: one closed shell of the ring's faces ${JSON.stringify(st)}`);
  fs.writeFileSync(path.join(args.out, 'mw1662-ring.partcraft.json'), await pc(() => window.partcraft.P.toJSON(window.partcraft.part)));
  }
  if (want('reload')) {
  console.log('\n== the saved ring, opened in a fresh page');
  const saved = fs.readFileSync(path.join(args.out, 'mw1662-ring.partcraft.json'), 'utf8');
  await pc((t) => window.partcraft.openText(t, 'Ring.partcraft.json'), saved); await built();
  const r2 = await res('loft'), torus = 2 * PI * PI * 40 * 100;
  ok(r2.status === 'ok' && r2.f.closed === true && nearRel(r2.volume, torus, 0.01), `saved, loaded again, opened: the same ring ${r2.volume?.toFixed(1)}`);
  }
  if (want('ring')) {
  console.log('\n== closed loft');
  await open(() => {
    const { P, S } = window.partcraft, part = P.newPart('Ring');
    const ids = [['front', 40], ['right', 40], ['front', -40], ['right', -40]].map(([name, x]) => { const s = S.newSketch(); S.addCircle(s, [x, 0], 10); return P.addFeature(part, 'sketch', { plane: { kind: 'base', name }, sketch: s }).id; });
    P.addFeature(part, 'loft', { op: 'add', ruled: true, sections: ids.map((sketch) => ({ sketch })) });
    return JSON.stringify(part);
  });
  await select('loft');
  await page.waitForSelector('[data-props] [data-loft-closed]');
  const openV = (await res('loft')).volume;
  await page.locator('[data-props] [data-loft-closed] input').check(); await settle();
  r = await res('loft');
  const torus = 4 * PI * 100 * 40;   // straight sides: four bands
  ok(r.status === 'ok' && r.f.closed === true && nearRel(r.volume, torus, 0.01), `Closed: a ring, ${r.volume?.toFixed(1)} mm³ against the four bands ${torus.toFixed(1)} (open: ${openV?.toFixed(1)}) ${r.message}`);
  const greyed = await pc(() => ({ a: document.querySelector('[data-props] [data-loft-cond="startCond"]').disabled, b: document.querySelector('[data-props] [data-loft-cond="endCond"]').disabled, why: document.querySelector('[data-props] [data-loft-closed-note]')?.textContent }));
  ok(greyed.a && greyed.b && /ring/.test(greyed.why || ''), `Start and End are greyed with the reason: ${greyed.why}`);
  await pc(() => window.partcraft.view.view('iso')); await pc(() => window.partcraft.view.fit());
  await shot('mw1662-ring');
  // the part's data changes at once; the rebuild of the open loft between is not waited for
  const closedNow = () => pc(() => window.partcraft.part.features.findLast((x) => x.type === 'loft').closed);
  await pc(() => document.activeElement?.blur()); await page.keyboard.press('Control+z'); ok((await closedNow()) === undefined, 'Ctrl+Z: open again in one step');
  await page.keyboard.press('Control+y'); ok((await closedNow()) === true, 'Ctrl+Y: a ring again');
  ok(h.problems.length === 0, 'no console errors so far' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
  }
  if (want('sweep')) {
  console.log('\n== sweep: profile at the start of a tilted path');
  await open(() => {
    const { P, S } = window.partcraft, part = P.newPart('Carried');
    const a = S.newSketch(); S.addCircle(a, [0, 0], 3);
    const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: a }).id;
    const b = S.newSketch(); S.addLine(b, [50, 10], [80, 50]);
    const s2 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: b }).id;
    P.addFeature(part, 'sweep', { sketch: s1, path: [{ sketch: s2 }], op: 'add' });
    return JSON.stringify(part);
  });
  await select('sweep');
  await page.waitForSelector('[data-props] [data-profile-at]');
  r = await res('sweep');
  ok(r.status !== 'ok', `where drawn, the path elsewhere is refused: ${r.message}`);
  await page.selectOption('[data-props] [data-profile-at]', 'start'); await settle();
  r = await res('sweep');
  ok(r.status === 'ok' && nearRel(r.volume, PI * 9 * 50, 0.001), `At the start of the path: ${r.status} ${r.message} ${r.volume?.toFixed(2)} against ${(PI * 9 * 50).toFixed(2)}`);
  ok(await page.locator('[data-props] [data-profile-turn]').count() === 1, 'Turn (degrees) is offered');
  const x0 = await pc(() => { const p = window.partcraft.regen.mesh.positions; let lo = 1e9; for (let i = 0; i < p.length; i += 3) lo = Math.min(lo, p[i]); return lo; });
  ok(x0 > 47, `the tube starts at the path (smallest x ${x0.toFixed(2)})`);
  await pc(() => window.partcraft.view.view('front')); await pc(() => window.partcraft.view.fit());
  await shot('mw1662-sweep');
  await undo(); ok((await res('sweep')).f.profileAt === undefined, 'Ctrl+Z: where drawn again in one step');
  await redo(); ok((await res('sweep')).f.profileAt === 'start', 'Ctrl+Y');
  const s2 = await step('mw1662-sweep');
  ok(s2.shells === 1, `STEP: one closed shell ${JSON.stringify(s2)}`);
  }
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
