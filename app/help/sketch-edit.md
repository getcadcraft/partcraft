---
title: Move, rotate, scale, split and check a sketch
summary: Move, copy, rotate and scale sketch geometry by exact amounts, split a line or arc, place points along a curve, add spline points and end directions, select a whole chain, find and tie open ends, remove doubled curves, merge overlapping outlines, fit many short pieces to lines and arcs, add the relations imported geometry is missing, hide relation symbols, and put a sketch on another plane or replace it.
section: tasks
order: 16
keywords: move sketch, copy sketch, rotate sketch, scale sketch, transform, typed move, exact distance, split line, split arc, break, divide, points along, equal pieces, select chain, chain, open profile, open ends, loose ends, gaps, branches, not closed, tie ends, close gaps, remove doubles, duplicate lines, overlapping lines, close with a line, merge regions, combine outlines, union, fit to lines and arcs, simplify outline, spline to arcs, imported sketch repair, missing relations, dxf relations, auto relations, fully define, fit relation, hide relations, relation symbols, glyphs, change sketch plane, move sketch to another plane, edit sketch plane, redefine plane, sketch on another face, add spline point, insert point, spline handle, end tangent, spline direction, knot insertion, replace sketch, swap sketch, use another sketch, redraw profile
---

These tools work in an open sketch. They are under {{ui:More}} at the end of the sketch tools. In the Feature tree style's ribbon, the move, copy, rotate, scale, split and points-along tools are under {{ui:More}} in the Edit panel, and the checks are in the Check the sketch panel. Each change is one undo step.

## Move, copy, rotate and scale

Select what to change first (the {{ui:Select}} tool; {{key:Shift}}+click adds to the selection), then choose the tool.

