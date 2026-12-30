/* SPDX-License-Identifier: Apache-2.0 */
/**
 * restore-diff.js — 0.16 MW.1375: what differs between two saved states of a part, step by step, and bringing one of those
 * differences back into the part as it is (DOM-free; the window, the assistant tools and the tests use it).
 *
 *   normalize(text) → the part text read by the loader (the same upgrade Open runs) as plain data
 *   diffParts(then, now) → { steps: [{ key, id, thenId, kind, name, state, moved, values, more }], named, materials, configs, other, counts }
 *     state: 'same' | 'changed' | 'added' | 'removed' | 'moved'.  A value: { ref, label, path, then, now, unit, back, driven? }
 *   plan(part, then, ref) → { part (a new read part), label: { what, step }, ids (the steps it touched), edges }   throws a Refusal
 *     ref: a value's ref, 'step:<id>' (all the values of a step) or 'put:<thenId>' (a removed step back at its place)
 *   newFailures(before, after) → [{ id, message }]   the steps that fail after and did not before (two rebuild results)
 *
 * Matching: a step keeps its id through edits; a step whose id is gone or now names another kind is matched by kind and name,
 * the nearest place first. Things that are not design are left out (NOT_DESIGN).
 *
 * 0.16 MW.1806, diffParts(then, now, { ids: false }): two files that share no ids. Steps are paired by kind and name (nearest
 * place first), the rest by kind and order; then `then` is rewritten in the ids of `now` (steps, sketch items, relations, face
 * names) so that references compare through the pairing. Numbers within 1e-9 are the same, the part's own name is left out, and
 * the result is for reading only (no value can be brought back).
 */
import * as P from './part.js';
import { snapshotText } from './restore-pc.js';
import { PARAM_FIELDS, applyPartParams } from './params-part.js';
import { CONSTRAINTS, pointsOf } from './sketch.js';
import { solveSketch } from './solver.js';
import { t } from './i18n.js';

/** Top-level keys of a part file that are not design: the file's own numbering, what the window keeps, records of the past. */
export const NOT_DESIGN = new Set(['format', 'version', 'formatVersion', 'seq', 'attachments', 'openReport', 'exportRecord', 'exportSavedView',
  'exportVisibleOnly', 'exportOnSave', 'combView', 'homeView', 'savedViews', 'deleted', 'printFindings', 'webPage', 'paramForm', 'paramSweep', 'simKept', 'askPins',
  'checks', 'checksAuto']);
const HANDLED = new Set(['features', 'params', 'configs', 'material', 'bodyInfo', 'faceColors', 'featureColors', 'addonData']);
export const RELATIONS_LISTED = 20;

export class Refusal extends Error {
  constructor(code, vars = {}) { super(t(code, vars)); this.code = code; this.vars = vars; }
}

const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export function equal(a, b) {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && equal(a[k], b[k]));
}

export function normalize(text) { return JSON.parse(P.toJSON(P.readPart(text))); }
/** The part as it is, as plain data to compare. The part is only read. */
export const dataOf = (part) => normalize(snapshotText(part));

// ---------------------------------------------------------------- steps
function match(a, b, ids = true) {
  const pairs = new Map();   // now index → then index
  const used = new Set();
  const byId = new Map(a.map((f, i) => [f.id, i]));
  if (ids) b.forEach((f, j) => { const i = byId.get(f.id); if (i !== undefined && a[i].type === f.type) { pairs.set(j, i); used.add(i); } });
  b.forEach((f, j) => {
    if (pairs.has(j)) return;
    let best = -1;
    a.forEach((g, i) => { if (!used.has(i) && g.type === f.type && g.name === f.name && (best < 0 || Math.abs(i - j) < Math.abs(best - j))) best = i; });
    if (best >= 0) { pairs.set(j, best); used.add(best); }
  });
  if (!ids) {   // renamed steps: by kind, in order
    let from = 0;
    const left = new Map();
    a.forEach((g, i) => { if (!used.has(i)) (left.get(g.type) || left.set(g.type, []).get(g.type)).push(i); });
    b.forEach((f, j) => { if (!pairs.has(j) && left.get(f.type)?.length) { from = left.get(f.type).shift(); pairs.set(j, from); used.add(from); } });
  }
  return { pairs, used };
}

