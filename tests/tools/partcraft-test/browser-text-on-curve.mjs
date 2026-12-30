#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
/**
 * browser-text-on-curve.mjs — MW.1275 on the page as it ships (https://getcadcraft.com/lab/partcraft): sketch text along a curve. An arc
 * of radius 40 and a text placed with the Text tool; Along a curve and a real click on the arc; Start at, Side, Across and Offset from the
 * panel; the arc's end dragged; too many letters; Extrude; the arc removed; then a line, a circle and a spline.
 *   PC_EXACT=0 node tools/partcraft-test/browser-text-on-curve.mjs [--state <file>] [--out <dir>]
 */
import { startHarness, cliArgs } from './browser-harness.mjs';
// gpu-with: public_html/assets/apps/partcraft/dev

const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
const { page, ok, pc, built, statusText } = h;
const shot = process.env.PC_NOSHOT ? async () => {} : h.shot;   // screenshots are the slow part on a software GPU

const info = () => pc(() => {
  const sk = window.partcraft.part.features.find((f) => f.type === 'sketch').sketch, t = sk.texts?.[0];
  if (!t) return null;
  const pts = [];
  for (const l of t.path ? t.placed : []) for (let i = 0; i < l.length; i += 2) pts.push([l[i], l[i + 1]]);
  const radii = pts.map((p) => Math.hypot(...p));
  return { text: t.text, path: t.path || null, dropped: t.dropped || 0, loops: t.loops.length, placed: t.placed?.length ?? null, lost: !!t.pathLost,
    rmin: Math.min(...radii), rmax: Math.max(...radii), ymin: Math.min(...pts.map((p) => p[1])), ymax: Math.max(...pts.map((p) => p[1])), x: t.x, y: t.y, angle: t.angle, xmin: Math.min(...pts.map((p) => p[0])), xmax: Math.max(...pts.map((p) => p[0])), first: pts[0] || null };
});
const screen = (p) => pc((p) => { const e = window.partcraft.editor, r = e.canvas.getBoundingClientRect(), [x, y] = e.toScreen(p); return [x + r.left, y + r.top]; }, p);
const click = async (p) => { const q = await screen(p); await page.mouse.click(q[0], q[1]); await page.waitForTimeout(150); };
const panel = () => page.locator('[data-text]').textContent();
const pick = async (field, value) => { await page.locator(`[data-text-path-field="${field}"]`).selectOption(value); await page.waitForTimeout(350); };
// the Blocks card floats over the drawing while something is selected: put it out of the way of the clicks
const noCard = () => pc(() => { const n = window.partcraft.editor.blockUi?.card?.node; if (n) n.style.display = 'none'; });
const along = async (at) => { await noCard(); await page.locator('[data-text-path]').click(); await click(at); await page.waitForFunction(() => window.partcraft.part.features.find((f) => f.type === 'sketch').sketch.texts[0].path, null, { timeout: 15000 }); await page.waitForTimeout(300); };

