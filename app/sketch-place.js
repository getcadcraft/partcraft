/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-place.js — 0.16 MW.1584: a whole sketch moved and turned from the model view (DOM-free).
 *
 * A sketch step may carry `place: { u, v, w, turn }`: first a turn about the plane's normal through the sketch origin (degrees,
 * counterclockwise seen from the side the normal points to), then a shift along the plane's own x (u) and y (v) and square to
 * the plane (w), in mm. The step keeps its plane or face reference, so it still follows it; inside the sketch nothing changes.
 * The frame is moved in one place for each kernel (kernel.js and brep.js `sketch`), with placeFrame.
 */
import * as S from './sketch.js';

export const KEYS = ['u', 'v', 'w', 'turn'];
export const LIMIT = { u: 1e6, v: 1e6, w: 1e6, turn: 36000 };
/** The parameter target of a placement number (params-part.js), so an equation can drive it: "f1.placeU". */
export const PARAM_FIELD = { u: 'placeU', v: 'placeV', w: 'placeW', turn: 'placeTurn' };

export const zeroPlace = () => ({ u: 0, v: 0, w: 0, turn: 0 });
export const isZero = (p) => !p || KEYS.every((k) => !p[k]);

/** A placement from a file or a script: null when it is damaged; absent numbers are 0. */
export function cleanPlace(p) {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return null;
  const out = zeroPlace();
  for (const k of KEYS) {
    if (p[k] === undefined) continue;
    if (typeof p[k] !== 'number' || !Number.isFinite(p[k]) || Math.abs(p[k]) > LIMIT[k]) return null;
    out[k] = p[k] === 0 ? 0 : p[k];
  }
  return out;
}

/** cos and sin of a turn in degrees, exact at the quarter turns. */
function cosSin(deg) {
  const d = ((deg % 360) + 360) % 360;
  if (d === 0) return [1, 0];
  if (d === 90) return [0, 1];
  if (d === 180) return [-1, 0];
  if (d === 270) return [0, -1];
  return [Math.cos(d * Math.PI / 180), Math.sin(d * Math.PI / 180)];
}

/** The plane's frame {o, x, y, n} with the placement applied. No placement (or all zeros): the very same frame object. */
export function placeFrame(frame, place) {
  if (!frame || frame.round || isZero(place)) return frame;
  const { u = 0, v = 0, w = 0, turn = 0 } = place;
  const { o, x, y, n } = frame;
  const [c, s] = cosSin(turn);
  const at = (k) => o[k] + u * x[k] + v * y[k] + w * n[k];
  return {
    ...frame,
    o: [at(0), at(1), at(2)],
    x: turn ? [0, 1, 2].map((k) => c * x[k] + s * y[k]) : x,
    y: turn ? [0, 1, 2].map((k) => -s * x[k] + c * y[k]) : y,
  };
}

export const usesSketchPlace = (part) => part.features.some((f) => f.type === 'sketch' && !isZero(f.place));

// ------------------------------------------------------------- what keeps a sketch from moving as one piece

/** Entities that follow something outside the sketch: { model: [ids] (edges, cuts, outlines, reference geometry, named spots),
 *  sketches: [ids] (projected from another sketch) }. */
export function linksOf(sk) {
  const model = [], sketches = [];
  for (const e of sk?.entities || []) {
    if (e.src?.sketch) sketches.push(e.id);
    else if (e.proj || e.cut || e.src?.feature || e.spot) model.push(e.id);
  }
  return { model, sketches };
}

/** How many of them are curves a person sees as "lines" (a projected line's points come with it and are not counted twice). */
export function linkCounts(sk) {
  const L = linksOf(sk), used = new Set();
  for (const e of sk?.entities || []) for (const k of ['p1', 'p2', 'c', 's', 'e', 'm', 'a', 'p0']) if (typeof e[k] === 'string') used.add(e[k]);
  const curves = (ids) => ids.filter((id) => { const e = S.byId(sk, id); return e && (e.type !== 'point' || !used.has(id)); }).length;
  return { model: curves(L.model), sketches: curves(L.sketches), total: curves(L.model) + curves(L.sketches) };
}

/** Keep them as plain lines: the links are dropped and each gets a fix relation, so it stays where it is in the sketch. */
export function unlink(sk) {
  const L = linksOf(sk);
  const fixed = new Set(sk.constraints.filter((c) => c.type === 'fix' && c.refs.length === 1).map((c) => c.refs[0]));
  for (const id of [...L.model, ...L.sketches]) {
    const e = S.byId(sk, id);
    if (!e) continue;
    delete e.proj; delete e.cut; delete e.src; delete e.spot; delete e.broken;
    if (!fixed.has(id)) { try { S.addConstraint(sk, 'fix', [id]); fixed.add(id); } catch { /* a kind that takes no fix relation: it has no link to follow now either */ } }
  }
  return L.model.length + L.sketches.length;
}

/** Why the sketch step cannot be moved: 'linked' (another file's), 'round' (wrapped on a round face), 'not_sketch', or ''. */
export function refusal(f) {
  if (!f || f.type !== 'sketch') return 'not_sketch';
  if (f.linked) return 'linked';
  if (f.plane?.kind === 'round') return 'round';
  return '';
}
