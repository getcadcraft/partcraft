/* SPDX-License-Identifier: Apache-2.0 */
/**
 * step-tree-ui.js — 0.16 MW.1189: the windows and the plan around step-tree.js: how a STEP file with a tree of shapes and combines is
 * opened (planStepTrees, askOpenAs) and the Solid as choice of Save as STEP (askSolidAs).
 */
import { t } from './i18n.js';
import { treeToSteps, stepsToTree, countTree } from './step-tree.js';

/** The words for a refusal of cc-step's csg.js ({ refused, vars }) or an unread shape. */
export const refusedWords = (got, name) => (got.unread
  ? t('step.tree.unread', { name, entity: got.unread })
  : t(got.refused === 'step.err.csg_cone' ? 'step.err.csg_cone_' + (got.vars && got.vars.why) : got.refused, got.vars || {}));

/**
 * What a STEP file's trees come to: { kind: 'none' } (no tree, or one that does not read while the file has its faces: open it as today),
 * { kind: 'stopped', text } (a tree that does not read and no faces to fall back to), or { kind: 'steps', lists, counts, faces } (lists: one step list
 * per tree; faces: true when the file also has its solid by faces).
 */
export async function planStepTrees(bytes, name) {
  const { readStep } = await import('./step/read.js');
  let trees;
  try { trees = readStep(bytes, { treesOnly: true }).trees; } catch { return { kind: 'none' }; }
  if (!trees || !trees.length) return { kind: 'none' };
  let faces = false;
  try { readStep(bytes); faces = true; } catch { faces = false; }
  const lists = [], counts = { shapes: 0, combines: 0 };
  for (const tree of trees) {
    const got = treeToSteps(tree, { up: 'z' });
    if (!got.steps) return faces ? { kind: 'none' } : { kind: 'stopped', text: refusedWords(got, name) };
    lists.push(got.steps);
    const c = countTree(tree.root);
    counts.shapes += c.shapes; counts.combines += c.combines;
  }
  return { kind: 'steps', lists, counts, faces };
}

/** The Open as choice for a file that has both its solid by faces and as shapes: 'shapes' | 'faces' | null (cancelled). */
export async function askOpenAs({ ask, el }, name, counts) {
  const radio = (v, label, checked) => el('label', { className: 'pc-check' }, el('input', { type: 'radio', name: 'step-open-as', value: v, checked, dataset: { stepOpenAs: v } }), ' ' + label);
  const body = el('div', { dataset: { stepOpenAsBox: '' } },
    el('p', {}, t('step.tree.note', counts)),
    el('p', {}, t('step.tree.open_as')),
    radio('shapes', t('step.tree.open_shapes'), true), el('br'), radio('faces', t('step.tree.open_faces'), false));
  const key = await ask({ title: t('app.mesh.title', { name }), body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['open', t('step.tree.open_btn'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  if (key !== 'open') return null;
  const on = body.querySelector('input[name="step-open-as"]:checked');
  return on && on.value === 'faces' ? 'faces' : 'shapes';
}

/** Save as STEP: 'faces' | 'shapes' | null (cancelled). Offered when the history has a Shape or Combine step; the second choice is off, with the reason, when the history cannot be written. */
export async function askSolidAs({ ask, el }, part) {
  if (!part.features.some((f) => f.type === 'shape' || f.type === 'combine')) return 'faces';
  const tree = stepsToTree(part);
  const off = !!tree.why;
  const tip = off ? t('step.out.shapes_off', { why: t(tree.why, tree.vars || {}) }) : '';
  const radio = (v, label, checked, disabled) => el('label', { className: 'pc-check', title: disabled ? tip : '' }, el('input', { type: 'radio', name: 'step-solid-as', value: v, checked, disabled, dataset: { stepSolidAs: v } }), ' ' + label);
  const body = el('div', { dataset: { stepSolidBox: '' } },
    el('p', {}, t('step.out.solid_as')),
    radio('faces', t('step.out.solid_faces'), true, false), el('br'), radio('shapes', t('step.out.solid_shapes'), false, off),
    off ? el('p', { className: 'pc-note', dataset: { stepShapesTip: '' } }, tip) : null);
  const key = await ask({ title: t('step.out.solid_as'), body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['save', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  if (key !== 'save') return null;
  const on = body.querySelector('input[name="step-solid-as"]:checked');
  return on && on.value === 'shapes' && !off ? 'shapes' : 'faces';
}
