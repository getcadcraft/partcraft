/* SPDX-License-Identifier: Apache-2.0 */
/**
 * tool-clips-words.js — the words of the sketch tool pictures, the hover card, the Tool guide and its setting (DOM-free).
 * A key in the language files wins; until a translation run has added it, the English here is shown. The comment beside each
 * line is the translator note.
 */
import { t, has, fill } from './i18n.js';

export const TC_EN = {
  // ---- the steps of the pictures: one short instruction each, in the order the tool asks
  'toolclips.step.click_start': 'Click the start',   // first click of a line or arc
  'toolclips.step.click_next': 'Click the next point',   // the Line tool chains on
  'toolclips.step.esc_end': 'Press Esc to end the chain',   // Esc is a key name
  'toolclips.step.enter_end': 'Press Enter to finish the spline',   // Enter is a key name
  'toolclips.step.enter_picked': 'Press Enter when the items are picked',   // Mirror
  'toolclips.step.click_end': 'Click the end',
  'toolclips.step.click_middle': 'Click the middle of the line',
  'toolclips.step.click_one_end': 'Click one end',
  'toolclips.step.click_point': 'Click to place a point',
  'toolclips.step.drag_stroke': 'Hold the button and draw a stroke',   // Freehand
  'toolclips.step.let_go_becomes': 'Let go: the stroke becomes sketch curves',
  'toolclips.step.click_corner': 'Click a corner',
  'toolclips.step.click_opposite': 'Click the opposite corner',
  'toolclips.step.click_center': 'Click the center',
  'toolclips.step.click_side_start': 'Click one end of a side',
  'toolclips.step.click_side_end': 'Click the other end of that side',
  'toolclips.step.click_height': 'Click a point the opposite side passes through',
  'toolclips.step.type_radius': 'Type the radius and press Enter',
  'toolclips.step.click_on_circle': 'Click a point on the circle',
  'toolclips.step.click_diameter_start': 'Click one end of a diameter',
  'toolclips.step.click_diameter_end': 'Click the other end of the diameter',
  'toolclips.step.click_through': 'Click a point it passes through',
  'toolclips.step.click_touch': 'Click a line where the circle should touch it',
  'toolclips.step.type_sides': 'Type the number of sides and press Enter',
  'toolclips.step.click_side_middle': 'Click the middle of a side',
  'toolclips.step.click_end_center': 'Click the center of one end',
  'toolclips.step.click_other_end': 'Click the center of the other end',
  'toolclips.step.click_width': 'Click to set the width',
  'toolclips.step.click_tip': 'Click one tip',
  'toolclips.step.click_other_tip': 'Click the other tip',
  'toolclips.step.click_slot_middle': 'Click the middle of the slot',
  'toolclips.step.click_arc_center': 'Click the center of the arc the slot follows',
  'toolclips.step.click_first_end': 'Click the center of the first end',
  'toolclips.step.click_other_end_turn': 'Turn the way the slot goes and click the other end',
  'toolclips.step.click_end_pointer_way': 'Click the end; the arc follows the way the pointer turns',
  'toolclips.step.click_second': 'Click a second point on the arc',
  'toolclips.step.type_angle': 'Type the angle and press Enter',
  'toolclips.step.type_chord': 'Type the chord length and press Enter',
  'toolclips.step.type_direction': 'Type the direction at the start and press Enter',
  'toolclips.step.click_next_end': 'Click where the next arc ends',
  'toolclips.step.click_along_curve': 'Click anywhere on a line, arc or curve, or at its end',   // where the Tangent arc starts
  'toolclips.step.click_arc_end': 'Click where the arc ends',
  'toolclips.step.click_control': 'Click a control point',
  'toolclips.step.click_apex': 'Click the apex',   // where the two end tangents of a conic meet
  'toolclips.step.type_rho': 'Type rho and press Enter',   // rho: the conic's shape number
  'toolclips.step.click_major': 'Click the end of the long axis',
  'toolclips.step.click_minor': 'Click to set the short radius',
  'toolclips.step.click_arc_start': 'Click where the arc starts',
  'toolclips.step.click_near_end': 'Click near the end of a curve',
  'toolclips.step.blend_made': 'A smooth curve joins the two ends',
  'toolclips.step.click_place_text': 'Click where the text goes',
  'toolclips.step.type_words': 'Type the words in the panel',
  'toolclips.step.letters_outline': 'The letters become closed outlines',
  'toolclips.step.click_corner_inside': 'Click the corner, just inside the first line',
  'toolclips.step.type_distance': 'Type the distance and press Enter',
  'toolclips.step.type_first_distance': 'Type the first distance and press Enter',
  'toolclips.step.type_second_distance': 'Type the second distance and press Enter',
  'toolclips.step.type_chamfer_angle': 'Type the angle and press Enter',
  'toolclips.step.click_direction': 'Click a second point it passes through',
  'toolclips.step.click_line': 'Click a line',
  'toolclips.step.bisector_made': 'The line halves the angle',
  'toolclips.step.click_ref_line': 'Click the line to follow',
  'toolclips.step.click_round': 'Click a circle or arc where the line should touch',
  'toolclips.step.tangent_made': 'The line stays tangent to the circle',
  'toolclips.step.point_piece_red': 'Point at a piece: it shows red',   // Trim
  'toolclips.step.click_piece': 'Click to remove it',
  'toolclips.step.point_end': 'Point near the end to extend',
  'toolclips.step.click_line_end': 'Click: it grows to the next curve',
  'toolclips.step.click_chain': 'Click a curve: its whole chain lights up',
  'toolclips.step.move_to_side': 'Move to the side where the copy goes',
  'toolclips.step.click_item': 'Click what to mirror',
  'toolclips.step.click_mirror_line': 'Click the line to mirror about',
  'toolclips.step.click_move_from': 'Click the point to move from',
  'toolclips.step.click_move_to': 'Click where it goes',
  'toolclips.step.click_copy_from': 'Click the point to copy from',
  'toolclips.step.click_copy_to': 'Click where the copy goes',
  'toolclips.step.click_turn_about': 'Click the point to turn about',
  'toolclips.step.click_scale_about': 'Click the point to scale about',
  'toolclips.step.type_factor': 'Type the factor and press Enter',
  'toolclips.step.click_split_at': 'Click where to split the line',
  'toolclips.step.two_pieces': 'Now there are two pieces',
  'toolclips.step.click_divide': 'Click the curve to divide',
  'toolclips.step.type_pieces': 'Type the number of pieces and press Enter',
  'toolclips.step.click_on_spline': 'Click on the spline where the point goes',
  'toolclips.step.point_added': 'The spline has one more point',
  'toolclips.step.click_spline_end': 'Click near an end of a spline',
  'toolclips.step.type_end_angle': 'Type the direction and press Enter',
  'toolclips.step.click_first_point': 'Click a start point',
  'toolclips.step.click_copy_goes': 'Click where the first copy goes',
  'toolclips.step.type_copies': 'Type the number of copies and press Enter',
  'toolclips.step.click_pattern_center': 'Click the center of the circle of copies',
  'toolclips.step.click_path': 'Click the curve the copies follow',
  'toolclips.step.click_edge': 'Click an edge of the part',
  'toolclips.step.card_place': 'Choose the surface, direction and place',
  'toolclips.step.click_add_line': 'Press Add line',   // the button of the surface line card
  'toolclips.step.choose_tool': 'Choose the tool: it works at once',
  'toolclips.step.cut_drawn': 'Where the plane cuts the part is drawn',
  'toolclips.step.outline_drawn': 'The outline of the whole part is drawn',
  'toolclips.step.click_axis_line': 'First select the line the part turns about',
  'toolclips.step.click_leading_edge': 'Click where the front edge goes',   // airfoil
  'toolclips.step.card_airfoil': 'Type the four-digit code and press Enter',
  'toolclips.step.card_chord': 'Type the chord length and press Enter',
  'toolclips.step.choose_file': 'Choose the file',
  'toolclips.step.click_origin_curve': 'Click where the curve starts',
  'toolclips.step.card_formula': 'Type the formula and press Enter',
  'toolclips.step.curve_drawn': 'The curve is drawn',
  'toolclips.step.click_corner_place': 'Click where the drawing goes',
  'toolclips.step.click_dim_item': 'Click the line to measure',
  'toolclips.step.click_dim_place': 'Click where the number goes',
  'toolclips.step.type_size': 'Type the size and press Enter',

  // ---- the hover card and the Tool guide
  'toolclips.tab': 'Tool guide',   // second tab of the Lessons panel
  'toolclips.tab_lessons': 'Lessons',   // the first tab of that panel
  'toolclips.search': 'Search the tools',   // placeholder and name of the search box
  'toolclips.none': 'No tool matches that.',
  'toolclips.count': '{n} tools',   // number of tools listed
  'toolclips.key': 'Key: {key}',   // the tool's keyboard shortcut
  'toolclips.read': 'Read more',   // link to the help topic
  'toolclips.try': 'Try it',   // button: starts the tool in the open sketch
  'toolclips.need_sketch': 'Open a sketch first.',
  'toolclips.started': '{name} is ready in your sketch.',
  'toolclips.steps': 'Steps',
  'toolclips.back': 'All tools',   // back from one tool to the list
  'toolclips.label': 'Picture of the {name} tool: {steps}',   // text alternative of a picture
  'toolclips.group.lines': 'Lines and points',
  'toolclips.group.rects': 'Rectangles',
  'toolclips.group.circles': 'Circles',
  'toolclips.group.arcs': 'Arcs',
  'toolclips.group.polygons': 'Polygons',
  'toolclips.group.slots': 'Slots',
  'toolclips.group.curves': 'Curves and text',
  'toolclips.group.corners': 'Corners',
  'toolclips.group.change': 'Change what is drawn',
  'toolclips.group.pattern': 'Patterns',
  'toolclips.group.endless': 'Construction lines',
  'toolclips.group.part': 'From the part',
  'toolclips.group.numbers': 'From numbers and files',
  'toolclips.group.dims': 'Dimensions',

  // ---- the setting
  'toolclips.set.legend': 'Sketch tool pictures',
  'toolclips.set.label': 'Show moving pictures on sketch tool buttons',
  'toolclips.set.hint': 'Rest the pointer on a sketch tool to see its clicks. Off: no card; the Tool guide in Lessons still has every picture. With reduced motion on in your system the pictures stand still and number the clicks.',
};

export const tc = (key, vars = {}) => (has(key) ? t(key, vars) : fill(TC_EN[key] ?? key, vars));
/** The words of one step. */
export const stepWords = (say) => tc('toolclips.step.' + say);
