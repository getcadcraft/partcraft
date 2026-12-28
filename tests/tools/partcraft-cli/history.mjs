/* SPDX-License-Identifier: Apache-2.0 */
/**
 * history.mjs — `partcraft history` and `partcraft deps` (MW.1807): the steps of a part with what each one is built on, and what
 * depends on a step or a parameter; for an assembly its parts, joints and sub-assemblies, and what ties one part.
 *
 * What a step is built on is part.js buildDeps, plus one thing only these two commands add: a hole is cut into the face its
 * position sketch sits on, so it is listed on that face's step too (buildDeps names the sketch alone, and the rebuild uses it,
 * so it is left as it is).
 */
import fs from 'node:fs';
import path from 'node:path';

const words = (env) => (k, v) => env.t('cli.hist.' + k, v);

// ---------------------------------------------------------------- what a step is built on
function builtOnIds(env, part, f) {
  const d = new Set(env.P.buildDeps(f));
  if (f.type === 'hole' && typeof f.sketch === 'string') {
    const sk = part.features.find((g) => g.id === f.sketch);
    if (sk?.plane?.kind === 'face' || sk?.plane?.kind === 'round') for (const x of env.P.buildDeps(sk)) d.add(x);
  }
  d.delete(f.id);
  return d;
}
/** → { on: Map(id → [ids]), users: Map(id → [ids]) }, both in history order. */
function graph(env, part) {
  const ids = part.features.map((f) => f.id), on = new Map(), users = new Map(ids.map((id) => [id, []]));
  for (const f of part.features) {
    const d = builtOnIds(env, part, f);
    on.set(f.id, ids.filter((id) => d.has(id)));
    for (const id of on.get(f.id)) users.get(id).push(f.id);
  }
  return { on, users };
}
/** Everything reachable from `from` along `edges`, without the starting steps, in history order. */
function closure(part, edges, from) {
  const seen = new Set(), stack = [...from];
  while (stack.length) for (const id of edges.get(stack.pop()) || []) if (!seen.has(id)) { seen.add(id); stack.push(id); }
  for (const id of from) seen.delete(id);
  return part.features.filter((f) => seen.has(f.id)).map((f) => f.id);
}
const nameOf = (part) => { const by = new Map(part.features.map((f) => [f.id, f.name])); return (id) => by.get(id) ?? id; };
const kindOf = (env, f) => env.P.FEATURE_LABELS[f.type] || f.type;

