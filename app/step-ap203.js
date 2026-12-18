/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: STEP file content. */
/**
 * step-ap203.js — a STEP file as AP203 edition 2 (ISO 10303-203:2011), the third choice beside AP242 and AP214 (DOM-free).
 *
 * The writers (step-exact.js, export.js stepFaceted, brep.js stepText) write one product structure (ISO 10303-41), geometry
 * (-42) and color presentation (-46: STYLED_ITEM … COLOUR_RGB, MECHANICAL_DESIGN_GEOMETRIC_PRESENTATION_REPRESENTATION), which
 * edition 2 of AP203 shares with AP242 and AP214. So an AP203 file is that file with the protocol's own names: FILE_SCHEMA,
 * APPLICATION_CONTEXT and APPLICATION_PROTOCOL_DEFINITION. Geometry and colors are not touched. MATERIAL_DESIGNATION is left
 * out; the material's name and density stay in the file as properties of the part (step-material.js), which step/read.js reads.
 * Edition 1's configuration management records (people, approvals, security classification) are not part of what is written.
 */
export const AP203_SCHEMA = 'AP203_CONFIGURATION_CONTROLLED_3D_DESIGN_OF_MECHANICAL_PARTS_AND_ASSEMBLIES_MIM_LF { 1 0 10303 403 2 1 2 }';
const AP203_PROTOCOL = 'ap203_configuration_controlled_3d_design_of_mechanical_parts_and_assemblies_mim_lf';
const AP203_CONTEXT = 'configuration controlled 3d designs of mechanical parts and assemblies';

const S = "'(?:[^']|'')*'";   // a Part 21 string (a quote inside is doubled)
const CONTEXT_RE = new RegExp(`(=\\s*)APPLICATION_CONTEXT\\s*\\(\\s*${S}\\s*\\)`, 'g');
const PROTOCOL_RE = new RegExp(`(=\\s*)APPLICATION_PROTOCOL_DEFINITION\\s*\\(\\s*${S}\\s*,\\s*${S}\\s*,\\s*\\d+\\s*,\\s*(#\\d+)\\s*\\)`, 'g');
const DESIGNATION_RE = new RegExp(`^#\\d+\\s*=\\s*MATERIAL_DESIGNATION\\s*\\((?:${S}|[^';])*\\)\\s*;[ \\t]*\\r?\\n`, 'gm');

/** STEP text from one of our writers → the same file as AP203 edition 2. Running it twice changes nothing more. */
export function asAp203(text) {
  const at = text.indexOf('DATA;');
  if (at < 0) return text;
  const head = text.slice(0, at).replace(/FILE_SCHEMA\s*\(\s*\([^;]*?\)\s*\)\s*;/, `FILE_SCHEMA(('${AP203_SCHEMA}'));`);
  const data = text.slice(at)
    .replace(CONTEXT_RE, `$1APPLICATION_CONTEXT('${AP203_CONTEXT}')`)
    .replace(PROTOCOL_RE, `$1APPLICATION_PROTOCOL_DEFINITION('international standard','${AP203_PROTOCOL}',2011,$2)`)
    .replace(DESIGNATION_RE, '');
  return head + data;
}

/** The STEP schema a menu command or export kind names: …203 → 'AP203', …214 → 'AP214', else 'AP242'. */
export const stepSchemaOf = (cmd) => (/203/.test(cmd) ? 'AP203' : /214/.test(cmd) ? 'AP214' : 'AP242');
