#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// gpu-with: public_html/assets/apps/partcraft/dev public_html/assets/scripts public_html/assets/vendor/manifold-3d
/**
 * browser-form-fill.mjs — MW.1689 in /lab/partcraft, by real clicks: Form › From edges. The four top edges of a block, a
 * border move refused, an inside point dragged, Finish (one solid), the step edited, the block lengthened, a round hole
 * mouth, a pocket with a five-sided mouth and its feature deleted (red step), a face with a rounded corner as Sheet only and
 * Thicken, the rim of a surface body, save and reopen, Export STL.
 *   node tools/partcraft-test/browser-form-fill.mjs [--out dir]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export async function run(h) {
  const { page, ok, pc, built, shot } = h;
  const wait = (ms = 200) => page.waitForTimeout(ms);
  const choose = async (id) => { if (await pc(() => window.partcraft.workspace) !== id) { await page.selectOption('[data-workspace]', id); await page.waitForFunction((id) => window.partcraft.workspace === id, id); } await wait(); };
  const status = async () => ((await h.statusText()) || '').trim();
  const screen = (p) => pc((p) => { const { view, host } = window.partcraft; const r = view.canvas.getBoundingClientRect(); const v = new host.THREE.Vector3(...p).project(view.camera); return [(v.x + 1) / 2 * r.width + r.left, (1 - v.y) / 2 * r.height + r.top]; }, p);
  const clickAt = async (p, o) => { const [x, y] = await screen(p); if (o?.shift) await page.keyboard.down('Shift'); await page.mouse.click(x, y); if (o?.shift) await page.keyboard.up('Shift'); await wait(); };
  const look = async (n = 'iso') => { await pc((n) => { window.partcraft.view.view(n); window.partcraft.view.fit(); }, n); await wait(500); };
  const info = async () => ((await page.textContent('[data-fill-info]')) || '').trim();
  const study = () => pc(() => window.partcraft.part.studies?.form || null);
  const undoLen = () => pc(() => window.partcraft.hist.undoStack.length);
  // the block: 80 x 50 x 20 on the front plane, with an optional cut of a polygon or circle into its top
  const load = async (opts = {}, name = 'Fill') => {
    await pc(async ([opts, name]) => {
      const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
      const part = P.newPart(name);
      const poly = (sk, pts) => { const ids = pts.map(([x, y]) => S.addPoint(sk, x, y)); ids.forEach((a, i) => { const b = ids[(i + 1) % ids.length]; S.addLine(sk, a.id ?? a, b.id ?? b); }); };
      const sk = S.newSketch(); poly(sk, [[-40, -25], [40, -25], [40, 25], [-40, 25]]);
      const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
      P.addFeature(part, 'extrude', { sketch: s.id, depth: 20 });
      if (opts.hole || opts.pocket) {
        const c = S.newSketch();
        if (opts.hole) S.addCircle(c, [0, 0], 10); else poly(c, Array.from({ length: 5 }, (_, i) => [15 * Math.cos(2 * Math.PI * i / 5), 15 * Math.sin(2 * Math.PI * i / 5)]));
        const s2 = P.addFeature(part, 'sketch', { plane: { kind: 'fixed', o: [0, 0, 20], n: [0, 0, 1] }, sketch: c });
        P.addFeature(part, 'extrude', { sketch: s2.id, depth: 10, op: 'cut', flip: true });
      }
      await window.partcraft.openText(P.toJSON(part), name + '.partcraft.json');
    }, [opts, name]);
    await built();
    await choose('design');
  };
  const state = () => pc(() => {
    const g = window.partcraft.regen, m = g.mesh;
    let open = 0;
    if (m) {
      const id = new Map(), of = [];
      for (let i = 0; i < m.positions.length / 3; i++) { const k = [0, 1, 2].map((j) => m.positions[i * 3 + j]).join(); if (!id.has(k)) id.set(k, id.size); of.push(id.get(k)); }
      const E = new Map();
      for (let t = 0; t < m.indices.length / 3; t++) for (let k = 0; k < 3; k++) { const a = of[m.indices[t * 3 + k]], b = of[m.indices[t * 3 + (k + 1) % 3]]; if (a === b) continue; const key = Math.min(a, b) + ',' + Math.max(a, b); E.set(key, (E.get(key) || 0) + (a < b ? 1 : -1)); }
      open = [...E.values()].filter((v) => v).length;
    }
    return { results: window.partcraft.part.features.map((f) => ({ id: f.id, type: f.type, name: f.name, status: g.results.get(f.id)?.status, message: g.results.get(f.id)?.message })), stats: g.stats, open, sheets: (g.sheets || []).map((s) => s.feature) };
  });
  const rows = (s) => s.results.map((r) => `${r.type}:${r.status}${r.message ? ' (' + r.message + ')' : ''}`).join(', ');
  const allOk = (s) => s.results.every((r) => r.status === 'ok');
  const topEdges = () => pc(() => { const g = window.partcraft.regen; return g.edges.map((e, i) => [e, i]).filter(([e]) => Math.abs(e.at[2] - 20) < 1e-3).map(([e, i]) => ({ i, at: e.at })); });
  const startFill = async () => { await choose('form'); await page.click('[data-form-fill]'); await page.waitForSelector('[data-fill-ok]'); await look(); };
  const finish = async () => { await page.click('[data-form-act="finish"]'); await page.waitForFunction(() => window.partcraft.workspace === 'design'); await built(); await wait(400); };
  const inside = async () => { const s = await study(); const held = new Set(s.fill.hold.map((x) => x[0])); return s.cage.verts.map((p, v) => ({ p, v })).filter((q) => !held.has(q.v)); };
  // drag the move arrow that points up (world Z) of the picked points by `up` mm
  const dragZ = async (at, up) => {
    const a = await screen(at), b = await screen([at[0], at[1], at[2] + 14]);
    const d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d);
    const grab = [a[0] + d[0] / l * 45, a[1] + d[1] / l * 45];
    await page.mouse.move(...grab); await wait(150); await page.mouse.down();
    const per = [(b[0] - a[0]) / 14, (b[1] - a[1]) / 14];
    for (let k = 1; k <= 8; k++) await page.mouse.move(grab[0] + per[0] * up * k / 8, grab[1] + per[1] * up * k / 8);
    await page.mouse.up(); await wait(300);
  };

  let s = null;
  if (process.argv.includes('--face')) { await faceRun(); return; }   // MW.1730: only its own part
  if (!process.argv.includes('--rim')) {   // --rim: only the last two parts
  console.log('\n== (a) the four top edges of a block');
  await load();
  await startFill();
  let edges = await topEdges();
  ok(edges.length === 4, `the block has 4 top edges (${edges.length})`);
  await clickAt(edges[0].at); await clickAt(edges[1].at);
  ok(/Edges picked: 2\. Sides so far: 2/.test(await info()), 'the count is shown as edges are picked: ' + await info());
  await clickAt(edges[2].at); await clickAt(edges[3].at);
  ok(/Sides: 4/.test(await info()), 'closed: ' + await info());
  await shot('mw1689-a-picked');
  await page.click('[data-fill-ok]'); await wait(400);
  let st0 = await study();
  ok(st0?.fill?.sides === 4 && st0.cage.faces.length === 9, `cage on the loop: ${st0?.cage.faces.length} faces, 4 sides held; "${await status()}"`);
  await look();
  // a border point refuses to move
  const border = st0.cage.verts[st0.fill.hold[1][0]];
  const u0 = await undoLen();
  await clickAt(border);
  await dragZ(border, 6);
  const msg = await status();
  const st1 = await study();
  ok(JSON.stringify(st1.cage) === JSON.stringify(st0.cage) && /border follows the part/.test(msg) && await undoLen() === u0, `border point move refused: "${msg}"`);
  // the four inside points, raised by the gizmo
  await page.keyboard.press('Escape'); await wait();
  let mid = await inside();
  for (let k = 0; k < mid.length; k++) await clickAt(mid[k].p, { shift: k > 0 });
  const c = [0, 1, 2].map((i) => mid.reduce((s, q) => s + q.p[i], 0) / mid.length);
  await dragZ(c, 8);
  const st2 = await study();
  const zs = (await inside()).map((q) => q.p[2]);
  ok(zs.length === 4 && zs.every((z) => z > 23 && z < 33) && await undoLen() === u0 + 1, `inside points raised to ${zs.map((z) => z.toFixed(2)).join(', ')}, one undo step`);
  await shot('mw1689-a-cage');
  await finish();
  s = await state();
  const gain = s.stats.volume - 80000;
  ok(allOk(s) && s.stats.bodies === 1 && s.open === 0 && gain > 1000, `one closed solid, ${gain.toFixed(1)} mm³ over the block: ${rows(s)}`);
  await look(); await shot('mw1689-a-solid');
  const ms = await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); const t0 = performance.now(); await window.partcraft.openText(P.toJSON(window.partcraft.part), 'Fill.partcraft.json'); await window.partcraft.built(); return performance.now() - t0; });
  ok(ms < 60000, `reopened and rebuilt in ${ms.toFixed(0)} ms (${await pc(() => document.querySelector('.pc-status, footer')?.textContent.match(/Rebuilt in [0-9.,]+ ?m?s/)?.[0])})`);

  console.log('\n== edit of the step, one undo per edit');
  const ffId = s.results.find((r) => r.type === 'formfill').id;
  const name = s.results.find((r) => r.type === 'formfill').name;
  await page.locator('.pc-tree').getByText(name, { exact: false }).first().click(); await wait(400);
  await page.click('[data-act="edit-form"]');
  await page.waitForFunction((id) => window.partcraft.workspace === 'form' && window.partcraft.part.studies?.form?.editing === id, ffId);
  await wait(400);
  ok((await study()).fill?.sides === 4, 'the cage reopens with its border held');
  await look();
  mid = await inside();
  const u1 = await undoLen();
  await clickAt(mid[0].p); await dragZ(mid[0].p, 5);
  ok(await undoLen() === u1 + 1, 'one undo step for the edit');
  await page.keyboard.press('Control+z'); await wait(300);
  ok(Math.abs((await inside())[0].p[2] - mid[0].p[2]) < 1e-9, 'undo takes it back');
  await finish();

  console.log('\n== (f) the block lengthened from 80 to 100');
  const zBefore = await pc(() => { const f = window.partcraft.part.features.find((g) => g.type === 'formfill'); const held = new Set(f.hold.map((x) => x[0])); return f.cage.verts.filter((_, v) => !held.has(v)).map((p) => p[2]); });
  await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); const part = JSON.parse(JSON.stringify(window.partcraft.part)); for (const e of part.features[0].sketch.entities) if (e.type === 'point') e.x = Math.sign(e.x) * 50; await window.partcraft.openText(JSON.stringify(part), 'Fill.partcraft.json'); });
  await built(); await wait(500);
  s = await state();
  const zAfter = await pc(() => { const g = window.partcraft.regen; const f = window.partcraft.part.features.find((x) => x.type === 'formfill'); const held = new Set(f.hold.map((x) => x[0])); return g.results.get(f.id).formfill.cage.verts.filter((_, v) => !held.has(v)).map((p) => p[2]); });
  ok(allOk(s) && s.open === 0 && Math.abs(s.stats.bbox.max[0] - s.stats.bbox.min[0] - 100) < 1e-3, `rebuilt at 100 mm, closed: ${rows(s)}`);
  ok(zAfter.length === zBefore.length && zAfter.every((z, i) => Math.abs(z - zBefore[i]) < 1e-6), `inside points keep their height (${zAfter.map((z) => z.toFixed(2)).join(', ')})`);
  await look(); await shot('mw1689-f-longer');

  console.log('\n== (c) a round hole mouth');
  await load({ hole: true }, 'Hole');
  const v0 = (await state()).stats.volume;
  await startFill();
  const mouth = await pc(() => window.partcraft.regen.edges.map((e) => e).filter((e) => e.type === 'circle' && Math.abs(e.at[2] - 20) < 1e-3).map((e) => e.at));
  await clickAt(mouth[0]);
  ok(/Sides: 4/.test(await info()), `one round edge: ${await info()}`);
  await page.click('[data-fill-ok]'); await wait(400);
  await finish();
  s = await state();
  ok(allOk(s) && s.open === 0 && s.stats.genus === 0 && Math.abs(s.stats.volume - 80000) < 160, `hole gone: ${v0.toFixed(1)} → ${s.stats.volume.toFixed(1)}: ${rows(s)}`);

  console.log('\n== (d, g) a five-sided pocket mouth, a dent, then the pocket deleted');
  await load({ pocket: true }, 'Pocket');
  await startFill();
  const five = await pc(() => window.partcraft.regen.edges.filter((e) => e.type === 'line' && Math.abs(e.at[2] - 20) < 1e-3 && Math.hypot(e.at[0], e.at[1]) < 16).map((e) => e.at));
  ok(five.length === 5, `five mouth edges (${five.length})`);
  for (const p of five) await clickAt(p);
  ok(/Sides: 5/.test(await info()), await info());
  await page.click('[data-fill-ok]'); await wait(400);
  await look();
  mid = await inside();
  const centre = mid.reduce((b, q) => (Math.hypot(q.p[0], q.p[1]) < Math.hypot(b.p[0], b.p[1]) ? q : b));
  await clickAt(centre.p); await dragZ(centre.p, -6);
  await finish();
  s = await state();
  ok(allOk(s) && s.open === 0 && s.stats.bodies === 1 && s.stats.volume < 80000 - 20 && s.stats.volume > 76000, `dented, one closed solid ${s.stats.volume.toFixed(1)}: ${rows(s)}`);
  await look(); await shot('mw1689-d-dent');
  await pc(async () => { const part = JSON.parse(JSON.stringify(window.partcraft.part)); part.features.splice(3, 1); await window.partcraft.openText(JSON.stringify(part), 'Pocket.partcraft.json'); });
  await built(); await wait(500);
  s = await state();
  const red = s.results.find((r) => r.type === 'formfill');
  ok(red?.status === 'error' && /gone/.test(red.message || '') && Math.abs(s.stats.volume - 80000) < 1 && s.open === 0, `pocket cut removed: red step "${red?.message}", body passed on (${s.stats.volume.toFixed(0)})`);
  await shot('mw1689-g-red');

  console.log('\n== (h) a face, Sheet only, then Thicken');
  await load({}, 'Sheet');
  await startFill();
  await clickAt([15, 8, 20]);
  ok(/loop: 4/.test(await info()) && await pc(() => !!document.querySelector('[data-fill-taken]')), `a face gives its outline: ${await info()}`);
  await page.selectOption('[data-fill-mode]', 'sheet'); await wait();
  await page.click('[data-fill-ok]'); await wait(400);
  await finish();
  s = await state();
  ok(allOk(s) && s.sheets.length === 1 && Math.abs(s.stats.volume - 80000) < 1, `sheet only: a surface body beside the block: ${rows(s)}`);
  await page.locator('.pc-tree').getByText(s.results[2].name, { exact: false }).first().click(); await wait(400);
  await page.click('[data-features-menu] > summary');
  await page.click('[data-features-menu] [data-cmd="thicken"]');
  await built(); await wait(400);
  s = await state();
  ok(allOk(s) && s.results.some((r) => r.type === 'thicken') && !s.sheets.length && s.open === 0 && s.stats.volume > 87000, `Thicken takes it: ${s.stats.volume.toFixed(1)}: ${rows(s)}`);

  }
  console.log('\n== the rim of a surface body');
  await pc(async () => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), FM = await import('/assets/apps/partcraft/dev/form.js');
    const part = P.newPart('Rim'); P.addFeature(part, 'form', { cage: FM.plane(2, 2, 60, 60), op: 'new' });
    await window.partcraft.openText(P.toJSON(part), 'Rim.partcraft.json');
  });
  await built(); await choose('form');
  await page.click('[data-form-fill]'); await page.waitForSelector('[data-fill-rim]');
  await page.click('[data-fill-rim]'); await wait(300);
  ok(/loop: 4/.test(await info()), `rim of the surface: ${await info()}`);
  await page.click('[data-fill-ok]'); await wait(400);
  await look();
  // one point dragged with a wide soft radius: the other inside points come along, the held border stays
  await page.fill('[data-soft]', '200'); await page.press('[data-soft]', 'Tab'); await wait();
  const up = (await inside())[0];
  await clickAt(up.p);
  const a = await screen(up.p), b = await screen([up.p[0], up.p[1] + 14, up.p[2]]);
  const d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d), grab = [a[0] + d[0] / l * 45, a[1] + d[1] / l * 45];
  await page.mouse.move(...grab); await wait(150); await page.mouse.down();
  for (let k = 1; k <= 8; k++) await page.mouse.move(grab[0] + d[0] * k / 8, grab[1] + d[1] * k / 8);
  await page.mouse.up(); await wait(300);
  const ys = (await inside()).map((q) => q.p[1]);
  ok(ys.every((y) => y > 2), `inside points raised off the surface (${ys.map((y) => y.toFixed(1)).join(', ')}) picked ${await pc(() => document.querySelector('.pc-dl')?.textContent)}`);
  await shot('mw1689-rim-cage');
  await finish();
  s = await state();
  ok(allOk(s) && s.open === 0 && s.stats?.volume > 100 && !s.sheets.length, `joined to the surface body: one solid ${s.stats?.volume?.toFixed(1)}: ${rows(s)}`);
  await look(); await shot('mw1689-rim');

  console.log('\n== (i) save, reopen, Export STL');
  await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); await window.partcraft.openText(P.toJSON(window.partcraft.part), 'Rim.partcraft.json'); });
  await built(); await wait(400);
  const again = await state();
  ok(allOk(again) && Math.abs(again.stats.volume - s.stats.volume) < 1e-3, `saved and reopened: ${rows(again)}`);
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), pc(() => document.querySelector('[data-cmd="export-stl"]').click())]);
  const stl = fs.readFileSync(await dl.path());
  const nt = stl.readUInt32LE(80), E = new Map();
  for (let t = 0; t < nt; t++) {
    const p = [0, 1, 2].map((k) => [0, 1, 2].map((i) => stl.readFloatLE(84 + t * 50 + 12 + k * 12 + i * 4).toFixed(4)).join(' '));
    for (let k = 0; k < 3; k++) { const x = p[k], y = p[(k + 1) % 3]; if (x === y) continue; const key = x < y ? x + '|' + y : y + '|' + x; E.set(key, (E.get(key) || 0) + (x < y ? 1 : -1)); }
  }
  ok(nt > 100 && [...E.values()].every((v) => !v), `STL: ${nt} triangles, a closed mesh`);
  if (!process.argv.includes('--flat')) await faceRun();   // --flat: only the MW.1689 parts

  async function faceRun() {
  // ---------------------------------------------------------------- MW.1730: curved faces, and what is hidden while editing
  const open = async (build, name) => {
    await pc(async ([src, name]) => {
      const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js'), K = window.partcraft;
      const part = P.newPart(name);
      await new (Object.getPrototypeOf(async () => {}).constructor)('P', 'S', 'part', 'K', src)(P, S, part, K);
    }, [build, name]);
    await built(); await choose('design'); await wait(300);
  };
  const front = "{ kind: 'base', name: 'front' }";
  const helpers = `const id = (q) => q.id ?? q;
    const poly = (sk, pts) => { const ids = pts.map(([x, y]) => S.addPoint(sk, x, y)); ids.forEach((a, i) => S.addLine(sk, id(a), id(ids[(i + 1) % ids.length]))); };
    const add = (draw, type, props) => { const sk = S.newSketch(); draw(sk); const s = P.addFeature(part, 'sketch', { plane: ${front}, sketch: sk }); return P.addFeature(part, type, { sketch: s.id, ...props }); };
    const load = () => K.openText(P.toJSON(part), part.name + '.partcraft.json');`;
  // a 60 mm cube with one upright edge rounded at radius 20: the edge toward the eye in the isometric view
  const roundBlock = (extra = '') => helpers + `
    const e = add((sk) => poly(sk, [[-30, -30], [30, -30], [30, 30], [-30, 30]]), 'extrude', { depth: 60 });
    ${extra}
    await load(); await K.built(); K.view.view('iso'); K.view.fit();
    const toEye = K.view.camera.getWorldDirection(new K.host.THREE.Vector3()).toArray().map((x) => -x);
    const edge = K.regen.edges.filter((x) => x.type === 'line' && x.faces.every((n) => n.startsWith(e.id + '.side'))).sort((a, b) => (b.at[0] * toEye[0] + b.at[1] * toEye[1]) - (a.at[0] * toEye[0] + a.at[1] * toEye[1]))[0];
    P.addFeature(part, 'fillet', { edges: [{ faces: edge.faces, at: edge.at }], r: 20 });
    part.fillAt = edge.at;
    await load();`;
  const curved = () => pc(async () => {
    const FC = await import('/assets/apps/partcraft/dev/formface.js'); const g = window.partcraft.regen;
    const fi = g.faces.map((f, i) => i).filter((i) => FC.isCurved(g, i) && g.faces[i].r !== 8).sort((a, b) => g.faces[b].area - g.faces[a].area)[0];
    // a point of that face the eye can see, well away from its edges
    const m = g.mesh, P = m.positions, I = m.indices, cam = window.partcraft.view.camera, T = window.partcraft.host.THREE;
    const dir = cam.getWorldDirection(new T.Vector3()), at = (i) => new T.Vector3(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
    const E = new Map(), tris = [];
    for (let t = 0; t < m.triFace.length; t++) {
      if (m.triFace[t] !== fi) continue;
      const q = [0, 1, 2].map((k) => at(I[t * 3 + k])); tris.push(q);
      for (let k = 0; k < 3; k++) { const a = q[k], b = q[(k + 1) % 3], key = [a, b].map((v) => v.toArray().map((x) => x.toFixed(3)).join()).sort().join('|'); E.set(key, E.has(key) ? null : [a, b]); }
    }
    const border = [...E.values()].filter(Boolean).map(([a, b]) => new T.Line3(a, b)), tmp = new T.Vector3();
    let best = null, score = -Infinity;
    for (const q of tris) {
      const n = q[1].clone().sub(q[0]).cross(q[2].clone().sub(q[0])).normalize(), facing = -n.dot(dir);
      if (facing < 0.3) continue;
      for (const w of [[1, 1, 1], [3, 1, 1], [1, 3, 1], [1, 1, 3], [2, 2, 1], [2, 1, 2], [1, 2, 2]]) {
        const p = new T.Vector3(); w.forEach((x, k) => p.addScaledVector(q[k], x / (w[0] + w[1] + w[2])));
        const d = Math.min(...border.map((l) => l.closestPointToPoint(p, true, tmp).distanceTo(p))) * facing;
        if (d > score) { score = d; best = p.toArray(); }
      }
    }
    return { fi, at: best, type: g.faces[fi].type };
  });
  const hidden = () => pc(() => ({ faces: [...(window.partcraft.view._hidden?.faces || [])], shown: window.partcraft.view.partVisible }));
  const dist = async () => Number((/largest distance left ([0-9.]+) mm/.exec(await info()) || [])[1]);
  const makeOnFace = async () => {
    await choose('form'); await page.click('[data-form-fill]'); await page.waitForSelector('[data-fill-ok]'); await look();
    const f = await curved(); await clickAt(f.at); await wait(1500);
    return f;
  };
  const dragAlong = async (at, axis, by) => {
    const a = await screen(at), b = await screen([at[0] + axis[0] * 14, at[1] + axis[1] * 14, at[2] + axis[2] * 14]);
    const d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d), grab = [a[0] + d[0] / l * 45, a[1] + d[1] / l * 45];
    await page.mouse.move(...grab); await wait(150); await page.mouse.down();
    for (let k = 1; k <= 8; k++) await page.mouse.move(grab[0] + d[0] / 14 * by * k / 8, grab[1] + d[1] / 14 * by * k / 8);
    await page.mouse.up(); await wait(400);
  };

  let face, st0, s, v0;
  if (!process.argv.includes('--shapes') && !process.argv.includes('--inway')) {
  console.log('\n== MW.1730 a 90 degree fillet face, radius 20, length 60');
  await open(roundBlock(), 'Round');
  v0 = (await state()).stats.volume;
  face = await makeOnFace();
  ok(face.type === 'cylinder' && /Sides of the loop: 4/.test(await info()) && await dist() < 0.05, `the cage follows the face: ${await info()}`);
  ok((await hidden()).shown && !(await hidden()).faces.length, 'the block stays visible while picking');
  await shot('mw1730-a-picked');
  await page.click('[data-fill-ok]'); await wait(600);
  st0 = await study();
  ok(st0?.fill?.follow === 'face' && /largest distance left 0\.0[0-4]/.test(await status()), `cage made: ${st0?.cage.faces.length} faces; "${await status()}"`);
  ok((await hidden()).shown && !(await hidden()).faces.length, 'the block stays visible while editing');
  await look(); await shot('mw1730-a-cage');
  // one inner point out 3 mm, along x and y
  const toward = await pc(() => { const c = window.partcraft.view.camera.getWorldDirection(new window.partcraft.host.THREE.Vector3()); return [-c.x, -c.y]; });
  const inner = (await inside()).map((q) => ({ ...q, s: q.p[0] * toward[0] + q.p[1] * toward[1] })).sort((a, b) => b.s - a.s);
  const pick = inner.find((q) => q.p[2] > 10 && q.p[2] < 50) || inner[0];
  await clickAt(pick.p);
  const axis = (await pc(() => window.partcraft.regen.faces.find((f) => f.type === 'cylinder').axis.o));
  const out = [pick.p[0] - axis[0], pick.p[1] - axis[1]], l = Math.hypot(...out), mv = [out[0] / l * 3, out[1] / l * 3];
  await dragAlong(pick.p, [1, 0, 0], mv[0]);
  const mid1 = (await study()).cage.verts[pick.v];
  await dragAlong(mid1, [0, 1, 0], mv[1]);
  const moved = (await study()).cage.verts[pick.v];
  const byMm = Math.hypot(...moved.map((x, k) => x - pick.p[k]));
  ok(byMm > 2 && byMm < 4, `one inner point pulled out ${byMm.toFixed(2)} mm`);
  await finish();
  s = await state();
  ok(allOk(s) && s.open === 0 && s.stats.bodies === 1 && s.stats.volume > v0 + 15, `a bump joined without a gap: volume ${v0.toFixed(1)} → ${s.stats.volume.toFixed(1)}: ${rows(s)}`);
  ok((await hidden()).shown && !(await hidden()).faces.length, 'after Finish everything is shown');
  await look(); await shot('mw1730-a-bump');
  const version = await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); return P.fileVersion(window.partcraft.part); });
  ok(version >= 254, `file version ${version}`);
  await pc(() => window.partcraft.view.setSection({ n: [0, 0, 1], c: 30 })); await pc(() => { window.partcraft.view.view('top'); window.partcraft.view.fit(); }); await wait(900); await shot('mw1730-a-section'); await pc(() => window.partcraft.view.setSection(null)); await look(); await wait(300);

  console.log('\n== MW.1730 the radius changed to 30');
  await pc(async () => { const part = JSON.parse(JSON.stringify(window.partcraft.part)); part.features.find((f) => f.type === 'fillet').r = 30; await window.partcraft.openText(JSON.stringify(part), 'Round.partcraft.json'); });
  await built(); await wait(800);
  const s30 = await state();
  const bumpNow = () => pc(() => {
    const g = window.partcraft.regen, m = g.mesh, f = window.partcraft.part.features.find((x) => x.type === 'formfill');
    const cyl = window.partcraft.part.features.find((x) => x.type === 'fillet'), o = [Math.sign(cyl.edges[0].at[0]) * (30 - cyl.r), Math.sign(cyl.edges[0].at[1]) * (30 - cyl.r)];
    let worst = 0;
    for (let t = 0; t < m.triFace.length; t++) if (g.faces[m.triFace[t]].name.startsWith(f.id + '.face:')) for (let k = 0; k < 3; k++) { const i = m.indices[t * 3 + k]; worst = Math.max(worst, Math.hypot(m.positions[i * 3] - o[0], m.positions[i * 3 + 1] - o[1]) - cyl.r); }
    return worst;
  });
  const bump = await bumpNow();
  ok(allOk(s30) && s30.open === 0 && s30.stats.volume < s.stats.volume - 1000 && bump > 0.6 && bump < 3.2, `radius 30: the form follows, the bump stays ${bump.toFixed(2)} mm out: ${rows(s30)}`);
  await look(); await shot('mw1730-a-radius30');
  await page.keyboard.press('Control+z'); await wait(300);
  await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); await window.partcraft.openText(P.toJSON(window.partcraft.part), 'Round.partcraft.json'); });
  await built(); await wait(500);
  ok(allOk(await state()) && Math.abs((await state()).stats.volume - s30.stats.volume) < 1e-2, 'saved and reopened: the same solid');
  // reopen the form on the changed face, one edit, undo and redo
  const ffName = (await state()).results.find((r) => r.type === 'formfill').name;
  await page.locator('.pc-tree').getByText(ffName, { exact: false }).first().click(); await wait(400);
  await page.click('[data-act="edit-form"]'); await page.waitForFunction(() => window.partcraft.workspace === 'form' && window.partcraft.part.studies?.form?.editing); await wait(500);
  st0 = await study();
  ok(st0.fill.follow === 'face' && st0.cage.verts.some((p) => Math.abs(Math.hypot(p[0], p[1]) - 0) > 20), 'the reopened cage is the one on the changed face');
  await look();
  const m1 = (await inside())[0], u1 = await undoLen();
  await clickAt(m1.p); await dragAlong(m1.p, [0, 0, 1], 4);
  const after = (await study()).cage.verts[m1.v];
  await page.keyboard.press('Control+z'); await wait(400);
  const undone = (await study()).cage.verts[m1.v];
  await page.keyboard.press('Control+y'); await wait(400);
  const redone = (await study()).cage.verts[m1.v];
  ok(await undoLen() === u1 + 1 && Math.abs(undone[2] - m1.p[2]) < 1e-9 && Math.abs(redone[2] - after[2]) < 1e-9 && after[2] - m1.p[2] > 1, 'an edit, undo and redo');
  await finish();
  ok(allOk(await state()) && (await state()).open === 0, 'finished again, closed');

  }
  if (process.argv.includes('--fillet')) return;
  if (!process.argv.includes('--inway')) {
  console.log('\n== MW.1730 a cone patch, a spherical cap, a half pipe of 200 degrees');
  const shapes = {
    Cone: helpers + `add((sk) => { S.addLine(sk, [0, -10], [0, 60], { construction: true }); poly(sk, [[0, 0], [30, 0], [15, 40], [0, 40]]); }, 'revolve', { angle: 90 }); await load();`,
    Cap: helpers + `add((sk) => { S.addLine(sk, [0, -10], [0, 60], { construction: true }); const o = S.addPoint(sk, 0, 0), a = S.addPoint(sk, 30, 0), top = S.addPoint(sk, 0, 12), c = S.addPoint(sk, 0, -31.5); S.addLine(sk, id(o), id(a)); S.addArc(sk, id(c), id(a), id(top)); S.addLine(sk, id(top), id(o)); }, 'revolve', { angle: 360 }); await load();`,
    Pipe: helpers + `add((sk) => { const d = Math.PI / 180, c = S.addPoint(sk, 0, 0), a = S.addPoint(sk, 20 * Math.cos(-10 * d), 20 * Math.sin(-10 * d)), b = S.addPoint(sk, 20 * Math.cos(190 * d), 20 * Math.sin(190 * d)); S.addArc(sk, id(c), id(a), id(b)); S.addLine(sk, id(b), id(a)); }, 'extrude', { depth: 60 }); await load();`,
  };
  for (const [name, src] of Object.entries(shapes)) {
    await open(src, name);
    const before = (await state()).stats.volume;
    face = await makeOnFace();
    const d = await dist();
    ok(d < 0.05, `${name} (${face.type}): ${await info()}`);
    await page.click('[data-fill-ok]'); await wait(600);
    await look(); await shot('mw1730-' + name.toLowerCase() + '-cage');
    await finish();
    s = await state();
    ok(allOk(s) && s.open === 0 && Math.abs(s.stats.volume - before) < 0.01 * before, `${name}: closed, volume ${before.toFixed(0)} → ${s.stats.volume.toFixed(0)}: ${rows(s)}`);
    await look(); await shot('mw1730-' + name.toLowerCase() + '-solid');
  }

  console.log('\n== MW.1730 a whole cylinder face');
  await open(helpers + `add((sk) => S.addCircle(sk, [0, 0], 15), 'extrude', { depth: 30 }); await load();`, 'Rod');
  await makeOnFace();
  ok(/needs a face with one outer border/.test(await info()), `refused: ${await info()}`);
  await shot('mw1730-rod-refused');
  await page.keyboard.press('Escape'); await wait();

  }
  console.log('\n== MW.1730 a body in front is hidden while the form is edited');
  await open(roundBlock(), 'InWay');
  // a second, separate solid in front of the round: a small bar toward the eye
  await pc(async () => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js'), K = window.partcraft;
    const part = JSON.parse(JSON.stringify(K.part)), at = part.features.find((f) => f.type === 'fillet').edges[0].at;
    const sk = S.newSketch(), c = [Math.sign(at[0]) * 52, Math.sign(at[1]) * 52];
    S.addCircle(sk, c, 8);
    const sk2 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
    P.addFeature(part, 'extrude', { sketch: sk2.id, depth: 110, op: 'add' });
    await K.openText(P.toJSON(part), 'InWay.partcraft.json');
  });
  await built(); await wait(500);
  ok((await state()).stats.bodies === 2, 'two separate solids');
  await choose('form'); await page.click('[data-form-fill]'); await page.waitForSelector('[data-fill-ok]');
  await look();
  // pick the face with the camera turned a little so the bar does not cover the click
  await pc(() => { const v = window.partcraft.view; const t = v.controls.target, c = v.camera.position, d = c.clone().sub(t); d.applyAxisAngle(new window.partcraft.host.THREE.Vector3(0, 0, 1), 0.7); c.copy(t).add(d); v.controls.update(); v.render(); });
  await wait(500);
  face = await curved(); await clickAt(face.at); await wait(1500);
  ok(await dist() < 0.05, await info());
  await page.click('[data-fill-ok]'); await wait(600);
  await look(); await wait(600);
  const barFaces = () => pc(() => { const g = window.partcraft.regen, bar = window.partcraft.part.features.filter((f) => f.type === 'extrude').at(-1).id; return g.faces.map((f, i) => [f.name, i]).filter(([n]) => n.startsWith(bar + '.')).map(([, i]) => i); });
  const same = (a, b) => JSON.stringify([...a].sort((x, y) => x - y)) === JSON.stringify([...b].sort((x, y) => x - y));
  let h = await hidden();
  ok(h.shown && same(h.faces, await barFaces()), `the bar in front is hidden, the block stays (${h.faces.length} faces hidden)`);
  await shot('mw1730-inway-hidden');
  const u2 = await undoLen();
  await pc(() => { window.partcraft.view.view('top'); window.partcraft.view.fit(); }); await wait(900);
  h = await hidden();
  ok(h.shown && !h.faces.length, `turned so the bar is no longer in front: it comes back (${h.faces.length} hidden)`);
  await shot('mw1730-inway-top');
  await look(); await wait(900);
  ok((await hidden()).faces.length > 0, 'turned back: hidden again');
  await page.click('[data-form-hide]'); await wait(300);
  h = await hidden();
  ok(h.shown && !h.faces.length && /Showing all/.test(await page.textContent('[data-form-hide]')), 'button: Showing all');
  await page.click('[data-form-hide]'); await wait(300);
  ok(!(await hidden()).shown && /Part hidden/.test(await page.textContent('[data-form-hide]')), 'button: Part hidden');
  await page.click('[data-form-hide]'); await wait(300);
  ok((await hidden()).shown && (await hidden()).faces.length > 0 && await undoLen() === u2, 'button: back to hiding what is in the way; no undo steps');
  await choose('design'); await wait(300);
  h = await hidden();
  ok(h.shown && !h.faces.length, 'the workspace switched mid-edit: everything shown');
  await choose('form'); await wait(600);
  ok((await hidden()).faces.length > 0, 'back in Form: hidden again');
  await finish();
  h = await hidden();
  ok(h.shown && !h.faces.length, 'finished: everything shown');
  // a reopened form, part of the body: only its own faces and what is in the way
  const n2 = (await state()).results.find((r) => r.type === 'formfill').name;
  await page.locator('.pc-tree').getByText(n2, { exact: false }).first().click(); await wait(400);
  await page.click('[data-act="edit-form"]'); await page.waitForFunction(() => window.partcraft.workspace === 'form' && window.partcraft.part.studies?.form?.editing); await look(); await wait(900);
  h = await hidden();
  const own = await pc(() => { const g = window.partcraft.regen, f = window.partcraft.part.features.find((x) => x.type === 'formfill'); return g.faces.map((x, i) => [x.name, i]).filter(([n]) => n.startsWith(f.id + '.face:')).map(([, i]) => i); });
  ok(h.shown && own.length && own.every((i) => h.faces.includes(i)) && (await barFaces()).every((i) => h.faces.includes(i)) && h.faces.length === own.length + (await barFaces()).length, `reopened: its own earlier faces and the bar hidden, the block stays (${h.faces.length})`);
  await shot('mw1730-inway-reopened');
  await page.click('[data-form-act="cancel"]'); await built(); await wait(600);
  h = await hidden();
  ok(h.shown && !h.faces.length, 'cancel: everything shown');
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { startHarness, cliArgs } = await import('./browser-harness.mjs');
  // the default kernel: the lab account may have the Exact Solids add-on on (its own check is at the end of the run)
  const off = (ctx) => ctx.addInitScript(() => { try { if (sessionStorage.getItem('mw1689-exact')) return; const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.off = { ...(p.off || {}), 'exact-solids': 'user' }; if (p.on) delete p.on['exact-solids']; localStorage.setItem(k, JSON.stringify(p)); } catch { /* no storage */ } });
  const h = await startHarness({ ...cliArgs(), exact: false, init: off });
  h.only404Host = true;   // the one 404 of a lab page is /lab/host.json
  h.page.on('response', (r) => { if (r.status() === 404 && !r.url().endsWith('/lab/host.json')) { h.only404Host = false; console.log('    404 ' + r.url()); } });
  try { await run(h); h.problems.splice(0, h.problems.length, ...h.problems.filter((x) => !/status of 404/.test(x) || !h.only404Host)); h.ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ':\n    ' + h.problems.join('\n    ') : '')); } catch (err) { await h.failed(err); }
  await h.finish();
}
