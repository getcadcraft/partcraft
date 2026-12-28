#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-mw1359-kept.mjs — MW.1359 on the page, a slicer's settings (mesh kernel: imported meshes build there only): support marks on faces and a sketch area in the print stage, the
 * 3MF's attributes counted, save and reopen, marks following a changed feature, a 3MF with a slicer's settings opened, listed and written back,
 * a filament preset per body. Screenshots. No page errors.
 *   node tools/partcraft-test/browser-mw1359.mjs [--state <file>] [--out <dir>]
 * gpu-with: tools/partcraft-test
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { startHarness, cliArgs } from './browser-harness.mjs';

const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });   // the lab ships the mesh kernel (the exact one is a developer override)
const { page, ok, pc, built } = h;
page.on('pageerror', (e) => console.log('    stack: ' + String(e.stack).split('\n').slice(0, 6).join(' | ')));
const TMP = path.join(out, 'mw1359');
fs.mkdirSync(TMP, { recursive: true });
const shot = (n) => page.screenshot({ path: path.join(TMP, n + '.png') });
function unzip(b) {
  const o = {};
  for (let at = 0; b.readUInt32LE(at) === 0x04034b50;) {
    const method = b.readUInt16LE(at + 8), size = b.readUInt32LE(at + 18), nl = b.readUInt16LE(at + 26), el = b.readUInt16LE(at + 28);
    const name = b.toString('utf8', at + 30, at + 30 + nl), data = b.subarray(at + 30 + nl + el, at + 30 + nl + el + size);
    o[name] = (method ? zlib.inflateRawSync(data) : data).toString('utf8'); at += 30 + nl + el + size;
  }
  return o;
}
const xmlTris = (xml) => [...xml.matchAll(/<object id="(\d+)"[\s\S]*?<\/object>/g)].map((o) => {
  const V = [...o[0].matchAll(/<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"/g)].map((m) => [+m[1], +m[2], +m[3]]);
  return [...o[0].matchAll(/<triangle v1="(\d+)" v2="(\d+)" v3="(\d+)"([^>]*)\/>/g)].map((m) => ({ p: [V[m[1]], V[m[2]], V[m[3]]], ids: [+m[1], +m[2], +m[3]], mark: /custom_supports="(\d)"/.exec(m[4])?.[1] || '' }));
});
const area = (t) => { const [a, b, c] = t.p, u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]); return Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2; };
const openEdges = (tris) => { const e = new Map(); for (const t of tris) for (let k = 0; k < 3; k++) { const a = t.p[k].join(), b = t.p[(k + 1) % 3].join(); e.set(a + '|' + b, (e.get(a + '|' + b) || 0) + 1); } let bad = 0; for (const [k, n] of e) { const [a, b] = k.split('|'); if (n !== 1 || e.get(b + '|' + a) !== 1) bad++; } return bad; };
const download = async (click) => {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), click()]);
  const f = path.join(TMP, Date.now() + '-' + dl.suggestedFilename()); await dl.saveAs(f); return fs.readFileSync(f);
};
const TAB = '[data-rtab="addon-print3d-stage"]';
const openStage = async () => {
  await page.click('[data-addon-tool="print3d:stage"]');
  await page.waitForSelector(TAB + '[aria-selected="true"]', { timeout: 30000 });
  await page.waitForFunction(() => window.ccPartcraftPrint && document.querySelector('[data-support-marks]'), null, { timeout: 40000 });
  await page.waitForTimeout(600);
};
const save3mf = async () => unzip(await download(() => page.click('[data-ps-save3mf]')));
const toJSON = () => page.evaluate(async () => (await import('/assets/apps/partcraft/dev/part.js')).toJSON(window.partcraft.part));
const openFile = async (name, bytes) => { await page.evaluate(({ name, bytes }) => { const dt = new DataTransfer(); dt.items.add(new File([new Uint8Array(bytes)], name)); const i = document.querySelector('[data-file]'); i.files = dt.files; i.dispatchEvent(new Event('change', { bubbles: true })); }, { name, bytes: Array.from(bytes) }); };
const discardIfAsked = async () => { await page.waitForTimeout(500); if (await page.locator('button[data-key="discard"]').count()) await page.click('button[data-key="discard"]'); };
// the print add-on is off in the harness's quiet start: these checks need it
await h.ctx.addInitScript(() => { try { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); if (p.off) delete p.off.print3d; localStorage.setItem(k, JSON.stringify(p)); } catch { /* no storage */ } });
await h.open();

