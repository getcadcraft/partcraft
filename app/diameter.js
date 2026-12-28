/* SPDX-License-Identifier: Apache-2.0 */
/**
 * diameter.js — MW.1697: the one place that says how a diameter is written. The sign is Ø (U+00D8), the one the drawings print:
 * it is in the Latin-1 range, so every screen font and the PDF writer's fonts have it. DOM-free, no imports.
 */
export const DIAMETER = 'Ø';

/** A diameter as text: the sign before the value. `value` is already written (with its unit if the place wants one). */
export const diameterText = (value, gap = '') => DIAMETER + gap + value;

/** What was typed into a diameter box without a sign in front of it: "Ø12" and "⌀12" are read as "12". */
export const stripDiameter = (text) => String(text).replace(/^(\s*=?\s*)[Ø⌀ø]\s*/, '$1');
