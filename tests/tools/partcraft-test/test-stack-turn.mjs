#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-stack-turn.mjs — 0.16 MW.1798: tolerance chains with turns (stackup.js analyzeChain):
 *   - the hand case 100 ±0.1 along X, a turn of 90° ±0.5° about Z, 200 ±0.1: end (100, 200, 0), X ±1.846, the turn's share;
 *   - the effects (exact partial derivatives) against central differences of the exact walk;
 *   - the guaranteed range: every seeded sample and every corner of the true geometry inside it, an extreme in the middle of an
 *     angle's range found, the margin reached, 100 links still answered;
 *   - a swing link of a saved chain keeps its numbers (stored values);
 *   - the file: version only for a turn, round trip, bad input; CSV; the assistant tools.
 *   node tools/partcraft-test/test-stack-turn.mjs [--verbose]    (or runStackTurnTests() from bin/test-partcraft.mjs)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');

export async function runStackTurnTests({ ok, section }) {
  const I18N = await import(DEV + 'i18n.js');
  I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
  const [SU, A, P, T] = await Promise.all(['stackup.js', 'assembly.js', 'part.js', 'stack-tools.js'].map((f) => import(DEV + f)));
  const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
  const R = Math.PI / 180;
  let n = 0;
  const L = (nominal, t, dir = [1, 0, 0], extra = {}) => ({ id: 'l' + ++n, label: '', inst: null, sign: 1, nominal, up: t, lo: -t, sens: 1, source: 'typed', dir, ...extra });
  const Q = (angle, t, axis = [0, 0, 1]) => ({ id: 'l' + ++n, label: '', inst: null, sign: 1, nominal: 0, up: 0, lo: 0, sens: 1, source: 'typed', turn: { axis, angle, up: t, lo: -t } });
  const chain = (links, extra = {}) => ({ id: 's1', name: 'Bent', dir: [1, 0, 0], spec: null, outputs: SU.directionsFor('xyz'), links, ...extra });
  const out = (r, name) => r.outputs.find((o) => o.name === name);
  let seed = 20261226;
  const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  /** Samples (random, plus every corner when there are few inputs) of the exact walk, all inside the guaranteed range. */
  const inside = (s, res, count = 3000) => {
    const inp = SU.chainInputs(s), pts = [];
    for (let k = 0; k < count; k++) pts.push(inp.map((i) => i.lo + rnd() * (i.hi - i.lo)));
    if (inp.length <= 12) for (let m = 0; m < 1 << inp.length; m++) pts.push(inp.map((i, k) => (m >> k & 1 ? i.hi : i.lo)));
    let bad = 0;
    const seen = res.outputs.map(() => [Infinity, -Infinity]);
    for (const p of pts) {
      const e = SU.chainEnd(s, p);
      res.outputs.forEach((o, q) => { const v = o.dir[0] * e[0] + o.dir[1] * e[1] + o.dir[2] * e[2]; seen[q][0] = Math.min(seen[q][0], v); seen[q][1] = Math.max(seen[q][1], v); if (v < o.guaranteed.min || v > o.guaranteed.max) bad++; });
    }
    return { bad, seen, pts: pts.length };
  };

  section('STACK-TURN: the hand case');
  {
    const s = chain([L(100, 0.1), Q(90, 0.5), L(200, 0.1)]);
    const r = SU.analyzeChain(s), X = out(r, 'X'), hand = 0.1 + 200.1 * Math.sin(0.5 * R);
    ok(near(r.end[0], 100, 1e-12) && near(r.end[1], 200) && near(r.end[2], 0), 'the end is at (100, 200, 0)');
    ok(near(X.guaranteed.max - 100, hand, 1e-6) && near(100 - X.guaranteed.min, hand, 1e-6) && X.guaranteed.margin <= 1, `along X the guaranteed range is ±${hand.toFixed(5)} (0.1 + 200.1 sin 0.5°), margin ${X.guaranteed.margin.toFixed(3)} %`);
    const turn = r.inputs.findIndex((i) => i.kind === 'turn');
    ok(X.shares[turn] > 0.99 && near(X.shares.reduce((a, b) => a + b, 0), 1) && near(X.effects[turn], -200 * R), 'the turn holds ' + (X.shares[turn] * 100).toFixed(1) + ' % of X, shares total 100 %, −3.49 mm per degree');
    const rigid = chain([L(100, 0.1), Q(90, 0), L(200, 0.1)]);
    const g = out(SU.analyzeChain(rigid), 'X').guaranteed;
    ok(near(g.max - 100, 0.1, 1e-9) && near(100 - g.min, 0.1, 1e-9), 'with the turn exact the X range is ±0.1');
    ok(inside(s, r).bad === 0, 'every sample and corner of the true geometry is inside');
  }

  section('STACK-TURN: the effects are the derivatives of the exact walk');
  {
    const s = chain([L(120, 0.15, [1, 0, 0], { ang: { axis: [0, 1, 0], up: 0.4, lo: -0.2 } }), Q(35, 0.5, [0, 1, 1]), L(80, 0.1, [0, 1, 0]), Q(-70, 0.3, [1, 0, 0]),
      L(60, 0.1, [0.6, 0, 0.8], { sign: -1, ang: { axis: [1, 1, 0], up: 0.2, lo: -0.2 } }), Q(15, 0.25, [0, 0, 1]), L(40, 0.05)]);
    const r = SU.analyzeChain(s), inp = SU.chainInputs(s), mid = inp.map((i) => (i.lo + i.hi) / 2);
    let worst = 0;
    inp.forEach((i, j) => {
      const h = i.kind === 'len' ? 1e-4 : 1e-6, up = mid.slice(), dn = mid.slice(); up[j] += h; dn[j] -= h;
      const a = SU.chainEnd(s, up), b = SU.chainEnd(s, dn);
      for (const o of r.outputs) { const d = (o.dir[0] * (a[0] - b[0]) + o.dir[1] * (a[1] - b[1]) + o.dir[2] * (a[2] - b[2])) / (2 * h) * (i.kind === 'len' ? 1 : R); worst = Math.max(worst, Math.abs(d - o.effects[j])); }
    });
    ok(worst < 1e-6 && inp.length === 4 + 3 + 2, `10 − 1 = ${inp.length} inputs; every effect agrees with central differences (worst ${worst.toExponential(1)})`);
    const c = inside(s, r);
    ok(c.bad === 0, `a 3-D chain with swings and three turns: ${c.pts} samples and corners all inside the guaranteed ranges`);
    ok(r.outputs.every((o) => o.guaranteed.margin <= 1.0001), 'the margin of 1 % is reached on every output: ' + r.outputs.map((o) => o.guaranteed.margin.toFixed(2)).join(', '));
    ok(r.outputs.every((o) => Math.abs(o.shares.reduce((a, b) => a + b, 0) - 1) < 1e-9), 'shares total 100 % on every output');
  }

  section('STACK-TURN: an extreme inside an angle range');
  {
    // the end of one link turned about Z from −60° to +60°: the largest X is at 0°, not at a corner
    const s = chain([Q(0, 60), L(100, 0)]);
    const g = out(SU.analyzeChain(s), 'X').guaranteed;
    ok(g.max >= 100 && g.max <= 100 + 0.01 * 50 && near(g.min, 50, 1e-6), `range ${g.min.toFixed(3)} to ${g.max.toFixed(3)}: corners alone would say 50 to 50`);
    const fine = out(SU.analyzeChain(chain([Q(0, 60), L(100, 0)], { margin: 0.01 })), 'X').guaranteed;
    ok(fine.margin <= 0.01 && fine.max - 100 <= 0.005, 'a typed margin of 0.01 % tightens it: ' + fine.max.toFixed(5));
    const two = chain([Q(20, 50), L(100, 0.5), Q(-40, 80, [0, 1, 0]), L(70, 0.5)]);
    const r = SU.analyzeChain(two);
    ok(inside(two, r, 20000).bad === 0, 'two wide turns: 20 000 samples all inside');
  }

  section('STACK-TURN: a hundred links');
  {
    const links = [];
    for (let i = 0; i < 100; i++) links.push(i % 2 ? Q(3.6, 0.05) : L(10, 0.01));
    const s = chain(links), t0 = performance.now(), r = SU.analyzeChain(s), ms = performance.now() - t0;
    ok(inside(s, r, 300).bad === 0 && ms < 20000, `50 lengths and 50 turns: answered in ${ms.toFixed(0)} ms, samples inside; margins ${r.outputs.map((o) => o.guaranteed.margin.toFixed(2)).join(', ')} %`);
  }

  section('STACK-TURN: saved swing links keep their numbers');
  {
    const s = { id: 's1', name: 'Swing', dir: [1, 0, 0], spec: null, outputs: SU.directionsFor('xy'), links: [L(120, 0.15, [1, 0, 0], { ang: { axis: [0, 0, 1], up: 0.3, lo: -0.3 } }), L(80, 0.1, [0, 1, 0])] };
    const r = SU.analyzeVector(SU.readStackups([s])[0]);
    ok(!r.turns && near(r.outputs[0].wc.tol, 0.15, 1e-12) && near(r.outputs[1].wc.tol, 120 * 0.3 * R + 0.1, 1e-12) && near(r.outputs[1].rss.tol, Math.hypot(120 * 0.3 * R, 0.1), 1e-12), 'X ±0.15, Y ±0.72832 worst case and ±0.63625 RSS, as before turn links');
    const tab = SU.inputTable(s, r);
    ok(tab.length === 3 && tab[1].kind === 'swing' && near(tab[1].per[1].effect, 120 * R) && near(tab.reduce((a, q) => a + q.per[1].share, 0), 1), 'the swing has its own row: 2.09 mm per degree on Y, shares total 100 %');
  }

  section('STACK-TURN: the file, CSV and the assistant tools');
  {
    const asm = A.newAssembly('Bent');
    const i1 = A.insertPart(asm, P.newPart('Bent')); const id1 = i1.id || i1;
    const s = chain([L(100, 0.1, [1, 0, 0], { id: 'l1', inst: id1 }), { ...Q(90, 0.5), id: 'l2' }, L(200, 0.1, [1, 0, 0], { id: 'l3' })], { margin: 0.5 });
    asm.stackups = [s];
    const back = A.readAssembly(A.toJSON(asm));
    ok(A.fileVersion(asm) === A.VERSION && back.version === A.VERSION && back.stackups[0].margin === 0.5 && back.stackups[0].links[1].turn.angle === 90 && near(out(SU.analyzeChain(back.stackups[0]), 'X').guaranteed.max, out(SU.analyzeChain(s), 'X').guaranteed.max), 'a turn link makes the newest assembly version and reads back the same');
    asm.stackups = [{ ...s, links: [s.links[0], s.links[2]] }];
    ok(A.fileVersion(asm) === 6, 'without a turn the file stays version 6');
    const bad = SU.readStackups([chain([{ ...Q(90, 0.5), turn: { axis: [0, 0, 0], angle: 1, up: 1, lo: 0 } }, { ...Q(1, 1), turn: { axis: [0, 0, 1], angle: 999, up: 1, lo: 0 } }, { ...Q(1, 1), turn: { axis: [0, 0, 1], angle: 1, up: -1, lo: 1 } }, L(5, 0.1)])]);
    ok(bad[0].links.length === 1 && !bad[0].links[0].turn, 'untrusted: a zero axis, an angle out of range and inverted limits drop the turn');
    const res = SU.analyzeVector(s), csv = SU.csvVector(s, res);
    ok(res.turns && /Effect on X/.test(csv) && /Share of X/.test(csv) && /Guaranteed/.test(csv) && /Turn/.test(csv), 'the CSV has the inputs with effects and shares, and the guaranteed range');
    asm.stackups = [s];
    const tool = (name) => T.STACK_TOOL_DEFS.find((d) => d.name === name);
    const before = A.toJSON(asm);
    const list = await tool('stackup_list').exec({ asm: () => asm }, {});
    const an = await tool('stackup_analyze').exec({ asm: () => asm, partOf: () => null }, { id: 's1' });
    const x = an.outputs.find((o) => o.name === 'X');
    ok(list.stackups[0].id === 's1' && list.stackups[0].turns === 1 && near(x.guaranteed.max, 101.8463, 1e-4) && an.inputs.length === 3 && x.shares.length === 3 && A.toJSON(asm) === before, 'stackup_list and stackup_analyze answer and change nothing');
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const VERBOSE = process.argv.includes('--verbose');
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('  ok  ' + m); } else { fail++; console.log('  FAIL ' + m); } };
  await runStackTurnTests({ ok, section: (m) => { if (VERBOSE) console.log(m); } });
  console.log(`stack-up turns: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
