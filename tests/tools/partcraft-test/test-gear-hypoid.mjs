#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-gear-hypoid.mjs — 0.16 MW.1516: the hypoid gear pair (gear-hypoid.js and its Gear kind), in Node with manifold-3d. Pitch cone angles
 * against the bevel pair at offset 0, the pinion flank against the bevel tooth at the mean section, the meshing condition checked by finite
 * differences, the running gap over six ratios and offsets, closed bodies, no overlap as the two turn, stable volumes, refusals, the kernel
 * build, the file version.
 *   node tools/partcraft-test/test-gear-hypoid.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const VERBOSE = process.argv.includes('--verbose');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const say = (m) => console.log('  ' + m);
const section = (t) => console.log('\n== ' + t);
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const H = await import(DEV + 'gear-hypoid.js'), K = await import(DEV + 'kernel.js'), P = await import(DEV + 'part.js'), G = await import(DEV + 'gear-math.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();
const DEG = Math.PI / 180;
const BASE = { kind: 'hypoid', teeth: 11, mate: 41, module: 4, width: 22, offset: 20, spiral: 30, pressure: 20, backlash: 0.1, hand: 'left', below: true, bore: 10, bore2: 30 };
const pair = (o) => ({ ...BASE, ...o });
const solid = (m) => new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: Float32Array.from(m.pos), triVerts: m.tri }));
const closed = (m) => {
  const e = new Map(), I = m.tri;
  for (let i = 0; i < I.length; i += 3) for (let k = 0; k < 3; k++) { const key = I[i + k] + ':' + I[i + (k + 1) % 3]; e.set(key, (e.get(key) || 0) + 1); }
  for (const [key, n] of e) { const [a, b] = key.split(':'); if (n !== 1 || e.get(b + ':' + a) !== 1) return false; }
  return true;
};

section('Offset 0, spiral 0: the bevel pair');
for (const [N1, N2] of [[11, 41], [20, 40], [30, 60]]) {
  const d = H.hypoidDims(pair({ teeth: N1, mate: N2, offset: 0, spiral: 0, backlash: 0, bore: 0, bore2: 0 }));
  const bv = G.bevelDims({ module: 4, teeth: N1, mate: N2, shaft: 90, width: 22, pressure: 20, bore: 0 });
  ok(Math.abs(d.delta1 - Math.atan(N1 / N2)) < 1e-12 && Math.abs(d.delta1 + d.delta2 - Math.PI / 2) < 1e-12 && Math.abs(d.delta1 / DEG - bv.delta / DEG) < 1e-9, `${N1}/${N2}: pitch cone angles are the bevel pair's (${(d.delta1 / DEG).toFixed(4)} and ${(d.delta2 / DEG).toFixed(4)})`);
  // the pinion flank carried to the back cone of the mean point, against the involute of the equivalent spur gear (the bevel kind's tooth)
  const al = 20 * DEG, inv = (a) => Math.tan(a) - a, c = Math.cos(d.delta1), zv = N1 / c, mn = 2 * d.r1 / N1, rp = mn * zv / 2, rb = rp * Math.cos(al);
  let near = 0, full = 0;
  for (const side of [1, -1]) for (let eta = -0.5; eta <= 0.81; eta += 0.1) {
    const q = H.contactAt(d, side, d.R2, eta);
    const s = q.z * Math.cos(d.delta1) + q.r * Math.sin(d.delta1), h = (q.r * Math.cos(d.delta1) - q.z * Math.sin(d.delta1)) * d.R1 / s, rv = rp + h;
    const half = Math.PI * mn / 4 / rp + inv(al) - inv(Math.acos(rb / rv));
    const off = Math.abs((Math.PI / N1 - Math.abs(q.psi)) * c - half) * rv;
    full = Math.max(full, off);
    if (Math.abs(h) <= 0.4 * mn) near = Math.max(near, off);
  }
  say(`${N1}/${N2}: from the bevel tooth at the mean section, ${(near / mn).toFixed(4)} module within 0.4 module of the pitch circle, ${(full / mn).toFixed(4)} over the whole flank`);
  ok(near < 0.01 * mn && full < 0.015 * mn, `${N1}/${N2}: the pinion flank is the bevel tooth within 0.01 module about the pitch circle (0.015 over the whole flank: the bevel kind's own involute is an approximation)`);
}

