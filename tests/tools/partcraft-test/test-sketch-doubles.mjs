#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-sketch-doubles.mjs — 0.16 MW.1317: Remove doubles and Close with a line (sketch-doubles.js).
 *   timeout 120 node tools/partcraft-test/test-sketch-doubles.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEV = path.resolve(HERE, '../../public_html/assets/apps/partcraft/dev') + '/';
const S = await import(DEV + 'sketch.js');
const D = await import(DEV + 'sketch-doubles.js');
const E = await import(DEV + 'sketch-edit.js');
const { solveSketch } = await import(DEV + 'solver.js');

let n = 0, bad = 0;
const ok = (c, what) => { n++; if (!c) { bad++; console.log('FAIL ' + what); } };
const throws = (fn) => { try { fn(); return false; } catch { return true; } };
const clean = (sk) => { const r = solveSketch(sk); return r.ok && !r.conflicts.length; };
const rect = () => {
  const sk = S.newSketch(), c = [[0, 0], [40, 0], [40, 20], [0, 20]], L = [];
  for (let i = 0; i < 4; i++) L.push(S.addLine(sk, i ? L[i - 1].p2 : c[0], c[(i + 1) % 4]));
  S.addConstraint(sk, 'coincident', [L[3].p2, L[0].p1]);
  for (const i of [0, 2]) S.addConstraint(sk, 'horizontal', [L[i].id]);
  for (const i of [1, 3]) S.addConstraint(sk, 'vertical', [L[i].id]);
  return { sk, L };
};
const closed = (sk) => { const r = E.profileCheck(sk); return !r.loose.length && !r.branches.length; };

