#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// gpu-with: public_html/assets/apps/partcraft/dev
/**
 * browser-pattern-gap.mjs — MW.1575 on the page as it ships (/lab/partcraft, headless Chromium): the box "Spacing is the gap
 * between the copies" of a linear pattern, the distances measured on the built mesh, the readout, a grid, a slanted row of
 * round bosses, layers, a total length, gap 0, box off, save and reopen, on the default kernel and on Exact Solids (with a
 * pattern of bodies there). Also the feature_add form and the chain line.
 *   node tools/partcraft-test/browser-pattern-gap.mjs [--state <file>] [--out <dir>]
 */
import { startHarness, cliArgs } from './browser-harness.mjs';

const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
const { page, ok, pc, built, shot, near } = h;
let P, S;
const BOX = 'Spacing is the gap between the copies';
const front = { kind: 'base', name: 'front' };
const load = async () => {
  P = await import('../../public_html/assets/apps/partcraft/dev/part.js'); S = await import('../../public_html/assets/apps/partcraft/dev/sketch.js');
};
const read = () => pc(() => {
  const w = window.partcraft, r = w.regen, f = [...w.part.features].reverse().find((x) => /pattern/.test(x.type));
  return {
    pos: Array.from(r.mesh?.positions || []), idx: Array.from(r.mesh?.indices || []), keys: Object.keys(r.mesh || {}), vol: r.stats?.volume ?? null, engine: r.krn ? r.krn.engine : 'mesh',
    bad: [...r.results].filter(([, x]) => x.status !== 'ok').map(([k, x]) => k + ': ' + x.message), f: f ? JSON.parse(JSON.stringify(f)) : null,
    between: f ? r.results.get(f.id)?.pattern?.between : null,
    notes: Object.fromEntries([...document.querySelectorAll('[data-pattern-gap]')].map((e) => [e.dataset.patternGap, e.textContent])),
    bodies: (r.bodies || []).map((b) => ({ id: b.id, min: b.bbox.min, max: b.bbox.max })),
  };
});
const openText = async (t) => { await pc((t) => window.partcraft.openText(t, 'MW1575.partcraft.json'), t); await built(); await page.waitForTimeout(200); };
const select = async (id) => { await page.click(`.pc-tree [data-id="${id}"]`); await page.waitForTimeout(150); };
const control = (label) => page.locator('[data-props] label').getByText(label, { exact: true }).first().locator('xpath=ancestor-or-self::label[1]/following-sibling::*[1]/descendant-or-self::*[self::input or self::select][1]');
const type = async (id, label, v) => { await select(id); const c = control(label); await c.fill(String(v)); await c.dispatchEvent('change'); await built(); await page.waitForTimeout(200); await select(id); };
const tick = async (id, on) => { await select(id); await page.locator('[data-props] label').filter({ hasText: BOX }).locator('input[type="checkbox"]').setChecked(on); await built(); await page.waitForTimeout(200); await select(id); };
const save = () => pc(() => window.partcraft.P.toJSON(window.partcraft.part));

// the corners of the mesh at height z (the tops of the bosses)
const top = (r, z) => { const seen = new Map(); for (let i = 0; i < r.pos.length; i += 3) if (Math.abs(r.pos[i + 2] - z) < 1e-4) seen.set([r.pos[i], r.pos[i + 1]].map((v) => v.toFixed(4)).join(), [r.pos[i], r.pos[i + 1]]); return [...seen.values()]; };
const uniq = (a) => [...new Set(a.map((v) => +v.toFixed(3)))].sort((p, q) => p - q);
// free gaps along an axis between the boss tops: the sorted edges alternate start, end, start, end
const gapsOf = (edges) => { const g = []; for (let i = 1; i + 1 < edges.length; i += 2) g.push(+(edges[i + 1] - edges[i]).toFixed(3)); return g; };
const widthsOf = (edges) => { const g = []; for (let i = 0; i + 1 < edges.length; i += 2) g.push(+(edges[i + 1] - edges[i]).toFixed(3)); return g; };

