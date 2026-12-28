/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — the output is Python source for the Python panel (cadcraft.part calls and comments), not words on screen. */
/**
 * script-python.js — MW.913: the steps Record holds, written as a Python script for the Python panel (beside script-record.js,
 * which writes the same steps as part script). DOM-free.
 *
 *   stepsToPython(part, rec, state) → { text, skipped }   rec = recorded(state, part); state = startRecording's result
 *
 * Parameters come first (one that uses another comes after it), then the features in history order, with their names. A step the
 * Python tools cannot make (a spline sketch, an imported body, an add-on step …), and every step that needs it, becomes a
 * "# not recorded: <kind> <name>" line; `skipped` counts those lines.
 *
 * A new part gives its own ids, so the script keeps each new feature's id in a variable and writes face and edge names with it.
 * A sketch's entity ids are worked out here by drawing it with the same code sketch_add runs (feature-edit.js drawInto).
 */
import * as P from './part.js';
import * as S from './sketch.js';
import { solveSketch } from './solver.js';
import { drawInto } from './feature-edit.js';
import { screwValues, isTyped } from './screw-sizes.js';
import { flatParams } from './params.js';

const PY_WORDS = new Set('False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield'.split(' '));
const isIdent = (s) => /^[A-Za-z_]\w*$/.test(s) && !PY_WORDS.has(s);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const near = (a, b) => Math.abs(a - b) <= 1e-7 * Math.max(1, Math.abs(a));
const tidy = (v) => (Math.abs(v) < 1e12 ? Number(v.toFixed(9)) : v);   // the solver's residue (30.0000000000558) goes
const pyStr = (s) => JSON.stringify(String(s));
const num = (v) => (Number.isFinite(v) ? String(Object.is(v, -0) ? 0 : v) : 'None');
const oneLine = (s) => String(s).replace(/[\r\n]+/g, ' ');

/** Kinds the tools cannot make from a script: their content is a file, a mesh or another program's own data. */
const NO_TOOL = new Set(['import', 'generated', 'addonfeature']);
const HEAD = ['id', 'type', 'name', 'suppressed'];

// ---------------------------------------------------------------- values

/** A stored value as Python. ctx.ids: feature id → variable; ctx.ent: feature id → Map(entity id → new entity id). */
function py(v, ctx, key = '', owner = null) {
  if (v === null || v === undefined) return 'None';
  if (v === true) return 'True';
  if (v === false) return 'False';
  if (typeof v === 'number') return num(v);
  if (typeof v === 'string') {
    if (ctx.ids.has(v) && key !== 'name') return ctx.ids.get(v);
    return nameStr(v, ctx);
  }
  if (Array.isArray(v)) return '[' + v.map((x) => py(x, ctx, key, owner)).join(', ') + ']';
  // an object that names a sketch and one of its entities: { sketch, entity | line }, { feature, face: 'side', entity }
  const sk = typeof v.sketch === 'string' ? v.sketch : typeof v.feature === 'string' && v.face === 'side' ? ctx.sketchOf.get(v.feature) : null;
  return '{' + Object.entries(v).map(([k, x]) => pyStr(k) + ': ' + ((k === 'entity' || k === 'line') && typeof x === 'string' && sk ? pyStr(ctx.ent.get(sk)?.get(x) ?? x) : py(x, ctx, k, v))).join(', ') + '}';
}

/** A string that may hold face names ("f2.end", "f2.side:l3"): the ids become the variables, the entity ids the new ones. */
function nameStr(s, ctx) {
  const parts = [];
  let last = 0, used = false, curly = (x) => x.replace(/[{}]/g, (c) => c + c);
  const re = /(?<![A-Za-z0-9_])(f[0-9a-z_]+)\.([A-Za-z]+)(:([A-Za-z]+[0-9a-z_]*))?/g;
  for (let m; (m = re.exec(s));) {
    const [all, id, what, , ent] = m;
    if (!ctx.ids.has(id)) continue;
    const map = ctx.ent.get(ctx.sketchOf.get(id));
    parts.push(curly(s.slice(last, m.index)), '{' + ctx.ids.get(id) + '}', '.' + what + (ent ? ':' + (map?.get(ent) ?? ent) : ''));
    last = m.index + all.length;
    used = true;
  }
  if (!used) return pyStr(s);
  parts.push(curly(s.slice(last)));
  return 'f' + JSON.stringify(parts.join(''));
}

