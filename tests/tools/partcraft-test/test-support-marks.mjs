#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// MW.1359: support marks on faces and sketch areas, the settings a 3MF keeps, a filament per body. Node only.
import zlib from 'node:zlib';
const A = new URL('../../public_html/assets/apps/partcraft/dev/', import.meta.url).href;
const [SM, S, P3, X, K, F, L, MI, ST, PART] = await Promise.all(['support-marks.js', 'sketch.js', 'print3d.js', 'export.js', 'slicer-keep.js', 'print-filaments.js', 'print-lists.js', 'meshimport.js', 'addons/print3d/printstage/ps-settings.js', 'part.js'].map((f) => import(A + f)));
let n = 0, bad = 0;
const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL', m); } };

function unzip(bytes) {
  const b = Buffer.from(bytes), out = {};
  for (let at = 0; b.readUInt32LE(at) === 0x04034b50;) {
    const method = b.readUInt16LE(at + 8), size = b.readUInt32LE(at + 18), nl = b.readUInt16LE(at + 26), el = b.readUInt16LE(at + 28);
    const name = b.toString('utf8', at + 30, at + 30 + nl), data = b.subarray(at + 30 + nl + el, at + 30 + nl + el + size);
    out[name] = (method ? zlib.inflateRawSync(data) : data).toString('utf8'); at += 30 + nl + el + size;
  }
  return out;
}
/** A closed box [0..w]×[0..h]×[0..d] (Y up), two triangles a face, faces: bottom, top, front, back, left, right. */
function box(w, h, d, dx = 0) {
  const v = [[0, 0, 0], [w, 0, 0], [w, 0, -d], [0, 0, -d], [0, h, 0], [w, h, 0], [w, h, -d], [0, h, -d]].map((p) => [p[0] + dx, p[1], p[2]]);
  const q = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [3, 0, 4, 7], [1, 2, 6, 5]];
  const idx = [], tf = [];
  q.forEach(([a, b, c, e], f) => { idx.push(a, b, c, a, c, e); tf.push(f, f); });
  const names = ['bottom', 'top', 'front', 'back', 'left', 'right'];
  const faces = q.map((x, f) => ({ name: 'f1.' + names[f], at: [0, 1, 2].map((k) => x.reduce((s, i) => s + v[i][k], 0) / 4) }));
  return { mesh: { positions: Float64Array.from(v.flat()), indices: Uint32Array.from(idx), triFace: Int32Array.from(tf) }, faces };
}
const closed = (m) => { const r = P3.printCheck(P3.meshFromTriangles(Array.from({ length: m.indices.length / 3 }, (_, t) => ({ p: [0, 1, 2].map((k) => Array.from(m.positions.slice(3 * m.indices[3 * t + k], 3 * m.indices[3 * t + k] + 3))) }))), { bed: null }); return r.open === 0 && r.nonManifold === 0 && r.flipped === 0; };
const area = (m, pick) => { let a = 0; for (let t = 0; t < m.indices.length / 3; t++) if (pick(t)) { const p = [0, 1, 2].map((k) => Array.from(m.positions.slice(3 * m.indices[3 * t + k], 3 * m.indices[3 * t + k] + 3))); const u = p[1].map((v, i) => v - p[0][i]), w = p[2].map((v, i) => v - p[0][i]); a += Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2; } return a; };

// ---- face marks
const B = box(40, 10, 30);
let marks = SM.addFaceMarks([], B.faces, [0], 'enforce');
marks = SM.addFaceMarks(marks, B.faces, [1], 'block');
ok(marks.length === 2 && marks[0].id !== marks[1].id, 'two marks');
ok(SM.addFaceMarks(marks, B.faces, [1], 'enforce').length === 2, 'a face marked again takes the new mode');
ok(JSON.stringify(SM.cleanSupportMarks(JSON.parse(JSON.stringify(marks)))) === JSON.stringify(marks), 'clean keeps them');
ok(SM.cleanSupportMarks([{ mode: 'x', on: {} }, null, { mode: 'block', on: { kind: 'face', ref: {} } }]).length === 0, 'junk dropped');
const got = SM.markedMesh(marks, { mesh: B.mesh, faces: B.faces });
ok(got.mesh === B.mesh && got.support.filter((s) => s === 'enforce').length === 2 && got.support.filter((s) => s === 'block').length === 2 && !got.missing.length, 'exactly the triangles of the two faces');
// the face follows by name after the box grows; a lost face is flagged, not dropped
const B2 = box(60, 14, 30);
ok(SM.markedMesh(marks, { mesh: B2.mesh, faces: B2.faces }).support.map((s, t) => (s ? B2.mesh.triFace[t] + s : '')).filter(Boolean).join() === '0enforce,0enforce,1block,1block', 'marks follow the faces');
ok(SM.markedMesh(marks, { mesh: B2.mesh, faces: B2.faces.map((f, i) => (i === 1 ? { ...f, name: 'gone' } : f)) }).missing.length === 1, 'a lost face is flagged');

