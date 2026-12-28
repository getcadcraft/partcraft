/* SPDX-License-Identifier: Apache-2.0 */
/**
 * tool-clips-data.js — one short moving picture per sketch tool, as data (played by tool-clips.js). The picture is 160 x 100,
 * y down. A script shows the clicks a tool asks for and what each click makes; the order of clicks follows the tool's code
 * (sketch-draw-shapes.js, sketch-draw-curves.js, sketchview.js) and its help.
 *
 * Script: { topic, at? (help heading anchor), key?, group, given? [shapes], steps [step] }
 * Steps: C click at a point · G drag (from, to) · M move the pointer · K a key · N a typed number (and Enter).
 *   Every step names its words (tool-clips-words.js) and the shapes that exist after it (`add`, `off` removes by id).
 *   `pre` shapes show while the pointer is on the way to the step (the tool's dashed preview).
 * Shapes: L line · CI circle · A arc (angles in degrees, counterclockwise as seen) · EL ellipse · SP spline through points ·
 *   QD conic · PL polyline · PT point · DIM dimension · TX text · PART the part behind the sketch · CARD a small window.
 *   Flags: d dashed (preview), k construction, g ghost (red: will be removed), h highlighted (picked), id.
 */
const L = (x1, y1, x2, y2, f) => ({ t: 'l', p: [x1, y1, x2, y2], ...f });
const CI = (x, y, r, f) => ({ t: 'c', p: [x, y, r], ...f });
const A = (x, y, r, a0, a1, f) => ({ t: 'a', p: [x, y, r, a0, a1], ...f });
const EL = (x, y, rx, ry, f) => ({ t: 'e', p: [x, y, rx, ry], ...f });
const EA = (x, y, rx, ry, a0, a1, f) => ({ t: 'e', p: [x, y, rx, ry], arc: [a0, a1], ...f });
const SP = (p, f) => ({ t: 's', p, ...f });
const QD = (p, f) => ({ t: 'q', p, ...f });
const PL = (p, f) => ({ t: 'pl', p, ...f });
const PT = (x, y, f) => ({ t: 'pt', p: [x, y], ...f });
const DIM = (x1, y1, x2, y2, v, f) => ({ t: 'dim', p: [x1, y1, x2, y2], v, ...f });
const TX = (x, y, v, f) => ({ t: 'tx', p: [x, y], v, ...f });
const PART = (p) => ({ t: 'part', p });
const CARD = (x, y, w, h, v, f) => ({ t: 'card', p: [x, y, w, h], v, ...f });
const D = { d: 1 }, K_ = { k: 1 }, H = { h: 1 }, GH = { g: 1 };

const C = (at, say, add = [], o) => ({ do: 'click', at, say, add, ...o });
const G = (from, at, say, add = [], o) => ({ do: 'drag', from, at, say, add, ...o });
const M = (at, say, add = [], o) => ({ do: 'move', at, say, add, ...o });
const K = (key, say, add = [], o) => ({ do: 'key', key, say, add, ...o });
const N = (text, say, add = [], o) => ({ do: 'type', key: text, say, add, ...o });

// shared start sketches (the scripts built on them are each their own)
const rectGiven = (x1, y1, x2, y2) => [L(x1, y1, x2, y1, { id: 't' }), L(x2, y1, x2, y2, { id: 'r' }), L(x2, y2, x1, y2, { id: 'b' }), L(x1, y2, x1, y1, { id: 'l' })];
const cornerGiven = () => [L(40, 75, 40, 30, { id: 'v' }), L(40, 75, 120, 75, { id: 'h' })];
const chamferSteps = (say, typed) => {
  const out = [C([55, 72], 'click_corner_inside', [], { pre: [L(40, 75, 40, 30, H)] })];
  typed.forEach(([v, w]) => out.push(N(v, w)));
  out[out.length - 1].add = [L(40, 30, 40, 55, { id: 'v2' }), L(40, 55, 60, 75), L(60, 75, 120, 75, { id: 'h2' })];
  out[out.length - 1].off = ['v', 'h'];
  return out;
};
const PART_BOX = () => PART([30, 34, 110, 34, 130, 58, 130, 84, 50, 84, 30, 60]);
const KEY = { 'tool-line': 'L', 'tool-rect': 'R', 'tool-circle': 'C', 'tool-arc': 'A', 'tool-point': 'P', 'tool-centerline': 'N', 'tool-fillet': 'F', 'tool-spline': 'B', 'tool-trim': 'T', 'tool-dimension': 'D', 'tool-extend': 'E', 'tool-offset': 'O', 'tool-mirror': 'M' };

const def = (group, topic, at, steps, given) => ({ group, topic, at, steps, given: given || [] });

