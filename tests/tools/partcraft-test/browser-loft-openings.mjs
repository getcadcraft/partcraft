#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-loft-openings.mjs — MW.1771 in Chromium at /lab/partcraft with Exact Solids: a loft whose sections have openings. The Loft
 * button takes the sketches, the volume is the outside less the openings, an opening's face is clicked and filleted, two openings
 * are swapped in the panel and refused, a section without an opening is refused, a closed ring, a centerline, save and reopen.
 *   tools/gpu-remote/run.sh --session <name> --lab -- tools/partcraft-test/browser-loft-openings.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { startHarness, cliArgs } from './browser-harness.mjs';

const args = cliArgs();
const init = async (ctx) => ctx.addInitScript(() => { localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('cc-addons:partcraft', JSON.stringify({ on: { 'exact-solids': true } })); });
const h = await startHarness({ ...args, exact: false, init, width: 1300, height: 800 });
const { page, ok, pc, built, shot, nearRel } = h;
const PI = Math.PI;
const t0 = Date.now(), at = (w) => console.log(`    [${((Date.now() - t0) / 1000).toFixed(0)} s] ${w}`);

/* a part from a short description, made in the page: sections = [{ y, plane, c: [[r, x, y]], q: [[w, d, x, y]] }] */
const make = (spec) => pc((spec) => {
  const { P, S } = window.partcraft, part = P.newPart(spec.name || 'Openings');
  const ids = spec.sections.map((d) => {
    const s = S.newSketch();
    for (const [r, x = 0, y = 0] of d.c || []) S.addCircle(s, [x, y], r);
    for (const [w, dp, x = 0, y = 0] of d.q || []) S.addRect(s, [x - w / 2, y - dp / 2], [x + w / 2, y + dp / 2]);
    let plane = { kind: 'base', name: d.plane || 'top' };
    if (d.y) plane = { kind: 'ref', feature: P.addFeature(part, 'plane', { mode: 'offset', planes: [plane], d: d.y }).id };
    return P.addFeature(part, 'sketch', { plane, sketch: s }).id;
  });
  let centerline;
  if (spec.arc) { const s = S.newSketch(); S.addArc(s, [80, 0], [80, 80], [0, 0]); centerline = [{ sketch: P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: s }).id }]; }
  if (spec.loft !== false) P.addFeature(part, 'loft', { op: 'add', ruled: false, sections: ids.map((sketch) => ({ sketch })), ...(spec.closed ? { closed: true } : {}), ...(centerline ? { centerline } : {}) });
  return P.toJSON(part);
}, spec);
const openText = async (json) => {
  await pc(() => window.partcraft.selectFeature(null));
  await pc((t) => window.partcraft.openText(t, 'Openings.partcraft.json'), json);
  await built();
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); });
};
const open = async (spec) => openText(await make(spec));
const res = () => pc(() => { const f = window.partcraft.part.features.findLast((x) => x.type === 'loft'), r = window.partcraft.regen.results.get(f.id); return { id: f.id, f, status: r?.status, message: r?.message || '', volume: window.partcraft.regen.stats?.volume }; });
const select = () => pc(() => window.partcraft.selectFeature(window.partcraft.part.features.findLast((x) => x.type === 'loft').id));
const settle = async () => { await built(); await page.waitForTimeout(500); };
const panel = () => pc(() => ({ n: document.querySelector('[data-props] [data-loft-openings]')?.textContent || '', picks: [...document.querySelectorAll('[data-props] [data-loft-opening]')].map((e) => ({ key: e.dataset.loftOpening, value: e.value, text: e.options[e.selectedIndex].textContent })), title: document.querySelector('[data-props] [data-loft-openings-block]')?.textContent || '' }));
const ready = async () => { await pc(() => window.partcraft.exactReady()); await built(); };

