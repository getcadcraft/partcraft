#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
/**
 * browser-py-console.mjs — PY.1: the Python add-on in the real lab pages (CadCraft, BimCraft, PartCraft): the panel, the cadcraft module on the
 * app's own tools, one undo step per run, Stop, an error with its line, nothing runs on open. One Chromium: run ONLY as
 *   flock /var/lock/cmp-browser.lock nice -n 10 node tools/pyhost/browser-py-console.mjs [--row cad,bim,part]
 * Run as root (the test admin session of tools/cadcraft-test/admin.php). Results: --out <file>, else docs/results/<release>/py-console.json where the release is $CC_RELEASE or the release target
 * (storage/release/target.json; it followed 0.13 by hand before: 0.13.9 re-run, 2026-12-10).
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const ONLY = flag('--row', '').split(',').filter(Boolean);
const SHOTS = flag('--shots', path.join(REPO, 'tmp/py-console/shots'));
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

const { helpFor, blocks } = await import('./make-help.mjs');
/** Run every code block of an app's help topic in the page: each must finish without an error. */
async function helpExamples(app) {
  const list = blocks(helpFor(app));
  ok(list.length === (app === 'partcraft' ? 8 : 3), app + ': the help topic has ' + (app === 'partcraft' ? 'eight' : 'three') + ' examples', String(list.length));   // PY.2: PartCraft's five feature examples follow the three
  for (const [i, code] of list.entries()) {
    const o = await runScript(code);
    ok(/Done in/.test(o) && !/Error on line|Traceback/.test(o), app + ': help example ' + (i + 1) + ' runs', o.slice(-300));
  }
}

