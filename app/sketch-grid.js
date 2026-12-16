/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-grid.js — a grid on the sketch plane, spaced in the part's unit, with snap (0.15 MW.620). DOM-free math plus one
 * drawing function. Everything stays millimeters; only the spacing is chosen from the part unit's own whole steps.
 *
 *   stepsFor(units)          the spacings the unit offers, in millimeters, smallest first (units = part.sizeUnits or null)
 *   stepFor(units, pxPerMm)  the smallest spacing that keeps lines at least MIN_PX apart on screen (the grid follows the zoom)
 *   snapTo(v, step)          the nearest line, tidied (no 19.049999999999997)
 *   stepWords(mm, units)     "10 mm", "1 cm", "1/4 in", "1 ft" for a button or a tooltip
 *   lines(step, lo, hi)      the line positions between lo and hi (mm), and which are major (every fifth)
 *   draw(ctx, view, size, units, colors)   the lines of the grid (the sketch's own origin is the zero line)
 *   readGrid(v)              a spacing of one's own kept with the part → { step (mm), every (minor squares per major line) } or null
 *   drawStep(own, pxPerMm)   the lines drawn for it: its own step, or whole groups of it when too dense (the snap keeps the step)
 * The grid starts at the sketch's origin: a sketch on a plane far from the part's origin has its lines from its own origin.
 */
const INCH = 25.4;
export const MIN_PX = 9;
const clean = (x) => Number(x.toPrecision(12)) + 0;
const mul = (list, k) => list.map((v) => clean(v * k));

const MM = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000];
const CM = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];
const M = [0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1, 2, 5, 10, 50, 100];
const IN = [1 / 64, 1 / 32, 1 / 16, 1 / 8, 1 / 4, 1 / 2, 1, 2, 6, 12, 36, 120, 480, 1200];
const IN_DEC = [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 12, 36, 120, 480, 1200];

/* 0.15 MW.620: decimal feet (0.1, 0.25, 0.5 ft under 1 ft lines) and a unit of one's own. */
const FT = [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 50, 100, 500, 1000];
const OWN = [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 50, 100, 500, 1000];
export const GRID_MM = Object.freeze([0.001, 100000]);
export function readGrid(v) {
  if (!v || typeof v !== 'object') return null;
  const step = Number(v.step), every = v.every === undefined ? 5 : Number(v.every);
  return step >= GRID_MM[0] && step <= GRID_MM[1] && Number.isInteger(every) && every >= 1 && every <= 64 ? { step, every } : null;
}
export function drawStep(own, pxPerMm) {
  const px = pxPerMm > 0 ? pxPerMm : 1;
  let k = 1;
  while (own.step * k * px < MIN_PX) k = k < own.every ? own.every : k * 2;
  return clean(own.step * k);
}

export function stepsFor(units) {
  const u = units?.unit || 'mm';
  if (u === 'ft') return mul(FT, 304.8);
  if (u === 'own' && units.mm > 0) return mul(OWN, units.mm);
  if (u === 'cm') return mul(CM, 10);
  if (u === 'm') return mul(M, 1000);
  if (u === 'in') return mul(units.style === 'fraction' ? IN : IN_DEC, INCH);
  if (u === 'ftin') return mul(IN, INCH);
  return MM.slice();
}
export function stepFor(units, pxPerMm) {
  const list = stepsFor(units), px = pxPerMm > 0 ? pxPerMm : 1;
  return list.find((s) => s * px >= MIN_PX) || list[list.length - 1];
}
export const snapTo = (v, step) => clean(Math.round(v / step) * step);

