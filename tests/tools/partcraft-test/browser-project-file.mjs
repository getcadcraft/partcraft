#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: public_html/assets/apps/partcraft/dev public_html/assets/scripts public_html/assets/vendor/manifold-3d tools/gpu-remote tools/partcraft-test/fixtures
/**
 * browser-project-file.mjs — 0.16 MW.1435 at https://getcadcraft.com/lab/partcraft: a project file in the project folder
 * (partcraft-project.json). Acceptance 1 to 5: make it; add files without writing over one; check and bring up to date; reload and
 * Documents' own list, backup and copy; a file of a newer version is only read. The folder is real, in the browser's private file system.
 *   tools/gpu-remote/run.sh --session mw1435 --lab -- tools/partcraft-test/browser-project-file.mjs
 */
import fs from 'node:fs';
import crypto from 'node:crypto';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const step = (m) => console.log(`  .. ${Math.round(process.uptime())} s ${m}`);
const STEP = fs.readFileSync(new URL('./fixtures/block-hole.step', import.meta.url), 'utf8');
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const FILE = 'partcraft-project.json';
const P = '[data-vault-panel]';
const browser = await launch({ webgl: true });
const problems = [];
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', acceptDownloads: true });
await ctx.addCookies(labCookie());
await ctx.addCookies([{ name: 'cc_lang', value: 'en', url: BASE }]);
await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('cadcraft.vault.who', JSON.stringify({ user: 'Ana', machine: 'WS1' })); } catch { /* no storage */ } });
const page = await ctx.newPage();
page.setDefaultTimeout(20000);
page.on('console', (m) => { if (m.type() === 'error' && !/429/.test(m.text())) problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const T = (ms = 300) => page.waitForTimeout(ms);
const ready = async () => { await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 60000 }); await page.evaluate(() => window.partcraft.built()); await T(300); };
const helpers = () => page.evaluate(async () => {
  const root = await navigator.storage.getDirectory();
  window.__dir = await root.getDirectoryHandle('ProjJob', { create: true });
  window.showDirectoryPicker = async () => window.__dir;
  window.__read = async (n) => { try { return await (await (await window.__dir.getFileHandle(n)).getFile()).text(); } catch { return null; } };
  window.__put = async (n, s) => { const w = await (await window.__dir.getFileHandle(n, { create: true })).createWritable(); await w.write(s); await w.close(); };
  window.__rm = async (n) => window.__dir.removeEntry(n);
  window.__names = async () => { const out = []; for await (const [n, h] of window.__dir.entries()) if (h.kind === 'file') out.push(n); return out.sort(); };
});
const read = (n) => page.evaluate((x) => window.__read(x), n);
const rec = async () => JSON.parse(await read(FILE));
const openDocs = async () => { await page.evaluate(() => window.partcraft.run('documents')); await page.locator(P).waitFor(); await T(300); };
const closeDocs = async () => { await page.keyboard.press('Escape'); await T(300); };
const choose = async () => { await openDocs(); await page.locator(P + ' [data-vault-pick], ' + P + ' .cc-vault-folder button').first().click(); await T(1000); await closeDocs(); };
const props = async () => { await page.evaluate(() => window.partcraft.selectFeature(null)); await T(2200); };
const text = (sel) => page.locator(sel).first().innerText();
const add = async (files, sub = null) => {
  if (sub !== null) await page.locator('[data-projfile-sub]').fill(sub);
  await page.locator('[data-projfile-chooser]').setInputFiles(files.map(([name, body]) => ({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(body) })));
  await page.locator('[data-projfile-added]').waitFor(); await T(600);
};
const check = async () => { await page.locator('[data-projfile-run]').click(); await page.locator('[data-projfile-check]').waitFor(); await T(400); };

