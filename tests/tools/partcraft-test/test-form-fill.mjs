#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// module: run by bin/test-partcraft.mjs
/**
 * test-form-fill.mjs — MW.1689: a form sheet on a loop of edges (formfill.js, formfill-mesh.js): loop finding and side
 * counts, the cage, the join (closed, volume), following the part on a rebuild, lost edges, sheet only, the file.
 * References are independent of the code under test: edge counts for closedness, volumes from the triangles and from
 * prism formulas, point-to-segment distances to the block's own corner points.
 *   node tools/partcraft-test/test-form-fill.mjs [--verbose]     (or runFormFillTests() from bin/test-partcraft.mjs)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');

export async function runFormFillTests({ ok, section, M = null }) {
  const I18N = await import(DEV + 'i18n.js');
  I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
  const P = await import(DEV + 'part.js'), K = await import(DEV + 'kernel.js'), FF = await import(DEV + 'formfill.js'), S = await import(DEV + 'sketch.js'), V = await import(DEV + 'vec.js');
  if (!M) { const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js')); M = await Module(); M.setup(); }
  const build = (part) => K.regenerate(part, M);
  const pt = (m, i) => [m.positions[i * 3], m.positions[i * 3 + 1], m.positions[i * 3 + 2]];
  // edges not used once each way (positions welded)
  const openEdges = (m) => {
    const id = new Map(), of = [];
    for (let i = 0; i < m.positions.length / 3; i++) { const k = pt(m, i).join(' '); if (!id.has(k)) id.set(k, id.size); of.push(id.get(k)); }
    const E = new Map();
    for (let t = 0; t < m.indices.length / 3; t++) for (let k = 0; k < 3; k++) { const a = of[m.indices[t * 3 + k]], b = of[m.indices[t * 3 + (k + 1) % 3]]; if (a === b) continue; const key = Math.min(a, b) + ',' + Math.max(a, b); E.set(key, (E.get(key) || 0) + (a < b ? 1 : -1)); }
    return [...E.values()].filter((v) => v !== 0).length;
  };
  const volume = (m) => { let v = 0; for (let t = 0; t < m.indices.length / 3; t++) { const [a, b, c] = [0, 1, 2].map((k) => pt(m, m.indices[t * 3 + k])); v += V.dot(a, V.cross(b, c)); } return v / 6; };
  const why = (r, f) => r.results.get(f.id)?.message || '';
  const good = (r) => [...r.results.values()].every((x) => x.status === 'ok');

  // a prism: polygon (x, y) extruded along the sketch's normal
  const prism = (poly, depth = 20) => {
    const part = P.newPart(), sk = S.newSketch();
    const ids = poly.map(([x, y]) => S.addPoint(sk, x, y));
    ids.forEach((a, i) => S.addLine(sk, a.id ?? a, ids[(i + 1) % ids.length].id ?? ids[(i + 1) % ids.length]));
    const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
    const e = P.addFeature(part, 'extrude', { sketch: s.id, depth });
    return { part, s, e, sk };
  };
  const rect = (w, d) => [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
  const regular = (n, r) => Array.from({ length: n }, (_, i) => [r * Math.cos(2 * Math.PI * i / n), r * Math.sin(2 * Math.PI * i / n)]);
  const faceNamed = (r, name) => r.faces.findIndex((f) => f.name === name);
  const topFace = (r, e) => faceNamed(r, e.id + '.end');
  const edgesOf = (r, i) => r.edges.map((e, k) => (e.faces.includes(r.faces[i].name) ? k : -1)).filter((k) => k >= 0);
  const fill = (part, r, spec, opts) => { const p = FF.planFill(r, spec, opts); const f = P.addFeature(part, 'formfill', p.props); return { f, ...p }; };
  const refused = (fn) => { try { fn(); return ''; } catch (e) { return e.message; } };
  const up = (r, i) => r.faces[i].n;
  // raise every inside point of the cage by h along n
  const raise = (f, n, h) => { const held = new Set(f.hold.map((x) => x[0])); f.cage = { ...f.cage, verts: f.cage.verts.map((p, v) => (held.has(v) ? p : V.add(p, V.mul(n, h)))) }; };

  section('MW.1689 (a): the four edges of a block’s top face, raised and replaced');
  let block;
  {
    const { part, e, sk, s } = prism(rect(80, 50), 20);
    let r = build(part);
    const top = topFace(r, e), n = up(r, top), v0 = r.stats.volume;
    ok(Math.abs(v0 - 80 * 50 * 20) < 1, `block ${v0}`);
    const { f, props } = fill(part, r, { edges: edgesOf(r, top) }, { per: [2, 2] });
    ok(props.sides === 4 && props.rim.length === 4, `4 sides from 4 edges`);
    r = build(part);
    ok(good(r) && openEdges(r.mesh) === 0 && Math.abs(r.stats.volume - v0) < 0.5, `flat sheet: one closed solid, volume ${r.stats.volume.toFixed(2)} (block ${v0}) ${why(r, f)}`);
    raise(f, n, 6);
    r = build(part);
    const gain = r.stats.volume - v0;
    ok(good(r) && r.stats.bodies === 1 && openEdges(r.mesh) === 0 && gain > 1000, `raised: one closed solid, ${gain.toFixed(1)} mm³ added ${why(r, f)}`);
    ok(Math.abs(volume(r.mesh) - r.stats.volume) < 1e-3 * r.stats.volume, 'kernel volume matches the triangles');
    // the volume under the sheet, from the triangles of the sheet's own faces down to the old face plane
    const top0 = V.dot(r.faces.length ? pt(r.mesh, 0) : [0, 0, 0], n);
    const h0 = 20; let under = 0;
    for (let t = 0; t < r.mesh.indices.length / 3; t++) {
      const fc = r.faces[r.mesh.triFace[t]];
      if (!fc.name.startsWith(f.id + '.')) continue;
      const [a, b, c] = [0, 1, 2].map((k) => pt(r.mesh, r.mesh.indices[t * 3 + k]));
      const flat = V.dot(V.cross(V.sub(b, a), V.sub(c, a)), n) / 2;
      under += flat * ([a, b, c].reduce((x, p) => x + V.dot(p, n), 0) / 3 - h0);
    }
    ok(Math.abs(gain - under) < 0.01 * under, `added volume ${gain.toFixed(1)} against the volume under the sheet ${under.toFixed(1)}`);
    // the rim of the sheet lies on the old edges
    const corners = [];
    for (const [x, y] of rect(80, 50)) for (let i = 0; i < r.mesh.positions.length / 3; i++) { const p = pt(r.mesh, i); if (Math.abs(V.dot(p, n) - 20) < 1e-3) { corners.push(p); break; } }
    let off = 0, count = 0;
    for (const ed of r.edges.map((x, k) => [x, k]).filter(([x]) => x.faces.filter((nm) => nm.startsWith(f.id + '.')).length === 1)) {
      for (let s2 = 0; s2 < r.mesh.segEdge.length; s2++) if (r.mesh.segEdge[s2] === ed[1]) for (const j of [0, 1]) {
        const p = [0, 1, 2].map((k) => r.mesh.edgeSegs[s2 * 6 + j * 3 + k]);
        const across = [p[0], p[1], p[2]];
        const lat = V.sub(across, V.mul(n, V.dot(across, n)));
        const xs = [0, 1, 2].filter((k) => Math.abs(n[k]) < 0.5);
        const d = Math.min(Math.abs(Math.abs(lat[xs[0]]) - 40), Math.abs(Math.abs(lat[xs[0]]) - 25), Math.abs(Math.abs(lat[xs[1]]) - 40), Math.abs(Math.abs(lat[xs[1]]) - 25));
        off = Math.max(off, d, Math.abs(V.dot(p, n) - 20)); count++;
      }
    }
    ok(count > 20 && off < 0.05, `sheet rim on the old edges: ${count} points, largest ${off.toExponential(1)} mm`);
    block = { part, e, f, s, sk, n, gain };
  }

  section('MW.1689 (f): the block grows from 80 to 100');
  {
    const { part, f, sk, n, e } = block;
    for (const p of sk.entities.filter((q) => q.type === 'point')) p.x *= 1.25;
    const s = part.features.find((g) => g.type === 'sketch');
    for (const p of s.sketch.entities.filter((q) => q.type === 'point')) p.x = Math.sign(p.x) * 50;
    const r = build(part);
    ok(good(r) && openEdges(r.mesh) === 0, 'rebuilds closed ' + why(r, f));
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < r.mesh.positions.length / 3; i++) { lo = Math.min(lo, r.mesh.positions[i * 3]); hi = Math.max(hi, r.mesh.positions[i * 3]); }
    ok(Math.abs(hi - lo - 100) < 1e-3, `sheet rim on the new edges (width ${(hi - lo).toFixed(3)})`);
    const info = r.results.get(f.id).formfill, held = new Set(f.hold.map((x) => x[0]));
    const heights = info.cage.verts.map((p, v) => (held.has(v) ? 0 : V.dot(p, n) - 20)).filter((h) => h);
    ok(heights.length && heights.every((h) => Math.abs(h - 6) < 1e-6), `inside points still 6 mm above the old face plane (${heights.map((h) => h.toFixed(4)).join(', ')})`);
  }

  section('MW.1689 (g): an edge of the loop goes away');
  {
    const { part, f, e } = block;
    const before = build(part);
    f.rim[0] = { faces: ['f9.end', 'f9.side:1'], at: [0, 0, 0] };
    const r = build(part);
    ok(r.results.get(f.id).status === 'error' && /gone/.test(why(r, f)), 'red step with the reason: ' + why(r, f));
    ok(Math.abs(r.stats.volume - 100 * 50 * 20) < 1 && openEdges(r.mesh) === 0, `the body before is passed on (${r.stats.volume.toFixed(1)})`);
  }

  section('MW.1689 (b): 3, 6 and 8 sides; 9 refused');
  for (const [n, tri] of [[3, [[0, 0], [60, 0], [0, 40]]], [6, regular(6, 30)], [8, regular(8, 30)]]) {
    for (const per of [1, 2]) {
      const { part, e } = prism(tri, 20);
      let r = build(part);
      const v0 = r.stats.volume, top = topFace(r, e), nn = up(r, top);
      const { f, props } = fill(part, r, { face: top }, { per: [per, per] });
      ok(props.sides === n, `${n} sides found (${props.sides})`);
      raise(f, nn, 4);
      r = build(part);
      ok(good(r) && r.stats.bodies === 1 && openEdges(r.mesh) === 0 && r.stats.volume > v0 + 100, `${n} sides, ${per} points: one closed solid, +${(r.stats.volume - v0).toFixed(1)} ${why(r, f)}`);
    }
  }
  {
    const { part, e } = prism(regular(9, 30), 20);
    const r = build(part);
    const msg = refused(() => FF.planFill(r, { face: topFace(r, e) }));
    ok(/9 sides/.test(msg), '9 sides refused: ' + msg);
    const two = refused(() => FF.planFill(r, { edges: edgesOf(r, topFace(r, e)).slice(0, 2) }));
    ok(/close/.test(two), 'an open chain refused: ' + two);
  }

  section('MW.1689 (c): a round blind hole, its mouth picked');
  {
    const { part, e } = prism(rect(80, 50), 20);
    let r = build(part);
    const v0 = r.stats.volume, top = topFace(r, e);
    const sk = S.newSketch(); S.addCircle(sk, [0, 0], 10);
    const s = P.addFeature(part, 'sketch', { plane: P.faceRefOf?.(r, top) ?? { kind: 'fixed', o: V.mul(up(r, top), 20), n: up(r, top) }, sketch: sk });
    P.addFeature(part, 'extrude', { sketch: s.id, depth: 12, op: 'cut', flip: true });
    r = build(part);
    ok(r.stats.volume < v0 - 1000, `hole cut: ${r.stats.volume.toFixed(1)} ${[...r.results.values()].map((x) => x.message || '').join('')}`);
    const mouth = r.edges.map((x, k) => [x, k]).filter(([x]) => x.faces.includes(r.faces[topFace(r, e)].name) && x.type === 'circle').map(([, k]) => k);
    ok(mouth.length === 1, 'one round mouth edge');
    const { f, props } = fill(part, r, { edges: mouth }, { per: [3, 3] });
    ok(props.sides === 4, 'split into four sides');
    r = build(part);
    ok(good(r) && r.stats.bodies === 1 && openEdges(r.mesh) === 0 && Math.abs(r.stats.volume - v0) < 0.002 * v0 && r.stats.genus === 0, `hole gone: volume ${r.stats.volume.toFixed(1)} against ${v0} ${why(r, f)}`);
  }

  section('MW.1689 (d): a pocket with a five-sided mouth, closed with a dented sheet; through hole refused');
  {
    const { part, e } = prism(rect(80, 50), 20);
    let r = build(part);
    const top = topFace(r, e), n = up(r, top), v0 = r.stats.volume;
    const sk = S.newSketch();
    const ids = regular(5, 15).map(([x, y]) => S.addPoint(sk, x, y));
    ids.forEach((a, i) => S.addLine(sk, a.id ?? a, ids[(i + 1) % 5].id ?? ids[(i + 1) % 5]));
    const s = P.addFeature(part, 'sketch', { plane: { kind: 'fixed', o: V.mul(n, 20), n }, sketch: sk });
    const cut = P.addFeature(part, 'extrude', { sketch: s.id, depth: 10, op: 'cut', flip: true });
    r = build(part);
    const t2 = topFace(r, e);
    const mouth = r.edges.map((x, k) => [x, k]).filter(([x]) => x.faces.includes(r.faces[t2].name) && x.faces.some((nm) => nm.startsWith(cut.id + '.'))).map(([, k]) => k);
    ok(mouth.length === 5, `five mouth edges (${mouth.length})`);
    const { f, props } = fill(part, r, { edges: mouth }, { per: [2, 2] });
    raise(f, n, -4);
    r = build(part);
    ok(props.sides === 5 && good(r) && r.stats.bodies === 1 && openEdges(r.mesh) === 0 && r.stats.volume > v0 - 3000 && r.stats.volume < v0 - 100, `one closed solid with a dent: ${r.stats.volume.toFixed(1)} of ${v0} ${why(r, f)}`);
    const thru = prism(rect(80, 50), 20);
    let r2 = build(thru.part);
    const tp = topFace(r2, thru.e), sk2 = S.newSketch(); S.addCircle(sk2, [0, 0], 10);
    const s3 = P.addFeature(thru.part, 'sketch', { plane: { kind: 'fixed', o: V.mul(up(r2, tp), 20), n: up(r2, tp) }, sketch: sk2 });
    P.addFeature(thru.part, 'extrude', { sketch: s3.id, depth: 40, op: 'cut', flip: true });
    r2 = build(thru.part);
    const m2 = r2.edges.map((x, k) => [x, k]).filter(([x]) => x.type === 'circle').map(([, k]) => k);
    const msg = refused(() => FF.planFill(r2, { edges: [m2[0]] }));
    ok(/cut the skin/.test(msg), 'through hole refused: ' + msg);
  }

  section('MW.1689 (e): the top face of a block with a rounded side edge');
  {
    const { part, e, s } = prism(rect(80, 50), 20);
    let r = build(part);
    const top0 = topFace(r, e);
    const sides = r.edges.filter((x) => x.type === 'line' && !x.faces.includes(r.faces[top0].name) && !x.faces.includes(e.id + '.start'));
    const fil = P.addFeature(part, 'fillet', { edges: [{ faces: sides[0].faces, at: sides[0].at }], r: 12 });
    r = build(part);
    const top = topFace(r, e), n = up(r, top), v0 = r.stats.volume;
    ok(good(r), 'fillet built ' + why(r, fil));
    const { f, props, found } = fill(part, r, { face: top }, { per: [6, 6] });
    ok(props.sides === 3, `outline of the face: ${props.sides} sides (the rounded corner runs on)`);
    raise(f, n, 3);
    r = build(part);
    const gap = r.results.get(f.id).formfill?.smoothRim;
    ok(good(r) && openEdges(r.mesh) === 0 && r.stats.volume > v0, `one closed solid ${why(r, f)}; smooth rim lay ${gap?.toFixed(3)} mm off before fitting`);
    let off = 0;
    for (let k = 0; k < r.edges.length; k++) if (r.edges[k].faces.filter((nm) => nm.startsWith(f.id + '.')).length === 1) for (let s2 = 0; s2 < r.mesh.segEdge.length; s2++) if (r.mesh.segEdge[s2] === k) for (const j of [0, 1]) off = Math.max(off, FF.loopDistance(found.loop, [0, 1, 2].map((c) => r.mesh.edgeSegs[s2 * 6 + j * 3 + c])));
    ok(off < 0.05, `finished rim within ${off.toExponential(1)} mm of the old edges`);
  }

  section('MW.1689 (h): sheet only, then Thicken');
  {
    const { part, e } = prism(rect(80, 50), 20);
    let r = build(part);
    const top = topFace(r, e);
    const { f } = fill(part, r, { face: top }, { mode: 'sheet' });
    r = build(part);
    ok(good(r) && r.sheets?.length === 1 && Math.abs(r.stats.volume - 80000) < 1, 'the body is as it was, one surface body ' + why(r, f));
    const th = P.addFeature(part, 'thicken', { sheet: f.id, t: 2, side: 'out', op: 'new' });
    r = build(part);
    ok(good(r) && !r.sheets?.length && openEdges(r.mesh) === 0 && Math.abs(r.stats.volume - 80000 - 8000) < 40, `thickened: ${r.stats.volume.toFixed(1)} ${why(r, th)}`);
  }

  section('MW.1689: the rim of a surface body');
  {
    const FM = await import(DEV + 'form.js');
    const part = P.newPart(), sheet = P.addFeature(part, 'form', { cage: FM.plane(2, 2, 60, 60), op: 'new' });
    let r = build(part);
    ok(r.sheets?.length === 1, 'an open form is a surface body');
    const p = FF.planFill(r, { sheet: r.sheets[0] }, { per: [2, 2] });
    ok(p.props.sides === 4, `its rim: ${p.props.sides} sides`);
    const f = P.addFeature(part, 'formfill', p.props);
    raise(f, [0, 0, 1], 15);
    raise(f, [0, 1, 0], 15);
    r = build(part);
    ok(good(r) && openEdges(r.mesh ?? { positions: [], indices: [] }) === 0 && r.stats?.volume > 100 && !r.sheets?.length, `the two close into a solid: ${r.stats?.volume?.toFixed(1)} ${why(r, f)}`);
  }

  section('MW.1689 (i): the file');
  {
    const { part, e } = prism(rect(80, 50), 20);
    let r = build(part);
    const { f } = fill(part, r, { edges: edgesOf(r, topFace(r, e)) }, { per: [3, 1] });
    raise(f, up(r, topFace(r, e)), 5);
    r = build(part);
    const text = P.toJSON(part), back = P.readPart(text);
    const g = back.features.find((x) => x.type === 'formfill');
    ok(g && g.rim.length === 4 && g.hold.length === f.hold.length && P.fileVersion(back) === 246, 'save and reopen keeps the step (file version 246)');
    const r2 = build(back);
    ok(good(r2) && Math.abs(r2.stats.volume - r.stats.volume) < 1e-3, `rebuilds the same (${r2.stats.volume.toFixed(2)})`);
    ok(P.dependents(part, e.id).every((x) => x.id !== f.id), 'deleting a step of the loop does not take the Form fill with it');
  }

  // ---------------------------------------------------------------- MW.1730: curved faces
  const FC = await import(DEV + 'formface.js');
  const front = { kind: 'base', name: 'front' };
  const sketched = (draw, feature) => {
    const part = P.newPart(), sk = S.newSketch(); draw(sk);
    const s = P.addFeature(part, 'sketch', { plane: front, sketch: sk });
    const e = P.addFeature(part, feature.type, { sketch: s.id, ...feature.props });
    return { part, e };
  };
  const loopOf = (sk, pts) => { const ids = pts.map(([x, y]) => S.addPoint(sk, x, y)); ids.forEach((a, i) => S.addLine(sk, a.id ?? a, ids[(i + 1) % ids.length].id ?? ids[(i + 1) % ids.length])); };
  const curvedFace = (r) => r.faces.map((f, i) => i).filter((i) => FC.isCurved(r, i)).sort((a, b) => r.faces[b].area - r.faces[a].area)[0];
  // the distance of the sheet's vertices from a surface given by formula
  const farthest = (r, f, dist) => { let w = 0; for (let t = 0; t < r.mesh.indices.length / 3; t++) if (r.faces[r.mesh.triFace[t]].name.startsWith(f.id + '.face:')) for (const k of [0, 1, 2]) w = Math.max(w, dist(pt(r.mesh, r.mesh.indices[t * 3 + k]))); return w; };
  const roundBlock = () => {
    const { part, e } = prism([[-30, -30], [30, -30], [30, 30], [-30, 30]], 60);
    let r = build(part);
    const edge = r.edges.find((x) => x.type === 'line' && x.faces.every((n) => n.startsWith(e.id + '.side')) && x.at[0] > 0 && x.at[1] > 0);
    const fil = P.addFeature(part, 'fillet', { edges: [{ faces: edge.faces, at: edge.at }], r: 20 });
    return { part, e, fil };
  };

  section('MW.1730 (a): a 90 degree fillet face, radius 20, length 60');
  {
    const { part, fil } = roundBlock();
    let r = build(part);
    const fi = r.faces.findIndex((x) => x.type === 'cylinder'), v0 = r.stats.volume;
    ok(FC.isCurved(r, fi) && !FC.isCurved(r, r.faces.findIndex((x) => x.type === 'plane')), 'the round is curved, a flat face is not');
    const p = FF.planFill(r, { face: fi }, { auto: true });
    ok(p.props.follow === 'face' && p.props.sides === 4 && p.left < 0.05, `cage follows the face, largest distance ${p.left.toFixed(4)} mm with ${p.per.join(' x ')} points`);
    const coarse = FF.planFill(r, { face: fi }, { per: [1, 1] });
    ok(coarse.left > p.left, `denser is closer (${coarse.left.toFixed(3)} with 1 x 1)`);
    const f = P.addFeature(part, 'formfill', p.props);
    r = build(part);
    // radius 20 round the axis (10, 10): the fillet of the corner (30, 30)
    const off = (R, c) => (q) => Math.abs(Math.hypot(q[0] - c, q[1] - c) - R);
    ok(good(r) && openEdges(r.mesh) === 0 && farthest(r, f, off(20, 10)) < 0.05 && Math.abs(r.stats.volume - v0) < 100, `unsculpted it lies on the round (${farthest(r, f, off(20, 10)).toFixed(4)} mm), closed, volume ${r.stats.volume.toFixed(0)} of ${v0.toFixed(0)}`);
    ok(P.fileVersion(part) >= 254, `file version ${P.fileVersion(part)}`);
    // one inner point out 3 mm
    const held = new Set(f.hold.map((h) => h[0]));
    const k = f.cage.verts.map((_, i) => i).find((i) => !held.has(i));
    const c = f.cage.verts[k], n = V.norm([c[0] - 10, c[1] - 10, 0]);
    f.cage.verts[k] = V.add(c, V.mul(n, 3));
    r = build(part);
    const bump = farthest(r, f, off(20, 10));
    ok(good(r) && openEdges(r.mesh) === 0 && bump > 0.8 && bump < 3.01 && r.stats.volume > v0 + 20, `a bump of ${bump.toFixed(2)} mm, joined without a gap`);
    fil.r = 30;
    r = build(part);
    const info = r.results.get(f.id).formfill;
    const bump2 = farthest(r, f, off(30, 0));
    ok(good(r) && openEdges(r.mesh) === 0 && Math.abs(bump2 - bump) < 0.25 * bump, `radius 30: the form follows, bump kept (${bump2.toFixed(2)} mm) ${why(r, f)}`);
    ok(info.start.length === info.cage.verts.length && Math.abs(Math.hypot(info.cage.verts[k][0] - info.start[k][0], info.cage.verts[k][1] - info.start[k][1], info.cage.verts[k][2] - info.start[k][2]) - 3) < 1e-6, 'the sculpt is 3 mm from the new start cage');
    const back = P.readPart(P.toJSON(part)), g = back.features.find((x) => x.type === 'formfill');
    const r2 = build(back);
    ok(g.follow === 'face' && g.start.length === f.start.length && Math.abs(r2.stats.volume - r.stats.volume) < 1e-3, `saved and reopened, the same solid (${r2.stats.volume.toFixed(2)})`);
    const bad = JSON.parse(P.toJSON(part)); bad.features.at(-1).start.pop();
    ok(/cage/.test(refused(() => P.readPart(JSON.stringify(bad)))), 'a file with a broken start cage is refused');
  }

  section('MW.1730 (b): cone patch, spherical cap, 200 degree half pipe, a face of triangles only');
  {
    const cone = sketched((sk) => { S.addLine(sk, [0, -10], [0, 60], { construction: true }); loopOf(sk, [[0, 0], [30, 0], [15, 40], [0, 40]]); }, { type: 'revolve', props: { angle: 90 } });
    const cap = sketched((sk) => {
      S.addLine(sk, [0, -10], [0, 60], { construction: true });
      const o = S.addPoint(sk, 0, 0), a = S.addPoint(sk, 30, 0), top = S.addPoint(sk, 0, 12), c = S.addPoint(sk, 0, -31.5);
      const id = (p) => p.id ?? p;
      S.addLine(sk, id(o), id(a)); S.addArc(sk, id(c), id(a), id(top)); S.addLine(sk, id(top), id(o));
    }, { type: 'revolve', props: { angle: 360 } });
    const deg = (d) => d * Math.PI / 180;
    const pipe = sketched((sk) => {
      const c = S.addPoint(sk, 0, 0), a = S.addPoint(sk, 20 * Math.cos(deg(-10)), 20 * Math.sin(deg(-10))), b = S.addPoint(sk, 20 * Math.cos(deg(190)), 20 * Math.sin(deg(190)));
      const id = (p) => p.id ?? p;
      S.addArc(sk, id(c), id(a), id(b)); S.addLine(sk, id(b), id(a));
    }, { type: 'extrude', props: { depth: 60 } });
    const free = sketched((sk) => {
      const pts = [[0, 0], [15, 6], [30, 2], [45, 9]].map(([x, y]) => S.addPoint(sk, x, y)), id = (p) => p.id ?? p;
      S.addSpline(sk, pts.map(id));
      const a = S.addPoint(sk, 45, -20), b = S.addPoint(sk, 0, -20);
      S.addLine(sk, id(pts[3]), id(a)); S.addLine(sk, id(a), id(b)); S.addLine(sk, id(b), id(pts[0]));
    }, { type: 'extrude', props: { depth: 30 } });
    for (const [name, { part }] of [['cone', cone], ['spherical cap', cap], ['half pipe', pipe], ['spline face', free]]) {
      let r = build(part);
      const fi = curvedFace(r);
      if (fi === undefined) { ok(false, name + ': no curved face built ' + [...r.results.values()].map((x) => x.message || '').join(' ')); continue; }
      const v0 = r.stats.volume;
      let p;
      try { p = FF.planFill(r, { face: fi }, { auto: true }); } catch (e) { ok(false, name + ': ' + e.message); continue; }
      const f = P.addFeature(part, 'formfill', p.props);
      r = build(part);
      const limit = 0.05;
      ok(p.left < limit && good(r) && openEdges(r.mesh) === 0 && Math.abs(r.stats.volume - v0) < 0.01 * v0, `${name}: ${p.props.sides} sides, ${p.per.join(' x ')} points, largest distance ${p.left.toFixed(3)} mm, closed, volume ${r.stats.volume?.toFixed(0)} of ${v0.toFixed(0)} ${why(r, f)}`);
    }
  }

  section('MW.1730 (c): whole cylinder refused; a flat face as before');
  {
    const cyl = sketched((sk) => { S.addCircle(sk, [0, 0], 15); }, { type: 'extrude', props: { depth: 30 } });
    let r = build(cyl.part);
    const msg = refused(() => FF.planFill(r, { face: curvedFace(r) }, { auto: true }));
    ok(/one outer border/.test(msg), 'whole cylinder: ' + msg);
    const { part, e } = prism(rect(80, 50), 20);
    r = build(part);
    const p = FF.planFill(r, { face: topFace(r, e) }, { auto: true, per: [2, 2] });
    ok(!p.props.follow && !p.props.start, 'a flat face makes the form as before');
    P.addFeature(part, 'formfill', p.props);
    ok(P.fileVersion(part) === 246, `file version stays 246 (${P.fileVersion(part)})`);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  let pass = 0, fail = 0;
  const verbose = process.argv.includes('--verbose');
  await runFormFillTests({ ok: (c, msg) => { if (c) { pass++; if (verbose) console.log('  ok ' + msg); } else { fail++; console.log('  FAIL ' + msg); } }, section: (s) => console.log(s) });
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