// ---------------------------------------------------------------- two files: the first one written in the ids of the second
const curvesOf = (sk) => (sk?.entities || []).filter((e) => e.type !== 'point');

/** then item id → now item id, for two sketches: curves in order (with their points), then the points no curve uses. */
function lineUp(a, b) {
  const map = new Map(), ac = curvesOf(a), bc = curvesOf(b);
  const lined = ac.length === bc.length && ac.every((e, i) => e.type === bc[i].type && pointsOf(e).length === pointsOf(bc[i]).length);
  if (!lined) return { map, lined, n: ac.length, m: bc.length };
  const taken = new Set();
  const put = (x, y) => { if (!map.has(x) && !taken.has(y)) { map.set(x, y); taken.add(y); } };
  ac.forEach((e, i) => { put(e.id, bc[i].id); const bp = pointsOf(bc[i]); pointsOf(e).forEach((p, k) => put(p, bp[k])); });
  const loose = (sk, used) => sk.entities.filter((e) => e.type === 'point' && !used.has(e.id));
  const bl = loose(b, taken);
  loose(a, map).forEach((p, i) => { if (bl[i]) put(p.id, bl[i].id); });
  return { map, lined, n: ac.length, m: bc.length };
}

/** `value` with feature ids, and the item ids of the sketch in scope, taken through the pairing. */
function rewrite(value, ctx, items) {
  const one = (s) => {
    if (ctx.steps.has(s)) return ctx.steps.get(s);
    if (items?.has(s)) return items.get(s);
    if (!/(^|[@~])f\d+\./.test(s)) return s;
    // a face name, "f2.side:l12": the step, and the item of the sketch that step was made from
    return s.replace(/(^|[@~])(f\d+)\.([^@~]*)/g, (all, lead, id, rest) => {
      const own = ctx.items.get(ctx.sketchOf.get(id));
      return lead + (ctx.steps.get(id) || id) + '.' + (own ? rest.replace(/(?<=[:_])[a-z]{1,2}\d+/g, (e) => own.get(e) || e) : rest);
    });
  };
  if (typeof value === 'string') return one(value);
  if (Array.isArray(value)) return value.map((v) => rewrite(v, ctx, items));
  if (!isObj(value)) return value;
  const scope = typeof value.sketch === 'string' ? ctx.items.get(value.sketch) || items : items;
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [ctx.steps.get(k) || (k.includes('.') ? one(k) : k), rewrite(v, ctx, scope)]));
}

/** Relations paired by what they are and what they tie (never by id), and given the id of their partner. */
function alignRelations(a, b) {
  const sign = (c) => c.type + '|' + [...(c.refs || [])].sort().join(',') + '|' + (c.kind || '');
  const left = new Map();
  for (const c of b.constraints) (left.get(sign(c)) || left.set(sign(c), []).get(sign(c))).push(c);
  const map = new Map();
  let gone = 0;
  for (const c of a.constraints) {
    const q = left.get(sign(c));
    let partner = q?.find((x) => near(x.value, c.value));
    if (partner) q.splice(q.indexOf(partner), 1); else partner = q?.shift();
    map.set(c.id, partner ? partner.id : 'gone:' + ++gone);
    c.id = map.get(c.id);
    if (partner) c.refs = partner.refs;
  }
  return map;
}

/** Numbers of `a` that differ from `b` only in the last digits take b's. */
function snap(a, b) {
  if (typeof a === 'number' && typeof b === 'number') return near(a, b) ? b : a;
  if (Array.isArray(a)) return Array.isArray(b) ? a.map((v, i) => snap(v, b[i])) : a;
  if (isObj(a) && isObj(b)) for (const k of Object.keys(a)) if (Object.prototype.hasOwnProperty.call(b, k)) a[k] = snap(a[k], b[k]);
  return a;
}

