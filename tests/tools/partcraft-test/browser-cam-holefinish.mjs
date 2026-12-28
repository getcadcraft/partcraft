#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-cam-holefinish.mjs — MW.1751 at /lab/partcraft by clicks: a plate with two M8 tapped, two 10 mm and one 30 mm hole.
 * Drill all holes, add a tap, a reamer and a boring bar, pick the holes, set Tap, Ream and Bore, post with every built-in mill
 * post, the plain-moves refusal, times, Order by tool, undo, save and reopen, no console errors.
 *   tools/gpu-remote/run.sh --session mw1751 --lab -- tools/partcraft-test/browser-cam-holefinish.mjs
 */
// gpu-with: public_html/assets/apps/partcraft/dev
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

export async function run(h) {
  const { page, ok, pc, built, tool, shot } = h;
  const U = '/assets/apps/partcraft/dev/';
  const choose = async (id) => { await page.selectOption('[data-workspace]', id); await page.waitForFunction((id) => window.partcraft.workspace === id, id); };
  const study = () => pc(() => window.partcraft.part.studies.manufacture);
  const settle = async () => {
    for (let calm = 0, i = 0; calm < 4; i++) {
      if (i > 150) throw new Error('the toolpaths did not settle');
      await page.waitForTimeout(250);
      const idle = await page.evaluate(async () => {
        const m = await import('/assets/apps/partcraft/dev/ws-manufacture.js'), S = m._state, st = window.partcraft.part.studies?.manufacture;
        if (S.busy || !st) return false;
        if (S.error || !st.ops.length) return true;
        return S.resultFor === S.resultFor && !!S.result && st.ops.every((o) => S.result.paths.some((p) => p.op === o.id)) && JSON.stringify(S.resultFor) === JSON.stringify(st);
      });
      calm = idle ? calm + 1 : 0;
    }
  };
  const res = (i) => pc(async (i) => {
    const m = await import('/assets/apps/partcraft/dev/ws-manufacture.js'), r = m._state.result, id = window.partcraft.part.studies.manufacture.ops[i].id;
    const p = r.paths.find((x) => x.op === id);
    return { error: p.error || null, warnings: p.warnings || [], info: p.info, speeds: p.speeds, moves: p.moves, gouges: p.sim ? p.sim.gouges : null, seconds: r.time.perOp[id] };
  }, i);
  const posted = (kind) => pc(async (kind) => {
    const u = '/assets/apps/partcraft/dev/', m = await import(u + 'ws-manufacture.js'), P = await import(u + 'cam-post.js');
    const r = m._state.result, st = window.partcraft.part.studies.manufacture;
    const paths = r.paths.map((p) => ({ ...p, op: st.ops.find((o) => o.id === p.op), tool: st.tools.find((x) => x.id === p.tool) }));
    try { return { text: P.post({ setup: st.setup, model: { stock: r.stock }, tools: st.tools, paths }, { post: kind, name: 'Plate' }).text }; } catch (e) { return { why: e.message }; }
  }, kind);

  await pc(() => window.partcraft.exactReady?.());
  await page.evaluate(() => { try { localStorage.removeItem('partcraft.toollib'); localStorage.removeItem('partcraft.toollib.holes'); } catch {} });
  const json = await pc(async () => {
    const u = '/assets/apps/partcraft/dev/', S = await import(u + 'sketch.js'), P = await import(u + 'part.js');
    const part = P.newPart('Plate');
    const s1 = S.newSketch(); S.addRect(s1, [0, 0], [100, 60]);
    const f1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: s1 });
    const e1 = P.addFeature(part, 'extrude', { sketch: f1.id, op: 'add', end: 'blind', depth: 20 });
    const holes = (at, props) => {
      const s = S.newSketch(); for (const [x, y] of at) S.addPoint(s, x, y);
      const sk = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: e1.id, face: 'end' }, sketch: s });
      return P.addFeature(part, 'hole', { sketch: sk.id, through: true, depth: 20, ...props });
    };
    const tap = holes([[15, 15], [15, 45]], { kind: 'tapped', size: 'M8', d: 6.8 });
    holes([[40, 15], [40, 45]], { kind: 'simple', d: 10 });
    holes([[75, 30]], { kind: 'simple', d: 30 });
    return { text: JSON.stringify(part), tap: tap.id };
  });
  await choose('design');
  await pc(([t, f]) => window.partcraft.openText(t, f), [json.text, 'Plate.partcraft.json']);
  await built();
  const oldVersion = await pc(async () => (await import('/assets/apps/partcraft/dev/part.js')).fileVersion(window.partcraft.part));
  await choose('manufacture');
  await page.click('[data-mnew]');
  await page.waitForFunction(() => !!window.partcraft.part.studies?.manufacture);
  await page.click('[data-mtab="ops"]');

  console.log('\n== 1. Drill all holes');
  await tool('manufacture-holes');
  await page.waitForSelector('[data-mholes]');
  await page.click('dialog button[data-key="make"]');
  await settle();
  let st = await study();
  ok(st.ops.length === 3 && st.ops.every((o) => o.type === 'drill'), 'three drill operations: ' + st.ops.map((o) => o.name));
  ok(await pc(async () => (await import('/assets/apps/partcraft/dev/part.js')).fileVersion(window.partcraft.part)) < 259 && oldVersion < 259, 'drilling only: the old file version');

  console.log('\n== 2. tools');
  await page.click('[data-mtab="tools"]');
  const ids = {};
  for (const kind of ['tap', 'reamer', 'bore']) {
    await settle();
    await page.waitForTimeout(500);
    await page.selectOption('.pc-actions:has([data-maddtool]) select', kind);
    await page.click('[data-maddtool]');
    await page.waitForFunction((k) => window.partcraft.part.studies.manufacture.tools.some((x) => x.kind === k), kind);
    ids[kind] = (await study()).tools.find((x) => x.kind === kind).id;
    if (kind === 'tap') {
      const panel = await page.evaluate(() => document.querySelector('[data-mlefthand]')?.closest('.pc-props')?.textContent || '');
      ok(/Pitch \(mm\)/.test(panel) && /Left-hand thread/.test(panel) && !/Feed per/.test(panel), 'the tap has a pitch and a left-hand box, no feed boxes');
      await shot('mw1751-tap-tool');
    }
  }
  st = await study();
  ok(st.tools.find((x) => x.id === ids.tap).pitch === 1.25 && /⌀8 tap x1\.25/.test(st.tools.find((x) => x.id === ids.tap).name), 'the tap: M8 x 1.25');
  await page.click('[data-mtab="ops"]');

  // a new Drill operation with the holes of one feature picked by clicking their rims in the Top view
  const addDrill = async (re, radius, want) => {
    const before = (await study()).ops.length;
    await tool('manufacture-drill');
    await page.waitForSelector('[data-mpick][aria-pressed="true"]');
    await page.click('[data-views-menu] summary');
    await page.click('[data-cmd="view-top"]');
    await page.waitForTimeout(300);
    const at = await page.evaluate(({ re, radius }) => {
      const pcw = window.partcraft, view = pcw.view, THREE = pcw.host.THREE, rg = pcw.regen;
      const rect = view.canvas.getBoundingClientRect(), out = [];
      rg.faces.forEach((f) => {
        if (!new RegExp(re).test(f.name) || f.type !== 'cylinder' || Math.abs(f.r - radius) > 0.01) return;
        for (let a = 0; a < 360; a += 15) {
          const w = [f.axis.o[0] + f.r * Math.cos(a * Math.PI / 180), 20, f.axis.o[2] + f.r * Math.sin(a * Math.PI / 180)];
          const v = new THREE.Vector3(...w).project(view.camera);
          const x = rect.left + (v.x + 1) / 2 * rect.width, y = rect.top + (1 - v.y) / 2 * rect.height;
          const hit = view.pickAt(x, y);
          if (hit && hit.kind === 'edge' && hit.edge >= 0 && rg.edges[hit.edge].faces.includes(f.name)) { out.push({ x, y }); break; }
        }
      });
      return out;
    }, { re, radius });
    for (const p of at) { await page.mouse.click(p.x, p.y); await page.waitForTimeout(120); }
    await page.waitForFunction(([i, n]) => window.partcraft.part.studies.manufacture.ops[i]?.geo.faces.length === n, [before, want]);
    await page.click('[data-mpick]');
    await settle();
    return before;
  };
  const useTool = async (i, id) => {
    await page.evaluate(([id]) => { const s = [...document.querySelectorAll('select')].find((x) => [...x.options].some((o) => o.value === id)); s.value = id; s.dispatchEvent(new Event('change', { bubbles: true })); }, [id]);
    await page.waitForFunction(([i, id]) => window.partcraft.part.studies.manufacture.ops[i].tool === id, [i, id]);
    await settle();
  };
  const cycle = async (i, v) => { await page.selectOption('[data-mparam="cycle"]', v); await page.waitForFunction(([i, v]) => window.partcraft.part.studies.manufacture.ops[i].params.cycle === v, [i, v]); await settle(); };

  console.log('\n== 3. Tap the M8 holes');
  const it = await addDrill('\\.wall', 3.4, 2);
  await cycle(it, 'tap');
  st = await study();
  ok(st.ops[it].params.pitch === 1.25 && st.ops[it].params.tapDepth === undefined, `pitch 1.25 from the hole, thread as deep as it (${st.ops[it].params.pitch})`);
  ok(await page.isVisible('[data-mneedtool="tap"]') && /needs a tap/i.test((await res(it)).error || ''), 'with the drill chosen: a tap is asked for');
  ok(await page.isVisible('[data-mtapfrom]') && !(await page.$('[data-mparam="peck"]')) && !(await page.$('[data-mparam="dwell"]')) && !(await page.$('[data-mparam="chamferDia"]')), 'thread source said; no peck, dwell or chamfer boxes');
  await useTool(it, ids.tap);
  const tap = await res(it);
  ok(!tap.error && tap.info.holes === 2 && !tap.warnings.length && tap.gouges === 0, `two holes, no warning, no gouge (${tap.error} ${tap.warnings} ${tap.gouges})`);
  ok(tap.speeds.feed === 1.25 * tap.speeds.rpm, `feed = 1.25 x rpm (${tap.speeds.feed}, ${tap.speeds.rpm})`);
  ok(/= /.test(await page.textContent('[data-mtapfeed]')), 'the panel shows the feed: ' + await page.textContent('[data-mtapfeed]'));
  await shot('mw1751-tap-op');
  const F = String(1.25 * tap.speeds.rpm);
  const fan = (await posted('fanuc')).text || '', lc = (await posted('linuxcnc')).text || '', hh = (await posted('heidenhain')).text || '', gr = await posted('grbl');
  ok(fan.includes('M29 S' + tap.speeds.rpm) && new RegExp('G84 X.*F' + F + '\\.').test(fan), 'Fanuc-style: ' + (fan.match(/.*G84.*/) || [''])[0]);
  ok((lc.match(/G33\.1 Z-?[\d.]+ K1\.25/g) || []).length === 2, 'LinuxCNC: ' + (lc.match(/.*G33\.1.*/) || [''])[0]);
  ok(/CYCL DEF 207 RIGID TAPPING/.test(hh) && /Q239=\+1\.25/.test(hh), 'conversational: cycle 207');
  ok(/plain moves/.test(gr.why || ''), 'GRBL refuses: ' + gr.why);
  // the Post button itself, with the plain-moves post: the sentence in the status line
  await page.click('[data-mtab="setup"]');
  const setPost = async (v) => { await page.evaluate((v) => { const s = [...document.querySelectorAll('select')].find((x) => [...x.options].some((o) => o.value === 'heidenhain')); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); }, v); await page.waitForFunction((v) => window.partcraft.part.studies.manufacture.setup.machine.post === v, v); await settle(); };
  await setPost('grbl');
  await tool('manufacture-post');
  await page.waitForFunction(() => /tapping cannot be written/.test(document.body.textContent));
  ok(true, 'Post with GRBL: refused with the sentence');
  await setPost('fanuc');
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), tool('manufacture-post')]);
  ok(/G84 /.test(fs.readFileSync(await dl.path(), 'utf8')), 'Post with the Fanuc-style post: the downloaded program taps');
  await page.click('[data-mtab="ops"]');

  console.log('\n== 4. Ream and Bore');
  const ir = await addDrill('\\.wall', 5, 2);
  await useTool(ir, ids.reamer);
  await cycle(ir, 'drill');
  const plainT = (await res(ir)).seconds;
  await cycle(ir, 'ream');
  const ream = await res(ir);
  ok(!ream.error && !ream.warnings.length && ream.gouges === 0, `ream: no error or warning (${ream.error} ${ream.warnings})`);
  ok(ream.seconds > plainT, `ream takes longer than a plain drill with the same tool: the way out is at the feed (${ream.seconds.toFixed(1)} > ${plainT.toFixed(1)})`);
  const ib = await addDrill('\\.wall', 15, 1);
  await useTool(ib, ids.bore);
  await cycle(ib, 'bore');
  const bore = await res(ib);
  ok(!bore.error && !bore.warnings.length && bore.gouges === 0, `bore: no error or warning (${bore.error} ${bore.warnings})`);
  const rf = (await posted('fanuc')).text, rl = (await posted('linuxcnc')).text, rh = (await posted('heidenhain')).text;
  ok((rf.match(/G85 /g) || []).length === 2 && (rl.match(/G85 /g) || []).length === 2 && (rh.match(/CYCL DEF 201 REAMING/g) || []).length === 2, 'ream and bore: G85, G85, cycle 201');
  await page.selectOption('[data-mparam="boreOut"]', 'stop'); await settle();
  ok(await page.isVisible('[data-mborestop]'), 'the spindle-stop way out says what it can leave on the part');
  ok(/G86 /.test((await posted('fanuc')).text) && /CYCL DEF 202 BORING/.test((await posted('heidenhain')).text), 'G86 and cycle 202');
  await shot('mw1751-bore-op');
  const noTap = await pc(async () => window.partcraft.part.studies.manufacture.ops.length);
  ok(noTap === 6, 'six operations');

  console.log('\n== 5. Order by tool, undo, setup sheet');
  const names = async () => { const s = await study(); return s.ops.map((o) => `${o.tool}:${o.params.cycle}`); };
  // the tap before its own drill in the list by hand is the person's choice; from drill-then-tap the order never swaps them
  const order = await pc(async () => { const O = await import('/assets/apps/partcraft/dev/cam-order.js'); const ops = window.partcraft.part.studies.manufacture.ops; return O.orderByTool(ops).order.map((o) => o.params.cycle); });
  ok(order.indexOf('tap') > 0 && order.indexOf('tap') > order.findIndex((c) => c === 'peck' || c === 'drill'), 'Order by tool keeps drill before tap: ' + order);
  if (await page.$('[data-morder]')) {
    await page.click('[data-morder]'); await page.waitForTimeout(400);
    if (await page.$('[data-morderok]')) await page.click('[data-morderok]');
    await settle();
  }
  const after = await names();
  ok(after.findIndex((n) => n.endsWith(':tap')) > 0, 'after the button: ' + after);
  const boreOut = async () => (await study()).ops.find((o) => o.params.cycle === 'bore')?.params.boreOut || 'feed';
  await page.evaluate(() => document.activeElement?.blur());
  const was = JSON.stringify(await study());
  await page.keyboard.press('Control+z'); await settle();
  ok(JSON.stringify(await study()) !== was, 'undo takes a step back');
  await page.keyboard.press('Control+y'); await settle();
  ok(JSON.stringify(await study()) === was && await boreOut() === 'stop', 'redo puts it back');
  const [sheetPage] = await Promise.all([page.context().waitForEvent('page', { timeout: 6000 }).catch(() => null), tool('manufacture-sheet')]);
  await page.waitForTimeout(800);
  const sheetText = sheetPage ? await sheetPage.textContent('body') : await page.evaluate(() => [...document.querySelectorAll('iframe')].map((f) => f.contentDocument?.body?.textContent || '').join(' ') + document.body.textContent);
  ok(/pitch 1\.25 mm/.test(sheetText) && /Ream/.test(sheetText), 'the setup sheet names the cycle and the pitch');
  await shot('mw1751-sheet');
  if (sheetPage) await sheetPage.close(); else await page.keyboard.press('Escape');

  console.log('\n== 6. save and reopen');
  const saved = await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); return { v: P.fileVersion(window.partcraft.part), text: JSON.stringify(window.partcraft.part), study: JSON.stringify(window.partcraft.part.studies.manufacture) }; });
  ok(saved.v >= 259, 'a part with the new cycles needs the new version: ' + saved.v);
  await choose('design');
  await pc(([t]) => window.partcraft.openText(t, 'Plate.partcraft.json'), [saved.text]);
  await built();
  await choose('manufacture');
  await page.click('[data-mtab="ops"]');
  await settle();
  // the same values; the reader writes a record's keys in an order of its own
  const sorted = (v) => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v);
  ok(JSON.stringify(sorted(await study())) === JSON.stringify(sorted(JSON.parse(saved.study))), 'reopened: the same study');
  const again = await res((await study()).ops.findIndex((o) => o.params.cycle === 'tap'));
  ok(!again.error && again.speeds.feed === 1.25 * again.speeds.rpm, 'and the same tap');

  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ':\n    ' + h.problems.join('\n    ') : ''));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { startHarness, cliArgs } = await import('./browser-harness.mjs');
  const h = await startHarness({ ...cliArgs(), exact: false });
  try { await h.open(); await run(h); } catch (err) { await h.failed(err); }
  await h.finish();
}
