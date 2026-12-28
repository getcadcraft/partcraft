#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-program-run.mjs — MW.1686: program_run and part.expect in a real /lab/partcraft window (run as root on the lab server).
 *   node tools/partcraft-test/browser-program-run.mjs [--shots <dir>]
 * Studio stood in (tools/mcp/test/studio-stand-in.mjs), own test admin (tools/partcraft-test/admin.php up|down).
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { studioStandIn } = await import(pathToFileURL(path.join(REPO, 'tools/mcp/test/studio-stand-in.mjs')).href);
const BASE = 'https://getcadcraft.com';
const PART = process.argv.includes('--part=b') ? 'b' : 'a';   // two halves: the server is slow under load
const si = process.argv.indexOf('--shots');
const SHOTS = si >= 0 ? process.argv[si + 1] : null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, extra = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (extra !== '' ? ' — ' + JSON.stringify(extra).slice(0, 700) : '')); } };

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-prog-'));
const DEV = pathToFileURL(path.join(REPO, 'public_html/assets/apps/partcraft/dev/')).href;
const I = await import(DEV + 'i18n.js'); I.init({ strings: JSON.parse(fs.readFileSync(new URL('lang/en.json', DEV), 'utf8')) });
const A = await import(DEV + 'assembly.js');

const { chromium } = await import('playwright-core');
const cacheDir = path.join(process.env.HOME || '/root', '.cache/ms-playwright');
const build = fs.readdirSync(cacheDir).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => parseInt(b.split('-')[1]) - parseInt(a.split('-')[1]))[0];
const exe = ['chrome-linux64/chrome', 'chrome-linux/chrome'].map((s) => path.join(cacheDir, build, s)).find((p) => fs.existsSync(p));
const adminPhp = path.join(REPO, 'tools/partcraft-test/admin.php');
const admin = JSON.parse(execFileSync('sudo', ['-u', 'www-data', 'php', adminPhp, 'up'], { encoding: 'utf8' }));

const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--host-resolver-rules=MAP getcadcraft.com 127.0.0.1'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
const problems = [];
const page = await ctx.newPage();
page.setDefaultNavigationTimeout(120000); page.setDefaultTimeout(90000);
// /lab/host.json is asked for by the desktop stand-in and is not on the website
page.on('console', (m) => { if (m.type() === 'error' && !/status of 404/.test(m.text())) problems.push('console: ' + m.text()); });
page.on('response', (r) => { if (r.status() >= 400) if (!/\/lab\/host\.json/.test(r.url())) problems.push('http ' + r.status() + ' ' + r.url().replace(/\?.*/, '')); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const S = await studioStandIn(page, { app: 'partcraft', folder: TMP });
const sc = (r) => (r && r.structuredContent) || {};
const words = (r) => (r && r.content && r.content[0] && r.content[0].text) || '';
const shot = async (n) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, n + '.png') }); };
const pc = (f, a) => page.evaluate(f, a);
const feats = () => pc(() => window.partcraft.part.features.map((f) => f.type + ':' + f.name));
// the part's saved text, without what is kept beside the model (the assistant's list of its own steps, what was said)
const saved = () => pc(() => { const p = JSON.parse(window.partcraft.P.toJSON(window.partcraft.part)); delete p.assistSteps; delete p.talk; delete p.pointBlobs; return JSON.stringify(p); });
const whatDiffers = (a, b) => { const x = JSON.parse(a), y = JSON.parse(b); return [...new Set([...Object.keys(x), ...Object.keys(y)])].filter((k) => JSON.stringify(x[k]) !== JSON.stringify(y[k])).map((k) => [k, JSON.stringify(x[k])?.slice(0, 150), JSON.stringify(y[k])?.slice(0, 150)]); };

const PLATE = (range) => `const w = 80, d = 30, t = 6, count = 6;
const sk = part.sketch('top'); sk.rect(0, 0, w, d);
const plate = part.extrude(sk, t, { name: 'Plate' });
const pitch = (w - 12) / (count - 1);
const at: [number, number][] = [];
for (let i = 0; i < count; i++) at.push([6 + i * pitch, d / 2]);
part.hole({ on: plate, face: 'end', at, diameter: 5 });
part.expect.bodies(1);
part.expect.volume(${range});
print('pitch', pitch);
return { pitch };
`;

