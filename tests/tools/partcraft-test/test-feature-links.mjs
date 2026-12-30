#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-feature-links.mjs — Needs and used by (0.16 MW.1318; feature-links.js): the links are part.js's, each with its reason.
 *   node tools/partcraft-test/test-feature-links.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEV = path.join(HERE, '../../public_html/assets/apps/partcraft/dev/');
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const F = await import(path.join(HERE, 'fixtures.mjs'));
const P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js'), PP = await import(DEV + 'params-part.js');
const L = await import(DEV + 'feature-links.js');

let n = 0, bad = 0;
const ok = (c, what) => { n++; if (!c) { bad++; console.log('FAIL ' + what); } };
const same = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
const why = (part, f, of) => L.linksOf(part, f).find((l) => l.id === of.id)?.why;

// the goal part
const part = P.newPart('Links');
const b = F.blockSketch(60, 40);
const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: b.sk });
const e1 = P.addFeature(part, 'extrude', { sketch: s1.id, depth: 10 });
const sk = S.newSketch(); S.addCircle(sk, [20, 20], 5);
const s2 = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: e1.id, face: 'end' }, sketch: sk });
const e2 = P.addFeature(part, 'extrude', { sketch: s2.id, depth: 4, op: 'cut' });
const fil = P.addFeature(part, 'fillet', { edges: [{ faces: [e1.id + '.end', e1.id + '.side:l1'] }], r: 1 });
const dim = [...PP.partAdapter.targets(part).keys()].find((k) => k.startsWith(s1.id + '.'));
part.params = { vars: [{ name: 'w', expr: '60' }, { name: 'h', expr: 'w / 2' }, { name: 't', expr: '3' }], links: [{ target: dim, expr: 'w' }, { target: e2.id + '.depth', expr: 'h' }] };

ok(same(L.linksOf(part, e1).map((l) => l.id), [s1.id]) && why(part, e1, s1) === 'profile', 'Extrude1 needs Sketch1, its profile');
ok(why(part, s2, e1) === 'plane', 'Sketch2 is drawn on a face of Extrude1');
ok(why(part, e2, s2) === 'profile' && L.linksOf(part, e2).length === 1, 'the cut records only its sketch: no body link is invented');
ok(why(part, fil, e1) === 'pick', 'Fillet1 picked an edge of Extrude1');
ok(L.linksOf(part, s1).length === 0, 'Sketch1 on a base plane needs no step');
ok(same(L.usedBy(part, e1.id).map((l) => `${l.id}:${l.why}`), [s2.id + ':plane', fil.id + ':pick']), 'used by: Sketch2 and Fillet1: ' + JSON.stringify(L.usedBy(part, e1.id)));
ok(same(L.reach(part, e1.id), [s2.id, e2.id, fil.id]), 'a change to Extrude1 reaches 3 steps');
ok(same(L.reach(part, s1.id), [e1.id, s2.id, e2.id, fil.id]) && L.reach(part, fil.id).length === 0, 'reach through others; the last step reaches none');
ok(same(L.paramsOf(part, s1.id).map((p) => p.name + ':' + p.why), ['w:dimension']), 'Sketch1: a dimension reads w');
ok(same(L.paramReaders(part, 'w').map((r) => r.id + ':' + r.why), [s1.id + ':dimension', e2.id + ':through']), 'w is read by Sketch1, and by Extrude2 through h');
ok(L.paramReaders(part, 't').length === 0 && L.paramReaders(part, 'gone').length === 0, 'an unread or missing parameter has no readers');
ok(same(L.paramSources(part, 'h'), ['w']) && L.paramSources(part, 'w').length === 0, 'h rests on w');
fil.suppressed = true;
ok(L.usedBy(part, e1.id).some((l) => l.id === fil.id), 'a suppressed step keeps its links');
delete fil.suppressed;

