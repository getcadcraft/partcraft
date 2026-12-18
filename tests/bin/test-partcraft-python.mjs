#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-python.mjs — PY.2 (0.13): real CPython (WASI) runs `import cadcraft` against PartCraft's feature tools on a real part built
 * by the mesh kernel: the help topic's five feature examples as they are written, and the comfort layer (cadcraft.part) refusals.
 *   node bin/test-partcraft-python.mjs      (re-runs itself with --experimental-wasm-jspi when Node needs the flag)
 */
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
if (typeof WebAssembly.Suspending !== 'function') process.exit(spawnSync(process.execPath, ['--experimental-wasm-jspi', fileURLToPath(import.meta.url), ...process.argv.slice(2)], { stdio: 'inherit' }).status ?? 1);
const { partModules, PartSession } = await import(pathToFileURL(path.join(ROOT, 'tools/cli/headless/part.mjs')).href);
const m = await partModules();
const D = (f) => import(pathToFileURL(path.join(ROOT, f)).href);
const FE = await D('public_html/assets/apps/partcraft/dev/feature-edit.js');
const { makeToolHost } = await D('lib/pyhost/bridge.js');
const { runScript } = await D('lib/pyhost/runner.js');
const { PART_PY } = await D('lib/pyhost/addon/partpy.js');
const { helpFor, blocks } = await D('tools/pyhost/make-help.mjs');
const RT = path.join(ROOT, 'public_html/assets/vendor/cpython-wasi/current/');
const runtime = { wasm: RT + 'python.wasm', stdlib: RT + 'python-stdlib.zip' };
let pass = 0, fail = 0;
const ok = (c, msg, extra) => { if (c) pass++; else { fail++; console.log('  FAIL ' + msg + (extra !== undefined ? ' — ' + JSON.stringify(extra) : '')); } };
const section = (s) => console.log('\n== ' + s);

function session() {
  const s = new PartSession(m.P.newPart('T'), m);
  const exports = [];
  const ctx = { prefix: 'Assistant: ', part: () => s.part, regen: () => s.regen(), built: async () => {}, commit: (l, fn) => { s.hist.push(s.part, l); return fn(); }, revert: async () => { s.undo(1, { any: true }); s.hist.redoStack.length = 0; } };
  const other = [
    { name: 'params_list', group: 'read', description: 'The parameters.', inputSchema: { type: 'object', properties: {}, additionalProperties: false }, run: async () => m.A.paramRows(s.part) },
    { name: 'param_set', group: 'edit', description: 'Set a parameter.', inputSchema: m.A.PARAM_SET_SCHEMA, run: async (a) => { const t = JSON.parse(JSON.stringify(s.part)); const x = m.A.setParameter(t, a.name, a.value); if (!x.ok) throw new Error(x.error); s.hist.push(s.part, 'Assistant: set'); return m.A.setParameter(s.part, a.name, a.value); } },
    { name: 'part_export', group: 'export', description: 'Export.', inputSchema: { type: 'object', properties: { format: { type: 'string' }, path: { type: 'string' } }, required: ['format'] }, run: async (a) => { exports.push(a.format); return { downloaded: 'x.' + a.format }; } },
  ];
  const defs = [...FE.TOOL_DEFS.map((d) => ({ ...d, run: (a) => d.exec(ctx, a) })), ...other];
  const host = makeToolHost({ app: 'PartCraft', list: () => defs, call: (n, a) => defs.find((d) => d.name === n).run(a), extras: [PART_PY], step: (l, fn) => fn() });
  return { s, host, exports };
}
async function run(S, source) {
  let out = '', err = '';
  const r = await runScript({ source, file: 'script.py', ...S.host.job() }, { runtime, out: (st, t) => { if (st === 'out') out += t; else err += t; }, call: (n, a) => S.host.handler(n, a) });
  return { ...r, out, err };
}
const nums = (s) => (s.match(/-?\d+(\.\d+)?/g) || []).map(Number);

