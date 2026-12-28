#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-mw1605-weld-std.mjs — 0.16 MW.1605 in the lab (https://getcadcraft.com/lab/partcraft, mesh kernel): a welding symbol standard
 * kept with each design. One welding symbol (fillet 5 arrow side, V other side, all around, tail) under As before, ISO and AWS; the
 * fields each way uses; PDF, DXF and SVG; a second drawing; an assembly; the assistant tool; save and reopen; a folder's policy.
 *   node tools/partcraft-test/browser-mw1605-weld-std.mjs [--state file] [--out dir]
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { startHarness, cliArgs } from './browser-harness.mjs';

const { state, out } = cliArgs();
const h = await startHarness({ state, out: process.argv.includes('--out') ? out : new URL('../../tmp/mw1605/', import.meta.url).pathname, exact: false });
const { page, ok, pc, built, shot, tool } = h;
page.setDefaultTimeout(90000);
/** --stage ui | export | more | asm | policy: one part of the check, so each run fits its time limit on a loaded server. */
const STAGE = process.argv.includes('--stage') ? process.argv[process.argv.indexOf('--stage') + 1] : 'ui';
const DIR = new URL('../../tmp/mw1605/', import.meta.url).pathname;
const noStamp = (t) => t.replace(/CCSTAMP1:[A-Za-z0-9+/=_-]+/g, '');   // the export stamp holds the time of saving
const wait = (ms = 200) => page.waitForTimeout(ms);
const step = (m) => console.log(`  .. ${Math.round(process.uptime())} s ${m}`);
const settled = async () => { await wait(200); await page.waitForFunction(() => window.partcraft.drawing?.sheet && window.partcraft.drawing.data && !window.partcraft.drawing.pending, null, { timeout: 30000 }); await wait(150); };
const download = async (fn) => { await built(); const [d] = await Promise.all([page.waitForEvent('download', { timeout: 150000 }), fn()]); const f = path.join(DIR, d.suggestedFilename()); await d.saveAs(f); return f; };
const toScreen = (x, y) => pc(([x, y]) => { const g = document.querySelector('[data-sheet] svg g').getScreenCTM(); const p = new DOMPoint(x, y).matrixTransform(g); return [p.x, p.y]; }, [x, y]);
const at = async (id, u, v) => { const s = await pc(([id, u, v]) => window.partcraft.drawing.sheet.maps[id].toSheet(u, v), [id, u, v]); const p = await toScreen(s[0], s[1]); await page.mouse.click(p[0], p[1]); await wait(200); };
const menu = async (cmd) => { await page.click('[data-annot-menu] > summary'); await page.click(`[data-annot-menu] [data-cmd="dr-${cmd}"]`); await wait(200); };
const words = () => page.evaluate(() => [...document.querySelectorAll('[data-sheet] svg text')].map((t) => t.textContent));
/** Dash pieces of the ISO dashed line on the composed sheet: level segments exactly 2 mm long. */
const dashes = () => pc(() => window.partcraft.drawing.sheet.strokes.flatMap((s) => s.segs).filter((g) => Math.abs(g[1] - g[3]) < 1e-9 && Math.abs(Math.abs(g[2] - g[0]) - 2) < 1e-6).length);
const unselect = async () => { if (await pc(() => !!(window.partcraft.drawing?.sel || window.partcraft.drawing?.tool))) { await page.focus('[data-sheet] svg'); await page.keyboard.press('Escape'); await wait(200); } };
const select = async (id) => { await unselect(); const b = await pc((id) => window.partcraft.drawing.sheet.notes.find((q) => q.id === id).box, id); const p = await toScreen((b[0] + b[2]) / 2, (b[1] + b[3]) / 2); await page.mouse.click(p[0], p[1]); await wait(200); if (!(await pc((id) => window.partcraft.drawing.sel === id, id))) await pc((id) => { window.partcraft.drawing.sel = id; }, id); };
const setStd = async (v) => { await unselect(); await page.selectOption('[data-props] [data-draw="weld-standard"]', v); await settled(); };
const std = () => pc(() => window.partcraft.part.weldStandard || '');
const fieldIn = async (name, v) => { const l = page.locator(`[data-props] [data-weld-field="${name}"]`).first(); await l.fill(v); await l.press('Enter'); await settled(); };
const svgFile = async (tag) => { await unselect(); const f = await download(() => page.click('[data-props] [data-sheet-format="svg"]')); const t = fs.readFileSync(f, 'utf8'); fs.writeFileSync(path.join(DIR, tag + '.svg'), t); return t; };
const dxfFile = async () => { await unselect(); return fs.readFileSync(await download(() => page.click('[data-props] [data-sheet-format="dxf"]')), 'latin1'); };
const pdfText = async () => { const f = await download(() => tool('dr-pdf')); return spawnSync('pdftotext', ['-layout', f, '-'], { encoding: 'utf8' }).stdout || ''; };
/** The lines and words of the welding symbol alone, as composed for the sheet. */
const symbol = () => pc(async () => { const G = await import('/assets/apps/partcraft/dev/gdt.js'); const d = window.partcraft.part.drawing, n = d.notes.find((q) => q.kind === 'weld'); const g = G.annotateWith(window.partcraft.part)(n, [0, 0]); return { segs: g.strokes[0].segs, texts: g.texts.map((t) => [t.text, t.y]), off: n.off }; });

