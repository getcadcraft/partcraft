---
title: Kerf bend: cuts across a board so it bends to a radius
summary: Pick the face of a board, type the radius, the angle, the cut width and the skin to leave, and get the saw cuts with their number and spacing worked out, or rows of through slots for thin sheet. Show bent draws the result.
section: tasks
order: 67
keywords: kerf bend, kerf cut, kerf bending, bend a board, bend plywood, curved panel, curved front, rounded corner, saw cuts, relief cuts, laser, living hinge, slots, flexible sheet, woodworking, radius
---

**Kerf bend** cuts a board across so it can be bent: a plywood front that curves round a corner, or a thin sheet that wraps. The part stays flat, as you would cut it.

## Add it

1. Select the flat face to cut. It is the side that ends up on the **inside** of the bend.
2. Choose {{ui:Kerf bend}} under {{ui:More}} in the Features group. It starts as saw cuts with a radius of 80 mm, an angle of 90 degrees, a cut 3 mm wide and 1.5 mm of skin, centered on the face.
3. Type your numbers in the right panel.

## Where the bend is

- {{ui:Zone runs along}}: the longest straight edge of the face, or across it. To use another straight edge, click it in the view and choose {{ui:The edge selected now}}.
- {{ui:Zone starts at}}: measured from one end of the face. Tick {{ui:Measure from the other end}} to count from the other. {{ui:Center the zone}} puts it back in the middle.
- A zone that runs off the face is refused.

## Saw cuts

The cuts go across the whole width of the board, square to the zone, and leave the skin under them. You can size the zone by the {{ui:Inside radius}} (its length is worked out) or by the {{ui:Zone length}} (the radius is worked out).

The numbers are plain geometry, not a rule about any material:

- Cut depth is the board's thickness less the skin.
- One cut closes by twice the angle whose tangent is the cut width divided by twice the depth.
- The number of cuts is the bend angle divided by that, rounded up.
- The zone's length is measured along the middle of the skin: the radius plus the depth plus half the skin, times the bend angle in radians.
- Spacing, center to center, is the zone's length divided by the number of cuts.

The panel shows the number of cuts, the spacing, the angle each cut closes, the depth, the zone and the smallest radius these cuts allow. Below that radius the cuts would run into each other, and the feature is refused with that number. When the pieces left between cuts are narrower than 1 mm, it builds and warns you.

Wood, plywood and boards differ: cut a test piece from an offcut first.

## Through slots for thin sheet

Choose {{ui:Through slots (thin sheet)}} for a laser. Rows of slots go right through the zone, every second row shifted by half a step. You set the {{ui:Zone length}}, {{ui:Slot length}}, {{ui:Bridge}} (material left between two slots, and between a slot and the edge of the face), {{ui:Row spacing}} and {{ui:Cut width}}.

The panel shows the rows, the slots and the share of the zone that is open. How far such a sheet bends depends on the material and its thickness, so no radius is given.

To cut it, select the face and export it as DXF: see [Export for printing, STEP and DXF](topic:export-files).

## Show bent

{{ui:Show bent}} draws the board with the zone curved toward the cut face. For through slots the curve comes from the zone's length and {{ui:Angle shown (°)}}. It is a picture only: it is not saved, not measured and not exported, and any edit switches it off. {{ui:Show flat}} switches it off too.

## Good to know

- Saving a part with a Kerf bend writes a file that older versions refuse instead of losing the step.
- With the Exact Solids setting on, the part is built by the standard kernel.

## Not built yet

A bend about a line that is not square across the board, a cut list for the saw, a bend on a curved face, and a flat pattern or allowance table for a material. Not tried: a real board.

See also [Cell grid](topic:cell-grid), [Laser cutting](topic:laser-cutting) and [Features](topic:features).
