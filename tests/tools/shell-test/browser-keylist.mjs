#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** MW.1412: the keys of a style as a plain text list, in /lab/cadcraft and /lab/modelcraft (real clicks, keys and files).
 *  flock -w 1500 /var/lock/cmp-browser.lock tools/gpu-remote/run.sh --session keylist --lab --timeout 600 -- tools/shell-test/browser-keylist.mjs */
import fs from 'node:fs';
import { launch, labCookie, machine, BASE } from '../gpu-remote/browser.mjs';
let pass = 0, fail = 0; const problems = [];
const ok = (c, m, x = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (x ? ' - ' + x : '')); } };
fs.mkdirSync('tmp/shots/keylist', { recursive: true });
const browser = await launch();

async function open(slug) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', acceptDownloads: true });
  await ctx.addCookies([...labCookie(), { name: 'cc_lang', value: 'en', domain: 'getcadcraft.com', path: '/', secure: true }]);
  await ctx.addInitScript(() => { try {
    for (const [k, v] of [['cadcraft.tour', 'skipped'], ['cc-newhere', 'skipped'], ['cc-tours', 'off'], ['cc-autofocus', 'off']]) localStorage.setItem(k, v);
    if (!sessionStorage.getItem('kl')) { sessionStorage.setItem('kl', '1'); for (const k of ['cadcraft.input', 'modelcraft.input', 'cadcraft.shortcuts', 'cc-input-family']) localStorage.removeItem(k); }
  } catch {} });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !/429/.test(m.text())) problems.push(slug + ' console: ' + m.text()); });
  page.on('pageerror', (e) => problems.push(slug + ' pageerror: ' + e.message));
  await page.goto(BASE + '/lab/' + slug, { waitUntil: 'load', timeout: 90000 });
  await page.waitForFunction(() => window.ccInput && window.ccInput.current(), null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); window.__ran = []; window.addEventListener('cc-input-run', (e) => window.__ran.push(e.detail.id)); });
  return { ctx, page };
}
const settings = async (page) => {
  if (!(await page.$('[data-app-settings][open]'))) await page.keyboard.press('Control+Comma');
  await page.waitForSelector('[data-app-settings][open]');
  if (!(await page.isVisible('[data-keys-save]'))) {   // the section of the Settings dialog that holds the styles
    await page.evaluate(() => document.querySelector('[data-input-settings]').closest('details')?.setAttribute('open', ''));
    if (!(await page.isVisible('[data-keys-save]'))) await page.click('[data-app-settings] :is([role="tab"], a, button):has-text("Menus, keys")');
  }
};
const closeAll = async (page) => { for (let i = 0; i < 4 && await page.$('dialog[open]'); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(150); } await page.evaluate(() => document.activeElement?.blur()); };
const saved = async (page, sel) => { const [d] = await Promise.all([page.waitForEvent('download'), page.click(sel)]); return fs.readFileSync(await d.path(), 'utf8'); };
const choose = async (page, sel, text) => {
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click(sel)]);
  await fc.setFiles({ name: 'keys.txt', mimeType: 'text/plain', buffer: Buffer.from(text) });
  await page.waitForSelector('[data-keys-ask][open]');
};
const summary = (page) => page.textContent('[data-keys-summary]');
const refused = (page) => page.$$eval('[data-keys-ask] [data-keys-refused] li', (l) => l.map((x) => x.textContent));
const keysOf = (page, id) => page.evaluate((i) => window.ccInput.keysOf(i), id);

