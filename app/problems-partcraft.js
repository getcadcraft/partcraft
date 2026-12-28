/* SPDX-License-Identifier: Apache-2.0 */
/**
 * problems-partcraft.js — PartCraft's checks as shared Problems (0.8 CE.6; spec docs/0.8-PROBLEMS-SPEC.md § 1–2; DOM-free).
 * What a Generated feature's last run found (generated.js `problems`: manufacturing checks on thin walls, narrow gaps, loose
 * pieces, trapped cavities, drain holes, overhangs) in the shape the shell's ⚠ panel takes. partcraft.js hands the result to
 * window.ccProblems after every rebuild (manifest "problems").
 *
 * 0.14 MW.127: guessProblems(part) → one note, under its own source (PARAMS_SRC_ID), while any parameter's value is recorded
 * as a guess, with a button per name (the first six) that shows its row (partcraft.js gives the source's fix handler). A
 * note: it never stops a build or an export.
 *
 *   pcProblems(part, regen, { labelOf }) → [problem]    one per kind of finding per feature; about = the feature; where.at = the first mark
 *                                                        in PartCraft's own axes (the generator's x, y, z become x, z, −y: Y up)
 */
import { evaluateExpects } from './expect.js';   // 0.13 MW.52
import { guesses, unsourced } from './params.js';

export const SRC_ID = 'partcraft.mfg';

export const PARAMS_SRC_ID = 'partcraft.params';

/** 0.14 MW.541: Precise mode on → one warning listing the sizes with no source or marked a guess; a button shows each row. */
function preciseProblems(part) {
  if (!part.params?.precise) return [];
  const names = unsourced(part.params);
  if (!names.length) return [];
  const shown = names.slice(0, 8).join(', ');
  return [{
    id: PARAMS_SRC_ID + ':precise', code: 'param.unsourced', severity: 'warning',
    msg: { key: 'src.problem', vars: { n: names.length, names: names.length > 8 ? shown + ', …' : shown } },
    about: names.slice(0, 50).map((n) => ({ kind: 'parameter', id: n, label: n })),
    fixes: names.slice(0, 6).map((n) => ({ id: 'show-' + n, action: 'show-param', msg: { key: 'guess.show', vars: { name: n } }, args: { name: n } })),
    source: { kind: 'check', name: PARAMS_SRC_ID },
  }];
}

export function guessProblems(part) {
  const guessed = guesses(part.params);
  if (!guessed.length) return preciseProblems(part);
  const shown = guessed.slice(0, 8).join(', ');
  return [{
    id: PARAMS_SRC_ID + ':guess', code: 'param.guess', severity: 'note',
    msg: { key: 'guess.problem', vars: { n: guessed.length, names: guessed.length > 8 ? shown + ', …' : shown } },
    about: guessed.slice(0, 50).map((n) => ({ kind: 'parameter', id: n, label: n })),
    fixes: guessed.slice(0, 6).map((n) => ({ id: 'show-' + n, action: 'show-param', msg: { key: 'guess.show', vars: { name: n } }, args: { name: n } })),
    source: { kind: 'check', name: PARAMS_SRC_ID },
  }, ...preciseProblems(part)];
}

/** 0.16 MW.899: measured parameters that do not settle, or whose faces or edges are gone (params-measure-ui.js problems()). */
export function measuredProblems(list) {
  return (list || []).slice(0, 50).map((p) => ({
    id: SRC_ID + ':measured:' + p.why + ':' + p.name, code: 'param.measured.' + p.why, severity: 'warning',
    msg: { key: p.why === 'gone' ? 'measured.gone' : 'measured.unsettled', vars: { name: p.name } },
    about: [{ kind: 'parameter', id: p.name, label: p.name }],
    source: { kind: 'check', name: SRC_ID },
  }));
}

