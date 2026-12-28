#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-print-step.mjs — MW.1603: the print check's Download STEP on the lab page: turned like the STL, names and colors kept,
 * a true cylinder, per-body ways, as drawn with no print face, Export > STEP unchanged.
 *   node tools/partcraft-test/browser-print-step.mjs <mesh|krn|dev>
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const engine = process.argv[2] || 'mesh';
const out = path.join(REPO, 'tmp/shots/partcraft-print-step', engine);
fs.mkdirSync(out, { recursive: true });
const h = await startHarness({ state: '/tmp/claude-0/pc-browser-state.json', out, exact: engine === 'dev', width: 1440, height: 900 });
const { page, ctx, ok, pc, built, shot } = h;
const D = 'dialog.pc-dialog ';
const settle = async () => { await built(); await page.waitForTimeout(400); await built(); };
const openCheck = async () => { await page.click('[data-export-menu] > summary'); await page.click('[data-export-menu] [data-cmd="export-print"]'); await page.waitForSelector(D + '[data-print-ok]', { timeout: 90000 }); };
const download = async (click) => { const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 90000 }), click()]); return { name: dl.suggestedFilename(), buf: fs.readFileSync(await dl.path()) }; };
const stlBox = (buf) => { const n = buf.readUInt32LE(80), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let t = 0; t < n; t++) for (let v = 0; v < 3; v++) for (let k = 0; k < 3; k++) { const x = buf.readFloatLE(84 + t * 50 + 12 + v * 12 + k * 4); lo[k] = Math.min(lo[k], x); hi[k] = Math.max(hi[k], x); } return { lo, hi }; };
const stepRead = (text) => pc(async (t) => { const { readStep } = await import('/assets/apps/partcraft/dev/step/read.js'); const s = readStep(new TextEncoder().encode(t)).solids, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const q of s) for (let i = 0; i < q.positions.length; i++) { const k = i % 3; lo[k] = Math.min(lo[k], q.positions[i]); hi[k] = Math.max(hi[k], q.positions[i]); } return { lo, hi, solids: s.length }; }, text);
const same = (a, b) => ['lo', 'hi'].every((k) => [0, 1, 2].every((i) => Math.abs(a[k][i] - b[k][i]) <= 0.01));
const fmt = (b) => b.lo.map((v) => +v.toFixed(3)) + ' … ' + b.hi.map((v) => +v.toFixed(3));
const open = async (text, name) => { await pc(() => window.partcraft.selectFeature(null)); await pc(([t, n]) => window.partcraft.openText(t, n), [text, name]); await settle(); };

