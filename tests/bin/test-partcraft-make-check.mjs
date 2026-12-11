#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-make-check.mjs — 0.14 MW.361: make-check.js (Check for machining, Check for molding) on shapes built here with
 * known values: a block with a rounded pocket (corner R1, depth 20), a rib of 0.6, a side hole open to -X only, a sphere, rule
 * sets and CSV. DOM-free.   node bin/test-partcraft-make-check.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const M = await import(DEV + 'make-check.js'), AN = await import(DEV + 'analysis.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; };
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;

/** triangles → {positions, indices} (sharing nothing: make-check welds) */
const build = (tris) => { const positions = new Float64Array(tris.length * 9), indices = new Uint32Array(tris.length * 3); tris.forEach((t, i) => { t.forEach((p, k) => positions.set(p, i * 9 + k * 3)); indices.set([i * 3, i * 3 + 1, i * 3 + 2], i * 3); }); return { positions, indices }; };
/** a square block [-L, L]² × [0, H] with a blind prismatic cavity from the top face (u, v, w frame), poly = cavity outline (convex, CCW seen from +w, about the origin; the point list must have its 4 diagonal points at the outer corners' angles) */
function cavityBlock(L, H, poly, depth, map) {
  const n = poly.length, tris = [], outer = poly.map(([x, y]) => { const s = L / Math.max(Math.abs(x), Math.abs(y)); return [x * s, y * s]; });
  const P = (p, w) => [p[0], p[1], w], push = (a, b, c) => tris.push([a, b, c].map(map));
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, wl = H - depth;
    push(P(outer[i], H), P(outer[j], H), P(poly[j], H)); push(P(outer[i], H), P(poly[j], H), P(poly[i], H));      // top ring
    push(P(poly[i], H), P(poly[j], H), P(poly[j], wl)); push(P(poly[i], H), P(poly[j], wl), P(poly[i], wl));     // cavity wall: normal into the cavity (poly CCW → inward is left… outward of solid = toward the centre)
    push(P(poly[i], wl), P(poly[j], wl), [0, 0, wl]);                                                          // cavity floor
    push(P(outer[j], 0), P(outer[i], 0), [0, 0, 0]);                                                           // bottom
    push(P(outer[i], 0), P(outer[j], 0), P(outer[j], H)); push(P(outer[i], 0), P(outer[j], H), P(outer[i], H)); // outer wall
  }
  return build(tris);
}
const ident = (p) => p;
// the cavity wall winding above faces toward the centre only if poly is CCW; flip the cavity wall quads by building with a check below
function roundSquare(h, r, seg = 8) {   // CCW, half-size h, corner radius r, 9 points per corner (mid point on the diagonal)
  const pts = [], cs = [[h - r, h - r, 0], [-(h - r), h - r, 90], [-(h - r), -(h - r), 180], [h - r, -(h - r), 270]];
  for (const [cx, cy, a0] of cs) for (let i = 0; i <= seg; i++) { const a = (a0 + 90 * i / seg) * Math.PI / 180; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return pts;
}
function disc(r, n = 32) { return Array.from({ length: n }, (_, i) => [r * Math.cos(2 * Math.PI * i / n), r * Math.sin(2 * Math.PI * i / n)]); }
const volume = (m) => { let v = 0; const P = m.positions, I = m.indices; for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3; v += (P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c])) / 6; } return v; };

// pocket block: 40 × 40 × 30, pocket 30 × 30 (R1 corners), 20 deep
const pocket = cavityBlock(20, 30, roundSquare(15, 1), 20, ident);
// the cavity-wall winding: make the volume positive (outward) or flip those triangles
function outward(m) { if (volume(m) >= 0) return m; const I = m.indices; for (let t = 0; t < I.length; t += 3) { const b = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = b; } return m; }
outward(pocket);
ok(volume(pocket) > 0, `pocket block volume ${volume(pocket).toFixed(1)} (positive: closed, outward)`);
const expectV = 40 * 40 * 30 - 20 * (900 - (4 - Math.PI)); ok(near(volume(pocket), expectV, 0.5), `volume ${volume(pocket).toFixed(2)} ≈ ${expectV.toFixed(2)} (R1 corners, 8 facets per corner)`);

