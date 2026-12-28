/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// time-limit: 560
/**
 * browser-sheet-gusset.mjs — 0.16: Bend gusset in /lab/partcraft, a person's path: a plate with an edge flange, the menu, a click on the
 * bend, three flat ribs, the wall through one, Lay flat with its marks, the DXF layer, a longer and thicker part, the refusals, Round,
 * suppress, Undo, redo, delete, save and reopen, Check sheet metal.
 *   tools/gpu-remote/run.sh --session mw1444 --lab -- tools/partcraft-test/browser-sheet-gusset.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const { launch, labCookie, machine, BASE } = await import('../gpu-remote/browser.mjs');
const { quietInit } = await import('./browser-harness.mjs');
const OUT = path.join(REPO, 'tmp/mw1444');
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.removeItem('partcraft.exactKernel'); localStorage.removeItem('cc-workspace'); } catch { /* no storage */ } });
await quietInit(ctx);
const page = await ctx.newPage();
const problems = [];
let n429 = 0;
page.on('console', (m) => { if (m.type() !== 'error') return; if (/status of 429/.test(m.text())) n429++; else problems.push('console: ' + m.text()); });
page.on('response', (r) => { if (r.status() === 404) problems.push('404: ' + r.url()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const pc = (fn, a) => page.evaluate(fn, a);
const built = () => page.evaluate(() => window.partcraft.built());
const shot = async (n) => { await page.waitForTimeout(400); await page.screenshot({ path: path.join(OUT, n + '.png') }); };
const feats = () => pc(() => window.partcraft.part.features.map((f) => ({ ...f, status: window.partcraft.regen.results.get(f.id)?.status, message: window.partcraft.regen.results.get(f.id)?.message, info: window.partcraft.regen.results.get(f.id)?.info })));
const gusset = async () => (await feats()).find((f) => f.type === 'sheetgusset');
const stats = () => pc(() => ({ v: window.partcraft.regen.stats.volume, bodies: window.partcraft.regen.stats.bodies, bbox: window.partcraft.regen.stats.bbox }));
const openText = async (t) => { await pc((x) => window.partcraft.openText(x, 'Gusset.partcraft.json'), t); await built(); };
const control = (label) => page.locator('[data-props] label', { hasText: label }).first().locator('xpath=following-sibling::*[1]/descendant-or-self::*[self::input or self::select][1]');
const setNum = async (label, v) => { const c = control(label); await c.fill(String(v)); await c.press('Enter'); await built(); };
const choose = async (label, v) => { await control(label).selectOption(v); await built(); };
const select = async (type) => { await pc((ty) => window.partcraft.selectFeature(window.partcraft.part.features.find((f) => f.type === ty).id), type); await page.waitForTimeout(200); };
const text = () => pc(() => window.partcraft.P.toJSON(window.partcraft.part));
const save = async (sel, name) => { const [d] = await Promise.all([page.waitForEvent('download'), page.click(sel)]); const f = path.join(OUT, name); await d.saveAs(f); return fs.readFileSync(f, 'utf8'); };
const change = async (fn, a) => { await pc(fn, a); await built(); };
/** 100 x 60 x 1.5, radius 2, a 90 degree edge flange 30 long on a long edge. */
const make = () => pc(() => {
  const { P, S } = window.partcraft;
  const part = P.newPart('Bracket');
  const sk = S.newSketch(); S.addRect(sk, [0, 0], [100, 60]);
  const top = sk.entities.filter((e) => e.type === 'line')[2].id;
  const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
  const base = P.addFeature(part, 'sheetbase', { sketch: s.id, t: 1.5, r: 2, k: 0.44 });
  P.addFeature(part, 'sheetflange', { edge: { faces: [`${base.id}.end`, `${base.id}.side:${top}`], at: [50, 60, 1.5] }, angle: 90, length: 30 });
  return P.toJSON(part);
});
/** A screen point on a round face of the bend that the view really picks. */
const onBend = () => pc(() => {
  const P = window.partcraft, m = P.regen.mesh, v = P.view, cam = v.camera, r = v.canvas.getBoundingClientRect();
  for (let t = 0; t < m.triFace.length; t++) {
    const f = P.regen.faces[m.triFace[t]];
    if (f?.type !== 'cylinder') continue;
    const c = [0, 0, 0];
    for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) c[j] += m.positions[m.indices[t * 3 + k] * 3 + j] / 3;
    const q = cam.position.clone().set(c[0], c[1], c[2]).project(cam);
    const x = r.left + (q.x + 1) / 2 * r.width, y = r.top + (1 - q.y) / 2 * r.height;
    const h = v.pickAt(x, y, { planes: false });
    if (h?.kind === 'face' && P.regen.faces[h.face]?.type === 'cylinder' && document.elementFromPoint(x, y) === v.canvas) return { x, y, name: P.regen.faces[h.face].name };
  }
  return null;
});
/** The metal along a line through the middle of gusset i, along the bisector of its bend. */
const wallAt = (i) => pc((n) => {
  const P = window.partcraft, sm = P.regen.sheetmetal, st = [...sm.values()].pop(), b = st.pieces.find((p) => p.k === 'bend' && p.gussets), g = b.gussets[n];
  const { o, e, u, v } = b.sec, h = b.theta / 2;
  const K = [0, 1, 2].map((k) => o[k] + e[k] * g.s + u[k] * b.r3 * Math.tan(h)), bis = [0, 1, 2].map((k) => -Math.sin(h) * u[k] + Math.cos(h) * v[k]);
  const from = K.map((c, k) => c + bis[k] * (g.H + 1)), d = bis.map((c) => -c), m = P.regen.mesh, hits = [];
  const sub = (a, b2) => a.map((x, k) => x - b2[k]), dot = (a, b2) => a.reduce((s, x, k) => s + x * b2[k], 0), cr = (a, b2) => [a[1] * b2[2] - a[2] * b2[1], a[2] * b2[0] - a[0] * b2[2], a[0] * b2[1] - a[1] * b2[0]];
  for (let q = 0; q < m.indices.length; q += 3) {
    const [a, b2, c] = [0, 1, 2].map((k) => [0, 1, 2].map((x) => m.positions[m.indices[q + k] * 3 + x]));
    const e1 = sub(b2, a), e2 = sub(c, a), pv = cr(d, e2), det = dot(e1, pv);
    if (Math.abs(det) < 1e-12) continue;
    const s = sub(from, a), uu = dot(s, pv) / det, qv = cr(s, e1), vv = dot(d, qv) / det;
    if (uu < -1e-9 || vv < -1e-9 || uu + vv > 1 + 1e-9) continue;
    hits.push(dot(e2, qv) / det);
  }
  const l = hits.sort((p, q) => p - q).filter((x, k, all) => !k || x - all[k - 1] > 1e-5);
  return { first: l[0], wall: l[1] - l[0], s: g.s, lp: g.lp };
}, i);
const places = () => pc(() => { const st = [...window.partcraft.regen.sheetmetal.values()].pop(); return st.pieces.find((p) => p.gussets)?.gussets.map((g) => [+g.s.toFixed(4), +g.lp.toFixed(4)]) || []; });

try {
  await page.goto(BASE + '/lab/partcraft', { waitUntil: 'networkidle' });
  console.log('url ' + page.url() + ' | ' + await machine(page));
  await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 60000 });
  await built();
  await openText(await make());
  const plain = await stats();
  ok((await feats()).every((f) => f.status === 'ok'), 'base flange and edge flange build');
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(600);

  console.log('== 1 the menu and a click on the bend');
  await page.click('[data-features-menu] > summary');
  await shot('00-menu');
  await page.click('[data-features-menu] [data-cmd="sheetgusset"]'); await built();
  let f = await gusset();
  ok(f && f.bend === null && /Pick the bend/.test(f.message || ''), 'added with no bend: it asks for one: ' + f?.message);
  let hit = await onBend();
  for (const n of ['front', 'back', 'right', 'left', 'top']) { if (hit) break; await pc((x) => { window.partcraft.view.view(x); window.partcraft.view.fit(); }, n); await page.waitForTimeout(500); hit = await onBend(); }
  ok(!!hit, 'a round face of the bend is in view: ' + hit?.name);
  await page.mouse.click(hit.x, hit.y); await built();
  f = await gusset();
  ok(f.bend && f.status === 'ok', `the click picks the bend: ${f.bend} ${f.status} ${f.message || ''}`);
  await select('sheetgusset');
  ok((await page.textContent('[data-props]')).includes('Bend') && (await page.getAttribute('[data-gusset-bend]', 'data-gusset-bend')) === f.bend, 'the panel names the bend');
  await setNum('Width', 6); await setNum('Reach', 8); await setNum('Count', 3);
  f = await gusset();
  ok(f.status === 'ok' && f.count === 3 && f.spacing === 'even' && f.style === 'flat' && f.info?.gussets === 3, `Flat, 6 wide, reach 8, 3, Even: ${f.status} ${f.message || ''}`);
  const s1 = await stats();
  ok(s1.bodies === 1 && Math.abs(s1.v - plain.v) < 10, `one solid, volume ${s1.v.toFixed(2)} against ${plain.v.toFixed(2)}`);
  ok(['min', 'max'].every((k) => s1.bbox[k].every((x, i) => Math.abs(x - plain.bbox[k][i]) < 1e-3)), 'the outside box is unchanged');
  for (let i = 0; i < 3; i++) { const w = await wallAt(i); ok(Math.abs(w.first - 1) < 1e-3 && Math.abs(w.wall - 1.5) < 2e-3, `rib ${i + 1} at ${w.s.toFixed(1)}: the crest stands there, the wall through it is ${w.wall.toFixed(4)}`); }
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await shot('01-three-iso');
  const look = async (d) => { await pc((a) => { const v = window.partcraft.view, V = v.camera.position.constructor; v.lookAlong(new V(...a).normalize(), new V(0, 0, 1)); v.fit(); }, d); await page.waitForTimeout(700); };
  for (const [n, d] of [['02-inside', [0.3, 0.9, -0.5]], ['03-outside', [-0.3, -0.9, -0.5]], ['04-under', [0.3, -0.5, 0.8]]]) { await look(d); await shot(n); }

  console.log('== 2 the flat');
  await page.click('[data-props] [data-sheet-flat]');
  await page.waitForSelector('[data-sheet-flat-svg]', { timeout: 30000 });
  ok(await page.locator('[data-sheet-flat-svg] [data-form="gusset"]').count() === 3 && await page.locator('[data-sheet-flat-svg] [data-form-mark]').count() === 3 && await page.locator('[data-sheet-flat-svg] [data-form-centre]').count() === 0, 'three outlines and three center lines');
  const cut = await page.locator('[data-sheet-flat-svg] .pc-flat-cut').first().getAttribute('d');
  ok((cut.match(/M/g) || []).length === 4 && !/[AZC]/i.test(cut), 'one whole outline, the four sides of the sheet and no cut lines: ' + cut.slice(0, 200));
  ok(await page.locator('[data-sheet-flat-svg] .pc-flat-bend').count() === 1, 'one bend line');
  await page.locator('[data-sheet-flat-svg]').scrollIntoViewIfNeeded(); await shot('05-flat');
  const dxf = await save('[data-props] [data-sheet-dxf]', 'flat.dxf');
  ok((dxf.match(/\r?\nFORMS\r?\n/g) || []).length >= 6, 'the DXF has the marks on the FORMS layer: ' + (dxf.match(/\r?\nFORMS\r?\n/g) || []).length);

  console.log('== 3 a longer and thicker part');
  const before = await places();
  await change(() => window.partcraft.commit('Change', () => { const fs2 = window.partcraft.part.features; fs2.find((x) => x.type === 'sheetflange').length = 50; fs2.find((x) => x.type === 'sheetbase').t = 2; }));
  f = await gusset();
  ok(f.status === 'ok' && JSON.stringify(await places()) === JSON.stringify(before), 'flange 50, thickness 2: same places and reach, no warning: ' + JSON.stringify(await places()) + ' ' + (f.message || ''));
  await change(() => window.partcraft.commit('Back', () => { const fs2 = window.partcraft.part.features; fs2.find((x) => x.type === 'sheetflange').length = 30; fs2.find((x) => x.type === 'sheetbase').t = 1.5; }));

  console.log('== 4 refusals');
  await select('sheetgusset');
  await setNum('Reach', 40); f = await gusset();
  ok(f.status === 'error' && /EdgeFlange1/.test(f.message), 'reach 40 on the 30 flange names the wall: ' + f.message);
  await shot('06-refused');
  await setNum('Reach', 8); await setNum('Count', 30); f = await gusset();
  ok(f.status === 'error' && /overlap/.test(f.message), '30 at width 6 overlap: ' + f.message);
  await setNum('Count', 3);
  await change(() => window.partcraft.commit('Angle', () => { window.partcraft.part.features.find((x) => x.type === 'sheetflange').angle = 150; }));
  f = await gusset();
  ok(f.status === 'error' && /150 degrees/.test(f.message), 'a 150° flange is refused: ' + f.message);
  await change(() => window.partcraft.commit('Angle back', () => { window.partcraft.part.features.find((x) => x.type === 'sheetflange').angle = 90; }));
  ok((await gusset()).status === 'ok', 'back at 90° it builds');

  console.log('== 5 round, spacing, suppress, undo, redo, delete');
  await select('sheetgusset');
  await choose('Style', 'round'); f = await gusset();
  ok(f.status === 'ok' && f.style === 'round' && (await stats()).bodies === 1, 'Round builds: ' + f.status + ' ' + (f.message || ''));
  const w = await wallAt(1); ok(Math.abs(w.wall - 1.5) < 2e-3, 'the wall through a round crest: ' + w.wall.toFixed(4));
  await look([0.3, 0.9, -0.5]); await shot('07-round');
  await choose('Spacing', 'distance'); await setNum('Distance', 15); await setNum('From the end', 10);
  ok(JSON.stringify((await places()).map((p) => p[0])) === '[10,25,40]', 'a set distance from the end: ' + JSON.stringify((await places()).map((p) => p[0])));
  await page.locator('[data-props]').getByLabel('Measure from the other end').check(); await built();
  ok(JSON.stringify((await places()).map((p) => p[0])) === '[90,75,60]', 'from the other end: ' + JSON.stringify((await places()).map((p) => p[0])));
  await choose('Spacing', 'even');
  const ridged = (await stats()).v;
  await change(() => window.partcraft.commit('Suppress', () => { window.partcraft.part.features.find((x) => x.type === 'sheetgusset').suppressed = true; }));
  ok(Math.abs((await stats()).v - plain.v) < 1e-6, 'suppressed: the plain bracket');
  await page.click('.pc-tools [data-cmd="undo"]'); await built();
  ok(!(await gusset()).suppressed && Math.abs((await stats()).v - ridged) < 1e-6, 'Undo: back');
  await page.click('.pc-tools [data-cmd="redo"]'); await built();
  ok((await gusset()).suppressed === true, 'Redo: suppressed again');
  await page.click('.pc-tools [data-cmd="undo"]'); await built();
  await select('sheetgusset');
  await page.locator('body').press('Delete'); await built();
  const confirm = page.locator('dialog[open] button, .modal.show button', { hasText: /^(Delete|OK|Yes)/ }).first();
  if (await confirm.count()) { await confirm.click(); await built(); }
  ok(!(await gusset()) && Math.abs((await stats()).v - plain.v) < 1e-6, 'Delete removes it');
  await page.click('.pc-tools [data-cmd="undo"]'); await built();
  ok(!!(await gusset()), 'Undo brings it back');

  console.log('== 6 save, reopen, check');
  const saved = await text();
  await openText(await make()); await openText(saved);
  f = await gusset();
  ok(f && f.status === 'ok' && f.count === 3 && f.style === 'round' && (await stats()).bodies === 1 && JSON.parse(saved).version === 180, 'saved and reopened, file version ' + JSON.parse(saved).version);
  const check = async () => {
    if (await page.$('[data-sheetcheck]')) await page.click('[data-sheetcheck-run]');
    else { await page.click('[data-features-menu] > summary'); await page.click('[data-features-menu] [data-cmd="sheet-check"]'); }
    await page.waitForSelector('[data-sheetcheck-count]', { timeout: 30000 }); await page.waitForTimeout(400);
    return { codes: await page.locator('[data-sheetcheck-row-item]').evaluateAll((l) => l.map((x) => x.dataset.sheetcheckRowItem)), words: (await page.textContent('[data-sheetcheck]')).replace(/\s+/g, ' ') };
  };
  const clean = await check(); await shot('08-check-clean');
  ok(!clean.codes.includes('gusset') && !clean.codes.includes('form-near-bend') && !clean.codes.includes('no-flat'), 'Check sheet metal says nothing of the gussets: ' + JSON.stringify(clean.codes));
  await change(() => window.partcraft.commit('Short', () => { window.partcraft.part.features.find((x) => x.type === 'sheetflange').length = 5; }));
  const bad = await check(); await shot('09-check-short');
  ok(bad.codes.includes('gusset') && /BendGusset1 no longer fits: The reach is longer than the flat wall of EdgeFlange1/.test(bad.words), 'shortened to 5: the finding names the gusset: ' + bad.words.slice(0, 400));
  ok(!problems.length, `no console errors (${n429} lab request-limit 429s set aside): ` + problems.join(' | '));
} catch (e) { fail++; console.log('  FAIL ' + (e.stack || e)); if (problems.length) console.log(problems.join('\n')); await shot('zz-failure').catch(() => {}); }
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
