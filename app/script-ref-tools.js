/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions, signatures, guide texts and results are read by the assistant program, not shown to the person (AGENTS-SPEC §5). */
/**
 * script-ref-tools.js — the script library as something an assistant can read (DOM-free: page, headless tools and Node tests).
 *   referenceEntries()  → [{ name, group, line }] taken from the library registry at run time (cs-runtime.js builtinList), then the
 *                         methods on `part` of the Python add-on (addons/python/partpy.js), read from their own docstrings.
 *   referenceLines()    → the lines alone: what the Script workspace's "Save function reference" writes, one function per line.
 *   SCRIPT_GUIDES       → short technique guides, each with a script that runs with script_run.
 *   SCRIPT_REF_TOOL_DEFS: [{ name, group: 'read', title, description, inputSchema, exec(ctx, args) }]
 * A short meaning is in the app's language (the registry's help text); signatures are code.
 */

const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const oneLine = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const MAX_LINE = 320, MAX_CHARS = 36000;   // one answer stays well under the 64 KB a tool result may be
const clip = (s) => (s.length > MAX_LINE ? s.slice(0, MAX_LINE - 1) + '…' : s);

/** The registry's signature when it names the function, else name(arguments), else the bare name. */
export function signatureOf(name, args) {
  const a = oneLine(args);
  if (!a) return name;
  return new RegExp('(^|[^A-Za-z0-9_])' + name + '($|[^A-Za-z0-9_])').test(a) ? a : `${name}(${a})`;
}

/** The methods of cadcraft.part and of its sketch builder, from the Python source's own def lines and docstrings. */
export function partMethods(source) {
  const out = [], first = (doc) => { const d = oneLine(doc); const m = /^.*?[.?!](?=\s|$)/.exec(d); return m ? m[0] : d; };
  const exported = new Set([...source.matchAll(/^part\.(\w+) = \1\s*$/gm)].map((m) => m[1]));
  for (const m of source.matchAll(/^def (\w+)\((.*)\):\n\s+"""([\s\S]*?)"""/gm)) {
    if (exported.has(m[1])) out.push({ name: 'part.' + m[1], sig: `part.${m[1]}(${m[2]})`, doc: first(m[3]) });
  }
  for (const m of source.matchAll(/^ {4}def ([a-z]\w*)\(self(?:, )?(.*)\):\n\s+"""([\s\S]*?)"""/gm)) {
    out.push({ name: 'part.sketch.' + m[1], sig: `part.sketch(plane).${m[1]}(${m[2]})`, doc: first(m[3]) });
  }
  return out;
}

/** MW.1686: the checks a TypeScript program states itself (cs-ts-types.js PartExpect). */
export const EXPECT_LINES = [
  ['part.expect.bodies', 'part.expect.bodies(count)', 'the part has exactly this many bodies, measured after the steps are built (program_run, Script workspace).'],
  ['part.expect.volume', 'part.expect.volume(min, max, bodyName?)', 'the volume in mm³ of the part, or of the named body, is in the range.'],
  ['part.expect.size', "part.expect.size('x' | 'y' | 'z', min, max, bodyName?)", 'the box size in mm along that axis (model Y is up) is in the range.'],
  ['part.expect.noFailedStep', 'part.expect.noFailedStep()', 'no step of the history fails to build.'],
  ['part.expect.parameter', 'part.expect.parameter(name, min, max)', 'the value of the parameter is in the range.'],
];
export async function referenceEntries() {
  const CS = await import('./cs-all.js');
  const entries = CS.builtinList().map((b) => ({ name: b.name, group: b.module, line: clip(`${signatureOf(b.name, b.args)} — ${oneLine(b.doc) || b.name}`) }));
  try {
    const { PART_PY } = await import('./addons/python/partpy.js');
    for (const m of partMethods(PART_PY)) entries.push({ name: m.name, group: 'part', line: clip(`${m.sig} — Python: ${m.doc}`) });
  } catch { /* a build without the Python add-on has no `part` methods */ }
  for (const [name, sig, doc] of EXPECT_LINES) entries.push({ name, group: 'expect', line: clip(`${sig} — TypeScript: ${doc}`) });   // MW.1686
  return entries;
}
export const referenceLines = async () => (await referenceEntries()).map((e) => e.line);

// ------------------------------------------------------------------ guides

