#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-print-study.mjs — 0.16 MW.1800 on the page (/lab/partcraft): Infill from study. A bracket with a filleted root, a load on
 * a boss half way along and an unloaded tip: the button, no study, Solve now from the window, the boxes, a typed level, Accept
 * beside a hand-made region, undo in one step, both 3MF families read back, out of date after a turn, Put back, kept on reopen,
 * a heat study and vase mode refused, the assistant tool.
 *   node tools/partcraft-test/browser-print-study.mjs [--state <file>] [--out <dir>]      (as root)
 */
import fs from 'node:fs';
import path from 'node:path';
import { startHarness, cliArgs } from './browser-harness.mjs';

const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
const { page, ok, pc, built } = h;
page.setDefaultTimeout(60000);
const OUT = path.join(out, 'print-study');
fs.mkdirSync(OUT, { recursive: true });
await h.ctx.addInitScript(() => { try { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); if (p.off) delete p.off.print3d; localStorage.setItem(k, JSON.stringify(p)); } catch { /* no storage */ } });
await h.open();

const TAB = '[data-rtab="addon-print3d-stage"]';
const openStage = async () => {
  await page.click('[data-addon-tool="print3d:stage"]');
  await page.waitForSelector(TAB + '[aria-selected="true"]');
  await page.waitForFunction(() => window.ccPartcraftPrint && document.querySelector('[data-print-stage]'));
  await page.waitForTimeout(600);
};
const extras = () => pc(() => window.ccPartcraftPrint.panel.light.extras().regions);
const download = async (selector, name) => {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click(selector)]);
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
const openWindow = async () => { await page.click('[data-ps-study]'); await page.waitForSelector('[data-pst-dialog]'); };
const planned = async () => { await page.waitForSelector('[data-pst-table]', { timeout: 120000 }); return JSON.parse(await page.getAttribute('[data-pst-regions]', 'data-pst-regions')); };
const typed = async (sel, v) => { await page.fill(sel, String(v)); await page.press(sel, 'Tab'); await page.waitForTimeout(200); };

