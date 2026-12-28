/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// time-limit: 560
/**
 * browser-sheet-form-body.mjs — MW.1676: a form from a body and formed shapes across a bend in /lab/partcraft, a person's path: the
 * brief's five steps (three raised bars from a part file with an end cut through, Save as a form and place it in a new part, shapes
 * on a bend picked by a click, the flat pattern and the DXF, a changed angle and thickness, the refusals, reopen).
 *   node tools/partcraft-test/browser-sheet-form-body.mjs [1|2]   (half 1: steps 1 to 3; half 2: steps 4, 5 and a body of the part;
 *   each takes about 5 minutes on a loaded server)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const { launch, labCookie, machine, BASE } = await import('../gpu-remote/browser.mjs');
const { quietInit } = await import('./browser-harness.mjs');
const OUT = path.join(REPO, 'tmp/mw1676');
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
const control = (label) => page.locator('[data-props] label', { hasText: label }).first().locator('xpath=following-sibling::*[1]/descendant-or-self::*[self::input or self::select][1]');
const setNum = async (label, v) => { const c = control(label); await c.fill(String(v)); await c.press('Enter'); await built(); };
const choose = async (label, v) => { await control(label).selectOption(v); await built(); };
const select = async (type) => { await pc((ty) => window.partcraft.selectFeature(window.partcraft.part.features.find((f) => f.type === ty).id), type); await page.waitForTimeout(200); };
const text = () => pc(() => window.partcraft.P.toJSON(window.partcraft.part));
const save = async (sel, name) => { const [d] = await Promise.all([page.waitForEvent('download'), page.click(sel)]); const f = path.join(OUT, name); await d.saveAs(f); return fs.readFileSync(f, 'utf8'); };
const forms = async () => (await feats()).filter((f) => f.type === 'sheetform');
const form = async () => (await forms()).at(-1);
const stats = () => pc(() => ({ v: window.partcraft.regen.stats.volume, bodies: window.partcraft.regen.stats.bodies }));
const menu = async (cmd) => { await page.click('[data-features-menu] > summary'); await page.click(`[data-features-menu] [data-cmd="${cmd}"]`); await built(); };
const openText = async (s) => { await pc((x) => window.partcraft.openText(x, 'Form.partcraft.json'), s); await built(); };
const look = async (d) => { await pc((a) => { const v = window.partcraft.view, V = v.camera.position.constructor; v.lookAlong(new V(...a).normalize(), new V(0, 0, 1)); v.fit(); }, d); await page.waitForTimeout(700); };
/** Part B: 100 x 60 x 1, radius 1, a 90 degree edge flange 30 high, and a sketch of points on the base wall. */
const make = (pts) => pc((points) => {
  const { P, S } = window.partcraft;
  const part = P.newPart('Formed');
  const sk = S.newSketch(); S.addRect(sk, [0, 0], [100, 60]);
  const top = sk.entities.filter((e) => e.type === 'line')[2].id;
  const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
  const base = P.addFeature(part, 'sheetbase', { sketch: s.id, t: 1, r: 1, k: 0.44 });
  P.addFeature(part, 'sheetflange', { edge: { faces: [`${base.id}.end`, `${base.id}.side:${top}`], at: [50, 60, 1] }, angle: 90, length: 30 });
  const pk = S.newSketch(); for (const [x, y] of points) S.addPoint(pk, x, y);
  P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: pk });
  return P.toJSON(part);
}, pts);
/** Part A: the rounded bar, a half round 6 wide and 3 high, `len` long, standing on its flat face. */
const barFile = async (name, len) => {
  const s = await pc((n) => {
    const { P, S } = window.partcraft, part = P.newPart('Bar'), sk = S.newSketch();
    const a = S.addPoint(sk, 3, 0), b = S.addPoint(sk, -3, 0);
    S.addArc(sk, [0, 0], a.id || a, b.id || b); S.addLine(sk, b.id || b, a.id || a);
    const f = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
    P.addFeature(part, 'extrude', { sketch: f.id, op: 'add', end: 'blind', depth: n });
    return P.toJSON(part);
  }, len);
  const file = path.join(OUT, name); fs.writeFileSync(file, s); return file;
};
const flatView = async () => { await page.click('[data-props] [data-sheet-flat]'); await page.waitForSelector('[data-sheet-flat-svg]', { timeout: 60000 }); };