/** 40 × 60 × 30 with a hole; the +X side face is named "Grip face" (a selection set) and colored red. */
const block = () => pc(async () => {
  const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
  const p = P.newPart('Block'), top = { kind: 'base', name: 'top' };
  const a = S.newSketch(); S.addRect(a, [-20, -30], [20, 30]);
  const s0 = P.addFeature(p, 'sketch', { plane: top, sketch: a });
  P.addFeature(p, 'extrude', { sketch: s0.id, depth: 30 });
  const c = S.newSketch(); S.addCircle(c, [5, 8], 6);
  const s1 = P.addFeature(p, 'sketch', { plane: top, sketch: c });
  P.addFeature(p, 'extrude', { sketch: s1.id, depth: 30, op: 'cut', reverse: true });
  return P.toJSON(p);
});
const dress = () => pc(async () => {
  const TR = await import('/assets/apps/partcraft/dev/topo-refs.js'), P = await import('/assets/apps/partcraft/dev/part.js');
  const rg = window.partcraft.regen, f = TR.tables(rg).faces.find((x) => x.type === 'plane' && x.n && x.n[0] > 0.99), part = window.partcraft.part;
  const j = JSON.parse(P.toJSON(part));
  j.selSets = [{ id: 's1', name: 'Grip face', items: [{ k: 'f', ref: TR.refOf('face', f) }] }];
  j.faceColors = [{ name: f.name, at: f.at, color: '#ff0000' }];
  j.annotations = [{ id: 'a1', kind: 'datum', letter: 'A', on: { kind: 'face', ref: TR.refOf('face', f) }, at: [...f.at] }];
  return JSON.stringify(j);
});
const named = () => pc(async () => {
  const F = await import('/assets/apps/partcraft/dev/step-face-names.js'), part = window.partcraft.part, rg = window.partcraft.regen;
  const im = part.features.find((f) => f.faceNames || f.step);
  const stored = JSON.stringify(part.features.map((f) => f.faceNames || (f.step ? [...f.step.matchAll(/ADVANCED_FACE\('([^']*)'/g)].map((m) => m[1]) : null))) + JSON.stringify(part.selSets || []);
  const st = rg.mesh.styles || [], used = new Set(rg.mesh.triStyle || []);
  const TR = await import('/assets/apps/partcraft/dev/topo-refs.js'), tb = TR.tables(rg);
  const pmi = (part.annotations || []).map((a) => ({ kind: a.kind, letter: a.letter, y: a.on?.ref ? TR.find('face', tb, a.on.ref)?.at?.[1] : null, lost: !!a.lost }));
  return { pmi, names: stored, colors: [...used].map((k) => st[k]?.colour).filter(Boolean), all: F.faceNames(part, rg).labels.join(), bbox: rg.stats.bbox };
});

try {
  await ctx.addInitScript((e) => {
    localStorage.setItem('cc-autofocus', 'off');
    const s = JSON.parse(localStorage.getItem('partcraft.settings') || '{}'); s.stepFaces = { names: true, list: false }; delete s.chordTol; localStorage.setItem('partcraft.settings', JSON.stringify(s));
    if (e === 'krn') localStorage.setItem('cc-addons:partcraft', JSON.stringify({ on: { 'exact-solids': true }, off: { print3d: 'user' } }));
  }, engine);
  await h.open();
  if (engine === 'krn') { await page.waitForFunction(() => !!window.ccExactSolids?.on, null, { timeout: 90000 }); }
  await settle();
  await open(await block(), 'Block.partcraft.json');
  await open(await dress(), 'Block.partcraft.json');
  const info = await pc(() => ({ exact: window.partcraft.useExact ?? null, krn: window.partcraft.regen.krn?.method || null, vol: window.partcraft.regen.stats.volume }));
  console.log('  engine ' + engine + ' ' + JSON.stringify(info));

  console.log('\n== no print face chosen: as drawn');
  await openCheck();
  let hint = await page.getAttribute(D + 'button[data-key="step"]', 'title');
  ok(/as drawn/.test(hint || ''), 'STEP button, hint: ' + hint);
  let f = await download(() => page.click(D + 'button[data-key="step"]'));
  let b = await stepRead(f.buf.toString());
  ok(f.name.endsWith('.step') && same(b, { lo: [-20, -30, 0], hi: [20, 30, 30] }), 'as drawn: ' + f.name + ' ' + fmt(b) + ' · ' + (await h.statusText()).trim());

  console.log('\n== Lay it down on a side face, STL and STEP');
  await openCheck(); await page.click(D + '[data-print-lay] > summary'); await page.waitForSelector(D + '[data-lay-list] li');
  const rows = await page.$$eval(D + '[data-lay-list] li', (l) => l.map((x) => x.textContent));
  const i = rows.findIndex((t) => /height 40 mm/.test(t));
  ok(i >= 0, 'a side way in the list: ' + rows[i]);
  ok(/STEP/.test(await page.textContent(D + '[data-print-lay]')), 'the Lay it down words name STEP');
  await page.click(D + `[data-lay-list] li:nth-child(${i + 1}) [data-lay-use]`);
  await page.waitForSelector(D + '[data-print-ok]'); await page.waitForTimeout(800);
  const down = await pc(() => window.partcraft.part.print?.down);
  ok(Math.abs(Math.abs(down?.[0] || 0) - 1) < 1e-6, 'kept way: ' + JSON.stringify(down));
  hint = await page.getAttribute(D + 'button[data-key="step"]', 'title');
  ok(/turned as the part lies/.test(hint || ''), 'hint now: ' + hint);
  await shot('check');
  const stl = await download(() => page.click(D + 'button[data-key="stl"]'));
  const sb = stlBox(stl.buf);
  await openCheck();
  f = await download(() => page.click(D + 'button[data-key="step"]'));
  const text = f.buf.toString(); fs.writeFileSync(path.join(out, 'laid.step'), text);
  b = await stepRead(text);
  ok(same(b, sb) && Math.abs(b.lo[2]) < 1e-6, 'STEP box = STL box, Z from 0: ' + fmt(b) + ' / ' + fmt(sb));
  ok((text.match(/CYLINDRICAL_SURFACE\(/g) || []).length >= 1 && !/FACETED_BREP/.test(text), 'the hole is a true cylinder');
  ok(/DATUM\(/.test(text), 'the file holds the datum');
  ok(/ADVANCED_FACE\('Grip face'/.test(text) && /COLOUR_RGB\('',1\.,0\.,0\.\)/.test(text), 'the file holds the name and the red');
  const line = (await h.statusText()).trim();
  ok(/Turned as the part lies/.test(line), 'status: ' + line);

  console.log('\n== Export > STEP is as before: as drawn');
  await page.click('[data-export-menu] > summary');
  let got = false;
  const ex = download(async () => {
    await page.click('[data-export-menu] [data-cmd="export-step"]');
    for (let k = 0; k < 6 && !got; k++) { const d = await page.waitForSelector(D + 'button.is-primary', { timeout: 15000 }).catch(() => null); if (!d) continue; await d.click().catch(() => {}); await page.waitForTimeout(500); }
  }).then((x) => { got = true; return x; });
  const e = await ex, eb = await stepRead(e.buf.toString());
  ok(same(eb, { lo: [-20, -30, 0], hi: [20, 30, 30] }), 'Export STEP: ' + fmt(eb));

  console.log('\n== reopen the turned STEP');
  await page.setInputFiles('[data-file]', path.join(out, 'laid.step'));
  await page.waitForSelector('[data-step-facts], dialog.pc-dialog', { timeout: 90000 }).catch(() => {});
  const keys = await pc(() => [...document.querySelectorAll('dialog.pc-dialog button[data-key]')].map((x) => x.dataset.key));
  if (keys.length) await page.click(keys.includes('new') ? D + 'button[data-key="new"]' : D + 'button.is-primary');
  await page.waitForFunction(() => window.partcraft.part.features.some((x) => x.type === 'import'), null, { timeout: 120000 });
  console.log('  ' + (await h.statusText()).trim() + ' · features ' + await pc(() => window.partcraft.part.features.map((x) => x.type).join()));
  await settle();
  if (engine === 'mesh') await page.waitForFunction(() => (window.partcraft.part.annotations || []).length > 0, null, { timeout: 60000 }).catch(() => {});
  const r = await named();
  // opened files are Y up again: file Z is the part's Y
  const box = { lo: [r.bbox.min[0], -r.bbox.max[2], r.bbox.min[1]], hi: [r.bbox.max[0], -r.bbox.min[2], r.bbox.max[1]] };
  ok(same(box, sb), 'reopened (' + keys.join('/') + '): same box ' + fmt(box));
  ok(/Grip face/.test(r.names + r.all), 'the face keeps its name: ' + (r.names || r.all).slice(0, 200));
  // With Exact Solids on or the developer kernel, PartCraft's STEP reader keeps no face colors (and the developer kernel's no
  // tolerances), as drawn or turned (seen 2026-12-25): the file holds them (checked above); the default kernel reads both back.
  if (engine === 'mesh') {
    ok(r.colors.some((c) => /ff0000/i.test(String(c))), 'and its color: ' + JSON.stringify(r.colors));
    ok(r.pmi.some((a) => a.kind === 'datum' && a.letter === 'A' && !a.lost && Math.abs(a.y - (down[0] < 0 ? 40 : 0)) < 1e-3), 'and the datum, on the named face where the turn took it (height ' + (down[0] < 0 ? 40 : 0) + '): ' + JSON.stringify(r.pmi));
  } else console.log('  note reopened on this kernel, colors ' + JSON.stringify(r.colors) + ', tolerances ' + JSON.stringify(r.pmi));
  await shot('reopened');

  console.log('\n== two bodies, a way each');
  const two = await pc(async (t) => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
    const p = P.readPart(JSON.parse(t));
    const a = S.newSketch(); S.addRect(a, [50, -2], [54, 2]);
    const s = P.addFeature(p, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: a });
    P.addFeature(p, 'extrude', { sketch: s.id, depth: 50, op: 'new' });
    return P.toJSON(p);
  }, await block());
  if (engine !== 'mesh') {
    await open(two, 'Two.partcraft.json');
    const ids = await pc(() => (window.partcraft.regen.bodies || []).map((x) => x.id));
    ok(ids.length === 2, 'two bodies: ' + ids);
    await open(JSON.stringify({ ...JSON.parse(two), print: { bodies: { [ids[0]]: { down: [1, 0, 0] }, [ids[1]]: { down: [0, 0, -1] } } } }), 'Two.partcraft.json');
    await openCheck();
    const mf = await download(() => page.click(D + 'button[data-key="3mf"]').then(async () => { await page.waitForSelector(D + 'button.is-primary', { timeout: 5000 }).then((x) => x.click()).catch(() => {}); }));
    ok(mf.name.endsWith('.3mf'), '3MF from the same check: ' + mf.name);
    await openCheck();
    f = await download(() => page.click(D + 'button[data-key="step"]'));
    b = await stepRead(f.buf.toString());
    const want = await pc(async () => {
      const PB = await import('/assets/apps/partcraft/dev/print-bodies.js'), rg = window.partcraft.regen;
      const r = PB.arrangeBodies(rg.mesh, rg.faceBody, { ways: PB.bodyWays(window.partcraft.part) });
      const P2 = r.mesh.positions, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (let i = 0; i < P2.length; i += 3) { const q = [P2[i], -P2[i + 2], P2[i + 1]]; for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[k]); hi[k] = Math.max(hi[k], q[k]); } }
      return { lo, hi };
    });
    ok(b.solids === 2 && same(b, want) && Math.abs(b.lo[2]) < 1e-6, `two solids, placed as the 3MF places them: ${b.solids} ${fmt(b)} / ${fmt(want)} · ${(await h.statusText()).trim()}`);
    await shot('two');
  }
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join('; ') : ''));
} catch (e) { await h.failed(e); }
await h.finish();
