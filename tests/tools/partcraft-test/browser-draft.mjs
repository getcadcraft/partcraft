#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-draft.mjs — draft analysis (0.4 P21), headless Chromium: Views › Draft analysis on the flange; the legend's three
 * shares add to 100 %; the part takes vertex colours; Reverse swaps positive and negative; a picked flat face sets the pull;
 * a rebuild keeps the colours; Esc removes them; Symmetry check (MW.729); zebra stripes (move with the view) and curvature in the same card (0.4 P22);
 * not offered outside Design; --parting: the Draft step's Every wall from the parting plane (goal case, edit, undo, save, hole). No console errors.
 *   node tools/partcraft-test/browser-draft.mjs [--parting] [--state /tmp/claude-0/pc-browser-state.json] [--out dir]
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

export async function run(h) {
  const { page, ok, pc, built, shot } = h;
  console.log('\n== draft analysis');
  if ((await page.evaluate(() => document.querySelector('main').dataset.activeWorkspace)) !== 'design') { await page.selectOption('[data-workspace]', 'design'); await page.waitForTimeout(300); }
  await pc((t) => window.partcraft.openText(t, 'Flange.partcraft.json'), JSON.stringify(h.F.flange().part));
  await built();
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); });
  const views = async (cmd) => { await page.click('details:has([data-cmd="view-section"]) > summary'); await page.click(`[data-cmd="${cmd}"]`); await page.waitForTimeout(150); };
  const shares = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-draft-pct]')].map((e) => [e.dataset.draftPct, parseFloat(e.textContent)])));
  const tinted = () => pc(() => !!window.partcraft.view.mesh?.material.vertexColors);
  await views('view-draft');
  await page.waitForSelector('[data-draft]');
  let s = await shares();
  ok(Math.abs(s.positive + s.needs + s.negative - 100) < 0.2 && s.positive > 0 && s.negative > 0 && s.needs > 0 && (await tinted()) && (await page.getAttribute('[data-cmd="view-draft"]', 'aria-checked')) === 'true', `Views › Draft analysis, pull +Y: the part is coloured; positive ${s.positive} %, needs draft ${s.needs} %, negative ${s.negative} % (adds to 100)`);
  await shot('draft-analysis');
  await page.click('[data-draft-reverse]');
  const r = await shares();
  ok(Math.abs(r.positive - s.negative) < 0.11 && Math.abs(r.negative - s.positive) < 0.11 && Math.abs(r.needs - s.needs) < 0.11, 'Reverse the pull: positive and negative swap, the walls that need draft stay');
  await page.click('[data-draft-reverse]');
  await page.fill('[data-draft-min]', '0'); await page.press('[data-draft-min]', 'Enter'); await page.waitForTimeout(100);
  const z = await shares();
  ok(z.needs < s.needs, `minimum 0°: fewer faces need draft (${z.needs} % < ${s.needs} %)`);
  // pick the disc's flat bottom face: the pull runs square to it
  await page.click('[data-draft-pick]');
  await pc(() => window.partcraft.view.view('bottom'));
  await page.waitForTimeout(100);
  const r0 = await page.locator('.pc-stage canvas').first().boundingBox();
  await page.mouse.click(r0.x + r0.width / 2 + r0.width * 0.12, r0.y + r0.height / 2);
  await page.waitForTimeout(150);
  ok((await page.inputValue('[data-draft-pull]')) === 'face', 'Pick a face, then click the flat bottom face: the pull is square to it');
  await pc(() => window.partcraft.view.view('iso'));
  // a rebuild keeps the analysis on
  await pc(() => window.partcraft.commit('Hub', () => { const f = window.partcraft.part.features.find((x) => x.type === 'revolve'); f.angle = 359; }));
  await built(); await page.waitForTimeout(150);
  ok((await tinted()) && (await page.$('[data-draft]')), 'after a rebuild the part is coloured again');
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  ok(!(await page.$('[data-draft]')) && !(await tinted()), 'Esc closes it and the part takes its own colour again');
  await pc(() => document.activeElement?.blur()); await page.keyboard.press('Control+z'); await built();
  // 0.4 P22: zebra stripes and curvature from the same card
  const colorsSum = () => pc(() => { const c = window.partcraft.view.mesh?.geometry.getAttribute('color'); if (!c) return null; let s = 0; for (let i = 0; i < c.array.length; i += 7) s += c.array[i] * (i % 13 + 1); return s; });
  await views('view-zebra');
  await page.waitForSelector('[data-draft][data-analysis="zebra"]');
  const z0 = await colorsSum();
  await pc(() => window.partcraft.view.view('top')); await page.waitForTimeout(250);
  const z1 = await colorsSum();
  ok((await tinted()) && z0 !== null && z1 !== null && z0 !== z1 && (await page.getAttribute('[data-cmd="view-zebra"]', 'aria-checked')) === 'true', 'Views › Zebra stripes: the part is striped, and the stripes move when the view turns');
  await shot('zebra');
  await views('view-curvature');
  await page.waitForSelector('[data-draft][data-analysis="curvature"]');
  const lim = await page.getAttribute('[data-curv-limit]', 'data-curv-limit');
  ok((await tinted()) && Number(lim) > 0 && (await page.getAttribute('[data-cmd="view-zebra"]', 'aria-checked')) === 'false' && (await page.getAttribute('[data-cmd="view-curvature"]', 'aria-checked')) === 'true', `Views › Curvature switches the card to mean curvature (full colour at ±${lim} 1/mm)`);
  await shot('curvature');
  await page.selectOption('[data-analysis-mode]', 'draft'); await page.waitForTimeout(150);
  ok(await page.$('[data-draft-pull]') !== null, 'Show › Draft angle in the card goes back to the draft analysis');
  await views('view-draft'); await page.waitForTimeout(100);
  ok(!(await page.$('[data-draft]')) && !(await tinted()), 'choosing the open mode again in the menu closes it');
  await page.selectOption('[data-workspace]', 'simulation'); await page.waitForTimeout(300);
  await views('view-draft');
  ok(!(await page.$('[data-draft]')) && /Design workspace/.test(await h.statusText()), 'in another workspace it says it works on the part in Design');
  await page.selectOption('[data-workspace]', 'design'); await page.waitForTimeout(300);
  await symmetry(h, views, tinted);
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
}