/** The first two checks, the same in both apps. a = [command with a key, its key, the new one], b = a command with no key. */
async function basics(slug, page, a, b) {
  await settings(page);
  const text = await saved(page, '[data-keys-save]');
  const lines = text.trimEnd().split('\n');
  ok(lines[0].startsWith('# ') && lines[1].startsWith('# 20') && lines.slice(2).every((l) => / = /.test(l)), `${slug}: saved, two comment lines and ${lines.length - 2} keys`, lines.slice(0, 4).join(' | '));
  const names = lines.slice(2).map((l) => l.split(' = ')[1]).filter((n) => !/^[a-z]+\.[a-z0-9.-]+$/.test(n));   // a name two commands share is written as the id
  ok(JSON.stringify(names) === JSON.stringify([...names].sort((x, y) => x.localeCompare(y))), `${slug}: sorted by command name`);
  await choose(page, '[data-keys-read]', text);
  ok(await summary(page).then((s) => /^0 new, 0 replaces, \d+ same as now, 0 refused$/.test(s)) && !!(await page.$('[data-keys-nothing]')) && !(await page.$('[data-keys-go]')),
    `${slug}: reading the file just saved says nothing changes`, await summary(page));
  await page.click('[data-keys-cancel]');
  const at = lines.indexOf(`${a[1]} = ${a[0][1]}`);
  ok(at > 1, `${slug}: the file holds "${a[1]} = ${a[0][1]}"`);
  const edited = lines.slice();
  edited[at] = `${a[2]} = ${a[0][1]}`;
  edited.push(`${b[2]} = ${b[1]}`, 'Ctrl+Alt+Y = Frobnicate the model', `Ctrl+W = ${b[1]}`);
  const n = edited.length;
  await choose(page, '[data-keys-read]', edited.join('\n') + '\n');
  ok(/^1 new, 1 replaces, \d+ same as now, 2 refused$/.test(await summary(page)), `${slug}: 1 new, 1 replaces, 2 refused`, await summary(page));
  const r = await refused(page);
  ok(r.length === 2 && r[0].startsWith(`Line ${n - 1}: unknown command`) && r[1].startsWith(`Line ${n}: a key the browser`), `${slug}: refused lines ${n - 1} and ${n} with reasons`, JSON.stringify(r));
  await page.screenshot({ path: `tmp/shots/keylist/${slug}-ask.png` });
  await page.click('[data-keys-go]');
  ok(JSON.stringify(await keysOf(page, a[0][0])) === JSON.stringify([a[2]]) && JSON.stringify(await keysOf(page, b[0])) === JSON.stringify([b[2]]), `${slug}: after Read them both keys are in the style`,
    JSON.stringify([await keysOf(page, a[0][0]), await keysOf(page, b[0])]));
  await page.screenshot({ path: `tmp/shots/keylist/${slug}-read.png` });
  await closeAll(page);
  await page.evaluate(() => { window.__ran = []; });
  for (const k of [a[2], b[2]]) { await page.keyboard.press(k.replace('Ctrl', 'Control')); await page.waitForTimeout(500); await closeAll(page); }
  const ran = await page.evaluate(() => window.__ran);
  ok(ran.includes(a[0][0]) && ran.includes(b[0]), `${slug}: pressing ${a[2]} and ${b[2]} runs both commands`, JSON.stringify(ran));
  await settings(page);
  await page.click('[data-keys-undo]');
  ok(JSON.stringify(await keysOf(page, a[0][0])) === JSON.stringify([a[1]]) && !(await keysOf(page, b[0])).length && !(await page.$('[data-keys-undo]')), `${slug}: undo brings the old key ${a[1]} back`,
    JSON.stringify([await keysOf(page, a[0][0]), await keysOf(page, b[0])]));
  // the style file still exports and imports as before
  const json = await saved(page, '[data-input-settings] .cc-in-setbtns button:text-is("Export")');
  ok(JSON.parse(json).format === 'cadcraft-input' && await page.evaluate((t) => !!window.ccInput.importText(t), json), `${slug}: the style file exports and imports`);
  await closeAll(page);
}

