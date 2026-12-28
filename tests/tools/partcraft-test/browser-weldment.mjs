#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-weldment.mjs — 0.7 D7.50 on the page (the mesh kernel): a 500 × 300 rectangle sketch selected, More › Structural
 * member makes Member1 along its four lines (HSS2x2x1/4, mitred), the panel shows the section and a cut list of two rows;
 * Corners › Butt changes the list (four lengths, square ends); a second sketch ticked adds its line; Save the cut list (CSV)
 * downloads it. No console errors. Shot: weldment.png.
 *   node tools/partcraft-test/browser-weldment.mjs [--state <file>] [--out <dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEV = path.join(HERE, '../../public_html/assets/apps/partcraft/dev/');
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js');
const part = P.newPart('Frame');
const sk = S.newSketch(); S.addRect(sk, [0, 0], [500, 300]);
P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
const sk2 = S.newSketch(); S.addLine(sk2, [250, 0], [250, 300]);
P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk2 });

const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
const { page, ok, pc, built } = h;
const TMP = path.join(out, 'weld');
fs.mkdirSync(TMP, { recursive: true });

try {
  console.log('\n== structural members (0.7 D7.50)');
  await pc((t) => window.partcraft.openText(t, 'Frame.partcraft.json'), P.toJSON(part));
  await built();
  await pc(() => window.partcraft.selectFeature(window.partcraft.part.features[0].id));
  // Features › More › Structural member
  const more = page.locator('.pc-tools details:has([data-cmd="member"]) > summary');
  await more.click();
  await page.click('.pc-tools [data-cmd="member"]');
  await page.waitForFunction(() => window.partcraft.part.features.some((f) => f.type === 'member'));
  await built();
  const s1 = await pc(() => { const p = window.partcraft, f = p.part.features.find((x) => x.type === 'member'); return { segs: f.segs.length, section: f.section, status: p.regen.results.get(f.id).status, vol: p.regen.stats?.volume || 0 }; });
  ok(/Member1: 4 members of HSS2x2x1\/4/.test(await h.statusText()), 'the status bar: ' + (await h.statusText()).trim());
  ok(s1.segs === 4 && s1.section === 'HSS2X2X1/4' && s1.status === 'ok' && s1.vol > 1.5e6, `Structural member along the selected sketch's 4 lines: ${s1.section}, built (${s1.vol.toFixed(0)} mm³)`);
  const rows1 = await page.$$eval('[data-cut-list] tbody tr', (rs) => rs.map((r) => [...r.cells].map((c) => c.textContent.trim()).join(' | ')));
  ok(rows1.length === 2 && rows1.every((r) => /45°/.test(r)), 'the cut list: two rows, ends at 45°: ' + rows1.join(' ; '));
  await page.screenshot({ path: path.join(out, 'weldment.png') });
  // corners → butt (the Corners select is the one offering 'butt')
  await page.getByLabel('Corners', { exact: true }).selectOption('butt');
  await built();
  const rows2 = await page.$$eval('[data-cut-list] tbody tr', (rs) => rs.map((r) => [...r.cells].map((c) => c.textContent.trim())));
  ok(rows2.length === 4 && rows2.every((r) => /square/.test(r[4])), 'Corners › Butt: four lengths, square ends');
  // tick the second sketch: its line joins as a crossbar
  await page.locator('.pc-props label:has-text("Sketch2") input[type=checkbox]').check();
  await built();
  const s3 = await pc(() => { const p = window.partcraft, f = p.part.features.find((x) => x.type === 'member'); return { segs: f.segs.length, status: p.regen.results.get(f.id).status }; });
  const fit = await page.$$eval('[data-cut-list] tbody tr', (rs) => rs.some((r) => /cut to fit/.test(r.textContent)));
  ok(s3.segs === 5 && s3.status === 'ok' && fit, 'Sketch2 ticked: its line is a crossbar, both ends cut to fit');
  const [d] = await Promise.all([page.waitForEvent('download'), page.click('[data-cut-csv]')]);
  const file = path.join(TMP, d.suggestedFilename());
  await d.saveAs(file);
  const csv = fs.readFileSync(file, 'utf8').trim().split('\n');
  ok(/cut list\.csv$/.test(file) && /^Item,Qty,Piece,Section/.test(csv[0]) && csv.length >= 4, `Save the cut list (CSV): ${path.basename(file)}, ${csv.length - 1} rows`);
  // 0.14 MW.305: end plates: an L of two lines and a third ending on the middle of one
  console.log('\n== end plates (0.14 MW.305)');
  const pp = P.newPart('Plates'); const ps = S.newSketch();
  const l1 = S.addLine(ps, [0, 0], [400, 0]), l2 = S.addLine(ps, [400, 0], [400, 200]), l3 = S.addLine(ps, [200, 0], [200, 150]);
  const pf = P.addFeature(pp, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: ps });
  P.addFeature(pp, 'member', { segs: [l1, l2, l3].map((l) => ({ sketch: pf.id, line: l.id })), section: 'HSS2X2X1/4' });
  await pc((t) => window.partcraft.openText(t, 'Plates.partcraft.json'), P.toJSON(pp));
  await built();
  const mid = await pc(() => window.partcraft.part.features.find((f) => f.type === 'member').id);
  await pc((id) => window.partcraft.selectFeature(id), mid);
  const q0 = await pc(() => { const p = window.partcraft, f = p.part.features.find((x) => x.type === 'member'); return { vol: p.regen.stats.volume, len: p.regen.results.get(f.id).info.members.map((m) => m.length) }; });
  await page.locator('.pc-props label:has-text("End plates") input[type=checkbox]').check();
  await built();
  const q1 = await pc(() => { const p = window.partcraft, f = p.part.features.find((x) => x.type === 'member'); return { plates: f.plates, status: p.regen.results.get(f.id).status, vol: p.regen.stats.volume, len: p.regen.results.get(f.id).info.members.map((m) => m.length), n: p.regen.results.get(f.id).info.plates.items.length }; });
  ok(q1.status === 'ok' && q1.n === 3 && q1.plates.where === 'free' && q1.plates.t === 10, `End plates ticked: 3 plates on the free ends, built (${q1.vol.toFixed(0)} mm³ from ${q0.vol.toFixed(0)})`);
  ok(q1.len.every((v, k) => Math.abs(v - (q0.len[k] - 10)) < 0.06), 'each member with a free end is 10 shorter, so the frame stays as sketched');
  const prow = await page.$$eval('[data-cut-list] tbody tr[data-cut-row="plate"]', (rs) => rs.map((r) => [...r.cells].map((c) => c.textContent.trim()).join(' | ')));
  ok(prow.length === 1 && /^\d+ \| 3 \| End plate \| 110\.8 × 110\.8 × 10 \| 4 x Ø18/.test(prow[0]), 'the cut list: one plate line, 3 of 110.8 x 110.8 x 10, 4 x Ø18: ' + prow.join(' ; '));
  await page.screenshot({ path: path.join(out, 'weldment-plates.png') });
  await page.locator('.pc-props select:has(option[value="tees"])').selectOption('tees');
  await built();
  const q2 = await pc(() => { const p = window.partcraft, f = p.part.features.find((x) => x.type === 'member'); const i = p.regen.results.get(f.id).info; return { n: i.plates.items.length, kind: i.plates.items[0]?.kind, len: i.members[2].length }; });
  ok(q2.n === 1 && q2.kind === 'tee' && Math.abs(q2.len - 114.6) < 0.06, `Plates on: ends on another member: 1 plate between the T member and the other, that member ${q2.len} long`);
  await page.locator('.pc-props select:has(option[value="tees"])').selectOption('free');
  await built();
  const [d2] = await Promise.all([page.waitForEvent('download'), page.click('[data-cut-csv]')]);
  const file2 = path.join(TMP, 'plates-' + d2.suggestedFilename());
  await d2.saveAs(file2);
  const csv2 = fs.readFileSync(file2, 'utf8');
  ok(/End plate,,110\.8 x 110\.8 x 10,4 x Ø18,1 2 3/.test(csv2), 'the CSV carries the plate line with its holes and members');
  const saved = await pc(() => window.partcraft.toText ? window.partcraft.toText() : null);
  if (saved) { const j = JSON.parse(saved); ok(j.version >= 53 && !!j.features.find((f) => f.type === 'member').plates, 'saved: the plates and the newer file version are in the file'); }
  // MW.1727: corners one by one
  console.log('\n== corners one by one (MW.1727)');
  page.on('response', (r) => { if (r.status() === 404) console.log('    404 ' + r.url()); });
  const frameText = (section, props = {}, cross = false) => {
    const q = P.newPart('Corners'); const k = S.newSketch(); const r = S.addRect(k, [0, 0], [600, 400]);
    const lines = [...r.lines]; if (cross) lines.push(S.addLine(k, [300, 0], [300, 400]).id);
    const sf = P.addFeature(q, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: k });
    P.addFeature(q, 'member', { segs: lines.map((line) => ({ sketch: sf.id, line })), section, ...props });
    return P.toJSON(q);
  };
  const load = async (text, name) => {
    await pc(([t, n]) => window.partcraft.openText(t, n), [text, name]);
    await built();
    await pc(() => window.partcraft.selectFeature(window.partcraft.part.features.find((f) => f.type === 'member').id));
    await built();
  };
  const state = () => pc(() => { const p = window.partcraft, f = p.part.features.find((x) => x.type === 'member'), r = p.regen.results.get(f.id), i = r.info; return { status: r.status, msg: r.message || '', own: f.corners || {}, corners: (i?.corners || []).map((c) => ({ key: c.key, a: c.a, b: c.b, kind: c.kind, type: c.type, gap: c.gap, clear: c.clear, through: c.through })), lost: i?.lostCorners || [], len: (i?.members || []).map((m) => m.length), ang: (i?.members || []).map((m) => m.angles.join('/')), vol: p.regen.stats.volume, rings: [...p.view3d.overlays.keys()].filter((k) => k.startsWith('weld-corner:')).length }; });
  const rowText = () => page.$$eval('[data-corner-row]', (rs) => rs.map((r) => r.textContent.trim()));
  const tick = (n) => page.locator(`[data-corner-row="${n}"] input`);
  const apply = async () => { await page.click('[data-corner-apply]'); await built(); };
  await load(frameText('CFSHS40x40x3.0'), 'Corners.partcraft.json');
  const c0 = await state();
  ok((await rowText()).length === 4 && c0.corners.every((c) => c.type === 'miter'), 'the list shows 4 corners, mitred by the frame: ' + (await rowText())[0]);
  // click a member near a corner in the view
  const at = await pc(() => { const p = window.partcraft, f = p.part.features.find((x) => x.type === 'member'); const m = p.regen.results.get(f.id).info.members[0]; const v3 = p.view3d; const t = 0.15; const pt = [0, 1, 2].map((k) => m.a[k] + (m.b[k] - m.a[k]) * t); pt[1] += 20; const v = v3.camera.position.clone().set(...pt).project(v3.camera); const r = v3.canvas.getBoundingClientRect(); return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height }; });
  await page.mouse.move(at.x, at.y);
  await page.waitForTimeout(300);
  const hover = (await h.statusText()).trim();
  ok(/^Corner \d: members/.test(hover), 'pointing at a member names its corner in the status line: ' + hover);
  await page.mouse.click(at.x, at.y);
  await page.waitForTimeout(400);
  const ticked = await page.$$eval('[data-corner-row] input', (xs) => xs.map((x) => x.checked));
  ok(ticked.filter(Boolean).length === 1 && (await state()).rings === 1, 'a click near a corner ticks it and rings it: ' + JSON.stringify(ticked));
  const first = ticked.indexOf(true);
  const fc = c0.corners[first];
  const oppN = c0.corners.findIndex((c) => ![c.a, c.b].some((i) => i === fc.a || i === fc.b));
  await tick(oppN + 1).check();
  await page.waitForTimeout(300);
  ok((await state()).rings === 2, 'the opposite corner ticked in the list: two rings');
  await page.locator('[data-corner-type]').selectOption('butt');
  await page.locator('[data-corner-gap]').fill('2');
  await apply();   // the field's change fires as the button takes the focus
  const c1 = await state();
  ok(c1.status === 'ok' && c1.corners.filter((c) => c.type === 'butt' && c.gap === 2).length === 2 && c1.corners.filter((c) => c.type === 'miter' && !c.gap).length === 2, 'Apply: two opposite corners butt with gap 2, two stay mitred ' + JSON.stringify(c1.corners.map((c) => [c.type, c.gap])));
  const cut = await page.$$eval('[data-cut-list] tbody tr', (rs) => rs.map((r) => [...r.cells].map((c) => c.textContent.trim()).join(' | ')));
  ok(c1.len.filter((v, i) => Math.abs(v - c0.len[i]) > 1).length === 2 && c1.ang.every((a) => a.split('/').sort().join() === '0,45') && cut.every((r) => /square/.test(r) && /45°/.test(r)), `lengths ${c0.len.join(',')} -> ${c1.len.join(',')}; cut list: ${cut.join(' ; ')}`);
  await h.shot('mw1727-butt-gap');
  // Runs through: one butt corner, the other member
  await page.click('[data-corner-none]');
  await tick(first + 1).check();
  const b = c1.corners[first], other = b.through === b.a ? b.b : b.a;
  await page.locator('[data-corner-through]').selectOption(String(other));
  await apply();
  const c2 = await state();
  ok(c2.corners[first].through === other && c2.len[other] > c1.len[other] && c2.len[b.through] < c1.len[b.through], `Runs through: member ${other + 1} now runs through (${c1.len[b.through]},${c1.len[other]} -> ${c2.len[b.through]},${c2.len[other]})`);
  // move a sketch corner by 50
  await pc(() => { const p = window.partcraft; p.commit('move', () => { const sk = p.part.features.find((f) => f.type === 'sketch').sketch; for (const e of sk.entities) if (e.type === 'point' && e.x === 600) e.x = 650; }); });
  await pc(() => window.partcraft.rebuild()); await built();
  const c3 = await state();
  ok(c3.status === 'ok' && !c3.lost.length && Object.keys(c3.own).length === 2 && c3.len.some((v, i) => Math.abs(v - c2.len[i] - 50) < 0.06), 'a sketch corner moved by 50: the settings stay on their corners ' + c3.len.join(','));
  // delete one sketch line
  await pc((key) => { const p = window.partcraft; p.commit('delete', () => { const sk = p.part.features.find((f) => f.type === 'sketch').sketch; const id = key.split('|')[0].split(':')[1]; sk.entities = sk.entities.filter((e) => e.id !== id); sk.constraints = sk.constraints.filter((c) => !JSON.stringify(c).includes(`"${id}"`)); }); }, c3.corners[first].key);
  await pc(() => window.partcraft.rebuild()); await built();
  await pc(() => window.partcraft.selectFeature(window.partcraft.part.features.find((f) => f.type === 'member').id)); await built();
  const c4 = await state();
  const lostRows = await page.$$eval('[data-corner-lost]', (rs) => rs.map((r) => r.textContent));
  ok(c4.status === 'ok' && lostRows.length === 1 && /no longer a corner/.test(lostRows[0]), `a sketch line deleted: ${lostRows.join(' ; ') || c4.msg}`);
  await h.shot('mw1727-lost');
  await page.click('[data-corner-remove]'); await built();
  const c5 = await state();
  ok(c5.status === 'ok' && !c5.lost.length && !(await page.$('[data-corner-lost]')), 'Remove: the lost row goes and the frame still builds ' + c5.msg);
  await page.keyboard.press('Control+z'); await built(); await page.keyboard.press('Control+z'); await built();
  const c6 = await state();
  ok(c6.status === 'ok' && c6.corners.length === 4 && Object.keys(c6.own).length === 2, 'undo brings the line and the settings back');
  // back to the frame's setting
  await page.click('[data-corner-all]');
  await page.click('[data-corner-reset]'); await built();
  const c7 = await state();
  ok(!Object.keys(c7.own).length && c7.corners.every((c) => c.type === 'miter' && !c.gap), 'Back to the frame\'s setting: all mitred');
  await page.keyboard.press('Control+z'); await built();
  ok(Object.keys((await state()).own).length === 2, 'undo');
  await page.keyboard.press('Control+y'); await built();
  ok(!Object.keys((await state()).own).length, 'redo');
  // round tube, one corner coped with clearance 1
  await load(frameText('CHS48.3x3.2'), 'Round.partcraft.json');
  await tick(1).check();
  await page.locator('[data-corner-type]').selectOption('cope');
  await apply();
  const r0 = await state();
  await page.locator('[data-corner-clear]').fill('1');
  await apply();
  const r1 = await state();
  ok(r0.corners[0].type === 'cope' && r1.corners[0].clear === 1 && r1.status === 'ok' && r1.vol < r0.vol - 1, `round tube, Coped with clearance 1: volume ${r0.vol.toFixed(0)} -> ${r1.vol.toFixed(0)}`);
  await h.shot('mw1727-cope');
  const saved1 = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  ok(JSON.parse(saved1).version >= 252, 'a part with own corners saves with the new version ' + JSON.parse(saved1).version);
  await load(saved1, 'Again.partcraft.json');
  const r2 = await state();
  ok(r2.corners[0].type === 'cope' && r2.corners[0].clear === 1 && Math.abs(r2.vol - r1.vol) < 1, 'save and reopen keeps the corner');
  await load(frameText('CFSHS40x40x3.0'), 'Plain.partcraft.json');
  ok(JSON.parse(await pc(() => window.partcraft.P.toJSON(window.partcraft.part))).version === 5, 'a frame without own corners saves with its old version');
  // T joints
  await load(frameText('CFSHS40x40x3.0', {}, true), 'Tee.partcraft.json');
  const t0 = await state();
  const tee = t0.corners.findIndex((c) => c.kind === 'tee');
  await tick(tee + 1).check();
  await page.locator('[data-corner-type]').selectOption('miter');
  await page.click('[data-corner-apply]');
  await page.waitForTimeout(400);
  const said = (await page.textContent('[data-corner-no-miter]')).trim();
  ok(/T joint cannot be mitred/.test(said) && !Object.keys((await state()).own).length, 'a miter at a T is refused in words: ' + said);
  await page.locator('[data-corner-type]').selectOption('butt');
  await page.locator('[data-corner-gap]').fill('3');
  await apply();
  const t1 = await state();
  ok(t1.status === 'ok' && t1.corners[tee].type === 'butt' && t1.corners[tee].gap === 3 && t1.len[4] !== t0.len[4], `T joint butt with gap 3: the crossbar ${t0.len[4]} -> ${t1.len[4]}`);
  await h.shot('mw1727-tee');
  // the frame's own gap
  await load(frameText('CFSHS40x40x3.0', { gap: 2 }), 'Gap.partcraft.json');
  const g0 = await state();
  ok(g0.status === 'ok' && g0.corners.every((c) => c.gap === 2), 'a frame weld gap applies to every corner');
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join('; ') : ''));
} catch (e) { await h.failed(e); }
await h.finish();