function inIdsOf(then, now, pairs) {
  const a = then.features || [], b = now.features || [];
  const ctx = { steps: new Map(), items: new Map(), sketchOf: new Map() };
  const partner = new Map([...pairs].map(([j, i]) => [i, j]));
  let fresh = 9000000;
  a.forEach((f, i) => {
    ctx.steps.set(f.id, partner.has(i) ? b[partner.get(i)].id : 'f' + ++fresh);
    if (typeof f.sketch === 'string') ctx.sketchOf.set(f.id, f.sketch);
  });
  const odd = new Map();   // now id of a sketch step → { n, m } when the two sketches cannot be lined up
  a.forEach((f, i) => {
    if (f.type !== 'sketch' || !partner.has(i)) return;
    const g = b[partner.get(i)], l = lineUp(f.sketch, g.sketch);
    if (!l.lined) { odd.set(g.id, { n: l.n, m: l.m }); return; }
    let gone = 0;
    for (const e of f.sketch.entities) if (!l.map.has(e.id)) l.map.set(e.id, 'gone:e' + ++gone);
    ctx.items.set(f.id, l.map);
  });
  const relations = new Map();   // then sketch step id → Map(relation id → id)
  const features = a.map((f, i) => {
    const g = partner.has(i) ? b[partner.get(i)] : null;
    const own = ctx.items.get(f.type === 'sketch' ? f.id : f.sketch);
    const { id, type, name, sketch, ...rest } = f;
    const out = { id: ctx.steps.get(id), type, name, ...rewrite(rest, ctx, own) };
    if (sketch !== undefined) out.sketch = rewrite(sketch, ctx, own);
    if (g && type === 'sketch' && ctx.items.has(id)) relations.set(id, alignRelations(out.sketch, g.sketch));
    return g ? snap(out, g) : out;
  });
  const target = (s) => {
    const [id, field] = String(s).split('.');
    if (!ctx.steps.has(id)) return s;
    return ctx.steps.get(id) + (field === undefined ? '' : '.' + (relations.get(id)?.get(field) || field));
  };
  const out = { ...then, features };
  if (then.params) out.params = { ...then.params, links: (then.params.links || []).map((l) => ({ ...l, target: target(l.target) })) };
  if (then.configs?.rows) out.configs = { ...then.configs, rows: then.configs.rows.map((r) => ({ ...r, values: isObj(r.values) ? Object.fromEntries(Object.entries(r.values).map(([k, v]) => [target(k), v])) : r.values })) };
  for (const k of ['bodyInfo', 'featureColors', 'faceColors']) if (then[k]) out[k] = Object.fromEntries(Object.entries(then[k]).map(([key, v]) => [rewrite(key, ctx), v]));
  delete out.name;
  const lost = a.flatMap((f, i) => (partner.has(i) ? [] : [{ id: ctx.steps.get(f.id), name: f.name }]));
  return { then: out, now: { ...now, name: undefined }, odd, lost };
}
/** The matched steps that kept their order (longest rising run); the others moved. */
function stayed(seq) {
  const tails = [], prev = new Array(seq.length).fill(-1);
  seq.forEach(([, i], k) => {
    let lo = 0, hi = tails.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (seq[tails[m]][1] < i) lo = m + 1; else hi = m; }
    if (lo) prev[k] = tails[lo - 1];
    tails[lo] = k;
  });
  const out = new Set();
  for (let k = tails.length ? tails[tails.length - 1] : -1; k >= 0; k = prev[k]) out.add(seq[k][0]);
  return out;
}

const OWN_LABELS = {
  name: 'restore.diff.f.name', suppressed: 'restore.diff.f.suppressed', through: 'restore.diff.f.through', op: 'restore.diff.f.op',
  end: 'restore.diff.f.end', kind: 'restore.diff.f.kind', edges: 'restore.diff.f.edges', faces: 'restore.diff.f.faces', reverse: 'restore.diff.f.reverse',
  sketch: 'restore.diff.f.sketch', plane: 'restore.diff.f.plane', seeds: 'restore.diff.f.seeds',
};   // i18n-keys: restore.diff.f.name restore.diff.f.suppressed restore.diff.f.through restore.diff.f.op restore.diff.f.end restore.diff.f.kind restore.diff.f.edges restore.diff.f.faces restore.diff.f.reverse restore.diff.f.sketch restore.diff.f.plane restore.diff.f.seeds
function fieldLabel(type, key) {
  const spec = PARAM_FIELDS[type]?.[key];
  if (spec) return spec.label;
  return OWN_LABELS[key] ? t(OWN_LABELS[key]) : key;
}
const fieldUnit = (type, key) => { const k = PARAM_FIELDS[type]?.[key]?.kind; return k === 'length' ? 'mm' : k === 'angle' ? 'deg' : ''; };

