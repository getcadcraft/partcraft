/* SPDX-License-Identifier: Apache-2.0 */
/**
 * part-expect.js — MW.1686: the checks a TypeScript script states itself with part.expect.* (DOM-free: page, headless tools, the part
 * package). cs-ts-part.js gathers them; they are measured on the part as it is built after the script's steps.
 *
 *   cleanExpects(list)                        → the records as a page may take them (only the known kinds and fields)
 *   bodyRows(part, regen)                     → [{ name, volume, box: { min, max }, closed }]  (mm³, mm; model Y up)
 *   runExpects(expects, part, regen)          → [{ check, expected, found, ok, line }]
 *   expectWords(row)                          → the row as one line a person reads
 */
import { t, has, fill } from './i18n.js';
import { troubles, bodiesOf as pieces } from './feature-edit.js';
import { bodiesOf as named } from './measure-points.js';
import { evaluateVars } from './params.js';

export const EXPECT_KINDS = ['bodies', 'volume', 'size', 'noFailedStep', 'parameter'];
export const MAX_EXPECTS = 100;
const AXES = ['x', 'y', 'z'];

const EN = {
  'script.expect.pass': 'Check passed: {check} — expected {expected}, found {found}',
  'script.expect.fail': 'Check failed: {check} — expected {expected}, found {found}',
  'script.expect.undone': 'A check failed, so nothing was kept.',
  'script.expect.between': 'between {min} and {max}',
  'script.expect.bodies': 'exactly {n}',
  'script.expect.no_body': 'no body named "{name}" (bodies: {names})',
  'script.expect.no_param': 'no parameter "{name}"',
  'script.expect.no_solid': 'no solid',
  'script.expect.no_failed': 'no failed step',
  'script.expect.failed_steps': '{names}',
  'script.expect.no_step': 'script.expect needs the steps applied: the checks run in the Script workspace and with an assistant\'s program.',
};
export const ew = (key, vars = {}) => (has(key) ? t(key, vars) : fill(EN[key] ?? key, vars));

const num = (v) => typeof v === 'number' && Number.isFinite(v);
const round = (v) => Math.round(v * 1e6) / 1e6;

export function cleanExpects(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const e of list.slice(0, MAX_EXPECTS)) {
    if (!e || !EXPECT_KINDS.includes(e.kind)) continue;
    const c = { kind: e.kind, line: Number.isInteger(e.line) && e.line > 0 ? e.line : 0 };
    for (const k of ['n', 'min', 'max']) if (num(e[k])) c[k] = e[k];
    if (AXES.includes(e.axis)) c.axis = e.axis;
    if (typeof e.name === 'string') c.name = e.name.slice(0, 200);
    out.push(c);
  }
  return out;
}

/** Is every edge of these triangles shared by two triangles running opposite ways? Points are matched by place. */
function closedOf(mesh, tris) {
  const pos = mesh.positions, idx = mesh.indices, ids = new Map(), edges = new Map();
  const vert = (i) => {
    const k = Math.round(pos[i * 3] * 1e5) + ',' + Math.round(pos[i * 3 + 1] * 1e5) + ',' + Math.round(pos[i * 3 + 2] * 1e5);
    let v = ids.get(k);
    if (v === undefined) ids.set(k, (v = ids.size));
    return v;
  };
  for (const tri of tris) {
    const a = vert(idx[tri * 3]), b = vert(idx[tri * 3 + 1]), c = vert(idx[tri * 3 + 2]);
    if (a === b || b === c || c === a) continue;   // a sliver with two corners in one place closes nothing and opens nothing
    for (const [p, q] of [[a, b], [b, c], [c, a]]) { const key = p < q ? p + ' ' + q : q + ' ' + p; edges.set(key, (edges.get(key) || 0) + (p < q ? 1 : -1)); }
  }
  for (const v of edges.values()) if (v !== 0) return false;
  return true;
}

