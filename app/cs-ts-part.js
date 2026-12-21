/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cs-ts-part.js — the object `part` a TypeScript script sees (MW.1096; DOM-free: script worker and Node). Every call checks the
 * shapes of its arguments and appends one plain record to the run's list; nothing is applied here and nothing is read from the part.
 * The page applies the list afterwards through the same tools a connected assistant calls (ws-script-part.js).
 *
 *   record = { n, line, tool: 'sketch_add' | 'feature_add', args }       (n counts from 1; at most MAX_STEPS records a run)
 *   a step given as an argument is written { $step: n } (with `face` when a face of that step is meant): the page replaces it
 *   by the id the tool made.
 *
 *   const gather = createPartGather({ fn, dict, fail, line })   fn(name, impl(args)) → the host's function value; dict() → a plain
 *   object; fail(code, params) → throws the script error; line() → the line of the call being made.
 *   gather.table → { name: function value } (the members of `part`); gather.records → the list; gather.handleOf(value) → n | null.
 */
export const MAX_STEPS = 200;
const MAX_JSON = 1_000_000, MAX_TEXT = 500, MAX_ITEMS = 2000, MAX_DEPTH = 8;
const KIND_RE = /^[a-z][a-z0-9]{1,30}$/;
const AXES = ['x', 'y', 'z'];

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const pt = (v) => Array.isArray(v) && v.length === 2 && v.every(isNum);

/** Options each helper accepts: the rest is refused by name (a misspelled option is an error, as for the other tools). */
const OPTIONS = {
  sketch: ['name', 'plane'],
  entity: ['name', 'construction'],
  extrude: ['name', 'equations', 'op', 'end', 'reverse', 'two', 'depth2', 'taper', 'taper2', 'twist', 'thin', 'start', 'startOffset'],
  revolve: ['name', 'equations', 'op', 'angle', 'axis', 'thin', 'start', 'startOffset'],
  hole: ['name', 'equations', 'on', 'face', 'plane', 'at', 'diameter', 'depth', 'through', 'kind', 'cboreD', 'cboreDepth', 'screw', 'fit', 'sketchName'],
  pattern: ['name', 'equations', 'kind', 'count', 'step', 'dir', 'spacing', 'axis', 'angle', 'reverse'],
  mirror: ['name', 'plane'],
  fillet: ['name', 'equations', 'where', 'edges', 'radius'],
  chamfer: ['name', 'equations', 'where', 'edges', 'distance'],
  shell: ['name', 'equations', 'where', 'faces', 'thickness'],
  add: ['name', 'equations'],
};
const PASS = { extrude: ['op', 'end', 'reverse', 'two', 'depth2', 'taper', 'taper2', 'twist', 'thin', 'start', 'startOffset'], revolve: ['op', 'angle', 'axis', 'thin', 'start', 'startOffset'] };