const linkTargets = (data) => new Set((data.params?.links || []).map((l) => l.target));

/** Equal but for the last digits a solver leaves (1e-9 of a millimeter): such a point has not moved. */
function near(a, b) {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a));
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return a === b;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => near(a[k], b[k]));
}

/** The fields of one step that differ. → { values, more } */
function stepValues(then, now, driven, odd) {
  const values = [];
  let more = 0, relations = 0;
  const at = (...p) => ['features', { id: now.id }, ...p];
  const add = (key, v) => values.push({ ref: 'v:' + now.id + ':' + key, path: key, back: true, unit: '', ...v });
  const keys = new Set([...Object.keys(then), ...Object.keys(now)]);
  keys.delete('id'); keys.delete('type');
  for (const k of keys) {
    if (equal(then[k], now[k])) continue;
    if (k === 'sketch' && now.type === 'sketch' && isObj(then[k]) && isObj(now[k])) {
      const o = odd?.get(now.id);
      if (o) add('sketch', { label: t(o.n === o.m ? 'restore.diff.sketch_kinds' : 'restore.diff.sketch_differs', o), then: undefined, now: undefined, back: false, whole: true });
      else sketch(then[k], now[k]);
      continue;
    }
    const d = driven.has(now.id + '.' + k);
    if (k === 'sketch' && near(then[k], now[k])) continue;
    add(k, { label: fieldLabel(now.type, k), then: then[k], now: now[k], unit: fieldUnit(now.type, k), ops: [{ path: at(k), value: then[k] }], ...(d ? { driven: true, back: false } : {}) });
  }
  return { values, more };

  function relation(key, c, state) {
    relations++;
    if (relations > RELATIONS_LISTED) { more++; return; }
    const what = CONSTRAINTS[c.type]?.label || c.type;
    add(key, { label: t(state === 'added' ? 'restore.diff.rel_added' : 'restore.diff.rel_removed', { what }), then: state === 'removed' ? what + ' (' + (c.refs || []).join(', ') + ')' : undefined,
      now: state === 'added' ? what + ' (' + (c.refs || []).join(', ') + ')' : undefined, back: false });
  }
  function sketch(a, b) {
    const dims = b.constraints.filter((c) => CONSTRAINTS[c.type]?.dim && !c.driven).map((c) => c.id);
    const ac = new Map(a.constraints.map((c) => [c.id, c])), bc = new Map(b.constraints.map((c) => [c.id, c]));
    for (const c of b.constraints) {
      const old = ac.get(c.id);
      if (!old || old.type !== c.type) { relation('sketch.c.' + c.id + '.added', c, 'added'); if (old) relation('sketch.c.' + c.id + '.removed', old, 'removed'); continue; }
      if (equal(old, c)) continue;
      if (CONSTRAINTS[c.type]?.dim && old.value !== c.value && !c.driven) {
        const n = dims.indexOf(c.id) + 1, d = driven.has(now.id + '.' + c.id);
        add('sketch.d.' + c.id, { label: 'D' + n + ' (' + CONSTRAINTS[c.type].label + ')', then: old.value, now: c.value, unit: c.type === 'angle' ? 'deg' : 'mm',
          ops: [{ path: at('sketch', 'constraints', { id: c.id }, 'value'), value: old.value }], solve: true, ...(d ? { driven: true, back: false } : {}) });
      }
      if (!equal(old.refs, c.refs)) add('sketch.c.' + c.id + '.refs', { label: CONSTRAINTS[c.type]?.label || c.type, then: (old.refs || []).join(', '), now: (c.refs || []).join(', '), back: false });
    }
    for (const c of a.constraints) if (!bc.has(c.id)) relation('sketch.c.' + c.id + '.removed', c, 'removed');
    const ae = new Map(a.entities.map((e) => [e.id, e])), be = new Map(b.entities.map((e) => [e.id, e]));
    for (const e of b.entities) {
      const old = ae.get(e.id);
      if (!old || old.type !== e.type) { add('sketch.e.' + e.id, { label: t('restore.diff.ent_added', { id: e.id }), then: undefined, now: e.type, back: false }); continue; }
      if (near(old, e)) continue;
      const move = e.type === 'point';
      add('sketch.e.' + e.id, { label: t(move ? 'restore.diff.point_moved' : 'restore.diff.ent_changed', { id: e.id }), then: move ? [old.x, old.y] : old, now: move ? [e.x, e.y] : e, unit: move ? 'mm' : '',
        ops: [{ path: at('sketch', 'entities', { id: e.id }), value: old }], solve: true });
    }
    for (const e of a.entities) if (!be.has(e.id)) add('sketch.e.' + e.id, { label: t('restore.diff.ent_removed', { id: e.id }), then: e.type, now: undefined, back: false });
    const rest = (s) => { const { entities, constraints, seq, ...r } = s; return r; };
    const ra = rest(a), rb = rest(b);
    for (const k of new Set([...Object.keys(ra), ...Object.keys(rb)])) if (!equal(ra[k], rb[k])) add('sketch.' + k, { label: k, then: ra[k], now: rb[k], ops: [{ path: at('sketch', k), value: ra[k] }], solve: true });
  }
}

