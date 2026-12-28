#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-mw1142.mjs — 0.16 MW.1142: Up axis and Facets of mesh files, at /lab/partcraft, real clicks, the downloads read back.
 * A part with a hole, 40 mm high along Y (the part's up), a corner cut so it is not symmetric. STL, OBJ, PLY, VRML, AMF, GLB with
 * Up axis as each format expects, Z up and Y up; Facets Coarse and Fine (more triangles on every format, the status line names the tolerance).
 *   tools/gpu-remote/run.sh --session mw1142 --lab -- tools/partcraft-test/browser-mw1142.mjs
 */
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const { launch, labCookie, BASE, machine } = await import('../gpu-remote/browser.mjs');
const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../tmp/mw1142');
fs.mkdirSync(out, { recursive: true });
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('cc-addons:partcraft', JSON.stringify({ off: { print3d: 'user' } })); } catch { /* no storage */ } });
const page = await ctx.newPage();
page.setDefaultTimeout(60000);
const problems = [];
page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
page.on('response', (r) => { if (r.status() === 404 && !/host\.json$/.test(r.url())) console.log('  404 ' + r.url()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const pc = (fn, a) => page.evaluate(fn, a);
const wait = (ms = 250) => page.waitForTimeout(ms);
const settle = async () => { await Promise.race([pc(() => window.partcraft.built()), new Promise((r) => setTimeout(r, 20000))]); await wait(300); await pc(() => window.partcraft.built()); };
const open = async (text, name) => { await pc(([t, n]) => window.partcraft.openText(t, n), [text, name]); await wait(400); if (await page.$('dialog[open] button[data-key="discard"]')) await page.click('dialog[open] button[data-key="discard"]'); await settle(); await wait(500); };
const status = () => pc(() => [...document.querySelectorAll('[data-status], .pc-status')].map((e) => e.textContent).join(' '));
const exportAs = async (cmd, name) => {
  await page.click(`.pc-tools details:has([data-cmd="${cmd}"]) > summary`);
  const got = page.waitForEvent('download', { timeout: 60000 });
  await page.click(`.pc-tools [data-cmd="${cmd}"]`);
  if (cmd === 'export-3mf') { const b = page.locator('dialog[open] button[data-key="export"]'); await Promise.race([got.then(() => {}), b.click({ timeout: 8000 }).catch(() => {})]); }
  const dl = await got, f = path.join(out, name);
  await dl.saveAs(f);
  await wait(500);
  return fs.readFileSync(f);
};
const pick = async (sel, v) => { await page.locator(`[data-props] ${sel}`).selectOption(v); await wait(300); };
let step = 'start';
setTimeout(() => { console.log('WATCHDOG: stuck at ' + step); process.exit(2); }, 600000).unref?.();
const near = (a, b, e = 1e-3) => Math.abs(a - b) < e;
const text = (b) => b.toString('utf8');
const volume = (P, I) => { let s = 0; for (let t = 0; t < I.length; t += 3) { const [p, q, r] = [0, 1, 2].map((k) => I[t + k] * 3); s += (P[p] * (P[q + 1] * P[r + 2] - P[q + 2] * P[r + 1]) - P[p + 1] * (P[q] * P[r + 2] - P[q + 2] * P[r]) + P[p + 2] * (P[q] * P[r + 1] - P[q + 1] * P[r])) / 6; } return s; };
const size = (P) => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[i + k]); hi[k] = Math.max(hi[k], P[i + k]); } return hi.map((v, k) => v - lo[k]); };
const stl = (b) => { const n = b.readUInt32LE(80), P = [], I = []; for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) { for (let c = 0; c < 3; c++) P.push(b.readFloatLE(84 + t * 50 + 12 + k * 12 + c * 4)); I.push(t * 3 + k); } return { n, P, I }; };
const obj = (b) => { const L = text(b).split('\n'), v = L.filter((l) => l.startsWith('v ')).flatMap((l) => l.slice(2).split(' ').map(Number)), I = L.filter((l) => l.startsWith('f ')).flatMap((l) => { const f = l.slice(2).split(' ').map((c) => Number(c.split('/')[0]) - 1), r = []; for (let k = 1; k + 1 < f.length; k++) r.push(f[0], f[k], f[k + 1]); return r; }); return { P: v, I, n: I.length / 3 }; };
const ply = (b) => { const end = text(b.subarray(0, 4000)).indexOf('end_header\n') + 11, head = text(b.subarray(0, end)), nv = +/element vertex (\d+)/.exec(head)[1], nf = +/element face (\d+)/.exec(head)[1], P = []; let at = end; for (let i = 0; i < nv; i++) { for (let k = 0; k < 3; k++) { P.push(b.readDoubleLE(at)); at += 8; } at += 3; } const I = []; for (let f = 0; f < nf; f++) { at++; for (let k = 0; k < 3; k++) { I.push(b.readInt32LE(at)); at += 4; } } return { P, I, n: nf, head }; };
const mesh3 = async (name, b) => pc(async ([n, t]) => { const M = await import('/assets/apps/modelcraft/dev/io/meshfmt/index.js'); const s = await M.readMeshFormat(n, new TextEncoder().encode(t)); const P = [], I = []; let off = 0; for (const m of s.meshes) { for (const v of m.P) P.push(v); for (const i of m.idx) I.push(i + off); off += m.P.length / 3; } return { P, I, n: I.length / 3 }; }, [name, text(b)]);

