#!/usr/bin/env node
// gpu-with: tools/gpu-remote public_html/assets/apps/partcraft/dev public_html/assets/scripts
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-mw826.mjs — Offset body and Combine's cut gap (0.15; MW.1443: Sides only), by clicks in /lab/partcraft on the Exact Solids add-on:
 * a 20 mm cube offset by +0.2 / -0.2, a 10 mm pin cut out of a block with a gap of 0.15, a filleted part with a boss, the
 * distance changed with Undo and save / reopen, a shrink that is refused in words, and the default kernel saying what it needs.
 *   PC_EXACT=0 node tools/partcraft-test/browser-mw826.mjs [--out <dir>]
 */
import { startHarness, cliArgs } from './browser-harness.mjs';

const args = cliArgs();
const h = await startHarness({ ...args, out: args.out.endsWith('partcraft') ? 'tmp/shots/mw826' : args.out, exact: false });
const { page, ok, pc, built, shot, nearRel } = h;
const PI = Math.PI;
const near = (a, b, r = 1e-6) => nearRel(a, b, r);

const setAddon = (on) => pc((on) => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}) }; if (on) { p.on['exact-solids'] = true; if (p.off) delete p.off['exact-solids']; } else delete p.on['exact-solids']; localStorage.setItem(k, JSON.stringify(p)); }, on);
const bodies = () => pc(() => (window.partcraft.regen.bodies || []).map((b) => ({ id: b.id, volume: b.volume, size: [0, 1, 2].map((k) => b.bbox.max[k] - b.bbox.min[k]) })));
const vol = () => pc(() => window.partcraft.regen.stats?.volume ?? null);
const bad = () => pc(() => [...window.partcraft.regen.results].filter(([, r]) => r.status !== 'ok').map(([k, r]) => k + ': ' + r.status + ' ' + (r.message || '')).join('; '));
const last = () => pc(() => window.partcraft.part.features.at(-1));
const addonUp = () => page.waitForFunction(() => !!window.ccExactSolids, null, { timeout: 30000 });   // the add-on mounts after the app
const open = async (json) => { if (await pc(() => !!JSON.parse(localStorage.getItem('cc-addons:partcraft') || '{}').on?.['exact-solids'])) await addonUp(); await built(); await page.waitForTimeout(400); await built(); await pc((t) => window.partcraft.openText(t, 'x.partcraft.json'), json); await built(); await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(200); };
const menu = async (cmd) => { await page.click('[data-features-menu] > summary'); await page.click(`[data-features-menu] [data-cmd="${cmd}"]`); await built(); };
const control = (label) => page.locator('[data-props] label', { hasText: label }).first().locator('xpath=following-sibling::*[1]/descendant-or-self::*[self::input or self::select][1]');
const type = async (label, v) => { const c = control(label); await c.fill(String(v)); await c.press('Enter'); await page.waitForTimeout(150); await built(); };
const panelText = () => page.evaluate(() => document.querySelector('[data-props]')?.textContent || '');
const size = (b) => b.size.map((v) => Math.round(v * 1e6) / 1e6).join(' x ');
const all = (b, v) => b.size.every((s) => Math.abs(s - v) < 1e-5);

const cube = () => pc(() => {
  const { P, S } = window.partcraft, part = P.newPart('Cube');
  const s = S.newSketch(); S.addRect(s, [0, 0], [20, 20]);
  const sk = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: s });
  P.addFeature(part, 'extrude', { sketch: sk.id, depth: 20 });
  return P.toJSON(part);
});
const pin = () => pc(() => {
  const { P, S } = window.partcraft, part = P.newPart('Pin');
  const sk = (draw) => { const s = S.newSketch(); draw(s); return P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: s }).id; };
  P.addFeature(part, 'extrude', { sketch: sk((s) => S.addRect(s, [-15, -15], [15, 15])), depth: 10 });
  P.addFeature(part, 'extrude', { sketch: sk((s) => S.addCircle(s, [0, 0], 5)), depth: 20, op: 'new' });
  return P.toJSON(part);
});
const boss = () => pc(() => {
  const { P, S } = window.partcraft, part = P.newPart('Boss');
  const sk = (draw) => { const s = S.newSketch(); draw(s); return P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: s }).id; };
  P.addFeature(part, 'extrude', { sketch: sk((s) => S.addRect(s, [0, 0], [30, 30])), depth: 10 });
  P.addFeature(part, 'extrude', { sketch: sk((s) => S.addCircle(s, [15, 15], 5)), depth: 18 });
  return P.toJSON(part);
});