const lim = { cutter: 6, reach: 15, wall: 1, depthRatio: 4, dirs: ['+z'] };
const r = M.machiningCheck(pocket, lim);
const fails = (rr, rule) => rr.findings.filter((f) => f.rule === rule && f.state === 'fail');
const corners = fails(r, 'corner');
ok(corners.length === 4 && corners.every((f) => near(f.value, 1, 0.08) && f.limit === 3 && f.estimate), `four corners R≈1 < R3: ${corners.map((f) => f.value).join(', ')}, marked estimate`);
const dep = fails(r, 'depth');
ok(dep.length === 1 && near(dep[0].value, 20, 0.01) && dep[0].limit === 15, `pocket depth 20 > reach 15 (${dep.map((f) => f.value)})`);
ok(fails(r, 'ratio').length === 0, 'depth/width 0.67 is under 4');
ok(fails(r, 'wall').length === 0 && r.findings.some((f) => f.rule === 'wall' && f.state === 'pass' && near(f.value, 5, 0.01)), 'walls fine: least 5 (the pocket wall)');
ok(r.findings.every((f) => f.id && f.advice?.key && (f.state === 'pass' || (f.place && f.tris.length))), 'each failing finding has a place, triangles and a line of advice');
ok(r.tolerance.length > 0 && r.tolerance.angle > 0, `tolerance stated: ${JSON.stringify(r.tolerance)}`);
ok(r.setups.count === 1 && fails(r, 'reach').length === 0, `+Z only: one setup, nothing unreached (setups ${r.setups.count})`);
const r2 = M.machiningCheck(pocket, { ...lim, depthRatio: 0.5 });
ok(fails(r2, 'ratio').length === 1, `ratio limit 0.5: the pocket is flagged (${fails(r2, 'ratio').map((f) => f.value)})`);
const r3 = M.machiningCheck(pocket, { ...lim, cutter: 1.5 });
ok(fails(r3, 'corner').length === 0, 'cutter Ø1.5 (R0.75): no corner flagged');

// a rib: block 40 × 40 × 10 with a 0.6 rib
function ribBlock(t) {
  const pr = [[0, 0], [40, 0], [40, 10], [20 + t / 2, 10], [20 + t / 2, 20], [20 - t / 2, 20], [20 - t / 2, 10], [0, 10]], tris = [], n = pr.length, Pt = (i, y) => [pr[i][0], y, pr[i][1]];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; tris.push([Pt(i, 0), Pt(j, 0), Pt(j, 40)], [Pt(i, 0), Pt(j, 40), Pt(i, 40)]); }
  const cap = (y, flip) => { for (const [a, b, c] of [[0, 1, 2], [0, 2, 3], [0, 3, 6], [0, 6, 7], [3, 4, 5], [3, 5, 6]]) tris.push((flip ? [c, b, a] : [a, b, c]).map((i) => Pt(i, y))); };
  cap(0, true); cap(40, false); const m = build(tris); return volume(m) >= 0 ? m : (() => { const I = m.indices; for (let k = 0; k < I.length; k += 3) { const b = I[k + 1]; I[k + 1] = I[k + 2]; I[k + 2] = b; } return m; })();
}
const rib = M.machiningCheck(ribBlock(0.6), { ...lim, dirs: 'fewest' });
const rw = fails(rib, 'wall');
ok(rw.length >= 1 && near(rw[0].value, 0.6, 1e-4) && rw[0].limit === 1, `rib 0.6 < 1: wall finding ${rw[0]?.value} at ${rw[0]?.place}`);
ok(near(rw[0].place[1], 20, 20) && rw[0].place[2] > 9.9, 'its place is on the rib');
ok(M.machiningCheck(ribBlock(1.4), lim).findings.every((f) => !(f.rule === 'wall' && f.state === 'fail')), 'rib 1.4: no wall finding');

