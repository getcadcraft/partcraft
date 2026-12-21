/* SPDX-License-Identifier: Apache-2.0 */
/**
 * params-find.js — finding in PartCraft's Parameters tab (0.16 MW.1033; DOM-free, Node-tested).
 *
 *   findWords(text)              the lower-cased words of a search text (at most 8, each cut at 40 characters)
 *   matchVar(v, group, words)    does every word occur in the parameter's name, formula as typed, note, source text, group name, or (a word or choice) its text and choices
 *   matchSize(row, words)        does every word occur in a size's label, its feature's name, its field word or its formula
 *   modelSizes(part)             every size of every feature, in history order:
 *                                [{ feature: { id, name, type }, suppressed, rolledBack,
 *                                   sizes: [{ key, label (without the feature's name), field (the field's word or "D3"), kind, value,
 *                                             min, max, integer, link (the formula or null), guess (the size rests on a guessed parameter),
 *                                             guesses [names], idle }] }]
 *                                A feature with no number a person may type is left out; an imported body has none.
 *   cut(list, max)               { shown, more }: the first `max` of a list and how many were left out
 */
import { partAdapter, linkOf } from './params-part.js';
import { guessesBehind } from './params.js';

export const MAX_WORDS = 8;
export const WORD_MAX = 40;
export const ROWS_MAX = 300;

export function findWords(text) {
  return String(text ?? '').toLowerCase().split(/\s+/).filter(Boolean).slice(0, MAX_WORDS).map((w) => w.slice(0, WORD_MAX));
}

const lower = (x) => String(x ?? '').toLowerCase();
const hasAll = (words, fields) => {
  if (!words.length) return true;
  const hay = fields.map(lower).join('\n');
  return words.every((w) => hay.includes(w));
};

export function matchVar(v, groupName, words) {
  const s = v.from || {};
  return hasAll(words, [v.name, v.kind ? '' : v.expr, v.note, s.how, s.link, s.page, s.quote, groupName, v.text, ...(v.choices || [])]);   // 0.16 MW.1149: a word by its value, a choice by its current choice and its list
}

export function matchSize(row, words) {
  return hasAll(words, [row.label, row.feature?.name, row.field, row.link]);
}

export function modelSizes(part) {
  const all = partAdapter.targets(part), by = new Map();
  for (const [key, t] of all) {
    if (!by.has(t.feature)) by.set(t.feature, []);
    by.get(t.feature).push([key, t]);
  }
  const feats = part.features || [];
  const builtTo = part.rollback === null || part.rollback === undefined ? feats.length : Math.min(part.rollback, feats.length);
  const out = [];
  feats.forEach((f, i) => {
    const list = by.get(f.id);
    if (!list) return;
    const sizes = list.map(([key, t]) => {
      const link = linkOf(part, key)?.expr ?? null;
      const guesses = link && part.params ? guessesBehind(part.params, link) : [];
      const prefix = f.name + ' ';
      return {
        key, label: t.label.startsWith(prefix) ? t.label.slice(prefix.length) : t.label, field: t.field || t.dim || '', kind: t.kind, value: t.get(),
        min: t.min ?? null, max: t.max ?? null, integer: !!t.integer, link, guess: guesses.length > 0, guesses, idle: !!t.idle,
      };
    });
    out.push({ feature: { id: f.id, name: f.name, type: f.type }, suppressed: !!f.suppressed, rolledBack: i >= builtTo, sizes });
  });
  return out;
}

export function cut(list, max = ROWS_MAX) {
  const n = Math.max(0, max | 0);
  return { shown: list.slice(0, n), more: Math.max(0, list.length - n) };
}