/** A plate 100 x 50 x 20 whose drawing already holds the welding symbol (fillet 5, V other side, all around, tail), with `over` on top. */
const plate = (over = {}) => pc((over) => {
  const { P, S } = window.partcraft; const part = P.newPart('Plate');
  const a = S.newSketch(); S.addRect(a, [0, 0], [100, 50]);
  const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: a }); P.addFeature(part, 'extrude', { sketch: s1.id, depth: 20 });
  part.drawing = P.readDrawing({ notes: [{ id: 'g1', kind: 'weld', view: 'front', at: [0, 20], off: [12, 10], arrow: { type: 'fillet', size: '5', length: '', ...(over.arrow || {}) }, other: { type: 'v', size: '', length: '' }, around: true, field: false, tail: 'GMAW' }] });
  if (over.std) part.weldStandard = over.std;
  return P.toJSON(part);
}, over);
const openPlate = async (text) => {
  await pc((t) => { window.partcraft.openText(t, 'Plate.partcraft.json'); }, text); await wait(800);
  if (await page.locator('dialog[open] button[data-key="discard"]').count()) await page.click('dialog[open] button[data-key="discard"]');
  await built();
  if ((await pc(() => window.partcraft.mode)) !== 'drawing') await pc(() => window.partcraft.enterDrawing());
  await page.waitForFunction(() => window.partcraft.mode === 'drawing' && window.partcraft.drawing?.sheet, null, { timeout: 90000 }); await settled();
};

