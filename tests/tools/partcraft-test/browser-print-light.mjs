#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-print-light.mjs — 0.16 MW.1640 on the page (/lab/partcraft): Use less filament. A bracket with two insert holes and a snap
 * clip: the button on the print stage card, the window's places, Work it out, Apply (card, 3D, the G-code, the 3MF read back),
 * reopen, turned on the bed, a picked face, Put it back, undo, the assistant tools.
 *   node tools/partcraft-test/browser-print-light.mjs [--state <file>] [--out <dir>]      (as root)
 */
import fs from 'node:fs';
import path from 'node:path';
import { startHarness, cliArgs } from './browser-harness.mjs';

const { state, out } = cliArgs();
const h = await startHarness({ state, out });
const { page, ok, pc, built } = h;
page.setDefaultTimeout(90000);
const OUT = path.join(out, 'print-light');
fs.mkdirSync(OUT, { recursive: true });
await h.ctx.addInitScript(() => { try { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); if (p.off) delete p.off.print3d; localStorage.setItem(k, JSON.stringify(p)); } catch { /* no storage */ } });

await h.open();

const TAB = '[data-rtab="addon-print3d-stage"]';
const openStage = async () => {
  await page.click('[data-addon-tool="print3d:stage"]');
  await page.waitForSelector(TAB + '[aria-selected="true"]', { timeout: 90000 });
  await page.waitForFunction(() => window.ccPartcraftPrint && document.querySelector('[data-print-stage]'), null, { timeout: 90000 });
  await page.waitForTimeout(500);
};
const load = async (json, name) => { await pc(([t, n]) => window.partcraft.openText(t, n), [json, name]); await built(); await page.waitForTimeout(1500); };
const state_ = () => pc(() => { const s = window.ccPartcraftPrint, j = s.panel.light.job(); return { walls: j.walls, infill: j.infill, own: s.panel.light.ownWalls(), regions: s.panel.light.extras().regions, record: window.partcraft.part.printChoice?.light || null, status: s.light.status() }; });
const download = async (selector, name) => {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), page.click(selector)]);
  const file = path.join(OUT, name);
  await dl.saveAs(file);
  return fs.readFileSync(file);
};
const unzip = (buf) => {
  const parts = {};
  let o = 0;
  while (o + 30 <= buf.length && buf.readUInt32LE(o) === 0x04034b50) {
    const n = buf.readUInt16LE(o + 26), e = buf.readUInt16LE(o + 28), size = buf.readUInt32LE(o + 18);
    parts[buf.toString('utf8', o + 30, o + 30 + n)] = buf.toString('utf8', o + 30 + n + e, o + 30 + n + e + size);
    o += 30 + n + e + size;
  }
  return parts;
};
/** The grams Preview layers reports: the slice the G-code is written from. */
const gcodeFilament = async () => {
  const text = (await download('[data-ps-save]', 'plate-' + Date.now() + '.gcode')).toString('utf8');
  let e = 0;
  for (const l of text.split('\n')) { const m = /^G1 [^;]*E(-?[\d.]+)/.exec(l); if (m) e += Number(m[1]); }
  return e;
};

