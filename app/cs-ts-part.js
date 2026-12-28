/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cs-ts-part.js — the object `part` a TypeScript script sees (MW.1096; DOM-free: script worker and Node). Every call checks the
 * shapes of its arguments and appends one plain record to the run's list; nothing is applied here.
 * MW.1613: `picture` (cs-ts-picture.js) is the part as it was when the run started. steps(), step() and params() read it, kept up to
 * date with the calls of this run; the handles they give change, rename, suppress, move and remove steps (records of the edit tools).
 * The page applies the list afterwards through the same tools a connected assistant calls (ws-script-part.js).
 *
 *   record = { n, line, tool, args }       (tool: one of RECORD_TOOLS; n counts from 1; at most MAX_STEPS records a run)
 *   a step given as an argument is written { $step: n } (with `face` when a face of that step is meant): the page replaces it
 *   by the id the tool made.
 *
 *   const gather = createPartGather({ fn, dict, fail, line })   fn(name, impl(args)) → the host's function value; dict() → a plain
 *   object; fail(code, params) → throws the script error; line() → the line of the call being made.
 *   gather.table → { name: function value } (the members of `part`); gather.records → the list; gather.handleOf(value) → n | null.
 */
import { evaluateVars } from './params.js';

export const MAX_STEPS = 200;
const MAX_JSON = 1_000_000, MAX_TEXT = 500, MAX_ITEMS = 2000, MAX_DEPTH = 8;
const KIND_RE = /^[a-z][a-z0-9]{1,30}$/;
const AXES = ['x', 'y', 'z'];
export const ADD_TOOLS = ['sketch_add', 'feature_add'];
export const RECORD_TOOLS = [...ADD_TOOLS, 'sketch_edit', 'feature_edit', 'feature_rename', 'feature_suppress', 'feature_move', 'feature_delete',
  'history_rollback', 'param_add', 'param_rename', 'param_delete', 'param_link', 'param_set'];

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const pt = (v) => Array.isArray(v) && v.length === 2 && v.every(isNum);

/** Options each helper accepts: the rest is refused by name (a misspelled option is an error, as for the other tools). */
const OPTIONS = {
  sketch: ['name', 'plane'],
  entity: ['name', 'construction'],
  extrude: ['name', 'equations', 'op', 'end', 'reverse', 'two', 'depth2', 'taper', 'taper2', 'twist', 'thin', 'start', 'startOffset'],
  revolve: ['name', 'equations', 'op', 'angle', 'axis', 'thin', 'start', 'startOffset'],
  hole: ['name', 'equations', 'on', 'face', 'plane', 'at', 'diameter', 'depth', 'through', 'kind', 'cboreD', 'cboreDepth', 'screw', 'fit', 'start', 'startOffset', 'sketchName'],
  pattern: ['name', 'equations', 'kind', 'count', 'step', 'dir', 'spacing', 'axis', 'angle', 'reverse', 'gap', 'count2', 'dir2', 'spacing2', 'gap2'],
  mirror: ['name', 'plane'],
  fillet: ['name', 'equations', 'where', 'edges', 'radius', 'corners'],
  chamfer: ['name', 'equations', 'where', 'edges', 'distance', 'corner'],
  shell: ['name', 'equations', 'where', 'faces', 'thickness'],
  // 0.16 MW.1602
  rib: ['name', 'equations', 'sketch', 't', 'side', 'flip', 'join', 'draft', 'draftAt'],
  web: ['name', 'equations', 'sketch', 't', 'side', 'join', 'draft', 'draftAt'],
  add: ['name', 'equations'],
};
const PASS = { extrude: ['op', 'end', 'reverse', 'two', 'depth2', 'taper', 'taper2', 'twist', 'thin', 'start', 'startOffset'], revolve: ['op', 'angle', 'axis', 'thin', 'start', 'startOffset'] };

