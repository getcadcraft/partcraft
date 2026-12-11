#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-lua-console.mjs — MW.578: the Lua language of the scripting add-on in the real lab pages: the Language choice, the Tools list in Lua form, calls on the
 * app's own tools, one undo step per run, a tool's message with the script's line, pcall, Stop, the sandbox, .lua files, a saved toolbar button, Python unchanged. One Chromium: run ONLY as
 *   flock /var/lock/cmp-browser.lock nice -n 10 node tools/pyhost/browser-lua-console.mjs [--row bim,cad,part,others]
 * Run as root (the test admin session of tools/cadcraft-test/admin.php). Results: docs/results/0.13/py-console.json.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const ONLY = flag('--row', '').split(',').filter(Boolean);
const SHOTS = flag('--shots', path.join(REPO, 'tmp/lua-console/shots'));
fs.mkdirSync(SHOTS, { recursive: true });
const { chromium } = await import('playwright-core');
const cacheDir = path.join(process.env.HOME || '/root', '.cache/ms-playwright');
const build = fs.readdirSync(cacheDir).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => parseInt(b.split('-')[1]) - parseInt(a.split('-')[1]))[0];
const exe = ['chrome-linux64/chrome', 'chrome-linux/chrome'].map((s) => path.join(cacheDir, build, s)).find((p) => fs.existsSync(p));
const admin = JSON.parse(execFileSync('sudo', ['-u', 'www-data', 'php', path.join(REPO, 'tools/cadcraft-test/admin.php'), 'session'], { encoding: 'utf8' }));
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--host-resolver-rules=MAP getcadcraft.com 127.0.0.1'] });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, serviceWorkers: 'block', acceptDownloads: true });
await ctx.addCookies([{ name: admin.name, value: admin.value, domain: 'getcadcraft.com', path: '/', secure: true, httpOnly: true }]);
await ctx.addInitScript(() => { try { localStorage.setItem('cadcraft.tour', 'skipped'); localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-autofocus', 'off'); } catch { /* private window */ } });
const page = await ctx.newPage();
page.setDefaultTimeout(60000);
let problems = [];
page.on('console', (m) => { if (m.type() === 'error' && !/429|Too Many|Failed to load resource/.test(m.text())) problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
let pass = 0, fail = 0; const fails = [];
const ok = (c, m, extra = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; fails.push(m + (extra ? ' — ' + extra : '')); console.log('  FAIL ' + m + (extra ? ' — ' + extra : '')); } };
const wait = (ms) => page.waitForTimeout(ms);
const shot = (n) => page.screenshot({ path: path.join(SHOTS, n + '.png') }).catch(() => {});

/** Open the lab app with the Python add-on switched on. */
async function openApp(app, extraInit) {
  await page.addInitScript(([app]) => { try { localStorage.setItem('cc-addons:' + app, JSON.stringify({ on: { python: true } })); } catch { /* none */ } }, [app]);
  if (extraInit) await page.addInitScript(extraInit);
  await page.goto('https://getcadcraft.com/lab/' + app, { waitUntil: 'networkidle' });
  await page.waitForSelector('.pyp-ta', { state: 'attached', timeout: 60000 });
  await wait(500);
}
const setScript = (text) => page.evaluate((s) => { const ta = document.querySelector('.pyp-ta'); ta.value = s; ta.dispatchEvent(new Event('input')); }, text);
const consoleText = () => page.evaluate(() => document.querySelector('.pyp-con').textContent);
const press = async (label) => { await page.evaluate((l) => { [...document.querySelectorAll('.pyp-bar .pyp-b')].find((b) => b.textContent.trim() === l).click(); }, label); };
const waitIdle = async (ms = 120000) => { await page.waitForFunction(() => !document.querySelector('.pyp-stop') || document.querySelector('.pyp-stop').disabled, null, { timeout: ms }); await wait(150); };
const setLang = (l) => page.selectOption('.pyp-lang', l);
const runScript = async (text) => { await setScript(text); await page.evaluate(() => { document.querySelector('.pyp-con').textContent = ''; }); await press('Run'); await waitIdle(); return consoleText(); };

async function newBuilding(name = 'Py', n = 2, h = 3000) {
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', name);
  await page.fill('[data-new-levels]', String(n));
  await page.fill('[data-new-height]', h + ' mm');
  await page.click('[data-new-ok]');
  await page.waitForFunction((nm) => /New building/.test(document.querySelector('[data-status]')?.textContent || document.body.textContent), name);
  await page.waitForSelector('[data-plan-wrap]:not([hidden])');
  await wait(800);
}


const langNow = () => page.evaluate(() => document.querySelector('.pyp-lang').value);
const cleanConsole = () => page.evaluate(() => { document.querySelector('.pyp-con').textContent = ''; });

async function toolsAndExample(app) {
  // the Tools list shows Lua calls and a click inserts one; the Lua example of the app runs
  await press('Tools');
  await page.fill('.pyp-search', '_list');
  await wait(200);
  const code = await page.evaluate(() => (document.querySelector('.pyp-fn code') || {}).textContent || '');
  ok(/^cc\.[a-z_0-9]+$/.test(code), app + ': the Tools list shows a call in Lua form', code);
  await setScript('');
  await page.click('.pyp-fn');
  const ins = await page.evaluate(() => document.querySelector('.pyp-ta').value);
  ok(/^cc\.\w+(\(\)|\{ .* \})\n$/.test(ins) && !/import cadcraft/.test(ins), app + ': a click inserts a call in Lua form', JSON.stringify(ins));
  await press('Tools');
  await press('Examples');
  await page.evaluate(() => { const bs = [...document.querySelectorAll('.pyp-box .pyp-sc button')].filter((b) => b.textContent.trim() === 'Open'); bs[bs.length - 1].click(); });
  const ex = await page.evaluate(() => document.querySelector('.pyp-ta').value);
  ok(/^-- What this app offers/.test(ex), app + ': Examples opens the Lua example', ex.slice(0, 60));
  await cleanConsole(); await press('Run'); await waitIdle();
  const o = await consoleText();
  ok(/offers \d+ tools/.test(o) && /Done in/.test(o) && !/Error/.test(o), app + ': the Lua example runs', o.slice(-300));
}

const SECTIONS = {
  async bim() {
    await openApp('bimcraft');
    ok(!/Running/.test(await consoleText()), 'nothing ran on open');
    ok(await page.evaluate(() => !!document.querySelector('.pyp-lang')) && (await langNow()) === 'python', 'the panel shows Language, Python first');
    await setLang('lua');
    ok((await langNow()) === 'lua' && /Lua/.test(await page.evaluate(() => document.querySelector('.pyp-note').textContent)), 'Lua chosen; the note says what is Python only');
    await newBuilding('LuaBim', 2, 3000);
    await press('Tools'); await page.fill('.pyp-search', 'walls_add'); await wait(200);
    ok(await page.evaluate(() => [...document.querySelectorAll('.pyp-fn code')].some((c) => c.textContent === 'cc.walls_add')), 'the Tools list names cc.walls_add');
    await setScript(''); await page.click('.pyp-fn');
    const ins = await page.evaluate(() => document.querySelector('.pyp-ta').value);
    ok(/^cc\.walls_add\{ points = \{\} \}|^cc\.walls_add\{ .*points = .* \}\n/.test(ins), 'a click inserts cc.walls_add{ … }', JSON.stringify(ins));
    await press('Tools');
    // 2: four walls in a square, one undo step
    const hist = () => page.evaluate(() => window.bimcraftRes.api.ed().changes.map((c) => String(c.label || c.kind)));
    const h0 = (await hist()).length;
    const o = await runScript(`local sq = { {0,0}, {5000,0}, {5000,5000}, {0,5000} }
for i = 1, 4 do
  local a, b = sq[i], sq[i % 4 + 1]
  local r = cc.walls_add{ level = 'Level 1', points = { a, b } }
  print('wall ' .. i, #r.walls)
end`);
    ok(/wall 1\t1\nwall 2\t1\nwall 3\t1\nwall 4\t1\n/.test(o) && /Done in/.test(o), 'four walls placed, four lines in the console', o.slice(-300));
    const n = await page.evaluate(() => window.bimcraftPlan.state.data.walls.length);
    ok(n === 4, 'four walls are in the model', String(n));
    const h1 = await hist();
    ok(h1.length - h0 === 1, 'one run is one undo step (history grew by ' + (h1.length - h0) + ')');
    await page.click('[data-undo]'); await wait(600);
    ok((await page.evaluate(() => window.bimcraftPlan.state.data.walls.length)) === 0, 'one Undo removes all four walls');
    // 3: wrong argument, the schema message and the line; pcall goes on
    const e = await runScript(`print('start')\ncc.walls_add{ level = 'Level 1', pts = 1 }`);
    ok(/Invalid arguments/.test(e) && /Error on line 2/.test(e), 'a wrong argument gives the schema message with the line', e.slice(-250));
    const p = await runScript(`local ok, err = pcall(function() cc.walls_add{ level = 'Level 1', pts = 1 } end)\nprint(ok, err)\nprint('went on')`);
    ok(/^.*false\t.*Invalid arguments/m.test(p) && /went on/.test(p) && /Done in/.test(p), 'inside pcall the script goes on', p.slice(-250));
    // 4: Stop; the sandbox
    await setScript('while true do end\n'); await press('Run'); await wait(1500);
    const stopOn = await page.evaluate(() => !document.querySelector('.pyp-stop').disabled);
    const t0 = Date.now(); await press('Stop'); await waitIdle(10000);
    ok(stopOn && /Stopped/.test(await consoleText()) && Date.now() - t0 < 5000, 'Stop ends while true do end at once');
    const nx = await runScript(`print(1 + 1)`);
    ok(/\n2\n/.test(nx) && /Done in/.test(nx), 'the next Run works', nx.slice(-120));
    const io = await runScript(`io.open('x')`);
    ok(/io\.open is not available/.test(io), 'io.open is not available', io.slice(-150));
    const os = await runScript(`os.execute('x')`);
    ok(/os\.execute is not available/.test(os), 'os.execute is not available', os.slice(-150));
    // 5: save as .lua, reload, open: the choice switches by itself
    await setScript(`print('from a file')\n`);
    const [dl] = await Promise.all([page.waitForEvent('download'), press('Save as .lua')]);
    const saved = path.join(SHOTS, 'saved-script.lua');
    await dl.saveAs(saved);
    ok(dl.suggestedFilename() === 'script.lua', 'Save writes script.lua', dl.suggestedFilename());
    await openApp('bimcraft');
    await setLang('python');
    ok((await langNow()) === 'python', 'after reload, switched to Python');
    await page.setInputFiles('.pyp-bar input[type=file]', saved);
    await wait(400);
    ok((await langNow()) === 'lua' && /from a file/.test(await page.evaluate(() => document.querySelector('.pyp-ta').value)), 'opening a .lua file switches the choice to Lua');
    // a saved toolbar button runs it
    await setScript(`-- button: Lua hello\nprint('button ran')\n`);
    await press('Scripts');
    await page.evaluate(() => { [...document.querySelectorAll('.pyp-box .pyp-b')].find((b) => /^Save/.test(b.textContent.trim())).click(); });
    await page.waitForSelector('.pyf');
    await page.evaluate(() => { const c = document.querySelector('.pyf input[type=checkbox]'); if (c && !c.checked) c.click(); });
    await page.click('.pyf-go');
    await wait(500);
    const btn = await page.evaluate(() => [...document.querySelectorAll('button, [role=button]')].some((b) => /Lua hello/.test(b.getAttribute('title') || '') || b.textContent.trim() === 'Lua hello'));
    ok(btn, 'the script is a button in the toolbar');
    await cleanConsole();
    await page.evaluate(() => { const b = [...document.querySelectorAll('button, [role=button]')].find((x) => x.textContent.trim() === 'Lua hello' || (x.getAttribute('data-id') || '').includes('lua-hello') || (x.id || '').includes('lua-hello')); if (b) b.click(); });
    await wait(2500); await waitIdle();
    ok(/button ran/.test(await consoleText()), 'the toolbar button runs the Lua script', (await consoleText()).slice(-200));
    // 6: Python as before
    await setLang('python');
    ok(!/button ran/.test(await page.evaluate(() => document.querySelector('.pyp-ta').value)), 'Python keeps its own text');
    const py = await runScript("import cadcraft as cc\nprint('py', cc.app, len(cc.tools()) > 5)");
    ok(/py BimCraft True/i.test(py) && /Done in/.test(py), 'Python runs as before', py.slice(-200));
    await shot('lua-bim');
  },
  async cad() {
    await openApp('cadcraft');
    await setLang('lua');
    const n0 = await page.evaluate(() => window.cadcraft.doc.undoStack.length);
    const o = await runScript(`cc.command_run{ input = { 'LINE', '0,0', '100,0', '' } }
cc.command_run{ input = { 'LINE', '100,0', '100,100', '' } }
cc.command_run{ input = { 'LINE', '100,100', '0,100', '' } }
cc.command_run{ input = { 'CIRCLE', '50,50', '20' } }
local r = cc.objects_list()
print('objects:', r.total or r.count, #r.objects)`);
    ok(/objects:\s+4\s+4/.test(o), 'CadCraft: the script drew and read back four objects', o.slice(-300));
    const steps = await page.evaluate((n) => window.cadcraft.doc.undoStack.length - n, n0);
    ok(steps === 1, 'CadCraft: one run is one undo step (' + steps + ')');
    await page.evaluate(() => window.cadcraft.doc.undo());
    ok((await page.evaluate(() => window.cadcraft.doc.all().length)) === 0, 'CadCraft: one Undo removes all four');
    const e = await runScript(`print('a')\ncc.command_run{ input = 7 }`);
    ok(/Invalid arguments/.test(e) && /Error on line 2/.test(e), 'CadCraft: schema message with the line', e.slice(-200));
    await setScript('while true do end\n'); await press('Run'); await wait(1200); await press('Stop'); await waitIdle(10000);
    ok(/Stopped/.test(await consoleText()), 'CadCraft: Stop ends an endless loop');
    ok(/not available/.test(await runScript(`io.open('x')`)) && /not available/.test(await runScript(`os.execute('x')`)), 'CadCraft: io and os.execute are not available');
    await toolsAndExample('cadcraft');
  },
  async part() {
    await openApp('partcraft');
    await setLang('lua');
    const o = await runScript(`print(cc.app, #cc.tools() > 5)\nlocal ok, e = pcall(function() cc.nothing_here{} end)\nprint(ok)`);
    ok(/true\n/.test(o) && /false/.test(o) && /Done in/.test(o), 'PartCraft: the panel runs Lua over the app tools', o.slice(-250));
    const e = await runScript(`print('a')\ncc.command_run{ input = 7 }`);
    ok(/Error on line 2/.test(e), 'PartCraft: an error carries the script line', e.slice(-200));
    await setScript('while true do end\n'); await press('Run'); await wait(1200); await press('Stop'); await waitIdle(10000);
    ok(/Stopped/.test(await consoleText()), 'PartCraft: Stop ends an endless loop');
    ok(/not available/.test(await runScript(`io.open('x')`)), 'PartCraft: io is not available');
    await toolsAndExample('partcraft');
  },
  async others() {
    for (const app of ['modelcraft', 'markupcraft', 'takeoffcraft', 'detailcraft', 'civilcraft']) {
      problems = [];
      try { await openApp(app); await setLang('lua'); await toolsAndExample(app); } catch (e) { ok(false, app + ': ' + e.message.split('\n')[0]); }
      for (const p of problems) ok(false, app + ': no page errors', p);
    }
  },
};

const t00 = Date.now();
try {
  for (const [name, fn] of Object.entries(SECTIONS)) {
    if (ONLY.length && !ONLY.includes(name)) continue;
    console.log('\n== ' + name);
    problems = [];
    try { await fn(); } catch (e) { ok(false, 'the run stopped', e.message.split('\n')[0]); await shot(name + '-stopped'); }
    for (const p of problems) ok(false, 'no page errors', p);
  }
} finally { await browser.close(); }
console.log('\n' + pass + ' passed, ' + fail + ' failed (' + Math.round((Date.now() - t00) / 1000) + ' s).');
const out = path.join(REPO, 'docs/results/0.14/lua-console.json');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify({ at: new Date().toISOString(), pass, fail, fails, rows: ONLY }, null, 2) + '\n');
process.exit(fail ? 1 : 0);
