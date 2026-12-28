/* SPDX-License-Identifier: Apache-2.0 */
/**
 * weld-surface.js — how a weld bead's surface is drawn: where each corner of a bead's triangles lies along and across the
 * bead, and the shading of the four patterns. DOM-free: the view (view3d.js setBeadSurface) takes the numbers and the two
 * pieces of shader. The mesh is never changed, so volumes and exports stay as they are.
 *
 * A bead is described by { a (where it starts), e (unit, the way it runs), c (unit, across the drawn face), w (half the width
 * of the drawn face), pitch, depth, kind } and, when it curves round an axis, round: { o, d, x, y, r, th0 } (the distance
 * along is then the arc). A round weld (spot, plug, stud) also has `face`: its axis; only its two ends are drawn on.
 */
import { surfaceSpec, WELD_SURFACES } from './weld-process.js';

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => mul(a, 1 / (len(a) || 1));
const at = (s, t) => add(s.q, mul(s.e, s.t0 + t));

const made = (process, size, length, rest) => {
  const spec = surfaceSpec(process, { ...size, length });
  return spec ? { ...rest, ...spec } : null;
};

/** The bead of a fillet or edge stretch s from `from` to `to`, pass `pass` of `passes` (weld-joints.js beadTopo). */
export function beadAxis(process, s, from, to, { leg, width }, pass = 1, passes = 1) {
  if (s.kind === 'fillet') {
    const A = mul(s.u, leg + s.du), B = mul(s.v, leg + s.dv), k = Math.sqrt(pass / passes), across = sub(B, A);
    // each pass is a body of its own: the spacing is that of its own size, not of the whole leg
    return made(process, { leg: leg / Math.sqrt(passes) }, to - from, { a: add(at(s, from), mul(add(A, B), k / 2)), e: s.e, c: unit(across), w: (k * len(across)) / 2 });
  }
  return made(process, { width }, to - from, { a: at(s, from), e: s.e, c: unit(cross(s.n, s.e)), w: (width + s.gap) / 2 });
}

/** The bead of a flare groove stretch (weld-joints.js flareTopo): drawn across the fill. */
export function flareAxis(process, s, from, to) {
  const bevel = s.kind === 'flarebevel', c = unit(bevel ? s.side : s.u), a = at(s, from);
  return made(process, { width: s.fill }, to - from, { a: bevel ? add(a, mul(c, s.fill / 2)) : a, e: s.e, c, w: bevel ? s.fill / 2 : s.fill });
}

/** The strip of a seam weld run (weld-joints.js seamTopo); a run round an axis is measured along the arc. */
export function seamAxis(process, run, { width, inset }) {
  const s = run.s, length = run.to - run.from, R = run.round;
  if (R) {
    const along = R.edge === 'u0' || R.edge === 'u1';
    if (!along) return made(process, { width }, length, { a: add(add(R.o, mul(R.d, run.from)), mul(add(mul(R.x, Math.cos(R.th0)), mul(R.y, Math.sin(R.th0))), R.rc)), e: R.d, c: unit(add(mul(R.x, -Math.sin(R.th0)), mul(R.y, Math.cos(R.th0)))), w: width / 2 });
    const u = R.edge === 'u0' ? R.u0 + inset : R.u1 - inset;
    return made(process, { width }, length, { a: add(R.o, mul(R.d, u)), e: R.x, c: R.d, w: width / 2, round: { o: R.o, d: R.d, x: R.x, y: R.y, r: R.rc, th0: R.th0 + run.from / R.rc } });
  }
  return made(process, { width }, length, { a: add(at(s, run.from), mul(s.inward, inset)), e: s.e, c: unit(s.inward), w: width / 2 });
}

