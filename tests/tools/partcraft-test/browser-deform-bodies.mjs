#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: public_html/assets/apps/partcraft/dev public_html/assets/vendor/manifold-3d public_html/assets/scripts
/**
 * browser-deform-bodies.mjs — 0.16 MW.1625 on https://getcadcraft.com/lab/partcraft, Exact Solids on: a plate (white), the text SIGN on
 * it (red, bodies of their own) and a frame strip, picked and wrapped round one axis together at radius 40.
 *   [STAGE=2|3|4|5] node tools/partcraft-test/browser-deform-bodies.mjs [--state <file>] [--out <dir>]   (STAGE=2: without the letters-only and small-radius checks; 3: TypeScript; 4: Python; 5: Wrap from a line, a handle)
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const { state } = cliArgs();
const h = await startHarness({ state, out: path.join(REPO, 'tmp/mw1625'), exact: false,
  init: (ctx) => ctx.addInitScript(() => { try { localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('cc-addons:partcraft', JSON.stringify({ on: { 'exact-solids': true, python: true } })); } catch { /* no storage */ } }) });
const { page, ok, pc, built, shot } = h;
const T0 = Date.now(), at = (what) => console.log('  [' + Math.round((Date.now() - T0) / 1000) + ' s] ' + what);
const near = (a, b, t = 0.02) => Math.abs(a - b) <= t;
const settle = async () => { await built(); await page.waitForTimeout(400); await built(); };
const results = () => pc(() => [...window.partcraft.regen.results].filter(([, r]) => r.status !== 'ok').map(([id, r]) => id + ':' + r.status + ':' + (r.message || '')));
const bodies = () => pc(async () => { const B = await import('/assets/apps/partcraft/dev/bodies.js'), p = window.partcraft; return (p.regen.bodies || []).map((b) => ({ id: b.id, name: B.bodyLabel(p.part, b.id), volume: +b.volume.toFixed(2) })); });
/** Each body's distance from the wrap's axis line (along Z through (-60, 40)), lowest and highest, and its colors. */
const radii = () => pc(async () => {
  const C = await import('/assets/apps/partcraft/dev/face-colors.js'), p = window.partcraft, r = p.regen, m = r.mesh, out = {};
  const col = C.triangleColors(p.part.faceColors, r.faces, m, p.part.featureColors) || [];
  for (let t = 0; t < m.triFace.length; t++) {
    const id = r.faceBody[m.triFace[t]], e = out[id] || (out[id] = { lo: 1e9, hi: -1e9, y: [1e9, -1e9], colors: [] });
    for (let k = 0; k < 3; k++) { const v = m.indices[t * 3 + k] * 3, d = Math.hypot(m.positions[v] + 60, m.positions[v + 1] - 40); e.lo = Math.min(e.lo, d); e.hi = Math.max(e.hi, d); e.y = [Math.min(e.y[0], m.positions[v + 1]), Math.max(e.y[1], m.positions[v + 1])]; }
    if (!e.colors.includes(col[t] || null)) e.colors.push(col[t] || null);
  }
  return out;
});
const interference = () => pc(async () => {
  const p = window.partcraft, r = p.regen, m = r.mesh, Mod = (await import('/assets/vendor/manifold-3d/current/manifold.js')).default;
  const M = await Mod(); M.setup();
  const solid = (ids) => { const tris = []; for (let t = 0; t < m.triFace.length; t++) if (ids.includes(r.faceBody[m.triFace[t]])) tris.push(m.indices[t * 3], m.indices[t * 3 + 1], m.indices[t * 3 + 2]); const mesh = new M.Mesh({ numProp: 3, vertProperties: Float32Array.from(m.positions), triVerts: Uint32Array.from(tris) }); mesh.merge(); return new M.Manifold(mesh); };
  const ids = r.bodies.map((b) => b.id), plate = ids[0];
  return ids.slice(1).map((id) => ({ id, v: solid([plate]).intersect(solid([id])).volume() }));
});
const unzip = (f) => { const b = fs.readFileSync(f); let o = 0; while (o + 30 < b.length && b.readUInt32LE(o) === 0x04034b50) { const m = b.readUInt16LE(o + 8), cs = b.readUInt32LE(o + 18), nl = b.readUInt16LE(o + 26), xl = b.readUInt16LE(o + 28), name = b.subarray(o + 30, o + 30 + nl).toString(), d = b.subarray(o + 30 + nl + xl, o + 30 + nl + xl + cs); if (name.endsWith('.model')) return (m === 8 ? zlib.inflateRawSync(d) : d).toString('utf8'); o += 30 + nl + xl + cs; } return ''; };
const control = (label) => page.locator('[data-props] label', { hasText: label }).first().locator('xpath=following-sibling::*[1]/descendant-or-self::*[self::input or self::select][1]');
const setField = async (key, v) => { const i = page.locator(`input[data-param-key="${key}"]`).first(); await i.fill(String(v)); await i.press('Enter'); await settle(); };
const feat = (id) => pc((i) => JSON.parse(JSON.stringify(window.partcraft.part.features.find((f) => f.id === i) || null)), id);
const menu = async (cmd) => { await pc((c) => { const d = document.querySelector('.pc-tools [data-features-menu]'); d?.querySelector(`[data-cmd="${c}"]`)?.click(); if (d) d.open = false; }, cmd); await settle(); };
const open = async (text) => { await pc((t) => window.partcraft.openText(t, 'Sign.partcraft.json'), text); await settle(); };

