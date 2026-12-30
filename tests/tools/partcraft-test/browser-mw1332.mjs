#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-mw1332.mjs: 0.16 MW.1332 in the lab page: code templates from an add-on in Part from a code. The lab sample add-on "Sample code
 * templates" is switched on in Settings, its group is in the template list, a standoff is picked and made, its code typed into a new part finds
 * it again, switched off the group is gone while the made part still opens and rebuilds; a bad template is refused with a reason.
 *   PC_EXACT=0 node tools/partcraft-test/browser-mw1332.mjs [--state <file>] [--out <dir>]
 */
import { startHarness, cliArgs } from './browser-harness.mjs';

const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
const { page, ok, pc, built, shot } = h;
const ID = 'sample-codes';
// open Settings and walk to the add-on's row as a person would: its tab, then its section of the tab's list
const toRow = async (sel) => {
  await page.click('[data-settings-open]'); await page.waitForTimeout(700);
  const el = page.locator(sel).first();
  if (await el.isVisible()) return el;
  for (const tab of await page.locator('dialog[data-app-settings] [data-settings-tab]').all()) {
    if (!(await tab.isVisible())) continue;
    await tab.click(); await page.waitForTimeout(250);
    if (await el.isVisible()) return el;
    for (const nav of await page.locator('dialog[data-app-settings] :is([role="tab"], summary, [data-sec-nav] button, nav button)').all()) {
      if (!(await nav.isVisible())) continue;
      await nav.click().catch(() => {}); await page.waitForTimeout(150);
      if (await el.isVisible()) return el;
    }
  }
  console.log('  chain: ' + await el.evaluate((n) => { const out = []; for (let x = n; x && x !== document.body; x = x.parentElement) out.push(x.tagName + '.' + x.className + (x.hidden ? '[hidden]' : '') + [...x.attributes].filter((a) => a.name.startsWith('data-')).map((a) => '[' + a.name + '=' + a.value + ']').join('') + (getComputedStyle(x).display === 'none' ? '{none}' : '')); return out.join(' < '); }).catch((e) => e.message));
  return el;
};
const closeSettings = async () => { for (let i = 0; i < 3 && (await page.locator('dialog[data-app-settings][open]').count()); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(250); } };
const toggle = async (on) => {
  const box = await toRow(`[data-addon-toggle="${ID}"]`);
  const seen = await box.isVisible();
  if (seen) await box.setChecked(on); else await pc(([id, v]) => window.ccAddons.loader.setEnabled(id, v), [ID, on]);
  await page.waitForTimeout(800);
  if (on) await shot('mw1332-0-settings');
  await closeSettings();
  return seen;
};
const openWindow = async () => {
  await page.click('.pc-tools [data-cmd="code-part"]');
  await page.waitForTimeout(250);
  const ask = page.locator('.pc-dialog button[data-key="discard"]');
  if (await ask.count()) await ask.click();
  await page.waitForSelector('[data-code-window]');
};
const closeWindow = async () => { await page.click('.pc-dialog button[data-key="cancel"]'); await page.waitForTimeout(200); };
const groups = () => page.evaluate(() => [...document.querySelectorAll('[data-code-template] optgroup')].map((g) => g.label + ': ' + [...g.children].map((o) => o.textContent).join(' / ')));
const rows = () => page.evaluate(() => [...document.querySelectorAll('[data-code-row]')].map((r) => r.dataset.codeRow + '=' + (r.querySelector('select')?.selectedOptions[0]?.textContent || r.querySelector('input').value)));
const errText = () => page.evaluate(() => document.querySelector('[data-code-error]')?.textContent || '');
const pick = async (label) => { await page.selectOption('[data-code-template]', { label }); await page.waitForTimeout(200); };
const make = async (code) => {
  await page.click('.pc-dialog button[data-key="make"]');
  await page.waitForFunction((c) => window.partcraft.part?.codePart?.code === c, code, { timeout: 60000 });
  await page.waitForFunction(() => { const g = window.partcraft.part.features.find((f) => f.type === 'generated'); return g && g.mesh; }, null, { timeout: 120000 });
  await built();
};
const volume = () => pc(() => window.partcraft.regen?.stats?.volume || 0);
const tube = (od, id, l) => Math.PI / 4 * (od * od - id * id) * l;
const near = (v, w) => Math.abs(v - w) / w < 0.08;
try {
  await h.open(); await page.waitForFunction(() => window.ccAddons, null, { timeout: 30000 }); await built(); await page.waitForTimeout(800);
  await pc(() => document.querySelector('[data-autosave-dialog]')?.close());
  const listed = await pc((id) => window.ccAddons.list().find((a) => a.id === id), ID);
  ok(!!listed, '0: the sample add-on is in the add-on list: ' + JSON.stringify(listed && { state: listed.state, reason: listed.reason }));
  await openWindow();
  ok((await groups()).length === 0 && !(await page.isVisible('[data-code-template]')), '1: add-on off: no template list and no group, the window is as before');
  await closeWindow();
  const byUi = await toggle(true);
  ok(byUi && (await pc((id) => window.ccAddons.list().find((a) => a.id === id)?.state, ID)) === 'active', '2: switched on with its box in Settings');
  await openWindow();
  const g = await groups();
  ok(g.length === 1 && g[0] === 'Sample code templates: Sample standoff (SX-10-3.2-12) / Sample spacer ring (SR-16-8-3-A)' && await page.isVisible('[data-code-template]'), '3: the list has the add-on group with its two templates: ' + g.join(' | '));
  await pick('Sample standoff (SX-10-3.2-12)');
  ok((await page.inputValue('[data-code-input]')) === 'SX-10-3.2-12' && (await rows()).join() === 'od=10,hole=3.2,len=12', '4: picked: a starting code and its fields: ' + (await rows()).join(', '));
  await page.fill('[data-code-field="od"]', '14'); await page.dispatchEvent('[data-code-field="od"]', 'change');
  await page.fill('[data-code-field="len"]', '20'); await page.dispatchEvent('[data-code-field="len"]', 'change'); await page.waitForTimeout(150);
  ok((await page.inputValue('[data-code-input]')) === 'SX-14-3.2-20', '5: the fields write the code: ' + (await page.inputValue('[data-code-input]')));
  await shot('mw1332-1-list');
  await make('SX-14-3.2-20');
  const v1 = await volume();
  const made = await pc(() => { const p = window.partcraft.part; return { number: JSON.stringify(p.props).includes('SX-14-3.2-20'), tpls: (p.codeTemplates || []).length }; });
  ok(near(v1, tube(14, 3.2, 20)) && made.number && made.tpls === 0, '6: the standoff is made (' + Math.round(v1) + ' mm3, a tube is ' + Math.round(tube(14, 3.2, 20)) + '), the code is its Part number, no template saved in the file');
  await page.locator('[role="tab"][data-rtab="props"]').first().click().catch(() => {});
  await shot('mw1332-2-made');
  const saved = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  // a new part, the same code typed in the line
  await pc(() => { const w = window.partcraft; return w.openText(w.P.toJSON(w.P.newPart('Empty')), 'Empty.partcraft.json'); }); await built();
  await openWindow();
  await page.fill('[data-code-input]', 'SX-14-3.2-20'); await page.waitForTimeout(200);
  const sel = await page.evaluate(() => document.querySelector('[data-code-template]').selectedOptions[0].textContent);
  ok(sel === 'Sample standoff (SX-10-3.2-12)' && (await rows()).join() === 'od=14,hole=3.2,len=20' && (await errText()) === '', '7: a typed code finds the add-on template and fills the fields: ' + (await rows()).join(', '));
  await page.fill('[data-code-input]', 'ISO 4017 M8x30'); await page.waitForTimeout(200);
  ok((await rows()).join() === 'size=M8,length=30', '8: a shipped code still reads with the shipped template');
  await pick('Sample spacer ring (SR-16-8-3-A)');
  ok((await page.inputValue('[data-code-input]')) === 'SR-16-8-3-A' && (await rows()).join() === 'od=16,id=8,thick=3,mat=A', '9: the ring with its choice field: ' + (await rows()).join(', '));
  await page.selectOption('[data-code-field="mat"]', 'steel'); await page.waitForTimeout(150);
  ok((await page.inputValue('[data-code-input]')) === 'SR-16-8-3-S', '10: the choice writes the code: ' + (await page.inputValue('[data-code-input]')));
  await make('SR-16-8-3-S');
  ok(near(await volume(), tube(16, 8, 3)), '11: the ring is made: ' + Math.round(await volume()) + ' mm3');
  // switched off
  await toggle(false);
  await pc((t) => window.partcraft.openText(t, 'Standoff.partcraft.json'), saved); await built();
  await openWindow();
  ok((await groups()).length === 0 && !(await page.isVisible('[data-code-template]')), '12: switched off: the group is gone');
  ok((await page.inputValue('[data-code-input]')) === 'SX-14-3.2-20' && (await errText()) === 'No template reads this code.', '13: the made part says: ' + (await errText()));
  await shot('mw1332-3-off');
  await closeWindow();
  await pc(() => window.partcraft.rebuild?.()); await built();
  ok(near(await volume(), tube(14, 3.2, 20)) && (await pc(() => window.partcraft.part.codePart.code)) === 'SX-14-3.2-20', '14: the part made earlier opens and rebuilds with its code: ' + Math.round(await volume()) + ' mm3');
  // a bad template: an unsigned test package in this throwaway browser only, with the developer switch
  await h.ctx.addInitScript(() => { try { localStorage.setItem('cc-addons-dev', '1'); } catch { /* no storage */ } });
  await h.open(); await page.waitForFunction(() => window.ccAddons, null, { timeout: 30000 });
  const manifest = { id: 'zz-test.badcodes', name: 'Bad codes', version: '1.0.0', apps: ['partcraft'], api: '1.9', license: 'Apache-2.0', entry: './main.js', permissions: [] };
  const main = "export function activate(api) { api.codeTemplates.add({ name: 'Broken', target: { kind: 'generator', script: { lang: 'craft', text: '% @input od: mm = 5\\n' } }, fields: [{ kind: 'number', sets: 'width' }] }); }";
  await pc((p) => window.ccAddons.installPackage(p), { manifest, files: { 'addon.json': JSON.stringify(manifest), 'main.js': main } });
  await page.waitForTimeout(1500);
  const card = await toRow('[data-addon="zz-test.badcodes"]');
  const why = (await card.locator('.shell-addon-status').textContent().catch(() => '')) || '';
  ok(/Broken/.test(why) && /@input/.test(why), '15: a template naming no @input is refused, the reason in the add-on line: ' + why);
  await shot('mw1332-4-refused');
  await closeSettings();
  await pc(() => window.ccAddons.uninstall('zz-test.badcodes'));
  ok(h.problems.filter((p) => !/codeTemplates|badcodes|Broken/.test(p)).length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join('; ').slice(0, 600) : ''));
} catch (e) { await h.failed(e); }
await h.finish();
