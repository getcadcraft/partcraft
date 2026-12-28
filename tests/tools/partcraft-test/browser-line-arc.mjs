#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-line-arc.mjs — a tangent arc from inside the Line tool (0.14 MW.465), by real mouse presses, drags and keys in headless
 * Chromium at /lab/partcraft: press on the chain's last point and drag (both sides), G for an arc by click, the tangent relation
 * (and it holding while the line is dragged), undo as one step that leaves the chain open, Esc during the drag.
 *   node tools/partcraft-test/browser-line-arc.mjs [--state file] [--out dir]
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export async function run(h) {
  const { page, ok, pc, tool, near } = h;
  const sk2page = (p) => pc((p) => { const e = window.partcraft.editor; const r = e.canvas.getBoundingClientRect(); const [x, y] = e.toScreen(p); return [r.left + x, r.top + y]; }, p);
  const clickSk = async (p) => { const [x, y] = await sk2page(p); await page.mouse.move(x, y); await page.mouse.click(x, y); await page.waitForTimeout(40); };
  const dragSk = async (p, q, { release = true } = {}) => {
    const [x, y] = await sk2page(p), [x2, y2] = await sk2page(q);
    await page.mouse.move(x, y); await page.mouse.down();
    for (let i = 1; i <= 8; i++) { await page.mouse.move(x + (x2 - x) * i / 8, y + (y2 - y) * i / 8); await page.waitForTimeout(15); }
    if (release) { await page.mouse.up(); await page.waitForTimeout(60); }
  };
  const sketch = () => pc(() => JSON.parse(JSON.stringify(window.partcraft.part.features.find((f) => f.id === window.partcraft.editing).sketch)));
  const status = () => page.textContent('[data-status]');
  const info = async () => {
    const sk = await sketch(), g = (id) => sk.entities.find((e) => e.id === id), xy = (id) => { const p = g(id); return [p.x, p.y]; };
    const arcs = sk.entities.filter((e) => e.type === 'arc').map((a) => ({ id: a.id, c: xy(a.c), s: xy(a.s), e: xy(a.e) }));
    const lines = sk.entities.filter((e) => e.type === 'line').map((l) => ({ id: l.id, a: xy(l.p1), b: xy(l.p2) }));
    return { sk, arcs, lines, tangents: sk.constraints.filter((c) => c.type === 'tangent') };
  };
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const fresh = async (a0 = [0, 0]) => {
    await page.click('[data-cmd="new"]');
    if (await page.$('dialog[open]')) await page.click('dialog[open] button[data-key="discard"]');
    await page.waitForFunction(() => window.partcraft.part.features.length === 0);
    await page.click('[data-plane="front"]');
    await tool('sketch');
    await page.waitForFunction(() => window.partcraft.mode === 'sketch');
    await pc(() => window.partcraft.editor.setView({ cx: 50, cy: 10, s: 3 }));
    await pc(() => window.partcraft.editor.setTool('line'));
    await clickSk(a0); await clickSk([40, 0]);   // one segment
  };
  const edTool = () => pc(() => window.partcraft.editor.tool);

  console.log('\n== line tool arc: press and drag from the last point');
  await fresh();
  ok(/G/.test(await status()) && /last point/i.test(await status()), 'the prompt names the gesture and the key: ' + (await status()));
  await dragSk([40, 0], [60, 20]);
  let r = await info();
  ok(r.lines.length === 1 && r.arcs.length === 1, 'one line and one arc');
  const a1 = r.arcs[0];
  ok(a1 && (dist(a1.s, [40, 0]) < 1e-6 || dist(a1.e, [40, 0]) < 1e-6) && (dist(a1.s, [60, 20]) < 1.5 || dist(a1.e, [60, 20]) < 1.5), 'the arc runs from the line end to the pointer');
  ok(r.tangents.length === 1, 'a Tangent relation was added');
  ok((await edTool()) === 'line', 'the Line tool is still on');
  await clickSk([80, 0]);
  r = await info();
  const endA = dist(a1.s, [60, 20]) < dist(a1.e, [60, 20]) ? a1.s : a1.e;
  ok(r.lines.length === 2 && r.lines.some((l) => dist(l.a, endA) < 1e-6), 'the next click draws a line from the arc end');
  await page.keyboard.press('Escape');

  console.log('\n== line tool arc: the other side');
  await fresh();
  await dragSk([40, 0], [60, -20]);
  r = await info();
  const a2 = r.arcs[0];
  ok(a2 && a1 && Math.sign(a2.c[1] - 0) !== Math.sign(a1.c[1] - 0) || (a2 && a1 && a2.c[1] * a1.c[1] < 0), 'dragging below bends it the other way (centre on the other side: ' + (a2 && a2.c.map((v) => v.toFixed(1)).join(',')) + ')');
  await page.keyboard.press('Escape');

  console.log('\n== line tool arc: G then a click; a press elsewhere; Esc in the drag');
  await fresh();
  await page.keyboard.press('g');
  ok(/tangent arc/i.test(await status()), 'G says the next segment is an arc: ' + (await status()));
  await clickSk([60, 20]);
  r = await info();
  ok(r.arcs.length === 1 && r.lines.length === 1 && r.tangents.length === 1, 'G, click: an arc, tangent');
  await page.keyboard.press('g'); await page.keyboard.press('g');   // arc, then back to line
  const before = (await info()).lines.length;
  await clickSk([90, 20]);
  r = await info();
  ok(r.lines.length === before + 1 && r.arcs.length === 1, 'after the arc a plain click is a line (G again goes back to lines)');
  await page.keyboard.press('Escape');
  await fresh();
  const [x0, y0] = await sk2page([40, 0]);
  await page.mouse.move(x0, y0); await page.mouse.down();
  await dragSk([40, 0], [60, 20], { release: false });
  await page.keyboard.press('Escape');
  await page.mouse.up(); await page.waitForTimeout(60);
  r = await info();
  ok(r.arcs.length === 0 && r.lines.length === 1, 'Esc during the drag cancels only the arc');
  ok((await edTool()) === 'line', 'the Line tool is still on after Esc in the drag');
  await page.keyboard.press('Escape');

  console.log('\n== line tool arc: the relation holds; undo is one step');
  await fresh([10, 5]);
  await dragSk([40, 0], [60, 20]);
  await page.keyboard.press('Escape');
  await pc(() => window.partcraft.editor.setTool('select'));
  r = await info();
  const arc = r.arcs[0], line = r.lines[0];
  ok(r.tangents.some((c) => c.refs.includes(arc.id) && c.refs.includes(line.id)), 'Relations lists a Tangent between the line and the arc');
  // drag the line's free end up: the arc must stay tangent
  await dragSk(line.a, [10, 20]);
  r = await info();
  const L = r.lines[0], A = r.arcs[0], rad = dist(A.c, A.s);
  const dx = L.b[0] - L.a[0], dy = L.b[1] - L.a[1], len = Math.hypot(dx, dy);
  const off = Math.abs(((A.c[0] - L.a[0]) * dy - (A.c[1] - L.a[1]) * dx) / len);
  ok(len > 1 && Math.abs(L.a[1] - 5) > 1 && near(off, rad, 1e-4 * (1 + rad)), 'after dragging the line the arc is still tangent (distance of the centre to the line ' + off.toFixed(4) + ' = radius ' + rad.toFixed(4) + ')');
  await fresh();
  await dragSk([40, 0], [60, 20]);
  await page.keyboard.press('Control+z'); await page.waitForTimeout(150);
  r = await info();
  ok(r.arcs.length === 0 && r.lines.length === 1, 'undo once: the arc is gone, the line stays');
  ok((await edTool()) === 'line', 'the Line tool is still on');
  await clickSk([70, 10]);
  r = await info();
  ok(r.lines.length === 2 && r.lines.some((l) => dist(l.a, [40, 0]) < 1e-6 && dist(l.b, [70, 10]) < 1.5), 'the chain carries on from the line end');
  await page.keyboard.press('Escape');
  await tool('exit-sketch');
  ok(h.problems.length === 0, 'line tool arc: no console errors' + (h.problems.length ? ':\n    ' + h.problems.join('\n    ') : ''));

  // ---- MW.1764: a tangent arc that starts anywhere along a curve
  const D = '/assets/apps/partcraft/dev/';
  const newDoc = async () => {
    if ((await pc(() => window.partcraft.mode)) === 'sketch') await tool('exit-sketch');
    // close the file first: only twelve can be open at once
    await page.click('[data-cmd="close"]');
    const shut = await page.waitForSelector('dialog[open] button[data-key="discard"]', { timeout: 1500 }).catch(() => null);
    if (shut) await shut.click();
    await page.click('[data-cmd="new"]');
    const asked = await page.waitForSelector('dialog[open] button[data-key="discard"]', { timeout: 1500 }).catch(() => null);
    if (asked) await asked.click();
    await page.waitForFunction(() => window.partcraft.part.features.length === 0);
  };
  const blank = async () => {
    await newDoc();
    await page.click('[data-plane="front"]');
    await tool('sketch');
    await page.waitForFunction(() => window.partcraft.mode === 'sketch');
    await pc(() => window.partcraft.editor.setView({ cx: 30, cy: 5, s: 6 }));
  };
  const make = (kind) => pc(async ([D, kind]) => {
    const S = await import(D + 'sketch.js');
    let id;
    window.partcraft.editor.host.commit('curve', (sk) => {
      const pt = (q) => S.addPoint(sk, ...q);
      if (kind === 'line') id = S.addLine(sk, [0, 0], [60, 0]).id;
      else if (kind === 'circle') id = S.addCircle(sk, [20, -10], 14).id;
      else if (kind === 'arc') id = S.addArc(sk, [20, -10], [34, -10], [6, -10]).id;
      else if (kind === 'ellipse') id = S.addEllipse(sk, [20, -6], [40, -6], 10).id;
      else if (kind === 'spline') id = S.addSpline(sk, [[-5, -5], [10, 3], [25, -2], [45, 6]].map(pt)).id;
      else id = S.addConic(sk, [0, -8], [20, 14], [40, -8], 0.5).id;
    });
    window.partcraft.editor.draw();
    return id;
  }, [D, kind]);
  // a point of the curve near `want`, the arc's start and how far from tangent it is there
  const onCurve = (id, want) => pc(async ([D, id, want]) => { const C = await import(D + 'sketch-coords.js'), S = await import(D + 'sketch.js'), sk = window.partcraft.editor.sk; const q = C.tangentAt(sk, S.byId(sk, id), want); return [q.x, q.y]; }, [D, id, want]);
  const probe = (id) => pc(async ([D, id]) => {
    const C = await import(D + 'sketch-coords.js'), S = await import(D + 'sketch.js'), sk = window.partcraft.editor.sk;
    const arc = sk.entities.filter((e) => e.type === 'arc' && e.id !== id).pop();
    if (!arc) return null;
    const c = S.pointXY(sk, arc.c), curve = S.byId(sk, id);
    const ends = [arc.s, arc.e].map((p) => { const q = S.pointXY(sk, p), t = C.tangentAt(sk, curve, q), r = Math.hypot(q[0] - c[0], q[1] - c[1]); return { p, q, gap: Math.hypot(t.x - q[0], t.y - q[1]), off: Math.abs((q[0] - c[0]) * Math.cos(t.dir) + (q[1] - c[1]) * Math.sin(t.dir)) / r }; });
    ends.sort((a, b) => a.gap - b.gap);
    const a = S.arcAngles(sk, arc);
    return { arc: arc.id, c, r: a.r, sweep: a.sweep, start: ends[0], far: ends[1], tangents: sk.constraints.filter((k) => k.type === 'tangent').length, mids: sk.constraints.filter((k) => k.type === 'tangent' && k.mid).length };
  }, [D, id]);
  const tarc = async (start, end) => {
    await pc(() => window.partcraft.editor.setTool('tarc'));
    await clickSk(start);
    const [x, y] = await sk2page(end); await page.mouse.move(x, y, { steps: 3 }); await page.waitForTimeout(60);
    await page.mouse.click(x, y); await page.waitForTimeout(80);
    await page.keyboard.press('Escape');
    await pc(() => window.partcraft.editor.setTool('select'));
  };
  const version = () => pc(async (D) => JSON.parse((await import(D + 'part.js')).toJSON(window.partcraft.part)).version, D);
  const reopen = async () => {
    const text = await pc(async (D) => (await import(D + 'part.js')).toJSON(window.partcraft.part), D);
    await newDoc();
    await pc(async (text) => { await window.partcraft.openText(text, 'Arc.partcraft.json'); }, text);
    await page.waitForTimeout(300);
    return pc(() => { const f = window.partcraft.part.features.find((q) => q.type === 'sketch'); return { arcs: f.sketch.entities.filter((e) => e.type === 'arc').length, tangents: f.sketch.constraints.filter((k) => k.type === 'tangent').length }; });
  };

  for (const [kind, want, to] of [['line', [20, 0], [32, 12]], ['circle', [20, 4], [33, 14]], ['arc', [20, 4], [33, 14]], ['ellipse', [20, 4], [32, 15]], ['spline', [17, 1], [27, 14]], ['conic', [14, 2], [20, 16]]]) {
    console.log('\n== tangent arc from the middle of a ' + kind);
    await blank();
    const id = await make(kind), at = await onCurve(id, want);
    const plain = await version();
    await tarc([at[0], at[1]], to);
    let q = await probe(id);
    ok(q && q.start.gap < 0.02 && q.start.off < 1e-3 && q.sweep <= Math.PI + 1e-6 && q.tangents === 1, kind + ': the arc leaves the curve tangent (gap ' + q?.start.gap.toFixed(4) + ', off ' + q?.start.off.toExponential(1) + ', sweep ' + (q?.sweep * 180 / Math.PI).toFixed(1) + ')');
    await h.shot?.('mw1764-' + kind);
    const before = q.start.q;
    await dragSk(q.far.q, [q.far.q[0] + 5, q.far.q[1] + 3]);
    let d = await probe(id);
    ok(d.start.gap < 0.02 && d.start.off < 1e-3 && dist(d.far.q, q.far.q) > 1, kind + ': after dragging the far end it is still on the curve and tangent; the start moved ' + dist(before, d.start.q).toFixed(2) + ' mm');
    const now = await version();   // 260: the version of a tangent along an ellipse, spline or conic
    ok(['line', 'circle', 'arc'].includes(kind) ? now === plain : now === 260 && plain < 260, kind + ': file version ' + plain + ' before the arc, ' + now + ' with it');
    const back = await reopen();
    ok(back.arcs >= 1 && back.tangents === 1, kind + ': saved and reopened with the arc and its Tangent');
  }

  console.log('\n== tangent arc: the other side, a radius, undo, a free end, near an end, off any curve');
  await blank();
  let id = await make('line');
  await tarc([20, 0], [32, -12]);
  let q = await probe(id);
  ok(q.c[1] < 0 && q.start.off < 1e-3, 'pointer below: the arc bends below');
  await pc(async ([D, a]) => { const S = await import(D + 'sketch.js'); window.partcraft.editor.host.commit('radius', (sk) => { S.addConstraint(sk, 'radius', [a]); }); }, [D, q.arc]);
  const r0 = q.r;
  await dragSk(q.far.q, [q.far.q[0] + 6, q.far.q[1] - 2]);
  let d = await probe(id);
  ok(near(d.r, r0, 1e-3) && d.start.off < 1e-3 && d.start.gap < 0.02, 'with a radius dimension the radius holds through a drag (' + d.r.toFixed(3) + ')');
  await pc(() => window.partcraft.editor.setTool('select'));
  for (let i = 0; i < 3; i++) await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  ok((await sketch()).entities.filter((e) => e.type === 'arc').length === 0 && (await sketch()).entities.some((e) => e.id === id), 'undo takes the arc away and keeps the line');
  await tarc([60, 0], [70, 8]);
  q = await probe(id);
  ok(q.start.off < 1e-3 && dist(q.start.q, [60, 0]) < 1e-6 && near(q.c[0], 60, 1e-6), 'from the free end of the line, as before');
  await blank(); id = await make('line');
  await tarc([1.3, 0], [12, 9]);   // 8 px from the end: the curve, not the end point
  q = await probe(id);
  ok(q && near(q.start.q[0], 1.3, 0.2) && q.start.off < 1e-3, 'a click near, not on, an end starts on the curve (' + q?.start.q[0].toFixed(2) + ')');
  await blank(); id = await make('line');
  await pc(() => window.partcraft.editor.setTool('tarc'));
  await clickSk([30, 25]);
  ok(/click a curve or its end/i.test(await status()), 'a click off any curve says: ' + (await status()));

  console.log('\n== line tool: an arc from the middle of a line (G, and a drag)');
  for (const how of ['g', 'drag']) {
    await blank(); id = await make('line');
    await pc(() => window.partcraft.editor.setTool('line'));
    await clickSk([20, 0]);
    if (how === 'g') { await page.keyboard.press('g'); await clickSk([32, 12]); } else await dragSk([20, 0], [32, 12]);
    await page.keyboard.press('Escape');
    q = await probe(id);
    ok(q && q.start.off < 1e-3 && near(q.start.q[0], 20, 0.2) && q.tangents === 1, how + ': a tangent arc from the middle of the line');
  }
  await tool('exit-sketch');
  ok(h.problems.length === 0, 'tangent arc along curves: no console errors' + (h.problems.length ? ':\n    ' + h.problems.join('\n    ') : ''));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { startHarness, cliArgs } = await import('./browser-harness.mjs');
  const h = await startHarness(cliArgs());
  try { await run(h); } catch (err) { await h.failed(err); }
  await h.finish();
}
