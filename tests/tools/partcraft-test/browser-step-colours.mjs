#!/usr/bin/env node
// gpu-with: lib public_html/assets/apps/partcraft/dev
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-step-colours.mjs — 0.14 MW.418 on the page (/lab/partcraft, the mesh kernel): Open › a STEP file whose solids have
 * different colors: the dialog says how many colors were read, each solid shows in its color; a file with one face colored
 * differently keeps that face's color; "Show the file's colors" off and on; Export GLB and 3MF keep the colors (the files are
 * opened again and read); a STEP file without colors opens gray with the same triangle count. Fixtures come from
 * test-step-colours.mjs --write.
 * MW.1517: fixtures/step-three-faces.step (test-step-face-colors.mjs --write) goes out as STEP and back: the same colors.
 *   node tools/partcraft-test/browser-step-colours.mjs [--state <file>] [--out <dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const a = cliArgs();
const TMP = path.join(a.out, 'step-colours');
fs.mkdirSync(TMP, { recursive: true });
execFileSync('node', [path.join(HERE, 'test-step-colours.mjs'), '--write', TMP], { stdio: 'ignore' });
// a file without colors: the cube of the colored one, its presentation records left out
const colored = fs.readFileSync(path.join(TMP, 'two-colours.step'), 'utf8');
fs.writeFileSync(path.join(TMP, 'plain.step'), colored.split('\n').filter((l) => !/^#\d+=(STYLED_ITEM|PRESENTATION_STYLE_ASSIGNMENT|SURFACE_STYLE_USAGE|SURFACE_SIDE_STYLE|SURFACE_STYLE_FILL_AREA|FILL_AREA_STYLE|COLOUR_RGB)/.test(l)).join('\n'));

const h = await startHarness({ ...a, exact: false });
h.page.setDefaultTimeout(90000);
const { page, ok, pc, built } = h;
const openStep = async (file) => { await page.setInputFiles('[data-file]', file); await page.waitForSelector('.pc-dialog'); };
const snap = () => pc(() => {
  const p = window.partcraft, m = p.regen.mesh, g = p.view.mesh.geometry, col = g.getAttribute('color');
  const count = {};
  if (col) for (let t = 0; t < col.count; t += 3) { const k = [0, 1, 2].map((j) => Math.round(col.array[t * 3 + j] * 255)).join(','); count[k] = (count[k] || 0) + 1; }
  return { tris: m.indices.length / 3, styles: (m.styles || []).map((s) => s.colour), painted: count, bodies: (p.regen.bodies || []).length, fileColours: p.part.fileColours };
});
const menuSave = async (cmd) => {
  await page.click('[data-export-menu] summary');
  const dl = page.waitForEvent('download', { timeout: 60000 });
  await page.click(`[data-export-menu] [data-cmd="${cmd}"]`);
  if (cmd === 'export-3mf') await page.click('.pc-dialog button[data-key="export"]');   // 0.14 MW.319: the 3MF colors window
  const d = await dl;
  const f = path.join(TMP, d.suggestedFilename()); await d.saveAs(f);
  return f;
};
const glbJson = (f) => { const b = fs.readFileSync(f), jl = b.readUInt32LE(12); return JSON.parse(b.subarray(20, 20 + jl).toString('utf8')); };
const unzip3mf = (f) => { const b = fs.readFileSync(f); let o = 0; while (o + 30 < b.length && b.readUInt32LE(o) === 0x04034b50) { const m = b.readUInt16LE(o + 8), cs = b.readUInt32LE(o + 18), nl = b.readUInt16LE(o + 26), xl = b.readUInt16LE(o + 28), name = b.subarray(o + 30, o + 30 + nl).toString(), d = b.subarray(o + 30 + nl + xl, o + 30 + nl + xl + cs); if (name.endsWith('.model')) return (m === 8 ? zlib.inflateRawSync(d) : d).toString('utf8'); o += 30 + nl + xl + cs; } return ''; };

try {
  console.log('\n== MW.418: STEP colors on Open');
  await openStep(path.join(TMP, 'two-colours.step'));
  const rep = (await page.textContent('[data-mesh-report]')).replace(/\s+/g, ' ');
  ok(/colors to 2 bodies/.test(rep), 'the Open box says: ' + rep);
  await h.shot('mw418-1-dialog');
  await page.click('.pc-dialog button[data-key="new"]');
  await page.waitForFunction(() => window.partcraft.part.features.length === 1);
  await built();
  let s = await snap();
  ok(s.tris === 24 && s.styles.includes('#ff0000') && s.styles.includes('#0000ff') && s.painted['255,0,0'] === 12 && s.painted['0,0,255'] === 12, `two solids, two colors on screen: ${JSON.stringify(s.painted)}; one body (${s.bodies})`);
  await h.shot('mw418-2-two-colours');

  console.log('\n== a face with its own color');
  await pc(() => window.partcraft.newPart && window.partcraft.newPart());
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForFunction(() => window.partcraft && window.partcraft.regen); await pc(() => window.partcraft.built());
  await openStep(path.join(TMP, 'one-face.step'));
  await page.click('.pc-dialog button[data-key="new"]');
  await page.waitForFunction(() => window.partcraft.part.features.length === 1);
  await built();
  s = await snap();
  ok(s.tris === 12 && s.painted['0,0,255'] === 10 && s.painted['255,0,0'] === 2, `blue cube, one face red (2 triangles): ${JSON.stringify(s.painted)}`);
  await h.shot('mw418-3-one-face');

  console.log('\n== Show the file\'s colors');
  await page.mouse.click(300, 800); await page.keyboard.press('Escape');   // nothing picked: the Properties panel shows the part, with its display switches
  await page.waitForSelector('[data-file-colours]');
  await h.shot('mw418-3b-part-panel');
  ok(await page.isChecked('[data-file-colours]'), 'the switch is on');
  await page.click('[data-file-colours]'); await built();
  s = await snap();
  ok(s.fileColours === false && !s.styles.length && Object.keys(s.painted).length === 0, 'off: no file colors, the part\'s own finish: ' + JSON.stringify(s));
  await h.shot('mw418-4-off');
  ok(!(await page.isChecked('[data-file-colours]')), 'the switch shows off');
  await page.click('[data-file-colours]'); await built();
  s = await snap();
  ok(s.fileColours === undefined && s.painted['255,0,0'] === 2, 'on again: the red face is back');

  console.log('\n== Export');
  const glb = await menuSave('export-glb'), J = glbJson(glb);
  const lin = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const rgbs = (J.materials || []).map((m) => m.pbrMetallicRoughness.baseColorFactor.slice(0, 3));
  const near = (r, w) => r.every((v, i) => Math.abs(v - w[i]) < 0.01);
  ok(J.materials.length === 2 && rgbs.some((r) => near(r, [lin(255), 0, 0])) && rgbs.some((r) => near(r, [0, 0, lin(255)])), 'opened again: GLB has a red and a blue material ' + JSON.stringify(rgbs.map((r) => r.map((v) => +v.toFixed(3)))));
  ok(J.meshes.length === 2, 'two meshes, one per color');
  const f3 = await menuSave('export-3mf'), xml = unzip3mf(f3);
  const bases = [...xml.matchAll(/<base name="(#[0-9A-F]{6})"/g)].map((m) => m[1]);
  // MW.1540: a face of its own color shares its solid's surface: one closed object, the color on the face's triangles (two solids of a color each stay two objects)
  ok((xml.match(/<object /g) || []).length === 1 && (xml.match(/<triangle [^>]*p1=/g) || []).length === 2 && bases.includes('#FF0000') && bases.includes('#0000FF'), '3MF read again: 1 object, 2 triangles of their own color, base materials ' + bases.join(' '));

  console.log('\n== no colors in the file');
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForFunction(() => window.partcraft && window.partcraft.regen); await pc(() => window.partcraft.built());
  await openStep(path.join(TMP, 'plain.step'));
  const rep2 = (await page.textContent('[data-mesh-report]')).replace(/\s+/g, ' ');
  ok(!/colors to/.test(rep2), 'the Open box has no colors line');
  await page.click('.pc-dialog button[data-key="new"]');
  await page.waitForFunction(() => window.partcraft.part.features.length === 1);
  await built();
  s = await snap();
  ok(s.tris === 24 && !s.styles.length && Object.keys(s.painted).length === 0 && (await page.locator('[data-file-colours]').count()) === 0, 'gray as before, 24 triangles, no switch');
  console.log('\n== MW.1517: the colors read from a STEP file are written back');
  const SOURCE = path.join(HERE, 'fixtures/step-three-faces.step');
  const openNew = async (file) => {
    await page.reload({ waitUntil: 'networkidle' }); await page.waitForFunction(() => window.partcraft && window.partcraft.regen); await pc(() => window.partcraft.built());
    await openStep(file);
    await page.click('.pc-dialog button[data-key="new"]');
    await page.waitForFunction(() => window.partcraft.part.features.length === 1 && window.partcraft.part.features[0].type === 'import');
    await built();
  };
  /** What the screen shows per color: the area and the number of faces of the part. */
  const shown = () => pc(() => {
    const p = window.partcraft, m = p.regen.mesh, g = p.view.mesh.geometry, col = g.getAttribute('color'), P = m.positions, I = m.indices, out = {};
    if (!col) return '{}';
    const n = I.length / 3;
    for (let t = 0; t < n; t++) {
      const k = '#' + [0, 1, 2].map((j) => Math.round(col.array[t * 9 + j] * 255).toString(16).padStart(2, '0')).join('');
      const [a, b, c] = [0, 1, 2].map((j) => I[t * 3 + j] * 3), u = [0, 1, 2].map((j) => P[b + j] - P[a + j]), v = [0, 1, 2].map((j) => P[c + j] - P[a + j]);
      const o = out[k] || (out[k] = { area: 0, faces: new Set() });
      o.area += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2; o.faces.add(m.triFace[t]);
    }
    return JSON.stringify(Object.fromEntries(Object.entries(out).sort().map(([k, o]) => [k, [Math.round(o.area), o.faces.size]])));
  });
  const same = async (file, want, label) => { await openNew(file); const got = await shown(); ok(got === want, `${label}: opened again, [area, faces] per color ${got}`); };
  const text = (f) => fs.readFileSync(f, 'utf8');
  const keep = (f, name) => { const to = path.join(TMP, name); fs.copyFileSync(f, to); return to; };

  await openNew(SOURCE);
  const before = await shown();
  ok(Object.keys(JSON.parse(before)).length === 4, 'the source: three face colors and a body color ' + before);
  await h.shot('mw1517-1-source');
  const out = {};
  for (const [cmd, name] of [['export-step214', 'ap214'], ['export-step', 'ap242'], ['export-step214-faceted', 'ap214-faceted'], ['export-step-faceted', 'ap242-faceted'], ['export-step203', 'ap203']]) {
    out[name] = keep(await menuSave(cmd), `mw1517-${name}.step`);
    if (name === 'ap203') {
      await page.waitForFunction(() => document.body.innerText.includes('AP203 files carry no colors'), null, { timeout: 15000 }).catch(() => {});
      ok((await page.evaluate(() => document.body.innerText)).includes('AP203 files carry no colors') && !/COLOUR_RGB|STYLED_ITEM/.test(text(out.ap203)), 'AP203: no colors in the file, and the app says so');
      await h.shot('mw1517-2-ap203');
    }
  }
  // (f) the assistant's export tool, from the module the page serves
  const tool = await pc(async () => {
    const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/partcraft\/dev\/agents\.js/.test(n)) || '/assets/apps/partcraft/dev/agents.js';
    const A = await import(url), p = window.partcraft;
    const r = await A.exportBytes(p.regen, 'step', 'x', p.part, { schema: 'AP242' });
    return new TextDecoder().decode(r.bytes);
  });
  const data = (t) => t.slice(t.indexOf('DATA;'));
  ok(data(tool) === data(text(out.ap242)), `the assistant's export holds the same records as the menu's (${data(tool).length} and ${data(text(out.ap242)).length} characters)`);
  for (const name of ['ap214', 'ap242', 'ap214-faceted', 'ap242-faceted']) await same(out[name], before, name);
  await h.shot('mw1517-3-reopened');

  console.log('\n== a color given in PartCraft wins');
  await openNew(SOURCE);
  const box = await page.locator('canvas').first().boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForSelector('[data-face-color]', { timeout: 20000 });
  await page.locator('[data-face-color-custom]').evaluate((e) => { e.value = '#ffcc00'; e.dispatchEvent(new Event('change', { bubbles: true })); });
  await built();
  await page.waitForFunction(() => window.partcraft.part.faceColors?.length === 1);
  await page.keyboard.press('Escape');
  const mine = await shown(), M1 = JSON.parse(mine), B = JSON.parse(before), lost = Object.keys(B).filter((k) => !M1[k] || M1[k][0] !== B[k][0]);
  const added = Object.keys(M1).filter((k) => !B[k]);   // (the screen's vertex colors are linear: #ffcc00 reads as #ff9a00)
  ok(added.join() === '#ff9a00' && lost.length === 1 && M1[added[0]][0] === B[lost[0]][0] - (M1[lost[0]]?.[0] || 0) && (await pc(() => window.partcraft.part.faceColors[0].color)) === '#ffcc00', `one face recolored: ${mine}`);
  await h.shot('mw1517-4-own');
  const own = keep(await menuSave('export-step'), 'mw1517-own.step');
  await same(own, mine, 'with the PartCraft color');

  console.log('\n== a part with no read colors');
  await openNew(path.join(TMP, 'plain.step'));
  const plain = text(await menuSave('export-step'));
  ok(!/COLOUR_RGB|STYLED_ITEM/.test(plain), 'no colors in the file');

  const bad = h.problems.filter((x) => !/status of 429/.test(x));   // (the site's rate limit answering this run's page reloads is not the app)
  ok(bad.length === 0, 'no console errors' + (bad.length ? ': ' + bad.join(' | ') : ''));
} catch (e) { await h.failed(e); }
await h.finish();