export function pcProblems(part, regen, { labelOf = null } = {}) {
  const out = [];
  // 0.13 MW.52: an expectation of the part that the last rebuild did not meet (not measured is not a problem)
  if (part.expects && part.expects.length && regen && regen.stats) {
    for (const r of evaluateExpects(part, regen)) {
      if (r.ok !== false) continue;
      out.push({
        id: SRC_ID + ':expect:' + r.expect.id, code: 'expect.failed', severity: 'warning',
        msg: { key: 'expect.problem', vars: { text: r.text } },
        about: [{ kind: 'expectation', id: r.expect.id, label: r.what }],
        source: { kind: 'check', name: SRC_ID },
      });
    }
  }
  // 0.14 MW.397: checks an assistant recorded that are broken (a check that is only out of date is not a problem: it is not known to fail)
  if (part.checks && part.checks.length) {
    const broken = part.checks.filter((c) => c.state === 'broken');
    if (broken.length) out.push({
      id: SRC_ID + ':checks.broken', code: 'checks.broken', severity: 'warning',
      msg: { key: 'checks.problem', vars: { n: broken.length, text: broken[0].text.slice(0, 80) } },
      about: broken.slice(0, 20).map((c) => ({ kind: 'check', id: c.id, label: c.text.slice(0, 60) })),
      source: { kind: 'check', name: SRC_ID },
    });
  }
  // 0.16 MW.1419: variables that had a row in the parameter form and were deleted: said once, until the form is set up again
  if (part.paramForm?.lost?.length) out.push({
    id: SRC_ID + ':paramform.lost', code: 'paramform.lost', severity: 'warning',
    msg: { key: 'pform.problem.lost', vars: { n: part.paramForm.lost.length, names: part.paramForm.lost.join(', ') } },
    about: [{ kind: 'paramform', id: 'form', label: part.paramForm.title || 'Form' }],   // i18n-ignore: never shown, the line's words come from msg
    source: { kind: 'check', name: SRC_ID },
  });
  // 0.14 MW.277: a sheet metal rip or corner seam asked for a gap under the narrowest it is built with
  for (const f of part.features) {
    if ((f.type !== 'sheetrip' && f.type !== 'sheetseam') || f.suppressed) continue;
    const under = regen?.results?.get(f.id)?.info?.gapUnder;
    if (!under) continue;
    out.push({
      id: SRC_ID + ':sheet.gap:' + f.id, code: 'sheet.gap', severity: 'warning',
      msg: { key: 'sheet.gap.problem', vars: { name: labelOf ? labelOf(f) : f.name, ...under } },
      about: [{ kind: 'feature', id: f.id, label: labelOf ? labelOf(f) : f.name }],
      source: { kind: 'check', name: SRC_ID },
    });
  }
  // 0.14 MW.360: a projected edge, reference or cut whose source is gone stays where it was, marked broken: named here
  for (const f of part.features) {
    if (f.type !== 'sketch' || f.suppressed || !f.sketch || !Array.isArray(f.sketch.entities)) continue;
    const gone = f.sketch.entities.filter((e) => e && e.broken === true);
    if (!gone.length) continue;
    const label = labelOf ? labelOf(f) : f.name;
    out.push({
      id: SRC_ID + ':sketch.reference_broken:' + f.id, code: 'sketch.reference_broken', severity: 'warning',
      msg: { key: 'sketch.ref.broken.problem', vars: { n: gone.length, name: label, ids: gone.slice(0, 6).map((e) => e.id).join(', ') } },
      about: [{ kind: 'feature', id: f.id, label }],
      source: { kind: 'check', name: SRC_ID },
    });
  }
  for (const f of part.features) {
    if (f.type !== 'generated' || !Array.isArray(f.problems) || f.suppressed) continue;
    const res = regen && regen.results ? regen.results.get(f.id) : null;
    if (res && (res.status === 'rolled' || res.status === 'suppressed')) continue;
    const label = labelOf ? labelOf(f) : f.name;
    for (const p of f.problems) {
      const mark = p.at && p.at[0] ? p.at[0] : null;
      const at = mark ? (f.up === 'y' ? [mark[0], mark[1], mark[2]] : [mark[0], mark[2], -mark[1]]) : null;
      out.push({
        id: SRC_ID + ':' + p.code + ':' + f.id, code: p.code, severity: p.severity,
        msg: { key: 'mfg.p.' + p.code, vars: p.vars || {} },
        about: [{ kind: 'feature', id: f.id, label }],
        ...(at ? { where: { space: '3d', at } } : {}),
        source: { kind: 'check', name: SRC_ID },
        ...(p.req ? { req: p.req } : {}), ...(p.found ? { found: p.found } : {}),
      });
    }
  }
  return out;
}
