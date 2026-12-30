#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-combine-opts.mjs — 0.16 MW.1188: Combine's Options (a tolerance, Merge faces of the result, One at a time) on both engines:
 * the standard exact kernel (OpenCascade in Node, brep-bodies.js) and the Exact Solids engine (krn-build.js, no OpenCascade).
 * Volumes and face counts are worked out in the comment beside each check.
 *   node tools/partcraft-test/test-combine-opts.mjs [--verbose]
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = pathToFileURL(path.join(REPO, 'public_html/assets/apps/partcraft/dev/')).href;
const VERBOSE = process.argv.includes('--verbose');

export async function runCombineOptsTests({ ok, section, oc }) {
  await import('./fixtures.mjs');
  const S = await import(DEV + 'sketch.js');
  const P = await import(DEV + 'part.js');
  const BD = await import(DEV + 'bodies.js');
  const B = await import(DEV + 'brep.js');
  const N = await import(DEV + 'nurbs/index.js');
  const KRN = await import(DEV + 'kernel/index.js');
  const { createNurbsEngine } = await import(DEV + 'kernel/engine-nurbs.js');
  const { createSmlibEngine } = await import(DEV + 'kernel-smlib/index.js');
  const { buildExact, freeBuild, clearCheckpoints } = await import(DEV + 'krn-build.js');
  const reg = KRN.createRegistry(); reg.register(createNurbsEngine(N));
  const { modulePath } = await import(pathToFileURL(path.join(REPO, 'tools/kernel-smlib/engine-node.mjs')).href);
  const K = { N, reg, async smlib() { const e = reg.get('smlib') || reg.register(createSmlibEngine({ nurbs: N, load: () => import(pathToFileURL(modulePath).href).then((m) => m.default()) })); if (!e.loaded) await e.load?.(); return e; } };
  const held = [];
  const xk = async (part) => { const r = await buildExact(part, K, { checkpoints: false }); held.push(r); return r; };
  const xo = (part) => B.regenerateBrep(part, oc);
  const rel = (a, b, r = 1e-9) => Math.abs(a - b) <= r * Math.max(1, Math.abs(b));
  const front = { kind: 'base', name: 'front' };
  const sk = (part, draw) => { const s = S.newSketch(); draw(s); return P.addFeature(part, 'sketch', { plane: front, sketch: s }); };
  const box = (part, x0, x1, op, depth = 20, y1 = 50) => P.addFeature(part, 'extrude', { sketch: sk(part, (s) => S.addRect(s, [x0, 0], [x1, y1])).id, depth, ...(op ? { op } : {}) });
  /** Two boxes 50 x 50 x 20 side by side: A = [0,50], B = [50 + gap, 100]; Join. */
  const pair = (gap, opts) => {
    const part = P.newPart('Pair');
    const a = box(part, 0, 50), b = box(part, 50 + gap, 100, 'new');
    const c = P.addFeature(part, 'combine', { op: 'join', target: a.id, tools: [b.id], ...(opts ? { opts } : {}) });
    return { part, a, b, c };
  };
  /** MW.1309: a 50 x 50 x 20 box, and a cylinder r 10 (a circle of two half arcs, so its side is two faces) standing 30 high through it; Join. */
  const post = (opts) => {
    const part = P.newPart('Post');
    const a = box(part, 0, 50);
    const sketch = sk(part, (s) => { S.addArc(s, [25, 25], [35, 25], [15, 25]); S.addArc(s, [25, 25], [15, 25], [35, 25]); });
    const b = P.addFeature(part, 'extrude', { sketch: sketch.id, depth: 30, op: 'new' });
    const c = P.addFeature(part, 'combine', { op: 'join', target: a.id, tools: [b.id], ...(opts ? { opts } : {}) });
    return { part, a, b, c };
  };
  const count = (r, type) => r.faces.filter((f) => f.type === type).length;
  const tops = (r) => r.faces.filter((f) => f.type === 'plane' && f.n && Math.abs(f.n[2] - 1) < 1e-9).map((f) => f.name);
  const stat = (r, id) => r.results.get(id);

  try {
    section('combine options: the file');
    {
      const { part, c } = pair(0);
      const plain = P.toJSON(part);
      ok(!/"opts"/.test(plain) && P.fileVersion(part) < 155, 'no options: no "opts" in the file and the version is unchanged');
      const back = P.readPart(JSON.parse(plain));
      ok(P.toJSON(back) === P.toJSON(P.readPart(JSON.parse(P.toJSON(back)))) && !/"opts"/.test(P.toJSON(back)), 'a file without options reads and writes the same, with no "opts"');
      ok(BD.cleanCombineOpts({ tol: 0, merge: false, each: false }) === null && JSON.stringify(BD.cleanCombineOpts({ merge: true })) === '{"merge":true}', 'the panel writes only what is not the default');
      c.opts = { tol: 0.01, merge: true, each: true };
      const t = P.toJSON(part), bk = P.readPart(JSON.parse(t));
      ok(P.fileVersion(part) === 155 && JSON.stringify(bk.features.find((f) => f.id === c.id).opts) === JSON.stringify({ tol: 0.01, merge: true, each: true }), 'options are written and read back; the file says 155 (an older PartCraft refuses it)');
      c.opts = { merge: false, each: false };
      ok(P.fileVersion(part) < 155 && !/"opts"/.test(P.toJSON(P.readPart(JSON.parse(P.toJSON(part))))), 'options at their defaults are not written');
      const bad = (o) => { const j = JSON.parse(plain); j.features.find((f) => f.id === c.id).opts = o; try { P.readPart(j); return false; } catch (e) { return /opts/.test(e.message); } };
      // MW.1309: three levels of Merge faces
      const lv = (v) => BD.combineOpts({ type: 'combine', opts: { merge: v } }).merge;
      ok(lv(true) === 'all' && lv('all') === 'all' && lv('flat') === 'flat' && lv(false) === '' && lv(undefined) === '', `levels: true and "all" are Every surface, "flat" is Flat faces, false and nothing are Off`);
      ok(JSON.stringify(BD.cleanCombineOpts({ merge: 'all' })) === '{"merge":true}' && JSON.stringify(BD.cleanCombineOpts({ merge: 'flat' })) === '{"merge":"flat"}' && BD.cleanCombineOpts({ merge: 'off' }) === null, 'Every surface is written as the MW.1188 tick (same bytes); Off is not written');
      c.opts = { merge: true };
      const old = P.toJSON(part), v155 = P.fileVersion(part);
      const again = P.toJSON(P.readPart(JSON.parse(old)));
      ok(v155 === 155 && again === P.toJSON(P.readPart(JSON.parse(again))) && /"merge": ?true/.test(again), `a part saved with the tick on reads as Every surface and writes the same bytes, version ${v155}`);
      c.opts = { merge: 'flat' };
      const vf = P.fileVersion(part), bk2 = P.readPart(JSON.parse(P.toJSON(part)));
      ok(vf === 194 && bk2.features.find((f) => f.id === c.id).opts.merge === 'flat', `Flat faces is written, read back, and raises the file version (${vf})`);
      delete c.opts;
      ok(P.toJSON(part) === plain, 'back at the start value the file has the same bytes as before');
      ok(bad({ tol: -1 }) && bad({ tol: 0 }) && bad({ tol: 1e6 }) && bad({ tol: 'x' }) && bad({ merge: 'yes' }) && bad({ other: 1 }) && bad([1]), 'a bad tolerance, a non-boolean or an unknown key is refused naming opts');
    }

    section('combine options: standard exact kernel (OpenCascade)');
    {
      // two 50 x 50 x 20 boxes sharing the face x = 50: one body 100 x 50 x 20 = 100000
      let { part, c } = pair(0);
      let r = xo(part);
      ok(stat(r, c.id).status === 'ok' && tops(r).length === 2 && rel(r.stats.volume, 100000), `today: the top is two faces (${tops(r)}), volume ${r.stats.volume}`);
      c.opts = { merge: true }; r = xo(part);
      ok(stat(r, c.id).status === 'ok' && tops(r).length === 1 && tops(r)[0] === 'f2.end' && r.faces.length === 6 && rel(r.stats.volume, 100000), `Merge faces: the top is ONE face named for the larger/first part (${tops(r)}), 6 faces`);
      ok(stat(r, c.id).info?.combine?.merge === 'all', 'the report carries the options used');
      // a later step that names the merged face still finds it: a sketch on it, cut down
      const s2 = S.newSketch(); S.addRect(s2, [10, 10], [20, 20]);
      const onTop = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: 'f2', face: 'end' }, sketch: s2 });
      r = xo(part);
      ok(stat(r, onTop.id)?.status === 'ok', `a sketch on the merged top finds it (${stat(r, onTop.id)?.status} ${stat(r, onTop.id)?.message || ''})`);
      // the larger part's name wins: B twice as wide as A
      const q = P.newPart('Wide');
      const qa = box(q, 0, 30), qb = box(q, 30, 100, 'new');
      const qc = P.addFeature(q, 'combine', { op: 'join', target: qa.id, tools: [qb.id], opts: { merge: true } });
      r = xo(q);
      ok(stat(r, qc.id).status === 'ok' && tops(r).length === 1 && tops(r)[0].startsWith(qb.id + '.end'), `the larger part (the tool, 70 wide against 30) gives the merged top its name (${tops(r)})`);
      // MW.1309: box and a two-half cylinder. Faces: box top (with hole), 4 sides, box bottom (with hole), disk, 2 cylinder halves, cap
      {
        const p = post();
        const off = xo(p.part);
        ok(stat(off, p.c.id).status === 'ok' && count(off, 'cylinder') === 2 && off.faces.length === 10, `post, Off: 10 faces, cylinder in 2 (${off.faces.length}, ${count(off, 'cylinder')})`);
        p.c.opts = { merge: 'flat' };
        const flat = xo(p.part);
        ok(stat(flat, p.c.id).status === 'ok' && count(flat, 'cylinder') === 2 && flat.faces.length === 9 && rel(flat.stats.volume, off.stats.volume), `post, Flat faces: the two bottom faces are one, the cylinder halves stay two (${flat.faces.length} faces, ${count(flat, 'cylinder')} cylinder)`);
        ok(flat.faces.every((f) => f.name) && new Set(flat.faces.map((f) => f.name)).size === flat.faces.length, `every face keeps a name of its own (${flat.faces.map((f) => f.name)})`);
        ok(flat.faces.every((f) => off.faces.some((g) => g.name === f.name)), 'every name after Flat faces is one the unmerged body has');
        p.c.opts = { merge: true };
        const all = xo(p.part);
        ok(stat(all, p.c.id).status === 'ok' && count(all, 'cylinder') === 1 && all.faces.length === 8, `post, Every surface: the cylinder halves are one too (${all.faces.length} faces, ${count(all, 'cylinder')} cylinder)`);
        const two = pair(0);
        two.c.opts = { merge: 'flat' };
        const t2 = xo(two.part);
        ok(tops(t2).length === 1 && tops(t2)[0] === 'f2.end' && t2.faces.length === 6 && stat(t2, two.c.id).info.combine.merge === 'flat', `two boxes, Flat faces: one top named as with the tick (${tops(t2)}), 6 faces, the report says flat`);
        const S3 = S.newSketch(); S.addRect(S3, [10, 10], [20, 20]);
        const later = P.addFeature(two.part, 'sketch', { plane: { kind: 'face', feature: 'f2', face: 'end' }, sketch: S3 });
        ok(stat(xo(two.part), later.id)?.status === 'ok', 'a sketch on the merged top finds it at Flat faces');
      }
      // tolerance: a 0.005 gap
      ({ part, c } = pair(0.005));
      r = xo(part);
      ok(stat(r, c.id).status === 'ok' && rel(r.stats.volume, 99995, 1e-9) && r.faces.length === 12, `Automatic, 0.005 apart: two pieces in one body, 12 faces, volume ${r.stats.volume} (= 2 x 49.995... today)`);
      c.opts = { tol: 0.01 }; r = xo(part);
      ok(stat(r, c.id).status === 'ok' && stat(r, c.id).info.combine.tol === 0.01 && rel(r.stats.volume, 100000, 1e-6) && r.faces.length < 12, `Tolerance 0.01 closes the gap: volume ${r.stats.volume}, ${r.faces.length} faces, the report says 0.01`);
      c.opts = { tol: 0.001 }; r = xo(part);
      ok(rel(r.stats.volume, 99995, 1e-9), 'Tolerance 0.001 is smaller than the gap: still two pieces');
      c.opts = { tol: 5 }; r = xo(part);
      ok(stat(r, c.id).status === 'error' && /one hundredth/.test(stat(r, c.id).message), `a tolerance over a hundredth of the size is refused in words: "${stat(r, c.id).message}"`);
    }
    {
      // One at a time: A 100 x 50 x 20, tool 1 a small box in A, tool 2 a huge box swallowing all of A, tool 3 another small box
      const part = P.newPart('Tools');
      const a = box(part, 0, 100, null, 20);
      const t1 = box(part, 10, 20, 'new', 30, 20), t2 = box(part, -50, 200, 'new', 30, 200), t3 = box(part, 40, 50, 'new', 30, 20);
      const c = P.addFeature(part, 'combine', { op: 'cut', target: a.id, tools: [t1.id, t2.id, t3.id] });
      let r = xo(part);
      ok(stat(r, c.id).status === 'error' && /take away all/.test(stat(r, c.id).message) && !stat(r, c.id).tool, `All at once: today's message "${stat(r, c.id).message}", no tool named`);
      c.opts = { each: true }; r = xo(part);
      const m = stat(r, c.id);
      ok(m.status === 'error' && m.tool === t2.id && m.message.includes(BD.bodyLabel(part, t2.id)), `One at a time names the second tool and carries its id for the paint: "${m.message}"`);
      c.tools = [t1.id, t3.id]; r = xo(part);
      ok(stat(r, c.id).status === 'ok' && rel(r.bodies.find((x) => x.id === a.id).volume, 100 * 50 * 20 - 2 * 10 * 20 * 20) && stat(r, c.id).info.combine.each === true, `without the bad tool, one at a time cuts both: the target is ${r.bodies.find((x) => x.id === a.id).volume} = 100000 - 2 x 4000`);
    }

    section('combine options: Exact Solids engine (no OpenCascade)');
    {
      let { part, c } = pair(0);
      let r = await xk(part);
      ok(stat(r, c.id).status === 'ok' && tops(r).length === 1, `a shared face joins to ONE top face already (${tops(r)})`);
      c.opts = { merge: true, each: true }; r = await xk(part);
      ok(stat(r, c.id).status === 'ok' && tops(r).length === 1 && rel(r.stats.volume, 100000, 1e-9) && stat(r, c.id).info.combine.merge, 'Merge faces and One at a time: the same body, the options in the report');
      // MW.1309: this engine unites faces of one surface in the boolean itself, at every level
      {
        const counts = [];
        for (const m of [undefined, 'flat', true]) {
          const p = post(m ? { merge: m } : null);
          const k = await xk(p.part);
          counts.push(stat(k, p.c.id).status + ':' + k.faces.length + ':' + count(k, 'cylinder') + ':' + (stat(k, p.c.id).info?.combine?.merge ?? ''));
        }
        ok(counts.every((x) => x.startsWith('ok:')) && new Set(counts.map((x) => x.split(':').slice(0, 3).join(':'))).size === 1, `post on this engine: the same faces at Off, Flat faces and Every surface (${counts.join(' ')})`);
        ok(counts[1].endsWith(':flat') && counts[2].endsWith(':all'), 'the report carries the level asked for');
      }
      ({ part, c } = pair(0.005));
      c.opts = { tol: 0.01 }; r = await xk(part);
      ok(stat(r, c.id).status === 'ok' && /does not use one|not use/.test(stat(r, c.id).warning || '') && rel(r.stats.volume, 99995, 1e-9), `a tolerance is not used here: built without it, the step warns ("${stat(r, c.id).warning}")`);
      const q = P.newPart('Tools');
      const a = box(q, 0, 100, null, 20);
      const t1 = box(q, 10, 20, 'new', 30, 20), t2 = box(q, -50, 200, 'new', 30, 200), t3 = box(q, 40, 50, 'new', 30, 20);
      const cc = P.addFeature(q, 'combine', { op: 'cut', target: a.id, tools: [t1.id, t2.id, t3.id] });
      r = await xk(q);
      ok(stat(r, cc.id).status === 'error' && /take away all/.test(stat(r, cc.id).message) && !stat(r, cc.id).tool, `All at once: today's message "${stat(r, cc.id).message}"`);
      cc.opts = { each: true }; r = await xk(q);
      ok(stat(r, cc.id).status === 'error' && stat(r, cc.id).tool === t2.id && stat(r, cc.id).message.includes(BD.bodyLabel(q, t2.id)), `One at a time names the second tool: "${stat(r, cc.id).message}"`);
    }

    section('shared faces (MW.1468): both engines');
    {
      const MODES = ['full', 'surface', 'identical'];
      const set = (c, m, extra) => { if (m === 'full') delete c.shared; else c.shared = m; if (extra) c.opts = extra; else delete c.opts; };
      const names = (r) => r.faces.map((f) => f.name).sort().join(' ');
      /** Two 10 mm cubes, one on the other. */
      const stack = () => {
        const part = P.newPart('Stack');
        const a = box(part, 0, 10, null, 10, 10);
        const b = box(part, 0, 10, 'new', 10, 10);
        P.addFeature(part, 'movebody', { bodies: [b.id], mode: 'translate', dz: 10 });
        const c = P.addFeature(part, 'combine', { op: 'join', target: a.id, tools: [b.id] });
        return { part, c };
      };
      /** A 10 mm cube standing on a 40 x 40 x 5 plate. */
      const plate = () => {
        const part = P.newPart('Plate');
        const a = box(part, 0, 40, null, 5, 40);
        const b = P.addFeature(part, 'extrude', { sketch: sk(part, (s) => S.addRect(s, [10, 10], [20, 20])).id, depth: 10, op: 'new' });
        P.addFeature(part, 'movebody', { bodies: [b.id], mode: 'translate', dz: 5 });
        const c = P.addFeature(part, 'combine', { op: 'join', target: a.id, tools: [b.id] });
        return { part, c };
      };
      /** 20 x 20 x 10 less a 5 x 5 x 10 (or 6 deep) tool flush with its side. */
      const flush = (from) => {
        const part = P.newPart('Flush');
        const a = box(part, 0, 20, null, 10, 20);
        const b = P.addFeature(part, 'extrude', { sketch: sk(part, (s) => S.addRect(s, [0, 5], [5, 10])).id, depth: 10 - from, op: 'new' });
        if (from) P.addFeature(part, 'movebody', { bodies: [b.id], mode: 'translate', dz: from });
        const c = P.addFeature(part, 'combine', { op: 'cut', target: a.id, tools: [b.id] });
        return { part, c };
      };
      for (const [engine, run] of [['OpenCascade', async (p) => xo(p)], ['Exact Solids', xk]]) {
        const each = async (make, extra) => {
          const out = {};
          for (const m of MODES) { const p = make(); set(p.c, m, extra); const r = await run(p.part); out[m] = { r, s: stat(r, p.c.id) }; }
          return out;
        };
        const occ = engine === 'OpenCascade';
        const line = (o) => MODES.map((m) => `${m}: ${o[m].s.status} V=${+o[m].r.stats.volume.toFixed(6)} F=${o[m].r.faces.length} ${o[m].s.info?.shared?.how}/${o[m].s.info?.shared?.unmatched}`).join('; ');
        const same = (o, V0) => MODES.every((m) => o[m].s.status === 'ok' && rel(o[m].r.stats.volume, V0, 1e-9) && o[m].r.bodies.length === 1);
        let o = await each(stack, { merge: true });
        ok(same(o, 2000) && MODES.every((m) => o[m].r.faces.length === 6), `${engine}: stacked cubes, one 10 x 10 x 20 body with 6 faces in all three (${line(o)})`);
        ok(o.identical.s.info.shared.how === (occ ? 'glued' : 'sewn') && o.surface.s.info.shared.how === (occ ? 'glued' : 'always') && o.full.s.info.shared.how === 'full', `${engine}: the report says what was done`);
        ok(MODES.every((m) => names(o[m].r) === names(o.full.r)), `${engine}: stacked cubes, the same face names in all three (${names(o.identical.r)} | ${names(o.full.r)})`);
        o = await each(stack);
        ok(same(o, 2000) && MODES.every((m) => names(o[m].r) === names(o.full.r)), `${engine}: without Merge faces the same too (${line(o)})`);
        o = await each(plate, { merge: true });
        ok(same(o, 9000) && MODES.every((m) => o[m].r.faces.length === o.full.r.faces.length), `${engine}: cube on a plate (${line(o)})`);
        ok(o.identical.s.info.shared.how === 'full' && o.identical.s.info.shared.unmatched === 1 && o.surface.s.info.shared.how === (occ ? 'glued' : 'always'), `${engine}: identical falls back with 1 pair counted; on one surface glues it`);
        for (const from of [0, 4]) {
          o = await each(() => flush(from));
          const V0 = 4000 - 25 * (10 - from), area = (f) => f.area;
          ok(same(o, V0) && o.surface.r.faces.length === o.full.r.faces.length && names(o.surface.r) === names(o.full.r), `${engine}: cut with a tool flush to a side (from z ${from}), no sliver face (${line(o)})`);
          ok(o.surface.r.faces.every((f) => area(f) === undefined || area(f) > 1), `${engine}: every face of that cut has area`);
        }
        // a tool that goes into the body (not only touching) is never glued
        const through = () => { const p = pair(-20); return { part: p.part, c: p.c }; };
        o = await each(through);
        ok(same(o, 100000 - 0) || MODES.every((m) => o[m].s.status === 'ok' && rel(o[m].r.stats.volume, o.full.r.stats.volume)), `${engine}: overlapping boxes are worked out in full, same volume (${line(o)})`);
        ok(o.surface.s.info.shared.how !== 'glued' && o.identical.s.info.shared.how !== 'glued' && o.identical.s.info.shared.how !== 'sewn', `${engine}: no gluing where the bodies overlap`);
        // a cylinder on a cylinder: the two walls meet end to end (they are not a pair), the two discs are
        const cylinders = () => {
          const part = P.newPart('Cyl');
          const sketch = sk(part, (s) => S.addCircle(s, [0, 0], 5));
          const a = P.addFeature(part, 'extrude', { sketch: sketch.id, depth: 10 }), b = P.addFeature(part, 'extrude', { sketch: sketch.id, depth: 10, op: 'new' });
          P.addFeature(part, 'movebody', { bodies: [b.id], mode: 'translate', dz: 10 });
          const c = P.addFeature(part, 'combine', { op: 'join', target: a.id, tools: [b.id] });
          return { part, c };
        };
        o = await each(cylinders, { merge: true });
        ok(same(o, Math.PI * 25 * 20) && o.identical.s.info.shared.unmatched === 0 && o.identical.r.faces.length === o.full.r.faces.length, `${engine}: stacked cylinders, nothing counted as unmatched (${line(o)})`);
        // 6 x 6 x 6 touching cubes
        const grid = () => {
          const part = P.newPart('Grid');
          const a = box(part, 0, 10, null, 10, 10);
          P.addFeature(part, 'lpattern', { seeds: [], bodies: [a.id], dir: { kind: 'world', axis: 'x' }, count: 6, spacing: 10, dir2: { kind: 'world', axis: 'y' }, count2: 6, spacing2: 10, layers: 6, layerSpacing: 10 });
          return { part, a };
        };
        const g0 = grid(), r0 = await run(g0.part), ids = r0.bodies.map((b) => b.id);
        ok(ids.length === 216, `${engine}: the grid is 216 bodies (${ids.length})`);
        const times = {};
        let got = [];
        for (const m of ['full', 'identical', 'surface']) {
          const g = grid();
          const c = P.addFeature(g.part, 'combine', { op: 'join', target: g.a.id, tools: ids.filter((x) => x !== g.a.id), opts: { merge: true } });
          if (m !== 'full') c.shared = m;
          const r = await run(g.part), st = stat(r, c.id);
          times[m] = st.info?.shared?.ms;
          got.push(`${m}: ${st.status} ${st.message || ''} V=${+r.stats.volume.toFixed(3)} F=${r.faces.length} bodies=${r.bodies.length} ${st.info?.shared?.how}/${st.info?.shared?.unmatched}`);
          ok(st.status === 'ok' && rel(r.stats.volume, 216000, 1e-9) && (r.faces.length === 6 || (occ && m === 'full')) && r.bodies.length === 1, `${engine}: grid, ${got.at(-1)}`);
        }
        if (occ) {
          // OpenCascade's 'all at once' hands the tools over as one group, which does not join tools that touch each other (the 1284 faces
          // above; today's behavior, not changed here). The full result it should be compared with is the one with every tool by itself.
          const g = grid();
          const c = P.addFeature(g.part, 'combine', { op: 'join', target: g.a.id, tools: ids.filter((x) => x !== g.a.id), opts: { merge: true, each: true } });
          const r = await run(g.part), st = stat(r, c.id);
          times.fullAsOneGroup = times.full; times.full = st.info.shared.ms;
          ok(st.status === 'ok' && r.faces.length === 6 && rel(r.stats.volume, 216000, 1e-9), `${engine}: grid, full one tool at a time is one body with 6 faces (${r.faces.length})`);
        }
        console.log(`  ${engine} 6x6x6 grid Combine ms: ${Object.entries(times).map(([k, v]) => k + ' ' + Math.round(v)).join(', ')}`);
        ok(times.identical < times.full, `${engine}: identical is faster than full on the grid`);
      }
      // the file and the script
      {
        const { part, c } = stack();
        const v0 = P.fileVersion(part), plain = P.toJSON(part);
        c.shared = 'identical';
        const t1 = P.toJSON(part), back = P.readPart(JSON.parse(t1));
        ok(P.fileVersion(part) === v0 && back.features.find((f) => f.id === c.id).shared === 'identical', 'the choice is saved and read back; the file version stays');
        const j = JSON.parse(t1); j.features.find((f) => f.id === c.id).shared = 'nonsense';
        ok(P.readPart(j).features.find((f) => f.id === c.id).shared === undefined, 'an unknown value reads as worked out in full');
        delete c.shared;
        ok(P.toJSON(part) === plain, 'worked out in full writes nothing: the same bytes');
        const SC = await import(DEV + 'script.js');
        const base = SC.partToScript(part), text0 = base.text || base;
        const read = (lines) => SC.scriptToPart(text0.replace(/(combine Combine1\n(?:  .*\n?)*)/, (m) => m.replace(/\n*$/, '\n') + lines)).part.features.find((f) => f.type === 'combine');
        ok(read('  shared-faces identical\n').shared === 'identical' && read('  shared-faces surface\n').shared === 'surface' && read('  shared-faces full\n').shared === undefined, 'script: shared-faces by name');
        let why = ''; try { read('  shared-faces glued\n'); } catch (e) { why = (e.errors || [e]).map((x) => x.message).join(' '); }
        ok(/full, surface or identical/.test(why), `script: a wrong word is refused with the choices (${why})`);
        c.shared = 'surface';
        const written = SC.partToScript(part);
        ok(SC.scriptToPart(written.text || written).part.features.find((f) => f.type === 'combine').shared === 'surface', 'script: a written part reads back with its choice');
      }
    }

    section('several targets and Keep the original target (MW.1779): both engines');
    {
      // A [0,20], B [30,50], C [60,80], all 20 x 50 x 20 (20000 each); T a cylinder r 5 at y 25 through A, B, C
      const make = (extra, opts) => {
        const part = P.newPart('Targets');
        const a = box(part, 0, 20), b = box(part, 30, 50, 'new'), c = box(part, 60, 80, 'new');
        const t = P.addFeature(part, 'extrude', { sketch: sk(part, (s) => { for (const x of [10, 40, 70]) S.addCircle(s, [x, 25], 5); }).id, depth: 40, op: 'new' });
        const probe = xo(part).bodies.map((x) => x.id), tools = probe.filter((id) => id === t.id || id.startsWith(t.id + ':'));
        const cb = P.addFeature(part, 'combine', { op: 'cut', target: a.id, targets: [b.id, c.id], tools, ...(extra || {}), ...(opts ? { opts } : {}) });
        return { part, a, b, c, t, cb, tools };
      };
      const hole = Math.PI * 25 * 20, V0 = 20000;
      const vols = (r) => Object.fromEntries(r.bodies.map((x) => [x.id, x.volume]));
      for (const [name, run] of [['standard exact', async (p) => xo(p)], ['Exact Solids', xk]]) {
        const { part, a, b, c, cb } = make();
        let r = await run(part), v = vols(r);
        ok(stat(r, cb.id).status === 'ok' && r.bodies.length === 3 && [a, b, c].every((x) => rel(v[x.id], V0 - hole, 1e-6)), `${name}: cut three targets, three cut bodies with their ids, tool gone (${stat(r, cb.id).message || Object.keys(v)})`);
        const kept = make({ keepTarget: true });
        r = await run(kept.part); v = vols(r);
        const orig = [kept.a, kept.b, kept.c].map((x) => BD.keptOriginalId(kept.cb, x.id));
        ok(stat(r, kept.cb.id).status === 'ok' && r.bodies.length === 6 && orig.every((id) => rel(v[id], V0, 1e-6)) && rel(v[kept.a.id], V0 - hole, 1e-6), `${name}: keep the original: six bodies (${stat(r, kept.cb.id).message || Object.keys(v)})`);
        ok(BD.autoBodyLabel(kept.part, orig[0]) === 'Extrude1 (original)', `${name}: the kept body is called "${BD.autoBodyLabel(kept.part, orig[0])}"`);
        ok(new Set(r.faces.map((f) => f.name)).size === new Set(r.faces.map((f, i) => f.name + '|' + r.faceBody[i])).size, `${name}: no face name is in two bodies`);
        const x = make({ op: 'intersect', keepTarget: true });
        r = await run(x.part); v = vols(r);
        ok(stat(r, x.cb.id).status === 'error' || r.bodies.length === 6, `${name}: intersect with three targets (${stat(r, x.cb.id).message || Object.keys(v)})`);
        const j = make({ op: 'join', tools: make().tools.slice(0, 1) });
        r = await run(j.part); v = vols(r);
        ok(stat(r, j.cb.id).status === 'ok' && v[j.a.id] > 3 * V0 - 1 && !(j.b.id in v) && !(j.c.id in v), `${name}: join: one body under the first target's id (${stat(r, j.cb.id).message || Object.keys(v)})`);
        const e = make(null, { each: true });
        r = await run(e.part); v = vols(r);
        ok(stat(r, e.cb.id).status === 'ok' && [e.a, e.b, e.c].every((q) => rel(v[q.id], V0 - hole, 1e-6)), `${name}: one tool at a time, the same per target`);
        const sh = make({ shared: 'surface' });
        r = await run(sh.part); v = vols(r);
        ok(stat(r, sh.cb.id).status === 'ok' && [sh.a, sh.b, sh.c].every((q) => rel(v[q.id], V0 - hole, 1e-6)), `${name}: shared faces on one surface, the same per target`);
        // the third target fails: nothing is half done
        const bad = P.newPart('Bad');
        const a2 = box(bad, 0, 20), b2 = box(bad, 10, 30, 'new'), far = box(bad, 100, 120, 'new'), tool = box(bad, 15, 18, 'new', 40);
        const cb2 = P.addFeature(bad, 'combine', { op: 'intersect', target: a2.id, targets: [b2.id, far.id], tools: [tool.id] });
        r = await run(bad);
        ok(stat(r, cb2.id).status === 'error' && /Extrude3/.test(stat(r, cb2.id).message) && r.bodies.length === 4, `${name}: a target that fails is named and no body changes (${stat(r, cb2.id).message}; ${r.bodies.map((q) => q.id)})`);
      }
      const { part, cb, a, b, c } = make({ keepTarget: true });
      const vf = P.fileVersion(part), back = P.readPart(JSON.parse(P.toJSON(part))), bf = back.features.find((f) => f.id === cb.id);
      ok(vf === 270 && bf.keepTarget === true && bf.targets.join() === `${b.id},${c.id}`, `saved and read back; the file says ${vf}`);
      ok(P.fileVersion(pair(0).part) < 270 && !/"targets"|"keepTarget"/.test(P.toJSON(pair(0).part)), 'an ordinary combine keeps its version and writes neither field');
      ok(P.dependsOn(bf).includes(b.id) && P.dependsOn(bf).includes(c.id), 'the step depends on every target');
      const SC = await import(DEV + 'script.js');
      const out = SC.partToScript(part), txt = out.text || out;
      const sf = SC.scriptToPart(txt).part.features.find((f) => f.type === 'combine');
      ok(txt.includes('  keep-target yes\n') && txt.includes(`  targets ${b.id} ${c.id}\n`) && sf.keepTarget === true && sf.targets.join() === bf.targets.join(), 'script: keep-target and targets written and read back');
      const listed = SC.scriptToPart(txt.replace(/  target \S+\n/, '').replace(/  targets .*\n/, `  targets ${a.id} ${b.id} ${c.id}\n`)).part.features.find((f) => f.type === 'combine');
      ok(listed.target === a.id && listed.targets.join() === `${b.id},${c.id}`, 'script: "targets a b c" with no target line');
    }

    section('combine options: a script');
    {
      const SC = await import(DEV + 'script.js');
      const { part, c } = pair(0);
      const base = SC.partToScript(part), text0 = base.text || base;
      const withLines = (lines) => text0.replace(/(combine Combine1\n(?:  .*\n?)*)/, (m) => m.replace(/\n*$/, '\n') + lines);
      const read = (lines) => { try { return { part: SC.scriptToPart(withLines(lines)).part }; } catch (e) { return { err: (e.errors || [{ message: e.message }]).map((x) => x.message).join(' | ') }; } };
      const comb = (r) => r.part.features.find((f) => f.type === 'combine');
      let r = read('  tolerance 0.01\n  merge-faces yes\n  tool-order one-at-a-time\n');
      ok(r.part && JSON.stringify(comb(r).opts) === JSON.stringify({ tol: 0.01, merge: true, each: true }), `the three settings by name: ${r.err || JSON.stringify(comb(r).opts)}`);
      r = read('  tolerance auto\n  merge-faces no\n  tool-order all\n');
      ok(r.part && comb(r).opts === undefined, 'auto, no and all are the defaults: nothing is written');
      // MW.1309: the three words and the old yes/no/true/false
      for (const [word, want] of [['off', undefined], ['flat', 'flat'], ['all', true], ['yes', true], ['true', true], ['no', undefined], ['false', undefined]]) {
        r = read(`  merge-faces ${word}\n`);
        ok(r.part && comb(r).opts?.merge === want, `merge-faces ${word}: ${r.err || JSON.stringify(comb(r).opts)}`);
      }
      r = read('  merge-faces maybe\n');
      ok(r.err && r.err.includes('off, flat or all'), `the refusal lists the three words: ${r.err}`);
      for (const [line, word] of [['tolerance 5000', 'auto, or a number'], ['tolerance -1', 'auto, or a number'], ['tolerance big', 'auto, or a number'], ['tool-order two', 'all or one-at-a-time']]) {
        r = read('  ' + line + '\n');
        ok(r.err && r.err.includes(word) && r.err.includes('is not one of them'), `"${line}" is refused with the list: ${r.err}`);
      }
      c.opts = { tol: 0.01, merge: true, each: true };
      const out = SC.partToScript(part), txt = out.text || out;
      const back = SC.scriptToPart(txt).part;
      ok(JSON.stringify(back.features.find((f) => f.type === 'combine').opts) === JSON.stringify(c.opts), 'a part with options writes a script that reads back with the same options');
    }
  } finally { for (const r of held) freeBuild(K, r); clearCheckpoints(); }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
  const section = (n) => console.log('\n== ' + n);
  const { default: occtInit } = await import(path.join(REPO, 'public_html/assets/vendor/replicad-opencascadejs/current/replicad_single.js'));
  const oc = await occtInit({ print: () => {}, printErr: () => {} });
  const t0 = performance.now();
  await runCombineOptsTests({ ok, section, oc });
  console.log(`\n${pass} passed, ${fail} failed (${((performance.now() - t0) / 1000).toFixed(1)} s)`);
  process.exit(fail ? 1 : 0);
}
