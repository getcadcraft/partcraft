#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-feature-color.mjs — MW.1273 on /lab/partcraft, real clicks: a color on a history step (a pocket and a pattern of holes; the sketch
 * edited to an L; one wall its own color; No color; save and open; the 3MF), on the default kernel and on Exact Solids; then a library card
 * on a body and "The card changed" with Update and Keep, also on open.
 *   tools/gpu-remote/run.sh --session mw1273 --lab -- tools/partcraft-test/browser-feature-color.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, machine, remote, BASE } from '../gpu-remote/browser.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(HERE, '../../tmp/shots/partcraft-feature-color');
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const unzip = (b) => { const out = {}; let o = 0; while (o + 30 <= b.length && b.readUInt32LE(o) === 0x04034b50) { const cs = b.readUInt32LE(o + 18), nl = b.readUInt16LE(o + 26), xl = b.readUInt16LE(o + 28); out[b.subarray(o + 30, o + 30 + nl).toString()] = b.subarray(o + 30 + nl + xl, o + 30 + nl + xl + cs).toString('utf8'); o += 30 + nl + xl + cs; } return out; };
const RED = '#c62828', BLUE = '#1565c0', GREEN = '#2e7d32';

const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US', acceptDownloads: true });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => {
  try { localStorage.setItem('cc-newhere', 'skipped'); } catch { /* no storage */ }
  window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('mw1273-Materials', { create: true });
});
const page = await ctx.newPage();
page.setDefaultTimeout(60000);
const problems = [];
page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
page.on('dialog', (d) => d.accept());

const pc = (f, a) => page.evaluate(f, a);
const built = () => pc(() => window.partcraft.built());
// parts left by earlier pages of this run are offered for recovery in a floating box: take it off so it covers nothing
const noRecover = () => pc(() => document.querySelectorAll('[data-autosave-dialog]').forEach((e) => e.remove()));
const boot = async () => { await page.goto(BASE + '/lab/partcraft', { waitUntil: 'networkidle' }); await page.waitForFunction(() => window.partcraft && window.partcraft.regen); await built(); await page.waitForTimeout(500); await noRecover(); };
const openText = async (text, name = 'Part.partcraft.json') => { await pc(([t, n]) => window.partcraft.openText(t, n), [text, name]); await built(); await page.waitForTimeout(300); };
const exactSolids = (on) => pc((v) => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}) }; if (v) p.on['exact-solids'] = true; else delete p.on['exact-solids']; localStorage.setItem(k, JSON.stringify(p)); }, on);

