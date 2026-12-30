/* SPDX-License-Identifier: Apache-2.0 */
/**
 * measurecmd.mjs — `partcraft measure` (0.16 MW.1808): the part measured in every configuration and at every step of its
 * history, as one table. The configuration is put on a copy the way the app applies it (variants.js variantPart); the part
 * file is only read. One loaded kernel builds every line.
 *
 *   measureCommand(env, pos, opt)   env: { DEV, I18N, Usage, say, finish, readInput, regen, PP, partMass modules loaded here }
 */
const UNITS = {   // unit → length factor from mm, mass unit and its factor from grams
  mm: { len: 1, mass: 'g', g: 1 },
  m: { len: 1e-3, mass: 'kg', g: 1e-3 },
  in: { len: 1 / 25.4, mass: 'lb', g: 1 / 453.59237 },
};

/** The unit of the table: the one named with --unit, else the part's own (feet-inches counts as inches). */
function unitOf(part, named, PU) {
  if (named !== undefined) return { unit: named, U: UNITS[named] };
  const u = PU.use(part);
  if (!u) return { unit: 'mm', U: UNITS.mm };
  if (PU.isInches(u)) return { unit: 'in', U: UNITS.in };
  const unit = PU.markOf(u), len = 1 / PU.perUnit(u);
  if (Object.hasOwn(UNITS, unit)) return { unit, U: UNITS[unit] };
  return { unit, U: { len, ...(u.unit === 'ft' ? { mass: UNITS.in.mass, g: UNITS.in.g } : { mass: UNITS.mm.mass, g: UNITS.mm.g }) } };
}

