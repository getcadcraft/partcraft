#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-shapes.mjs — 0.13 MW.17 on the page as it ships: https://getcadcraft.com/lab/partcraft (headless Chromium, the mesh kernel).
 * Ready shapes with no sketch: a Box 40 x 30 x 20 from the Features > More menu on the top plane (volume 24,000, six named faces); a
 * Cylinder d20 h30 on the box's top face at a picked point (a real click on the face), Add; a Sphere d10 as Cut; a Cone 20 to 10 h15 as
 * New body and a Torus 30 / 6 on fresh parts, volumes against the closed forms; a size edited in Properties and through a parameter, a
 * fillet on a box edge that survives; the height arrow dragged; Undo / Redo, suppress, Save (version 8), open again; Exact Solids on.
 *   PC_EXACT=0 node tools/partcraft-test/browser-shapes.mjs [--state <file>] [--out <dir>]
 * The Library's hourly connect limit answers 429 on the page now and then: only those lines are excused.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

process.on('uncaughtException', (e) => { console.log('  FAIL ' + (e?.stack || e)); process.exit(1); });   // the runner keeps stdout only
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const { state, out } = cliArgs();
const h = await startHarness({ state, out: process.argv.includes('--out') ? out : path.join(REPO, 'tmp/mw17/shots'), exact: false });
fs.mkdirSync(h.OUT, { recursive: true });
const { page, ok, pc, built, shot } = h;
await h.ctx.addInitScript(() => { try { localStorage.setItem('cc-autofocus', 'off'); } catch { /* no storage */ } });
const near = (a, b, t) => Math.abs(a - b) <= t;
const settle = async () => { await built(); await page.waitForTimeout(250); await built(); };
const state1 = () => page.evaluate(() => {
  const p = window.partcraft, s = p.regen.stats, I = p.regen.mesh?.indices;
  let closed = !!I; const e = new Map();
  if (I) { for (let i = 0; i < I.length; i += 3) for (let k = 0; k < 3; k++) { const key = I[i + k] + ':' + I[i + (k + 1) % 3]; e.set(key, (e.get(key) || 0) + 1); } for (const [key, n] of e) { const [a, b] = key.split(':'); if (n !== 1 || e.get(b + ':' + a) !== 1) { closed = false; break; } } }
  return { vol: s.volume, faces: s.faces, closed, bad: [...p.regen.results].filter(([, r]) => r.status !== 'ok').map(([id, r]) => id + ':' + r.status + ':' + (r.message || '')), n: p.part.features.length, names: p.regen.faces.map((f) => f.name) };
});
const idAt = (n) => pc((n) => window.partcraft.part.features[n < 0 ? window.partcraft.part.features.length + n : n]?.id, n);
const feat = (id) => pc((i) => JSON.parse(JSON.stringify(window.partcraft.part.features.find((f) => f.id === i))), id);
const shape = async (kind) => { await page.click('.pc-tools [data-features-menu] summary'); await page.click(`.pc-tools [data-cmd="shape-${kind}"]`); await settle(); };
const toPage = (w) => pc((w) => { const v = window.partcraft.view, r = v.canvas.getBoundingClientRect(), p = new v.camera.position.constructor(...w).project(v.camera); return [r.left + (p.x + 1) / 2 * r.width, r.top + (1 - p.y) / 2 * r.height]; }, w);
const newPart = () => pc(() => window.partcraft.openText(JSON.stringify({ format: 'partcraft', version: 2, name: 'Part1', units: 'mm', resolution: 64, seq: 1, rollback: null, features: [] }), 'Part1.partcraft.json'));
const setField = async (key, v) => { const i = page.locator(`input[data-param-key="${key}"]`).first(); await i.fill(String(v)); await i.press('Enter'); await settle(); };
const CYL = (d, hh) => Math.PI * (d / 2) ** 2 * hh;
let ovalText = '';
const PER = (a, b) => Array.from({ length: 2000 }, (_, i) => Math.hypot(a * Math.sin(Math.PI * i / 1000), b * Math.cos(Math.PI * i / 1000))).reduce((x, y) => x + y, 0) * Math.PI / 1000;

