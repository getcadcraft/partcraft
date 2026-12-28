#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: public_html/assets/apps/partcraft/dev
/**
 * browser-sketch-simplify-drag-bend.mjs — MW.1262 and MW.1441 on https://getcadcraft.com/lab/partcraft, by real clicks and pointer drags:
 * Simplify spline (25 points on a wave, preview, OK, tolerance too small, a closed spline), dragging two picked circles together
 * (a line follows, a rectangle stays, a dimension holds, one Undo), and Alt + drag bending a line into an arc (cursor and hint,
 * bulge of the arc, Horizontal refuses, Escape cancels, back to a line), and an extruded body following a bent side.
 *   timeout 900 tools/gpu-remote/run.sh --session mw1262 --lab --timeout 600 -- tools/partcraft-test/browser-sketch-simplify-drag-bend.mjs
 */
import { startHarness, cliArgs } from './browser-harness.mjs';
const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
const { page, ok, pc, shot } = h;
try {
  const ED = (fn, a) => pc(fn, a);
  const s2p = (p) => pc((p) => { const e = window.partcraft.editor; const r = e.canvas.getBoundingClientRect(); const [x, y] = e.toScreen(p); return [r.left + x, r.top + y]; }, p);
  const status = () => page.textContent('[data-status]');
  const sk = () => pc(() => window.partcraft.editor.sk);
  const ents = async (type) => (await sk()).entities.filter((e) => e.type === type);
  const xy = (id) => pc((id) => { const q = window.partcraft.editor.sk.entities.find((x) => x.id === id); return [q.x, q.y]; }, id);
  const at = async (p) => { const [x, y] = await s2p(p); await page.mouse.move(x, y); };
  const click = async (p, mods = []) => { const [x, y] = await s2p(p); for (const m of mods) await page.keyboard.down(m); await page.mouse.click(x, y); for (const m of mods) await page.keyboard.up(m); await page.waitForTimeout(80); };
  const drag = async (from, to, mid = null, steps = 10) => {
    const a = await s2p(from), b = await s2p(to);
    await page.mouse.move(a[0], a[1]); await page.mouse.down();
    for (let i = 1; i <= steps; i++) { await page.mouse.move(a[0] + (b[0] - a[0]) * i / steps, a[1] + (b[1] - a[1]) * i / steps); await page.waitForTimeout(15); }
    if (mid) await mid();
    await page.mouse.up(); await page.waitForTimeout(150);
  };
  const press = async (k) => { await page.keyboard.press(k); await page.waitForTimeout(120); };
  const undo = async () => { await press('Control+z'); await page.waitForTimeout(250); };
  const depth = () => pc(() => window.partcraft.undoDepth);
  const newSketch = async () => {
    await page.click('[data-cmd="new"]');
    if (await page.$('dialog[open]')) await page.click('dialog[open] button[data-key="discard"]');
    await page.waitForFunction(() => window.partcraft.part.features.length === 0);
    await page.click('[data-plane="front"]');
    await h.tool('sketch');
    await page.waitForFunction(() => window.partcraft.mode === 'sketch');
    await pc(() => window.partcraft.editor.setView({ cx: 50, cy: 10, s: 7 }));
  };
  const more = async (cmd) => { await page.click('[data-sketch-menu] > summary'); await page.click(`[data-sketch-menu] [data-cmd="${cmd}"]`); await page.waitForTimeout(150); };
  const select = () => pc(() => window.partcraft.editor.setTool('select'));

  console.log('\n== simplify spline');
  await newSketch();
  const wave = Array.from({ length: 25 }, (_, i) => [i * 4, +(8 * Math.sin(i / 24 * 3 * Math.PI)).toFixed(3)]);
  await pc(() => { window.partcraft.editor.autoRelations = false; window.partcraft.editor.setTool('spline'); });
  await page.keyboard.down('Alt');   // holds the level and plumb guides off while the wave is clicked
  for (const p of wave) await click(p);
  await page.keyboard.up('Alt');
  await press('Enter');
  await pc(() => { window.partcraft.editor.autoRelations = true; });
  let sp = (await ents('spline'))[0];
  ok(sp && sp.pts.length === 25, `a spline through ${sp?.pts.length} points drawn by clicks`);
  const ends = [await xy(sp.pts[0]), await xy(sp.pts.at(-1))];
  await select();
  const onCurve = await pc((id) => { const e = window.partcraft.editor; const s = e.sk.entities.find((x) => x.id === id); const p = s.pts.map((q) => e.sk.entities.find((x) => x.id === q)); return [(p[2].x + p[3].x) / 2, (p[2].y + p[3].y) / 2]; }, sp.id);
  await click(onCurve);
  ok(await pc((id) => window.partcraft.editor.sel.has(id), sp.id), 'the spline is picked');
  await more('sk-simplify');
  await page.waitForSelector('[data-simplify-card]');
  await page.fill('[data-simplify-tol]', '0.05');
  await page.waitForFunction(() => /points/.test(document.querySelector('[data-simplify-said]')?.textContent || '') && !document.querySelector('[data-simplify-ok]').disabled, null, { timeout: 60000 });
  const said = await page.textContent('[data-simplify-said]');
  ok((await ents('spline'))[0].pts.length === 25, `preview, nothing changed yet: "${said}"`);
  await shot('mw1262-simplify-preview');
  const d0 = await depth();
  await page.click('[data-simplify-ok]'); await page.waitForTimeout(400);
  sp = (await ents('spline'))[0];
  const st = await status();
  const m = st.match(/(\d+) to (\d+) points, moved at most ([\d.]+) mm/);
  ok(m && +m[1] === 25 && +m[2] === sp.pts.length && sp.pts.length <= 18 && +m[3] <= 0.05, `OK: "${st}" (${sp.pts.length} points)`);
  const after = [await xy(sp.pts[0]), await xy(sp.pts.at(-1))];
  ok(JSON.stringify(after) === JSON.stringify(ends), 'the end points are where they were');
  ok(Number.isFinite(sp.a0) && Number.isFinite(sp.a1) && await depth() === d0 + 1, 'end directions kept, one undo step');
  await undo();
  ok((await ents('spline'))[0].pts.length === 25, 'Undo gives the 25 points back');
  await pc((id) => { window.partcraft.editor.sel = new Set([id]); window.partcraft.editor.draw(); }, sp.id);
  await more('sk-simplify');
  await page.fill('[data-simplify-tol]', '0.000001');
  await page.waitForFunction(() => /No point/.test(document.querySelector('[data-simplify-said]')?.textContent || ''), null, { timeout: 60000 });
  ok(await page.isDisabled('[data-simplify-ok]') && (await ents('spline'))[0].pts.length === 25, `tolerance too small: "${await page.textContent('[data-simplify-said]')}", OK is off`);
  await page.click('[data-simplify-cancel]');
  // a closed spline
  await newSketch();
  await pc(() => { const e = window.partcraft.editor; e.autoRelations = false; e.setTool('spline'); });
  const ring = Array.from({ length: 20 }, (_, i) => [+(50 + 30 * Math.cos(i / 20 * 2 * Math.PI)).toFixed(3), +(10 + 20 * Math.sin(i / 20 * 2 * Math.PI)).toFixed(3)]);
  await page.keyboard.down('Alt');
  for (const p of ring) await click(p);
  await click(ring[0]);
  await page.keyboard.up('Alt');
  await pc(() => { window.partcraft.editor.autoRelations = true; });
  sp = (await ents('spline'))[0];
  ok(sp?.closed && sp.pts.length === 20, 'a closed spline of 20 points');
  await select();
  await pc((id) => { window.partcraft.editor.sel = new Set([id]); window.partcraft.editor.draw(); }, sp.id);
  await more('sk-simplify');
  await page.fill('[data-simplify-tol]', '0.1');
  await page.waitForFunction(() => !document.querySelector('[data-simplify-ok]').disabled, null, { timeout: 60000 });
  await press('Enter');
  await page.waitForTimeout(300);
  sp = (await ents('spline'))[0];
  ok(sp.closed && sp.pts.length < 18, `closed spline simplified to ${sp.pts.length}: "${await status()}"`);

  console.log('\n== drag several picked curves');
  await newSketch();
  await pc(() => window.partcraft.editor.setTool('rect'));
  await click([0, 0]); await click([20, 10]);
  await pc(() => window.partcraft.editor.setTool('circle'));
  await click([50, -18]); await click([55, -18]);
  await click([70, -18]); await click([74, -18]);
  await pc(() => window.partcraft.editor.setTool('line'));
  await click([50, -18]); await click([20, 0]);
  await press('Escape');
  await select();
  let circles = await ents('circle');
  ok(circles.length === 2 && (await ents('line')).length === 5, 'a rectangle, two circles and a line drawn');
  const [c1, c2] = circles;
  const rect = async () => { const L = (await ents('line')).slice(0, 4); const q = []; for (const l of L) q.push(await xy(l.p1), await xy(l.p2)); return JSON.stringify(q.map((p) => p.map((v) => +v.toFixed(6)))); };
  const lineEnd = async () => xy((await ents('line'))[4].p1);
  await click([50, -23]);                      // circle 1 on its rim
  await click([70, -22], ['Shift']);            // and circle 2
  ok(await pc((ids) => ids.every((i) => window.partcraft.editor.sel.has(i)) && window.partcraft.editor.sel.size === 2, [c1.id, c2.id]), 'both circles picked, not the line');
  const before = { a: await xy(c1.c), b: await xy(c2.c), rect: await rect(), d: await depth() };
  let live = null;
  await drag([50, -23], [56, -19], async () => { live = [await xy(c1.c), await xy(c2.c), await lineEnd()]; });
  const a1 = await xy(c1.c), b1 = await xy(c2.c);
  const moved = (p, q) => [q[0] - p[0], q[1] - p[1]];
  const da = moved(before.a, a1), db = moved(before.b, b1);
  ok(Math.abs(da[0] - 6) < 0.3 && Math.abs(da[1] - 4) < 0.3 && Math.abs(da[0] - db[0]) < 1e-6 && Math.abs(da[1] - db[1]) < 1e-6, `both circles moved by ${da.map((v) => v.toFixed(2))}`);
  ok(live && Math.abs(live[0][0] - a1[0]) < 0.3 && Math.abs(live[2][0] - live[0][0]) < 1e-6, 'live while the button is down, the line end with the center');
  ok(Math.abs((await lineEnd())[0] - a1[0]) < 1e-6 && await rect() === before.rect, 'the line stretches, the rectangle stays');
  ok((await ents('circle'))[0].r === c1.r && await depth() === before.d + 1, 'radii unchanged, one undo step');
  await shot('mw1262-group-drag');
  await undo();
  ok(JSON.stringify(await xy(c1.c)) === JSON.stringify(before.a) && JSON.stringify(await xy(c2.c)) === JSON.stringify(before.b), 'one Undo restores both');
  // a dimension from circle 1's center to the origin
  await pc(() => window.partcraft.editor.setTool('dimension'));
  await click([50, -18]); await click([0, 0]); await click([20, -8]);
  await press('Enter'); await press('Escape');
  await select();
  const R = await pc(() => window.partcraft.editor.sk.constraints.find((c) => c.type === 'distance')?.value);
  ok(Math.abs(R - Math.hypot(50, 18)) < 0.3, `dimension center to origin ${R?.toFixed(3)}`);
  await pc((ids) => { window.partcraft.editor.sel = new Set(ids); window.partcraft.editor.draw(); }, [c1.id, c2.id]);
  const s0 = { a: await xy(c1.c), b: await xy(c2.c) };
  await drag([70, -22], [76, -18]);
  const a2 = await xy(c1.c), b2 = await xy(c2.c);
  ok(Math.abs(Math.hypot(...a2) - R) < 1e-6 && Math.hypot(...moved(s0.a, a2)) < 10, `the held circle slid on its distance: ${moved(s0.a, a2).map((v) => v.toFixed(2))}`);
  ok(Math.abs(moved(s0.b, b2)[0] - 6) < 0.3 && Math.abs((await lineEnd())[0] - a2[0]) < 1e-6 && await rect() === before.rect, 'the free circle went the whole way; line and rectangle as they should');
  await undo();
  ok(JSON.stringify(await xy(c1.c)) === JSON.stringify(s0.a), 'one Undo restores');
  // one unpicked curve drags as before: circle 2's rim changes its radius
  await pc(() => { window.partcraft.editor.sel.clear(); window.partcraft.editor.draw(); });
  await drag([70, -22], [70, -24]);
  ok(Math.abs((await ents('circle'))[1].r - 6) < 0.3, 'an unpicked circle rim still changes its radius');

  console.log('\n== Alt + drag bends a line');
  await newSketch();
  await pc(() => window.partcraft.editor.setTool('line'));
  await click([0, 0]); await click([30, 8]);
  await press('Escape');
  await select();
  let line = (await ents('line'))[0];
  const cur = () => pc(() => window.partcraft.editor.canvas.dataset.bend || '');
  await at([15, 4]); await page.keyboard.down('Alt'); await at([15.2, 4.05]); await page.waitForTimeout(100);
  ok(await cur() === 'yes' && /bend/i.test(await status()), `bend cursor and hint: "${await status()}"`);
  ok(await pc(() => getComputedStyle(window.partcraft.editor.canvas).cursor.startsWith('url(')), 'the pointer shows the bend cursor');
  await page.keyboard.up('Alt');
  ok(await cur() === '', 'letting Alt go takes the cursor back');
  let d = await depth();
  await page.keyboard.down('Alt');
  await drag([15, 4], [12, 14], async () => { ok((await ents('line')).length === 1 && await pc(() => !!window.partcraft.editor.drag?.through), 'live: the arc follows while dragging'); await shot('mw1262-bend-live'); });
  await page.keyboard.up('Alt');
  let arc = (await ents('arc'))[0];
  ok(arc && arc.id === line.id && [arc.s, arc.e].sort().join() === [line.p1, line.p2].sort().join() && !(await ents('line')).length && await depth() === d + 1, 'the line is an arc with the same end points, one undo step');
  const radiusThrough = async (p) => { const c = await xy(arc.c), s = await xy(arc.s); return Math.abs(Math.hypot(p[0] - c[0], p[1] - c[1]) - Math.hypot(s[0] - c[0], s[1] - c[1])); };
  ok(await radiusThrough([12, 14]) < 0.2 && JSON.stringify(await xy(line.p1)) === JSON.stringify([0, 0]), 'it passes through the pointer, ends fixed');
  // the arc's bulge
  await page.keyboard.down('Alt');
  await drag([12, 14], [15, -6]);
  await page.keyboard.up('Alt');
  arc = (await ents('arc'))[0];
  ok(arc && await radiusThrough([15, -6]) < 0.2, 'Alt-drag on the arc changes the bulge');
  await shot('mw1262-bend-arc');
  // back to the chord
  await page.keyboard.down('Alt');
  await drag([15, -6], [15, 4.3]);
  await page.keyboard.up('Alt');
  ok((await ents('line')).length === 1 && !(await ents('arc')).length && (await ents('point')).length === 2, 'near the straight chord it snaps back to a line');
  // Escape
  d = await depth();
  const same = JSON.stringify(await sk());
  await page.keyboard.down('Alt');
  await drag([15, 4], [15, 16], async () => { await page.keyboard.press('Escape'); });
  await page.keyboard.up('Alt');
  ok(JSON.stringify(await sk()) === same && await depth() === d, `Escape during the drag cancels: "${await status()}"`);
  // Horizontal refuses
  await pc(() => window.partcraft.editor.setTool('line'));
  await click([50, 20]); await click([80, 20]);
  await press('Escape');
  await select();
  ok(await pc(() => window.partcraft.editor.sk.constraints.some((c) => c.type === 'horizontal')), 'a level line has its Horizontal relation');
  const s1 = JSON.stringify(await sk());
  await page.keyboard.down('Alt');
  await at([65, 20]); await at([65.1, 20]); await page.waitForTimeout(100);
  const hint = await status();
  ok(await cur() === 'no' && /Horizontal/.test(hint), `held line: "${hint}"`);
  await drag([65, 20], [65, 30]);
  await page.keyboard.up('Alt');
  ok(JSON.stringify(await sk()) === s1, 'not bent');
  // a length dimension refuses
  await pc(() => window.partcraft.editor.setTool('dimension'));
  await click([15, 4]); await click([10, 12]);
  await press('Enter'); await press('Escape');
  await select();
  await page.keyboard.down('Alt');
  await at([20, 5.33]); await at([20.1, 5.36]); await page.waitForTimeout(100);
  await page.keyboard.up('Alt');
  const dimmed = await pc(() => window.partcraft.editor.sk.constraints.filter((c) => c.type !== 'horizontal').map((c) => c.type + ':' + c.refs.join(',')));
  ok(dimmed.length >= 1 && /Not bent/.test(await status()), `dimensioned line (${dimmed}) : "${await status()}"`);

  console.log('\n== an extruded sketch follows a bent side');
  await newSketch();
  await pc(() => window.partcraft.editor.setTool('rect'));
  await click([0, 0]); await click([40, 20]);
  await press('Escape');
  await select();
  await h.tool('exit-sketch');
  await page.waitForFunction(() => window.partcraft.mode === 'model');
  await h.tool('extrude'); await page.waitForTimeout(500);
  if (await page.$('dialog[open]')) await page.click('dialog[open] button[data-key="ok"]');
  await h.built();
  const vol = () => pc(() => window.partcraft.regen?.stats?.volume);
  const v0 = await vol();
  const sid = await pc(() => window.partcraft.part.features.find((f) => f.type === 'sketch').id);
  await page.dblclick(`[role="treeitem"][data-id="${sid}"]`);
  await page.waitForFunction(() => window.partcraft.mode === 'sketch');
  await pc(() => { window.partcraft.editor.setView({ cx: 20, cy: 10, s: 7 }); window.partcraft.editor.setTool('select'); });
  // the bottom side carries Horizontal from the rectangle: take that one relation off, then bend it
  await pc(() => window.partcraft.commit('free', () => { const sk = window.partcraft.editor.sk; const at = (i) => sk.entities.find((x) => x.id === i); const low = sk.entities.find((e) => e.type === 'line' && at(e.p1).y === 0 && at(e.p2).y === 0); sk.constraints = sk.constraints.filter((c) => !c.refs.includes(low.id)); }));
  await page.keyboard.down('Alt');
  await drag([20, 0], [20, -8]);
  await page.keyboard.up('Alt');
  ok((await ents('arc')).length === 1, 'the bottom side is an arc');
  await h.tool('exit-sketch');
  await page.waitForFunction(() => window.partcraft.mode === 'model');
  await h.built();
  const v1 = await vol();
  ok(v0 > 0 && v1 > v0 * 1.2, `the body followed: volume ${v0?.toFixed(1)} → ${v1?.toFixed(1)}`);
  await shot('mw1262-extrude-bent');
  // ---- MW.1441: smooth joins, splines, ellipses, free curves
  console.log('\n== MW.1441');
  await page.evaluate(async () => {
    const url = (f) => '/assets/apps/partcraft/dev/' + f;
    window.mw = { S: await import(url('sketch.js')), SP: await import(url('sketch-spline.js')), BD: await import(url('sketch-bend.js')) };
  });
  const fresh = async (make, arg) => {
    // one sketch for all of these (the app keeps a limited number of files open)
    const got = await pc(([src, a]) => { let out; window.partcraft.commit('free', () => { const sk = window.partcraft.editor.sk; sk.entities = []; sk.constraints = []; out = new Function('S', 'sk', 'a', src)(window.mw.S, sk, a); }); window.partcraft.editor.sel.clear(); return out; }, [make, arg]);
    await pc(() => { window.partcraft.editor.setView({ cx: 30, cy: 5, s: 10 }); window.partcraft.editor.setTool('select'); });
    await page.waitForTimeout(150);
    return got;
  };
  const altDrag = async (from, to, mid = null, shift = false) => {
    await page.keyboard.down('Alt'); if (shift) await page.keyboard.down('Shift');
    await drag(from, to, mid);
    if (shift) await page.keyboard.up('Shift'); await page.keyboard.up('Alt');
  };
  const off = (id, q) => pc(([id, q]) => window.mw.BD.offCurve(window.partcraft.editor.sk, id, q), [id, q]);
  const middleOf = (id) => pc((id) => { const sk = window.partcraft.editor.sk; const c = window.mw.S.curveBS(sk, sk.entities.find((e) => e.id === id)); const [a, b] = window.mw.SP.domain(c); return window.mw.SP.pointAt(c, (a + b) / 2); }, id);
  const pts = async (ids) => JSON.stringify(await Promise.all(ids.map(xy)));
  await newSketch();
  const six = [[0, 0], [10, 6], [20, -4], [30, 5], [40, -3], [50, 0]];
  for (const kind of ['fit', 'control']) {
    const made = await fresh('return S.addSpline(sk, a.six, { kind: a.kind });', { six, kind });
    const hold = [0, 1, 4, 5].map((i) => made.pts[i]);
    const was = await pts(hold), mid = await middleOf(made.id), to = [mid[0], mid[1] + 4], d0 = await depth();
    let live = false;
    await altDrag(mid, to, async () => { live = await pc(() => !!window.partcraft.editor.drag?.plan?.ok); await shot('mw1441-' + kind + '-live'); });
    const gap = await off(made.id, to);
    ok(live && gap < 0.01 && await pts(hold) === was && await depth() === d0 + 1, `${kind} spline: through the pointer within ${gap.toExponential(1)}, ends and first and last inner points held: "${await status()}"`);
  }
  const el = await fresh('return S.addEllipse(sk, [30, 5], [50, 5], 8);');
  await altDrag([31, 12.98], [31, 17]);
  let e = (await ents('ellipse'))[0];
  ok(e && Math.abs(e.r - 12 / Math.sqrt(1 - 0.0025)) < 0.3 && JSON.stringify(await xy(el.m)) === '[50,5]' && JSON.stringify(await xy(el.c)) === '[30,5]', `ellipse: short radius 8 → ${e.r.toFixed(3)}, long radius and center kept: "${await status()}"`);
  const half = await fresh('return S.addEllipse(sk, [30, 5], [50, 5], 8, { s: [50, 5], e: [10, 5] });');
  await altDrag([30, 13], [30, 17]);
  e = (await ents('ellipse'))[0];
  const hs = await xy(half.s), he = await xy(half.e);
  ok(e && Math.abs(e.r - 12) < 0.3 && Math.hypot(hs[0] - 50, hs[1] - 5) < 1e-9 && Math.hypot(he[0] - 10, he[1] - 5) < 1e-9, `part of an ellipse: both ends kept (${hs}; ${he}), radius ${e.r.toFixed(3)}`);
  await shot('mw1441-ellipse');
  await fresh('S.addCircle(sk, [30, 5], 10);');
  const c0 = JSON.stringify(await sk());
  await altDrag([40, 5], [44, 8]);
  ok(JSON.stringify(await sk()) === c0 && /circle/i.test(await status()), `a circle is not bent: "${await status()}"`);

  const pairSrc = `const l = S.addLine(sk, [0, 0], [30, 0]), ar = S.addArc(sk, [30, 10], [30, 0], [40, 10]);
    const arc = sk.entities.find((x) => x.id === ar.id);
    S.addConstraint(sk, 'coincident', [l.p2, arc.s]); S.addConstraint(sk, 'tangent', [l.id, ar.id]);
    if (a) { S.addConstraint(sk, 'horizontal', [l.id]); S.addConstraint(sk, 'fix', [l.p1]); }
    return { l, a: arc };`;
  const smooth = (lid, aid) => pc(([lid, aid]) => { const sk = window.partcraft.editor.sk, S = window.mw.S, BD = window.mw.BD; const l = S.byId(sk, lid), a = S.byId(sk, aid); const u = BD.leaving(sk, l, l.p2), v = BD.leaving(sk, a, a.s); return [u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]]; }, [lid, aid]);
  let pair = await fresh(pairSrc, false);
  const arcMid = [30 + 10 * Math.SQRT1_2, 10 - 10 * Math.SQRT1_2];
  await altDrag(arcMid, [arcMid[0] + 3 * Math.SQRT1_2, arcMid[1] - 3 * Math.SQRT1_2], () => shot('mw1441-join-live'));
  let [cross, dot] = await smooth(pair.l.id, pair.a.id);
  ok(Math.abs(cross) < 1e-9 && dot < 0 && await pts([pair.l.p2]) === '[[30,0]]' && Math.abs((await xy(pair.l.p1))[1]) > 1, `tangent join stayed smooth, the line turned: "${await status()}"`);
  await shot('mw1441-join');
  pair = await fresh(pairSrc, true);
  const h0 = JSON.stringify(await sk());
  await altDrag(arcMid, [arcMid[0] + 3, arcMid[1] - 3]);
  ok(JSON.stringify(await sk()) === h0 && /(Horizontal|Fix)/.test(await status()), `held line: "${await status()}"`);

  const rectSrc = `const r = [[10, 0], [40, 0], [40, 20], [10, 20]];
    const ls = r.map((p, i) => S.addLine(sk, p, r[(i + 1) % 4]));
    ls.forEach((l, i) => S.addConstraint(sk, 'coincident', [l.p2, ls[(i + 1) % 4].p1]));
    ls.forEach((l, i) => S.addConstraint(sk, i % 2 ? 'vertical' : 'horizontal', [l.id]));
    if (a) S.addConstraint(sk, 'distance', [ls[2].id]);
    return ls;`;
  let ls = await fresh(rectSrc, false);
  const r0 = JSON.stringify(await sk()), d1 = await depth();
  await altDrag([25, 20], [25, 28], () => shot('mw1441-free-live'), true);
  let free = (await ents('spline'))[0];
  const st1 = await status();
  ok(free && free.id === ls[2].id && free.pts.length === 3 && await off(free.id, [25, 28]) < 0.2 && /Dropped/.test(st1) && await depth() === d1 + 1, `Alt+Shift: the side is a free curve through the pointer: "${st1}"`);
  ok((await sk()).constraints.filter((c) => c.type === 'coincident').length === 4, 'both joins still coincident');
  await shot('mw1441-free');
  await undo();
  ok(JSON.stringify(await sk()) === r0, 'one Undo gives the line back with its relations');
  ls = await fresh(rectSrc, true);
  const r1 = JSON.stringify(await sk());
  await altDrag([25, 20], [25, 28], null, true);
  ok(JSON.stringify(await sk()) === r1 && /dimension/i.test(await status()), `a dimensioned side is refused: "${await status()}"`);
  await fresh(rectSrc, false);
  await h.tool('exit-sketch');
  await page.waitForFunction(() => window.partcraft.mode === 'model');
  await h.tool('extrude'); await page.waitForTimeout(500);
  if (await page.$('dialog[open]')) await page.click('dialog[open] button[data-key="ok"]');
  await h.built();
  const w0 = await vol();
  const sid2 = await pc(() => window.partcraft.part.features.find((f) => f.type === 'sketch').id);
  await page.dblclick(`[role="treeitem"][data-id="${sid2}"]`);
  await page.waitForFunction(() => window.partcraft.mode === 'sketch');
  await pc(() => { window.partcraft.editor.setView({ cx: 30, cy: 10, s: 10 }); window.partcraft.editor.setTool('select'); });
  await altDrag([25, 20], [25, 28], null, true);
  await h.tool('exit-sketch');
  await page.waitForFunction(() => window.partcraft.mode === 'model');
  await h.built();
  const w1 = await vol();
  ok((await pc(() => window.partcraft.part.features.length)) === 2 && w0 > 0 && w1 > w0 * 1.1, `the changed profile extrudes to a solid: volume ${w0?.toFixed(1)} → ${w1?.toFixed(1)}`);
  await shot('mw1441-extrude');
  ok(!h.problems.length, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
} catch (e) { await h.failed(e); }
await h.finish();