// side hole from -X (blind, Ø8, 12 deep) in a 40 × 40 × 30 block: map (u, v, w) → (−w, v, u) with the entry at x = −20… block spans w ∈ [0, H]
const holeMap = ([u, v, w]) => [20 - w + 0, v, u + 15];   // w=H=40 → x=-20 ; u→z (15 centred), v→y
const hole = outward(cavityBlock(20, 40, disc(4, 32).map(([x, y]) => [x, y]), 12, ([u, v, w]) => [40 - w - 20, v, u + 15]));
void holeMap;
ok(volume(hole) > 0, `hole block closed (volume ${volume(hole).toFixed(1)})`);
const h1 = M.machiningCheck(hole, { ...lim, dirs: ['+z'] });
const hr = fails(h1, 'reach');
ok(hr.length === 1 && hr[0].area > 100, `+Z only: the hole's wall is listed as not reached (${hr.length}, area ${hr[0]?.area})`);
ok(hr[0] && hr[0].advice.key === 'mk.adv.reach', 'and the advice says another direction reaches it');
const h2 = M.machiningCheck(hole, { ...lim, dirs: 'fewest' });
ok(h2.setups.count === 1 && h2.setups.list[0].dir === '-x', `hole alone, fewest: 1 setup (${h2.setups.list.map((s) => s.dir)})`);
ok(fails(h2, 'reach').length === 0, 'fewest: nothing unreached');
const hdeep = M.machiningCheck(hole, { ...lim, dirs: ['-x'], reach: 10 });
ok(fails(hdeep, 'depth').some((f) => near(f.value, 12, 0.5)), `hole depth 12 > reach 10 (${fails(hdeep, 'depth').map((f) => f.value)})`);
const hr2 = M.machiningCheck(hole, { ...lim, dirs: ['-x'], depthRatio: 1 });
ok(fails(hr2, 'ratio').length >= 1 && near(fails(hr2, 'ratio')[0].value, 1.5, 0.1), `hole 12 deep, Ø8: ratio 1.5 > 1 (${fails(hr2, 'ratio').map((f) => f.value)})`);
// three setups: add a second blind hole from +y to the same block → build by a bigger cavity? use a block with holes from -X and +Y via two cavity blocks is a union; instead 3 = hole from -x on the pocket block's other axis, tested through setups on a hole block with dirs of its own
const h3 = M.machiningCheck(hole, { ...lim, dirs: ['+z', '-x', '+y'] });
ok(h3.setups.count === 1, 'a chosen set that does not need +Y or +Z still says 1 setup');


