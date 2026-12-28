#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-cam-waterline.mjs — PartCraft's Waterline finishing (cam-waterline.js, MW.1769) against closed forms: on a cone the
 * outlines are circles of the right radius (ball and flat), round an upright cylinder the radius is cylinder + tool; a wall of
 * a pocket and of a boss is cut top to bottom; no cutting point is below the tool's lowest height there (ramp included); a
 * ramp wall is one unbroken path with a flat last turn; where two walls become one the pair falls back to steps and is counted;
 * the slope limit keeps only the steep band of a dome; records read and write, and untrusted ones are refused. Small meshes.
 *   node tools/partcraft-test/test-cam-waterline.mjs   (or runCamWaterlineTests() from test-cam.mjs)
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEV = path.join(HERE, '../../public_html/assets/apps/partcraft/dev/');

export async function runCamWaterlineTests({ ok, section }) {
  const C = await import(DEV + 'cam.js');
  const CP = await import(DEV + 'cam-paths.js');
  const CF = await import(DEV + 'cam-finish.js');
  const W = await import(DEV + 'cam-waterline.js');
  const CS = await import(DEV + 'cam-sim.js');
  const T = await import(DEV + 'cam-tools.js');

  function regen(parts) {
    const pos = [], idx = [];
    for (const [p, i] of parts) { const s = pos.length / 3; pos.push(...p); idx.push(...i.map((v) => v + s)); }
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], pos[i + k]); mx[k] = Math.max(mx[k], pos[i + k]); }
    return { mesh: { positions: new Float32Array(pos), indices: new Uint32Array(idx), triFace: new Int32Array(idx.length / 3) }, stats: { bbox: { min: mn, max: mx } }, faces: [], edges: [] };
  }
  /** Surface of revolution from [r, z] rings (upright axis at the origin). */
  function turned(rings, n = 120) {
    const pos = [], idx = [];
    for (const [r, z] of rings) for (let i = 0; i < n; i++) { const a = (2 * Math.PI * i) / n; pos.push(r * Math.cos(a), r * Math.sin(a), z); }
    for (let m = 0; m + 1 < rings.length; m++) for (let i = 0; i < n; i++) {
      const a = m * n + i, b = m * n + ((i + 1) % n), c = a + n, d = b + n;
      idx.push(a, b, d, a, d, c);
    }
    return [pos, idx];
  }
  /** A box without its underside: top and four walls. */
  function box(x0, y0, x1, y1, z0, z1) {
    const p = [x0, y0, z0, x1, y0, z0, x1, y1, z0, x0, y1, z0, x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1];
    const q = [[4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
    return [p, q.flatMap(([a, b, c, d]) => [a, b, c, a, c, d])];
  }
  const plate = (w, z = 0) => box(-w, -w, w, w, z - 2, z);
  const setup = () => { const s = C.newSetup(); s.axis = '+z'; s.origin = 'model-origin'; s.stock = { ...s.stock, side: 2, top: 1, bottom: 0 }; return s; };
  const modelOf = (rg) => C.machineModel(rg, setup());
  const tool = (kind, d = 6) => T.newTool(kind, { id: 't1', number: 1, d, ...(kind === 'bull' ? { cornerR: 1 } : {}) });
  function run(rg, kind, params = {}, d = 6) {
    const st = C.newStudy(); st.setup = setup(); st.tools = [tool(kind, d)];
    st.ops = [C.newOp('waterline', { id: 'w', tool: 't1', params: { tolerance: 0.02, ...params } })];
    const prog = CP.generateProgram(C.readStudy(JSON.parse(JSON.stringify(st))), rg);
    return { res: prog.paths[0], model: prog.model };
  }
  /** The cutting moves as chains broken at rapids and plunges. */
  function cuts(moves) {
    const out = [];
    let cur = null, pos = null;
    for (const m of moves) {
      const plunge = m.k === 'feed' && pos && Math.hypot(m.p[0] - pos[0], m.p[1] - pos[1]) < 1e-9 && m.p[2] < pos[2];
      if (m.k === 'rapid' || plunge) cur = null;
      else { if (!cur) out.push((cur = [pos])); cur.push(m.p); }
      pos = m.p;
    }
    return out;
  }
  /** Deepest any cutting point (and the middle of any straight cut) lies below the tool's lowest height there. */
  function gouge(model, t, res) {
    const dr = new CF.Dropper(model, t, { whole: true });
    let worst = 0;
    for (const c of cuts(res.moves)) for (let i = 1; i < c.length; i++) for (const u of [0.5, 1]) {
      const q = [0, 1, 2].map((k) => c[i - 1][k] + (c[i][k] - c[i - 1][k]) * u);
      const z = dr.tip(q[0], q[1]);
      // across an upright wall the tip height jumps: what matters there is how far in the point is
      if (z > q[2] + 0.02) {
        const out = [[0.03, 0], [-0.03, 0], [0, 0.03], [0, -0.03], [0.022, 0.022], [-0.022, 0.022], [0.022, -0.022], [-0.022, -0.022]].some(([dx, dy]) => dr.tip(q[0] + dx, q[1] + dy) <= q[2] + 0.02);
        if (!out) worst = Math.max(worst, z - q[2]);
      }
    }
    return worst;
  }
  const radii = (loops) => loops.flatMap((l) => l.pts.map((p) => Math.hypot(p[0], p[1])));

  section('CAM waterline: level outlines against closed forms');
  {
    const H = 10, k = 2, cone = modelOf(regen([turned([[14, -8 + 0], [14, 0], [H / k, 0], [0.001, H]].slice(1), 180)]));
    for (const kind of ['ball', 'flat']) {
      const dr = new CF.Dropper(cone, tool(kind), { whole: true }), loops = W.levelOutlines(dr, W.outlineGrid(dr, cone), 5, { tol: 0.01 });
      const want = kind === 'ball' ? (H + 3 * (Math.sqrt(1 + k * k) - 1) - 5) / k : (H - 5) / k + 3, r = radii(loops);
      ok(loops.length === 1 && loops[0].closed && Math.max(...r.map((v) => Math.abs(v - want))) < 0.01, `cone, ${kind}: one circle of radius ${want.toFixed(3)} (${Math.min(...r).toFixed(3)} … ${Math.max(...r).toFixed(3)})`);
    }
    const cyl = modelOf(regen([plate(16), turned([[5, 0], [5, 8], [0.001, 8]])]));
    for (const kind of ['ball', 'flat', 'bull']) {
      const dr = new CF.Dropper(cyl, tool(kind), { whole: true }), loops = W.levelOutlines(dr, W.outlineGrid(dr, cyl), 4, { tol: 0.01 }), r = radii(loops);
      ok(loops.length === 1 && loops[0].closed && Math.max(...r.map((v) => Math.abs(v - 8))) < 0.02, `upright cylinder, ${kind}: radius 5 + 3 (${Math.min(...r).toFixed(3)} … ${Math.max(...r).toFixed(3)})`);
    }
    ok(JSON.stringify(W.cutHeights(modelOf(regen([plate(16), box(-5, -5, 5, 5, 0, 8)])), 8, -2, 3).map((v) => +v.toFixed(3))) === '[5.333,2.667,0,-2]', 'the heights cut end each step ladder on a flat floor');
  }

  section('CAM waterline: walls, steps and ramp');
  // a plate with a pocket (four raised borders) and a boss beside it
  const part = regen([box(-30, -18, 30, 18, -2, 0), box(-22, -10, -4, -8, 0, 6), box(-22, 8, -4, 10, 0, 6), box(-22, -8, -20, 8, 0, 6), box(-6, -8, -4, 8, 0, 6), box(6, -5, 16, 5, 0, 6)]);
  {
    const { res, model } = run(part, 'ball', { stepdown: 2, between: 'step' });
    const c = cuts(res.moves).filter((x) => x.length > 8);
    ok(!res.error && res.info.walls === 3 && res.info.levels === 4 && res.info.loops === 9 && res.info.fallbacks === 0, `step: ${res.info.walls} walls (boss, inside and outside of the pocket), ${res.info.loops} loops at ${res.info.levels} heights ${res.error || ''}`);
    const zs = c.map((x) => +x[x.length - 1][2].toFixed(2));
    ok(zs.join() === '4,2,0,4,2,0,4,2,0', `wall by wall, top to bottom: ${zs.join()}`);
    ok(res.moves.some((m) => m.k === 'arc'), 'lead in and out arcs');
    const g = gouge(model, tool('ball'), res);
    ok(g === 0, `no point below the tool's lowest height (${g})`);
  }
  {
    const { res, model } = run(part, 'flat', { stepdown: 2, between: 'ramp' });
    const c = cuts(res.moves);
    ok(!res.error && res.info.fallbacks === 0 && c.length === 3, `ramp: one unbroken path per wall (${c.length}) ${res.error || ''}`);
    const last = c[0].slice(-60).map((p) => p[2]);
    const flat = c.every((x) => { const end = x[x.length - 1][2]; let i = x.length - 1; while (i > 0 && Math.abs(x[i - 1][2] - end) < 1e-9) i--; return Math.abs(end) < 1e-6 && x.length - i > 8; });
    ok(flat && last.length, 'each ramp ends with a flat turn at the floor');
    ok(c.every((x) => x.every((p, i) => !i || p[2] <= x[i - 1][2] + 0.03)), 'the height only falls along a ramp on upright walls');
    const g = gouge(model, tool('flat'), res);
    ok(g === 0, `ramp: no point below the tool's lowest height (${g})`);
  }
  {
    const two = regen([box(-18, -10, 18, 10, -2, 0), box(-12, -4, -4, 4, 0, 8), box(4, -4, 12, 4, 0, 8), box(-4, -4, 4, 4, 0, 4)]);
    const { res, model } = run(two, 'flat', { stepdown: 1, between: 'ramp' });
    ok(!res.error && res.info.fallbacks === 1 && res.warnings.some((w) => /waterline\.fallback/.test(w)), `two bosses that become one lower down: ${res.info.fallbacks} pair falls back, said in the note (${res.warnings.join(' | ')}) ${res.error || ''}`);
    ok(res.info.walls === 3 && gouge(model, tool('flat'), res) === 0, `three walls, the joined one after both above (${res.info.walls})`);
  }
  {
    const Rs = 10, rings = Array.from({ length: 31 }, (_, i) => { const a = (i / 30) * (Math.PI / 2); return [Math.max(0.001, Rs * Math.cos(a)), Rs * Math.sin(a)]; });
    const dome = regen([plate(16), turned(rings)]);
    const all = run(dome, 'ball', { stepdown: 1, slopeLimit: 0 }), steep = run(dome, 'ball', { stepdown: 1, slopeLimit: 30 });
    // ball: the tip's surface is a sphere of radius 13 about (0, 0, −3): 30° from level is z = 13·cos 30° − 3 = 8.26
    const zMax = (r) => Math.max(...cuts(r.res.moves).flat().filter((p, i, a) => i).map((p) => p[2]));
    ok(steep.res.info.loops === 9 && all.res.info.loops > steep.res.info.loops && zMax(steep) <= 8.26 && zMax(all) > 8.9, `dome, slope limit 30°: only the steep lower band (${steep.res.info.loops} loops up to z ${zMax(steep).toFixed(2)}; all: ${all.res.info.loops} up to ${zMax(all).toFixed(2)})`);
    ok(gouge(steep.model, tool('ball'), steep.res) === 0, 'dome: no gouge');
    const ramp = run(dome, 'ball', { stepdown: 1, between: 'ramp' });
    ok(ramp.res.info.fallbacks === 0 && cuts(ramp.res.moves).length === 1 && gouge(ramp.model, tool('ball'), ramp.res) === 0, `dome ramp: one path, never below the tool's height (${cuts(ramp.res.moves).length})`);
  }

  {
    // a tapered boss on a round plate: a flat end mill meets the taper in the middle of a face, and the ball the plate's rim
    const rg = regen([turned([[20, -4], [20, 0], [0.001, 0]], 90), turned([[9, 0], [6, 10], [0.001, 10]], 64)]);
    for (const kind of ['flat', 'ball']) {
      const st = C.newStudy(); st.setup = setup(); st.tools = [tool(kind)];
      st.ops = [C.newOp('waterline', { id: 'w', tool: 't1', params: { stepdown: 2 } })];
      const model = modelOf(rg), sim = new CS.Sim(model, {}), res = CP.generateProgram(st, rg, { sim, model }).paths[0];
      ok(!res.error && res.moves.length > 50 && res.sim.gouges === 0, `tapered boss, round plate, ${kind}: the stock simulation shows no gouge (${res.sim?.gouges}) ${res.error || ''}`);
    }
  }

  section('CAM waterline: records and refusals');
  {
    const d = C.readParams('waterline', {});
    ok(d.stepdown === 1 && d.between === 'step' && d.slopeLimit === 30 && d.climb === true && d.top === null && d.bottom === null, 'defaults');
    const bad = [{ between: 'spiral' }, { stepdown: 0 }, { slopeLimit: 90 }, { tolerance: 'x' }].every((p) => { try { C.readParams('waterline', p); return false; } catch { return true; } });
    ok(bad, 'untrusted values are refused');
    const { res } = run(part, 'drill', {});
    ok(!!res.error, `a drill is refused (${res.error})`);
    const none = run(regen([plate(10)]), 'ball', {});
    ok(!none.res.error && none.res.moves.length === 0 && none.res.warnings.length === 1, 'a bare plate: nothing to cut, said so');
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  let pass = 0, fail = 0;
  await runCamWaterlineTests({ ok: (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } if (process.argv.includes('--verbose') && c) console.log('  ok ' + m); }, section: (n) => console.log('== ' + n) });
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