// ---- the two writers
const attr = /slic3rpe:custom_supports="(\d)" paint_supports="(\d)"/g;
const counts = (xml) => [...xml.matchAll(attr)].reduce((o, m) => { ok(m[1] === m[2], 'both forms agree'); o[m[1]] = (o[m[1]] || 0) + 1; return o; }, {});
const plain = unzip(X.threeMf(B.mesh, 'p', { marks: { mesh: got.mesh, support: got.support } }))['3D/3dmodel.model'];
ok(JSON.stringify(counts(plain)) === '{"4":2,"8":2}' && plain.includes('xmlns:slic3rpe="http://schemas.slic3r.org/3mf/2017/06"'), 'Export > 3MF: ' + JSON.stringify(counts(plain)));
ok(!unzip(X.threeMf(B.mesh, 'p'))['3D/3dmodel.model'].includes('slic3rpe'), 'no marks, no namespace');
const stage = unzip(P3.threeMF(B.mesh, { supports: SM.supportLists(got.support) }))['3D/3dmodel.model'];
ok(JSON.stringify(counts(stage)) === '{"4":2,"8":2}' && stage.includes('xmlns:slic3rpe'), 'stage writer: ' + JSON.stringify(counts(stage)));

// ---- a sketch circle over the top face
const sk = S.newSketch(), c = S.addPoint(sk, 15, 12);
S.addCircle(sk, typeof c === 'string' ? c : c.id, 6);
const { BASE_PLANES } = await import(A + 'vec.js');
const frame = { ...BASE_PLANES.top, o: [0, 10, 0] };   // the shape the kernels give a sketch plane
const regs = SM.regionsOf(sk);
ok(regs.length === 1, 'one closed area: ' + regs.length);
const am = SM.addSketchMark([], 'f2', 0, '', 'enforce');
const cut = SM.markedMesh(am, { mesh: B.mesh, faces: B.faces, sketchOf: () => ({ sketch: sk, frame }) });
const patch = area(cut.mesh, (t) => cut.support[t] === 'enforce'), want = Math.PI * 36;
ok(Math.abs(patch - want) / want < 0.02, 'round patch area ' + patch.toFixed(2) + ' of ' + want.toFixed(2));
ok(cut.support.every((s, t) => !s || cut.mesh.triFace[t] === 1), 'only the top face (the one that faces the sketch)');
ok(closed(cut.mesh), 'still closed after cutting (' + cut.mesh.indices.length / 3 + ' triangles)');
ok(Math.abs(area(cut.mesh, () => true) - area(B.mesh, () => true)) < 0.05, 'same surface');
// a ring: a circle with a hole in it
S.addCircle(sk, typeof c === 'string' ? c : c.id, 3);
const ring = SM.markedMesh(am, { mesh: B.mesh, faces: B.faces, sketchOf: () => ({ sketch: sk, frame }) });
ok(Math.abs(area(ring.mesh, (t) => ring.support[t]) - Math.PI * 27) / (Math.PI * 27) < 0.02 && closed(ring.mesh), 'a ring area');
// an area that runs over the face's edge stays closed
const sk2 = S.newSketch(), c2 = S.addPoint(sk2, 0, 0);
S.addCircle(sk2, typeof c2 === 'string' ? c2 : c2.id, 8);
const corner = SM.markedMesh(am, { mesh: B.mesh, faces: B.faces, sketchOf: () => ({ sketch: sk2, frame }) });
ok(closed(corner.mesh) && Math.abs(area(corner.mesh, (t) => corner.support[t]) - Math.PI * 16) / (Math.PI * 16) < 0.02, 'a quarter circle at a corner');

