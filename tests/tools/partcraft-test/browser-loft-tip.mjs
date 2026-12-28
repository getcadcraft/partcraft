#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-loft-tip.mjs — 0.16: a loft that ends in a point, on https://getcadcraft.com/lab/partcraft: Exact Solids off (as before),
 * then on: the Loft panel's Pick point, the list and Remove, a pyramid, a cone, three sections, point first, the refusals,
 * Cut and New body, save and reload, Check geometry. MW.1518: guide curves into the point (four arcs ticked in the panel, a
 * spline on a circle, sixteen and seventeen guides, a short guide, two outlines with a tangent start, STEP out and in).
 *
 *   PC_EXACT=0 node tools/partcraft-test/browser-loft-tip.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { startHarness, cliArgs } from './browser-harness.mjs';

const h = await startHarness({ ...cliArgs(), exact: false });
const { page, ok, pc, built, shot, nearRel } = h;
const PI = Math.PI, T0 = Date.now();
const stamp = (m) => console.log(`\n== [${((Date.now() - T0) / 1000).toFixed(0)} s] ${m}`);
const status = async () => (await h.statusText()) || '';
const menu = async (cmd) => { await page.evaluate((c) => document.querySelector(`[data-features-menu] [data-cmd="${c}"]`).click(), cmd); await built(); await page.waitForTimeout(250); };
const vol = () => pc(() => window.partcraft.regen.stats?.volume ?? null);
const last = () => pc(() => { const f = window.partcraft.part.features.at(-1), r = window.partcraft.regen.results.get(f.id); return { type: f.type, id: f.id, sections: f.sections, status: r?.status, message: r?.message || '', krn: window.partcraft.regen.krn || null }; });
const props = () => page.evaluate(() => document.querySelector('[data-props]')?.textContent || '');
// PartCraft is Y-up: the Top plane faces +Y. spec: { outlines: [[kind, size, height]], point: [x, height, z], first, loft, block, sections }
const make = (spec) => pc((o) => {
  const { P, S } = window.partcraft, part = P.newPart('Tip'), top = { kind: 'base', name: 'top' };
  if (o.block) { const b = S.newSketch(); S.addRect(b, [-30, -30], [30, 30]); const s = P.addFeature(part, 'sketch', { plane: top, sketch: b }); P.addFeature(part, 'extrude', { sketch: s.id, depth: 40 }); }
  const secs = o.outlines.map(([kind, size, height]) => {
    const s = S.newSketch(); if (kind === 'circle') S.addCircle(s, [0, 0], size); else S.addRect(s, [-size, -size], [size, size]);
    const plane = height ? { kind: 'ref', feature: P.addFeature(part, 'plane', { mode: 'offset', planes: [top], d: height }).id } : top;
    return { sketch: P.addFeature(part, 'sketch', { plane, sketch: s }).id };
  });
  const q = P.addFeature(part, 'point', { mode: 'xyz', p: o.point });
  if (o.loft !== null) {
    const pt = { point: { kind: 'ref', feature: q.id } };
    P.addFeature(part, 'loft', { sections: o.between ? [secs[0], pt, ...secs.slice(1)] : o.first ? [pt, ...secs] : [...secs, pt], ...(o.loft || {}), ...(o.guide ? { rails: [secs[0]] } : {}) });
  }
  if (o.fillet) P.addFeature(part, 'fillet', { edges: [o.fillet], r: 2 });
  return JSON.stringify(part);
}, spec);
const openSpec = async (spec) => {
  await pc(() => window.partcraft.selectFeature(null));
  const json = await make(spec);
  // only so many files can be open at once: close the ones opened before
  for (let k = 0; k < 14 && (await page.locator('[data-ptab-close]').count()) > 4; k++) { await page.locator('[data-ptab-close]').first().dispatchEvent('click'); await page.waitForTimeout(150); const yes = page.locator('dialog[open] button.btn-plot, dialog[open] button.is-primary'); if (await yes.count()) await yes.first().click(); }
  await pc((t) => { window.__old = window.partcraft.regen; return window.partcraft.openText(t, 'Tip.partcraft.json'); }, json);
  await built();
  // the new part's own rebuild, not the one before it
  await page.waitForFunction(() => { const p = window.partcraft; return p.regen !== window.__old && p.part.features.every((f) => p.regen.results.has(f.id)); }, null, { timeout: 45000 }).catch(async (e) => { console.log('STUCK', JSON.stringify(await pc(() => { const p = window.partcraft; return { same: p.regen === window.__old, types: p.part.features.map((f) => f.type), res: p.part.features.map((f) => p.regen.results.get(f.id)?.status), status: document.querySelector('[data-status]')?.textContent, dlg: [...document.querySelectorAll('dialog[open]')].map((d) => d.textContent.slice(0, 200)) }; }))); throw e; });
  await built(); await page.waitForTimeout(400);
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); });
  await page.waitForTimeout(250);
};
const checkGeometry = () => pc(async () => {
  const G = await import('/assets/apps/partcraft/dev/geom-check-ui.js'), C = await import('/assets/apps/partcraft/dev/geom-check.js');
  return G.bodiesOf(window.partcraft.part, window.partcraft.regen).map((b) => { const r = C.checkBody(b.mesh, { quick: false }); return { closed: r.closed, faults: r.faults.map((f) => f.kind) }; });
});
const PYR = { outlines: [['square', 20, 0]], point: [0, 30, 0] };
const bbox = () => pc(() => { const m = window.partcraft.regen.mesh.positions, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < m.length; i++) { lo[i % 3] = Math.min(lo[i % 3], m[i]); hi[i % 3] = Math.max(hi[i % 3], m[i]); } return { lo, hi }; });