const SECTIONS = {
  async help() {
    await openApp('cadcraft'); await helpExamples('cadcraft');
    await openApp('bimcraft'); await newBuilding('PyHelp', 2, 3000); await helpExamples('bimcraft');
    await openApp('partcraft'); await helpExamples('partcraft');
    await openApp('modelcraft'); await helpExamples('modelcraft');
  },
  async explore() {   // developer aid: --row explore --app bimcraft --script file.py
    await openApp(flag('--app', 'cadcraft'));
    if (flag('--app') === 'bimcraft') await newBuilding();
    console.log(await runScript(fs.readFileSync(flag('--script'), 'utf8')));
    console.log('problems:', problems.join(' / '));
  },
  async cad() {
    const t0 = Date.now();
    // nothing runs on open
    await openApp('cadcraft');
    await shot('cad-open');
    ok((await page.evaluate(() => window.cadcraft.doc.all().length)) === 0, 'nothing ran on open: the drawing is empty');
    ok(!(await consoleText()).includes('Running'), 'nothing ran on open: the console is empty');
    const n0 = await page.evaluate(() => window.cadcraft.doc.undoStack.length);
    const first = await runScript("import cadcraft as cc\nprint(cc.app)\nprint(len(cc.tools()) > 20)\nprint([t['function'] for t in cc.tools('edit')][:3])");
    ok(/Fetching the Python runtime|Python is ready/.test(first), 'the first run shows the runtime being fetched with its size', first.slice(0, 300));
    ok(/about 7 MB over the network/.test(first), "the size is shown", JSON.stringify(first.slice(0, 300)));
    ok(/True/.test(first) && /Done in/.test(first), 'cc.app and cc.tools() work', first.slice(0, 400));
    // draw through cc
    const script = [
      'import cadcraft as cc',
      'cc.command_run(input=["LINE", "0,0", "100,0", ""])',
      'cc.command_run(input=["LINE", "100,0", "100,100", ""])',
      'cc.command_run(input=["LINE", "100,100", "0,100", ""])',
      'cc.command_run(input=["CIRCLE", "50,50", "20"])',
      'r = cc.objects_list()',
      'print("objects:", r.get("total", r.get("count")), [o["type"] for o in r["objects"]])',
    ].join('\n');
    const o = await runScript(script);
    const ents = await page.evaluate(() => window.cadcraft.doc.all().map((e) => e.type));
    ok(ents.filter((x) => x === 'line').length === 3 && ents.filter((x) => x === 'circle').length === 1, 'three lines and a circle exist in the drawing', JSON.stringify(ents) + ' ' + o.slice(-300));
    ok(/objects: 4/.test(o), 'the script read them back through cc.objects_list', o.slice(-300));
    const steps = await page.evaluate((n) => window.cadcraft.doc.undoStack.length - n, n0);
    ok(steps === 1, 'one run is one undo step (stack grew by ' + steps + ')');
    await page.evaluate(() => window.cadcraft.doc.undo());
    ok((await page.evaluate(() => window.cadcraft.doc.all().length)) === 0, 'one Undo removes all four objects');
    // errors and Stop
    const e = await runScript("import cadcraft as cc\nx = 1\ny = 1 / 0\n");
    ok(/ZeroDivisionError/.test(e) && /line 3/.test(e), 'an error shows its line', e.slice(-200));
    const e2 = await runScript("import cadcraft as cc\ncc.command_run(input=7)\n");
    ok(/Invalid arguments/.test(e2) && /Error on line 2/.test(e2), 'a bad argument is refused with the schema message on its line', e2.slice(-250));
    await setScript('import cadcraft as cc\nn = 0\nwhile True:\n    n += 1\n    cc.objects_list()\n');
    await press('Run');
    await wait(1500);
    const stopEnabled = await page.evaluate(() => !document.querySelector('.pyp-stop').disabled);
    await press('Stop');
    await waitIdle(10000);
    ok(stopEnabled && /Stopped/.test(await consoleText()), 'Stop ends an endless loop', JSON.stringify({ stopEnabled, c: (await consoleText()).slice(-200) }));
    // run selection and keep text
    await setScript("print('a')\nprint('b')\nprint('c')\n");
    await page.evaluate(() => { const ta = document.querySelector('.pyp-ta'); ta.focus(); ta.setSelectionRange(ta.value.indexOf("print('b')"), ta.value.indexOf("print('c')")); });
    await page.evaluate(() => { document.querySelector('.pyp-con').textContent = ''; });
    await press('Run selection'); await waitIdle();
    const sel = await consoleText();
    ok(/\bb\b/.test(sel) && !/\ba\n/.test(sel.replace('Running script.py', '')) , 'Run selection runs only the selected lines', sel);
    // Tools list
    await press('Tools');
    await page.fill('.pyp-search', 'command_run');
    await wait(200);
    ok(await page.evaluate(() => [...document.querySelectorAll('.pyp-fn code')].some((c) => c.textContent === 'cc.command_run')), 'the Tools list finds a function');
    await setScript('');
    await page.click('.pyp-fn');
    ok(/import cadcraft as cc/.test(await page.evaluate(() => document.querySelector('.pyp-ta').value)) && /cc\.command_run\(input=/.test(await page.evaluate(() => document.querySelector('.pyp-ta').value)), 'clicking a function inserts a call');
    await shot('cad-panel');
    ok(true, 'CadCraft section took ' + Math.round((Date.now() - t0) / 1000) + ' s');
  },
  async bim() {
    await openApp('bimcraft');
    ok(!/Running/.test(await consoleText()), 'nothing ran on open');
    await newBuilding('PyBim', 2, 3000);
    const hist = () => page.evaluate(() => window.bimcraftRes.api.ed().changes.map((c) => String(c.label || c.kind)));
    const h0 = (await hist()).length;
    const o = await runScript([
      'import cadcraft as cc',
      'r = cc.walls_add(points=[[0,0],[6000,0],[6000,4000]], level="Level 1")',
      'w = cc.walls_list()["walls"]',
      'print("walls:", len(w), [x["length"] for x in w])',
      'print(cc.element_set(guid=w[0]["guid"], attribute="Name", value="Py wall"))',
      'print(cc.model_describe()["walls"]["count"])',
    ].join('\n'));
    ok(/walls: 2 \[6000, 4000\]/.test(o) && /Py wall/.test(o) && /\n2\n/.test(o), 'BimCraft: the script read the model and set one property', o.slice(-400));
    const h1 = await hist();
    ok(h1.length - h0 === 1, 'BimCraft: one run is one undo step (history grew by ' + (h1.length - h0) + ': ' + h1.slice(h0).join(' | ') + ')');
    const name = await page.evaluate(() => { const A = window.bimcraftRes.api, S = window.bimcraftPlan.state, ed = A.ed(); const w = S.data.walls[0]; const v = ed.api.GetLine(ed.mid, w.id, false).Name; return v && (v.value ?? v); });
    ok(String(name) === 'Py wall', 'BimCraft: the wall is named in the model', String(name));
    await page.click('[data-undo]'); await wait(600);
    ok((await page.evaluate(() => window.bimcraftPlan.state.data.walls.length)) === 0, 'BimCraft: one Undo removes both walls and the name');
    const red = await page.evaluate(() => { const ed = window.bimcraftRes.api.ed(); const r = ed.redo(); return { kind: r && r.kind, kids: r && r.children && r.children.length, n: ed.changes.length, undone: ed.undone.length }; });
    ok(red.kind === 'group' && red.kids === 2 && red.undone === 0, 'BimCraft: redo brings the whole run back as one step (the editor: ' + JSON.stringify(red) + ')');
    await page.evaluate(() => window.bimcraftRes.api.ed().undo());
    const e = await runScript('import cadcraft as cc\ncc.walls_add(points=[[0,0]], level="Level 1")');
    ok(/Invalid arguments/.test(e) && /line 2/.test(e), 'BimCraft: a bad argument is refused with its message and line', e.slice(-200));
    await shot('bim-panel');
  },
  async part() {
    await openApp('partcraft');
    ok(!/Running/.test(await consoleText()), 'nothing ran on open');
    const depth = () => page.evaluate(() => window.partcraft.undoDepth ? window.partcraft.undoDepth() : null);
    const o = await runScript([
      'import cadcraft as cc',
      'r = cc.design_make(generator="bracket", material="aluminium", force=50, force_unit="N", arm=100, length_unit="mm")',
      'p = cc.params_list()',
      'nums = p["numbers"]',
      'print("numbers:", len(nums))',
      'k = [n for n in nums if "depth" in n["key"].lower() or "depth" in str(n.get("label", "")).lower()][0]',
      'print("key:", k["key"], k["value"])',
      'v0 = cc.mass_properties()["volume"]',
      'cc.param_set(name=k["key"], value=k["value"] * 2)',
      'v1 = cc.mass_properties()["volume"]',
      'print("volume grew:", v1 > v0)',
    ].join('\n'));
    ok(/numbers: \d+/.test(o) && /volume grew: True/.test(o), 'PartCraft: the script read the parameters, changed one, and the volume followed', o.slice(-500));
    const feats = () => page.evaluate(() => window.partcraft.part.features.length);
    const before = await feats();
    ok(before >= 2, 'PartCraft: the generator built features (' + before + ')');
    // fresh part, a run of two edits, one Undo
    await page.evaluate(() => { const b = document.querySelector('[data-cmd="undo"]'); window.__undoBtn = !!b; });
    const clicks = [];
    for (let i = 0; i < 6; i++) { const dis = await page.evaluate(() => document.querySelector('[data-cmd="undo"]')?.disabled); if (dis !== false) break; await page.click('[data-cmd="undo"]'); await wait(500); clicks.push(await feats()); }
    ok(clicks.length >= 1 && clicks.length <= 3 && clicks[clicks.length - 1] === 0, 'PartCraft: the whole run (part, a parameter change) comes back in ' + clicks.length + ' Undo click(s) (features after each: ' + clicks.join(',') + ')');
    await shot('part-panel');
  },
  async others() {   // the other five apps: the panel mounts and the module lists the app's own tools; one read tool answers
    for (const app of ['modelcraft', 'markupcraft', 'takeoffcraft', 'detailcraft', 'civilcraft']) {
      problems = [];
      try {
        await openApp(app);
        const o = await runScript("import cadcraft as cc\nprint('APP', cc.app, len(cc.tools()), len(cc.tools('read')), len(cc.tools('edit')))\nimport inspect\nfor t in cc.tools('read'):\n    f = getattr(cc, t['function'])\n    if all(p.default is not inspect.Parameter.empty for p in inspect.signature(f).parameters.values()):\n        r = f()\n        print('READ', t['function'], type(r).__name__)\n        break");
        const m = o.match(/APP (\S+) (\d+) (\d+) (\d+)/);
        ok(!!m && +m[2] > 0 && /READ \S+ (dict|list)/.test(o) && /Done in/.test(o), app + ': the panel mounts, cc.tools() lists ' + (m ? m[2] + ' tools (' + m[3] + ' read, ' + m[4] + ' edit)' : '?') + ' and a read tool answers', o.slice(-300));
        await shot('other-' + app);
      } catch (e) { ok(false, app + ': ' + e.message.split('\n')[0]); }
      for (const p of problems) ok(false, app + ': no page errors', p);
    }
  },
};

const t00 = Date.now();
try {
  for (const [name, fn] of Object.entries(SECTIONS)) {
    if (ONLY.length && !ONLY.includes(name)) continue;
    if (name === 'explore' && !ONLY.includes('explore')) continue;   // a developer aid that needs --script <file>: run bare it always 'stopped' (the 1 failure of 0.13 and 0.13.9)
    console.log('\n== ' + name);
    problems = [];
    try { await fn(); } catch (e) { ok(false, 'the run stopped', e.message.split('\n')[0]); await shot(name + '-stopped'); }
    for (const p of problems) ok(false, 'no page errors', p);
  }
} finally { await browser.close(); }
console.log('\n' + pass + ' passed, ' + fail + ' failed (' + Math.round((Date.now() - t00) / 1000) + ' s).');
const target = () => { try { return JSON.parse(fs.readFileSync(path.join(REPO, 'storage/release/target.json'), 'utf8')).version; } catch { return null; } };   // the release being closed (bin/release-target.php), as ReleaseTarget reads it
const out = path.resolve(flag('--out', '') || path.join(REPO, 'docs/results', process.env.CC_RELEASE || target() || 'unreleased', 'py-console.json'));
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify({ at: new Date().toISOString(), pass, fail, fails, rows: ONLY }, null, 2) + '\n');
process.exit(fail ? 1 : 0);