function plate({ w = 12.5, props = {}, round = false, dir = null, body = false, exactBody = false }) {
  const part = P.newPart('Gap');
  const sk = (draw, plane = front) => { const q = S.newSketch(); draw(q); return P.addFeature(part, 'sketch', { plane, sketch: q }); };
  const base = P.addFeature(part, 'extrude', { sketch: sk((q) => S.addRect(q, [0, 0], [200, 120])).id, depth: 5 });
  const face = { kind: 'face', feature: base.id, face: 'end' };
  let line = null;
  if (dir) { let ln; const s = sk((q) => { ln = S.addLine(q, [0, 0], [Math.cos(dir * Math.PI / 180) * 50, Math.sin(dir * Math.PI / 180) * 50]); }, face); line = { kind: 'line', sketch: s.id, entity: s.sketch.entities.filter((e) => e.type === 'line')[0].id }; }
  const boss = P.addFeature(part, 'extrude', { sketch: sk((q) => (round ? S.addCircle(q, [20, 20], 4) : S.addRect(q, [10, 10], [10 + w, 20])), face).id, depth: 8, ...(body ? { op: 'new' } : {}) });
  const p = P.addFeature(part, 'lpattern', { ...(body ? { seeds: [], bodies: [boss.id] } : { seeds: [boss.id] }), dir: line || { kind: 'world', axis: 'x' }, count: 4, spacing: 30, ...props });
  return { part, p, boss };
}