// ---------------------------------------------------------------- reading
/** → { asm } | { part, warnings } | { names, warnings } (another program's file read as names only) */
async function load(env, file) {
  if (!file) throw new env.Usage('Name a part or assembly file.');
  let text = null;
  if (fs.existsSync(file) && fs.statSync(file).isFile()) {
    const fd = fs.openSync(file, 'r'), head = Buffer.alloc(4096);
    const n = fs.readSync(fd, head, 0, head.length, 0);
    fs.closeSync(fd);
    const start = head.toString('utf8', 0, n);
    if (/\.(json|pcscript)$/i.test(file) || env.SC.looksLikeScript(start) || /^\s*\{/.test(start)) text = fs.readFileSync(file, 'utf8');
  } else throw new env.Usage(`Cannot read ${file}: no such file`);
  if (text !== null) {
    if (!/\.pcscript$/i.test(file) && /"format"\s*:\s*"partcraft-assembly"/.test(text)) {
      const A = await import(env.DEV + 'assembly.js');
      try { return { asm: A.readAssembly(text) }; } catch (e) { throw Object.assign(new Error(`${file}: ${e.message}`), { problem: true }); }
    }
    const L = env.readInput(file);
    return { part: L.part, warnings: L.warnings };
  }
  const got = await env.openFile(file);
  // only names: the feature list of the Open report, or a file that came in as bodies alone
  if (got.names) return { names: got.names, warnings: [] };
  if (!got.part || got.part.features.every((f) => f.type === 'import')) return { names: [], warnings: [] };
  return { part: got.part, warnings: [] };
}

// ---------------------------------------------------------------- history
function sketchFacts(env, f, solve) {
  const sk = env.S.clone(f.sketch);
  const s = solve || env.solveSketch(sk);
  const curves = sk.entities.filter((e) => e.type !== 'point' && e.type !== 'text').length;
  const dims = sk.constraints.filter((c) => env.S.CONSTRAINTS[c.type]?.dim).length;
  const relations = sk.constraints.filter((c) => env.S.CONSTRAINTS[c.type] && !env.S.CONSTRAINTS[c.type].dim && c.type !== 'offsetlink').length;
  const over = s.status === 'over' || !!s.conflicts?.length || !!s.redundant?.length;
  return { curves, dimensions: dims, relations, fullyDefined: !over && s.status !== 'under', overDefined: over, dof: s.status === 'under' ? s.dof : 0 };
}
function sketchText(env, s) {
  const w = words(env);
  return [w('curves', { n: s.curves }), w('dimensions', { n: s.dimensions }), w('relations', { n: s.relations }),
    s.overDefined ? w('over') : s.fullyDefined ? w('full') : w('dof', { n: s.dof })].join(', ');
}

export async function historyCommand(env, pos, opt) {
  const w = words(env), got = await load(env, pos[0]);
  const { say, finish } = env;
  if (got.asm) return asmHistory(env, got.asm, pos[0]);
  if (got.names) {
    const names = got.names.map((x) => ({ name: x.name, type: x.type }));
    for (const [i, x] of names.entries()) say(`  ${String(i + 1).padStart(3)}  ${x.name}${x.type ? '  (' + x.type + ')' : ''}`);
    say(w('names_only'));
    return finish(0, { kind: 'names', names, note: w('names_only') });
  }
  const part = got.part, { on } = graph(env, part), name = nameOf(part);
  let built = null, note = null;
  if (!opt['no-build']) { const { k, r } = await env.regen(part, opt); built = r; note = k.note; }
  const bar = part.rollback === null || part.rollback === undefined ? part.features.length : part.rollback;
  const steps = part.features.map((f, i) => {
    const st = built?.results.get(f.id);
    let state = null, message;
    if (f.suppressed) state = w('suppressed');
    else if (i >= bar) state = w('after_bar');
    else if (st?.status === 'error' || st?.status === 'skipped') { state = w('failed'); message = st.message || w('not_built'); }
    else if (built) state = w('built');
    const row = { n: i + 1, id: f.id, name: f.name, kind: kindOf(env, f), state, ...(message ? { message } : {}), on: on.get(f.id).map(name) };
    if (f.type === 'sketch' && f.sketch) row.sketch = sketchFacts(env, f, st?.solve);
    return row;
  });
  const wide = (k, min) => Math.max(min, ...steps.map((s) => String(s[k] ?? '').length));
  const wn = wide('name', 10), wk = wide('kind', 8);
  say(`${part.name}  (${w('part')})`);
  if (!steps.length) say('  ' + w('no_steps'));
  for (const s of steps) {
    const state = s.message ? `${s.state}: ${s.message}` : s.state ?? '';
    say(`  ${String(s.n).padStart(3)}  ${s.name.padEnd(wn)}  ${s.kind.padEnd(wk)}  ${state.padEnd(wide('state', 5))}  ${w('on')} ${s.on.join(', ') || '—'}${s.sketch ? `   [${sketchText(env, s.sketch)}]` : ''}`.trimEnd());
  }
  if (note) say(note);
  for (const x of got.warnings) say('warning: ' + x);
  return finish(steps.some((s) => s.message) ? 1 : 0, { name: part.name, kind: 'part', steps, ...(note ? { note } : {}), warnings: got.warnings });
}

// ---------------------------------------------------------------- names a person types
function distance(a, b) {
  let row = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
function unknown(env, text, names) {
  const want = String(text).toLowerCase();
  const near = [...new Set(names)].map((n) => [n, distance(want, n.toLowerCase())]).sort((a, b) => a[1] - b[1]).slice(0, 3).map((x) => x[0]);
  return new env.Usage(env.t('cli.hist.unknown', { name: text, near: near.join(', ') || '—' }));
}
/** The entries of `list` called `text`: exactly, else ignoring case. */
function called(list, text, key = (x) => x.name) {
  const exact = list.filter((x) => key(x) === text);
  return exact.length ? exact : list.filter((x) => key(x).toLowerCase() === text.toLowerCase());
}

// ---------------------------------------------------------------- deps
export async function depsCommand(env, pos, opt) {
  const w = words(env), [file, text] = pos;
  if (!file || !text) throw new env.Usage('partcraft deps <file> <step or parameter name> [--step|--param] [--json]');
  const got = await load(env, file);
  const { say, finish } = env;
  if (got.asm) return asmDeps(env, got.asm, text);
  if (got.names) throw Object.assign(new Error(w('names_only')), { problem: true });
  const part = got.part, { on, users } = graph(env, part), name = nameOf(part);
  const vars = env.PR.allVars(part.params || env.PR.emptyParams());
  let steps = opt.param ? [] : called(part.features, text);
  if (!opt.param && !steps.length) steps = part.features.filter((f) => f.id === text);
  const params = opt.stepOnly ? [] : called(vars, text);
  if (steps.length && params.length && !opt.stepOnly && !opt.param) throw new env.Usage(w('both', { name: text }));
  if (!steps.length && !params.length) throw unknown(env, text, [...(opt.param ? [] : part.features.map((f) => f.name)), ...(opt.stepOnly ? [] : vars.map((v) => v.name))]);
  if (steps.length > 1) throw new env.Usage(w('several', { name: text, list: steps.map((f) => f.id).join(', ') }));
  const block = (title, list, none) => { say(title); if (!list.length) say('  ' + none); else for (const x of list) say('  ' + x); };

  if (steps.length) {
    const f = steps[0];
    const data = { name: f.name, step: { id: f.id, name: f.name, kind: kindOf(env, f) }, builtOn: closure(part, on, [f.id]).map(name), usedBy: users.get(f.id).map(name), downstream: closure(part, users, [f.id]).map(name) };
    say(`${f.name}  (${kindOf(env, f)})`);
    block(w('built_on'), data.builtOn, w('nothing'));
    block(w('used_by'), data.usedBy, w('nothing'));
    block(w('downstream'), data.downstream, w('no_dependents'));
    return finish(0, data);
  }

  const v = params[0];
  const uses = env.paramUses(part).get(v.name);
  const links = new Map((part.params?.links || []).map((l) => [l.target, l]));
  const targets = env.PP.partAdapter.targets(part);
  const equation = (x) => ({ target: x.target, name: env.PP.targetName(part, x.target, targets), label: x.label, expr: links.get(x.target)?.expr ?? '', ...(x.through ? { through: x.through } : {}) });
  const equations = [...uses.direct, ...uses.via].map(equation);
  // parameters whose formula is built from this one, through any chain
  const all = env.paramUses(part), formulas = [], queue = [...uses.vars];
  for (let i = 0; i < queue.length; i++) {
    const n = queue[i];
    if (n === v.name || formulas.some((x) => x.name === n)) continue;
    formulas.push({ name: n, expr: vars.find((x) => x.name === n)?.expr ?? '' });
    queue.push(...all.get(n).vars);
  }
  const drivenIds = new Set([...uses.direct, ...uses.via].map((x) => x.feature));
  for (const x of [...uses.when, ...uses.values]) drivenIds.add(x.feature);
  for (const x of uses.texts) drivenIds.add(String(x).split('.')[0]);
  const driven = part.features.filter((f) => drivenIds.has(f.id)).map((f) => f.id);
  const other = [...uses.configs.map((n) => w('use_config', { name: n })), ...uses.scripts.map((s) => w('use_script', { name: s.name })),
    ...(uses.rules.length ? [w('use_rule')] : []), ...(uses.drawing.length ? [w('use_drawing')] : []), ...uses.props.map((n) => w('use_prop', { name: n })),
    ...uses.pictures.map((n) => w('use_picture', { name: n })), ...(uses.studies.length ? [w('use_study')] : [])];
  const data = { name: v.name, param: { name: v.name, expr: v.expr }, parameters: formulas, equations, steps: driven.map(name), downstream: closure(part, users, driven).map(name), other };
  say(`${v.name} = ${v.expr}  (${w('parameter')})`);
  block(w('equations'), [...formulas.map((x) => `${x.name} = ${x.expr}`), ...equations.map((x) => `${x.name} = ${x.expr}${x.through ? '   ' + w('through', { names: x.through.join(', ') }) : ''}`)], w('nothing'));
  block(w('drives'), data.steps, w('nothing'));
  block(w('downstream'), data.downstream, w('nothing'));
  if (other.length) block(w('other'), other, '');
  return finish(0, data);
}

// ---------------------------------------------------------------- assemblies
const fixedId = (asm) => asm.instances[0]?.id;   // the grounded part (the app calls it fixed to the world)

function fileOf(env, def) { return def.link?.file || words(env)('kept_here'); }

/** The parts, joints and sub-assemblies directly in sub-assembly `gid` (null: the top). */
function level(env, asm, gid) {
  const inLevel = (x) => (x.sub ?? null) === gid;
  const instName = new Map(asm.instances.map((i) => [i.id, i.name]));
  const parts = [];
  for (const [pid, def] of Object.entries(asm.parts)) {
    const list = asm.instances.filter((i) => i.part === pid && inLevel(i));
    if (!list.length) continue;
    parts.push({ name: def.name, file: fileOf(env, def), copies: list.length, fixed: list.some((i) => i.id === fixedId(asm)), instances: list.map((i) => ({ name: i.name, fixed: i.id === fixedId(asm) })) });
  }
  const joints = asm.joints.filter(inLevel).map((j) => ({ name: j.name, type: j.type, parts: [instName.get(j.a.inst), instName.get(j.b.inst)] }));
  const subs = (asm.subs || []).filter((g) => (g.parent ?? null) === gid).map((g) => ({ name: g.name, ...(g.source?.file || g.source?.name ? { file: g.source.file || g.source.name } : {}), ...level(env, asm, g.id) }));
  return { parts, joints, subs };
}

function asmHistory(env, asm) {
  const w = words(env), { say, finish } = env;
  const data = { name: asm.name, kind: 'assembly', ...level(env, asm, null) };
  const tell = (d, pad) => {
    say(pad + w('parts'));
    if (!d.parts.length) say(pad + '  ' + w('nothing'));
    const wn = Math.max(4, ...d.parts.map((p) => p.name.length));
    for (const p of d.parts) say(`${pad}  ${p.name.padEnd(wn)}  ${p.file}  ${w('copies', { n: p.copies })}: ${p.instances.map((i) => `${i.name} (${w(i.fixed ? 'fixed' : 'free')})`).join(', ')}`);
    say(pad + w('joints'));
    if (!d.joints.length) say(pad + '  ' + w('nothing'));
    for (const j of d.joints) say(`${pad}  ${j.name} (${env.jointWord(j.type)}): ${j.parts.join(' — ')}`);
    if (d.subs.length) say(pad + w('subs'));
    for (const s of d.subs) { say(`${pad}  ${s.name}${s.file ? '  (' + s.file + ')' : ''}`); tell(s, pad + '    '); }
  };
  say(`${asm.name}  (${w('assembly')})`);
  tell(data, '  ');
  return finish(0, data);
}

function asmDeps(env, asm, text) {
  const w = words(env), { say, finish } = env;
  let found = called(asm.instances, text);
  if (!found.length) found = asm.instances.filter((i) => i.id === text);
  if (!found.length) {
    const pids = called(Object.entries(asm.parts), text, (x) => x[1].name).map((x) => x[0]);
    found = asm.instances.filter((i) => pids.includes(i.part));
  }
  if (!found.length) throw unknown(env, text, [...asm.instances.map((i) => i.name), ...Object.values(asm.parts).map((p) => p.name)]);
  const mine = new Set(found.map((i) => i.id)), inst = new Map(asm.instances.map((i) => [i.id, i.name])), nm = (id) => inst.get(id) ?? id;
  const tied = new Set(), tie = (...ids) => { for (const id of ids) if (inst.has(id) && !mine.has(id)) tied.add(id); };
  const joints = asm.joints.filter((j) => mine.has(j.a.inst) || mine.has(j.b.inst)).map((j) => { tie(j.a.inst, j.b.inst); return { name: j.name, type: j.type, parts: [nm(j.a.inst), nm(j.b.inst)] }; });
  const links = [];
  const link = (kind, label, ids) => { tie(...ids); links.push({ kind, name: label, parts: [...new Set(ids.filter((id) => !mine.has(id)).map(nm))] }); };
  const jointById = new Map(asm.joints.map((j) => [j.id, j])), jointNames = new Set(joints.map((j) => j.name));
  for (const c of asm.couplings || []) {
    const two = [jointById.get(c.driver.joint), jointById.get(c.driven.joint)].filter(Boolean);
    if (two.some((j) => jointNames.has(j.name))) link('coupling', c.name, two.flatMap((j) => [j.a.inst, j.b.inst]));
  }
  for (const g of asm.groups || []) if (g.parts.some((id) => mine.has(id))) link('group', g.name, g.parts);
  for (const p of asm.framePlaces || []) if (mine.has(p.inst) || mine.has(p.to)) link('placement', p.name || p.id, [p.inst, p.to]);
  for (const p of asm.patterns || []) if (mine.has(p.source) || p.copies.some((id) => mine.has(id))) link('pattern', p.name, mine.has(p.source) ? [p.source, ...p.copies] : [p.source, ...p.copies.filter((id) => mine.has(id))]);
  for (const m of asm.mirrors || []) if (mine.has(m.source) || mine.has(m.copy)) link('mirror', m.name || m.id, [m.source, m.copy]);
  for (const s of asm.holeSets || []) {
    const all = [s.inst, ...(s.repeat ? [s.repeat.source] : []), ...s.items.flatMap((i) => i.insts)];
    if (all.some((id) => mine.has(id))) link('holeset', s.name, mine.has(s.inst) || (s.repeat && mine.has(s.repeat.source)) ? all : [s.inst, ...(s.repeat ? [s.repeat.source] : []), ...all.filter((id) => mine.has(id))]);
  }
  for (const pid of new Set(found.map((i) => i.part))) if (asm.parts[pid].link) link('file', asm.parts[pid].link.file, []);
  const data = { name: text, kind: 'assembly', parts: found.map((i) => i.name), joints, links, tiedTo: asm.instances.filter((i) => tied.has(i.id)).map((i) => i.name) };
  say(data.parts.join(', '));
  say(w('joints'));
  if (!joints.length) say('  ' + w('nothing'));
  for (const j of joints) say(`  ${j.name} (${env.jointWord(j.type)}): ${j.parts.join(' — ')}`);
  say(w('links'));
  if (!links.length) say('  ' + w('nothing'));
  for (const l of links) say(`  ${w('link_' + l.kind, { name: l.name })}${l.parts.length ? ': ' + l.parts.join(', ') : ''}`);
  say(w('tied_to'));
  say('  ' + (data.tiedTo.join(', ') || w('nothing')));
  return finish(0, data);
}
