#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-step-open-as.mjs — MW.1170 on the page: File > Open (and one file dropped) on a STEP file that holds an assembly asks
 * "Open as" with the file's tree; One part is as before; An assembly opens the project with its sub-assemblies, names and copies.
 * Both reading paths: triangles (no exact kernel) and the exact kernel. The STEP files are made by step-asm-fixture.mjs.
 *   tools/gpu-remote/run.sh --session mw1170 --lab --with fixtures/step --with tools/partcraft-test -- tools/partcraft-test/browser-step-open-as.mjs
 * gpu-with: fixtures/step
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs, haveOcct } from './browser-harness.mjs';
import { deepAssembly, pegThrice, openPlate } from './step-asm-fixture.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIX = path.resolve(HERE, '../../fixtures/step');
const { state, out } = cliArgs();
const TMP = path.join(out, 'step-open-as');
fs.mkdirSync(TMP, { recursive: true });
const file = (name, bytes) => { const p = path.join(TMP, name); fs.writeFileSync(p, bytes); return p; };
const DEEP = file('pegboard-frames.step', deepAssembly({ plate: "Pl\\X2\\00E4\\X0\\te ''A''" }));
const THRICE = file('pegs.step', pegThrice());
const HOLED = file('holed.step', (() => new TextEncoder().encode(fs.readFileSync(path.join(FIX, 'assembly.step'), 'latin1').replace(/(#42 = CLOSED_SHELL\('',\()#\d+,#\d+,#\d+,/, '$1')))());
const ASM = path.join(FIX, 'assembly.step'), PLATE = path.join(FIX, 'plate.step');
let passed = 0, bad = 0;

for (const exact of [false, true]) {
  if (exact && !haveOcct()) { console.log('  (no OpenCascade in this checkout: the exact-kernel path is not run)'); break; }
  const h = await startHarness({ state, out, exact });
  const { page, pc, built } = h;
  const ok = (c, m) => { if (c) passed++; else bad++; h.ok(c, m); };
  const dlg = 'dialog.pc-dialog';
  const openFile = async (f) => { await page.setInputFiles('[data-file]', f); await page.waitForSelector(dlg, { timeout: 90000 }); };
  const shut = async () => { await page.click(dlg + ' button[data-key="cancel"]'); await page.waitForSelector(dlg, { state: 'detached' }); };
  const visibleButtons = () => pc(() => [...document.querySelectorAll('dialog.pc-dialog .pc-dialog-foot button')].filter((b) => !b.hidden).map((b) => b.textContent.trim()));
  const tree = () => page.$$eval('[data-step-as-tree] li', (l) => l.map((x) => x.textContent));
  const checked = () => pc(() => document.querySelector('input[name="pcStepOpenAs"]:checked')?.value);
  const asmNow = () => pc(() => { const a = window.partcraft.asm; return a && { name: a.name, parts: Object.values(a.parts).map((p) => p.name).sort(), inst: a.instances.map((i) => i.name), subs: (a.subs || []).map((g) => g.name), n: a.instances.length, x: a.instances.map((i) => Math.round(i.place[12])) }; });
  const drop = (files) => (async () => {
    const data = files.map((f) => ({ name: path.basename(f), b64: fs.readFileSync(f).toString('base64') }));
    await pc((list) => {
      const dt = new DataTransfer();
      for (const d of list) dt.items.add(new File([Uint8Array.from(atob(d.b64), (c) => c.charCodeAt(0))], d.name));
      document.querySelector('[data-stage]').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
    }, data);
  })();
  try {
    console.log('\n== MW.1170 ' + (exact ? 'with the exact kernel' : 'read as triangles'));
    await h.open();
    await pc(() => { try { const s = JSON.parse(localStorage.getItem('partcraft.settings') || '{}'); delete s.stepOpenAs; localStorage.setItem('partcraft.settings', JSON.stringify(s)); } catch { /* none */ } });
    await h.open();
    // 1. one solid: nothing new
    await page.setInputFiles('[data-file]', PLATE);
    if (!exact) { await page.waitForSelector(dlg); ok(!(await page.$('[data-step-open-as]')), 'one solid: the box as before, no "Open as"'); await shut(); }
    else { await page.waitForFunction(() => window.partcraft.part.features.length === 1, null, { timeout: 90000 }); await built(); ok(!(await page.$(dlg)) && !(await page.$('[data-step-open-as]')), 'one solid: no question, it opens'); }
    await h.open();
    // 2. an assembly: One part is the default, with the tree and the counts
    await openFile(ASM);
    await page.waitForSelector('[data-step-open-as]');
    ok((await checked()) === 'part', 'One part is chosen the first time');
    const t1 = await tree();
    ok(t1.join('|') === 'Pegboard|Plate|Peg × 2', 'the tree of the file: ' + t1.join(' | '));
    ok(/Parts: 2\. Placements: 3\./.test(await page.textContent('[data-step-as-counts]')), 'counts: 2 parts, 3 placements');
    await page.screenshot({ path: path.join(out, 'open-as-part-' + (exact ? 'exact' : 'mesh') + '.png') });
    await page.click(dlg + ' button[data-key="new"]');
    await page.waitForFunction(() => window.partcraft.part.features.length === 1, null, { timeout: 90000 });
    await built();
    const one = await pc(() => ({ asm: !!window.partcraft.asm, status: window.partcraft.regen.results.get(window.partcraft.part.features[0].id).status, vol: window.partcraft.regen.stats.volume, name: window.partcraft.part.name }));
    ok(!one.asm && one.status === 'ok' && one.vol > 0 && one.name === 'assembly', 'One part: a part "' + one.name + '", ' + one.vol.toFixed(1) + ' mm³, as before');
    // Cancel changes nothing
    await h.open();
    await openFile(DEEP);
    await page.click('[data-step-as="assembly"]');
    await shut();
    ok(!(await asmNow()), 'Cancel: nothing opened');
    // 3. the sub-assembly two deep, as an assembly
    await openFile(DEEP);
    ok((await checked()) === 'part', 'a cancelled choice is not remembered');
    await page.click('[data-step-as="assembly"]');
    await page.waitForFunction(() => { const b = document.querySelector('dialog.pc-dialog button[data-key="new"]'); return b && !b.disabled; }, null, { timeout: 90000 });
    const t2 = await tree();
    ok(t2.join('|') === "Pegboard|Frame × 2|Left|Pläte 'A'|Peg × 2", 'the tree: ' + t2.join(' | '));
    const vb = await visibleButtons();
    ok(vb.join('|') === 'Cancel|Open the assembly' || vb.join('|') === 'Close|Open the assembly', 'buttons for an assembly: ' + vb.join(', '));
    await page.screenshot({ path: path.join(out, 'open-as-assembly-' + (exact ? 'exact' : 'mesh') + '.png') });
    await page.click(dlg + ' button[data-key="new"]');
    await page.waitForFunction(() => window.partcraft.asm && window.partcraft.asmPlace && window.partcraft.asmPlace.world.size === 6, null, { timeout: 90000 });
    const a = await asmNow();
    ok(a.name === 'Pegboard' && a.parts.join() === "Peg,Pläte 'A'" && a.n === 6, 'the project "' + a.name + '": parts ' + a.parts.join(', ') + ', ' + a.n + ' placed');
    ok(a.subs.join() === 'Frame<1>,Left<1>,Frame<2>,Left<2>', 'sub-assemblies: ' + a.subs.join(', '));
    ok(a.x.filter((x) => x >= 300).length === 3, 'the second Frame stands 300 mm along: x = ' + a.x.join(','));
    const placed = await pc(() => [...window.partcraft.asmPlace.world.values()].map((m) => Math.round(m[12])).sort((p, q) => p - q));
    ok(placed.join() === '0,25,75,300,325,375', 'where the parts stand on screen: ' + placed.join(','));
    ok(/Pläte/.test(await page.textContent('body')) && /Frame<1>/.test(await page.textContent('body')), 'the assembly tree shows the sub-assembly and the part names');
    ok(/Opened Pegboard: 2 parts, 6 placed parts/.test(await h.statusText()), 'status: ' + (await h.statusText()).trim());
    await page.waitForFunction(() => { const p = window.partcraft; return p.asmBuilds && Object.keys(p.asm.parts).every((id) => p.asmBuilds.get(id)?.mesh?.indices?.length > 0); }, null, { timeout: 60000 }).catch(() => {});
    const built3d = await pc(() => Object.keys(window.partcraft.asm.parts).map((id) => window.partcraft.asmBuilds.get(id)?.mesh?.indices?.length || 0));
    // the developer-only exact kernel does not build a part made of triangles (the same parts Open many STEP files makes): it says so
    const said = await pc(() => Object.keys(window.partcraft.asm.parts).map((id) => [...(window.partcraft.asmBuilds.get(id)?.results?.values() || [])].map((r) => r.message || r.status).join(' ')));
    if (exact) ok(said.length === 2 && said.every((m) => /built by the mesh kernel/.test(m)), 'exact kernel: each part says the mesh kernel builds it');
    else ok(built3d.length === 2 && built3d.every((n) => n > 0), 'every part is built and has triangles to show: ' + built3d.join(', '));
    await page.waitForTimeout(2500);
    await page.screenshot({ path: path.join(out, 'opened-' + (exact ? 'exact' : 'mesh') + '.png') });
    // 5. remembered; one file dropped asks the same
    await h.open();
    await drop([THRICE]);
    await page.waitForSelector('[data-step-open-as]', { timeout: 90000 });
    ok((await checked()) === 'assembly', 'dropped on the view: asked, and An assembly is remembered');
    const t3 = await tree();
    ok(t3.join('|') === 'Pegboard|Plate|Peg × 3', 'one part placed three times: ' + t3.join(' | '));
    await page.waitForFunction(() => !document.querySelector('dialog.pc-dialog button[data-key="new"]').disabled, null, { timeout: 90000 });
    await page.click(dlg + ' button[data-key="new"]');
    await page.waitForFunction(() => window.partcraft.asm, null, { timeout: 90000 });
    const b = await asmNow();
    ok(b.parts.join() === 'Peg' && b.n === 3 && !b.subs.length, 'one part, three placed: ' + b.inst.join(', '));
    // 6. a part that does not close is listed and left out
    await h.open();
    await openFile(HOLED);
    await page.waitForFunction(() => document.querySelector('[data-step-as-warn] li'), null, { timeout: 90000 });
    const w = await page.textContent('[data-step-as-warn]');
    ok(/Plate is not a closed solid .* left out/.test(w), 'listed: ' + w.trim());
    await page.click(dlg + ' button[data-key="new"]');
    await page.waitForFunction(() => window.partcraft.asm, null, { timeout: 90000 });
    const c = await asmNow();
    ok(c.parts.join() === 'Peg' && c.n === 2, 'the rest opens: ' + c.inst.join(', '));
    // two files dropped: Open many as before
    await h.open();
    await drop([ASM, DEEP]);
    await page.waitForSelector('[data-step-batch]', { timeout: 30000 });
    ok(!(await page.$('[data-step-open-as]')), 'two files dropped: the Open many box, as before');
    await page.click('[data-sb-close]');
    // choosing One part again is remembered too
    await openFile(ASM);
    await page.click('[data-step-as="part"]');
    await page.click(dlg + ' button[data-key="new"]');
    await page.waitForFunction(() => window.partcraft.part.features.length === 1, null, { timeout: 90000 });
    await built();
    await h.open();
    await openFile(DEEP);
    ok((await checked()) === 'part', 'One part is remembered');
    await shut();
    ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join('; ') : ''));
  } catch (e) { bad++; await h.failed(e); }
  await h.browser.close();
}
console.log(`\nboth paths: ${passed} passed, ${bad} failed`);
process.exit(bad ? 1 : 0);