section('the help examples (4 to 8) run as written, in a new part each');
const md = helpFor('partcraft');
const ex = blocks(md).filter((b) => /= cc\.part\s/.test(b));
ok(ex.length === 5, 'five feature examples in the PartCraft help', ex.length);
const expect = [
  (S, r) => { const v = [...r.out.matchAll(/volume ([\d.]+)/g)].map((x) => +x[1]); ok(Math.abs(v[0] - (24000 - 2 * Math.PI * 25 * 6)) < 0.006 * 24000 && Math.abs(v[1] - (30000 - 2 * Math.PI * 25 * 6)) < 0.006 * 30000, 'plate: volume before and after plate_w 100', r.out); ok(S.s.part.features.length === 4, 'plate: sketch, extrude, sketch, cut', S.s.part.features.map((f) => f.name)); },
  (S, r) => { ok(/Inside round ok/.test(r.out) && /Both sides ok/.test(r.out), 'bracket: fillet and mirror build', r.out); const v = [...r.out.matchAll(/volume ([\d.]+)/g)].map((x) => +x[1]); ok(Math.abs(v[0] - 2 * (475 * 30 + (1 - Math.PI / 4) * 16 * 30)) < 0.02 * 28500, 'bracket: about two L brackets with the round filled', r.out); },
  (S, r) => { ok(/^8000(\.0)? to 12000(\.0)?/m.test(r.out), 'parameter: volume 8000 to 12000', r.out); },
  (S, r) => { const v = nums(r.out); ok(Math.abs(v[0] - (8000 - Math.PI * 36 * 10) * 7.85e-3) < 0.4 && Math.abs(v[1] - 62.8) < 0.05, 'suppress: 53.9 g with the hole, 62.8 g without', r.out); ok(!S.s.part.features.find((f) => f.name === 'Extrude2').suppressed, 'suppress: switched back on'); },
  (S, r) => { ok(/20 mm: 2000/.test(r.out) && /30 mm: 6750/.test(r.out) && /40 mm: 16000/.test(r.out), 'family: 20, 30, 40 mm cubes of depth size/4', r.out); ok(S.exports.length === 3, 'family: three exports', S.exports); },
];
for (let i = 0; i < ex.length; i++) {
  const S = session();
  const r = await run(S, ex[i]);
  ok(r.ok, 'example ' + (i + 4) + ' runs', r.error || r.err);
  if (r.ok) expect[i](S, r);
}

section('cadcraft.part helpers refuse in the tool\'s words');
{
  const S = session();
  const t = async (src, re, msg) => { const r = await run(S, src); ok(!r.ok && re.test(JSON.stringify(r.error) + r.err), msg + ' (' + (r.error ? r.error.message : 'no error') + ')'); };
  await t("import cadcraft as cc\ncc.part.add('extrude', sketch='Nope', depth=3)", /no feature|There is no/i, 'an unknown sketch');
  await t("import cadcraft as cc\ncc.part.param('nothing')", /no parameter/i, 'an unknown parameter');
  await t("import cadcraft as cc\ns = cc.part.sketch('front'); s.circle([0,0], 5, name='c'); s.dim('radius', 'zzz', value=3); s.finish()", /not an entity/, 'a dimension on an unknown name');
  ok(S.s.part.features.length === 0, 'refused runs leave the part empty');
  const r = await run(S, "import cadcraft as cc\nprint(cc.part.__doc__.splitlines()[0])\nprint(all(f.__doc__ for f in (cc.part.add, cc.part.sketch, cc.part.param, cc.part.rebuild, cc.part.features, cc.part.Sketch.finish)))\nhelp(cc.part.add)");
  ok(r.ok && /feature history/.test(r.out) && /True/.test(r.out) && /Help on add/.test(r.out), 'docstrings and help()', r.out);
}