// a cube (half-size 20) with blind cavities from chosen faces: cav = {'+z': [poly, depth], …}
const FRAME = { '+z': ([u, v, w]) => [u, v, w], '-z': ([u, v, w]) => [u, -v, -w], '+x': ([u, v, w]) => [w, u, v], '-x': ([u, v, w]) => [-w, v, u], '+y': ([u, v, w]) => [v, w, u], '-y': ([u, v, w]) => [u, -w, v] };
function cube(cav) {
  const tris = [], H = 20;
  for (const [k, map] of Object.entries(FRAME)) {
    const push = (a, b, c) => tris.push([a, b, c].map(map));
    if (!cav[k]) { push([-H, -H, H], [H, -H, H], [H, H, H]); push([-H, -H, H], [H, H, H], [-H, H, H]); continue; }
    const [poly0, depth, c = [0, 0]] = cav[k], poly = poly0.map(([x, y]) => [x + c[0], y + c[1]]), n = poly.length;
    const outer = poly.map(([x, y]) => { const dx = x - c[0], dy = y - c[1], tt = Math.min(dx ? (H * Math.sign(dx) - c[0]) / dx : Infinity, dy ? (H * Math.sign(dy) - c[1]) / dy : Infinity); return [c[0] + dx * tt, c[1] + dy * tt]; });
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, wl = H - depth, P = (p, w) => [p[0], p[1], w];
      push(P(outer[i], H), P(outer[j], H), P(poly[j], H)); push(P(outer[i], H), P(poly[j], H), P(poly[i], H));
      push(P(poly[i], H), P(poly[j], H), P(poly[j], wl)); push(P(poly[i], H), P(poly[j], wl), P(poly[i], wl));
      push(P(poly[i], wl), P(poly[j], wl), [c[0], c[1], wl]);
      const sx = (p) => Math.abs(Math.abs(p[0]) - H) < 1e-9, sy = (p) => Math.abs(Math.abs(p[1]) - H) < 1e-9;   // the square's corner between two ring points on different sides
      if (!(sx(outer[i]) && sy(outer[i])) && !(sx(outer[j]) && sy(outer[j])) && sx(outer[i]) !== sx(outer[j])) { const a = sx(outer[i]) ? outer[i] : outer[j], b = sx(outer[i]) ? outer[j] : outer[i]; push(P(outer[i], H), P([Math.sign(a[0]) * H, Math.sign(b[1]) * H], H), P(outer[j], H)); }
    }
  }
  return outward(build(tris));
}
const pk = [roundSquare(15, 1), 20], hl = (r, d, c = [-10, 0]) => [disc(r, 32), d, c];
const combo = cube({ '+z': pk, '-x': hl(4, 12) });
ok(volume(combo) > 0 && near(volume(combo), 64000 - 20 * (900 - (4 - Math.PI)) - 12 * 0.5 * 32 * 16 * Math.sin(2 * Math.PI / 32), 1), `combined part volume ${volume(combo).toFixed(1)}`);
const c1 = M.machiningCheck(combo, { ...lim, reach: 25, dirs: ['+z'] }), c1r = fails(c1, 'reach');
ok(c1r.length === 1 && c1r[0].area > 100, `+Z only: the side hole's wall is listed as not reached (${c1r.length}, area ${c1r[0]?.area})`);
const c2 = M.machiningCheck(combo, { ...lim, reach: 25, dirs: 'fewest' });
ok(c2.setups.count === 2 && c2.setups.list.map((x) => x.dir).sort().join() === '+z,-x' && fails(c2, 'reach').length === 0, `fewest: 2 setups ${c2.setups.list.map((x) => x.dir)}, faces coloured per setup`);
ok(c2.setups.list.every((x) => x.tris.length > 0) && new Set(c2.setups.list.flatMap((x) => x.tris)).size === c2.setups.list.reduce((a, x) => a + x.tris.length, 0), 'each face is in one setup only');
const c3 = M.machiningCheck(cube({ '+z': pk }), { ...lim, reach: 25, dirs: 'fewest' });
ok(c3.setups.count === 1 && c3.setups.list[0].dir === '+z', `pocket alone: 1 setup (${c3.setups.list.map((x) => x.dir)})`);
const c4 = M.machiningCheck(cube({ '+z': pk, '-x': hl(4, 12), '+y': hl(3, 8, [-10, 0]) }), { ...lim, reach: 25, dirs: 'fewest' });
ok(c4.setups.count === 3, `a second side hole from +Y: 3 setups (${c4.setups.list.map((x) => x.dir)})`);
const cd = M.moldingCheck(combo, { pull: '+z', draft: 1, wallMin: 1, wallMax: 40, radius: 0 });
ok(fails(cd, 'undercut').length >= 1 && fails(cd, 'draft').some((f) => f.hi[0] < 16 && f.lo[0] > -16), 'molding: the side hole is an undercut, the vertical pocket walls are listed at 0°');

