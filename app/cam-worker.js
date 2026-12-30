/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-worker.js — the Manufacture workspace's compute op (DOM-free; runs in a compute worker, compute-worker.js):
 *   camProgram({study, regen: {faces, edges, mesh: {positions, indices, triFace}, stats: {bbox}}, cell})
 *     → {paths: [{op (id), tool (id), speeds, moves, warnings, info, error, sim}], report, time, stock, origin,
 *        zmap: {positions (work mm), indices, colors (RGB per vertex: stock against the model)}, gouges: [[x, y, depth]]}
 * Every operation's toolpath (cam-paths.generateProgram) with the stock simulated after each one (cam-sim.Sim), so
 * later operations see the stock that is left, then the summary, the cycle time and the Z-map as a mesh.
 */
import { addOps } from './worker-ops.js';
import { readStudy, machineModel, effectiveSetup, patternRefusal } from './cam.js';
import { placedModel, placedCell, placeProblems } from './cam-pattern.js';
import { spacingFix } from './cam-fixes.js';   // 0.16 MW.1039
import { generateProgram } from './cam-paths.js';
import { Sim, cycleTime, bothSides } from './cam-sim.js';

export function camProgram({ study, regen, cell = 0 }, ctx = { progress() {}, transfer() {} }) {
  const st = readStudy(study);
  const model = machineModel(regen, effectiveSetup(st));
  let sim = new Sim(model, { cell });
  ctx.progress(0.05);
  // 0.11 CAM.3: a tilted tool direction is simulated on a height map of its own (the full stock seen from that direction)
  const prog = generateProgram(st, regen, { sim, model, simFor: (m) => new Sim(m, { cell }), progress: (f) => ctx.progress(0.05 + 0.85 * f) });
  ctx.progress(0.9);
  // 0.15 MW.727: the part at more places: the whole plate is simulated, every copy in program order
  let pattern = null;
  if (model.places) {
    const all = new Sim(placedModel(model), { cell: placedCell(model.plate, sim.cell), tolLat: sim.tolLat });
    const done = new Map();   // operation id → its first section: the totals of all its places are kept there
    prog.paths.forEach((p, i) => {
      if (p.sim) p.sim = null;
      if (!p.moves || !p.moves.length || p.error || p.kind === 'probe' || p.noSim) return;
      const r = all.run(p), first = done.get(p.op.id);
      if (!first) { p.sim = r; done.set(p.op.id, p); }
      else { for (const k of ['removed', 'gouges', 'rapidCuts']) first.sim[k] += r[k]; for (const k of ['at', 'rapidAt']) first.sim[k].push(...r[k].slice(0, 50 - first.sim[k].length)); }
      ctx.progress(0.5 + (0.45 * (i + 1)) / prog.paths.length);
    });
    pattern = { places: model.places, order: model.order, cell: all.cell, ...placeProblems(model.box, model.plate, model.places) };
    // 0.16 MW.1039: the spacing that clears the overlap, for rows and columns only (the largest cutter of the program plus 1 mm apart)
    if (pattern.overlap) { const dia = Math.max(0, ...prog.paths.filter((p) => p.tool && p.moves && p.moves.length).map((p) => p.tool.d)); const f = spacingFix(st.setup.pattern, model.box, dia); if (f) pattern.fix = f; }
    sim = all;
  }
  const report = sim.report();
  const time = cycleTime(prog, st.setup);
  // 0.14 MW.275: with no solid there is no model to colour the stock against
  const step = Math.max(1, Math.round(Math.max(sim.nx, sim.ny) / 400));
  let zmap = sim.toMesh(step, { colors: !model.sheet }), zmapA = null;
  // 0.14 MW.476: two sides. The stock side A left is turned over, side B was cut on it; show what is left of both, and side A alone
  const sd = model.sheet ? null : st.setup.sides;
  let simB = null;
  if (sd) {
    simB = prog.sideB?.sim || sim.turnedSim(machineModel(regen, st.setup, null, 'b'), sd.about);
    const both = bothSides(sim, simB, sd.about);
    zmapA = zmap; zmap = both.mesh(step, { colors: true });
    Object.assign(report, { remaining: both.remaining, maxLeft: both.maxLeft, volume: both.volume, through: both.empty });
    const onA = { ...prog, paths: prog.paths.filter((p) => p.op.side !== 'b') };
    const timeA = cycleTime(onA, st.setup), secA = timeA.seconds;
    time.sides = { a: secA, b: time.seconds - secA };   // the tool change at the turn, if any, is side B's
    if (time.plain) time.plainSides = { a: timeA.plain ?? secA, b: time.plain - (timeA.plain ?? secA) };   // MW.1757
  }
  for (const z of [zmap, zmapA]) if (z) ctx.transfer(z.positions.buffer, z.indices.buffer, ...(z.colors ? [z.colors.buffer] : []));
  const gouges = [];
  const sideB = (p) => !!(st.setup.sides && p.op.side === 'b');   // 0.14 MW.476: side B is simulated on its own stock, in the turned frame
  for (const p of prog.paths) if (p.sim && !p.frame && !p.kind && !sideB(p)) for (const a of p.sim.at) gouges.push(a);
  // gouges and rapid cuts found in the other simulations (tilted directions, the lathe's stock) count too
  for (const p of prog.paths) if (p.sim && (p.frame || p.kind || sideB(p))) { report.gouges += p.sim.gouges || 0; report.rapidCuts = (report.rapidCuts || 0) + (p.sim.rapidCuts || 0); }
  if (simB) {   // side B's gouges are marked where they are on the part as it lies on side A
    const [mn, mx] = [model.stock.min, model.stock.max], about = sd.about;
    for (const p of prog.paths) if (p.sim && !p.frame && !p.kind && p.op.side === 'b') for (const a of p.sim.at) gouges.push([about === 'y' ? mn[0] + mx[0] - a[0] : a[0], about === 'x' ? mn[1] + mx[1] - a[1] : a[1], a[2], 'b']);
    const ofB = prog.paths.reduce((n, p) => n + (p.sim && p.op.side === 'b' ? p.sim.gouges || 0 : 0), 0);
    report.sides = { a: report.gouges - ofB, b: ofB };
    report.deepest = Math.max(report.deepest, simB.report().deepest);
  }
  return {
    paths: prog.paths.map((p) => ({ op: p.op.id, tool: p.tool ? p.tool.id : null, speeds: p.speeds || null, moves: p.moves, warnings: p.warnings || [], ...(p.fixes ? { fixes: p.fixes } : {}), info: p.info || {}, error: p.error || null, suppressed: !!p.suppressed, sim: p.sim || null, ...(p.place ? { place: p.place } : {}), ...(p.copy ? { copy: true } : {}), kind: p.kind || null, ...(p.holder ? { holder: p.holder } : {}), ...(p.fixture ? { fixture: p.fixture } : {}), frame: p.frame || null, tip: p.tip || null, ...(p.kind === 'manual' ? { name: p.name, lines: p.lines } : {}) })),
    report, time, stock: model.places ? model.plate : model.stock, partBox: model.places || model.sheet ? null : model.box, ...(pattern ? { pattern } : {}), ...(st.setup.pattern && !model.places ? { patternRefused: patternRefusal(st) } : {}), origin: model.origin, axis: model.axis, zmap, ...(zmapA ? { zmapA } : {}), gouges,
    sheet: model.sheet, frame: { x: model.frame.x, y: model.frame.y, z: model.frame.z },
  };
}

addOps({ camProgram });
