/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mesh-unit-words.js — 0.16 MW.1714: the words of the unit of mesh files. The English stands here until the keys are in lang/en.json
 * (a translator note stands above each); `uw` takes the language file's string as soon as it has one.
 */
import { t, has, fill } from './i18n.js';

export const MESH_UNIT_WORDS = {
  // translator: label of a select in the part's properties: the unit the numbers in exported mesh files are written in
  'mw1714.field': 'Unit of mesh files',
  // translator: note under that select
  'mw1714.field.note': 'Used by Export to STL, 3MF, OBJ, AMF and VRML: it changes the numbers in those files, not the part. Files for the print plate or a slicer stay in millimeters. STL and OBJ have no standard unit: the unit is written in the file, and other programs ignore it.',
  // translator: status line after that select changed; {unit} = millimeters, meters or inches
  'mw1714.unit.set': 'Unit of mesh files: {unit}.',
  // translator: label of a select: the unit of the numbers in .glb and .gltf files
  'mw1714.gltf.field': 'glTF unit',
  // translator: option of that select
  'mw1714.gltf.opt.m': 'Meters (standard)',
  // translator: option of that select
  'mw1714.gltf.opt.mm': 'Millimeters',
  // translator: note under that select
  'mw1714.gltf.note': 'For GLB and glTF text files. The glTF unit is the meter: other programs will read millimeter numbers as meters, 1000 times larger.',
  // translator: status line after that select changed; {what} = the chosen option
  'mw1714.gltf.set': 'glTF unit: {what}.',
  // translator: status line after an STL export in meters or inches; {unit} = meters or inches
  'mw1714.done.stl': 'Exported {file} (binary, {unit}, {n} triangles). Other programs do not read the unit from an STL.',
  // translator: status line after a 3MF export in meters or inches
  'mw1714.done.3mf': 'Exported {file} (numbers in {unit}).',
  // translator: status line after an OBJ or glTF export; {unit} = millimeters, meters or inches
  'mw1714.done.mesh': 'Saved {file}: {n} triangles, numbers in {unit}.',
};

/** The string for key: the language file's own when it has one, else the English above. */
export const uw = (key, vars = {}) => (has(key) || MESH_UNIT_WORDS[key] === undefined ? t(key, vars) : fill(MESH_UNIT_WORDS[key], vars));