// many kinds of step: the list is always dependsOn(f) as a set, and no rule leaves 'other' for a field that has a meaning
const face = (s) => e1.id + '.' + s, edge = { faces: [face('end'), face('side:l1')] };
const many = [
  ['chamfer', { edges: [edge], d: 1 }, ['pick']],
  ['shell', { faces: [{ name: face('end') }], t: 1 }, ['pick']],
  ['mirror', { plane: { kind: 'face', feature: e1.id, name: face('end') }, seeds: [e2.id] }, ['mirror', 'pattern']],
  ['lpattern', { seeds: [e2.id], dir: { kind: 'line', sketch: s2.id, entity: 'l1' }, bounds: { sketch: s1.id } }, ['pattern', 'reference']],
  ['revolve', { sketch: s2.id, axis: { kind: 'line', sketch: s1.id, entity: 'l1' } }, ['profile', 'reference']],
  ['loft', { sections: [{ sketch: s1.id }, { sketch: s2.id }] }, ['profile']],
  ['sweep', { sketch: s2.id, path: [{ sketch: s1.id, entity: 'l1' }] }, ['profile', 'reference']],
  ['draft', { faces: [{ name: face('end') }], neutral: { kind: 'face', name: face('side:l1') }, angle: 3 }, ['pick']],
  ['combine', { target: e1.id, tools: [e2.id], op: 'cut' }, ['target', 'tool']],
  ['extrude', { sketch: s2.id, upto: { name: face('end') } }, ['profile', 'reference']],
];
for (const [type, props, reasons] of many) {
  const f = { id: 'f99', name: type, type, ...P.DEFAULTS?.[type]?.(), ...props };
  const list = L.linksOf(part, f);
  ok(same(list.map((l) => l.id), P.dependsOn(f)) && list.length > 0, `${type}: links equal dependsOn (${P.dependsOn(f)} / ${list.map((l) => l.id)})`);
  ok(list.every((l) => L.REASONS.includes(l.why) && reasons.includes(l.why)), `${type}: reasons ${JSON.stringify(list)}`);
}
for (const f of part.features) ok(same(L.linksOf(part, f).map((l) => l.id), P.dependsOn(f)), f.name + ': set equals dependsOn');

// every reason and parameter reason has its words
const en = JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8'));
for (const r of L.REASONS) ok(en['mw1318.needs.' + r] && en['mw1318.used.' + r], 'words for the reason ' + r);
for (const r of ['dimension', 'value', 'text', 'when', 'through', 'formula']) ok(en['mw1318.read.' + r], 'words for the parameter reason ' + r);