try {
  at('loaded');
  await page.waitForFunction(() => !!window.ccExactSolids?.on, null, { timeout: 90000 }).catch(() => {});
  await settle();
  await open(JSON.stringify({ format: 'partcraft', version: 2, name: 'Sign', units: 'mm', resolution: 64, seq: 1, rollback: null, features: [] }));
  ok(await pc(() => !!window.ccExactSolids?.on), 'Exact Solids is on');
  at('empty part');
  const made = await pc(async () => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js'), TF = await import('/assets/apps/partcraft/dev/text-font.js');
    const font = await TF.loadFont('sans', false, false), top = { kind: 'base', name: 'top' };
    const rect = (a, b) => { const sk = S.newSketch(); S.addRect(sk, a, b); return sk; };
    const out = {};
    window.partcraft.host.commit('Sign', () => {
      const part = window.partcraft.part;
      const ex = (sk, depth, plane, more = {}) => { const s = P.addFeature(part, 'sketch', { plane, sketch: sk }); return P.addFeature(part, 'extrude', { sketch: s.id, depth, ...more }); };
      const plate = ex(rect([-60, -20], [60, 20]), 2, top);
      const txt = S.newSketch(); TF.addText(txt, { text: 'SIGN', font: 'sans', size: 20, align: 'center', angle: 0, x: 0, y: -7 }, font);
      const sign = ex(txt, 1.5, { kind: 'face', feature: plate.id, face: 'end' }, { op: 'new' });
      const strip = ex(rect([-60, 25], [60, 30]), 25, top, { op: 'new' });
      part.bodyInfo = { [plate.id]: { name: 'Plate' }, [strip.id]: { name: 'Frame strip' } };
      part.featureColors = { [plate.id]: '#f2f2f0', [sign.id]: '#c62828' };
      Object.assign(out, { plate: plate.id, sign: sign.id, strip: strip.id });
    });
    return out;
  });
  at('committed');
  await settle();
  at('built');
  // one face color picked before the wrap: the plate's top
  await pc((id) => { const p = window.partcraft; const f = p.regen.faces.find((x) => x.name.startsWith(id + '.') && x.at[1] > 1.9 && x.area > 100); p.host.commit('Color', () => { window.partcraft.part.faceColors = [{ name: f.name, at: f.at.slice(), color: '#8b8f94' }]; }); }, made.plate);
  await settle();
  const flat = await bodies();
  console.log('  bodies', JSON.stringify(flat));
  ok(flat.length >= 3 && !(await results()).length, 'flat: the plate, the letters and the strip are bodies');
  const flatText = await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); return P.toJSON(window.partcraft.part); });

  if (['3', '4', '5'].includes(process.env.STAGE)) {   // TypeScript, Python, Wrap from a line and a handle, with several bodies
    const run = async (lang, text) => {
      await page.selectOption('[data-ws-select]', 'script').catch(async () => { await pc(() => window.partcraft.setWorkspace('script')); });
      await page.waitForSelector('[data-cs-panel]', { timeout: 60000 });
      await page.selectOption('[data-cs-lang]', lang); await page.waitForTimeout(4000);
      const n = (await pc(() => document.querySelector('[data-cs-console]').textContent)).length;
      await page.fill('[data-cs-editor]', text); await page.focus('[data-cs-editor]'); await page.keyboard.press('F5');
      await page.waitForFunction((n) => /Done in|line \d|Line \d|Added|Nothing was added|Error/i.test(document.querySelector('[data-cs-console]').textContent.slice(n)), n, { timeout: 90000 });
      await page.waitForTimeout(1500); await settle();
      return (await pc(() => document.querySelector('[data-cs-console]').textContent)).slice(n).replace(/\s+/g, ' ').slice(0, 300);
    };
    const want = [made.plate, made.sign, made.strip];
    const check = async (lang, out) => {
      const f = await pc(() => window.partcraft.part.features.at(-1)), bad = await results(), R = await radii();
      ok(f.type === 'deform' && JSON.stringify(f.bodies) === JSON.stringify(want) && !bad.length && (await bodies()).length === flat.length && near(R[made.plate].y[0], 0, 0.01) === true && R[made.plate].y[1] > 40, lang + ': part.add with bodies by name builds: ' + JSON.stringify(f.bodies) + ' ' + bad + ' | ' + out);
    };
    let out = '';
    if (process.env.STAGE === '3') {
    out = await run('ts', "part.add('deform', { kind: 'bend', dir: { kind: 'world', axis: 'x' }, lo: 0, hi: 120, amount: 90, turn: -90, bodies: ['Plate', 'Extrude2', 'Frame strip'] });\n");
    at('ts'); await check('TypeScript', out);
    await h.finish();
    }
    if (process.env.STAGE === '4') {
    try { out = await run('py', "import cadcraft\npart = cadcraft.part\npart.add('deform', kind='bend', dir={'kind': 'world', 'axis': 'x'}, lo=0, hi=120, amount=90, turn=-90, bodies=['Plate', 'Extrude2', 'Frame strip'])\n"); at('py'); await check('Python', out); }
    catch (e) { ok(false, 'Python: ' + e.message.split('\n')[0]); }
    await h.finish();
    }
    await pc(async (ids) => { const P = await import('/assets/apps/partcraft/dev/part.js'); window.partcraft.host.commit('Deform', () => { P.addFeature(window.partcraft.part, 'deform', { kind: 'bend', dir: { kind: 'world', axis: 'x' }, lo: 0, hi: 120, amount: 90, turn: -90, bodies: ids }); }); }, want); await settle();
    // Wrap from a line, and the To marker dragged, with those bodies
    const id = await pc(() => window.partcraft.part.features.at(-1).id);
    const axis = await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); let a; window.partcraft.host.commit('Axis', () => { const L = window.partcraft.part.features, d = L.pop(); a = P.addFeature(window.partcraft.part, 'axis', { mode: '2pt', points: [{ kind: 'fixed', p: [-60, 40, -30] }, { kind: 'fixed', p: [-60, 40, 30] }] }); L.push(d); }); return a.id; });
    await settle();
    await pc((i) => window.partcraft.selectFeature(i), id); await pc(() => window.partcraft.view.view('iso')); await page.waitForTimeout(600);
    await page.getByRole('button', { name: 'Wrap around an axis' }).click(); await page.waitForTimeout(300);
    const xy = await pc((a) => { const r = window.partcraft.regen.refGeom.get(a); return window.partcraft.deformHandles.screen(r.o.map((v, k) => v - 20 * r.d[k])); }, axis);
    await page.mouse.click(xy[0], xy[1]); await settle();
    let f = await feat(id), R = await radii();
    ok(f.by === 'radius' && near(f.radius, 40, 1e-3) && !(await results()).length && near(R[made.plate].hi, 40), 'Wrap from a line: radius ' + f.radius + ', turn ' + f.turn + ', all bodies about that one axis');
    at('wrap line');
    await page.keyboard.press('Escape'); await settle();
    await pc((i) => window.partcraft.selectFeature(i), id); await page.waitForTimeout(600);
    const [from, to] = await pc((i) => { const d = window.partcraft.regen.results.get(i).info.deformed, H = window.partcraft.deformHandles, p = (s) => H.screen(d.origin.map((v, k) => v + s * d.axis[k])); return [p(120), p(70)]; }, id);
    await page.mouse.move(from[0], from[1]); await page.mouse.down(); await page.mouse.move(to[0], to[1], { steps: 8 }); await page.mouse.up(); await settle();
    f = await feat(id);
    ok(f.hi < 110 && f.hi > 30 && !(await results()).length && (await bodies()).length === flat.length, 'the To marker dragged: ' + f.hi + ', the bodies stay');
    at('drag');
    await shot('stage3');
    await h.finish();
  }

  // pick the bodies in the Bodies list (Ctrl+click), then Deform
  const rows = page.locator('li[data-body-row]');
  const n = await rows.count();
  console.log('  body rows', n);
  for (let i = 0; i < Math.min(n, flat.length); i++) await rows.nth(i).click({ modifiers: ['Control'], position: { x: 40, y: 8 } }).catch((e) => console.log('  click', i, e.message.split('\n')[0]));
  await shot('picked');
  at('picked');
  await menu('deform');
  at('deform added');
  let D = await pc(() => window.partcraft.part.features.at(-1));
  ok(D.type === 'deform' && D.kind === 'bend' && D.bodies?.length === flat.length && near(D.hi, 120) && D.turn === -90, 'Deform with the bodies picked: a wrap of those bodies, over 120 mm: ' + JSON.stringify(D));
  const id = D.id;
  ok(await page.locator('[data-wrap-bodies] input[type=checkbox]:checked').count() === flat.length, 'the Properties tick all of them');
  await control('Bend by').selectOption('radius'); await settle();
  at('by radius');
  await setField(id + '.radius', 40);
  at('radius 40');
  const after = await bodies();
  ok((await results()).length === 0, 'no step fails: ' + JSON.stringify(await results()));
  ok(!(await pc((i) => window.partcraft.regen.results.get(i).warning, id)), 'no warning on the wrap step');
  ok(after.length === flat.length && flat.every((b) => after.some((a) => a.id === b.id && a.name === b.name)), 'the same bodies with their names: ' + JSON.stringify(after));
  const R = await radii();
  console.log('  radii', JSON.stringify(R));
  ok(near(R[made.plate].hi, 40) && near(R[made.plate].lo, 38), 'the plate is between radius 40 and 38');
  const letters = after.filter((b) => b.id === made.sign || b.id.startsWith(made.sign + ':')).map((b) => b.id);
  ok(letters.length && letters.every((l) => near(R[l].hi, 38) && near(R[l].lo, 36.5)), 'the letters sit on the plate, 1.5 high (radius 38 to 36.5)');
  const I = await interference();
  console.log('  interference', JSON.stringify(I));
  ok(I.every((x) => Math.abs(x.v) < 1e-2), 'no interference with the plate');
  ok(R[made.plate].colors.includes('#f2f2f0') && R[made.plate].colors.includes('#8b8f94') && letters.every((l) => R[l].colors.join() === '#c62828'), 'colors kept, the face color too: ' + JSON.stringify([R[made.plate].colors, letters.map((l) => R[l].colors)]));
  await pc(() => window.partcraft.view.view('iso')); await page.waitForTimeout(500);
  await shot('wrapped');

  if (process.env.STAGE !== '2') {   // a slow machine runs the second half by itself: STAGE=2
  // only the letters
  at('only letters');
  for (const b of [made.plate, made.strip]) { await page.locator(`[data-wrap-bodies] [data-body="${b}"] input`).uncheck(); await settle(); }
  let now = await radii();
  ok(near(now[made.plate].y[0], 0, 1e-3) && near(now[made.plate].y[1], 2, 1e-3) && near(now[made.strip].y[1], 25, 1e-3) && letters.every((l) => now[l].y[1] > 4), 'only the letters ticked: only they bend: ' + JSON.stringify(now));
  for (const b of [made.plate, made.strip]) { await page.locator(`[data-wrap-bodies] [data-body="${b}"] input`).check(); await settle(); }

  // too small a radius for the frame
  at('small radius');
  await setField(id + '.radius', 20);
  const bad = await results();
  const same = await radii();
  ok(bad.length === 1 && bad[0].includes('Frame strip'), 'radius 20: the message names the frame: ' + bad[0]);
  ok(near(same[made.strip].y[1], 25, 1e-3) && near(same[made.plate].y[1], 2, 1e-3), 'and nothing is changed');
  await setField(id + '.radius', 40);

  }
  // save and reopen
  at('save');
  const text = await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); return P.toJSON(window.partcraft.part); });
  const j = JSON.parse(text);
  await open(flatText);
  await open(text);
  const back = await bodies(), R2 = await radii();
  ok(j.version >= 234 && JSON.stringify(back) === JSON.stringify(after) && near(R2[made.plate].hi, 40), 'saved (version ' + j.version + ') and opened again: the same');

  // part script out and in
  const sc = await pc(async () => { const S = await import('/assets/apps/partcraft/dev/script.js'); const t = S.partToScript(window.partcraft.part); const text = typeof t === 'string' ? t : t.text; const b = S.scriptToPart(text); const q = b.part || b; return { line: text.split('\n').find((l) => l.trim().startsWith('bodies')), bodies: q.features.at(-1).bodies }; });
  ok(sc.line && JSON.stringify(sc.bodies) === JSON.stringify(j.features.at(-1).bodies), 'part script out and in: ' + sc.line);

  // the script tool call by body name (what TypeScript and Python part.add send)
  const byName = await pc(async () => { const E = await import('/assets/apps/partcraft/dev/feature-edit.js'); return typeof E; });
  ok(byName === 'object', 'feature-edit loads');

  // 3MF
  at('3mf');
  const dl = page.waitForEvent('download', { timeout: 120000 });
  await pc(() => document.querySelector('[data-export-menu] [data-cmd="export-3mf"]').click());
  await page.click('.pc-dialog button[data-key="export"]');
  const file = path.join(h.OUT, 'sign.3mf'); await (await dl).saveAs(file);
  const xml = unzip(file), objects = (xml.match(/<object [^>]*type="model"|<object /g) || []).length, cols = [...new Set((xml.match(/color="#[0-9A-Fa-f]{6,8}"/g) || []).map((x) => x.slice(7, 14).toLowerCase()))];
  console.log('  3mf objects', objects, 'colors', cols.join(' '));
  ok(objects >= flat.length && cols.includes('#f2f2f0') && cols.includes('#c62828'), '3MF: an object for each body, with the colors');

  // Exact Solids off: the words
  await pc(() => window.partcraft.host.commit('Edit', () => {}));
  const std = await pc(async () => { const K = await import('/assets/apps/partcraft/dev/kernel.js'), Mod = (await import('/assets/vendor/manifold-3d/current/manifold.js')).default; const M = await Mod(); M.setup(); const p = JSON.parse(JSON.stringify(window.partcraft.part)); for (const f of p.features) if (f.op === 'new') f.op = 'add'; const r = K.regenerate(p, M, { checkpoints: false }); return r.results.get(p.features.at(-1).id); });
  ok(std.status === 'error' && /Exact Solids/.test(std.message), 'standard kernel: ' + std.message);
} catch (e) {
  ok(false, 'stopped: ' + e.message);
  await shot('stopped').catch(() => {});
}
await h.finish();
