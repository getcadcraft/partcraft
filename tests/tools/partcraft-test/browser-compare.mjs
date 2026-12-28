#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-compare.mjs — 0.14 MW.147 Compare with a file on the page (/lab/partcraft, the mesh kernel that ships). A bracket with
 * two Ø6 holes and rounded corners is exported as STEP and STL; the Views menu's Compare reads them back: the same; a hole
 * made Ø8: not the same, about 1 mm, the hole's wall coloured; a boss shows as only in the open part, and as only in the other
 * file; an STL in inches; a moved STL with Align; closing leaves no trace and the saved part is byte for byte what it was.
 *   node tools/partcraft-test/browser-compare.mjs [--state <file>] [--out <dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { startHarness, cliArgs } from './browser-harness.mjs';

const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
const { page, ok, pc, built, near, shot, F } = h;
// the shell's hardware report is rate limited when many checks run in a day: not part of what is checked here
await page.route('**/api/v1/hardware', (r) => r.fulfill({ status: 204 }));
const DEV = '../../public_html/assets/apps/partcraft/dev/';
const P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js'), MI = await import(DEV + 'meshimport.js');
const menu = (cmd) => page.evaluate((c) => document.querySelector(`[data-cmd="${c}"]`).click(), cmd);
const dl = async (act, name) => {
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), act()]);
  const file = path.join(out, name + '-' + d.suggestedFilename());
  await d.saveAs(file);
  return file;
};