/** Draft, Every wall from the parting plane: a block centered on Top with a boss. */
async function parting(h, views) {
  const { page, ok, pc, built, shot } = h;
  console.log('\n== draft: every wall from the parting plane');
  const DEV = '../../public_html/assets/apps/partcraft/dev/';
  const P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js');
  const block = (holes = []) => {
    const part = P.newPart('Block'), sk = S.newSketch();
    S.addRect(sk, [-30, -20], [30, 20]); for (const c of holes) S.addCircle(sk, c, 4);
    const f = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
    P.addFeature(part, 'extrude', { sketch: f.id, end: 'mid', depth: 30 });
    if (!holes.length) {
      const c = S.newSketch(); S.addCircle(c, [0, 0], 10);
      const g = P.addFeature(part, 'sketch', { plane: { kind: 'fixed', n: [0, 1, 0], o: [0, 15, 0] }, sketch: c });
      P.addFeature(part, 'extrude', { sketch: g.id, depth: 10 });
    }
    return P.toJSON(part);
  };
  const open = async (text) => { await pc((t) => window.partcraft.openText(t, 'Block.partcraft.json'), text); await built(); await page.waitForTimeout(150); await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); };
  const draftIt = async () => {
    await page.click('[data-features-menu] > summary'); await page.click('[data-features-menu] [data-cmd="draft"]'); await built();
    await page.selectOption('[data-draft-walls]', 'all'); await built(); await page.waitForTimeout(200);
  };
  const counts = () => page.evaluate(() => document.querySelector('[data-draft-all]')?.dataset.draftAll ?? null);
  const state = () => pc(() => { const f = window.partcraft.part.features.at(-1), r = window.partcraft.regen.results.get(f.id); return { all: f.all === true, angle: f.angle, faces: f.faces.length, status: r.status, message: r.message || '', volume: window.partcraft.regen.stats.volume, mode: window.partcraft.mode }; });
  /** The angles (degrees) to the Y axis of every near-upright triangle: the walls. */
  const wallAngles = () => pc(() => {
    const m = window.partcraft.regen.mesh, P = m.positions, I = m.indices, out = [];
    for (let i = 0; i < I.length; i += 3) {
      const q = [0, 1, 2].map((k) => [0, 1, 2].map((j) => P[I[i + k] * 3 + j]));
      const u = q[1].map((v, k) => v - q[0][k]), v = q[2].map((x, k) => x - q[0][k]);
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], L = Math.hypot(...n);
      if (L < 1e-2) continue;   // slivers
      const a = Math.asin(Math.min(1, Math.abs(n[1]) / L)) * 180 / Math.PI;
      if (a < 45) out.push(a);
    }
    return [Math.min(...out), Math.max(...out)];
  });
  await open(block());
  const v0 = await pc(() => window.partcraft.regen.stats.volume);
  await draftIt();
  let s = await state();
  ok(s.all && s.faces === 0 && s.status === 'ok' && s.mode === 'model', `More › Draft, Walls › Every wall from the parting plane: the step builds and nothing waits to be picked (${s.status} ${s.message}, ${s.mode})`);
  ok((await counts()) === '5 4 4 0', `the panel: above 5, below 4, split 4, left alone 0 (${await counts()})`);
  const panel = await page.textContent('[data-props]');
  ok(/Parting plane/.test(panel) && /above 5, below 4/.test(panel) && !(await page.$('[data-draft-chain-note]')) && !/Pick faces/.test(panel), 'the panel names the Parting plane and shows no face list: ' + panel.replace(/\s+/g, ' ').slice(0, 260));
  const w = await wallAngles();
  ok(Math.abs(w[0] - 3) < 0.02 && Math.abs(w[1] - 3) < 0.02 && s.volume < v0, `every wall is at ${w[0].toFixed(4)}° … ${w[1].toFixed(4)}° to the pull; volume ${v0.toFixed(1)} → ${s.volume.toFixed(1)}`);
  await shot('parting-goal');
  await pc(() => { window.partcraft.view.view('front'); window.partcraft.view.fit(); }); await shot('parting-front');
  await views('view-draft'); await page.waitForSelector('[data-draft]');
  await page.selectOption('[data-draft-pull]', '+y');
  await page.fill('[data-draft-min]', '3'); await page.press('[data-draft-min]', 'Enter'); await page.waitForTimeout(150);
  const needs = await page.textContent('[data-draft-pct="needs"]');
  ok(parseFloat(needs) === 0, `Draft analysis, pull +Y, minimum 3°: needs draft ${needs}`);
  await shot('parting-analysis');
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  // edit, undo, redo
  const angle = page.locator('[data-props] label', { hasText: 'Angle' }).first().locator('xpath=following-sibling::*[1]/descendant-or-self::input[1]');
  await angle.fill('5'); await angle.press('Enter'); await built();
  const five = await state();
  ok(five.angle === 5 && five.status === 'ok' && five.volume < s.volume, `the angle edits to 5° (${five.volume.toFixed(1)})`);
  await pc(() => document.activeElement?.blur()); await page.keyboard.press('Control+z'); await built();
  ok(Math.abs((await state()).volume - s.volume) < 1e-6, 'Undo: 3° again');
  await page.keyboard.press('Control+y'); await built();
  ok(Math.abs((await state()).volume - five.volume) < 1e-6, 'Redo: 5° again');
  // saved and opened again
  const text = await pc(() => JSON.stringify(window.partcraft.part));
  await h.open(); await open(P.toJSON(P.readPart(JSON.parse(text))));
  const back = await state();
  ok(back.all && back.status === 'ok' && Math.abs(back.volume - five.volume) < 1e-6, `saved and opened again it builds the same (${back.volume.toFixed(1)})`);
  // the bottom face as the parting plane
  await pc(() => window.partcraft.commit('Plane', () => { const f = window.partcraft.part.features.at(-1); f.neutral = { kind: 'fixed', n: [0, -1, 0], o: [0, -15, 0] }; f.angle = 3; }));
  await built(); await page.waitForTimeout(150);
  await page.click(`.pc-tree [data-id="${await pc(() => window.partcraft.part.features.at(-1).id)}"]`); await built(); await page.waitForTimeout(150);
  const wb = await wallAngles();
  ok((await state()).status === 'ok' && / 0 0$/.test(await counts()) && (await counts()).split(' ').filter((x) => x === '0').length === 3 && Math.abs(wb[0] - 3) < 0.02 && Math.abs(wb[1] - 3) < 0.02, `parting plane on the bottom face: one way, nothing split (${await counts()})`);
  await shot('parting-bottom');
  await angle.fill('0'); await angle.press('Enter'); await built();
  const zero = await state();
  ok(zero.status === 'error' && zero.message.length > 10 && Math.abs(zero.volume - v0) < 1e-6, `angle 0: "${zero.message}", nothing changed`);
  // MW.1480: round walls across the plane: a through hole 10 across, a boss on one side through mid height, filleted corners
  const BR = await import(DEV + 'brep.js');
  const round = () => {
    const part = P.newPart('Round'), sk = S.newSketch();
    S.addRect(sk, [-30, -20], [30, 20]); S.addCircle(sk, [0, 0], 5);
    const f = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
    P.addFeature(part, 'extrude', { sketch: f.id, end: 'mid', depth: 30 });
    return part;
  };
  const base = round();
  await open(P.toJSON(base));
  const upright = (await pc(() => window.partcraft.regen.edges.map((e) => ({ type: e.type, a: e.a, b: e.b, faces: e.faces, at: e.at, mid: e.mid }))));
  const edges = await pc(() => window.partcraft.regen.edges.filter((e) => e.type === 'line' && Math.abs(e.a[0] - e.b[0]) < 1e-6 && Math.abs(e.a[2] - e.b[2]) < 1e-6).map((e) => JSON.parse(JSON.stringify(e))));
  ok(edges.length === 4 && upright.length > 4, `four upright corner edges (${edges.length})`);
  P.addFeature(base, 'fillet', { edges: edges.map((e) => BR.edgeRef(e)), r: 4 });
  const bs = S.newSketch(); S.addCircle(bs, [30, 0], 6);
  const g = P.addFeature(base, 'sketch', { plane: { kind: 'fixed', n: [0, 1, 0], o: [0, -8, 0] }, sketch: bs });
  P.addFeature(base, 'extrude', { sketch: g.id, depth: 16 });
  await open(P.toJSON(base));
  const rv0 = await pc(() => window.partcraft.regen.stats.volume);
  await draftIt();
  const worked = (deg) => {
    const T = Math.tan(deg * Math.PI / 180), simpson = (fn, a, b, n = 200) => { let t = fn(a) + fn(b); for (let i = 1; i < n; i++) t += (i % 2 ? 4 : 2) * fn(a + (b - a) * i / n); return t * (b - a) / n / 3; };
    const plate = (d) => (60 - 2 * d) * (40 - 2 * d) - (4 - Math.PI) * (4 - d) ** 2 - Math.PI * (5 + d) ** 2;
    const boss = (d) => { const q = 6 - d; return Math.PI * q * q - (q * q * Math.acos(d / q) - d * Math.sqrt(q * q - d * d)); };
    return 2 * (simpson((u) => plate(u * T), 0, 15) + simpson((u) => boss(u * T), 0, 8));
  };
  const roundN = () => page.evaluate(() => document.querySelector('[data-draft-all]')?.dataset.draftRound ?? null);
  const r3 = await state();
  ok(r3.status === 'ok' && (await counts()).split(' ')[3] === '0' && (await roundN()) === '6', `round walls: left alone 0, round walls split 6 (${await counts()}, ${await roundN()}) ${r3.message}`);
  ok(/Round walls split 6/.test(await page.textContent('[data-props]')), 'the panel says Round walls split 6');
  ok(Math.abs(r3.volume - worked(3)) < 1e-3 * worked(3), `volume ${r3.volume.toFixed(1)} against the worked ${worked(3).toFixed(1)} (within 0.1 %; before ${rv0.toFixed(1)})`);
  const hole = () => pc(() => { const Q = window.partcraft.regen.mesh.positions, out = {}; for (const y of [-15, 0, 15]) { let m = 0; for (let k = 0; k < Q.length; k += 3) { const d = Math.hypot(Q[k], Q[k + 2]); if (Math.abs(Q[k + 1] - y) < 1e-3 && d < 8) m = Math.max(m, d); } out[y] = 2 * m; } return out; });
  const h3 = await hole(), wide = 10 + 2 * 15 * Math.tan(3 * Math.PI / 180);
  ok(Math.abs(h3[0] - 10) < 1e-3 && Math.abs(h3[15] - wide) < 1e-3 && Math.abs(h3[-15] - wide) < 1e-3, `the hole measures ${h3[0].toFixed(3)} at the plane, ${h3[15].toFixed(3)} and ${h3[-15].toFixed(3)} at the ends (want 10.000 and ${wide.toFixed(3)})`);
  await shot('parting-round');
  await pc(() => { window.partcraft.view.view('front'); window.partcraft.view.fit(); }); await shot('parting-round-front');
  await pc(() => { window.partcraft.view.view('top'); window.partcraft.view.fit(); }); await shot('parting-round-top');
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); });
  await views('view-draft'); await page.waitForSelector('[data-draft]');
  await page.selectOption('[data-draft-pull]', '+y');
  await page.fill('[data-draft-min]', '3'); await page.press('[data-draft-min]', 'Enter'); await page.waitForTimeout(150);
  const need3 = await page.textContent('[data-draft-pct="needs"]');
  ok(parseFloat(need3) === 0, `Draft analysis, minimum 3°: needs draft ${need3}`);
  await shot('parting-round-analysis');
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  await angle.fill('5'); await angle.press('Enter'); await built();
  const r5 = await state();
  ok(r5.status === 'ok' && Math.abs(r5.volume - worked(5)) < 1e-3 * worked(5), `5°: ${r5.volume.toFixed(1)} against ${worked(5).toFixed(1)} ${r5.message}`);
  await pc(() => document.activeElement?.blur()); await page.keyboard.press('Control+z'); await built();
  ok(Math.abs((await state()).volume - r3.volume) < 1e-6, 'Undo: 3° again');
  await page.keyboard.press('Control+y'); await built();
  ok(Math.abs((await state()).volume - r5.volume) < 1e-6, 'Redo: 5° again');
  const rtext = await pc(() => JSON.stringify(window.partcraft.part));
  await h.open(); await open(P.toJSON(P.readPart(JSON.parse(rtext))));
  const rb = await state();
  ok(rb.all && rb.status === 'ok' && Math.abs(rb.volume - r5.volume) < 1e-6, `saved and opened again (${rb.volume.toFixed(1)})`);
  // a crossing hole on a plain block, then a hole square to the pull
  await open(block([[18, 0]])); await draftIt();
  ok((await counts()) === '5 5 4 0' && (await roundN()) === '1' && (await state()).status === 'ok', `a crossing hole is split and drafted (${await counts()}, ${await roundN()})`);
  await shot('parting-hole');
  const sq = P.newPart('Cross'), a = S.newSketch(), c = S.newSketch(); S.addRect(a, [-30, -20], [30, 20]); S.addCircle(c, [0, 0], 4);
  const fa = P.addFeature(sq, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: a }); P.addFeature(sq, 'extrude', { sketch: fa.id, end: 'mid', depth: 30 });
  const fc = P.addFeature(sq, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: c }); P.addFeature(sq, 'extrude', { sketch: fc.id, op: 'cut', end: 'mid', depth: 80 });
  await open(P.toJSON(sq)); await draftIt();
  const list = await page.textContent('[data-draft-left]');
  ok((await state()).status === 'ok' && (await counts()).split(' ')[3] === '1' && /axis is not along the pull/.test(list), `a hole square to the pull is listed with its reason (${await counts()}): ${list}`);
  await shot('parting-square');
}