| Tool | How |
|---|---|
| {{ui:Move}} | Click the point to move from, then where it goes. For an exact move type it instead of the second click: start typing **@**, then for example `@25,-10` and {{key:Enter}} (x first, then y, in the part's units) |
| {{ui:Copy to}} | The same, but a copy moves and the original stays. The copy keeps the relations and dimensions inside it. The tool stays on for more places (in the lab) |
| {{ui:Rotate}} | Click the point to turn about, then type the angle in degrees (counter-clockwise; a negative angle turns clockwise) |
| {{ui:Scale}} | Click the point to scale about, then type the factor (2 doubles it, 0.5 halves it). Dimensions inside the selection scale with it |

### Copies at several places

In the lab, {{ui:Copy to}} stays on after the first copy. Each further click, or typed place, adds one more copy of the things you picked. A typed `@dx,dy` counts from the point you copied from, not from the last copy. Press {{key:Enter}} or {{key:Esc}}, right-click and choose {{ui:Finish}}, or choose another tool to end; the last copy is left picked. Each copy is its own undo step. The status bar counts the copies, and the relations to geometry outside the selection that were left out. A drag on a handle still makes one copy and ends.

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

## Bend and reshape by dragging

With the {{ui:Select}} tool, hold {{key:Alt}} and drag a curve. You see the result while you drag, the pointer snaps to points of the sketch, {{key:Esc}} cancels, and letting go is one undo step.

| Drag on | What happens |
|---|---|
| A line | It becomes an arc through the pointer. Its ends stay. Near the straight line it stays straight |
| An arc | The bulge changes so the arc passes through the pointer. Near the straight line between its ends it becomes a line again, unless it is tangent to a line there |
| A fit-point spline | The two fit points round the place you took move, so the curve passes through the pointer there. Near an end only the inner point moves. The ends and the far parts hold |
| A control-point spline | The control points that pull at that place move, by as little as gets the curve to the pointer. The ends hold, and so do points with next to no pull there |
| An ellipse | The radius whose axis is nearer the place you took changes. The center and the other radius stay |
| Part of an ellipse | Both ends and the other radius stay; the center moves as needed |
| A line, with {{key:Alt}}+{{key:Shift}} | The line becomes a free curve: a spline through its two ends and the pointer |

**Smooth joins stay smooth.** Where the curve is {{ui:T Tangent}} or {{ui:G2 Equal curvature}} to a neighbor at an end, the neighbor follows: a line turns about the shared end (if its far end is free to move), an arc changes its bulge and keeps its far end, a spline changes its end direction. Where the relations or dimensions do not let the neighbor follow, the drag goes as far as they allow, never flips the join, and the status bar names what holds it. Ends that are only joined (a corner) stay a corner.

**What is not changed.** A circle has no ends to bend. A curve with a Fix relation, or a line or arc that a relation or dimension holds to its shape, stays and the status bar says why. If no ellipse of the kind above passes through the pointer, nothing changes.

**Free curve.** The new spline keeps what a spline can carry: the joined ends, tangency at an end, and Fix (which then holds the two ends). Horizontal, Parallel, Equal and other relations of the line are removed and listed in the status bar; one {{ui:Undo}} brings the line back with them. A line that carries a length or other dimension is refused: delete the dimension first.

## Split and points along

- **{{ui:Split}}**: click a line or an arc where it should be cut. You get two pieces joined at that point. Two lines stay in line (Parallel through their shared end); two arcs keep the same center. A length dimension on the line is removed.
- **{{ui:Points along}}**: click a line, an arc or a circle, then type how many equal pieces. The points are placed evenly and each is held on the curve (Coincident). They are not kept evenly spaced if the curve changes later: add dimensions for that.

## Find what keeps a profile open

A feature needs closed loops. When a sketch will not extrude, these find why and repair it. {{ui:Remove doubles}}, {{ui:Close with a line}}, {{ui:Merge regions}} and {{ui:Fit to lines and arcs}} are in the lab build.

- **{{ui:Check open ends}}** selects every open end (a curve that ends with nothing joined to it) and every branch (three or more curves ending at one place), and the status bar counts them. A loose end shows as a small cross in the sketch too. Construction geometry does not count.
- **{{ui:Tie ends}}** joins open ends that nearly meet. Type the largest gap to close (it suggests one from the gaps it found). Each pair, nearest first, gets a Coincident relation, and the sketch solver closes the gap, moving both ends half way.
- **{{ui:Remove doubles}}** deletes lines, arcs and circles that lie on another curve of the same kind: a second copy, or a shorter piece lying wholly on a longer one. Type how close counts as lying on it (a small distance is suggested); the curves that would go are selected and counted, and {{ui:Remove}} deletes them in one undo step. Of two equal curves the one with more relations and dimensions stays, else the older, and takes over the other's relations; what was on a shorter piece is dropped and counted, and corners stay joined. Lines shorter than the distance go too. A line or arc that lies on another only in part is shortened, so the shared stretch is there once, and joined to the other's end; a length dimension that no longer holds is dropped and counted. A spline that runs within the distance of another spline all along is deleted as well. Construction curves lying on solid ones, and curves that a feature, a pattern or a projection uses, are left, and the card says how many. Copies from sketch blocks are not compared.
- **{{ui:Close with a line}}** draws a line between two open ends. Pick the two end points and choose it, or pick nothing and type the widest gap: every pair of open ends nearer than that gets a line, nearest first, each end used once. The line has a Coincident relation at both ends and is one undo step. A point where curves already join, including a branch, is not an open end.
- **{{ui:Merge regions}}** turns overlapping closed outlines into one: pick them, or pick nothing to take every closed outline of lines, arcs and circles. The curves are cut where they cross, the pieces on the outside of the combined area stay as lines and arcs, and the rest go. Outlines side by side lose their shared edge. An outline drawn wholly inside another is a hole of it and stays a hole where nothing else covers it, and a gap enclosed by several outlines becomes a hole. Relations and dimensions stay with a cut curve while they still hold and are counted when dropped. One undo step. Curves that a feature, a pattern or a projection uses stop the merge, and nothing changes. Splines, ellipses, open chains and construction curves are not used. Outlines that touch at one point only leave four curve ends there, which {{ui:Check open ends}} reports as a branch: overlap them a little instead. Up to 4,000 curves can be merged at once.
- **{{ui:Fit to lines and arcs}}** replaces a chain of many short lines and arcs, or a spline, by as few lines and arcs as it can. Pick a curve of the chain, choose it, and type how far the new curves may be from the old ones (0.01 mm is suggested). The new shape is shown dashed with the number of curves before and after and the largest distance moved; {{ui:Apply}} replaces them in one undo step. Corners (a turn above 15 degrees) stay sharp, the ends of an open chain do not move, and a closed chain stays closed; pieces fitted to a spline or another smooth chain meet without a kink. A round chain of short lines becomes one circle. The distance is measured along the whole of each old curve, so short lines that stray from a circle by more than the distance between their ends stay lines: type a larger distance. Curves that something outside the sketch uses are replaced only one for one; otherwise nothing changes and they are selected. A very long chain is refused: split it and fit the parts.
- **{{ui:Select chain}}**: select one curve, then choose it to select every curve joined to it end to end, up to a branch.

## Relations for imported geometry

Geometry from a DXF file (see [Open a DXF as a sketch](topic:open-dxf-sketch)) or a traced photo arrives without relations, so nothing holds it together when you drag or dimension it.

- **{{ui:Add missing relations}}** finds what the geometry seems to want: ends at the same place (Coincident), lines within half a degree of level or upright (Horizontal, Vertical), and a line and an arc that meet in the same direction (Tangent). The first time you choose it, it only **shows** what it found: it selects the geometry and counts each kind in the status bar. Choose it again to add them all as one step; one {{ui:Undo}} takes them all away.
- **{{ui:Fitting relation}}**: select one line, or two things, and it adds the one relation that fits how they lie now: Horizontal or Vertical for a line; Parallel, Collinear or Perpendicular for two lines; Concentric, Tangent or Equal for two circles or arcs; Tangent for a line and a circle; Coincident or Midpoint for a point and a line.

In the lab, [Fully define](topic:relations-dimensions#fully-define-in-one-step) goes further: it lists the relations and also the dimensions the sketch still needs, for you to tick before anything is added.

## Hide relation symbols

**{{ui:Hide relation symbols}}** hides the small relation boxes beside the geometry, for a clearer view of a busy sketch. A relation you select, and one that fails, still shows. Choose it again to show them all. Dimensions are not affected: they have their own switch, [Show sizes always](topic:sketch-basics).

## Spline points and end directions

- **{{ui:Add spline point}}**: click a spline where the new point goes. On a fit-point spline the point lands on the curve between the two points it falls between; the curve still passes through every point it had and settles a little between them, and you can drag the new point like the others. On a control-point spline a control point is added without changing the curve at all (a knot is inserted), so you can then shape that part more finely. A closed control-point spline cannot take a point yet.
- **{{ui:Spline end direction}}**: click an open fit-point spline near the end to set, and type the direction in degrees (0 is along the sketch's x, 90 straight up). The curve leaves its start, or arrives at its end, in that direction. Leave the box empty to make the end free again. The direction is saved with the spline.

## Put a sketch on another plane or face

With the sketch open, choose **{{ui:Change the sketch plane}}** (under {{ui:More}}, and in the ribbon's Edit panel {{ui:More}}). The sketch closes and the base planes show: click another base plane, a plane you made, or a flat face. The drawing keeps its own x and y, so it lands the same way round on the new plane, and every feature made from it (an extrude, a cut, a revolve) follows it. It is one undo step. A plane or face made after the sketch, or made from it, is refused, because the sketch would then depend on itself. {{key:Esc}} stops without changing anything.

## Move or turn a whole sketch

A whole sketch can be moved and turned from the model view, without opening it. Select the sketch in the history, or in the view click one of its drawn lines or inside its outline where no face is in the way, then choose **Move sketch** (in the properties panel, in the sketch's right-click menu in the history, in **Edit** › **More**, or press {{key:M}}). On a model face that was made from a sketch, the face's right-click menu has **Move its sketch**.

At the sketch's origin you get two arrows along the sketch plane's own x and y (U and V), a square to drag both at once, an arrow square to the plane (W) and a ring that turns. Drag a handle, or type U, V, W and Turn in the small panel. The sketch's lines follow at once and the features built on it follow when you let go. Arrows and the square move in round steps that get finer as you zoom in, and the ring turns in steps of 5°; hold {{key:Shift}} for any value. **OK** (or {{key:Enter}}) makes one undo step, {{key:Esc}} or **Cancel** puts the sketch back, and **Reset** sets the placement to zero.

The sketch keeps its plane or face, so it still follows it, and nothing inside it changes: dimensions, relations and coordinates stay, and the origin moves with the sketch. The turn is taken first, about the sketch origin, then the shift. A moved sketch shows its four numbers in the properties panel, where an equation can drive them like any other number. **Put a sketch on another plane or face** keeps the numbers and applies them to the new plane. A file with a moved sketch needs this version of PartCraft or later.

Lines projected from the model or from another sketch stay at their sources, so such a sketch cannot move as one piece. The tool says how many there are and offers **Keep them as plain lines**: the links are dropped, each line is fixed where it is in the sketch, and the sketch moves. **Cancel** changes nothing. A sketch wrapped on a round face, and a sketch linked from another part file, cannot be moved.

## Replace a sketch

To make the features of one sketch use another sketch instead (for example a redrawn outline), open the old sketch and choose **{{ui:Replace this sketch}}** (under {{ui:More}}, and in the ribbon's Edit panel {{ui:More}}). A box lists the sketches that come before every feature made from it; pick one. The features keep their own settings (depth, direction, options) and build from the new sketch; the old sketch stays in the tree for you to delete or keep. It is one undo step. If no sketch comes before those features, draw the new one first and drag it up the tree.
