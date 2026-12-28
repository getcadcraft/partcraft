// MW.1641: the warp estimate (print-warp.js) against closed forms and against what printers show.
// node tools/partcraft-test/test-print-warp.mjs
import assert from 'node:assert/strict';
const DEV = new URL('../../public_html/assets/apps/partcraft/dev/', import.meta.url);
const W = await import(new URL('print-warp.js', DEV));

const box = (a, b, c, o = [0, 0, 0]) => {
  const p = [];
  for (const z of [0, c]) for (const y of [0, b]) for (const x of [0, a]) p.push(x + o[0], y + o[1], z + o[2]);
  const q = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]], I = [];
  for (const [a, b, c, d] of q) I.push(a, b, c, a, c, d);
  return { positions: p, indices: I };
};
let n = 0;
const ok = (c, msg) => { assert.ok(c, msg); n++; };
const near = (got, want, tol, msg) => ok(Math.abs(got - want) <= tol * Math.abs(want), `${msg}: ${got} vs ${want} (±${tol * 100} %)`);
const nodeAt = (r, x, y, z) => { const g = r.grid, i = Math.round((x - g.origin[0]) / g.h), j = Math.round((y - g.origin[1]) / g.h), k = Math.round((z - g.origin[2]) / g.h); return i + (g.nx + 1) * (j + (g.ny + 1) * k); };

// 1. one band, bed nodes held every way: stress α·E·ΔT away from the ends (ν = 0), and no bend
const flat = { E: 3000, nu: 0, alpha: 70e-6, tset: 60, bed: 60 };
{
  const r = W.warpEstimate(box(60, 8, 2), { material: flat, steps: 1, cell: 1, hold: 'stuck', shrink: () => 30 });
  near(r.steps[0].on.stress[nodeAt(r, 30, 4, 1)], 70e-6 * 3000 * 30, 0.05, 'held bar stress');
  ok(r.bend < 0.002, 'held bar stays flat: ' + r.bend);
}
// 2. two equal bands, held down but free to draw in: the two-layer strip, curvature = 3 ε / (2 h)
//    (S. Timoshenko, "Analysis of bi-metal thermostats", J. Opt. Soc. Am. 11, 1925; equal thickness and stiffness)
{
  const L = 80, H = 2, eps = 70e-6 * 30;
  const r = W.warpEstimate(box(L, 1, H), { material: flat, steps: 2, cell: 1, shrink: () => 30 });
  near(r.bend, (3 * eps / (2 * H)) * L * L / 8, 0.1, 'two-band strip sag');
  const lift = (x) => r.steps[1].off.u[3 * nodeAt(r, x, 0, 0) + 2];
  ok(lift(0) > lift(L / 2) && lift(L) > lift(L / 2), 'the ends curl up');
  near(lift(0), lift(L), 0.05, 'both ends alike');
  ok(r.steps[0].bend < 0.05 * r.bend, 'one band alone stays flat');
  ok(r.bed.maxPull > 0 && r.bed.tensionShare > 0 && Math.abs(r.bed.at[0] - L / 2) > L / 4, 'the pull on the bed is at the ends');
}
// 3. a tall thin wall pulls in at the top
{
  const r = W.warpEstimate(box(40, 2, 30), { material: flat, cell: 2, steps: 8, hold: 'stuck', shrink: () => 30 });
  const u = r.steps.at(-1).on.u;
  const top = u[3 * nodeAt(r, 40, 0, 30)], low = u[3 * nodeAt(r, 40, 0, 0)];
  ok(top < -0.005 && Math.abs(low) < 1e-9, `top end moves inward (${top}), the held foot does not (${low})`);
}
// 4. more steps converge
{
  const [a, b, c] = [2, 4, 8].map((steps) => W.warpEstimate(box(60, 4, 8), { material: 'ABS', steps, cell: 1 }).bend);
  ok(Math.abs(c - b) < Math.abs(b - a), `steps 2/4/8 converge: ${a} ${b} ${c}`);
}
// 5–6. real figures: a cube stays nearly flat, ABS bends more than PLA, a warmer bed bends less
{
  const run = (mesh, o) => W.warpEstimate(mesh, { cell: 2, ...o });
  const pla = run(box(100, 20, 4), { material: 'PLA' }), abs = run(box(100, 20, 4), { material: 'ABS' });
  ok(abs.bend > 1.5 * pla.bend && pla.bend > 0.05, `ABS ${abs.bend} > PLA ${pla.bend}`);
  ok(run(box(100, 20, 4), { material: 'ABS', bedT: 23 }).bend > abs.bend, 'a cold bed bends more');
  const cube = run(box(20, 20, 20), { material: 'ABS' });
  ok(cube.bend < 0.25 * abs.bend, `cube ${cube.bend} mm much flatter than the plate ${abs.bend} mm`);
  ok(pla.estimate === true && pla.layersPerBand === 10 && pla.bands === 2 && pla.longest === 100, 'says what it used');
  // mm: the same part twice as large (and the cubes too) bends about twice as far at the same figures
  const two = run(box(200, 40, 8), { material: 'PLA', cell: 4, shrink: () => 30 }), one = run(box(100, 20, 4), { material: 'PLA', shrink: () => 30 });
  near(two.bend, 2 * one.bend, 0.02, 'millimetres');
  ok(one.bed.loose === (one.bed.cornerPull > W.BED_GRIP_MPA), 'loose is the pull against the named limit');
}
// 7. refused above the limit (with a coarser cube offered), cancel, bad material, own figures
{
  assert.throws(() => W.warpEstimate(box(100, 100, 100), { cell: 0.5 }), (e) => e.code === 'too_large' && e.data.cell > 0.5); n++;
  assert.throws(() => W.warpEstimate(box(60, 8, 4), { cell: 2 }, () => {}, () => true), /Canceled/); n++;
  assert.throws(() => W.warpEstimate(box(60, 8, 4), { material: 'TPU', cell: 2 }), (e) => e.code === 'no_material'); n++;
  ok(W.figuresOf('TPU', { E: 100, nu: 0.45, alpha: 1.5e-4, tset: 90, bed: 40 }).E === 100, 'own figures stand in');
  ok(W.figuresOf('PLA', { E: -1 }).E === W.MATERIALS.PLA.E, 'a figure out of range keeps the table\'s');
}
// 8. an overhang that is not yet joined to the bed waits for the band that joins it
{
  const A = box(6, 6, 12), B = box(6, 6, 4, [20, 0, 6]), C = box(14, 6, 2, [6, 0, 8]), off = A.positions.length / 3;
  const mesh = { positions: [...A.positions, ...B.positions, ...C.positions], indices: [...A.indices, ...B.indices.map((i) => i + off), ...C.indices.map((i) => i + 2 * off)] };
  const r = W.warpEstimate(mesh, { material: 'ABS', cell: 2, steps: 6 });
  ok(r.floating === 0 && r.steps.length === 6 && r.cubes === (6 * 6 * 12 + 6 * 6 * 4 + 14 * 6 * 2) / 8, `all joined in the end: ${r.cubes}, floating ${r.floating}`);
  ok(Number.isFinite(r.bend), 'finite');
}
ok(W.MAX_CUBES === (await import(new URL('sim.js', DEV))).LIMITS.simElements, 'the simulation\'s limit');
console.log(`test-print-warp: ${n} checks passed`);