{ // the whole acceptance sketch
  const { sk, L } = rect();
  S.addConstraint(sk, 'distance', [L[0].id], 40);
  S.addConstraint(sk, 'distance', [L[1].id], 20);
  const dup = S.addLine(sk, L[0].p1, L[0].p2); S.addConstraint(sk, 'horizontal', [dup.id]);
  const inner = S.addLine(sk, [30, 20], [20, 20]);
  const c1 = S.addCircle(sk, [10, 10], 3), c2 = S.addCircle(sk, [10, 10], 3);
  const a1 = S.addArc(sk, [30, 10], [33, 10], [30, 13]), a2 = S.addArc(sk, [30, 10], [33, 10], [30, 13]);
  const rels = sk.constraints.filter((c) => c.type === 'distance').length;
  const found = D.findDoubles(sk, D.suggestedTol(sk));
  ok(found.remove.length === 4, '4 curves lie on another (got ' + found.remove.length + ')');
  ok([dup.id, inner.id, c2.id, a2.id].every((id) => found.remove.includes(id)), 'the second of each pair and the short line');
  ok(found.keep.get(inner.id) === L[2].id && found.keep.get(c2.id) === c1.id && found.keep.get(a2.id) === a1.id, 'what stays');
  const r = D.removeDoubles(sk, found);
  ok(r.removed === 4 && !sk.entities.some((e) => found.remove.includes(e.id)), 'they are gone');
  ok(sk.constraints.filter((c) => c.type === 'distance').length === rels, 'dimensions stay');
  ok(sk.constraints.filter((c) => c.type === 'horizontal').length === 2 && sk.constraints.filter((c) => c.type === 'vertical').length === 2, 'relations stay, none twice');
  ok(clean(sk), 'solves');
  S.removeEntities(sk, [c1.id, a1.id]);
  ok(closed(sk) && !S.profile(sk, 90).error, 'the rectangle still closes');
  ok(D.findDoubles(sk, 0.004).remove.length === 0, 'run again: none');
}
{ // the equal curve with more dimensions stays, and relations on the removed one go over
  const sk = S.newSketch();
  const a = S.addLine(sk, [0, 0], [10, 0]), b = S.addLine(sk, [10, 0], [0, 0]);
  S.addConstraint(sk, 'horizontal', [b.id]); S.addConstraint(sk, 'distance', [b.id], 10);
  let f = D.findDoubles(sk, 0.001);
  ok(f.remove.length === 1 && f.remove[0] === a.id && f.keep.get(a.id) === b.id, 'the one with relations stays');
  const sk2 = S.newSketch();
  const c = S.addLine(sk2, [0, 0], [10, 0]), d = S.addLine(sk2, [10, 0], [0, 0]);
  S.addConstraint(sk2, 'horizontal', [c.id]); S.addConstraint(sk2, 'distance', [c.id], 10);
  S.addConstraint(sk2, 'fix', [d.p1]);
  S.addConstraint(sk2, 'vertical', [S.addLine(sk2, [50, 0], [50, 5]).id]);
  f = D.findDoubles(sk2, 0.001);
  ok(f.remove[0] === d.id, 'fewer relations goes');
  D.removeDoubles(sk2, f);
  ok(sk2.constraints.some((k) => k.type === 'fix' && k.refs[0] === c.p2), 'a relation on the far end moved to the matching end');
  const sk3 = S.newSketch();
  const g = S.addLine(sk3, [0, 0], [10, 0]); S.addLine(sk3, [0, 0], [10, 0]);
  ok(D.findDoubles(sk3, 0.001).keep.size === 1 && D.findDoubles(sk3, 0.001).keep.values().next().value === g.id, 'else the older stays');
}
{ // contained: dimensions of the removed one are dropped and counted; a neighbor stays joined
  const sk = S.newSketch();
  const long = S.addLine(sk, [0, 0], [40, 0]), short = S.addLine(sk, [0, 0], [10, 0]);
  S.addConstraint(sk, 'coincident', [short.p1, long.p1]);
  S.addConstraint(sk, 'distance', [short.id], 10);
  const n1 = S.addLine(sk, [10, 0], [10, 5]), n2 = S.addLine(sk, [10, 0], [15, 5]), n0 = S.addLine(sk, [0, 0], [0, 5]);
  for (const q of [n1.p1, n2.p1]) S.addConstraint(sk, 'coincident', [q, short.p2]);
  S.addConstraint(sk, 'coincident', [n0.p1, short.p1]);
  const r = D.removeDoubles(sk, D.findDoubles(sk, 0.004));
  ok(r.removed === 1 && r.dropped === 1, 'the dimension is dropped and counted (' + r.dropped + ')');
  const pairs = (p, q) => { const up = new Map(); const fd = (x) => { while (up.has(x)) x = up.get(x); return x; }; for (const c of sk.constraints) if (c.type === 'coincident') { const a = fd(c.refs[0]), b = fd(c.refs[1]); if (a !== b) up.set(a, b); } return fd(p) === fd(q); };
  ok(pairs(n1.p1, n2.p1), 'the two neighbors at its middle end stay joined');
  ok(pairs(n0.p1, long.p1), 'the neighbor at the shared corner is tied to the kept line');
  ok(clean(sk), 'solves');
}
{ // partial overlaps, construction, short lines, locked
  const sk = S.newSketch();
  S.addLine(sk, [0, 0], [10, 0]); S.addLine(sk, [5, 0], [15, 0]); S.addLine(sk, [15, 0], [20, 0]);
  let f = D.findDoubles(sk, 0.002);
  ok(f.remove.length === 0 && f.shorten.size === 1 && f.partial === 0, 'an overhang is shortened; end to end is nothing (' + f.shorten.size + ')');
  S.addLine(sk, [0, 0], [10, 0], { construction: true });
  f = D.findDoubles(sk, 0.002);
  ok(f.remove.length === 0 && f.construction === 1, 'construction on solid is left and counted');
  const c2 = S.addLine(sk, [0, 0], [10, 0], { construction: true });
  f = D.findDoubles(sk, 0.002);
  ok(f.remove.length === 1 && f.remove[0] === c2.id, 'construction on construction is a double');
  const z = S.addLine(sk, [50, 50], [50.0005, 50]);
  f = D.findDoubles(sk, 0.002);
  ok(f.remove.includes(z.id) && f.keep.get(z.id) === null && f.short === 1, 'a line shorter than the distance is listed');
  const sk2 = S.newSketch();
  const a = S.addLine(sk2, [0, 0], [10, 0]), b = S.addLine(sk2, [0, 0], [10, 0]);
  f = D.findDoubles(sk2, 0.001, { locked: new Set([b.id]) });
  ok(f.remove.length === 1 && f.remove[0] === a.id, 'a locked curve is the one kept');
  f = D.findDoubles(sk2, 0.001, { locked: new Set([a.id, b.id]) });
  ok(!f.remove.length && f.locked === 1, 'two locked: left and counted');
  ok(throws(() => D.findDoubles(sk2, 0)), 'the distance must be above zero');
}
{ // arcs and circles
  const sk = S.newSketch();
  S.addArc(sk, [0, 0], [10, 0], [-10, 0]);                              // upper half
  const inside = S.addArc(sk, [0, 0], [7.0710678, 7.0710678], [-7.0710678, 7.0710678]);
  const other = S.addArc(sk, [0, 0], [-10, 0], [10, 0]);                // lower half: the complement is no double
  const over = S.addArc(sk, [0, 0], [0, -10], [0, 10]);                 // right half: overlaps both in part
  S.addCircle(sk, [30, 0], 5); S.addCircle(sk, [30, 0], 6);
  const f = D.findDoubles(sk, 0.001);
  ok(f.remove.length === 2 && f.remove.includes(inside.id) && f.remove.includes(over.id), 'the arc inside, and the one the two halves cover (' + f.remove + ')');
  ok(!f.remove.includes(other.id) && f.partial === 0, 'the other half stays');
}
{ // names from outside the sketch
  const part = { features: [{ id: 'f1', type: 'sketch', sketch: {} }, { id: 'f2', type: 'extrude', sketch: 'f1' }, { id: 'f3', type: 'fillet', edges: [{ faces: ['f2.side:l3', 'f2.end'] }] }, { id: 'f4', type: 'sketch', sketch: { entities: [{ id: 'l9' }] } }, { id: 'f5', type: 'pattern', dir: { kind: 'line', sketch: 'f1', entity: 'l7' } }, { id: 'f6', type: 'revolve', sketch: 'f4', axis: 'l8' }] };
  const named = D.namedOutside(part, 'f1');
  ok(named.has('l3') && named.has('l7') && !named.has('l8') && !named.has('l9'), 'only what names this sketch holds a curve');
}
{ // a 5,000 line sketch inside the cap
  const sk = S.newSketch();
  for (let i = 0; i < 2500; i++) { S.addLine(sk, [0, i], [1000, i]); S.addLine(sk, [0, i], [1000, i]); }
  const t0 = Date.now();
  const f = D.findDoubles(sk, 0.1);
  ok(!f.capped && f.remove.length === 2500, '5,000 lines: 2,500 doubles, not capped (' + f.remove.length + ')');
  console.log('5000 lines: ' + (Date.now() - t0) + ' ms');
  ok(D.findDoubles(sk, 0.1, { maxTests: 100 }).capped, 'the cap is said');
}
{ // close with a line
  const { sk, L } = rect();
  S.removeEntities(sk, [L[1].id]);
  const loose = E.profileCheck(sk).loose;
  ok(loose.length === 2, 'two open ends');
  const r = D.closeWithLines(sk, { ends: loose.map((q) => q.id) });
  ok(r.made.length === 1 && closed(sk) && clean(sk), 'a line joins them and the chain closes');
  ok(sk.constraints.filter((c) => c.type === 'coincident' && c.refs.some((x) => S.pointsOf(S.byId(sk, r.made[0])).includes(x))).length === 2, 'Coincident at both ends');
}
{ // by gap: nearest first, each end once, no branch, not along one line
  const sk = S.newSketch();
  S.addLine(sk, [0, 0], [10, 0]); S.addLine(sk, [11, 0], [20, 0]); S.addLine(sk, [22, 0], [30, 0]);
  let r = D.closeWithLines(sk, { gap: 3 });
  ok(r.made.length === 2, 'both gaps closed, not the lines themselves (' + r.made.length + ')');
  const br = S.newSketch();
  const a = S.addLine(br, [0, 0], [10, 0]), b = S.addLine(br, [10, 0], [10, 10]), c = S.addLine(br, [10, 0], [20, 0]);
  S.addLine(br, [10.5, 0.5], [10.5, 5]);
  const branch = E.profileCheck(br).branches;
  ok(branch.length === 1, 'a branch is there');
  r = D.closeWithLines(br, { gap: 1 });
  ok(r.made.length === 0, 'a branch is never an end to close');
  ok(throws(() => D.closeWithLines(br, { ends: [b.p1, a.p1] })), 'picking the branch is refused');
  ok(throws(() => D.closeWithLines(br, { ends: [a.p1, a.p2] })) && c, 'picking a joined end is refused');
  const one = S.newSketch(), l = S.addLine(one, [0, 0], [1, 0]);
  ok(throws(() => D.closeWithLines(one, { ends: [l.p1, l.p2] })), 'a line is not closed on itself');
}
{ // MW.1497: a line half over another is shortened, joined, one dimension dropped
  const sk = S.newSketch();
  const a = S.addLine(sk, [0, 0], [20, 0]), b = S.addLine(sk, [10, 0], [25, 0]);
  S.addConstraint(sk, 'horizontal', [b.id]); S.addConstraint(sk, 'distance', [b.id], 15);
  const f = D.findDoubles(sk, 0.001);
  ok(f.shorten.size === 1 && f.shorten.has(b.id) && f.remove.length === 0, 'the shorter one is shortened');
  const r = D.removeDoubles(sk, f, 0.001);
  const e = S.byId(sk, b.id), p = S.pointXY(sk, e.p1), q = S.pointXY(sk, e.p2);
  ok(r.shortened === 1 && r.dropped === 1 && Math.abs(p[0] - 20) < 1e-9 && Math.abs(q[0] - 25) < 1e-9, 'from 20 to 25, the length dimension dropped');
  ok(sk.constraints.some((c) => c.type === 'horizontal') && sk.constraints.some((c) => c.type === 'coincident' && c.refs.includes(e.p1) && c.refs.includes(a.p2)) && clean(sk), 'level stays, joined, solves');
  ok(D.findDoubles(sk, 0.001).shorten.size === 0, 'run again: nothing');
}
{ // arcs that overlap in part
  const sk = S.newSketch();
  S.addArc(sk, [0, 0], [10, 0], [-10, 0]);
  const b = S.addArc(sk, [0, 0], [0, 10], [0, -10]);
  D.removeDoubles(sk, D.findDoubles(sk, 0.001), 0.001);
  const g = S.arcAngles(sk, S.byId(sk, b.id));
  ok(Math.abs(g.sweep - Math.PI / 2) < 1e-9, 'left half cut to a quarter');
}
{ // splines: an equal one goes (drawn the other way round as well), a different one stays
  const sk = S.newSketch(), P = [[0, 0], [10, 6], [20, -2], [30, 4]];
  const a = S.addSpline(sk, P), b = S.addSpline(sk, P.slice().reverse()), c = S.addSpline(sk, [[0, 0], [10, 7], [20, -2], [30, 4]]);
  const f = D.findDoubles(sk, 0.01);
  ok(f.remove.length === 1 && [a.id, b.id].includes(f.remove[0]) && !f.remove.includes(c.id), 'one of the equal pair (' + f.remove + ')');
  D.removeDoubles(sk, f, 0.01);
  ok(sk.entities.filter((e) => e.type === 'spline').length === 2, 'two splines left');
}
console.log(`sketch doubles: ${n - bad}/${n} passed`);
process.exit(bad ? 1 : 0);
