#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-mw1761.mjs — MW.1761 on /lab/partcraft, the downloads read back: a 3MF with see-through objects opens see-through and is saved
 * so; the three choices of the Print objects list (with One color), part_export, and the print stage's Save as 3MF.
 *   tools/gpu-remote/run.sh --session mw1761 --lab -- tools/partcraft-test/browser-mw1761.mjs ip=<lab address>
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, machine, BASE } from '../gpu-remote/browser.mjs';
// gpu-with: public_html/assets/apps/partcraft/dev

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../tmp/shots/partcraft-mw1761');
fs.mkdirSync(OUT, { recursive: true });
const X = await import('../../public_html/assets/apps/partcraft/dev/export.js');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const same = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + ': ' + JSON.stringify(a));
const n = (s, re) => (s.match(re) || []).length;
const unzip = (b) => { const out = {}; let o = 0; while (o + 30 <= b.length && b.readUInt32LE(o) === 0x04034b50) { const cs = b.readUInt32LE(o + 18), nl = b.readUInt16LE(o + 26), xl = b.readUInt16LE(o + 28); out[b.subarray(o + 30, o + 30 + nl).toString()] = b.subarray(o + 30 + nl + xl, o + 30 + nl + xl + cs).toString('utf8'); o += 30 + nl + xl + cs; } return out; };
const xmlOf = (b) => unzip(b)['3D/3dmodel.model'] || '';
const counts = (x) => [n(x, /<mesh>/g), n(x, /<item /g), n(x, /<component /g)];   // objects with a mesh, build items, components
const alphas = (x) => [...x.matchAll(/displaycolor="(#[0-9A-F]{8})"/g)].map((m) => m[1]);

// ---- the test's own 3MF files
const V = [[0, 0, 0], [20, 0, 0], [20, 20, 0], [0, 20, 0], [0, 0, 20], [20, 0, 20], [20, 20, 20], [0, 20, 20]];
const T = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
const enc = (s) => new TextEncoder().encode(s);
function write(name, colors) {
  const obj = colors.map((c, i) => `<object id="${10 + i}" type="model" name="o${i}" pid="1" pindex="${i}"><mesh><vertices>${V.map((v) => `<vertex x="${v[0] + i * 30}" y="${v[1]}" z="${v[2]}"/>`).join('')}</vertices><triangles>${T.map((t) => `<triangle v1="${t[0]}" v2="${t[1]}" v3="${t[2]}"/>`).join('')}</triangles></mesh></object>`).join('');
  const model = `<?xml version="1.0" encoding="UTF-8"?><model unit="millimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources><basematerials id="1">${colors.map((c, i) => `<base name="c${i}" displaycolor="${c}"/>`).join('')}</basematerials>${obj}</resources><build>${colors.map((c, i) => `<item objectid="${10 + i}"/>`).join('')}</build></model>`;
  const rels = '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>';
  const f = path.join(OUT, name);
  fs.writeFileSync(f, Buffer.from(X.zipStored([{ name: '[Content_Types].xml', data: enc('<Types/>') }, { name: '_rels/.rels', data: enc(rels) }, { name: '3D/3dmodel.model', data: enc(model) }])));
  return f;
}
const three = write('three.3mf', ['#FF000080', '#00FF00FF', '#0000FF40']), glass = write('glass.3mf', ['#FF000080', '#00FF0080']);

