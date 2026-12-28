#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-corner-chamfer.mjs — the Corner chamfer (MW.769; corner-cut.js, kernel.js cornerTools). Mesh kernel only.
 *   one corner of a 20 mm cube (volume against the tetrahedron), three distances, several corners, the cut following a taller
 *   extrude, the refusals (not three edges, curved, inside corner, too long, gone, none picked), the file (version, round trip,
 *   bad values), a parameter, the script round trip, the history value.
 *   node tools/partcraft-test/test-corner-chamfer.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (process.argv.includes('--verbose')) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js'), K = await import(DEV + 'kernel.js');
const PP = await import(DEV + 'params-part.js'), PR = await import(DEV + 'params.js'), C = await import(DEV + 'corner-cut.js');
const V = await import(DEV + 'vec.js');
const SC = await import(DEV + 'script.js'), TV = await import(DEV + 'tree-value.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();
const near = (a, b, t = 1e-6) => Math.abs(a - b) <= t;

/** A closed polygon on the top plane, extruded `depth`. */
const prism = (pts, depth = 20) => {
  const part = P.newPart('Corner'), sk = S.newSketch();
  const ids = pts.map(([x, y]) => S.addPoint(sk, x, y));
  ids.forEach((id, i) => S.addLine(sk, id, ids[(i + 1) % ids.length]));
  const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
  P.addFeature(part, 'extrude', { sketch: s.id, depth });
  return part;
};
const cube = () => prism([[0, 0], [20, 0], [20, 20], [0, 20]]);
/** The corner at a place (part coordinates: x, height, −sketch y). */
const cornerAt = (r, p) => { const v = C.cornerNear(C.cornerPoints(r.edges), p, 1e-4); if (!v) throw new Error('no corner at ' + p); return C.cornerRef(v); };
const bodyOf = (r) => ({ faces: r.faces, edges: r.edges, mesh: r.mesh, triFace: r.mesh.triFace });
const add = (part, corners, more = {}) => P.addFeature(part, 'chamfer', { mode: 'corner', edges: [], corners, d: 5, ...more });
const res = (r, id) => r.results.get(id);

// one corner
const a = cube();
let r = K.regenerate(a, M);
ok(near(r.stats.volume, 8000), 'the cube is 8000 mm³');
const top = cornerAt(r, [0, 20, 0]);
const f1 = add(a, [top]);
r = K.regenerate(a, M);
ok(res(r, f1.id).status === 'ok' && near(r.stats.volume, 8000 - 125 / 6), `one corner, 5 mm: ${r.stats.volume.toFixed(4)} (${res(r, f1.id).message || ''})`);
const face = r.faces.filter((x) => x.name?.startsWith(f1.id + '.bevel:'));
ok(face.length === 1 && face[0].type === 'plane' && near(face[0].area, Math.sqrt(3) / 4 * 50, 1e-4), `a named triangle face, area ${face[0]?.area}`);
ok(r.faces.length === 7 && res(r, f1.id).corners?.[0].edges.length === 3, '7 faces; the corner keeps its three edges');

// three distances
const b = cube();
const f3 = add(b, [top], { d: 3, three: true, d2: 5, d3: 7 });
r = K.regenerate(b, M);
ok(res(r, f3.id).status === 'ok' && near(r.stats.volume, 8000 - 17.5), `3, 5, 7: ${r.stats.volume.toFixed(4)}`);
ok(TV.treeValue(f3) === '3 × 5 × 7 mm', 'history value ' + TV.treeValue(f3));

// follows a taller extrude
b.features[1].depth = 30;
r = K.regenerate(b, M);
ok(res(r, f3.id).status === 'ok' && near(r.stats.volume, 12000 - 17.5) && near(res(r, f3.id).corners[0].p[1], 30), `taller: ${r.stats.volume.toFixed(4)}, the corner is at height ${res(r, f3.id).corners?.[0].p[1]}`);

// several corners, and two that share an edge
const c = cube();
r = K.regenerate(c, M);
const two = add(c, [cornerAt(r, [0, 20, 0]), cornerAt(r, [20, 20, -20])]);
r = K.regenerate(c, M);
ok(res(r, two.id).status === 'ok' && near(r.stats.volume, 8000 - 2 * 125 / 6) && r.faces.filter((x) => /\.bevel:/.test(x.name)).length === 2, `two corners: ${r.stats.volume.toFixed(4)}`);
two.d = 12;
two.corners = [cornerAt(K.regenerate(cube(), M), [0, 20, 0]), cornerAt(K.regenerate(cube(), M), [20, 20, 0])];
r = K.regenerate(c, M);
ok(res(r, two.id).status === 'error' && /other end/.test(res(r, two.id).message), 'two cuts too long for their shared edge: ' + res(r, two.id).message);

// the whole edge is allowed
f1.d = 20; r = K.regenerate(a, M);
ok(res(r, f1.id).status === 'ok' && near(r.stats.volume, 8000 - 8000 / 6, 1e-4), `20 mm on a 20 mm cube: ${r.stats.volume.toFixed(4)} ${res(r, f1.id).message || ''}`);
// refusals
const why = (part, id) => { const x = res(K.regenerate(part, M), id); return x.status === 'error' ? x.message : ''; };
f1.d = 25;
ok(/25 mm is longer than edge/.test(why(a, f1.id)), '25 mm: ' + why(a, f1.id));
ok(near(K.regenerate(a, M).stats.volume, 8000), 'and the part is left whole');
f1.d = 5; f1.corners = [];
ok(/at least one corner/.test(why(a, f1.id)), why(a, f1.id));
f1.corners = [{ faces: top.faces, at: top.at }];
f1.corners[0].faces = ['f2.end', 'f2.start', 'f2.side:' + 'none'];
ok(/no longer there/.test(why(a, f1.id)), why(a, f1.id));

// an inside step: an L-shaped block, the corner where the two step faces meet the end face
const L = prism([[0, 0], [20, 0], [20, 10], [10, 10], [10, 20], [0, 20]]);
r = K.regenerate(L, M);
const inside = add(L, [cornerAt(r, [10, 20, -10])]);
ok(/inside corner/.test(why(L, inside.id)), 'inside step: ' + why(L, inside.id));
ok(/inside corner/.test(why(L, inside.id)) && C.cornerShape(bodyOf(r), C.cornerNear(C.cornerPoints(r.edges), [10, 0, -10], 1e-4)).error === 'concave', 'the other end of the step too');
ok(!C.cornerShape(bodyOf(r), C.cornerNear(C.cornerPoints(r.edges), [0, 20, 0], 1e-4)).error, 'an outside corner of the same block is taken');

// a curved edge at the point: a half round
const round = P.newPart('Round'), sk = S.newSketch();
const p0 = S.addPoint(sk, -10, 0), p1 = S.addPoint(sk, 10, 0), pc = S.addPoint(sk, 0, 0);
S.addLine(sk, p0, p1); S.addArc(sk, pc, p1, p0);
const s1 = P.addFeature(round, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
P.addFeature(round, 'extrude', { sketch: s1.id, depth: 10 });
r = K.regenerate(round, M);
const cv = C.cornerNear(C.cornerPoints(r.edges), [10, 10, 0], 1e-3);
ok(cv && C.cornerShape(bodyOf(r), cv).error === 'curved', `a corner with a curved edge is refused (${cv && C.cornerShape(bodyOf(r), cv).error})`);
// four edges at one point: a pyramid tip
const tip = { faces: [], edges: [0, 1, 2, 3].map((i) => ({ type: 'line', faces: ['s' + i, 's' + ((i + 1) % 4)], key: 'k' + i, a: [0, 0, 10], b: [i, 1, 0] })) };
ok(C.cornerShape(tip, C.cornerPoints(tip.edges)[0]).error === 'count', 'four edges at a point are refused');

// the file, a parameter, the script
f1.corners = [top];
const text = P.toJSON(b), j = JSON.parse(text);
const back = P.readPart(text).features.at(-1);
ok(j.version === 102 && back.mode === 'corner' && back.three === true && back.d3 === 7 && back.corners.length === 1 && back.corners[0].faces.length === 3, `saved as version ${j.version} and read back`);
ok(JSON.parse(P.toJSON(cube())).version < 102, 'a part without it keeps its old version');
const refused = (change) => { const x = JSON.parse(text); Object.assign(x.features.at(-1), change); try { P.readPart(x); return ''; } catch (e) { return e.message; } };
ok(/corner/.test(refused({ corners: [{ faces: ['f2.end'] }] })) && /second distance/.test(refused({ d3: 0 })), 'a bad corner reference and a bad third distance are refused');
ok(P.dependsOn(back).has ? P.dependsOn(back).has('f2') : [...P.dependsOn(back)].includes('f2'), 'the chamfer depends on the extrude');
b.params = PR.emptyParams();
ok(PR.setVar(b.params, 'cut', '4').ok && PR.setLink(b.params, PP.partAdapter, b, f3.id + '.d3', 'cut').ok, 'a parameter drives the third distance');
PP.applyPartParams(b);
ok(f3.d3 === 4 && near(K.regenerate(b, M).stats.volume, 12000 - 3 * 5 * 4 / 6), 'and the part follows');
const made = SC.scriptToPart(SC.partToScript(b).text), part2 = made.part || made;
const g2 = part2.features?.at(-1);
ok(g2?.mode === 'corner' && g2.three === true && g2.corners?.length === 1, 'script round trip' + (g2 ? '' : ': ' + JSON.stringify(made.errors || made).slice(0, 300)));
if (g2) { PP.applyPartParams(part2); ok(near(K.regenerate(part2, M).stats.volume, K.regenerate(b, M).stats.volume), 'the script builds the same part'); }

// MW.1623: the corner where three or more chamfered edges meet, mitred or flat
{
  const DF = await import(DEV + 'design-features.js');
  const box = (n = 30) => prism([[0, 0], [n, 0], [n, n], [0, n]], n);
  const refsAt = (r, p, pick = () => true) => C.cornerNear(C.cornerPoints(r.edges), p, 1e-4).ends.filter(pick).map((x) => ({ faces: [...x.e.faces], at: [0, 1, 2].map((k) => (x.e.a[k] + x.e.b[k]) / 2) }));
  const run = (part, more, edges) => { const f = P.addFeature(part, 'chamfer', { edges, d: 3, ...more }); const r = K.regenerate(part, M); return { f, r, q: r.results.get(f.id) }; };
  const make = (more, at = [0, 30, 0]) => { const part = box(); const r = K.regenerate(part, M); return run(part, more, refsAt(r, at)); };
  const corners = (x) => x.r.faces.filter((y) => y.name?.startsWith(x.f.id + '.corner:'));
  for (const [label, more] of [['equal', {}], ['two', { mode: 'two', d: 2, d2: 4 }], ['angle', { mode: 'angle', angle: 30 }]]) {
    const none = make(more), mit = make({ ...more, cornerCut: 'miter' }), flat = make({ ...more, cornerCut: 'flat' });
    ok(none.q.status === 'ok' && mit.q.status === 'ok' && flat.q.status === 'ok', `${label}: all build (${flat.q.message || ''})`);
    ok(near(none.r.stats.volume, mit.r.stats.volume) && flat.r.stats.volume < mit.r.stats.volume, `${label}: absent = mitred ${mit.r.stats.volume.toFixed(4)}, flat ${flat.r.stats.volume.toFixed(4)}`);
    const c = corners(flat);
    ok(c.length === 1 && c[0].type === 'plane' && corners(mit).length === 0 && flat.q.cornerMeets === 1, `${label}: one flat corner face, area ${c[0]?.area?.toFixed(4)}`);
  }
  const mit = make({ cornerCut: 'miter' }), flat = make({ cornerCut: 'flat' });
  ok(near(mit.r.stats.volume - flat.r.stats.volume, 2.25, 1e-3), `the flat corner takes d³/12 more: ${(mit.r.stats.volume - flat.r.stats.volume).toFixed(5)}`);
  const c = corners(flat)[0];
  ok(c && near(c.area, Math.sqrt(3) / 4 * 18, 1e-3), 'the triangle through (3,3,0), (3,0,3), (0,3,3): area ' + c?.area);
  ok(flat.q.warning === undefined && !!make({}).q.warning, 'the mitre warning only where no choice was made: ' + flat.q.warning);
  // one edge only, and two edges: no corner
  const one = box(); let r = K.regenerate(one, M);
  const o = run(one, { cornerCut: 'flat' }, refsAt(r, [0, 30, 0]).slice(0, 2));
  ok(o.q.status === 'ok' && !o.q.cornerMeets && corners(o).length === 0, 'two edges: no corner face');
  // all twelve edges: eight corner faces
  const all = box(); r = K.regenerate(all, M);
  const every = r.edges.map((e) => ({ faces: [...e.faces], at: [0, 1, 2].map((k) => (e.a[k] + e.b[k]) / 2) }));
  const t12 = run(all, { cornerCut: 'flat' }, every);
  ok(t12.q.status === 'ok' && corners(t12).length === 8 && t12.q.cornerMeets === 8, `twelve edges: ${corners(t12).length} corner faces (${t12.q.message || ''})`);
  // four edges at a pyramid tip (an extrude with draft would be one way; here an octagonal-free square pyramid from a revolve with 4 steps is not at hand)
  const C4 = await import(DEV + 'corner-meet.js');
  const tip = [0, 0, 10], feet = [[5, 0, 0], [0, 5, 0], [-5, 0, 0], [0, -5.5, 0]];
  const worked = new Map(feet.map((p, i) => [i, { sides: [{ face: 's' + i, u: V.norm(V.sub(V.mul(V.add(feet[(i + 1) % 4], tip), 0.5), V.mul(V.add(p, tip), 0.5))), w: 1 }, { face: 's' + ((i + 3) % 4), u: V.norm(V.sub(feet[(i + 3) % 4], p)), w: 1 }] }]));
  ok(C4.cornerMeets({ edges: feet.map((p) => ({ a: tip, b: p })) }, worked).length === 1, 'four edges at a tip are one corner');
  // an inside edge among outside ones at one point: refused in words, nothing built
  const L = prism([[0, 0], [30, 0], [30, 15], [15, 15], [15, 30], [0, 30]], 10); r = K.regenerate(L, M);
  const v0 = r.stats.volume;
  const at = C.cornerPoints(r.edges).find((v) => Math.abs(v.p[0] - 15) < 1e-6 && Math.abs(v.p[2] + 15) < 1e-6 && Math.abs(v.p[1] - 10) < 1e-6);
  const mixed = run(L, { d: 2, cornerCut: 'flat' }, refsAt(r, at.p));
  ok(mixed.q.status === 'error' && /inside and outside/.test(mixed.q.message) && near(mixed.r.stats.volume, v0), 'mixed corner refused: ' + mixed.q.message);
  // the file: a version only when the field is there, read back, bad value refused
  const j = JSON.parse(P.toJSON(flat.r && (() => { const p = box(); const rr = K.regenerate(p, M); run(p, { cornerCut: 'flat' }, refsAt(rr, [0, 30, 0])); return p; })()));
  ok(j.version === 233 && P.readPart(JSON.stringify(j)).features.at(-1).cornerCut === 'flat', 'saved as version ' + j.version + ' and read back');
  const plain = box(); const rp = K.regenerate(plain, M); run(plain, {}, refsAt(rp, [0, 30, 0]));
  ok(JSON.parse(P.toJSON(plain)).version < j.version && !('cornerCut' in JSON.parse(P.toJSON(plain)).features.at(-1)), 'a chamfer without the choice keeps its old version');
  let bad = ''; try { const x = structuredClone(j); x.features.at(-1).cornerCut = 'round'; P.readPart(JSON.stringify(x)); } catch (e) { bad = e.message; }
  ok(/chamfer/.test(bad), 'a bad value is refused: ' + bad);
  const p5 = box(); const r5 = K.regenerate(p5, M); run(p5, { cornerCut: 'flat' }, refsAt(r5, [0, 30, 0]));
  const s5 = SC.partToScript(p5).text, m5 = SC.scriptToPart(s5), q5 = m5.part || m5;
  ok(q5.features?.at(-1).cornerCut === 'flat' && near(K.regenerate(q5, M).stats.volume, K.regenerate(p5, M).stats.volume), 'script round trip keeps cornerCut');
}

{ // MW.1623: a real four-edge tip (a box whose four top edges are chamfered until they meet), and an inside corner
  const mid = (e) => ({ faces: [...e.faces], at: [0, 1, 2].map((k) => (e.a[k] + e.b[k]) / 2) });
  const p = prism([[0, 0], [20, 0], [20, 20], [0, 20]], 20); let r = K.regenerate(p, M);
  P.addFeature(p, 'chamfer', { edges: r.edges.filter((e) => near(e.a[1], 20) && near(e.b[1], 20)).map(mid), d: 10 }); r = K.regenerate(p, M);
  const tip = C.cornerPoints(r.edges).find((v) => v.ends.length === 4 && near(v.p[1], 20));
  ok(!!tip, 'the box has a four-edge tip');
  if (tip) {
    const v0 = r.stats.volume, g = P.addFeature(p, 'chamfer', { edges: tip.ends.map((x) => mid(x.e)), d: 2, cornerCut: 'flat' }); r = K.regenerate(p, M);
    const q = r.results.get(g.id), c = r.faces.filter((x) => x.name?.startsWith(g.id + '.corner:'));
    ok(q.status === 'ok' && c.length === 1 && c[0].type === 'plane' && r.stats.volume < v0, `four edges, Flat: one face (${c.length}), ${r.stats.volume.toFixed(3)} mm³ ${q.message || ''}`);
  }
  const b = prism([[0, 0], [30, 0], [30, 30], [0, 30]], 30); r = K.regenerate(b, M);
  const sk = S.newSketch(); S.addRect(sk, [5, 5], [25, 25]);
  const sf = P.addFeature(b, 'sketch', { plane: { kind: 'face', feature: b.features[1].id, face: 'end' }, sketch: sk });
  P.addFeature(b, 'extrude', { sketch: sf.id, depth: 10, op: 'cut' }); r = K.regenerate(b, M);
  const low = C.cornerPoints(r.edges).find((v) => near(v.p[1], 20) && v.ends.length === 3);
  const vol = {};
  for (const cut of ['miter', 'flat']) {
    const part = P.readPart(P.toJSON(b)), g = P.addFeature(part, 'chamfer', { edges: low.ends.map((x) => mid(x.e)), d: 3, cornerCut: cut }), out = K.regenerate(part, M);
    vol[cut] = out.stats.volume;
    ok(out.results.get(g.id).status === 'ok', `inside corner of a pocket, ${cut}: ${out.stats.volume.toFixed(3)} ${out.results.get(g.id).message || ''}`);
  }
  ok(near(vol.flat - vol.miter, 2.25, 1e-3), 'an inside corner is filled flat by the same d³/12: ' + (vol.flat - vol.miter).toFixed(5));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
