---
title: Move, rotate, scale, split and check a sketch
summary: Move, copy, rotate and scale sketch geometry by exact amounts, split a line or arc, place points along a curve, add spline points and end directions, select a whole chain, find and tie open ends, add the relations imported geometry is missing, hide relation symbols, and put a sketch on another plane or replace it.
section: tasks
order: 16
keywords: move sketch, copy sketch, rotate sketch, scale sketch, transform, typed move, exact distance, split line, split arc, break, divide, points along, equal pieces, select chain, chain, open profile, open ends, loose ends, gaps, branches, not closed, tie ends, close gaps, missing relations, dxf relations, auto relations, fully define, fit relation, hide relations, relation symbols, glyphs, change sketch plane, move sketch to another plane, edit sketch plane, redefine plane, sketch on another face, add spline point, insert point, spline handle, end tangent, spline direction, knot insertion, replace sketch, swap sketch, use another sketch, redraw profile
---

These tools work in an open sketch. They are under {{ui:More}} at the end of the sketch tools. In the Feature tree style's ribbon, the move, copy, rotate, scale, split and points-along tools are under {{ui:More}} in the Edit panel, and the checks are in the Check the sketch panel. Each change is one undo step.

## Move, copy, rotate and scale

Select what to change first (the {{ui:Select}} tool; {{key:Shift}}+click adds to the selection), then choose the tool.

