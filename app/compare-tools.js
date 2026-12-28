/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program or a script, not shown to the person (AGENTS-SPEC §5). */
/**
 * compare-tools.js — 0.16 MW.1493: Compare with a file for an assistant (DOM-free). The person chooses the file on the card
 * (View › Views › Compare with a file); the tool runs the comparison of that file with the settings asked for and returns
 * the numbers. It reads no file of its own and changes nothing in the part.
 *
 *   COMPARE_TOOL_DEFS: [{ name, group: 'read', untrusted, title, description, inputSchema, exec(ctx, args) }]
 *   ctx = { compare() → the card (compare-ui.js createCompare) | null, check?() }
 */
const bad = (m) => { throw new Error(m); };

export const COMPARE_TOOL_DEFS = [
  { name: 'compare_file', group: 'read', untrusted: true, title: 'Compare the part with the chosen file',
    description: 'Runs Compare with a file for the file the person has chosen on that card (a part, a STEP file or an STL, OBJ, PLY or 3MF mesh) and returns whether the shapes are the same and by how much they differ. align: "off" compares where the file has it, "size" centres the bounding boxes (quarter turns), "bestfit" turns and moves the other shape from any angle (never scaled or mirrored) and reports the angle, the distance and the fit. tolerance in mm (0.05 to start with). The person has to open the card and choose the file first. Reads only.',
    inputSchema: { type: 'object', additionalProperties: false, properties: { align: { type: 'string', enum: ['off', 'size', 'bestfit'] }, tolerance: { type: 'number', exclusiveMinimum: 0, maximum: 1000 } }, required: [] },
    exec: async (ctx, a = {}) => {
      ctx.check?.();
      const card = ctx.compare();
      const r = card ? await card.runWith(a) : { error: 'no_file' };
      if (r.error === 'no_file') bad('No file is chosen. Ask the person to open View, Views, Compare with a file and choose the file, then call compare_file again.');
      if (r.error === 'busy') bad('A comparison is running. Try again when it has finished.');
      if (r.error) bad('The comparison did not finish. ' + (r.note || ''));
      return r;
    } },
];