// ---- the part file keeps them
const part = PART.newPart('t');
part.supportMarks = marks; part.supportOnlyMarked = true;
part.print3mfKept = { from: 'a.3mf', files: [{ name: 'Metadata/x.config', text: 'a = 1\n' }], touched: ['layer'] };
part.printChoice = { more: [['my_key', 'v']] };
const back = PART.readPart(PART.toJSON(part));
const b = back.part || back;
ok(JSON.stringify([b.supportMarks, b.supportOnlyMarked, b.print3mfKept, b.printChoice]) === JSON.stringify([part.supportMarks, true, part.print3mfKept, part.printChoice]), 'save and reopen: ' + JSON.stringify(b.print3mfKept));

// ---- a slicer's settings are kept
const theirs = { layer_height: '0.12', wall_loops: '3', enable_support: '0' };
for (let i = 0; i < 20; i++) theirs['unknown_' + i] = i % 2 ? ['x', 'y'] : 'v ' + i + ' é';
for (const k of ['top_shell_layers', 'bottom_shell_layers', 'brim_width', 'skirt_loops', 'travel_speed', 'line_width', 'seam_position']) theirs[k] = '7';
const jsonText = JSON.stringify(theirs, null, 4), iniText = '; generated elsewhere\n; layer_height = 0.12\n; my_custom_line = keep  me\n';
const source = P3.zipStored([{ name: '[Content_Types].xml', data: '<Types/>' }, { name: '_rels/.rels', data: '<Relationships/>' }, { name: '3D/3dmodel.model', data: unzip(P3.threeMF(B.mesh))['3D/3dmodel.model'] },
  { name: 'Metadata/project_settings.config', data: jsonText }, { name: 'Metadata/Slic3r_PE.config', data: iniText }, { name: 'Metadata/thumbnail.png', data: 'png' }]);
const read = await MI.read3mf(source);
ok(read.kept?.length === 2 && read.notes.some((x) => x.key === 'mesh.note.3mf_left'), 'two parts kept, the picture named');
const kept = K.cleanKept({ from: 'a.3mf', files: read.kept });
ok(K.countOf(kept).files === 2 && K.countOf(kept).values === 30 + 2, 'N files, M values: ' + JSON.stringify(K.countOf(kept)));
const ours = ST.settingsParts({ printer: 'medium', layer: 0.24 });
const out = K.mergeParts(ours, { ...kept, touched: ['layer'] }, {}).parts;
const pj = out.find((p) => p.name === K.JSONC).data, ini = out.find((p) => p.name === K.INI).data;
ok(JSON.parse(pj).layer_height === '0.24' && JSON.parse(pj).wall_loops === '3', 'the changed layer height is ours, the rest theirs');
const lines = jsonText.split('\n').slice(1, -1).filter((l) => !/"layer_height"/.test(l));
ok(lines.every((l) => pj.includes(l.replace(/,$/, ''))), 'their other lines byte for byte');
ok(ini.includes('; my_custom_line = keep  me\n') && ini.includes('; layer_height = 0.24\n') && ini.startsWith('; generated elsewhere\n'), 'the custom line stays, layer height is ours');
const again = K.mergeParts(ST.settingsParts({ printer: 'medium' }), K.cleanKept({ from: 'a', files: out.filter((p) => kept.files.some((f) => f.name === p.name)).map((p) => ({ name: p.name, text: p.data })) }), {}).parts;
ok(again.find((p) => p.name === K.JSONC).data === pj && again.find((p) => p.name === K.INI).data === ini, 'a second round gives the same bytes');
ok(K.mergeParts(ours, kept, { lines: [['unknown_0', 'mine']] }).parts.find((p) => p.name === K.JSONC).data.includes('"unknown_0": "mine"'), 'a line of your own wins');
const only = K.mergeParts(ST.settingsParts({ printer: 'medium' }), null, { only: true }).parts;
ok(/support_material = 1\n/.test(only.find((p) => p.name === K.INI).data) && /support_material_auto = 0\n/.test(only.find((p) => p.name === K.INI).data) && JSON.parse(only.find((p) => p.name === K.JSONC).data).support_type === 'normal(manual)', 'supports only where marked');
const obj = { name: 'Metadata/model_settings.config', text: '<config>\n <object id="7">\n  <metadata key="extruder" value="2"/>\n </object>\n</config>\n' };
ok(K.mergeParts([], { files: [obj] }, { objects: [2] }).parts[0].data.includes('<object id="2">'), 'object settings kept when the count matches');
ok(K.mergeParts([], { files: [obj] }, { objects: [2, 3] }).dropped.length === 1, 'else left out and said');