export const CLIPS = {
  // ---------------------------------------------------------------- lines and points
  'tool-line': def('lines', 'sketch-basics', '', [
    C([30, 70], 'click_start', [PT(30, 70)]),
    C([70, 30], 'click_next', [L(30, 70, 70, 30)]),
    C([120, 45], 'click_next', [L(70, 30, 120, 45)]),
    K('Esc', 'esc_end'),
  ]),
  'tool-centerline': def('lines', 'sketch-basics', '', [
    C([80, 15], 'click_start', [PT(80, 15)]),
    C([80, 85], 'click_end', [L(80, 15, 80, 85, K_)]),
    K('Esc', 'esc_end'),
  ]),
  'tool-line-mid': def('lines', 'sketch-shapes', 'line-from-its-midpoint', [
    C([80, 55], 'click_middle', [PT(80, 55)]),
    C([125, 30], 'click_one_end', [L(35, 80, 125, 30), PT(80, 55)], { pre: [L(35, 80, 125, 30, D)] }),
  ]),
  'tool-point': def('lines', 'sketch-basics', '', [
    C([55, 40], 'click_point', [PT(55, 40)]),
    C([105, 62], 'click_point', [PT(105, 62)]),
  ]),
  'tool-freehand': def('lines', 'sketch-curves', 'draw-freehand', [
    G([25, 65], [135, 45], 'drag_stroke', [SP([25, 65, 45, 38, 70, 32, 95, 55, 115, 68, 135, 45])], { pre: [SP([25, 65, 45, 38, 70, 32, 95, 55, 115, 68, 135, 45], D)] }),
    M([140, 30], 'let_go_becomes', []),
  ]),

  // ---------------------------------------------------------------- rectangles
  'tool-rect': def('rects', 'sketch-basics', '', [
    C([40, 25], 'click_corner', [PT(40, 25)]),
    C([120, 75], 'click_opposite', rectGiven(40, 25, 120, 75), { pre: rectGiven(40, 25, 120, 75).map((s) => ({ ...s, d: 1, id: undefined })) }),
  ]),
  'tool-rect-center': def('rects', 'sketch-shapes', 'rectangles', [
    C([80, 50], 'click_center', [PT(80, 50)]),
    C([125, 75], 'click_corner', [...rectGiven(35, 25, 125, 75), L(35, 25, 125, 75, K_), PT(80, 50)]),
  ]),
  'tool-rect-3p': def('rects', 'sketch-shapes', 'rectangles', [
    C([35, 60], 'click_side_start', [PT(35, 60)]),
    C([105, 32], 'click_side_end', [L(35, 60, 105, 32)]),
    C([82, 77], 'click_height', [L(105, 32, 117.3, 62.6), L(117.3, 62.6, 47.3, 90.6), L(47.3, 90.6, 35, 60)]),
  ]),
  'tool-rect-rounded': def('rects', 'sketch-shapes', 'rectangles', [
    C([35, 22], 'click_corner', [PT(35, 22)]),
    C([125, 78], 'click_opposite', rectGiven(35, 22, 125, 78).map((s) => ({ ...s, d: 1 }))),
    N('10', 'type_radius', [
      L(45, 22, 115, 22), L(125, 32, 125, 68), L(115, 78, 45, 78), L(35, 68, 35, 32),
      A(115, 32, 10, 0, 90), A(45, 32, 10, 90, 180), A(45, 68, 10, 180, 270), A(115, 68, 10, 270, 360),
    ], { off: ['t', 'r', 'b', 'l'] }),
  ]),

  // ---------------------------------------------------------------- circles
  'tool-circle': def('circles', 'sketch-basics', '', [
    C([80, 50], 'click_center', [PT(80, 50)]),
    C([112, 50], 'click_on_circle', [CI(80, 50, 32)], { pre: [CI(80, 50, 32, D)] }),
  ]),
  'tool-circle-2p': def('circles', 'sketch-shapes', 'circles', [
    C([45, 60], 'click_diameter_start', [PT(45, 60)]),
    C([115, 40], 'click_diameter_end', [CI(80, 50, 36.4), L(45, 60, 115, 40, D)]),
  ]),
  'tool-circle-3p': def('circles', 'sketch-shapes', 'circles', [
    C([50, 50], 'click_through', [PT(50, 50)]),
    C([80, 20], 'click_through', [PT(80, 20)]),
    C([110, 50], 'click_through', [CI(80, 50, 30), PT(110, 50)]),
  ]),
  'tool-circle-tangent': def('circles', 'sketch-shapes', 'circles', [
    C([50, 62], 'click_touch', [L(20, 80, 80, 20, { id: 'x', h: 1 })]),
    C([110, 62], 'click_touch', [L(80, 20, 140, 80, { id: 'y', h: 1 })]),
    C([80, 82], 'click_touch', [CI(80, 61.8, 18.2)]),
  ], [L(20, 80, 80, 20), L(80, 20, 140, 80), L(140, 80, 20, 80)]),

  // ---------------------------------------------------------------- polygons
  'tool-polygon': def('polygons', 'sketch-tools', 'polygons-and-slots', [
    C([80, 50], 'click_center', [PT(80, 50)]),
    C([112, 50], 'click_corner', [PT(112, 50)]),
    N('6', 'type_sides', [PL([112, 50, 96, 22.3, 64, 22.3, 48, 50, 64, 77.7, 96, 77.7], { z: 1 }), CI(80, 50, 32, K_)]),
  ]),
  'tool-polygon-side': def('polygons', 'sketch-shapes', 'polygons', [
    C([62, 80], 'click_side_start', [PT(62, 80)]),
    C([98, 80], 'click_side_end', [L(62, 80, 98, 80)]),
    N('5', 'type_sides', [PL([62, 80, 98, 80, 109.1, 45.8, 80, 24.7, 50.9, 45.8], { z: 1 })]),
  ]),
  'tool-polygon-around': def('polygons', 'sketch-shapes', 'polygons', [
    C([80, 50], 'click_center', [PT(80, 50)]),
    C([80, 80], 'click_side_middle', [CI(80, 50, 30, K_)]),
    N('6', 'type_sides', [PL([97.3, 80, 62.7, 80, 45.4, 50, 62.7, 20, 97.3, 20, 114.6, 50], { z: 1 })]),
  ]),

  // ---------------------------------------------------------------- slots
  'tool-slot': def('slots', 'sketch-tools', 'polygons-and-slots', [
    C([50, 50], 'click_end_center', [PT(50, 50)]),
    C([110, 50], 'click_other_end', [PT(110, 50), L(50, 50, 110, 50, D)]),
    C([80, 30], 'click_width', [L(50, 30, 110, 30), L(50, 70, 110, 70), A(110, 50, 20, 270, 450), A(50, 50, 20, 90, 270)]),
  ]),
  'tool-slot-overall': def('slots', 'sketch-shapes', 'slots', [
    C([25, 50], 'click_tip', [PT(25, 50)]),
    C([135, 50], 'click_other_tip', [L(25, 50, 135, 50, D)]),
    C([80, 68], 'click_width', [L(43, 32, 117, 32), L(43, 68, 117, 68), A(117, 50, 18, 270, 450), A(43, 50, 18, 90, 270)]),
  ]),
  'tool-slot-center': def('slots', 'sketch-shapes', 'slots', [
    C([80, 50], 'click_slot_middle', [PT(80, 50)]),
    C([120, 50], 'click_end_center', [PT(120, 50), PT(40, 50), L(40, 50, 120, 50, K_)]),
    C([80, 66], 'click_width', [L(40, 34, 120, 34), L(40, 66, 120, 66), A(120, 50, 16, 270, 450), A(40, 50, 16, 90, 270)]),
  ]),
  'tool-slot-arc': def('slots', 'sketch-shapes', 'slots', [
    C([80, 90], 'click_arc_center', [PT(80, 90)]),
    C([38, 60], 'click_first_end', [PT(38, 60)]),
    C([122, 60], 'click_other_end_turn', [A(80, 90, 51.6, 35.5, 144.5, D), PT(122, 60)]),
    C([80, 28], 'click_width', [A(80, 90, 62, 35.5, 144.5), A(80, 90, 42, 35.5, 144.5), A(38, 60, 10, 144.5, 324.5), A(122, 60, 10, 215.5, 395.5)]),
  ]),

  // ---------------------------------------------------------------- arcs
  'tool-arc': def('arcs', 'sketch-basics', '', [
    C([60, 72], 'click_center', [PT(60, 72)]),
    C([108, 72], 'click_start', [PT(108, 72)]),
    C([60, 24], 'click_end_pointer_way', [A(60, 72, 48, 0, 90)], { pre: [A(60, 72, 48, 0, 90, D)] }),
  ]),
  'tool-arc-3p': def('arcs', 'sketch-arc-methods', 'steps', [
    C([40, 70], 'click_start', [PT(40, 70)]),
    C([80, 30], 'click_second', [PT(80, 30)]),
    C([120, 70], 'click_end', [A(80, 70, 40, 0, 180), PT(120, 70)]),
  ]),
  'tool-arc-sce': def('arcs', 'sketch-arc-methods', 'steps', [
    C([120, 70], 'click_start', [PT(120, 70)]),
    C([75, 70], 'click_center', [PT(75, 70), L(75, 70, 120, 70, D)]),
    C([75, 25], 'click_end', [A(75, 70, 45, 0, 90)]),
  ]),
  'tool-arc-sca': def('arcs', 'sketch-arc-methods', 'steps', [
    C([125, 75], 'click_start', [PT(125, 75)]),
    C([75, 75], 'click_center', [PT(75, 75)]),
    N('120', 'type_angle', [A(75, 75, 50, 0, 120), L(75, 75, 125, 75, D), L(75, 75, 50, 31.7, D)]),
  ]),
  'tool-arc-scl': def('arcs', 'sketch-arc-methods', 'steps', [
    C([115, 70], 'click_start', [PT(115, 70)]),
    C([70, 70], 'click_center', [PT(70, 70)]),
    N('64', 'type_chord', [A(70, 70, 45, 0, 90.6), L(115, 70, 69.5, 25, D)]),
  ]),
  'tool-arc-sea': def('arcs', 'sketch-arc-methods', 'steps', [
    C([120, 68], 'click_start', [PT(120, 68)]),
    C([40, 68], 'click_end', [PT(40, 68)]),
    N('90', 'type_angle', [A(80, 108, 56.6, 45, 135)]),
  ]),
  'tool-arc-sed': def('arcs', 'sketch-arc-methods', 'steps', [
    C([40, 72], 'click_start', [PT(40, 72)]),
    C([120, 72], 'click_end', [PT(120, 72)]),
    N('90', 'type_direction', [A(80, 72, 40, 0, 180), L(40, 72, 40, 30, D)]),
  ]),
  'tool-arc-ser': def('arcs', 'sketch-arc-methods', 'steps', [
    C([115, 62], 'click_start', [PT(115, 62)]),
    C([45, 62], 'click_end', [PT(45, 62)]),
    N('45', 'type_radius', [A(80, 90.3, 45, 38.9, 141.1)]),
  ]),
  'tool-arc-cse': def('arcs', 'sketch-arc-methods', 'steps', [
    C([95, 50], 'click_center', [PT(95, 50)]),
    C([130, 50], 'click_start', [L(95, 50, 130, 50, D), PT(130, 50)]),
    C([95, 85], 'click_end', [A(95, 50, 35, 0, 270)]),
  ]),
  'tool-arc-csa': def('arcs', 'sketch-arc-methods', 'steps', [
    C([60, 80], 'click_center', [PT(60, 80)]),
    C([110, 80], 'click_start', [PT(110, 80)]),
    N('70', 'type_angle', [A(60, 80, 50, 0, 70), L(60, 80, 110, 80, D), L(60, 80, 77.1, 33, D)]),
  ]),
  'tool-arc-csl': def('arcs', 'sketch-arc-methods', 'steps', [
    C([80, 82], 'click_center', [PT(80, 82)]),
    C([130, 82], 'click_start', [PT(130, 82)]),
    N('71', 'type_chord', [A(80, 82, 50, 0, 90.5), L(130, 82, 79.6, 32, D)]),
  ]),
  'tool-arc-con': def('arcs', 'sketch-arc-methods', 'steps', [
    C([120, 40], 'click_next_end', [A(85, 47.5, 35.8, 282, 372, {}), PT(120, 40)], { pre: [L(30, 75, 85, 75, H)] }),
    C([135, 75], 'click_next_end', [A(135.8, 57, 18.6, 130, 268)]),
  ], [L(30, 82.5, 92.4, 82.5)]),
  'tool-tangent-arc': def('arcs', 'sketch-curves', 'tangent-arc', [
    C([70, 70], 'click_along_curve', [PT(70, 70, H)]),
    C([115, 35], 'click_arc_end', [A(70, 23.6, 46.4, 270, 345.8), PT(115, 35)], { pre: [A(70, 23.6, 46.4, 270, 345.8, D)] }),
  ], [L(25, 70, 135, 70)]),

  // ---------------------------------------------------------------- curves
  'tool-spline': def('curves', 'sketch-tools', 'splines', [
    C([25, 70], 'click_through', [PT(25, 70)]),
    C([60, 28], 'click_through', [SP([25, 70, 60, 28], { id: 's1' }), PT(60, 28)]),
    C([100, 68], 'click_through', [SP([25, 70, 60, 28, 100, 68], { id: 's2' }), PT(100, 68)], { off: ['s1'] }),
    C([135, 35], 'click_through', [PT(135, 35)]),
    K('Enter', 'enter_end', [SP([25, 70, 60, 28, 100, 68, 135, 35])], { off: ['s2'] }),
  ]),
  'tool-cspline': def('curves', 'sketch-tools', 'splines', [
    C([25, 75], 'click_control', [PT(25, 75)]),
    C([50, 20], 'click_control', [L(25, 75, 50, 20, D), PT(50, 20)]),
    C([110, 20], 'click_control', [L(50, 20, 110, 20, D), PT(110, 20)]),
    C([135, 75], 'click_control', [L(110, 20, 135, 75, D), PT(135, 75)]),
    K('Enter', 'enter_end', [SP([25, 75, 48, 39, 80, 34, 112, 39, 135, 75])]),
  ]),
  'tool-conic': def('curves', 'sketch-curves', 'conic', [
    C([30, 75], 'click_start', [PT(30, 75)]),
    C([130, 75], 'click_end', [PT(130, 75)]),
    C([80, 15], 'click_apex', [PL([30, 75, 80, 15, 130, 75], D), PT(80, 15)]),
    N('0.5', 'type_rho', [QD([30, 75, 80, 15, 130, 75])]),
  ]),
  'tool-ellipse': def('curves', 'sketch-curves', 'ellipse-and-elliptical-arc', [
    C([80, 50], 'click_center', [PT(80, 50)]),
    C([130, 50], 'click_major', [L(80, 50, 130, 50, D), PT(130, 50)]),
    C([80, 26], 'click_minor', [EL(80, 50, 50, 24)], { pre: [EL(80, 50, 50, 24, D)] }),
  ]),
  'tool-ellipse-arc': def('curves', 'sketch-curves', 'ellipse-and-elliptical-arc', [
    C([80, 55], 'click_center', [PT(80, 55)]),
    C([130, 55], 'click_major', [PT(130, 55)]),
    C([80, 25], 'click_minor', [EL(80, 55, 50, 30, D)]),
    C([115, 34], 'click_arc_start', [PT(115, 33.6)]),
    C([45, 77], 'click_arc_end', [EA(80, 55, 50, 30, 45, 225)], { off: ['e1'] }),
  ]),
  'tool-ellipse-box': def('curves', 'sketch-curves', 'ellipse-and-elliptical-arc', [
    C([30, 25], 'click_corner', [PT(30, 25)]),
    C([130, 75], 'click_opposite', [EL(80, 50, 50, 25), PL([30, 25, 130, 25, 130, 75, 30, 75], { z: 1, d: 1 })]),
  ]),
  'tool-blend': def('curves', 'sketch-tools', 'blend-curve', [
    C([58, 62], 'click_near_end', [L(20, 75, 60, 60, { h: 1, id: 'p' })]),
    C([102, 40], 'click_near_end', [L(100, 40, 140, 45, { h: 1, id: 'q' })]),
    M([80, 20], 'blend_made', [SP([60, 60, 74, 53, 87, 43, 100, 40])]),
  ], [L(20, 75, 60, 60), L(100, 40, 140, 45)]),
  'tool-text': def('curves', 'sketch-text', '', [
    C([45, 62], 'click_place_text', [PT(45, 62)]),
    N('AB', 'type_words', [CARD(8, 5, 58, 24, ['Text  AB', '12 mm'])]),
    M([100, 70], 'letters_outline', [PL([45, 62, 56, 34, 62, 34, 74, 62, 68, 62, 65, 54, 53, 54, 50, 62], { z: 1 }), PL([55, 49, 63, 49, 59, 40], { z: 1 }), PL([82, 62, 82, 34, 98, 34, 103, 40, 103, 45, 98, 48, 106, 52, 106, 58, 100, 62], { z: 1 }), PL([88, 39, 96, 39, 96, 45, 88, 45], { z: 1 }), PL([88, 50, 98, 50, 98, 57, 88, 57], { z: 1 })]),
  ]),

  // ---------------------------------------------------------------- chamfers and fillet
  'tool-fillet': def('corners', 'sketch-basics', '', [
    C([40, 75], 'click_corner', [PT(40, 75, H)]),
    N('15', 'type_radius', [A(55, 60, 15, 180, 270), L(40, 30, 40, 60, { id: 'v2' }), L(55, 75, 120, 75, { id: 'h2' })], { off: ['v', 'h'] }),
  ], cornerGiven()),
  'tool-chamfer': def('corners', 'sketch-shapes', 'chamfer-a-sketch-corner', chamferSteps('', [['20', 'type_distance']]), cornerGiven()),
  'tool-chamfer-2d': def('corners', 'sketch-shapes', 'chamfer-a-sketch-corner', [
    C([55, 72], 'click_corner_inside', [], { pre: [L(40, 75, 120, 75, H)] }),
    N('30', 'type_first_distance', [PT(70, 75)]),
    N('15', 'type_second_distance', [L(40, 30, 40, 60), L(40, 60, 70, 75), L(70, 75, 120, 75)], { off: ['v', 'h'] }),
  ], cornerGiven()),
  'tool-chamfer-angle': def('corners', 'sketch-shapes', 'chamfer-a-sketch-corner', [
    C([55, 72], 'click_corner_inside', [], { pre: [L(40, 75, 120, 75, H)] }),
    N('30', 'type_first_distance', [PT(70, 75)]),
    N('30', 'type_chamfer_angle', [L(40, 30, 40, 57.7), L(40, 57.7, 70, 75), L(70, 75, 120, 75), DIM(70, 75, 50, 63.5, '30°')], { off: ['v', 'h'] }),
  ], cornerGiven()),

  // ---------------------------------------------------------------- endless construction lines
  'tool-xline': def('endless', 'sketch-shapes', 'endless-construction-lines', [
    C([45, 65], 'click_through', [PT(45, 65)]),
    C([115, 35], 'click_direction', [L(8, 80.9, 152, 19.1, K_), PT(115, 35)], { pre: [L(8, 80.9, 152, 19.1, D)] }),
  ]),
  'tool-xline-h': def('endless', 'sketch-shapes', 'endless-construction-lines', [
    C([70, 42], 'click_through', [L(8, 42, 152, 42, K_), PT(70, 42)], { pre: [L(8, 42, 152, 42, D)] }),
    C([95, 68], 'click_through', [L(8, 68, 152, 68, K_), PT(95, 68)]),
  ]),
  'tool-xline-v': def('endless', 'sketch-shapes', 'endless-construction-lines', [
    C([55, 50], 'click_through', [L(55, 6, 55, 94, K_), PT(55, 50)], { pre: [L(55, 6, 55, 94, D)] }),
    C([105, 40], 'click_through', [L(105, 6, 105, 94, K_), PT(105, 40)]),
  ]),
  'tool-xline-angle': def('endless', 'sketch-shapes', 'endless-construction-lines', [
    C([80, 50], 'click_through', [PT(80, 50)]),
    N('30', 'type_angle', [L(8, 91.6, 152, 8.4, K_), DIM(80, 50, 105, 50, '30°')]),
  ]),
  'tool-xline-bisect': def('endless', 'sketch-shapes', 'endless-construction-lines', [
    C([60, 72], 'click_line', [L(30, 80, 130, 80, { h: 1 })]),
    C([52, 58], 'click_line', [L(30, 80, 90, 20, { h: 1 })]),
    M([110, 30], 'bisector_made', [L(8, 89.1, 152, 29.5, K_), PT(30, 80)]),
  ], [L(30, 80, 130, 80), L(30, 80, 90, 20)]),
  'tool-xline-parallel': def('endless', 'sketch-shapes', 'endless-construction-lines', [
    C([60, 68], 'click_ref_line', [L(30, 75, 120, 55, { h: 1 })]),
    C([70, 35], 'click_through', [L(8, 48.8, 152, 16.8, K_), PT(70, 35)]),
  ], [L(30, 75, 120, 55)]),
  'tool-xline-perp': def('endless', 'sketch-shapes', 'endless-construction-lines', [
    C([50, 60], 'click_ref_line', [L(20, 60, 140, 60, { h: 1 })]),
    C([95, 30], 'click_through', [L(95, 6, 95, 94, K_), PT(95, 30), PL([95, 52, 103, 52, 103, 60], D)]),
  ], [L(20, 60, 140, 60)]),
  'tool-xline-tangent': def('endless', 'sketch-shapes', 'endless-construction-lines', [
    C([97, 35], 'click_round', [L(56, 9.3, 140, 61.8, K_), PT(97, 35)], { pre: [CI(80, 62, 32, H)] }),
    M([130, 80], 'tangent_made', []),
  ], [CI(80, 62, 32)]),

  // ---------------------------------------------------------------- change what is there
  'tool-trim': def('change', 'sketch-tools', 'trim-and-extend', [
    M([110, 50], 'point_piece_red', [L(80, 50, 140, 50, { g: 1, id: 'gone' })]),
    C([110, 50], 'click_piece', [L(20, 50, 80, 50)], { off: ['a', 'gone'] }),
  ], [L(20, 50, 140, 50, { id: 'a' }), L(80, 15, 80, 85)]),
  'tool-extend': def('change', 'sketch-tools', 'trim-and-extend', [
    M([75, 55], 'point_end', [L(80, 55, 125, 55, { d: 1, id: 'pre' })]),
    C([75, 55], 'click_line_end', [L(30, 55, 125, 55)], { off: ['a', 'pre'] }),
  ], [L(30, 55, 80, 55, { id: 'a' }), L(125, 20, 125, 85)]),
  'tool-offset': def('change', 'sketch-tools', 'offset', [
    C([55, 70], 'click_chain', [PL([40, 70, 80, 70, 80, 30, 120, 30], { h: 1, id: 'ch' })]),
    M([60, 84], 'move_to_side', [PL([40, 84, 94, 84, 94, 44, 120, 44], { d: 1, id: 'pre' })]),
    N('14', 'type_distance', [PL([40, 84, 94, 84, 94, 44, 120, 44]), DIM(68, 70, 68, 84, '14')], { off: ['pre', 'ch'] }),
  ], [PL([40, 70, 80, 70, 80, 30, 120, 30])]),
  'tool-mirror': def('change', 'sketch-tools', 'mirror', [
    C([45, 50], 'click_item', [PL([60, 25, 45, 50, 60, 75], { h: 1 })]),
    K('Enter', 'enter_picked'),
    C([80, 30], 'click_mirror_line', [PL([100, 25, 115, 50, 100, 75])], { pre: [L(80, 12, 80, 88, H)] }),
  ], [PL([60, 25, 45, 50, 60, 75]), L(80, 12, 80, 88, K_)]),
  'tool-sk-move': def('change', 'sketch-edit', '', [
    C([50, 55], 'click_move_from', [PT(50, 55, H)]),
    C([105, 40], 'click_move_to', [CI(105, 40, 20)], { off: ['a'], pre: [CI(105, 40, 20, D), L(50, 55, 105, 40, D)] }),
  ], [CI(50, 55, 20, { id: 'a' })]),
  'tool-sk-copy': def('change', 'sketch-edit', '', [
    C([40, 60], 'click_copy_from', [PT(40, 60, H)]),
    C([110, 60], 'click_copy_to', [PL([95, 48, 125, 48, 125, 72, 95, 72], { z: 1 })], { pre: [L(40, 60, 110, 60, D)] }),
  ], [PL([25, 48, 55, 48, 55, 72, 25, 72], { z: 1 })]),
  'tool-sk-rotate': def('change', 'sketch-edit', '', [
    C([45, 70], 'click_turn_about', [PT(45, 70, H)]),
    N('45', 'type_angle', [PL([45, 70, 87.4, 27.6, 101.5, 41.7, 59.1, 84.1], { z: 1 })], { off: ['a'] }),
  ], [PL([45, 70, 105, 70, 105, 90, 45, 90], { z: 1, id: 'a' })]),
  'tool-sk-scale': def('change', 'sketch-edit', '', [
    C([40, 80], 'click_scale_about', [PT(40, 80, H)]),
    N('2', 'type_factor', [PL([40, 80, 120, 80, 80, 20], { z: 1 })], { off: ['a'] }),
  ], [PL([40, 80, 80, 80, 60, 50], { z: 1, id: 'a' })]),
  'tool-sk-split': def('change', 'sketch-edit', '', [
    C([95, 45], 'click_split_at', [L(25, 70, 95, 45), L(95, 45, 135, 30.7), PT(95, 45)], { off: ['a'] }),
    M([110, 70], 'two_pieces', []),
  ], [L(25, 70, 135, 30.7, { id: 'a' })]),
  'tool-sk-divide': def('change', 'sketch-edit', '', [
    C([80, 50], 'click_divide', [L(25, 50, 135, 50, { h: 1, id: 'h' })]),
    N('4', 'type_pieces', [L(25, 50, 135, 50), PT(52.5, 50), PT(80, 50), PT(107.5, 50)], { off: ['a', 'h'] }),
  ], [L(25, 50, 135, 50, { id: 'a' })]),
  'tool-spline-point': def('change', 'sketch-edit', '', [
    C([80, 34], 'click_on_spline', [PT(80, 34, H)]),
    M([80, 70], 'point_added', [SP([30, 70, 55, 42, 80, 34, 105, 42, 130, 70]), PT(55, 42), PT(105, 42)], { off: ['a'] }),
  ], [SP([30, 70, 55, 42, 80, 34, 105, 42, 130, 70], { id: 'a' })]),
  'tool-spline-end': def('change', 'sketch-edit', '', [
    C([32, 68], 'click_spline_end', [PT(30, 70, H)]),
    N('90', 'type_end_angle', [SP([30, 70, 33, 40, 80, 34, 130, 65]), L(30, 70, 30, 30, D)], { off: ['a'] }),
  ], [SP([30, 70, 80, 34, 130, 65], { id: 'a' })]),

  // ---------------------------------------------------------------- patterns
  'tool-lpattern': def('pattern', 'sketch-tools', 'linked-sketch-patterns', [
    C([30, 60], 'click_first_point', [PT(30, 60)]),
    C([75, 60], 'click_copy_goes', [CI(75, 60, 12, D)]),
    N('3', 'type_copies', [CI(75, 60, 12), CI(120, 60, 12)]),
  ], [CI(30, 60, 12, { h: 1 })]),
  'tool-cpattern': def('pattern', 'sketch-tools', 'linked-sketch-patterns', [
    C([80, 52], 'click_pattern_center', [PT(80, 52)]),
    N('6', 'type_copies', [CI(97, 22.6, 8), CI(63, 22.6, 8), CI(46, 52, 8), CI(63, 81.4, 8), CI(97, 81.4, 8), CI(80, 52, 34, K_)]),
  ], [CI(114, 52, 8, { h: 1 })]),
  'tool-ppattern': def('pattern', 'sketch-tools', 'linked-sketch-patterns', [
    C([80, 40], 'click_path', [SP([25, 70, 60, 42, 100, 40, 135, 62], { h: 1 })]),
    N('4', 'type_copies', [PL([56, 40, 68, 36, 68, 48, 56, 52], { z: 1 }), PL([94, 34, 106, 34, 106, 46, 94, 46], { z: 1 }), PL([129, 56, 141, 56, 141, 68, 129, 68], { z: 1 })]),
  ], [SP([25, 70, 60, 42, 100, 40, 135, 62]), PL([19, 64, 31, 64, 31, 76, 19, 76], { z: 1 })]),

  // ---------------------------------------------------------------- from the part
  'tool-project': def('part', 'sketch-tools', 'project-edges-of-the-part', [
    C([80, 34], 'click_edge', [L(30, 34, 110, 34)], { pre: [L(30, 34, 110, 34, H)] }),
    C([110, 75], 'click_edge', [L(130, 58, 130, 84)], { pre: [L(130, 58, 130, 84, H)] }),
  ], [PART_BOX()]),
  'tool-surface-line': def('part', 'sketch-tools', 'a-line-of-a-surface', [
    N('0.5', 'card_place', [CARD(8, 8, 62, 26, ['Along u', 'Place 0.5']), SP([30, 62, 60, 48, 100, 58, 130, 46], { d: 1, id: 'pre' })]),
    C([39, 29], 'click_add_line', [SP([30, 62, 60, 48, 100, 58, 130, 46])], { off: ['pre'] }),
  ], [PART([25, 45, 70, 30, 135, 40, 135, 75, 80, 85, 25, 78])]),
  'tool-intersect': def('part', 'sketch-tools', 'intersect-and-outline', [
    C([30, 16], 'choose_tool', [L(50, 58, 90, 58), L(90, 58, 110, 76), L(110, 76, 70, 76), L(70, 76, 50, 58)]),
    M([140, 30], 'cut_drawn', []),
  ], [PART_BOX(), CARD(8, 8, 62, 16, ['Intersect'])]),
  'tool-outline': def('part', 'sketch-tools', 'intersect-and-outline', [
    C([30, 16], 'choose_tool', [PL([30, 34, 110, 34, 130, 58, 130, 84, 50, 84, 30, 60], { z: 1 })]),
    M([140, 30], 'outline_drawn', []),
  ], [PART_BOX(), CARD(8, 8, 62, 16, ['Outline'])]),
  'tool-swept': def('part', 'sketch-from', '', [
    C([80, 70], 'click_axis_line', [L(80, 20, 80, 92, { h: 1 })]),
    C([30, 16], 'choose_tool', [PL([80, 25, 118, 25, 112, 55, 128, 85, 80, 85]), PL([80, 25, 42, 25, 48, 55, 32, 85, 80, 85], D)]),
  ], [PART([42, 25, 118, 25, 112, 55, 128, 85, 32, 85, 48, 55]), L(80, 20, 80, 92, K_), CARD(8, 8, 62, 16, ['Swept'])]),

  // ---------------------------------------------------------------- from numbers and files
  'tool-airfoil': def('numbers', 'sketch-from', '', [
    C([30, 60], 'click_leading_edge', [PT(30, 60)]),
    N('2412', 'card_airfoil', [CARD(8, 8, 66, 26, ['2412', 'NACA'])]),
    N('100', 'card_chord', [SP([130, 60, 95, 46, 60, 40, 38, 46, 30, 60]), SP([30, 60, 40, 68, 65, 68, 100, 64, 130, 60])]),
  ]),
  'tool-airfoil-file': def('numbers', 'sketch-from', '', [
    C([35, 62], 'click_leading_edge', [PT(35, 62)]),
    C([30, 16], 'choose_file', [CARD(8, 8, 74, 26, ['shape.dat', '64 points'])]),
    N('100', 'card_chord', [SP([135, 62, 100, 45, 62, 42, 40, 50, 35, 62]), SP([35, 62, 45, 70, 75, 70, 110, 66, 135, 62])]),
  ], [CARD(8, 8, 74, 16, ['Choose file'])]),
  'tool-formula': def('numbers', 'sketch-from', '', [
    C([20, 70], 'click_origin_curve', [PT(20, 70)]),
    N('y=sin(x)', 'card_formula', [CARD(8, 8, 66, 26, ['y = sin(x)', '0 to 10'])]),
    M([150, 90], 'curve_drawn', [SP([20, 70, 36, 48, 52, 70, 68, 92, 84, 70, 100, 48, 116, 70, 132, 92, 148, 70])]),
  ]),
  'tool-svg': def('numbers', 'sketch-from', '', [
    C([30, 16], 'choose_file', [CARD(8, 8, 74, 16, ['logo.svg'])]),
    C([55, 45], 'click_corner_place', [PL([55, 45, 80, 32, 105, 45, 105, 72, 80, 85, 55, 72], { z: 1 }), CI(80, 58, 10)], { pre: [PL([55, 45, 105, 45, 105, 72, 55, 72], { z: 1, d: 1 })] }),
  ], [CARD(8, 8, 74, 16, ['Choose file'])]),

  // ---------------------------------------------------------------- dimensions
  'tool-dimension': def('dims', 'relations-dimensions', '', [
    C([80, 70], 'click_dim_item', [L(40, 70, 120, 70, { h: 1 })]),
    C([80, 40], 'click_dim_place', [DIM(40, 46, 120, 46, '80')]),
    N('90', 'type_size', [L(35, 70, 125, 70), DIM(35, 46, 125, 46, '90')], { off: ['a', 'd1'] }),
  ], [L(40, 70, 120, 70, { id: 'a' })]),
};

// ids the steps refer to
CLIPS['tool-dimension'].steps[1].add[0].id = 'd1';
CLIPS['tool-ellipse-arc'].steps[2].add[0].id = 'e1';
for (const [k, c] of Object.entries(CLIPS)) { c.id = k; c.key = KEY[k] || ''; }

/** The groups of the Tool guide, in the order of the sketch toolbar. */
export const GROUPS = ['lines', 'rects', 'circles', 'arcs', 'polygons', 'slots', 'curves', 'corners', 'change', 'pattern', 'endless', 'part', 'numbers', 'dims'];
