#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-path-pick.mjs — MW.1571: part of a sketch as the path (Pick sketch curves) in /lab/partcraft with Exact Solids.
 *   node tools/partcraft-test/browser-path-pick.mjs [--state <file>] [--out <dir>]
 *   PC_KERNEL=dev …   the same on the developer kernel (the tools it has: Sweep, Loft); PC_KERNEL=mesh … the mesh kernel
 */
import { startHarness, cliArgs } from './browser-harness.mjs';

const KERNEL = process.env.PC_KERNEL || 'solids';   // solids (Exact Solids) | dev | mesh
const h = await startHarness({ ...cliArgs(), exact: KERNEL === 'dev' });
const { page, ok, pc, built, shot, problems } = h;
const PI = Math.PI;
const wait = (ms = 350) => page.waitForTimeout(ms);
const openPart = async (build, arg) => {
  await pc(() => window.partcraft.selectFeature(null));
  const json = await pc(build, arg);
  await pc((t) => Promise.race([window.partcraft.openText(t, 'Pick.partcraft.json'), new Promise((_, no) => setTimeout(() => no(new Error('open did not finish: ' + document.querySelector('dialog[open]')?.textContent)), 30000))]), json);
  await built();
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); });
  await wait();
};
const feature = (type) => pc((ty) => { const P = window.partcraft, f = P.part.features.find((g) => g.type === ty), r = P.regen.results.get(f.id); return { ...JSON.parse(JSON.stringify(f)), status: r?.status, message: r?.message || '', volume: P.regen.stats?.volume, pipe: r?.pipe || null }; }, type);
const select = async (type) => { await pc((ty) => window.partcraft.selectFeature(window.partcraft.part.features.find((g) => g.type === ty).id), type); await wait(); };
const slot = async (key) => { await page.locator(`[data-curve-slot="${key}"]:visible`).first().click(); await wait(); };
/** The screen point of a drawn sketch curve, `u` of the way along its polyline. */
const at = async (sketch, curve, u = 0.5) => {
  const p = await pc(([name, id, frac]) => {
    const P = window.partcraft, v = P.view, sid = P.part.features.find((g) => g.name === name).id;
    const line = v.extra.children.find((l) => l.userData.sketch === sid && l.userData.curve === id);
    if (!line) return { missing: v.extra.children.map((l) => l.userData.sketch + ':' + l.userData.curve).join(' ') };
    const a = line.geometry.attributes.position, V3 = v.camera.position.constructor, pts = [];
    for (let i = 0; i < a.count; i++) pts.push(new V3().fromBufferAttribute(a, i));
    const lens = pts.slice(1).map((q, i) => q.distanceTo(pts[i])), total = lens.reduce((x, y) => x + y, 0);
    let left = frac * total, i = 0;
    while (i < lens.length - 1 && left > lens[i]) left -= lens[i++];
    const q = pts[i].clone().lerp(pts[i + 1], lens[i] ? left / lens[i] : 0).project(v.camera), box = v.canvas.getBoundingClientRect();
    return { x: box.left + (q.x + 1) / 2 * box.width, y: box.top + (1 - q.y) / 2 * box.height };
  }, [sketch, curve, u]);
  if (p.missing !== undefined) throw new Error(`${sketch}:${curve} is not drawn (${p.missing})`);
  return p;
};
const click = async (sketch, curve, u, opts = {}) => { const p = await at(sketch, curve, u); await page.waitForTimeout(750); if (opts.shift) await page.keyboard.down('Shift'); await page.mouse.click(p.x, p.y); if (opts.shift) await page.keyboard.up('Shift'); await built(); await wait(); };
const dbl = async (sketch, curve, u) => { const p = await at(sketch, curve, u); await page.waitForTimeout(750); await page.mouse.dblclick(p.x, p.y); await built(); await wait(500); };
const rows = () => pc(() => [...document.querySelectorAll('[data-props] [data-path-item]')].filter((e) => e.offsetParent).map((e) => e.textContent.replace('×', '').trim()));
const status = () => pc(() => document.querySelector('[data-status]')?.textContent || '');
const ids = (f, key = 'path') => (f[key] || []).map((x) => x.entities ? x.entities.join() : 'all').join('|');

