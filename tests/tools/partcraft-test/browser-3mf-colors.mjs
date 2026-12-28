#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-3mf-colors.mjs — 0.16 MW.1540 on the page: a 3MF with the standard colors (base materials, a color group) opens with
 * them on the body; they survive Save and reopen, and Export › 3MF opened again; a file without colors is as before; a hole the
 * repair fills keeps the colors where they were; textures are left out with a line saying so; a hole cut through the colored
 * side and Undo. No console errors. The test builds its 3MF files itself.
 *   node tools/partcraft-test/browser-3mf-colors.mjs [--state <file>] [--out <dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const X = await import('../../public_html/assets/apps/partcraft/dev/export.js');
const a = cliArgs(), TMP = path.join(a.out, '3mf-colors');
fs.mkdirSync(TMP, { recursive: true });

// a 20 mm cube; triangles 6 and 7 are the side x = 20
const V = [[0, 0, 0], [20, 0, 0], [20, 20, 0], [0, 20, 0], [0, 0, 20], [20, 0, 20], [20, 20, 20], [0, 20, 20]];
const T = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
const RES = '<basematerials id="1"><base name="Red" displaycolor="#FF0000FF"/></basematerials><m:colorgroup id="2"><m:color color="#0000FFFF"/></m:colorgroup><m:texture2dgroup id="3" texid="9"><m:tex2coord u="0" v="0"/></m:texture2dgroup>';
const enc = (s) => new TextEncoder().encode(s);
function write(name, props, attr = () => '', tris = T, res = RES) {
  const model = `<?xml version="1.0" encoding="UTF-8"?><model unit="millimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:m="http://schemas.microsoft.com/3dmanufacturing/material/2015/02"><resources>${res}<object id="10" type="model"${props}><mesh><vertices>${V.map((v) => `<vertex x="${v[0]}" y="${v[1]}" z="${v[2]}"/>`).join('')}</vertices><triangles>${tris.map((t) => `<triangle v1="${t[0]}" v2="${t[1]}" v3="${t[2]}"${attr(t)}/>`).join('')}</triangles></mesh></object></resources><build><item objectid="10"/></build></model>`;
  const rels = '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>';
  const f = path.join(TMP, name);
  fs.writeFileSync(f, Buffer.from(X.zipStored([{ name: '[Content_Types].xml', data: enc('<Types/>') }, { name: '_rels/.rels', data: enc(rels) }, { name: '3D/3dmodel.model', data: enc(model) }])));
  return f;
}
const blue = (t) => (t === T[6] || t === T[7] ? ' pid="2" p1="0"' : '');
const colored = write('cube-colors.3mf', ' pid="1" pindex="0"', blue);
const holed = write('cube-hole.3mf', ' pid="1" pindex="0"', blue, T.filter((_, i) => i !== 2));
const textured = write('cube-texture.3mf', '', () => ' pid="3" p1="0"');
const plain = write('cube-plain.3mf', '', () => '', T, '');

const h = await startHarness({ ...a, exact: false });
h.page.setDefaultTimeout(60000);
const { page, ok, pc, built } = h;
const openMesh = async (file) => { await page.setInputFiles('[data-file]', file); await page.waitForSelector('[data-mesh-import]'); return (await page.textContent('[data-mesh-report]')).replace(/\s+/g, ' '); };
const openBody = async () => { await page.click('.pc-dialog button[data-key="new"]'); await page.waitForFunction(() => window.partcraft.part.features.length === 1 && !document.querySelector('[data-mesh-import]')); await built(); };
const reload = async () => { await page.reload({ waitUntil: 'load' }); await page.waitForFunction(() => window.partcraft && window.partcraft.regen); await built(); };
// each triangle's color, and whether it lies on the side x = the body's largest x
const snap = () => pc(() => {
  const m = window.partcraft.regen.mesh, P = m.positions, I = m.indices, nt = I.length / 3;
  let max = -Infinity;
  for (let i = 0; i < P.length; i += 3) max = Math.max(max, P[i]);
  const out = { tris: nt, side: {}, rest: {} };
  for (let t = 0; t < nt; t++) {
    const s = m.triStyle && m.triStyle[t] >= 0 ? m.styles[m.triStyle[t]]?.colour || 'none' : 'none';
    const on = [0, 1, 2].every((k) => Math.abs(P[I[t * 3 + k] * 3] - max) < 1e-4);
    const o = on ? out.side : out.rest; o[s] = (o[s] || 0) + 1;
  }
  return out;
});
const cubeColors = (s) => s.tris === 12 && s.side['#0000ff'] === 2 && Object.keys(s.side).length === 1 && s.rest['#ff0000'] === 10 && Object.keys(s.rest).length === 1;
// what is drawn: the colors of the 3D view's own vertex colors
const drawn = () => pc(() => { const col = window.partcraft.view.mesh?.geometry.getAttribute('color'), n = {}; if (col) for (let t = 0; t < col.count; t += 3) { const k = [0, 1, 2].map((j) => Math.round(col.array[t * 3 + j] * 255)).join(','); n[k] = (n[k] || 0) + 1; } return n; });
const unzip = (f) => { const b = fs.readFileSync(f); let o = 0; while (o + 30 < b.length && b.readUInt32LE(o) === 0x04034b50) { const m = b.readUInt16LE(o + 8), cs = b.readUInt32LE(o + 18), nl = b.readUInt16LE(o + 26), xl = b.readUInt16LE(o + 28), name = b.subarray(o + 30, o + 30 + nl).toString(), d = b.subarray(o + 30 + nl + xl, o + 30 + nl + xl + cs); if (name.endsWith('.model')) return (m === 8 ? zlib.inflateRawSync(d) : d).toString('utf8'); o += 30 + nl + xl + cs; } return ''; };
const keep = async (dl) => { const d = await dl, f = path.join(TMP, d.suggestedFilename()); await d.saveAs(f); return f; };

try {
  console.log('\n== 1. a 3MF with colors');
  let rep = await openMesh(colored);
  ok(/2 colors read from the file, on 12 triangles/.test(rep), 'the box says: ' + rep);
  await h.shot('mw1540-1-box');
  await openBody();
  let s = await snap(), d = await drawn();
  ok(cubeColors(s), 'red cube, one blue side: ' + JSON.stringify(s));
  ok(d['255,0,0'] === 10 && d['0,0,255'] === 2, 'drawn so in the view: ' + JSON.stringify(d));
  await h.shot('mw1540-1-body');

  console.log('\n== 2. save, reload, open');
  const dl = page.waitForEvent('download');
  await pc(() => { window.partcraft.savePart(); });
  const saved = await keep(dl);
  await reload();
  await page.setInputFiles('[data-file]', saved);
  await page.waitForFunction(() => window.partcraft.part.features.length === 1);
  await built();
  s = await snap();
  ok(cubeColors(s), path.basename(saved) + ' opened again: the same colors ' + JSON.stringify(s));

  console.log('\n== 3. export 3MF, open it in a new part');
  await page.click('[data-export-menu] summary');
  const dl3 = page.waitForEvent('download');
  await page.click('[data-export-menu] [data-cmd="export-3mf"]');
  await page.click('.pc-dialog button[data-key="export"]');
  const out3 = await keep(dl3), xml = unzip(out3);
  ok((xml.match(/<object /g) || []).length === 1 && (xml.match(/<triangle [^>]*p1=/g) || []).length === 2 && /#0000FFFF/.test(xml) && /#FF0000FF/.test(xml), 'the file: one object, two triangles with a color of their own');
  const copy = path.join(TMP, 'again.3mf'); fs.copyFileSync(out3, copy);
  await reload();
  rep = await openMesh(copy);
  ok(/2 colors read/.test(rep), 'the box says: ' + rep);
  await openBody();
  s = await snap();
  ok(cubeColors(s), 'the same colors: ' + JSON.stringify(s));

  console.log('\n== 4. no colors');
  await reload();
  rep = await openMesh(plain);
  ok(!/color|texture|material/i.test(rep), 'no line about colors: ' + rep);
  await openBody();
  s = await snap(); d = await drawn();
  ok(s.tris === 12 && !Object.keys(d).length && (await pc(() => !window.partcraft.part.features[0].fcol && !window.partcraft.part.features[0].solids)), 'the body as before, no colors kept');

  console.log('\n== 5. a hole the repair fills');
  await reload();
  rep = await openMesh(holed);
  ok(/2 colors read from the file, on 11 triangles/.test(rep) && /hole/i.test(rep) && (await page.getAttribute('[data-mesh-closed]', 'data-mesh-closed')) === '1', 'the box says: ' + rep);
  await openBody();
  s = await snap();
  ok(s.tris === 12 && s.side['#0000ff'] === 2 && s.rest['#ff0000'] === 9 && s.rest.none === 1, 'colors where they were, the patch without one: ' + JSON.stringify(s));
  await h.shot('mw1540-5-hole');

  console.log('\n== 6. a texture');
  await reload();
  rep = await openMesh(textured);
  ok(/Pictures on the surface were left out \(12 triangles\)/.test(rep), 'the box says: ' + rep);
  await openBody();
  s = await snap();
  ok(s.tris === 12 && s.rest.none + s.side.none === 12, 'the shape came in without colors');

  console.log('\n== 7. a hole through the blue side; undo');
  await reload();
  await openMesh(colored);
  await openBody();
  const cut = await pc(async () => {
    const p = window.partcraft, f = p.part.features[0];
    const side = p.regen.candidates.get(f.id).find((c) => c.frame.n[0] > 0.999);
    const sk = p.S.newSketch(), o = side.frame.o, x = side.frame.x, y = side.frame.y;
    const mid = [10 - o[0], 10 - o[1], -10 - o[2]];   // the middle of that side, in the face's own two directions
    const u = mid[0] * x[0] + mid[1] * x[1] + mid[2] * x[2], v = mid[0] * y[0] + mid[1] * y[1] + mid[2] * y[2];
    p.S.addRect(sk, [u - 3, v - 3], [u + 3, v + 3]);
    p.commit('hole', () => { const k = p.P.addFeature(p.part, 'sketch', { plane: { kind: 'face', feature: f.id, face: 'flat', entity: side.ref.entity }, sketch: sk }); p.P.addFeature(p.part, 'extrude', { sketch: k.id, op: 'cut', depth: 30 }); });
    await p.built();
    return { vol: p.regen.stats.volume };
  });
  s = await snap();
  ok(Math.abs(cut.vol - (8000 - 36 * 20)) < 1e-3, 'a 6 × 6 hole through: ' + cut.vol.toFixed(3) + ' mm³');
  ok(Object.keys(s.side).join() === '#0000ff' && s.side['#0000ff'] >= 8 && s.rest['#ff0000'] > 0 && !s.rest['#0000ff'], 'the rest of the side stays blue, the rest red: ' + JSON.stringify(s));
  await h.shot('mw1540-7-hole');
  await pc(() => window.partcraft.undoRedo(true)); await built();
  ok(cubeColors(await snap()), 'undo the hole: the cube as opened');
  await pc(() => window.partcraft.undoRedo(true)); await built();
  ok((await pc(() => window.partcraft.part.features.length)) === 0 && !Object.keys(await drawn()).length, 'undo the open: body and colors gone in one step');
  await pc(() => window.partcraft.undoRedo(false)); await built();
  ok(cubeColors(await snap()), 'redo: both back');
  const bad = h.problems.filter((x) => !/status of 429/.test(x));
  ok(bad.length === 0, 'no console errors' + (bad.length ? ': ' + bad.join(' | ') : ''));
} catch (e) { await h.failed(e); }
await h.finish();