// molding
const m1 = M.moldingCheck(pocket, { pull: '+z', draft: 1, wallMin: 1, wallMax: 4, radius: 0.5 });
const dr = fails(m1, 'draft');
ok(dr.length >= 1 && dr.some((f) => f.value === 0 && f.unit === '°'), `vertical pocket walls listed with 0° (${dr.length} places)`);
ok(fails(m1, 'undercut').length === 0, 'no undercut on the pocket block');
ok(fails(m1, 'thick').length >= 1, `thick wall over 4: ${fails(m1, 'thick').map((f) => f.value)} (a sink risk)`);
const m2 = M.moldingCheck(hole, { pull: '+z', draft: 1, wallMin: 1, wallMax: 40, radius: 0.5 });
ok(fails(m2, 'undercut').length >= 1, `side hole is an undercut along +Z (${fails(m2, 'undercut').map((f) => f.area)})`);
// drafted pocket: walls tilted 2° → no draft finding. A tapered cavity: cavity wall points scaled by depth
function taperedPocket(deg) {
  const tris = [], poly = roundSquare(15, 1), n = poly.length, k = Math.tan(deg * Math.PI / 180), H = 30, D = 20, L = 20;
  const at = (p, w) => { const s = 1 - (H - w) * k / 15; return [p[0] * s, p[1] * s, w]; };
  const outer = poly.map(([x, y]) => { const s = L / Math.max(Math.abs(x), Math.abs(y)); return [x * s, y * s]; });
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    tris.push([[...outer[i], H], [...outer[j], H], at(poly[j], H)], [[...outer[i], H], at(poly[j], H), at(poly[i], H)],
      [at(poly[i], H), at(poly[j], H), at(poly[j], H - D)], [at(poly[i], H), at(poly[j], H - D), at(poly[i], H - D)], [at(poly[i], H - D), at(poly[j], H - D), [0, 0, H - D]],
      [[...outer[j], 0], [...outer[i], 0], [0, 0, 0]], [[...outer[i], 0], [...outer[j], 0], [...outer[j], H]], [[...outer[i], 0], [...outer[j], H], [...outer[i], H]]);
  }
  return outward(build(tris));
}
const t0 = M.moldingCheck(taperedPocket(0), { pull: '+z', draft: 1, wallMin: 1, wallMax: 40, radius: 0 });
const t2 = M.moldingCheck(taperedPocket(2), { pull: '+z', draft: 1, wallMin: 1, wallMax: 40, radius: 0 });
const inPocket = (rr) => fails(rr, 'draft').filter((f) => f.hi[0] < 16 && f.lo[0] > -16);
ok(inPocket(t0).length === 1 && inPocket(t2).length === 0, `after 2° of draft the pocket walls' finding goes (${inPocket(t0).length} → ${inPocket(t2).length})`);
// draft values equal Draft analysis's measure
const nrm = [Math.sin(2 * Math.PI / 180), 0, -Math.cos(2 * Math.PI / 180)];
ok(near(AN.draftAngle([1, 0, 0], [0, 0, 1]), 0) && near(AN.draftAngle([0, 0, 1], [0, 0, 1]), 90) && AN.draftAngle(nrm, [0, 0, 1]) < 0, 'draftAngle is the one from analysis.js');
const tdr = fails(M.moldingCheck(taperedPocket(0.5), { pull: '+z', draft: 1, wallMin: 1, wallMax: 40, radius: 0 }), 'draft');
ok(tdr.length >= 1 && tdr.some((f) => near(f.value, 0.5, 0.01)), `0.5° walls: value ${tdr.map((f) => f.value)} equals the angle against the pull`);
const sr = M.moldingCheck(pocket, { pull: '+z', draft: 1, wallMin: 1, wallMax: 40, radius: 2 });
ok(fails(sr, 'radius').length >= 1, `inside radius 1 < 2: ${fails(sr, 'radius').length} places`);

// a sphere, an empty mesh: no crash, estimates marked
function sphere(R, n = 24, m = 12) {
  const v = (i, j) => { const a = 2 * Math.PI * i / n, b = Math.PI * j / m; return [R * Math.sin(b) * Math.cos(a), R * Math.sin(b) * Math.sin(a), R * Math.cos(b)]; }, tris = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { if (j > 0) tris.push([v(i, j), v(i + 1, j), v(i, j + 1)].reverse().reverse()); if (j < m - 1) tris.push([v(i + 1, j), v(i + 1, j + 1), v(i, j + 1)]); }
  const mm = build(tris); return outward(mm);
}
let boom = null, sp = null, sm = null;
try { sp = M.machiningCheck(sphere(10), { cutter: 3, reach: 5, wall: 1, depthRatio: 4, dirs: 'fewest' }); sm = M.moldingCheck(sphere(10), {}); M.machiningCheck({ positions: new Float64Array(0), indices: new Uint32Array(0) }, {}); } catch (e) { boom = e; }
ok(!boom && sp && sm, 'a sphere and an empty mesh do not crash either check' + (boom ? ' ' + boom.message : ''));
ok(sp.findings.length > 0 && sp.triangles > 0, `sphere: ${sp.findings.length} lines, setups ${sp.setups.count}`);

