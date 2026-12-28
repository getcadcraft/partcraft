#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-step-body-products.mjs — MW.1549 on the page (/lab/partcraft, Exact Solids add-on for the three-body part): Export STEP
 * with One product / A product for each body (AP242, AP214, AP203, exact and faceted), the files opened again with File › Open,
 * the agent tool part_export, save('x.step') from a script, and an assembly of two parts out and back.
 *   PC_EXACT=0 node tools/partcraft-test/browser-step-body-products.mjs [--state file] [--out dir]
 */
import fs from 'node:fs';
import path from 'node:path';
import { startHarness, cliArgs } from './browser-harness.mjs';

const { state, out } = cliArgs();
const TMP = path.join(out, 'step-body-products');
fs.mkdirSync(TMP, { recursive: true });

const h = await startHarness({ state, out, exact: false });
const { page, pc, ok, built } = h;
const dlg = 'dialog.pc-dialog[open]';
const products = (t) => [...t.matchAll(/=PRODUCT\('((?:[^']|'')*)','((?:[^']|'')*)'/g)].map((m) => [m[1], m[2]]);
const formations = (t) => [...t.matchAll(/=PRODUCT_DEFINITION_FORMATION\('((?:[^']|'')*)'/g)].map((m) => m[1]);
const clearness = (t) => [...t.matchAll(/SURFACE_STYLE_TRANSPARENT\(([^)]*)\)/g)].map((m) => +m[1]);
const addon = (on) => pc((on) => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}) }; if (on) p.on['exact-solids'] = true; else delete p.on['exact-solids']; localStorage.setItem(k, JSON.stringify(p)); }, on);
const download = async (fn, name) => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 90000 }), fn()]); const f = path.join(TMP, name); await d.saveAs(f); return { f, text: fs.readFileSync(f, 'latin1') }; };
const click = (cmd) => pc((c) => document.querySelector(`[data-cmd="${c}"]`).click(), cmd);
/** Export menu command, answering the products question → the downloaded text. */
const exportStep = async (cmd, answer, name) => {
  await click(cmd);
  await page.waitForSelector(`${dlg} button[data-key="${answer}"]`, { timeout: 60000 });
  const words = await page.textContent(dlg);
  const got = await download(() => page.click(`${dlg} button[data-key="${answer}"]`), name);
  return { ...got, words, status: await h.statusText() };
};
const threeBoxes = () => pc(() => {
  const { P, S } = window.partcraft;
  const part = P.newPart('Three');
  const names = ['Base', 'Window', 'Cap'], ids = [];
  for (let i = 0; i < 3; i++) {
    const sk = S.newSketch(); S.addRect(sk, [i * 20, 0], [i * 20 + 10, 10]);
    const f = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
    ids.push(P.addFeature(part, 'extrude', { sketch: f.id, depth: 10, ...(i ? { op: 'new' } : {}) }).id);
  }
  part.bodyInfo = Object.fromEntries(ids.map((id, i) => [id, { name: names[i], ...(i === 1 ? { opacity: 0.4 } : {}) }]));
  part.props = { fields: [{ id: 'u1', name: 'Part number', kind: 'text', value: 'P-1001' }, { id: 'u2', name: 'Revision', kind: 'text', value: 'C' }] };
  return JSON.stringify(part);
});
const openedFacts = () => pc(() => {
  const p = window.partcraft, part = p.part, r = p.regen;
  const fields = Object.fromEntries((part.props?.fields || []).map((f) => [f.name, f.value]));
  const see = (p.view.clearParts || []).filter((m) => m.visible && m.userData.seeThrough === 0.4 && m.geometry.index?.count > 0);
  return { bodies: (r.bodies || []).map((b) => part.bodyInfo?.[b.id]?.name || b.name || ''), opacity: (r.bodies || []).map((b) => part.bodyInfo?.[b.id]?.opacity ?? 1), fields, clearDrawn: see.length };
});
/** A file opened into a fresh page with File › Open (the import box) → what stands there. */
const openFile = async (file, { as = null } = {}) => {
  await h.open();
  await page.setInputFiles('[data-file]', file);
  await page.waitForSelector(`${dlg} [data-mesh-import], ${dlg} [data-step-open-as]`, { timeout: 90000 });
  if (as) await page.click(`${dlg} [data-step-as="${as}"]`);
  await page.waitForFunction(() => { const b = document.querySelector('dialog.pc-dialog[open] button[data-key="new"]'); return b && !b.disabled; }, null, { timeout: 90000 });
  await page.click(`${dlg} button[data-key="new"]`);
};
const opened = async () => { await page.waitForFunction(() => window.partcraft.part?.features?.some((f) => f.type === 'import') && window.partcraft.regen?.mesh?.indices?.length, null, { timeout: 90000 }); await built(); await page.waitForTimeout(300); return openedFacts(); };