// ---------------------------------------------------------------- the other groups
function listGroup(a, b, key, kind, make) {
  const out = [];
  const am = new Map((a || []).map((x) => [x[key], x])), bm = new Map((b || []).map((x) => [x[key], x]));
  for (const k of new Set([...am.keys(), ...bm.keys()])) if (!equal(am.get(k), bm.get(k))) out.push(make(k, am.get(k), bm.get(k)));
  return out;
}

export function diffParts(then, now, { ids = true } = {}) {
  const a0 = then.features || [];
  let a = a0, b = now.features || [];
  const { pairs, used } = match(a, b, ids);
  let odd = null, lost = null;
  if (!ids) { ({ then, now, odd, lost } = inIdsOf(then, now, pairs)); a = then.features; b = now.features; }
  const kept = stayed([...pairs].sort((x, y) => x[0] - y[0]));
  const driven = linkTargets(now);
  const steps = b.map((f, j) => {
    const i = pairs.get(j);
    if (i === undefined) return { key: f.id, id: f.id, thenId: null, kind: f.type, name: f.name, state: 'added', moved: false, values: [], more: 0 };
    const { values, more } = stepValues(a[i], f, driven, odd), moved = !kept.has(j);
    return { key: f.id, id: f.id, thenId: a0[i].id, kind: f.type, name: f.name, state: values.length || more ? 'changed' : moved ? 'moved' : 'same', moved, values, more };
  });
  // removed steps, each after the step that was before it then
  const nowOf = new Map([...pairs].map(([j, i]) => [i, b[j].id]));
  let after = null;
  a.forEach((f, i) => {
    if (used.has(i)) { after = nowOf.get(i); return; }
    const at = after === null ? 0 : steps.findIndex((s) => s.key === after) + 1;
    const key = 'then:' + a0[i].id;
    steps.splice(at, 0, { key, id: null, thenId: a0[i].id, kind: f.type, name: f.name, state: 'removed', moved: false, values: [], more: 0 });
    after = key;
  });

  const named = [
    ...listGroup(then.params?.vars, now.params?.vars, 'name', 'var', (name, x, y) => ({ ref: 'var:' + name, path: name, label: name, then: x?.expr, now: y?.expr, unit: '', back: true,
      ops: [{ path: ['params', 'vars', { name }], value: x }] })),
    ...listGroup(then.params?.links, now.params?.links, 'target', 'link', (target, x, y) => ({ ref: 'link:' + target, path: target, label: targetLabel(y ? now : then, target), then: x ? '= ' + x.expr : undefined, now: y ? '= ' + y.expr : undefined, unit: '', back: true,
      ops: [{ path: ['params', 'links', { target }], value: x }] })),
  ];

  const materials = [];
  const one = (ref, label, x, y, path) => { if (!equal(x, y)) materials.push({ ref, path: ref, label, then: x, now: y, unit: '', back: true, ops: [{ path, value: x }] }); };
  one('mat', t('restore.diff.material'), then.material, now.material, ['material']);
  for (const id of new Set([...Object.keys(then.bodyInfo || {}), ...Object.keys(now.bodyInfo || {})])) {
    const x = then.bodyInfo?.[id] || {}, y = now.bodyInfo?.[id] || {};
    for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) {
      one('body:' + id + ':' + k, t(k === 'color' ? 'restore.diff.body_color' : k === 'material' ? 'restore.diff.body_material' : 'restore.diff.body_other', { body: y.name || x.name || id, what: k }), x[k], y[k], ['bodyInfo', id, k]);
    }
  }
  for (const id of new Set([...Object.keys(then.featureColors || {}), ...Object.keys(now.featureColors || {})])) {
    const f = b.find((s) => s.id === id) || a.find((s) => s.id === id);
    one('fcol:' + id, t('restore.diff.step_color', { step: f?.name || id }), then.featureColors?.[id], now.featureColors?.[id], ['featureColors', id]);
  }
  one('faces', t('restore.diff.face_colors'), then.faceColors, now.faceColors, ['faceColors']);

  const configs = listGroup(then.configs?.rows, now.configs?.rows, 'name', 'cfg', (name, x, y) => ({ ref: 'cfg:' + name, path: name, label: name, then: x?.values, now: y?.values, unit: '', back: true,
    ops: [{ path: ['configs', 'rows', { name }], value: x }] }));
  if (!equal(then.configs?.active, now.configs?.active)) configs.push({ ref: 'cfg-active', path: 'active', label: t('restore.diff.config_active'), then: then.configs?.active, now: now.configs?.active, unit: '', back: false });

  const other = [];
  for (const k of new Set([...Object.keys(then), ...Object.keys(now)])) {
    if (NOT_DESIGN.has(k) || HANDLED.has(k) || equal(then[k], now[k])) continue;
    other.push({ ref: 'key:' + k, path: k, label: k === 'name' ? t('restore.diff.part_name') : k, then: then[k], now: now[k], unit: '', back: true, ops: [{ path: [k], value: then[k] }] });
  }
  for (const k of new Set([...Object.keys(then.addonData || {}), ...Object.keys(now.addonData || {})])) {
    if (k !== 'restorepoints' && !equal(then.addonData?.[k], now.addonData?.[k])) other.push({ ref: 'addon:' + k, path: k, label: t('restore.diff.addon_data', { id: k }), then: then.addonData?.[k], now: now.addonData?.[k], unit: '', back: true, ops: [{ path: ['addonData', k], value: then.addonData?.[k] }] });
  }

  const counts = { same: 0, changed: 0, added: 0, removed: 0, moved: 0 };
  for (const s of steps) counts[s.state]++;
  counts.other = named.length + materials.length + configs.length + other.length;
  const out = { steps, named, materials, configs, other, counts };
  if (!ids) for (const v of allValues(out)) { delete v.ops; delete v.solve; v.back = false; }
  if (lost) out.lost = lost;   // names for the ids of steps that only the first file has (for pretty())
  return out;
}

