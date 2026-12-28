/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: the English words of MW.1652 (Draft about fixed edges and a parting line), used until their keys are in the language files. */
import { t, has, fill } from './i18n.js';

/* For translators: "parting line" = the chain of edges where a mould opens; "fixed edge" = the edge a drafted wall turns about. */
export const DRAFT_EDGE_WORDS = {
  'draftedge.type': 'Type',
  'draftedge.type_neutral': 'Neutral plane',
  'draftedge.type_fixed': 'Fixed edges',
  'draftedge.type_parting': 'Parting line',
  'draftedge.sides': 'Sides',
  'draftedge.side_one': 'One side (along the pull)',
  'draftedge.side_other': 'The other side',
  'draftedge.side_both': 'Both sides',
  'draftedge.pull_default': 'Square to Top (up)',
  'draftedge.undo.type': 'Draft type',
  'draftedge.undo.sides': 'Draft sides',
  'draftedge.fixed_note': 'Pick the edge that stays on each wall. Each wall turns about its own edge. Faces are optional: pick them to draft only those walls.',
  'draftedge.parting_note': 'Pick the chain of edges round the part. It may rise and fall. Select tangent and Select loop add the edges that run on. Walls lean away from the chain.',
  'draftedge.exact_note': 'These two draft types are built by the mesh kernel, so with Exact Solids on the body has facets from this step on.',
  'draftedge.err.mesh_only': 'A draft about fixed edges or a parting line is built by the default kernel, not by Exact Solids',
  'draftedge.result': 'Wall pieces drafted: {n}.',
  'draftedge.err.no_edges': 'Pick the edges the walls turn about',
  'draftedge.err.edge_gone': 'A picked edge of the draft is gone (it was between {a} and {b}). Pick again.',
  'draftedge.err.chain': 'The picked edges do not form one chain without branches',
  'draftedge.err.steep': '{face} cannot be drafted: its edge lies closer to the pull direction than the draft angle, so no such wall exists',
  'draftedge.err.freeform': '{face} cannot be drafted this way: the new wall would be a free-form surface. Flat walls, and cylinders or cones whose axis runs along the pull with a circle edge square to it, can be drafted.',
  'draftedge.err.facing': '{face} faces along the pull, so it is not a wall and cannot be drafted',
  'draftedge.err.no_edge_on_face': 'Pick the edge that stays on {face}',
  'draftedge.err.stacked': '{face} has picked edges above one another. Pick one edge across each part of the wall.',
  'draftedge.err.curved': '{face} cannot be drafted: its picked edge is a curve, so the new wall would be a free-form surface',
  'draftedge.err.none': 'No wall touches the picked edges in a way that can be drafted',
};

/** The string in the page's language, else the English above. */
export const draftEdgeWords = (key, vars = {}) => (has(key) ? t(key, vars) : fill(DRAFT_EDGE_WORDS[key], vars));