try {
  const json = await pc(() => {
    const { P, S } = window.partcraft;
    const p = P.newPart('Bracket');
    const a = S.newSketch();
    // a wall plate, an arm with a filleted root, a boss half way, and a free tip beyond it
    const pts = [[0, -30], [8, -30], [8, -10]];
    for (let i = 1; i < 6; i++) { const g = Math.PI - (i / 6) * Math.PI / 2; pts.push([18 + 10 * Math.cos(g), -10 + 10 * Math.sin(g)]); }
    pts.push([18, 0], [120, 0], [120, 8], [65, 8], [65, 14], [55, 14], [55, 8], [0, 8]);
    const ids = pts.map((q) => S.addPoint(a, q[0], q[1]));
    const addLine = S.addLine;
    ids.forEach((id, i) => addLine(a, id.id ?? id, ids[(i + 1) % ids.length].id ?? ids[(i + 1) % ids.length]));
    const s1 = P.addFeature(p, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: a });
    P.addFeature(p, 'extrude', { sketch: s1.id, depth: 20 });
    return JSON.stringify(p);
  });
  await pc(([t]) => window.partcraft.openText(t, 'Bracket.partcraft.json'), [json]); await built(); await page.waitForTimeout(1500);
  const faces = await pc(() => (window.partcraft.regen.faces || []).map((f) => ({ name: f.name, at: f.at, n: f.n || null })));
  ok(await pc(() => [...window.partcraft.regen.results.values()].every((r) => r.status !== 'error')) && faces.length > 8, 'the bracket builds (' + faces.length + ' faces)');
  await openStage();
  ok(await page.locator('[data-ps-study]').count() === 1 && await page.locator('[data-ps-study-here]').count() === 1, 'the card has Infill from study, by Use less filament and by Add a box region');
  ok((await page.textContent('[data-ps-study]')) === 'Infill from study' && (await page.textContent('[data-ps-study-here]')) === 'Infill from study', 'both buttons read Infill from study');
  await openWindow();
  ok(await page.locator('[data-pst-state="nostudy"]').count() === 1 && await page.locator('[data-pst-open-sim]').count() === 1, 'no study: said in words, with Open Simulation');
  await page.click('[data-pst-cancel]');

  const wall = faces.find((f) => f.n && f.n[0] < -0.99 && Math.abs(f.at[0]) < 0.01), boss = faces.find((f) => f.n && f.n[1] > 0.99 && Math.abs(f.at[1] - 14) < 0.01);
  ok(!!wall && !!boss, 'the wall face and the top of the boss are found');
  await pc(([w, b]) => {
    window.partcraft.host.setStudy('simulation', { v: 1, kind: 'static', material: 'steel', h: 4, elem: 'h8i', mesher: 'tet', modes: 4, seq: 2, constraints: [{ id: 'c1', type: 'fixed', faces: [{ name: w.name, at: w.at }] }], loads: [{ id: 'l2', type: 'force', faces: [{ name: b.name, at: b.at }], total: 900, dir: [0, -1, 0] }] }, 'study');
  }, [wall, boss]);
  await page.waitForTimeout(800);
  await openStage();
  await openWindow();
  ok(await page.locator('[data-pst-state="unsolved"]').count() === 1, 'not solved yet: offered to solve');
  await page.click('[data-pst-solve]');
  let boxes = await planned();
  const bed = await pc(() => { const o = window.ccPartcraftPrint.stage.objects()[0]; return { min: o.min, max: o.max }; });
  const reach = (r) => r.x + r.w / 2 - bed.min[0];
  const peak = Number(await page.getAttribute('[data-pst-peak]', 'data-pst-peak'));
  ok(boxes.length >= 1 && boxes.every((r) => reach(r) < 75) && boxes.some((r) => r.x - r.w / 2 - bed.min[0] < 25), `solved from the window: ${boxes.length} boxes near the wall and the fillet, none in the free tip (farthest ${Math.max(...boxes.map(reach)).toFixed(1)} of ${(bed.max[0] - bed.min[0]).toFixed(0)} mm; peak ${(peak * 100).toFixed(0)} % of yield)`);
  ok(await page.locator('[data-pst-level]').count() === 3 && /solid material/.test(await page.textContent('[data-pst-dialog]')), 'three levels in the table; the window says the study assumes solid material');
  const seen = await page.textContent('[data-pst-dialog]');
  ok(!/null|undefined|mw1800\./.test(seen) && await page.locator('[data-pst-dialog]:modal').count() === 0, 'no stray words; the window is not modal, so the view stays usable');
  await h.shot('print-study-window');
  const before = JSON.stringify(boxes);
  await typed('[data-pst-share="0"]', 8);
  boxes = await planned();
  ok(JSON.stringify(boxes) !== before, 'changing a threshold changes the boxes (' + boxes.length + ')');
  await typed('[data-pst-infill="0"]', 35);
  boxes = await planned();
  await page.click('[data-pst-cancel]');
  ok((await extras()).length === 0, 'Cancel adds nothing');

  await page.click('[data-ps-region-add]');
  await page.waitForTimeout(400);
  const own = (await extras()).length;
  await openWindow();
  await typed('[data-pst-share="0"]', 8); await typed('[data-pst-infill="0"]', 35);
  boxes = await planned();
  await page.click('[data-pst-accept]');
  await page.waitForTimeout(600);
  const after = await extras();
  ok(own === 1 && after.length === 1 + boxes.length && after.filter((r) => r.study).length === boxes.length && await page.locator('[data-ps-region]').count() === after.length, `Accept: ${boxes.length} regions in the list beside the hand-made one`);
  ok(/Regions from the stress study/.test(await page.textContent('[data-ps-study-line]')) && !/mw1800/.test(await page.textContent('[data-ps-partcraft]')) && await page.locator('[data-ps-study-stale]').count() === 0, 'the card says what they came from; not out of date');
  await page.click('[data-ps-undo]'); await page.waitForTimeout(500);
  const undone = (await extras()).length;
  await page.click('[data-ps-redo]'); await page.waitForTimeout(500);
  ok(undone === 1 && (await extras()).length === after.length, 'one undo step takes them all away, redo brings them back');

  const want = boxes.map((r) => r.infill + '%').sort();
  const rp = unzip(await download('[data-ps-save3mf]', 'study-prusa.3mf'));
  const cfg = rp['Metadata/Slic3r_PE_model.config'] || '';
  const dens = [...cfg.matchAll(/key="fill_density" value="([^"]+)"/g)].map((m) => m[1]);
  ok((cfg.match(/ParameterModifier/g) || []).length === after.length && want.every((d) => dens.includes(d)), '3MF, PrusaSlicer family: every box is a modifier with its density (' + dens.join(', ') + ')');
  const studyOrder = dens.slice(0, boxes.length).map(parseFloat);
  ok(studyOrder.every((v, i) => !i || v >= studyOrder[i - 1]), 'in the file the study boxes go weakest first, so the strongest wins where they overlap');
  await page.selectOption('[data-ps-family]', 'orca');
  const ro = unzip(await download('[data-ps-save3mf]', 'study-orca.3mf'));
  const ocfg = ro['Metadata/model_settings.config'] || '';
  const odens = [...ocfg.matchAll(/key="sparse_infill_density" value="([^"]+)"/g)].map((m) => m[1]);
  ok((ocfg.match(/modifier_part/g) || []).length === after.length && want.every((d) => odens.includes(d)), '3MF, OrcaSlicer and Bambu family: the same (' + odens.join(', ') + ')');

  const kept = await pc(() => window.partcraft.host.P.toJSON(window.partcraft.part));
  await pc(([t]) => window.partcraft.openText(t, 'Bracket2.partcraft.json'), [kept]); await built(); await page.waitForTimeout(1500);
  await openStage();
  ok((await extras()).filter((r) => r.study).length === boxes.length, 'reopened: the regions and their mark are kept');
  await pc(() => { const s = window.ccPartcraftPrint; s.stage.rotate(s.stage.objects()[0].id, 90); });
  await page.click('[data-ps-refresh]'); await page.waitForTimeout(800);
  ok(await page.locator('[data-ps-study-stale]').count() === 1, 'turned on the bed: shown as out of date');
  await page.click('[data-ps-study-back]'); await page.waitForTimeout(600);
  const left = await extras();
  ok(left.length === 1 && !left[0].study && left[0].infill === 60, 'Put back removes only the study regions; the hand-made one stays');

  // the assistant tool: solve (the reopened part has no result), plan, apply, put back
  const tool = await pc(async () => {
    const { PRINT_TOOL_DEFS } = await import('/assets/apps/partcraft/dev/print-tools.js');
    const def = PRINT_TOOL_DEFS.find((d) => d.name === 'print_infill_from_study'), ctx = { study: () => window.ccPartPrint.study() };
    const plan = await def.exec(ctx, { solve: true });
    const applied = await def.exec(ctx, { apply: true });
    const back = await def.exec(ctx, { put_back: true });
    return { plan: plan.regions.length, levels: plan.levels.length, applied: applied.regions.length, back: back.restored };
  });
  ok(tool.plan >= 1 && tool.levels === 3 && tool.applied === tool.plan && tool.back === true && (await extras()).length === 1, 'the assistant tool solves, plans, applies and puts back: ' + JSON.stringify(tool));

  await pc(() => { window.ccPartcraftPrint.panel.light.setExtras({ vase: true }); });
  await page.waitForTimeout(300);
  await page.click('[data-ps-study]'); await page.waitForTimeout(500);
  ok(await page.locator('[data-pst-dialog]').count() === 0 && /Vase mode prints one wall/.test(await page.textContent('[data-ps-pc-note]')), 'vase mode: said that it takes no regions');
  await pc(() => { window.ccPartcraftPrint.panel.light.setExtras({ vase: false }); });
  // load cases: a second set of loads on the far tip; the plan takes each element's worst of both
  const tip = faces.find((f) => f.n && f.n[0] > 0.99 && Math.abs(f.at[0] - 120) < 0.01);
  await pc(([t]) => {
    const s = window.partcraft.part.studies.simulation;
    window.partcraft.host.setStudy('simulation', { ...s, seq: 6, caseShown: 'lc3', cases: [{ id: 'lc3', name: 'Boss', loads: s.loads }, { id: 'lc4', name: 'Tip', loads: [{ id: 'l5', type: 'force', faces: [{ name: t.name, at: t.at }], total: 400, dir: [0, -1, 0] }] }] }, 'study');
  }, [tip]);
  await page.waitForTimeout(800);
  await openStage();
  await openWindow();
  ok(await page.locator('[data-pst-solve]').count() === 1, 'two load cases, not both solved: offered to solve');
  await page.click('[data-pst-solve]');
  boxes = await planned();
  ok(await page.getAttribute('[data-pst-cases]', 'data-pst-cases') === '2' && boxes.some((r) => reach(r) > 60), `both cases solved and taken together: the boxes reach ${Math.max(...boxes.map(reach)).toFixed(1)} mm (the shown case alone stopped before 50)`);
  await page.click('[data-pst-accept]'); await page.waitForTimeout(500);
  await pc(() => { const s = window.partcraft.part.studies.simulation; window.partcraft.host.setStudy('simulation', { ...s, caseShown: 'lc4', loads: s.cases[1].loads, cases: s.cases.map((c) => (c.id === 'lc3' ? { ...c, loads: s.loads } : c)) }, 'study'); });
  await page.waitForTimeout(800); await openStage();
  ok(await page.locator('[data-ps-study-line]').count() === 1 && await page.locator('[data-ps-study-stale]').count() === 0, 'showing the other case does not put the regions out of date');
  await page.click('[data-ps-study-back]'); await page.waitForTimeout(500);
  await pc(() => { const s = window.partcraft.part.studies.simulation; window.partcraft.host.setStudy('simulation', { ...s, kind: 'thermal' }, 'study'); });
  await page.waitForTimeout(800);
  await openStage();
  await page.click('[data-ps-study]'); await page.waitForTimeout(500);
  ok(await page.locator('[data-pst-dialog]').count() === 0 && /needs a static stress study/.test(await page.textContent('[data-ps-pc-note]')), 'a heat study is refused in words');
} catch (e) { ok(false, 'stopped: ' + (e.stack || e.message)); await h.shot('print-study-fail').catch(() => {}); }
const bad = h.problems.filter((p) => !/favicon|429|net::ERR/.test(p));
ok(!bad.length, 'no page errors' + (bad.length ? ': ' + bad.slice(0, 5).join(' | ') : ''));
await h.finish();