try {
  if (process.env.PC_ONLY !== '1620') {   // the two parts together take over five minutes on a software GPU: each can be run alone
  const sid = await pc(() => {
    const w = window.partcraft;
    const f = w.commit('MW1275 sketch', () => w.P.addFeature(w.part, 'sketch', { plane: { kind: 'base', name: 'front' } }));
    w.editSketch(f.id, true);
    return f.id;
  });
  await page.waitForFunction(() => window.partcraft.mode === 'sketch');
  const ids = await pc(async () => {
    const S = await import('/assets/apps/partcraft/dev/sketch.js');
    const e = window.partcraft.editor;
    let got;
    e.runTool('arc', (sk) => {
      got = { arc: S.addArc(sk, [0, 0], [40, 0], [-40, 0], { construction: true }).id };
      return {};
    });
    e.host.changed(); e.draw();
    return got;
  });
  await pc(() => { const e = window.partcraft.editor; const r = e.canvas.getBoundingClientRect(); e.setView({ cx: 0, cy: 10, s: Math.min(r.width, r.height) / 140 }); });

  console.log('\n== type CADCRAFT and put it along the arc');
  await pc(() => document.querySelector('[data-cmd="tool-text"]').click());
  await click([-30, -25]);
  await page.waitForFunction(() => window.partcraft.editor.sel.size === 1 && window.partcraft.editor.tool === 'select', null, { timeout: 15000 });
  const words = page.locator('[data-text-words]');
  await words.fill('CADCRAFT'); await words.dispatchEvent('change'); await page.waitForTimeout(400);
  await page.locator('[data-text-field="size"]').fill('8'); await page.locator('[data-text-field="size"]').dispatchEvent('change'); await page.waitForTimeout(400);
  await along([0, 40]);
  let t = await info();
  ok(t.path.curve === ids.arc && t.path.side === 1 && t.path.start === 'start', 'Along a curve + a click on the arc: the text is on it');
  ok(t.rmin > 39.5 && t.rmax < 48.6 && t.dropped === 0, `letters stand on the outer side (radius ${t.rmin.toFixed(2)}..${t.rmax.toFixed(2)})`);
  await shot('curve-1-start');
  await pick('start', 'middle');
  let m = await info();
  ok(Math.abs(m.xmin + m.xmax) < 3   /* ink is not quite the advance width */, `Start at Middle: centered on top (x ${m.xmin.toFixed(2)}..${m.xmax.toFixed(2)})`);
  await shot('curve-2-middle');
  await pick('start', 'end');
  const e = await info();
  ok(e.xmin > m.xmin + 5, `Start at End: moved to the end of the arc (x ${e.xmin.toFixed(2)}..${e.xmax.toFixed(2)})`);
  await pick('start', 'middle');
  await page.locator('[data-text-path-field="side"]').check(); await page.waitForTimeout(400);
  t = await info();
  ok(t.path.side === -1 && t.rmax < 40.4, `Side: inner side (radius ${t.rmin.toFixed(2)}..${t.rmax.toFixed(2)})`);
  await shot('curve-3-inner');
  await page.locator('[data-text-path-field="side"]').uncheck(); await page.waitForTimeout(400);
  await pick('across', 'center');
  t = await info();
  ok(t.rmin < 37 && t.rmax > 43, `Across Centered (radius ${t.rmin.toFixed(2)}..${t.rmax.toFixed(2)})`);
  await pick('across', 'below');
  t = await info();
  ok(t.rmax < 40.6, `Across Below (radius ${t.rmin.toFixed(2)}..${t.rmax.toFixed(2)})`);
  await pick('across', 'above');
  const off = page.locator('[data-text-path-field="offset"]');
  await off.fill('3'); await off.dispatchEvent('change'); await page.waitForTimeout(400);
  t = await info();
  ok(t.path.offset === 3 && t.rmin > 42.5, `Offset 3 mm lifts the baseline (radius from ${t.rmin.toFixed(2)})`);
  await shot('curve-4-offset');

  console.log('\n== drag the arc\'s end: the text follows');
  await pick('start', 'start');   // reading starts at the arc's left end, the one dragged
  const before = await info();
  const from = await screen([-40, 0]), to = await screen([-28.3, -28.3]);
  await page.mouse.move(from[0], from[1]); await page.mouse.down();
  for (let j = 1; j <= 8; j++) await page.mouse.move(from[0] + (to[0] - from[0]) * j / 8, from[1] + (to[1] - from[1]) * j / 8);
  await page.mouse.up(); await page.waitForTimeout(400);
  const after = await info();
  ok(Math.hypot(after.first[0] - before.first[0], after.first[1] - before.first[1]) > 5 && after.rmin > 42, `the text moved with the end (first point ${before.first.map((v) => v.toFixed(1))} → ${after.first.map((v) => v.toFixed(1))})`);
  await shot('curve-5-dragged');

  console.log('\n== more letters than the arc holds');
  await click(after.first);
  if (!(await page.locator('[data-text]').count())) await pc(() => { const e = window.partcraft.editor; e.sel.clear(); e.sel.add(window.partcraft.part.features[0].sketch.texts[0].id); e.host.changed(); });
  await pick('start', 'start');
  await page.locator('[data-text-words]').fill('CADCRAFT CADCRAFT CADCRAFT CADCRAFT'); await page.locator('[data-text-words]').dispatchEvent('change'); await page.waitForTimeout(500);
  t = await info();
  ok(t.dropped > 0 && t.placed < t.loops && new RegExp(`${t.dropped} letters do not fit on the curve`).test(await panel()), `the panel says "${t.dropped} letters do not fit on the curve"`);
  await shot('curve-6-too-long');
  await page.locator('[data-text-words]').fill('CADCRAFT'); await page.locator('[data-text-words]').dispatchEvent('change'); await page.waitForTimeout(500);

  console.log('\n== Extrude');
  const ink = await info();
  await pc((id) => { const w = window.partcraft; w.exitSketch(); return w.commit('MW1275 extrude', () => w.P.addFeature(w.part, 'extrude', { sketch: id, op: 'add', end: 'blind', depth: 3 })).id; }, sid);
  await built();
  const r = await pc(() => { const g = window.partcraft.regen; return { vol: g.stats?.volume, min: g.stats?.bbox.min, max: g.stats?.bbox.max, bad: [...g.results].filter(([, x]) => x.status !== 'ok').map(([k, x]) => k + ': ' + x.message) }; });
  ok(!r.bad.length && r.vol > 100 && Math.abs(r.min[0] - ink.xmin) < 0.01 && Math.abs(r.max[0] - ink.xmax) < 0.01 && Math.abs(r.min[1] - ink.ymin) < 0.01 && Math.abs(r.max[1] - ink.ymax) < 0.01, `letter solids along the arc (volume ${r.vol?.toFixed(1)}, y ${r.min?.[1].toFixed(1)}..${r.max?.[1].toFixed(1)})${r.bad.length ? ' ' + r.bad : ''}`);
  await shot('curve-7-extruded');

  console.log('\n== the curve removed');
  await pc((id) => window.partcraft.editSketch(id, true), sid);
  await page.waitForFunction(() => window.partcraft.mode === 'sketch');
  await page.waitForTimeout(300);
  const was = await info();
  await pc((a) => { const e = window.partcraft.editor; e.setTool('select'); e.sel.clear(); e.sel.add(a); e.deleteSelection(); }, ids.arc);
  await page.waitForTimeout(400);
  t = await info();
  ok(t.path === null && t.lost && Math.abs(t.x - was.x) < 1e-6 && Math.abs(t.y - was.y) < 1e-6, `the arc deleted: plain text where it stood (${t.x.toFixed(2)}, ${t.y.toFixed(2)}, ${t.angle.toFixed(1)}°)`);
  await pc(() => { const e = window.partcraft.editor; e.sel.clear(); e.sel.add(window.partcraft.part.features[0].sketch.texts[0].id); e.host.changed(); });
  await page.waitForTimeout(200);
  ok(/curve this text ran along is gone/.test(await panel()), 'and the panel says so');
  await shot('curve-8-lost');

  console.log('\n== a line, a circle, a spline');
  const other = await pc(async () => {
    const S = await import('/assets/apps/partcraft/dev/sketch.js');
    const e = window.partcraft.editor, got = {};
    e.runTool('curves', (sk) => {
      got.line = S.addLine(sk, [-40, -30], [40, -20], { construction: true }).id;
      got.circle = S.addCircle(sk, [0, 10], 18, { construction: true }).id;
      const sp = S.addSpline(sk, [[-45, 45], [-15, 58], [15, 45], [45, 55]].map(([x, y]) => S.addPoint(sk, x, y)), { construction: true });
      got.spline = sp.id ?? sp;
      return {};
    });
    e.host.changed(); e.draw();
    return got;
  });
  const mids = await pc(async (o) => {
    const P = await import('/assets/apps/partcraft/dev/sketch-text-path.js');
    const sk = window.partcraft.editor.sk;
    return Object.fromEntries(Object.entries(o).map(([k, id]) => { const c = P.curveSampler(sk, id); return [k, c.at(c.len * 0.4)[0]]; }));
  }, other);
  for (const kind of ['line', 'circle', 'spline']) {
    await pc(() => { const e = window.partcraft.editor; e.sel.clear(); e.sel.add(window.partcraft.part.features[0].sketch.texts[0].id); e.host.changed(); });
    if (await page.locator('[data-text-path-off]').count()) { await page.locator('[data-text-path-off]').click(); await page.waitForTimeout(400); }
    await along(mids[kind]);
    t = await info();
    ok(t.path.curve === other[kind] && t.placed > 0 && t.dropped === 0, `a ${kind}: ${t.placed} outlines on it`);
    await shot(`curve-9-${kind}`);
  }
  }
  if (process.env.PC_ONLY === '1275') { await h.finish(); }
  // ---------------------------------------------------------------- MW.1620: a path of several joined curves, upright, shrink to fit
  console.log('\n== MW.1620: line, tangent arc, line');
  const D = '/assets/apps/partcraft/dev/';
  if (!process.env.PC_ONLY) await h.open();   // a fresh page: a part of its own
  await page.waitForTimeout(1500);
  const sid2 = await pc(() => { const w = window.partcraft; if (w.mode === 'sketch') w.exitSketch(); const f = w.commit('MW1620 sketch', () => w.P.addFeature(w.part, 'sketch', { plane: { kind: 'base', name: 'front' } })); w.editSketch(f.id, true); return f.id; });
  await page.waitForFunction(() => window.partcraft.mode === 'sketch');
  const C = await pc(async (D) => {
    const S = await import(D + 'sketch.js');
    const e = window.partcraft.editor, got = {};
    e.runTool('curves', (sk) => {
      const pt = (x, y) => { const p = S.addPoint(sk, x, y); return p.id ?? p; }, id = (q) => q.id ?? q;
      const p0 = pt(-60, 0), p1 = pt(-20, 0), c = pt(-20, 20), p2 = pt(0, 20), p3 = pt(0, 50);
      got.l1 = id(S.addLine(sk, p0, p1, { construction: true }));
      got.arc = id(S.addArc(sk, c, p1, p2, { construction: true }));
      got.l2 = id(S.addLine(sk, p2, p3, { construction: true }));
      const r = 6, x0 = 25, y0 = 0, x1 = 75, y1 = 30, P = {};
      for (const [n, x, y] of [['a', x0 + r, y0], ['b', x1 - r, y0], ['c', x1, y0 + r], ['d', x1, y1 - r], ['e', x1 - r, y1], ['f', x0 + r, y1], ['g', x0, y1 - r], ['h', x0, y0 + r], ['c1', x1 - r, y0 + r], ['c2', x1 - r, y1 - r], ['c3', x0 + r, y1 - r], ['c4', x0 + r, y0 + r]]) P[n] = pt(x, y);
      const k = { construction: true };   // so Extrude takes the letters alone
      got.ring = [S.addLine(sk, P.a, P.b, k), S.addArc(sk, P.c1, P.b, P.c, k), S.addLine(sk, P.c, P.d, k), S.addArc(sk, P.c2, P.d, P.e, k), S.addLine(sk, P.e, P.f, k), S.addArc(sk, P.c3, P.f, P.g, k), S.addLine(sk, P.g, P.h, k), S.addArc(sk, P.c4, P.h, P.a, k)].map(id);
      return {};
    });
    e.host.changed(); e.draw();
    const r = e.canvas.getBoundingClientRect(); e.setView({ cx: 5, cy: 25, s: Math.min(r.width / 190, r.height / 120) });
    return got;
  }, D);
  const txt = () => pc(async (D) => {
    const PA = await import(D + 'sketch-text-path.js'), TX = await import(D + 'sketch-text.js');
    const sk = window.partcraft.editor.sk, r = sk.texts?.[0];
    if (!r) return null;
    const ids = r.path ? PA.pathIds(r.path) : [];
    const cur = r.path && PA.curveSampler(sk, ids);
    const places = cur && r.glyphs ? PA.layoutOnPath(r.glyphs, cur, r.path, r.size).places : [];
    // for each outline point: its side of the path (+1 left of the path's own direction) and distance from it
    let left = 0, right = 0;
    if (cur) {
      const samples = Array.from({ length: 2001 }, (_, i) => cur.at(cur.len * i / 2000));
      for (const l of TX.textLoops(r)) for (const p of l) {
        let best = null, bd = Infinity;
        for (const [q, t] of samples) { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < bd) { bd = d; best = [q, t]; } }
        const side = best[1][0] * (p[1] - best[0][1]) - best[1][1] * (p[0] - best[0][0]);
        if (side > 0.6) left++; else if (side < -0.6) right++;   // round letters dip a little under the baseline
      }
    }
    return { path: r.path || null, ids, dropped: r.dropped || 0, short: !!r.pathShort, words: r.text, size: r.size, loops: r.loops.length, placed: r.placed?.length ?? null,
      scale: r.path ? PA.shownScale(sk, r) : 1, angles: places.filter(Boolean).map((p) => p.angle), ss: places.filter(Boolean).map((p) => p.s), len: cur?.len, dir: cur?.dir, left, right, geo: JSON.stringify(TX.textLoops(r)) };
  }, D);
  const select = () => pc(() => { const e = window.partcraft.editor; e.setTool('select'); e.sel.clear(); e.sel.add(e.sk.texts[0].id); e.host.changed(); e.draw(); });
  const mid = (id, f = 0.5) => pc(async ([D, id, f]) => { const PA = await import(D + 'sketch-text-path.js'); const c = PA.curveSampler(window.partcraft.editor.sk, id); return c.at(c.len * f)[0]; }, [D, id, f]);
  const tick = async (field, on) => { await page.locator(`[data-text-path-field="${field}"]`).setChecked(on); await page.waitForTimeout(500); };
  const type = async (v) => { await page.locator('[data-text-words]').fill(v); await page.locator('[data-text-words]').dispatchEvent('change'); await page.waitForTimeout(600); };
  const again = async () => { await page.locator('[data-text-path-again]').click(); await page.waitForTimeout(150); };

  await pc(() => document.querySelector('[data-cmd="tool-text"]').click());
  await click([-55, 40]);
  await page.waitForFunction(() => window.partcraft.editor.sel.size === 1 && window.partcraft.editor.tool === 'select', null, { timeout: 15000 });
  await type('HELLO WORLD');
  await page.locator('[data-text-field="size"]').fill('9'); await page.locator('[data-text-field="size"]').dispatchEvent('change'); await page.waitForTimeout(500);
  await noCard();
  await page.locator('[data-text-path]').click();
  const hov = await screen(await mid(C.arc)); await page.mouse.move(hov[0], hov[1]); await page.waitForTimeout(200);
  ok(await pc(() => window.partcraft.editor.textPathLit()?.size) === 3, 'while picking, the whole chain under the pointer is lit');
  await shot('1620-1-picking');
  await click(await mid(C.arc));
  await page.waitForFunction(() => window.partcraft.editor.sk.texts[0].path, null, { timeout: 15000 }); await page.waitForTimeout(400);
  let a = await txt();
  ok(JSON.stringify(a.path.curves) === JSON.stringify([C.l1, C.arc, C.l2]), 'a click on the arc takes the whole chain: ' + a.ids);
  ok(a.dropped === 0 && a.placed === a.loops && a.right === 0 && a.left > 0, `HELLO WORLD over the three, none dropped, above (${a.left}/${a.right})`);
  ok(a.ss[0] < 40 && a.ss.at(-1) > 40 + 10 * Math.PI - 1, `the letters run from the first line past the arc (s ${a.ss[0].toFixed(1)}..${a.ss.at(-1).toFixed(1)} of ${a.len.toFixed(1)})`);
  await shot('1620-2-chain');
  await tick('side', true);
  a = await txt();
  ok(a.right > 0 && a.left === 0, `side flipped: below the path (${a.left}/${a.right})`);
  await shot('1620-3-below');
  await tick('upright', true);
  a = await txt();
  ok(a.path.upright === true && a.angles.length > 8 && a.angles.every((v) => v === 0) && a.ss[0] < a.ss.at(-1), 'upright: every letter stands straight, still reading the same way');
  await shot('1620-4-upright-below');
  await tick('side', false);
  await pick('across', 'center');
  a = await txt();
  ok(a.angles.every((v) => v === 0) && a.left > 0 && a.right > 0, 'upright, centered: the letters stand on their middle on the path');
  await shot('1620-5-upright-center');
  await pick('across', 'above');
  await tick('upright', false);

  console.log('\n== Shift+click takes a curve off an end and adds it again');
  await again();
  await page.keyboard.down('Shift'); await click(await mid(C.l2, 0.7)); await page.waitForTimeout(500);
  a = await txt();
  ok(JSON.stringify(a.path.curves) === JSON.stringify([C.l1, C.arc]), 'Shift+click on the end curve takes it off: ' + a.ids);
  await click(await mid(C.l2, 0.7)); await page.waitForTimeout(500);
  await page.keyboard.up('Shift');
  a = await txt();
  ok(JSON.stringify(a.path.curves) === JSON.stringify([C.l1, C.arc, C.l2]), 'Shift+click again adds it: ' + a.ids);
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  ok(await pc(() => !window.partcraft.editor.textPathPick), 'Esc leaves the picking');
  await select();

  console.log('\n== too long, then Shrink to fit');
  await type('HELLO WORLD HELLO WORLD');
  a = await txt();
  ok(a.dropped > 0, `twice as long: ${a.dropped} letters drop off`);
  await tick('fit', true);
  a = await txt();
  const said = await page.locator('[data-text-path-shown]').textContent().catch(() => '');
  ok(a.dropped === 0 && a.placed === a.loops && a.scale < 1 && a.size === 9 && /Shown at [\d.]+ %/.test(said), `all letters shown, smaller: "${said}" (size field still ${a.size})`);
  await shot('1620-6-fit');
  const k0 = a.scale;
  const drag = async (from, to) => { const f = await screen(from), t2 = await screen(to); await page.mouse.move(f[0], f[1]); await page.mouse.down(); for (let j = 1; j <= 8; j++) await page.mouse.move(f[0] + (t2[0] - f[0]) * j / 8, f[1] + (t2[1] - f[1]) * j / 8); await page.mouse.up(); await page.waitForTimeout(600); };
  await pc(() => { const e = window.partcraft.editor; e.sel.clear(); e.host.changed(); });
  await drag([0, 50], [0, 68]);
  await select();
  a = await txt();
  ok(a.scale > k0 + 0.01 && a.scale <= 1 && a.dropped === 0, `the path made longer by its end: ${(k0 * 100).toFixed(1)} % → ${(a.scale * 100).toFixed(1)} %`);
  await type('HI');
  a = await txt();
  ok(a.scale === 1 && !(await page.locator('[data-text-path-shown]').count()), 'a short text is not enlarged, and no factor is named');
  await type('HELLO WORLD HELLO WORLD');

  console.log('\n== part script and DXF, with the chain');
  const roundTrip = () => pc(async (D) => {
    const SC = await import(D + 'script.js'), TX = await import(D + 'sketch-text.js'), ST = await import(D + 'script-text.js'), X = await import(D + 'export.js');
    const w = window.partcraft, sk = w.editor.sk, loops = TX.textLoops(sk.texts[0]);
    const script = SC.partToScript(w.part, { exact: true }).text;
    const back = SC.scriptToPart(script).part;
    const bt = back.features.find((f) => f.type === 'sketch').sketch.texts[0];
    const got = TX.textLoops(bt);
    const far = loops.length === got.length ? Math.max(0, ...loops.flatMap((l, i) => l.map((p, j) => Math.hypot(p[0] - got[i][j]?.[0], p[1] - got[i][j]?.[1])))) : Infinity;
    const dx = X.dxfSketch(sk).text.split('\r\n');
    const v = [];
    for (let i = 0; i < dx.length; i++) if (dx[i] === 'VERTEX') { const at = (code) => { for (let j = i + 1; j < i + 12; j += 2) if (dx[j].trim() === code) return +dx[j + 1]; }; v.push([at('10'), at('20')]); }
    const box = (pts) => [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
    const dxfOff = Math.max(...box(v).map((n, i) => Math.abs(n - box(loops.flat())[i])));
    return { far, stale: ST.staleTexts(back).length, line: script.split('\n').find((l) => / path /.test(l)), dxfOff, n: v.length, m: loops.flat().length, script };
  }, D);
  let rt = await roundTrip();
  ok(rt.far < 1e-4 && rt.stale === 0, `part script read into a new part: same letters (${rt.line?.trim()})`);
  ok(rt.n === rt.m && rt.dxfOff < 1e-3, `DXF: ${rt.n} points, the letters where the screen shows them`);

  console.log('\n== a closed rectangle with rounded corners');
  await select(); await again(); await click(await mid(C.ring[4])); await page.waitForTimeout(600);
  await select();
  a = await txt();
  // signed against the path's own direction: the reading direction of this ring runs the other way, so "outside" counts as right
  ok(a.ids.length === 8 && a.dropped === 0 && (a.dir === 1 ? a.right === 0 && a.left > 0 : a.left === 0 && a.right > 0), `the text goes round: ${a.ids.length} curves, outside (${a.left}/${a.right}), ${(a.scale * 100).toFixed(0)} %`);
  await shot('1620-7-ring');

  console.log('\n== extrude, save and open');
  // twice the area of the letters as shown (holes run the other way), times the 2 mm depth below
  const ink = await pc(async (D) => { const TX = await import(D + 'sketch-text.js'); let n = 0; for (const l of TX.textLoops(window.partcraft.editor.sk.texts[0])) for (let i = 0, j = l.length - 1; i < l.length; j = i++) n += l[j][0] * l[i][1] - l[i][0] * l[j][1]; return Math.abs(n) / 2; }, D);
  await page.evaluate((id) => { const w = window.partcraft; w.exitSketch(); w.commit('MW1620 extrude', () => w.P.addFeature(w.part, 'extrude', { sketch: id, op: 'add', end: 'blind', depth: 2 })); }, sid2);
  await built();
  const ex = await pc(() => { const g = window.partcraft.regen; return { vol: g.stats?.volume, bodies: g.stats?.bodies, bad: [...g.results].filter(([, x]) => x.status !== 'ok').map(([k, x]) => k + ': ' + x.message) }; });
  ok(!ex.bad.length && Math.abs(ex.vol - 2 * ink) < 0.01 * ink, `extruded: the letters are solids (volume ${ex.vol?.toFixed(1)}, letters ${ink.toFixed(1)} x 2)${ex.bad.length ? ' ' + ex.bad : ''}`);
  await shot('1620-8-extruded');
  const saved = await pc(async (D) => { const P = await import(D + 'part.js'), w = window.partcraft; const t = P.toJSON(w.part); return typeof t === 'string' ? t : JSON.stringify(t); }, D);
  await pc((t) => window.partcraft.openText(t, 'mw1620.part'), saved);
  await page.waitForTimeout(800);
  await pc((id) => window.partcraft.editSketch(id, true), sid2);
  await page.waitForFunction(() => window.partcraft.mode === 'sketch'); await page.waitForTimeout(300);
  const fit = () => pc(() => { const e = window.partcraft.editor, r = e.canvas.getBoundingClientRect(); e.setView({ cx: 5, cy: 25, s: Math.min(r.width / 190, r.height / 120) }); });
  await fit(); await noCard();   // the part opened again has its own view
  const re = await txt();
  ok(re.geo === a.geo && JSON.stringify(re.path) === JSON.stringify(a.path) && JSON.parse(saved).version >= 232, `saved (version ${JSON.parse(saved).version}) and opened again: the same`);

  console.log('\n== the arc deleted');
  await select(); await again(); await click(await mid(C.l1)); await page.waitForTimeout(900);
  console.log('  info before delete ' + JSON.stringify((await txt()).path) + ' ' + (await statusText()));
  await pc((a) => { const e = window.partcraft.editor; e.setTool('select'); e.sel.clear(); e.sel.add(a); e.deleteSelection(); }, C.arc);
  await page.waitForTimeout(600);
  await select();
  a = await txt();
  console.log('  info path ' + JSON.stringify(a.path) + ' short ' + a.short + ' dropped ' + a.dropped);
  ok(a.path?.curve === C.l1 && !a.path.curves && a.short && a.words === 'HELLO WORLD HELLO WORLD' && a.dropped === 0, 'the text stays on the first line, with its words');
  ok(/no longer joined/.test(await panel()), 'and the panel says so');
  await shot('1620-9-arc-deleted');

  console.log('\n== one curve: part script, and the version it had before');
  rt = await roundTrip();
  ok(rt.far < 1e-4 && rt.stale === 0 && rt.dxfOff < 1e-3, `one curve through a part script: same letters (${rt.line?.trim()})`);
  await tick('fit', false);
  const old = await pc(async (D) => { const P = await import(D + 'part.js'), w = window.partcraft; w.exitSketch(); const t = P.toJSON(w.part); const s = typeof t === 'string' ? t : JSON.stringify(t); await w.openText(s, 'old.part'); const t2 = P.toJSON(w.part); return { a: s, b: typeof t2 === 'string' ? t2 : JSON.stringify(t2) }; }, D);
  ok(old.a === old.b && JSON.parse(old.a).version < 232, `a one-curve part keeps its version ${JSON.parse(old.a).version} and opens unchanged`);
  await pc(async ([D, script]) => { const SC = await import(D + 'script.js'), P = await import(D + 'part.js'); const n = SC.scriptToPart(script).part; const t = P.toJSON(n); await window.partcraft.openText(typeof t === 'string' ? t : JSON.stringify(t), 'from-script.part'); }, [D, rt.script]);
  await page.waitForTimeout(800);
  await pc(() => { const w = window.partcraft; w.editSketch(w.part.features.find((f) => f.type === 'sketch').id, true); });
  await page.waitForTimeout(600);
  await shot('1620-10-from-script');
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