try {
  fs.mkdirSync(DIR, { recursive: true });
  step('stage ' + STAGE);
  if (STAGE === 'ui') {
    console.log('\n== as before: the symbol made with the mouse');
    await openPlate(await pc(() => { const { P, S } = window.partcraft; const part = P.newPart('Plate'); const a = S.newSketch(); S.addRect(a, [0, 0], [100, 50]); const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: a }); P.addFeature(part, 'extrude', { sketch: s1.id, depth: 20 }); return P.toJSON(part); }));
    await menu('weld'); await at('front', 0, 20); await settled();
    await page.locator('[data-props] [data-weld="other"]').selectOption('v'); await settled();
    await fieldIn('arrow-size', '5'); await fieldIn('tail', 'GMAW');
    const rec = await pc(() => window.partcraft.part.drawing.notes[0]);
    ok(rec.arrow.size === '5' && rec.other.type === 'v' && rec.tail === 'GMAW', 'the symbol: fillet 5, V other side, tail');
    ok(/as before/i.test(await page.locator('[data-weld-standard-line]').textContent()), 'the panel says which standard the design uses (as before)');
    ok((await page.locator('[data-props] [data-weld-field="arrow-pitch"]').count()) === 0 && (await page.locator('[data-props] [data-weld-field="dash"]').count()) === 0, 'as before: no extra fields');
    ok((await dashes()) === 0 && (await words()).includes('5') && !(await words()).includes('a5'), 'as before: no dashed line, "5"');

    console.log('\n== ISO');
    const depth = await pc(() => window.partcraft.undoDepth);
    await setStd('iso');
    ok((await std()) === 'iso' && (await pc(() => window.partcraft.undoDepth)) === depth + 1, 'ISO is set on the design in one undo step');
    ok((await dashes()) > 3 && (await words()).includes('a5'), 'ISO: a dashed line appears and the fillet reads a5');
    const g = await symbol(), ref = g.off[1];
    ok(g.segs.filter((s) => Math.min(s[1], s[3]) < ref - 4).length === 2 && g.segs.some((s) => Math.abs(Math.max(s[1], s[3]) - ref - 4) < 1e-6), 'ISO: the V hangs from the dashed line, the fillet stands on the continuous line');
    await select('g1');
    ok(/ISO/.test(await page.locator('[data-weld-standard-line]').textContent()), 'the panel names ISO');
    await fieldIn('arrow-count', '3'); await fieldIn('arrow-length', '20'); await fieldIn('arrow-pitch', '30');
    ok((await words()).includes('3 x 20 (30)'), 'ISO intermittent: 3 x 20 (30)');
    await page.locator('[data-props] select[data-weld-field="arrow-sizeKind"]').selectOption('z'); await settled();
    ok((await words()).includes('z5'), 'size as a leg: z5');
    await page.locator('[data-props] select[data-weld-field="arrow-sizeKind"]').selectOption('a'); await settled();
    await page.locator('[data-props] select[data-weld-field="dash"]').selectOption('above'); await settled();
    ok((await symbol()).segs.some((s) => Math.abs(s[1] - ref - 1.4) < 1e-6 && Math.abs(s[3] - ref - 1.4) < 1e-6), 'the dashed line can lie above');
    await page.locator('[data-props] select[data-weld-field="dash"]').selectOption('below'); await settled();
    await unselect(); await shot('iso-run');

    console.log('\n== AWS');
    await setStd('aws');
    ok((await dashes()) === 0 && (await words()).includes('5') && !(await words()).includes('a5') && (await words()).includes('20-30'), 'AWS: no dashed line, size without a letter, 20-30');
    const a = await symbol();
    ok(a.texts.find((t) => t[0] === '20-30')[1] < ref && a.segs.some((s) => Math.max(s[1], s[3]) > ref + 3), 'AWS: fillet below the line, V above');
    await select('g1');
    ok((await page.locator('[data-props] [data-weld-field="arrow-pitch"]').count()) === 1 && (await page.locator('[data-props] [data-weld-field="arrow-count"]').count()) === 0, 'AWS shows the pitch, not the count');
    await unselect(); await shot('aws');

    console.log('\n== ISO with the same fillet both sides');
    await setStd('iso'); await select('g1');
    await page.locator('[data-props] [data-weld="other"]').selectOption('fillet'); await settled();
    await fieldIn('other-size', '5'); await fieldIn('other-count', '3'); await fieldIn('other-length', '20'); await fieldIn('other-pitch', '30');
    ok((await dashes()) === 0, 'both sides alike: no dashed line');
    await unselect(); await shot('iso-symmetric');
    step('undo');
    await tool('undo'); await built(); await settled();
    await setStd('aws');
    await tool('undo'); await built(); await settled();
    ok((await std()) === 'iso', 'one Undo takes back the change of standard (' + (await std()) + ')');
  }

  if (STAGE === 'export') {
    console.log('\n== PDF, DXF and SVG under each');
    await openPlate(await plate());
    const before = await svgFile('before');
    ok(!/>a5</.test(before) && />5</.test(before), 'as before: the SVG says 5');
    await setStd('iso'); await setStd('');
    ok(noStamp(await svgFile('again')) === noStamp(before), 'back to as before: the SVG equals the one saved before the first edit');
    await openPlate(await plate({ std: 'iso', arrow: { length: '20', count: '3', pitch: '30' } }));
    const isoSvg = await svgFile('iso'), isoDxf = await dxfFile(), isoPdf = await pdfText();
    ok(/>a5</.test(isoSvg) && isoSvg.includes('3 x 20 (30)'), 'SVG under ISO has a5 and 3 x 20 (30)');
    ok(isoDxf.includes('a5') && isoDxf.includes('3 x 20 (30)'), 'DXF under ISO has the same words');
    ok(/a5/.test(isoPdf) && /3 x 20 \(30\)/.test(isoPdf) && /GMAW/.test(isoPdf), 'PDF under ISO has the same words');
    await setStd('aws');
    const awsSvg = await svgFile('aws'), awsDxf = await dxfFile(), awsPdf = await pdfText();
    ok(awsSvg.includes('20-30') && !/>a5</.test(awsSvg) && awsDxf.includes('20-30') && /20-30/.test(awsPdf) && !/a5/.test(awsPdf), 'SVG, DXF and PDF under AWS have 20-30 and no letter');
  }

  if (STAGE === 'more') {
    console.log('\n== a second drawing of the design');
    await openPlate(await plate({ std: 'iso' }));
    await unselect();
    await page.click('[data-props] [data-drawing-new]'); await settled();
    ok((await pc(() => window.partcraft.part.drawingSet?.list.length)) === 2 && (await page.inputValue('[data-props] [data-draw="weld-standard"]')) === 'iso', 'the second drawing shows the same setting');
    await menu('weld'); await at('front', 0, 20); await settled();
    await fieldIn('arrow-size', '7');
    ok((await words()).includes('a7') && (await dashes()) > 3, 'and its symbol is drawn the ISO way');

    console.log('\n== the assistant');
    const call = (name, args = {}) => pc(async ([name, args]) => {
      const r = await window.partcraft.control.handle({ jsonrpc: '2.0', id: Math.floor(performance.now() * 1000), method: 'tools/call', params: { name, arguments: args } }, 'fx', { name: 'Helper', version: '1' });
      return r.error ? { isError: true, text: r.error.message } : { isError: !!r.result.isError, text: r.result.content.map((c) => c.text).join('\n'), data: r.result.structuredContent };
    }, [name, args]);
    await pc(() => window.partcraft.control.configure({ enabled: true, groups: ['read', 'suggest', 'edit', 'save', 'export'] }));
    let r = await call('drawing_sheet_set', { weld_standard: 'aws' }); await settled();
    ok(!r.isError && (await std()) === 'aws', 'drawing_sheet_set sets AWS: ' + r.text.slice(0, 160));
    r = await call('drawing_sheet_set', { weld_standard: 'iso' }); await settled();
    const d = await call('drawing_describe');
    ok(!r.isError && d.data?.weldStandard === 'iso' && d.data.symbols.some((s) => s.kind === 'weld' && s.arrow?.size === '7'), 'it sets ISO and reads it back with the sides: ' + d.text.slice(0, 120));

    console.log('\n== save and reopen');
    const saved = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
    const j = JSON.parse(saved);
    ok(j.weldStandard === 'iso' && j.version === 230, 'the file holds the standard and the new version ' + j.version);
    await openPlate(saved);
    ok((await std()) === 'iso' && (await words()).some((w) => /^a[57]$/.test(w)), 'reopened: still ISO');
    await openPlate(JSON.stringify({ ...j, weldStandard: undefined, version: 173 }));
    ok((await std()) === '' && (await dashes()) === 0, 'a design with no standard opens and draws as before');
  }

  if (STAGE === 'asm') {
    console.log('\n== an assembly drawing');
    const asmText = await pc(() => {
      const { P, S, A } = window.partcraft;
      const part = P.newPart('Base'), sk = S.newSketch(); S.addRect(sk, [0, 0], [80, 60]);
      const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }); P.addFeature(part, 'extrude', { sketch: s.id, depth: 10 });
      const asm = A.newAssembly('Frame'); A.insertPart(asm, part); return A.toJSON(asm);
    });
    await pc((t) => { window.partcraft.openText(t, 'Frame.partcraft-asm.json'); }, asmText); await wait(800);
    if (await page.locator('dialog[open] button[data-key="discard"]').count()) await page.click('dialog[open] button[data-key="discard"]');
    await pc(() => window.partcraft.asmBuilt()); await wait(500);
    await pc(() => window.partcraft.enterDrawing());
    await page.waitForFunction(() => window.partcraft.asmSheet && window.partcraft.drawing?.sheet, null, { timeout: 90000 }); await settled();
    await menu('weld');
    const pt = await pc(() => { const m = window.partcraft.drawing.sheet.maps.front; return [m.x + m.w / 2, m.y + m.h]; });
    const sp = await toScreen(pt[0], pt[1]); await page.mouse.click(sp[0], sp[1]); await settled();
    await setStd('iso');
    ok((await pc(() => window.partcraft.asm.weldStandard)) === 'iso', 'the assembly keeps its own standard');
    const nAsm = await pc(() => window.partcraft.asm.drawing.notes.length);
    ok(nAsm === 1 && (await dashes()) > 3, 'its welding symbol is drawn the ISO way (' + nAsm + ')');
    const asmSaved = JSON.parse(await pc(() => window.partcraft.asmText()));
    ok(asmSaved.weldStandard === 'iso' && asmSaved.version === 41, 'saved in the assembly file (version ' + asmSaved.version + ')');
    await shot('asm');
    await unselect(); await tool('undo'); await settled();
    ok(!(await pc(() => window.partcraft.asm.weldStandard)) && (await dashes()) === 0, 'Undo takes it off');
  }

  if (STAGE === 'policy') {
    console.log('\n== a project folder whose policy requires AWS');
    await page.evaluate(async () => {
      const { memoryFs, browserFs } = await import('/assets/apps/partcraft/dev/vault/vault-fs.js');
      const { initVault } = await import('/assets/apps/partcraft/dev/vault/vault.js');
      const root = await navigator.storage.getDirectory();
      await root.removeEntry('WeldJob', { recursive: true }).catch(() => {});
      const dir = await root.getDirectoryHandle('WeldJob', { create: true });
      window.showDirectoryPicker = async () => dir;
      window.__dir = dir;
      const Pt = window.partcraft.P, m = memoryFs(), pin = Pt.newPart('Pin');
      pin.weldStandard = 'iso';
      await m.write('Pin.partcraft.json', new TextEncoder().encode(Pt.toJSON(pin)));
      const v = (await initVault(m, { name: 'WeldJob' }, { user: 'Ana', machine: 'WS1' })).vault;
      await v.add('Pin.partcraft.json');
      const fsx = browserFs(dir);
      for (const [p, f] of m.files) await fsx.write(p, f.bytes);
      await fsx.write('partcraft-policy.json', new TextEncoder().encode(JSON.stringify({ app: 'PartCraft', kind: 'design-policy', version: 1, mode: 'required', by: 'Ana', at: '2026-12-25T00:00:00Z', defaults: { v: 1, weldStandard: 'aws' } })));
    });
    const P = '[data-vault-panel]';
    const openDocs = async () => { await page.evaluate(() => window.partcraft.run('documents')); await page.locator(P).waitFor(); await wait(400); };
    await openDocs();
    await page.locator(P + ' [data-vault-pick], ' + P + ' .cc-vault-folder button').first().click(); await wait(1200);
    await page.keyboard.press('Escape'); await wait(400);
    await page.evaluate(() => window.partcraft.selectFeature(null)); await wait(3000);
    ok(/required policy/.test(await page.locator('[data-policy-line]').textContent()), 'the folder has a required policy');
    await page.click('.pc-tools [data-cmd="new"]'); await wait(600);
    if (await page.locator('dialog[open] button[data-key="discard"]').count()) await page.click('dialog[open] button[data-key="discard"]');
    await built(); await wait(500);
    ok((await std()) === 'aws', 'a new design there starts with AWS (' + (await std()) + ')');
    await openDocs();
    const row = page.locator(P + ' .cc-vault-row', { hasText: 'Pin' });
    if (!(await row.locator('[data-vault-act="open"]').count())) await row.locator('.cc-vault-name').click();
    await row.locator('[data-vault-act="open"]').click(); await wait(2000);
    if (await page.locator('dialog[open] button[data-key="discard"]').count()) await page.click('dialog[open] button[data-key="discard"]');
    await built(); await wait(3000);
    const notice = () => page.evaluate(() => { const n = document.querySelector('[data-policy-notice]'); return n && !n.hidden ? n.textContent : ''; });
    ok((await std()) === 'iso' && /Welding symbols: ISO, the policy asks for AWS/.test(await notice()), 'the check names the design that differs: ' + (await notice()));
    await shot('policy');
    await page.locator('[data-policy-notice-apply]').click(); await built(); await wait(1000);
    ok((await std()) === 'aws', 'Apply policy makes it AWS');
  }
} catch (err) { await h.failed(err); }
ok(h.problems.filter((p) => !/429/.test(p)).length === 0, 'no console errors: ' + h.problems.slice(0, 3).join(' | '));
await h.finish();