/** A 60 × 40 × 10 block; a pocket (rectangle cut 4 deep in the far face); a 2 mm hole cut and a pattern of it (4 in all). */
const block = () => pc(async () => {
  const dev = '/assets/apps/partcraft/dev/';
  const P = await import(dev + 'part.js'), S = await import(dev + 'sketch.js');
  const p = P.newPart('Pocket');
  const sk = (plane, f) => { const s = S.newSketch(); f(s); return P.addFeature(p, 'sketch', { plane, sketch: s }); };
  const base = sk({ kind: 'base', name: 'front' }, (s) => S.addRect(s, [0, 0], [60, 40]));
  const ex = P.addFeature(p, 'extrude', { sketch: base.id, op: 'add', end: 'blind', depth: 10 });
  const onTop = { kind: 'face', feature: ex.id, face: 'end' };
  const ps = sk(onTop, (s) => S.addRect(s, [5, 5], [30, 30]));
  const pocket = P.addFeature(p, 'extrude', { sketch: ps.id, op: 'cut', end: 'blind', depth: 4 });
  const hs = sk(onTop, (s) => S.addCircle(s, [38, 10], 2));
  const hole = P.addFeature(p, 'extrude', { sketch: hs.id, op: 'cut', end: 'through', depth: 20 });
  const pat = P.addFeature(p, 'lpattern', { seeds: [hole.id], count: 4, spacing: 6, dir: { kind: 'world', axis: 'x' } });
  return { text: P.toJSON(p), pocket: pocket.id, pocketSketch: ps.id, hole: hole.id, pattern: pat.id };
});
/** What is painted: per face name, the color its triangles get (null = none). */
const painted = () => pc(async () => {
  const { triangleColors } = await import('/assets/apps/partcraft/dev/face-colors.js');
  const w = window.partcraft, r = w.regen, c = triangleColors(w.part.faceColors, r.faces, r.mesh, w.part.featureColors) || [];
  const out = {};
  r.mesh.triFace.forEach((f, t) => { if (r.faces[f]) out[r.faces[f].name] = c[t] || null; });
  return out;
});
const byMaker = (map, id) => Object.entries(map).filter(([n]) => n.startsWith(id + '.'));
const stepRow = (id) => page.locator(`.pc-node[data-id="${id}"]`);
const colorMenu = async (id) => { await stepRow(id).click({ button: 'right' }); await page.getByRole('menuitem', { name: 'Color…' }).or(page.locator('li:has-text("Color…")')).first().click(); await page.waitForSelector('dialog [data-step-color]'); };
const give = async (id, hex) => { await colorMenu(id); await page.click(`dialog button[data-key="${hex}"]`); await page.waitForFunction(() => !document.querySelector('dialog [data-step-color]')); await page.waitForTimeout(250); };
const onlyColored = (map, hex, ids) => Object.entries(map).every(([n, c]) => (c === hex) === ids.some((id) => n.startsWith(id + '.')));

