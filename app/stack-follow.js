/* SPDX-License-Identifier: Apache-2.0 */
/**
 * stack-follow.js — a stack-up link that takes its tolerance (and size) from a dimension on its part's drawing and follows it
 * when the drawing or the part changes (0.16 MW.1128). DOM-free; the drawing's own functions do the measuring (the page gives
 * `measureOf`).
 *
 *   A tied link: { source: 'dim', ref: <dimension id 'm<n>'>, nominal, up, lo, ... } — the stored numbers are what the file
 *   held when it was last saved; the live numbers come from the drawing.
 *   LINEAR       the dimension types that measure a length between two things (not radius, diameter, angle, callout, model)
 *   tolOf(dim) → { up, lo } in mm | null     sym ±v; dev and limits keep signed deviations (plus, minus), lo = the smaller; a fit code is not read
 *   dimChoices(part) → [{ id, up, lo }]        one per toleranced linear dimension of the part's drawing
 *   followLink(link, part, measured?) → { up, lo, nominal, state: 'ok' | 'gone' | 'lost', sized, changed: [{ what, was, now }] }
 *     measured = { value (mm), lost } | null | undefined (no size known: the stored size stays)
 *   followStack(stack, partOf, measureOf?) → { stack (live numbers put in), changes: [{ link, label, what, was, now }], states: Map(link id → state) }
 */
export const LINEAR = ['h', 'v', 'aligned'];
export const TOL_READ = ['sym', 'dev', 'limits'];   // 'fit' codes are not read in this row
export const REF = /^m[1-9]\d{0,5}$/;

const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const same = (a, b) => Math.abs(a - b) <= 1e-9;

export function tolOf(dim) {
  const o = dim?.tol;
  if (!o || !TOL_READ.includes(o.kind)) return null;
  if (o.kind === 'sym') return fin(o.v) && o.v >= 0 ? { up: o.v, lo: -o.v } : null;
  if (!fin(o.plus) || !fin(o.minus)) return null;
  return { up: Math.max(o.plus, o.minus), lo: Math.min(o.plus, o.minus) };
}

const usable = (d) => !!d && LINEAR.includes(d.type) && !!tolOf(d);

export function dimChoices(part) {
  const out = [];
  for (const d of part?.drawing?.dims || []) if (usable(d)) out.push({ id: d.id, ...tolOf(d) });
  return out;
}

export function followLink(link, part, measured) {
  const dim = (part?.drawing?.dims || []).find((d) => d.id === link.ref);
  const keep = { up: link.up, lo: link.lo, nominal: link.nominal, changed: [] };
  if (!usable(dim)) return { ...keep, state: 'gone', sized: false };
  const tol = tolOf(dim);
  const lost = !!measured && !!measured.lost;
  const sized = !!measured && !lost && fin(measured.value) && measured.value >= 0;
  const nominal = sized ? Math.round(measured.value * 1e6) / 1e6 : link.nominal;
  const changed = [];
  if (!same(tol.up, link.up) || !same(tol.lo, link.lo)) changed.push({ what: 'tol', was: { up: link.up, lo: link.lo }, now: { up: tol.up, lo: tol.lo } });
  if (sized && !same(nominal, link.nominal)) changed.push({ what: 'size', was: link.nominal, now: nominal });
  return { up: tol.up, lo: tol.lo, nominal, state: lost ? 'lost' : 'ok', sized, changed };
}

/** The stack with every tied link's numbers live (a copy: the stack in the file is not touched) and what differs from the file. */
export function followStack(stack, partOf, measureOf) {
  const changes = [], states = new Map();
  const links = (stack.links || []).map((l) => {
    if (l.source !== 'dim' || !l.inst) return l;
    const part = partOf(l.inst);
    const r = followLink(l, part, measureOf ? measureOf(l.inst, l.ref) : undefined);
    states.set(l.id, { state: r.state, sized: r.sized });
    for (const c of r.changed) changes.push({ link: l.id, label: l.label || '', ...c });
    return { ...l, up: r.up, lo: r.lo, nominal: r.nominal };
  });
  return { stack: { ...stack, links }, changes, states };
}

/** Bring the stored numbers of the tied links up to the live ones (the stack is changed in place); → how many links changed. */
export function accept(stack, followed) {
  let n = 0;
  for (const l of stack.links || []) {
    const f = followed.stack.links.find((x) => x.id === l.id);
    if (!f || l.source !== 'dim') continue;
    if (!same(f.up, l.up) || !same(f.lo, l.lo) || !same(f.nominal, l.nominal)) { l.up = f.up; l.lo = f.lo; l.nominal = f.nominal; n++; }
  }
  return n;
}

/** The tie's first look: the size the dimension measures against the link's size → { take, was, warn } (MW.1128 step 8). */
export function tieCheck(linkNominal, measured) {
  if (!measured || measured.lost || !fin(measured.value)) return { take: false, warn: false };
  const d = Math.abs(measured.value - linkNominal);
  const take = d > 0.01;
  const warn = d > 0.1 * Math.max(Math.abs(linkNominal), 1e-9) && d > 0.01;
  return { take, warn, was: linkNominal, now: measured.value };
}

const f4 = (v) => String(Number((Math.abs(v) < 1e-12 ? 0 : v).toFixed(4)));
/** A tolerance in words: "±0.2" when it is symmetric, else "+0.1 / −0.05". */
export function tolWords(up, lo) {
  if (same(up, -lo)) return '±' + f4(up);
  const s = (v) => (v >= 0 ? '+' : '−') + f4(Math.abs(v));
  return s(up) + ' / ' + s(lo);
}