const HALF = process.argv[2] || '';
let f;
try {
  await page.goto(BASE + '/lab/partcraft', { waitUntil: 'domcontentloaded', timeout: 90000 });
  console.log('url ' + page.url() + ' | ' + await machine(page));
  await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 90000 });
  await built();
  await openText(await make([[20, 30], [50, 30], [80, 30]]));
  const plain = await stats();

  if (HALF !== '2') {
  console.log('== 1: three raised bars from a part file');
  await menu('sheetform');
  await choose('Shape', 'body');
  f = await form();
  ok(f.shape === 'body' && f.status === 'error' && /Pick a body/.test(f.message), 'From a body asks for the body: ' + f.message);
  await page.setInputFiles('[data-punch-file]', await barFile('bar.partcraft.json', 20));
  await page.waitForFunction(() => window.partcraft.part.features.at(-1).punch, null, { timeout: 60000 }); await built();
  f = await form();
  ok(f.status === 'ok' && f.info?.forms === 3 && (await stats()).bodies === 1, `three bars, one solid: ${f.status} ${f.message || ''}`);
  const propsText = async () => (await page.textContent('[data-props]')).replace(/\s+/g, ' ');
  ok(/20 × 6 × 3/.test(await propsText()) && /Rests on/.test(await propsText()) && /Cuts through/.test(await propsText()), 'the panel shows the punch 20 × 6 × 3, Rests on and Cuts through');
  const closed = await stats();
  await look([-0.5, -0.7, -0.6]); await shot('01-bars');
  await page.getByRole('checkbox', { name: /far end/ }).check(); await built();
  f = await form();
  ok(f.status === 'ok' && f.punch.through.length === 1 && (await stats()).v < closed.v - 10 && (await stats()).bodies === 1, `an end of each bar is open: ${f.status} ${f.message || ''} ${closed.v.toFixed(1)} → ${(await stats()).v.toFixed(1)}`);
  await look([-0.8, -0.4, -0.4]); await shot('02-open');
  await page.keyboard.press('Control+z'); await built();
  ok((await form()).punch.through.length === 0, 'Undo is one step');
  await page.keyboard.press('Control+y'); await built();

  console.log('== 2: save as a form, a new part, a part without the list');
  await page.click('[data-props] [data-form-save]');
  await page.fill('input[data-form-name]', 'Bar 20');
  await page.getByRole('button', { name: 'Save as a form' }).last().click();
  await page.waitForFunction(() => window.partcraft.part.features.at(-1).form === 'Bar 20', null, { timeout: 30000 }).catch(() => {}); await built();
  f = await form();
  ok(f.form === 'Bar 20', 'saved as Bar 20: ' + f.form);
  await page.click('[data-props] [data-form-yours]');
  await page.waitForSelector('[data-forms-item="Bar 20"]');
  ok(await page.locator('[data-forms-item="Bar 20"] [data-form-picture] polygon').count() === 1 && /a body, 20 × 6 × 3/.test(await page.textContent('[data-forms-item="Bar 20"]')), 'Your forms lists it with a small picture');
  await shot('03-forms');
  await page.getByRole('button', { name: 'Close' }).last().click();
  const carried = await text();
  ok(JSON.parse(carried).version === 243 && JSON.parse(carried).ownForms?.[0]?.name === 'Bar 20', 'the part file carries it, version ' + JSON.parse(carried).version);
  await openText(await make([[30, 30]]));
  await menu('sheetform');
  await choose('Shape', 'form:Bar 20');
  f = await form();
  ok(f.status === 'ok' && f.shape === 'body' && f.form === 'Bar 20', `a new part places it from the list: ${f.status} ${f.message || ''}`);
  await pc(() => localStorage.removeItem('partcraft.sheetForms'));
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 90000 }); await built();
  await openText(carried);
  f = await form();
  ok(f.status === 'ok' && (await stats()).bodies === 1, `the saved part builds where the list is empty: ${f.status} ${f.message || ''}`);

  console.log('== 3: across the bend');
  await openText(await make([[30, 30]]));
  await menu('sheetform');
  await choose('Place', 'bend');
  ok(/pick the bend/.test((await form()).message || ''), 'On a bend asks for the bend');
  await look([-0.3, 0.7, -0.6]);
  await page.click('[data-props] [data-sheet-slot="bend"]');
  const at = await onBend();
  ok(!!at, 'a click point on the bend');
  if (at) { await page.mouse.click(at.x, at.y); await built(); }
  f = await form();
  ok(f.status === 'ok' && /\.0$/.test(f.bend) && Math.abs(f.from - 50) < 0.01, `dimple 8 across the picked bend: ${f.status} ${f.message || ''} ${f.bend} at ${f.from}`);
  await setNum('Distance from the end', 30);
  ok((await form()).from === 30 && (await form()).status === 'ok' && (await stats()).bodies === 1, 'moved along the bend, one solid');
  await look([-0.5, 0.7, -0.4]); await shot('04-dimple-bend');
  await choose('Shape', 'bridge');
  await setNum('Turn', 90);
  f = await form();
  ok(f.status === 'ok' && f.shape === 'bridge' && f.place === 'bend' && (await stats()).bodies === 1, `bridge turned across the bend: ${f.status} ${f.message || ''}`);
  await shot('05-bridge-bend');
  await choose('Shape', 'body');
  await page.setInputFiles('[data-punch-file]', await barFile('bar.partcraft.json', 20));
  await page.waitForFunction(() => window.partcraft.part.features.at(-1).punch, null, { timeout: 60000 }); await built();
  await setNum('Turn', 90);
  f = await form();
  ok(f.status === 'ok' && f.shape === 'body' && f.place === 'bend' && (await stats()).bodies === 1, `the bar turned across the bend: ${f.status} ${f.message || ''}`);
  await look([-0.5, 0.7, -0.4]); await shot('06-bar-bend');
  await setNum('Count', 3);
  await page.waitForFunction(() => window.partcraft.regen.results.get(window.partcraft.part.features.at(-1).id)?.info?.forms === 3, null, { timeout: 60000 }).catch(() => {});
  f = await form();
  ok(f.status === 'ok' && f.count === 3 && f.info?.forms === 3, `a row of three: ${f.status} ${f.message || ''} ${f.count} ${f.info?.forms}`);
  ok(!(await propsText()).includes('Distance from the end'), 'an even row places itself: no distance field');
  await setNum('Count', 1);
  const nine = [];
  for (const shape of ['dimple', 'emboss', 'louver', 'bridge', 'knockout', 'lance', 'flange']) {
    await choose('Shape', shape);
    if (shape === 'louver' || shape === 'bridge') { await setNum('Length', 14); await setNum('Turn', 90); }
    if (shape === 'knockout') await setNum('Diameter', 12);
    if (shape === 'lance') await setNum('Turn', 90);
    const g = await form();
    nine.push(`${shape} ${g.status}${g.status === 'ok' ? '' : ' ' + g.message}`);
  }
  ok(nine.every((s) => / ok$/.test(s)), 'every ready shape on the bend: ' + nine.join(', '));
  await choose('Shape', 'lance'); await setNum('Turn', 90);

  }
  if (HALF !== '1') {
  console.log('== 4: the flat pattern and the DXF');
  await openText(await make([[30, 30]]));
  await menu('sheetform');
  await choose('Place', 'bend');
  await look([-0.3, 0.7, -0.6]);
  await page.click('[data-props] [data-sheet-slot="bend"]');
  const at1 = await onBend(); if (at1) { await page.mouse.click(at1.x, at1.y); await built(); }
  await choose('Shape', 'lance'); await setNum('Turn', 90);
  await flatView();
  ok(await page.locator('[data-sheet-flat-svg] [data-form="lance"]').count() === 1 && await page.locator('[data-sheet-flat-svg] [data-slit]').count() === 3, 'the lance on the bend is marked, with its three cut sides');
  await shot('07-flat-lance');
  const dxf = await save('[data-props] [data-sheet-dxf]', 'bend.dxf');
  ok(/\nFORMS\r?\n/.test(dxf), 'the DXF has the FORMS layer');
  await openText(await make([[30, 30]]));
  await menu('sheetform');
  await choose('Shape', 'body');
  await page.setInputFiles('[data-punch-file]', await barFile('bar.partcraft.json', 20));
  await page.waitForFunction(() => window.partcraft.part.features.at(-1).punch, null, { timeout: 60000 }); await built();
  await page.getByRole('checkbox', { name: /far end/ }).check(); await built();
  await choose('Place', 'bend');
  await look([-0.3, 0.7, -0.6]);
  await page.click('[data-props] [data-sheet-slot="bend"]');
  const at2 = await onBend(); if (at2) { await page.mouse.click(at2.x, at2.y); await built(); }
  await setNum('Turn', 90);
  f = await form();
  ok(f.status === 'ok' && f.punch.through.length === 1, `the bar with an open end across the bend: ${f.status} ${f.message || ''}`);
  await flatView();
  ok(await page.locator('[data-sheet-flat-svg] [data-form="body"]').count() === 1 && await page.locator('[data-sheet-flat-svg] [data-slit]').count() === 1, 'flat: its mark and one cut line');
  await shot('08-flat-bar');
  const dxf2 = await save('[data-props] [data-sheet-dxf]', 'bar.dxf');
  ok(/\nFORMS\r?\n/.test(dxf2) && /\n(LWPOLYLINE|POLYLINE)\r?\n\s*8\r?\nFORMS/.test(dxf2), 'the DXF has the outline on FORMS');

  console.log('== 5: the angle and the thickness change, the refusals');
  await select('sheetflange'); await setNum('Angle', 120);
  await select('sheetbase'); await setNum('Thickness', 1.5);
  f = await form();
  ok(f.status === 'ok' && (await feats()).every((g) => g.status === 'ok') && (await stats()).bodies === 1, `120°, 1.5 thick: everything follows: ${(await feats()).filter((g) => g.status !== 'ok').map((g) => g.message).join(' ')}`);
  await look([-0.5, 0.7, -0.4]); await shot('09-120');
  const kept = await text();
  await openText(await make([])); await openText(kept);
  ok((await form()).status === 'ok' && (await form()).place === 'bend', 'saved and reopened');
  await pc((id) => window.partcraft.selectFeature(id), (await form()).id); await page.waitForTimeout(300);
  await page.setInputFiles('[data-punch-file]', await barFile('long.partcraft.json', 120));
  await page.waitForTimeout(500); await built();
  await setNum('Turn', 0);
  f = await form();
  ok(f.status === 'error' && /(wider than the bend|too tall)/.test(f.message), 'a shape wider than the bend is refused in words: ' + f.message);
  await shot('10-wide');
  const tall = await pc(() => { const { P, S } = window.partcraft, part = P.newPart('Tall'), sk = S.newSketch(); S.addRect(sk, [0, 0], [8, 8]); const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk }); P.addFeature(part, 'extrude', { sketch: s.id, op: 'add', end: 'blind', depth: 6 }); return P.toJSON(part); });
  const tallFile = path.join(OUT, 'tall.partcraft.json'); fs.writeFileSync(tallFile, tall);
  await page.setInputFiles('[data-punch-file]', tallFile);
  await page.waitForTimeout(500); await built();
  f = await form();
  ok(f.status === 'error' && /too tall/.test(f.message), 'a body too tall is refused in words: ' + f.message);
  await pc((id) => window.partcraft.commit('Suppress', () => { window.partcraft.part.features.find((g) => g.id === id).suppressed = true; }), f.id); await built();
  ok((await feats()).every((g) => g.status === 'ok' || g.status === 'suppressed'), 'suppressed: the plain sheet');

  console.log('== a body modeled in the part itself');
  await openText(await make([[30, 30]]));
  await pc(() => window.partcraft.commit('Punch body', () => { const { P, S } = window.partcraft, part = window.partcraft.part, sk = S.newSketch(); S.addRect(sk, [120, 10], [130, 16]); const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk }); P.addFeature(part, 'extrude', { sketch: s.id, op: 'add', end: 'blind', depth: 3 }); }));
  await built();
  ok((await stats()).bodies === 2, 'a second body beside the sheet');
  await menu('sheetform');
  await choose('Shape', 'body');
  await look([-0.3, -0.5, -0.8]);
  await page.click('[data-props] [data-punch-pick]');
  const onPunch = await pc(() => {
    const P = window.partcraft, m = P.regen.mesh, v = P.view, cam = v.camera, r = v.canvas.getBoundingClientRect();
    for (let t = 0; t < m.triFace.length; t++) {
      const c = [0, 1, 2].map((j) => [0, 1, 2].reduce((s, k) => s + m.positions[m.indices[t * 3 + k] * 3 + j] / 3, 0));
      if (c[0] < 110) continue;
      const q = cam.position.clone().set(...c).project(cam), x = r.left + (q.x + 1) / 2 * r.width, y = r.top + (1 - q.y) / 2 * r.height;
      const h = v.pickAt(x, y, { planes: false });
      if (h?.kind === 'face' && document.elementFromPoint(x, y) === v.canvas && m.triFace[t] === h.face) return { x, y };
    }
    return null;
  });
  ok(!!onPunch, 'a click point on the body');
  if (onPunch) { await page.mouse.click(onPunch.x, onPunch.y); await built(); }
  f = await form();
  ok(f.status === 'ok' && f.punch.from && (await stats()).bodies === 1, `it is the punch and no longer part of the sheet: ${f.status} ${f.message || ''} ${(await stats()).bodies}`);
  await shot('11-own-body');
  }
} catch (e) { fail++; console.log('  FAIL ' + e.message); await shot('99-error').catch(() => {}); }
ok(!problems.length, 'no console errors: ' + problems.slice(0, 4).join(' | '));
await browser.close();
console.log(`\n${pass} passed, ${fail} failed${n429 ? ' (' + n429 + ' requests limited)' : ''}`);
process.exit(fail ? 1 : 0);
