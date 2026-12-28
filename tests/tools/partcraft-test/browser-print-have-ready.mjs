#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: public_html/assets/apps/partcraft/dev
/**
 * browser-print-have-ready.mjs — MW.1557 on https://getcadcraft.com/lab/partcraft: the print stage of an assembly lists what to print and what to
 * have ready, keeps screws and bought parts off the bed (with a switch), copies the list, follows the model; a single part shows no lists.
 *   node tools/partcraft-test/browser-print-have-ready.mjs [--state <file>] [--out <dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';
const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
const { page, ctx, ok, pc, shot } = h;
const DEV = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public_html/assets/apps/partcraft/dev/');
const U = pathToFileURL(DEV).href;
const I = await import(U + '/i18n.js');
I.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + '/lang/en.json', 'utf8')) });
const A = await import(U + '/assembly.js'), P = await import(U + '/part.js'), S = await import(U + '/sketch.js'), V = await import(U + '/vec.js'), BOM = await import(U + '/bom.js');
const box = (name, w, d) => { const part = P.newPart(name); const sk = S.newSketch(); S.addRect(sk, [0, 0], [w, w]); const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }); P.addFeature(part, 'extrude', { sketch: s.id, depth: d }); return part; };
const asm = A.newAssembly('Machine');
let x = 0;
const put = (name, w, d, copies, props = {}) => {
  const first = A.insertPart(asm, box(name, w, d));
  first.name = copies > 1 ? name + ' 1' : name; Object.assign(asm.parts[first.part], { name }, props);
  first.place = V.translation([(x += 40), 0, 0]);
  const list = [first];
  for (let n = 1; n < copies; n++) { const i = { ...first, id: 'i' + (900 + asm.instances.length), name: name + ' ' + (n + 1), place: V.translation([(x += 40), 0, 0]) }; asm.instances.push(i); list.push(i); }
  return list;
};
const screw = { fastener: { kind: 'screw', by: 'hand' } };
put('Bracket', 30, 6, 1); put('Spacer', 10, 4, 3); put('M3 screw', 3, 8, 4, screw); put('Motor', 20, 20, 1, { bought: true });
const inner = [...put('Spacer', 10, 4, 1), ...put('M3 screw', 3, 8, 2, screw)];
asm.subs = [{ id: 'g1', name: 'Head', parent: null, root: inner[0].id, ties: {}, source: { name: 'Head', hash: '' }, map: { insts: {}, joints: {}, subs: {} } }];
for (const i of inner) i.sub = 'g1';
BOM.addExtra(asm); BOM.setExtra(asm, 'x1', 'name', 'Glue');
const TEXT = A.toJSON(A.readAssembly(A.toJSON(asm)));
const lists = (id) => page.$$eval(`[data-ps-list="${id}"] tr`, (rows) => rows.map((r) => [...r.querySelectorAll('td')].map((td) => td.textContent.trim()).filter(Boolean).join(' ')));
const bed = () => pc(() => window.ccPartcraftPrint.stage.objects().map((o) => o.name));
const shows = (n) => page.waitForFunction((k) => window.ccPartcraftPrint.stage.objects().length === k, n, { timeout: 30000 }).catch(() => {});
const TAB = '[data-rtab="addon-print3d-stage"]';
try {
  // the harness turns the 3D print add-on off for the toolbar checks: on again here
  await ctx.addInitScript(() => { try { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); if (p.off) delete p.off.print3d; localStorage.setItem(k, JSON.stringify(p)); } catch { /* no storage */ } });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: h.BASE });
  await h.open();
  await pc((t) => window.partcraft.openText(t, 'Machine.partcraft-asm.json'), TEXT);
  await pc(() => window.partcraft.asmBuilt());
  await page.click('[data-addon-tool="print3d:stage"]');
  await page.waitForSelector(TAB + '[aria-selected="true"]', { timeout: 20000 });
  await page.waitForSelector('[data-ps-lists]', { timeout: 30000 });
  await shows(5);
  let o = await bed();
  ok(o.length === 5 && o.filter((n) => /^Spacer/.test(n)).length === 4 && o.some((n) => /^Bracket/.test(n)), '(a) the bed holds 5: ' + o.join(', '));
  let p = await lists('print'), r = await lists('ready');
  ok(p.join('|') === 'Bracket 1|Spacer 4', '(b) To print: ' + p.join('|'));
  ok(r.join('|') === 'M3 screw 6 Screw|Motor 1 Bought|Glue 1 Own row', '(c) To have ready: ' + r.join('|'));
  ok((await page.textContent('[data-ps-held]')).includes('7 bought parts and fasteners are left off the bed'), 'the line says 7 are left off');
  await shot('mw1557-1-lists');
  await page.click('[data-ps-copy-list]');
  await page.waitForFunction(() => /Copied/.test(document.querySelector('[data-ps-pc-note]')?.textContent || ''), null, { timeout: 5000 });
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  ok(clip.split('\n').join('|') === '1 x Bracket|4 x Spacer|6 x M3 screw|1 x Motor|1 x Glue', '(e) Copy list: ' + clip.split('\n').join('|'));
  await page.click('[data-ps-put-bought]');
  await shows(12);
  o = await bed();
  ok(o.length === 12 && o.filter((n) => /^M3/.test(n)).length === 6 && o.some((n) => /^Motor/.test(n)), '(d) the switch puts the motor and six screws on the bed: ' + o.length);
  ok((await lists('print')).join('|') === p.join('|') && (await lists('ready')).join('|') === r.join('|'), '(d) the lists do not change');
  ok((await page.textContent('[data-ps-held]')).includes('on the bed too'), 'the line says they are on the bed');
  await shot('mw1557-2-all');
  // the switch is kept when the card is closed and opened again
  await page.click('[data-ps-close]');
  await pc(() => window.ccPartcraftPrint.open());
  await page.waitForSelector('[data-ps-put-bought]', { timeout: 10000 });
  ok(await page.isChecked('[data-ps-put-bought]') && (await bed()).length === 12, 'the switch is kept for the session');
  await page.click('[data-ps-put-bought]');
  await shows(5);
  ok((await bed()).length === 5, 'off again: 5');
  // follows the model, with the stage open
  await pc(() => window.partcraft.commitAsm('t', () => { const a = window.partcraft.asm; for (const e of Object.values(a.parts)) if (e.name === 'Bracket') e.bought = true; a.bomExtra[0].qty = 3; }));
  await shows(4);
  await page.waitForTimeout(700);
  p = await lists('print'); r = await lists('ready');
  ok((await bed()).length === 4 && p.join('|') === 'Spacer 4' && r.join('|') === 'M3 screw 6 Screw|Bracket 1 Bought|Motor 1 Bought|Glue 3 Own row', 'ticked Bought and a changed own row show at once: ' + p.join('|') + ' / ' + r.join('|'));
  await pc(() => window.partcraft.commitAsm('t', () => { const a = window.partcraft.asm, at = a.instances.findIndex((i) => i.name === 'Spacer 2'); a.instances.splice(at, 1); }));
  await shows(3);
  await page.waitForTimeout(700);
  ok((await bed()).length === 3 && (await lists('print')).join('|') === 'Spacer 3', 'a removed copy shows at once: ' + (await lists('print')).join('|'));
  // nothing to have ready: To print only
  await pc(() => window.partcraft.commitAsm('t', () => { const a = window.partcraft.asm; delete a.bomExtra; for (const e of Object.values(a.parts)) { delete e.bought; delete e.fastener; } }));
  await page.waitForFunction(() => !document.querySelector('[data-ps-list="ready"]'), null, { timeout: 10000 }).catch(() => {});
  ok(await page.locator('[data-ps-list="ready"]').count() === 0 && await page.locator('[data-ps-list="print"]').count() === 1 && await page.locator('[data-ps-put-bought]').count() === 0, 'nothing to have ready: To print only, no switch');
  // a single part
  await pc((t) => window.partcraft.openText(t, 'Plate.partcraft.json'), JSON.stringify(box('Plate', 30, 5)));
  await h.built();
  await page.click('[data-addon-tool="print3d:stage"]');
  await page.waitForTimeout(1500);
  ok(await page.locator('[data-print-stage]').count() === 1 && await page.locator('[data-ps-lists]').count() === 0, '(f) a single part shows no lists');
  await shot('mw1557-3-part');
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.slice(0, 5).join('; ') : ''));
} catch (e) { await h.failed(e); }
await h.finish();