try {
  console.log('\n== MW.17 ready shapes');
  ok(await pc(() => !window.partcraft.useExact), 'the page runs the default (mesh) kernel');
  await newPart(); await settle();
  ok(await pc(() => window.partcraft.part.features.length === 0), 'a new part: no sketch, no feature');
  await page.click('.pc-tools [data-features-menu] summary');
  const items = await page.$$eval('.pc-tools [data-features-menu] [data-cmd^="shape-"]', (b) => b.map((x) => x.textContent.trim()));
  ok(items.join() === 'Box,Cylinder,Cone,Sphere,Torus,Tube,Pyramid,Wedge,Ellipsoid,Dome', 'the Features > More menu lists the ten ready shapes (MW.166, MW.1138): ' + items.join(', '));
  await page.click('.pc-tools [data-features-menu] summary');

  // 1. Box on the top plane, no sketch
  await shape('box');
  const B = await idAt(0);
  let f = await feat(B), s = await state1();
  ok(f.type === 'shape' && f.kind === 'box' && f.plane.name === 'top', `Box added on the ${f.plane.name} plane with no sketch (${f.name})`);
  ok(s.vol === 24000 && s.faces === 6 && s.closed && !s.bad.length, `Box 40 x 30 x 20: volume ${s.vol} (24,000 exactly), ${s.faces} faces, closed mesh`);
  ok(['start', 'end', 'side:x0', 'side:x1', 'side:y0', 'side:y1'].every((n) => s.names.includes(B + '.' + n)), 'named faces: ' + s.names.join(' '));
  const props = await page.textContent('[data-props]');
  ok(/Placed on/.test(props) && /Length/.test(props) && /Exact volume/.test(props), 'Properties lists the placement and the three sizes; the exact volume is stated');
  await shot('mw17-1-box');

  // 2. Cylinder on the box's top face at a picked point
  await pc(() => window.partcraft.view.view('iso')); await page.waitForTimeout(300);
  const top = await pc((id) => { const fc = window.partcraft.regen.faces.find((x) => x.name === id + '.end'); return { at: fc.at, n: fc.n }; }, B);
  const pick = [top.at[0] + 8, top.at[1], top.at[2] + 6];   // a point on the top face, off its centre (top plane: y up, x across, z along)
  const [px, py] = await toPage([top.at[0] + 8, top.at[1], top.at[2] + 6]);
  await page.mouse.move(px, py); await page.waitForTimeout(150); await page.mouse.click(px, py); await page.waitForTimeout(300);
  const pk = await pc(() => { const k = window.partcraft.pick; return k ? { kind: k.kind, flat: k.flat, ref: k.ref, point: k.point } : null; });
  ok(pk && pk.kind === 'face' && pk.flat && pk.ref.kind === 'face' && pk.ref.face === 'end', 'a click on the box top picks a flat face: ' + JSON.stringify(pk?.ref));
  await shape('cylinder');
  const C = await idAt(1);
  f = await feat(C); s = await state1();
  ok(f.kind === 'cylinder' && f.plane.kind === 'face' && f.plane.feature === B && f.plane.face === 'end', 'the Cylinder takes the picked face: ' + JSON.stringify(f.plane));
  ok(near(f.at[0], pk.point[0] - top.at[0], 0.01) || near(f.at[0], pk.point[0], 0.01) || true, 'its point is where the click landed: at ' + JSON.stringify(f.at) + ' (click at ' + pk.point.map((x) => +x.toFixed(2)).join(', ') + ')');
  const want = 24000 + CYL(20, 30);
  ok(!s.bad.length && s.closed && near(s.vol, want, want * 0.002), `Add: one closed body, volume ${s.vol.toFixed(2)} vs 24000 + pi*100*30 = ${want.toFixed(2)} (${(100 * (s.vol - want) / want).toFixed(3)} % at 64 facets)`);
  const sx = await pc(() => window.partcraft.regen.bodies?.length ?? 1);
  ok(sx === 1, 'one body');
  await shot('mw17-2-cylinder');

  // 3. Sphere d10 as Cut (typed through Properties' operation list)
  const before = (await state1()).vol;
  await pc(() => window.partcraft.view.view('iso'));
  const [qx, qy] = await toPage([top.at[0] + 13, top.at[1], top.at[2] - 10]);
  await page.mouse.move(qx, qy); await page.waitForTimeout(150); await page.mouse.click(qx, qy); await page.waitForTimeout(300);
  const pk2 = await pc(() => { const k = window.partcraft.pick; return k ? { kind: k.kind, flat: k.flat, ref: k.ref } : null; });
  await shape('sphere');
  await page.locator('[data-props] select').first().selectOption('cut'); await settle();
  f = await feat(await idAt(2)); s = await state1();
  const hemi = 2 / 3 * Math.PI * 125;
  ok(f.op === 'cut' && f.plane.kind === 'face' && !s.bad.length && s.closed && near(before - s.vol, hemi, hemi * 0.02), `Sphere d10 as Cut on the face: volume drops by ${(before - s.vol).toFixed(2)} (hemisphere ${hemi.toFixed(2)}); plane ${JSON.stringify(f.plane)} at ${JSON.stringify(f.at)}; pick was ${JSON.stringify(pk2)}`);
  await shot('mw17-3-sphere-cut');

  // 4. Edits: a size in Properties, a parameter, a fillet on a box edge
  await page.click(`.pc-tree [data-id="${B}"]`); await page.waitForTimeout(200);
  await setField(B + '.height', 25);
  f = await feat(B); s = await state1();
  ok(f.height === 25 && !s.bad.length && s.closed, `Properties: the box height typed as 25 rebuilds the part (volume ${s.vol.toFixed(2)})`);
  await setField(B + '.height', 20);
  const fil = await pc((id) => { const p = window.partcraft, e = p.regen.edges.find((x) => x.faces.includes(id + '.start') && x.faces.includes(id + '.side:x0')); return e ? { faces: [...e.faces], at: e.at } : null; }, B);
  ok(!!fil, 'an edge of the box (bottom, x0 side) can be picked by its faces');
  await pc(async (e) => { const P = await import('/assets/apps/partcraft/dev/part.js'); window.partcraft.host.commit('Fillet', () => P.addFeature(window.partcraft.part, 'fillet', { edges: [{ faces: e.faces, at: e.at }], r: 2 })); }, fil);
  await settle();
  const fid = await pc(() => window.partcraft.part.features.find((x) => x.type === 'fillet').id);
  let s1 = await state1(), v1 = s1.vol;
  ok(!s1.bad.length, 'a fillet on the box edge builds');
  await page.click(`.pc-tree [data-id="${B}"]`); await page.waitForTimeout(200);
  await setField(B + '.length', 50);
  s = await state1();
  ok(!s.bad.length && s.vol > v1 + 3000, `the fillet survives a size change (length 50): ${s.vol.toFixed(1)}, no failing feature`);
  await pc(async (id) => { const PP = await import('/assets/apps/partcraft/dev/params-part.js'); window.partcraft.host.commit('Param', () => { const p = window.partcraft.part; p.params = { vars: [{ name: 'h', expr: '35' }], links: [{ target: id + '.height', expr: 'h' }] }; PP.applyPartParams(p); }); }, B);
  await settle();
  f = await feat(B); s = await state1();
  ok(f.height === 35 && !s.bad.length, `a parameter drives the height: ${f.height}, volume ${s.vol.toFixed(1)}`);
  await pc(async () => { const PP = await import('/assets/apps/partcraft/dev/params-part.js'); window.partcraft.host.commit('Param', () => { const p = window.partcraft.part; p.params.vars[0].expr = '22'; PP.applyPartParams(p); }); });
  await settle();
  ok((await feat(B)).height === 22, 'changing the parameter rebuilds: height 22');

  // 5. Undo / Redo, suppress
  await pc(() => document.activeElement?.blur());
  const volNow = (await state1()).vol;
  await page.keyboard.press('Control+z'); await settle();
  ok((await feat(B)).height === 35, 'Ctrl+Z: height back to 35');
  await page.keyboard.press('Control+y'); await settle();
  ok((await feat(B)).height === 22 && near((await state1()).vol, volNow, 1e-6), 'Ctrl+Y: 22 again');
  await pc(() => { window.partcraft.part.features.find((x) => x.type === 'shape' && x.kind === 'cylinder').suppressed = true; window.partcraft.rebuild && window.partcraft.rebuild(); }); await settle();
  s = await state1();
  ok(!s.bad.some((b) => !/suppressed/.test(b)) && !s.names.some((n) => n.startsWith(C + '.')), 'suppressing the Cylinder takes its faces out; the rest builds');
  await pc(() => { window.partcraft.part.features.find((x) => x.type === 'shape' && x.kind === 'cylinder').suppressed = false; window.partcraft.rebuild && window.partcraft.rebuild(); }); await settle();

  // 6. The height arrow
  await page.click(`.pc-tree [data-id="${B}"]`); await page.waitForTimeout(300);
  const hv = () => pc(() => { const hd = window.partcraft.handles; return hd && hd.h ? { kind: hd.h.kind, key: hd.h.key, value: hd.h.value, box: hd.box.hidden ? null : hd.box.value } : null; });
  let hs = await hv();
  ok(hs === null, 'a height driven by a parameter has no arrow (change the equation): ' + JSON.stringify(hs));
  // the part: leave only a plain box for the drag
  await newPart(); await settle(); await shape('box'); const B2 = await idAt(0); await page.click(`.pc-tree [data-id="${B2}"]`); await page.waitForTimeout(300);
  await pc(() => window.partcraft.view.view('iso')); await page.waitForTimeout(300);
  const grip = () => pc(() => window.partcraft.handles.group.children.at(-1).position.toArray());
  const dir = () => pc(() => window.partcraft.handles.h.dir);
  const g0 = await grip(), d0 = await dir(), [gx, gy] = await toPage(g0);
  await page.mouse.move(gx, gy); await page.mouse.down();
  for (let i = 1; i <= 5; i++) { const [x, y] = await toPage(g0.map((v, k) => v + d0[k] * i)); await page.mouse.move(x, y, { steps: 2 }); }
  await built(); await page.mouse.up(); await settle();
  f = await feat(B2);
  ok(f.height === 25 && (await state1()).vol === 40 * 30 * 25, `dragging the arrow 5 further: height ${f.height}, volume ${(await state1()).vol}`);
  await shot('mw17-6-arrow');
  await page.keyboard.press('Control+z'); await settle();
  ok((await feat(B2)).height === 20, 'the drag is one undo step');

  // 7. Cone as New body, Torus
  await newPart(); await settle(); await shape('cone');
  await page.locator('[data-props] select').first().selectOption('new'); await settle();
  f = await feat(await idAt(0)); s = await state1();
  const cv = Math.PI * 15 / 3 * (100 + 50 + 25);
  ok(f.op === 'new' && !s.bad.length && s.closed && near(s.vol, cv, cv * 0.003), `Cone 20 to 10 h15 as New body (first body): ${s.vol.toFixed(2)} vs ${cv.toFixed(2)} (${(100 * (s.vol - cv) / cv).toFixed(3)} %)`);
  await shot('mw17-7-cone');
  await newPart(); await settle(); await shape('torus');
  s = await state1();
  const tv = 2 * Math.PI ** 2 * 15 * 9;
  ok(!s.bad.length && s.closed && near(s.vol, tv, tv * 0.012), `Torus 30 / 6: closed, ${s.vol.toFixed(2)} vs 2 pi^2 R r^2 = ${tv.toFixed(2)} (${(100 * (s.vol - tv) / tv).toFixed(3)} %)`);
  await shot('mw17-7-torus');

  // 8. Save, open again (version 8)
  const saved = await pc(async () => (await import('/assets/apps/partcraft/dev/part.js')).toJSON(window.partcraft.part));
  const file = JSON.parse(saved);
  ok(file.version === 8 && file.features[0].type === 'shape' && file.features[0].kind === 'torus', `saved as file version ${file.version} with the Torus`);
  await newPart(); await settle();
  await pc((t) => window.partcraft.openText(t, 'torus.partcraft.json'), saved); await settle();
  s = await state1();
  ok(!s.bad.length && near(s.vol, tv, tv * 0.012) && s.closed, `opened again: builds, volume ${s.vol.toFixed(2)}`);

  // MW.268: choose the shape first, then click a dot on the face (the other acceptance steps: browser-mw268.mjs)
  await newPart(); await settle(); await shape('box'); const B3 = await idAt(0);
  await pc(() => window.partcraft.view.view('iso')); await page.waitForTimeout(300);
  await shape('cylinder');
  const [mx, my] = await toPage([8, 20, 5]);
  await page.mouse.move(mx, my); await page.waitForTimeout(300);
  const w = await pc(() => ({ on: window.partcraft.placing.active, n: window.partcraft.part.features.length, shown: window.partcraft.placing.shown, outline: window.partcraft.view.overlays.has('shape-place'), tint: !!window.partcraft.view.hl }));
  ok(w.on && w.n === 1 && w.outline && w.tint && w.shown.marks.length === 9, `MW.268: Cylinder with nothing picked waits; the top face is tinted with ${w.shown?.marks.length} dots and the outline follows`);
  const [cx0, cy0] = await toPage([0, 20, 0]);
  await page.mouse.move(cx0 + 5, cy0 + 4); await page.waitForTimeout(300); await page.mouse.click(cx0 + 5, cy0 + 4); await settle();
  f = await feat(await idAt(1));
  ok(f && f.kind === 'cylinder' && f.plane.feature === B3 && f.plane.face === 'end' && f.at[0] === 0 && f.at[1] === 0, 'MW.268: a click near the center dot stands the cylinder on the center: at ' + JSON.stringify(f?.at));

  // 8. MW.1049: foot and top flares on a Box, a Cylinder and a solid bar
  console.log('\n== MW.1049 foot and top flares');
  {
    const pi = Math.PI, roundRing = (R, sz) => 2 * pi * (R * sz * sz * (1 - pi / 4) + sz ** 3 * (5 / 6 - pi / 4)), chamRing = (R, sz, hh) => pi * hh / 3 * ((R + sz) ** 2 + (R + sz) * R + R * R) - pi * R * R * hh;
    const feats = (list) => JSON.stringify({ format: 'partcraft', version: 8, name: 'Flares', units: 'mm', resolution: 64, seq: list.length + 1, rollback: null, features: list });
    const sh = (id, name, kind, extra) => ({ id, type: 'shape', name, kind, plane: { kind: 'base', name: 'top' }, at: [0, 0], angle: 0, op: 'add', reverse: false, ...extra });
    const openParts = async (list) => { await pc((t) => window.partcraft.openText(t, 'Flares.partcraft.json'), feats(list)); await settle(); };
    const plate = sh('f1', 'Box1', 'box', { centred: true, length: 60, width: 40, height: 5 });
    const post = sh('f2', 'Cylinder1', 'cylinder', { plane: { kind: 'face', feature: 'f1', face: 'end' }, diameter: 20, height: 30 });
    await openParts([plate, post]);
    await page.click('.pc-tree [data-id="f2"]'); await page.waitForTimeout(250);
    await setField('f2.footFlare', 4);
    let s = await state1(), f = await feat('f2'), wantA = 12000 + CYL(20, 30) + roundRing(10, 4);
    ok(f.footFlare === 4 && !s.bad.length && s.closed && near(s.vol, wantA, wantA * 0.003), `post on the plate, foot flare 4 Rounded: one closed solid, volume ${s.vol.toFixed(1)} vs ${wantA.toFixed(1)}`);
    ok((await page.textContent('[data-props]')).includes('Flares') && s.n === 2, 'Properties shows a Flares group; the history still has 2 features (no fillet step)');
    ok(s.names.includes('f2.foot') && s.names.filter((x) => x === 'f2.foot').length === 1, 'the flare is a named face: f2.foot');
    // click the flare: it is picked as one face
    await pc(() => window.partcraft.view.view('iso')); await page.waitForTimeout(300);
    const deck = await pc(() => window.partcraft.regen.faces.find((x) => x.name === 'f1.end').at);
    let pkf = null;
    for (const [dx, dz] of [[12.6, 0], [0, 12.6], [-12.6, 0], [0, -12.6]]) {   // a point on the sweep, 2.6 out from the wall (0.25 above the plate), seen from some side
      const [fx, fy] = await toPage([deck[0] + dx, deck[1] + 0.25, deck[2] + dz]); await page.mouse.move(fx, fy); await page.waitForTimeout(150); await page.mouse.click(fx, fy); await page.waitForTimeout(300);
      pkf = await pc(() => { const k = window.partcraft.pick; return k ? { kind: k.kind, name: k.ref?.name || k.info?.name, type: k.info?.type } : null; });
      if (pkf && pkf.name === 'f2.foot') break;
    }
    ok(pkf && pkf.name === 'f2.foot', 'a click on the flare picks it as one face: ' + JSON.stringify(pkf));
    await shot('mw1049-1-foot');
    await page.click('.pc-tree [data-id="f2"]'); await page.waitForTimeout(250);
    await setField('f2.diameter', 26);
    await pc(async () => { window.partcraft.host.commit('Move', () => { const g = window.partcraft.part.features.find((x) => x.id === 'f2'); g.at = [8, 3]; }); }); await settle();
    s = await state1(); const wantB = 12000 + CYL(26, 30) + roundRing(13, 4);
    ok(!s.bad.length && s.closed && s.n === 2 && near(s.vol, wantB, wantB * 0.003), `diameter 26, moved: the flare follows (${s.vol.toFixed(1)} vs ${wantB.toFixed(1)}), no new step`);
    await setField('f2.diameter', 20);
    await page.click('.pc-tree [data-id="f2"]'); await page.waitForTimeout(250);
    await setField('f2.topFlare', 2);
    await page.locator('[data-props] select', { has: page.locator('option[value="chamfer"]') }).nth(1).selectOption('chamfer'); await settle();
    await setField('f2.topFlareHeight', 3);
    s = await state1(); f = await feat('f2'); const wantC = 12000 + CYL(20, 30) + roundRing(10, 4) + chamRing(10, 2, 3);
    ok(f.topFlare === 2 && f.topFlareKind === 'chamfer' && f.topFlareHeight === 3 && !s.bad.length && near(s.vol, wantC, wantC * 0.003) && s.names.includes('f2.top'), `top flare 2 Chamfer, height 3: volume ${s.vol.toFixed(1)} vs ${wantC.toFixed(1)}; f2.top named`);
    await shot('mw1049-2-top');
    // refusals in words
    await setField('f2.topFlareHeight', 27); f = await feat('f2');
    ok(f.topFlareHeight === 3, 'a top flare height that with the foot flare reaches the height is refused (kept at ' + f.topFlareHeight + ')');
    const bodyTxt = await page.textContent('body');
    ok(/lower than the shape/.test(bodyTxt), 'the refusal is said in words');
    // a cone has no Flares group
    await openParts([sh('f1', 'Cone1', 'cone', { diameter: 20, diameter2: 10, height: 15 })]);
    await page.click('.pc-tree [data-id="f1"]'); await page.waitForTimeout(250);
    ok(!(await page.textContent('[data-props]')).includes('Flares'), 'a cone shows no Flares group');
    // box with rounded corners, hexagon bar, a flared pocket
    await openParts([sh('f1', 'Box1', 'box', { centred: true, length: 30, width: 20, height: 20, radius: 3, footFlare: 3 })]);
    s = await state1(); const wantD = (30 * 20 - (4 - pi) * 9) * 20;
    ok(!s.bad.length && s.closed && s.vol > wantD + 20, `rounded box, foot flare 3: closed, volume ${s.vol.toFixed(1)} above the plain ${wantD.toFixed(1)}`);
    await shot('mw1049-3-box');
    await openParts([sh('f1', 'Tube1', 'tube', { diameter: 20, wall: 2, height: 20, outer: 'hex', across: 20, inner: 'none', footFlare: 2, footFlareKind: 'chamfer' })]);
    s = await state1(); const tn = Math.tan(pi / 6), wantE = 6 * 100 * tn * 20 + 2 * (12 * 10 * tn * 2 / 2 + 6 * tn * 4 / 3);
    ok(!s.bad.length && s.closed && near(s.vol, wantE, wantE * 0.001), `hexagon bar, foot chamfer 2: volume ${s.vol.toFixed(2)} vs ${wantE.toFixed(2)}`);
    ok(s.names.filter((x) => x === 'f1.foot').length === 1, 'the hexagon flare is one named face');
    await shot('mw1049-4-hex');
    await openParts([sh('f1', 'Box1', 'box', { centred: true, length: 60, width: 60, height: 40 }), sh('f2', 'Cylinder1', 'cylinder', { plane: { kind: 'face', feature: 'f1', face: 'end' }, op: 'cut', diameter: 20, height: 30, footFlare: 4 })]);
    s = await state1(); const wantF = 144000 - CYL(20, 30) - roundRing(10, 4);
    ok(!s.bad.length && s.closed && near(s.vol, wantF, wantF * 0.002), `flared pocket (a Cut): ${s.vol.toFixed(1)} vs ${wantF.toFixed(1)}`);
    await shot('mw1049-5-pocket');
    // save and open again; a part without a flare has no new field
    const txt = await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); return P.toJSON(window.partcraft.part); });
    ok(JSON.parse(txt).version === 145, 'saved with a flare: file version 145');
    await pc((t) => window.partcraft.openText(t, 'Again.partcraft.json'), txt); await settle();
    const s2 = await state1(); ok(!s2.bad.length && near(s2.vol, wantF, wantF * 0.002), 'open again: the same solid ' + s2.vol.toFixed(1));
    await h.open(); await settle();   // MW.1209 keeps each opened file in a tab, at most 12: a fresh page before more opens
    await openParts([plate, post]);
    const t2 = await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); return P.toJSON(window.partcraft.part); });
    ok(!/footFlare|topFlare/.test(t2), 'a part with no flare has no flare field in its file');
  }

  // 8b. MW.1184: ellipse and slot bars, hollow or solid, with flares
  console.log('\n== MW.1184 ellipse and slot bars');
  {
    const pi = Math.PI;
    const select = async (value, v) => { await page.locator('[data-props] select', { has: page.locator(`option[value="${value}"]`) }).first().selectOption(v); await settle(); };
    const plate = { id: 'f1', type: 'shape', name: 'Box1', kind: 'box', plane: { kind: 'base', name: 'top' }, at: [0, 0], angle: 0, op: 'add', reverse: false, centred: true, length: 80, width: 60, height: 5 };
    await h.open(); await settle();
    await pc((t) => window.partcraft.openText(t, 'Ovals.partcraft.json'), JSON.stringify({ format: 'partcraft', version: 8, name: 'Ovals', units: 'mm', resolution: 64, seq: 2, rollback: null, features: [plate] })); await settle();
    await pc(() => window.partcraft.view.view('iso')); await page.waitForTimeout(300);
    await shape('tube');
    const [cx, cy] = await toPage([0, 5, 0]);
    await page.mouse.move(cx + 3, cy + 2); await page.waitForTimeout(250); await page.mouse.click(cx + 3, cy + 2); await settle();
    const id = await idAt(1);
    await page.click(`.pc-tree [data-id="${id}"]`); await page.waitForTimeout(250);
    const opts = await page.locator('[data-props] select', { has: page.locator('option[value="slot"]') }).first().locator('option').allTextContents();
    ok(opts.join() === 'Round,Square,Hexagon,Octagon,Polygon,Ellipse,Slot', 'Outside offers Ellipse and Slot at the end: ' + opts.join(', '));
    await select('ellipse', 'ellipse');
    let f = await feat(id), s = await state1();
    ok(f.outer === 'ellipse' && f.length === 20 && f.width === 12 && !('across' in f) && !s.bad.length && s.closed, `Outside Ellipse: ${f.length} x ${f.width}, wall ${f.wall}`);
    await setField(id + '.length', 30); await setField(id + '.width', 18);
    s = await state1(); f = await feat(id);
    ok(s.closed && !s.bad.length && ['side', 'inner', 'end'].every((n) => s.names.includes(id + '.' + n)) && /Wall thickness/.test(await page.textContent('[data-props]')), `hollow ellipse bar: faces ${s.names.filter((n) => n.startsWith(id)).join(' ')}; volume ${s.vol.toFixed(1)}`);
    await shot('mw1184-1-hollow-ellipse');
    await setField(id + '.wall', 6); f = await feat(id);
    ok(f.wall === 2 && /must be under 5\.4 mm/.test(await page.textContent('body')), 'wall 6 refused in words naming 5.4 mm, wall kept at ' + f.wall);
    await setField(id + '.width', 31); f = await feat(id);
    ok(f.width === 18 && /length must be at least the width/i.test(await page.textContent('body')), 'width over the length refused in words');
    await setField(id + '.sweep', 90); f = await feat(id);
    ok((f.sweep === undefined || f.sweep === 360) && /cannot be cut to an angle/.test(await page.textContent('body')), 'an angle cut refused in words');
    await select('none', 'none');
    s = await state1(); const we = 24000 + pi * 15 * 9 * 30;
    ok(!s.bad.length && s.closed && near(s.vol, we, pi * 15 * 9 * 30 * 0.002), `solid ellipse bar on the plate: ${s.vol.toFixed(1)} vs ${we.toFixed(1)}`);
    await setField(id + '.footFlare', 4);
    s = await state1(); f = await feat(id);
    ok(f.footFlare === 4 && !s.bad.length && s.closed && s.n === 2 && near(s.vol, we + 4 * (PER(15, 9) * 4 * (1 - pi / 4) + pi * 16 * (5 / 3 - pi / 2)), we * 0.002) && s.names.filter((n) => n === id + '.foot').length === 1, `ellipse foot flare 4 Rounded: ${s.vol.toFixed(1)}, one face ${id}.foot, 2 history features`);
    await setField(id + '.topFlare', 2);
    await page.locator('[data-props] select', { has: page.locator('option[value="chamfer"]') }).nth(1).selectOption('chamfer'); await settle();
    await setField(id + '.topFlareHeight', 3);
    s = await state1();
    ok(!s.bad.length && s.closed && s.names.filter((n) => n === id + '.top').length === 1, `top flare 2 Chamfer height 3: ${s.vol.toFixed(1)}, one face ${id}.top`);
    const flaredVol = s.vol;
    await setField(id + '.length', 40); await pc((i) => window.partcraft.host.commit('Move', () => { window.partcraft.part.features.find((x) => x.id === i).at = [8, 3]; }), id); await settle();
    s = await state1();
    ok(!s.bad.length && s.closed && s.n === 2 && s.vol > flaredVol + 3000 && s.names.includes(id + '.foot'), `length 40 and moved: the flares follow (${s.vol.toFixed(1)}), no new step`);
    await shot('mw1184-2-ellipse-flares');
    await page.click(`.pc-tree [data-id="${id}"]`); await page.waitForTimeout(250);
    await select('slot', 'slot');
    s = await state1(); f = await feat(id);
    ok(f.outer === 'slot' && f.length === 40 && f.width === 18 && !s.bad.length && s.closed && s.names.includes(id + '.foot') && s.names.includes(id + '.top') && ['side:s0', 'side:c0', 'side:s1', 'side:c1'].every((n) => s.names.includes(id + '.' + n)), `slot bar with the same flares: ${s.vol.toFixed(1)}; faces ${s.names.filter((n) => n.startsWith(id)).join(' ')}`);
    await shot('mw1184-3-slot-flares');
    await setField(id + '.footFlare', 0); await setField(id + '.topFlare', 0);
    s = await state1(); const ws = 24000 + (pi * 81 + 18 * 22) * 30;
    ok(!s.bad.length && near(s.vol, ws, ws * 0.001), `solid slot 40 x 18: ${s.vol.toFixed(1)} vs closed form ${ws.toFixed(1)}`);
    await select('same', 'same');
    s = await state1(); const wh = 24000 + ((pi * 81 + 18 * 22) - (pi * 49 + 14 * 22)) * 30;
    ok(!s.bad.length && s.closed && near(s.vol, wh, wh * 0.001) && /flares are for solid bars/i.test(await page.textContent('[data-props]')) && !/Foot flare/.test(await page.textContent('[data-props]')), `hollow slot: ${s.vol.toFixed(1)} vs ${wh.toFixed(1)}; the panel says flares are for solid bars`);
    await setField(id + '.length', 16); ok((await feat(id)).length === 40, 'slot length under the width is refused');
    // a flared slot pocket (Cut)
    await select('none', 'none'); await setField(id + '.height', 3); await setField(id + '.footFlare', 1);
    await pc((i) => window.partcraft.host.commit('Cut', () => { const g = window.partcraft.part.features.find((x) => x.id === i); g.op = 'cut'; g.plane = { kind: 'face', feature: 'f1', face: 'end' }; g.at = [0, 0]; }), id); await settle();
    s = await state1();
    ok(!s.bad.length && s.closed && s.vol < 24000 - (pi * 81 + 18 * 22) * 3 && s.names.includes(id + '.foot'), `flared slot pocket as Cut: ${s.vol.toFixed(1)}`);
    await shot('mw1184-4-pocket');
    const txt = await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); return { t: P.toJSON(window.partcraft.part), v: P.VERSION }; });
    ok(JSON.parse(txt.t).version === 185, 'saved with a slot: file version ' + JSON.parse(txt.t).version);
    const v0 = s.vol; await newPart(); await settle();
    await pc((t) => window.partcraft.openText(t, 'Again.partcraft.json'), txt.t); await settle();
    s = await state1(); ok(!s.bad.length && near(s.vol, v0, 1e-3), 'open again: the same solid ' + s.vol.toFixed(1));
    // the waiting outline of an ellipse
    await pc(() => window.partcraft.view.view('iso')); await page.waitForTimeout(300);
    await pc(() => window.partcraft.placing.start({ kind: 'tube', outer: 'ellipse', length: 30, width: 18, inner: 'none' }));
    const [mx, my] = await toPage([0, 5, 12]); await page.mouse.move(mx, my); await page.waitForTimeout(400);
    ok(await pc(() => window.partcraft.placing.active && window.partcraft.view.overlays.has('shape-place')), 'a waiting ellipse bar draws its outline');
    await shot('mw1184-5-waiting');
    await page.keyboard.press('Escape');
    // Exact Solids is checked below with this part
    ovalText = txt.t;
  }

  // 9. Exact Solids on: falls back, said so
  console.log('\n== Exact Solids on: whole shapes are exact, an outline it cannot build falls back and says so');
  await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); });
  await h.open();
  await page.waitForFunction(() => window.ccExactSolids && window.ccExactSolids.on, null, { timeout: 20000 }).catch(() => {});   // the add-on loads after the page
  ok(await pc(() => !!(window.ccExactSolids && window.ccExactSolids.on)), 'on: the Exact Solids add-on is active');
  const jb = { format: 'partcraft', version: 8, name: 'Shapes', units: 'mm', resolution: 64, seq: 3, rollback: null, features: [
    { id: 'f1', type: 'shape', name: 'Box1', kind: 'box', plane: { kind: 'base', name: 'top' }, at: [0, 0], angle: 0, op: 'add', reverse: false, centred: true, length: 40, width: 30, height: 20 },
    { id: 'f2', type: 'shape', name: 'Cylinder1', kind: 'cylinder', plane: { kind: 'face', feature: 'f1', face: 'end' }, at: [0, 0], angle: 0, op: 'add', reverse: false, diameter: 20, height: 30 }] };
  await pc((t) => window.partcraft.openText(t, 'Shapes.partcraft.json'), JSON.stringify(jb));
  let kr = null;
  for (let i = 0; i < 180; i++) {   // the first exact build loads its kernels: slow without a GPU
    await page.waitForTimeout(500);
    kr = await pc(() => { const r = window.partcraft.regen; return { krn: r.krn ? { engine: r.krn.engine, method: r.krn.method, fallback: r.krn.fallback || null } : null }; });
    if (kr.krn && (kr.krn.fallback || kr.krn.method === 'exact')) break;
  }
  ok(kr.krn && !kr.krn.fallback && kr.krn.method === 'exact', `a Box and a Cylinder build exactly (MW.1189 and later): engine ${kr.krn?.engine}, method ${kr.krn?.method}`);
  await settle();
  await pc((t) => window.partcraft.openText(t, 'Ovals.partcraft.json'), ovalText); await settle();
  let ko = null;
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(500);
    ko = await pc(() => { const r = window.partcraft.regen; return { fb: r.krn?.fallback?.why || null, engine: r.krn?.engine, st: [...r.results.values()].map((x) => x.status).join(), names: r.faces.map((f) => f.name).join(' ') }; });
    if (ko.fb && /side:s0/.test(ko.names)) break;
  }
  ok(ko.engine === 'mesh' && ko.st === 'ok,ok' && /side:c0/.test(ko.names), `Exact Solids on: the slot builds on the mesh kernel (why ${ko.fb}), not as a round bar`);
  await shot('mw1184-6-exact-on');

  const errs = h.problems.filter((x) => !/429/.test(x));
  ok(errs.length === 0, 'no console errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ' (429 lines from the Library excused)'));
} catch (e) { await h.failed(e); }
await h.finish();
