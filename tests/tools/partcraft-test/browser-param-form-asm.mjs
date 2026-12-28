#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-param-form-asm.mjs — 0.16 MW.1504 on /lab/partcraft (mesh kernel): tick boxes, folding sections, pictures, two columns
 * and tiles on the Form card; the form of a placed part in an assembly; the assistant tools form_get and form_set.
 *   node tools/partcraft-test/browser-param-form-asm.mjs [--state <file>] [--out dir]
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { startHarness, cliArgs } from './browser-harness.mjs';

const args = cliArgs();
const h = await startHarness({ ...args, exact: false });
const { page, ctx, ok } = h;
const DEV = new URL('../../public_html/assets/apps/partcraft/dev/', import.meta.url);

/** A plain 64 × 64 PNG of one color. */
function png(file, [r, g, b]) {
  const crc = (buf) => { let c = ~0; for (const x of buf) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return (~c) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4), sum = Buffer.alloc(4), body = Buffer.concat([Buffer.from(type), data]); len.writeUInt32BE(data.length); sum.writeUInt32BE(crc(body)); return Buffer.concat([len, body, sum]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(64, 0); head.writeUInt32BE(64, 4); head[8] = 8; head[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: 64 }, () => [r, g, b]).flat())]);
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(Buffer.concat(Array(64).fill(row)))), chunk('IEND', Buffer.alloc(0))]));
  return file;
}