/** kwargs: identifiers as name=value, anything else through **{…}. */
function kwargs(pairs) {
  const plain = pairs.filter(([k]) => isIdent(k)).map(([k, v]) => `${k}=${v}`);
  const odd = pairs.filter(([k]) => !isIdent(k)).map(([k, v]) => `${pyStr(k)}: ${v}`);
  if (odd.length) plain.push('**{' + odd.join(', ') + '}');
  return plain;
}

// ---------------------------------------------------------------- sketches

const ENT_KEYS = new Set(['id', 'type', 'p1', 'p2', 'c', 'r', 's', 'e', 'x', 'y', 'construction']);
const CON_KEYS = new Set(['id', 'type', 'refs', 'value', 'sign', 'kind', 'side', 'driven', 'end']);

/** The stored sketch as sketch_add's lists, checked by drawing it. → { entities, calls, ids, dims, rels, refs } or null when the tools cannot make it. */
function sketchSpec(sk) {
  if (sk.texts?.length || sk.patterns?.length || sk.blocks?.length) return null;
  if (sk.entities.some((e) => !['point', 'line', 'circle', 'arc'].includes(e.type) || Object.keys(e).some((k) => !ENT_KEYS.has(k)))) return null;
  if (sk.constraints.some((c) => (!S.RELATIONS.includes(c.type) && !S.DIMENSIONS.includes(c.type)) || Object.keys(c).some((k) => !CON_KEYS.has(k)))) return null;
  const at = (id) => { const p = S.pointXY(sk, id); return [tidy(p[0]), tidy(p[1])]; };
  const owned = new Set(sk.entities.flatMap((e) => (e.type === 'point' ? [] : S.pointsOf(e))));
  const has = (type, refs) => sk.constraints.some((c) => c.type === type && c.refs.length === refs.length && refs.every((r) => c.refs.includes(r)));
  const rectAt = (list, i) => {   // the four lines the rectangle tool makes
    const l = list.slice(i, i + 4);
    if (l.length < 4 || l.some((e) => e.type !== 'line' || !!e.construction !== !!l[0].construction)) return null;
    if (![0, 1, 2, 3].every((k) => has('coincident', [l[k].p2, l[(k + 1) % 4].p1]))) return null;
    if (!has('horizontal', [l[0].id]) || !has('horizontal', [l[2].id]) || !has('vertical', [l[1].id]) || !has('vertical', [l[3].id])) return null;
    const a = at(l[0].p1), b = at(l[1].p2);
    const want = [a, [b[0], a[1]], b, [a[0], b[1]]];
    if (!l.every((e, k) => [at(e.p1), at(e.p2)].every((q, j) => near(q[0], want[(k + j) % 4][0]) && near(q[1], want[(k + j) % 4][1])))) return null;
    return { lines: l, a, b };
  };
  const entities = [], olds = [];   // olds[i]: the stored ids entity i makes, in the order pointsOf gives them, then the entity
  const list = sk.entities.filter((e) => !(e.type === 'point' && owned.has(e.id)));
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    const c = e.construction ? { construction: true } : {};
    const rect = e.type === 'line' ? rectAt(list, i) : null;
    if (rect) { entities.push({ type: 'rect', corner: rect.a, opposite: rect.b, ...c }); olds.push(rect.lines); i += 3; continue; }
    if (e.type === 'line') entities.push({ type: 'line', from: at(e.p1), to: at(e.p2), ...c });
    else if (e.type === 'circle') entities.push({ type: 'circle', center: at(e.c), radius: tidy(e.r), ...c });
    else if (e.type === 'arc') entities.push({ type: 'arc', center: at(e.c), start: at(e.s), end: at(e.e), ...c });
    else entities.push({ type: 'point', at: at(e.id), ...c });
    olds.push([e]);
  }
  // draw it as the tool will, to learn the ids it gives
  const draw = (spec) => { const d = S.newSketch(); drawInto(d, spec); return d; };
  let made;
  try { made = draw({ entities }); } catch { return null; }
  const ids = new Map([['origin', 'origin'], [S.ORIGIN, 'origin']]);
  const drawn = made.entities.filter((e) => e.type !== 'point' || !made.entities.some((o) => o.type !== 'point' && S.pointsOf(o).includes(e.id)));
  const flat = olds.flat();
  if (drawn.length !== flat.length) return null;
  for (let i = 0; i < flat.length; i++) {
    const o = flat[i], n = drawn[i];
    if (o.type !== n.type) return null;
    ids.set(o.id, n.id);
    if (o.type !== 'point') S.pointsOf(o).forEach((p, k) => ids.set(p, S.pointsOf(n)[k]));
  }
  if (sk.constraints.some((c) => c.refs.some((r) => !ids.has(r)))) return null;
  // leave out what drawing has already made (a rectangle's own relations, ends that meet)
  const up = new Map();
  const root = (x) => { while (up.has(x)) x = up.get(x); return x; };
  const join = (a, b) => { const x = root(a), y = root(b); if (x !== y) up.set(x, y); };
  const isPoint = (id) => made.entities.some((e) => e.id === id && e.type === 'point');
  for (const c of made.constraints) if (c.type === 'coincident' && c.refs.every(isPoint)) join(...c.refs);
  const auto = made.constraints.slice();
  const dims = [], rels = [];
  for (const c of sk.constraints) {
    const refs = c.refs.map((r) => ids.get(r));
    if (S.DIMENSIONS.includes(c.type)) { dims.push({ c, refs }); continue; }
    if (c.type === 'coincident' && refs.length === 2 && refs.every(isPoint)) { if (root(refs[0]) === root(refs[1])) continue; join(...refs); }
    else if (auto.some((a) => a.type === c.type && a.refs.length === refs.length && refs.every((r) => a.refs.includes(r)))) continue;
    rels.push({ c, refs });
  }
  let full;
  try {
    full = draw({ entities, constraints: rels.map((r) => ({ type: r.c.type, refs: r.refs })), dimensions: dims.map((d) => ({ type: d.c.type, refs: d.refs, value: d.c.value, ...(d.c.driven ? { driven: true } : {}), ...(d.c.side ? { side: d.c.side } : {}) })) });
  } catch { return null; }
  const solved = solveSketch(full);
  if (!solved.ok || solved.status === 'over') return null;
  return { entities, ids, dims, rels };
}