section('The meshing condition at 20 contacts (finite differences)');
{
  const d = H.hypoidDims(pair({}));
  const rotZ = (p, a) => [Math.cos(a) * p[0] - Math.sin(a) * p[1], Math.sin(a) * p[0] + Math.cos(a) * p[1], p[2]];
  const rotK = (p, k, a) => { const x = [k[1] * p[2] - k[2] * p[1], k[2] * p[0] - k[0] * p[2], k[0] * p[1] - k[1] * p[0]], dt = (k[0] * p[0] + k[1] * p[1] + k[2] * p[2]) * (1 - Math.cos(a)); return [0, 1, 2].map((i) => p[i] * Math.cos(a) + x[i] * Math.sin(a) + k[i] * dt); };
  let worst = 0, speed = 0, n = 0;
  for (const side of [1, -1]) for (let i = 0; i < 5; i++) for (const eta of [-0.6, 0.4]) {
    const c = H.contactAt(d, side, d.Ri + d.F * (i + 0.5) / 5, eta);
    const h = 1e-6, P0 = rotZ(c.P, -c.phi);
    const onWheel = (e) => rotZ(P0, c.phi + e);
    const rel = c.P.map((v, k) => v - d.A1[k]);
    const onPinion = (e) => rotK(rel, d.a1, -d.N2 / d.N1 * e).map((v, k) => v + d.A1[k]);
    const v12 = [0, 1, 2].map((k) => (onPinion(h)[k] - onPinion(-h)[k]) / (2 * h) - (onWheel(h)[k] - onWheel(-h)[k]) / (2 * h));
    speed = Math.max(speed, Math.hypot(...v12));
    worst = Math.max(worst, Math.abs(v12[0] * c.N[0] + v12[1] * c.N[1] + v12[2] * c.N[2]) / Math.hypot(...v12));
    n++;
  }
  say(`${n} contacts: sliding speed up to ${speed.toFixed(1)} mm per radian of the wheel, its part along the normal at most ${worst.toExponential(2)}`);
  ok(n === 20 && worst < 1e-6, 'the sliding velocity is square to the contact normal: the speed ratio holds');
}

section('The running gap: six pairs, ratios 2 to 6, offsets 0 to 35 percent');
for (const o of [{ teeth: 20, mate: 40, offset: 0, spiral: 0, bore2: 20 }, { teeth: 15, mate: 45, offset: 10, spiral: 20 }, {}, { teeth: 10, mate: 40, offset: 23 }, { teeth: 8, mate: 40, offset: 12, spiral: 35, bore: 6 }, { teeth: 7, mate: 42, offset: 8, bore: 4 }]) {
  const p = pair(o), b = H.hypoidBuild(p);
  if (b.problem) { ok(false, JSON.stringify(o) + ' ' + b.problem[0]); continue; }
  const limit = p.backlash + 0.02 * p.module, share = 100 * p.offset / b.d.r2;
  say(`${p.teeth}/${p.mate}, offset ${share.toFixed(0)} %: smallest gap ${b.check.min.toFixed(4)} mm (largest of the step minima ${b.check.max.toFixed(4)}), ${b.check.points} points`);
  ok(share <= 40 && b.check.min >= 0 && b.check.max <= limit, `${p.teeth}/${p.mate}: the gap stays between 0 and the backlash + 0.02 module over 48 steps`);
  const w = H.wheelMesh(b), q = H.pinionMesh(b), W = solid(w), Q = solid(q), mat = H.hypoidMatrix(b.d);
  ok(closed(w) && closed(q) && W.status() === 'NoError' && Q.status() === 'NoError' && W.volume() > 0 && Q.volume() > 0, `${p.teeth}/${p.mate}: both bodies are closed solids`);
  let worst = 0;
  for (let st = 0; st < 6; st++) worst = Math.max(worst, M.Manifold.intersection(W.rotate([0, 0, -360 / p.mate * st / 6]), Q.rotate([0, 0, -360 / p.teeth * st / 6]).transform(mat)).volume());
  ok(worst < 1e-6, `${p.teeth}/${p.mate}: no overlap of the two solids at 6 positions (${worst})`);
  if (!o.teeth) ok(M.Manifold.intersection(W, Q.rotate([0, 0, 0.4]).transform(mat)).volume() > 0.1, 'and the overlap test does see a pinion turned 0.4 degrees off its place');
}

