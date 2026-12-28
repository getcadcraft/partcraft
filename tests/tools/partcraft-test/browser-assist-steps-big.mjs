#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: public_html/assets/apps/partcraft/dev
/**
 * browser-assist-steps-big.mjs — 0.16 MW.1512: the list of assistant steps on large files, measured in /lab/partcraft (mesh kernel):
 * a part of 1,000 features, a part with an opened mesh of 1,500,000 triangles (Look shows progress and Cancel while the view turns),
 * an assembly of 200 placed parts. Prints the time to note a step, the size of a step, the time of Look and of Go back.
 *   PC_EXACT=0 node tools/partcraft-test/browser-assist-steps-big.mjs
 */
import { startHarness, cliArgs } from './browser-harness.mjs';

const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
const { ok, page, pc, built, shot } = h;
const call = (name, args = {}) => pc(async ([name, args]) => {
  const t0 = performance.now();
  const r = await window.partcraft.control.handle({ jsonrpc: '2.0', id: Math.floor(performance.now() * 1000), method: 'tools/call', params: { name, arguments: args } }, 'mw1512', { name: 'Helper', version: '1' });
  if (r.error) return { isError: true, text: r.error.message };
  return { isError: !!r.result.isError, text: r.result.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n'), data: r.result.structuredContent, ms: performance.now() - t0 };
}, [name, args]);
const settled = () => pc(async () => { await window.partcraft.assistSteps.settled(); return window.partcraft.assistSteps.size; });
const snapMs = (what) => pc(async (what) => {
  const m = await import(new URL('/assets/apps/partcraft/dev/assist-pack.js', location.origin).href);
  const doc = what === 'asm' ? window.partcraft.asm : window.partcraft.part;
  m.snap(doc); const t0 = performance.now(); for (let i = 0; i < 3; i++) m.snap(doc); return (performance.now() - t0) / 3;
}, what);
const openWin = async () => { await pc(() => document.querySelector('[data-cmd="restore-points"]').click()); await page.waitForSelector('dialog[data-restore-dialog][open]'); };
const f0 = (n) => Math.round(n);

/** Two note steps, then Look at the older one and go back to it; → the figures. */
async function measure(label, what, step) {
  const s0 = await settled();
  const r1 = await step(1), s1 = await settled(), r2 = await step(2), s2 = await settled();
  const noted = await snapMs(what);
  ok(!r1.isError && !r2.isError && (await call('assistant_steps_list')).data.count === 2, label + ': two steps recorded' + (r1.isError ? ' ' + r1.text.slice(0, 200) : ''));
  await openWin();
  let t0 = Date.now();
  await page.locator('dialog[data-restore-dialog] [data-assist-step]').nth(1).locator('[data-assist-step-look]').click();
  await page.waitForSelector('[data-restore-look-leave]', { timeout: 180000 });
  const look = Date.now() - t0;
  await page.click('[data-restore-look-leave]');
  await openWin();
  await page.locator('dialog[data-restore-dialog] [data-assist-step]').nth(1).locator('[data-assist-step-back]').click();
  await page.click('dialog button[data-key="back"]');
  t0 = Date.now();
  await page.waitForFunction(() => !document.querySelector('dialog[data-restore-dialog][open]'), null, { timeout: 180000 });
  if (what === 'asm') await pc(() => window.partcraft.asmBuilt()); else await built();
  const back = Date.now() - t0;
  console.log(`  MEASURED ${label}: state read on the page ${f0(noted)} ms (twice per step); first step ${f0(s1 - s0)}, second ${f0(s2 - s1)} characters; list ${s2}; Look ${look} ms; Go back ${back} ms; tool calls ${f0(r1.ms || 0)} / ${f0(r2.ms || 0)} ms`);
  return { noted, look, back };
}

try {
  await h.open();
  await pc(() => window.partcraft.control.configure({ enabled: true, groups: ['read', 'edit'] }));

  console.log('\n== a part of 1,000 features');
  await pc(async () => {
    const { P, S } = window.partcraft; const part = P.newPart('Thousand');
    for (let i = 0; i < 500; i++) { const k = S.newSketch(); S.addRect(k, [(i % 25) * 3, Math.floor(i / 25) * 3], [(i % 25) * 3 + 2, Math.floor(i / 25) * 3 + 2]); const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: k }); P.addFeature(part, 'extrude', { sketch: s.id, op: 'add', end: 'blind', depth: 2 }); }
    await window.partcraft.openText(P.toJSON(part), 'Thousand.partcraft.json');
  });
  await built();
  const a = await measure('1,000 features', 'part', (i) => call('param_set', { name: 'Extrude500.depth', value: 2 + i }));
  ok(a.noted < 150, 'reading the state takes under 150 ms');

  console.log('\n== an opened mesh of 1,500,000 triangles');
  await pc(async () => {
    const { P, S } = window.partcraft;
    const M = await import(new URL('/assets/apps/partcraft/dev/meshimport.js', location.origin).href);
    const nu = 1500, nv = 500, positions = new Float32Array(nu * nv * 3), indices = new Uint32Array(nu * nv * 6);
    for (let u = 0; u < nu; u++) for (let v = 0; v < nv; v++) { const A = u / nu * Math.PI * 2, B = v / nv * Math.PI * 2, r = 60 + 20 * Math.cos(B), k = (u * nv + v) * 3; positions[k] = r * Math.cos(A); positions[k + 1] = r * Math.sin(A); positions[k + 2] = 20 * Math.sin(B); }
    let n = 0;
    for (let u = 0; u < nu; u++) for (let v = 0; v < nv; v++) { const p = u * nv + v, q = ((u + 1) % nu) * nv + v, p1 = u * nv + (v + 1) % nv, q1 = ((u + 1) % nu) * nv + (v + 1) % nv; indices.set([p, q, q1, p, q1, p1], n); n += 6; }
    const part = P.newPart('Ring');
    P.addFeature(part, 'import', { file: 'ring.stl', mesh: M.encodeMesh({ positions, indices }), units: 'mm', up: 'z', op: 'add' });
    const k = S.newSketch(); S.addRect(k, [-5, -5], [5, 5]); const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: k }); P.addFeature(part, 'extrude', { sketch: s.id, op: 'add', end: 'blind', depth: 4 });
    await window.partcraft.openText(P.toJSON(part), 'Ring.partcraft.json');
  });
  await built();
  const b = await measure('1,500,000 triangles', 'part', (i) => call('param_set', { name: 'Extrude1.depth', value: 4 + i }));
  ok(b.noted < 150, 'reading the state takes under 150 ms');
  const cold = await pc(async () => { const m = await import(new URL('/assets/apps/partcraft/dev/assist-pack.js', location.origin).href); const mesh = window.partcraft.part.features[0].mesh; const s = [mesh.v.slice(0, -1) + 'A', mesh.i.slice(0, -1) + 'A']; s.forEach((x) => x.charCodeAt(5)); const t0 = performance.now(); for (const x of s) m.hashOf(x); return { ms: performance.now() - t0, chars: mesh.v.length + mesh.i.length }; });
  console.log(`  MEASURED first look at a mesh of ${cold.chars} characters (once): ${f0(cold.ms)} ms`);
  console.log('  -- a restore point on the same part');
  const rp = await call('restore_point_add', { name: 'large' });
  const pt = await pc(() => { const p = window.partcraft.restore.list().at(-1); return p ? { split: p.split || 0, chars: p.z.length } : null; });
  ok(!rp.isError && pt?.split === 1 && pt.chars < 100000, 'a restore point is kept, naming the mesh: ' + JSON.stringify([pt, rp.text?.slice(0, 150)]));
  await openWin();
  await page.locator('dialog[data-restore-dialog] [data-restore-look]').first().click();
  await page.waitForSelector('[data-restore-look-leave]', { timeout: 180000 });
  ok(true, 'and Look shows it');
  await page.click('[data-restore-look-leave]');
  console.log('  -- Look again, watch the progress line, turn the view, cancel');
  await openWin();
  await page.locator('dialog[data-restore-dialog] [data-assist-step]').first().locator('[data-assist-step-look]').click();
  await page.waitForSelector('[data-restore-building]', { timeout: 120000 });
  const turned = await pc(async () => { const v = window.partcraft.view3d; const before = JSON.stringify(v.camState()); const t0 = performance.now(); v.view('front'); await new Promise((r) => requestAnimationFrame(() => r())); await new Promise((r) => setTimeout(r, 400)); return { moved: JSON.stringify(v.camState()) !== before, ms: performance.now() - t0, still: !!document.querySelector('[data-restore-building]') }; });
  await shot('assist-steps-big-building');
  ok(turned.moved, 'the view turns while the old state is built (' + f0(turned.ms) + ' ms, still building: ' + turned.still + ')');
  if (turned.still) {
    await page.click('[data-restore-build-cancel]');
    await page.waitForTimeout(1500);
    ok(await pc(() => !document.querySelector('[data-restore-building]') && !document.querySelector('[data-restore-look]') && window.partcraft.view3d.partVisible), 'Cancel: no ghost, the part as it was');
  } else ok(false, 'the build was over before Cancel could be pressed');

  console.log('\n== an assembly of 200 placed parts');
  const asm = await pc(() => {
    const { P, S, A } = window.partcraft; const part = P.newPart('Peg');
    const k = S.newSketch(); S.addRect(k, [0, 0], [8, 8]); const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: k }); P.addFeature(part, 'extrude', { sketch: s.id, op: 'add', end: 'blind', depth: 20 });
    const asm = A.newAssembly('Field'); A.insertPart(asm, part); const pid = Object.keys(asm.parts)[0];
    for (let i = 1; i < 200; i++) A.insertPart(asm, null, { pid, place: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, (i % 20) * 12, Math.floor(i / 20) * 12, 0, 1] });
    return A.toJSON(asm);
  });
  await pc((t) => window.partcraft.openText(t, 'Field.partcraft-asm.json'), asm);
  await page.waitForFunction(() => window.partcraft.mode === 'assembly');
  await pc(() => window.partcraft.asmBuilt());
  const ids = await pc(() => window.partcraft.asm.instances.slice(1, 5).map((i) => i.id));
  const c = await measure('200 placed parts', 'asm', (i) => call('assembly_group', { action: 'make', parts: [ids[i * 2 - 2], ids[i * 2 - 1]], name: 'G' + i }));
  ok(c.noted < 150, 'reading the state takes under 150 ms');
  ok(h.problems.filter((p) => !/favicon|Failed to load resource/.test(p)).length === 0, 'no page errors: ' + h.problems.slice(0, 3).join(' | '));
} catch (e) { await h.failed(e); }
await h.finish();
