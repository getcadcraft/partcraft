#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// module: run by bin/test-partcraft.mjs
/**
 * test-form-thicken.mjs — MW.1688: a finished Form on the default mesh kernel (form-mesh.js): solid and surface bodies,
 * face names, Thicken (outside, inside, both), Shell along the surface's normals, refusals, the file.
 * References are independent of the code under test: area × thickness, ray and point-distance measurements on the built
 * mesh, edge counts for closedness, outer minus inner volume.
 *   node tools/partcraft-test/test-form-thicken.mjs [--verbose]     (or runFormThickenTests() from bin/test-partcraft.mjs)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');

export async function runFormThickenTests({ ok, section, M = null }) {
  const I18N = await import(DEV + 'i18n.js');
  I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
  const FM = await import(DEV + 'form.js'), P = await import(DEV + 'part.js'), K = await import(DEV + 'kernel.js'), FMesh = await import(DEV + 'form-mesh.js'), S = await import(DEV + 'sketch.js'), V = await import(DEV + 'vec.js');
  if (!M) { const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js')); M = await Module(); M.setup(); }
  const tri = (m, t) => [0, 1, 2].map((k) => { const i = m.indices[t * 3 + k] * 3; return [m.positions[i], m.positions[i + 1], m.positions[i + 2]]; });
  const nt = (m) => m.indices.length / 3;
  const open = (m) => { const E = new Map(); for (let t = 0; t < nt(m); t++) for (let k = 0; k < 3; k++) { const a = m.indices[t * 3 + k], b = m.indices[t * 3 + (k + 1) % 3], key = a < b ? a + ',' + b : b + ',' + a; E.set(key, (E.get(key) || 0) + (a < b ? 1 : -1)); } return [...E.values()].filter((v) => v !== 0).length; };
  const area = (m) => { let s = 0; for (let t = 0; t < nt(m); t++) { const [a, b, c] = tri(m, t); s += V.len(V.cross(V.sub(b, a), V.sub(c, a))) / 2; } return s; };
  // ray o + s d against the mesh: the distances s > 0 where it meets it, sorted
  const hits = (m, o, d) => {
    const out = [];
    for (let t = 0; t < nt(m); t++) {
      const [a, b, c] = tri(m, t), e1 = V.sub(b, a), e2 = V.sub(c, a), p = V.cross(d, e2), det = V.dot(e1, p);
      if (Math.abs(det) < 1e-12) continue;
      const s = V.sub(o, a), u = V.dot(s, p) / det, q = V.cross(s, e1), v = V.dot(d, q) / det, w = V.dot(e2, q) / det;
      if (u >= -1e-9 && v >= -1e-9 && u + v <= 1 + 1e-9 && w > 1e-9) out.push(w);
    }
    return out.sort((x, y) => x - y).filter((x, i, l) => !i || x - l[i - 1] > 1e-6);
  };
  const dist = (p, a, b, c) => {   // point to triangle
    const ab = V.sub(b, a), ac = V.sub(c, a), ap = V.sub(p, a), n = V.cross(ab, ac), l = V.dot(n, n);
    const u = V.dot(V.cross(ap, ac), n) / l, v = V.dot(V.cross(ab, ap), n) / l;
    if (u >= 0 && v >= 0 && u + v <= 1) return Math.abs(V.dot(ap, n)) / Math.sqrt(l);
    const seg = (x, y) => { const d = V.sub(y, x), s = Math.max(0, Math.min(1, V.dot(V.sub(p, x), d) / V.dot(d, d))); return V.len(V.sub(p, V.add(x, V.mul(d, s)))); };
    return Math.min(seg(a, b), seg(b, c), seg(c, a));
  };
  const near = (p, m) => { let d = Infinity; for (let t = 0; t < nt(m); t++) d = Math.min(d, dist(p, ...tri(m, t))); return d; };
  const build = (part) => K.regenerate(part, M);
  const res = (r, f) => r.results.get(f.id);
  const good = (r) => [...r.results.values()].every((x) => x.status === 'ok');
  const times = [];
  const timed = (part, what) => { const t0 = performance.now(); const r = build(part); times.push(`${what}: ${r.stats?.tris ?? 0} triangles, ${(performance.now() - t0).toFixed(0)} ms`); return r; };

  section('MW.1688: a closed form is a solid body');
  {
    const cage = FM.box(2, 2, 2, 100, 100, 100);
    const part = P.newPart(), f = P.addFeature(part, 'form', { cage, op: 'new' });
    const vols = [];
    for (const level of [1, 2, 3]) { f.level = level; const r = timed(part, 'box cage level ' + level); vols.push(r.stats.volume); ok(good(r) && r.stats.bodies === 1 && open(r.mesh) === 0 && r.stats.volume > 0, `level ${level}: one closed body, volume ${r.stats.volume.toFixed(1)}`); }
    const d1 = Math.abs(vols[1] - vols[0]), d2 = Math.abs(vols[2] - vols[1]);
    ok(d2 < d1, `the volume settles as the fineness rises (differences ${d1.toFixed(1)}, ${d2.toFixed(1)})`);
    f.level = null;
    let r = build(part);
    ok(Math.abs(r.stats.volume - vols[2]) <= 0.01 * vols[2], 'the automatic level is within 1 % of the finest');
    ok(r.faces.filter((x) => /^f1\.face:\d+$/.test(x.name)).length === cage.faces.length, `one named face for each of the ${cage.faces.length} cage faces`);
    const before = r.stats.bbox.max[1];
    // a hole after the form stays after an edit of the cage
    const sk = S.newSketch(); S.addPoint(sk, 0, 0);
    const s = P.addFeature(part, 'sketch', { sketch: sk, plane: { kind: 'fixed', o: [0, 80, 0], n: [0, 1, 0] } });
    const h = P.addFeature(part, 'hole', { sketch: s.id, d: 10, through: true });
    r = build(part);
    const holed = r.stats.volume;
    ok(good(r) && holed < vols[2] - 1000, `a hole through the form body (${res(r, h).status} ${res(r, h).message || ''}), volume ${holed.toFixed(1)}`);
    const top = cage.verts.map((p, i) => [p, i]).filter(([p]) => p[1] === 50).map(([, i]) => i);
    f.cage = FM.move(cage, { verts: top }, [0, 20, 0]);
    r = build(part);
    ok(good(r) && r.stats.bbox.max[1] > before + 10 && r.stats.volume > holed + 1000 && r.stats.genus === 1, `moving the top points: the box grows to y ${r.stats.bbox.max[1].toFixed(2)} and the hole is still there`);
    f.cage = cage;
    const cut = P.addFeature(part, 'fillet', { edges: [], r: 2 });
    r = build(part);
    ok(res(r, cut).status !== 'ok' && !!res(r, cut).message, 'a fillet with nothing it can do says so: ' + res(r, cut).message);
    part.features.pop();
    const text = P.toJSON(part);
    ok(JSON.parse(text).version === 244 && P.readPart(text).features[0].cage.faces.length === cage.faces.length, 'file version 244, read back');
    // face ids are kept when another face is deleted
    const ids = FMesh.carryFaceIds(cage, undefined, FM.deleteFaces(cage, [0]));
    ok(ids.join() === cage.faces.map((_, i) => i).slice(1).join(), 'deleting cage face 0 leaves the other faces their ids');
    ok(FMesh.carryFaceIds(cage, undefined, FM.move(cage, { verts: top }, [0, 5, 0])).every((v, i) => v === i), 'moving points keeps every id');
  }

  section('MW.1688: later steps on a form body: cut, join, pattern, mirror, fillet');
  {
    const part = P.newPart(), f = P.addFeature(part, 'form', { cage: FM.box(2, 2, 2, 100, 100, 100), op: 'new' });
    const sketch = (make) => { const sk = S.newSketch(); make(sk); return P.addFeature(part, 'sketch', { sketch: sk, plane: { kind: 'base', name: 'top' } }); };
    let r = build(part), v = r.stats.volume;
    const step = (type, props, what, test) => { const g = P.addFeature(part, type, props); r = build(part); ok(res(r, g).status === 'ok' && open(r.mesh) === 0 && test(r.stats.volume, v), `${what}: ${res(r, g).status} ${res(r, g).message || ''} volume ${r.stats.volume.toFixed(0)} (was ${v.toFixed(0)})`); v = r.stats.volume; return g; };
    const cs = sketch((sk) => S.addRect(sk, [30, -10], [60, 10]));
    const cut = step('extrude', { sketch: cs.id, depth: 60, op: 'cut' }, 'a cut extrude', (now, was) => now < was - 100);
    const as = sketch((sk) => S.addRect(sk, [-5, -5], [5, 5]));
    step('extrude', { sketch: as.id, depth: 80, op: 'add' }, 'a joined boss', (now, was) => now > was + 100);
    step('lpattern', { seeds: [cut.id], reverse: true, spacing: 90, count: 2 }, 'a linear pattern of the cut', (now, was) => now < was - 100);
    step('mirror', { seeds: [cut.id], plane: { kind: 'base', name: 'front' } }, 'a mirror of the cut', (now, was) => now <= was + 1e-6);
    const e = r.edges.find((x) => x.faces.every((n) => n.startsWith(f.id + '.face:')));
    const fl = P.addFeature(part, 'fillet', { edges: [{ faces: [...e.faces], at: [...e.at] }], r: 3 });
    r = build(part);
    ok(res(r, fl).status === 'ok' || (res(r, fl).status === 'error' && res(r, fl).message.length > 20), `a fillet on an edge between two form faces is built or refused in words: ${res(r, fl).status} ${res(r, fl).message || ''}`);
    // an opened face is found again after points moved
    const p2 = P.newPart(), g = P.addFeature(p2, 'form', { cage: FM.sphere(2, 40), op: 'new' });
    r = build(p2);
    const face = r.faces.find((x) => x.name === g.id + '.face:5');
    const sh = P.addFeature(p2, 'shell', { faces: [{ name: face.name, at: [...face.at] }], t: 1.5 });
    const cage = g.cage;
    g.cage = FM.scale(cage, { verts: cage.verts.map((_, i) => i) }, [0, 0, 0], 1.2);
    r = build(p2);
    ok(res(r, sh).status === 'ok' && r.stats.bbox.max[0] > 45 && r.faces.some((x) => x.name === g.id + '.face:5~' + sh.id) === false && !r.faces.some((x) => x.name === g.id + '.face:5'), `after the cage is edited the same cage face is still open: ${res(r, sh).status} ${res(r, sh).message || ''}`);
  }

  section('MW.1688: an open form is a surface; Thicken');
  {
    const cage = FM.plane(4, 4, 100, 60);
    cage.verts = cage.verts.map(([x, y, z]) => [x, y + 10 * Math.max(0, 1 - (x / 50) ** 2) * Math.max(0, 1 - (z / 30) ** 2), z]);
    const part = P.newPart(), f = P.addFeature(part, 'form', { cage, op: 'new' });
    let r = build(part);
    const sheet = r.sheets?.[0];
    ok(good(r) && !r.mesh && r.sheets.length === 1, 'an open cage: a surface body, no solid');
    const A = area(sheet);
    const sh = P.addFeature(part, 'shell', { faces: [], t: 1 });
    r = build(part);
    ok(res(r, sh).status === 'error' && /surface, not a solid/.test(res(r, sh).message), 'Shell refuses a surface in words: ' + res(r, sh).message);
    part.features.pop();
    const th = P.addFeature(part, 'thicken', { sheet: f.id, t: 2, side: 'out', op: 'new' });
    const up = tri(sheet, 0); let n0 = V.norm(V.cross(V.sub(up[1], up[0]), V.sub(up[2], up[0])));
    for (const side of ['out', 'in', 'both']) {
      th.side = side;
      r = timed(part, 'bulged plane thickened ' + side);
      const m = r.mesh;
      // signed distance of sample points of the surface's inner part to each skin of the wall, along its normal
      const d = [];
      for (let t = 0; t < nt(sheet); t += Math.ceil(nt(sheet) / 40)) {
        const q = tri(sheet, t), c = V.mul(V.add(V.add(q[0], q[1]), q[2]), 1 / 3), n = V.norm(V.cross(V.sub(q[1], q[0]), V.sub(q[2], q[0])));
        if (Math.abs(c[0]) > 45 || Math.abs(c[2]) > 25) continue;
        const o = V.sub(c, V.mul(n, 3)), w = hits(m, o, n).map((x) => x - 3).filter((x) => Math.abs(x) < 2.6);
        d.push([w[0], w[w.length - 1]]);
      }
      const [lo, hi] = side === 'out' ? [0, 2] : side === 'in' ? [-2, 0] : [-1, 1];
      const worst = Math.max(...d.map(([a, b]) => Math.max(Math.abs(a - lo), Math.abs(b - hi))));
      ok(good(r) && open(m) === 0 && r.stats.bodies === 1 && !r.sheets && Math.abs(r.stats.volume - 2 * A) <= 0.02 * 2 * A, `thicken 2 ${side}: one closed solid, volume ${r.stats.volume.toFixed(1)} = area ${A.toFixed(1)} × 2 within 2 %`);
      ok(worst < 0.05, `thicken 2 ${side}: the two skins lie at ${lo} and ${hi} mm from the surface at ${d.length} points (worst ${worst.toExponential(1)})`);
    }
    ok(n0[1] > 0, 'outside is +Y for a plane cage');
    ok(r.faces.some((x) => x.name.startsWith(th.id + '.side:')) && r.faces.some((x) => x.name.startsWith('f1.face:0~' + th.id)), 'side walls and the offset faces are named');
    th.t = 0;
    r = build(part);
    ok(res(r, th).status === 'error' && /more than 0/.test(res(r, th).message), 'thickness 0 refused: ' + res(r, th).message);
  }

  section('MW.1688: refusals');
  {
    // a half cylinder of radius 20, its cage faces turned outward
    const cage = FM.plane(2, 8, 100, 40);
    cage.verts = cage.verts.map(([x, , z]) => { const a = x / 50 * Math.PI / 2; return [20 * Math.sin(a), 20 * Math.cos(a), z]; });
    const part = P.newPart(), f = P.addFeature(part, 'form', { cage, op: 'new' });
    const th = P.addFeature(part, 'thicken', { sheet: f.id, t: 30, side: 'in', op: 'new' });
    let r = build(part);
    ok(res(r, th).status === 'error' && /radius of about/.test(res(r, th).message) && res(r, th).info?.spot?.length === 3 && !r.mesh && r.sheets.length === 1, 'thicken 30 inside a 20 mm bend refused, with the place: ' + res(r, th).message);
    th.side = 'out';
    r = build(part);
    ok(good(r) && open(r.mesh) === 0, 'the other side of the same bend takes 30 mm');
    // a cage pushed through itself
    const bad = FM.box(2, 2, 2, 100, 100, 100);
    const i = bad.verts.findIndex((p) => p[0] === 0 && p[1] === 50 && p[2] === 0);
    bad.verts[i] = [0, -250, 0];
    const p2 = P.newPart(), g = P.addFeature(p2, 'form', { cage: bad, op: 'new' });
    r = build(p2);
    ok(res(r, g).status === 'error' && /crosses itself/.test(res(r, g).message), 'a cage that crosses itself: ' + res(r, g).message);
  }

  section('MW.1688: Shell of a closed form');
  {
    const cage = FM.sphere(2, 40);
    const part = P.newPart(), f = P.addFeature(part, 'form', { cage, op: 'new' });
    let r = build(part);
    const outer = r.mesh, Vo = r.stats.volume, face = r.faces.find((x) => x.name === 'f1.face:0');
    const sh = P.addFeature(part, 'shell', { faces: [{ name: face.name, at: [...face.at] }], t: 1.5 });
    r = timed(part, 'quadball shelled, one face open');
    ok(good(r) && open(r.mesh) === 0 && r.stats.bodies === 1, `Shell 1.5 with one cage face open: one closed solid (${res(r, sh).message || 'ok'})`);
    const dirs = [[1, 0.2, 0.1], [-1, 0.1, 0.3], [0.2, 1, -0.3], [0.1, -1, 0.2], [0.3, 0.2, 1], [-0.2, 0.3, -1], [0.7, 0.7, -0.1], [-0.6, -0.5, 0.6]].map(V.norm);
    const walls = dirs.map((d) => hits(r.mesh, [0, 0, 0], d)).filter((h) => h.length === 2).map((h) => h[1] - h[0]);
    // a ray from the middle meets the wall obliquely by at most a little on a near-sphere
    ok(walls.length >= 7 && walls.every((w) => w >= 1.4 && w <= 1.6), `wall thickness at ${walls.length} points: ${Math.min(...walls).toFixed(3)} to ${Math.max(...walls).toFixed(3)} mm`);
    const c = V.norm(face.at);
    ok(hits(r.mesh, [0, 0, 0], c).length === 0, 'the opening is there: a ray through it meets no face');
    sh.faces = [];
    r = timed(part, 'quadball shelled, closed');
    const inner = FMesh.formSurface(cage);
    const Q = Float32Array.from(inner.P, (x, i) => x - 1.5 * inner.u[i]);
    let Vi = 0;
    for (let k = 0; k < inner.I.length; k += 3) { const [a, b, cc] = [0, 1, 2].map((j) => [Q[inner.I[k + j] * 3], Q[inner.I[k + j] * 3 + 1], Q[inner.I[k + j] * 3 + 2]]); Vi += V.dot(a, V.cross(b, cc)) / 6; }
    ok(good(r) && open(r.mesh) === 0 && Math.abs(r.stats.volume - (Vo - Vi)) <= 0.005 * (Vo - Vi), `closed hollow: volume ${r.stats.volume.toFixed(1)} = outer ${Vo.toFixed(1)} − inner ${Vi.toFixed(1)}`);
    ok(hits(r.mesh, [0, 0, 0], c).length === 2 && near([0, 0, 0], r.mesh) > 30, 'no opening, and nothing left in the middle');
    void outer;
    sh.t = 60;
    r = build(part);
    ok(res(r, sh).status === 'error', 'Shell 60 mm of a 40 mm ball refused: ' + res(r, sh).message);
    sh.t = 1.5;
    const th = P.addFeature(part, 'thicken', { sheet: f.id, t: 2, side: 'out', op: 'new' });
    r = build(part);
    ok(res(r, th).status === 'error', 'Thicken after the Shell is refused: ' + res(r, th).message);
    part.features.splice(part.features.indexOf(sh), 1);
    for (const side of ['out', 'in', 'both']) { th.side = side; r = build(part); ok(good(r) && open(r.mesh) === 0 && r.stats.genus <= 0 && r.stats.volume > 0, `a closed form thickened ${side}: a hollow solid, volume ${r.stats.volume.toFixed(1)}`); }
    // a box with every edge sharp: the wall is mitred, the volume exact
    const box = FM.box(1, 1, 1, 100, 60, 80);
    const keys = FM.cageEdges(box).map((e) => e.key);
    const p3 = P.newPart(), g = P.addFeature(p3, 'form', { cage: FM.crease(box, keys), op: 'new' });
    P.addFeature(p3, 'shell', { faces: [], t: 9 });
    void g;
    r = build(p3);
    const want = 100 * 60 * 80 - 82 * 42 * 62;
    ok(good(r) && Math.abs(r.stats.volume - want) <= 1e-4 * want, `a sharp box shelled 9 mm: volume ${r.stats?.volume.toFixed(3)} = ${want}`);
  }
  for (const line of times) console.log('  time ' + line);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  let n = 0, bad = 0;
  const VERBOSE = process.argv.includes('--verbose');
  await runFormThickenTests({ ok: (c, m) => { n++; if (!c) { bad++; console.log('  FAIL ' + m); } else if (VERBOSE) console.log('  ok ' + m); }, section: (s) => console.log(s) });
  console.log(`${n - bad}/${n} passed`);
  process.exit(bad ? 1 : 0);
}