// rule sets
const set = { name: 'Shop A', kind: 'machining', limits: { cutter: 4, reach: 12, wall: 0.8, depthRatio: 3, dirs: ['+z', '-x'] } };
const back = M.cleanSets(JSON.parse(JSON.stringify([set, { name: 'Shop A', kind: 'machining' }, { name: '', kind: 'molding' }, { name: 'bad', kind: 'x' }])));
ok(back.length === 1 && JSON.stringify(back[0]) === JSON.stringify(set), 'a rule set survives a save and reopen, duplicates and nameless ones are dropped');
const all = M.allSets({ makeRules: [set, { name: 'Machining, general', kind: 'machining', limits: { cutter: 8 } }] });
ok(all.some((s) => s.name === 'Molding, general') && all.find((s) => s.name === 'Machining, general').limits.cutter === 8 && all.some((s) => s.name === 'Shop A'), 'the two starting sets are offered; a part set of the same name replaces one');
ok(M.cleanLimits('machining', { cutter: -3, reach: 'x', dirs: ['q'] }).cutter === 0.01 && M.cleanLimits('machining', { dirs: ['q'] }).dirs.length === 6, 'limits are clamped, a bad direction list falls back to all six');
const csv = M.findingsCsv(r, (k, p) => k + ' ' + JSON.stringify(p));
const lines = csv.trim().split('\r\n');
ok(lines.length === r.findings.length + 1 && lines[0].startsWith('rule,state,x,y,z,value,limit'), `CSV: ${lines.length - 1} lines for ${r.findings.length} findings`);
ok(lines.filter((l) => /^corner,fail/.test(l)).length === 4, 'CSV has the four corner lines');
const pal = { base: [1, 1, 1], corner: [1, 0, 0], wall: [1, 0, 1], reach: [0, 0, 1], depth: [1, 1, 0], setup: [[0, 1, 0], [0, 0.5, 1]] };
const paint = M.paintOf(r, r.triangles, pal);
ok(paint.length === r.triangles * 9 && corners.every((f) => f.tris.every((t) => paint[t * 9] === 1 && paint[t * 9 + 1] === 0)), 'every failing finding is painted');

// the assistant tools: the same checks as data, with a rule set by name
const TL = await import(DEV + 'make-tools.js');
const tctx = { part: () => ({ makeRules: [{ name: 'Shop A', kind: 'machining', limits: { cutter: 6, reach: 15, wall: 1, depthRatio: 4, dirs: ['+z'] } }] }), regen: () => pocket && ({ mesh: pocket }), built: async () => {} };
const lst = await TL.MAKE_TOOL_DEFS.find((d) => d.name === 'make_rules_list').exec(tctx);
ok(lst.sets.some((x) => x.name === 'Shop A') && lst.sets.some((x) => x.name === 'Machining, general') && lst.sets.some((x) => x.name === 'Molding, general'), 'make_rules_list: the part\'s set and the two starting sets');
const tr = await TL.MAKE_TOOL_DEFS.find((d) => d.name === 'make_check_run').exec(tctx, { kind: 'machining', rule_set: 'Shop A' });
ok(tr.findings.filter((f) => f.rule === 'corner' && f.state === 'fail').length === 4 && tr.setups.count === 1 && tr.problems >= 5, `make_check_run with a rule set: 4 corners, the pocket depth, ${tr.setups.count} setup, ${tr.problems} problems`);
let nope = null; try { await TL.MAKE_TOOL_DEFS.find((d) => d.name === 'make_check_run').exec(tctx, { kind: 'molding', rule_set: 'No such' }); } catch (e) { nope = e; }
ok(!!nope, 'an unknown rule set is refused with a plain message');
const tm = await TL.MAKE_TOOL_DEFS.find((d) => d.name === 'make_check_run').exec(tctx, { kind: 'molding', limits: { pull: '+z', draft: 1 } });
ok(tm.findings.some((f) => f.rule === 'draft' && f.state === 'fail'), 'make_check_run molding with limits: draft findings as data');

console.log(bad ? `\n${bad} FAILED` : '\nall passed');
process.exit(bad ? 1 : 0);