// ---- a filament per body
const mat = (name, kind, preset) => L.cleanMaterial({ name, kind, density: 1200, ...(preset ? { preset } : {}) });
const pla = mat('PLA', 'PLA'), petg = mat('PETG', 'PETG'), tpu = mat('TPU', 'TPU', { orca: 'My TPU', prusa: 'My TPU P' });
const none = (k) => new Array(k).fill(null);
const plan = F.filamentList([{ material: pla, colors: none(12) }, { material: petg, colors: none(12) }, { material: tpu, colors: none(12) }], {});
ok(plan.objects.join() === '0,1,2' && plan.list.map((f) => f.preset.orca).join() === 'Generic PLA,Generic PETG,My TPU', 'three filaments: ' + plan.list.map((f) => f.preset.orca));
ok(F.filamentList([{ material: pla, colors: none(3) }, { material: pla, colors: none(3) }], {}).objects.join() === '0,0', 'two bodies of one material share one');
const paint = [...none(10), '#ff0000', '#ff0000'];
const p2 = F.filamentList([{ material: pla, colors: paint }, { material: petg, colors: paint }], { numbers: { '#ff0000': 1 } });
const slotsUsed = new Set(p2.tris.flatMap((t) => [...t]));
ok(p2.list.length === 4 && slotsUsed.size === 4 && p2.tris.every((t, b) => [...t].every((s, i) => (p2.list[s].color || null) === paint[i] && p2.list[s].material === (b ? petg : pla))), 'painted colors: own slots, every triangle maps to its color and material');
const three = [box(10, 10, 10), box(10, 10, 10, 20), box(10, 10, 10, 40)];
const keys = F.filamentKeys(plan.list, { printer: { name: 'My printer' }, nozzle: 0.4 });
const zip = unzip(P3.threeMF(null, { objects: three.map((q, i) => ({ name: 'b' + i, mesh: q.mesh })), slots: { list: plan.list.map((f) => ({ color: f.color, name: f.preset.orca })), objects: plan.objects, tris: plan.tris },
  extra: ST.settingsParts({ printer: 'medium' }), finish: (parts, ids) => K.mergeParts(parts, null, { force: keys, objects: ids }).parts }));
const json = JSON.parse(zip[K.JSONC]);
ok(json.filament_settings_id.join() === 'Generic PLA,Generic PETG,My TPU' && json.filament_type.join() === 'PLA,PETG,TPU' && json.filament_colour.length === 3 && json.printer_model === 'My printer' && json.nozzle_diameter[0] === '0.4', 'project settings: ' + json.filament_settings_id);
ok(zip[K.INI].includes('; filament_settings_id = "Generic PLA";"Generic PETG";"My TPU P"\n') && zip[K.INI].includes('; filament_type = PLA;PETG;TPU\n'), 'ini lists');
const extr = (xml) => [...xml.matchAll(/<object id="(\d+)"[^>]*>\s*<metadata[^>]*key="name"[^>]*\/>\s*<metadata[^>]*key="extruder" value="(\d+)"/g)].map((m) => m[1] + ':' + m[2]).join();
ok(extr(zip['Metadata/model_settings.config']) === '2:1,3:2,4:3' && extr(zip['Metadata/Slic3r_PE_model.config']) === '2:1,3:2,4:3', 'object extruders: ' + extr(zip['Metadata/model_settings.config']));
ok((zip['3D/3dmodel.model'].match(/<base /g) || []).length === 3 && (zip['3D/3dmodel.model'].match(/<object /g) || []).length === 3, 'three bases, three objects');
// with a stronger region: one object of parts, each with its filament
for (const family of ['orca', 'prusa']) {
  const z = unzip(P3.threeMF(null, { objects: three.map((q, i) => ({ name: 'b' + i, mesh: q.mesh })), slots: { list: plan.list.map((f) => ({ color: f.color, name: f.preset.orca })), objects: plan.objects, tris: plan.tris }, supports: [{ object: 1, mode: 'block', tris: [0, 1] }], modifiers: { family, list: [{ mesh: box(2, 2, 2).mesh, walls: 6, infill: 60 }] } }));
  const cfg = z[family === 'orca' ? 'Metadata/model_settings.config' : 'Metadata/Slic3r_PE_model.config'];
  ok([1, 2, 3].every((v) => cfg.includes('key="extruder" value="' + v + '"')) && (z['3D/3dmodel.model'].match(/paint_supports="8"/g) || []).length === 2, family + ': parts carry filaments, marks stay on their triangles');
}
console.log(`${n - bad}/${n} passed`);
process.exit(bad ? 1 : 0);