export function createPartGather({ fn, dict, fail, line, asmKey = () => null, picture = null, loose = false, invoke = (f, args) => f.call(args) }) {
  const records = [];
  const expects = [];   // MW.1686: the checks the program states, measured after its steps (part-expect.js)
  const handles = new WeakMap();      // handle value → step number
  const builders = new WeakMap();     // sketch builder value → { n, args, open }
  let bytes = 0;
  // MW.1613: the live list of steps: the pictured ones, then those this run adds. key = the id, or { $step: n } for an added one
  const entries = [], refs = new WeakMap();   // refs: handle → entry (handles of pictured steps)
  let used = false;
  for (const s of picture?.steps || []) entries.push({ id: s.id, name: s.name, kind: s.kind, suppressed: !!s.suppressed, needs: [...(s.needs || [])], n: null, h: null });
  const params = new Map((picture?.params || []).map((p) => [p.name, { name: p.name, expr: p.expr, value: p.value }]));
  const keyOf = (e) => (e.n === null ? e.id : e.n);

  // loose: a program's own { … } objects count too (the part package); a script's values always have no prototype
  const isDict = (v) => v !== null && typeof v === 'object' && !Array.isArray(v) && (Object.getPrototypeOf(v) === null || (loose && Object.getPrototypeOf(v) === Object.prototype));

  /** A script value → plain data. A handle or a sketch builder becomes { $step }. Anything else the page could not hold is refused. */
  function plain(v, call, name, depth = 0) {
    if (depth > MAX_DEPTH) fail('part_deep', { call });
    if (typeof v === 'number') { if (!Number.isFinite(v)) fail('part_number', { call, name }); return v; }
    if (typeof v === 'boolean') return v;
    if (typeof v === 'string') { if (v.length > MAX_TEXT) fail('part_text', { call, name, max: MAX_TEXT }); return v; }
    if (Array.isArray(v)) { if (v.length > MAX_ITEMS) fail('part_list', { call, name, max: MAX_ITEMS }); return v.map((x) => plain(x, call, name, depth + 1)); }
    if (isDict(v)) {
      const h = refOf(v);
      if (h !== null) return h;
      const out = {};
      for (const k of Object.keys(v)) { if (k === '__proto__' || v[k] === undefined || v[k] === null) continue; out[k] = plain(v[k], call, name, depth + 1); }
      return out;
    }
    return fail('part_value', { call, name });
  }
  const stepOf = (v) => { if (v === null || typeof v !== 'object') return null; if (handles.has(v)) return handles.get(v); const b = builders.get(v); return b ? b.n : null; };
  /** A step given as an argument: { $step: n } when this run adds it, its id when the part has it; null when v is no step. */
  const refOf = (v) => {
    const e = v !== null && typeof v === 'object' ? refs.get(v) : undefined;
    if (e) { if (e.gone) fail('part_removed', { name: e.name || e.id }); used = true; return e.id; }
    const n = stepOf(v); if (n === null) return null;
    if (entries.find((x) => x.n === n)?.gone) fail('part_removed', { name: entries.find((x) => x.n === n).name || String(n) });
    return { $step: n };
  };
  const need = (v, call, name) => { const r = refOf(v); if (r === null) fail('part_step', { call, name }); return r; };

  function push(tool, args, call) {
    if (records.length >= MAX_STEPS) fail('part_too_many', { max: MAX_STEPS });
    const rec = { n: records.length + 1, line: line(), tool, args };
    const key = asmKey(); if (key) rec.asm = key;   // MW.1669: a step of that part of a sub-assembly script
    records.push(rec);
    return rec;
  }
  function checkSize(call) {
    bytes = JSON.stringify(records).length;
    if (bytes > MAX_JSON) fail('part_too_big', { call });
  }
  const handle = (rec, kind, name) => {
    const h = dict();
    h.step = rec.n; h.kind = kind; h.suppressed = false;
    if (typeof name === 'string') h.name = name;
    handles.set(h, rec.n);
    const needs = [];
    const walk = (v) => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') { if (Object.hasOwn(v, '$step')) needs.push(v.$step); else Object.values(v).forEach(walk); } else if (typeof v === 'string' && entries.some((x) => x.id === v.split('.')[0])) needs.push(v.split('.')[0]); };
    walk(rec.args);
    const e = { id: null, n: rec.n, name: typeof name === 'string' ? name : null, kind, suppressed: false, needs, h };
    entries.push(e);
    methods(h, e);
    return h;
  };
  /** The options of a call: checked names, plain values. */
  function options(o, call, allowed) {
    if (o === undefined || o === null) return {};
    if (!isDict(o) || refOf(o) !== null) fail('part_options', { call });
    const out = {};
    for (const k of Object.keys(o)) {
      if (!allowed.includes(k)) fail('part_option', { call, name: k });
      if (o[k] !== undefined && o[k] !== null) out[k] = plain(o[k], call, k);
    }
    return out;
  }
  const num = (v, call, name) => { if (!isNum(v)) fail('part_number', { call, name }); return v; };
  const posNum = (v, call, name) => { if (!isNum(v) || !(v > 0)) fail('part_positive', { call, name }); return v; };
  const nameOf = (o, call) => { if (o.name === undefined) return undefined; if (typeof o.name !== 'string' || !o.name.trim() || o.name.length > 60) fail('part_name', { call }); return o.name; };
  const pointArg = (v, call, name) => { const p = plain(v, call, name); if (!pt(p)) fail('part_point', { call, name }); return p; };
  const trim = (o, ...drop) => { for (const k of drop) delete o[k]; return o; };

  // ---------------------------------------------------------------------------------------------- sketches
  /** A plane: 'front' | 'top' | 'right', a face name ("Plate.end"), a plane step, or { on: step, face: 'end' }. */
  function planeArg(v, call) {
    if (typeof v === 'string') { if (!v.trim()) fail('part_plane', { call }); return v; }
    if (isDict(v) && refOf(v) !== null) return refOf(v);
    if (isDict(v) && Object.hasOwn(v, 'on')) {
      for (const k of Object.keys(v)) if (k !== 'on' && k !== 'face') fail('part_option', { call, name: k });
      if (typeof v.face !== 'string' || !/^[A-Za-z0-9_:.-]{1,40}$/.test(v.face)) fail('part_face', { call });
      const on = need(v.on, call, 'on');
      return typeof on === 'string' ? on + '.' + v.face : { ...on, face: v.face };
    }
    return fail('part_plane', { call });
  }

  function sketchBuilder(planeValue, o) {
    const call = 'sketch';
    const plane = planeArg(planeValue, call);
    const opts = options(o, call, OPTIONS.sketch);
    const args = { plane };
    const nm = nameOf(opts, call); if (nm !== undefined) args.name = nm;
    const rec = push('sketch_add', args, call);
    args.entities = []; args.dimensions = []; args.constraints = [];
    const h = handle(rec, 'sketch', args.name);
    const st = { n: rec.n, args, open: true, handle: h };
    const b = builder(st, false);
    const made = entries.find((x) => x.n === rec.n);
    made.builder = b;
    methods(b, made);   // MW.1613: the new sketch takes the step calls too
    return b;
  }
  /** The calls that fill a sketch: a new one (sketch_add) or one that is there (sketch_edit: also remove and dim(name, value)). */
  function builder(st, editing) {
    const args = st.args;
    const b = dict();
    builders.set(b, st);
    const live = (what) => { if (!st.open) fail('part_sketch_done', { call: what }); };
    const entity = (what, e, o2) => {
      live(what);
      const eo = options(o2, what, OPTIONS.entity);
      if (eo.name !== undefined && (typeof eo.name !== 'string' || eo.name.length > 40)) fail('part_name', { call: what });
      if (eo.construction !== undefined) e.construction = !!eo.construction;
      if (eo.name !== undefined) e.name = eo.name;
      if (args.entities.length >= 2000) fail('part_list', { call: what, name: 'entities', max: 2000 });
      args.entities.push(e);
      return b;
    };
    const m = (name, impl) => { b[name] = fn('sketch.' + name, impl); };
    m('line', (x1, y1, x2, y2, o2) => entity('sketch.line', { type: 'line', from: [num(x1, 'sketch.line', 'x1'), num(y1, 'sketch.line', 'y1')], to: [num(x2, 'sketch.line', 'x2'), num(y2, 'sketch.line', 'y2')] }, o2));
    m('rect', (x, y, w, h, o2) => entity('sketch.rect', { type: 'rect', corner: [num(x, 'sketch.rect', 'x'), num(y, 'sketch.rect', 'y')], width: num(w, 'sketch.rect', 'width'), height: num(h, 'sketch.rect', 'height') }, o2));
    m('circle', (x, y, r, o2) => entity('sketch.circle', { type: 'circle', center: [num(x, 'sketch.circle', 'x'), num(y, 'sketch.circle', 'y')], radius: posNum(r, 'sketch.circle', 'radius') }, o2));
    m('arc', (x, y, start, end, o2) => entity('sketch.arc', { type: 'arc', center: [num(x, 'sketch.arc', 'x'), num(y, 'sketch.arc', 'y')], start: pointArg(start, 'sketch.arc', 'start'), end: pointArg(end, 'sketch.arc', 'end') }, o2));
    m('point', (x, y, o2) => entity('sketch.point', { type: 'point', at: [num(x, 'sketch.point', 'x'), num(y, 'sketch.point', 'y')] }, o2));
    m('polyline', (points, o2) => {
      const p = plain(points, 'sketch.polyline', 'points');
      if (!Array.isArray(p) || p.length < 2 || !p.every(pt)) fail('part_point', { call: 'sketch.polyline', name: 'points' });
      const closed = isDict(o2) && o2.closed !== undefined ? !!o2.closed : false;
      const rest = isDict(o2) ? Object.fromEntries(Object.entries(o2).filter(([k]) => k !== 'closed')) : o2;
      const r = rest && Object.keys(rest).length ? (Object.setPrototypeOf(rest, null), rest) : undefined;
      return entity('sketch.polyline', { type: 'polyline', points: p, closed }, r);
    });
    const relation = (what, list, type, refs, value) => {
      live(what);
      if (typeof type !== 'string' || !type) fail('part_bad_type', { call: what });
      const r = plain(refs, what, 'refs');
      const many = what === 'sketch.constrain' && (type === 'horizontal' || type === 'vertical') ? MAX_ITEMS : 3;   // MW.1554: these take a list
      if (!Array.isArray(r) || !r.length || r.length > many || !r.every((x) => typeof x === 'string')) fail('part_refs', { call: what });
      const item = { type, refs: r };
      if (value !== undefined) item.value = num(value, what, 'value');
      list.push(item);
      return b;
    };
    m('dim', (type, refs, value) => {
      if (!editing || typeof refs !== 'number') return relation('sketch.dim', args.dimensions, type, refs, value);
      live('sketch.dim');   // MW.1613: s.dim(name, value) changes a dimension that is there
      if (typeof type !== 'string' || !type || type.length > 80 || type === '__proto__') fail('part_refs', { call: 'sketch.dim' });
      args.set_values[type] = num(refs, 'sketch.dim', 'value');
      return b;
    });
    if (editing) m('remove', (entity) => {
      live('sketch.remove');
      if (typeof entity !== 'string' || !entity || entity.length > 80) fail('part_refs', { call: 'sketch.remove' });
      if (args.remove.length >= 500) fail('part_list', { call: 'sketch.remove', name: 'remove', max: 500 });
      args.remove.push(entity);
      return b;
    });
    m('constrain', (type, refs) => relation('sketch.constrain', args.constraints, type, refs));
    m('finish', () => { live('sketch.finish'); st.open = false; return st.handle; });
    return b;
  }
  const close = (v) => { const b = v !== null && typeof v === 'object' ? builders.get(v) : null; if (b) b.open = false; };

  // ---------------------------------------------------------------------------------------------- MW.1613: the steps that are there
  const liveNames = () => entries.filter((e) => !e.gone && e.name).map((e) => e.name).slice(0, 40).join(', ') || '-';
  function handleFor(e) {
    if (e.h) return e.h;
    const h = dict();
    h.id = e.id; h.name = e.name; h.kind = e.kind; h.suppressed = e.suppressed;
    e.h = h; refs.set(h, e); methods(h, e);
    return h;
  }
  function record(tool, args, call) { push(tool, args, call); checkSize(call); }
  const still = (e, call) => { if (e.gone) fail('part_removed', { name: e.name || e.id || call }); if (e.n === null) used = true; return e.n === null ? e.id : { $step: e.n }; };
  const entryOf = (v, call, name) => {
    const x = v !== null && typeof v === 'object' ? refs.get(v) : undefined;
    const n = x ? null : stepOf(v);
    const e = x || (n === null ? null : entries.find((q) => q.n === n));
    if (!e) fail('part_step', { call, name });
    still(e, call);
    return e;
  };
  function move(e, target, after, call) {
    const t = entryOf(target, call, 'step');
    if (t === e) fail('part_move_self', { call });
    const args = { feature: still(e, call), [after ? 'after' : 'before']: still(t, call) };
    record('feature_move', args, call);
    entries.splice(entries.indexOf(e), 1);
    entries.splice(entries.indexOf(t) + (after ? 1 : 0), 0, e);
  }
  function methods(h, e) {
    const m = (name, impl) => { h[name] = fn('step.' + name, impl); };
    m('set', (inputs, o) => {
      const call = 'set';
      const given = plain(inputs, call, 'inputs');
      if (!inputs || typeof inputs !== 'object' || Array.isArray(given) || typeof given !== 'object') fail('part_options', { call });
      const opts = options(o, call, ['equations']);
      // plain() drops null; an equation of null means "remove it"
      const eq = o && o.equations !== undefined && o.equations !== null ? o.equations : undefined;
      if (eq !== undefined) for (const v of Object.values(eq)) if (v !== null && typeof v !== 'string') fail('part_options', { call });
      record('feature_edit', { feature: still(e, call), inputs: given, ...(eq !== undefined ? { equations: { ...eq } } : {}) }, call);
      void opts;
      return h;
    });
    m('sketch', (cb) => {
      const call = 'sketch';
      if (e.kind !== 'sketch') fail('part_not_sketch', { name: e.name || e.id });
      if (!cb || (typeof cb.call !== 'function')) fail('part_callback', { call });
      const args = { sketch: still(e, call), entities: [], dimensions: [], constraints: [], remove: [], set_values: Object.create(null) };
      push('sketch_edit', args, call);
      const st = { n: e.n, args, open: true, handle: h };
      const b = builder(st, true);
      invoke(cb, [b]);
      st.open = false;
      builders.delete(b);
      checkSize(call);
      return h;
    });
    m('rename', (name) => {
      const call = 'rename';
      if (typeof name !== 'string' || !name.trim() || name.length > 60) fail('part_name', { call });
      record('feature_rename', { feature: still(e, call), name }, call);
      e.name = name.trim(); h.name = e.name;
      return h;
    });
    m('suppress', (on) => {
      const call = 'suppress';
      const v = on === undefined ? true : !!on;
      record('feature_suppress', { feature: still(e, call), suppressed: v }, call);
      e.suppressed = v; h.suppressed = v;
      return h;
    });
    m('moveBefore', (t) => { move(e, t, false, 'moveBefore'); return h; });
    m('moveAfter', (t) => { move(e, t, true, 'moveAfter'); return h; });
    m('remove', (o) => {
      const call = 'remove';
      const opts = options(o, call, ['cascade']);
      record('feature_delete', { feature: still(e, call), cascade: !!opts.cascade }, call);
      const gone = new Set([keyOf(e)]); e.gone = true;
      if (opts.cascade) for (let more = true; more;) {
        more = false;
        for (const x of entries) if (!x.gone && x.needs.some((k) => gone.has(k))) { x.gone = true; gone.add(keyOf(x)); more = true; }
      }
    });
  }
  const findStep = (which, kind) => {
    used = true;
    const s = typeof which === 'string' ? which : '';
    const live = entries.filter((x) => !x.gone);
    let hit = live.filter((x) => x.id === s);
    if (!hit.length) hit = live.filter((x) => x.name === s);
    if (!hit.length) fail('part_no_step', { name: s, names: liveNames() });
    if (hit.length > 1) fail('part_many_steps', { name: s, ids: hit.map((x) => x.id).join(', ') });
    if (kind !== undefined && kind !== null && hit[0].kind !== kind) fail('part_wrong_kind', { name: s, kind: hit[0].kind, asked: String(kind) });
    return hit[0].h || handleFor(hit[0]);
  };
  const paramValue = (v) => {
    if (isNum(v)) return v;
    if (typeof v !== 'string' || !v.trim() || v.length > MAX_TEXT) fail('part_text', { call: 'param.set', name: 'value', max: MAX_TEXT });
    return v;
  };
  const paramName = (v, call) => { if (typeof v !== 'string' || !v.trim() || v.length > 200) fail('part_name', { call }); return v; };
  /** A parameter's name as the run sees it now; a number of a step ("Extrude1.depth") passes, the tool checks it. */
  const known = (name, call) => {
    used = true;
    paramName(name, call);
    if (!params.has(name) && !name.includes('.')) fail('part_no_param', { name, names: [...params.keys()].slice(0, 40).join(', ') || '-' });
    return name;
  };
  function paramSet(name, value) {
    const v = paramValue(value);
    record('param_set', { name, value: v }, 'param.set');
    const p = params.get(name);
    if (p) { p.expr = String(v); evaluate(); }
  }
  /** The values of the parameters after this run's changes (a shared table's names are not known here: such a value stays null). */
  function evaluate() {
    const ev = evaluateVars({ vars: [...params.values()].map((p) => ({ name: p.name, expr: p.expr })), links: [] });
    for (const p of params.values()) p.value = ev.values.has(p.name) ? ev.values.get(p.name) : null;
  }
  function paramRename(name, to) {
    known(name, 'params.rename');
    paramName(to, 'params.rename');
    record('param_rename', { name, new_name: to }, 'params.rename');
    const p = params.get(name); if (p) { params.delete(name); p.name = to; params.set(to, p); }
  }
  function paramRemove(name, o) {
    known(name, 'params.remove');
    const opts = options(o, 'params.remove', ['inline']);
    record('param_delete', { name, inline: !!opts.inline }, 'params.remove');
    params.delete(name);
  }

  // ---------------------------------------------------------------------------------------------- features
  function feature(kind, inputs, name, equations, call) {
    const args = { kind, inputs };
    if (name !== undefined) args.name = name;
    if (equations !== undefined) args.equations = equations;
    const rec = push('feature_add', args, call);
    return handle(rec, kind, name);
  }
  const equationsOf = (o, call) => {
    if (o.equations === undefined) return undefined;
    if (!isDict(o.equations) && (typeof o.equations !== 'object' || Array.isArray(o.equations))) fail('part_options', { call });
    for (const v of Object.values(o.equations)) if (typeof v !== 'string') fail('part_options', { call });
    return o.equations;
  };
  const sketchArg = (v, call) => { const n = need(v, call, 'sketch'); close(v); return n; };
  /** A rule or a list of edges (by the names of the two faces they join) for fillet and chamfer. */
  function edgeInputs(o, call) {
    const out = {};
    if (o.where !== undefined) {
      if (typeof o.where !== 'string' || !o.where.trim()) fail('part_where', { call });
      out.edgeRule = o.where.trim();
    } else if (o.edges !== undefined) {
      if (!Array.isArray(o.edges) || !o.edges.length) fail('part_edges', { call });
      out.edges = o.edges.map((e) => { if (!Array.isArray(e) || e.length !== 2 || !e.every((x) => typeof x === 'string')) fail('part_edges', { call }); return { faces: [e[0], e[1]] }; });
    } else fail('part_edges', { call });
    return out;
  }

  const api = dict();
  const def = (name, impl) => { api[name] = fn('part.' + name, impl); };

  def('sketch', (plane, o) => sketchBuilder(plane, o));

  def('extrude', (sk, depth, o) => {
    const call = 'extrude';
    const opts = options(o, call, OPTIONS.extrude);
    const inputs = { sketch: sketchArg(sk, call), depth: posNum(depth, call, 'depth') };
    for (const k of PASS.extrude) if (opts[k] !== undefined) inputs[k] = opts[k];
    const h = feature('extrude', inputs, nameOf(opts, call), equationsOf(opts, call), call);
    checkSize(call);
    return h;
  });
  def('revolve', (sk, o) => {
    const call = 'revolve';
    const opts = options(o, call, OPTIONS.revolve);
    const inputs = { sketch: sketchArg(sk, call) };
    for (const k of PASS.revolve) if (opts[k] !== undefined) inputs[k] = opts[k];
    const h = feature('revolve', inputs, nameOf(opts, call), equationsOf(opts, call), call);
    checkSize(call);
    return h;
  });
  def('hole', (o) => {
    const call = 'hole';
    const opts = options(o, call, OPTIONS.hole);
    if (opts.at === undefined) fail('part_at', { call });
    let at = opts.at;
    if (pt(at)) at = [at];
    if (!Array.isArray(at) || !at.length || at.length > 500 || !at.every(pt)) fail('part_at', { call });
    let plane;
    if (opts.plane !== undefined) plane = planeArg(o.plane, call);
    else if (o.on !== undefined && opts.face !== undefined) plane = planeArg({ __proto__: null, on: o.on, face: o.face }, call);
    else fail('part_hole_where', { call });
    const sk = { plane, entities: at.map((p) => ({ type: 'point', at: p })), ...(opts.sketchName !== undefined ? { name: opts.sketchName } : {}) };
    const srec = push('sketch_add', sk, call);
    handle(srec, 'sketch', opts.sketchName);
    const inputs = { sketch: { $step: srec.n } };
    if (opts.diameter !== undefined) inputs.d = posNum(opts.diameter, call, 'diameter');
    if (opts.depth !== undefined) inputs.depth = posNum(opts.depth, call, 'depth');
    inputs.through = opts.through !== undefined ? !!opts.through : opts.depth === undefined;
    for (const k of ['kind', 'cboreD', 'cboreDepth', 'screw', 'fit', 'start', 'startOffset']) if (opts[k] !== undefined) inputs[k] = opts[k];
    const h = feature('hole', inputs, nameOf(opts, call), equationsOf(opts, call), call);
    checkSize(call);
    return h;
  });
  def('pattern', (seed, o) => {
    const call = 'pattern';
    const opts = options(o, call, OPTIONS.pattern);
    const seeds = [need(seed, call, 'seed')];
    if (opts.count === undefined || !Number.isInteger(opts.count) || opts.count < 2) fail('part_count', { call });
    const kind = opts.kind === undefined ? 'linear' : opts.kind;
    let h;
    if (kind === 'linear') {
      let dir = opts.dir, spacing = opts.spacing;
      // MW.1575: gap (and gap2 of a grid) = the free room between the copies; it is stored as spacingIs 'gap' + spacing
      const gapForm = opts.gap !== undefined || opts.gap2 !== undefined, grid = opts.count2 !== undefined;
      if (gapForm) {
        if (opts.gap === undefined || opts.spacing !== undefined || opts.step !== undefined || opts.spacing2 !== undefined || (opts.gap2 !== undefined) !== grid) fail('part_gap', { call });
        if (!isNum(opts.gap) || (grid && !isNum(opts.gap2))) fail('part_gap', { call });
        if (opts.gap < 0 || (grid && opts.gap2 < 0)) fail('part_gap_negative', { call });
        spacing = opts.gap;
      }
      if (opts.step !== undefined) {
        const s = opts.step;
        if (!Array.isArray(s) || s.length < 2 || s.length > 3 || !s.every(isNum)) fail('part_step_vec', { call });
        const hit = s.map((x, i) => [x, i]).filter(([x]) => x !== 0);
        if (hit.length !== 1) fail('part_step_axis', { call });
        dir = AXES[hit[0][1]]; spacing = hit[0][0];
      }
      if (typeof dir !== 'string' || !AXES.includes(dir)) fail('part_step_axis', { call });
      if (!isNum(spacing) || (spacing === 0 && !gapForm)) fail('part_step_axis', { call });
      const inputs = { seeds, dir, count: opts.count, spacing: Math.abs(spacing), ...(gapForm ? { spacingIs: 'gap' } : {}) };
      if (grid) {
        const second = gapForm ? opts.gap2 : opts.spacing2;
        if (!Number.isInteger(opts.count2) || opts.count2 < 2) fail('part_count', { call });
        if (typeof opts.dir2 !== 'string' || !AXES.includes(opts.dir2) || !isNum(second) || (second === 0 && !gapForm)) fail('part_step_axis', { call });
        Object.assign(inputs, { count2: opts.count2, dir2: opts.dir2, spacing2: second });
      }
      if (spacing < 0) inputs.reverse = true;
      if (opts.reverse) inputs.reverse = !inputs.reverse;
      h = feature('lpattern', inputs, nameOf(opts, call), equationsOf(opts, call), call);
    } else if (kind === 'circular') {
      const axis = opts.axis === undefined ? 'y' : opts.axis;
      if (typeof axis !== 'string' || !AXES.includes(axis)) fail('part_step_axis', { call });
      const inputs = { seeds, axis, count: opts.count };
      if (opts.angle !== undefined) inputs.angle = num(opts.angle, call, 'angle');
      if (opts.reverse) inputs.reverse = true;
      h = feature('cpattern', inputs, nameOf(opts, call), equationsOf(opts, call), call);
    } else fail('part_kind', { call });
    checkSize(call);
    return h;
  });
  def('mirror', (seeds, o) => {
    const call = 'mirror';
    const opts = options(o, call, OPTIONS.mirror);
    const list = (Array.isArray(seeds) ? seeds : [seeds]).map((s) => need(s, call, 'seeds'));
    if (!list.length || list.length > 100) fail('part_list', { call, name: 'seeds', max: 100 });
    if (opts.plane === undefined) fail('part_plane', { call });
    const h = feature('mirror', { seeds: list, plane: planeArg(o.plane, call) }, nameOf(opts, call), equationsOf(opts, call), call);
    checkSize(call);
    return h;
  });
  def('fillet', (o) => {
    const call = 'fillet';
    const opts = options(o, call, OPTIONS.fillet);
    const inputs = { ...edgeInputs(opts, call), r: posNum(opts.radius, call, 'radius') };
    if (opts.corners !== undefined) {   // MW.1668: the inside corners where two of the edges meet
      if (opts.corners !== 'auto' && opts.corners !== 'swept') fail('part_corners', { call });
      if (opts.corners === 'swept') inputs.corners = 'swept';
    }
    const h = feature('fillet', inputs, nameOf(opts, call), equationsOf(opts, call), call);
    checkSize(call);
    return h;
  });
  def('chamfer', (o) => {
    const call = 'chamfer';
    const opts = options(o, call, OPTIONS.chamfer);
    const inputs = { ...edgeInputs(opts, call), d: posNum(opts.distance, call, 'distance') };
    if (opts.corner !== undefined) {   // MW.1623: where three or more of the edges meet
      if (opts.corner !== 'flat' && opts.corner !== 'mitred') fail('part_corner', { call });
      inputs.cornerCut = opts.corner === 'flat' ? 'flat' : 'miter';
    }
    const h = feature('chamfer', inputs, nameOf(opts, call), equationsOf(opts, call), call);
    checkSize(call);
    return h;
  });
  def('shell', (o) => {
    const call = 'shell';
    const opts = options(o, call, OPTIONS.shell);
    const inputs = { t: posNum(opts.thickness, call, 'thickness') };
    if (opts.where !== undefined) { if (typeof opts.where !== 'string' || !opts.where.trim()) fail('part_where', { call }); inputs.faceRule = opts.where.trim(); }
    else if (Array.isArray(opts.faces) && opts.faces.length && opts.faces.every((x) => typeof x === 'string')) inputs.faces = opts.faces.map((f) => ({ name: f }));
    else fail('part_faces', { call });
    const h = feature('shell', inputs, nameOf(opts, call), equationsOf(opts, call), call);
    checkSize(call);
    return h;
  });
  // 0.16 MW.1602: thin walls from the open curves of a sketch; join: false keeps each wall as a body of its own
  for (const call of ['rib', 'web']) def(call, (o) => {
    const opts = options(o, call, OPTIONS[call]);
    const inputs = { sketch: sketchArg(o?.sketch, call), t: posNum(opts.t, call, 't') };
    for (const k of ['side', 'flip', 'join', 'draft', 'draftAt']) if (opts[k] !== undefined) inputs[k] = opts[k];
    const h = feature(call, inputs, nameOf(opts, call), equationsOf(opts, call), call);
    checkSize(call);
    return h;
  });
  def('add', (kind, inputs, o) => {
    const call = 'add';
    if (typeof kind !== 'string' || !KIND_RE.test(kind) || kind === 'sketch') fail('part_kind', { call });
    const opts = options(o, call, OPTIONS.add);
    const given = inputs === undefined || inputs === null ? {} : plain(inputs, call, 'inputs');
    if (given === null || typeof given !== 'object' || Array.isArray(given)) fail('part_options', { call });
    const h = feature(kind, trim(given), nameOf(opts, call), equationsOf(opts, call), call);
    checkSize(call);
    return h;
  });

  // ---------------------------------------------------------------------------------------------- MW.1686: checks
  const checks = dict();
  const expect = (kind, o) => {
    if (expects.length >= 100) fail('part_list', { call: 'expect', name: kind, max: 100 });
    used = true;
    expects.push({ kind, line: line(), ...o });
  };
  const rangeOf = (min, max, call) => { num(min, call, 'min'); num(max, call, 'max'); if (min > max) fail('part_number', { call, name: 'max' }); return { min, max }; };
  const bodyArg = (v, call) => { if (v === undefined || v === null) return {}; if (typeof v !== 'string' || !v.trim() || v.length > 200) fail('part_name', { call }); return { name: v }; };
  const ex = (name, impl) => { checks[name] = fn('expect.' + name, impl); };
  ex('bodies', (n) => { if (!Number.isInteger(n) || n < 0) fail('part_count', { call: 'expect.bodies' }); expect('bodies', { n }); });
  ex('volume', (min, max, bodyName) => expect('volume', { ...rangeOf(min, max, 'expect.volume'), ...bodyArg(bodyName, 'expect.volume') }));
  ex('size', (axis, min, max, bodyName) => { if (!AXES.includes(axis)) fail('part_step_axis', { call: 'expect.size' }); expect('size', { axis, ...rangeOf(min, max, 'expect.size'), ...bodyArg(bodyName, 'expect.size') }); });
  ex('noFailedStep', () => expect('noFailedStep', {}));
  ex('parameter', (name, min, max) => { paramName(name, 'expect.parameter'); expect('parameter', { name, ...rangeOf(min, max, 'expect.parameter') }); });
  api.expect = checks;

  def('steps', () => { used = true; return entries.filter((e) => !e.gone).map((e) => e.h || handleFor(e)); });
  def('step', (which, kind) => findStep(which, kind));
  def('rollback', (to) => {
    const call = 'rollback';
    record('history_rollback', { to: to === undefined || to === null || to === 'end' ? 'end' : typeof to === 'string' ? findStep(to).id ?? to : still(entryOf(to, call, 'step'), call) }, call);
  });
  def('param', (name) => {
    known(name, 'param');
    const p = params.get(name);
    const h = dict();
    h.name = name; h.value = p ? p.value : null; h.expr = p ? p.expr : null;
    h.set = fn('param.set', (v) => { paramSet(h.name, v); const now = params.get(h.name); h.value = now ? now.value : null; h.expr = String(v); return h; });
    h.rename = fn('param.rename', (to) => { paramRename(h.name, to); h.name = to; return h; });
    h.remove = fn('param.remove', (o) => paramRemove(h.name, o));
    return h;
  });
  // part.params() and part.params.add / rename / remove / link
  const list = fn('part.params', () => { used = true; return [...params.values()].map((p) => { const o = dict(); o.name = p.name; o.value = p.value; o.expr = p.expr; o.unit = 'mm'; return o; }); });
  const members = dict();
  members.add = fn('params.add', (name, value, o) => {
    const call = 'params.add';
    used = true;
    paramName(name, call);
    const opts = options(o, call, ['unit', 'min', 'max', 'note']);
    let v = paramValue(value);
    if (opts.unit !== undefined) {
      if (!['mm', 'cm', 'm', 'in', 'ft', 'deg', 'rad'].includes(opts.unit)) fail('part_unit', { call });
      v = typeof v === 'number' ? v + opts.unit : v;
    }
    const args = { name, value: v };
    for (const k of ['note', 'min', 'max']) if (opts[k] !== undefined) args[k] = k === 'note' ? String(opts[k]) : num(opts[k], call, k);
    record('param_add', args, call);
    params.set(name, { name, expr: String(v), value: null });
    evaluate();
  });
  members.rename = fn('params.rename', (name, to) => paramRename(name, to));
  members.remove = fn('params.remove', (name, o) => paramRemove(name, o));
  members.link = fn('params.link', (number, expr) => {
    const call = 'params.link';
    used = true;
    paramName(number, call);
    if (expr !== null && (typeof expr !== 'string' || !expr.trim() || expr.length > MAX_TEXT)) fail('part_text', { call, name: 'expr', max: MAX_TEXT });
    record('param_link', { name: number, expr }, call);
  });
  list.members = members;
  api.params = list;

  /** The part package: the records were applied; the steps this gather added now are steps that are there (ids: n → id). */
  function settle(ids, stamp) {
    for (let i = entries.length - 1; i >= 0; i--) {
      const e = entries[i];
      if (e.gone) { entries.splice(i, 1); continue; }
      if (e.n === null) continue;
      if (!ids.has(e.n)) { entries.splice(i, 1); continue; }
      e.id = ids.get(e.n);
      for (const x of entries) x.needs = x.needs.map((k) => (k === e.n ? e.id : k));
      if (e.h) { handles.delete(e.h); refs.set(e.h, e); e.h.id = e.id; }
      if (e.builder) { builders.delete(e.builder); refs.set(e.builder, e); }
      e.n = null;
    }
    records.length = 0; expects.length = 0;
    if (picture) picture = { ...picture, stamp };
  }
  return { table: api, records, expects, settle, handleOf: stepOf, stamp: () => (used && picture ? picture.stamp : null) };
}

/** The records of a run as the page may take them: plain, sized, and nothing but the fields the page reads. */
export function cleanRecords(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const r of list.slice(0, MAX_STEPS)) {
    if (!r || !Number.isInteger(r.n) || !RECORD_TOOLS.includes(r.tool) || !r.args || typeof r.args !== 'object') continue;
    out.push({ n: r.n, line: Number.isInteger(r.line) && r.line > 0 ? r.line : 0, tool: r.tool, args: JSON.parse(JSON.stringify(r.args)), ...(typeof r.asm === 'string' ? { asm: r.asm } : {}) });
  }
  return out;
}
