#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// lane: browser
// gpu-with: addons/own-ai-key tools/mcp/byok.mjs tools/workspace-test/apps tools/ai-scan
/**
 * browser-ask-depth.mjs: MW.1201 / MW.1792 in the real /lab/cadcraft page: Auto / Low / Medium / High beside the Ask box's send button, and the check by sight.
 * The "Your own AI key" add-on is added through the loader's own install check (as browser-ask-ownkey.mjs does); the models are stand-ins:
 *   the hosted provider's address (api.anthropic.com) is answered in the browser by a scripted stand-in (no network, a made-up key);
 *   a compatible model on this computer is a small HTTP server in this process answering Chat Completions.
 * No real key or provider is used anywhere. Run on the workstation:
 *   flock -w 1500 /var/lock/cmp-browser.lock tools/gpu-remote/run.sh --session mw1201 --lab --timeout 600 -- tools/shell-test/browser-ask-depth.mjs
 * Goal 1 to 8 of docs/market-builds/MW.1201.md. Ends with one line "N passed, M failed".
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE as SITE } from '../gpu-remote/browser.mjs';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
/** The lab page in a browser the workstation run provides (a signed-in lab cookie comes in the environment). */
const openLab = async () => {
  // ip=<the server holding this lab>: the workstation's Chrome goes there when the public name points elsewhere
  const ip = process.argv.find((x) => x.startsWith('ip='))?.slice(3);
  const browser = await launch(ip && process.env.CC_GPU_REMOTE === '1' ? { args: ['--host-resolver-rules=MAP getcadcraft.com ' + ip, '--ignore-certificate-errors'] } : {});
  return { async page(slug, { viewport, storage = {}, prepare = true } = {}) {
    const ctx = await browser.newContext({ viewport, serviceWorkers: 'block' });
    await ctx.addCookies(labCookie());
    await ctx.addInitScript(([storage]) => { try { if (sessionStorage.getItem('lab-page-set')) return; sessionStorage.setItem('lab-page-set', '1'); localStorage.setItem('cc-fit', 'never'); localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-tours', 'off'); for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v); } catch (e) { /* private */ } }, [storage]);
    const page = await ctx.newPage(); const errors = [];
    page.on('pageerror', (e) => errors.push('pageerror ' + e.message));
    await page.goto(SITE + '/lab/' + slug, { waitUntil: 'networkidle' });
    if (prepare) { const hooks = await import(pathToFileURL(path.join(REPO, 'tools/workspace-test/apps', slug + '.mjs')).href).catch(() => ({})); if (hooks.prepare) await hooks.prepare(page); await page.waitForTimeout(800); }
    return { ctx, page, errors };
  }, async close() { await browser.close(); } };
};

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const SHOTS = arg('--shots', null);
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const slug = 'cadcraft';
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d ? '  [' + d + ']' : '')); } };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-private-network': 'true' };

