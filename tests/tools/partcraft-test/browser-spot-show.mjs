#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-spot-show.mjs — 0.16 MW.1597: an assistant shows a spot (spot_show / spot_clear) at /lab/partcraft, headless
 * Chromium, mesh kernel (PC_EXACT=0). The calls go as MCP messages through the window's own assistant channel; Back, Esc
 * and the switch are clicks and keys. Acceptance (a) to (j) of docs/market-builds/MW.1597.md.
 *   PC_EXACT=0 node tools/partcraft-test/browser-spot-show.mjs [--state file] [--out dir]
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export async function run(h) {
  const { page, ok, pc, built, shot } = h;
  const settle = (ms = 500) => page.waitForTimeout(ms);
  const call = (name, args = {}) => pc(async ([name, args]) => {
    const C = window.partcraft.control;
    const r = await C.handle({ jsonrpc: '2.0', id: Math.floor(performance.now() * 1000), method: 'tools/call', params: { name, arguments: args } }, 'mw1597', { name: 'Helper', version: '1' });
    return r.error ? { isError: true, text: r.error.message } : { isError: !!r.result.isError, text: r.result.content.map((c) => c.text).join('\n'), data: r.result.structuredContent };
  }, [name, args]);
  const cam = () => pc(() => window.partcraft.view.camState());
  const same = (a, b) => ['eye', 'target', 'up'].every((k) => a[k].every((v, i) => Math.abs(v - b[k][i]) < 1e-6)) && Math.abs(a.half - b.half) < 1e-6;
  const section = () => pc(() => { const s = window.partcraft.view.section; return s ? { n: [...s.n], c: s.c } : null; });
  const state = () => pc(() => ({ json: window.partcraft.P.toJSON(window.partcraft.part), undo: window.partcraft.undoDepth }));
  const tips = () => pc(() => (window.partcraft.view.overlays.get('spot')?.children || []).map((g) => g.position.toArray()));
  const barUp = () => pc(() => !!document.querySelector('[data-spot-bar]'));
  const back = async () => { await page.click('[data-spot-back]'); await settle(200); };
  const lookFrom = async (name) => { await pc((n) => { window.partcraft.view.view(n); window.partcraft.view.fit(); }, name); await settle(400); };
  /** Is the spot seen from where the camera is now (on the model as cut)? Through the assistant's own pick_ray. */
  const rayTo = async (at) => {
    const s = await section();
    const dir = await pc(() => { const v = window.partcraft.view; v.camera.updateMatrixWorld(); const e = v.camera.matrixWorld.elements; return [e[8], e[9], e[10]]; });
    const r = await call('pick_ray', { origin: at.map((v, k) => v + dir[k] * 500), direction: dir.map((v) => -v), edgeTolerance: 0, ...(s ? { section: { normal: s.n, height: s.c } } : {}) });
    return r.data?.hit ? { cut: !!r.data.hit.cut, d: r.data.distance } : null;
  };
  const clear = (m) => !!m && !m.cut && m.d > 499.9;
  const faceAt = (ny, y) => pc(([ny, y]) => {
    const f = window.partcraft.regen.faces.find((x) => x.type === 'plane' && x.n && x.n[1] * ny > 0.9 && Math.abs(x.at[1] - y) < 0.01);
    return f ? { name: f.name, at: f.at } : null;
  }, [ny, y]);
  const screen = (at) => pc((at) => { const v = window.partcraft.view, p = v.box.min.clone().fromArray(at).project(v.camera); return [(p.x + 1) / 2, (1 - p.y) / 2]; }, at);

  console.log('\n== 0. a block with a pocket underneath and a closed hollow inside');
  const json = await pc(() => {
    const { P, S } = window.partcraft;
    const part = P.newPart('Spot');
    const box = (x0, y0, x1, y1, depth, more = {}) => {
      const sk = S.newSketch(); S.addRect(sk, [x0, y0], [x1, y1]);
      const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
      P.addFeature(part, 'extrude', { sketch: s.id, depth, ...more });
    };
    box(0, 0, 40, 30, 30);
    box(5, 5, 15, 15, 8, { op: 'cut', reverse: true });
    box(18, 8, 34, 22, 8, { op: 'cut', reverse: true, start: 'offset', startOffset: 14 });
    return JSON.stringify(part);
  });
  await pc((t) => window.partcraft.openText(t, 'Spot.partcraft.json'), json);
  await built(); await settle();
  await pc(() => window.partcraft.control.configure({ enabled: true, groups: ['read'] }));
  const top = await faceAt(1, 30), floor = await faceAt(1, 14), ceil = await faceAt(-1, 22), pocket = await faceAt(-1, 8);
  ok(top && floor && ceil && pocket, 'top, pocket ceiling, hollow floor and hollow ceiling are there');
  const list = await pc(async () => (await window.partcraft.control.handle({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, 'mw1597', { name: 'Helper', version: '1' })).result.tools.filter((t) => t.name.startsWith('spot_')).map((t) => t.name).sort());
  ok(list.join() === 'spot_clear,spot_show', 'the assistant sees spot_show and spot_clear with Read alone: ' + list);
  const before = await state();

  console.log('== a. looking from below, the top face');
  await lookFrom('bottom');
  const c0 = await cam();
  let r = await call('spot_show', { text: 'Look at this <b>top</b> face', face: top.name });
  await settle();
  ok(!r.isError && r.data.visible && r.data.cut === null && r.data.turned > 90, 'shown, turned ' + r.data?.turned + ' degrees, no cut', r.text);
  let p = await screen(top.at);
  ok(p[0] > 1 / 3 && p[0] < 2 / 3 && p[1] > 1 / 3 && p[1] < 2 / 3, 'the face\'s middle is in the middle third: ' + p.map((v) => v.toFixed(2)));
  const hit = await rayTo(top.at);
  ok(clear(hit), 'the ray from the camera to it is free ' + JSON.stringify(hit) + ' ' + JSON.stringify(await pc(() => ({ raf: !!window.partcraft.view.onRender, over: window.partcraft.view.overlays.get('spot')?.children.map((g) => [g.scale.x, g.position.toArray()]), label: document.querySelector('[data-spot-label]')?.style.cssText }))));
  console.log('== d. the arrow and its words');
  let t = await tips();
  ok(t.length === 1 && Math.hypot(...t[0].map((v, k) => v - top.at[k])) < 0.5, 'the arrow\'s tip is at the spot: ' + t[0]);
  ok((await page.textContent('[data-spot-label="1"]')) === 'Look at this <b>top</b> face' && !(await page.$('[data-spot-label] b')), 'the label holds the text, as text');
  ok(/^An assistant is showing: Look at this/.test(await page.textContent('[data-spot-bar] span')), 'the bar says so');
  await shot('spot-a-top');
  const turnOf = () => pc(() => window.partcraft.view.overlays.get('spot').children[0].quaternion.toArray());
  const q0 = await turnOf();
  await pc(() => window.partcraft.view.orbitBy(40, 10)); await settle(600);
  t = await tips();
  ok(Math.hypot(...t[0].map((v, k) => v - top.at[k])) < 0.5 && JSON.stringify(await turnOf()) !== JSON.stringify(q0), 'the person turns the view: the arrow stays on the spot, its tail still up and to the right');
  console.log('== c. Back to my view');
  await back();
  ok(same(await cam(), c0) && (await section()) === null && !(await barUp()) && (await tips()).length === 0, 'the camera is as it was, no section, arrow and bar gone');

  console.log('== b. the floor of the closed hollow');
  await lookFrom('iso');
  const c1 = await cam();
  r = await call('spot_show', { text: 'The floor inside', face: floor.name });
  await settle();
  let s = await section();
  const dist = s ? Math.abs(s.n[0] * floor.at[0] + s.n[1] * floor.at[1] + s.n[2] * floor.at[2] - s.c) : 99;
  ok(!r.isError && r.data.visible && r.data.cut && s && dist <= 0.5, 'cut ' + JSON.stringify(r.data?.cut) + ', the plane ' + dist.toFixed(3) + ' mm from the spot', r.text);
  ok(clear(await rayTo(floor.at)), 'the spot is seen on the cut model');
  ok(await pc(() => window.partcraft.section.active && !!document.querySelector('[data-section]')), 'the Section card shows the cut');
  await pc(() => window.partcraft.section.refresh()); await settle(200);
  ok(JSON.stringify(await section()) === JSON.stringify(s), 'Refresh keeps it');
  await shot('spot-b-hollow');
  r = await call('spot_show', { text: 'And the ceiling', face: ceil.name });
  await settle();
  ok(!r.isError && r.data.visible && r.data.cut && clear(await rayTo(ceil.at)), 'the ceiling of the hollow is seen too: ' + JSON.stringify(r.data?.cut), r.text);
  await shot('spot-b-ceiling');
  console.log('== h. two shows, then Back');
  await back();
  ok(same(await cam(), c1) && (await section()) === null && !(await pc(() => window.partcraft.section.active)), 'Back returns to the view before the first show');

  console.log('== c2. with the person\'s own section on');
  await pc(() => { window.partcraft.section.start(); window.partcraft.section.planeAt('front', -3, false); window.partcraft.view.view('iso'); window.partcraft.view.fit(); });
  await settle();
  const mine = await section(), c2 = await cam();
  r = await call('spot_show', { text: 'x', face: floor.name });
  await settle();
  ok(!r.isError && JSON.stringify(await section()) !== JSON.stringify(mine), 'the assistant\'s cut is on');
  await page.keyboard.press('Escape'); await settle(200);
  ok(JSON.stringify(await section()) === JSON.stringify(mine) && same(await cam(), c2) && !(await barUp()), 'Esc: the person\'s own plane and camera are back ' + JSON.stringify(mine));
  await pc(() => window.partcraft.section.stop());

  console.log('== e, f. nothing changed; cut: no');
  await lookFrom('iso');
  const c3 = await cam();
  r = await call('spot_show', { text: 'x', face: floor.name, cut: 'no' });
  await settle();
  ok(!r.isError && r.data.visible === false && r.data.cut === null && (await section()) === null, 'cut no: no section, visible false', r.text);
  r = await call('spot_clear');
  ok(!r.isError && r.data.cleared === true && same(await cam(), c3) && !(await barUp()), 'spot_clear does what Back does');
  ok((await call('spot_clear')).data.cleared === false, 'nothing to clear: false');
  r = await call('spot_show', { text: 'x', face: top.name, cut: 'yes' });
  await settle();
  ok(!r.isError && r.data.cut && r.data.visible, 'cut yes cuts though the face can be seen', r.text);
  await back();
  const after = await state();
  ok(after.json === before.json && after.undo === before.undo, 'the part and the undo list are unchanged');

  console.log('== i. an edge, a corner, more spots');
  const things = await pc(() => {
    const rg = window.partcraft.regen;
    const i = rg.edges.findIndex((e) => e && Math.abs(e.a[1] - 30) < 0.01 && Math.abs(e.b[1] - 30) < 0.01);
    return { edge: 'E' + i, at: rg.edges[i].at, corner: rg.edges[i].a };
  });
  r = await call('spot_show', { text: 'edge', edge: things.edge }); await settle();
  t = await tips();
  ok(!r.isError && r.data.visible && Math.hypot(...t[0].map((v, k) => v - things.at[k])) < 0.5, 'an edge', r.text);
  r = await call('spot_show', { text: 'corner', point: things.corner }); await settle();
  t = await tips();
  ok(!r.isError && r.data.visible && Math.hypot(...t[0].map((v, k) => v - things.corner[k])) < 0.5, 'a corner', r.text);
  r = await call('spot_show', { text: 'three', face: top.name, also: [{ face: pocket.name }, { edge: things.edge }] }); await settle();
  ok(!r.isError && (await tips()).length === 3 && (await page.textContent('[data-spot-label="3"]')) === '3' && (await pc(() => window.partcraft.view.overlays.get('spot-lit').children.length)) === 3, 'also: two more arrows, numbered 2 and 3, each thing lit', r.text);
  await shot('spot-i-also');
  await back();
  r = await call('spot_show', { text: 'x', face: 'F999' });
  ok(r.isError && /no such face/.test(r.text) && !(await barUp()), 'a spot that is not there is refused: ' + r.text.slice(0, 90));

  console.log('== tabs: opening another file, and going back to the tab');
  await lookFrom('iso');
  const ct = await cam();
  await call('spot_show', { text: 'x', face: floor.name }); await settle();
  await pc(() => window.partcraft.openText(window.partcraft.P.toJSON(window.partcraft.P.newPart('Other')), 'Other.partcraft.json'));
  await built(); await settle(800);
  ok(!(await barUp()) && (await section()) === null && (await tips()).length === 0, 'another file in front: the arrow, the bar and the cut are gone');
  await page.click('[data-ptab-open]:has-text("Spot")');
  await built(); await settle(1500);
  const cb = await cam();
  ok((await section()) === null && cb.target.every((v, i) => Math.abs(v - ct.target[i]) < 1e-3) && Math.abs(cb.half - ct.half) < 1e-3, 'back on its tab: the view from before the spot', JSON.stringify({ ct, cb }));
  console.log('== g. a sketch open, the switch off');
  r = await call('spot_show', { text: 'x', face: floor.name }); await settle();
  const sk = await pc(() => window.partcraft.part.features.find((f) => f.type === 'sketch').id);
  await pc((id) => window.partcraft.editSketch(id), sk); await settle();
  ok(!(await barUp()) && (await section()) === null && (await tips()).length === 0, 'opening a sketch takes the arrow and the cut away');
  const cs = await cam();
  r = await call('spot_show', { text: 'x', face: top.name });
  await settle(300);
  ok(r.isError && /sketch is being edited/.test(r.text) && same(await cam(), cs), 'refused with a sketch open: ' + r.text.slice(0, 90));
  await pc(() => window.partcraft.exitSketch()); await built(); await settle();
  await pc(async () => { await window.partcraft.enterDrawing(); }); await settle(1500);
  if (await pc(() => window.partcraft.mode === 'drawing')) {
    r = await call('spot_show', { text: 'x', face: top.name });
    ok(r.isError && /drawing sheet is open/.test(r.text) && !(await barUp()), 'refused with a drawing sheet open: ' + r.text.slice(0, 90));
    await pc(async () => { await window.partcraft.leaveDrawing(); }); await built(); await settle(1000);
  } else ok(false, 'the drawing sheet could not be opened to try the refusal');
  await lookFrom('iso');
  const c4 = await cam();
  await pc(() => document.querySelector('[data-cmd="settings"], [data-settings], #cc-settings, [data-cmd="view-settings"]')?.click());
  await settle();
  const tick = await pc(() => { const b = document.querySelector('[data-spot-allow]'); return b && { on: b.checked, words: b.closest('label').textContent.trim() }; });
  ok(tick && tick.on && tick.words === 'Let an assistant turn my view to show me a spot', 'Settings, Assistants has the switch, on by default: ' + JSON.stringify(tick));
  await pc(() => { const b = document.querySelector('[data-spot-allow]'); b.scrollIntoView(); b.click(); });
  await pc(() => document.querySelector('dialog[open]')?.close()); await settle(300);
  r = await call('spot_show', { text: 'x', face: top.name });
  await settle(300);
  ok(r.isError && /Let an assistant turn my view to show me a spot/.test(r.text) && same(await cam(), c4) && !(await barUp()), 'switch off: refused, the sentence names it, nothing moves');
  await pc(() => document.querySelector('[data-spot-allow]').click());
  ok((await call('spot_show', { text: 'x', face: top.name })).isError === false, 'switched on again');
  await back();

  console.log('== j. an assembly: a part inside a housing');
  const asmText = await pc(() => {
    const { P, S, A } = window.partcraft;
    const make = (name, boxes) => {
      const part = P.newPart(name);
      for (const [x0, y0, x1, y1, depth, more] of boxes) {
        const sk = S.newSketch(); S.addRect(sk, [x0, y0], [x1, y1]);
        const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
        P.addFeature(part, 'extrude', { sketch: s.id, depth, ...(more || {}) });
      }
      return part;
    };
    const asm = A.newAssembly('Housed');
    const a = A.insertPart(asm, make('Housing', [[0, 0, 40, 30, 30], [8, 6, 32, 24, 16, { op: 'cut', reverse: true, start: 'offset', startOffset: 6 }]]));
    const b = A.insertPart(asm, make('Gear', [[14, 10, 24, 20, 6, { start: 'offset', startOffset: 8 }]]));
    a.name = 'Housing'; b.name = 'Gear';
    return A.toJSON(asm);
  });
  await pc((t) => window.partcraft.openText(t, 'Housed.partcraft-asm.json'), asmText);
  await pc(() => window.partcraft.asmBuilt()); await settle(1000);
  const inner = await pc(() => { const b = [...window.partcraft.asmBuilds.values()][1]; const f = b.faces.find((x) => x.n && x.n[1] > 0.9); return { name: f.name, at: f.at, parts: window.partcraft.asm.instances.map((i) => i.name) }; });
  await lookFrom('iso');
  const c5 = await cam(), aj = await pc(() => window.partcraft.asmText());
  r = await call('spot_show', { text: 'the gear inside', part: 'Gear', face: inner.name });
  await settle();
  s = await section();
  t = await tips();
  ok(!r.isError && r.data.visible && r.data.cut && s && Math.hypot(...t[0].map((v, k) => v - inner.at[k])) < 0.5, 'cut ' + JSON.stringify(r.data?.cut) + ', arrow on the inner part ' + inner.parts + ' ' + JSON.stringify({ t, at: inner.at, s, d: r.data }), r.text);
  // seen in the cut assembly: the middle of the screen is the spot; no part is in front of it there
  p = await screen(inner.at);
  ok(p[0] > 1 / 3 && p[0] < 2 / 3 && p[1] > 1 / 3 && p[1] < 2 / 3, 'framed in the middle ' + p.map((v) => v.toFixed(2)));
  const picked = await pc((at) => {
    const v = window.partcraft.view, r = v.canvas.getBoundingClientRect(), q = v.box.min.clone().fromArray(at).project(v.camera);
    const h = v.pickAt(r.left + (q.x + 1) / 2 * r.width + 1, r.top + (1 - q.y) / 2 * r.height - 2, { planes: false, edges: false });   // just above: below the spot is the cut face
    return h && { name: window.partcraft.asm.instances.find((i) => i.id === h.inst)?.name, point: (h.worldPoint || h.point)?.toArray?.() || h.worldPoint || h.point };
  }, inner.at);
  ok(picked?.name === 'Gear', 'seen on the cut assembly: a click there meets the inner part ' + JSON.stringify(picked));
  await shot('spot-j-assembly');
  await back();
  ok(same(await cam(), c5) && (await section()) === null && (await pc(() => window.partcraft.asmText())) === aj, 'Back restores; the assembly is unchanged');
  r = await call('spot_show', { text: 'x', face: inner.name });
  ok(r.isError && /give part/.test(r.text), 'without part it is refused: ' + r.text.slice(0, 90));
  ok(!h.problems.length, 'no console errors', h.problems.slice(0, 5).join(' | '));
  if (h.problems.length) console.log(h.problems.slice(0, 8).join('\n'));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { startHarness, cliArgs } = await import('./browser-harness.mjs');
  const h = await startHarness(cliArgs());
  try { await run(h); } catch (err) { await h.failed(err); }
  await h.finish();
}