const base = P.newPart('Bracket');
{
  const sk = F.blockSketch(60, 40).sk;
  S.addCircle(sk, [15, 20], 3); S.addCircle(sk, [45, 20], 3);
  const s = P.addFeature(base, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
  P.addFeature(base, 'extrude', { sketch: s.id, depth: 6 });
}
const open = async (part, name = 'Bracket') => { await pc(([t, n]) => window.partcraft.openText(t, n), [JSON.stringify(part), name + '.partcraft.json']); await built(); };
const card = '[data-compare]';
const choose = async (file) => {
  await page.setInputFiles('[data-compare-file]', file);
  await page.waitForFunction((n) => document.querySelector('[data-compare-name]')?.textContent === n && document.querySelector('[data-compare]').dataset.busy === '0', path.basename(file), { timeout: 60000 });
};
// MW.1439: an STL this part exported, chosen after an edit, is compared with that export by itself; this check is about the part as it is
const asNow = async () => { if (await page.$('[data-compare-against]')) await page.selectOption('[data-compare-against]', ''); };
const compare = async () => { await asNow(); await page.click('[data-compare-run]'); await page.waitForSelector('[data-compare-verdict]', { timeout: 60000 }); };
const result = () => pc(() => {
  const r = window.__cmp().result, v = r.view.a;
  let beyond = 0, inside = 0, outside = 0;
  for (const s of v.side) { if (s) beyond++; if (s === -1) inside++; if (s === 1) outside++; }
  return { same: r.same, maxAB: r.dist.maxAB, maxBA: r.dist.maxBA, mean: r.dist.mean, vol: r.diff.volume, over: r.dist.over, onlyA: r.dist.onlyA, onlyB: r.dist.onlyB, beyond, inside, outside, pieces: v.d.length, sizeA: r.a.size, sizeB: r.b.size, facetA: r.facetTolA, facetB: r.facetTolB };
});
const verdictText = () => page.textContent('[data-compare-verdict]');
const notes = () => page.textContent('[data-compare-notes]');
const overlays = () => pc(() => ({ ids: [...window.partcraft.view.overlays.keys()].filter((k) => k.startsWith('compare:')), part: window.partcraft.view.partVisible }));

try {
  await pc(async () => { window.__cmp = () => window.partcraft.compare.state; });
  await open(base);
  // rounded corners: two upright edges
  const uprights = await pc(() => window.partcraft.regen.edges.filter((e) => e.faces.every((n) => n.includes('.side:')) && e.faces[0] !== e.faces[1] && Math.abs(e.at[1] - 3) < 1e-3).slice(0, 2).map((e) => ({ faces: e.faces, at: e.at })));
  P.addFeature(base, 'fillet', { edges: uprights, r: 5 });
  await open(base);
  ok(await pc(() => [...window.partcraft.regen.results.values()].every((r) => r.status === 'ok')), 'the bracket (two Ø6 holes, two rounded corners) builds');
  const saved0 = fs.readFileSync(await dl(() => menu('save'), 'before'));

  console.log('\n== 1. against its own STEP export');
  const stepFile = await dl(() => menu('export-step'), 'bracket');
  const stlFile = await dl(() => menu('export-stl'), 'bracket');
  await menu('view-compare');
  await page.waitForSelector(card);
  ok(await page.getAttribute('[data-cmd="view-compare"]', 'aria-checked') === 'true' && await page.isDisabled('[data-compare-run]'), 'Views › Compare with a file… opens the panel; Compare waits for a file');
  ok(await page.inputValue('[data-compare-tol]') === '0.05' && (await page.inputValue('[data-compare-align]')) === 'off', 'defaults: tolerance 0.05 mm, Align off');
  await choose(stepFile);
  await compare();
  let r = await result();
  ok(r.same && (await verdictText()) === 'The same within 0.05 mm', `verdict: ${await verdictText()} (max ${r.maxAB.toFixed(4)} / ${r.maxBA.toFixed(4)} mm)`);
  ok(Math.abs(r.vol) < 2 && r.beyond === 0, `volume difference ${r.vol.toFixed(4)} mm³; ${r.beyond} of ${r.pieces} pieces coloured as different`);
  ok(/Compared on facets: mine ±[\d.]+ mm, other ±[\d.]+ mm/.test(await notes()), 'the facet line: ' + (await notes()).trim().slice(0, 130));
  let o = await overlays();
  ok(o.ids.length === 2 && o.part === false, 'the coloured part and the see-through other shape are drawn');
  await shot('cmp-1-same');

  console.log('\n== 2. a hole from 6 to 8 mm');
  await pc(() => { const p = window.partcraft; p.commit('Hole 8', () => { const c = p.part.features[0].sketch.entities.filter((e) => e.type === 'circle')[0]; c.r = 4; }); });
  await built();
  ok(/Press Compare again/.test(await page.textContent('[data-compare-note]')) && (await overlays()).ids.length === 0 && (await overlays()).part === true, 'the part changed: the old result leaves the view and the panel says to compare again');
  await compare();
  r = await result();
  const ring = Math.PI * (16 - 9) * 6;
  ok(!r.same && (await verdictText()) === 'Not the same within 0.05 mm', 'verdict: ' + await verdictText());
  ok(near(r.maxAB, 1, 0.03) && near(r.maxBA, 1, 0.03), `largest distance ${r.maxAB.toFixed(4)} / ${r.maxBA.toFixed(4)} mm`);
  ok(near(r.vol, ring, 1), `volume difference ${r.vol.toFixed(3)} mm³, the ring π(4² − 3²)·6 = ${ring.toFixed(3)}`);
  const wall = await pc(() => {
    const v = window.__cmp().result.view.a;
    const holes = new Map();
    for (let t = 0; t < v.d.length; t++) {
      if (!v.side[t]) continue;
      const c = [0, 1, 2].map((k) => (v.positions[t * 9 + k] + v.positions[t * 9 + 3 + k] + v.positions[t * 9 + 6 + k]) / 3);
      holes.set(Math.round(c[0] / 10) * 10, (holes.get(Math.round(c[0] / 10) * 10) || 0) + 1);
    }
    return { at: [...holes.keys()].sort((a, b) => a - b), n: [...holes.values()].reduce((a, b) => a + b, 0) };
  });
  ok(wall.n > 100 && wall.at.every((x) => x === 10 || x === 20), `only the changed hole is coloured (${wall.n} pieces around x ≈ ${wall.at.join(', ')})`);
  await shot('cmp-2-hole');
  await page.click('[data-compare-show="other"]');
  await pc(() => { const v = window.partcraft.view; v.view('top'); v.panBy(0.22, 0); v.zoomBy(0.8); });   // the part clear of the panel
  await page.waitForTimeout(200);
  const screen = (p) => pc((q) => { const v = window.partcraft.view, r0 = v.canvas.getBoundingClientRect(), w = new v.camera.position.constructor(...q).project(v.camera); return [r0.left + (w.x + 1) / 2 * r0.width, r0.top + (1 - w.y) / 2 * r0.height]; }, p);
  const spotAt = await pc(() => {
    const v = window.__cmp().result.view.b;
    for (let t = 0; t < v.d.length; t++) {
      const c = [0, 1, 2].map((k) => (v.positions[t * 9 + k] + v.positions[t * 9 + 3 + k] + v.positions[t * 9 + 6 + k]) / 3);
      if (v.side[t] === 1 && v.d[t] > 0.3 && Math.abs(c[1] - 6) < 1e-6) return c;
    }
    return null;
  });
  let [sx, sy] = await screen(spotAt);
  if (!(await pc(([x, y]) => document.elementFromPoint(x, y)?.tagName === 'CANVAS', [sx, sy]))) {
    await pc(() => window.partcraft.view.panBy(0.1, 0));
    await page.waitForTimeout(150);
    [sx, sy] = await screen(spotAt);
  }
  await page.mouse.click(sx, sy);
  const spot = await page.textContent('[data-compare-spot]');
  ok(/At this spot of the other shape: 0\.\d+ mm .*only in the other file/.test(spot), 'a click on the ring: ' + spot);
  await shot('cmp-2b-other');
  await page.click('[data-compare-show="mine"]');
  ok(await pc(() => { const ov = window.partcraft.view.overlays; return ov.get('compare:mine').visible && !ov.get('compare:other').visible; }), 'Mine hides the other shape');
  const csvFile = await dl(() => page.click('[data-compare-csv]'), 'report');
  const csv = fs.readFileSync(csvFile, 'utf8');
  ok(/-compare\.csv$/.test(csvFile) && /Not the same within 0\.05 mm/.test(csv) && /"Volume, mm³",/.test(csv) && /Largest distance, mine to other/.test(csv), `Save as CSV: ${path.basename(csvFile)} (${csv.split('\r\n').length} lines)`);

  console.log('\n== 3. a boss, either way');
  const bossed = P.readPart(JSON.stringify(base));
  {
    const sk = S.newSketch();
    S.addCircle(sk, [0, 0], 4);
    const s = P.addFeature(bossed, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
    P.addFeature(bossed, 'extrude', { sketch: s.id, depth: 12 });
  }
  await open(bossed);
  await choose(stepFile);
  await compare();
  r = await result();
  ok(!r.same && r.onlyA.max > 3 && r.onlyB.max === 0 && r.outside > 0, `the open part has the boss: only in the open part up to ${r.onlyA.max.toFixed(3)} mm; ${r.outside} pieces in that colour`);
  ok(/up to/.test(await page.textContent('[data-compare-facts]')) && (await page.$('[data-compare-key="mine"]')) !== null, 'the report and the legend say so');
  await shot('cmp-3-boss-mine');
  const bossFile = path.join(out, 'bossed.partcraft.json');
  fs.writeFileSync(bossFile, JSON.stringify(bossed));
  await open(base);
  await choose(bossFile);
  await compare();
  r = await result();
  ok(!r.same && r.onlyB.max > 3 && r.onlyA.max === 0, `against a .partcraft file with the boss: only in the other file up to ${r.onlyB.max.toFixed(3)} mm`);
  await shot('cmp-3b-boss-other');
  ok((await pc(() => window.partcraft.part.features.length)) === base.features.length, 'the open part has the features it had');

  console.log('\n== 4. an STL in inches');
  const stl = await MI.readStl(new Uint8Array(fs.readFileSync(stlFile)));
  const writeStl = (name, map) => {
    const I = stl.indices || Uint32Array.from({ length: stl.positions.length / 3 }, (_, i) => i), n = I.length / 3, buf = Buffer.alloc(84 + n * 50);
    buf.writeUInt32LE(n, 80);
    for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) { const p = map([0, 1, 2].map((a) => stl.positions[I[t * 3 + k] * 3 + a])); for (let a = 0; a < 3; a++) buf.writeFloatLE(p[a], 84 + t * 50 + 12 + k * 12 + a * 4); }
    const file = path.join(out, name);
    fs.writeFileSync(file, buf);
    return file;
  };
  await choose(writeStl('bracket-inch.stl', (p) => p.map((v) => v / 25.4)));
  ok(await page.isVisible('[data-compare-pick="units"]') && await page.isVisible('[data-compare-pick="up"]'), 'a mesh file asks for units and up axis');
  await page.selectOption('[data-compare-pick="units"]', 'in');
  await compare();
  r = await result();
  ok(r.same, `read as inch: ${await verdictText()} (max ${r.maxAB.toFixed(4)} mm)`);
  await page.selectOption('[data-compare-pick="units"]', 'mm');
  await compare();
  r = await result();
  ok(!r.same && near(r.sizeA[0] / r.sizeB[0], 25.4, 0.01), `read as mm: not the same; sizes ${r.sizeA[0].toFixed(3)} and ${r.sizeB[0].toFixed(4)} (ratio ${(r.sizeA[0] / r.sizeB[0]).toFixed(3)})`);

  console.log('\n== 5. moved 50 mm in X');
  await choose(writeStl('bracket-moved.stl', ([x, y, z]) => [x + 50, y, z]));
  await compare();
  r = await result();
  ok(!r.same, `not the same where it lies (max ${r.maxAB.toFixed(2)} mm)`);
  await page.selectOption('[data-compare-align]', 'size');
  await compare();
  r = await result();
  ok(r.same && /moved 50 mm \(X -50, Y 0, Z 0\)/.test(await notes()), `aligned: ${await verdictText()}; ${(await notes()).split('.')[0]}`);

  console.log('\n== a large round part against its own STEP');
  await page.click('[data-compare-close]');
  const big = P.newPart('Drum');
  {
    const sk = S.newSketch();
    S.addCircle(sk, [0, 0], 300);
    const s = P.addFeature(big, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
    P.addFeature(big, 'extrude', { sketch: s.id, depth: 50 });
  }
  await open(big, 'Drum');
  const drumStep = await dl(() => menu('export-step'), 'drum');
  await menu('view-compare');
  await choose(drumStep);
  await compare();
  r = await result();
  ok(r.same, `Ø600: ${await verdictText()} (max ${r.maxAB.toFixed(4)} mm; facets ±${r.facetA.toFixed(4)} and ±${r.facetB.toFixed(4)})`);
  ok((await pc(() => window.partcraft.part.resolution || 64)) === 64, 'the part itself keeps its own number of segments');
  // a 240 mm bracket with rounds: the STEP reader's own facets are coarser than 0.05 here, so it is cut again
  const wide = P.newPart('Wide');
  {
    const sk = F.blockSketch(240, 160).sk;
    S.addCircle(sk, [60, 80], 12); S.addCircle(sk, [180, 80], 12);
    const s = P.addFeature(wide, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
    P.addFeature(wide, 'extrude', { sketch: s.id, depth: 10 });
  }
  await open(wide, 'Wide');
  const ups = await pc(() => window.partcraft.regen.edges.filter((e) => e.faces.every((n) => n.includes('.side:')) && e.faces[0] !== e.faces[1] && Math.abs(e.at[1] - 5) < 1e-3).slice(0, 2).map((e) => ({ faces: e.faces, at: e.at })));
  P.addFeature(wide, 'fillet', { edges: ups, r: 25 });
  await open(wide, 'Wide');
  const wideStep = await dl(() => menu('export-step'), 'wide');
  if (!(await page.$(card))) await menu('view-compare');
  await choose(wideStep);
  await compare();
  r = await result();
  ok(r.same, `240 mm with R25 rounds: ${await verdictText()} (max ${r.maxAB.toFixed(4)} / ${r.maxBA.toFixed(4)} mm; facets ±${r.facetA.toFixed(4)} and ±${r.facetB.toFixed(4)})`);
  await open(base);
  await menu('view-compare');
  if (!(await page.$(card))) await menu('view-compare');
  await choose(writeStl('bracket-moved.stl', ([x, y, z]) => [x + 50, y, z]));
  await page.selectOption('[data-compare-align]', 'size');
  await compare();

  console.log('\n== 6. no trace');
  const cam = () => pc(() => { const v = window.partcraft.view; return [...v.camera.position.toArray(), ...v.controls.target.toArray(), v.camera.zoom]; });
  const shown = await cam();
  await page.click('[data-compare-close]');
  const back = await cam();
  ok(shown.some((x, i) => Math.abs(x - back[i]) > 1e-6), 'the view had stepped aside from the panel, and steps back on Close');
  o = await overlays();
  ok(!(await page.$(card)) && o.ids.length === 0 && o.part === true, 'Close removes the panel, both overlays and shows the part again');
  const saved1 = fs.readFileSync(await dl(() => menu('save'), 'after'));
  ok(saved0.equals(saved1), `the saved part is byte for byte what it was before (${saved0.length} and ${saved1.length} bytes)`);

  console.log('\n== MW.1493: best fit at any angle');
  if (await page.$(card)) await page.click('[data-compare-close]');
  const exportStl = async (part, name) => { await open(part, name); return dl(() => menu('export-stl'), name); };
  const blockPart = P.newPart('Block');
  {
    const sk = F.blockSketch(40, 25).sk;
    S.addCircle(sk, [10, 8], 3);
    const s = P.addFeature(blockPart, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
    P.addFeature(blockPart, 'extrude', { sketch: s.id, depth: 12 });
  }
  await open(blockPart, 'Block');
  const edge = await pc(() => { const e = window.partcraft.regen.edges.find((x) => x.type === 'line' && Math.abs(x.a[0] - 40) < 1e-6 && Math.abs(x.b[0] - 40) < 1e-6 && Math.abs(x.a[1] - 12) < 1e-6 && Math.abs(x.b[1] - 12) < 1e-6); return e && { faces: [...e.faces], at: e.at.map((v) => +v.toFixed(6)) }; });
  P.addFeature(blockPart, 'chamfer', { edges: [edge], d: 3 });
  const blockStl = await exportStl(blockPart, 'Block');
  ok(await pc(() => [...window.partcraft.regen.results.values()].every((r) => r.status === 'ok')), 'the block 40 × 25 × 12 with a hole off the middle and one chamfer builds');

  const readTris = (file) => { const m = MI.readStl(new Uint8Array(fs.readFileSync(file))); const out = []; for (let t = 0; t < m.indices.length; t += 3) out.push([0, 1, 2].map((k) => [0, 1, 2].map((a) => m.positions[m.indices[t + k] * 3 + a]))); return out; };
  const tris = readTris(blockStl);
  const writeTris = (name, list, map = (p) => p, sub = 1) => {
    const all = [];
    for (const [a, b, c] of list) {
      const at = (i, j) => [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * i / sub + (c[k] - a[k]) * j / sub);
      for (let i = 0; i < sub; i++) for (let j = 0; j < sub - i; j++) { all.push([at(i, j), at(i + 1, j), at(i, j + 1)]); if (j < sub - 1 - i) all.push([at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]); }
    }
    const buf = Buffer.alloc(84 + all.length * 50);
    buf.writeUInt32LE(all.length, 80);
    all.forEach((tri, t) => tri.forEach((p, k) => { const q = map(p); for (let a = 0; a < 3; a++) buf.writeFloatLE(q[a], 84 + t * 50 + 12 + k * 12 + a * 4); }));
    const file = path.join(out, name);
    fs.writeFileSync(file, buf);
    return file;
  };
  // 33° about (1, 2, 3), moved by (120, 40, −15); each vertex (the same point the same way) up to 0.02 off
  const R33 = (() => { const n = Math.hypot(1, 2, 3), x = 1 / n, y = 2 / n, z = 3 / n, c = Math.cos(33 * Math.PI / 180), s = Math.sin(33 * Math.PI / 180), k = 1 - c; return [[c + x * x * k, x * y * k - z * s, x * z * k + y * s], [y * x * k + z * s, c + y * y * k, y * z * k - x * s], [z * x * k - y * s, z * y * k + x * s, c + z * z * k]]; })();
  const jit = (p, a) => { const at = p.map((v) => Math.round(v * 1000) / 1000), h = Math.sin(at[0] * 12.9898 + at[1] * 78.233 + at[2] * 37.719 + a) * 43758.5453; return (h - Math.floor(h) - 0.5) * 0.04; };
  const moved33 = (p) => [0, 1, 2].map((a) => R33[a][0] * p[0] + R33[a][1] * p[1] + R33[a][2] * p[2] + [120, 40, -15][a] + jit(p, a));

  await open(blockPart, 'Block');
  await menu('view-compare');
  await page.waitForSelector(card);
  const turnedStl = writeTris('block-turned.stl', tris, moved33);
  await choose(turnedStl);
  await compare();
  r = await result();
  ok(!r.same, `turned, Align off: not the same (max ${r.maxAB.toFixed(1)} mm)`);
  await page.selectOption('[data-compare-align]', 'size');
  await compare();
  r = await result();
  ok(!r.same && /box sizes differ/.test(await notes()), 'turned, By size and centre: not moved, said in words');
  await page.selectOption('[data-compare-align]', 'bestfit');
  ok(/never scales or mirrors/.test(await page.textContent('[data-compare-align-note]')), 'the note under Best fit says what it does');
  await compare();
  r = await result();
  ok(r.same && (await verdictText()) === 'The same within 0.05 mm', `Best fit: ${await verdictText()} (max ${r.maxAB.toFixed(4)} / ${r.maxBA.toFixed(4)} mm)`);
  ok(/turned 33\.0° and its center moved [\d.]+ mm; fit [\d.]+ mm/.test(await notes()) && !(await page.$('[data-compare-poor]')), 'the card reads 33.0°: ' + (await notes()).split('mm.')[0]);
  await shot('cmp-bf-turned');
  const stlSays = (await notes()).match(/Best fit: [^]*?fit [\d.]+ mm\./)[0];

  // binary PLY of the same turned mesh
  const ply = (() => {
    const pts = readTris(turnedStl).flat(), n = pts.length / 3;
    const head = Buffer.from(`ply\nformat binary_little_endian 1.0\nelement vertex ${pts.length}\nproperty float x\nproperty float y\nproperty float z\nelement face ${n}\nproperty list uchar int vertex_indices\nend_header\n`);
    const body = Buffer.alloc(pts.length * 12 + n * 13);
    pts.forEach((p, i) => p.forEach((v, a) => body.writeFloatLE(v, i * 12 + a * 4)));
    for (let t = 0; t < n; t++) { const o = pts.length * 12 + t * 13; body[o] = 3; for (let k = 0; k < 3; k++) body.writeInt32LE(t * 3 + k, o + 1 + k * 4); }
    const file = path.join(out, 'block-turned.ply');
    fs.writeFileSync(file, Buffer.concat([head, body]));
    return file;
  })();
  await choose(ply);
  await compare();
  r = await result();
  ok(r.same && (await notes()).includes(stlSays), `a binary PLY of the turned mesh: the same result (${await verdictText()})`);
  const points = path.join(out, 'points.ply');
  fs.writeFileSync(points, 'ply\nformat ascii 1.0\nelement vertex 3\nproperty float x\nproperty float y\nproperty float z\nend_header\n0 0 0\n1 0 0\n0 1 0\n');
  await page.setInputFiles('[data-compare-file]', points);
  await page.waitForFunction(() => /points only/.test(document.querySelector('[data-compare-note]')?.textContent || ''), null, { timeout: 30000 }).catch(() => {});
  const pointsSay = await page.textContent('[data-compare-note]');
  ok(/points only, no faces\. A mesh is needed/.test(pointsSay), 'a PLY of points only is refused: ' + pointsSay);

  // one face (x = 0) 0.5 thicker
  await choose(writeTris('block-thick.stl', tris, (p) => moved33([Math.abs(p[0]) < 1e-4 ? -0.5 : p[0], p[1], p[2]])));
  await compare();
  r = await result();
  const where = await pc(() => { const res = window.__cmp().result, v = res.view.a; let n = 0, far = 0; for (let t = 0; t < v.d.length; t++) { if (!v.side[t]) continue; n++; if ([0, 1, 2].every((k) => v.positions[t * 9 + k * 3] > 1)) far++; } return { n, far }; });
  ok(!r.same && near(r.maxBA, 0.5, 0.06) && where.n > 0 && where.far === 0, `one face 0.5 thicker: only that side is coloured (${where.n} pieces, ${where.far} elsewhere; max ${r.maxBA.toFixed(3)} mm)`);
  await shot('cmp-bf-thick');

  await choose(writeTris('block-top.stl', tris.filter(([a, b, c]) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 1e-6), moved33));
  await compare();
  r = await result();
  ok(/turned 33\.0°/.test(await notes()) && r.maxBA < 0.06 && near(r.maxAB, 12, 0.3) && /Only in the part: [\d.]+ %/.test(await notes()) && !(await page.$('[data-compare-poor]')), `only the triangles seen from above: fits, ${r.maxBA.toFixed(3)} mm; ${(await notes()).match(/Only in the part[^)]*\)/)?.[0]}`);
  await shot('cmp-bf-top');

  await choose(writeTris('block-mirror.stl', tris.map(([a, b, c]) => [b, a, c]), (p) => moved33([-p[0], p[1], p[2]])));
  await compare();
  r = await result();
  ok(!r.same && /may not be the same part/.test(await page.textContent('[data-compare-poor]').catch(() => '')), `the mirrored mesh: ${await verdictText()}, and the card warns`);
  await shot('cmp-bf-mirror');

  console.log('\n== MW.1493: the assistant tool');
  // Settings › Assistants turned on for reading, then the page again so the control channel starts with it
  await pc(() => localStorage.setItem('cadcraft.assistants.partcraft', JSON.stringify({ enabled: true, groups: ['read'] })));
  await page.reload();
  await page.waitForFunction(() => window.partcraft?.control && window.partcraft.compare, null, { timeout: 90000 });
  await pc(async () => { window.__cmp = () => window.partcraft.compare.state; });
  await open(blockPart, 'Block');
  await menu('view-compare');
  await page.waitForSelector(card);
  await choose(turnedStl);
  const said = await pc(async () => window.partcraft.control.handle({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'compare_file', arguments: { align: 'bestfit' } } }, 'mw1493', { name: 'Helper', version: '1' }));
  ok(/33(\.\d+)?/.test(JSON.stringify(said)) && /may_not_be_the_same_part/.test(JSON.stringify(said)), 'compare_file with align bestfit: ' + JSON.stringify(said).slice(0, 300));

  console.log('\n== MW.1493: a cube');
  await page.click('[data-compare-close]');
  const cubePart = P.newPart('Cube');
  { const s = P.addFeature(cubePart, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: F.blockSketch(20, 20).sk }); P.addFeature(cubePart, 'extrude', { sketch: s.id, depth: 20 }); }
  const cubeStl = await exportStl(cubePart, 'Cube');
  await menu('view-compare');
  await choose(writeTris('cube-turned.stl', readTris(cubeStl), moved33));
  await page.selectOption('[data-compare-align]', 'bestfit');
  await compare();
  r = await result();
  ok(r.same, `a cube: ${await verdictText()}; ${(await notes()).match(/Best fit[^.]*\.[^.]*/)?.[0]}`);

  console.log('\n== MW.1493: Stop during a fit of 400,000 triangles');
  await page.click('[data-compare-close]');
  await open(blockPart, 'Block');
  await menu('view-compare');
  const per = Math.ceil(Math.sqrt(400000 / tris.length));
  const bigStl = writeTris('block-big.stl', tris, moved33, per);
  await choose(bigStl);
  await page.selectOption('[data-compare-align]', 'bestfit');
  await page.click('[data-compare-run]');
  await page.waitForFunction(() => [...document.querySelectorAll('[data-shell-busy]')].some((c) => /starting poses tried/.test(c.textContent)), null, { timeout: 90000 });
  const line = await page.textContent('[data-shell-busy]');
  await shot('cmp-bf-busy');
  await page.click('[data-shell-busy] [data-shell-busy-stop]');
  await page.waitForFunction(() => document.querySelector('[data-compare]').dataset.busy === '0', null, { timeout: 30000 });
  ok(/comparison was stopped/.test(await page.textContent('[data-compare-note]')) && !(await page.isDisabled('[data-compare-run]')), `Stop with ${tris.length * per * per} triangles (${line.replace(/\s+/g, ' ').slice(0, 90)}): the card is usable`);
  const t0 = Date.now();
  await page.click('[data-compare-run]');
  await page.waitForSelector('[data-compare-verdict]', { timeout: 240000 });
  r = await result();
  ok((await verdictText()) === 'The same within 0.05 mm', `run again to the end: ${await verdictText()} (max ${r.maxAB.toFixed(4)} / ${r.maxBA.toFixed(4)} mm) in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  await page.click('[data-compare-close]');

  console.log('\n== leaving and refusals');
  await menu('view-compare');
  const asm = path.join(out, 'an-assembly.partcraft-asm.json');
  fs.writeFileSync(asm, JSON.stringify({ format: 'partcraft-assembly', version: 1, name: 'A', parts: {}, instances: [], joints: [] }));
  await page.setInputFiles('[data-compare-file]', asm);
  await page.waitForSelector('[data-compare-note]');
  ok(/assembly\. Comparing assemblies is not built/.test(await page.textContent('[data-compare-note]')), 'an assembly file is refused in words');
  await choose(stepFile);
  await compare();
  await menu('view-measure');
  ok(!(await page.$(card)) && (await overlays()).ids.length === 0 && (await overlays()).part === true, 'starting Measure closes the comparison');
  await menu('view-measure');
  await menu('view-compare');
  await choose(stepFile);
  await compare();
  await page.keyboard.press('Escape');
  ok(!(await page.$(card)) && (await overlays()).part === true, 'Esc closes it');
  const errors = h.problems.filter((p) => !/status of 429/.test(p));   // the report sent while the page loads, before the stub above
  ok(!errors.length, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