export async function measureCommand(env, pos, opt) {
  const { DEV, I18N, Usage, say, finish, readInput, regen, PP } = env;
  const t = (k, v) => I18N.t('cli.measure.' + k, v);
  const CF = await import(DEV + 'configs.js'), V = await import(DEV + 'variants.js'), B = await import(DEV + 'bodies.js');
  const { partMass } = await import(DEV + 'drawing-mass.js');
  const BM = await import(DEV + 'body-material.js');
  const { meshMass } = await import(DEV + 'measure.js');

  if (!pos[0] || pos.length > 1) throw new Usage(t('usage'));
  for (const k of ['out', 'out-dir', 'table']) if (opt[k] !== undefined) throw new Usage(t('noSuchOption', { option: k }));
  if (opt.set.length) throw new Usage(t('noSuchOption', { option: 'set' }));
  if (opt.config !== undefined && opt['each-config']) throw new Usage(t('both', { a: '--config', b: '--each-config' }));
  if (opt.upto !== undefined && opt['each-step']) throw new Usage(t('both', { a: '--upto', b: '--each-step' }));
  if (opt.json && opt.csv) throw new Usage(t('both', { a: '--json', b: '--csv' }));
  if (opt.unit !== undefined && !Object.hasOwn(UNITS, opt.unit)) throw new Usage(t('unit', { unit: opt.unit }));

  const L = readInput(pos[0]);
  const { unit, U } = unitOf(L.part, opt.unit, await import(DEV + 'part-units.js'));
  const part = L.part, cfg = part.configs || null, rows = cfg?.rows || [];
  if ((opt.config !== undefined || opt['each-config']) && !rows.length) throw new Usage(t('noConfigs'));
  let states;   // [{ row | null }]
  if (opt['each-config']) states = rows.map((row) => ({ row }));
  else if (opt.config !== undefined) {
    const want = String(opt.config).toLowerCase();
    const row = rows.find((r) => r.name === opt.config) || rows.find((r) => r.name.toLowerCase() === want);
    if (!row) throw new Usage(t('unknownConfig', { name: opt.config, names: rows.map((r) => r.name).join(', ') }));
    states = [{ row }];
  } else states = [{ row: null }];
  let uptoAt = null;
  if (opt.upto !== undefined) {
    let i = part.features.findIndex((f) => f.name === opt.upto);
    if (i < 0) i = part.features.findIndex((f) => f.id === opt.upto);
    if (i < 0) throw new Usage(t('unknownStep', { name: opt.upto, names: part.features.map((f) => f.name).join(', ') }));
    uptoAt = i + 1;
  }

  /** The part in a state: a copy with the configuration applied (or the part as saved, its equations re-run). */
  function stateOf({ row }) {
    if (row) {
      const ap = V.variantPart(part, row);
      return { p: ap.part, config: row.name, errors: [...ap.refused, ...ap.errors] };
    }
    const p = structuredClone(part);
    const ap = p.params ? PP.applyPartParams(p) : { errors: [] };
    const active = rows.find((r) => r.name === cfg?.active);
    // the active configuration's name, marked when the part was changed after it was applied
    const config = !active ? '' : CF.rowMatches(p.params, active, p.features, cfg) ? active.name : t('changed', { name: active.name });
    return { p, config, errors: ap.errors.map((e) => `${e.where}: ${e.message}`) };
  }

  const notes = new Set();
  let kernelKind = null;
  /** One line: the state `s` built up to the first `upTo` steps (null: as the part's rollback bar says). */
  async function measureLine(s, upTo, stepName) {
    const line = { config: s.config, upto: stepName, bodies: null, volume: null, area: null, mass: null, centerOfMass: null, size: null };
    const fail = (message) => { line.error = message; return line; };
    // an equation that cannot be applied names a number by its key ("f1.k7: …"): say the step's name instead
    if (s.errors.length) return fail(s.errors.map((e) => e.replace(/^([^.:\s]+)\.[^:\s]+: /, (all, id) => { const f = s.p.features.find((x) => x.id === id); return f ? `${f.name}: ` : all; })).join('; '));
    let k, r;
    try { ({ k, r } = await regen(s.p, opt, upTo)); } catch (e) { return fail(e?.message || String(e)); }
    kernelKind = k.kind;
    if (k.note) notes.add(k.note);
    const bad = s.p.features.find((f) => r.results.get(f.id)?.status === 'error') || s.p.features.find((f) => r.results.get(f.id)?.status === 'skipped');
    if (bad) return fail(t('failed', { step: bad.name, message: r.results.get(bad.id).message || t('notBuilt') }));
    if (!r.stats || !r.mesh || !r.mesh.indices.length) return Object.assign(line, { bodies: 0, volume: 0, area: 0 });   // no solid yet (a sketch, reference geometry)
    const solid = r.faceBody ? B.exportRegen(s.p, r, { hidden: false }) : r;   // reference bodies are not part of what is measured
    const st = solid.stats, len = U.len;
    if (!solid.mesh.indices.length) return Object.assign(line, { bodies: 0, volume: 0, area: 0 });
    line.bodies = st.bodies;
    line.volume = st.volume * len ** 3;
    line.area = st.area * len ** 2;
    const m = partMass(s.p, r, B.exportBodies);
    line.mass = m && m.g !== null ? m.g * U.g : null;
    line.centerOfMass = centre(s.p, r, solid).map((x) => x * len);
    line.size = st.bbox ? st.bbox.max.map((v, i) => (v - st.bbox.min[i]) * len) : null;
    return line;
  }
  /** The center of mass: weighted by each body's own material where bodies have one, else the center of the volume. */
  function centre(p, r, solid) {
    if (BM.hasBodyMaterials(p) && r.faceBody) {
      const w = BM.weighPart(p, r);
      if (w.own && w.grams !== null) {
        const sum = [0, 0, 0];
        for (const b of w.bodies) {
          const one = B.exportRegen(p, r, { hidden: false, only: [b.id] });
          const c = meshMass(one.mesh).centre;
          for (let i = 0; i < 3; i++) sum[i] += c[i] * b.grams;
        }
        return sum.map((x) => x / w.grams);
      }
    }
    // the exact engine's own centroid when it measured the whole body; else from the triangles
    return solid === r && r.stats.centroid ? [...r.stats.centroid] : [...meshMass(solid.mesh).centre];
  }

  const lines = [];
  for (const state of states) {
    const s = stateOf(state);
    if (opt['each-step']) {
      let any = false;
      for (let i = 0; i < s.p.features.length; i++) {
        const f = s.p.features[i];
        if (f.suppressed) continue;   // suppressed, or switched off by the configuration or a rule
        any = true;
        lines.push(await measureLine(s, i + 1, f.name));
      }
      if (!any) lines.push(await measureLine(s, null, null));
    } else if (uptoAt !== null) lines.push(await measureLine(s, uptoAt, part.features[uptoAt - 1].name));
    else {
      const bar = s.p.rollback !== null && s.p.rollback < s.p.features.length;
      const last = bar ? s.p.features.slice(0, s.p.rollback).reverse().find((f) => !f.suppressed) : null;
      lines.push(await measureLine(s, null, bar ? last?.name ?? t('beforeFirst') : null));
    }
  }

  const code = lines.some((l) => l.error !== undefined) ? 1 : 0;
  const noteList = [...notes, ...(L.warnings || []).map((w) => 'warning: ' + w)];
  const noMass = lines.some((l) => l.mass === null && l.volume > 0);
  if (opt.json) return finish(code, { unit, massUnit: U.mass, kernel: kernelKind, rows: lines, notes: noteList });

  const flat = (l) => [l.config, l.upto ?? '', l.bodies, l.volume, l.area, l.mass, ...(l.centerOfMass || [null, null, null]), ...(l.size || [null, null, null]), l.error ?? ''];
  if (opt.csv) {
    const head = ['config', 'upto', 'bodies', `volume_${unit}3`, `area_${unit}2`, `mass_${U.mass}`, `com_x_${unit}`, `com_y_${unit}`, `com_z_${unit}`, `size_x_${unit}`, `size_y_${unit}`, `size_z_${unit}`, 'error'];
    say(head.map(CF.csvCell).join(','));
    for (const l of lines) say(flat(l).map((v) => (v === null || v === undefined ? '' : typeof v === 'number' ? String(v) : CF.csvCell(v))).join(','));
    for (const n of noteList) process.stderr.write(n + '\n');   // the output stays a clean table
    return finish(code);
  }

  const u2 = unit + '²', u3 = unit + '³';
  const head = [t('col.config'), t('col.step'), t('col.bodies'), `${t('col.volume')} ${u3}`, `${t('col.area')} ${u2}`, `${t('col.mass')} ${U.mass}`,
    ...['x', 'y', 'z'].map((a) => `${t('col.center')} ${a} ${unit}`), ...['x', 'y', 'z'].map((a) => `${t('col.size')} ${a} ${unit}`)];
  // ten significant digits on screen (--csv and --json carry every digit); what is rounding noise beside the part's size is 0
  const num = (v, scale) => (v === null || v === undefined ? '' : String(Math.abs(v) < 1e-9 * scale ? 0 : Number(v.toPrecision(10))));
  const table = lines.map((l) => {
    const scale = Math.max(U.len, ...(l.size || []));
    const name = [l.config || t('asSaved'), l.upto ?? t('allSteps')];
    if (l.error !== undefined) return [...name, t('line.failed', { message: l.error })];
    return [...name, String(l.bodies), num(l.volume, 0), num(l.area, 0), num(l.mass, 0),
      ...[0, 1, 2].map((i) => num(l.centerOfMass?.[i], scale)), ...[0, 1, 2].map((i) => num(l.size?.[i], scale))];
  });
  const width = head.map((h, i) => Math.max(h.length, ...table.filter((r) => i < 2 || r.length === head.length).map((r) => (r[i] || '').length)));
  const out = (r) => say(r.map((c, i) => (i < 2 ? c.padEnd(width[i]) : r.length === head.length ? c.padStart(width[i]) : c)).join('  ').trimEnd());
  out(head);
  for (const r of table) out(r);
  if (noMass) say(t('noMaterial'));
  for (const n of noteList) say(n);
  finish(code);
}