export function createPartGather({ fn, dict, fail, line }) {
  const records = [];
  const handles = new WeakMap();      // handle value → step number
  const builders = new WeakMap();     // sketch builder value → { n, args, open }
  let bytes = 0;

  const isDict = (v) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === null;

  /** A script value → plain data. A handle or a sketch builder becomes { $step }. Anything else the page could not hold is refused. */
  function plain(v, call, name, depth = 0) {
    if (depth > MAX_DEPTH) fail('part_deep', { call });
    if (typeof v === 'number') { if (!Number.isFinite(v)) fail('part_number', { call, name }); return v; }
    if (typeof v === 'boolean') return v;
    if (typeof v === 'string') { if (v.length > MAX_TEXT) fail('part_text', { call, name, max: MAX_TEXT }); return v; }
    if (Array.isArray(v)) { if (v.length > MAX_ITEMS) fail('part_list', { call, name, max: MAX_ITEMS }); return v.map((x) => plain(x, call, name, depth + 1)); }
    if (isDict(v)) {
      const h = stepOf(v);
      if (h !== null) return { $step: h };
      const out = {};
      for (const k of Object.keys(v)) { if (k === '__proto__' || v[k] === undefined || v[k] === null) continue; out[k] = plain(v[k], call, name, depth + 1); }
      return out;
    }
    return fail('part_value', { call, name });
  }
  const stepOf = (v) => { if (v === null || typeof v !== 'object') return null; if (handles.has(v)) return handles.get(v); const b = builders.get(v); return b ? b.n : null; };
  const need = (v, call, name) => { const n = stepOf(v); if (n === null) fail('part_step', { call, name }); return n; };

  function push(tool, args, call) {
    if (records.length >= MAX_STEPS) fail('part_too_many', { max: MAX_STEPS });
    const rec = { n: records.length + 1, line: line(), tool, args };
    records.push(rec);
    return rec;
  }
  function checkSize(call) {
    bytes = JSON.stringify(records).length;
    if (bytes > MAX_JSON) fail('part_too_big', { call });
  }
  const handle = (rec, kind, name) => {
    const h = dict();
    h.step = rec.n; h.kind = kind;
    if (typeof name === 'string') h.name = name;
    handles.set(h, rec.n);
    return h;
  };
  /** The options of a call: checked names, plain values. */
  function options(o, call, allowed) {
    if (o === undefined || o === null) return {};
    if (!isDict(o) || stepOf(o) !== null) fail('part_options', { call });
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
    if (isDict(v) && stepOf(v) !== null) return { $step: stepOf(v) };
    if (isDict(v) && Object.hasOwn(v, 'on')) {
      for (const k of Object.keys(v)) if (k !== 'on' && k !== 'face') fail('part_option', { call, name: k });
      if (typeof v.face !== 'string' || !/^[A-Za-z0-9_:.-]{1,40}$/.test(v.face)) fail('part_face', { call });
      return { $step: need(v.on, call, 'on'), face: v.face };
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
    const st = { n: rec.n, args, open: true };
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
      if (!Array.isArray(r) || !r.length || r.length > 3 || !r.every((x) => typeof x === 'string')) fail('part_refs', { call: what });
      const item = { type, refs: r };
      if (value !== undefined) item.value = num(value, what, 'value');
      list.push(item);
      return b;
    };
    m('dim', (type, refs, value) => relation('sketch.dim', args.dimensions, type, refs, value));
    m('constrain', (type, refs) => relation('sketch.constrain', args.constraints, type, refs));
    m('finish', () => { live('sketch.finish'); st.open = false; return handle(rec, 'sketch', args.name); });
    return b;
  }
  const close = (v) => { const b = v !== null && typeof v === 'object' ? builders.get(v) : null; if (b) b.open = false; };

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
  const sketchArg = (v, call) => { const n = need(v, call, 'sketch'); close(v); return { $step: n }; };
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
    const inputs = { sketch: { $step: srec.n } };
    if (opts.diameter !== undefined) inputs.d = posNum(opts.diameter, call, 'diameter');
    if (opts.depth !== undefined) inputs.depth = posNum(opts.depth, call, 'depth');
    inputs.through = opts.through !== undefined ? !!opts.through : opts.depth === undefined;
    for (const k of ['kind', 'cboreD', 'cboreDepth', 'screw', 'fit']) if (opts[k] !== undefined) inputs[k] = opts[k];
    const h = feature('hole', inputs, nameOf(opts, call), equationsOf(opts, call), call);
    checkSize(call);
    return h;
  });
  def('pattern', (seed, o) => {
    const call = 'pattern';
    const opts = options(o, call, OPTIONS.pattern);
    const seeds = [{ $step: need(seed, call, 'seed') }];
    if (opts.count === undefined || !Number.isInteger(opts.count) || opts.count < 2) fail('part_count', { call });
    const kind = opts.kind === undefined ? 'linear' : opts.kind;
    let h;
    if (kind === 'linear') {
      let dir = opts.dir, spacing = opts.spacing;
      if (opts.step !== undefined) {
        const s = opts.step;
        if (!Array.isArray(s) || s.length < 2 || s.length > 3 || !s.every(isNum)) fail('part_step_vec', { call });
        const hit = s.map((x, i) => [x, i]).filter(([x]) => x !== 0);
        if (hit.length !== 1) fail('part_step_axis', { call });
        dir = AXES[hit[0][1]]; spacing = hit[0][0];
      }
      if (typeof dir !== 'string' || !AXES.includes(dir)) fail('part_step_axis', { call });
      if (!isNum(spacing) || spacing === 0) fail('part_step_axis', { call });
      const inputs = { seeds, dir, count: opts.count, spacing: Math.abs(spacing) };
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
    const list = (Array.isArray(seeds) ? seeds : [seeds]).map((s) => ({ $step: need(s, call, 'seeds') }));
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
    const h = feature('fillet', inputs, nameOf(opts, call), equationsOf(opts, call), call);
    checkSize(call);
    return h;
  });
  def('chamfer', (o) => {
    const call = 'chamfer';
    const opts = options(o, call, OPTIONS.chamfer);
    const inputs = { ...edgeInputs(opts, call), d: posNum(opts.distance, call, 'distance') };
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

  return { table: api, records, handleOf: stepOf };
}

/** The records of a run as the page may take them: plain, sized, and nothing but the fields the page reads. */
export function cleanRecords(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const r of list.slice(0, MAX_STEPS)) {
    if (!r || !Number.isInteger(r.n) || (r.tool !== 'sketch_add' && r.tool !== 'feature_add') || !r.args || typeof r.args !== 'object') continue;
    out.push({ n: r.n, line: Number.isInteger(r.line) && r.line > 0 ? r.line : 0, tool: r.tool, args: JSON.parse(JSON.stringify(r.args)) });
  }
  return out;
}