/** "Hole1 Diameter" for an equation's target "f3.d". */
function targetLabel(data, target) {
  const [id, field] = target.split('.');
  const f = (data.features || []).find((x) => x.id === id);
  if (!f) return target;
  if (f.type === 'sketch' && /^k\d+$/.test(field)) {
    const dims = f.sketch.constraints.filter((c) => CONSTRAINTS[c.type]?.dim && !c.driven).map((c) => c.id);
    return f.name + ' D' + (dims.indexOf(field) + 1);
  }
  return f.name + ' ' + fieldLabel(f.type, field);
}

export const isSame = (d) => !d.counts.changed && !d.counts.added && !d.counts.removed && !d.counts.moved && !d.counts.other;
export const allValues = (d) => [...d.steps.flatMap((s) => s.values), ...d.named, ...d.materials, ...d.configs, ...d.other];

// ---------------------------------------------------------------- bring back
function setAt(root, path, value) {
  let o = root;
  for (let i = 0; i < path.length; i++) {
    const seg = path[i], last = i === path.length - 1;
    if (typeof seg === 'string') {
      if (last) { if (value === undefined) delete o[seg]; else o[seg] = clone(value); return; }
      if (o[seg] === undefined || o[seg] === null) { if (value === undefined) return; o[seg] = typeof path[i + 1] === 'string' ? {} : []; }
      o = o[seg];
    } else {
      const [k, v] = Object.entries(seg)[0];
      const n = o.findIndex((x) => x[k] === v);
      if (last) {
        if (value === undefined) { if (n >= 0) o.splice(n, 1); } else if (n >= 0) o[n] = clone(value); else o.push(clone(value));
        return;
      }
      if (n < 0) throw new Refusal('restore.diff.err.gone');
      o = o[n];
    }
  }
}
function tidy(data) {
  if (data.params) { data.params.vars ||= []; data.params.links ||= []; if (!data.params.vars.length && !data.params.links.length) delete data.params; }
  for (const k of ['bodyInfo', 'featureColors', 'addonData']) {
    if (!data[k]) continue;
    for (const [id, v] of Object.entries(data[k])) if (isObj(v) && !Object.keys(v).length) delete data[k][id];
    if (!Object.keys(data[k]).length) delete data[k];
  }
  if (data.configs && !data.configs.rows?.length) delete data.configs;
}