function writeSketch(f, v, ctx, links, out) {
  const spec = sketchSpec(f.sketch);
  if (!spec || f.place) return false;   // MW.1584: no tool says a sketch's placement
  ctx.ent.set(f.id, spec.ids);
  const pt = (a) => '[' + a.map(num).join(', ') + ']';
  const cons = (e) => (e.construction ? ', construction=True' : '');
  out.push(`s = cc.part.sketch(${py(f.plane, ctx)}, name=${pyStr(f.name)})`.replace(/^s = cc\.part\.sketch\(\{"kind": "base", "name": "(\w+)"\}/, 's = cc.part.sketch("$1"'));
  for (const e of spec.entities) {
    if (e.type === 'rect') out.push(`s.rect(${pt(e.corner)}, ${pt(e.opposite)}${cons(e)})`);
    else if (e.type === 'line') out.push(`s.line(${pt(e.from)}, ${pt(e.to)}${cons(e)})`);
    else if (e.type === 'circle') out.push(`s.circle(${pt(e.center)}, ${num(e.radius)}${cons(e)})`);
    else if (e.type === 'arc') out.push(`s.arc(${pt(e.center)}, ${pt(e.start)}, ${pt(e.end)}${cons(e)})`);
    else out.push(`s.point(${pt(e.at)})`);
  }
  for (const r of spec.rels) out.push(`s.constrain(${[r.c.type, ...r.refs].map(pyStr).join(', ')})`);
  for (const d of spec.dims) {
    if (d.c.driven) continue;   // a reference dimension only measures
    const eq = links.get(f.id + '.' + d.c.id);
    out.push(`s.dim(${[d.c.type, ...d.refs].map(pyStr).join(', ')}, value=${num(d.c.value)}${eq ? ', equation=' + pyStr(eq) : ''})`);
    if (d.c.side) out.push(`s._d[-1]['side'] = ${py(d.c.side, ctx)}`);
  }
  out.push('s.finish()', `${v} = s.id`);
  return true;
}

// ---------------------------------------------------------------- the script

/** The numbers an equation drives on feature f: field → expression. */
const equationsOf = (f, links) => [...links].filter(([k]) => k.startsWith(f.id + '.')).map(([k, x]) => [k.slice(f.id.length + 1), x]);
const eqDict = (pairs) => '{' + pairs.map(([k, x]) => `${pyStr(k)}: ${x === null ? 'None' : pyStr(x)}`).join(', ') + '}';

function writeAdd(f, v, ctx, links, out) {
  if (NO_TOOL.has(f.type) || !P.FEATURE_LABELS[f.type]) return false;
  const tabled = f.type === 'hole' ? screwValues(f) || {} : {};
  const pairs = [];
  for (const [k, x] of Object.entries(f)) {
    if (HEAD.includes(k)) continue;
    if (k in tabled && !isTyped(f, k) && !links.has(f.id + '.' + k)) continue;   // the screw table fills these in
    if (JSON.stringify(x)?.length > 20000) return false;   // a mesh or a file inside: not text to paste
    pairs.push([k, py(x, ctx, k, f)]);
  }
  const eq = equationsOf(f, links);
  const extra = [['name', pyStr(f.name)], ...(eq.length ? [['equations', eqDict(eq)]] : [])];
  // an input called like one of add()'s own arguments goes to the tool itself
  if (pairs.some(([k]) => k === 'name' || k === 'equations' || k === 'allow_failure')) {
    out.push(`${v} = cc.feature_add(kind=${pyStr(f.type)}, ${[...kwargs(extra), 'inputs={' + pairs.map(([k, x]) => `${pyStr(k)}: ${x}`).join(', ') + '}'].join(', ')})['feature']['id']`);
  } else out.push(`${v} = cc.part.add(${[pyStr(f.type), ...kwargs([...extra, ...pairs])].join(', ')})['feature']['id']`);
  return true;
}

/** A step from before Record that was changed: the calls that change it the same way. → false when the tools cannot. */
function writeEdit(f, was, v, ctx, links, oldLinks, out) {
  const lines = [];
  if (f.name !== was.name) lines.push(`cc.part.rename(${v}, ${pyStr(f.name)})`);
  const eqs = [];
  for (const [k, x] of equationsOf(f, links)) if (oldLinks.get(f.id + '.' + k) !== x) eqs.push([k, x]);
  for (const [k] of equationsOf(f, oldLinks)) if (!links.has(f.id + '.' + k)) eqs.push([k, null]);
  if (f.type === 'sketch') {
    const a = was.sketch, b = f.sketch;
    const shape = (sk) => [sk.entities.map((e) => [e.id, e.type, !!e.construction, S.pointsOf(e)]), sk.constraints.map((c) => [c.id, c.type, c.refs, !!c.driven]), sk.texts || null, sk.patterns || null];
    if (!same(shape(a), shape(b))) return false;
    const vals = [];
    for (const c of b.constraints) {
      const o = a.constraints.find((k) => k.id === c.id);
      if (S.DIMENSIONS.includes(c.type) && !c.driven && !links.has(f.id + '.' + c.id) && !same(o.value, c.value)) vals.push(`${pyStr(c.id)}: ${num(c.value)}`);
    }
    // a point moved by hand, with no dimension that says so, has no tool
    const free = !vals.length && !eqs.length && ![...links.keys()].some((k) => k.startsWith(f.id + '.'));
    const moved = b.entities.some((e) => { const o = a.entities.find((g) => g.id === e.id); return e.type === 'point' ? !near(e.x, o.x) || !near(e.y, o.y) : e.type === 'circle' && !near(e.r, o.r); });
    if (moved && free && !b.constraints.some((c) => links.has(f.id + '.' + c.id))) return false;
    if (vals.length) lines.push(`cc.sketch_edit(sketch=${v}, set_values={${vals.join(', ')}})`);
    for (const [k, x] of eqs) lines.push(`cc.param_link(name=${v} + ${pyStr('.' + k)}, expr=${x === null ? 'None' : pyStr(x)})`);
    eqs.length = 0;
    if (!same(f.place ?? null, was.place ?? null)) return false;   // MW.1584
    if (!same(f.plane, was.plane)) lines.push(`cc.part.edit(${v}, plane=${py(f.plane, ctx)})`);
  }
  const pairs = [];
  if (f.type !== 'sketch') {
    for (const k of new Set([...Object.keys(f), ...Object.keys(was)])) {
      if (HEAD.includes(k) || same(f[k], was[k]) || links.has(f.id + '.' + k)) continue;
      if (NO_TOOL.has(f.type) || JSON.stringify(f[k])?.length > 20000) return false;
      pairs.push([k, py(f[k], ctx, k, f)]);
    }
  }
  if (pairs.length || eqs.length) lines.push(`cc.part.edit(${[v, ...(eqs.length ? ['equations=' + eqDict(eqs)] : []), ...kwargs(pairs)].join(', ')})`);
  if (!!f.suppressed !== !!was.suppressed) lines.push(`cc.part.suppress(${v}, ${f.suppressed ? 'True' : 'False'}, allow_failure=True)`);
  out.push(...lines);   // nothing to write: the step only followed a parameter or an equation
  return true;
}

/** New and changed parameters, one that uses another after it. */
function paramLines(part, names) {
  const vars = (part.params ? flatParams(part.params).vars : []).filter((v) => names.has(v.name));
  const done = new Set(), out = [];
  const visit = (v, path) => {
    if (done.has(v.name) || path.has(v.name)) return;
    path.add(v.name);
    for (const w of String(v.expr).match(/[A-Za-z_]\w*/g) || []) { const u = vars.find((x) => x.name === w); if (u) visit(u, path); }
    done.add(v.name);
    const x = String(v.expr).trim();
    out.push(`cc.part.param(${pyStr(v.name)}, ${/^-?(\d+(\.\d*)?|\.\d+)$/.test(x) ? num(Number(x)) : pyStr(x)})`);
  };
  for (const v of vars) visit(v, new Set());
  return out;
}

export function stepsToPython(part, rec, state) {
  const links = new Map((part.params?.links || []).map((l) => [l.target, l.expr]));
  const oldLinks = new Map(JSON.parse(state.links).map((l) => [l.target, l.expr]));
  const added = new Set(rec.added), changed = new Set(rec.changed);
  const ctx = { ids: new Map(), ent: new Map(), sketchOf: new Map() };
  for (const f of part.features) if (typeof f.sketch === 'string') ctx.sketchOf.set(f.id, f.sketch);
  let k = 0;
  for (const f of part.features) ctx.ids.set(f.id, /^f[0-9a-z_]+$/i.test(f.id) ? f.id : 'feature' + (++k));

  const out = [`# ${oneLine(part.name)}: recorded steps, for the Python panel`, 'import cadcraft as cc'];
  let skipped = 0;
  const lost = new Set();   // ids the script does not make
  const note = (f) => { skipped++; out.push(`# not recorded: ${f.type} ${oneLine(f.name)}`); };

  const params = paramLines(part, new Set(rec.params));
  if (params.length) out.push('', ...params);

  // the steps from before Record that these refer to, found by name
  const before = part.features.filter((f) => (rec.leanOn.includes(f.id) || changed.has(f.id)));
  if (before.length) {
    out.push('', '# these steps have to be in the part already', 'def _id(name):', "    return next(f['id'] for f in cc.part.features() if f['name'] == name)");
    for (const f of before) out.push(`${ctx.ids.get(f.id)} = _id(${pyStr(state.features.has(f.id) ? JSON.parse(state.features.get(f.id)).name : f.name)})`);
  }

  for (const f of part.features) {
    if (!added.has(f.id) && !changed.has(f.id)) continue;
    const v = ctx.ids.get(f.id);
    if (P.dependsOn(f).some((id) => lost.has(id))) { lost.add(f.id); out.push(''); note(f); continue; }
    const lines = [];
    let made;
    if (added.has(f.id)) {
      made = f.type === 'sketch' ? writeSketch(f, v, ctx, links, lines) : writeAdd(f, v, ctx, links, lines);
      if (made && f.suppressed) lines.push(`cc.part.suppress(${v}, allow_failure=True)`);
      if (!made) lost.add(f.id);
    } else made = writeEdit(f, JSON.parse(state.features.get(f.id)), v, ctx, links, oldLinks, lines);
    if (!made) { out.push(''); note(f); } else if (lines.length) out.push('', ...lines);
  }
  return { text: out.join('\n') + '\n', skipped };
}