// ---------------------------------------------------------------- MW.1573: the faces and edges each link follows
{
  const mod = await import(path.join(HERE, '../../public_html/assets/vendor/manifold-3d/current/manifold.js'));
  const M = await mod.default(); M.setup();
  const K = await import(DEV + 'kernel.js');
  const labels = (of, to) => L.linksOf(q, of).find((l) => l.id === to.id)?.refs.map((r) => r.kind + ' ' + r.label);
  const q = P.newPart('Names');
  const blk = S.newSketch(), rect = S.addRect(blk, [0, 0], [60, 40]);
  const a1 = P.addFeature(q, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: blk });
  const x1 = P.addFeature(q, 'extrude', { sketch: a1.id, depth: 10 });
  let rg = K.regenerate(q, M);
  const byFaces = (r, pred) => r.edges.find((e) => e.type === 'line' && pred(e.faces));
  const at = (e) => e.at.map((v) => +v.toFixed(6));
  const top = byFaces(rg, (f) => f.includes(x1.id + '.end'));
  const fl = P.addFeature(q, 'fillet', { edges: [{ faces: [...top.faces], at: at(top) }], r: 2 });
  const c = S.newSketch(); S.addCircle(c, [30, 20], 6);
  const a2 = P.addFeature(q, 'sketch', { plane: { kind: 'face', feature: x1.id, face: 'end' }, sketch: c });
  const x2 = P.addFeature(q, 'extrude', { sketch: a2.id, depth: 4, op: 'cut' });
  rg = K.regenerate(q, M);
  const rim = rg.edges.find((e) => e.faces.includes(x1.id + '.end') && e.faces.some((n) => n.startsWith(x2.id + '.')));
  ok(!!rim, 'the cut has a rim edge with the top face');
  const ch = P.addFeature(q, 'chamfer', { edges: [{ faces: [...rim.faces], at: at(rim) }], d: 1 });
  const sh = { id: 'f90', name: 'Shell1', type: 'shell', faces: [{ name: x1.id + '.end', at: [30, 20, 10] }], t: 1 };
  const ho = { id: 'f91', name: 'Hole1', type: 'sketch', plane: { kind: 'face', feature: x1.id, face: 'named', name: x1.id + '.start' }, sketch: S.newSketch() };
  const lp = { id: 'f92', name: 'Pattern1', type: 'lpattern', faces: [{ name: x2.id + '.side:' + c.entities.find((e) => e.type === 'circle').id }], dir: { kind: 'line', sketch: a1.id, entity: rect.lines[0] } };

  const edgeLine = labels(fl, x1);
  ok(edgeLine?.length === 1 && /^edge Extrude1\.end \| Extrude1\.side:L\d$/.test(edgeLine[0]), 'fillet: one edge name: ' + edgeLine);
  ok(JSON.stringify(labels(a2, x1)) === '["face Extrude1.end"]', 'the sketch on the top face: ' + labels(a2, x1));
  ok(L.linksOf(q, x1).find((l) => l.id === a1.id).refs.length === 0, 'extrude: its sketch keeps the words, no names');
  const chx1 = labels(ch, x1), chx2 = labels(ch, x2);
  ok(chx1?.length === 1 && chx1[0] === chx2?.[0] && /Extrude1\.end/.test(chx1[0]) && /Extrude2\./.test(chx1[0]), 'chamfer: an edge of two steps is under both: ' + chx1 + ' / ' + chx2);
  ok(JSON.stringify(labels(sh, x1)) === '["face Extrude1.end"]', 'shell: ' + labels(sh, x1));
  ok(JSON.stringify(labels(ho, x1)) === '["face Extrude1.start"]', 'a sketch for holes on a face: ' + labels(ho, x1));
  ok(/^face Extrude2\.side:C1$/.test(labels(lp, x2)?.[0]) && labels(lp, a1)?.[0] === 'sketch-item Sketch1.L1', 'pattern of faces and its direction line: ' + labels(lp, x2) + ' / ' + labels(lp, a1));
  const used = L.usedBy(q, x1.id);
  ok(used.find((u) => u.id === fl.id)?.refs[0].kind === 'edge' && used.find((u) => u.id === a2.id)?.refs[0].label === 'Extrude1.end', 'used by carries the same names: ' + JSON.stringify(used.map((u) => u.refs.map((r) => r.label))));

  // resolving: against the part as built before the step, where the edge still is
  const before = (f) => K.regenerate({ ...structuredClone(q), rollback: q.features.findIndex((g) => g.id === f.id) }, M);
  const flRef = L.linksOf(q, fl)[0].refs[0];
  ok(L.resolveRef(q, before(fl), flRef) >= 0, 'the fillet edge is found in the part before the fillet');
  ok(L.resolveRef(q, rg, flRef) === -1, 'and is not in the finished part (the fillet used it)');
  ok(L.resolveRef(q, before(fl), { kind: 'edge', ref: { faces: [x1.id + '.end', x1.id + '.side:gone'], at: [0, 0, 0] } }) === -1, 'a lost edge');
  ok(L.resolveRef(q, rg, { kind: 'face', ref: { name: x1.id + '.gone' } }) === -1 && L.resolveRef(q, rg, { kind: 'sketch-item', ref: { sketch: a1.id, entity: 'l99' } }) === false, 'a lost face and a lost sketch item');

  // one name, two places; a face the person named
  const two = { id: 'f93', name: 'Two', type: 'chamfer', edges: [{ faces: [...top.faces], at: [0, 0, 10] }, { faces: [...top.faces], at: [60, 0, 10] }] };
  const tr = L.linksOf(q, two)[0].refs;
  ok(tr.length === 2 && tr[0].label === tr[1].label, 'two places, one name: ' + tr.map((r) => r.label));
  const flat = before(fl).faces.find((f) => f.name === x1.id + '.end');
  q.selSets = [{ id: 's1', name: 'Lid', items: [{ k: 'f', ref: { name: flat.name, at: at(flat) } }] }];
  const named = L.nameRefs(q, before(fl), [...L.linksOf(q, a2)[0].refs, flRef]).map((r) => r.label);
  ok(named[0] === 'Lid (Extrude1.end)' && /Lid \(Extrude1\.end\)/.test(named[1]), 'the person’s own name first: ' + named);
  const g = await (await import(DEV + 'feature-edit.js')).TOOL_DEFS.find((d) => d.name === 'feature_get').exec({ part: () => q, regen: () => before(fl), built: async () => {} }, { feature: fl.id });
  ok(g.needs[0].names?.length === 1 && /Lid/.test(g.needs[0].names[0]), 'feature_get gives the names: ' + JSON.stringify(g.needs));
}

// the assistant's feature_get carries the reason beside the old id and name
const FE = await import(DEV + 'feature-edit.js');
const got = await FE.TOOL_DEFS.find((d) => d.name === 'feature_get').exec({ part: () => part, regen: () => ({ results: new Map() }), built: async () => {} }, { feature: fil.id });
ok(got.needs.length === 1 && got.needs[0].id === e1.id && got.needs[0].name === e1.name && got.needs[0].why === 'pick', 'feature_get needs: ' + JSON.stringify(got.needs));
const got2 = await FE.TOOL_DEFS.find((d) => d.name === 'feature_get').exec({ part: () => part, regen: () => ({ results: new Map() }), built: async () => {} }, { feature: e1.id });
ok(got2.neededBy.map((x) => x.why).join() === 'plane,pick', 'feature_get neededBy: ' + JSON.stringify(got2.neededBy));

console.log(`${n - bad}/${n} passed`);
process.exit(bad ? 1 : 0);
