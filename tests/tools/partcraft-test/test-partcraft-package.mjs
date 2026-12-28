// MW.1613: @getcadcraft/partcraft packed, installed into an empty folder outside the repository and used from a ten-line program.
// Node only; run: node tools/partcraft-test/test-partcraft-package.mjs   (PKG_DIR=<folder> keeps the install for the browser test)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const CLI = path.join(ROOT, 'tools/partcraft-cli/partcraft.mjs');
const keep = process.env.PKG_DIR;
const dir = keep ? path.resolve(keep) : fs.mkdtempSync(path.join(os.tmpdir(), 'mw1613-pkg-'));
fs.mkdirSync(dir, { recursive: true });
const at = (f) => path.join(dir, f);
let n = 0;
const ok = (what) => { n++; console.log('ok', n, what); };
const node = (args, cwd = dir) => execFileSync('node', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

// pack and install
const out = node([path.join(ROOT, 'tools/partcraft-cli/package/pack.mjs'), '--out', at('build/pkg')], ROOT);
console.log(out.trim());
const tgz = fs.readdirSync(at('build')).find((f) => f.endsWith('.tgz'));
fs.writeFileSync(at('package.json'), '{ "name": "try", "version": "1.0.0", "type": "module" }\n');
execFileSync('npm', ['install', '--no-audit', '--no-fund', '--offline', at('build/' + tgz)], { cwd: dir, stdio: 'ignore' });
assert.ok(fs.existsSync(at('node_modules/@getcadcraft/partcraft/lib/api.js')));
ok('packed and installed from the .tgz into an empty folder');

// the test part: the block, the hole, its pattern and a fillet
fs.writeFileSync(at('make.ts'), `
const base = part.sketch('top', { name: 'BaseSketch' }).rect(0, 0, 60, 40, { name: 'r' });
const block = part.extrude(base, 20, { name: 'Block' });
const hs = part.sketch({ on: block, face: 'end' }, { name: 'HoleSketch' }).circle(10, 20, 3, { name: 'h' }).dim('diameter', ['h'], 6);
const hole = part.extrude(hs, 20, { op: 'cut', end: 'through', name: 'Hole' });
part.pattern(hole, { step: [20, 0], count: 3, name: 'HolePattern' });
part.fillet({ where: 'vertical', radius: 2, name: 'Round' });
`);
node([CLI, 'run', at('make.ts'), '--out', at('block.partcraft.json'), '--no-check']);

fs.writeFileSync(at('ten.mjs'), `import fs from 'node:fs';
import { openPart } from '@getcadcraft/partcraft';
const part = await openPart(fs.readFileSync('block.partcraft.json'));
part.step('Block', 'extrude').set({ depth: 30 });
part.step('HoleSketch').sketch((s) => s.dim('h', 8));
part.step('HolePattern').remove();
const built = await part.build();
fs.writeFileSync('block.step', await part.export('step'));
fs.writeFileSync('changed.partcraft.json', part.toJSON());
console.log(JSON.stringify(built));
`);
const built = JSON.parse(node([at('ten.mjs')]));
// 60 x 40 x 30, one hole of 8 through, four rounded upright edges r2
const want = 72000 - Math.PI * 16 * 30 - 4 * (1 - Math.PI / 4) * 4 * 30;
assert.ok(Math.abs(built.volume - want) / want < 0.001, `volume ${built.volume} is not ${want}`);
assert.equal(built.kernel, 'exact');
assert.deepEqual(built.errors, []);
assert.equal(built.bodies.length, 1);
fs.writeFileSync(at('volume.txt'), String(built.volume));
ok(`the ten-line program changed a step and built: ${built.volume.toFixed(3)} mm³`);

// the STEP opens again with `partcraft report` and measures the same
const rep = JSON.parse(node([CLI, 'report', at('block.step'), '--json']));
assert.equal(rep.ok, true);
assert.equal(rep.report.check.closed, 1);
assert.equal(rep.report.check.openEdges, 0);
const { openAny } = await import('../partcraft-cli/open-any.mjs');
const { measures } = await import('../partcraft-cli/report.mjs');
const DEV = pathToFileURL(path.join(ROOT, 'public_html/assets/apps/partcraft/dev') + '/').href;
const got = await openAny(at('block.step'), { DEV, VENDOR: path.join(ROOT, 'public_html/assets/vendor'), t: (k) => k });
const vol = Math.abs(measures(got.mesh.fixed).signedVolume);
assert.ok(Math.abs(vol - built.volume) / built.volume < 0.002, `STEP measures ${vol}, built ${built.volume}`);
ok(`the STEP opens with partcraft report (closed) and measures ${vol.toFixed(1)} mm³`);

// refusals, runScript, the other formats and a new part
fs.writeFileSync(at('more.mjs'), `import fs from 'node:fs';
import assert from 'node:assert/strict';
import { openPart, newPart, runScript, PartError } from '@getcadcraft/partcraft';
const bytes = fs.readFileSync('block.partcraft.json');
const part = await openPart(bytes);
const before = part.toJSON();
part.step('Block').rename('Plate');
part.step('BaseSketch').remove();
await assert.rejects(part.apply(), (e) => e instanceof PartError && /needed by/.test(e.message));
assert.equal(part.toJSON(), before);
assert.throws(() => part.step('Nothing'), /there is no step "Nothing"/);
const h = part.step('Block'); h.set({ depth: 25 }); assert.throws(() => part.toJSON(), /waiting/); await part.apply();
h.rename('Slab'); await part.apply(); assert.ok(part.toJSON().includes('"Slab"'));
const r = await runScript("part.step('Slab').set({ depth: 10 });\\nprint(part.steps().length);", { part });
assert.deepEqual([r.ok, r.output, r.count], [true, '6\\n', 1]);
const bad = await runScript("part.step('Slab').set({ depth: -1 });", { part });
assert.equal(bad.ok, false);
assert.equal(bad.error.line, 1);
const unmet = await runScript("part.step('Slab').set({ depth: 12 });\\npart.expect.size('y', 900, 901);", { part });   // MW.1686
assert.ok(!unmet.ok && /size y/.test(unmet.error.message), JSON.stringify(unmet));
const met = await runScript("part.expect.bodies(1);", { part });
assert.ok(met.ok, JSON.stringify(met));
for (const f of ['stl', '3mf', 'glb']) assert.ok((await part.export(f)).length > 500, f);
for (const f of ['usdz', 'usda', 'usdc']) assert.ok((await part.export(f)).length > 500, f);   // MW.1695
assert.match(new TextDecoder().decode(await part.export('usda')), /upAxis = "Z"/);
assert.match(new TextDecoder().decode(await part.export('usda', { up: 'y' })), /upAxis = "Y"/);
await assert.rejects(part.export('stl', { up: 'y' }), /up is/);
const p = await newPart('Plate');
const s = p.sketch('top').rect(0, 0, 40, 20);
const plate = p.extrude(s, 5, { name: 'Plate' });
p.param; p.params.add('t', 3);
await p.apply();
plate.set({ depth: 6 });
assert.ok(Math.abs((await p.build({ kernel: 'mesh' })).volume - 4800) < 1);
assert.equal(p.param('t').value, 3);
console.log('done');
`);
assert.equal(node([at('more.mjs')]).trim(), 'done');
ok('refused changes leave the part; handles stay good after apply; runScript; stl, 3mf, glb; a new part');

// index.d.ts compiles a typed example with the vendored compiler and rejects a wrong call
const ts = (await import('../../public_html/assets/vendor/typescript/current/typescript.mjs')).default;
const lib = path.join(ROOT, 'public_html/assets/vendor/typescript/current/lib.script.d.ts');
const check = (src) => {
  fs.writeFileSync(at('use.ts'), src);
  const options = { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, noEmit: true, strict: false, types: [], noLib: true, skipLibCheck: false };
  // the vendored compiler has no Node system of its own: give it the files
  const host = {
    getSourceFile: (f, v) => (fs.existsSync(f) ? ts.createSourceFile(f, fs.readFileSync(f, 'utf8'), v, true) : undefined), getDefaultLibFileName: () => lib, writeFile: () => {},
    getCurrentDirectory: () => dir, getCanonicalFileName: (f) => f, useCaseSensitiveFileNames: () => true, getNewLine: () => '\n',
    fileExists: (f) => fs.existsSync(f), readFile: (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : undefined), directoryExists: (d) => fs.existsSync(d), realpath: (f) => fs.realpathSync(f), getDirectories: () => [],
  };
  const program = ts.createProgram([lib, at('use.ts')], options, host);
  return ts.getPreEmitDiagnostics(program).filter((d) => d.file?.fileName !== lib).map((d) => ts.flattenDiagnosticMessageText(d.messageText, ' '));
};
const good = `import { openPart, PartError } from '@getcadcraft/partcraft';
export async function run(bytes: string): Promise<number> {
  const part = await openPart(bytes);
  part.step('Block', 'extrude').set({ depth: 30 }).rename('Plate');
  part.step('HoleSketch').sketch((s) => { s.dim('D1', 8).remove('h'); });
  part.params.add('wall', 2, { unit: 'mm', min: 1, max: 4 });
  const b = await part.build({ kernel: 'exact' });
  const step: Uint8Array = await part.export('step');
  return b.volume + step.length;
}
`;
assert.deepEqual(check(good), []);
const wrong = check(good.replace('set({ depth: 30 })', 'set({ dpeth: 30 })'));
assert.ok(wrong.some((m) => /dpeth/.test(m)), wrong.join('\n'));
assert.ok(check(good.replace("export('step')", "export('dwg')")).length > 0);
ok('index.d.ts compiles a typed example and rejects a wrong call');

if (!keep) fs.rmSync(dir, { recursive: true, force: true });
console.log(`\n${n} checks passed`);