// on a lab-only server (the public name is another machine) name it: ip=<address>
const ip = process.argv.find((x) => x.startsWith('ip='))?.slice(3) || process.env.CC_LAB_IP;
const browser = await launch({ webgl: true, args: ip ? ['--host-resolver-rules=MAP getcadcraft.com ' + ip, '--ignore-certificate-errors'] : [] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US', acceptDownloads: true, ignoreHTTPSErrors: !!ip });
const own = labCookie();
await ctx.addCookies([...own, { ...own[0], name: 'cc_lang', value: 'en', httpOnly: false }]);
await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true, print3d: true }; if (p.off) delete p.off.print3d; localStorage.setItem(k, JSON.stringify(p)); } catch { /* no storage */ } });
const page = await ctx.newPage();
page.setDefaultTimeout(60000);
const problems = [];
page.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const load = async () => { await page.goto(BASE + '/lab/partcraft', { waitUntil: 'load' }); await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 90000 }).catch(async (e) => { console.log('  at ' + page.url() + ' ' + (await page.title()) + ' | ' + problems.slice(0, 6).join(' | ')); throw e; }); };
const shot = (name) => page.screenshot({ path: path.join(OUT, name + '.png') });
const openMesh = async (file) => { await page.setInputFiles('[data-file]', file); await page.waitForSelector('[data-mesh-import]'); const said = (await page.textContent('[data-mesh-report]')).replace(/\s+/g, ' '); await page.click('.pc-dialog button[data-key="new"]'); await page.waitForSelector('[data-mesh-import]', { state: 'detached' }); await page.waitForFunction(() => window.partcraft.regen?.mesh?.indices.length > 0 && window.partcraft.regen.bodies?.length, null, { timeout: 90000 }).catch(async (e) => { console.log('  ' + JSON.stringify(await page.evaluate(() => { const r = window.partcraft.regen; return { keys: Object.keys(r || {}).join(), bodies: r?.bodies?.length, tris: r?.mesh?.indices.length, ifb: !!r?.importFaceBody, fb: !!r?.faceBody, exact: !!r?.exact, res: [...(r?.results?.values() || [])].map((x) => x.status + ' ' + (x.message || '')), features: window.partcraft.part.features.map((f) => [f.type, f.solids?.length]), info: window.partcraft.part.bodyInfo }; }))); throw e; }); await page.evaluate(() => window.partcraft.built()); return said; };
const info = () => page.evaluate(() => ({ bodies: (window.partcraft.regen.bodies || []).map((b) => b.id), info: window.partcraft.part.bodyInfo || {} }));
const exportDialog = async () => { await page.click('[data-export-menu] summary'); await page.click('[data-export-menu] [data-cmd="export-3mf"]'); await page.waitForSelector('.pc-dialog button[data-key="export"]'); };
const save = async (name) => { const [d] = await Promise.all([page.waitForEvent('download'), page.click('.pc-dialog button[data-key="export"]')]); await page.waitForSelector('.pc-dialog button[data-key="export"]', { state: 'detached' }); const f = path.join(OUT, name); await d.saveAs(f); return xmlOf(fs.readFileSync(f)); };

