/* SPDX-License-Identifier: Apache-2.0 */
/**
 * form-mesh-words.js — MW.1688: the words of a finished Form as a body, and of Thicken and Shell of it. The English stands
 * here until the keys are in lang/en.json (a translator note stands beside each); `fm` takes the language file's string as
 * soon as it has one. DOM-free.
 */
import { t, has, fill } from './i18n.js';

export const FORM_MESH_WORDS = {
  // translator: error on a Form step; the smooth surface of the control cage passes through itself. {x} {y} {z} are millimeters
  'form.body.crosses': 'The form’s surface crosses itself near X {x}, Y {y}, Z {z}. Move cage points apart so that it does not.',
  // translator: error on a Form step; the cage cannot make a solid or a surface (edges shared by three faces, or faces turned against each other)
  'form.body.not_solid': 'This cage does not make one clean surface: an edge is shared by more than two faces, or two neighboring faces are turned against each other.',
  // translator: error; Thicken or Shell was given a zero or negative wall thickness
  'form.wall.positive': 'The thickness has to be more than 0.',
  // translator: error; the wall is thicker than the tightest bend allows. {t} and {r} are millimeters, {x} {y} {z} a point, {face} a cage face number
  'form.wall.curvature': 'A {t} mm wall does not fit: toward that side the surface bends with a radius of about {r} mm near X {x}, Y {y}, Z {z} (cage face {face}, marked in the view). Use a smaller thickness or the other side.',
  // translator: error; the offset wall would pass through itself. {t} millimeters, {x} {y} {z} a point
  'form.wall.crosses': 'A {t} mm wall would cross itself near X {x}, Y {y}, Z {z} (marked in the view). Use a smaller thickness or the other side.',
  // translator: error on a Thicken step; the form it names is gone, was not built, or an earlier step already used it
  'form.thicken.gone': 'The form to thicken is not there: it was not built, or an earlier Thicken used it.',
  // translator: error on a Thicken or Shell step; other steps have changed the form's body (a hole, a joined boss) before this one. {name} is the step
  'form.wall.changed': 'Other steps changed the body of {name} before this one. Move this step to directly after the form (before holes, cuts and joins).',
  // translator: error on a Shell step; an open surface has no inside to hollow. {name} is the form step
  'form.shell.sheet': '{name} is a surface, not a solid. Use Thicken to give it a wall.',
  // translator: error on a Shell step; a face to open is no longer in the form's cage. {face} is the face's name
  'form.shell.face_gone': 'The face to open ({face}) is not in the form any more.',
  // translator: error on a Shell step of a form; every face was picked as an opening
  'form.shell.all_open': 'Every cage face is picked as an opening: nothing would be left.',
  // translator: error on a Shell step of a form; per-face wall thicknesses are not offered for forms
  'form.shell.walls': 'A form’s shell has one wall thickness. Take off the separate face thicknesses.',
  // translator: hint when Thicken is used and the part has no finished form
  'form.thicken.need': 'Thicken works on a finished form. Make one in the Form workspace and press Finish.',
  // translator: row label in the panel of a Form step
  'form.panel.body': 'Body',
  // translator: value beside "Body" for a closed form; {n} triangles
  'form.panel.solid': 'Solid, {n} triangles',
  // translator: value beside "Body" for an open form; {n} triangles
  'form.panel.surface': 'Surface (open), {n} triangles',
  // translator: value beside "Body" when the form step did not build
  'form.panel.none': 'Not built',
  // translator: the Level list of a Form step: the fineness the Form workspace itself draws with
  'form.panel.level_auto': 'Auto (as drawn in Form)',
  // translator: choice in the Side list of Thicken: the wall goes to the side the form's faces look to
  'form.side.out': 'Outside',
  // translator: choice in the Side list of Thicken: the wall goes to the other side
  'form.side.in': 'Inside',
  // translator: choice in the Side list of Thicken: half the thickness to each side
  'form.side.both': 'Both (half each way)',
  // translator: note under the panel of a Form step
  'form.panel.note': 'The form is built as flat triangles that follow the smooth surface; a finer setting follows it closer. An open cage gives a surface: Thicken gives it a wall.',
  // translator: note under the panel of a Thicken step of a form
  'form.panel.thicken_note': 'The wall runs straight out from the smooth surface. Outside is the side the cage faces look to.',
};

export const fm = (key, vars = {}) => (has(key) || !(key in FORM_MESH_WORDS) ? t(key, vars) : fill(FORM_MESH_WORDS[key], vars));
