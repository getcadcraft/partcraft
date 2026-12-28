/* SPDX-License-Identifier: Apache-2.0 */
/** 0.16 MW.1775: the loft builders' refusal (moved out of loft-guided.js so that loft-through.js can throw it). */
export class LoftRefuse extends Error { constructor(code, vars = {}) { super('loft: ' + code); this.code = code; this.vars = vars; } }