try {
  const made = await pc(() => {
    const { P, S } = window.partcraft;
    const p = P.newPart('Bracket');
    const a = S.newSketch(); S.addRect(a, [0, 0], [70, 45]);
    const s1 = P.addFeature(p, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: a });
    const ex = P.addFeature(p, 'extrude', { sketch: s1.id, depth: 14 });
    const hk = S.newSketch(); S.addPoint(hk, 12, 12); S.addPoint(hk, 12, 33);
    const hs = P.addFeature(p, 'sketch', { plane: { kind: 'face', feature: ex.id, face: 'end' }, sketch: hk });
    P.addFeature(p, 'hole', { sketch: hs.id, kind: 'insert', size: 'M3', d: 4, depth: 6, through: false });
    P.addFeature(p, 'hardware', { kind: 'clip', plane: { kind: 'face', feature: ex.id, face: 'end' }, at: [50, -22], op: 'add' });
    const o = P.newPart('Block'); const b = S.newSketch(); S.addRect(b, [0, 0], [30, 30]);
    const s2 = P.addFeature(o, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: b }); P.addFeature(o, 'extrude', { sketch: s2.id, depth: 10 });
    return { bracket: JSON.stringify(p), block: JSON.stringify(o) };
  });
  await load(made.bracket, 'Bracket.partcraft.json');
  ok(await pc(() => [...window.partcraft.regen.results.values()].every((r) => r.status !== 'error')), 'the bracket builds');
  await openStage();
  await pc(() => { window.ccPartcraftPrint.panel.light.setJob({ walls: 3, infill: 40 }); });
  ok(await page.locator('[data-ps-light]').count() === 1, 'the card has Use less filament');
  const first = await gcodeFilament();
  const PART = process.env.PL_PART || '';

  if (PART === '3') {
    // an assembly of two copies of the bracket: each copy's places, on its own body
    await h.tool('asm-new');
    await pc(() => window.partcraft.asmBuilt());
    for (let i = 0; i < 2; i++) { await h.tool('asm-insert-copy'); await pc(() => window.partcraft.asmBuilt()); await page.waitForTimeout(500); }
    await openStage();
    const got = await pc(() => { const s = window.ccPartcraftPrint, n = s.stage.objects().length; const p = s.light.places(); const r = s.light.apply(); return { n, places: p.map((q) => q.what + '@' + q.body), ok: r.ok, why: r.why, regions: r.plan?.regions.length, kept: window.partcraft.asm.print?.choice?.light?.after || null }; });
    ok(got.n >= 1 && got.places.length >= got.n * 3 && got.ok && got.regions >= got.n && !!got.kept, 'assembly: places for every copy, applied and kept: ' + JSON.stringify(got));
    const back = await pc(() => { window.ccPartcraftPrint.light.putBack(); return [window.ccPartcraftPrint.panel.light.job().infill, window.partcraft.asm.print?.choice?.light || null]; });
    ok(back[0] === 40 && back[1] === null, 'assembly: Put it back');
  }
  if (PART !== '2' && PART !== '3') {
  await page.click('[data-ps-light]');
  await page.waitForSelector('[data-pl-dialog]');
  const whats = await page.$$eval('[data-pl-places] li', (l) => l.map((e) => e.dataset.plWhat + '|' + e.textContent));
  ok(whats.filter((w) => w.startsWith('screw|')).length === 2 && whats.some((w) => w.startsWith('clip|')), 'the window lists the two insert holes and the clip: ' + whats.join(' ; '));
  await page.click('[data-pl-work]');
  await page.waitForSelector('[data-pl-saving]', { timeout: 120000 });
  const sv = await page.$eval('[data-pl-saving]', (e) => ({ before: Number(e.dataset.plBefore), after: Number(e.dataset.plAfter), text: e.parentElement.textContent }));
  ok(sv.after < sv.before * 0.95, 'Work it out: ' + sv.before + ' g → ' + sv.after + ' g · ' + sv.text.replace(/\s+/g, ' '));
  await page.screenshot({ path: path.join(OUT, '01-window.png') });
  const unchanged = await state_();
  ok(unchanged.infill === 40 && !unchanged.record && unchanged.regions.length === 0, 'Work it out changes nothing');
  await page.click('[data-pl-apply]');
  await page.waitForSelector('[data-ps-light-line]');
  let s = await state_();
  ok(s.walls === 2 && s.infill === 10 && s.regions.length >= 2 && s.regions.every((r) => r.walls === 3 && r.infill === 40 && r.light), 'Apply: 2 walls, 10 %, regions keep 3 walls 40 %: ' + s.regions.length);
  ok(await page.inputValue('[data-ps-infill]') === '10', 'the settings show the lower infill');
  const lines = await pc(() => { const g = window.partcraft.view.overlays.get('print-stage'); return g.children.filter((c) => c.isLineSegments && c.material.color.getHex() === 0x1e48c8).length; });
  ok(lines === s.regions.length, 'the regions are drawn in 3D: ' + lines);
  await page.screenshot({ path: path.join(OUT, '02-applied.png') });
  const lighter = await gcodeFilament();
  ok(lighter < first * 0.95, 'the saved G-code lays less filament: ' + first.toFixed(0) + ' mm → ' + lighter.toFixed(0) + ' mm');
  const z = unzip(await download('[data-ps-save3mf]', 'lighter.3mf'));
  const mods = (z['Metadata/Slic3r_PE_model.config'] || '') + (z['Metadata/model_settings.config'] || '');
  ok((mods.match(/ParameterModifier|modifier_part/g) || []).length >= s.regions.length && /"perimeters" value="3"|"wall_loops" value="3"/.test(mods) && /40%/.test(mods), 'the 3MF read back holds the regions at 3 walls, 40 %: ' + Object.keys(z).join(', '));

  // kept with the part: saved, another part opened, the part opened again
  const saved = await pc(() => JSON.stringify(window.partcraft.part));
  await load(made.block, 'Block.partcraft.json');
  s = await state_();
  ok(s.infill === 40 && s.own === 3 && !s.record && s.regions.length === 0, 'another part: the person\'s own settings, no regions: ' + s.walls + ' ' + s.infill);
  await load(saved, 'Bracket.partcraft.json');
  s = await state_();
  ok(s.infill === 10 && s.walls === 2 && s.regions.length >= 2 && !!s.record, 'saved and reopened: lighter settings and regions are back');

  // turned on the bed
  await pc(() => { const st = window.ccPartcraftPrint.stage; st.rotate(st.objects()[0].id, 90); window.ccPartcraftPrint.draw(); });
  ok(await page.locator('[data-ps-light-stale]').count() === 1, 'turned on the bed: the card says out of date');
  const oldBoxes = JSON.stringify(s.regions);
  await page.click('[data-ps-light-again]');
  await page.waitForTimeout(600);
  s = await state_();
  ok(await page.locator('[data-ps-light-stale]').count() === 0 && JSON.stringify(s.regions) !== oldBoxes && s.record.before.infill === 40, 'worked out again: the regions followed');

  } else if (PART === '2') {
  await pc(() => { window.ccPartcraftPrint.light.apply(); });
  await page.waitForTimeout(800);
  }
  if (PART !== '1' && PART !== '3') {
  let s = await state_();
  // a place of my own: a face picked on the bed
  await page.click('[data-ps-light]');
  await page.waitForSelector('[data-pl-dialog]');
  const n0 = await page.locator('[data-pl-places] li').count();
  await page.click('[data-pl-add]');
  const at = await pc(() => {
    const view = window.partcraft.view, o = window.ccPartcraftPrint.stage.objects()[0], r = view.canvas.getBoundingClientRect();
    const g = view.overlays.get('print-stage'), mesh = g.children.find((c) => c.userData.stageId === o.id);
    // the middle of a triangle of the part, seen on the canvas
    const a = mesh.geometry.getAttribute('position'), V = mesh.position.constructor;
    for (let i = 0; i + 2 < a.count; i += 3) {
      const v = new V((a.getX(i) + a.getX(i + 1) + a.getX(i + 2)) / 3, (a.getY(i) + a.getY(i + 1) + a.getY(i + 2)) / 3, (a.getZ(i) + a.getZ(i + 1) + a.getZ(i + 2)) / 3).project(view.camera);
      const x = r.left + (v.x + 1) / 2 * r.width, y = r.top + (1 - v.y) / 2 * r.height;
      if (document.elementFromPoint(x, y) === view.canvas && view.ray(x, y).intersectObject(mesh, false).length) return [x, y];
    }
    return { r: [r.left, r.top, r.width, r.height], n: a.count };
  });
  ok(Array.isArray(at), 'a face of the part is in view' + (Array.isArray(at) ? '' : ': ' + JSON.stringify(at)));
  if (Array.isArray(at)) {
    await page.mouse.click(at[0], at[1]);
    await page.waitForSelector('[data-pl-dialog]', { timeout: 10000 });
    const own = await page.$$eval('[data-pl-places] li', (l) => l.map((e) => e.dataset.plWhat));
    ok(own.length === n0 + 1 && own.includes('own'), 'Add a place: the picked face joins the list: ' + own.join());
  }
  if (await page.locator('[data-pl-dialog]').count() === 0) await page.click('[data-ps-light]');
  await page.click('[data-pl-apply]');
  s = await state_();
  ok(s.record?.picks.length === 1, 'the picked place is kept with the part');

  await page.click('[data-ps-light-back]');
  await page.waitForTimeout(500);
  s = await state_();
  ok(s.infill === 40 && s.own === 3 && !s.record && s.regions.length === 0, 'Put it back: 3 walls, 40 %, no regions');
  await pc(() => { const st = window.ccPartcraftPrint.stage; st.rotate(st.objects()[0].id, -90); window.ccPartcraftPrint.draw(); });
  const back = await gcodeFilament();
  ok(Math.abs(back - first) < first * 0.01, 'the G-code is back to the first figure: ' + back.toFixed(0) + ' mm');

  // vase mode refuses
  await page.check('[data-ps-vase]');
  await page.click('[data-ps-light]');
  await page.waitForTimeout(500);
  ok(await page.locator('[data-pl-dialog]').count() === 0 && /Vase mode/.test(await page.textContent('[data-ps-pc-note]')), 'vase mode: refused with the reason');
  await page.uncheck('[data-ps-vase]');

  // the assistant tools, without the window
  const tools = await pc(async () => {
    const { PRINT_TOOL_DEFS } = await import('/assets/apps/partcraft/dev/print-tools.js');
    const ctx = { part: () => window.partcraft.part, light: () => window.ccPartPrint.light() };
    const run = (n, a) => PRINT_TOOL_DEFS.find((d) => d.name === n).exec(ctx, a);
    const planned = await run('print_light_plan', { level: 'lighter' });
    const applied = await run('print_light_apply', { level: 'lighter' });
    const after = window.ccPartcraftPrint.panel.light.job().infill;
    const undone = await run('print_light_undo', {});
    return { planned: [planned.places.length, planned.before.grams, planned.after.grams, planned.infill], after, undone: undone.restored, back: window.ccPartcraftPrint.panel.light.job().infill, applied: applied.applied };
  });
  ok(tools.planned[0] >= 3 && tools.planned[2] < tools.planned[1] && tools.after === 5 && tools.undone && tools.back === 40, 'assistant tools: plan, apply, undo: ' + JSON.stringify(tools));
  }
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join('; ') : ''));
} catch (e) { await h.failed(e); }
await h.finish();
