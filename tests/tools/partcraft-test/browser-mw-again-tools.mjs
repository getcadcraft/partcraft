#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
/**
 * browser-mw-again-tools.mjs — 0.16 MW.1496 on /lab/partcraft (headless Chromium, Exact Solids on): Shift+OK keeps a step and starts
 * the same tool again (patterns, mirror, reference plane, sweep, loft, rib, thicken, sheet metal, weldment), Escape leaves with no
 * empty step; Surfaces (Extrude surface, Trim), Form (Finish) and the sketch (Offset by Shift+Enter, Mirror, a pattern).
 *   node tools/partcraft-test/browser-mw-again-tools.mjs [--state <file>] [--out <dir>]     (--only a,b runs those cases)
 */
import { startHarness, cliArgs } from './browser-harness.mjs';

const { state, out } = cliArgs();
// Surfaces steps of the design workspace (Thicken) exist only with the developer's exact kernel: --occt --only thicken
const h = await startHarness({ state, out, exact: process.argv.includes('--occt') });
const { page, ctx, ok, pc, built, shot } = h;
const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : ''; };
const only = arg('--only').split(',').filter(Boolean);

const settle = async () => { await page.waitForTimeout(500); await built(); await page.waitForTimeout(200); };
const facts = () => pc(() => {
  const w = window.partcraft;
  return {
    features: w.part.features.map((f) => JSON.parse(JSON.stringify(f))),
    bad: [...w.regen.results].filter(([, x]) => x.status !== 'ok').map(([k, x]) => k + ': ' + x.message),
    undo: w.undoDepth, mode: w.mode, sel: w.sel?.id || null,
    status: document.querySelector('[data-status]')?.textContent || '',
  };
});
const one = async (name, run) => {
  if (only.length ? !only.includes(name) : name === 'thicken') return;
  console.log('== ' + name);
  let timer;
  try {
    await Promise.race([run(), new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('stalled after 60 s')), 60000); })]);
  } catch (err) {
    ok(false, name + ': ' + err.message.split('\n')[0]);
    await shot('mw1496-fail-' + name).catch(() => {});
  } finally { clearTimeout(timer); }
};

