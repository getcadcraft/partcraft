/* SPDX-License-Identifier: Apache-2.0 */
/**
 * braille-mesh.js — 0.16 MW.1234: the braille feature on the mesh kernel. Each dot is a dome (a spherical cap) of the typed base diameter
 * and height on the flat face or plane, or on a rounded-corner backing plate under the cells. Which way is out comes from the face itself,
 * so braille on an underside reads the right way round from below. The plate, or without one the box round the dots, must lie on one flat
 * face.
 * Result info: { braille: { text, cells (per line), dots, width, height (of the text block), plate, volume, dir } }.
 */
import * as V from './vec.js';
import * as MF from './meshfaces.js';
import { brailleProblem, brailleLines, brailleLayout, brailleText } from './braille.js';
import { t } from './i18n.js';

export const DOME_AROUND = 16;   // facets round a dot
export const DOME_RINGS = 4;     // facet rings from its base to its top
const SINK = 0.01;               // mm a dot or the plate reaches into what it stands on, so they join into one solid
const ON = 1e-4;                 // mm: how near the plane a triangle's corners lie to count as the face there
const CORNER = 2;                // mm: the largest corner radius of the backing plate

/** One dome along +z with its base at z = 0 and a short neck below it: { positions, triVerts }, closed. */
export function domeTris(dia, height) {
  const a = dia / 2, R = (a * a + height * height) / (2 * height), max = Math.acos(Math.max(-1, Math.min(1, (R - height) / R)));
  const N = DOME_AROUND, pos = [0, 0, height], tri = [];
  const ring = (r, z) => { const first = pos.length / 3; for (let i = 0; i < N; i++) { const q = 2 * Math.PI * i / N; pos.push(r * Math.cos(q), r * Math.sin(q), z); } return first; };
  let prev = null;
  const band = (next) => { for (let i = 0; i < N; i++) { const j = (i + 1) % N; tri.push(prev + i, next + i, next + j, prev + i, next + j, prev + j); } prev = next; };
  for (let k = 1; k <= DOME_RINGS; k++) {
    const q = max * k / DOME_RINGS, base = k === DOME_RINGS;
    const next = ring(base ? a : R * Math.sin(q), base ? 0 : height - R + R * Math.cos(q));
    if (k === 1) { for (let i = 0; i < N; i++) tri.push(0, next + i, next + (i + 1) % N); prev = next; } else band(next);
  }
  band(ring(a, -SINK));
  const foot = pos.length / 3; pos.push(0, 0, -SINK);
  for (let i = 0; i < N; i++) tri.push(foot, prev + (i + 1) % N, prev + i);
  return { positions: Float32Array.from(pos), triVerts: Uint32Array.from(tri) };
}

/** The outline [a0, b0, a1, b1] with corners of radius r, counter-clockwise. */
function rounded([a0, b0, a1, b1], r) {
  if (!(r > 0)) return [[a0, b0], [a1, b0], [a1, b1], [a0, b1]];
  const out = [], n = 6;
  for (const [cx, cy, from] of [[a1 - r, b0 + r, -90], [a1 - r, b1 - r, 0], [a0 + r, b1 - r, 90], [a0 + r, b0 + r, 180]]) {
    for (let i = 0; i <= n; i++) { const q = (from + 90 * i / n) * Math.PI / 180; out.push([cx + r * Math.cos(q), cy + r * Math.sin(q)]); }
  }
  return out;
}