try {
  fs.mkdirSync('tmp', { recursive: true });
  await page.goto(BASE + '/lab/partcraft', { waitUntil: 'networkidle' });
  await ready();
  // the project folder: two parts and one STEP file, a Documents history, in the browser's private file system
  await page.evaluate(async (stepText) => {
    const { memoryFs, browserFs } = await import('/assets/apps/partcraft/dev/vault/vault-fs.js');
    const { initVault } = await import('/assets/apps/partcraft/dev/vault/vault.js');
    const root = await navigator.storage.getDirectory();
    for (const n of ['ProjJob', 'ProjCopy']) await root.removeEntry(n, { recursive: true }).catch(() => {});
    const dir = await root.getDirectoryHandle('ProjJob', { create: true });
    const Pt = window.partcraft.P, m = memoryFs(), te = (s) => new TextEncoder().encode(s);
    await m.write('Bracket.partcraft.json', te(Pt.toJSON(Pt.newPart('Bracket'))));
    await m.write('Pin.partcraft.json', te(Pt.toJSON(Pt.newPart('Pin'))));
    await m.write('Block.step', te(stepText));
    const v = (await initVault(m, { name: 'ProjJob' }, { user: 'Ana', machine: 'WS1' })).vault;
    await v.add('Bracket.partcraft.json');
    const fsx = browserFs(dir);
    for (const [p, f] of m.files) await fsx.write(p, f.bytes);
  }, STEP);
  await helpers();
  step('folder ready');
  await props();
  ok((await page.locator('[data-projfile-block]').count()) === 0, '0: no project folder chosen: no block');

  // 1: make the project file
  await choose(); await props();
  ok(/no project file yet/.test(await text('[data-projfile-line]')), '1: the block says there is none: ' + (await text('[data-projfile-line]')));
  ok((await page.locator('[data-projfile-newname]').inputValue()) === 'ProjJob', '1: the name starts as the folder\'s name');
  const order = await page.evaluate(() => { const a = document.querySelector('[data-policy-block]'), b = document.querySelector('[data-projfile-block]'); return !!(a && b && (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)); });
  ok(order, '1: the block is under the design policy block');
  await page.locator('[data-projfile-newname]').fill('Gear job');
  await page.locator('[data-projfile-make]').click(); await page.locator('[data-projfile-name]').waitFor(); await T(500);
  let j = await rec();
  ok(j.app === 'PartCraft' && j.kind === 'project' && j.version === 1 && j.name === 'Gear job' && j.files.map((f) => f.path).join() === 'Block.step,Bracket.partcraft.json,Pin.partcraft.json', '1: partcraft-project.json is at the top and names three files: ' + j.files.map((f) => f.path + ' ' + f.bytes));
  ok(j.files[0].bytes === Buffer.byteLength(STEP) && j.files[0].sha256 === sha(STEP) && j.files.every((f) => /^[0-9a-f]{64}$/.test(f.sha256) && f.bytes > 0), '1: sizes and fingerprints (the STEP one checked outside the app)');
  ok((await read(FILE)).includes('\n  "files": [') && (await read(FILE)).endsWith('}\n'), '1: it reads in a text editor');
  ok(/2 designs and 1 STEP file\./.test(await text('[data-projfile-line]')), '1: the block counts them: ' + (await text('[data-projfile-line]')));
  await page.locator('[data-projfile-note]').fill('First batch'); await page.locator('[data-projfile-name]').click(); await T(1500);
  ok((await rec()).note === 'First batch', '1: the note is written');

  // 2: add files; a taken name, a new one
  await add([['Block.step', STEP + '\n/* other */\n'], ['Cap.step', STEP]]);
  const addedWords = await text('[data-projfile-added]');
  ok(/Block\.step was already there: added as Block \(2\)\.step/.test(addedWords) && /Cap\.step/.test(addedWords), '2: the list says what was added: ' + addedWords.replace(/\s+/g, ' '));
  ok((await read('Block.step')) === STEP, '2: the file that was there has the same bytes');
  ok((await read('Block (2).step')) === STEP + '\n/* other */\n' && (await read('Cap.step')) === STEP, '2: both arrived');
  j = await rec();
  ok(j.files.length === 5 && j.files.some((f) => f.path === 'Block (2).step') && j.files.some((f) => f.path === 'Cap.step') && j.name === 'Gear job' && j.note === 'First batch', '2: both are named');
  await add([['Cap.step', 'ISO-10303-21; in sub']], 'vendor');
  j = await rec();
  ok(j.files.some((f) => f.path === 'vendor/Cap.step'), '2: a subfolder');
  await page.locator('[data-projfile-sub]').fill('../out');
  await page.locator('[data-projfile-chooser]').setInputFiles([{ name: 'Cap.step', mimeType: 'application/octet-stream', buffer: Buffer.from('x') }]);
  await T(1200);
  ok((await rec()).files.length === j.files.length, '2: a subfolder outside the project is refused');
  await page.locator('[data-projfile-sub]').fill('');

  // 3: changed outside the app
  await page.evaluate(async (s) => { await window.__rm('Pin.partcraft.json'); await window.__put('Cap.step', s + 'changed'); await window.__put('Dropped.step', s); }, STEP);
  await check();
  const [gone, changed, unnamed] = await Promise.all(['gone', 'changed', 'unnamed'].map((k) => text(`[data-projfile-${k}]`)));
  ok(/Pin\.partcraft\.json/.test(gone) && !/Cap|Dropped/.test(gone), '3: one gone: ' + gone.replace(/\s+/g, ' '));
  ok(/Cap\.step/.test(changed) && !/Pin|Dropped|Block/.test(changed), '3: one changed: ' + changed.replace(/\s+/g, ' '));
  ok(/Dropped\.step/.test(unnamed) && !/Pin|Cap|Block/.test(unnamed), '3: one not named: ' + unnamed.replace(/\s+/g, ' '));
  await page.locator('[data-projfile-update]').click(); await page.locator('[data-projfile-check="clean"]').waitFor(); await T(400);
  j = await rec();
  ok(!j.files.some((f) => f.path === 'Pin.partcraft.json') && j.files.some((f) => f.path === 'Dropped.step') && j.name === 'Gear job' && j.note === 'First batch', '3: brought up to date, name and note kept');
  await check();
  ok((await page.locator('[data-projfile-check="clean"]').count()) === 1, '3: Check is clean: ' + (await text('[data-projfile-check]')));
  step('checked');

  // open the STEP files as one assembly: the existing window with these files
  await page.locator('[data-projfile-open-step]').click();
  await page.locator('[data-step-batch]').waitFor(); await T(500);
  const rows = await page.locator('[data-sb-row]').evaluateAll((n) => n.map((x) => x.dataset.sbRow));
  ok(rows.length === j.files.filter((f) => f.kind === 'step').length && rows.includes('Block (2).step'), 'open: Open many STEP files lists the project\'s STEP files: ' + rows.join(', '));
  await page.locator('[data-sb-close]').click(); await T(500);

  // 4: reload, choose the folder again
  await page.reload({ waitUntil: 'networkidle' }); await ready(); await helpers();
  await choose(); await props();
  await page.locator('[data-projfile-name]').waitFor();
  ok((await page.locator('[data-projfile-name]').inputValue()) === 'Gear job' && (await page.locator('[data-projfile-note]').inputValue()) === 'First batch', '4: name and note are back');
  ok(/1 design and 5 STEP files\./.test(await text('[data-projfile-line]')), '4: counts are back: ' + (await text('[data-projfile-line]')));
  await openDocs();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator(P + ' [data-vault-list]').click()]);
  ok(fs.readFileSync(await dl.path(), 'utf8').includes(FILE), '4: Save file list has the project file');
  await T(600);
  const [dz] = await Promise.all([page.waitForEvent('download'), page.locator(P + ' [data-vault-backup]').click()]);
  ok(fs.readFileSync(await dz.path()).includes(Buffer.from(FILE)), '4: Back up has the project file');
  await T(600);
  await page.evaluate(async () => { const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('ProjCopy', { create: true }); window.__to = d; window.showDirectoryPicker = async () => d; });
  const tick = page.locator(P + ` [data-vault-tick="${FILE}"]`);
  if (await tick.count()) {
    await tick.evaluate((b) => { b.scrollIntoView({ block: 'center' }); b.click(); }); await T(600);
    await page.locator(P + ' [data-vault-copy]').click(); await T(800); await page.locator(P + ' [data-vault-copy-go]').click(); await T(2000);
    const copied = await page.evaluate(async (n) => { try { return await (await (await window.__to.getFileHandle(n)).getFile()).text(); } catch { return null; } }, FILE);
    ok(copied === (await read(FILE)), '4: copied to another project as it is');
  } else ok(false, '4: no tick box for the project file in Documents');
  await page.evaluate(() => { window.showDirectoryPicker = async () => window.__dir; });
  await closeDocs();

  // 5: a newer version is read and not written
  j = await rec();
  const newer = JSON.stringify({ ...j, version: 99 }, null, 2) + '\n';
  await page.evaluate(([n, s]) => window.__put(n, s), [FILE, newer]);
  await props(); await page.locator('[data-projfile-state="newer"]').waitFor();
  const nw = await text('[data-projfile-line]');
  ok(/Gear job: 6 files/.test(nw) && /newer build/.test(nw), '5: the block reads it: ' + nw);
  ok((await page.locator('[data-projfile-block] button, [data-projfile-block] input, [data-projfile-block] textarea').count()) === 0, '5: no button or field to write with');
  await page.locator('[data-projfile-chooser]').setInputFiles([{ name: 'late.step', mimeType: 'application/octet-stream', buffer: Buffer.from('x') }]);
  await T(1500);
  ok((await read(FILE)) === newer && (await read('late.step')) === null, '5: nothing is written');
  await page.screenshot({ path: 'tmp/mw1435-newer.png' });
  await page.evaluate(([n, s]) => window.__put(n, s), [FILE, JSON.stringify(j, null, 2) + '\n']);
  await page.locator('[data-projfile-state="ok"]').waitFor();
  await page.locator('[data-projfile-block]').scrollIntoViewIfNeeded();
  await check();
  await page.screenshot({ path: 'tmp/mw1435-block.png' });
} catch (e) {
  fail++; console.log('  FAIL error: ' + (e.stack || e.message).split('\n').slice(0, 4).join(' | '));
  try { await page.screenshot({ path: 'tmp/mw1435-fail.png' }); } catch { /* none */ }
}
ok(problems.length === 0, 'no console errors' + (problems.length ? ': ' + problems.slice(0, 3).join(' | ') : ''));
await browser.close();
console.log(`project-file browser: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