section('partcraft run <part.py> (MW.917): the command line writes what the script built');
{
  const W = fs.mkdtempSync(path.join(os.tmpdir(), 'pcpy-'));
  const w = (n, t) => { fs.writeFileSync(path.join(W, n), t); return path.join(W, n); };
  const cli = (...a) => spawnSync(process.execPath, [path.join(ROOT, 'tools/partcraft-cli/partcraft.mjs'), 'run', ...a], { encoding: 'utf8', timeout: 90000 });
  const box = "import cadcraft\npart = cadcraft.part\ns = part.sketch('top')\ns.rect([-30, -20], width=60, height=40)\ns.finish()\npart.add('extrude', sketch=s.name, depth=10)\n";
  const hole = "top = [f for f in cadcraft.faces_list()['faces'] if str(f.get('ref', {}).get('name', '')).endswith('.end')][0]\nh = part.sketch(top['handle'])\nh.point([0, 0])\nh.finish()\npart.add('hole', sketch=h.name, d=12, through=True)\n";
  const p = w('p.py', box + hole), out = (e) => path.join(W, 'p.' + e);
  let r = cli(p, '--kernel', 'exact', '--out', out('step'), '--out', out('stl'), '--out', out('3mf'), '--out', out('glb'), '--json');
  const j = JSON.parse(r.stdout || '{}');
  ok(r.status === 0 && j.ok && j.results[0].files.length === 4, 'run --out step, stl, 3mf, glb', r.stderr || r.stdout);
  ok(r.status === 0 && /CYLINDRICAL_SURFACE/.test(fs.readFileSync(out('step'), 'utf8')), 'the exact STEP has the hole as a cylinder');
  ok(r.status === 0 && fs.readFileSync(out('glb')).toString('latin1', 0, 4) === 'glTF' && fs.readFileSync(out('3mf')).toString('latin1', 0, 2) === 'PK', 'GLB and 3MF files');
  r = cli(w('a.py', box), w('b.py', box), '--out-dir', path.join(W, 'd'), '--format', 'stl');
  ok(r.status === 0 && fs.existsSync(path.join(W, 'd/a.stl')) && fs.existsSync(path.join(W, 'd/b.stl')), 'several scripts in one call', r.stderr);
  r = cli(w('bad.py', "import cadcraft\n\ncadcraft.part.add('extrude', sketch='Nope', depth=3)\n"), '--out', path.join(W, 'bad.step'));
  ok(r.status === 1 && /bad\.py:3: error: .*Nope/.test(r.stderr) && !fs.existsSync(path.join(W, 'bad.step')), 'a script error names its line, exit 1, nothing written', r.status + ' ' + r.stderr);
  r = cli(p, '--out', path.join(W, 'x.obj'));
  ok(r.status === 2 && /run writes/.test(r.stderr), 'an ending run does not write is refused', r.stderr);
  fs.rmSync(W, { recursive: true, force: true });
}