/** A round weld: its center `p`, its axis `n` and its diameter (one puddle with a dimple, or the marks across it). */
export function roundAxis(process, p, n, diameter, x = null, across = diameter) {
  const axis = unit(n), e = unit(x || cross(axis, Math.abs(axis[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), r = diameter / 2;
  return made(process, { width: across / 2 }, diameter, { a: sub(p, mul(e, r)), e, c: unit(cross(axis, e)), w: across / 2, face: axis });
}

/**
 * The per-corner numbers for a mesh: `positions` 9 per triangle (the drawn corners), `beadOf(t)` → a bead or null.
 * → { uv: Float32Array (4 per corner: marks along, −1…1 across, kind 1…4 or 0, depth), half: Float32Array (1 per corner: half
 * the width in marks), count } or null when no triangle has a surface. The end faces of a bead stay plain.
 */
export function surfaceCorners(positions, beadOf) {
  const nt = positions.length / 9, uv = new Float32Array(nt * 12), half = new Float32Array(nt * 3);
  let count = 0;
  for (let t = 0; t < nt; t++) {
    const b = beadOf(t);
    if (!b) continue;
    const p = [0, 1, 2].map((k) => [positions[t * 9 + k * 3], positions[t * 9 + k * 3 + 1], positions[t * 9 + k * 3 + 2]]);
    const n = unit(cross(sub(p[1], p[0]), sub(p[2], p[0])));
    const R = b.round;
    if (b.face) { if (Math.abs(dot(n, b.face)) < 0.9) continue; }
    else if (!R && Math.abs(dot(n, b.e)) > 0.9) continue;
    const kind = WELD_SURFACES.indexOf(b.kind) + 1;
    let last = null;
    for (let k = 0; k < 3; k++) {
      let along, across;
      if (R) {
        const d = sub(p[k], R.o);
        let th = Math.atan2(dot(d, R.y), dot(d, R.x)) - R.th0;
        th -= 2 * Math.PI * Math.floor(th / (2 * Math.PI) + 1e-6);
        if (last !== null) th -= 2 * Math.PI * Math.round((th - last) / (2 * Math.PI));   // one triangle never wraps
        last = th;
        along = th * R.r; across = dot(sub(p[k], b.a), R.d);
      } else { const d = sub(p[k], b.a); along = dot(d, b.e); across = dot(d, b.c); }
      uv.set([along / b.pitch, across / b.w, kind, b.depth], t * 12 + k * 4);
      half[t * 3 + k] = b.w / b.pitch;
    }
    count++;
  }
  return count ? { uv, half, count } : null;
}

export const SURFACE_VERTEX = {
  head: 'attribute vec4 beadUv;\nattribute float beadHalf;\nvarying vec4 vBead;\nvarying float vBeadHalf;\n',
  body: 'vBead = beadUv; vBeadHalf = beadHalf;\n',
};

/**
 * The height of the pattern, 0…1, from the marks along (u), the place across (v, −1…1) and half the width in marks (s).
 * Ripples: crescents, sharp between rounded ridges. Bands: wide, straight, flat. Cups: overlapping round arcs, one on the
 * next. Puddles: a round one with a raised rim and a dimple.
 */
export const SURFACE_FRAGMENT_HEAD = `varying vec4 vBead;
varying float vBeadHalf;
uniform float uBeadOn;
float beadHeight(float kind, float u, float v, float s) {
  if (kind < 1.5) return sqrt(abs(sin(3.14159265 * (u + 0.75 * s * v * v))));
  if (kind < 2.5) { float f = fract(u); return smoothstep(0.0, 0.2, f) * (1.0 - smoothstep(0.8, 1.0, f)); }
  if (kind < 3.5) { float r = max(s, 0.8); float x = clamp(v * s, -r, r); float f = fract(u + 1.6 * sqrt(max(r * r - x * x, 0.0))); return smoothstep(0.0, 0.18, f) * (1.0 - 0.7 * f); }
  float r = length(vec2(fract(min(u, ceil(u) - 0.0005)) - 0.5, v * s)) / min(0.5, max(s, 0.1));
  return r >= 1.0 ? 0.0 : smoothstep(0.05, 0.62, r) * (1.0 - 0.6 * smoothstep(0.75, 1.0, r)) + 0.1;
}
`;
// after the surface normal is known: darken the low places and tilt the normal by the height's slope on screen (no tangents)
export const SURFACE_FRAGMENT_BODY = `if (vBead.z > 0.5 && uBeadOn > 0.5) {
  float beadFade = 1.0 - smoothstep(0.35, 0.7, fwidth(vBead.x));
  float beadH = beadHeight(vBead.z, vBead.x, vBead.y, vBeadHalf);
  diffuseColor.rgb *= mix(1.0, 0.62 + 0.45 * beadH, beadFade);
  float beadMm = beadH * vBead.w * beadFade;
  vec3 beadPos = -vViewPosition;
  vec3 sx = dFdx(beadPos), sy = dFdy(beadPos);
  vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
  float det = dot(sx, r1);
  vec3 grad = sign(det) * (dFdx(beadMm) * r1 + dFdy(beadMm) * r2);
  normal = normalize(abs(det) * normal - grad);
}
`;
