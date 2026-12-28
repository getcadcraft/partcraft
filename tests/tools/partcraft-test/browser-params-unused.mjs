#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-params-unused.mjs — MW.1245: the unused parameters line, Show only these and Delete unused…, on the lab page as it ships.
 *   flock -w 1500 /var/lock/cmp-browser.lock tools/gpu-remote/run.sh --session mw1245 --lab --timeout 600 -- tools/partcraft-test/browser-params-unused.mjs --remote
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const { launch, labCookie, BASE, machine } = await import('../gpu-remote/browser.mjs');
const OUT = path.join(REPO, 'tmp/mw1245/shots'); fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.removeItem('partcraft.exactKernel'); const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.off = { ...(p.off || {}), print3d: 'user' }; if (p.on) delete p.on.print3d; localStorage.setItem(k, JSON.stringify(p)); } catch { /* no storage */ } });
const page = await ctx.newPage();
const problems = [];
page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
await page.goto(BASE + '/lab/partcraft', { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 60000 });
await page.evaluate(() => window.partcraft.built());

const pc = (fn, a) => page.evaluate(fn, a);
const settle = async () => { await pc(() => window.partcraft.built()); await page.waitForTimeout(250); await pc(() => window.partcraft.built()); };
const shot = async (n) => { await page.waitForTimeout(150); await page.screenshot({ path: path.join(OUT, n + '.png') }); };
const noRecover = async () => { await page.waitForTimeout(600); await pc(() => { document.querySelector('dialog[data-autosave-dialog]')?.close(); }); };
const table = () => page.$$eval('[data-vars] tbody tr', (l) => l.filter((r) => r.offsetParent !== null).map((r) => (r.dataset.mainHead !== undefined ? '#Main' : r.dataset.groupHead !== undefined ? '#' + r.dataset.groupHead + (r.dataset.open === '1' ? '+' : '-') : r.dataset.var || '')).filter(Boolean).join(' '));
const count = () => page.$eval('[data-find-count]', (e) => e.textContent.trim()).catch(() => '');
const depth = () => pc(() => window.partcraft.undoDepth);
const status = () => page.$eval('[data-status]', (e) => e.textContent).catch(() => '');
const find = async (text) => { await page.fill('[data-find]', text); await page.waitForTimeout(450); };
const undo = async () => { await pc(() => document.activeElement?.blur()); await page.keyboard.press('Control+z'); await settle(); };
const sizeKeys = () => page.$$eval('[data-msize]', (l) => l.map((e) => e.dataset.msize));
const ids = {};

const line = () => page.$eval('[data-unused-line]', (e) => e.textContent.trim()).catch(() => '');
const uses = (n) => page.$eval(`[data-uses-of="${n}"]`, (e) => e.textContent.trim()).catch(() => '');
const open = async (extra) => {
  await pc(async (extra) => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
    const part = P.newPart('Spare');
    const sk = S.newSketch(); const r = S.addRect(sk, [3, 4], [95, 53]);
    const l0 = sk.entities.find((e) => e.id === r.lines[0]);
    S.addConstraint(sk, 'coincident', [l0.p1, 'O']); const dim = S.addConstraint(sk, 'distance', [r.lines[0]], 100);
    const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
    const e1 = P.addFeature(part, 'extrude', { sketch: s1.id, depth: 20 });
    // six: w drives the depth, len another depth use through a formula, c is used by p alone, p and q by nothing
    part.params = { vars: [{ name: 'w', expr: '20' }, { name: 'len', expr: '100' }, { name: 'c', expr: '7' }, { name: 'p', expr: 'c * 2' }, { name: 'q', expr: '3', group: 'Spares' }, { name: 'gap', expr: '2', group: 'Kept' }],
      links: [{ target: e1.id + '.depth', expr: 'w + gap' }] };
    part.paramGroups = [{ name: 'Spares', folded: true }, { name: 'Kept' }];
    part.configs = { rows: [{ name: 'Long', values: { len: 120 } }], active: null };
    if (extra === 'more') {
      part.params.vars.push({ name: 'k', expr: '4' }, { name: 'ruled', expr: '5' }, { name: 'named', expr: '6' });
      part.notes = [{ id: 'n1', n: 1, text: 'keep for later', on: { kind: 'param', ref: { name: 'k' } }, by: '', date: '2026-12-22', done: false }];
      part.rules = [{ id: 'r1', when: 'ruled > 50', then: 'refuse', message: 'too big' }];
      part.props = { fields: [{ name: 'Label', kind: 'formula', value: 'N{named}' }] };
    }
    window.partcraft.openText(P.toJSON(part), 'Spare.partcraft.json');
  }, extra);
  await settle(); await noRecover();
  await page.click('#pc-tab-params');
};
const names = () => pc(() => (window.partcraft.part.params?.vars || []).map((v) => v.name).join(' '));
const ask = () => page.$eval('[data-unused-ask]', (e) => e.closest('dialog').textContent.replace(/\s+/g, ' ')).catch(() => '');