section('MW.922: faces, edges, bodies and parts by name (part.face / part.edge, partcraft names, long names through STEP)');
{
  const W = fs.mkdtempSync(path.join(os.tmpdir(), 'pcnames-'));
  const cli = (...a) => spawnSync(process.execPath, [path.join(ROOT, 'tools/partcraft-cli/partcraft.mjs'), ...a], { encoding: 'utf8', timeout: 100000, maxBuffer: 1 << 26 });
  const S = session();
  const box = "import cadcraft\npart = cadcraft.part\npart.param('w', 60)\ns = part.sketch('top')\ns.rect([-30, -20], width=60, height=40)\ns.dim('distance', 'e.bottom', equation='w') if False else None\ns.finish()\npart.add('extrude', sketch=s.name, depth=10)\n";
  let r = await run(S, box.replace("s.dim('distance', 'e.bottom', equation='w') if False else None\n", ''));
  ok(r.ok, 'the box is built', r.error || r.err);
  r = await run(S, "import cadcraft\npart = cadcraft.part\nprint(part.face('Extrude1.end'))\ne = part.edge('Extrude1.end', 'Extrude1.side:L1')\nprint(e)\nprint(sorted(e))\nprint(len(part.faces()), len(part.edges()), len(part.edges('Extrude1.end')))\nprint(part.bodies())\npart.fillet(e, 2)");
  ok(r.ok && /^Extrude1\.end\n/.test(r.out) && /Extrude1\.end \| Extrude1\.side:L1/.test(r.out) && /\['at', 'faces'\]/.test(r.out) && /^6 12 4$/m.test(r.out), 'face(), edge(), faces(), edges(); fillet takes the edge', r.out + (r.error ? r.error.message : ''));
  {
    const G = session();
    const g = await run(G, "import cadcraft\npart = cadcraft.part\ns = part.sketch('top')\ns.rect([-30, -20], width=60, height=40, name='r')\ns.finish()\npart.add('extrude', sketch=s.name, depth=10)\nfor n in ('L1', 'r', 'r.bottom'): print(part.face('Extrude1.side:' + n))");
    ok(g.ok && (g.out.match(/Extrude1\.side:r\b/g) || []).length === 3, 'a curve with a name of its own answers to it and to its letter and place', g.out + (g.error ? g.error.message : ''));
  }
  const fil = S.s.part.features.find((f) => f.type === 'fillet');
  ok(fil && fil.edges.length === 1 && fil.edges[0].faces.every((n) => /^f\d+\./.test(n)), 'the fillet stores the internal names', fil && fil.edges);
  await run(S, "import cadcraft\ncadcraft.part.sketch('front')");
  const sk = S.s.part.features.find((f) => f.type === 'sketch');
  const before = S.s.part.features.length;
  r = await run(S, "import cadcraft\ncadcraft.part.face('Extrude1.side:L9')");
  ok(!r.ok && /There is no face "Extrude1.side:L9"/.test(r.error.message) && /Extrude1.side:L1/.test(r.error.message), 'a wrong name lists the right ones', r.error);
  ok(S.s.part.features.length === before && !!sk, 'refused, nothing added');

  // the same edge after the sketch changes size, and the long body name through save, reopen, STEP out and in
  const NAME = await D('public_html/assets/apps/partcraft/dev/topo-names.js');
  const BD = await D('public_html/assets/apps/partcraft/dev/bodies.js');
  const SN = await D('public_html/assets/apps/partcraft/dev/step-names.js');
  const part = JSON.parse(JSON.stringify(S.s.part));
  const PT = await D('public_html/assets/apps/partcraft/dev/part.js');
  const big = PT.readPart(part);
  const rect = big.features[0].sketch.entities.filter((e) => e.type === 'point');
  for (const p of rect) p.x *= 2;
  const file = path.join(W, 'box.partcraft.json');
  const writeAndName = (p) => { fs.writeFileSync(file, PT.toJSON(p)); return JSON.parse(cli('names', file, '--json').stdout || '{}'); };
  const small = writeAndName(S.s.part), wide = writeAndName(big);
  const filletEdges = (d) => (d.edges || []).filter((e) => e.faces.some((f) => /^Fillet1\./.test(f))).map((e) => e.name).sort();
  ok(small.ok && filletEdges(small).some((n) => n.includes('Extrude1.end')) && filletEdges(small).some((n) => n.includes('Extrude1.side:L1')), 'partcraft names lists the fillet between the two named faces', small.error || filletEdges(small));
  ok(wide.ok && JSON.stringify(filletEdges(wide)) === JSON.stringify(filletEdges(small)) && !wide.failing.length, 'a wider sketch, rebuilt: still that edge', filletEdges(wide));
  ok(small.parts[0].name === 'T' && small.bodies.length === 1, 'parts and bodies');

  // two bodies, one with a 300-character name
  const T2 = session();
  await run(T2, box.replace("s.dim('distance', 'e.bottom', equation='w') if False else None\n", '') + "s2 = part.sketch('top')\ns2.circle([80, 0], 10)\ns2.finish()\npart.add('extrude', sketch=s2.name, depth=5)\n");
  const two = T2.s.part;
  const facesBefore = writeAndName(two);
  const long = ('Mounting boss for the left hand drive bracket, Ø20 "rev B" ').repeat(6).slice(0, 300).replace(/ $/, '.');
  const ids = facesBefore.bodies.map((b) => b.id);
  BD.setBodyName(two, ids[1], long);
  ok(long.length === 300 && two.bodyInfo[ids[1]].name === long, 'a 300-character body name is kept whole', two.bodyInfo);
  const reopened = PT.readPart(PT.toJSON(two));
  ok(reopened.bodyInfo?.[ids[1]]?.name === long, 'after save and reopen');
  const named = writeAndName(reopened);
  ok(named.bodies[1].name === long && JSON.stringify(named.faces.map((f) => f.name)) === JSON.stringify(facesBefore.faces.map((f) => f.name)), 'names lists it whole; face names unchanged');
  const step = path.join(W, 'two.step');
  const out = cli('build', file, '--out', step);
  const text = out.status === 0 ? fs.readFileSync(step, 'utf8') : '';
  const solids = SN.stepSolids(text);
  ok(solids.length === 2 && solids.filter((x) => x.name === long).length === 1, 'STEP out: the name is on one solid, whole', out.stderr || solids.map((x) => x.name));
  const inPart = PT.newPart('In');
  PT.addFeature(inPart, 'import', { file: 'two.step', step: text, up: 'z' });
  const inFile = path.join(W, 'in.partcraft.json');
  fs.writeFileSync(inFile, PT.toJSON(inPart));
  const B = await D('public_html/assets/apps/partcraft/dev/brep.js');
  const { default: init } = await import(pathToFileURL(path.join(ROOT, 'public_html/assets/vendor/replicad-opencascadejs/current/replicad_single.js')).href);
  const oc = await init({ print: () => {}, printErr: () => {} });
  const rebuilt = B.regenerateBrep(inPart, oc);
  const given = SN.applyStepNames(inPart, rebuilt, text);
  const own = Object.entries(inPart.bodyInfo || {});
  ok(given.length === 1 && own.length === 1 && own[0][1].name === long, 'STEP in: the body is named again, whole', { given: given.length, own: own.map((x) => [x[0], x[1].name?.length]) });
  const big1 = rebuilt.bodies.find((b) => b.id !== own[0]?.[0]);
  ok(!!big1, 'the other body keeps its own automatic name');
  // an assembly: placed parts by name, in Python and on the command line
  const AS = await D('public_html/assets/apps/partcraft/dev/assembly.js');
  const LOOK = await D('public_html/assets/apps/partcraft/dev/look-tools.js');
  const asm = AS.newAssembly('Pair');
  const first = AS.insertPart(asm, S.s.part);
  first.name = 'Bracket left';
  AS.insertPart(asm, S.s.part, { pid: first.part }).name = 'Bracket right';
  const asmFile = path.join(W, 'pair.partcraft-asm.json');
  fs.writeFileSync(asmFile, JSON.stringify(asm));
  const listed = JSON.parse(cli('names', asmFile, '--json').stdout || '{}');
  ok(listed.ok && listed.parts.map((p) => p.name).join() === 'Bracket left,Bracket right' && listed.definitions.length === 1 && listed.definitions[0].faces.some((f) => f.name === 'Extrude1.end'), 'partcraft names lists an assembly: parts, and each definition\'s faces', listed.error || listed.parts);
  const defs = [{ name: 'assembly_describe', group: 'read', description: 'x', inputSchema: { type: 'object', properties: { offset: { type: 'integer' }, limit: { type: 'integer' } } }, run: async (a) => LOOK.describeAssembly(AS.readAssembly(JSON.stringify(asm)), null, a) }];
  const host = makeToolHost({ app: 'PartCraft', list: () => defs, call: (n, a) => defs[0].run(a), extras: [PART_PY], step: (l, fn) => fn() });
  const got = await run({ host }, "import cadcraft\nprint(cadcraft.assembly.part('Bracket right')['name'], cadcraft.part.part('Bracket left')['name'])\ncadcraft.assembly.part('No such')");
  ok(/^Bracket right Bracket left\n/.test(got.out) && !got.ok && /no part "No such"/.test(got.error.message), 'part by name in an assembly; a wrong name says so', got.out + (got.error ? got.error.message : ''));
  ok(SN.fromStepString(SN.stepString(long + ' \\ \'é')) === long + ' \\ \'é', 'STEP string escaping round trip');
  ok(NAME.namer(S.s.part)('f2.side:e99@f9#1') === 'Extrude1.side:e99@f9#1', 'unknown ids stay as they are');
  fs.rmSync(W, { recursive: true, force: true });
}

console.log('\n' + pass + ' passed, ' + fail + ' failed.');
process.exit(fail ? 1 : 0);