try {
  await h.open();
  await page.waitForFunction(() => !!window.ccExactSolids?.on, null, { timeout: 90000 }).catch(() => {});
  ok(await pc(() => !!window.ccExactSolids?.on), 'Exact Solids is on');
  await ready(); at('ready');

  console.log('\n== (a) a square with a round hole to circles with round holes, the sketches taken by the Loft button');
  const three = [{ q: [[40, 40]], c: [[8]] }, { y: 20, c: [[26], [9]] }, { y: 40, c: [[30], [11]] }];
  await open({ sections: three.map((d) => ({ y: d.y, q: d.q, c: d.c.slice(0, d.q ? 0 : 1) })) });
  const outer = (await res()).volume;
  await open({ sections: three.map((d) => ({ y: d.y, c: [d.c.at(-1)] })) });
  const inner = (await res()).volume;
  await open({ loft: false, sections: three });
  await pc(() => document.querySelector('.pc-tools [data-cmd="loft"]').click()); await settle(); at('loft button');
  let r = await res();
  ok(r.status === 'ok' && r.f.sections.length === 3, `Loft takes the three sketches with openings (${r.f.sections.length} sections, ${r.status} ${r.message})`);
  ok(nearRel(r.volume, outer - inner, 0.01), `one hollow solid: ${r.volume?.toFixed(1)} mm³ against ${outer.toFixed(1)} less ${inner.toFixed(1)}`);
  await select();
  await page.waitForSelector('[data-props] [data-loft-openings]');
  let p = await panel();
  ok(/1 opening carried through/.test(p.n) && p.picks.length === 0, `the panel says: ${p.n}`);
  await shot('mw1771-a');
  const holeFace = await pc(() => window.partcraft.part.features.find((x) => x.type === 'sketch').sketch.entities.find((e) => e.type === 'circle').id);
  await pc(() => { window.partcraft.selectFeature(null); window.partcraft.view.view('top'); window.partcraft.view.fit(); });
  await page.waitForTimeout(800);
  await pc(() => document.querySelector('.pc-tools [data-cmd="fillet"]').click()); await settle(); at('fillet');
  // the rim of the opening on the last section (radius 11 at y = 40), clicked in the view
  const spot = await pc(() => { const v = window.partcraft.view, q = v.camera.position.clone().set(11 * Math.SQRT1_2, 40, 11 * Math.SQRT1_2).project(v.camera), b = v.canvas.getBoundingClientRect(); return [b.left + (q.x + 1) / 2 * b.width, b.top + (1 - q.y) / 2 * b.height]; });
  await page.mouse.move(spot[0], spot[1]); await page.waitForTimeout(300);
  await page.mouse.click(spot[0], spot[1]); await page.waitForTimeout(600);
  await page.keyboard.press('Escape'); await settle();
  const fil = await pc(() => { const w = window.partcraft, f = w.part.features.findLast((x) => x.type === 'fillet'); if (!f) return null; const q = w.regen.results.get(f.id); return { status: q?.status, message: q?.message || '', f, volume: w.regen.stats?.volume }; });
  ok(!!fil && JSON.stringify(fil.f).includes(`${r.id}.side:${holeFace}`), `the opening's rim is picked for a fillet: ${fil?.status} ${fil?.message} ${JSON.stringify(fil?.f?.edges)?.slice(0, 160)}`);
  ok(fil?.status === 'ok' && Math.abs(fil.volume - r.volume) > 0.5, `the fillet builds (${r.volume?.toFixed(1)} to ${fil?.volume?.toFixed(1)} mm³)`);
  await shot('mw1771-a-fillet');

  console.log('\n== (b) two openings, the second section drawn in the other order');
  await open({ sections: [{ q: [[40, 30]], c: [[4, -9, 0], [4, 9, 0]] }, { y: 25, q: [[40, 30]], c: [[4, 9, 0], [4, -9, 0]] }] });
  r = await res();
  ok(r.status === 'ok' && nearRel(r.volume, 25 * (1200 - 32 * PI), 0.01), `paired by position: ${r.status} ${r.volume?.toFixed(1)}`);
  await select();
  await page.waitForSelector('[data-props] [data-loft-opening="0:1"]');
  p = await panel();
  ok(/2 openings carried through/.test(p.n) && p.picks.length === 4 && p.picks[0].text === p.picks[1].text && p.picks[2].text === p.picks[3].text && /Openings/.test(p.title), `two openings listed: ${JSON.stringify(p.picks.map((x) => x.text))}`);
  await shot('mw1771-b');
  await page.selectOption('[data-props] [data-loft-opening="0:1"]', '0'); await settle();
  r = await res();
  ok(r.status === 'error' && /opening/i.test(r.message), `swapped, the openings cross and are refused: ${r.message}`);
  ok(JSON.stringify(r.f.holes) === '[[0,0],[1,1]]', 'the swap is saved: ' + JSON.stringify(r.f.holes));
  await select(); await shot('mw1771-b-crossed');
  await page.selectOption('[data-props] [data-loft-opening="0:1"]', '1'); await settle();
  r = await res();
  ok(r.status === 'ok' && r.f.holes === undefined, `swapped back: ${r.status}, nothing kept`);

  console.log('\n== (c) one section without an opening');
  await open({ sections: [{ q: [[40, 30]], c: [[4]] }, { y: 20, q: [[40, 30]] }, { y: 40, q: [[40, 30]], c: [[4]] }] });
  r = await res();
  ok(r.status === 'error' && /Sketch ?2/.test(r.message) && /\(0\)/.test(r.message) && /\(1\)/.test(r.message), `refused, naming it: ${r.message}`);

  console.log('\n== (d) a closed ring of four');
  await open({ closed: true, sections: [['front', 40], ['right', 40], ['front', -40], ['right', -40]].map(([plane, x]) => ({ plane, c: [[10, x, 0], [6, x, 0]] })) });
  r = await res();
  ok(r.status === 'ok' && nearRel(r.volume, 2 * PI * PI * 40 * 64, 0.01), `hollow ring ${r.status} ${r.message} ${r.volume?.toFixed(1)}`);
  await select(); await shot('mw1771-d');

  console.log('\n== (e) along a centerline');
  await open({ arc: true, sections: [{ c: [[10], [3, 0, 5]] }, { plane: 'right', y: 80, c: [[10, 0, 80], [3, 5, 80]] }] });
  r = await res();
  ok(r.status === 'ok' && nearRel(r.volume, (PI / 2) * 80 * PI * 91, 0.01), `bent tube ${r.status} ${r.message} ${r.volume?.toFixed(1)}`);
  await shot('mw1771-e');

  console.log('\n== (f) save, reopen');
  await open({ sections: three });
  const before = await res();
  const saved = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  fs.writeFileSync(path.join(args.out, 'mw1771.partcraft.json'), saved);
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.partcraft && window.ccExactSolids?.on, null, { timeout: 90000 }); await ready(); at('reloaded');
  await openText(saved);
  const after = await res();
  ok(after.status === 'ok' && nearRel(after.volume, before.volume, 1e-9) && (await pc(() => window.partcraft.P.toJSON(window.partcraft.part))) === saved, `saved, reopened in a fresh page, the same: ${after.volume?.toFixed(3)}`);
  ok(JSON.parse(saved).version === 265, 'a loft with openings is file version ' + JSON.parse(saved).version);
  const one = await make({ sections: [{ c: [[10]] }, { y: 20, c: [[14]] }] });
  ok(JSON.parse(one).version < 265, 'a one-loop loft keeps its old version ' + JSON.parse(one).version);
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