async function lane1(kernel) {
  console.log(`\n== a color on a history step, ${kernel}`);
  await boot();
  const b = await block();
  await openText(b.text);
  await give(b.pocket, RED);
  let map = await painted();
  const n = byMaker(map, b.pocket).length;
  ok(n >= 5 && onlyColored(map, RED, [b.pocket]), `${kernel}: the pocket's ${n} faces (walls and floor) are red and nothing else: ${JSON.stringify(map)}`);
  ok((await stepRow(b.pocket).locator('[data-step-dot="' + RED + '"]').count()) === 1, `${kernel}: the step's row has the swatch`);
  await page.screenshot({ path: path.join(OUT, kernel + '-1-red.png') });
  // the sketch from a rectangle to an L
  await pc(async ([sid]) => {
    const S = await import('/assets/apps/partcraft/dev/sketch.js'), P = await import('/assets/apps/partcraft/dev/part.js');
    const part = JSON.parse(P.toJSON(window.partcraft.part)), f = part.features.find((x) => x.id === sid), s = S.newSketch();
    const pts = [[5, 5], [30, 5], [30, 15], [18, 15], [18, 30], [5, 30]];
    pts.forEach((a, i) => S.addLine(s, a, pts[(i + 1) % pts.length]));
    f.sketch = s;
    await window.partcraft.openText(JSON.stringify(part), 'Pocket.partcraft.json');
  }, [b.pocketSketch]);
  await built(); await page.waitForTimeout(300);
  map = await painted();
  const m = byMaker(map, b.pocket).length;
  ok(m >= 7 && onlyColored(map, RED, [b.pocket]), `${kernel}: after the L, all ${m} faces of the pocket are red, none elsewhere`);
  await page.screenshot({ path: path.join(OUT, kernel + '-2-L.png') });
  // one wall blue by the single-face color
  const wall = byMaker(map, b.pocket).map(([k]) => k).find((k) => /side|wall/.test(k));
  await pc(async ([name, hex]) => {
    const { withFaceColor } = await import('/assets/apps/partcraft/dev/face-colors.js');
    const w = window.partcraft, i = w.regen.faces.findIndex((f) => f.name === name), part = JSON.parse(JSON.stringify(w.part));
    part.faceColors = withFaceColor([], w.regen.faces, [i], hex);
    await w.openText(JSON.stringify(part), 'Pocket.partcraft.json');
  }, [wall, BLUE]);
  await built(); await page.waitForTimeout(300);
  map = await painted();
  ok(map[wall] === BLUE && byMaker(map, b.pocket).filter(([k]) => k !== wall).every(([, c]) => c === RED), `${kernel}: one wall blue (${wall}), the rest red`);
  // the pattern of holes: the source's color, else the pattern's
  const holes = (mp) => Object.entries(mp).filter(([k]) => k.startsWith(b.hole + '.'));
  await give(b.pattern, GREEN);
  map = await painted();
  const copies = holes(map).filter(([k]) => k.includes('@' + b.pattern));
  ok(copies.length === 3 && copies.every(([, c]) => c === GREEN) && holes(map).filter(([k]) => !k.includes('@')).every(([, c]) => c === null), `${kernel}: a color on the pattern colors its 3 copies only: ${JSON.stringify(holes(map))}`);
  await give(b.hole, RED);
  map = await painted();
  ok(holes(map).length === 4 && holes(map).every(([, c]) => c === RED), `${kernel}: a color on the hole step wins on all four holes`);
  // save, open, 3MF
  const saved = await pc(async () => (await import('/assets/apps/partcraft/dev/part.js')).toJSON(window.partcraft.part));
  await openText(saved);
  const again = await painted();
  ok(JSON.stringify(again) === JSON.stringify(map), `${kernel}: saved and opened, the same colors`);
  await page.screenshot({ path: path.join(OUT, kernel + '-3-reopened.png') });
  await page.click('[data-export-menu] summary');
  const dl = page.waitForEvent('download');
  await page.click('[data-export-menu] [data-cmd="export-3mf"]');
  const win = page.locator('dialog button[data-key="export"]');
  await win.click({ timeout: 8000 }).catch(() => {});
  const xml = unzip(fs.readFileSync(await (await dl).path()))['3D/3dmodel.model'] || '';
  ok([RED, BLUE, GREEN].slice(0, 2).every((h) => xml.toUpperCase().includes(h.toUpperCase())), `${kernel}: the 3MF has red and blue`);
  // No color
  await colorMenu(b.pocket); await page.click('dialog button[data-key="none"]'); await page.waitForTimeout(300);
  map = await painted();
  ok(byMaker(map, b.pocket).filter(([k]) => k !== wall).every(([, c]) => c === null) && map[wall] === BLUE && (await stepRow(b.pocket).locator('[data-step-dot]').count()) === 0, `${kernel}: No color removes it (the single wall stays blue)`);
  await mirrored(kernel);
}

/** A block across the middle, one hole and its mirror: the mirrored copy takes the source's color, and the mirror's own shows only without one. */
async function mirrored(kernel) {
  const b = await pc(async () => {
    const dev = '/assets/apps/partcraft/dev/';
    const P = await import(dev + 'part.js'), S = await import(dev + 'sketch.js');
    const p = P.newPart('Mirrored');
    const sk = (plane, f) => { const s = S.newSketch(); f(s); return P.addFeature(p, 'sketch', { plane, sketch: s }); };
    const base = sk({ kind: 'base', name: 'front' }, (s) => S.addRect(s, [-30, 0], [30, 40]));
    const ex = P.addFeature(p, 'extrude', { sketch: base.id, op: 'add', end: 'blind', depth: 10 });
    const hs = sk({ kind: 'face', feature: ex.id, face: 'end' }, (s) => S.addCircle(s, [15, 20], 3));
    const hole = P.addFeature(p, 'extrude', { sketch: hs.id, op: 'cut', end: 'through', depth: 20 });
    const mir = P.addFeature(p, 'mirror', { seeds: [hole.id], plane: { kind: 'base', name: 'right' } });
    return { text: P.toJSON(p), hole: hole.id, mirror: mir.id };
  });
  await openText(b.text, 'Mirrored.partcraft.json');
  const holes = async () => Object.entries(await painted()).filter(([k]) => k.startsWith(b.hole + '.'));
  await give(b.mirror, GREEN);
  let h = await holes();
  ok(h.length === 2 && h.every(([k, c]) => c === (k.includes('@' + b.mirror) ? GREEN : null)), `${kernel}: a color on the mirror step colors the mirrored copy only: ${JSON.stringify(h)}`);
  await give(b.hole, RED);
  h = await holes();
  ok(h.every(([, c]) => c === RED), `${kernel}: the mirrored copy takes the source hole's color`);
}