try {
  const P = await import(new URL('part.js', DEV).href);
  const S = await import(new URL('sketch.js', DEV).href);
  fs.mkdirSync(h.OUT, { recursive: true });
  const pics = [[200, 30, 30], [30, 160, 30], [30, 60, 200], [200, 160, 0]].map((c, i) => png(path.join(h.OUT, `p${i}.png`), c));
  const box = () => {
    const part = P.newPart('Box');
    const sk = S.newSketch(), r = S.addRect(sk, [0, 0], [40, 20]);
    S.addConstraint(sk, 'coincident', [sk.entities.find((e) => e.id === r.lines[0]).p1, 'O']);
    const dw = S.addConstraint(sk, 'distance', [r.lines[0]], 40).id;
    S.addConstraint(sk, 'distance', [r.lines[1]], 20);
    const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
    const ex = P.addFeature(part, 'extrude', { sketch: s.id, depth: 10 });
    const at = S.newSketch(); S.addPoint(at, 10, 10);
    const s2 = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: ex.id, face: 'end' }, sketch: at });
    const hole = P.addFeature(part, 'hole', { sketch: s2.id, kind: 'simple', d: 6, through: true });
    hole.buildWhen = 'holes';
    part.params = { vars: [{ name: 'len', expr: '40' }, { name: 'holes', expr: '0' }, { name: 'style', expr: '0', kind: 'choice', text: 'A', choices: ['A', 'B', 'C'] }],
      links: [{ target: `${s.id}.${dw}`, expr: 'len' }] };
    return part;
  };
  const reload = async () => {
    await h.open();
    await page.waitForTimeout(1500);
    await page.evaluate(() => document.querySelector('dialog[data-autosave-dialog]')?.close());
  };
  const wait = (ms = 500) => page.waitForTimeout(ms);
  const openText = (t, name) => page.evaluate(async ([t, n]) => { await window.partcraft.openText(t, n); document.querySelector('dialog[open] button[data-key="discard"]')?.click(); await window.partcraft.built(); }, [t, name]);
  const val = (n) => page.evaluate((n) => { const v = window.partcraft.part.params.vars.find((v) => v.name === n); return v ? (v.kind ? v.text : v.expr) : null; }, n);
  const volume = () => page.evaluate(async () => { await window.partcraft.built(); return Math.round(window.partcraft.regen.stats.volume); });
  const card = '[data-param-form]';
  const pick = async (sel, file) => { const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click(sel)]); await fc.setFiles(file); await wait(700); };
  const field = (i, key, v) => page.fill(`[data-pform-edit="${i}"] [data-pform-field="${key}"]`, v);
  const undo = async () => { await page.click('[data-cmd="undo"]'); await wait(700); };

  await reload();
  await openText(P.toJSON(box()), 'box.partcraft.json');
  console.log('\n== 1. set up: sections, tick boxes, pictures, columns');
  await page.click('#pc-tab-params');
  await page.click('[data-param-form-open]');
  await page.click('[data-pform-setup]');
  await page.click('[data-pform-add-heading]'); await field(0, 'text', 'Size');
  await page.selectOption('[data-pform-add]', 'len'); await field(1, 'min', '20'); await field(1, 'max', '100'); await field(1, 'step', '5');
  await page.click('[data-pform-add-heading]'); await field(2, 'text', 'Options'); await page.check('[data-pform-edit="2"] [data-pform-fold]');
  await page.click('[data-pform-add-tick]'); await field(3, 'name', 'holes'); await field(3, 'label', 'Holes');
  await page.selectOption('[data-pform-add]', 'style');
  await page.click('[data-pform-add-tick]'); await field(5, 'name', 'lid'); await field(5, 'label', 'Lid');
  for (let i = 0; i < 3; i++) await pick(`[data-pform-edit="4"] [data-pform-pic-choose="${'ABC'[i]}"]`, pics[i]);
  await pick('[data-pform-pic-choose=""]', pics[3]);
  await page.check('[data-pform-columns]');
  ok((await page.$$('[data-param-form] img.pc-pform-thumb')).length === 4, 'four pictures chosen, shown in Set up');
  await h.shot('mw1504-setup');
  await page.click('[data-pform-done]'); await wait(900);
  ok((await val('lid')) === '0', 'the second tick box made its variable, 0');
  ok(!!(await page.$(`${card} img.pc-pform-top`)) && (await page.$$(`${card} .pc-pform-grid.is-two`)).length >= 1, 'top picture and two columns on the card');
  ok(!(await page.isVisible(`${card} [data-pform="holes"]`)), 'the Options section starts folded');
  await undo();
  ok((await val('lid')) === null && !(await page.evaluate(() => window.partcraft.part.paramForm)), 'one Undo takes back the form and the new variable');
  await page.click('[data-cmd="redo"]'); await wait(900);
  ok((await val('lid')) === '0' && !!(await page.evaluate(() => window.partcraft.part.paramForm)), 'Redo brings both back');

  console.log('\n== 2. tick, tiles, undo, fold, reset');
  if (!(await page.isVisible(card))) await page.click('[data-param-form-open]');
  await page.click(`${card} .pc-pform-sec > summary`); await wait(300);
  const solid = await volume();
  await page.check(`${card} [data-pform="holes"]`); await wait(900);
  const holed = await volume();
  ok((await val('holes')) === '1' && holed < solid - 200, `ticked: the holes appear (volume ${solid} → ${holed})`);
  await undo();
  ok((await val('holes')) === '0' && (await volume()) === solid, 'one Undo removes them');
  ok((await page.$$(`${card} .pc-pform-tileimg`)).length === 3, 'style shows as three picture tiles');
  await page.click(`${card} [data-pform-tile="style|B"]`); await wait(700);
  ok((await val('style')) === 'B' && (await page.getAttribute(`${card} [data-pform-tile="style|B"]`, 'aria-pressed')) === 'true', 'tile B picked');
  await page.fill(`${card} [data-pform="len"]`, '60'); await page.press(`${card} [data-pform="len"]`, 'Enter'); await wait(700);
  await page.click(`${card} [data-pform-reset]`); await wait(900);
  ok((await val('len')) === '40' && (await val('style')) === 'A', 'Reset returns the values at opening');
  await page.click(`${card} [data-pform-when="holes"]`); await wait(300);
  ok(/Pick a feature/.test(await h.statusText()), 'Use in Build when with no feature picked says to pick one');
  await h.shot('mw1504-card');

  console.log('\n== 3. save and reopen');
  const saved = await page.evaluate(() => window.partcraft.P.toJSON(window.partcraft.part));
  await reload();
  await openText(saved, 'box.partcraft.json');
  await page.click('#pc-tab-params'); await page.click('[data-param-form-open]');
  ok(await page.isVisible(`${card} [data-pform="holes"]`), 'the section is still open after reopening');
  ok((await page.$$(`${card} img`)).length === 4 && (await page.$$(`${card} .pc-pform-grid.is-two`)).length >= 1, 'pictures and columns survive');

  console.log('\n== 4. placed parts');
  const insts = () => page.evaluate(() => window.partcraft.asm.instances.map((i) => ({ id: i.id, part: i.part, name: i.name })));
  const asmWait = async () => { await page.evaluate(() => window.partcraft.asmBuilt()); await wait(500); };
  const vol = (i) => page.evaluate((i) => { const x = window.partcraft.asm.instances[i]; return Math.round(window.partcraft.asmBuilds.get(x.part).stats.volume); }, i);
  await h.tool('asm-new'); await asmWait();
  await h.tool('asm-insert-copy'); await asmWait();
  let list = await insts();
  ok(list.length === 2 && list[0].part === list[1].part, 'two placements of the box share one part');
  const select = async (id) => { await page.click('#pc-tab-props');  for (let n = await page.locator('[data-family][aria-expanded="false"]').count(); n > 0; n--) await page.locator('[data-family][aria-expanded="false"]').first().click(); await page.click(`[data-inst="${id}"]`); await wait(500); };
  await select(list[1].id);
  const form = `[data-asm-form="${list[1].id}"]`;
  ok(await page.isVisible(form), 'the panel of the selected part shows its Form');
  const before = await vol(0);
  await page.locator(`${form} [data-pform-slider="len"]`).scrollIntoViewIfNeeded();
  const b = await page.locator(`${form} [data-pform-slider="len"]`).boundingBox();
  const at = (v) => [b.x + 8 + (b.width - 16) * ((v - 20) / 80), b.y + b.height / 2];
  await page.mouse.move(...at(40)); await page.mouse.down();
  await page.mouse.move(...at(60), { steps: 8 }); await wait(1200);
  list = await insts();
  ok(list[0].part !== list[1].part && (await vol(0)) === before && (await vol(1)) > before, `while the slider moves only the second changes (${await vol(0)} / ${await vol(1)})`);
  await page.mouse.move(...at(80), { steps: 6 }); await wait(700); await page.mouse.up(); await wait(900); await asmWait();
  ok((await vol(1)) === 16000 && (await vol(0)) === before, `released at 80: ${await vol(1)}`);
  await page.click(`${form} .pc-pform-sec > summary`).catch(() => {}); await wait(300);
  if (!(await page.isVisible(`${form} [data-pform="holes"]`))) await page.click(`${form} .pc-pform-sec > summary`);
  await page.check(`${form} [data-pform="holes"]`); await wait(900); await asmWait();
  ok((await vol(1)) < 16000 - 200 && (await vol(0)) === before, `holes ticked on the second only: ${await vol(1)}`);
  const props = await page.textContent('[data-props]');
  ok(/values belong to this copy/i.test(props), 'the panel says the values are this copy\'s');
  await h.shot('mw1504-asm-form');

  console.log('\n== 5. a third copy, the parts list, undo, reopen');
  await select(list[0].id);
  await h.tool('asm-insert-copy'); await asmWait();
  list = await insts();
  await select(list[2].id);
  const f3 = `[data-asm-form="${list[2].id}"]`;
  await page.fill(`${f3} [data-pform="len"]`, '80'); await page.press(`${f3} [data-pform="len"]`, 'Enter'); await wait(900); await asmWait();
  if (!(await page.isVisible(`${f3} [data-pform="holes"]`))) await page.click(`${f3} .pc-pform-sec > summary`);
  await page.check(`${f3} [data-pform="holes"]`); await wait(900); await asmWait();
  list = await insts();
  ok(list[2].part === list[1].part && (await page.evaluate(() => Object.keys(window.partcraft.asm.parts).length)) === 2, 'the same values share one part');
  await page.fill(`${f3} [data-pform="len"]`, '200'); await page.press(`${f3} [data-pform="len"]`, 'Enter'); await wait(600);
  ok(/200 is outside 20 to 100/.test(await page.textContent(`${f3} [data-pform-say="len"]`)), '200 is refused in words');
  await page.keyboard.press('Escape'); await wait(600);
  const listed = await page.evaluate(async () => { const B = await import('/assets/apps/partcraft/dev/bom.js'); return B.bomRows(window.partcraft.asm, window.partcraft.asmBuilds).map((r) => `${r.qty}× ${r.description}`); });
  ok(listed.length === 2 && listed.some((x) => /^2× .*len = 80/.test(x)), 'the parts list: two lines, ' + JSON.stringify(listed));
  ok(/len = 80/.test(await page.textContent('[data-props]')), 'and the value is on screen in it');
  await h.shot('mw1504-parts-list');
  await undo(); await asmWait();
  list = await insts();
  ok(list[2].part !== list[1].part, 'one Undo takes back the last change only (the third loses its holes)');
  await undo(); await asmWait();
  ok((await insts())[2].part === (await insts())[0].part, 'another Undo puts the third back to the part\'s own length');
  await page.click('[data-cmd="redo"]'); await wait(700); await page.click('[data-cmd="redo"]'); await wait(700); await asmWait();
  const asmFile = await page.evaluate(() => window.partcraft.asmText());
  await reload();
  await openText(asmFile, 'two.partcraft-asm.json'); await asmWait();
  list = await insts();
  ok(list.length === 3 && list[1].part === list[2].part && (await vol(0)) === before && (await vol(1)) < 15900, 'saved, reloaded, opened: the values are kept');

  console.log('\n== 6. the assistant tools');
  const call = (name, a = {}) => page.evaluate(async ([name, a]) => { const r = await window.partcraft.control.call(name, a); return { err: !!r.isError, data: r.structuredContent, text: (r.content || []).map((c) => c.text).join(' ') }; }, [name, a]);
  const allow = () => page.evaluate(() => window.partcraft.control.configure({ enabled: true, groups: ['read', 'edit'] }));
  await allow();
  const got = await call('form_get', { instance: list[1].id });
  ok(!got.err && got.data.rows.some((r) => r.name === 'len' && r.value === 80 && r.max === 100) && got.data.rows.some((r) => r.kind === 'tick' && r.value === 1), 'form_get reads the placement: ' + (got.err ? got.text : 'ok'));
  const no = await call('form_set', { instance: list[1].id, values: { len: 50, holes: 3 } });
  ok(no.err && /holes/.test(no.text) && (await vol(1)) < 15900, 'form_set refuses the whole call and names holes: ' + no.text);
  const set = await call('form_set', { instance: list[1].id, values: { len: 50, holes: 0 } }); await asmWait();
  ok(!set.err && (await vol(1)) === 10000, `form_set on the placement: ${await vol(1)} ${set.err ? set.text : ''}`);
  await undo(); await asmWait();
  ok((await vol(1)) > 15000, 'one Undo takes back both values');
  await reload();
  await openText(saved, 'box.partcraft.json');
  await allow();
  const pset = await call('form_set', { values: { len: 55, style: 'C' } });
  ok(!pset.err && (await val('len')) === '55' && (await val('style')) === 'C', 'form_set on the part: ' + pset.text.slice(0, 200));
  await undo();
  ok((await val('len')) === '40' && (await val('style')) === 'A', 'one undo step');
  const warn = await call('param_set', { name: 'len', value: 300 });
  ok(!warn.err && /outside/.test(warn.text + JSON.stringify(warn.data || {})) && (await val('len')) === '300', 'param_set sets it and warns it is outside the form\'s range');
  console.log('\n== 7. Use in Build when with a feature picked');
  await openText(saved, 'box.partcraft.json');
  const holeId = await page.evaluate(() => window.partcraft.part.features.find((f) => f.type === 'hole').id);
  await page.evaluate((id) => window.partcraft.selectFeature(id), holeId);
  await page.click('#pc-tab-params');
  if (!(await page.isVisible(`${card} [data-pform-when="holes"]`))) await page.click('[data-param-form-open]');
  await page.click(`${card} [data-pform-when="holes"]`); await wait(600);
  ok(await page.evaluate((id) => document.activeElement?.dataset?.buildWhen === id, holeId), 'the Build when field of the picked feature has the caret');

  console.log('\n== 8. a linked part: Update keeps the placement\'s values and shows a new field');
  const A = await import(new URL('assembly.js', DEV).href), L = await import(new URL('asm-links.js', DEV).href);
  const first = P.readPart(saved);
  const asm = A.newAssembly('Linked');
  L.insertLinkedPart(asm, first, { file: 'box.partcraft.json' }); L.insertLinkedPart(asm, first, { file: 'box.partcraft.json' });
  const changed = P.readPart(saved);
  changed.params.vars.push({ name: 'wall', expr: '2' });
  changed.paramForm.rows.splice(2, 0, { kind: 'var', name: 'wall', label: 'Wall' });
  const write = (name, text) => page.evaluate(async ([n, x]) => { const r = await navigator.storage.getDirectory(); const f = await r.getFileHandle(n, { create: true }); const w = await f.createWritable(); await w.write(x); await w.close(); }, [name, text]);
  await ctx.addInitScript(() => { window.showOpenFilePicker = async () => { const r = await navigator.storage.getDirectory(); return [await r.getFileHandle('box.partcraft.json')]; }; });
  await reload();
  await write('box.partcraft.json', saved);
  await openText(A.toJSON(asm), 'linked.partcraft-asm.json'); await asmWait();
  list = await insts();
  await select(list[1].id);
  const lf = `[data-asm-form="${list[1].id}"]`;
  await page.fill(`${lf} [data-pform="len"]`, '80'); await page.press(`${lf} [data-pform="len"]`, 'Enter'); await wait(900); await asmWait();
  await write('box.partcraft.json', P.toJSON(changed));
  await page.evaluate(() => window.partcraft.asmSelect(null, null)); await wait();
  await page.click('[data-link-check]'); await wait(900);
  if (await page.isVisible('[data-link-update]')) await page.click('[data-link-update]');
  else { await page.click('[data-link-relink]'); }
  await wait(1500); await asmWait();
  list = await insts();
  await select(list[1].id);
  const nf = `[data-asm-form="${list[1].id}"]`;
  ok((await page.inputValue(`${nf} [data-pform="len"]`)) === '80' && (await vol(1)) === 16000 && (await vol(0)) === 8000, `after Update the placement keeps 80 (${await vol(0)} / ${await vol(1)})`);
  ok(await page.isVisible(`${nf} [data-pform="wall"]`), 'and shows the new field');
  await h.shot('mw1504-linked');
  ok(!h.problems.length, 'no console errors: ' + h.problems.slice(0, 5).join(' | '));
} catch (e) { ok(false, 'stopped: ' + e.message.split('\n').slice(0, 6).join(' / ')); await h.shot('mw1504-stopped').catch(() => {}); }
await h.finish();