/** 0.15 MW.729: Views › Symmetry check. */
async function symmetry(h, views, tinted) {
  const { page, ok, pc, built, shot } = h;
  console.log('\n== symmetry check');
  const DEV = '../../public_html/assets/apps/partcraft/dev/';
  const P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js');
  const plate = (holes = []) => {
    const part = P.newPart('Plate'), sk = S.newSketch();
    S.addRect(sk, [-30, -20], [30, 20]); for (const c of holes) S.addCircle(sk, c, 4);
    const f = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
    P.addFeature(part, 'extrude', { sketch: f.id, depth: 20 });
    P.addFeature(part, 'plane', { mode: 'offset', planes: [{ kind: 'base', name: 'right' }], d: 30 });
    return part;
  };
  const open = async (part) => { await pc((t) => window.partcraft.openText(t, 'Plate.partcraft.json'), P.toJSON(part)); await built(); await page.waitForTimeout(150); await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); };
  const card = async () => { if (!(await page.$('[data-draft][data-analysis="symmetry"]'))) await views('view-symmetry'); await page.waitForSelector('[data-draft][data-analysis="symmetry"]'); };
  const counts = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-sym-class]')].map((e) => [e.dataset.symClass, Number(e.querySelector('[data-sym-count]').dataset.symCount)])));
  const is = async (twin, self, none, what) => { const c = await counts(); ok(c.twin === twin && c.self === self && c.none === none, `${what}: ${c.twin} twin, ${c.self} itself, ${c.none} nothing (want ${twin}, ${self}, ${none})`); };
  const picked = () => pc(() => (window.partcraft.multi || []).length);
  await open(plate()); await card();
  await is(2, 4, 0, 'a box, plane YZ');
  ok((await tinted()) && (await page.inputValue('[data-sym-plane]')) === 'yz' && (await page.getAttribute('[data-cmd="view-symmetry"]', 'aria-checked')) === 'true', 'the part is colored and the menu entry is checked');
  await shot('symmetry-box');
  const solid = (draw, depth) => { const part = P.newPart('A'), sk = S.newSketch(); draw(sk); const f = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk }); P.addFeature(part, 'extrude', { sketch: f.id, depth }); return part; };
  await open(solid((sk) => {   // corner rounds of 2 and 3 mm
    S.addLine(sk, [-30, -20], [30, -20]); S.addLine(sk, [30, -20], [30, 17]); S.addArc(sk, [27, 17], [30, 17], [27, 20]);
    S.addLine(sk, [27, 20], [-28, 20]); S.addArc(sk, [-28, 18], [-28, 20], [-30, 18]); S.addLine(sk, [-30, 18], [-30, -20]);
  }, 20)); await card();
  await is(0, 1, 7, 'rounds of 2 and 3 mm: both rounds and their neighbors have no twin');
  await shot('symmetry-rounds');
  await open(solid((sk) => S.addCircle(sk, [0, 0], 10), 30)); await card();
  await is(0, 3, 0, 'a cylinder across the plane');
  await open(solid((sk) => { S.addCircle(sk, [-20, 0], 6); S.addCircle(sk, [20, 0], 6); }, 10)); await card();
  await is(6, 0, 0, 'two equal bosses left and right');
  await open(plate([[15, 0]])); await card();
  await is(2, 2, 3, 'a hole on one side only');
  await shot('symmetry-hole');
  await page.click('[data-sym-select="none"]');
  ok((await picked()) === 3 && /3/.test(await h.statusText()), `the Nothing row selects its faces (${await picked()}; ${await h.statusText()})`);
  await open(plate([[15, 0], [-15, 0]])); await card();
  await is(4, 4, 0, 'the hole mirrored');
  // a click on a face in the view: from the right, the +X end
  await pc(() => { window.partcraft.view.view('right'); window.partcraft.view.fit(); });
  await page.waitForTimeout(150);
  const box = await page.locator('.pc-stage canvas').first().boundingBox();
  const click = async () => { await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await page.waitForTimeout(150); };
  await click();
  ok((await picked()) === 2 && /twin/.test(await h.statusText()), `a click on an end face selects it and its twin (${await picked()}; ${await h.statusText()})`);
  // the picked face as the plane, then a reference plane
  await page.click('[data-draft-pick]');
  await click();
  ok((await page.inputValue('[data-sym-plane]')) === 'face', 'Pick a face, then the end face: it is the plane');
  await is(0, 1, 7, 'across the end face');
  const refId = await pc(() => window.partcraft.part.features.find((f) => f.type === 'plane').id);
  await page.selectOption('[data-sym-plane]', 'yz');
  await is(4, 4, 0, 'back on YZ');
  await page.selectOption('[data-sym-plane]', 'ref:' + refId);
  await is(0, 1, 7, 'across a reference plane at x = 30');
  await page.selectOption('[data-sym-plane]', 'zx');
  await is(2, 6, 0, 'across ZX: top and bottom are twins, the holes on the plane are themselves');
  await page.selectOption('[data-sym-plane]', 'yz');
  await page.fill('[data-sym-tol]', '0.05'); await page.press('[data-sym-tol]', 'Enter'); await page.waitForTimeout(100);
  await page.selectOption('[data-sym-plane]', 'ref:' + refId);
  // saved, reloaded, opened again
  const text = await pc(() => JSON.stringify(window.partcraft.part));
  await h.open();
  await pc((t) => window.partcraft.openText(t, 'Plate.partcraft.json'), P.toJSON(P.readPart(JSON.parse(text)))); await built(); await card();
  ok((await page.inputValue('[data-sym-plane]')) === 'ref:' + refId && (await page.inputValue('[data-sym-tol]')) === '0.05', 'after a reload the check shows the same plane and tolerance');
  // an edit runs it again
  await pc(() => window.partcraft.commit('Depth', () => { window.partcraft.part.features.find((f) => f.type === 'extrude').depth = 25; }));
  await built(); await page.waitForTimeout(150);
  ok((await tinted()) && (await counts()).self === 1, 'after an edit the check is made again');
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  ok(!(await page.$('[data-draft]')) && !(await tinted()), 'closing the card gives the part its own color back');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { startHarness, cliArgs } = await import('./browser-harness.mjs');
  const args = cliArgs();
  if (!process.argv.includes('--out')) args.out = path.join(HERE, '../../tmp/shots/partcraft-draft');
  const only = process.argv.includes('--parting');   // every wall from the parting plane: on the default kernel, as people have it
  const h = await startHarness(only ? { ...args, exact: false } : args);
  try {
    if (only) { await h.open(); await parting(h, async (cmd) => { await h.page.click('details:has([data-cmd="view-section"]) > summary'); await h.page.click(`[data-cmd="${cmd}"]`); await h.page.waitForTimeout(150); }); h.ok(!h.problems.length, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : '')); }
    else await run(h);
  } catch (err) { await h.failed(err); }
  await h.finish();
}