try {
  page.on('dialog', (d) => d.accept().catch(() => {}));
  await ctx.addInitScript(() => { localStorage.setItem('cc-autofocus', 'off'); const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); });
  await h.open();   // the layout is the harness's classic one (PC_WORKSPACE)
  await pc(() => window.partcraft.exactReady && window.partcraft.exactReady());
  await page.waitForFunction(() => window.partcraft.useExact, null, { timeout: 60000 }).catch(() => console.log('  (Exact Solids not ready after 60 s)'));
  await page.waitForFunction(() => window.ccExactSolids?.on || window.partcraft.useExact, null, { timeout: 90000 }).catch(() => console.log('  (the add-on did not load)'));
  await page.waitForTimeout(1500);
  await built();
  // the Exact Solids add-on builds through its worker: wait until it has built something before the tools that need it
  await page.waitForFunction(() => window.partcraft.useExact || window.partcraft.host.bodiesOk !== false, null, { timeout: 30000 }).catch(() => {});
  console.log('  probe: ' + JSON.stringify(await pc(() => ({ state: window.partcraft.exact.state, on: window.ccExactSolids?.on, kernel: window.partcraft.part.kernel || null }))));
  console.log('  exact: useExact ' + await pc(() => window.partcraft.useExact) + ', add-on ' + await pc(() => !!window.ccExactSolids?.on));
  const P = await import('../../public_html/assets/apps/partcraft/dev/part.js');
  const S = await import('../../public_html/assets/apps/partcraft/dev/sketch.js');
  const front = { kind: 'base', name: 'front' }, top = { kind: 'base', name: 'top' }, right = { kind: 'base', name: 'right' };
  const noRecover = () => pc(() => document.querySelectorAll('[data-autosave-dialog]').forEach((e) => e.remove()));
  const load = async (part) => { await page.keyboard.press('Escape'); await pc(([t]) => window.partcraft.liveReplace(window.partcraft.P.readPart(JSON.parse(t))), [P.toJSON(part)]); await built(); await page.waitForTimeout(400); await built(); await noRecover();
    const got = await pc(() => ({ name: window.partcraft.part.name, n: window.partcraft.part.features.length, status: document.querySelector('[data-status]')?.textContent }));
    const why = await pc(() => ({ bad: [...window.partcraft.regen.results].filter(([, x]) => x.status !== 'ok').map(([k, x]) => k + ': ' + x.message), krn: !!window.partcraft.regen.krn, chip: document.querySelector('[data-kernel], .pc-kernel')?.textContent?.trim() }));
    console.log('    loaded ' + part.name + ' ' + JSON.stringify(why));
    if (got.name !== part.name || got.n !== part.features.length) throw new Error(`the test part did not open: ${JSON.stringify(got)}, wanted ${part.name} ${part.features.length}`); };
  const sketch = (part, plane, draw) => { const sk = S.newSketch(); draw(sk); return P.addFeature(part, 'sketch', { plane, sketch: sk }).id; };
  const select = async (id) => { await page.click(`.pc-tree [data-id="${id}"]`); await page.waitForTimeout(150); };
  const okb = page.locator('[data-feature-ok]');
  const shiftOk = async () => { await okb.click({ modifiers: ['Shift'] }); await settle(); };
  const escape = async () => { await page.evaluate(() => document.activeElement?.blur?.()); await page.keyboard.press('Escape'); await settle(); };

  const plate = (name = 'Plate') => {
    const part = P.newPart(name);
    const k = sketch(part, top, (sk) => S.addRect(sk, [-10, -20], [90, 20]));
    const base = P.addFeature(part, 'extrude', { sketch: k, op: 'add', depth: 5 });
    const k2 = sketch(part, top, (sk) => S.addCircle(sk, [0, 0], 3));
    const hole = P.addFeature(part, 'extrude', { sketch: k2, op: 'add', depth: 12 });
    return { part, base, hole };
  };

  /** Load, select the last step of `type`, Shift+OK, look, Escape, look; one Undo after a second Shift+OK. */
  const cycle = async (part, step, { same, opens = true }) => {
    await load(part);
    const before = await facts();
    await select(step.id);
    ok(await okb.count() === 1, `${step.type}: its Properties have the OK button`);
    await shiftOk();
    const mid = await facts();
    const made = mid.features.length > before.features.length ? mid.features[mid.features.length - 1] : null;
    if (opens) {
      ok(!!made && made.type === step.type && mid.sel === made.id && same.every((k) => JSON.stringify(made[k]) === JSON.stringify(before.features.find((f) => f.id === step.id)[k])),
        `${step.type}: kept, and a new one is open with the same ${same.join(', ')} ${JSON.stringify(Object.fromEntries(same.map((k) => [k, made?.[k]])))}; status "${mid.status}"`);
      ok(mid.undo === before.undo + 1, `${step.type}: one undo step for it (${before.undo} → ${mid.undo})`);
    } else ok(!made, `${step.type}: kept; the tool waits (status "${mid.status}")`);
    await shot('mw1496-' + step.type);
    await escape();
    const after = await facts();
    ok(after.features.length === before.features.length && after.features.some((f) => f.id === step.id) && after.undo === before.undo,
      `${step.type}: Escape leaves no new step (${after.features.length} steps, undo ${after.undo}, was ${before.undo}); status "${after.status}"`);
    return { before, mid, made };
  };

  await one('lpattern', async () => {
    const { part, hole } = plate();
    const f = P.addFeature(part, 'lpattern', { seeds: [hole.id], count: 4, spacing: 18, dir: { kind: 'world', axis: 'x' } });
    const { made } = await cycle(part, f, { same: ['count', 'spacing', 'dir'] });
    ok(made && made.seeds.length === 0, 'lpattern: nothing is picked to repeat');
    await select(f.id); await shiftOk();
    await pc(() => document.querySelector('[data-cmd="undo"]')?.click()); await settle();
    const r = await facts();
    ok(r.features.filter((x) => x.type === 'lpattern').length === 1, 'lpattern: one Undo takes the new one back and keeps the first');
  });
  await one('cpattern', async () => {
    const { part, hole } = plate();
    const f = P.addFeature(part, 'cpattern', { seeds: [hole.id], count: 5, angle: 180, axis: { kind: 'world', axis: 'z' } });
    const { made } = await cycle(part, f, { same: ['count', 'angle', 'axis'] });
    ok(made && made.seeds.length === 0, 'cpattern: nothing is picked to repeat');
  });
  await one('mirror', async () => {
    const { part, hole } = plate();
    const f = P.addFeature(part, 'mirror', { seeds: [hole.id], plane: right });
    const { made } = await cycle(part, f, { same: ['plane'] });
    ok(made && made.seeds.length === 0, 'mirror: nothing is picked to mirror');
  });
  await one('plane', async () => {
    const { part } = plate();
    const f = P.addFeature(part, 'plane', { mode: 'offset', planes: [top], d: 27 });
    await cycle(part, f, { same: ['mode', 'd'] });
  });
  await one('rib', async () => {
    const part = P.newPart('Rib');
    const k = sketch(part, front, (sk) => { S.addRect(sk, [0, 0], [60, 4]); });
    P.addFeature(part, 'extrude', { sketch: k, op: 'add', end: 'mid', depth: 30 });
    const k1 = sketch(part, front, (sk) => S.addRect(sk, [0, 4], [4, 30]));
    P.addFeature(part, 'extrude', { sketch: k1, op: 'add', end: 'mid', depth: 30 });
    const l1 = sketch(part, front, (sk) => S.addLine(sk, [4, 24], [30, 4]));
    const f = P.addFeature(part, 'rib', { sketch: l1, t: 2.5 });
    await cycle(part, f, { same: ['t'], opens: false });
    sketch(part, front, (sk) => S.addLine(sk, [4, 16], [20, 4]));
    await cycle(part, f, { same: ['t', 'side'] });
  });
  await one('sweep', async () => {
    const part = P.newPart('Sweep');
    const prof = (x) => sketch(part, right, (sk) => S.addRect(sk, [x, -3], [x + 6, 3]));
    const path = () => sketch(part, front, (sk) => S.addLine(sk, [0, 0], [40, 0]));
    const a = prof(-3), b = path();
    const f = P.addFeature(part, 'sweep', { sketch: a, path: [{ sketch: b }], scale: 1.5 });
    await cycle(part, f, { same: ['scale'], opens: false });
    prof(20); path();
    await cycle(part, f, { same: ['scale', 'op'] });
  });
  await one('loft', async () => {
    const part = P.newPart('Loft');
    const pl = P.addFeature(part, 'plane', { mode: 'offset', planes: [top], d: 30 });
    const up = { kind: 'ref', feature: pl.id };
    const a = sketch(part, top, (sk) => S.addCircle(sk, [0, 0], 10)), b = sketch(part, up, (sk) => S.addCircle(sk, [0, 0], 5));
    const f = P.addFeature(part, 'loft', { sections: [{ sketch: a }, { sketch: b }], ruled: true });
    await cycle(part, f, { same: ['ruled'], opens: false });
    sketch(part, top, (sk) => S.addCircle(sk, [40, 0], 10)); sketch(part, up, (sk) => S.addCircle(sk, [40, 0], 5));
    await cycle(part, f, { same: ['ruled'] });
  });
  await one('thicken', async () => {
    const part = P.newPart('Thicken');
    const line = (z) => sketch(part, top, (sk) => S.addLine(sk, [0, z], [40, z]));
    const up = P.addFeature(part, 'plane', { mode: 'offset', planes: [top], d: 20 });
    const hi = (z) => sketch(part, { kind: 'ref', feature: up.id }, (sk) => S.addLine(sk, [0, z], [40, z]));
    const s1 = P.addFeature(part, 'surfloft', { sketches: [line(0), hi(0)] });
    P.addFeature(part, 'surfloft', { sketches: [line(15), hi(15)] });
    const f = P.addFeature(part, 'thicken', { sheet: s1.id, t: 1.75, side: 'both' });
    await cycle(part, f, { same: ['t', 'side'] });
  });
  await one('sheetmetal', async () => {
    const part = P.newPart('Sheet');
    const k = sketch(part, top, (sk) => S.addRect(sk, [0, 0], [60, 40]));
    P.addFeature(part, 'sheetbase', { sketch: k, t: 1.5 });
    await load(part);
    // the flange is made with the tool itself: an edge of the built base flange is taken from the view's edges
    const edge = await pc(() => {
      const r = window.partcraft.regen;
      const e = (r.edges || []).find((x) => x.type === 'line' && x.faces?.length === 2 && x.a && x.b && Math.abs(x.a[0] - x.b[0]) > 30);
      return e ? { faces: [...e.faces], at: (e.at || [0, 1, 2].map((i) => (e.a[i] + e.b[i]) / 2)).map((v) => +v.toFixed(6)), ...(e.lines ? { lines: [...e.lines] } : {}) } : null;
    });
    if (!edge) throw new Error('no edge of the base flange to bend from');
    const f = P.addFeature(part, 'sheetflange', { edge, length: 14, angle: 75 });
    const { made } = await cycle(part, f, { same: ['length', 'angle'] });
    ok(made && made.edge === null, 'sheet flange: no edge is picked');
  });
  await one('weld', async () => {
    const part = P.newPart('Weld');
    const l = (x) => sketch(part, front, (sk) => S.addLine(sk, [x, 0], [x, 100]));
    const a = l(0);
    const f = P.addFeature(part, 'member', { segs: [{ sketch: a, line: 0 }], rotate: 30 });
    const ids = await pc(([t]) => { const q = JSON.parse(t); return q.features.find((x) => x.type === 'sketch').sketch.entities.filter((e) => e.type === 'line').map((e) => e.id); }, [P.toJSON(part)]);
    f.segs = [{ sketch: a, line: ids[0] }];
    await cycle(part, f, { same: ['rotate', 'section'], opens: false });
    l(60);
    await cycle(part, f, { same: ['rotate', 'section', 'corner'] });
  });

  await one('surfaces', async () => {
    await load(P.newPart('Skin'));
    await page.selectOption('[data-workspace]', 'surfaces');
    await page.waitForSelector('[data-nurbs-panel]');
    const items = () => page.$$eval('[data-nurbs-item]', (x) => x.map((e) => e.dataset.nurbsItem));
    await page.click('[data-nurbs-start="curve.points"]');
    await page.fill('[data-nurbs-points]', '0, 0, 0\n50, 10, 0\n100, 0, 0'); await page.press('[data-nurbs-points]', 'Tab');
    await page.click('[data-nurbs-run]'); await page.waitForTimeout(400);
    const curve = (await items())[0];
    await page.click('[data-nurbs-start="surface.extrude"]');
    await page.fill('[data-nurbs-opt="dir"]', '0, 0, 33'); await page.press('[data-nurbs-opt="dir"]', 'Tab');
    await page.click(`[data-nurbs-pick="${curve}"]`);
    await page.click('[data-nurbs-run]', { modifiers: ['Shift'] }); await page.waitForTimeout(500);
    let dir = await page.locator('[data-nurbs-opt="dir"]').inputValue().catch(() => '');
    ok((await items()).length === 2 && await page.isVisible('[data-nurbs-cmd="surface.extrude"]') && /33/.test(dir) && await page.locator('[data-nurbs-picks] li').count() === 0,
      `Surfaces: Shift+Run keeps the extruded surface and Extrude is open again, direction "${dir}", nothing picked`);
    await shot('mw1496-surfaces');
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    ok(!(await page.$('[data-nurbs-cmd]')) && (await items()).length === 2, 'Surfaces: Escape leaves the tool, nothing added');
    const surf = (await items())[1];
    await page.click('[data-nurbs-start="surface.trimCircle"]');
    const radius = page.locator('input[data-nurbs-opt]').first();
    console.log('  trim options: ' + await page.$$eval('[data-nurbs-opt]', (x) => x.map((e) => e.dataset.nurbsOpt + '=' + e.value).join(' ')));
    if (await radius.count()) { await radius.fill('0.2'); await radius.press('Tab'); }
    const was = await radius.inputValue().catch(() => '');
    await page.click(`[data-nurbs-pick="${surf}"]`);
    await page.click('[data-nurbs-run]', { modifiers: ['Shift'] }); await page.waitForTimeout(500);
    const said = await page.locator('[data-nurbs-panel]').textContent();
    ok(await page.isVisible('[data-nurbs-cmd="surface.trimCircle"]') && await radius.inputValue().catch(() => '') === was && await page.locator('[data-nurbs-picks] li').count() === 0,
      `Surfaces: Trim by circle starts again with radius ${was}; ${await page.isVisible('[data-nurbs-cmd="surface.trimCircle"]') ? '' : said.slice(0, 200)}`);
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    ok(!(await page.$('[data-nurbs-cmd]')), 'Surfaces: Escape leaves Trim');
  });

  await one('form', async () => {
    await load(P.newPart('Form'));
    await pc(() => window.partcraft.setWorkspace('form'));
    await page.waitForTimeout(500);
    await page.click('[data-cmd="form-box"], [data-form-prim="box"]').catch(async () => { await page.getByRole('button', { name: 'Box', exact: true }).first().click(); });
    await page.waitForSelector('[data-form-act="finish"]');
    const before = await facts();
    await page.click('[data-form-act="finish"]', { modifiers: ['Shift'] }); await settle();
    let r = await facts();
    const study = () => pc(() => !!window.partcraft.part.studies?.form);
    ok(r.features.filter((f) => f.type === 'form').length === before.features.filter((f) => f.type === 'form').length + 1 && await study() && await pc(() => window.partcraft.workspace) === 'form',
      `Form: Shift+Finish keeps the form and a new box is open in Form; status "${r.status}"`);
    await shot('mw1496-form');
    await page.evaluate(() => document.activeElement?.blur?.());
    await page.keyboard.press('Escape'); await settle();
    r = await facts();
    ok(!(await study()) && r.features.filter((f) => f.type === 'form').length === 1, `Form: Escape takes the unchanged new box away, one form kept; status "${r.status}"`);
    await pc(() => window.partcraft.setWorkspace('design'));
  });

  await one('sketch', async () => {
    const part = P.newPart('Sk');
    const k = sketch(part, front, (sk) => { S.addRect(sk, [0, 0], [40, 24]); S.addLine(sk, [60, -10], [60, 40], { construction: true }); });
    await load(part);
    await pc((id) => window.partcraft.editSketch(id), k);
    await page.waitForTimeout(800);
    const scr = (x, y) => pc(([x, y]) => { const e = window.partcraft.editor, q = e.toScreen([x, y]), r = e.canvas.getBoundingClientRect(); return [r.left + q[0], r.top + q[1]]; }, [x, y]);
    const click = async (x, y, mods) => { const [a, b] = await scr(x, y); await page.mouse.move(a, b); for (const m of mods || []) await page.keyboard.down(m); await page.mouse.down(); await page.mouse.up(); for (const m of mods || []) await page.keyboard.up(m); await page.waitForTimeout(250); };
    const n = () => pc(() => window.partcraft.editor.sk.entities.filter((e) => e.type === 'line').length);
    const tool = (name) => pc((name) => window.partcraft.editor.setTool(name), name);
    const offsets = () => pc(() => window.partcraft.editor.sk.constraints.filter((c) => c.type === 'offset').map((c) => c.value));
    const box = () => pc(() => (window.partcraft.editor.input.hidden ? null : window.partcraft.editor.input.value));
    await tool('offset');
    const n0 = await n();
    await click(20, 0); await click(20, -4);
    await page.keyboard.press('Control+a'); await page.keyboard.type('2.5'); await page.keyboard.press('Shift+Enter'); await page.waitForTimeout(500);
    const n1 = await n();
    await click(20, 24); await click(20, 34);
    const prefilled = await box();
    await page.keyboard.press('Shift+Enter'); await page.waitForTimeout(500);
    const n2 = await n(), vals = await offsets();
    ok(n1 === n0 + 4 && n2 === n1 + 4 && prefilled === '2.5' && vals.length === 2 && vals.every((v) => Math.abs(v - 2.5) < 1e-9) && await pc(() => window.partcraft.editor.tool) === 'offset',
      `sketch: Offset twice at 2.5 by Shift+Enter (the second box held "${prefilled}"; lines ${n0}, ${n1}, ${n2}; offsets ${vals})`);
    await shot('mw1496-sketch-offset');
    await tool('select');
    await pc(() => { const e = window.partcraft.editor; const l = e.sk.entities.find((x) => x.type === 'line' && !x.construction); e.sel = new Set([l.id]); });
    await tool('mirror');
    await click(60, 30, ['Shift']);
    const m = await pc(() => ({ tool: window.partcraft.editor.tool, sel: window.partcraft.editor.toolSel.length }));
    ok(await n() === n2 + 1 && m.tool === 'mirror' && m.sel === 0, `sketch: Shift+click on the mirror line: the copy is made and Mirror starts again with nothing picked (${JSON.stringify(m)})`);
    await tool('select');
    await pc(() => { const e = window.partcraft.editor; const l = e.sk.entities.find((x) => x.type === 'line' && !x.construction); e.sel = new Set([l.id]); });
    await tool('cpattern');
    const n3 = await n();
    await click(20, 12);
    await page.keyboard.press('Control+a'); await page.keyboard.type('4'); await page.keyboard.press('Shift+Enter'); await page.waitForTimeout(500);
    const c = await pc(() => ({ tool: window.partcraft.editor.tool, sel: window.partcraft.editor.toolSel.length, again: window.partcraft.editor.againPick }));
    ok(await n() === n3 + 3 && c.tool === 'cpattern' && c.sel === 0 && c.again === 'cpattern', `sketch: Shift+Enter on a circular pattern of 4 starts it again with nothing picked (${JSON.stringify(c)})`);
    await click(20, 0); await page.keyboard.press('Enter'); await page.waitForTimeout(200);
    await click(30, 12);
    ok(await box() === '4', `sketch: after picking again and Enter, the count box holds "${await box()}"`);
    await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    await pc(() => window.partcraft.exitSketch());
  });

  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ':\n    ' + h.problems.slice(0, 8).join('\n    ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
