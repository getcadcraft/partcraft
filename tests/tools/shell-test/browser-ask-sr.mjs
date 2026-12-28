#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
/**
 * browser-ask-sr.mjs: MW.1356, what a screen reader is told as a question in the Ask box changes, on the real /lab pages. A stand-in stands for the
 * assistant (the page's own control channel for the waiting route, a scripted engine for the own-model route); no AI is called. The live region's
 * text is recorded over time and the box is read from Chrome's accessibility tree. No real screen reader is involved. Run on the workstation:
 *   tools/gpu-remote/run.sh --session ask-sr --lab -- tools/shell-test/browser-ask-sr.mjs [--apps cadcraft,bimcraft]
 */
import fs from 'node:fs';
import { launch, labCookie, BASE, machine } from '../gpu-remote/browser.mjs';
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const APPS = arg('--apps', 'cadcraft,bimcraft').split(',').filter(Boolean);
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 900) + ')' : '')); } };
fs.mkdirSync('tmp/mw1356', { recursive: true });

// Chrome's accessibility tree of the Ask box as indented lines (role "name" [states]); ignored and plain wrapper nodes are folded away.
async function axTree(page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Accessibility.enable');
  const { nodes } = await cdp.send('Accessibility.getFullAXTree');
  const by = new Map(nodes.map((n) => [n.nodeId, n]));
  const top = nodes.find((n) => !n.ignored && n.role?.value === 'dialog' && n.name?.value === 'Ask');
  const out = [];
  const walk = (n, d) => {
    if (!n) return;
    const role = n.role?.value || '', name = n.name?.value || '';
    const show = !n.ignored && !['generic', 'none', 'InlineTextBox'].includes(role);
    if (show) out.push('  '.repeat(d) + role + (name ? ' "' + name.slice(0, 140) + '"' : '') + (n.properties || []).filter((p) => ['busy', 'live', 'atomic', 'pressed'].includes(p.name) && p.value?.value && p.value.value !== 'false').map((p) => ' [' + p.name + '=' + p.value.value + ']').join(''));
    for (const c of n.childIds || []) walk(by.get(c), show ? d + 1 : d);
  };
  walk(top, 0);
  await cdp.detach();
  return out.join('\n') || 'no Ask dialog in the tree';
}