export const SCRIPT_GUIDES = [
  { name: 'profile-and-extrude', title: 'Profile and extrude', language: 'craft',
    text: 'Write the outline as a list of corners in order, take its area by the shoelace rule, and build the solid as field shapes (field_box, field_cylinder …) joined with field_union; to_body turns it into a mesh and show draws it. Area × height is the check on the volume. nd_polyline with nd_extrude makes the side walls alone, as a surface.',
    script: `% An L profile, 8 mm tall. Corners in order, mm.
pts = [0 0; 40 0; 40 10; 10 10; 10 30; 0 30];
h = 8;
x = pts(:, 1); y = pts(:, 2);
area = abs(sum(x .* circshift(y, -1) - circshift(x, -1) .* y)) / 2;
% The solid: the L as two blocks joined. field_box(center, half_sizes)
leg1 = field_box([20 5 h/2], [20 5 h/2]);
leg2 = field_box([5 15 h/2], [5 15 h/2]);
body = field_union(leg1, leg2);
m = to_body(body, 0.5);
show(m, 'name', 'L profile')
fprintf('profile area %g mm^2, area x height %g mm^3, solid volume %.0f mm^3\\n', area, area * h, field_volume(body, 0.5));
` },
  { name: 'patterns', title: 'Patterns', language: 'craft',
    text: 'Make one shape, then place copies with meshMove inside a for loop: a linear pattern steps a fixed distance, a circular one turns an angle of 2*pi/n about a center. Keep the count and spacing in variables so one edit changes all copies.',
    script: `% A plate with a row of pins (linear) and a ring of pins (circular).
plate = meshBox(80, 60, 4, [-40 -30 0]);
show(plate, 'name', 'plate')
pin = meshCylinder(3, 10, 32);
for k = 0:3
  show(meshMove(pin, -24 + 16 * k, -20, 4), 'name', sprintf('row %d', k + 1))
end
n = 6; R = 12;
for k = 0:n-1
  a = 2 * pi * k / n;
  show(meshMove(pin, R * cos(a), 6 + R * sin(a), 4), 'name', sprintf('ring %d', k + 1))
end
fprintf('%d pins, neighbors on the ring %.3f mm apart\\n', 4 + n, 2 * R * sin(pi / n));
` },
  { name: 'holes-and-rounds', title: 'Holes and rounds', language: 'craft',
    text: 'A hole is a cylinder taken away with field_subtract (make it longer than the wall so both faces open). The third argument of field_box rounds its edges; field_blend joins two shapes with a fillet of the size you give. These are voxel-based: a smaller voxel size in to_body is sharper and slower.',
    script: `% A rounded block, two through holes, and a boss joined with a fillet.
block = field_box([0 0 5], [30 20 5], 3);
h1 = field_cylinder([-18 0 -2], [-18 0 12], 4);
h2 = field_cylinder([18 0 -2], [18 0 12], 4);
drilled = field_subtract(block, h1, h2);
boss = field_cylinder([0 0 8], [0 0 18], 7);
solid = field_blend(drilled, boss, 2, 'union');
m = to_body(solid, 0.6);
show(m, 'name', 'drilled block')
fprintf('volume %.0f mm^3, the two holes removed %.0f mm^3\\n', field_volume(solid, 0.6), field_volume(block, 0.6) - field_volume(drilled, 0.6));
` },
  { name: 'one-program', title: 'One program instead of many calls', language: 'ts',
    text: 'Send one program with program_run when the steps follow from each other or from sums: loops, spacing worked out in the program, several steps at once. Use single calls (sketch_add, feature_add) to add one step or to look around first. The report has ok, undone, printed, value, errors (with line and column), checks, steps, bodies and step_errors. State what must be true with part.expect.bodies, volume, size, noFailedStep and parameter: one failed check keeps nothing. preview: true builds, reports and takes it back. Limits: 200 steps and time_limit_s (60 by default, at most 300).',
    script: `// A plate with a row of holes whose spacing is worked out here. Send this with program_run.
const w = 80, d = 30, t = 6, holes = 6;
const sk = part.sketch('top');
sk.rect(0, 0, w, d);
const plate = part.extrude(sk, t, { name: 'Plate' });
const pitch = (w - 12) / (holes - 1);
const at: [number, number][] = [];
for (let i = 0; i < holes; i++) at.push([6 + i * pitch, d / 2]);
part.hole({ on: plate, face: 'end', at, diameter: 5 });
part.expect.bodies(1);
part.expect.volume(13000, 14400);
print('hole spacing', pitch, 'mm');
` },
  { name: 'check-the-result', title: 'Check the result', language: 'craft',
    text: 'Compare what you built with numbers worked out by hand: the size from meshNodes, the volume from field_volume, and use assert so a wrong result stops with a message. part() is the built solid of the open part (it raises an error when the part has no solid yet); part_describe and measure are the tools for exact figures of the part.',
    script: `% Check a result against numbers worked out by hand, then look at the open part.
r = 10; h = 20;
m = meshCylinder(r, h, 128);
X = meshNodes(m);
sz = max(X) - min(X);
assert(all(abs(sz - [2*r 2*r h]) < 0.05), 'the size is wrong')
v = field_volume(field_cylinder([0 0 0], [0 0 h], r), 0.4);
fprintf('size %.2f x %.2f x %.2f mm, volume %.0f mm^3 (by hand %.0f)\\n', sz, v, pi * r^2 * h);
assert(abs(v - pi * r^2 * h) / (pi * r^2 * h) < 0.02, 'the volume is wrong')
try
  p = meshNodes(meshOf(part()));
  fprintf('open part: %.2f x %.2f x %.2f mm\\n', max(p) - min(p));
catch e
  fprintf('open part not checked: %s\\n', e.message);
end
` },
];

