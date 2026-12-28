#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-part-layout.mjs: sketches and reference planes of a layout part linked into other parts (part-links.js) on
 * https://getcadcraft.com/lab/partcraft. The files are real File System Access handles (the origin's private folder stands in for
 * the disk, as browser-part-links.mjs). The history rows, the card, Project edge and the buttons are used with the mouse.
 *   node tools/partcraft-test/browser-part-layout.mjs [--state <file>] [--out <dir>]
 */
// gpu-with: public_html/assets/apps/partcraft/dev
import { startHarness, cliArgs } from './browser-harness.mjs';
import { sources } from './part-links-fixtures.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = pathToFileURL(path.join(REPO, 'public_html/assets/apps/partcraft/dev')).href + '/';   // a URL: the check also runs on Windows
const { state } = cliArgs();
const h = await startHarness({ state, out: path.join(REPO, 'tmp/mw1452/shots'), exact: false });
const { page, ctx, ok, pc, built, tool, shot } = h;
(await import(DEV + 'i18n.js')).init({ locale: 'en', strings: JSON.parse(fs.readFileSync(new URL(DEV + 'lang/en.json'), 'utf8')) });
const P = await import(DEV + 'part.js');
const F = await sources(DEV);
const wait = (ms = 300) => page.waitForTimeout(ms);

const disk = {
  write: (name, text) => pc(async ([n, x]) => { const r = await navigator.storage.getDirectory(); const f = await r.getFileHandle(n, { create: true }); const w = await f.createWritable(); await w.write(x); await w.close(); }, [name, text]),
  remove: (name) => pc(async (n) => { const r = await navigator.storage.getDirectory(); await r.removeEntry(n); }, name),
  next: (name) => pc((n) => { (window.__picks ||= []).push(n); }, name),
};
const text = (o) => P.toJSON(F.layout(o));
const status = async () => (await page.textContent('[data-status]')).trim();
const rows = () => page.$$eval('[data-body-links] [data-link-row]', (n) => n.map((x) => ({ file: x.dataset.linkRow, state: x.dataset.linkState, text: x.textContent })));
const facts = () => pc(() => { const C = window.partcraft, r = C.regen, p = C.part; return {
  steps: p.features.map((f) => f.name), linked: p.features.filter((f) => f.linked).map((f) => f.name), errors: p.features.filter((f) => r.results.get(f.id)?.status !== 'ok').map((f) => [f.name, r.results.get(f.id)?.message]),
  size: r.stats?.bbox ? r.stats.bbox.max.map((v, i) => Math.round((v - r.stats.bbox.min[i]) * 100) / 100) : null, maxX: r.stats?.bbox?.max[0] ?? null, volume: r.stats?.volume ?? 0, version: JSON.parse(C.P.toJSON(p)).version, links: (p.layoutLinks || []).length }; });
const feature = (name) => pc((n) => structuredClone(window.partcraft.part.features.find((f) => f.name === n) || null), name);
const node = (name) => pc((n) => window.partcraft.part.features.find((f) => f.name === n)?.id, name).then((id) => `.pc-node[data-id="${id}"]`);
const dialog = async (key) => { await page.click(`dialog[open] button[data-key="${key}"]`); await wait(); await built(); await wait(); };
const card = async () => { await page.waitForSelector('dialog[open] [data-link-card]'); return page.$$eval('dialog[open] [data-link-card] input', (n) => n.map((x) => [Object.keys(x.dataset)[0], Object.values(x.dataset)[0], x.checked])); };
const nothing = async () => { await page.keyboard.press('Escape'); await wait(200); };
const undo = async () => { await page.click('.pc-tools [data-cmd="undo"]'); await wait(); await built(); await wait(); };
const update = async () => { await page.click('[data-link-update]'); await wait(800); await built(); await wait(); };
const fresh = async () => {
  await page.click('[data-cmd="new"]');
  if (await page.$('dialog[open]')) await page.click('dialog[open] button[data-key="discard"]');
  await page.waitForFunction(() => window.partcraft.part.features.length === 0);
  await built(); await wait();
};
const link = async (file) => { await disk.next(file); await page.click('[data-fixed-body="link"]'); };