const files = {};
try {
  console.log('\n== MW.1549 the part with three bodies (Exact Solids)');
  await addon(true);
  await h.open();
  await pc((t) => window.partcraft.openText(t, 'Three.partcraft.json'), await threeBoxes());
  await built();
  await page.waitForFunction(() => window.partcraft.regen?.bodies?.length === 3 && window.partcraft.regen.faceBody, null, { timeout: 120000 });
  ok(true, 'three bodies are built');
  await h.shot('mw1549-part');
  for (const cmd of ['export-step', 'export-step214', 'export-step203']) for (const faceted of ['', '-faceted']) for (const answer of ['one', 'each']) {
    const tag = cmd + faceted + ' ' + answer;
    const got = await exportStep(cmd + faceted, answer, tag.replace(/ /g, '-') + '.step');
    files[tag] = got.f;
    const t = got.text, p = products(t);
    if (answer === 'one') ok(p.length === 1 && p[0].join() === 'P-1001,Three' && formations(t).join() === 'C' && clearness(t).join() === '0.6', `${tag}: one product P-1001, revision C, one transparency 0.6 (${JSON.stringify(p)} ${formations(t)} ${clearness(t)})`);
    else ok(p.map((x) => x[1]).join() === 'Three,Base,Window,Cap' && p[0][0] === 'P-1001' && formations(t).join() === 'C,,,' && clearness(t).join() === '0.6' && /Each of the 3 bodies is its own product/.test(got.status), `${tag}: four products, the status says so (${p.map((x) => x[1])})`);
    if (cmd === 'export-step203') ok(/AP203 files carry no colors/.test(got.status), `${tag}: the status says see-through is on plain grey: ${got.status.slice(0, 160)}`);
  }
  await click('export-step');
  await page.waitForSelector(`${dlg} button[data-key="each"]`);
  ok(/A product for each body/.test(await page.textContent(dlg)), 'the question names both choices');
  await h.shot('mw1549-question');
  await page.click(`${dlg} button[data-key="cancel"]`);

  console.log('\n== MW.1549 the agent tool and a script');
  await pc(() => window.partcraft.control.configure({ enabled: true, groups: ['read', 'suggest', 'edit', 'save', 'export'] }));
  const d = await download(() => pc(async () => { const r = await window.partcraft.control.handle({ jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'part_export', arguments: { format: 'step', bodiesAsProducts: true } } }, 'fx', { name: 'Helper', version: '1' }); if (r.error || r.result.isError) throw new Error(JSON.stringify(r)); }), 'tool.step');
  ok(products(d.text).map((x) => x[1]).join() === 'Three,Base,Window,Cap' && products(d.text)[0][0] === 'P-1001' && clearness(d.text).join() === '0.6', 'part_export bodiesAsProducts writes the same products');
  await page.selectOption('[data-workspace]', 'script');
  await page.waitForSelector('[data-cs-panel]');
  await page.waitForTimeout(800);
  await page.fill('[data-cs-editor]', "n = save('out.step', struct('bodiesAsProducts', true));\ndisp(n)\n");
  await page.focus('[data-cs-editor]');
  const s = await download(() => page.keyboard.press('F5'), 'script.step');
  ok(products(s.text).map((x) => x[1]).join() === 'Three,Base,Window,Cap' && products(s.text)[0][0] === 'P-1001' && formations(s.text).join() === 'C,,,' && clearness(s.text).join() === '0.6', "save('out.step', bodiesAsProducts) writes the same products");
  await page.screenshot({ path: path.join(out, 'mw1549-script.png') });

  console.log('\n== MW.1549 File, Open of the files (mesh kernel)');
  await addon(false);
  for (const tag of ['export-step one', 'export-step214 one', 'export-step203 one', 'export-step each', 'export-step214 each', 'export-step203 each', 'export-step-faceted one', 'export-step-faceted each']) {
    await openFile(files[tag]);
    const f = await opened();
    ok(f.bodies.length === 3 && f.opacity.join() === '1,0.4,1' && f.fields['Part number'] === 'P-1001' && f.fields.Revision === 'C', `${tag}: three bodies, the second at 40 %, P-1001 and C (${JSON.stringify(f)})`);
    if (!tag.startsWith('export-step-faceted')) ok(f.bodies.join() === 'Base,Window,Cap', `${tag}: the bodies are named (${f.bodies})`);
    ok(f.clearDrawn > 0, `${tag}: one body is drawn see-through`);
    if (tag === 'export-step each') await h.shot('mw1549-opened');
  }
  await openFile(files['export-step each'], { as: 'assembly' });
  await page.waitForFunction(() => window.partcraft.asm && Object.keys(window.partcraft.asm.parts).length === 3, null, { timeout: 90000 });
  const asm = await pc(() => Object.values(window.partcraft.asm.parts).map((p) => [p.name, p.part.bodyInfo?.f0?.opacity ?? 1]));
  ok(JSON.stringify(asm) === '[["Base",1],["Window",0.4],["Cap",1]]', 'Open as assembly lists three parts, the clear one clear: ' + JSON.stringify(asm));
  await page.waitForTimeout(800);
  await h.shot('mw1549-as-assembly');

  console.log('\n== MW.1549 an assembly: numbers and revisions kept only in the parts');
  // an assembly part is built on the mesh kernel: the part with several bodies in it is one opened from a file
  await openFile(files['export-step one']);
  await opened();
  const rig = await pc(async () => {
    const DEV = '/assets/apps/partcraft/dev/';
    const [A, P, S] = [await import(DEV + 'assembly.js'), window.partcraft.P, window.partcraft.S];
    const fields = (nm, rev) => ({ fields: [{ id: 'u1', name: 'Part number', kind: 'text', value: nm }, { id: 'u2', name: 'Revision', kind: 'text', value: rev }] });
    const frame = JSON.parse(P.toJSON(window.partcraft.part)); frame.name = 'Frame'; frame.props = fields('F-1', 'A');
    const block = P.newPart('Block'); const sk = S.newSketch(); S.addRect(sk, [0, 0], [10, 10]); const f = P.addFeature(block, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk }); P.addFeature(block, 'extrude', { sketch: f.id, depth: 10 }); block.props = fields('B-2', 'B');
    const a = A.newAssembly('Rig');
    a.parts = { p1: { name: 'Frame', part: frame }, p2: { name: 'Block', part: JSON.parse(P.toJSON(block)) } };
    const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], far = I.slice(); far[13] = 40;
    a.instances = [{ id: 'i1', part: 'p1', name: 'Frame<1>', place: I }, { id: 'i2', part: 'p2', name: 'Block<1>', place: far }];
    a.seq = 10;
    return A.toJSON(a);
  });
  await h.open();
  await pc((t) => window.partcraft.openText(t, 'Rig.partcraft-asm.json'), rig);
  await page.waitForFunction(() => window.partcraft.asm && Object.keys(window.partcraft.asm.parts).every((id) => window.partcraft.asmBuilds.get(id)?.mesh?.indices?.length), null, { timeout: 120000 });
  await click('export-step');
  await page.waitForSelector(`${dlg} button[data-key="assembly"]`, { timeout: 60000 });
  const r = await download(() => page.click(`${dlg} button[data-key="assembly"]`), 'rig.step');
  ok(products(r.text).map((x) => x[0]).sort().join() === 'B-2,F-1,Rig' && formations(r.text).sort().join() === ',A,B' && clearness(r.text).join() === '0.6', `the assembly file: ${JSON.stringify(products(r.text))} ${formations(r.text)} ${clearness(r.text)}`);
  await openFile(r.f, { as: 'assembly' });
  await page.waitForFunction(() => window.partcraft.asm && Object.keys(window.partcraft.asm.parts).length === 2, null, { timeout: 90000 });
  const back = await pc(() => Object.values(window.partcraft.asm.parts).map((p) => [p.name, p.number, (p.part.props?.fields || []).map((f) => f.value).join('/'), Object.values(p.part.bodyInfo || {}).map((e) => e.opacity).join()]));
  ok(JSON.stringify(back) === '[["Frame","F-1","F-1/A","0.4"],["Block","B-2","B-2/B",""]]', 'Open as assembly brings numbers, revisions and the clear body back: ' + JSON.stringify(back));
  await page.waitForTimeout(800);
  await h.shot('mw1549-rig-back');
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join('; ') : ''));
} catch (e) { await h.failed(e); }
await h.finish();