export function installBrailleMesh(FEATURES, { fail, resolvePlane }) {
  FEATURES.braille = (own, ctx) => {
    // {name} → the parameter's or property's value; contracted braille is built from its kept cells and ASCII braille takes braces as text
    const filled = own.grade === '2' || own.grade === 'brf' ? { text: own.text } : brailleText(own.text, ctx.part);
    if (filled.missing) fail(t('braille.err.no_value', { name: filled.missing }));
    const f = { ...own, text: filled.text };
    const prob = brailleProblem(f);
    if (prob) fail(prob[2] ?? t(prob[0], prob[1] || {}));
    if (!ctx.hasBody()) fail(t('braille.err.no_body'));
    const frame = resolvePlane(f.plane, ctx), M = ctx.M, T = ctx.T;
    const n = V.norm(frame.n), cos = Math.cos(f.angle * Math.PI / 180), sin = Math.sin(f.angle * Math.PI / 180);
    // the flat faces lying in the plane, as two outlines: those looking along +n and those looking along -n
    const gm = ctx.body.getMesh(), np = gm.numProp, P = gm.vertProperties, I = gm.triVerts;
    const at = (i) => [P[i * np], P[i * np + 1], P[i * np + 2]];
    const sides = { 1: [], [-1]: [] };
    for (let k = 0; k < I.length; k += 3) {
      const p = [at(I[k]), at(I[k + 1]), at(I[k + 2])];
      if (p.some((q) => Math.abs(V.dot(V.sub(q, frame.o), n)) > ON)) continue;
      const nr = V.cross(V.sub(p[1], p[0]), V.sub(p[2], p[0])), d = V.dot(nr, n);
      if (!(Math.abs(d) > 0.999 * V.len(nr))) continue;
      const q = p.map((x) => V.toPlane(frame, x));
      sides[d > 0 ? 1 : -1].push(d > 0 ? q : [q[0], q[2], q[1]]);
    }
    /** (a to the right, b up, as a person reads the text) → the plane's (u, v), seen from the side s. */
    const toUV = (s) => (a, b) => [f.at[0] + s * (a * cos - b * sin), f.at[1] + a * sin + b * cos];
    const loop = (s, pts) => { const q = toUV(s), l = pts.map(([a, b]) => q(a, b)); return s > 0 ? l : l.reverse(); };

    const lines = brailleLines(f), L = brailleLayout(lines, f), margin = f.plate ? f.margin : 0;
    const box = [-L.width / 2 - margin, -L.height / 2 - margin, L.width / 2 + margin, L.height / 2 + margin];
    const outline = f.plate ? rounded(box, Math.min(CORNER, margin)) : rounded(box, 0);
    let dir = 0, offFace = null;
    for (const s of [1, -1]) {
      if (!sides[s].length) continue;
      const cs = T(new M.CrossSection(sides[s], 'Positive'));
      const foot = T(new M.CrossSection([loop(s, outline)], 'Positive'));
      if (T(foot.subtract(cs)).area() <= 1e-6 * foot.area() + 1e-6) { dir = s; break; }
      offFace ??= s;
    }
    if (!dir) {
      // how much room the face has along the text and across it
      let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      if (offFace !== null) for (const tri of sides[offFace]) for (const [u, v] of tri) {
        const du = offFace * (u - f.at[0]), dv = v - f.at[1], a = du * cos + dv * sin, b = -du * sin + dv * cos;
        a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b);
      }
      if (a1 > a0 && box[2] - box[0] > a1 - a0 + 1e-6) {
        const fit = Math.max(0, Math.floor((a1 - a0 - 2 * margin - f.dotSpacing - f.dotDia) / f.cellSpacing + 1e-9) + 1);
        fail(t('braille.err.too_wide', { have: L.longest, fit }));
      }
      if (b1 > b0 && box[3] - box[1] > b1 - b0 + 1e-6) {
        const fit = Math.max(0, Math.floor((b1 - b0 - 2 * margin - 2 * f.dotSpacing - f.dotDia) / f.lineSpacing + 1e-9) + 1);
        fail(t('braille.err.too_tall', { have: lines.length, fit }));
      }
      fail(t('braille.err.off_face', { width: String(+(box[2] - box[0]).toFixed(1)), height: String(+(box[3] - box[1]).toFixed(1)) }));
    }

    const matrix = V.frameMatrix(frame), lift = f.plate ? f.plateHeight : 0;
    const d = domeTris(f.dotDia, f.dotHeight);
    let dome = T(new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: d.positions, triVerts: d.triVerts })));
    if (dir < 0) dome = T(dome.mirror([0, 0, 1]));
    const uv = toUV(dir);
    const dots = L.dots.map((p) => { const [u, v] = uv(p.x - L.width / 2, L.height / 2 - p.y); return T(dome.translate([u, v, dir * lift])); });
    let m = T(M.Manifold.compose(dots));
    if (f.plate) {
      const slab = T(T(new M.CrossSection([loop(dir, outline)], 'Positive')).extrude(lift + SINK));
      m = T(m.add(T(slab.translate([0, 0, dir > 0 ? -SINK : -lift]))));
    }
    m = T(m.transform(matrix));
    if (m.isEmpty() || m.status() !== 'NoError') fail(t('braille.err.not_solid'));
    const out = V.mul(n, dir), top = V.add(frame.o, V.mul(out, lift));
    const surfs = [MF.plane(`${f.id}.top`, out, top), MF.other(`${f.id}.dots`)];   // i18n-ignore: mesh face-group identifiers, not shown
    const info = { text: f.text, cells: lines.map((l) => l.length), dots: L.dots.length, width: L.width, height: L.height, plate: f.plate, volume: m.volume(), dir };
    return { tools: [{ m, op: 'add', surfs }], info: { braille: info } };
  };
}