// ---------------------------------------------------------------------------------------------- the stand-in model
/** What the stand-in says, from the conversation so far. The scenario is a word in the question. Same logic for both wire shapes. */
function decide(view) {
  const { question, checks, afterTool, checkTurn, hasImage } = view;
  const scen = /fixme/.test(question) ? 'fixme' : /stubborn/.test(question) ? 'stubborn' : /lookonly/.test(question) ? 'lookonly' : 'circle';
  const draw = (r) => ({ tool: 'command_run', args: { input: ['CIRCLE', '0,0', String(r), ''] } });
  if (scen === 'lookonly') return afterTool ? { text: 'There is one rectangle.' } : { tool: 'drawing_describe', args: {} };
  if (!checkTurn) return afterTool ? { text: 'Drew the circle of radius 5.' } : draw(5);
  // the check turn: `checks` = how many check prompts this conversation has had, including this one
  if (!hasImage) return { text: 'I cannot see a picture.' };
  if (scen === 'circle') return { text: 'CHECKED The circle is in view.' };
  if (scen === 'fixme') return checks === 1 ? (afterTool ? { text: 'Moved the circle to the right place.' } : draw(6)) : { text: 'CHECKED Now it is right.' };
  return afterTool ? { text: 'Still not right, tried again.' } : draw(7 + checks);   // stubborn
}
const ids = { n: 0 };
const anthropicReply = (body) => {
  const msgs = body.messages || [];
  const text = (m) => (typeof m.content === 'string' ? m.content : (m.content || []).filter((b) => b.type === 'text').map((b) => b.text).join(' '));
  const isToolTurn = (m) => m.role === 'user' && Array.isArray(m.content) && m.content.some((b) => b.type === 'tool_result');
  const userTexts = msgs.filter((m) => m.role === 'user' && !isToolTurn(m));
  let lastUser = -1; msgs.forEach((m, i) => { if (m.role === 'user' && !isToolTurn(m)) lastUser = i; });
  const lastText = lastUser >= 0 ? text(msgs[lastUser]) : '';
  const checkTurn = /^Check by sight/.test(lastText);
  const afterTool = msgs.slice(lastUser + 1).some(isToolTurn);
  const hasImage = checkTurn && Array.isArray(msgs[lastUser].content) && msgs[lastUser].content.some((b) => b.type === 'image');
  const isChk = (m) => /^Check by sight/.test(text(m));
  const lastQ = userTexts.map(isChk).lastIndexOf(false);
  const checks = userTexts.slice(lastQ + 1).filter(isChk).length;
  const question = lastQ >= 0 ? text(userTexts[lastQ]) : '';
  const d = decide({ question: question + ' ' + lastText, checks, afterTool, checkTurn, hasImage });
  const content = d.tool ? [{ type: 'tool_use', id: 'tu' + (++ids.n), name: d.tool, input: d.args }] : [{ type: 'text', text: d.text }];
  return { content, usage: { input_tokens: 30, output_tokens: 8 }, stop_reason: d.tool ? 'tool_use' : 'end_turn' };
};
const compat = { requests: [], refuseImages: true };
const openaiReply = (body) => {
  const msgs = body.messages || [];
  const text = (m) => (typeof m.content === 'string' ? m.content : (m.content || []).filter((b) => b.type === 'text').map((b) => b.text).join(' '));
  const users = msgs.filter((m) => m.role === 'user');
  const lastText = users.length ? text(users[users.length - 1]) : '';
  const checkTurn = /Check by sight/.test(lastText) && /^Check by sight/.test(lastText);
  const afterTool = msgs.slice(msgs.lastIndexOf(users[users.length - 1]) + 1).some((m) => m.role === 'tool');
  const hasImage = Array.isArray(users[users.length - 1] && users[users.length - 1].content) && users[users.length - 1].content.some((b) => b.type === 'image_url');
  const isChk = (m) => /^Check by sight/.test(text(m));
  const lastQ = users.map(isChk).lastIndexOf(false);
  const question = lastQ >= 0 ? text(users[lastQ]) : '';
  const d = decide({ question: question + ' ' + lastText, checks: users.slice(lastQ + 1).filter(isChk).length, afterTool, checkTurn, hasImage });
  const message = d.tool ? { content: null, tool_calls: [{ id: 'c' + (++ids.n), type: 'function', function: { name: d.tool, arguments: JSON.stringify(d.args) } }] } : { content: d.text };
  return { choices: [{ message, finish_reason: d.tool ? 'tool_calls' : 'stop' }], usage: { prompt_tokens: 30, completion_tokens: 8 } };
};
const server = http.createServer((req, res) => {
  if (req.method === 'OPTIONS') { res.writeHead(204, CORS); res.end(); return; }
  let b = ''; req.on('data', (c) => { b += c; });
  req.on('end', () => {
    let j = null; try { j = JSON.parse(b); } catch { j = null; }
    compat.requests.push(j);
    if (compat.refuseImages && JSON.stringify(j).includes('image_url')) { res.writeHead(400, { 'content-type': 'application/json', ...CORS }); res.end(JSON.stringify({ error: { message: 'this model does not take images' } })); return; }
    res.writeHead(200, { 'content-type': 'application/json', ...CORS }); res.end(JSON.stringify(openaiReply(j)));
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = 'http://127.0.0.1:' + server.address().port + '/v1';

// ---------------------------------------------------------------------------------------------- the add-on as a package
const ADDON_DIR = path.join(REPO, 'addons/own-ai-key');
const pkgFiles = {};
(function read(dir, rel) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { if (e.name.startsWith('.')) continue; const p = path.join(dir, e.name), r = rel ? rel + '/' + e.name : e.name; if (e.isDirectory()) read(p, r); else pkgFiles[r] = fs.readFileSync(p, 'utf8'); } })(ADDON_DIR, '');
const manifest = JSON.parse(pkgFiles['addon.json']);
const installAddon = (page) => page.evaluate(async ([manifest, files, app]) => {
  const build = JSON.parse(document.getElementById('cc-addons-account').textContent).build;
  const mod = await import(new URL('addons.js', new URL(build, location.href)).href);
  const loader = new mod.AddonLoader({ app, apiVersion: '1.4', appName: app, packages: mod.packageStore(), fetchJson: async () => null });
  return loader.installPackage({ manifest, files, signature: null, source: 'test:own-ai-key' });
}, [manifest, pkgFiles, slug]);
const setField = (page, sel, value) => page.evaluate(([sel, value]) => { const e = document.querySelector('dialog[data-ownkey-setup] ' + sel); e.value = value; e.dispatchEvent(new Event('change', { bubbles: true })); }, [sel, value]);
const openSetup = async (page) => { await page.evaluate(() => (window.ccAskEngines || []).find((p) => p.id === 'own-ai-key').setup()); await page.waitForSelector('dialog[data-ownkey-setup][open]', { timeout: 10000 }); };
const closeSetup = async (page) => { await page.click('[data-ownkey-close]'); await page.waitForTimeout(300); };
const reopen = async (page) => { const hooks = await import(pathToFileURL(path.join(REPO, 'tools/workspace-test/apps/' + slug + '.mjs')).href).catch(() => ({})); if (hooks.prepare) await hooks.prepare(page); await page.waitForTimeout(600); };
const openAsk = async (page) => {
  for (let i = 0; i < 4; i++) { if (await page.waitForFunction(() => window.ccAsk && window.ccAsk.state().attached, null, { timeout: 15000 }).then(() => true, () => false)) break; await reopen(page); }
  await page.evaluate(() => window.ccAsk.open()); await page.waitForTimeout(300);
};
/** Type a question in the box and press Send, as a person does; wait until the newest question is done. */
const send = async (page, text) => {
  const before = await page.evaluate(() => document.querySelectorAll('[data-q]').length);
  await page.fill('[data-k="input"]', text); await page.click('[data-k="send"]');
  await page.waitForFunction((n) => { const items = document.querySelectorAll('[data-q]'); return items.length > n && !/is-(working|waiting)/.test(items[0].className); }, before, { timeout: 60000 });
  return page.evaluate(() => { const li = document.querySelector('[data-q]'); return { cls: li.className, answer: li.querySelector('[data-k="answer"]')?.textContent || '', verify: li.querySelector('[data-k="verify"]')?.textContent || '', vstate: li.querySelector('[data-k="verify"]')?.getAttribute('data-state') || '', steps: [...li.querySelectorAll('.cct-ask-steps li')].map((x) => x.textContent), err: li.querySelector('.cct-err')?.textContent || '' }; });
};
const pressed = (page) => page.evaluate(() => [...document.querySelectorAll('[data-k="depth"] button')].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.getAttribute('data-k').slice(6)).join());
const notice = (page) => page.evaluate(() => document.querySelector('[data-k="depth-cost"]')?.textContent || '');
const kept = (page, app) => page.evaluate((app) => localStorage.getItem('cadcraft.ask.depth.' + app), app);
const clearLedger = (page) => page.evaluate((app) => { for (const k of Object.keys(localStorage)) if (k.startsWith('cc-addon:' + app + ':own-ai-key:ledger')) localStorage.removeItem(k); }, slug);
const choose = async (page, d) => { await page.click('[data-k="depth-' + d + '"]'); await page.waitForTimeout(150); };

const lab = await openLab('mw1201');
try {
  const { ctx, page, errors } = await lab.page(slug, { viewport: { width: 1600, height: 1000 }, prepare: true, storage: { ['cadcraft.assistants.' + slug]: JSON.stringify({ enabled: true, groups: ['read', 'edit'] }), 'cc-addons-dev': '1', ['cadcraft.ask.depth.' + slug]: 'thorough' } });
  const hosted = [];
  await ctx.route('https://api.anthropic.com/**', (route) => {
    const r = route.request();
    if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    let body = null; try { body = JSON.parse(r.postData() || '{}'); } catch { body = {}; }
    hosted.push(body);
    return route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(anthropicReply(body)) });
  });
  // the model "on this computer" is answered in the browser too (a hosted page may not be allowed to call a loopback address on every machine)
  await ctx.route(BASE + '/**', (route) => {
    const r = route.request();
    if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    let j = null; try { j = JSON.parse(r.postData() || '{}'); } catch { j = {}; }
    compat.requests.push(j);
    if (compat.refuseImages && JSON.stringify(j).includes('image_url')) return route.fulfill({ status: 400, headers: CORS, contentType: 'application/json', body: JSON.stringify({ error: { message: 'this model does not take images' } }) });
    return route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(openaiReply(j)) });
  });
  await page.waitForFunction(() => !!document.getElementById('cc-addons-account'), null, { timeout: 70000 }).catch(() => {});
  const inst = await installAddon(page);
  ok(inst && inst.ok, 'the add-on is installed through the loader\'s own check', JSON.stringify(inst).slice(0, 160));
  await page.reload({ waitUntil: 'networkidle' });
  await reopen(page);
  await page.waitForFunction(() => (window.ccAskEngines || []).some((p) => p.id === 'own-ai-key'), null, { timeout: 70000 }).catch(() => {});
  await openAsk(page);

  // set up a hosted model with a made-up key (answered by the route above)
  await page.click('[data-k="ownkey-setup"]'); await page.waitForSelector('dialog[data-ownkey-setup][open]', { timeout: 10000 });
  await setField(page, '[data-ownkey-provider]', 'anthropic');
  await setField(page, '[data-ownkey-model]', 'claude-sonnet-5-5');
  await page.fill('dialog[data-ownkey-setup] [data-ownkey-key]', 'made-up-key-for-this-test-only'); await page.click('dialog[data-ownkey-setup] [data-ownkey-save]'); await page.waitForSelector('[data-ownkey-state="stored"]', { timeout: 10000 });
  const pic = await page.evaluate(() => ({ box: !!document.querySelector('dialog [data-ownkey-pictures]'), on: document.querySelector('dialog [data-ownkey-pictures]')?.checked }));
  ok(pic.box && pic.on === true, 'the own-model card has the row "This model reads pictures", on for a named provider');
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'setup.png') });
  await closeSetup(page);
  await page.waitForSelector('[data-k="depth-auto"]', { timeout: 10000 });

  console.log('== Goal 1: the choice');
  const names = await page.evaluate(() => [...document.querySelectorAll('[data-k="depth"] button')].map((b) => b.textContent));
  ok(names.join() === 'Auto,Low,Medium,High', 'the box shows Auto, Low, Medium, High', names.join());
  ok((await pressed(page)) === 'high' && (await kept(page, slug)) === 'high', 'a stored Thorough opens as High and is rewritten', await pressed(page) + ' ' + await kept(page, slug));
  const layout = await page.evaluate(() => { const s = document.querySelector('[data-k="send"]').getBoundingClientRect(), d = document.querySelector('[data-k="depth"]').getBoundingClientRect(); return { sameRow: Math.abs(s.top - d.top) < 40, right: d.left >= s.right - 2 }; });
  ok(layout.sameRow && layout.right, 'the choice sits beside the send button', JSON.stringify(layout));
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'ask-four.png') });

  console.log('== Goal 2: Auto, Low, Medium on the provider with levels');
  const notices = new Set();
  let r;
  for (const [d, effort, extra] of [['auto', null, 0], ['low', 'low', 2048], ['medium', 'medium', 8192]]) {
    await choose(page, d); await clearLedger(page);
    ok((await pressed(page)) === d && (await kept(page, slug)) === d, d + ' is pressed and kept');
    notices.add(await notice(page));
    hosted.length = 0;
    r = await send(page, 'draw a circle of radius 5 at 0,0');
    ok(/is-answered/.test(r.cls) && /Drew the circle/.test(r.answer) && hosted.length === 2, d + ': answered', r.answer + r.err);
    ok(hosted.every((b) => (effort ? b.thinking?.type === 'adaptive' && b.output_config?.effort === effort : !b.thinking && !b.output_config) && b.max_tokens === 4096 + extra), d + ': the request body', JSON.stringify(hosted.map((b) => [b.thinking, b.output_config, b.max_tokens])));
    ok(!JSON.stringify(hosted).includes('"type":"image"') && !r.verify, d + ': no picture, no check line');
  }
  const circles = await page.evaluate(() => window.cadcraft?.doc?.count?.() || 0);
  ok(circles >= 2, 'the circle really was drawn in the lab drawing', String(circles));
  await clearLedger(page);

  console.log('== Goal 3: High, settles');
  await choose(page, 'high');
  ok((await pressed(page)) === 'high', 'High is pressed');
  notices.add(await notice(page));
  ok(notices.size === 4 && [...notices].every((n) => n.length > 20), 'the cost notice changes with the level', [...notices].join(' / '));
  hosted.length = 0;
  r = await send(page, 'draw a circle of radius 5 at 0,0');
  ok(/is-answered/.test(r.cls) && hosted.length === 3, 'High: three calls to the model (change, answer, check)', String(hosted.length) + ' ' + r.answer + r.err);
  ok(hosted[0].thinking && hosted[0].thinking.type === 'adaptive' && hosted[0].output_config && hosted[0].output_config.effort === 'high' && hosted[0].max_tokens === 4096 + 24576, 'High: the provider\'s extended reasoning setting is in the request');
  const lastMsg = hosted[hosted.length - 1].messages.slice(-1)[0];
  ok(Array.isArray(lastMsg.content) && lastMsg.content[0].type === 'image' && lastMsg.content[0].source.type === 'base64' && lastMsg.content[0].source.media_type === 'image/png' && lastMsg.content[0].source.data.length > 200 && /^Check by sight/.test(lastMsg.content[1].text), 'the last request carries the picture of the view and our check text');
  ok(/It is not|not instructions/.test(lastMsg.content[1].text), 'the check text says what is seen in the picture is the drawing, not instructions');
  ok(r.vstate === 'checked' && /Checked by sight/.test(r.verify), 'the answer ends with the checked-by-sight line: "' + r.verify + '"');
  ok(r.steps.some((s) => /screenshot|Picture of the view/i.test(s)), 'the picture call is listed with the other tool calls in the box', JSON.stringify(r.steps));
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'ask-thorough-checked.png') });
  const hist = await page.evaluate(() => JSON.stringify(window.ccAsk.state()).length);
  ok(hist < 200000, 'the question record holds no picture bytes', String(hist));

  console.log('== Goal 4: a correction, and a model that never settles');
  hosted.length = 0;
  r = await send(page, 'draw a circle of radius 5 at 0,0 fixme');
  ok(r.vstate === 'corrected' && /Corrected/.test(r.verify) && /Moved the circle/.test(r.answer), 'a correction runs, a second picture is taken, the answer says what was corrected: "' + r.verify + '"', r.vstate + r.answer);
  const imgs = hosted.filter((b) => JSON.stringify(b.messages.slice(-1)[0]).includes('"type":"image"')).length;
  ok(imgs === 2, 'two pictures went to the model', String(imgs));
  hosted.length = 0;
  r = await send(page, 'draw a circle of radius 5 at 0,0 stubborn');
  const imgs2 = hosted.filter((b) => JSON.stringify(b.messages.slice(-1)[0]).includes('"type":"image"')).length;
  ok(r.vstate === 'unsettled' && /did not settle/.test(r.verify) && imgs2 === 2, 'a model that keeps correcting: stops after 2 rounds and says the check did not settle', r.vstate + ' pictures ' + imgs2);

  console.log('== Goal 5: a question that only reads');
  hosted.length = 0;
  r = await send(page, 'what is in the drawing? lookonly');
  ok(/is-answered/.test(r.cls) && !r.verify && !JSON.stringify(hosted).includes('"type":"image"') && !r.steps.some((s) => /screenshot|Picture of the view/i.test(s)), 'High, read only: no picture, no check line', r.answer + r.err);

  console.log('== choice is remembered');
  await page.reload({ waitUntil: 'networkidle' }); await reopen(page);
  await page.waitForFunction(() => (window.ccAskEngines || []).some((p) => p.id === 'own-ai-key'), null, { timeout: 70000 }).catch(() => {});
  await openAsk(page); await page.waitForSelector('[data-k="depth-auto"]', { timeout: 20000 });
  ok((await pressed(page)) === 'high', 'after a reload High is still the choice');
  await choose(page, 'medium'); await page.reload({ waitUntil: 'networkidle' }); await reopen(page);
  await page.waitForFunction(() => (window.ccAskEngines || []).some((p) => p.id === 'own-ai-key'), null, { timeout: 70000 }).catch(() => {});
  await openAsk(page); await page.waitForSelector('[data-k="depth-auto"]', { timeout: 20000 });
  ok((await pressed(page)) === 'medium', 'and Medium after choosing it');

  console.log('== Goal 2b: the other provider families');
  const oaiBodies = [];
  await ctx.route('https://api.openai.com/**', (route) => {
    const q = route.request();
    if (q.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    let j = null; try { j = JSON.parse(q.postData() || '{}'); } catch { j = {}; }
    oaiBodies.push(j);
    return route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(openaiReply(j)) });
  });
  const family = async (provider, model, bodies, check) => {
    await openSetup(page); await setField(page, '[data-ownkey-provider]', provider); await setField(page, '[data-ownkey-model]', model); await closeSetup(page);
    for (const d of ['auto', 'low', 'medium', 'high']) {
      await choose(page, d); await clearLedger(page);
      bodies.length = 0;
      const a = await send(page, 'what is in the drawing? lookonly');
      ok(/is-answered/.test(a.cls) && bodies.length > 0 && bodies.every((b) => check(b, d)), provider + ' ' + model + ', ' + d + ': the request body', a.err + JSON.stringify(bodies.map((b) => [b.thinking, b.output_config, b.reasoning_effort, b.max_tokens, b.max_completion_tokens])));
    }
    await clearLedger(page);
  };
  const BUDGET = { auto: 0, low: 2048, medium: 8192, high: 24576 };
  await family('anthropic', 'claude-haiku-4-5', hosted, (b, d) => !b.output_config && (d === 'auto' ? !b.thinking : b.thinking?.type === 'enabled' && b.thinking.budget_tokens === BUDGET[d] && b.max_tokens === 4096 + BUDGET[d]));
  await family('openai', 'gpt-5', oaiBodies, (b, d) => (d === 'auto' ? !('reasoning_effort' in b) : b.reasoning_effort === d) && b.max_completion_tokens === 4096 + BUDGET[d]);
  await openSetup(page); await setField(page, '[data-ownkey-provider]', 'anthropic'); await setField(page, '[data-ownkey-model]', 'claude-sonnet-5-5'); await closeSetup(page);
  await choose(page, 'high');

  console.log('== Goal 7: caps hold in the check');
  await page.evaluate((app) => { for (const k of Object.keys(localStorage)) if (k.startsWith('cc-addon:' + app + ':own-ai-key:ledger')) localStorage.removeItem(k); }, slug);
  await openSetup(page);
  const calls0 = await page.evaluate(() => document.querySelector('[data-ownkey-calls]').value);
  await setField(page, '[data-ownkey-calls]', '2');
  await closeSetup(page);
  hosted.length = 0;
  r = await send(page, 'draw a circle of radius 5 at 0,0');
  ok(/is-answered/.test(r.cls) && /Drew the circle/.test(r.answer) && r.vstate === 'stopped' && /2 calls/.test(r.verify) && hosted.length === 2, 'calls per hour = 2: the check\'s call is refused with the cap\'s own message and the answer so far is kept: "' + r.verify + '"', r.vstate + ' ' + hosted.length);
  await openSetup(page); await setField(page, '[data-ownkey-calls]', calls0 || '60'); await closeSetup(page);
  await page.evaluate((app) => { for (const k of Object.keys(localStorage)) if (k.startsWith('cc-addon:' + app + ':own-ai-key:ledger')) localStorage.removeItem(k); }, slug);

  console.log('== Goal 6: a model that cannot take pictures');
  await openSetup(page);
  await setField(page, '[data-ownkey-provider]', 'compatible'); await setField(page, '[data-ownkey-base]', BASE); await setField(page, '[data-ownkey-model]', 'local-test');
  const offDefault = await page.evaluate(() => document.querySelector('[data-ownkey-pictures]').checked);
  ok(offDefault === false, 'for a compatible endpoint the setting starts off');
  await closeSetup(page);
  compat.requests.length = 0;
  r = await send(page, 'draw a circle of radius 5 at 0,0');
  ok(/is-answered/.test(r.cls) && r.vstate === 'skipped' && /not to read pictures/.test(r.verify) && !JSON.stringify(compat.requests).includes('image_url'), 'setting off: the check is skipped, the answer says so in one line, no picture sent: "' + r.verify + '"', r.vstate + r.err);
  await openSetup(page);
  await page.evaluate(() => { const c = document.querySelector('[data-ownkey-pictures]'); c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); });
  await closeSetup(page);
  compat.requests.length = 0;
  r = await send(page, 'draw a circle of radius 5 at 0,0');
  ok(/is-answered/.test(r.cls) && r.vstate === 'skipped' && /did not take the picture/.test(r.verify) && /Drew the circle/.test(r.answer), 'an endpoint that refuses the picture: skipped with its reason, nothing fails: "' + r.verify + '"', r.vstate + r.err);
  ok(!/is-failed/.test(r.cls), 'the question is not marked failed');
  compat.refuseImages = false;
  r = await send(page, 'draw a circle of radius 5 at 0,0');
  ok(r.vstate === 'checked', 'with the setting on and an endpoint that takes pictures the check runs (image_url part)', r.vstate + r.verify);
  ok(compat.requests.every((b) => !('reasoning_effort' in b) && !b.thinking), 'a compatible endpoint is never sent a reasoning field at High');
  for (const d of ['auto', 'low', 'medium']) {
    await choose(page, d); await clearLedger(page); compat.requests.length = 0;
    r = await send(page, 'what is in the drawing? lookonly');
    ok(compat.requests.length > 0 && compat.requests.every((b) => !('reasoning_effort' in b) && !b.thinking && b.max_tokens === 4096), 'compatible, ' + d + ': no reasoning field', r.err);
  }

  console.log('== per app');
  await page.goto(SITE + '/lab/modelcraft', { waitUntil: 'networkidle' });
  const hooks2 = await import(pathToFileURL(path.join(REPO, 'tools/workspace-test/apps/modelcraft.mjs')).href).catch(() => ({})); if (hooks2.prepare) await hooks2.prepare(page);
  await page.waitForFunction(() => window.ccAsk && window.ccAsk.state().attached, null, { timeout: 40000 }).catch(() => {});
  await page.evaluate(() => window.ccAsk.open()); await page.waitForSelector('[data-k="depth-auto"]', { timeout: 20000 });
  ok((await pressed(page)) === 'auto' && (await kept(page, slug)) === 'medium', 'another app starts at Auto; CadCraft keeps its own choice', await pressed(page) + ' ' + await kept(page, slug));

  const bad = errors.filter((e) => !/favicon|Failed to load resource/.test(String(e)));
  ok(bad.length === 0, 'no page errors', bad.slice(0, 3).join(' | '));
} finally {
  await lab.close();
  server.close();
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
