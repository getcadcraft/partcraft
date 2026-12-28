#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-tool-groove.mjs — MW.1530: the Tool groove step in https://getcadcraft.com/lab/partcraft with Exact Solids on.
 *
 *   node tools/partcraft-test/browser-tool-groove.mjs [--state <file>] [--out <dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { startHarness, cliArgs } from './browser-harness.mjs';

const HALF = process.argv.includes('--second') ? 2 : 1;   // two runs: (a)–(g), (i) and then (j), (h), the menu
const h = await startHarness({ ...cliArgs(), exact: false });
const { page, ok, pc, built, shot } = h;
const PI = Math.PI, BLOCK = 100 * 60 * 20;
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const AREA = { flat: 50, ball: PI * 25 / 2, bull: 6 * 5 + 2 * PI + 12 };
const TOOL = { flat: PI * 125, ball: 2 / 3 * PI * 125, bull: PI * 9 * 2 + (PI) * 2 * PI * 3 + 2 / 3 * PI * 8 + PI * 25 * 3 };
const TOOLS = { flat: { kind: 'flat', d: 10 }, ball: { kind: 'ball', d: 10 }, bull: { kind: 'bull', d: 10, cornerR: 2 } };

const state = () => pc(() => {
  const g = window.partcraft.regen, f = window.partcraft.part.features.at(-1), r = g.results.get(f.id);
  return { type: f.type, status: r?.status, message: r?.message || '', volume: g.stats?.volume, bodies: g.bodies?.length, info: r?.info?.toolgroove, krn: g.krn?.fallback || null };
});
/** A fresh page: opening file after file fills the tabs, after which another file is refused. */
const fresh = async () => {
  await h.open();
  await page.waitForFunction(() => !!window.ccExactSolids && window.partcraft.regen.krn, null, { timeout: Number(process.env.PC_NAV_MS) || 90000 });
  await built();
};
const openText = async (json) => {
  await pc(() => window.partcraft.selectFeature(null));
  const last = JSON.parse(json).features.at(-1)?.id;
  await pc(([t, ms]) => Promise.race([window.partcraft.openText(t, 'Groove.partcraft.json'), new Promise((_, no) => setTimeout(() => no(new Error('open did not finish: ' + document.querySelector('dialog[open]')?.textContent)), ms))]), [json, Number(process.env.PC_NAV_MS) || 60000]);
  if (last) await page.waitForFunction((id) => window.partcraft.part.features.at(-1)?.id === id && window.partcraft.regen.results.has(id), last, { timeout: Number(process.env.PC_NAV_MS) || 90000 });
  await built(); await page.waitForTimeout(300);
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); });
};
/** A block 100 × 60 × 20 and the named path on a plane at its top (or none), then one Tool groove step. */
const make = (spec) => pc((s) => {
  const { P, S } = window.partcraft, part = P.newPart('Groove');
  if (s.block !== false) {
    const sk = S.newSketch(); S.addRect(sk, [0, 0], [100, 60]);
    const a = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
    P.addFeature(part, 'extrude', { sketch: a.id, depth: 20, op: 'add' });
  }
  let path = [];
  if (s.draw) {
    const pl = P.addFeature(part, 'plane', { mode: 'offset', planes: [{ kind: 'base', name: 'top' }], d: 20 });
    const sk = S.newSketch();
    if (s.draw === 'line') S.addLine(sk, [25, 30], [75, 30]);
    if (s.draw === 'arc') S.addArc(sk, [20, 10], [50, 10], [20, 40]);
    if (s.draw === 'spline') S.addSpline(sk, [[20, 25], [40, 35], [60, 25], [80, 30]]);
    path = [{ sketch: P.addFeature(part, 'sketch', { plane: { kind: 'ref', feature: pl.id }, sketch: sk }).id }];
  }
  P.addFeature(part, 'toolgroove', { path, depth: 5, ...s.props });
  return JSON.stringify(part);
}, spec);
const run = async (spec) => { await openText(await make(spec)); return state(); };