/** A face name as a person knows it: the step's name in place of its id ("Extrude2.side:l12"). */
export const pretty = (name, ...datas) => String(name).replace(/f\d{1,16}/g, (id) => {
  for (const d of datas) { const f = d?.features?.find((x) => x.id === id); if (f) return f.name; }
  return id;
});
const edgesOf = (f, ...datas) => (f.edges || []).map((e) => e.faces.map((n) => pretty(n, ...datas)).join(' | '));

/** The part with one difference brought back, as a new part; the part given is only read. */
export function plan(part, then, ref) {
  const now = dataOf(part);
  const d = diffParts(then, now);
  const next = clone(now);
  const ids = [];
  let solve = false, label, edges = [];
  if (ref.startsWith('put:')) {
    const s = d.steps.find((x) => x.state === 'removed' && x.thenId === ref.slice(4));
    if (!s) throw new Refusal('restore.diff.err.gone');
    const f = clone(then.features.find((x) => x.id === s.thenId));
    // what it stands on: the steps it names must be in the part (under the id they have now)
    const map = new Map(d.steps.filter((x) => x.id && x.thenId).map((x) => [x.thenId, x.id]));
    const missing = P.dependsOn(f).filter((id) => !map.has(id) || map.get(id) !== id);
    const nameOf = (id) => then.features.find((x) => x.id === id)?.name || id;
    if (missing.length) throw new Refusal(f.edges?.length ? 'restore.diff.err.missing_edge' : 'restore.diff.err.missing', { name: f.name, needs: [...new Set(missing)].map(nameOf).join(', '), edge: edgesOf(f, then, now).join(', ') });
    if (next.features.some((x) => x.id === f.id)) { let n = next.seq || 1; while (next.features.some((x) => x.id === 'f' + n)) n++; f.id = 'f' + n; next.seq = n + 1; }
    const k = d.steps.indexOf(s);
    const before = d.steps.slice(0, k).reverse().find((x) => x.id);
    const at = before ? next.features.findIndex((x) => x.id === before.id) + 1 : 0;
    next.features.splice(at, 0, f);
    if (next.rollback !== null && next.rollback !== undefined && at <= next.rollback) next.rollback++;
    ids.push(f.id); edges = edgesOf(f, then, now);
    label = { what: null, step: f.name };
  } else if (ref.startsWith('step:')) {
    const s = d.steps.find((x) => x.id === ref.slice(5) && x.state === 'changed');
    if (!s) throw new Refusal('restore.diff.err.gone');
    const old = clone(then.features.find((x) => x.id === s.thenId));
    if (s.values.some((v) => v.driven)) throw new Refusal('restore.diff.err.driven', { name: s.name });
    old.id = s.id;
    setAt(next, ['features', { id: s.id }], old);
    ids.push(s.id); edges = edgesOf(old, then, now); solve = old.type === 'sketch';
    label = { what: null, step: s.name };
  } else {
    const v = allValues(d).find((x) => x.ref === ref);
    if (!v) throw new Refusal('restore.diff.err.gone');
    if (v.driven) throw new Refusal('restore.diff.err.driven', { name: v.label });
    if (!v.back || !v.ops) throw new Refusal('restore.diff.err.no_single');
    for (const op of v.ops) setAt(next, op.path, op.value);
    const s = d.steps.find((x) => x.values.includes(v));
    if (s) { ids.push(s.id); solve = !!v.solve; if (v.path === 'edges') edges = edgesOf(next.features.find((x) => x.id === s.id), then, now); }
    label = { what: v.label, step: s ? s.name : null };
  }
  tidy(next);
  if (solve) for (const id of ids) {
    const f = next.features.find((x) => x.id === id);
    if (f?.type === 'sketch' && !solveSketch(f.sketch).ok) throw new Refusal('restore.diff.err.sketch', { name: f.name });
  }
  let read;
  try {
    read = P.readPart(JSON.stringify(next));
    const r = applyPartParams(read);
    if (!r.ok && /^(var|link|cfg|step|v):?/.test(ref)) {
      const already = applyPartParams(P.readPart(JSON.stringify(now)));
      if (already.ok) throw new Error(r.errors.map((e) => (e.where ? e.where + ': ' : '') + e.message).join(' '));
    }
  } catch (e) { throw e instanceof Refusal ? e : new Refusal('restore.diff.err.read', { error: String(e?.message || e) }); }
  return { part: read, label, ids, edges };
}