section('Numbers, refusals, the same result twice');
{
  const d = H.hypoidDims(pair({}));
  ok(Math.abs(d.ratio - 41 / 11) < 1e-12 && Math.abs(Math.abs(d.off) - 20) < 1e-9 && d.b1 > d.b2, `ratio ${d.ratio.toFixed(3)}, offset ${Math.abs(d.off).toFixed(9)}, pinion spiral ${(d.b1 / DEG).toFixed(2)} above the wheel's 30`);
  const other = H.hypoidDims(pair({ hand: 'right' }));
  ok(!other.problem && other.b1 < other.b2, 'the other hand with the same side gives the smaller pinion spiral');
  const vol = () => { const b = { d: H.hypoidDims(pair({})) }; b.flank = H.pinionFlank(b.d); return [H.wheelMesh(b).volume, H.pinionMesh(b).volume]; };
  const a = vol(), c = vol();
  ok(Math.abs(a[0] - c[0]) < 1e-6 && Math.abs(a[1] - c[1]) < 1e-6, `volumes the same twice: wheel ${a[0].toFixed(3)}, pinion ${a[1].toFixed(3)}`);
  for (const [o, key] of [[{ offset: 60 }, 'offset'], [{ teeth: 4 }, 'pinion'], [{ mate: 19 }, 'wheel'], [{ teeth: 30, mate: 40 }, 'ratio'], [{ spiral: 50 }, 'spiral'], [{ offset: -1 }, 'offset_sign'], [{ width: 40 }, 'width'], [{ bore: 40 }, 'bore'], [{ bore2: 200 }, 'bore2']]) {
    const got = H.hypoidProblem(pair(o));
    ok(got && got[0] === 'gear.err.hyp_' + key && I18N.t(got[0], got[1]) !== got[0] && !/\{/.test(I18N.t(got[0], got[1])), `${JSON.stringify(o)} is refused in words (${got && got[0]})`);
  }
}

section('The Gear feature: bodies, faces, members, file');
{
  const make = (o) => { const part = P.newPart('H'); const g = P.addFeature(part, 'gear', { kind: 'hypoid', ...o }); return { part, g, r: K.regenerate(part, M) }; };
  const t0 = performance.now(), both = make({}), ms = performance.now() - t0;
  const okAll = (r) => [...r.results.values()].every((x) => x.status === 'ok');
  say(`pair built in ${ms.toFixed(0)} ms, ${both.r.mesh.indices.length / 3} triangles`);
  ok(okAll(both.r) && ms < 2000, 'the default pair builds in under 2 seconds');
  const pin = make({ member: 'pinion' }), wh = make({ member: 'wheel' });
  ok(okAll(pin.r) && okAll(wh.r) && Math.abs(pin.r.stats.volume + wh.r.stats.volume - both.r.stats.volume) < 0.5, `pinion alone ${pin.r.stats.volume.toFixed(1)} + wheel alone ${wh.r.stats.volume.toFixed(1)} = the pair ${both.r.stats.volume.toFixed(1)}`);
  const names = new Set((both.r.faces || []).map((f) => f.name));
  ok(['flank', 'tip', 'root', 'bore'].every((x) => names.has(`${both.g.id}.${x}`) && names.has(`${both.g.id}.b.${x}`)), 'both bodies have flank, tip, root and bore faces (' + [...names].slice(0, 6).join(' ') + ' …)');
  const j = JSON.parse(P.toJSON(both.part));
  ok(j.version === P.VERSION && j.version >= 211, `saved as version ${j.version}`);
  const back = P.readPart(j).features[0];
  ok(back.kind === 'hypoid' && back.offset === 20 && back.spiral === 30 && back.bore2 === 30 && back.below === true && back.member === 'both' && back.mate === 41, 'read back with its numbers');
  const bad = structuredClone(j); bad.features[0].member = 'x';
  let threw = false; try { P.readPart(bad); } catch { threw = true; }
  ok(threw, 'a damaged member is refused on open');
  ok(!okAll(make({ offset: 60 }).r), 'offset 60 fails the step');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