let last = null;
const stopped = async (e) => { fail++; console.log('  FAIL ' + (e.stack || e.message)); await last?.screenshot({ path: 'tmp/shots/keylist/stopped-' + fail + '.png' }).catch(() => {}); };
try {
    const { ctx, page } = await open('cadcraft');
    last = page;
    console.log(await machine(page));
    await basics('cadcraft', page, [['file.open', 'Open'], 'Ctrl+O', 'Ctrl+Alt+O'], ['draw.line', 'Line', 'Ctrl+Alt+L']);
    await settings(page);
    await choose(page, '[data-keys-read]', 'F9 = ZOOM E\n');
    ok(!(await refused(page)).length, 'cadcraft: "F9 = ZOOM E" is accepted', JSON.stringify(await refused(page)));
    await page.click('[data-keys-go]');
    await closeAll(page);
    ok(await page.evaluate(() => window.ccInput.macros().get('F9')) === 'ZOOM E', 'cadcraft: F9 is a key that types ZOOM E');
    await page.evaluate(() => { window.__ran = []; });
    const before = await page.evaluate(() => (document.body.innerText.match(/Command: ZOOM/g) || []).length);
    await page.keyboard.press('F9');
    await page.waitForTimeout(700);
    ok(await page.evaluate(() => (document.body.innerText.match(/Command: ZOOM/g) || []).length) > before, 'cadcraft: pressing F9 types ZOOM at the command line');
    await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
    await page.fill('[data-cmd-input]', ''); await page.click('[data-cmd-input]'); await page.keyboard.type('SHORTCUTS'); await page.keyboard.press('Enter');
    await page.waitForSelector('.cc-keys [data-keys-save-list]', { timeout: 15000 });
    const listed = await page.$$eval('.cc-keys li', (l) => l.map((x) => x.textContent));
    ok(listed.some((l) => l.includes('F9') && l.includes('ZOOM E')), 'cadcraft: the Shortcuts window lists it', JSON.stringify(listed));
    const own = await saved(page, '.cc-keys [data-keys-save-list]');
    ok(own.split('\n').includes('F9 = ZOOM E') && own.trimEnd().split('\n').length === 3, 'cadcraft: Save list writes it, and only the keys that type a line', own);
    await choose(page, '.cc-keys [data-keys-read-list]', 'Ctrl+Alt+Z = ZOOM W\nCtrl+Alt+Z = ZOOM E\nCtrl+Alt+Q = nothing here\n');
    const r = await refused(page);
    ok(r.length === 2 && r[0].startsWith('Line 2: this key is already') && r[1].startsWith('Line 3: unknown command'), 'cadcraft: the same key twice is refused by line number', JSON.stringify(r));
    await page.screenshot({ path: 'tmp/shots/keylist/shortcuts-ask.png' });
    await page.click('[data-keys-go]');
    await page.waitForFunction(() => [...document.querySelectorAll('.cc-keys li')].some((l) => l.textContent.includes('ZOOM W')), null, { timeout: 5000 }).catch(() => {});
    ok((await page.$$eval('.cc-keys li', (l) => l.map((x) => x.textContent))).some((l) => l.includes('Ctrl+Alt+Z') && l.includes('ZOOM W')), 'cadcraft: Read list adds it to the window');
    await page.screenshot({ path: 'tmp/shots/keylist/shortcuts.png' });
    await closeAll(page);
    await ctx.close();
} catch (e) { await stopped(e); }
try {
    const { ctx, page } = await open('modelcraft');
    last = page;
    const pick = await page.evaluate(() => {
      const ci = window.ccInput, has = ci.commands.filter((c) => !c.fixed && !c.optional).map((c) => ({ id: c.id, name: ci.labelOf(c.id), keys: ci.keysOf(c.id), ok: !ci.why(c.id) }));
      const bare = (n) => n.replace(/\s*…$/, '').toLowerCase();
      for (const c of has) c.name = c.name.replace(/\s*…$/, '');
      const count = (n) => has.filter((c) => bare(c.name) === bare(n)).length;
      const good = has.filter((c) => c.ok && count(c.name) === 1);
      return { a: good.find((c) => c.keys.length === 1 && /^Ctrl\+[A-Z]$/.test(c.keys[0])), b: good.find((c) => !c.keys.length) };
    });
    ok(!!pick.a && !!pick.b, 'modelcraft: a command with a Ctrl key and one with none', JSON.stringify(pick));
    await basics('modelcraft', page, [[pick.a.id, pick.a.name], pick.a.keys[0], 'Ctrl+Alt+J'], [pick.b.id, pick.b.name, 'Ctrl+Alt+H']);
    await ctx.close();
} catch (e) { await stopped(e); }
for (const p of problems) { fail++; console.log('  FAIL ' + p); }
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