const browser = await launch();
for (const slug of APPS) {
  console.log('== ' + slug);
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, serviceWorkers: 'block' });
  await ctx.addCookies(labCookie());
  const store = { ['cadcraft.assistants.' + slug]: JSON.stringify({ enabled: true, groups: ['read', 'edit'] }), ...(slug === 'bimcraft' ? { 'bimcraft.settings': JSON.stringify({ assistants: { enabled: true, groups: ['read', 'edit'] } }) } : {}) };
  await ctx.addInitScript((s) => { try { localStorage.setItem('cc-fit', 'never'); localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-tours', 'off'); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); } catch (e) { /* */ } }, store);
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', (e) => { errs.push(e.message); console.log('  [pageerror] ' + e.message.slice(0, 200)); });
  const loaded = []; page.on('request', (r) => { if (/ai-ask/.test(r.url())) loaded.push(r.url().replace(BASE, '')); });
  await page.goto(BASE + '/lab/' + slug, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.ccAssist && window.ccAssist.control && window.ccAsk && window.ccAsk.state().attached, null, { timeout: 40000 });
  await page.waitForTimeout(5000);
  console.log('  ' + await machine(page));
  console.log('  loaded: ' + loaded.join(' '));
  await page.evaluate(() => window.ccAsk.open());
  await page.waitForSelector('#cct-ask textarea', { timeout: 10000 });

  await page.evaluate(() => {
    const live = document.querySelector('#cct-ask [data-k="sr"]');
    window.__sr = { el: live, said: [], alerts: new Set() };
    const eachFrame = () => { for (const e of document.querySelectorAll('#cct-ask .cct-ask-item .cct-err[role="alert"]')) window.__sr.alerts.add(e); requestAnimationFrame(eachFrame); };   // the alert elements that reach a painted frame
    requestAnimationFrame(eachFrame);
    new MutationObserver(() => { if (live.textContent) window.__sr.said.push(live.textContent); }).observe(live, { childList: true, characterData: true, subtree: true });
  });
  const said = () => page.evaluate(() => window.__sr.said.splice(0));
  const send = async (text) => { await page.fill('#cct-ask [data-k="input"]', text); await page.click('#cct-ask [data-k="send"]'); };
  const items = () => page.evaluate(() => [...document.querySelectorAll('#cct-ask .cct-ask-item')].map((li) => ({ state: li.dataset.state, busy: li.getAttribute('aria-busy'), word: li.querySelector('[data-k="mark"] .visually-hidden')?.textContent, icon: li.querySelector('[data-k="mark"] i')?.getAttribute('aria-hidden') })));
  const call = (name, args = {}) => page.evaluate(async ([n, a]) => { const r = await window.ccAssist.control.handle({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: n, arguments: a } }, 'mw1356', { name: 'Stand-in', version: '1' }); return r.result || r; }, [name, args]);

  const region = await page.evaluate(() => { const e = window.__sr.el, r = e.getBoundingClientRect(); return { role: e.getAttribute('role'), live: e.getAttribute('aria-live'), atomic: e.getAttribute('aria-atomic'), cls: e.className, w: r.width, h: r.height, inBody: !!e.closest('.cct-body'), n: document.querySelectorAll('#cct-ask [data-k="sr"]').length }; });
  ok(region.role === 'status' && region.live === 'polite' && region.atomic === 'true' && region.w <= 1 && region.h <= 1 && !region.inBody && region.n === 1, 'one hidden live region, outside the redrawn part', region);

  // no assistant at all: not sent
  await send('Is anyone there?'); await page.waitForTimeout(400);
  let s = await said(); const it0 = await items();
  ok(s.join('|') === 'Not sent.' && it0[0].state === 'no_route' && it0[0].word === 'Failed' && it0[0].busy === null, 'no assistant: "Not sent.", the question is marked Failed', [s, it0]);

  // own model: working, tool steps, answered
  await page.evaluate(() => {
    window.__gate = {}; const gate = (k) => new Promise((r) => { window.__gate[k] = r; });
    window.ccAsk.setEngine({ name: 'Stand-in model', kind: 'byok', ask: async ({ callTool }) => {
      await gate('tool'); await callTool('history_describe', { limit: 1 });
      await gate('fast'); await callTool('history_describe', { limit: 2 }); await callTool('history_describe', { limit: 3 }); await callTool('history_describe', { limit: 4 });
      await gate('answer'); return { ok: true, text: 'There are three walls. ' + 'x'.repeat(500), history: [] };
    } });
  });
  await said();
  await send('Count the walls.'); await page.waitForTimeout(300);
  s = await said(); let it = await items();
  ok(s.join('|') === 'Working on your question.', 'sent: the Working sentence, once', s);
  ok(it[0].state === 'working' && it[0].busy === 'true' && it[0].word === 'Working' && it[0].icon === 'true', 'the open question is marked Working and aria-busy', it[0]);
  const busyShot = await axTree(page);
  await page.evaluate(() => window.__gate.tool()); await page.waitForTimeout(300);
  s = await said();
  ok(s.length === 1 && /^Used: .*history/i.test(s[0]), 'after a tool step: the tool sentence, once', s);
  await page.waitForTimeout(1200);
  await page.evaluate(() => window.__gate.fast()); await page.waitForTimeout(1600);
  s = await said();
  ok(s.length === 2 && /^Used: /.test(s[0]) && s[1] === '2 tool steps.', 'three quick steps: the first is said, the other two are joined', s);
  await page.evaluate(() => window.__gate.answer()); await page.waitForTimeout(400);
  s = await said(); it = await items();
  ok(s.length === 1 && s[0].startsWith('Answered. There are three walls. xxx') && s[0].length === 'Answered. '.length + 301 && s[0].endsWith('…'), 'at the end: Answered and the first 300 characters', [s.length, s[0]?.length]);
  ok(it[0].state === 'answered' && it[0].busy === null && it[0].word === 'Answered', 'the question is marked Answered, not busy', it[0]);
  await page.click('#cct-ask [data-k="depth-thorough"]'); await page.click('#cct-ask [data-k="depth-quick"]'); await page.waitForTimeout(300);
  ok((await said()).length === 0 && await page.evaluate(() => window.__sr.el === document.querySelector('#cct-ask [data-k="sr"]')), 'a redraw says nothing again and keeps the same live region');

  // a failure: "Failed." in the region, the reason in the alert, once
  await page.evaluate(() => { window.__sr.alerts.clear(); window.ccAsk.setEngine({ name: 'Stand-in model', kind: 'byok', ask: async () => { await new Promise((r) => setTimeout(r, 200)); return { ok: false, code: 'failed', message: 'The model did not reply.', history: [] }; } }); });
  await said();
  await send('A failing one.'); await page.waitForTimeout(700);
  s = await said(); it = await items();
  const errLines = await page.evaluate(() => [...document.querySelectorAll('#cct-ask .cct-ask-item .cct-err')].map((p) => [p.getAttribute('role'), p.textContent]));
  ok(s.join('|') === 'Working on your question.|Failed.', 'failing question: Working, then only "Failed."', s);
  ok(errLines[0][0] === 'alert' && errLines[0][1] === 'The model did not reply.', 'the reason is in the alert line', errLines);
  const failTree = await axTree(page);
  ok(it[0].word === 'Failed' && it[0].state === 'failed', 'the question is marked Failed', it[0]);
  const a1 = await page.evaluate(() => window.__sr.alerts.size);
  await page.waitForTimeout(1200);
  await page.click('#cct-ask [data-k="depth-thorough"]'); await page.click('#cct-ask [data-k="depth-quick"]'); await page.waitForTimeout(300);
  const a2 = await page.evaluate(() => window.__sr.alerts.size);
  console.log('  failure alert elements painted: at failure ' + a1 + ', after two later redraws ' + a2);
  ok(a1 === 1 && a2 === 1, 'the failure is raised as an alert once; later redraws do not raise it again', [a1, a2]);

  // the waiting route: Waiting, Stopped, then an answer from the connected assistant
  await page.evaluate(() => window.ccAsk.setEngine(null));
  await call('ask_list'); await page.waitForTimeout(300); await said();
  await send('Please wait for me.'); await page.waitForTimeout(400);
  s = await said(); it = await items();
  ok(s.join('|') === 'Waiting for your AI app to pick up the question.', 'a question that waits: the Waiting sentence only, once', s);
  ok(it[0].state === 'waiting' && it[0].busy === 'true' && it[0].word === 'Waiting', 'marked Waiting and aria-busy', it[0]);
  const waitTree = await axTree(page);
  await page.screenshot({ path: 'tmp/mw1356/' + slug + '-waiting.png' });
  await page.click('#cct-ask [data-k="cancel"]'); await page.waitForTimeout(300);
  s = await said(); it = await items();
  ok(s.join('|') === 'Stopped.' && it[0].word === 'Stopped' && it[0].busy === null, 'Stop: "Stopped.", marked Stopped', [s, it[0]]);
  await send('Older question.'); await page.waitForTimeout(300); await send('Newer question.'); await page.waitForTimeout(300); await said();
  const pend = (await call('ask_list')).structuredContent.questions;
  await call('ask_reply', { id: pend[0].id, text: 'The older one is done.' }); await page.waitForTimeout(300);
  s = await said();
  ok(s.join('|') === 'Answered. The older one is done.', 'an older question that gets its answer is said', s);
  await call('ask_reply', { id: pend[1].id, text: 'Looking now.', done: false }); await page.waitForTimeout(300);
  await call('ask_reply', { id: pend[1].id, text: 'The newer one is done.' }); await page.waitForTimeout(300);
  s = await said();
  ok(s.join('|') === 'Working on your question.|Answered. The newer one is done.', 'a progress note, then the answer', s);

  // closed box: nothing is written
  await send('Asked, then closed.'); await page.waitForTimeout(300); await said();
  const p2 = (await call('ask_list')).structuredContent.questions;
  await page.evaluate(() => window.ccAsk.close());
  await call('ask_reply', { id: p2[0].id, text: 'Answered while closed.' }); await page.waitForTimeout(300);
  await page.evaluate(() => window.ccAsk.open()); await page.waitForTimeout(300);
  ok((await said()).length === 0 && await page.evaluate(() => window.__sr.el.textContent === ''), 'a closed box says nothing, keeps no old sentence, and opening it does not replay');

  // every button has a name; each question carries its state word; what the accessibility tree shows
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('DOM.enable'); await cdp.send('Accessibility.enable');
  const root = (await cdp.send('DOM.getDocument', { depth: -1 })).root;
  const panel = (await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#cct-ask' })).nodeId;
  const nodes = (await cdp.send('Accessibility.queryAXTree', { nodeId: panel, role: 'button' })).nodes.filter((n) => !n.ignored);
  const names = nodes.map((n) => n.name?.value || '');
  console.log('  buttons: ' + names.join(' · '));
  ok(names.length >= 5 && names.every((n) => n.trim()), 'every button in the box has an accessible name (' + names.length + ')', names);
  const tree = await axTree(page);
  ok(['Answered', 'Stopped', 'Failed'].every((w) => new RegExp('StaticText "' + w + '"\\s*\\n(?:.*\\n){0,4}?.*StaticText "You:"').test(tree)), 'the list: a state word is read with each question', tree.slice(0, 900));
  fs.writeFileSync('tmp/mw1356/' + slug + '-tree.txt', '--- working\n' + busyShot + '\n--- after a failure\n' + failTree + '\n--- waiting\n' + waitTree + '\n--- end\n' + tree + '\n');

  // nothing moved: the same box with the marks taken out
  const boxes = () => page.evaluate(() => [...document.querySelectorAll('#cct-ask textarea, #cct-ask [data-k="send"], #cct-ask [data-k="clear"], #cct-ask .cct-head, #cct-ask .cct-ask-list')].map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width)].join(','); }));
  const withMarks = await boxes();
  await page.screenshot({ path: 'tmp/mw1356/' + slug + '-after.png' });
  await page.evaluate(() => { for (const e of document.querySelectorAll('#cct-ask [data-k="mark"], #cct-ask [data-k="sr"]')) e.style.display = 'none'; });
  const without = await boxes();
  await page.screenshot({ path: 'tmp/mw1356/' + slug + '-without-marks.png' });
  ok(JSON.stringify(withMarks) === JSON.stringify(without), 'the box, its buttons and the list are where they were', [withMarks, without]);
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await ctx.close();
}
await browser.close();
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
