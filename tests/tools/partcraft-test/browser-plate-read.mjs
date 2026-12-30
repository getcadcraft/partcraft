#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: public_html/assets/apps/partcraft/dev public_html/assets/scripts public_html/assets/vendor/manifold-3d tools/partcraft-test
/**
 * browser-plate-read.mjs — 0.16 MW.1524 on the lab page: files written by our own writers are opened, Mesh to solid offers the
 * editable plate, and the built part is checked: the STEP and the STL of a plate with holes and a slot, a noisy scan with a poor
 * face, an L, a bent bracket, a stepped block, undo, edits of the pattern and the radius, the assistant tool, the old choices.
 *   node tools/partcraft-test/browser-plate-read.mjs [--state file] [--out dir]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const src = (rel) => pathToFileURL(path.join(DEV, rel)).href;
const args = cliArgs();
if (!process.argv.includes('--out')) args.out = path.join(HERE, '../../tmp/shots/partcraft-plate-read');
const TMP = path.join(args.out, 'files');
fs.mkdirSync(TMP, { recursive: true });

(await import(src('i18n.js'))).init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const P = await import(src('part.js')), K = await import(src('kernel.js')), X = await import(src('export.js')), SE = await import(src('step-exact.js'));
const F = await import(pathToFileURL(path.join(HERE, 'plate-fixtures.mjs')).href);
const { default: Module } = await import(pathToFileURL(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js')).href);
const M = await Module(); M.setup();
const mesh = (part) => { const r = K.regenerate(part, M); return { positions: Float64Array.from(r.mesh.positions), indices: Uint32Array.from(r.mesh.indices) }; };
const stl = (name, m) => fs.writeFileSync(path.join(TMP, name), Buffer.from(X.stlBinary(m, name)));
const brief = F.briefPlate(P);
stl('plate.stl', mesh(brief));
fs.writeFileSync(path.join(TMP, 'plate.step'), SE.stepExact(K.regenerate(brief, M, { checkpoints: false }), 'plate', { segments: 64 }).text);
{ const c = F.briefPlate(P); c.resolution = 32; stl('scan.stl', F.thin(F.noisy(F.dense(F.flip(F.noisy(mesh(c), 0)), 2.6), 0.05), 0.3, 6)); }
const poly = (pts) => [...pts.map(([x, y], i) => ({ id: 'p' + i, type: 'point', x, y })), ...pts.map((_, i) => ({ id: 'l' + i, type: 'line', p1: 'p' + i, p2: 'p' + ((i + 1) % pts.length) }))];
stl('ell.stl', mesh(F.plate(P, { outline: poly([[0, 0], [80, 0], [80, 30], [30, 30], [30, 60], [0, 60]]), thickness: 5, holes: [{ at: [[15, 15]], d: 8 }] })));
const prism = (pts) => { const p = P.newPart('x'); const s = P.addFeature(p, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: { entities: poly(pts), constraints: [] } }); P.addFeature(p, 'extrude', { sketch: s.id, depth: 40 }); return mesh(p); };
stl('bent.stl', prism([[0, 0], [60, 0], [60, 3], [3, 3], [3, 30], [0, 30]]));
stl('stepped.stl', prism([[0, 0], [60, 0], [60, 10], [30, 10], [30, 5], [0, 5]]));
stl('box.stl', mesh(F.plate(P, { outline: F.roundedRect(60, 40, 0), thickness: 20, holes: [{ at: [[-15, 0], [15, 5]], d: 8 }] })));

const h = await startHarness({ ...args, exact: false });
const { page, ok, pc, built, shot } = h;
const opened = async (name) => {
  await pc((t) => window.partcraft.openText(t, 'Plate.partcraft.json'), P.toJSON(P.newPart('Plate')));
  await built();
  await page.selectOption('[data-workspace]', 'design').catch(() => {});
  await page.setInputFiles('[data-file]', path.join(TMP, name));
  await page.waitForSelector('[data-mesh-import]', { timeout: 60000 });
  const scan = await page.$('.pc-dialog button[data-key="scan"]');
  if (name === 'scan.stl') ok(!!scan, 'the open scan is offered to be read');
  await page.click(scan ? '.pc-dialog button[data-key="scan"]' : '.pc-dialog button[data-key="new"]');
  await page.waitForFunction(() => window.partcraft.part.features.length === 1, null, { timeout: 60000 });
  await built();
  await page.waitForTimeout(800);
  while (await page.$('dialog[open]')) { await page.keyboard.press('Escape'); await page.waitForTimeout(400); }   // the app's Open report for a mesh that does not close
  await page.selectOption('[data-workspace]', 'surfaces');
};
const preview = async () => {
  await page.click('.pc-tools [data-cmd="surfaces-mesh"]');
  await page.waitForSelector('[data-mesh-solid], [data-plate]', { timeout: 120000 });
  if (await page.$('[data-mesh-solid]')) await page.click('.pc-dialog button[data-key="plate"]');
  await page.waitForSelector('[data-plate]', { timeout: 120000 });
  return page.$eval('[data-plate]', (d) => ({ plate: d.dataset.plate, lines: [...d.querySelectorAll('[data-plate-report] li')].map((l) => l.textContent) }));
};
const close = async () => { await page.click('.pc-dialog button[data-key="cancel"]'); await page.waitForSelector('[data-plate]', { state: 'detached' }); };
const make = async () => {
  await page.click('.pc-dialog button[data-key="make"]');
  await page.waitForFunction(() => window.partcraft.part.features.length > 1, null, { timeout: 60000 });
  await built();
};
const state = () => pc(() => {
  const p = window.partcraft.part, r = window.partcraft.regen, f = p.features;
  const sk = f.find((x) => x.type === 'sketch')?.sketch;
  return {
    types: f.map((x) => x.type).join(), ref: f[0].reference === true, hidden: p.bodyInfo?.[f[0].id]?.hidden === true,
    ents: sk ? ['line', 'arc', 'circle'].map((t) => sk.entities.filter((e) => e.type === t).length).join() : '',
    depth: f.find((x) => x.type === 'extrude')?.depth, check: f.find((x) => x.type === 'extrude')?.plateCheck,
    holes: f.filter((x) => x.type === 'hole').map((x) => x.kind + ':' + x.d), lp: f.filter((x) => x.type === 'lpattern').map((x) => [x.count, x.count2, Math.abs(x.spacing), Math.abs(x.spacing2 || 0)]), cp: f.filter((x) => x.type === 'cpattern').map((x) => [x.count, x.angle]),
    vol: r.stats.volume, bodies: r.stats.bodies, bad: [...r.results.values()].filter((x) => x.status !== 'ok').map((x) => x.message),
  };
});
const isBrief = (s, label) => {
  ok(s.types.startsWith('import,sketch,extrude') && s.ref && s.hidden, label + ': sketch and extrude after the opened body, which is a hidden reference body (' + s.types + ')');
  ok(s.ents === '6,6,0' && s.depth === 6, label + ': outline 4 lines and 4 arcs plus the slot (' + s.ents + '), extrude ' + s.depth);
  ok(s.holes.length === 2 && s.lp.length === 1 && s.cp.length === 1, label + ': holes ' + s.holes.join(' ') + ', one grid and one circular pattern');
  ok(s.lp[0] && [s.lp[0][0], s.lp[0][1]].sort().join() === '3,4' && Math.abs(s.lp[0][2] - 25) < 0.06 && Math.abs(s.lp[0][3] - 25) < 0.06 && s.cp[0]?.[0] === 6 && s.cp[0]?.[1] === 360, label + ': grid of 12 at 25, circle of 6 (' + JSON.stringify([s.lp, s.cp]) + ')');
  ok(!s.bad.length && s.bodies === 1, label + ': rebuilds as one body (' + s.bad.join('; ') + ')');
};

try {
  console.log('\n== an editable plate');
  await page.addInitScript(() => { try { localStorage.removeItem('cc-workspace'); localStorage.removeItem('cc-workspace-app'); } catch { /* no storage */ } });
  await h.open('/lab/partcraft?workspace=standard');
  // Note: the STEP of three holes is one Hole for each size: the brief's two sizes give two Hole features.
  for (const file of ['plate.step', 'plate.stl', 'scan.stl']) {
    console.log('== ' + file);
    await opened(file);
    const v = await preview();
    console.log('  ' + v.lines.join(' | '));
    await shot('preview-' + file.replace('.', '-'));
    ok(v.plate === 'ok', file + ': read as a plate');
    if (v.plate !== 'ok') { await close(); continue; }
    ok(v.lines.some((l) => /Distance of the file/.test(l)), file + ': the distance numbers are shown');
    await make();
    const s = await state();
    isBrief(s, file);
    ok(s.check && s.check.max < (file === 'scan.stl' ? 0.3 : 0.06), file + ': distance stored on the step ' + JSON.stringify(s.check));
    await shot('built-' + file.replace('.', '-'));
    if (file !== 'scan.stl') {
      await page.keyboard.press('Control+z');
      await built();
      const u = await pc(() => ({ n: window.partcraft.part.features.length, ref: window.partcraft.part.features[0].reference === true, vol: window.partcraft.regen.stats.volume }));
      ok(u.n === 1 && !u.ref && u.vol > 0, file + ': one Undo brings back the opened body alone ' + JSON.stringify(u));
      await page.keyboard.press('Control+y');
      await built();
    }
    if (file === 'plate.step') {
      const before = s.vol;
      const e = await pc(async () => {
        const S = await import(new URL('solver.js', document.querySelector('script[type="module"][src*="partcraft/dev/"]')?.src || location.origin + '/assets/apps/partcraft/dev/x').href);
        let ok2 = false;
        window.partcraft.commit('edit plate', () => {
          const f = window.partcraft.part.features, lp = f.find((x) => x.type === 'lpattern'), sk = f.find((x) => x.type === 'sketch').sketch;
          lp.spacing = Math.sign(lp.spacing) * 30;
          sk.constraints.find((k) => k.type === 'radius' && Math.abs(k.value - 10) < 0.01).value = 12;
          ok2 = S.solveSketch(sk).ok;
        });
        await window.partcraft.built();
        const p = window.partcraft.part, sk = p.features.find((x) => x.type === 'sketch').sketch;
        const radii = sk.entities.filter((x) => x.type === 'arc').map((a) => { const g = (id) => sk.entities.find((q) => q.id === id); return +Math.hypot(g(a.s).x - g(a.c).x, g(a.s).y - g(a.c).y).toFixed(3); });
        return { ok2, radii, vol: window.partcraft.regen.stats.volume, bad: [...window.partcraft.regen.results.values()].filter((x) => x.status !== 'ok').length };
      });
      ok(e.ok2 && !e.bad && e.vol < before && e.radii.filter((r) => Math.abs(r - 12) < 0.01).length === 4, 'grid step 30 and corner radius 12: the part rebuilds with them ' + JSON.stringify(e));
      await shot('edited');
    }
  }

  console.log('== an L with one hole');
  await opened('ell.stl');
  let v = await preview();
  ok(v.plate === 'ok', 'L: read ' + v.lines.join(' | '));
  if (v.plate === 'ok') { await make(); const s = await state(); ok(s.ents === '6,0,0' && s.holes.length === 1 && !s.lp.length && !s.cp.length && !s.bad.length, 'L: built with 6 lines and one hole ' + JSON.stringify([s.ents, s.holes])); await shot('built-ell'); }

  for (const [file, why, words] of [['bent.stl', 'not_flat', /bent/], ['stepped.stl', 'steps', /stepped/]]) {
    await opened(file);
    v = await preview();
    ok(v.plate === why && words.test(v.lines.join(' ')) && !(await page.$('.pc-dialog button[data-key="make"]')), file + ': refused in words: ' + v.lines.join(' '));
    await shot('refused-' + why);
    await close();
  }

  console.log('== the old choices');
  await opened('box.stl');
  await page.click('.pc-tools [data-cmd="surfaces-mesh"]');
  await page.waitForSelector('[data-mesh-solid]', { timeout: 120000 });
  const old = await page.$eval('[data-mesh-solid]', (d) => ({ kind: d.dataset.meshSolid, step: d.dataset.meshSolidStep }));
  const keys = await page.$$eval('.pc-dialog button[data-key]', (b) => b.map((x) => x.dataset.key));
  ok(old.kind === 'features' && ['run', 'step', 'script', 'open', 'plate'].every((k) => keys.includes(k)), 'box with holes: the old choices stand beside the new one ' + JSON.stringify([old, keys]));
  await page.click('.pc-dialog button[data-key="open"]');
  await page.waitForFunction(() => window.partcraft.part.features.some((f) => f.type === 'shape'), null, { timeout: 60000 });
  ok(true, 'Open the script as the part works');

  console.log('== the assistant tool');
  await opened('plate.stl');
  const call = (name, a = {}) => pc(async ({ name, a }) => {
    const r = await window.partcraft.control.handle({ jsonrpc: '2.0', id: Math.floor(performance.now() * 1000), method: 'tools/call', params: { name, arguments: a } }, 'mw1524', { name: 'test', version: '1' });
    const text = r?.result?.content?.[0]?.text; let data = r?.result?.structuredContent; try { data ||= JSON.parse(text); } catch { /* words */ }
    return { isError: !!(r?.error || r?.result?.isError), text: text || r?.error?.message, data };
  }, { name, a });
  await pc(() => window.partcraft.control.configure({ enabled: true, groups: ['read', 'edit'] }));
  const read = await call('plate_from_body');
  ok(!read.isError && read.data?.plate === true && read.data.holes.length === 18 && (await pc(() => window.partcraft.part.features.length)) === 1, 'plate_from_body reads and changes nothing: ' + read.text?.slice(0, 200));
  const done = await call('plate_from_body', { apply: true });
  await built();
  ok(!done.isError && (await state()).holes.length === 2, 'plate_from_body with apply builds: ' + done.text?.slice(0, 160));
  ok(!h.problems.length, 'no console errors ' + h.problems.join(' | '));
} catch (e) { await h.failed(e); }
await h.finish();
