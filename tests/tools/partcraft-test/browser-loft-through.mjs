#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-loft-through.mjs — MW.1775 in Chromium at /lab/partcraft with Exact Solids: Straight through on the inner sections of a
 * Loft. The panel ticks and the strength box are used; the angle is read from the builder's measure and again from the drawn mesh;
 * five sections, a guide, a ring, a centerline, Ruled, refusals, a fillet and a shell, save and reopen, and the script.
 *   tools/gpu-remote/run.sh --session <name> --lab -- tools/partcraft-test/browser-loft-through.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { startHarness, cliArgs } from './browser-harness.mjs';

const args = cliArgs();
const init = async (ctx) => ctx.addInitScript(() => { localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('cc-addons:partcraft', JSON.stringify({ on: { 'exact-solids': true } })); });
const h = await startHarness({ ...args, exact: false, init, width: 1300, height: 900 });
const { page, ok, pc, built, shot, nearRel } = h;
const t0 = Date.now(), at = (w) => console.log(`    [${((Date.now() - t0) / 1000).toFixed(0)} s] ${w}`);
const C = Math.cos(Math.PI / 9), SN = Math.sin(Math.PI / 9);

/* sections = [{ z (height), deg (tilt about X), c: radius | q: side, x }] */
const make = (spec) => pc((spec) => {
  const { P, S } = window.partcraft, part = P.newPart('Through');
  const sk = (d) => { const s = S.newSketch(); if (d.q) S.addRect(s, [(d.x || 0) - d.q / 2, -d.q / 2], [(d.x || 0) + d.q / 2, d.q / 2]); else S.addCircle(s, [d.x || 0, 0], d.c); return s; };
  const ids = spec.sections.map((d) => {
    let plane = { kind: 'base', name: d.plane || 'top' };
    if (d.deg) plane = { kind: 'ref', feature: P.addFeature(part, 'plane', { mode: 'angle', planes: [plane], axis: { kind: 'world', axis: 'x' }, angle: d.deg }).id };
    if (d.z) plane = { kind: 'ref', feature: P.addFeature(part, 'plane', { mode: 'offset', planes: [plane], d: d.z * Math.cos(((d.deg || 0) * Math.PI) / 180) }).id };
    return P.addFeature(part, 'sketch', { plane, sketch: sk(d) }).id;
  });
  const front = { kind: 'base', name: 'front' };
  let rails, centerline;
  if (spec.guide) { const s = S.newSketch(); S.addArc(s, [-38, 20 * spec.guide], [10, 0], [10, 40 * spec.guide]); rails = [{ sketch: P.addFeature(part, 'sketch', { plane: front, sketch: s }).id }]; }
  if (spec.line) { const s = S.newSketch(); S.addLine(s, [0, 0], [0, spec.line]); centerline = [{ sketch: P.addFeature(part, 'sketch', { plane: front, sketch: s }).id }]; }
  P.addFeature(part, 'loft', { op: 'add', ruled: false, sections: ids.map((sketch) => ({ sketch })), ...(spec.closed ? { closed: true } : {}), ...(rails ? { rails } : {}), ...(centerline ? { centerline } : {}) });
  return P.toJSON(part);
}, spec);
const openText = async (json) => {
  await pc(() => window.partcraft.selectFeature(null));
  await pc((t) => window.partcraft.openText(t, 'Through.partcraft.json'), json);
  await built();
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); });
};
const open = async (spec) => openText(await make(spec));
const res = () => pc(() => { const f = window.partcraft.part.features.findLast((x) => x.type === 'loft'), r = window.partcraft.regen.results.get(f.id); return { id: f.id, f, status: r?.status, message: r?.message || '', through: r?.through || null, volume: window.partcraft.regen.stats?.volume }; });
const select = async () => { await pc(() => window.partcraft.selectFeature(window.partcraft.part.features.findLast((x) => x.type === 'loft').id)); await page.waitForSelector('[data-props] [data-loft-through-all], [data-props] [data-loft-through]'); };
const settle = async () => { await built(); await page.waitForTimeout(600); };
const tick = async (sel) => { await page.click(sel + ' input'); await settle(); };
const strength = async (i, v) => { const box = page.locator(`[data-props] [data-loft-through-strength="${i}"]`); await box.fill(String(v)); await box.press('Enter'); await settle(); };
/* the mean angle (degrees) between the drawn triangles whose middle is near..far mm from a plane and that plane's normal: 0 = square */
const lean = (n, o, near, far) => pc(([n, o, near, far]) => {
  const m = window.partcraft.regen.mesh, P = m.positions, I = m.indices, count = I ? I.length : P.length / 3; let sum = 0, area = 0;
  for (let t = 0; t < count; t += 3) {
    const [a, b, c] = [0, 1, 2].map((e) => { const k = I ? I[t + e] : t + e; return [P[3 * k], P[3 * k + 1], P[3 * k + 2]]; });
    const u = b.map((x, i) => x - a[i]), v = c.map((x, i) => x - a[i]), x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...x);
    const d = Math.abs([0, 1, 2].reduce((s, i) => s + ((a[i] + b[i] + c[i]) / 3 - o[i]) * n[i], 0));
    if (!(l > 1e-9) || d < near || d > far) continue;
    const dot = Math.abs(x.reduce((s, y, i) => s + y * n[i], 0)) / l;
    if (dot > 0.9) continue;   // the end caps
    sum += l * Math.asin(dot); area += l;
  }
  return area ? (sum / area) * 180 / Math.PI : null;
}, [n, o, near, far]);
const ready = async () => { await pc(() => window.partcraft.exactReady()); await built(); };