try {
  await ctx.addInitScript(() => {
    localStorage.setItem('cc-autofocus', 'off');
    window.showOpenFilePicker = async () => { const n = (window.__picks || []).shift(); const r = await navigator.storage.getDirectory(); return [await r.getFileHandle(n)]; };
  });
  await h.open();
  console.log('\n== 1. a layout with no solid opens and saves');
  await pc((t) => window.partcraft.openText(t, 'layout.partcraft.json'), text({})); await built(); await wait();
  let f = await facts();
  ok(f.steps.join() === 'Outline,Shelf,Post' && !f.errors.length && !f.volume, 'two sketches, a plane, no solid: ' + JSON.stringify(f));
  const saved = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  await disk.write('layout.partcraft.json', saved);
  await fresh();

  console.log('\n== 2, 3. Link from a part file');
  await link('layout.partcraft.json');
  let c = await card();
  ok(c.map((x) => x[1]).join() === 'Outline,Post,Shelf' && c.every((x) => x[2]) && c[0][0] === 'linkSketch' && c[2][0] === 'linkPlane', 'the card lists Sketches and Planes, ticked: ' + JSON.stringify(c));
  const cardText = await page.textContent('dialog[open] [data-link-card]');
  ok(/The file has no bodies\./.test(cardText) && /Sketches/.test(cardText) && /Planes/.test(cardText), 'and says the file has no bodies');
  await shot('1-card');
  await dialog('link');
  f = await facts();
  ok(f.steps.join() === 'Shelf,Outline,Post' && f.linked.length === 3 && !f.errors.length && f.version === 190, 'linked: ' + JSON.stringify(f));
  ok((await page.$$('[data-layout-link]')).length === 1 && /Linked: layout/.test(await page.textContent('[data-layout-link]')), 'one row "Linked: layout" in the history');
  ok((await page.$$('[data-linked-mark]')).length === 3, 'each carries the linked mark');
  let r = await rows();
  ok(r.length === 1 && r[0].state === 'current' && /sketches: 2, planes: 1/.test(r[0].text), 'Links: up to date: ' + JSON.stringify(r));
  await page.dblclick(await node('Outline')); await wait(500);
  ok(await pc(() => window.partcraft.mode) === 'model' && /Outline is linked from layout\.partcraft\.json\. Change it there, then Update\./.test(await status()), 'double-click does not open Outline: ' + await status());
  await page.click(await node('Outline')); await wait();
  ok(!!(await page.$('[data-link-member]')) && !(await page.$('[data-param-key]')), 'its panel says it is linked and has no size boxes');
  await page.keyboard.press('Delete'); await wait(500);
  ok((await facts()).steps.length === 3 && /is linked from/.test(await status()), 'Delete on one linked sketch is refused: ' + await status());
  await pc(() => window.partcraft.commit('try', () => { window.partcraft.part.features.find((x) => x.name === 'Outline').sketch.entities.find((e) => e.type === 'circle').r = 3; }));
  await built(); await wait();
  ok((await feature('Outline')).sketch.entities.find((e) => e.type === 'circle').r === 15, 'a change from a tool is taken back');
  await shot('2-linked');

  console.log('\n== 4. extrude the linked profile; a sketch on Shelf, the post projected');
  await nothing();
  await page.click(await node('Outline')); await wait();
  await tool('extrude'); await wait(600); await built(); await wait();
  if (await page.$('dialog[open]')) await dialog('ok');
  f = await facts();
  ok(f.steps.length === 4 && !f.errors.length && Math.abs(f.size[0] - 120) < 0.01 && Math.abs(f.size[2] - 80) < 0.01, 'the plate from the linked rectangle: ' + JSON.stringify(f));
  await nothing();
  await page.click(await node('Shelf')); await wait();
  await tool('sketch');
  await page.waitForFunction(() => window.partcraft.mode === 'sketch'); await wait(600);
  const sid = await pc(() => window.partcraft.editing);
  ok((await pc((i) => window.partcraft.part.features.find((x) => x.id === i).plane, sid)).kind === 'ref', 'the new sketch stands on Shelf');
  await pc(() => window.partcraft.editor.setView({ cx: 25, cy: 0, s: 8 })); await wait();
  await page.click('[data-sketch-menu] > summary'); await page.click('[data-sketch-menu] [data-cmd="tool-project"]'); await wait();
  const [x, y] = await pc(() => { const E = window.partcraft.editor, b = E.canvas.getBoundingClientRect(), q = E.toScreen([31, 0]); return [b.left + q[0], b.top + q[1]]; });
  await page.mouse.move(x + 2, y + 1, { steps: 4 }); await wait(150); await page.mouse.down(); await page.mouse.up(); await wait(400);
  const proj = await pc((i) => window.partcraft.part.features.find((s) => s.id === i).sketch.entities.filter((e) => e.type === 'circle').map((e) => ({ r: e.r, follows: !!e.src })), sid);
  ok(proj.length === 1 && proj[0].follows && Math.abs(proj[0].r - 6) < 0.01, 'the Post circle is projected and follows: ' + JSON.stringify(proj) + ' ' + await status());
  await tool('exit-sketch'); await page.waitForFunction(() => window.partcraft.mode === 'model'); await built();
  await pc((i) => window.partcraft.commit('post', () => window.partcraft.P.addFeature(window.partcraft.part, 'extrude', { name: 'Post up', sketch: i, depth: 30, reverse: true })), sid);
  await built(); await wait();
  f = await facts();
  const postX = () => pc((i) => { const s = window.partcraft.part.features.find((q) => q.id === i).sketch, c = s.entities.find((e) => e.type === 'circle'); return s.entities.find((e) => e.id === c.c).x; }, sid);
  ok(!f.errors.length && Math.abs(f.size[1] - 40) < 0.01 && Math.abs(await postX() - 25) < 0.01, 'the post goes down to the plate: ' + JSON.stringify(f));
  await nothing();
  await shot('3-built');
  const work = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));

  console.log('\n== 5. the layout changes; Update; Undo');
  await disk.write('layout.partcraft.json', text({ w: 150, post: 40 }));
  await page.click('[data-link-check]'); await wait(800);
  r = await rows(); ok(r[0]?.state === 'changed', 'changed: ' + JSON.stringify(r));
  await update();
  f = await facts();
  ok(!f.errors.length && Math.abs(f.size[0] - 150) < 0.01 && Math.abs(await postX() - 40) < 0.01, 'plate 150, post moved: ' + JSON.stringify(f) + ' ' + await postX());
  ok(/Linked steps replaced: 3, added: 0, gone: 0\./.test(await status()), 'status: ' + await status());
  await shot('4-updated');
  await undo();
  f = await facts();
  ok(Math.abs(f.size[0] - 120) < 0.01 && Math.abs(await postX() - 25) < 0.01, 'one Undo brings both back: ' + JSON.stringify(f));
  await update();
  ok(Math.abs((await facts()).size[0] - 150) < 0.01, 'Update again');

  console.log('\n== 6. the circle is deleted in the layout');
  const before = (await facts()).volume;
  await disk.write('layout.partcraft.json', text({ w: 150, post: 40, hole: false }));
  await nothing();
  await update();
  f = await facts();
  ok(/Curves gone from: Outline \(1\)\./.test(await status()), 'the status line names what went: ' + await status());
  ok(f.volume > before + 1000 && !f.errors.length, 'the plate has no hole now: ' + before + ' -> ' + f.volume);
  await shot('5-gone');

  console.log('\n== 8. a second part follows after its own Update');
  await disk.write('layout.partcraft.json', text({}));
  await fresh();
  await link('layout.partcraft.json'); await card(); await dialog('link');
  await page.click(await node('Outline')); await tool('extrude'); await wait(600); await built(); await wait();
  if (await page.$('dialog[open]')) await dialog('ok');
  await disk.write('layout.partcraft.json', text({ w: 150, post: 40 }));
  await nothing();
  await update();
  ok(Math.abs((await facts()).size[0] - 150) < 0.01, 'the second part is 150 long: ' + JSON.stringify(await facts()));
  await pc((t) => window.partcraft.openText(t, 'work.partcraft.json'), work); await built(); await wait(1500);
  r = await rows(); ok(r[0]?.state === 'changed', 'the first part, opened again, says changed: ' + JSON.stringify(r));
  await update();
  ok(Math.abs((await facts()).size[0] - 150) < 0.01, 'and follows after its Update');

  console.log('\n== 7. Break link, save, reopen without the layout');
  await nothing();
  await page.click('[data-link-break]'); await wait(800); await built(); await wait();
  f = await facts();
  ok(!f.links && !f.linked.length && (await rows()).length === 0 && !(await page.$('[data-layout-link]')), 'Break link: ordinary sketches and plane: ' + JSON.stringify(f));
  await page.dblclick(await node('Outline')); await wait(800);
  ok(await pc(() => window.partcraft.mode) === 'sketch', 'Outline opens for editing');
  await tool('exit-sketch'); await page.waitForFunction(() => window.partcraft.mode === 'model'); await built();
  const own = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  await disk.remove('layout.partcraft.json');
  await fresh();
  await pc((t) => window.partcraft.openText(t, 'work.partcraft.json'), own); await built(); await wait(1200);
  f = await facts();
  ok(f.steps.length === 6 && !f.errors.length && Math.abs(f.size[0] - 150) < 0.01, 'opens complete without the layout: ' + JSON.stringify(f));
  await shot('6-reopened');

  console.log('\n== delete a link that steps stand on; a file with nothing to link');
  await disk.write('layout.partcraft.json', text({}));
  await fresh();
  await link('layout.partcraft.json'); await card(); await dialog('link');
  await page.click(await node('Outline')); await tool('extrude'); await wait(600); await built(); await wait();
  if (await page.$('dialog[open]')) await dialog('ok');
  await nothing();
  await page.click('[data-layout-delete]'); await page.waitForSelector('dialog[open]');
  ok(/stand on Linked: layout.*Extrude1/.test(await page.textContent('dialog[open]')), 'it asks first and names the steps');
  await dialog('delete');
  ok((await facts()).steps.length === 0, 'the link and what stood on it are gone');
  await undo();
  ok((await facts()).steps.length === 4, 'Undo brings them back');
  await fresh();
  await disk.write('empty.partcraft.json', P.toJSON(P.newPart('empty')));
  await link('empty.partcraft.json'); await page.waitForSelector('dialog[open]');
  ok(/has nothing that can be linked/.test(await page.textContent('dialog[open]')), 'refused in words');
  await dialog('cancel');

  h.problems = h.problems.filter((p) => !/429/.test(p));
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ':\n    ' + h.problems.join('\n    ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