try {
  await page.goto(BASE + '/lab/partcraft', { waitUntil: 'load', timeout: 180000 });
  step = 'ready';
  if (await page.$('input[type="password"]')) throw new Error('the lab session was not accepted: the page asks to sign in');
  await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 90000 }); await settle();
  console.log(await machine(page));
  const partJson = await pc(async () => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
    const part = P.newPart('Post'), sk = S.newSketch();
    S.addRect(sk, [3, 7], [13, 32]);   // 10 x 25, not at the origin; stands 40 high along Y (the top plane's normal)
    P.addFeature(part, 'extrude', { sketch: P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }).id, depth: 40 });
    const hole = S.newSketch(); S.addCircle(hole, [8, 20], 3);
    P.addFeature(part, 'extrude', { sketch: P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: hole }).id, op: 'cut', end: 'mid', depth: 100 });
    return P.toJSON(part);
  });
  step = 'open'; console.log('  part built in page');
  await open(partJson, 'Post.partcraft.json');   // P.toJSON gives the text already
  step = 'opened';
  const ys = await pc(() => { const b = window.partcraft.regen.mesh.positions; let lo = 1e9, hi = -1e9; for (let i = 1; i < b.length; i += 3) { lo = Math.min(lo, b[i]); hi = Math.max(hi, b[i]); } return hi - lo; });
  ok(near(ys, 40), 'the part is 40 mm along the model\'s Y: ' + ys);

  console.log('\n== 1. the two choices stand beside the chord tolerance');
  const up = page.locator('[data-props] select[data-mesh-up]'), fac = page.locator('[data-props] select[data-mesh-facets]');
  ok(await up.isVisible() && await fac.isVisible(), 'Up axis and Facets are in the part properties');
  ok(await up.inputValue() === 'auto' && await fac.inputValue() === '', 'defaults: As each format expects, Own tolerance');
  console.log('  Up axis options: ' + (await up.locator('option').allTextContents()).join(' | ') + '; Facets: ' + (await fac.locator('option').allTextContents()).join(' | '));
  await page.screenshot({ path: path.join(out, '1-props.png') });

  console.log('\n== 2. as each format expects: STL Z up, OBJ and PLY Y up');
  const s0 = stl(await exportAs('export-stl', 'auto.stl')), say0 = await status();
  ok(near(size(s0.P)[2], 40) && near(volume(s0.P, s0.I), 10 * 25 * 40 - Math.PI * 9 * 40, 40), 'STL: 40 mm along Z, volume positive (' + volume(s0.P, s0.I).toFixed(1) + '); ' + say0.slice(0, 160));
  const o0 = obj(await exportAs('export-obj', 'auto.obj'));
  ok(near(size(o0.P)[1], 40), 'OBJ: 40 mm along Y');

  console.log('\n== 3. Z up');
  await pick('select[data-mesh-up]', 'z');
  ok((await status()).includes('Z up'), 'status after the choice: ' + (await status()).slice(0, 120));
  for (const [cmd, nm] of [['export-obj', 'z.obj'], ['export-ply', 'z.ply']]) {
    const b = await exportAs(cmd, nm), r = nm.endsWith('obj') ? obj(b) : ply(b);
    ok(near(size(r.P)[2], 40) && volume(r.P, r.I) > 0 && near(Math.abs(volume(r.P, r.I)), 10 * 25 * 40 - Math.PI * 9 * 40, 40), nm + ': 40 mm along Z, volume ' + volume(r.P, r.I).toFixed(1) + '; ' + (await status()).slice(0, 80));
  }
  for (const [cmd, nm] of [['export-wrl', 'z.wrl'], ['export-amf', 'z.amf']]) {
    const b = await exportAs(cmd, nm), r = await mesh3(nm, b), k = nm.endsWith('wrl') ? 1 : 1;
    ok(near(size(r.P)[2] * k, nm.endsWith('wrl') ? 40 : 40, 1e-3) || near(size(r.P)[2], 0.04, 1e-6), nm + ': 40 mm along Z — ' + size(r.P).join(' x ') + '; ' + (await status()).slice(0, 90));
  }
  const g = await exportAs('export-glb', 'z.glb'), sg = await status();
  ok(g.subarray(0, 4).toString() === 'glTF' && /always Y up/.test(sg), 'GLB is written Y up, and the status line says so: ' + sg.slice(0, 160));
  const m3 = await exportAs('export-3mf', 'z.3mf'), s3 = await status();
  ok(m3.subarray(0, 2).toString() === 'PK' && /3MF/.test(s3) && /Z up/.test(s3), '3MF is written Z up, and the status line says so: ' + s3.slice(0, 160));

  console.log('\n== 4. Y up: STL along Y');
  await pick('select[data-mesh-up]', 'y');
  const sy = stl(await exportAs('export-stl', 'y.stl'));
  ok(near(size(sy.P)[1], 40) && volume(sy.P, sy.I) > 0 && near(volume(sy.P, sy.I), volume(s0.P, s0.I), 1e-1), 'STL Y up: 40 mm along Y, volume equal to the Z up file (' + volume(sy.P, sy.I).toFixed(2) + ')');
  await pick('select[data-mesh-up]', 'auto');

  console.log('\n== 5. Facets: Fine has more triangles than Coarse in every format');
  const count = async (cmd, nm, kind) => { const b = await exportAs(cmd, nm); return kind === 'stl' ? stl(b).n : kind === 'obj' ? obj(b).n : kind === 'ply' ? ply(b).n : kind === 'glb' ? (() => { const jl = b.readUInt32LE(12), J = JSON.parse(b.subarray(20, 20 + jl).toString()); return J.accessors[J.meshes[0].primitives[0].indices].count / 3; })() : (await mesh3(nm, b)).n; };
  const kinds = [['stl', 'export-stl'], ['obj', 'export-obj'], ['glb', 'export-glb'], ['ply', 'export-ply'], ['wrl', 'export-wrl'], ['amf', 'export-amf']];
  await pick('select[data-mesh-facets]', 'coarse');
  const coarse = {}, sc = []; for (const [k, c] of kinds) { coarse[k] = await count(c, 'coarse.' + (k === 'glb' ? 'glb' : k), k); sc.push(await status()); }
  console.log('  coarse status: ' + sc[0].slice(0, 220));
  await pick('select[data-mesh-facets]', 'fine');
  const fine = {}; for (const [k, c] of kinds) fine[k] = await count(c, 'fine.' + k, k);
  const sf = await status();
  console.log('  coarse ' + JSON.stringify(coarse) + ' fine ' + JSON.stringify(fine) + '\n  fine status: ' + sf.slice(0, 220));
  ok(kinds.every(([k]) => fine[k] > coarse[k]), 'Fine has more triangles than Coarse in STL, OBJ, GLB, PLY, VRML and AMF');
  ok(/0\.2|0\.01/.test(sc[0] + sf) , 'the status line names the tolerance');
  await pick('select[data-mesh-facets]', '');
  await page.screenshot({ path: path.join(out, '5-end.png') });

  console.log('\n== 6. MW.1714: the unit of mesh files, the glTF unit, glTF text, two closed bodies');
  const cubes = await pc(async () => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
    const make = (name, rects) => { const part = P.newPart(name); rects.forEach(([a, b], i) => { const sk = S.newSketch(); S.addRect(sk, a, b); P.addFeature(part, 'extrude', { sketch: P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }).id, depth: 100, ...(i ? { op: 'new' } : {}) }); }); return P.toJSON(part); };
    return { cube: make('Cube', [[[0, 0], [100, 100]]]), two: make('Two', [[[0, 0], [20, 20]], [[50, 0], [70, 20]]]) };
  });
  await open(cubes.cube, 'Cube.partcraft.json');
  const unitSel = page.locator('[data-props] select[data-mesh-unit]'), glSel = page.locator('[data-props] select[data-gltf-unit]');
  ok(await unitSel.isVisible() && await glSel.isVisible() && await unitSel.inputValue() === 'mm' && await glSel.inputValue() === 'm', 'Unit of mesh files (millimeters) and glTF unit (meters) are in the part properties');
  const labels = await pc(() => document.querySelector('[data-props]').textContent);
  ok(/Unit of mesh files/.test(labels) && /glTF unit/.test(labels) && /read millimeter numbers as meters/.test(labels) && !/mw1714/.test(labels), 'their words and the line under the glTF choice are shown');
  const glb = (b) => { const jl = b.readUInt32LE(12), J = JSON.parse(b.subarray(20, 20 + jl).toString()), bin = b.subarray(28 + jl), a = J.accessors[J.meshes[0].primitives[0].attributes.POSITION]; return { J, width: a.max[0] - a.min[0] }; };
  const model3mf = (b) => { let at = 0; while (b.readUInt32LE(at) === 0x04034b50) { const n = b.readUInt32LE(at + 18), l = b.readUInt16LE(at + 26), name = b.subarray(at + 30, at + 30 + l).toString(), body = b.subarray(at + 30 + l, at + 30 + l + n).toString(); if (name === '3D/3dmodel.model') return body; at += 30 + l + n; } return ''; };
  const v3 = (x) => [...x.matchAll(/<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"/g)].flatMap((q) => [+q[1], +q[2], +q[3]]);
  const before = await exportAs('export-stl', 'cube-default.stl');
  for (const [unit, want, xml, word] of [['m', 0.1, 'meter', 'meters'], ['in', 100 / 25.4, 'inch', 'inches'], ['mm', 100, 'millimeter', 'millimeters']]) {
    await pick('select[data-mesh-unit]', unit);
    const st = await exportAs('export-stl', unit + '.stl'), say = await status();
    ok(near(size(stl(st).P)[0], want, 1e-4) && (unit === 'mm' ? st.equals(before) : st.subarray(0, 80).toString().includes('unit=' + unit) && say.includes(word)), 'STL ' + unit + ': extents ' + size(stl(st).P)[0].toFixed(4) + (unit === 'mm' ? ', byte for byte the first' : ', header and status name the unit'));
    const ob = await exportAs('export-obj', unit + '.obj');
    ok(near(size(obj(ob).P)[0], want, 1e-4) && text(ob).split('\n')[1].startsWith('# ' + word), 'OBJ ' + unit + ': extents and comment');
    const x = model3mf(await exportAs('export-3mf', unit + '.3mf'));
    ok(x.includes('<model unit="' + xml + '"') && near(size(v3(x))[0], want, 1e-4), '3MF ' + unit + ': unit="' + xml + '"');
    const am = text(await exportAs('export-amf', unit + '.amf')), wr = await exportAs('export-wrl', unit + '.wrl');
    ok(am.includes('unit="' + xml + '"') && near(size((await mesh3('a.wrl', wr)).P)[0], unit === 'mm' ? 100 : unit === 'm' ? 0.1 : 100 / 25.4, 1e-3) , 'AMF and VRML ' + unit);
    ok(near(glb(await exportAs('export-glb', unit + '.glb')).width, 0.1, 1e-5), 'GLB stays in meters whatever the mesh unit is (' + unit + ')');
  }
  await pick('select[data-gltf-unit]', 'mm');
  const gmm = glb(await exportAs('export-glb', 'mm.glb'));
  ok(near(gmm.width, 100, 1e-3) && gmm.J.asset.extras?.unit === 'millimeter', 'glTF unit millimeters: 100 wide, the note in asset.extras');
  await pick('select[data-gltf-unit]', 'm');
  const gb = await exportAs('export-glb', 'cube.glb'), gt = await exportAs('export-gltf', 'cube.gltf'), sgt = await status(), J = JSON.parse(text(gt));
  ok(J.asset.version === '2.0' && J.buffers[0].uri.startsWith('data:') && JSON.stringify(J.meshes) === JSON.stringify(glb(gb).J.meshes) && /meters/.test(sgt), 'glTF text is one JSON file with the .glb\'s content; status: ' + sgt.slice(0, 90));
  await page.screenshot({ path: path.join(out, '6-units.png') });
  await ctx.addInitScript(() => { localStorage.setItem('cc-addons:partcraft', JSON.stringify({ on: { 'exact-solids': true }, off: { print3d: 'user' } })); });   // bodies need the Exact Solids add-on
  await page.reload({ waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 90000 }); await settle(); await wait(4000); await settle();
  await open(cubes.two, 'Two.partcraft.json');
  await settle(); await wait(1500); await settle();
  const closedBy = (P, I) => { const ids = new Map(), at = []; for (let i = 0; i < P.length; i += 3) { const k = [P[i], P[i + 1], P[i + 2]].map((v) => Math.round(v * 1e4)).join(); if (!ids.has(k)) ids.set(k, ids.size); at.push(ids.get(k)); } const e = new Map(); for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) { const a = at[I[t + k]], b = at[I[t + (k + 1) % 3]], key = Math.min(a, b) + '-' + Math.max(a, b); e.set(key, (e.get(key) || 0) + 1); } return [...e.values()].every((n) => n === 2); };
  console.log('  bodies ' + JSON.stringify(await pc(() => ({ b: (window.partcraft.regen.bodies || []).map((x) => x.id), fb: window.partcraft.regen.faceBody?.length, msg: [...window.partcraft.regen.results.values()].map((x) => x.message || x.status).join() }))));
  const t3 = model3mf(await exportAs('export-3mf', 'two.3mf'));
  const parts3 = t3.split('<object ').slice(1).map((q) => closedBy(v3(q), [...q.matchAll(/v1="(\d+)" v2="(\d+)" v3="(\d+)"/g)].flatMap((r) => [+r[1], +r[2], +r[3]])));
  ok(parts3.length === 2 && parts3.every(Boolean), '3MF of a two-body part: two closed objects');
  const to = text(await exportAs('export-obj', 'two.obj'));
  ok(to.split('\n').filter((l) => l.startsWith('o ')).length === 2 && closedBy(obj(Buffer.from(to)).P, obj(Buffer.from(to)).I), 'OBJ: two groups, closed');
  const tg = glb(await exportAs('export-glb', 'two.glb'));
  ok(tg.J.meshes.length === 2, 'GLB: two meshes');
  const ts = stl(await exportAs('export-stl', 'two.stl'));
  ok(closedBy(ts.P, ts.I), 'STL: the two shells closed');

  console.log('\n== 7. MW.1714: inch files read back; files for the print plate stay millimeters');
  await ctx.addInitScript(() => { localStorage.setItem('cc-addons:partcraft', JSON.stringify({ off: { print3d: 'user' } })); });
  await page.reload({ waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 90000 }); await settle();
  for (const [file, what] of [['in.stl', 'STL'], ['in.obj', 'OBJ']]) {
    await open(cubes.cube, 'Cube.partcraft.json');
    await page.setInputFiles('[data-file]', path.join(out, file));
    await page.waitForSelector('[data-mesh-import]', { timeout: 60000 });
    const dlg = await pc(() => { const d = document.querySelector('[data-mesh-import]'); return { unit: d.querySelector('[data-mesh-pick="units"]')?.value, text: d.textContent }; });
    ok(dlg.unit === 'in' && /the file says so/i.test(dlg.text), what + ' in inches: the import box has inches, read from the file (' + dlg.unit + ')');
    await page.click('dialog[open] button[data-key="new"]');
    if (await page.$('dialog[open] button[data-key="discard"]')) await page.click('dialog[open] button[data-key="discard"]');
    await wait(1500);
    if (await page.$('dialog[open] button[data-key="discard"]')) await page.click('dialog[open] button[data-key="discard"]');
    await wait(1500); await settle();
    const got = await pc(() => { const P = window.partcraft.regen.mesh.positions; let lo = 1e9, hi = -1e9; for (let i = 0; i < P.length; i += 3) { lo = Math.min(lo, P[i]); hi = Math.max(hi, P[i]); } return hi - lo; });
    ok(near(got, 100, 1e-2), what + ' written in inches opens at its true size: ' + got.toFixed(3) + ' mm');
    if (await page.$('dialog[open] button[data-key="close"]')) await page.click('dialog[open] button[data-key="close"]');
  }
  const asmText = await pc(async () => {
    const A = await import('/assets/apps/partcraft/dev/assembly.js'), P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
    const part = P.newPart('Block'), sk = S.newSketch(); S.addRect(sk, [0, 0], [40, 30]);
    P.addFeature(part, 'extrude', { sketch: P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk }).id, depth: 10 });
    const asm = A.newAssembly('Plate'); A.insertPart(asm, part);
    return A.toJSON(asm);
  });
  await open(cubes.cube, 'Cube.partcraft.json');
  await pick('select[data-mesh-unit]', 'in');
  await pc((t) => window.partcraft.openText(t, 'Plate.partcraft-asm.json'), asmText);
  await wait(500);
  if (await page.$('dialog[open] button[data-key="discard"]')) await page.click('dialog[open] button[data-key="discard"]');
  await pc(() => window.partcraft.asmBuilt()); await wait(800);
  await page.click('[data-export-menu] summary'); await page.click('[data-export-menu] [data-cmd="export-asm-print"]'); await page.waitForSelector('[data-pp-window]');
  const [zd] = await Promise.all([page.waitForEvent('download'), page.click('dialog button[data-key="download"]')]);
  const zf = path.join(out, 'plate.zip'); await zd.saveAs(zf);
  const zz = fs.readFileSync(zf), plate = model3mf(zz), pv = v3(plate);
  ok(plate.includes('unit="millimeter"') && near(Math.max(...size(pv)), 40, 0.5), 'with inches chosen the print plate file is still millimeters (' + size(pv).join(' x ') + ')');
  const inchStl = stl(await exportAs('export-stl', 'asm-in.stl'));
  ok(near(Math.max(...size(inchStl.P)), 40 / 25.4, 1e-3), 'the same assembly exported as STL follows the choice: ' + Math.max(...size(inchStl.P)).toFixed(4) + ' in');
  await pc(() => window.partcraft.openText(JSON.stringify({ format: 'partcraft', version: 2, name: 'Part1', units: 'mm', resolution: 64, seq: 1, rollback: null, features: [] }), 'P.partcraft.json'));
  await wait(500);
  if (await page.$('dialog[open] button[data-key="discard"]')) await page.click('dialog[open] button[data-key="discard"]');
  await settle();
  const back = page.locator('[data-props] select[data-mesh-unit]');
  if (await back.isVisible()) await back.selectOption('mm');
  const real = problems.filter((p) => !/status of (429|404|401)/.test(p));
  ok(real.length === 0, 'no console errors or page errors' + (real.length ? ': ' + real.slice(0, 3).join(' / ') : ''));
} catch (e) {
  ok(false, 'stopped: ' + (e.stack || e.message));
  await page.screenshot({ path: path.join(out, 'error.png') }).catch(() => {});
}
await browser.close();
console.log(`\nmw1142 partcraft: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