async function lane2() {
  console.log('\n== a library card on a body');
  // a list of bodies: Exact Solids, and a second body beside the block
  await boot(); await exactSolids(true);
  await boot();
  await pc(async () => { localStorage.removeItem('partcraft.materials'); try { await (await navigator.storage.getDirectory()).removeEntry('mw1273-Materials', { recursive: true }); } catch { /* none */ } });
  await boot();
  const b = await pc(async () => {
    const dev = '/assets/apps/partcraft/dev/';
    const P = await import(dev + 'part.js'), S = await import(dev + 'sketch.js');
    const p = P.newPart('Two');
    for (const [a, c, op] of [[[0, 0], [40, 30], 'add'], [[60, 0], [80, 20], 'new']]) {
      const sk = S.newSketch(); S.addRect(sk, a, c);
      const f = P.addFeature(p, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
      P.addFeature(p, 'extrude', { sketch: f.id, op, end: 'blind', depth: 10 });
    }
    return { text: P.toJSON(p) };
  });
  await openText(b.text);
  await page.waitForFunction(() => window.partcraft.regen?.bodies?.length === 2, null, { timeout: 90000 });
  const myMats = async () => { await noRecover(); await page.click('[data-part-my-materials]'); await page.waitForSelector('[data-my-materials][open]'); };
  const close = async () => { await page.click('[data-mym-close]'); await page.waitForFunction(() => !document.querySelector('[data-my-materials]')); };
  await myMats();
  await page.click('[data-mym-folder-choose]');
  await page.fill('[data-mym-lib-name]', 'Shop'); await page.click('[data-mym-lib-new]');
  await page.click('[data-mym-new]');
  await page.fill('[data-mym="name"]', 'Shop steel'); await page.fill('[data-mym="density"]', '7850');
  await page.selectOption('[data-mym="where"]', { index: 1 });
  await page.click('[data-mym-save]');
  await page.waitForFunction(() => /Saved/.test(document.querySelector('[data-mym-msg]').textContent));
  await close();
  const sel = page.locator('[data-body-material]').first();
  await sel.waitFor();
  const opt = await sel.evaluate((s) => { const g = [...s.querySelectorAll('optgroup')].find((x) => x.label === 'Shop'); const o = g && [...g.children].find((x) => x.textContent.startsWith('Shop steel')); return o ? o.value : null; });
  ok(!!opt, "the body's Material list has the library card under its library's name");
  const id = await sel.getAttribute('data-body-material');
  await sel.selectOption(opt);
  const mat = () => pc((i) => window.partcraft.part.bodyInfo?.[i]?.material, id);
  const grams = async () => Number(await page.getAttribute(`[data-body-mass="${id}"]`, 'data-grams'));
  let m = await mat();
  const g0 = await grams();
  ok(m.card.density === 7850 && m.lib === 'Shop.json' && g0 > 0, `Shop steel: mass uses 7850 (${g0.toFixed(2)} g)`);
  const mark = () => page.locator(`[data-card-changed="${id}"]`);
  ok((await mark().count()) === 0, 'no mark while the card is the same');
  const setDensity = async (d) => {
    await myMats();
    await page.click('[data-mym-card="Shop steel"]');
    await page.fill('[data-mym="density"]', String(d));
    await page.click('[data-mym-save]');
    await page.waitForFunction(() => /Saved/.test(document.querySelector('[data-mym-msg]').textContent));
    // the part's own card: PartCraft asks on top of this window; No
    await page.waitForTimeout(400);
    if (await page.locator('dialog button[data-key="cancel"]').count()) { await page.click('dialog button[data-key="cancel"]'); askedPart++; }
    await close();
  };
  let askedPart = 0;
  await setDensity(7700);
  ok((await mark().count()) === 1 && /The card changed/.test(await mark().textContent()), 'the card saved at 7700: the body row shows "The card changed"');
  ok(Math.abs((await grams()) - g0) < 1e-9, 'the mass has not changed by itself');
  await page.screenshot({ path: path.join(OUT, 'card-changed.png') });
  await page.click(`[data-card-update="${id}"]`);
  await page.waitForTimeout(200);
  m = await mat();
  ok(m.card.density === 7700 && Math.abs((await grams()) / g0 - 7700 / 7850) < 1e-9 && (await mark().count()) === 0, 'Update takes 7700 and the mark goes');
  await setDensity(7850);
  await page.click(`[data-card-keep="${id}"]`);
  await page.waitForTimeout(200);
  m = await mat();
  ok(m.card.density === 7700 && (await mark().count()) === 0, 'Keep leaves 7700 and clears the mark');
  await setDensity(7850);
  ok((await mark().count()) === 0, 'saving the same card again: still no mark');
  await setDensity(7600);
  ok((await mark().count()) === 1, 'the card changed again: the mark is back');
  await page.click(`[data-card-keep="${id}"]`);
  // close the part, change the card, open it
  const saved = await pc(async () => (await import('/assets/apps/partcraft/dev/part.js')).toJSON(window.partcraft.part));
  const other = await block();
  await openText(other.text, 'Other.partcraft.json');
  await setDensity(7500);
  await boot();
  await openText(saved);
  await mark().waitFor({ timeout: 15000 }).catch(() => {});
  ok((await mark().count()) === 1 && (await mat()).card.density === 7700, 'opened after the card changed: the mark is there, the values as saved');
  await page.screenshot({ path: path.join(OUT, 'card-on-open.png') });
  // the part's own material
  const own = await page.$eval('[data-part-material]', (s) => [...s.querySelectorAll('optgroup option')].find((x) => x.textContent.startsWith('Shop steel'))?.value);
  await page.selectOption('[data-part-material]', own);
  await setDensity(7400);
  await setDensity(7300);
  ok(askedPart === 2 && (await pc(() => window.partcraft.part.material.card.density)) === 7500, "the part's own card: asked on save, No leaves its values");
  ok((await page.locator('[data-card-changed="part"]').count()) === 0, 'and No is Keep: no mark on the part');
  const partSaved = await pc(async () => (await import('/assets/apps/partcraft/dev/part.js')).toJSON(window.partcraft.part));
  await openText(other.text, 'Other.partcraft.json');
  await setDensity(7200);
  await openText(partSaved);
  ok((await page.locator('[data-card-changed="part"]').count()) === 1, "the part's own material carries the mark on open");
  await page.click('[data-card-update="part"]');
  ok((await pc(() => window.partcraft.part.material.card.density)) === 7200, 'and Update takes the card');
}

try {
  await boot();
  console.log(await machine(page));
  await exactSolids(false);
  const only = process.argv[2];
  if (!only || only === 'lane1') {
    await lane1('default');
    await exactSolids(true);
    await lane1('exact');
  }
  if (!only || only === 'lane2') await lane2();
  const bad = problems.filter((p) => !/status of 429/.test(p));
  ok(bad.length === 0, 'no console errors' + (bad.length ? ': ' + bad.join(' | ') : ''));
} catch (e) {
  fail++; console.log('  FAIL ' + (e.stack || e.message));
  await page.screenshot({ path: path.join(OUT, '99-failed.png') }).catch(() => {});
  console.log(problems.join('\n'));
} finally {
  await browser.close();
}
console.log(`\n${pass} passed, ${fail} failed${remote ? '' : ' (VPS)'}`);
process.exit(fail ? 1 : 0);