export function bodyRows(part, regen) {
  const mesh = regen?.mesh;
  if (!mesh?.indices?.length) return [];
  const all = Array.from({ length: mesh.indices.length / 3 }, (_, i) => i);
  let list = named(part, regen);
  // a build that names no bodies: the separate connected pieces
  if (list.length === 1 && list[0].tris === null) {
    const p = pieces(part, regen);
    if (p.length > 1) return p.map((b, i) => ({ name: (part.name || 'Part') + ' ' + (i + 1), volume: b.volume, box: { min: b.bbox.min, max: b.bbox.max }, closed: closedOf(mesh, all) }));
  }
  return list.map((b) => {
    const tris = b.tris || all;
    let vol = 0;
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    const P = mesh.positions, I = mesh.indices;
    for (const tri of tris) {
      const a = I[tri * 3] * 3, b2 = I[tri * 3 + 1] * 3, c = I[tri * 3 + 2] * 3;
      vol += (P[a] * (P[b2 + 1] * P[c + 2] - P[b2 + 2] * P[c + 1]) - P[a + 1] * (P[b2] * P[c + 2] - P[b2 + 2] * P[c]) + P[a + 2] * (P[b2] * P[c + 1] - P[b2 + 1] * P[c])) / 6;
      for (const p of [a, b2, c]) for (let k = 0; k < 3; k++) { if (P[p + k] < lo[k]) lo[k] = P[p + k]; if (P[p + k] > hi[k]) hi[k] = P[p + k]; }
    }
    // one body: the build's own figure (exact with the exact kernel), the same as Mass properties shows
    if (list.length === 1 && num(regen.stats?.volume)) vol = regen.stats.volume;
    return { name: b.name || part.name || 'Body', volume: round(vol), box: { min: lo.map(round), max: hi.map(round) }, closed: closedOf(mesh, tris) };
  });
}

export function runExpects(expects, part, regen) {
  const list = cleanExpects(expects);
  if (!list.length) return [];
  const bodies = bodyRows(part, regen);
  const between = (e) => ew('script.expect.between', { min: e.min, max: e.max });
  const within = (e, v) => v >= e.min - 1e-9 * Math.max(1, Math.abs(e.min)) && v <= e.max + 1e-9 * Math.max(1, Math.abs(e.max));
  const pick = (name) => (name === undefined ? null : bodies.find((b) => b.name === name));
  const noBody = (name) => ew('script.expect.no_body', { name, names: bodies.map((b) => b.name).join(', ') || '-' });
  return list.map((e) => {
    const row = (check, expected, found, ok) => ({ check, expected, found, ok, line: e.line });
    if (e.kind === 'bodies') return row('bodies', ew('script.expect.bodies', { n: e.n }), bodies.length, bodies.length === e.n);
    if (e.kind === 'volume') {
      const check = e.name === undefined ? 'volume' : 'volume of ' + e.name;
      const b = pick(e.name);
      if (e.name !== undefined && !b) return row(check, between(e), noBody(e.name), false);
      if (!bodies.length) return row(check, between(e), ew('script.expect.no_solid'), false);
      const v = b ? b.volume : round(regen.stats?.volume ?? bodies.reduce((s, x) => s + x.volume, 0));
      return row(check, between(e), v, within(e, v));
    }
    if (e.kind === 'size') {
      const check = 'size ' + e.axis + (e.name === undefined ? '' : ' of ' + e.name);
      const b = pick(e.name);
      if (e.name !== undefined && !b) return row(check, between(e), noBody(e.name), false);
      const boxes = b ? [b] : bodies;
      if (!boxes.length) return row(check, between(e), ew('script.expect.no_solid'), false);
      const k = AXES.indexOf(e.axis);
      const v = round(Math.max(...boxes.map((x) => x.box.max[k])) - Math.min(...boxes.map((x) => x.box.min[k])));
      return row(check, between(e), v, within(e, v));
    }
    if (e.kind === 'parameter') {
      const ev = part.params ? evaluateVars(part.params) : null;
      const v = ev && ev.values.has(e.name) ? ev.values.get(e.name) : null;
      if (v === null) return row('parameter ' + e.name, between(e), ew('script.expect.no_param', { name: e.name }), false);
      return row('parameter ' + e.name, between(e), round(v), within(e, v));
    }
    const bad = [...troubles(part, regen)].map(([id, m]) => (part.features.find((f) => f.id === id)?.name || id) + ': ' + (m.message || m.status));
    return row('noFailedStep', ew('script.expect.no_failed'), bad.length ? bad.join('; ') : ew('script.expect.no_failed'), !bad.length);
  });
}

export const expectWords = (row) => ew(row.ok ? 'script.expect.pass' : 'script.expect.fail', { check: row.check, expected: row.expected, found: row.found });
