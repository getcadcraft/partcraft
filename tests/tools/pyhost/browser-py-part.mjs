#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
/**
 * browser-py-part.mjs — PY.2: Python adds and edits features in the real PartCraft lab page: the five help examples through the Python panel, the bracket's
 * features by name in the history and one Undo for the whole run, and an assistant-style direct tool call that makes the same feature. One Chromium: run ONLY as
 *   flock /var/lock/cmp-browser.lock nice -n 10 node tools/pyhost/browser-py-part.mjs [--row examples,undo,direct]
 * Run as root (the test admin session of tools/cadcraft-test/admin.php). Results: docs/results/0.13/py-part.json.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const ONLY = flag('--row', '').split(',').filter(Boolean);
const SHOTS = flag('--shots', path.join(REPO, 'tmp/py-part/shots'));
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


const { helpFor, blocks } = await import('./make-help.mjs');
const examples = blocks(helpFor('partcraft')).filter((b) => /= cc\.part\s/.test(b));
const freshPart = async () => { await page.evaluate(() => { const w = window.partcraft; w.liveReplace(w.P.newPart('PyPart')); }); await page.evaluate(() => window.partcraft.built()); await wait(300); };
const state = () => page.evaluate(() => { const w = window.partcraft; return { names: w.part.features.map((f) => f.name), types: w.part.features.map((f) => f.type), vol: w.regen?.stats?.volume ?? 0, failing: [...(w.regen?.results || [])].filter(([, r]) => r.status === 'error').length, depth: w.shellKit ? null : null, undo: w.hist.undoStack.length, label: w.hist.undoStack.length ? w.hist.undoStack[w.hist.undoStack.length - 1].label : null }; });
const SECTIONS = {
  async examples() {
    await openApp('partcraft');
    ok(examples.length === 5, 'the PartCraft help has five feature examples', String(examples.length));
    const want = [
      (s, o) => ok(s.names.length === 4 && Math.abs(s.vol - 29059) < 0.01 * 29059 && /volume 23\d\d\d/.test(o), 'plate: four features, volume ' + Math.round(s.vol) + ' after plate_w 100', o.slice(-200)),
      (s, o) => ok(s.names.includes('Inside round') && s.names.includes('Both sides') && s.failing === 0 && s.vol > 28000 && s.vol < 29500, 'bracket: round and mirror built, volume ' + Math.round(s.vol), o.slice(-200)),
      (s, o) => ok(/8000(\.0)? to 12000(\.0)?/.test(o) && Math.abs(s.vol - 12000) < 1, 'parameter: 8000 to 12000', o.slice(-200)),
      (s, o) => ok(/with the hole 53\.\d g; without 62\.8 g/.test(o) && s.failing === 0, 'suppress: grams with and without the hole', o.slice(-200)),
      (s, o) => ok(/20 mm: 2000/.test(o) && /30 mm: 6750/.test(o) && /40 mm: 16000/.test(o), 'family: 2000, 6750 and 16000', o.slice(-200)),
    ];
    for (const [i, code] of examples.entries()) {
      await freshPart();
      const o = await runScript(code);
      ok(/Done in/.test(o) && !/Error on line|Traceback/.test(o), 'example ' + (i + 4) + ' runs in the Python panel', o.slice(-300));
      const s = await state();
      want[i](s, o);
      ok(s.label === 'Python script' && s.undo === 1, 'example ' + (i + 4) + ': the whole run is one undo step labelled "Python script"', JSON.stringify({ undo: s.undo, label: s.label }));
      await shot('example-' + (i + 4));
    }
  },
  async undo() {
    await openApp('partcraft');
    await freshPart();
    const o = await runScript(examples[1]);
    ok(/Done in/.test(o), 'the bracket example runs', o.slice(-200));
    const s = await state();
    ok(['Sketch1', 'Bracket', 'Inside round', 'Both sides'].every((n) => s.names.includes(n)), 'the history has the features by name', s.names.join(', '));
    const tree = await page.evaluate(() => document.body.innerText);
    ok(/Bracket/.test(tree) && /Inside round/.test(tree) && /Both sides/.test(tree), 'the history panel shows them');
    await shot('bracket-history');
    await page.click('[data-cmd="undo"]');
    await wait(800);
    const after = await state();
    ok(after.names.length === 0, 'one Undo removes the sketch, the extrude, the round and the mirror', after.names.join(', '));
  },
  async direct() {
    await openApp('partcraft');
    await freshPart();
    // the same feature through Python and through a direct tool call (what an assistant's tool call runs): same tool, same result
    await runScript('import cadcraft as cc\ns = cc.part.sketch("front")\ns.rect([0, 0], [40, 20])\nn = s.finish()["feature"]["name"]\ncc.part.add("extrude", sketch=n, depth=10)');
    const viaPy = await page.evaluate(() => JSON.stringify(window.partcraft.part.features.map((f) => ({ ...f, id: undefined }))));
    await freshPart();
    const r = await page.evaluate(async () => {
      const c = window.partcraft.control.person;
      await c.call('sketch_add', { plane: 'front', entities: [{ type: 'rect', corner: [0, 0], opposite: [40, 20] }] });
      await c.call('feature_add', { kind: 'extrude', inputs: { sketch: 'Sketch1', depth: 10 } });
      return JSON.stringify(window.partcraft.part.features.map((f) => ({ ...f, id: undefined })));
    });
    ok(r === viaPy, 'a direct tool call makes the same features as the Python run', r.slice(0, 120));
    const s = await state();
    ok(s.undo === 2 && /^Assistant: /.test(s.label || ''), 'the direct calls are two steps, labelled Assistant:', JSON.stringify({ undo: s.undo, label: s.label }));
    ok(Math.abs(s.vol - 8000) < 1e-3, 'the solid is 40 x 20 x 10', String(s.vol));
    // a refusal through the page: nothing changes
    const e = await page.evaluate(async () => { try { const r = await window.partcraft.control.person.call('feature_add', { kind: 'extrude', inputs: { sketch: 'Nope', depth: 3 } }); return r && r.isError ? (r.content || []).map((c) => c.text).join(' ') : 'no error: ' + JSON.stringify(r).slice(0, 100); } catch (x) { return x.message; } });
    ok(/no feature|There is no/i.test(e), 'a tool refusal reaches the caller in words', e);
    ok((await state()).undo === 2, 'and leaves the history as it was');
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
const out = path.join(REPO, 'docs/results/0.13/py-part.json');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify({ at: new Date().toISOString(), pass, fail, fails, rows: ONLY }, null, 2) + '\n');
process.exit(fail ? 1 : 0);