/** Sketches in the page: the profile, then the path of line, tangent arc, tangent line, a corner, two lines, and a circle. */
const buildPath = (type) => {
  const { P, S } = window.partcraft, part = P.newPart('Pick');
  const a = S.newSketch(); S.addCircle(a, [0, 0], 3);
  const prof = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'right' }, sketch: a });
  const b = S.newSketch();
  const l1 = S.addLine(b, [0, 0], [40, 0]), a1 = S.addArc(b, [40, 10], l1.p2, [50, 10]), l2 = S.addLine(b, a1.e, [50, 40]), l3 = S.addLine(b, l2.p2, [80, 40]), l4 = S.addLine(b, l3.p2, [80, 70]), c = S.addCircle(b, [110, 0], 8);
  const path = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: b });
  part.features.find((g) => g.id === path.id).name = 'Path';
  if (type === 'pipe') P.addFeature(part, 'pipe', { path: [], d: 4 }); else P.addFeature(part, 'sweep', { sketch: prof.id, path: [] });
  window.ids = { l1: l1.id, a1: a1.id, l2: l2.id, l3: l3.id, l4: l4.id, c: c.id };
  return JSON.stringify(part);
};

try {

  if (KERNEL === 'solids') {
    await page.click('[data-kernel]');
    await page.getByRole('menuitem', { name: /Exact Solids/ }).or(page.locator('button, a, li', { hasText: /^\s*Exact Solids\s*$/ })).first().click();
    await page.waitForFunction(() => !!window.ccExactSolids && window.partcraft.regen.krn, null, { timeout: 90000 });
    await built();
  }
  console.log('\n== sweep: a click, the tick off, a double-click, the tree, a click that takes out');
  await openPart(buildPath, 'sweep');
  let n = await pc(() => window.ids);
  ok(KERNEL !== 'solids' || await pc(() => !!window.partcraft.regen.krn && !window.partcraft.regen.krn.fallback), 'the kernel under test: ' + KERNEL);
  await select('sweep');
  await slot('path');
  ok(/Click a sketch curve/.test(await status()), 'the slot says what to click: ' + await status());
  await click('Path', n.l1);
  let f = await feature('sweep');
  ok(ids(f) === [n.l1, n.a1, n.l2].join() && f.status === 'ok', `(a) one click takes the tangent run: ${ids(f)} ${f.status} ${f.message}`);
  const run = 40 + 5 * PI + 30, v3 = f.volume;
  ok(Math.abs(v3 - 9 * PI * run) < 0.01 * 9 * PI * run, `the sweep runs along those three only: volume ${v3?.toFixed(1)}, ${(9 * PI * run).toFixed(1)} expected`);
  let r = await rows();
  ok(r.length === 1 && /3 of 6 curves/.test(r[0]), 'the panel says 3 of 6 curves: ' + r);
  ok(await pc(() => { const t = document.querySelector('[data-props] input[data-part="1"]'); return !!t && t.indeterminate && t.checked; }), 'the tick of the whole sketch is a half tick');
  ok(await pc(() => window.partcraft.view.extra.children.length > 0), 'curves are drawn');
  await shot('pick-run');
  await click('Path', n.a1);
  f = await feature('sweep');
  ok(ids(f) === [n.l1, n.l2].join(), '(g) a click on a taken curve takes it out: ' + ids(f));
  ok((await pc(() => [...document.querySelectorAll('[data-props] [data-path-problem]')].map((e) => e.textContent).join())).includes('gap'), 'the panel says there is a gap, and where');
  await click('Path', n.l1, 0.5, { shift: true });
  f = await feature('sweep');
  ok(f.path.length === 0, 'Shift+click takes the run of that curve out: ' + ids(f));
  await click('Path', n.l1);
  await page.locator('[data-props] [data-path-remove]:visible').first().click(); await built(); await wait();
  f = await feature('sweep');
  ok(f.path.length === 0, 'the cross removes the item');
  await page.locator('[data-props] [data-tangent-chain] input:visible').first().uncheck(); await wait();
  await click('Path', n.l1);
  f = await feature('sweep');
  ok(ids(f) === n.l1, '(b) Tangent chain off: one click takes one curve: ' + ids(f));
  await page.locator('[data-props] [data-tangent-chain] input:visible').first().check(); await wait();
  await dbl('Path', n.l1);
  f = await feature('sweep');
  ok(ids(f) === [n.l1, n.a1, n.l2, n.l3, n.l4].join() && f.status === 'ok', `(c) double-click takes the chain past the corner, not the circle: ${ids(f)} ${f.status} ${f.message}`);
  await shot('pick-chain');
  await page.locator('[data-props] [data-path-remove]:visible').first().click(); await built(); await wait();
  await page.locator('[data-tree] [data-id]', { hasText: 'Path' }).first().click(); await built(); await wait();
  f = await feature('sweep');
  ok(ids(f) === 'all' && /all curves/.test((await rows())[0]), `(d) the sketch in the tree: all curves, and the panel stays: ${ids(f)} ${await rows()}`);
  await click('Path', n.c);
  f = await feature('sweep');
  ok(ids(f) === [n.l1, n.a1, n.l2, n.l3, n.l4].join(), 'taking one curve out of the whole sketch lists the rest: ' + ids(f));
  await click('Path', n.l4); await click('Path', n.l3);
  f = await feature('sweep');
  ok(f.status === 'ok' && ids(f) === [n.l1, n.a1, n.l2].join(), '(h) picked: ' + ids(f));
  await page.keyboard.press('Escape'); await wait();
  ok(!(await pc(() => !!document.querySelector('[data-curve-slot="path"].is-primary'))), 'Esc ends picking');
  // save, reopen
  const saved = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  await openPart((t) => t, saved);
  await select('sweep');
  f = await feature('sweep');
  ok(f.status === 'ok' && ids(f) === [n.l1, n.a1, n.l2].join() && /3 of 6/.test((await rows())[0]), '(h) reopened: the path is as picked: ' + ids(f));
  const lit = await pc(() => window.partcraft.view.extra.children.filter((l) => l.userData.curve).map((l) => l.userData.curve + ':' + l.material.color.getHexString()));
  ok(lit.filter((x) => !x.endsWith(lit.at(-1).split(':')[1])).map((x) => x.split(':')[0]).join() === [n.l1, n.a1, n.l2].join(), 'and the three curves are drawn highlighted: ' + lit);
  await shot('pick-reopened');
  // a deleted curve
  const lost = await pc(([t, gone]) => { const j = JSON.parse(t), list = j.features || j.part.features, sw = list.find((g) => g.type === 'sweep'); sw.path[0].entities.push(gone); return JSON.stringify(j); }, [saved, 'l999']);
  await openPart((t) => t, lost);
  await select('sweep');
  ok(/1 curve is gone/.test((await rows())[0] || ''), 'a curve that is gone is said: ' + await rows());

  console.log('\n== a branch');
  await openPart(() => {
    const { P, S } = window.partcraft, part = P.newPart('Branch');
    const a = S.newSketch(); S.addCircle(a, [0, 0], 3);
    const prof = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'right' }, sketch: a });
    const b = S.newSketch(), l1 = S.addLine(b, [0, 0], [40, 0]), l2 = S.addLine(b, l1.p2, [80, 20]); S.addLine(b, l1.p2, [80, -20]);
    const path = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: b });
    part.features.find((g) => g.id === path.id).name = 'Path';
    P.addFeature(part, 'sweep', { sketch: prof.id, path: [] });
    window.ids = { l1: l1.id, l2: l2.id };
    return JSON.stringify(part);
  });
  n = await pc(() => window.ids);
  await select('sweep'); await slot('path');
  await dbl('Path', n.l1);
  f = await feature('sweep');
  ok(ids(f) === n.l1 && /branch at \(40, /.test(await status()), `(i) the chain stops at the branch and says where: ${ids(f)} "${await status()}"`);

  if (KERNEL !== 'dev') {
  console.log('\n== pipe along a 3D sketch: line, arc, spline');
  await openPart(() => {
    const { P } = window.partcraft, part = P.newPart('Space');
    const sk = { points: [[0, 0, 0], [40, 0, 0], [40, 10, 0], [50, 10, 0], [50, 25, 0], [50, 40, 10], [50, 50, 30]].map((p, i) => ({ id: 'P' + (i + 1), x: p[0], y: p[1], z: p[2] })),
      lines: [{ id: 'L1', a: 'P1', b: 'P2' }], arcs: [{ id: 'A1', c: 'P3', a: 'P2', b: 'P4', n: [0, 0, 1] }], splines: [{ id: 'S1', pts: ['P4', 'P5', 'P6', 'P7'], degree: 3 }], constraints: [] };
    const s = P.addFeature(part, 'sketch3d', { sketch3d: sk });
    part.features.find((g) => g.id === s.id).name = 'Space';
    P.addFeature(part, 'pipe', { path: [], d: 4 });
    return JSON.stringify(part);
  });
  await select('pipe'); await slot('path');
  const drawn = await pc(() => window.partcraft.view.extra.children.map((l) => l.userData.curve).filter(Boolean).sort().join());
  ok(drawn === 'A1,L1,S1', '(e) the line, the arc and the spline are drawn in the model view: ' + drawn);
  await dbl('Space', 'L1');
  f = await feature('pipe');
  ok(ids(f) === 'all' && f.status === 'ok' && f.volume > 500, `(e) double-click on the line takes the chain and the Pipe builds: ${ids(f)} ${f.status} ${f.message} ${f.volume}`);
  await click('Space', 'S1');
  f = await feature('pipe');
  ok(ids(f) === 'L1,A1' && f.status === 'ok', 'part of a 3D sketch: ' + ids(f) + ' ' + f.status + ' ' + f.message);
  await shot('pick-3d');
  // a Sweep along part of the same 3D sketch
  await openPart(() => {
    const { P, S } = window.partcraft, part = P.newPart('Space sweep');
    const a = S.newSketch(); S.addCircle(a, [0, 0], 2);
    const prof = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'right' }, sketch: a });
    const sk = { points: [[0, 0, 0], [40, 0, 0], [40, 10, 0], [50, 10, 0], [80, 10, 0]].map((p, i) => ({ id: 'P' + (i + 1), x: p[0], y: p[1], z: p[2] })),
      lines: [{ id: 'L1', a: 'P1', b: 'P2' }, { id: 'L2', a: 'P4', b: 'P5' }], arcs: [{ id: 'A1', c: 'P3', a: 'P2', b: 'P4', n: [0, 0, 1] }], constraints: [] };
    const sp = P.addFeature(part, 'sketch3d', { sketch3d: sk });
    part.features.find((g) => g.id === sp.id).name = 'Space';
    P.addFeature(part, 'sweep', { sketch: prof.id, path: [] });
    return JSON.stringify(part);
  });
  await select('sweep'); await slot('path');
  await click('Space', 'L1');
  f = await feature('sweep');
  ok(ids(f) === 'L1,A1' && f.status === 'ok', 'the run stops at the corner and the Sweep builds along part of a 3D sketch: ' + ids(f) + ' ' + f.status + ' ' + f.message);

  }
  console.log('\n== loft rail, centerline, sweep guide, path pattern, deform');
  await openPart(() => {
    const { P, S } = window.partcraft, part = P.newPart('Loft');
    const sk = (plane, draw, name) => { const s = S.newSketch(); draw(s); const g = P.addFeature(part, 'sketch', { plane, sketch: s }); if (name) part.features.find((x) => x.id === g.id).name = name; return g; };
    const a = sk({ kind: 'base', name: 'top' }, (s) => S.addCircle(s, [0, 0], 20));
    const b = sk({ kind: 'fixed', o: [0, 40, 0], n: [0, 1, 0] }, (s) => S.addCircle(s, [0, 0], 10));
    sk({ kind: 'base', name: 'front' }, (s) => { window.ids = { r1: S.addLine(s, [20, 0], [10, 40]).id, r2: S.addLine(s, [-20, 0], [-10, 40]).id }; }, 'Rails');
    sk({ kind: 'base', name: 'right' }, (s) => { window.ids.c1 = S.addLine(s, [0, 0], [0, 40]).id; window.ids.cx = S.addLine(s, [60, 0], [60, 40]).id; }, 'Spine');
    P.addFeature(part, 'loft', { sections: [{ sketch: a.id }, { sketch: b.id }] });
    return JSON.stringify(part);
  });
  n = await pc(() => window.ids);
  await select('loft'); await slot('rails');
  await click('Rails', n.r1);
  await click('Rails', n.r2);
  f = await feature('loft');
  ok((ids(f, 'rails') === 'all') && f.status === 'ok', `(f) loft rail: the two curves, clicked one by one, are the whole sketch: ${ids(f, 'rails')} ${f.status} ${f.message}`);
  await click('Rails', n.r2);
  f = await feature('loft');
  ok(ids(f, 'rails') === n.r1, 'one rail taken out again: ' + ids(f, 'rails'));
  await page.keyboard.press('Escape'); await wait();
  await select('loft');
  await page.keyboard.press('Escape'); await wait();
  await select('loft');
  await page.locator('[data-props] [data-path-remove]:visible').first().click(); await built(); await wait();
  if (KERNEL !== 'dev') {
  await slot('centerline');
  await click('Spine', n.c1);
  f = await feature('loft');
  const opt = await pc(() => document.querySelector('[data-loft-center]')?.selectedOptions[0]?.textContent);
  ok(ids(f, 'centerline') === n.c1 && f.status === 'ok' && opt === 'Spine, 1 curve', `(f) loft centerline: ${ids(f, 'centerline')} ${f.status} ${f.message} "${opt}"`);
  }

  await openPart(() => {
    const { P, S } = window.partcraft, part = P.newPart('Guide');
    const a = S.newSketch(); S.addRect(a, [-2, -4], [2, 4]);
    const prof = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'right' }, sketch: a });
    const b = S.newSketch(); S.addLine(b, [0, 0], [60, 0]);
    const path = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: b });
    const g = S.newSketch(), g1 = S.addLine(g, [0, 10], [60, 16]); S.addLine(g, [0, 30], [60, 30]);
    const guide = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: g });
    part.features.find((x) => x.id === guide.id).name = 'Lean';
    P.addFeature(part, 'sweep', { sketch: prof.id, path: [{ sketch: path.id }], orient: 'guide' });
    window.ids = { g1: g1.id };
    return JSON.stringify(part);
  });
  n = await pc(() => window.ids);
  await select('sweep'); await slot('guide');
  await click('Lean', n.g1);
  f = await feature('sweep');
  ok(ids(f, 'guide') === n.g1 && f.status === 'ok', `(f) sweep guide: ${ids(f, 'guide')} ${f.status} ${f.message}`);

  if (KERNEL === 'solids') {
  await openPart(() => {
    const { P, S } = window.partcraft, part = P.newPart('Row');
    const a = S.newSketch(); S.addRect(a, [-3, -3], [3, 3]);
    const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: a });
    P.addFeature(part, 'extrude', { sketch: s1.id, depth: 6 });
    const b = S.newSketch(), l1 = S.addLine(b, [0, 0], [12, 0]); S.addLine(b, l1.p2, [12, 12]);
    const path = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: b });
    part.features.find((x) => x.id === path.id).name = 'Path';
    P.addFeature(part, 'pathpattern', { bodies: ['f2'], path: [], count: 3 });
    window.ids = { l1: l1.id };
    return JSON.stringify(part);
  });
  n = await pc(() => window.ids);
  await select('pathpattern'); await slot('path');
  await click('Path', n.l1);
  f = await feature('pathpattern');
  ok(ids(f) === n.l1 && f.status === 'ok', `(f) path pattern along one line: ${ids(f)} ${f.status} ${f.message}`);
  const box = await pc(() => { const p = window.partcraft.regen.mesh.positions; let x = -1e9, z = 1e9; for (let i = 0; i < p.length; i += 3) { x = Math.max(x, p[i]); z = Math.min(z, p[i + 2]); } return { x, z }; });
  ok(Math.abs(box.x - 15) < 0.01 && box.z > -3.01, `the copies run along that line only: x to ${box.x.toFixed(2)}, z from ${box.z.toFixed(2)}`);

  await openPart(() => {
    const { P, S } = window.partcraft, part = P.newPart('Bent');
    const a = S.newSketch(); S.addRect(a, [0, -3], [40, 3]);
    const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: a });
    P.addFeature(part, 'extrude', { sketch: s1.id, depth: 6 });
    const b = S.newSketch(), l1 = S.addLine(b, [0, 0], [40, 0]); S.addLine(b, [0, 30], [40, 30]);
    const path = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: b });
    part.features.find((x) => x.id === path.id).name = 'Curve';
    P.addFeature(part, 'deform', { bodies: ['f2'], kind: 'flow', dir: { kind: 'world', axis: 'x' }, lo: 0, hi: 40, curve: [{ sketch: path.id }], fit: 'keep', amount: 0 });
    window.ids = { l1: l1.id };
    return JSON.stringify(part);
  });
  n = await pc(() => window.ids);
  await select('deform');
  await page.locator('[data-props] [data-path-remove]:visible').first().click(); await built(); await wait();
  await slot('curve');
  await click('Curve', n.l1);
  f = await feature('deform');
  ok(ids(f, 'curve') === n.l1 && f.status === 'ok', `(f) deform along a curve: ${ids(f, 'curve')} ${f.status} ${f.message}`);
  await shot('pick-deform');
  }
  ok(!problems.length, 'no console or page errors ' + problems.join(' | '));
} catch (e) {
  await h.failed(e);
}
await h.finish();