| Tool | How |
|---|---|
| {{ui:Move}} | Click the point to move from, then where it goes. For an exact move type it instead of the second click: start typing **@**, then for example `@25,-10` and {{key:Enter}} (x first, then y, in the part's units) |
| {{ui:Copy to}} | The same, but a copy moves and the original stays. The copy keeps the relations and dimensions inside it |
| {{ui:Rotate}} | Click the point to turn about, then type the angle in degrees (counter-clockwise; a negative angle turns clockwise) |
| {{ui:Scale}} | Click the point to scale about, then type the factor (2 doubles it, 0.5 halves it). Dimensions inside the selection scale with it |

### Drag handles for Move, Copy and Rotate

With something selected, {{ui:Move}} and {{ui:Copy to}} show handles at the middle of the selection, and {{ui:Rotate}} shows its turn ring at once. They are a pointer way of doing what the typed `@` amounts and the typed angle already do: nothing about the keys changes, and the two-point way still works. A short press on a handle that does not move is the first click of the two-point way.

- **Arrows** (X and Y): drag one to move along that direction only. A tag shows the distance. The distance snaps to the projection of a snap point.
- **Square**: drag it to move both ways; the pivot snaps to the sketch's points.
- **Ring**: drag it to turn about the pivot in 15° steps; hold {{key:Shift}} for any angle. The tag shows the angle (counter-clockwise).
- **Dot** (the pivot): drag it onto a point (it snaps) to turn about that point. This moves only the dot: nothing in the sketch changes and there is no undo step. It goes back to the middle when you choose the tool again.
- **Typed amounts**: type a number while a handle is held. For an arrow it is the distance along it, for the ring the angle, for the square type `dx, dy`. {{key:Enter}} makes it.
- Letting go makes the change as one undo step, with the same words and the same selection afterwards as the two-point way. {{key:Esc}} while dragging puts everything back and keeps the tool.
- A sketch that is fully defined, or a selection tied to fixed geometry, cannot move: the drag still draws, and letting go says why nothing moved. Scale has no handles.
- The handles are drawn on the flat sketch view only.

What happens to relations:

- Relations and dimensions **inside** the selection go with it.
- A relation that ties the selection to geometry **outside** it (for example its corner held on the origin) would pull it back, so it is removed. A Fix relation on what you move is removed too. The status bar says how many were removed.
- Turning by a quarter turn swaps Horizontal and Vertical. Any other angle removes them, and removes level and upright dimensions, because they can no longer hold.

## Split and points along

- **{{ui:Split}}**: click a line or an arc where it should be cut. You get two pieces joined at that point. Two lines stay in line (Parallel through their shared end); two arcs keep the same center. A length dimension on the line is removed.
- **{{ui:Points along}}**: click a line, an arc or a circle, then type how many equal pieces. The points are placed evenly and each is held on the curve (Coincident). They are not kept evenly spaced if the curve changes later: add dimensions for that.

## Find what keeps a profile open

A feature needs closed loops. When a sketch will not extrude, these find why:

- **{{ui:Check open ends}}** selects every open end (a curve that ends with nothing joined to it) and every branch (three or more curves ending at one place), and the status bar counts them. A loose end shows as a small cross in the sketch too. Construction geometry does not count.
- **{{ui:Tie ends}}** joins open ends that nearly meet. Type the largest gap to close (it suggests one from the gaps it found). Each pair, nearest first, gets a Coincident relation, and the sketch solver closes the gap, moving both ends half way.
- **{{ui:Select chain}}**: select one curve, then choose it to select every curve joined to it end to end, up to a branch.

## Relations for imported geometry

Geometry from a DXF file (see [Open a DXF as a sketch](topic:open-dxf-sketch)) or a traced photo arrives without relations, so nothing holds it together when you drag or dimension it.

- **{{ui:Add missing relations}}** finds what the geometry seems to want: ends at the same place (Coincident), lines within half a degree of level or upright (Horizontal, Vertical), and a line and an arc that meet in the same direction (Tangent). The first time you choose it, it only **shows** what it found: it selects the geometry and counts each kind in the status bar. Choose it again to add them all as one step; one {{ui:Undo}} takes them all away.
- **{{ui:Fitting relation}}**: select one line, or two things, and it adds the one relation that fits how they lie now: Horizontal or Vertical for a line; Parallel, Collinear or Perpendicular for two lines; Concentric, Tangent or Equal for two circles or arcs; Tangent for a line and a circle; Coincident or Midpoint for a point and a line.

In the lab, [Fully define](topic:relations-dimensions#fully-define-in-one-step) goes further: it lists the relations and also the dimensions the sketch still needs, for you to tick before anything is added.

## Hide relation symbols

**{{ui:Hide relation symbols}}** hides the small relation boxes beside the geometry, for a clearer view of a busy sketch. A relation you select, and one that fails, still shows. Choose it again to show them all. Dimensions always show.

## Spline points and end directions

- **{{ui:Add spline point}}**: click a spline where the new point goes. On a fit-point spline the point lands on the curve between the two points it falls between; the curve still passes through every point it had and settles a little between them, and you can drag the new point like the others. On a control-point spline a control point is added without changing the curve at all (a knot is inserted), so you can then shape that part more finely. A closed control-point spline cannot take a point yet.
- **{{ui:Spline end direction}}**: click an open fit-point spline near the end to set, and type the direction in degrees (0 is along the sketch's x, 90 straight up). The curve leaves its start, or arrives at its end, in that direction. Leave the box empty to make the end free again. The direction is saved with the spline.

## Put a sketch on another plane or face

With the sketch open, choose **{{ui:Change the sketch plane}}** (under {{ui:More}}, and in the ribbon's Edit panel {{ui:More}}). The sketch closes and the base planes show: click another base plane, a plane you made, or a flat face. The drawing keeps its own x and y, so it lands the same way round on the new plane, and every feature made from it (an extrude, a cut, a revolve) follows it. It is one undo step. A plane or face made after the sketch, or made from it, is refused, because the sketch would then depend on itself. {{key:Esc}} stops without changing anything.

## Replace a sketch

To make the features of one sketch use another sketch instead (for example a redrawn outline), open the old sketch and choose **{{ui:Replace this sketch}}** (under {{ui:More}}, and in the ribbon's Edit panel {{ui:More}}). A box lists the sketches that come before every feature made from it; pick one. The features keep their own settings (depth, direction, options) and build from the new sketch; the old sketch stays in the tree for you to delete or keep. It is one undo step. If no sketch comes before those features, draw the new one first and drag it up the tree.