try {
  await noRecover();
  await open();
  ok(await line() === '2 parameters are not used.', 'the line: ' + await line());
  ok(await page.getAttribute('[data-unused-only]', 'aria-pressed') === 'false', 'the toggle starts off');
  await shot('1-line');

  console.log('\n== Show only these');
  await page.click('[data-unused-only]');
  ok(await page.getAttribute('[data-unused-only]', 'aria-pressed') === 'true', 'pressed');
  ok(await table() === '#Main p #Spares+ q', 'the two, the folded group opened, the group with none left out: ' + await table());
  await shot('2-only');
  await find('q');
  ok(await table() === '#Spares+ q', 'the search box works inside it: ' + await table());
  await find('');
  await page.click('#pc-tab-props'); await page.click('#pc-tab-params');
  ok(await page.getAttribute('[data-unused-only]', 'aria-pressed') === 'false' && /w len c p/.test(await table()), 'off when the tab is opened again: ' + await table());

  console.log('\n== Delete unused');
  await page.focus('[data-unused-delete]'); await page.keyboard.press('Enter');
  await page.waitForSelector('[data-unused-ask]');
  const q = await ask();
  ok(/Delete these 2 parameters\?/.test(q) && (await page.$$eval('[data-unused-names] li', (l) => l.map((e) => e.textContent).join(' '))) === 'p q', 'the question names the two: ' + q);
  ok(/c is used only by these; it will be listed as unused afterwards\./.test(q), 'and c');
  await shot('3-question');
  await page.click('dialog button[data-key="cancel"]');
  ok(await names() === 'w len c p q gap', 'Cancel deletes nothing');
  const d0 = await depth();
  await page.click('[data-unused-delete]'); await page.click('dialog button[data-key="yes"]'); await settle();
  ok(await names() === 'w len c gap', 'both gone: ' + await names());
  ok(await depth() === d0 + 1, 'one undo step');
  ok(await line() === '1 parameter is not used.', 'the line now: ' + await line());
  ok(await pc(() => document.activeElement?.hasAttribute('data-unused-line')), 'focus is on the line');
  ok(await pc(() => window.partcraft.part.params.links[0].expr) === 'w + gap', 'no expression was rewritten');
  await shot('4-after');
  await undo();
  ok(await names() === 'w len c p q gap' && await line() === '2 parameters are not used.', 'one Undo brings both back: ' + await names());

  console.log('\n== kept, and perhaps wanted');
  await open('more');
  ok(await line() === '2 parameters are not used.', 'a rule, a property and a note do not count as unused: ' + await line());
  ok(/1 configuration rule/.test(await uses('ruled')) && /property Label/.test(await uses('named')), 'their lines say why: ' + await uses('ruled') + ' | ' + await uses('named'));
  await page.click('[data-unused-delete]'); await page.waitForSelector('[data-unused-ask]');
  ok(await page.isChecked('[data-unused-pick="k"]') === false && /k \(has a note\)/.test(await ask()), 'k is listed apart, unticked');
  await shot('5-maybe');
  await page.click('dialog button[data-key="yes"]'); await settle();
  ok(/\bk\b/.test(await names()) && !/\bp\b/.test(await names()), 'unticked stays: ' + await names());
  await undo();
  await page.click('[data-unused-delete]'); await page.check('[data-unused-pick="k"]'); await page.click('dialog button[data-key="yes"]'); await settle();
  ok(!/\bk\b/.test(await names()), 'ticked goes: ' + await names());
  const errs = problems.filter((x) => !/favicon|404|status of 429/.test(x));
  ok(errs.length === 0, 'no console errors: ' + errs.join(' | '));
} catch (e) { fail++; console.log('  FAIL threw: ' + e.stack); }
await browser.close();
console.log(`\nbrowser-params-unused: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
