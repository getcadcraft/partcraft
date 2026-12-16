/* SPDX-License-Identifier: Apache-2.0 */
/**
 * qrcode-mesh.js — 0.15 MW.648: the QR code feature on the mesh kernel. The dark squares are one outline on the plane, extruded `depth`
 * out of the flat face there (add) or into it (cut). Which way is out comes from the face itself, so a code on an underside reads the right
 * way round from below. The whole square must lie on one flat face; a cut must be shallower than the wall under it.
 * Result info: { qr: { version, modules, square, depth, volume (dark area × depth), margin (4 blank squares of face round the code),
 *              tint: { positions, indices } } }. The tint is a skin over the tops (or floors) of the squares that the view draws dark, so
 * the code can be read and checked on screen; it is a view piece, never part of the solid or of a saved file.
 */
import * as V from './vec.js';
import * as MF from './meshfaces.js';
import { qrcodeProblem, qrcodeFacts, qrcodeRects, qrcodeText, QR_QUIET } from './qrcode.js';
import { t } from './i18n.js';

const GROW = 0.005;   // mm: squares meeting at a corner only overlap by this, so no edge is shared by four faces
const ON = 1e-4;      // mm: how near the plane a triangle's corners lie to count as the face there

export function installQrcodeMesh(FEATURES, { fail, resolvePlane }) {
  FEATURES.qrcode = (own, ctx) => {
    const filled = qrcodeText(own.text, ctx.part);   // {name} → the parameter's or property's value
    if (filled.missing) fail(t('qrcode.err.no_value', { name: filled.missing }));
    const f = { ...own, text: filled.text };
    const prob = qrcodeProblem(f);
    if (prob) fail(t(prob[0], prob[1] || {}));
    if (!ctx.hasBody()) fail(t('qrcode.err.no_body'));
    const frame = resolvePlane(f.plane, ctx), F = qrcodeFacts(f), M = ctx.M, T = ctx.T;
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
    /** (a, b) as a person reads the code → the plane's (u, v), seen from the side s. */
    const toUV = (s) => (a, b) => [f.at[0] + s * (a * cos - b * sin), f.at[1] + a * sin + b * cos];
    const loop = (s, [a0, b0, a1, b1]) => { const q = toUV(s), l = [q(a0, b0), q(a1, b0), q(a1, b1), q(a0, b1)]; return s > 0 ? l : l.reverse(); };
    const half = f.size / 2;
    let dir = 0, face = null;
    for (const s of [1, -1]) {
      if (!sides[s].length) continue;
      const cs = T(new M.CrossSection(sides[s], 'Positive'));
      const foot = T(new M.CrossSection([loop(s, [-half, -half, half, half])], 'Positive'));
      if (T(foot.subtract(cs)).area() <= 1e-6 * foot.area() + 1e-6) { dir = s; face = cs; break; }
    }
    if (!dir) fail(t('qrcode.err.off_face', { size: String(+f.size.toFixed(3)) }));
    const wide = F.modules * F.square / 2 + QR_QUIET * F.square;
    const margin = T(T(new M.CrossSection([loop(dir, [-wide, -wide, wide, wide])], 'Positive')).subtract(face)).area() <= 1e-4;
    const cs = T(new M.CrossSection(qrcodeRects(f, GROW).map((r) => loop(dir, r)), 'Positive'));
    const area = cs.area();
    /** The squares between w0 and w1 mm along the face's outward normal. */
    const prism = (w0, w1) => T(T(T(cs.extrude(w1 - w0)).translate([0, 0, dir > 0 ? w0 : -w1])).transform(V.frameMatrix(frame)));
    const raised = f.op === 'add', eps = Math.min(0.01, f.depth / 2);
    if (!raised) {   // the wall under the squares: the deepest column that is still all material
      const full = (d) => { const m = prism(-d, 0); return T(ctx.body.intersect(m)).volume() >= m.volume() * 0.99995; };
      if (!full(f.depth + 0.001)) {
        let lo = 0, hi = f.depth + 0.001;
        for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (full(mid)) lo = mid; else hi = mid; }
        fail(t('qrcode.err.wall', { depth: String(+f.depth.toFixed(3)), wall: String(+lo.toFixed(2)) }));
      }
    }
    const m = raised ? prism(-eps, f.depth) : prism(-f.depth, eps);
    if (m.isEmpty() || m.status() !== 'NoError') fail(t('qrcode.err.not_solid'));
    const skin = raised ? prism(f.depth, f.depth + 0.002) : prism(-f.depth, -f.depth + 0.002), sm = skin.getMesh(), sp = sm.numProp;
    const positions = new Float32Array(sm.vertProperties.length / sp * 3);
    for (let i = 0; i < positions.length / 3; i++) for (let k = 0; k < 3; k++) positions[i * 3 + k] = sm.vertProperties[i * sp + k];
    const tint = { positions, indices: new Uint32Array(sm.triVerts) };
    const out = V.mul(n, dir), top = V.add(frame.o, V.mul(out, raised ? f.depth : -f.depth));
    const surfs = [MF.plane(`${f.id}.${raised ? 'top' : 'floor'}`, out, top), MF.other(`${f.id}.wall`)];   // i18n-ignore: mesh face-group identifiers, not shown
    return { tools: [{ m, op: f.op, surfs }], info: { qr: { text: f.text, version: F.version, modules: F.modules, square: F.square, depth: f.depth, volume: area * f.depth, margin, dir, tint } } };
  };
}