try {
  await h.open();             // the add-on switch is kept in the page's own storage, so a page has to be there first
  await setAddon(true);
  await h.open();
  await addonUp();
  console.log('\n== 1. a 20 mm cube, offset by +0.2 and -0.2');
  await open(await cube());
  ok(await pc(() => !!window.ccExactSolids) && near(await vol(), 8000), `Exact Solids is on, the cube is built: ${await vol()}`);
  const tip = await page.evaluate(() => document.querySelector('[data-features-menu] [data-cmd="offsetbody"]')?.title || '');
  ok(/Grow or shrink whole solid bodies/.test(tip), `More › Offset body is there: "${tip}"`);
  await menu('offsetbody');
  let f = await last();
  ok(f.type === 'offsetbody' && f.d === 0.5, `More › Offset body adds a step (distance ${f.d}, ${f.name})`);
  ok(/Distance \(mm\)/.test(await panelText()) && /Bodies to offset/.test(await panelText()) && /Corners stay sharp/.test(await panelText()), 'its panel has the distance, the bodies and the note');
  await type('Distance (mm)', 0.2);
  let b = await bodies();
  ok(b.length === 1 && all(b[0], 20.4) && near(b[0].volume, 20.4 ** 3) && !(await bad()), `+0.2: ${size(b[0])} mm, volume ${b[0].volume} (${await bad()})`);
  await shot('cube-plus');
  await type('Distance (mm)', -0.2);
  b = await bodies();
  ok(all(b[0], 19.6) && near(b[0].volume, 19.6 ** 3), `-0.2: ${size(b[0])} mm`);
  const tree = await page.evaluate(() => document.body.textContent.includes('−0.2'));
  ok(tree, 'the history shows the signed distance beside the step');

  console.log('\n== 4. the history: change, Undo, save and reopen');
  await page.click('.pc-tools [data-cmd="undo"]'); await built();
  b = await bodies();
  ok(all(b[0], 20.4), `Undo goes back to +0.2: ${size(b[0])}`);
  await page.click('.pc-tools [data-cmd="redo"]'); await built();
  b = await bodies();
  ok(all(b[0], 19.6), `Redo: ${size(b[0])}`);
  const saved = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  await h.open();
  await open(saved);
  b = await bodies();
  f = await last();
  ok(f.type === 'offsetbody' && f.d === -0.2 && all(b[0], 19.6), `saved, page reloaded and opened again: distance ${f.d}, ${size(b[0])}`);

  console.log('\n== 5. too large a shrink is refused in words');
  await pc((id) => window.partcraft.selectFeature(id), f.id); await page.waitForTimeout(200);
  await type('Distance (mm)', -10);
  const why = await bad();
  b = await bodies();
  ok(/cannot be shrunk by 10 mm/.test(why) && all(b[0], 20) && near(b[0].volume, 8000), `refused: "${why}"; the cube stays ${size(b[0])}`);
  ok(/cannot be shrunk/.test(await page.evaluate(() => document.body.textContent)), 'the words are on the page');
  await shot('cube-refused');

  console.log('\n== 2. a 10 mm pin and a block: Combine cut with a gap of 0.15');
  await open(await pin());
  const bs0 = await bodies();
  await menu('combine');
  if (await page.locator('[data-combine-apply]').count()) { await page.click('[data-combine-apply]'); await built(); }   // 0.16 MW.1152: Combine waits for Apply
  f = await last();
  ok(f.type === 'combine' && f.target === bs0[0].id && f.tools[0] === bs0[1].id, `More › Combine: target ${f.target}, tool ${f.tools}`);
  await control('Operation').selectOption('cut'); await page.waitForTimeout(150); await built();
  await type('Cut gap (mm)', 0.15);
  f = await last(); b = await bodies();
  const hole = await pc((id) => { const r = window.partcraft.regen; return r.faces.filter((x, i) => r.faceBody[i] === id && x.type === 'cylinder').map((x) => x.r); }, f.target);
  ok(f.gap === 0.15 && hole.length === 1 && Math.abs(hole[0] - 5.15) < 1e-9, `the hole is ${2 * hole[0]} mm across (10.3) (${await bad()})`);
  const p = b.find((x) => x.id === f.tools[0]), blk = b.find((x) => x.id === f.target);
  ok(b.length === 2 && p && Math.abs(p.size[0] - 10) < 1e-5 && near(p.volume, PI * 25 * 20) && near(blk.volume, 9000 - PI * 5.15 ** 2 * 10), `the pin is still ${p?.size[0]} mm across (volume ${p?.volume}); block ${blk?.volume}`);
  const keep = await page.evaluate(() => { const l = [...document.querySelectorAll('[data-props] label')].find((x) => /Keep the tool/i.test(x.textContent)); const i = l?.querySelector('input'); return i ? { c: i.checked, d: i.disabled } : null; });
  ok(keep && keep.c && keep.d, `"keep the tool bodies" is ticked and greyed with a gap (${JSON.stringify(keep)})`);
  ok(/The tool bodies stay, unchanged/.test(await panelText()), 'the panel says what the gap does');
  await shot('pin-gap');
  await page.click('.pc-tools [data-cmd="undo"]'); await built();
  b = await bodies(); f = await last();
  ok(!f.gap && b.length === 1, `Undo takes the gap away: the tool is used up again (${b.length} body)`);
  await page.click('.pc-tools [data-cmd="redo"]'); await built();
  const saved2 = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  await h.open(); await open(saved2);
  ok((await last()).gap === 0.15 && (await bodies()).length === 2, 'the gap is kept by save and reopen');

  console.log('\n== 3. a part with a fillet and a boss');
  await open(await boss());
  await pc(() => {
    const { part, regen, P } = window.partcraft;
    const e = regen.edges.find((x) => x.type === 'line' && [x.a, x.b].every((q) => Math.abs(q[0]) < 1e-6 && Math.abs(q[1]) < 1e-6));
    P.addFeature(part, 'fillet', { edges: [{ faces: e.faces, at: e.at }], r: 3 });
    window.partcraft.rebuild();
  });
  await built();
  const v0 = await vol();
  ok(!(await bad()), `the filleted block with a boss builds: ${v0}`);
  await menu('offsetbody');
  b = await bodies();
  ok(!(await bad()) && (await vol()) > v0 && b.length === 1 && Math.abs(b[0].size[0] - 31) < 0.01 && Math.abs(b[0].size[2] - 19) < 0.01, `offset by 0.5 the volume grows: ${v0} -> ${await vol()}, ${size(b[0])} (${await bad()})`);
  await shot('boss-offset');

  console.log('\n== 6. MW.1443: Offset body, sides only');
  const sel = async (attr, v) => { await page.selectOption(`[data-props] [${attr}]`, v); await page.waitForTimeout(150); await built(); };
  const is = (b, want) => b && b.size.every((v, i) => Math.abs(v - want[i]) < 1e-5);
  const screenOf = (p) => pc((p) => { const v = window.partcraft.view, cam = v.camera, q = cam.position.clone().set(p[0], p[1], p[2]).project(cam), r = v.canvas.getBoundingClientRect(); return [r.left + (q.x + 1) / 2 * r.width, r.top + (1 - q.y) / 2 * r.height]; }, p);
  await open(await cube());
  await menu('offsetbody');
  await type('Distance (mm)', 0.2);
  await sel('data-offset-faces', 'sides');
  f = await last(); b = await bodies();
  ok(f.sides?.axis === 'z' && is(b[0], [20.4, 20.4, 20]) && !(await bad()), `Faces: Sides only, height Z, +0.2: ${size(b[0])} (${await bad()})`);
  ok(/Height direction/.test(await panelText()) && /level section/.test(await panelText()), 'the panel has the height direction and says what moves');
  ok(/grows each solid sideways/.test(await panelText()) && !/on every side/.test(await panelText()), 'the note under the panel speaks of sideways, not every side');
  // the page also carries the language file as text, so the row's own words are looked for: a number, then ", sides"
  const hist = await pc(() => [...document.querySelectorAll('body *:not(script)')].filter((e) => !e.children.length).map((e) => e.textContent).find((x) => /0\.2.{0,6}, sides$/.test(x.trim())) || '');
  ok(/\+0\.2.*, sides/.test(hist), `the history row says sides: "${hist}"`);
  await shot('sides-cube');
  await sel('data-offset-height', 'x'); b = await bodies();
  ok(is(b[0], [20, 20.4, 20.4]), `height X: ${size(b[0])}`);
  await page.click('.pc-tools [data-cmd="undo"]'); await built();
  ok(is((await bodies())[0], [20.4, 20.4, 20]), `Undo: ${size((await bodies())[0])}`);
  await page.click('.pc-tools [data-cmd="redo"]'); await built();
  ok(is((await bodies())[0], [20, 20.4, 20.4]), `Redo: ${size((await bodies())[0])}`);
  const saved3 = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  await h.open(); await open(saved3);
  f = await last(); b = await bodies();
  ok(f.sides?.axis === 'x' && is(b[0], [20, 20.4, 20.4]), `saved, reloaded, opened: ${JSON.stringify(f.sides)}, ${size(b[0])}`);
  await pc((id) => window.partcraft.selectFeature(id), f.id); await page.waitForTimeout(200);
  await sel('data-offset-height', 'z');
  await type('Distance (mm)', -10);
  let why6 = await bad(); b = await bodies();
  ok(/cannot be offset sideways by −10 mm/.test(why6) && is(b[0], [20, 20, 20]), `-10 refused in words: "${why6}"; the cube stays ${size(b[0])}`);
  await shot('sides-refused');
  // a face as the height direction: pick it by a click, then turn the body before the step
  await open(await pc(() => {
    const { P, S } = window.partcraft, part = P.newPart('Block');
    const s = S.newSketch(); S.addRect(s, [0, 0], [20, 30]);
    const sk = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: s });
    const A = P.addFeature(part, 'extrude', { sketch: sk.id, depth: 40 });
    P.addFeature(part, 'movebody', { bodies: [A.id], mode: 'rotate', axis: { kind: 'world', axis: 'z' }, angle: 0 });
    P.addFeature(part, 'offsetbody', { d: 0.2, sides: { axis: 'z' } });
    return P.toJSON(part);
  }));
  f = await last();
  await pc((id) => window.partcraft.selectFeature(id), f.id); await page.waitForTimeout(200);
  await page.click('[data-props] [data-bslot="sides"]');
  { const [x, y] = await screenOf([20, 15, 20]); await page.mouse.click(x, y); await page.waitForTimeout(200); await built(); }
  f = await last(); b = await bodies();
  ok(f.sides?.ref?.kind === 'face' && is(b[0], [20, 30.4, 40.4]) && !(await bad()), `a side face picked as the height direction (looks along X): ${JSON.stringify(f.sides?.ref?.face?.name)}, ${size(b[0])} (${await bad()}; ${await h.statusText()})`);
  await pc(() => { const { part } = window.partcraft; part.features.find((x) => x.type === 'movebody').angle = 90; window.partcraft.rebuild(); });
  await built(); b = await bodies();
  ok(is(b[0], [30.4, 20, 40.4]) && !(await bad()), `that body turned 90 degrees: the height direction follows the face: ${size(b[0])} (${await bad()})`);
  await shot('sides-face');

  console.log('\n== 7. MW.1443: a cut with a gap at the sides only, and the filleted part with a boss');
  await open(await pc(() => {
    const { P, S } = window.partcraft, part = P.newPart('Pocket');
    const sk = (draw) => { const s = S.newSketch(); draw(s); return P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: s }).id; };
    P.addFeature(part, 'extrude', { sketch: sk((s) => S.addRect(s, [-15, -15], [15, 15])), depth: 10 });
    P.addFeature(part, 'extrude', { sketch: sk((s) => S.addCircle(s, [0, 0], 5)), depth: 6, op: 'new' });
    return P.toJSON(part);
  }));
  await menu('combine');
  if (await page.locator('[data-combine-apply]').count()) { await page.click('[data-combine-apply]'); await built(); }
  await control('Operation').selectOption('cut'); await page.waitForTimeout(150); await built();
  if (await page.locator('[data-combine-apply]').count()) { await page.click('[data-combine-apply]'); await built(); }
  await type('Cut gap (mm)', 0.15);
  await sel('data-offset-faces', 'sides');
  f = await last(); b = await bodies();
  const pocket = await pc((ids) => { const r = window.partcraft.regen; const of = (id) => r.faces.filter((x, i) => r.faceBody[i] === id); return { hole: of(ids[0]).filter((x) => x.type === 'cylinder').map((x) => x.r), floor: of(ids[0]).filter((x) => x.type === 'plane' && Math.abs(Math.abs(x.n[2]) - 1) < 1e-9).map((x) => x.at[2]), pin: of(ids[1]).filter((x) => x.type === 'plane').map((x) => x.at[2]) }; }, [f.target, f.tools[0]]);
  ok(f.sides?.axis === 'z' && pocket.hole.length === 1 && Math.abs(pocket.hole[0] - 5.15) < 1e-9, `the hole reads ${2 * pocket.hole[0]} mm across (10.3) (${await bad()})`);
  const pinEnd = Math.max(...pocket.pin), floor = pocket.floor.find((z) => Math.abs(z - pinEnd) < 1e-6);
  ok(floor !== undefined, `the pin's end (z ${pinEnd}) touches the pocket floor: distance 0 (flat faces of the block at z ${pocket.floor.map((z) => +z.toFixed(6))})`);
  await shot('sides-pocket');
  await open(await boss());
  await pc(() => { const { part, regen, P } = window.partcraft; const e = regen.edges.find((x) => x.type === 'line' && [x.a, x.b].every((q) => Math.abs(q[0]) < 1e-6 && Math.abs(q[1]) < 1e-6)); P.addFeature(part, 'fillet', { edges: [{ faces: e.faces, at: e.at }], r: 3 }); window.partcraft.rebuild(); });
  await built();
  const v1 = await vol();
  await menu('offsetbody');
  await sel('data-offset-faces', 'sides');
  b = await bodies();
  ok(!(await bad()) && (await vol()) > v1 && b.length === 1 && Math.abs(b[0].size[0] - 31) < 0.01 && Math.abs(b[0].size[2] - 18) < 0.01, `the filleted part with a boss, +0.5 sides only: ${size(b[0])}, the height unchanged (${await bad()})`);
  await shot('sides-boss');
  const sidesStep = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));

  console.log('\n== 5b. without Exact Solids it says it needs it');
  const withStep = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  await setAddon(false);
  await h.open();
  await open(await cube());
  const nb = await page.evaluate(() => { const x = document.querySelector('[data-features-menu] [data-cmd="offsetbody"]'); return x ? { notBuilt: x.hasAttribute('data-not-built'), title: x.title } : null; });
  ok(nb && /needs Exact Solids/.test(nb.title), `More › Offset body is marked: "${nb?.title}"`);
  await page.click('[data-features-menu] > summary'); await page.click('[data-features-menu] [data-cmd="offsetbody"]');
  await page.waitForTimeout(200);
  const said = await h.statusText();
  ok(/needs Exact Solids/.test(said) && (await last()).type === 'extrude', `clicking it says: "${said}" and adds nothing`);
  await open(withStep);
  const w2 = await bad();
  ok(/Offset body needs Exact Solids/.test(w2), `a part that has the step says so: "${w2}"`);
  await open(sidesStep);
  await pc(() => window.partcraft.selectFeature(window.partcraft.part.features.at(-1).id)); await page.waitForTimeout(200);
  ok(/Sides only needs Exact Solids/.test(await panelText()) && /needs Exact Solids/.test(await bad()), `MW.1443 without Exact Solids the choice says it needs it (${await bad()})`);

  const errs = h.problems.filter((x) => !/status of 429/.test(x));
  ok(errs.length === 0, 'no console errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
} catch (e) { await h.failed(e); }
await h.finish();
