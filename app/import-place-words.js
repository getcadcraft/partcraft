/* SPDX-License-Identifier: Apache-2.0 */
/**
 * import-place-words.js — 0.16 MW.1648: the words of Place a scan. The English stands here until the keys are in lang/en.json
 * (a translator note stands above each); `tp` takes the language file's string as soon as it has one. DOM-free.
 */
import { t, has, fill, lazyStrings } from './i18n.js';

export const SCAN_WORDS = {
  // translator: error when a part file holds a damaged position of an imported mesh
  'model.part.file.import_place_bad': 'An imported mesh in this file has a position that cannot be read.',
  // translator: command name and title: put an imported scan (mesh) where it belongs
  'mw1648.name': 'Place a scan',
  // translator: title of the panel; {name} is the import step's name
  'mw1648.title': 'Place a scan: {name}',
  // translator: small card after a mesh is imported as a reference body; {name} is the file step's name
  'mw1648.offer': '{name} is kept as a scan to model from. Put it where it belongs?',
  // translator: button on that card
  'mw1648.not_now': 'Not now',
  // translator: status when the command cannot be used on the selected step
  'mw1648.pick': 'Select an imported mesh first, then Place a scan.',
  // translator: status while the panel is open
  'mw1648.hint': 'Choose a way, then OK to keep the position. Esc puts the scan back.',
  // translator: accessible name of the row of four ways
  'mw1648.how': 'How to place it',
  // translator: tab: type a move and a turn
  'mw1648.mode.typed': 'Typed',
  // translator: tab: match three points
  'mw1648.mode.three': 'Three points',
  // translator: tab: lay a flat area on a plane
  'mw1648.mode.flat': 'Flat area',
  // translator: tab: fit automatically onto the part
  'mw1648.mode.fit': 'Best fit',
  // translator: label of the choice of pivot for the turns
  'mw1648.about': 'Turn about',
  // translator: choice: the scan's own center
  'mw1648.about.middle': 'The scan\'s middle',
  // translator: choice: the origin of the part
  'mw1648.about.origin': 'The origin',
  // translator: field label
  'mw1648.move_x': 'Move X (mm)',
  // translator: field label
  'mw1648.move_y': 'Move Y (mm)',
  // translator: field label
  'mw1648.move_z': 'Move Z (mm)',
  // translator: field label: rotation about X
  'mw1648.turn_x': 'Turn about X (degrees)',
  // translator: field label: rotation about Y
  'mw1648.turn_y': 'Turn about Y (degrees)',
  // translator: field label: rotation about Z
  'mw1648.turn_z': 'Turn about Z (degrees)',
  // translator: error for a typed field
  'mw1648.bad_number': 'That is not a number this can use.',
  // translator: the total of all placement so far; {x} {y} {z} are distances with units, {a} an angle
  'mw1648.total': 'Moved {x}, {y}, {z}; turned {a}°.',
  // translator: instruction; {n} is 1 to 3
  'mw1648.three.click_scan': 'Click point {n} on the scan.',
  // translator: instruction; {n} is 1 to 3
  'mw1648.three.click_part': 'Click where point {n} belongs: a corner, snap mark or sketch point of the part, or type it below.',
  // translator: instruction when all six points are set
  'mw1648.three.done': 'All three pairs are set.',
  // translator: row label; {n} is 1 to 3
  'mw1648.three.pair': 'Point {n} goes to',
  // translator: distance still between a pair; {d} a length with unit
  'mw1648.three.left': 'Left over: {d}',
  // translator: button: forget the picked points
  'mw1648.three.again': 'Pick again',
  // translator: error for a typed point
  'mw1648.three.bad_point': 'Type three lengths: x, y, z.',
  // translator: status: the click was not on the scan
  'mw1648.three.miss_scan': 'Click on the scan.',
  // translator: status: the click was not near a point of the part
  'mw1648.three.miss_part': 'Click near a corner, snap mark or sketch point of the part, or type the point.',
  // translator: refusal
  'mw1648.three.from_line': 'The three points on the scan lie on one line, so they do not fix a position. Pick again with one point off that line.',
  // translator: refusal
  'mw1648.three.to_line': 'The three places on the part lie on one line, so they do not fix a position. Choose one off that line.',
  // translator: status; {d} the largest leftover distance with unit
  'mw1648.three.applied': 'Placed by the three pairs. Largest distance left over: {d}.',
  // translator: instruction
  'mw1648.flat.click_scan': 'Click a flat area on the scan.',
  // translator: instruction; {n} triangles found, {d} how far they stand from one plane
  'mw1648.flat.then_plane': 'Flat area of {n} triangles (within {d} of a plane). Now click a flat face of the part or a plane, or choose one below.',
  // translator: field label: how far a triangle may tilt from the area and still belong to it
  'mw1648.flat.angle': 'Area tolerance (degrees)',
  // translator: error for the tolerance field
  'mw1648.flat.bad_angle': 'Type an angle above 0 and at most 45 degrees.',
  // translator: label of the choice of plane
  'mw1648.flat.plane': 'Lay it on',
  // translator: first entry of the plane list and status
  'mw1648.flat.pick_plane': 'Choose a plane or click a flat face',
  // translator: button: turn the area to face the other side
  'mw1648.flat.flip': 'Flip',
  // translator: status: no flat area there
  'mw1648.flat.none': 'No flat area was found there. Try a larger tolerance.',
  // translator: status: the click was not on the scan
  'mw1648.flat.miss': 'Click on the scan.',
  // translator: refusal
  'mw1648.flat.not_flat': 'That face is not flat. Click a flat face or a plane.',
  // translator: status
  'mw1648.flat.applied': 'The flat area lies on the plane. Flip turns it the other way.',
  // translator: base plane name
  'mw1648.plane.top': 'Top plane',
  // translator: base plane name
  'mw1648.plane.front': 'Front plane',
  // translator: base plane name
  'mw1648.plane.right': 'Right plane',
  // translator: explanation in the Best fit tab
  'mw1648.fit.intro': 'Moves and turns the scan until it sits on the bodies of the part as closely as it can. Put it roughly in place first if the result is wrong.',
  // translator: button
  'mw1648.fit.go': 'Fit to the part',
  // translator: title of the busy card
  'mw1648.fit.working': 'Fitting the scan to the part',
  // translator: status
  'mw1648.fit.stopped': 'Stopped. The scan was not moved.',
  // translator: refusal
  'mw1648.fit.nothing': 'The part has no body to fit the scan to. Model one first, or use another way.',
  // translator: result; {d} a length with unit
  'mw1648.fit.left': 'Distance left (root mean square): {d}',
  // translator: button
  'mw1648.ok': 'OK',
  // translator: button
  'mw1648.cancel': 'Cancel',
  // translator: button: put the scan back where the file has it
  'mw1648.clear': 'Clear placement',
  // translator: status
  'mw1648.cleared': 'The scan is back where the file has it.',
  // translator: status after Cancel or Escape
  'mw1648.put_back': 'Placement cancelled.',
  // translator: status
  'mw1648.no_change': 'Nothing was changed.',
  // translator: status; {name} is the step
  'mw1648.done': '{name} placed. Undo puts it back.',
  // translator: message when the Reference tick is removed from an open mesh
  'mw1648.open_ref': 'This mesh does not close, so it cannot be a solid body. It stays a reference to model from.',
  // translator: button in the import box of a mesh that does not close
  'mw1648.keep_scan': 'Keep as a scan to model from',
  // translator: line in the import box of a mesh that does not close, above the choice of its unit and up axis
  'mw1648.keep_note': 'You can still keep it as a scan to model from: a see-through reference body, with the unit and up axis below.',
  // translator: button in the import box of a mesh that does not close, when a part is already open
  'mw1648.keep_scan_add': 'Add to this part as a scan',
  // translator: button in the properties of an imported mesh
  'mw1648.place_row': 'Place a scan',
};

/** The string for key: the language file's own when it has one, else the English above. */
export const tp = (key, vars = {}) => (has(key) || SCAN_WORDS[key] === undefined ? t(key, vars) : fill(SCAN_WORDS[key], vars));

/** Put the English into the page's catalog for keys read by others (the command list): a language file's entry always wins. */
export function registerScanWords() {
  const strings = lazyStrings();
  for (const [k, v] of Object.entries(SCAN_WORDS)) if (!has(k)) strings[k] = v;
}