// ------------------------------------------------------------------ tools

export const SCRIPT_REF_TOOL_DEFS = [
  { name: 'script_reference', group: 'read', title: 'The script functions',
    description: 'The functions a script may call, one line each: "signature — short meaning", read from the script library as it is now. The lines are CraftScript (what script_run runs by default; Lua uses the same names, Python calls them as cs.name(…)). Group "part" is different: those are the Python methods of cadcraft.part, for the Python add-on, not for script_run. match keeps the lines that hold the words (any case); group keeps one group (core, linalg, mesh, io, field, eng, nodes, part). A long answer comes in pages: pass next as offset. Changes nothing.',
    inputSchema: obj({ match: { type: 'string', maxLength: 100, description: 'Words to look for in a line, such as cylinder (all of them must be there).' },
      group: { type: 'string', maxLength: 20, description: 'One group of the library.' },
      offset: { type: 'integer', minimum: 0, default: 0, description: 'How many lines to skip, for paging (default 0).' },
      limit: { type: 'integer', minimum: 1, maximum: 1000, default: 200, description: 'Most lines in one answer (default 200).' } }),
    exec: async (ctx, a = {}) => {
      const all = await referenceEntries(), groups = [...new Set(all.map((e) => e.group))];
      if (a.group && !groups.includes(a.group)) throw new Error('No group "' + String(a.group).slice(0, 20) + '". Groups: ' + groups.join(', ') + '.');
      const words = String(a.match || '').toLowerCase().split(/\s+/).filter(Boolean);
      const hits = all.filter((e) => (!a.group || e.group === a.group) && words.every((w) => (e.name + ' ' + e.line).toLowerCase().includes(w)));
      const offset = a.offset || 0, limit = a.limit || 200, page = [];
      for (let i = offset, chars = 0; i < hits.length && page.length < limit; i++) { chars += hits[i].line.length + hits[i].name.length + 16; if (chars > MAX_CHARS && page.length) break; page.push(hits[i]); }
      const end = offset + page.length;
      return { total: hits.length, offset, count: page.length, ...(end < hits.length ? { next: end } : {}), groups, names: page.map((e) => e.name), lines: page.map((e) => e.line) };
    } },
  { name: 'script_guide', group: 'read', title: 'Script technique guides',
    description: 'Short guides for writing a script: profile and extrude, patterns, holes and rounds, one program instead of many calls (program_run), checking the result. With no name it lists them; with a name it returns the advice and a script (CraftScript, or TypeScript for one-program) that runs with script_run. Changes nothing.',
    inputSchema: obj({ name: { type: 'string', maxLength: 60, description: 'The guide, from the list; leave out to list.' } }),
    exec: async (ctx, a = {}) => {
      if (!a.name) return { guides: SCRIPT_GUIDES.map(({ name, title }) => ({ name, title })) };
      const g = SCRIPT_GUIDES.find((x) => x.name === a.name);
      if (!g) throw new Error('No guide "' + String(a.name).slice(0, 60) + '". Guides: ' + SCRIPT_GUIDES.map((x) => x.name).join(', ') + '.');
      return { ...g };
    } },
];