try {
  try { await load(); } catch { await page.waitForTimeout(20000); await load(); }
  console.log(await machine(page));
  await page.evaluate(() => localStorage.removeItem('pc.print3mf.colors'));

  // only=a | only=b runs one half (a slow machine)
  const only = process.argv.find((x) => x.startsWith('only='))?.slice(5);
  let said, s, x;
  if (only !== 'b') {
  console.log('\n== a. see-through objects');
  said = await openMesh(three);
  ok(/See-through objects in the file: 2/.test(said), 'the box says: ' + said);
  s = await info();
  same([s.bodies.length, s.bodies.map((id) => s.info[id]?.opacity ?? 1)], [3, [0.5, 1, 0.25]], 'three bodies, first and third see-through');
  await page.waitForTimeout(1500);
  await shot('01-see-through');
  await exportDialog();
  ok(await page.locator('.pc-dialog [data-print-see]').count() === 1, 'the window says what becomes of see-through');
  await shot('02-window');
  x = await save('saved-three.3mf');
  same(alphas(x).sort(), ['#0000FF40', '#00FF00FF', '#FF000080'], 'the alphas are in the file');
  await load();
  await openMesh(path.join(OUT, 'saved-three.3mf'));
  s = await info();
  same(s.bodies.map((id) => s.info[id]?.opacity ?? 1).sort(), [0.25, 0.5, 1], 'the saved file opened again');
  await load();
  await openMesh(glass);
  s = await info();
  same(s.info.f0?.opacity, 0.5, 'one see-through for the whole file: the whole part');
  await shot('03-whole');
  }
  if (only !== 'a') {
  // part b needs native bodies: the exact kernel by the developer override the other checks use (browser-harness.mjs exactInit). Not for
  // part a: under the override an imported mesh is refused instead of falling back to the mesh kernel, as it does with the add-on.
  await ctx.addInitScript(() => { try { localStorage.setItem('partcraft.exactKernel', '/assets/vendor/replicad-opencascadejs/current/replicad_single.js'); } catch { /* no storage */ } });

  console.log('\n== b. the three choices');
  await load();
  const ids = await page.evaluate(async () => {
    const dev = '/assets/apps/partcraft/dev/';
    const P = await import(dev + 'part.js'), S = await import(dev + 'sketch.js');
    const p = P.newPart('Three boxes'), sk = S.newSketch();
    for (const a of [0, 30, 60]) S.addRect(sk, [a, 0], [a + 10, 10]);
    const f = P.addFeature(p, 'extrude', { sketch: P.addFeature(p, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }).id, depth: 10 });
    p.featureColors = { [f.id]: '#c62828' };
    await window.partcraft.openText(P.toJSON(p), 'Three.partcraft.json');
    await window.partcraft.built();
    return { f: f.id };
  });
  await page.waitForFunction(() => window.partcraft.regen?.bodies?.length === 3 && window.partcraft.regen.faceBody).catch(async (e) => { console.log('  ' + JSON.stringify(await page.evaluate(() => { const r = window.partcraft.regen; return { bodies: r?.bodies?.length, fb: !!r?.faceBody, exact: !!r?.exact, res: [...(r?.results?.values() || [])].map((x) => x.status + ' ' + (x.message || '')) }; }))); throw e; });
  const plain = await page.evaluate(async () => { const X = await import('/assets/apps/partcraft/dev/export.js'); return new TextDecoder('latin1').decode(X.threeMf(window.partcraft.regen.mesh, 'x', {})).includes('<object'); });
  const pick = async (mode, color = 'one') => { await exportDialog(); if (color) await page.click(`.pc-dialog [data-print-color-mode="${color}"]`); await page.click(`.pc-dialog [data-print-mode="${mode}"]`); };
  await pick('each'); await shot('04-each');
  x = await save('each.3mf');
  same([counts(x), n(x, /basematerials/g)], [[3, 3, 0], 0], 'One color, each body its own: 3 objects, 3 build items');
  await pick('one', null); await shot('05-one');
  x = await save('one.3mf');
  same([counts(x), n(x, /basematerials/g)], [[3, 1, 3], 0], 'One color, all as one: 1 object of 3 components, 1 build item');
  await pick('setup', null);
  x = await save('setup.3mf');
  same([counts(x), plain], [[1, 1, 0], true], 'as set up, One color: one mesh, as before');
  await pick('one', 'keep');
  x = await save('one-keep.3mf');
  same([counts(x), alphas(x)], [[3, 1, 3], ['#C62828FF']], 'all as one with colors');
  same(await page.evaluate(() => window.partcraft.part.printObjects), { one: true }, 'the choice is kept with the part');

  console.log('\n== part_export');
  await page.evaluate(() => window.partcraft.control.configure({ enabled: true, groups: ['read', 'suggest', 'edit', 'save', 'export'] }));
  const tool = async (args) => page.evaluate(async (args_) => {
    const r = await window.partcraft.control.handle({ jsonrpc: '2.0', id: Math.floor(performance.now() * 1000), method: 'tools/call', params: { name: 'part_export', arguments: args_ } }, 'fx', { name: 'Helper', version: '1' });
    return r.error ? { isError: true, text: r.error.message } : { isError: !!r.result.isError, text: r.result.content.map((c) => c.text).join('\n') };
  }, args);
  for (const [objects, want] of [['each', [3, 3, 0]], ['one', [3, 1, 3]], ['setup', [3, 3, 0]]]) {
    const [d, r] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }).catch(() => null), tool({ format: '3mf', objects })]);
    same(d ? counts(xmlOf(fs.readFileSync(await d.path()))) : r.text.slice(0, 300), want, 'part_export objects ' + objects);
  }

  console.log('\n== print stage');
  await page.click('[data-addon-tool="print3d:stage"]');
  await page.waitForSelector('[data-ps-save3mf]');
  await page.waitForTimeout(2000);
  const stage3mf = async (mode) => {
    await page.evaluate((m) => { const p = window.partcraft.part; if (m) p.printObjects = { [m]: true }; else delete p.printObjects; }, mode);
    const [d] = await Promise.all([page.waitForEvent('download'), page.click('[data-ps-save3mf]')]);
    return xmlOf(fs.readFileSync(await d.path()));
  };
  const placed = await stage3mf('off');
  const each = counts(placed);
  console.log('  print stage, each: ' + JSON.stringify(each));
  ok(each[0] === 3 && each[1] === 3 && each[2] === 0, 'print stage, each placed body its own object');
  same(counts(await stage3mf('one')), [3, 1, 3], 'print stage, all as one');
  await shot('06-print-stage');
  }
  ok(!problems.length, 'no console errors ' + problems.slice(0, 5).join(' | '));
} catch (e) { fail++; console.log('  FAIL ' + (e.stack || e)); await shot('99-fail').catch(() => {}); }
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