try {
  let g;
  stamp('8: Exact Solids off');
  await openSpec({ ...PYR, loft: {} });
  let r = await last();
  ok(r.status === 'skipped' && /Loft needs Exact Solids/.test(r.message), `a loft to a point, add-on off: "${r.message}"`);

  stamp('Exact Solids on');
  await page.click('[data-kernel]');
  await page.getByRole('menuitem', { name: /Exact Solids/ }).or(page.locator('button, a, li', { hasText: /^\s*Exact Solids\s*$/ })).first().click();
  await page.waitForFunction(() => !!window.ccExactSolids && window.partcraft.regen.krn, null, { timeout: 90000 });
  await built();

  stamp('1: Loft from the menu, Pick point, click the point');
  await openSpec({ ...PYR, loft: null });
  await menu('loft');
  r = await last();
  ok(r.type === 'loft' && r.sections.length === 1, `the loft starts with the one outline (${r.sections.length}): "${r.message}"`);
  await page.locator('[data-props] [data-loft-point-place]:visible').first().selectOption('first');
  await page.locator('[data-props] [data-slot="sections.point"]:visible').first().click();
  ok(/point/i.test(await status()), `armed: "${await status()}"`);
  const at = await pc(() => { const v = window.partcraft.view, box = v.canvas.getBoundingClientRect(), q = new (v.camera.position.constructor)(0, 30, 0).project(v.camera); return [box.left + (q.x + 1) / 2 * box.width, box.top + (1 - q.y) / 2 * box.height]; });
  await page.mouse.move(at[0], at[1]); await page.waitForTimeout(150); await page.mouse.click(at[0], at[1]);
  await built(); await page.waitForTimeout(400);
  r = await last();
  ok(r.sections?.length === 2 && r.sections[0].point?.kind === 'ref', `the click added the reference point first: ${JSON.stringify(r.sections)}`);
  ok(r.status === 'ok' && !r.krn.fallback && nearRel(await vol(), 16000, 1e-4), `pyramid ${r.status} ${r.message}: ${await vol()} (16000)`);
  ok(/1\. Point: /.test(await props()) && /Built by Exact Solids/.test(await props()), 'the list shows the point section');
  await shot('loft-tip-pyramid');
  const saved = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  await pc((t) => window.partcraft.openText(t, 'Again.partcraft.json'), saved); await built();
  r = await last();
  ok(r.sections.length === 2 && nearRel(await vol(), 16000, 1e-4), `7: saved and opened again: ${await vol()}`);
  await pc((id) => window.partcraft.selectFeature(id), r.id); await page.waitForTimeout(250);
  await page.locator('[data-props] ol.pc-list li:visible').first().locator('button', { hasText: 'Remove' }).click();
  await built(); await page.waitForTimeout(300);
  r = await last();
  ok(r.sections.length === 1 && /needs at least two sections/.test(r.message), `7: Remove takes the point out: "${r.message}"`);
  // point last is the default choice
  await page.locator('[data-props] [data-loft-point-place]:visible').first().selectOption('last');
  await page.locator('[data-props] [data-slot="sections.point"]:visible').first().click();
  const at2 = await pc(() => { const v = window.partcraft.view, box = v.canvas.getBoundingClientRect(), q = new (v.camera.position.constructor)(0, 30, 0).project(v.camera); return [box.left + (q.x + 1) / 2 * box.width, box.top + (1 - q.y) / 2 * box.height]; });
  await page.mouse.click(at2[0], at2[1]); await built(); await page.waitForTimeout(300);
  r = await last();
  ok(r.sections.length === 2 && !!r.sections[1].point && nearRel(await vol(), 16000, 1e-4), `point last: ${await vol()}`);

  stamp('2: a cone');
  await openSpec({ outlines: [['circle', 20, 0]], point: [0, 30, 0] });
  r = await last();
  const faces = await pc(() => window.partcraft.regen.faces.map((f) => f.type));
  ok(r.status === 'ok' && !r.krn.fallback && nearRel(await vol(), PI * 400 * 10, 1e-4), `cone ${await vol()} (${PI * 4000})`);
  ok(faces.length === 2 && faces.includes('cone'), `one smooth side face: ${faces}`);
  g = await checkGeometry();
  ok(g.every((b) => b.closed && !b.faults.length), `Check geometry, cone: ${JSON.stringify(g)}`);
  await shot('loft-tip-cone');

  stamp('3: three sections');
  const three = { outlines: [['square', 20, 0], ['square', 10, 20]], point: [0, 40, 0] };
  for (const ruled of [false, true]) {
    await openSpec({ ...three, loft: { ruled } });
    r = await last();
    const bb = await bbox(); g = await checkGeometry();
    ok(r.status === 'ok' && !r.krn.fallback && Math.abs(bb.hi[1] - 40) < 1e-3, `ruled ${ruled}: ${r.status} ${r.message}, top ${bb.hi[1]}, volume ${await vol()}`);
    ok(g.length === 1 && g[0].closed && !g[0].faults.length, `ruled ${ruled}: Check geometry ${JSON.stringify(g)}`);
    if (ruled) ok(nearRel(await vol(), 20 * (1600 + 400 + 800) / 3 + 20 * 400 / 3, 1e-4), `frustum + pyramid ${await vol()} (21333.33)`);
  }
  await openSpec({ outlines: [['square', 20, 0], ['square', 15, 20]], point: [0, 40, 0] });
  g = await checkGeometry();
  ok((await last()).status === 'ok' && g.length === 1 && g[0].closed && !g[0].faults.length, `curved sides: ${await vol()} ${JSON.stringify(g)}`);
  await shot('loft-tip-curved');

  stamp('4: point first');
  await openSpec({ ...PYR, first: true });
  const bb = await bbox();
  ok((await last()).status === 'ok' && nearRel(await vol(), 16000, 1e-4) && Math.abs(bb.hi[1] - 30) < 1e-3, `point first: ${await vol()}, top ${bb.hi[1]}`);

  stamp('5: refusals');
  for (const [label, spec, words] of [
    ['point on the outline’s plane', { outlines: [['square', 20, 0]], point: [40, 0, 0] }, /no height/],
    ['a guide that is not one', { ...PYR, loft: {}, guide: true }, /from the point/],
    ['end condition at the point', { ...PYR, loft: { endCond: { kind: 'square', strength: 1 } } }, /at the point/]]) {
    await openSpec(spec);
    r = await last();
    ok(r.status === 'error' && words.test(r.message), `${label}: "${r.message}"`);
  }
  await openSpec({ outlines: [['square', 20, 0], ['square', 10, 20]], point: [0, 10, 0], between: true });
  r = await last();
  ok(r.status === 'error' && /only be the first or the last/.test(r.message), `point between two outlines: "${r.message}"`);

  stamp('6: Cut and New body');
  for (const [op, want, bodies] of [['cut', 144000 - 16000, 1], ['new', 144000 + 16000, 2]]) {
    await openSpec({ ...PYR, block: true, loft: { op } });
    r = await last();
    const n = await pc(() => window.partcraft.regen.bodies?.length || 1);
    ok(r.status === 'ok' && nearRel(await vol(), want, 1e-4) && n === bodies, `${op}: ${r.status} ${r.message}, ${await vol()} (${want}), ${n} body(ies)`);
  }
  stamp('a fillet on a base edge');
  await openSpec({ ...PYR, loft: {} });
  const edge = await pc(() => { const p = window.partcraft, f = p.part.features.at(-1), e = p.regen.edges.find((x) => x.faces.includes(f.id + '.start')); return { faces: [...e.faces], at: e.at.map((v) => +v.toFixed(6)) }; });
  await openSpec({ ...PYR, loft: {}, fillet: edge });
  r = await last(); g = await checkGeometry();
  ok(r.type === 'fillet' && r.status === 'ok' && (await vol()) < 16000 && g[0].closed, `fillet: ${r.status} ${r.message}, ${await vol()}, ${JSON.stringify(g)}`);
  await shot('loft-tip-fillet');
  stamp('MW.1518: four guide arcs, ticked in the panel');
  // square turned 45° so its corners lie on the Front and Right planes; an arc from each corner to the point, center on the base line
  const R = 20 * Math.SQRT2, H = 60, CX = (R * R - H * H) / (2 * R), RAD = R - CX;
  const G = { R, H, CX, RAD };
  const guidedPart = (spec) => pc((o) => {
    const { P, S } = window.partcraft, part = P.newPart('Guided'), top = { kind: 'base', name: 'top' }, front = { kind: 'base', name: 'front' }, right = { kind: 'base', name: 'right' };
    const on = (plane, draw) => { const s = S.newSketch(); draw(s); return P.addFeature(part, 'sketch', { plane, sketch: s }).id; };
    const poly = (n, r) => (s) => { const q = Array.from({ length: n }, (_, i) => [r * Math.cos(i * 2 * Math.PI / n), r * Math.sin(i * 2 * Math.PI / n)]); q.forEach((a, i) => S.addLine(s, a, q[(i + 1) % n])); };
    const arcs = (r, h2, sides) => (s) => { const cx = (r * r - h2 * h2) / (2 * r); for (const d of sides) { if (d > 0) S.addArc(s, [cx, 0], [r, 0], [0, h2]); else S.addArc(s, [-cx, 0], [0, h2], [-r, 0]); } };
    const H = o.n ? 40 : o.H, sections = [], rails = [];
    if (o.kind === 'spline') {
      sections.push(on(top, (s) => S.addCircle(s, [0, 0], 20)));
      rails.push(on(front, (s) => S.addSpline(s, [[20, 0], [22, 14], [16, 30], [8, 40]])));
    } else if (o.n) {
      sections.push(on(top, poly(o.n, 20)));
      const ax = P.addFeature(part, 'axis', { mode: 'planes', planes: [front, right] });
      for (let i = 0; i < o.n; i++) rails.push(on({ kind: 'ref', feature: P.addFeature(part, 'plane', { mode: 'angle', planes: [front], axis: { kind: 'ref', feature: ax.id }, angle: (360 * i) / o.n }).id }, arcs(20, 40, [1])));
    } else {
      if (o.boss) P.addFeature(part, 'extrude', { sketch: on(top, poly(4, o.R)), depth: 10, reverse: true });
      sections.push(on(top, poly(4, o.R)));
      if (o.two) sections.push(on({ kind: 'ref', feature: P.addFeature(part, 'plane', { mode: 'offset', planes: [top], d: 30 }).id }, poly(4, o.CX + Math.sqrt(o.RAD * o.RAD - 900))));
      rails.push(on(front, arcs(o.R, o.H, [1, -1])));
      if (o.short) rails.push(on(right, (s) => { S.addArc(s, [o.CX, 0], [o.R, 0], [0, o.H]); const a = Math.asin((o.H - 1) / o.RAD); S.addArc(s, [-o.CX, 0], [-o.CX - o.RAD * Math.cos(a), o.RAD * Math.sin(a)], [-o.R, 0]); }));
      else rails.push(on(right, arcs(o.R, o.H, [1, -1])));
    }
    const apex = P.addFeature(part, 'point', { mode: 'xyz', p: o.kind === 'spline' ? [8, 40, 0] : [0, H, 0] });
    P.addFeature(part, 'loft', { sections: [...sections.map((id) => ({ sketch: id })), { point: { kind: 'ref', feature: apex.id } }], ...(o.untick ? {} : { rails: rails.map((id) => ({ sketch: id })) }), ...(o.start ? { startCond: { kind: o.start, strength: 1 } } : {}) });
    return JSON.stringify(part);
  }, { ...G, ...spec });
  const openGuided = async (spec) => {
    await pc(() => window.partcraft.selectFeature(null));
    const json = await guidedPart(spec);
    for (let k = 0; k < 14 && (await page.locator('[data-ptab-close]').count()) > 4; k++) { await page.locator('[data-ptab-close]').first().dispatchEvent('click'); await page.waitForTimeout(150); const yes = page.locator('dialog[open] button.btn-plot, dialog[open] button.is-primary'); if (await yes.count()) await yes.first().click(); }
    await built(); await page.waitForTimeout(900);   // closing the front tab brings another to the front, which must finish first
    const t0 = Date.now();
    await pc((t) => { window.__old = window.partcraft.regen; return window.partcraft.openText(t, 'Guided.partcraft.json'); }, json);
    await built();
    // the new part's own features, built: its count and its last step's inputs tell it from the one before
    await page.waitForFunction((t) => { const p = window.partcraft, want = JSON.parse(t).features, have = p.part.features; return p.regen !== window.__old && have.length === want.length && JSON.stringify(have.at(-1).rails || null) === JSON.stringify(want.at(-1).rails || null) && have.every((f) => p.regen.results.has(f.id)); }, json, { timeout: 45000 });
    await built();
    const ms = Date.now() - t0;
    await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); });
    await page.waitForTimeout(250);
    return ms;
  };
  const gordon = () => pc(() => window.partcraft.regen.results.get(window.partcraft.part.features.at(-1).id)?.gordon || null);
  await openGuided({ untick: true });
  const pyramid = await vol();
  let id = (await last()).id;
  await pc((x) => window.partcraft.selectFeature(x), id); await page.waitForTimeout(300);
  for (let k = 0; k < 2; k++) {
    await page.locator('[data-props] [data-loft-rail]:visible').nth(k).evaluate((e) => (e.matches('input') ? e : e.querySelector('input')).click());
    await built(); await page.waitForTimeout(400);
  }
  r = await last(); let gd = await gordon();
  const fourVol = await vol();
  ok(r.status === 'ok' && !r.krn.fallback && gd?.guides === 4 && gd.dev < 1e-3 && fourVol > pyramid * 1.2, `four arcs ticked: ${r.status} ${r.message}, ${fourVol} (pyramid ${pyramid}), ${JSON.stringify(gd)}`);
  ok(/4 of 16 guide curves/.test(await props()), 'the panel counts 4 of 16');
  // the four curved edges are the arcs: their length, and a point on each against its arc
  const arcEdges = await pc((o) => window.partcraft.regen.edges.filter((e) => e.faces.every((f) => !f.endsWith('.start')) || !e.faces.some((f) => f.endsWith('.start'))).map((e) => {
    const [x, y, z] = e.at, rad = Math.hypot(x, z), off = Math.abs(Math.hypot(rad - o.CX, y) - o.RAD);
    return { off, out: Math.min(Math.abs(x), Math.abs(z)), len: e.len };
  }), G);
  const want = RAD * Math.asin(H / RAD);
  ok(arcEdges.length === 4 && arcEdges.every((e) => e.off < 0.01 && e.out < 0.01 && Math.abs(e.len - want) < 0.01), `the edges are the arcs (length ${want.toFixed(4)}): ${JSON.stringify(arcEdges)}`);
  g = await checkGeometry();
  ok(g.length === 1 && g[0].closed && !g[0].faults.length, `Check geometry ${JSON.stringify(g)}`);
  await shot('loft-tip-guided-arcs');
  await pc(() => window.partcraft.selectFeature(null));
  const text = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  await pc((t) => window.partcraft.openText(t, 'Again.partcraft.json'), text); await built(); await page.waitForTimeout(800);
  ok(nearRel(await vol(), fourVol, 1e-9), `saved, opened again, rebuilt: ${await vol()}`);
  const fstep = path.join(h.OUT, 'loft-guided.step');
  const coming = page.waitForEvent('download', { timeout: 60000 });
  await page.evaluate(() => document.querySelector('[data-cmd="export-step"]').click());
  const choose = page.locator('.pc-dialog button.btn-plot:visible, dialog[open] button.btn-plot:visible');
  const first = await Promise.race([coming.then(() => 'file'), choose.first().waitFor({ timeout: 8000 }).then(() => 'ask').catch(() => 'file')]);
  if (first === 'ask') await choose.first().click();
  await (await coming).saveAs(fstep);
  const stepText = fs.readFileSync(fstep, 'utf8');
  ok((stepText.match(/MANIFOLD_SOLID_BREP\(/g) || []).length === 1 && /B_SPLINE_SURFACE/.test(stepText), `STEP holds one solid with curved surfaces (${stepText.length} characters): "${await status()}"`);
  await pc(() => { window.__old = window.partcraft.regen; });
  await page.setInputFiles('[data-file]', fstep); await page.waitForTimeout(800);
  const dlg = page.locator('dialog[open], .pc-dialog').filter({ hasText: 'as a solid body' });
  await dlg.first().waitFor({ timeout: 30000 });
  ok(/1 solid, 5 faces/.test(await dlg.first().textContent()) && /It closes, so it becomes a solid body/.test(await dlg.first().textContent()), 'STEP read back: one solid of 5 faces that closes');
  await dlg.first().locator('button', { hasText: 'New part' }).click();
  await page.waitForFunction(() => window.partcraft.regen !== window.__old && window.partcraft.regen.stats?.volume > 0, null, { timeout: 60000 }); await built(); await page.waitForTimeout(600);
  g = await checkGeometry();
  ok(nearRel(await vol(), fourVol, 2e-3) && g.length === 1 && g[0].closed, `STEP opened again: ${await vol()} ${JSON.stringify(g)}`);
  stamp('MW.1518: a spline on a circle, sixteen, the refusals, two outlines');
  await openGuided({ kind: 'spline' });
  r = await last(); g = await checkGeometry();
  ok(r.status === 'ok' && (await gordon())?.guides === 1 && g[0].closed && !g[0].faults.length, `one spline: ${r.status} ${r.message}, ${await vol()}, ${JSON.stringify(g)}`);
  const lean = await bbox();
  ok(lean.hi[0] > 20.5 && Math.abs(lean.lo[0] + 20) < 0.01, `the tip leans along the spline: x ${lean.lo[0]} to ${lean.hi[0]}`);
  await shot('loft-tip-guided-spline');
  const ms = await openGuided({ n: 16 });
  r = await last(); gd = await gordon(); g = await checkGeometry();
  ok(r.status === 'ok' && gd?.guides === 16 && ms < 5000 && g[0].closed && !g[0].faults.length, `sixteen guides in ${ms} ms: ${r.status} ${r.message}, ${await vol()}`);
  await shot('loft-tip-guided-16');
  await openGuided({ n: 17 });
  r = await last();
ok(r.status === 'error' && /up to sixteen guide curves; this one has 17/.test(r.message), `seventeen: "${r.message}"`);
  await openGuided({ short: true });
  r = await last();
  ok(r.status === 'error' && /^Guide Sketch3 \(curve 2\) ends [\d.]+ mm from the point/.test(r.message), `short guide: "${r.message}"`);
  for (const spec of [{ two: true }, { two: true, boss: true, start: 'tangent' }, { two: true, start: 'square' }]) {
    await openGuided(spec);
    r = await last(); gd = await gordon(); g = await checkGeometry();
    ok(r.status === 'ok' && gd?.guides === 4 && g.length === 1 && g[0].closed && !g[0].faults.length, `two outlines${spec.start ? ', ' + spec.start + ' start' : ''}: ${r.status} ${r.message}, ${await vol()}, ${JSON.stringify(g)}`);
  }
  await shot('loft-tip-guided-two');
  const bad = h.problems.filter((p) => !/status of 429/.test(p));
  ok(!bad.length, 'no console errors' + (bad.length ? ': ' + bad.join(' | ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