try {
  await page.goto(BASE + '/admin/login', { waitUntil: 'domcontentloaded' });
  await page.fill('input[name="email"]', admin.email);
  await page.fill('input[name="password"]', admin.password);
  await Promise.all([page.waitForNavigation(), page.click('form button[type="submit"]')]);
  await page.goto(BASE + '/lab/partcraft?space=paper', { waitUntil: 'domcontentloaded' });
  await pc(() => { try { localStorage.removeItem('cadcraft.assistants.partcraft'); } catch { /* fine */ } });
  await page.reload({ waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => !!window.partcraft, null, { timeout: 90000 });
  await pc(() => window.partcraft.ready);
  await page.click('[data-settings-open]');
  await page.waitForSelector('[data-app-settings][open]');
  const tab = await page.$('[data-app-settings] [role="tab"]');
  if (tab) await tab.click();
  const { showSetting } = await import(pathToFileURL(path.join(REPO, 'tools/shell-test/show-setting.mjs')).href);
  await showSetting(page, '[data-assist-on]');
  await page.click('[data-assist-on]');
  await page.click('[data-assist-group="edit"]');
  await page.keyboard.press('Escape');

  console.log('== 1: the tool is listed');
  const tools = (await S.rpc('tools/list', {})).result.tools;
  const t = tools.find((x) => x.name === 'program_run');
  ok(t && t.inputSchema.properties.source && t.inputSchema.properties.preview && t.inputSchema.properties.time_limit_s, 'program_run listed with source, preview, time_limit_s');
  await pc(() => window.partcraft.built());
  const n0 = (await feats()).length, d0 = await pc(() => window.partcraft.undoDepth), empty = await saved();

  if (PART === 'a') {
  console.log('== 2: the plate and six holes (first load of the type checker is slow)');
  let r = await S.call('program_run', { source: PLATE('13000, 14400') });
  let o = sc(r);
  ok(!r.isError && o.ok && !o.undone, 'ok', o.ok ? '' : words(r));
  ok(o.steps?.length === 4 && o.bodies?.length === 1 && o.bodies[0].closed && o.bodies[0].volume > 13000 && o.bodies[0].volume < 14400, '4 steps, one closed body ' + o.bodies?.[0]?.volume, o);
  ok(o.value?.pitch === 13.6 && o.printed?.[0] === 'pitch 13.6', 'printed and value', o);
  const f = await feats();
  ok(f.length === n0 + 4 && f.includes('extrude:Plate'), 'the history shows the steps: ' + f.join(', '));
  ok(await pc(() => window.partcraft.undoDepth) === d0 + 1 && await pc(() => window.partcraft.hist.undoStack.at(-1).label) === 'Assistant: program (4 steps)', 'one undo step named "Assistant: program (4 steps)"');
  await wait(600); await shot('program-1-built');
  await pc(() => document.activeElement?.blur());
  await page.keyboard.press('Control+z'); await pc(() => window.partcraft.built()); await wait(500);
  ok((await feats()).length === n0 && await saved() === empty, 'one Undo removes all of it', { n: (await feats()).length, n0, d: whatDiffers(empty, await saved()) });

  console.log('== 3: a check that cannot hold, a trial run, errors, the time limit');
  r = await S.call('program_run', { source: PLATE('1, 2') }); o = sc(r);
  const bad = o.checks?.find((c) => !c.ok);
  ok(o.ok === false && o.undone && bad?.check === 'volume' && bad.expected === 'between 1 and 2' && bad.found > 13000, 'volume check named with both numbers: ' + JSON.stringify(bad), o);
  await pc(() => window.partcraft.built());
  ok(await saved() === empty, 'the saved text is as before');
  const redo = await pc(() => window.partcraft.hist.redoStack.length);
  r = await S.call('program_run', { source: PLATE('13000, 14400'), preview: true }); o = sc(r);
  ok(o.ok && o.preview && o.undone && o.steps.length === 4 && o.bodies.length === 1, 'preview: the full report', o);
  await pc(() => window.partcraft.built());
  ok(await saved() === empty && await pc(() => window.partcraft.hist.redoStack.length) === redo && redo >= 1, 'preview keeps nothing and keeps Redo (' + redo + ')');
  r = await S.call('program_run', { source: "const a = 1;\nconst b = 2;\nconst x: number = 'one';\nconst d = 4;\nconst e = 5;\nconst f = 6;\npart.extrude(1, 2);\n" }); o = sc(r);
  ok(o.ok === false && o.errors.some((e) => e.line === 3) && o.errors.some((e) => e.line === 7), 'type errors on lines 3 and 7: ' + o.errors?.map((e) => e.line).join(','), o);
  const t0 = Date.now();
  r = await S.call('program_run', { source: "part.sketch('top').rect(0,0,5,5);\nlet i = 0;\nwhile (true) { i++; }\n", time_limit_s: 2 }); o = sc(r);
  ok(o.ok === false && o.timed_out && /time limit of 2 s/.test(o.errors[0].message), 'endless loop stopped at 2 s (' + ((Date.now() - t0) / 1000).toFixed(1) + ' s with the check)', o);
  ok(await saved() === empty, 'nothing kept');

  }
  if (PART === 'b') {
  let r, o;
  console.log('== 4: change an existing step');
  r = await S.call('program_run', { source: "part.params.add('w', 40);\nconst sk = part.sketch('top'); sk.rect(0, 0, 40, 20);\npart.extrude(sk, 5, { name: 'Block', equations: { depth: 'w / 8' } });\n" });
  ok(sc(r).ok, 'a block driven by w', sc(r));
  r = await S.call('program_run', { source: "part.param('w').set(80);\npart.expect.volume(7999, 8001);\n" }); o = sc(r);
  ok(o.ok && o.steps.some((x) => x.name === 'Block' && x.change === 'changed'), 'the parameter change lists Block as changed', o);
  const m = await S.call('mass_properties', {});
  ok(Math.abs(sc(m).volume - o.bodies[0].volume) < 1e-3, 'volume as mass_properties: ' + sc(m).volume);

  console.log('== 5: the Script workspace: the same checks in its console');
  await pc(() => window.partcraft.setWorkspace('script'));
  await page.waitForSelector('[data-cs-panel]', { timeout: 30000 });
  await page.selectOption('[data-cs-lang]', 'ts');
  await wait(3000);
  const TA = '[data-cs-panel] textarea, [data-cs-editor] textarea';
  const run = async (src) => {
    await page.fill(TA, src);
    const before = await pc(() => (document.querySelector('[data-cs-console]') || document.querySelector('[data-cs-panel]')).textContent.length);
    await page.locator(TA).first().press('F5');
    await page.waitForFunction((n) => /Check (passed|failed)/.test((document.querySelector('[data-cs-console]') || document.querySelector('[data-cs-panel]')).textContent.slice(n)), before, { timeout: 60000 }).catch(() => {});
    await wait(1500);
    return pc((n) => (document.querySelector('[data-cs-console]') || document.querySelector('[data-cs-panel]')).textContent.slice(n), before);
  };
  const s0 = await feats();
  let out = await run("part.hole({ on: part.step('Block'), face: 'end', at: [10, 10], diameter: 4 });\npart.expect.bodies(3);\n");
  ok(/Check failed: bodies/.test(out) && JSON.stringify(await feats()) === JSON.stringify(s0), 'a failed check is printed and adds nothing', out.slice(0, 400));
  out = await run("part.hole({ on: part.step('Block'), face: 'end', at: [10, 10], diameter: 4 });\npart.expect.bodies(1);\n");
  ok(/Check passed: bodies/.test(out) && (await feats()).length === s0.length + 2, 'a passing check is printed and the steps are added', out.slice(0, 400));
  await shot('program-2-script');
  await pc(() => window.partcraft.setWorkspace('design')); await wait(800);

  console.log('== 6: an assembly is refused in words');
  await pc((txt) => window.partcraft.openText(txt, 'a.partcraft-asm.json'), JSON.stringify(A.newAssembly('A1')));
  await page.waitForFunction(() => window.partcraft.mode === 'assembly', null, { timeout: 20000 }).catch(() => {});
  const mode = await pc(() => window.partcraft.mode);
  r = await S.call('program_run', { source: 'print(1)' });
  ok(mode === 'assembly' && r.isError && /assembly is open/i.test(words(r)), 'refused: ' + words(r), { mode });
  }
  ok(!problems.length, 'no console errors', problems.slice(0, 5));
} catch (e) {
  fail++; console.log('  FAIL ' + (e && e.stack || e)); await shot('error');
} finally {
  await browser.close();
  try { execFileSync('sudo', ['-u', 'www-data', 'php', adminPhp, 'down']); } catch { /* fine */ }
  fs.rmSync(TMP, { recursive: true, force: true });
}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