/** The steps that fail to build after and did not before. */
export function newFailures(before, after) {
  const bad = [];
  for (const [id, r] of after?.results || []) if (r.status === 'error' && before?.results?.get(id)?.status !== 'error') bad.push({ id, message: r.message || r.error || '' });
  return bad;
}
/** The refusal for a change whose rebuild failed: the step, and the reason (an edge that is gone is named). */
export function failure(planned, bad) {
  const f = planned.part.features.find((x) => x.id === bad[0].id);
  const why = bad[0].message;
  return planned.edges.length && f && planned.ids.includes(f.id)
    ? new Refusal('restore.diff.err.build_edge', { name: f.name, edge: planned.edges.join(', '), why })
    : new Refusal('restore.diff.err.build', { name: f?.name || bad[0].id, why });
}

/** A value as a person reads it. `len(mm)` words a length, `num` a plain number. */
export function showValue(v, unit = '', { len = (x) => String(+x.toFixed(6)) + ' mm', num = (x) => String(+x.toFixed(6)), name = (s) => s } = {}) {
  const one = (x) => (unit === 'mm' ? len(x) : unit === 'deg' ? num(x) + '°' : num(x));
  if (v === undefined || v === null) return '—';
  if (typeof v === 'number') return one(v);
  if (typeof v === 'boolean') return t(v ? 'restore.diff.yes' : 'restore.diff.no');
  if (typeof v === 'string') return v.length > 80 ? v.slice(0, 77) + '…' : v;
  if (Array.isArray(v)) {
    if (v.length && v.length <= 3 && v.every((x) => typeof x === 'number')) return '(' + v.map(one).join(', ') + ')';
    if (v.length && v.length <= 3 && v.every((x) => x && Array.isArray(x.faces))) return v.map((x) => x.faces.map(name).join(' | ')).join(', ');
    if (v.length <= 6 && v.every((x) => typeof x === 'string')) return v.join(', ');
    return t('restore.diff.items', { n: v.length });
  }
  const s = JSON.stringify(v);
  return s.length > 80 ? s.slice(0, 77) + '…' : s;
}

/** plan(), then built off to the side: refused when a step fails that did not before. `build(part)` → a rebuild result,
 *  `before` the rebuild result of the part as it is. */
export async function tryPlan(part, then, ref, { build, before }) {
  const planned = plan(part, then, ref);
  let after;
  try { after = await build(planned.part); } catch (e) { throw new Refusal('restore.diff.err.read', { error: String(e?.message || e) }); }
  const bad = newFailures(before, after);
  if (bad.length) throw failure(planned, bad);
  return planned;
}

/** The name of the undo step for a planned change. */
export function undoName(planned, ref) {
  const { what, step } = planned.label;
  if (ref.startsWith('put:')) return t('restore.diff.undo_put', { step });
  if (ref.startsWith('step:')) return t('restore.diff.undo_step', { step });
  return step ? t('restore.diff.undo_value', { what, step }) : t('restore.diff.undo_one', { what });
}