const frac = (n) => { let num = Math.round(n * 64), den = 64; while (num % 2 === 0 && den > 1) { num /= 2; den /= 2; } return [num, den]; };
export function stepWords(mm, units) {
  const u = units?.unit || 'mm';
  if (u === 'mm') return clean(mm) + ' mm';
  if (u === 'ft') return clean(mm / 304.8) + ' ft';
  if (u === 'own') return clean(mm / units.mm) + ' ' + units.mark;
  if (u === 'cm') return clean(mm / 10) + ' cm';
  if (u === 'm') return clean(mm / 1000) + ' m';
  const inch = mm / INCH;
  if (u === 'ftin' && inch >= 12 && Math.abs(inch / 12 - Math.round(inch / 12)) < 1e-9) return clean(inch / 12) + ' ft';
  if (u === 'in' && units.style !== 'fraction') return clean(inch) + ' in';
  if (inch >= 1 && Math.abs(inch - Math.round(inch)) < 1e-9) return Math.round(inch) + ' in';
  if (inch < 1) { const [n, d] = frac(inch); return n + '/' + d + ' in'; }
  const whole = Math.floor(inch), [n, d] = frac(inch - whole);
  return whole + (n ? ' ' + n + '/' + d : '') + ' in';
}

/** Line positions from lo to hi (mm) at `step`: [{ v, major }]; every fifth line is major. */
export function lines(step, lo, hi, every = 5) {
  const out = [];
  if (!(step > 0) || !(hi > lo)) return out;
  const a = Math.ceil(lo / step - 1e-9), b = Math.floor(hi / step + 1e-9);
  if (b - a > 4000) return out;
  for (let i = a; i <= b; i++) out.push({ v: clean(i * step), major: i % every === 0 });
  return out;
}

/** 0.15 MW.745: the grid under an empty part → { step (mm), every }: the unit's own small step, a heavier line at its large one
 *  (10 mm in 100, 1/4 in in 1 in, 1 in in 1 ft); a spacing of one's own wins. */
export function floorFor(units, own = null) {
  if (own) return { step: own.step, every: own.every };
  const u = units?.unit || 'mm';
  if (u === 'mm' || u === 'cm' || u === 'm') return { step: 10, every: 10 };
  if (u === 'in') return { step: INCH / 4, every: 4 };
  if (u === 'ftin') return { step: INCH, every: 12 };
  if (u === 'ft') return { step: clean(0.1 * 304.8), every: 10 };
  return { step: stepFor(units, 1), every: 5 };
}

/** Draw the grid: view = { cx, cy, s } (s pixels per mm), size = { w, h }. Returns the step used. */
export function draw(ctx, view, size, units, { minor = '#d5dbe1', major = '#b8c2cc', own = null } = {}) {
  const step = own ? drawStep(own, view.s) : stepFor(units, view.s);
  // lines that are darker: every fifth; in decimal feet each whole foot; for one's own spacing, every `every` steps of it
  let every = 5;
  if (own) { const k = Math.round(step / own.step); every = own.every > 1 && k < own.every ? Math.round(own.every / k) : 5; }
  else if (units?.unit === 'ft' && step < 304.8 - 1e-9) every = Math.round(304.8 / step);
  const x0 = view.cx - size.w / 2 / view.s, x1 = view.cx + size.w / 2 / view.s;
  const y0 = view.cy - size.h / 2 / view.s, y1 = view.cy + size.h / 2 / view.s;
  const X = (u) => size.w / 2 + (u - view.cx) * view.s, Y = (v) => size.h / 2 - (v - view.cy) * view.s;
  ctx.save();
  ctx.lineWidth = 1; ctx.setLineDash([]);
  for (const pass of [false, true]) {
    ctx.strokeStyle = pass ? major : minor;
    ctx.globalAlpha = pass ? 0.8 : 0.55;
    ctx.beginPath();
    for (const l of lines(step, x0, x1, every)) if (l.major === pass) { const x = Math.round(X(l.v)) + 0.5; ctx.moveTo(x, 0); ctx.lineTo(x, size.h); }
    for (const l of lines(step, y0, y1, every)) if (l.major === pass) { const y = Math.round(Y(l.v)) + 0.5; ctx.moveTo(0, y); ctx.lineTo(size.w, y); }
    ctx.stroke();
  }
  ctx.restore();
  return step;
}