let r;
const switchOn = async () => {
  console.log('\n== switching Exact Solids on');
  await page.click('[data-kernel]');
  await page.getByRole('menuitem', { name: /Exact Solids/ }).or(page.locator('button, a, li', { hasText: /^\s*Exact Solids\s*$/ })).first().click();
  await page.waitForFunction(() => !!window.ccExactSolids && window.partcraft.regen.krn, null, { timeout: Number(process.env.PC_NAV_MS) || 90000 });
  await built();

};

const ROUND = process.argv.find((v) => v.startsWith('--round='))?.split('=')[1] || null;   // the operation's tool for (h)

try {
  if (process.argv.includes('--overlap')) {
  await switchOn();
  console.log('\n== passes of a ball-end and a bull-nose tool that overlap, 5 deep (volumes sampled from the tool profile)');
  const chain = (pts) => pts.slice(1).map((b, i) => ({ k: 'line', a: [...pts[i], 15], b: [...b, 15] }));
  const two = [[20, 20], [60, 20], [60, 24], [20, 24]], three = [[20, 20], [60, 20], [60, 28], [20, 28], [20, 36], [60, 36]];
  for (const [name, pts, k, want] of [['two passes 4 apart', two, 'ball', 2764.25], ['two passes 4 apart', two, 'bull', 3291.17], ['three passes 8 apart', three, 'ball', 5228.72], ['three passes 8 apart', three, 'bull', 6209.35]].filter((c) => !process.env.ONLY || c[2] === process.env.ONLY)) {
    const t0 = Date.now();
    r = await run({ props: { tool: TOOLS[k], op: 'cut', depth: 0, path: [], moves: chain(pts) } });
    ok(r.status === 'ok' && r.bodies === 1 && near(BLOCK - r.volume, want, want * 0.001), `${k}, ${name}: removed ${(BLOCK - r.volume).toFixed(2)}, sampled ${want} ${r.message} (${Date.now() - t0} ms)`);
    await shot(`groove-overlap-${k}-${pts.length}`);
  }
  } else if (process.argv.includes('--extra')) {
  await switchOn();
  const L = (z) => [{ k: 'line', a: [25, 30, z], b: [75, 30, z] }];
  console.log('\n== Join and Intersect');
  // the tool from 15 up to 25 (shank given): half in the block, half above it
  const whole = TOOL.flat * 2 + 50 * AREA.flat * 2;
  r = await run({ props: { tool: TOOLS.flat, op: 'add', depth: 0, shank: 10, path: [], moves: L(15) } });
  ok(r.status === 'ok' && r.bodies === 1 && near(r.volume, BLOCK + whole / 2, 0.01), `join: ${r.status} ${r.message} ${r.volume} (${BLOCK + whole / 2})`);
  r = await run({ props: { tool: TOOLS.flat, op: 'intersect', depth: 0, shank: 5, path: [], moves: L(15) } });
  ok(r.status === 'ok' && near(r.volume, whole / 2, 0.01), `intersect: ${r.status} ${r.message} ${r.volume} (${whole / 2})`);
  console.log('\n== a tool picked from the tool list on the card');
  await openText(await (async () => {
    const json = await make({ draw: 'line', props: { tool: TOOLS.flat, op: 'cut' } });
    return pc(async (t) => {
      const C = await import('/assets/apps/partcraft/dev/cam.js'), part = JSON.parse(t), st = C.newStudy();
      st.tools = st.tools.filter((x) => x.kind === 'ball').slice(0, 1);
      if (!st.tools.length) return t;
      part.studies = { ...(part.studies || {}), manufacture: st };
      return JSON.stringify(part);
    }, json);
  })());
  await pc(() => window.partcraft.selectFeature(window.partcraft.part.features.at(-1).id));
  await page.waitForTimeout(500);
  const picks = await pc(() => [...(document.querySelector('[data-groove-table]')?.options || [])].map((o) => o.value));
  if (picks.length > 1) {
    await page.locator('[data-groove-table]').selectOption(picks[1]);
    await built(); await page.waitForTimeout(500);
    const tl = await pc(() => window.partcraft.part.features.at(-1).tool);
    r = await state();
    ok(tl.kind === 'ball' && r.status === 'ok', `picked from the table: ${JSON.stringify(tl)} ${r.status} ${r.message}`);
  } else ok(false, 'no tool list on the card: ' + JSON.stringify(picks));
  console.log('\n== a tilted setup frame');
  const c = Math.cos(PI / 6), sn = Math.sin(PI / 6);
  r = await run({ block: false, props: { tool: TOOLS.flat, op: 'new', depth: 0, shank: 5, path: [], moves: L(0), frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, sn, -c], z: [0, c, sn] } } });
  ok(r.status === 'ok' && near(r.volume, PI * 125 + 50 * 50, 0.01), `tilted: ${r.status} ${r.message} ${r.volume}`);
  console.log('\n== Stop while a long groove builds');
  const zig = [];
  for (let k = 0; k < 150; k++) zig.push({ k: 'line', a: [k % 2 ? 60 : 20, 2 * k, 15], b: [k % 2 ? 20 : 60, 2 * k, 15] }, { k: 'line', a: [k % 2 ? 20 : 60, 2 * k, 15], b: [k % 2 ? 20 : 60, 2 * k + 2, 15] });
  const json = await make({ block: false, props: { tool: { kind: 'flat', d: 4 }, op: 'new', depth: 0, path: [], moves: zig } });
  const t0 = Date.now();
  await pc((t) => { window.partcraft.selectFeature(null); window.partcraft.openText(t, 'Long.partcraft.json'); }, json);
  const shown = await page.waitForSelector('[data-stop-build]:not([hidden])', { timeout: 20000 }).then(() => true).catch(() => false);
  if (shown) {
    await shot('groove-stop');
    const t1 = Date.now();
    await page.click('[data-stop-build]');
    await page.waitForFunction(() => document.querySelector('[data-stop-build]')?.hidden, null, { timeout: 30000 });
    ok(true, `Stop shown after ${t1 - t0} ms and worked in ${Date.now() - t1} ms`);
    await shot('groove-stopped');
  } else ok(false, `Stop was not shown (${Date.now() - t0} ms)`);
  } else if (HALF === 1) {
  console.log('\n== without Exact Solids');
  await openText(await make({ draw: 'line', props: { tool: TOOLS.flat } }));
  r = await state();
  ok(r.status === 'skipped' && /Exact Solids/.test(r.message), `add-on off: ${r.status} "${r.message}"`);
  await switchOn();

  console.log('\n== (a)(b)(c) a 50 mm line, 5 mm deep');
  for (const k of ['flat', 'ball', 'bull']) {
    r = await run({ draw: 'line', props: { tool: TOOLS[k], op: 'cut' } });
    const want = TOOL[k] + 50 * AREA[k];
    ok(r.status === 'ok' && !r.krn && near(BLOCK - r.volume, want, 0.01), `${k}: removed ${(BLOCK - r.volume).toFixed(3)}, by hand ${want.toFixed(3)} ${r.message}`);
    const faces = await pc(() => window.partcraft.regen.faces.map((f) => ({ type: f.type, r: f.cyl?.r ?? f.radius ?? f.sphere?.r ?? null })));
    const kinds = faces.map((f) => f.type).join();
    console.log('    faces: ' + faces.map((f) => f.type + (f.r ? ' r' + f.r : '')).join(', '));
    ok(k === 'ball' ? /cylinder/.test(kinds) && /sphere/.test(kinds) : /cylinder/.test(kinds), `${k}: true round faces`);
    await shot('groove-line-' + k);
  }
  console.log('\n== the card');
  await pc(() => window.partcraft.selectFeature(window.partcraft.part.features.at(-1).id));
  await page.waitForTimeout(500);
  const card = await pc(() => ({ kind: document.querySelector('[data-groove="kind"]')?.value, path: !!document.querySelector('[data-groove-path]'), d: document.querySelector('[data-groove="d"]')?.value }));
  ok(card.kind === 'bull' && card.path && Number(card.d) === 10, 'the step card: ' + JSON.stringify(card));
  await page.locator('[data-groove="kind"]').selectOption('flat');
  await built(); await page.waitForTimeout(500);
  r = await state();
  ok(r.status === 'ok' && near(BLOCK - r.volume, TOOL.flat + 2500, 0.01), `changed to a flat mill on the card: ${(BLOCK - r.volume).toFixed(3)}`);
  await shot('groove-card');

  console.log('\n== (d) a level quarter arc of radius 30');
  r = await run({ draw: 'arc', props: { tool: TOOLS.flat, op: 'cut' } });
  ok(r.status === 'ok' && near(BLOCK - r.volume, PI * 125 + PI / 2 * 30 * 50, 0.01), `removed ${(BLOCK - r.volume).toFixed(3)} (2748.894) ${r.message}`);
  await shot('groove-arc');
  console.log('\n== (e) ramps from 0 to 5 deep over 50 mm');
  for (const [k, sampled] of [['flat', 1642.69], ['ball', 972.55]]) {
    r = await run({ props: { tool: TOOLS[k], op: 'cut', depth: 0, path: [], moves: [{ k: 'line', a: [25, 30, 20], b: [75, 30, 15] }] } });
    ok(r.status === 'ok' && near(BLOCK - r.volume, sampled, sampled * 0.001), `${k} ramp: removed ${(BLOCK - r.volume).toFixed(3)}, sampled ${sampled} ${r.message}`);
    await shot('groove-ramp-' + k);
  }
  console.log('\n== (f) a spline in a sketch, and a rising 3D sketch spline');
  r = await run({ draw: 'spline', props: { tool: TOOLS.flat, op: 'cut' } });
  ok(r.status === 'ok' && BLOCK - r.volume > 2500 && r.info?.fit === 0.001, `sketch spline: ${r.status} ${r.message} removed ${(BLOCK - r.volume).toFixed(1)}, fit ${r.info?.fit}`);
  await pc(() => window.partcraft.selectFeature(window.partcraft.part.features.at(-1).id));
  await page.waitForTimeout(500);
  ok(await pc(() => /0\.001 mm/.test(document.querySelector('[data-groove-fit]')?.textContent || '')), 'the card states the 0.001 mm fit');
  await shot('groove-spline');
  const space = await pc(() => {
    const { P } = window.partcraft, part = P.newPart('Space');
    const sk3 = { points: [{ id: 'P1', x: 0, y: 0, z: 0 }, { id: 'P2', x: 20, y: 3, z: 12 }, { id: 'P3', x: 40, y: 8, z: -6 }, { id: 'P4', x: 60, y: 14, z: 0 }], lines: [], splines: [{ id: 'S1', pts: ['P1', 'P2', 'P3', 'P4'], degree: 3 }], constraints: [] };
    let f3;
    try { f3 = P.addFeature(part, 'sketch3d', { sketch3d: sk3 }); } catch (e) { return { error: e.message }; }
    P.addFeature(part, 'toolgroove', { path: [{ sketch: f3.id }], tool: { kind: 'ball', d: 10 }, depth: 0, op: 'new' });
    return { json: JSON.stringify(part) };
  });
  if (space.json) {
    await openText(space.json);
    r = await state();
    ok(r.status === 'ok' && r.bodies === 1 && r.volume > 2000, `3D sketch spline that rises: ${r.status} ${r.message} volume ${r.volume}`);
    await shot('groove-3dspline');
  } else ok(false, '3D sketch: ' + space.error);
  console.log('\n== (g) a figure eight and a path that turns back');
  const eight = [[20, 15], [40, 45], [60, 45], [60, 15], [40, 15], [20, 45], [20, 15]];
  r = await run({ props: { tool: TOOLS.flat, op: 'cut', depth: 0, path: [], moves: eight.slice(1).map((b, i) => ({ k: 'line', a: [...eight[i], 15], b: [...b, 15] })) } });
  ok(r.status === 'ok' && r.bodies === 1 && BLOCK - r.volume > 6000, `figure eight: ${r.status} ${r.message} removed ${(BLOCK - r.volume).toFixed(1)}`);
  await shot('groove-eight');
  r = await run({ props: { tool: TOOLS.ball, op: 'cut', depth: 0, path: [], moves: [{ k: 'line', a: [20, 30, 15], b: [70, 30, 15] }, { k: 'line', a: [70, 30, 15], b: [30, 30, 15] }] } });
  ok(r.status === 'ok' && near(BLOCK - r.volume, TOOL.ball + 50 * AREA.ball, 0.01), `turning back: ${r.status} ${r.message}`);
  console.log('\n== (i) a plain ball of 8 mm along a polyline in space, New body');
  r = await run({ block: false, props: { tool: { kind: 'sphere', d: 8 }, op: 'new', depth: 0, path: [], moves: [{ k: 'line', a: [0, 0, 0], b: [30, 0, 0] }, { k: 'line', a: [30, 0, 0], b: [30, 30, 10] }] } });
  ok(r.status === 'ok' && r.bodies === 1 && near(r.volume, 3347.268, 0.05), `round tube: ${r.status} ${r.message} volume ${r.volume}`);
  await shot('groove-tube');

  } else {
  if (!await pc(() => !!window.ccExactSolids)) await switchOn();
  if (!process.argv.includes('--from-op')) {
  console.log('\n== (j) save, reopen, export STEP, open it again');
  await fresh();
  await openText(await make({ draw: 'line', props: { tool: TOOLS.bull, op: 'cut' } }));
  const v0 = (await state()).volume;
  const saved = await pc(() => JSON.stringify(window.partcraft.part));
  await openText(saved);
  r = await state();
  ok(r.status === 'ok' && near(r.volume, v0, 1e-6), `reopened: same volume ${r.volume}`);
  await openText(await make({ draw: 'line', props: { tool: TOOLS.bull, op: 'cut' } }));
  const vStep = (await state()).volume;
  await page.click('[data-export-menu] summary, [data-export-menu] > button, [data-export-menu]');
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('[data-export-menu] [data-cmd="export-step"]')]);
  const stepFile = path.join(h.OUT, 'groove.step');
  await dl.saveAs(stepFile);
  await fresh();
  await openText(await pc(() => JSON.stringify(window.partcraft.P.newPart('Back'))));
  await page.setInputFiles('input[data-file]', stepFile);
  await page.getByRole('button', { name: 'Open as a body' }).click({ timeout: 60000 });
  await page.waitForFunction(() => window.partcraft.part.features.some((f) => f.type === 'import') && window.partcraft.regen.stats?.volume > 0, null, { timeout: Number(process.env.PC_NAV_MS) || 90000 });
  await built(); await page.waitForTimeout(800);
  r = await state();
  ok((r.bodies ?? 1) === 1 && near(r.volume, vStep, vStep * 0.001), `the STEP file opens again as one closed solid (volume within 0.1 %): ${r.bodies} body, ${r.volume} (${vStep}) ${r.message}`);
  await shot('groove-step-back');

  await fresh();
  await openText(await make({ draw: 'line', props: { tool: TOOLS.ball, op: 'cut' } }));
  await page.click('[data-export-menu] summary, [data-export-menu] > button, [data-export-menu]');
  const [dl2] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('[data-export-menu] [data-cmd="export-step"]')]);
  const ballFile = path.join(h.OUT, 'groove-ball.step');
  await dl2.saveAs(ballFile);
  const ballText = fs.readFileSync(ballFile, 'utf8');
  ok(/CYLINDRICAL_SURFACE/.test(ballText) && /SPHERICAL_SURFACE/.test(ballText), 'a ball groove is written with its true cylinder and spheres');

  }
  if (!process.argv.includes('--menu')) {
  console.log(`\n== (h) a ${process.argv.includes('--pocket') ? 'Pocket' : 'Contour'} operation, then Groove as a body`);
  await fresh();
  await openText(await pc(() => {
    const { P, S } = window.partcraft, part = P.newPart('Plate');
    const a = S.newSketch(); S.addRect(a, [0, 0], [100, 60]);
    const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: a });
    P.addFeature(part, 'extrude', { sketch: s1.id, depth: 20, op: 'add' });
    return JSON.stringify(part);
  }));
  const study = await pc(async ([POCKET, ROUND]) => {
    const C = await import('/assets/apps/partcraft/dev/cam.js');
    const { P, S } = window.partcraft;
    const sk = S.newSketch(); S.addRect(sk, [20, 15], ROUND ? [44, 33] : [80, 45]);   // a round tool's passes take the engine long to read: a small pocket
    const pl = P.addFeature(window.partcraft.part, 'plane', { mode: 'offset', planes: [{ kind: 'base', name: 'top' }], d: 20 });
    const s = P.addFeature(window.partcraft.part, 'sketch', { plane: { kind: 'ref', feature: pl.id }, sketch: sk });
    const st = C.newStudy();
    let tool = st.tools.find((t) => t.kind === 'flat' && t.d === 6) || st.tools[0];
    if (ROUND) { tool = st.tools[0]; Object.assign(tool, { kind: ROUND, d: 10, cornerR: ROUND === 'bull' ? 2 : 5 }); }
    const op = C.newOp(POCKET ? 'pocket' : 'contour', { tool: tool.id });
    const D = await import('/assets/apps/partcraft/dev/cam-2d.js');
    op.geo = { ...op.geo, sketch: { id: s.id, loops: [D.loopsOf(sk).loops[0].id], side: { [D.loopsOf(sk).loops[0].id]: 'inside' }, use: {}, depth: null } };
    op.params = { ...op.params, depth: 3 };
    st.ops = [op];
    P.setStudy(window.partcraft.part, 'manufacture', st);
    return { json: JSON.stringify(window.partcraft.part), tool: tool.d };
  }, [process.argv.includes('--pocket'), ROUND]);
  await openText(study.json);
  await h.tool('workspace-manufacture').catch(async () => { await pc(() => window.partcraft.setWorkspace?.('manufacture')); });
  await page.waitForTimeout(800);
  const ws = await pc(async () => {
    const m = await import('/assets/apps/partcraft/dev/ws-manufacture.js');
    for (let i = 0; i < 1500 && (!m._state.result || m._state.busy); i++) await new Promise((res) => setTimeout(res, 100));
    const p = m._state.result?.paths[0];
    return { moves: p?.moves.length, error: p?.error || null };
  });
  console.log('    operation: ' + JSON.stringify(ws));
  if (process.argv.includes('--dump')) {
    fs.writeFileSync(path.join(h.OUT, 'moves.json'), await pc(async () => {
      const m = await import('/assets/apps/partcraft/dev/ws-manufacture.js'), G = await import('/assets/apps/partcraft/dev/toolgroove.js');
      return JSON.stringify(G.movesOfPaths(m._state.result.paths));
    }));
    console.log('    moves in ' + path.join(h.OUT, 'moves.json'));
    await h.finish(); process.exit(0);
  }
  await page.locator('[data-mop]').first().click();
  await page.click('[data-mgroove]', { timeout: Number(process.env.PC_NAV_MS) || 30000 });
  await built(); await page.waitForTimeout(1500);
  r = await state();
  ok(r.type === 'toolgroove' && r.status === 'ok', `Groove as a body: ${r.type} ${r.status} ${r.message} ${JSON.stringify(r.info)}`);
  console.log('    removed ' + (BLOCK - r.volume).toFixed(1));
  // twenty points of the top: cut in the body exactly where the operation's moves bring the tool
  const probe = await pc(async ([d, ROUND]) => {
    const m = await import('/assets/apps/partcraft/dev/ws-manufacture.js'), G = await import('/assets/apps/partcraft/dev/toolgroove.js');
    const f = window.partcraft.part.features.at(-1), R = d / 2, mesh = window.partcraft.regen.mesh, P = mesh.positions, I = mesh.indices;
    const world = (p) => p.map((_, k) => f.frame.o[k] + p[0] * f.frame.x[k] + p[1] * f.frame.y[k] + p[2] * f.frame.z[k]);
    // the height of the body's top surface over (x, z), by casting down on the drawn mesh
    const height = (x, z) => {
      let best = -Infinity;
      for (let i = 0; i < I.length; i += 3) {
        const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3;
        const det = (P[b + 2] - P[c + 2]) * (P[a] - P[c]) + (P[c] - P[b]) * (P[a + 2] - P[c + 2]);
        if (Math.abs(det) < 1e-9) continue;
        const u = ((P[b + 2] - P[c + 2]) * (x - P[c]) + (P[c] - P[b]) * (z - P[c + 2])) / det, v = ((P[c + 2] - P[a + 2]) * (x - P[c]) + (P[a] - P[c]) * (z - P[c + 2])) / det;
        if (u < -1e-9 || v < -1e-9 || u + v > 1 + 1e-9) continue;
        best = Math.max(best, u * P[a + 1] + v * P[b + 1] + (1 - u - v) * P[c + 1]);
      }
      return best;
    };
    const lines = [];
    for (const mv of f.moves) {
      const n = 40;
      for (let i = 0; i <= n; i++) {
        let p;
        if (mv.k === 'line') p = mv.a.map((v, k) => v + (mv.b[k] - v) * i / n);
        else { const a0 = Math.atan2(mv.a[1] - mv.c[1], mv.a[0] - mv.c[0]), rr = Math.hypot(mv.a[0] - mv.c[0], mv.a[1] - mv.c[1]), t = a0 + mv.sweep * i / n; p = [mv.c[0] + rr * Math.cos(t), mv.c[1] + rr * Math.sin(t), mv.a[2] + (mv.b[2] - mv.a[2]) * i / n]; }
        lines.push(world(p));
      }
    }
    void m; void G;
    // ten points on the tool's way (cut to the tool's height there) and ten on a grid (untouched unless the tool passed over)
    const out = [], low = lines.filter((p) => p[1] < 19);
    const spots = [...Array.from({ length: 10 }, (_, k) => low[Math.floor((k + 0.5) * low.length / 10)]).map((p) => [p[0] + 0.31, p[2] + 0.27]),
      ...Array.from({ length: 10 }, (_, k) => [30.3 + (k % 5) * 10.7, -(24.1 + Math.floor(k / 5) * 12.3)])];
    for (const [x, z] of spots) {
      let want = 20;
      const c = ROUND === 'ball' ? R : ROUND === 'bull' ? 2 : 0;
      for (const p of lines) { const q = Math.hypot(p[0] - x, p[2] - z); if (q <= R) want = Math.min(want, p[1] + (c && q > R - c ? c - Math.sqrt(Math.max(0, c * c - (q - R + c) ** 2)) : 0)); }
      out.push({ x, z, want: Math.max(0, want), got: Math.max(0, height(x, z)) });
    }
    return out;
  }, [study.tool, ROUND]);
  const bad = probe.filter((q) => Math.abs(q.got - q.want) > (ROUND ? 0.1 : 0.05));
  ok(bad.length === 0 && probe.some((q) => q.want < 19), `twenty probe points agree with the tool's moves (${probe.filter((q) => q.want < 19).length} in the pocket; off: ${JSON.stringify(bad.slice(0, 4))})`);
  await shot('groove-pocket');
  }

  console.log('\n== the menu entry');
  await fresh();
  await openText(await make({ draw: 'line', props: { tool: TOOLS.flat } }));
  console.log('    buttons: ' + JSON.stringify(await pc(() => [...document.querySelectorAll('[data-cmd="toolgroove"], [data-cmd="sweep"]')].map((b) => b.dataset.cmd + ':' + b.parentElement.className + ':' + !!b.offsetParent))));
  const before = await pc(() => window.partcraft.part.features.length);
  // it sits in the group's drop-down list, beside Sweep
  await pc(() => document.querySelector('.pc-tools [data-cmd="toolgroove"]').click());
  await built(); await page.waitForTimeout(800);
  const added = await state(), count = await pc(() => window.partcraft.part.features.length);
  ok(count === before + 1 && added.type === 'toolgroove', `the Tool groove command adds a step (${count - before}) ${added.status} ${added.message}`);
  await shot('groove-new');

  }
  ok(!h.problems.length, 'no page errors: ' + h.problems.join(' | '));
  await h.finish();
} catch (e) {
  await h.failed(e);
  await h.finish();
}
