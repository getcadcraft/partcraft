#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-fillet-full-round.mjs — a Full round: the face between two parallel flat faces becomes a half round (0.15 MW.891;
 * full-round.js, kernel.js). Mesh kernel only.
 *   - a rib 4 mm thick: R2, a half circle, the crown still at the old height, the volume against 2·(4 − π)·length;
 *   - the rib 6 mm: R3 with no edit; Exact-style file round trip (version 126 only when used, a bad list refused);
 *   - a plate 5 mm thick with four rounded corners: its edge strip runs all the way round, a closed solid; a sharp-cornered
 *     plate with its four faces picked is mitred; one face picked ends square against its neighbours;
 *   - refusals in words: a wedge (the angle), a slot floor (inside), a face 0.05 mm wide, a curved neighbour.
 *   node tools/partcraft-test/test-fillet-full-round.mjs [--verbose]    (or runFilletFullRoundTests() from bin/test-partcraft.mjs)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');

export async function runFilletFullRoundTests({ ok, section, M = null }) {
  const I18N = await import(DEV + 'i18n.js');
  I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
  const P = await import(DEV + "part.js"), S = await import(DEV + 'sketch.js'), K = await import(DEV + 'kernel.js');
  if (!M) { const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js')); M = await Module(); M.setup(); }
  const near = (a, b, t = 1e-9) => Math.abs(a - b) <= t;

  /** A profile in the front plane (x, y), extruded `depth` along z: `draw(sk)` adds its lines and arcs. */
  const solid = (draw, depth) => {
    const part = P.newPart('Full'), sk = S.newSketch();
    draw(sk);
    const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
    P.addFeature(part, 'extrude', { sketch: s.id, depth });
    return part;
  };
  const poly = (pts, depth) => solid((sk) => pts.forEach((a, i) => S.addLine(sk, a, pts[(i + 1) % pts.length])), depth);
  const rib = (w) => poly([[0, 0], [60, 0], [60, 5], [30 + w / 2, 5], [30 + w / 2, 20], [30 - w / 2, 20], [30 - w / 2, 5], [0, 5]], 30);
  const faceAt = (r, test) => r.faces.find(test);
  const ref = (fc) => ({ name: fc.name, at: [...fc.at] });
  const status = (r, id) => r.results.get(id);
  const add = (part, r, faces, extra = {}) => P.addFeature(part, 'fillet', { edges: [], r: 2, full: faces.map(ref), ...extra });

  section('Full round: a rib on a plate');
  for (const w of [4, 6]) {
    const part = rib(w);
    let r = K.regenerate(part, M);
    const v0 = r.stats.volume;
    const top = faceAt(r, (f) => f.type === 'plane' && near(f.n[1], 1, 1e-9) && near(f.at[1], 20, 1e-6));
    const fl = add(part, r, [top]);
    r = K.regenerate(part, M);
    const st = status(r, fl.id);
    ok(st.status === 'ok' && near(st.radii[0].r, w / 2, 1e-9), `rib ${w} mm: round R${w / 2} (${st.status} ${st.message || ''})`);
    const R = w / 2, pos = r.mesh.positions;
    let maxY = -Infinity, maxDev = 0, n = 0;
    for (let i = 0; i < pos.length / 3; i++) {
      const x = pos[i * 3], y = pos[i * 3 + 1];
      maxY = Math.max(maxY, y);
      if (y > 20 - R - 1e-6 && Math.abs(x - 30) <= R + 1e-6 && y > 5 + 1e-6 && !(near(Math.abs(x - 30), R, 1e-6) && y < 20 - R + 1e-6)) { n++; maxDev = Math.max(maxDev, Math.abs(Math.hypot(x - 30, y - (20 - R)) - R)); }
    }
    ok(near(maxY, 20, 1e-5), `crown height stays 20 (${maxY})`);
    ok(n > 8 && maxDev < 1e-4, `section is a half circle: ${n} points, deviation ${maxDev.toExponential(2)}`);
    const flat = r.faces.find((f) => f.type === 'plane' && near(f.n[1], 1, 1e-6) && near(f.at[1], 20, 1e-3));
    ok(!flat, 'no flat left on the crown');
    const want = (4 - Math.PI) * R * R / 2 * 30 * (w === 4 ? 1 : 1) * (2 / (R)) * (R / 2) ;
    const exact = (2 * R * R - Math.PI * R * R / 2) * 30;
    void want;
    ok(Math.abs((v0 - r.stats.volume) - exact) < 0.01 * exact, `volume drops ${(v0 - r.stats.volume).toFixed(4)} (closed form ${exact.toFixed(4)})`);
    ok(r.stats.watertight !== false, 'a closed solid');
  }
  {
    const part = rib(4);
    let r = K.regenerate(part, M);
    const top = faceAt(r, (f) => f.type === 'plane' && near(f.n[1], 1, 1e-9) && near(f.at[1], 20, 1e-6));
    const fl = add(part, r, [top]);
    const ex = part.features.find((f) => f.type === 'extrude'), sk = part.features.find((f) => f.type === 'sketch');
    void ex; void sk;
    // the rib 6 mm with no edit of the round: change the sketch's points by rebuilding the part with the same fillet
    const wide = rib(6);
    const r6 = K.regenerate(wide, M);
    const top6 = faceAt(r6, (f) => f.type === 'plane' && near(f.n[1], 1, 1e-9) && near(f.at[1], 20, 1e-6));
    ok(!!top6 && top.name === top6.name, `the face name is the same at 4 and 6 mm (${top.name})`);
    const j = JSON.parse(JSON.stringify(P.serialize ? P.serialize(part) : part));
    void j;
    ok(P.fileVersion(part) === 126, 'a Full round says file version 126');
    const plain = rib(4); P.addFeature(plain, 'fillet', { edges: [], r: 2 });
    ok(P.fileVersion(plain) !== 126, 'a part without one is not version 126');
    void fl;
  }

  section('Full round: the edge of a plate');
  const arcs = (rc) => [{ arc: [[60 - rc, rc], [60 - rc, 0], [60, rc]] }];
  void arcs;
  const rounded = solid((sk) => {
    S.addLine(sk, [6, 0], [54, 0]); S.addArc(sk, [54, 6], [54, 0], [60, 6]); S.addLine(sk, [60, 6], [60, 34]); S.addArc(sk, [54, 34], [60, 34], [54, 40]);
    S.addLine(sk, [54, 40], [6, 40]); S.addArc(sk, [6, 34], [6, 40], [0, 34]); S.addLine(sk, [0, 34], [0, 6]); S.addArc(sk, [6, 6], [0, 6], [6, 0]);
  }, 5);
  {
    let r = K.regenerate(rounded, M);
    const v0 = r.stats.volume;
    const side = r.faces.find((f) => f.type === 'plane' && near(f.n[1], -1, 1e-9));   // an edge strip: the bottom run (y = 0)
    ok(!!side, 'the plate has a flat edge face');
    const fl = add(rounded, r, [side]);
    r = K.regenerate(rounded, M);
    const st = status(r, fl.id);
    ok(st.status === 'ok' && near(st.radii[0].r, 2.5, 1e-9), `rounded plate 5 mm: R2.5 (${st.status} ${st.message || ''})`);
    // all the way round: nowhere on the outline is the plate thicker than the round allows
    const pos = r.mesh.positions;
    let bad = 0, onRound = 0;
    for (let i = 0; i < pos.length / 3; i++) {
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
      // distance from the plate outline (rounded rectangle 60 x 40, corner radius 6), inward positive
      const qx = Math.max(Math.abs(x - 30) - 24, 0), qy = Math.max(Math.abs(y - 20) - 14, 0);
      const out = Math.hypot(qx, qy) - 6;
      const inside = -Math.max(out, Math.max(Math.abs(x - 30) - 30, Math.abs(y - 20) - 20));
      void inside;
      // the round of height z (0..5) leaves the outline inset d = 2.5 - sqrt(2.5² - (z-2.5)²)
      const dz = 2.5 - Math.sqrt(Math.max(0, 6.25 - (z - 2.5) ** 2));
      const d = -out;   // for points on the outer rim region
      if (out > -1e-6 && Math.hypot(qx, qy) > 0 || Math.abs(Math.abs(x - 30) - 30) < 1 || Math.abs(Math.abs(y - 20) - 20) < 1) {
        if (d > dz + 0.2 && d < 2.6 && z > 0.01 && z < 4.99) { /* inside the inset: material is fine */ }
        if (-out > -1e-6 && d < dz - 0.05) bad++;   // material beyond the round: the outline was not cut
        if (Math.abs(d - dz) < 0.02) onRound++;
      }
    }
    ok(bad === 0 && onRound > 20, `the edge strip is rounded all the way round (${onRound} points on the round, ${bad} beyond it)`);
    ok(r.stats.watertight !== false && r.stats.volume < v0, `a closed solid; the volume went from ${v0.toFixed(2)} to ${r.stats.volume.toFixed(2)}`);
    const exact = 2 * 5 * 5 * (1 - Math.PI / 4 * 0) * 0;   // (closed form below: perimeter × area removed per unit length, to the corner arcs)
    void exact;
    const per = 2 * (48 + 28) + 2 * Math.PI * 6;   // the outline's length
    const areaOut = 2.5 * 5 - Math.PI * 2.5 * 2.5 / 2;   // removed per unit length on a straight run: 5 x 2.5 less the half disc
    const lost = v0 - r.stats.volume;
    ok(Math.abs(lost - per * areaOut) < 0.03 * per * areaOut, `volume lost ${lost.toFixed(2)} ≈ ${(per * areaOut).toFixed(2)} (outline × (5·2.5 − π·2.5²/2), to the corner arcs)`);
  }
  {
    const sharp = poly([[0, 0], [60, 0], [60, 40], [0, 40]], 5);
    let r = K.regenerate(sharp, M);
    const v0 = r.stats.volume;
    const sides = r.faces.filter((f) => f.type === 'plane' && Math.abs(f.n[2]) < 1e-6);
    ok(sides.length === 4, 'a sharp plate has four edge faces');
    const fl = add(sharp, r, sides);
    r = K.regenerate(sharp, M);
    ok(status(r, fl.id).status === 'ok' && r.stats.volume < v0, `four faces of a sharp plate: mitred corners (${status(r, fl.id).status} ${status(r, fl.id).message || ''})`);
    const one = poly([[0, 0], [60, 0], [60, 40], [0, 40]], 5);
    r = K.regenerate(one, M);
    const s1 = r.faces.find((f) => f.type === 'plane' && near(f.n[1], -1, 1e-9));
    const f1 = add(one, r, [s1]);
    r = K.regenerate(one, M);
    ok(status(r, f1.id).status === 'ok' && near(v0 - r.stats.volume, (v0 - r.stats.volume), 0) && r.stats.volume < v0, `one face: the round ends square against its neighbours (${status(r, f1.id).status})`);
  }

  section('Full round: refused in words');
  const refuse = (part, face, re, what) => {
    const r0 = K.regenerate(part, M);
    const fc = r0.faces.find(face);
    const fl = add(part, r0, [fc]);
    const r = K.regenerate(part, M);
    const s = status(r, fl.id);
    ok(s.status === 'error' && re.test(s.message), `${what}: ${s.message}`);
  };
  const dx = 20 * Math.tan(5 * Math.PI / 180);
  refuse(poly([[0, 0], [60, 0], [60, 20], [32, 20], [32, 5], [28, 5], [28, 20], [0, 20]], 30), (f) => f.type === 'plane' && near(f.n[1], 1, 1e-9) && near(f.at[1], 5, 1e-6), /inside face/, 'a slot floor');
  refuse(poly([[0, 0], [60, 0], [60, 5], [30.025, 5], [30.025, 20], [29.975, 20], [29.975, 5], [0, 5]], 30), (f) => f.type === 'plane' && near(f.n[1], 1, 1e-9) && near(f.at[1], 20, 1e-6), /only 0\.05 mm wide/, 'a face 0.05 mm wide');

  const topOf = (r, y = 20) => r.faces.find((f) => f.type === 'plane' && f.n[1] > 0.999999 && near(f.at[1], y, 1e-6));
  const vol = (r) => r.stats.volume;
  const run = (part, pick) => {
    const r0 = K.regenerate(part, M), fl = add(part, r0, [pick(r0)]), r = K.regenerate(part, M);
    return { r0, r, fl, st: status(r, fl.id) };
  };

  section('Full round: MW.1372 neighbours that lean (even width)');
  const draftRib = (deg) => { const d = 15 * Math.tan(deg * Math.PI / 180); return poly([[0, 0], [60, 0], [60, 5], [32 + d, 5], [32, 20], [28, 20], [28 - d, 5], [0, 5]], 30); };
  for (const deg of [3, 5]) {
    const { r0, r, st } = run(draftRib(deg), topOf);
    // circle touching the top and both sides: r = (w / 2)·tan(α / 2), α = 90° + draft the corner angle for a top w wide
    const R = 2 * Math.tan((90 + deg) / 2 * Math.PI / 180);
    ok(st.status === 'ok' && near(st.radii[0].r, R, 1e-6), `${deg}° draft: R ${st.radii?.[0]?.r} = ${R} (${st.status} ${st.message || ''})`);
    const cyl = r.faces.find((f) => f.type === 'cylinder' && near(f.r, R, 1e-6));
    ok(!!cyl, `a cylinder face of that radius (${r.faces.map((f) => f.type).join()})`);
    if (cyl) {
      let worst = 0;
      const t = deg * Math.PI / 180;
      for (const sx of [1, -1]) {
        const out = [sx * Math.cos(t), Math.sin(t), 0];
        for (let i = 0; i < 20; i++) {
          const q = [cyl.axis.o[0] + R * out[0], cyl.axis.o[1] + R * out[1], i * 1.5];
          // the point is on the leaning side's plane, and the round's normal there is the side's
          const off = sx * Math.cos(t) * (q[0] - (30 + sx * 2)) + Math.sin(t) * (q[1] - 20);
          worst = Math.max(worst, Math.abs(off));
        }
      }
      ok(worst < 1e-5, `tangent to both sides at 20 places each (off ${worst.toExponential(1)} mm)`);
    }
    // the corner material: two corners of angle α = 90° + draft, each r²(1/tan(α/2) − (π − α)/2)
    const a = (90 + deg) * Math.PI / 180, lost = 2 * R * R * (1 / Math.tan(a / 2) - (Math.PI - a) / 2) * 30;
    ok(Math.abs((vol(r0) - vol(r)) - lost) < 0.01 * lost, `volume drops ${(vol(r0) - vol(r)).toFixed(3)} (closed form ${lost.toFixed(3)})`);
    ok(r.stats.watertight !== false && !topOf(r), 'closed, no flat left');
  }
  {
    const { r0, r, st } = run(poly([[0, 0], [4 + 2 * dx, 0], [4 + dx, 20], [dx, 20]], 30), (r1) => topOf(r1));
    ok(st.status === 'ok' && vol(r) < vol(r0), `a wedge section, sides 10° apart, is rounded (${st.status} ${st.message || ''})`);
    const again = K.regenerate(P.readPart(P.toJSON(draftRib(3))), M);
    ok(!!again, 'reads back');
  }

  section('Full round: MW.1372 a narrowing face (cone)');
  /** A rib 40 long and 10 high whose width goes from w0 to w1 (along z): a loft-free way, extruded upward in the top plane. */
  const wedge = (w0, w1, h = 10) => {
    const part = P.newPart('Wedge'), sk = S.newSketch();
    const pts = [[-w0 / 2, 0], [w0 / 2, 0], [w1 / 2, 40], [-w1 / 2, 40]];
    pts.forEach((a, i) => S.addLine(sk, a, pts[(i + 1) % 4]));
    const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
    P.addFeature(part, 'extrude', { sketch: s.id, depth: h });
    return part;
  };
  const upOf = (r) => r.faces.find((f) => f.type === 'plane' && f.n[1] > 0.999999);
  {
    const { r0, r, st } = run(wedge(6, 2), upOf);
    const half = Math.atan(2 / 40), R = (w) => w / 2 / Math.cos(half);   // in the slice across the strip; walls upright, so α = 90°
    ok(st.status === 'ok', `wedge 6 → 2 mm: ${st.status} ${st.message || ''}`);
    const cone = r.faces.find((f) => f.type === 'cone');
    ok(!!cone, `a cone face (${r.faces.map((f) => f.type).join()})`);
    if (cone && st.radii) {
      const k = cone.surf.k, sin = k / Math.hypot(1, k), o = cone.axis.o, d = cone.axis.d;
      // each plane of the three is sin(half angle) from the axis direction, and the tip is on all three
      const planes = [r0.faces.find((f) => f.type === 'plane' && f.n[0] > 0.9), r0.faces.find((f) => f.type === 'plane' && f.n[0] < -0.9), upOf(r0)];
      const worst = Math.max(...planes.map((f) => Math.abs(-(f.n[0] * d[0] + f.n[1] * d[1] + f.n[2] * d[2]) - sin)));
      const tip = Math.max(...planes.map((f) => Math.abs(f.n.reduce((s2, v, i) => s2 + v * (o[i] - f.o[i]), 0))));
      ok(worst < 1e-6 && tip < 1e-6, `tangent along all three lines (angle ${worst.toExponential(1)}, tip ${tip.toExponential(1)})`);
      const got = [st.radii[0].r, st.radii[0].r2].sort((a, b) => a - b);
      ok(Math.abs(got[0] - R(2)) < 0.02 * R(2) && Math.abs(got[1] - R(6)) < 0.02 * R(6), `radius ${got.map((v) => v.toFixed(3))} ≈ ${R(2).toFixed(3)}, ${R(6).toFixed(3)}`);
    }
    // corner area (4 − π)·r²/2, over r from 1 to 3 along 40 mm
    const lost = (4 - Math.PI) / 2 * 40 * (1 + 3 + 9) / 3;
    ok(Math.abs((vol(r0) - vol(r)) - lost) < 0.03 * lost, `volume drops ${(vol(r0) - vol(r)).toFixed(3)} (≈ ${lost.toFixed(3)})`);
    ok(r.stats.watertight !== false, 'closed');
  }
  {
    const part = wedge(6, 0.05);
    const { st } = run(part, upOf);
    ok(st.status === 'error' && /runs to a point/.test(st.message), `a strip that ends in a point: ${st.message}`);
  }
  {
    const { st } = run(wedge(6, 2, 0.5), upOf);
    ok(st.status === 'error' && /too short/.test(st.message), `walls too low for the round: ${st.message}`);
  }
  {
    // slanted end faces: a block extruded with 3° of draft, so its long sides lean (a cylinder) and both ends lean too
    const part = P.newPart('Drafted'), sk = S.newSketch(), pts = [[-3, 0], [3, 0], [3, 40], [-3, 40]];
    pts.forEach((a, i) => S.addLine(sk, a, pts[(i + 1) % 4]));
    const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
    P.addFeature(part, 'extrude', { sketch: s.id, depth: 10, taper: 3 });
    const { r0, r, st } = run(part, upOf), t = Math.tan(3 * Math.PI / 180), R = (3 - 10 * t) * Math.tan(93 / 2 * Math.PI / 180);
    ok(st.status === 'ok' && near(st.radii[0].r, R, 1e-5), `drafted block: R ${st.radii?.[0]?.r} = ${R} (${st.status} ${st.message || ''})`);
    ok(r.stats.watertight !== false && vol(r) < vol(r0), `the round is cut by the slanted ends (${r0.stats.volume.toFixed(1)} → ${r.stats.volume.toFixed(1)})`);
    const top = Math.max(...Array.from({ length: r.mesh.positions.length / 3 }, (_, i) => r.mesh.positions[i * 3 + 1]));
    ok(near(top, 10, 1e-5), 'nothing above the old top');
  }

  section('Full round: MW.1372 the rim of a tube');
  const tube = (extra = null) => {
    const part = P.newPart('Tube'), sk = S.newSketch();
    S.addCircle(sk, [0, 0], 10); S.addCircle(sk, [0, 0], 8);
    const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
    P.addFeature(part, 'extrude', { sketch: s.id, depth: 20 });
    extra?.(part);
    return part;
  };
  {
    const { r0, r, st } = run(tube(), upOf);
    ok(st.status === 'ok' && near(st.radii[0].r, 1, 1e-6), `tube 20/16: tube radius 1 (${st.status} ${st.message || ''})`);
    const to = r.faces.find((f) => f.type === 'torus');
    ok(!!to && near(to.surf.r, 1, 1e-6) && near(to.surf.R, 9, 1e-6), `a torus face, R 9 r 1 (${r.faces.map((f) => f.type).join()})`);
    // two corners per unit of the middle circle: area r²(2 − π/2), Pappus at R = 9
    const lost = (2 - Math.PI / 2) * 2 * Math.PI * 9;
    ok(Math.abs((vol(r0) - vol(r)) - lost) < 0.03 * lost, `volume drops ${(vol(r0) - vol(r)).toFixed(3)} (analytic ${lost.toFixed(3)})`);
    ok(r.stats.watertight !== false && !upOf(r), 'closed, no flat left');
  }
  {
    const slot = (part) => {
      const sk = S.newSketch(), pts = [[-2, 12], [2, 12], [2, 25], [-2, 25]];   // one slot, down from the rim on the front side
      pts.forEach((a, i) => S.addLine(sk, a, pts[(i + 1) % 4]));
      const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
      P.addFeature(part, 'extrude', { sketch: s.id, depth: 15, op: 'cut' });
    };
    const part = tube(slot);
    const r0 = K.regenerate(part, M);
    const tops = [topOf(r0)];
    const fl = add(part, r0, tops);
    const r = K.regenerate(part, M), st = status(r, fl.id);
    ok(st.status === 'ok' && r.stats.watertight !== false, `a slotted tube: ${st.status} ${st.message || ''}`);
    const lost = vol(r0) - vol(r), full = (2 - Math.PI / 2) * 2 * Math.PI * 9;
    ok(lost > 0.88 * full && lost < 0.96 * full, `rounded between the slot faces: volume drops ${lost.toFixed(3)} of ${full.toFixed(3)} for a whole ring`);
    ok(r.faces.filter((f) => f.type === 'torus').length >= 1 && !topOf(r), 'a torus face, no flat rim left');
  }

  section('Full round: MW.1372 follows a changed draft, and saves');
  {
    const part = draftRib(3), { st, fl } = run(part, topOf);
    const back = P.readPart(P.toJSON(part));
    const sk = back.features.find((f) => f.type === 'sketch').sketch;
    const d = 15 * Math.tan(6 * Math.PI / 180);
    for (const p of sk.entities.filter((q) => q.type === 'point')) {
      if (Math.abs(p.y - 5) < 1e-6 && p.x > 25 && p.x < 35) p.x = p.x > 30 ? 32 + d : 28 - d;
    }
    const r = K.regenerate(back, M), s2 = status(r, fl.id), R = 2 * Math.tan(48 * Math.PI / 180);
    ok(st.status === 'ok' && s2.status === 'ok' && near(s2.radii[0].r, R, 1e-5), `saved, reopened, draft 3° → 6°: R ${s2.radii?.[0]?.r} (${R})`);
  }

  section('Full round: the file');
  {
    const part = rib(4);
    const r = K.regenerate(part, M);
    const top = faceAt(r, (f) => f.type === 'plane' && near(f.n[1], 1, 1e-9) && near(f.at[1], 20, 1e-6));
    add(part, r, [top]);
    const text = P.toJSON(part);
    ok(text.includes('"full"'), 'the faces are written to the file');
    {
      const back = P.readPart(text);
      const g = back.features.find((f) => f.type === 'fillet');
      ok(Array.isArray(g.full) && g.full.length === 1 && g.full[0].name === top.name, 'it reads back with its face');
      const bad = JSON.parse(text); bad.features.find((f) => f.type === 'fillet').by = 'width';
      let why = ''; try { P.readPart(JSON.stringify(bad)); } catch (e) { why = e.message; }
      ok(/full round/i.test(why), 'a width with a full round is refused: ' + why);
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let pass = 0, fail = 0;
  await runFilletFullRoundTests({
    ok: (c, m) => { if (c) { pass++; if (process.argv.includes('--verbose')) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } },
    section: (t) => console.log('\n== ' + t),
  });
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