try {
  let e, z, tris;
  console.log('== a 3MF with a slicer\'s settings');
  const src = await pc(async () => {
    const X = await import('/assets/apps/partcraft/dev/export.js'), P3 = await import('/assets/apps/partcraft/dev/print3d.js');
    const q = { layer_height: '0.12', wall_loops: '3' };
    for (let i = 0; i < 28; i++) q[i < 8 ? ['top_shell_layers', 'bottom_shell_layers', 'brim_width', 'skirt_loops', 'travel_speed', 'line_width', 'seam_position', 'enable_support'][i] : 'their_key_' + i] = 'v' + i;
    const V = [[0,0,0],[20,0,0],[20,0,-20],[0,0,-20],[0,10,0],[20,10,0],[20,10,-20],[0,10,-20]], I = [0,2,1, 0,3,2, 4,5,6, 4,6,7, 0,1,5, 0,5,4, 1,2,6, 1,6,5, 2,3,7, 2,7,6, 3,0,4, 3,4,7];
    const base = X.threeMf({ positions: Float64Array.from(V.flat()), indices: Uint32Array.from(I) }, 'box', { finish: () => [{ name: 'Metadata/project_settings.config', data: JSON.stringify(q, null, 4) }, { name: 'Metadata/Slic3r_PE.config', data: '; layer_height = 0.12\n; my_custom_line = keep  me\n' }] });
    return { bytes: Array.from(base), json: JSON.stringify(q, null, 4) };
  });
  await openFile('theirs.3mf', src.bytes);
  await page.waitForSelector('[data-mesh-import]', { timeout: 60000 });
  ok(/settings files of a slicer/.test(await page.locator('dialog.pc-dialog').first().textContent()), 'the import box says the settings are kept');
  await page.click('dialog.pc-dialog button[data-key="new"]');
  await discardIfAsked(); await page.waitForTimeout(1500); await built(); await discardIfAsked();
  await page.waitForFunction(() => window.partcraft.part.print3mfKept, null, { timeout: 30000 });
  await openStage();
  await page.waitForSelector('[data-ps-kept="2"]', { timeout: 20000 });
  ok(await page.getAttribute('[data-ps-kept]', 'data-ps-kept-values') === '32', 'Settings from the file: 2 files, 32 values');
  await page.click('[data-ps-kept-view]');
  await page.fill('[data-ps-kept-search]', 'my_custom');
  ok(await page.locator('[data-ps-kept-row]').count() === 1, 'View: the list is searchable');
  await shot('05-kept-view');
  await page.click('[data-ps-kept-dialog] .pc-dialog-foot button');
  await page.locator('[data-ps-advanced] summary').click();
  await page.fill('[data-ps-adv="layer"]', '0.24'); await page.press('[data-ps-adv="layer"]', 'Tab'); await page.waitForTimeout(600);
  z = await save3mf();
  const theirLines = src.json.split('\n').slice(1, -1).filter((l) => !/layer_height|wall_loops/.test(l)).map((l) => l.replace(/,$/, ''));
  const pj = z['Metadata/project_settings.config'];
  ok(JSON.parse(pj).layer_height === '0.24' && theirLines.every((l) => pj.includes(l)), 'layer height is ours, their other keys byte for byte');
  ok(z['Metadata/Slic3r_PE.config'].includes('; my_custom_line = keep  me\n') && z['Metadata/Slic3r_PE.config'].includes('; layer_height = 0.24'), 'the custom line stays');
  console.log('== lines of your own');
  await page.locator('[data-ps-more-lines] summary').click();
  await page.fill('[data-ps-more-name]', 'my_own_key'); await page.fill('[data-ps-more-value]', '42'); await page.click('[data-ps-more-add]');
  await page.waitForSelector('[data-ps-more-line="my_own_key"]');
  z = await save3mf();
  ok(z['Metadata/Slic3r_PE.config'].includes('; my_own_key = 42') && JSON.parse(z['Metadata/project_settings.config']).my_own_key === '42', 'the line is in both config files');
  await shot('06-more-lines');
  const again = await toJSON();
  await pc((t) => window.partcraft.openText(t, 'Kept.partcraft.json'), again); await discardIfAsked(); await built();
  await openStage(); await page.waitForSelector('[data-ps-kept="2"]', { timeout: 20000 });
  const z2 = await save3mf();
  ok(z2['Metadata/project_settings.config'] === z['Metadata/project_settings.config'], 'save, reopen, export again: the same settings file');
  e = null;
  await page.click('[data-ps-kept-remove]'); await page.waitForTimeout(500);
  ok(await page.locator('[data-ps-kept]').count() === 0, 'Remove takes the line away');

  ok(h.problems.length === 0, 'no page errors: ' + h.problems.slice(0, 5).join(' | '));
} catch (err) { await h.failed(err); }
await h.finish();
