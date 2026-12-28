/* SPDX-License-Identifier: Apache-2.0 */
/** MW.1345: the acceptance board (40 x 30 mm, our own): stack-up, four SMD pads, two through pads, three tracks (one an arc), two vias, one zone with a stored fill and an island. */
export function layersBoard({ stackup = true } = {}) {
  const stack = `(stackup (layer "F.SilkS" (type "Top Silk Screen")) (layer "F.Mask" (type "Top Solder Mask") (thickness 0.02) (color "Blue"))
    (layer "F.Cu" (type "copper") (thickness 0.07)) (layer "dielectric 1" (type "core") (thickness 1.42) (material "FR4"))
    (layer "B.Cu" (type "copper") (thickness 0.07)) (layer "B.Mask" (type "Bottom Solder Mask") (thickness 0.02) (color "Blue")) (copper_finish "None"))`;
  const pad = (n, type, shape, x, y, w, h, extra = '', layers = '"F.Cu" "F.Paste" "F.Mask"') => `(pad "${n}" ${type} ${shape} (at ${x} ${y}) (size ${w} ${h}) ${extra} (layers ${layers}))`;
  return `(kicad_pcb (version 20240108) (generator "pcbnew")
  (general (thickness 1.6))
  (setup ${stackup ? stack : ''} (pad_to_mask_clearance 0.1))
  (gr_rect (start 0 0) (end 40 30) (layer "Edge.Cuts"))
  (footprint "t:smd" (layer "F.Cu") (at 8 6)
    (property "Reference" "R1")
    (fp_rect (start -1 -1) (end 9 1) (layer "F.CrtYd"))
    ${pad(1, 'smd', 'rect', 0, 0, 2, 1, '(solder_mask_margin 0.05)')}
    ${pad(2, 'smd', 'roundrect', 3, 0, 2, 1, '(roundrect_rratio 0.25)')}
    ${pad(3, 'smd', 'oval', 6, 0, 2, 1)}
    ${pad(4, 'smd', 'circle', 9, 0, 1.2, 1.2)})
  (footprint "t:pins" (layer "F.Cu") (at 8 14)
    (property "Reference" "J1")
    ${pad(1, 'thru_hole', 'circle', 0, 0, 2, 2, '(drill 1)', '"*.Cu" "*.Mask"')}
    ${pad(2, 'thru_hole', 'circle', 4, 0, 2, 2, '(drill 1)', '"*.Cu" "*.Mask"')})
  (segment (start 2 20) (end 12 20) (width 0.5) (layer "F.Cu") (net 0))
  (segment (start 2 23) (end 12 23) (width 1) (layer "F.Cu") (net 0))
  (arc (start 2 26) (mid 4 24.5) (end 6 26) (width 0.4) (layer "F.Cu") (net 0))
  (via (at 16 8) (size 0.8) (drill 0.4) (layers "F.Cu" "B.Cu") (tenting none) (net 0))
  (via (at 16 12) (size 0.8) (drill 0.4) (layers "F.Cu" "B.Cu") (net 0))
  (zone (net 0) (layer "F.Cu") (filled_areas_thickness no)
    (filled_polygon (layer "F.Cu") (pts (xy 22 4) (xy 36 4) (xy 36 16) (xy 22 16)))
    (filled_polygon (layer "F.Cu") (island) (pts (xy 22 20) (xy 26 20) (xy 26 24) (xy 22 24))))
  (zone (net 0) (layer "B.Cu") (name "unfilled")))`;
}

/** A board of 400 rounded pads (the size check). */
export function bigBoard(n = 400) {
  let pads = '';
  for (let i = 0; i < n; i++) pads += `(footprint "t:p" (layer "F.Cu") (at ${3 + (i % 20) * 3} ${3 + Math.floor(i / 20) * 2}) (property "Reference" "R${i}") (fp_rect (start -1 -0.7) (end 1 0.7) (layer "F.CrtYd")) (pad "1" smd roundrect (at 0 0) (size 1.6 1) (roundrect_rratio 0.25) (layers "F.Cu" "F.Mask")))\n`;
  return `(kicad_pcb (version 20240108) (general (thickness 1.6)) (gr_rect (start 0 0) (end 66 44) (layer "Edge.Cuts"))\n${pads})`;
}