async function lane(label) {
  console.log(`\n== ${label}`);
  let { part, p } = plate({});
  await openText(P.toJSON(part));
  let r = await read();
  ok(!r.bad.length && JSON.parse(await save()).version === 2, `[${label}] plain pattern, version 2 (engine ${r.engine}) ${r.bad} mesh ${r.keys}`);
  await tick(p.id, true);
  await type(p.id, 'Gap (mm)', 2);
  r = await read();
  let xs = uniq(top(r, 13).map((v) => v[0]));
  ok(!r.bad.length && widthsOf(xs).join() === '12.5,12.5,12.5,12.5' && gapsOf(xs).join() === '2,2,2', `[${label}] gap 2, measured widths ${widthsOf(xs)} gaps ${gapsOf(xs)} (engine ${r.engine}) ${r.bad}`);
  ok(r.notes['1'] === 'piece 12.5 mm, step 14.5 mm', `[${label}] readout "${r.notes['1']}"`);
  await page.evaluate(() => { window.partcraft.view3d?.view('top'); window.partcraft.view3d?.fit(); });
  await shot(`gap-${label}-1-row`);
  // the arrow in the view changes the gap
  await select(p.id);
  await page.waitForSelector('[data-handle-box]:not([hidden])', { timeout: 8000 });
  await page.fill('[data-handle-box]', '4'); await page.press('[data-handle-box]', 'Enter'); await built(); await page.waitForTimeout(300);
  r = await read(); xs = uniq(top(r, 13).map((v) => v[0]));
  ok(r.f.spacing === 4 && gapsOf(xs).join() === '4,4,4', `[${label}] the arrow's box: typed 4, gaps ${gapsOf(xs)}`);
  const g = await pc(() => { const hd = window.partcraft.handles, k = hd.size(), a = hd.anchor.clone(); if (hd.h.dir) a.addScaledVector(new a.constructor(...hd.h.dir), -k * 0.7); const q = a.project(hd.view.camera), b = hd.view.canvas.getBoundingClientRect(); return { x: b.left + (q.x + 1) / 2 * b.width, y: b.top + (1 - q.y) / 2 * b.height }; });
  await page.mouse.move(g.x, g.y); await page.mouse.down(); await page.mouse.move(g.x + 20, g.y, { steps: 4 }); await page.mouse.move(g.x + 60, g.y, { steps: 6 }); await page.mouse.up(); await built(); await page.waitForTimeout(300);
  r = await read(); xs = uniq(top(r, 13).map((v) => v[0]));
  ok(r.f.spacing > 4 && gapsOf(xs).join() === [r.f.spacing, r.f.spacing, r.f.spacing].join(), `[${label}] dragging the arrow sets the gap: ${r.f.spacing}, measured ${gapsOf(xs)}`);
  await type(p.id, 'Gap (mm)', 2);
  const text = await save();
  ok(JSON.parse(text).version === 221, `[${label}] saved as version ${JSON.parse(text).version}`);
  await openText(P.toJSON(P.newPart('x'))); await openText(text);
  r = await read(); xs = uniq(top(r, 13).map((v) => v[0]));
  ok(!r.bad.length && gapsOf(xs).join() === '2,2,2' && r.f.spacingIs === 'gap', `[${label}] reopened: gaps ${gapsOf(xs)}`);

  ({ part, p } = plate({ w: 20, props: { spacingIs: 'gap', spacing: 2 } }));
  await openText(P.toJSON(part)); await select(p.id);
  r = await read(); xs = uniq(top(r, 13).map((v) => v[0]));
  ok(gapsOf(xs).join() === '2,2,2' && r.notes['1'] === 'piece 20 mm, step 22 mm', `[${label}] width 20: gaps ${gapsOf(xs)}, "${r.notes['1']}"`);
  await tick(p.id, false);
  r = await read();
  const shown = await control('Spacing (mm)').inputValue();
  ok(!r.f.spacingIs && r.f.spacing === 2 && Number(shown) === 2 && JSON.parse(await save()).version === 2, `[${label}] box off: spacing ${r.f.spacing} kept as the step, field "${shown}", version ${JSON.parse(await save()).version}`);

  ({ part, p } = plate({ props: { spacingIs: 'gap', spacing: 2, count2: 3, dir2: { kind: 'world', axis: 'y' }, spacing2: 3 } }));
  await openText(P.toJSON(part)); await select(p.id);
  r = await read();
  let t = top(r, 13); xs = uniq(t.map((v) => v[0])); let ys = uniq(t.map((v) => v[1]));
  ok(gapsOf(xs).join() === '2,2,2' && gapsOf(ys).join() === '3,3', `[${label}] grid: x gaps ${gapsOf(xs)}, y gaps ${gapsOf(ys)}; "${r.notes['2']}"`);
  await shot(`gap-${label}-2-grid`);

  // round bosses of diameter 8 along a line 30 degrees off X: least distance of neighbours
  ({ part, p } = plate({ round: true, dir: 30, props: { spacingIs: 'gap', spacing: 1.5 } }));
  await openText(P.toJSON(part));
  r = await read(); t = top(r, 13);
  const u = [Math.cos(Math.PI / 6), Math.sin(Math.PI / 6)], at = (i) => [20 + u[0] * i * 9.5, 20 + u[1] * i * 9.5];
  const rings = [0, 1, 2, 3].map((i) => { const c = at(i); return t.filter((v) => Math.hypot(v[0] - c[0], v[1] - c[1]) < 4.4).sort((a, b) => Math.atan2(a[1] - c[1], a[0] - c[0]) - Math.atan2(b[1] - c[1], b[0] - c[0])); });
  const seg = (q, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, k = l ? Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / l)) : 0; return Math.hypot(q[0] - a[0] - k * dx, q[1] - a[1] - k * dy); };
  const least = (A, B) => Math.min(...A.flatMap((q) => B.map((a, i) => seg(q, a, B[(i + 1) % B.length]))), ...B.flatMap((q) => A.map((a, i) => seg(q, a, A[(i + 1) % A.length]))));
  const d = [0, 1, 2].map((i) => +least(rings[i], rings[i + 1]).toFixed(4));
  ok(!r.bad.length && rings.every((q) => q.length > 20) && d.every((v) => near(v, 1.5, 0.012)), `[${label}] 30 degrees, cylinders: least distances ${d}, step ${r.between?.['1']?.step} ${r.bad}`);
  await shot(`gap-${label}-3-slant`);

  // layers: a 8 high boss, layer gap 1.5 (one direction along X: the layers go up Z)
  ({ part, p } = plate({ props: { spacingIs: 'gap', spacing: 2, layers: 2, layerSpacing: 1.5, count: 2 } }));
  await openText(P.toJSON(part)); await select(p.id);
  r = await read();
  const zs = uniq(Array.from({ length: r.pos.length / 3 }, (_, i) => r.pos[3 * i + 2]));
  ok(!r.bad.length && zs.includes(14.5) && zs.includes(22.5) && r.notes.layer === 'piece 8 mm, step 9.5 mm', `[${label}] layer gap 1.5: levels ${zs.join(' ')}; "${r.notes.layer}" ${r.bad}`);

  ({ part, p } = plate({ props: { spacingIs: 'gap', spacing: 2, extent: 'length', length: 100 } }));
  await openText(P.toJSON(part)); await select(p.id);
  r = await read(); xs = uniq(top(r, 13).map((v) => v[0]));
  ok(near(xs.at(-1) - xs[0], 100, 1e-3) && /^gap 16\.6\d* mm: piece 12\.5 mm/.test(r.notes['1']), `[${label}] total length 100: outer faces ${(xs.at(-1) - xs[0]).toFixed(3)} apart; "${r.notes['1']}"`);

  ({ part, p } = plate({ props: { spacingIs: 'gap', spacing: 0 } }));
  await openText(P.toJSON(part));
  r = await read(); xs = uniq(top(r, 13).map((v) => v[0]));
  const vol = 200 * 120 * 5 + 4 * 12.5 * 10 * 8;
  const comps = (() => { const par = new Map(); const find = (a) => { while (par.get(a) !== a) { par.set(a, par.get(par.get(a))); a = par.get(a); } return a; }; const key = (i) => [0, 1, 2].map((k) => r.pos[3 * i + k].toFixed(4)).join(); for (let i = 0; i < r.idx.length; i += 3) { const k = [0, 1, 2].map((j) => key(r.idx[i + j])); for (const v of k) if (!par.has(v)) par.set(v, v); par.set(find(k[1]), find(k[0])); par.set(find(k[2]), find(k[0])); } return new Set([...par.keys()].map(find)).size; })();
  ok(!r.bad.length && near(xs.at(-1) - xs[0], 50, 1e-3) && near(r.vol, vol, 0.01) && comps === 1, `[${label}] gap 0: faces touch (tops ${xs}), volume ${r.vol}, ${comps} solid`);
}

