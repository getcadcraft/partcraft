#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: public_html/assets/apps/partcraft/dev
// lane: browser
/**
 * browser-slotted.mjs — 0.14 MW.453 on the page (mesh kernel), beside browser-weldment.mjs: the five acceptance steps.
 *   1  a 600 × 400 × 500 box as lines (bottom and top rectangles, uprights from two planes), Structural member, family
 *      Slotted aluminium 30x30, Corners Butt: the uprights run through (530), rails 570 and 370
 *   2  all joints corner brackets, one end fastener: the hardware count, a cross hole in the upright (cut list)
 *   3  a panel in a side bay, 4 mm: no warning; 9 mm: a warning that it does not fit a slot of 8
 *   4  the cut list: lengths by count, one tapped, one cross-drilled, the panel, brackets, screws and slot nuts matching the joints; CSV
 *   5  the sketches' height 500 → 600: the frame and the list follow
 * 0.16 MW.1174, on a 300 × 200 frame of 20x20: D1 to D8, a belt drive and a pair of gears added from the panel, the cut list, CSV and
 * drawing table, refusals, Edit / Remove / Undo, save and reopen, the member lengthened and moved, rolled back and suppressed.
 *   node tools/partcraft-test/browser-slotted.mjs [--state <file>] [--out <dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEV = path.join(HERE, '../../public_html/assets/apps/partcraft/dev/');
const I18N = await import('../../public_html/assets/apps/partcraft/dev/i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const P = await import('../../public_html/assets/apps/partcraft/dev/part.js'), S = await import('../../public_html/assets/apps/partcraft/dev/sketch.js');
const part = P.newPart('Box');
const rect = (plane) => { const sk = S.newSketch(); S.addRect(sk, [0, 0], [600, 400]); return P.addFeature(part, 'sketch', { plane, sketch: sk }); };
const legs = (z) => { const sk = S.newSketch(); S.addLine(sk, [0, 0], [0, 500]); S.addLine(sk, [600, 0], [600, 500]); return P.addFeature(part, 'sketch', { plane: { kind: 'fixed', o: [0, 0, z], n: [0, 0, 1] }, sketch: sk }); };
rect({ kind: 'base', name: 'top' }); rect({ kind: 'fixed', o: [0, 500, 0], n: [0, 1, 0] }); legs(0); legs(-400);

const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
const { page, ok, pc, built } = h;
const mem = () => pc(() => { const p = window.partcraft, f = p.part.features.find((x) => x.type === 'member'); const r = p.regen.results.get(f.id); return { status: r.status, info: r.info, f: JSON.parse(JSON.stringify(f)), vol: p.regen.stats?.volume || 0, bb: p.regen.stats?.bbox }; });
const rows = () => page.$$eval('[data-cut-list] tbody tr', (rs) => rs.map((r) => [...r.cells].map((c) => c.textContent.trim())));

try {
  console.log('\n== slotted aluminium frames (0.14 MW.453)');
  await pc((t) => window.partcraft.openText(t, 'Box.partcraft.json'), P.toJSON(part));
  await built();
  // 1: Structural member from the last sketch, then every sketch ticked
  await pc(() => window.partcraft.selectFeature(window.partcraft.part.features[3].id));
  await page.locator('.pc-tools details:has([data-cmd="member"]) > summary').click();
  await page.click('.pc-tools [data-cmd="member"]');
  await page.waitForFunction(() => window.partcraft.part.features.some((f) => f.type === 'member'));
  await built();
  for (const n of [1, 2, 3]) await page.locator(`.pc-props label:has-text("Sketch${n}") input[type=checkbox]`).check();
  await built();
  await page.locator('.pc-props select:has(option[value="SLOT"])').selectOption('SLOT');
  await built();
  await page.locator('.pc-props select:has(option[value="SL30X30"])').selectOption('SL30X30');
  await built();
  await page.locator('.pc-props select:has(option[value="butt"])').selectOption('butt');
  await built();
  let m = await mem();
  const lens = (r) => { const t = new Map(); for (const x of r) if (x[2] === '30x30') t.set(x[3], (t.get(x[3]) || 0) + Number(x[1])); return [...t].sort().map(([l, q]) => `${q}×${l}`).join(' '); };   // members only: count by length
  let r1 = await rows();
  ok(m.status === 'ok' && m.f.segs.length === 12 && m.f.section === 'SL30X30' && m.f.corner === 'butt', `1: Structural member on the 12 lines, Slotted aluminium 30x30, butt: ${m.status}`);
  ok(lens(r1) === '4×370 4×530 4×570', '1: uprights run through (530), rails 570 and 370: ' + lens(r1));
  await page.screenshot({ path: path.join(out, 'slotted-1.png') });
  // 2: all joints brackets, one end fastener
  await page.locator('.pc-props select:has(option[value="bracket"])').first().selectOption('bracket');
  await built();
  await page.locator('.pc-props label:has-text("Show hardware") input[type=checkbox]').check();
  await built();
  const vShown = (await mem()).vol;
  const firstJoint = page.locator('.pc-props select:has(option[value="endfastener"])').nth(1);   // 0: all joints, 1: the first joint's own choice
  await firstJoint.selectOption('endfastener');
  await built();
  m = await mem();
  const hw = (k) => (m.info.hardware.find((x) => x.kind === k) || { qty: 0 }).qty;
  ok(hw('bracket') === 15 && hw('screw') === 61 && hw('slotnut') === 60 && hw('tap') === 1, `2: 15 brackets (one joint is an end fastener): ${hw('bracket')} brackets, ${hw('screw')} screws, ${hw('slotnut')} slot nuts`);
  ok(m.info.members.length === 12 && vShown > 0, '2: the bracket bodies are in the model (show hardware ticked)');
  await page.screenshot({ path: path.join(out, 'slotted-2.png') });
  // 3: a panel in a side bay
  const bays = await page.$$('[data-weld-bay]');
  ok(bays.length === 6, `3: ${bays.length} bays offered (the 6 sides)`);
  await page.locator('[data-weld-bay="1"]').click();
  await built();
  m = await mem();
  ok(m.f.panels?.length === 1 && m.f.panels[0].t === 4 && !m.info.warnings.some((w) => w.code === 'panel_thick'), '3: a 4 mm panel is added; no warning');
  const pw = m.info.panels[0];
  ok(pw && pw.t === 4 && pw.w > 300 && pw.h > 300, `3: panel ${pw.w} × ${pw.h} × ${pw.t}`);
  await pc(() => { const p = window.partcraft, f = p.part.features.find((x) => x.type === 'member'); p.commit('panel thickness', () => { f.panels[0].t = 9; }); });
  await built();
  const warn = await page.$$eval('[data-weld-warn]', (els) => els.map((e) => e.dataset.weldWarn + ': ' + e.textContent.trim()));
  ok(warn.some((w) => /^panel_thick: .*9 mm does not fit the slot \(8 mm opening\)/.test(w)), '3: 9 mm shows the warning: ' + warn.join(' | '));
  await page.screenshot({ path: path.join(out, 'slotted-3.png') });
  await pc(() => { const p = window.partcraft, f = p.part.features.find((x) => x.type === 'member'); p.commit('panel thickness', () => { f.panels[0].t = 4; }); });
  await built();
  // 4: the cut list
  const r4 = await rows();
  const text = r4.map((r) => r.join(' | '));
  ok(lens(r4).includes('530') && text.some((r) => /tapped one end/.test(r)) && text.some((r) => /cross hole at 15/.test(r)) && text.some((r) => /\| Panel \|/.test(r)), '4: the list: lengths by count, a tapped end, a cross-drilled upright, the panel');
  ok(text.some((r) => /^\d+ \| 15 \| Corner bracket/.test(r)) && text.some((r) => /\| 61 \| Screw/.test(r) || /^\d+ \| 61 \| Screw/.test(r)) && text.some((r) => /^\d+ \| 60 \| Slot nut/.test(r)), '4: 15 brackets, 61 screws, 60 slot nuts in the list');
  const [d] = await Promise.all([page.waitForEvent('download'), page.click('[data-cut-csv]')]);
  const file = path.join(out, d.suggestedFilename());
  await d.saveAs(file);
  const csv = fs.readFileSync(file, 'utf8');
  ok(/Corner bracket,30,/.test(csv) && /Slot nut,M6,/.test(csv) && /,Panel,/.test(csv), '4: the CSV has the brackets, the slot nuts and the panel');
  await page.screenshot({ path: path.join(out, 'slotted-4.png') });
  // 5: height 500 → 600
  const before = (await mem()).bb;
  await pc(() => {
    const p = window.partcraft;
    p.commit('height 600', () => {
      for (const f of p.part.features) {
        if (f.type !== 'sketch') continue;
        if (f.plane.kind === 'fixed' && f.plane.n[1] === 1 && f.plane.o[1] === 500) f.plane.o = [0, 600, 0];
        for (const e of f.sketch.entities) if (e.type === 'point' && e.y === 500 && f.plane.n[2] === 1) e.y = 600;
      }
    });
  });
  await built();
  m = await mem();
  const r5 = await rows();
  ok(m.status === 'ok' && m.bb.max[1] - m.bb.min[1] > before.max[1] - before.min[1] + 99 && lens(r5) === '4×370 4×570 4×630', `5: the height is 600: the uprights are 630 (${lens(r5)}), the frame ${(m.bb.max[1] - m.bb.min[1]).toFixed(1)} high`);
  ok(m.info.panels.length === 1 && m.info.hardware.find((x) => x.kind === 'bracket')?.qty === 15, '5: the panel and the hardware counts follow');
  await page.screenshot({ path: path.join(out, 'slotted-5.png') });

  // 0.16 MW.1174: drives on a frame's members (frame-drives.js, frame-drives-ui.js)
  console.log('\n== drives on a slotted frame (0.16 MW.1174)');
  const D = P.newPart('Drive frame');
  const dsk = S.newSketch(); const dr = S.addRect(dsk, [0, 0], [300, 200]);
  const ds = P.addFeature(D, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: dsk });
  const dm = P.addFeature(D, 'member', { segs: dr.lines.map((l) => ({ sketch: ds.id, line: l })), section: 'SL20X20', corner: 'butt' });
  await pc((t) => window.partcraft.openText(t, 'Drives.partcraft.json'), P.toJSON(D));
  await built();
  const pick = () => pc((id) => window.partcraft.selectFeature(id), dm.id);
  const feats = () => pc(() => window.partcraft.part.features.map((f) => ({ id: f.id, type: f.type, at: f.at, plane: f.plane, status: window.partcraft.regen.results.get(f.id)?.status, message: window.partcraft.regen.results.get(f.id)?.message })));
  const dlg = () => page.locator('dialog[open] [data-drive-dialog]');
  const dnote = async () => ((await page.textContent('dialog[open] [data-drive-note]')) || '').trim();
  const dwarn = async () => ((await page.textContent('dialog[open] [data-drive-warn]')) || '').trim();
  const driveText = () => page.$$eval('[data-drive-row]', (els) => els.map((e) => e.textContent.trim()));
  const cutDrives = async () => (await rows()).filter((r) => ['Pulley', 'Belt', 'Gear'].includes(r[2])).map((r) => r.slice(1, 4).join(' | '));
  const status = async () => (await page.textContent('[data-status]')).trim();
  await pick();
  ok(await page.locator('[data-drive-add]').count() === 2 && await page.locator('[data-drive-none]').count() === 1, 'D1: the Drives block: an empty list and the two Add buttons');
  const csvOf = async () => { const [d] = await Promise.all([page.waitForEvent('download'), page.click('[data-cut-csv]')]); const file = path.join(out, 'drives.csv'); await d.saveAs(file); return fs.readFileSync(file, 'utf8'); };
  const csv0 = await csvOf();
  // the belt drive
  await page.click('[data-drive-add="belt"]');
  await dlg().waitFor();
  const half = await page.inputValue('[data-drive-distance]');
  const faces = await page.$$eval('dialog[open] select', (els) => [...els[1].options].map((o) => o.textContent));
  ok(Number(half) === 160 && /\(outer\)/.test(faces[0]) && faces.length === 4 && /120 teeth, 240 mm long; centers 100 mm/.test(await dnote()) && !(await dwarn()), `D2: the dialog: middle ${half}, faces ${faces.join(', ')}; ${await dnote()}`);
  await page.screenshot({ path: path.join(out, 'drives-dialog.png') });
  await page.click('dialog[open] button[data-key="add"]');
  await built();
  let fs1 = await feats();
  ok(fs1.length === 3 && fs1[2].type === 'hardware' && fs1[2].status === 'ok' && fs1[2].at[0] === 160, 'D2: one new step after the frame, built: ' + JSON.stringify(fs1[2]));
  ok((await driveText()).some((x) => /^Belt drive \(.*\): member 1, 160 mm from its start$/.test(x)), 'D4: the list: ' + (await driveText()).join(' / '));
  await page.keyboard.press('Control+z'); await built();
  ok((await feats()).length === 2, 'D2: one Undo takes it back');
  await page.keyboard.press('Control+y'); await built();
  ok((await feats()).length === 3, 'D2: Redo brings it back');
  // a pair of gears on the third member
  await pick();
  await page.click('[data-drive-add="gear"]');
  await dlg().waitFor();
  await page.selectOption('[data-drive-member]', '2');
  ok(/Centers 30 mm apart/.test(await dnote()) && await page.inputValue('[data-drive-distance]') === '150', 'D3: the gear dialog: ' + await dnote());
  await page.click('dialog[open] button[data-key="add"]');
  await built();
  fs1 = await feats();
  ok(fs1.length === 4 && fs1[3].type === 'gear' && fs1[3].status === 'ok', 'D3: a Gear step with its mate: ' + JSON.stringify(fs1[3]));
  await pick();
  const want = ['2 | Pulley | 20 teeth, pitch 2, bore 5', '1 | Belt | 120 teeth, pitch 2, 240.0 long, 6 wide', '1 | Gear | module 1, 20 teeth, 8 wide', '1 | Gear | module 1, 40 teeth, 8 wide'];
  ok(JSON.stringify(await cutDrives()) === JSON.stringify(want), 'D5: the cut list: ' + (await cutDrives()).join(' ; '));
  const csv1 = await csvOf();
  ok(csv1.startsWith(csv0) && /,2,Pulley,,"20 teeth, pitch 2, bore 5",,/.test(csv1) && /,1,Gear,,"module 1, 40 teeth, 8 wide",,/.test(csv1), 'D5: the CSV: the lines of before, then the drives');
  await pc(() => { window.partcraft.view.fit?.(); });
  await page.screenshot({ path: path.join(out, 'drives-view.png') });
  // refusals
  await page.click('[data-drive-add="belt"]');
  await dlg().waitFor();
  await page.selectOption('[data-drive-member]', '3');
  await page.fill('[data-drive-distance]', '150'); await page.locator('[data-drive-distance]').blur();
  ok(/longest that fits here is [\d.]+ mm/.test(await dwarn()), 'D7: too long for what is left: ' + await dwarn());
  await page.click('dialog[open] button[data-key="add"]');
  await dlg().waitFor();
  ok(/longest that fits/.test(await dwarn()) && (await feats()).length === 4, 'D7: refused, the dialog stays');
  await page.fill('[data-drive-distance]', '900'); await page.locator('[data-drive-distance]').blur();
  ok(/past the end/.test(await dwarn()), 'D7: past the end: ' + await dwarn());
  await page.click('dialog[open] button[data-key="cancel"]');
  // a panel over the face is a warning
  await page.locator('[data-weld-bay="1"]').click(); await built(); await pick();
  await page.click('[data-drive-add="gear"]');
  await dlg().waitFor();
  const inner = await page.$$eval('dialog[open] select', (els) => [...els[1].options].find((o) => /\(inner\)/.test(o.textContent))?.value);
  await page.locator('dialog[open] select').nth(1).selectOption(inner);
  ok(/A panel covers this face/.test(await dwarn()), 'D7: a face under a panel warns: ' + await dwarn());
  await page.click('dialog[open] button[data-key="cancel"]');
  await page.keyboard.press('Control+z'); await built(); await pick();
  // Edit and Remove
  const gid = (await feats())[3].id;
  await page.click(`[data-drive-edit="${gid}"]`);
  ok(await pc(() => window.partcraft.sel?.id ?? null) === gid || /Gear/.test(await page.textContent('.pc-props')), 'D4: Edit opens that step\'s panel');
  await pick();
  await page.click(`[data-drive-remove="${gid}"]`); await built();
  ok((await feats()).length === 3 && (await driveText()).length === 1, 'D4: Remove takes the step away');
  await page.keyboard.press('Control+z'); await built(); await pick();
  ok((await feats()).length === 4 && (await driveText()).length === 2, 'D4: one Undo brings it back');
  // 8: save and reopen
  const saved = P.toJSON(await pc(() => JSON.parse(JSON.stringify(window.partcraft.part))));
  await pc((t) => window.partcraft.openText(t, 'Drives.partcraft.json'), saved);
  await built(); await pick();
  ok((await feats()).length === 4 && JSON.stringify(await cutDrives()) === JSON.stringify(want) && (await driveText()).length === 2, 'D8: saved and reopened: the same part and the same list');
  // 6: the member 400 long and moved
  const origin = () => pc(([mid]) => { const p = window.partcraft, m = p.regen.results.get(mid).info.members[0]; const fc = p.regen.results.get(mid).info.drive.faces[0].find((c) => c.outer); return fc.o.map((v, k) => Math.round((v - m.a[k]) * 100) / 100); }, [dm.id]);
  const o0 = await origin();
  await pc(() => { const p = window.partcraft; p.commit('move', () => { for (const e of p.part.features[0].sketch.entities) if (e.type === 'point') { if (e.x === 300) e.x = 400; e.x += 50; e.y += 30; } }); });
  await built(); await pick();
  fs1 = await feats();
  ok(fs1[2].status === 'ok' && fs1[3].status === 'ok' && JSON.stringify(await origin()) === JSON.stringify(o0) && (await driveText()).some((x) => /member 1, 160 mm/.test(x)), 'D6: lengthened and moved: the drives stay on their faces, same distance');
  await page.screenshot({ path: path.join(out, 'drives-moved.png') });
  // the history bar before a drive, then the frame suppressed
  await pc(() => { const p = window.partcraft; p.commit('bar', () => { p.part.rollback = 2; }); });
  await built(); await pick();
  ok((await driveText()).every((x) => /rolled back: not built/.test(x)) && !(await cutDrives()).length, 'D4: rolled back: listed as not built, not counted');
  await pc(() => { const p = window.partcraft; p.commit('bar', () => { p.part.rollback = null; p.part.features[1].suppressed = true; }); });
  await built();
  fs1 = await feats();
  ok(/suppressed/.test(fs1[2].message || '') && /suppressed/.test(fs1[3].message || ''), 'D6: frame suppressed: ' + fs1[2].message);
  await pc(() => { const p = window.partcraft; p.commit('unsuppress', () => { delete p.part.features[1].suppressed; }); });
  await built();
  // 5: the table on a drawing
  await pc(() => window.partcraft.control.configure({ enabled: true, groups: ['read', 'suggest', 'edit', 'save', 'export'] }));
  const made = await pc(async () => { const r = await window.partcraft.control.handle({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'drawing_make', arguments: {} } }, 'fx', { name: 'Helper', version: '1' }); return r.error ? r.error.message : r.result.isError ? r.result.content[0].text : ''; });
  await pc(() => document.querySelector('[data-cmd="drawing"]')?.click());
  await page.waitForFunction(() => window.partcraft.mode === 'drawing', null, { timeout: 60000 });
  const settled = async () => { await page.waitForTimeout(250); await page.waitForFunction(() => window.partcraft.drawing?.sheet && window.partcraft.drawing.data && !window.partcraft.drawing.pending, null, { timeout: 30000 }); await page.waitForTimeout(100); };
  await settled();
  await pc(() => document.querySelector('[data-cmd="dr-partslist"]').click()); await page.waitForTimeout(300);
  const at = await pc(() => { const g = document.querySelector('[data-sheet] svg g').getScreenCTM(); const q = new DOMPoint(30, 60).matrixTransform(g); return [q.x, q.y]; });
  await page.mouse.click(at[0], at[1]); await settled();
  const table = await pc(() => JSON.stringify(window.partcraft.drawing.sheet.items.filter((q) => q.kind === 'table')));
  ok(!made && /Pulley/.test(table || '') && /120 teeth, pitch 2, 240\.0 long/.test(table || '') && /module 1, 40 teeth/.test(table || ''), 'D5: Parts list on the drawing places the cut list with the drives: ' + (made || String(table).slice(0, 400)));
  await page.screenshot({ path: path.join(out, 'drives-drawing.png') });
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join('; ') : ''));
} catch (e) { await h.failed(e); }
await h.finish();
