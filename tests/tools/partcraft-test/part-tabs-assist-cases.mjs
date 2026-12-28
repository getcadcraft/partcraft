/* SPDX-License-Identifier: Apache-2.0 */
// part-tabs-assist-cases.mjs: MW.1406 on the page, part of browser-part-tabs.mjs (--assist runs only this). Two parts open, the Ask box with a
// stand-in engine that makes several tool calls and waits for the test between them.
export async function assistCases(h, { P, F }) {
  const { ctx, ok, shot, page } = h;
  const pc = (fn, a) => page.evaluate(fn, a);
  const textOf = (part, name) => { part.name = name; return P.toJSON(part); };
  console.log('\n== A. the Ask box works on one part while the person tries the tabs');
  await ctx.addInitScript(() => { localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('cadcraft.assistants.partcraft', JSON.stringify({ enabled: true, groups: ['read', 'edit'], ask: 'never', folders: [], projects: {} })); });
  await h.open();
  const later = page.locator('[data-autosave-dialog]');
  if (await later.count()) await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.ccAsk && window.ccAsk.box, null, { timeout: 30000 });
  const open = async (text, file) => { await pc(([t, n]) => window.partcraft.openText(t, n), [text, file]); await pc(() => window.partcraft.built()); await page.waitForTimeout(300); };
  await open(textOf(F.bracket({ name: 'First' }), 'First'), 'First.partcraft.json');
  await open(textOf(F.bracket({ name: 'Second' }), 'Second'), 'Second.partcraft.json');
  const tab = (name) => page.locator('[data-ptab-open]', { has: page.locator('.pc-ptab-name', { hasText: new RegExp('^' + name + '$') }) });
  const names = () => pc(() => [...document.querySelectorAll('[data-ptab-open]')].map((b) => b.querySelector('.pc-ptab-name').textContent + (b.getAttribute('aria-selected') === 'true' ? '*' : '')).join(','));
  const depth = () => pc(() => window.partcraft.part.name + ':' + window.partcraft.part.features.find((f) => f.type === 'extrude').depth);
  const status = () => page.textContent('[data-status]');
  const go = async (name) => { await tab(name).click(); await page.waitForFunction((n) => window.partcraft.part.name === n, name, { timeout: 30000 }); await pc(() => window.partcraft.built()); await page.waitForTimeout(300); };
  await go('First');
  await pc(() => {
    window.__log = [];
    window.ccAsk.setEngine({ name: 'Stand-in', kind: 'engine', ask: async ({ prompt, callTool, signal }) => {
      const gate = () => new Promise((r) => { window.__go = r; signal?.addEventListener('abort', () => r()); });
      const call = async (n, a) => { const res = await callTool(n, a); window.__log.push({ n, a, ok: !res.isError, text: res.text }); };
      const ex = window.partcraft.part.features.find((f) => f.type === 'extrude').name;
      if (/several/.test(prompt)) { await call('parts_open', {}); await call('app_info', {}); await call('param_set', { name: ex + '.depth', value: 11 }); await gate(); await call('param_set', { name: ex + '.depth', value: 12 }); await gate(); }
      else if (/behind/.test(prompt)) { await call('param_set', { name: ex + '.depth', value: 30, expect_part: window.__behind }); }
      else await gate();
      return { ok: true, text: 'Done.' };
    } });
    window.ccAsk.open();
  });
  const gated = (n) => page.waitForFunction((k) => window.__log.length >= k && typeof window.__go === 'function', n, { timeout: 30000 });
  const release = () => pc(() => { const g = window.__go; window.__go = null; g(); });
  const answered = () => page.waitForFunction(() => window.ccAsk.box.questions().at(-1).state !== 'working', null, { timeout: 30000 });
  await pc(() => { window.__go = null; window.ccAsk.ask('several steps please'); });
  await gated(3);
  const log = await pc(() => window.__log);
  const json = (s) => JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1));   // the box adds its note after a result that carries names from files
  const listed = json(log[0].text).parts;
  ok(log.every((c) => c.ok), 'the calls ran: ' + log.map((c) => c.n + (c.ok ? '' : ' ' + c.text.slice(0, 200))).join(', '));
  ok(listed.length === 2 && listed.filter((p) => p.front).length === 1 && listed.find((p) => p.front).name === 'First', 'parts_open lists both, First in front: ' + JSON.stringify(listed));
  ok(json(log[1].text).tab === listed.find((p) => p.front).id, 'app_info gives the front tab id');
  const refused = async (what, act) => { await pc(() => { document.querySelector('[data-status]').textContent = ''; }); await act(); await page.waitForTimeout(700);
    ok(/The assistant is working on this part/.test(await status()) && /First\*/.test(await names()) && (await names()).split(',').length === 2 && !(await page.$('dialog.pc-dialog[open]')), what + ': nothing changes and the line says why (' + (await status()).trim() + '; ' + await names() + ')'); };
  await refused('clicking the other tab', () => tab('Second').click());
  await shot('mw1406-1-working');
  await refused('closing the front tab', () => page.locator('.pc-ptab-wrap.is-on [data-ptab-close]').click());
  await refused('File > Close', () => pc(() => { window.partcraft.run('close'); }));
  await refused('New', () => pc(() => { window.partcraft.run('new'); }));
  await refused('Open', () => pc((t) => window.partcraft.openText(t, 'Third.partcraft.json'), textOf(F.bracket({ name: 'Third' }), 'Third')));
  await refused('Ctrl+Tab', () => page.keyboard.press('Control+Tab'));
  await release(); await gated(4);
  await refused('still working after the next step', () => tab('Second').click());
  await release(); await answered();
  ok(await depth() === 'First:12', 'both changes are in the first part: ' + await depth());
  await go('Second');
  ok(await depth() === 'Second:8', 'after the answer the tab changes, and the second part is untouched: ' + await depth());

  console.log('\n== B. Stop: the tabs change at once');
  await pc(() => { window.__log = []; window.__go = null; window.ccAsk.ask('wait for me'); });
  await gated(0);
  await pc(() => { document.querySelector('[data-status]').textContent = ''; });
  await tab('First').click(); await page.waitForTimeout(500);
  ok(/assistant is working/.test(await status()) && /Second\*/.test(await names()), 'held while it works');
  await page.click('[data-k="cancel"]');
  await go('First');
  ok(/First\*/.test(await names()), 'after Stop the tab changes: ' + await names());

  console.log('\n== C. expect_part of the part behind is refused');
  const behind = await pc(() => (window.__behind = document.querySelector('.pc-ptab-wrap:not(.is-on)').dataset.ptab));
  await pc(() => { window.__log = []; window.ccAsk.ask('change the part behind'); });
  await page.waitForFunction(() => window.__log.length >= 1); await answered();
  const r = (await pc(() => window.__log))[0];
  ok(!r.ok && /nothing changed/.test(r.text) && /"Second"/.test(r.text) && /"First"/.test(r.text), 'refused, both named: ' + r.text.slice(0, 220));
  ok(await depth() === 'First:12' && behind.startsWith('t'), 'the front part is unchanged: ' + await depth());
  await shot('mw1406-2-after');
}