try {
  await h.open();
  await page.waitForFunction(() => !!window.ccExactSolids?.on, null, { timeout: 90000 }).catch(() => {});
  ok(await pc(() => !!window.ccExactSolids?.on), 'Exact Solids is on');
  await ready(); at('ready');

  console.log('\n== (a) three sketches, the middle one turned 20 degrees');
  const three = [{ q: 20 }, { q: 30, z: 30, deg: 20 }, { q: 14, z: 60 }];
  await open({ sections: three });
  const smooth = await res();
  ok(smooth.status === 'ok', 'smooth loft ' + smooth.message);
  const o = [0, 30, 0];
  const n = (await lean([0, C, SN], o, 0, 1.2)) > (await lean([0, C, -SN], o, 0, 1.2)) ? [0, C, -SN] : [0, C, SN];
  await select(); at('selected');
  ok(await page.locator('[data-props] [data-loft-through]').count() === 1, 'one tick, on the middle section only');
  await shot('mw1775-a-smooth');
  await tick('[data-props] [data-loft-through="1"]');
  const one = await res();
  ok(one.status === 'ok' && one.f.sections[1].through === true && one.through.angle < 0.5, `ticked: crosses square, ${one.through?.angle} degrees off (measured on the faces) ${one.message}`);
  const flat1 = await lean(n, o, 0, 0.6), away1 = await lean(n, o, 3, 6);
  await shot('mw1775-a-through');
  await strength(1, 2);
  const two = await res();
  ok(two.status === 'ok' && two.f.sections[1].throughStrength === 2 && two.through.angle < 0.5, `strength 2: ${two.through?.angle} ${two.message}`);
  const flat2 = await lean(n, o, 0, 0.6), away2 = await lean(n, o, 3, 6);
  await shot('mw1775-a-strength2');
  console.log(`    drawn mesh, degrees off square: at the section ${flat1?.toFixed(2)} / ${flat2?.toFixed(2)}, 3-6 mm away ${away1?.toFixed(2)} / ${away2?.toFixed(2)} (strength 1 / 2)`);
  ok(flat1 < 1.5 && away2 < away1 && Math.abs(two.volume - one.volume) > 1, 'strength 2 keeps the direction longer');

  console.log('\n== Ruled greys the tick');
  await pc(() => { const b = [...document.querySelectorAll('[data-props] label')].find((l) => l.textContent.trim().startsWith('Ruled')); b.querySelector('input').click(); });
  await settle();
  ok(await page.locator('[data-props] [data-loft-through="1"] input').isDisabled() && await page.locator('[data-props] [data-loft-through-all] input').isDisabled(), 'ticks greyed');
  ok(/does not apply to a ruled loft/.test(await page.locator('[data-props] [data-loft-through-note]').textContent()), 'the note says why');
  const ruled = await res();
  ok(ruled.status === 'error' && /Ruled/.test(ruled.message), 'refused: ' + ruled.message);
  await shot('mw1775-ruled');
  await pc(() => window.partcraft.undo?.()); await settle();

  console.log('\n== (b) five sections, All inner sections, then a guide');
  const five = [{ c: 10 }, { c: 16, z: 20, deg: 10 }, { c: 9, z: 40 }, { c: 15, z: 60, deg: -10 }, { c: 10, z: 80 }];
  await open({ sections: five }); const f0 = await res(); await select();
  await tick('[data-props] [data-loft-through-all]');
  let r = await res();
  ok(r.status === 'ok' && r.f.sections.filter((s) => s.through).length === 3 && !r.f.sections[0].through && !r.f.sections[4].through && r.through.angle < 0.5 && Math.abs(r.volume - f0.volume) > 1, `all inner: ${r.through?.angle} ${r.message}`);
  await shot('mw1775-b-five');
  await tick('[data-props] [data-loft-through-all]');
  r = await res();
  ok(r.status === 'ok' && !r.f.sections.some((s) => s.through) && nearRel(r.volume, f0.volume, 1e-9), 'unticked: the smooth loft again');
  await open({ guide: 2, sections: [{ c: 10 }, { c: 12.3, z: 20 }, { c: 14, z: 40 }, { c: 12.3, z: 60 }, { c: 10, z: 80 }] });
  const g0 = await res();
  console.log('    guide part without ticks: ' + g0.status + ' ' + g0.message);
  await open({ guide: 1, sections: [{ c: 10 }, { c: 14, z: 20 }, { c: 10, z: 40 }] }); await select();
  await tick('[data-props] [data-loft-through-all]');
  r = await res();
  ok(r.status === 'ok' && r.through.angle < 0.5 && r.f.rails.length === 1, `with a guide curve: ${r.through?.angle} ${r.message}`);
  await shot('mw1775-b-guide');

  console.log('\n== (c) a closed ring');
  await open({ closed: true, sections: [['front', 30], ['right', 30], ['front', -30], ['right', -30]].map(([plane, x]) => ({ plane, c: 8, x })) }); await select();
  ok(await page.locator('[data-props] [data-loft-through]').count() === 4, 'every section of a ring can be ticked');
  await tick('[data-props] [data-loft-through="0"]');
  r = await res();
  ok(r.status === 'ok' && r.through.angle < 0.5, `ring, first section: ${r.through?.angle} ${r.message}`);
  await shot('mw1775-c-ring');

  console.log('\n== (d) along a centerline');
  await open({ line: 40, sections: [{ c: 8 }, { c: 11, z: 20 }, { c: 8, z: 40 }] }); await select();
  await tick('[data-props] [data-loft-through="1"]');
  r = await res();
  ok(r.status === 'ok' && r.through.angle < 0.5, `centerline: ${r.through?.angle} ${r.message}`);
  await shot('mw1775-d-center');
  await open({ line: 40, sections: [{ c: 8 }, { c: 11, z: 20, deg: 20 }, { c: 8, z: 40 }] }); await select();
  await tick('[data-props] [data-loft-through="1"]');
  r = await res();
  ok(r.status === 'error' && /centerline/.test(r.message), 'a slanted section on a centerline is refused: ' + r.message);

  console.log('\n== (e) a folding strength is refused');
  await open({ sections: [{ c: 20 }, { c: 6, z: 8, deg: 30 }, { c: 20, z: 16 }] }); await select();
  await tick('[data-props] [data-loft-through="1"]');
  await strength(1, 3);
  r = await res();
  ok(r.status === 'error' && /strength/i.test(r.message), 'refused: ' + r.message);

  console.log('\n== (f) fillet and shell on the result; save, reopen, older version, script');
  const spotAt = (p) => pc((p) => { const v = window.partcraft.view, q = v.camera.position.clone().set(...p).project(v.camera), b = v.canvas.getBoundingClientRect(); return [b.left + (q.x + 1) / 2 * b.width, b.top + (1 - q.y) / 2 * b.height]; }, p);
  const rounds = [{ c: 10 }, { c: 14, z: 20 }, { c: 10, z: 40 }];
  const onResult = async (label, sections, ticked, cmd, p) => {
    await open({ sections }); await select(); if (ticked) await tick('[data-props] [data-loft-through="1"]');
    const base = await res();
    await pc(() => { window.partcraft.selectFeature(null); window.partcraft.view.view('top'); window.partcraft.view.fit(); });
    await page.waitForTimeout(800);
    await pc((c) => document.querySelector(`.pc-tools [data-cmd="${c}"]`).click(), cmd); await settle();
    const s = await spotAt(p);
    await page.mouse.move(s[0], s[1]); await page.waitForTimeout(300); await page.mouse.click(s[0], s[1]); await page.waitForTimeout(600);
    await page.keyboard.press('Escape'); await settle();
    const q = await pc((ty) => { const w = window.partcraft, f = w.part.features.findLast((x) => x.type === ty); if (!f) return null; const q = w.regen.results.get(f.id); return { status: q?.status, message: q?.message || '', volume: w.regen.stats?.volume }; }, cmd);
    await shot(`mw1775-f-${label}-${cmd}`);
    return { built: !!q && q.status === 'ok' && q.volume < base.volume, text: q ? `${q.status} ${q.message} ${q.volume?.toFixed(1)} (before ${base.volume?.toFixed(1)})` : 'not added' };
  };
  for (const [cmd, p] of [['fillet', [10 * Math.SQRT1_2, 40, 10 * Math.SQRT1_2]], ['shell', [0, 40, 0]]]) {
    const q = await onResult('round', rounds, true, cmd, p);
    ok(q.built, `${cmd} builds on a ticked loft of circles: ${q.text}`);
  }
  await open({ sections: three }); await select(); await tick('[data-props] [data-loft-through="1"]');
  await strength(1, 2);
  const before = await res();
  const saved = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  fs.writeFileSync(path.join(args.out, 'mw1775.partcraft.json'), saved);
  const scripted = await pc(async () => {
    const url = performance.getEntriesByType('resource').map((e) => e.name).find((x) => /\/dev\/part\.js(\?|$)/.test(x));
    const SC = await import(url.replace('part.js', 'script.js'));
    const { text } = SC.partToScript(window.partcraft.part);
    const back = await SC.scriptToPart(text);
    return { words: /"through":\s*true/.test(text), json: window.partcraft.P.toJSON(back.part || back) };
  });
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.partcraft && window.ccExactSolids?.on, null, { timeout: 90000 }); await ready(); at('reloaded');
  await openText(saved);
  const after = await res();
  ok(after.status === 'ok' && nearRel(after.volume, before.volume, 1e-9) && after.f.sections[1].throughStrength === 2, `saved, reopened in a fresh page, the same: ${after.volume?.toFixed(3)}`);
  ok(JSON.parse(saved).version === 268, 'file version ' + JSON.parse(saved).version);
  await openText(scripted.json);
  const viaScript = await res();
  ok(scripted.words && viaScript.status === 'ok' && nearRel(viaScript.volume, before.volume, 1e-6), `the script gives the same body: ${viaScript.volume?.toFixed(3)} ${viaScript.message}`);
  const old = await make({ sections: three });
  ok(JSON.parse(old).version < 268, 'a loft without ticks keeps its old version ' + JSON.parse(old).version);
  // last: a kernel crash in one of these (the fillet on the tilted squares does on the smooth loft too) needs a fresh page
  const fresh = async () => { await page.reload({ waitUntil: 'load' }); await page.waitForFunction(() => window.partcraft && window.ccExactSolids?.on, null, { timeout: 90000 }); await ready(); await page.waitForTimeout(1500); await pc(() => document.querySelector('[data-autosave-dialog]')?.remove()); };   // the offer to recover unsaved work would cover the panel
  for (const [cmd, p] of [['fillet', [7, 60, 0]], ['shell', [0, 60, 0]]]) {
    await fresh(); const plain = await onResult('smooth', three, false, cmd, p);
    await fresh(); const marked = await onResult('through', three, true, cmd, p);
    console.log(`    ${cmd} on the tilted squares: smooth ${plain.text} | ticked ${marked.text}`);
    ok(marked.built === plain.built, `${cmd}: the ticked loft takes it as the smooth one does`);
  }
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
