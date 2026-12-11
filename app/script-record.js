/* SPDX-License-Identifier: Apache-2.0 */
/**
 * script-record.js — Record steps (0.14 MW.402): a recorder that is switched on and off and gives just the steps modelled
 * in between as a .pcscript text. DOM-free. Nothing listens to edits: Record keeps a fingerprint of every feature and
 * parameter as they are, and Stop (or the "n steps" count) compares the part with it, so Undo, a deleted step and an
 * edited earlier step come out right without hooks. Features are told apart by id, never by name or position.
 *
 *   const st = startRecording(part)
 *   recorded(st, part) → { added: [ids], changed: [ids], params: [names], leanOn: [ids] }   (history order)
 *   recordedText(part, rec) → the steps as script text (before-Record features they refer to appear as "needs:" lines)
 *   recordedFile(part, rec) → a script that opens on its own: what the steps lean on, then the steps
 */
import { partToScript } from './script.js';
import * as P from './part.js';
import { t } from './i18n.js';

const fp = (v) => JSON.stringify(v);
const featureIds = (part) => new Set(part.features.map((f) => f.id));

/** Ids of the features a feature refers to (sketch, the face its plane sits on, seeds, edges, faces, axes): the app's own dependency walk. */
export function refsOf(f, ids) {
  const out = new Set();
  for (const r of P.dependsOn(f)) if (ids.has(r) && r !== f.id) out.add(r);
  return out;
}

export function startRecording(part) {
  return {
    part,
    features: new Map(part.features.map((f) => [f.id, fp(f)])),
    params: new Map((part.params?.vars || []).map((v) => [v.name, fp([v.expr, v.note])])),
    links: fp(part.params?.links || []),
  };
}

export function recorded(state, part) {
  const added = [], changed = [];
  for (const f of part.features) {
    const was = state.features.get(f.id);
    if (was === undefined) added.push(f.id);
    else if (was !== fp(f)) changed.push(f.id);
  }
  const params = [];
  for (const v of part.params?.vars || []) {
    const was = state.params.get(v.name);
    if (was === undefined || was !== fp([v.expr, v.note])) params.push(v.name);
  }
  const ids = featureIds(part);
  const mine = new Set([...added, ...changed]);
  const lean = new Set();
  for (const f of part.features) if (mine.has(f.id)) for (const r of refsOf(f, ids)) if (!mine.has(r)) lean.add(r);
  return { added, changed, params, leanOn: part.features.filter((f) => lean.has(f.id)).map((f) => f.id) };
}

/** How many steps the recording holds: added and changed features and parameters. */
export const stepCount = (rec) => rec.added.length + rec.changed.length + rec.params.length;

const mineSet = (rec) => new Set([...rec.added, ...rec.changed]);

/** The steps as text: the lines of the recorded features in history order, one "needs:" comment per feature from before Record they refer to. */
export function recordedText(part, rec) {
  return partToScript(part, { only: mineSet(rec), leanOn: new Set(rec.leanOn), paramsOnly: new Set(rec.params), comment: false }).text;
}

/** A script that opens on its own: the features the steps lean on (and what those lean on), then the steps; a note at the top says which is which. */
export function recordedFile(part, rec) {
  const ids = featureIds(part);
  const need = new Set();
  const visit = (id) => {
    if (need.has(id)) return;
    need.add(id);
    const f = part.features.find((g) => g.id === id);
    if (f) for (const r of refsOf(f, ids)) visit(r);
  };
  for (const id of rec.leanOn) visit(id);
  const mine = mineSet(rec);
  const earlier = part.features.filter((f) => need.has(f.id) && !mine.has(f.id)).map((f) => f.name);
  const steps = part.features.filter((f) => mine.has(f.id)).map((f) => f.name);
  const only = new Set([...need, ...mine]);
  return partToScript(part, { only, comment: false, inlineStep: true, notes: [t('ui.params.record.file_note_before', { list: earlier.join(', ') || t('ui.params.record.none') }), t('ui.params.record.file_note_steps', { list: steps.join(', ') || t('ui.params.record.none') })] }).text;
}