try {
  await load();
  await lane('mesh');
  // the chain line, in the page (script.js as the app serves it)
  const made = await pc(async () => {
    const SC = await import(new URL('script.js', document.querySelector('script[type="module"][src*="partcraft"]')?.src || location.href).href).catch(() => null);
    return SC ? SC.scriptToPart('box 80 20 5 | cut (cylinder 5 20) | row 4 gap 2 x\n').part.features.at(-1) : null;
  });
  if (made) ok(made.spacingIs === 'gap' && made.spacing === 2, 'chain line in the page: ' + JSON.stringify(made));
  await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); });
  await h.open(); await pc(() => window.partcraft.exactReady && window.partcraft.exactReady());
  await lane('exact');
  // a pattern of bodies (Exact Solids)
  const { part, p, boss } = plate({ w: 4, body: true, props: { spacingIs: 'gap', spacing: 2 } });
  await openText(P.toJSON(part)); await select(p.id);
  const r = await read();
  const mine = r.bodies.filter((b) => b.id === boss.id || b.id.startsWith(boss.id + '@')).sort((a, b) => a.min[0] - b.min[0]);
  const gaps = mine.slice(1).map((b, i) => +(b.min[0] - mine[i].max[0]).toFixed(3));
  ok(!r.bad.length && mine.length === 4 && gaps.join() === '2,2,2' && r.notes['1'] === 'piece 4 mm, step 6 mm', `[exact] bodies: ${mine.length}, gaps ${gaps}, "${r.notes['1']}" (engine ${r.engine}) ${r.bad}`);
  // the assistant's forms: feature_add with spacingIs gap builds the same pattern, a minus is refused, feature_edit takes it
  {
    const call = (name, args) => pc(async ([name, args]) => {
      const r = await window.partcraft.control.handle({ jsonrpc: '2.0', id: Math.floor(performance.now() * 1000), method: 'tools/call', params: { name, arguments: args } }, 'gap', { name: 'Helper', version: '1' });
      return r.error ? { isError: true, text: r.error.message } : { isError: !!r.result.isError, text: r.result.content.map((c) => c.text).join('\n') };
    }, [name, args]);
    await pc(() => window.partcraft.control.configure({ enabled: true, groups: ['read', 'suggest', 'edit'] }));
    const base = plate({});
    base.part.features.pop();
    await openText(P.toJSON(base.part));
    const no = await call('feature_add', { kind: 'lpattern', inputs: { seeds: [base.boss.id], dir: 'x', count: 4, spacing: -2, spacingIs: 'gap' } });
    ok(no.isError && /negative/.test(no.text), 'feature_add with a negative gap is refused: ' + no.text.slice(0, 120));
    const yes = await call('feature_add', { kind: 'lpattern', inputs: { seeds: [base.boss.id], dir: 'x', count: 4, spacing: 2, spacingIs: 'gap' } });
    await built(); await page.waitForTimeout(200);
    let r = await read(), xs = uniq(top(r, 13).map((v) => v[0]));
    ok(!yes.isError && gapsOf(xs).join() === '2,2,2', `feature_add spacingIs gap: gaps ${gapsOf(xs)} ${yes.isError ? yes.text : ''}`);
    const ed = await call('feature_edit', { feature: r.f.id, inputs: { spacing: 5 } });
    await built(); await page.waitForTimeout(200);
    r = await read(); xs = uniq(top(r, 13).map((v) => v[0]));
    ok(!ed.isError && gapsOf(xs).join() === '5,5,5', `feature_edit spacing 5: gaps ${gapsOf(xs)} ${ed.isError ? ed.text : ''}`);
  }
  ok(!h.problems.length, 'no console errors: ' + h.problems.join(' | '));
} catch (e) { await h.failed(e); }
await h.finish();
