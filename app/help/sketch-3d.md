---
title: 3D sketch
summary: Draw points, lines, arcs, circles and splines in space, join curves with blends, take the curves in which faces meet, hold them to the model and to each other with relations and dimensions, and sweep a profile along them.
section: tasks
order: 12
keywords: 3D sketch, sketch in space, 3D lines, path in space, constraints between lines, frame path, tube path, wire route, along X, along Y, along Z, skew lines, mirror, linear pattern, circular pattern, copies, free this copy, 3D spline, arc in space, circle in space, radius, tangent, concentric, control points, control polygon, curve in space, smooth path, tangent, diameter, arc length, length along an arc, diameter sign, Ø, equation, blend curve, join two curves, G2, G3, G4, continuity, bulge, intersection curve, intersection, section curve, where two faces meet, curve on a face, curve on a surface, plane through a part, path along a face
---

A 3D sketch is a set of points, lines, arcs, circles, splines and blends drawn in space, and of curves in which faces of the model meet, not on one plane. Use it for the path of a sweep or a pipe that turns in three directions: a frame, a handle, a bent rod, a wire route. Its flat closed loops can also be the sections of a loft.

## Draw

1. Choose {{ui:3D sketch}} beside {{ui:Sketch}}. A panel opens over the view.
2. With {{ui:Line}}, click to chain points. **Double-click**, **Esc** or **Enter** ends the chain.
3. The pointer snaps to points already drawn, to the corners of the model, reference points and the origin, and to the middle of an edge. A ring shows what it has found.
4. From the last point the line follows an axis when you move near it: red is X, green is Y, blue is Z. A line drawn that way gets the relation Along X, Y or Z.
5. Type a number while a line is pending to set its length, then press **Enter** or click. The length is kept as a dimension.
6. Elsewhere a new point lands on the plane chosen in **Draw on**. On a reference plane the point is also held **On plane**.

**Draw on** starts at {{ui:Base plane facing the view}}: a click in empty space lands on the plane parallel to the Front, Top or Right plane, whichever faces the view most, through the last point. So with the view roughly on the front, every new point keeps the same Z, even when the view is a little tilted. A faint square shows the plane at that point, and the hint names it. Turn the view and the plane changes once another one faces you more by over 5 degrees. No relation is added: the point stays free to move.

{{ui:Exactly facing the view}} uses a plane square to the view as it is now, at whatever angle. Points dragged in empty space, and arcs and circles drawn there, follow the same choice.

**Alt** switches snapping off; in empty space an Alt click also lands exactly facing the view. Turn and move the view with the middle or right mouse button.

A point snapped to a corner, an edge middle, a reference point or the origin is **held by the model** (drawn as a square): when the part changes, it goes with it.

## Arcs and circles

- {{ui:Arc}} (or press **A**): click the start, the end, then a point the arc passes through. All three can be anywhere in space; together they give the arc its plane.
- {{ui:Circle}} (or press **C**): click the center, then click to set the radius, or type the radius and press **Enter**. The circle lies on the plane chosen in **Draw on** (by default the base plane facing the view), and on a reference plane it is also held **On plane**.

The center and the ends of an arc are ordinary points: drag them, fix them, share them with a line. New points also snap to the **quarter points** of an arc or a circle and are then held on it. A picked arc or circle shows its radius, its diameter (with the sign Ø) and its length. A picked point shows its x, y and z.

| Relation | Picks |
|---|---|
| On curve | a point and an arc or circle |
| Tangent | a line and an arc or circle, or two arcs that share an end |
| Equal radius, Concentric | two arcs or circles |
| On plane | an arc or circle: it lies in the plane chosen in **Draw on** |
| Normal along X, Y, Z | an arc or circle: its plane is square to that axis |

These buttons appear when an arc or circle is picked. An arc's ends always stay at one distance from its center, in its plane. Mirror and the patterns copy points, lines and splines, not arcs or circles.

## Splines

A spline is a smooth curve shaped by its **control points**. It starts at the first and ends at the last, and leaves each along the side of the **control polygon** next to it.

1. Choose {{ui:Spline}} beside {{ui:Line}} (or press **S**) and click the control points, three to 50. Snapping and a typed length work as for lines.
2. **Double-click** or **Enter** ends the spline. A click on the first point closes it. **Backspace** takes the last point back.

Control points are ordinary points: they can be held to the model, fixed, or shared with the end of a line, so a line and a spline join at one point. The polygon is drawn thin and dashed.

With {{ui:Select}}, a **side of the polygon** is picked like a line and takes the relations of a line: Along X, Y, Z, Parallel, Perpendicular, Equal, Midpoint and On line. {{ui:Dimension}} gives a side its length, and two sides (or a side and a line) their angle. {{ui:Tangent end}} takes a line and the end side of a spline that starts or ends at one of the line's points, and runs the line tangent into the curve.

| Action | How |
|---|---|
| Add a control point | pick a side and choose {{ui:Add point}}, or right-click the side. Direction relations stay; a length or midpoint relation on that side is removed. |
| Take a control point away | pick the point and {{ui:Delete}}. A spline needs three; relations on the two sides that become one are removed. |
| Take the spline away | pick the curve or a side and {{ui:Delete}} |
| Hide the polygon | {{ui:Hide polygon}}; its sides can be picked again after {{ui:Show polygon}} |

The panel shows the length of a picked spline. Mirror and the patterns copy a spline with its points; a control point added to the original appears in the copies.

## Blends

A blend is a curve that joins an end of one curve to an end of another: lines, arcs and open splines of the same 3D sketch.

1. Choose {{ui:Blend}} (or press **B**).
2. Click a line, an arc or a spline near the end to leave from, then another one near the end to arrive at. A dashed line shows the blend before the second click.

Each blend has a row in the panel. For each of its two ends, choose how smoothly it meets that curve and type a **Bulge**:

| Choice | At that end the blend |
|---|---|
| G0 position | only meets the curve |
| G1 tangent | also leaves in the same direction |
| G2 curvature | also bends as sharply, the same way. A new blend starts with this at both ends |
| G3 curvature rate | also has its curvature changing at the same rate |
| G4 rate of the rate | matches one rate of change more |

**Bulge** is how far the blend reaches along the curve's own direction before it turns: 1 is normal, from 0.05 to 4. With G3 or G4 at either end it is held between 0.4 and 1.6, because a curve of so high a degree wiggles when it reaches far. It has no effect at an end set to G0. Where the two ends point away from each other the blend can turn very sharply at 1, tighter than a pipe can follow; a larger bulge often rounds the turn, but not always, so try another value.

A blend has no points of its own to drag: it is made again whenever one of its two curves moves or is re-dimensioned, and it goes when one of them is deleted. To take away the blend alone, pick it and choose {{ui:Delete}}, or use the × on its row. {{ui:Construction}} keeps it out of paths. Mirror and the patterns do not copy blends; blend the copies.

A blend is part of the path of a {{ui:Sweep}} or a {{ui:Pipe}}, and of a loft centerline, joined with the curves it blends. Use G1 or higher for a path: at G0 the two may meet in a corner, which is refused as at a spline. A blend whose two ends come to the same place is not made; its row says so, and it is made again when the ends part.

## Intersection curves

An intersection curve runs where a face of the model meets a plane or another face. Use it for a path that lies on the part: a bead, a groove or a pipe that crosses several faces at one height or one distance, or one that follows the joint of two bodies.

1. Choose {{ui:Intersection}} (or press **I**).
2. In {{ui:First side}}, choose Front, Top, Right or a reference plane. Or leave it at {{ui:The next face clicked}} and click a face; it stays lit.
3. Click each face to cross with the first side. Every click adds all the pieces in which the two meet, each cut off where the faces end.

To run a path over several faces, such as a top, its rounded edge and the side below, choose the plane once and click the faces one after the other. Neighboring pieces join end to end and are one path for a {{ui:Sweep}} or a {{ui:Pipe}}. **Esc** lets go of a first face, so another can be picked.

| Works with | Does not |
|---|---|
| flat, cylindrical, conical, spherical and ring-shaped (torus) faces, and fillets that have one of these shapes | freeform faces, such as those of a loft or of a fillet along a curved edge that is not a circle |
| a face and a plane, or two faces of one body or of two bodies (several bodies need [Exact Solids](topic:solid-kernels)) | two planes: their line has no ends |

Two faces of one body meet only in the edges they share. Two sides that do not meet, only touch or lie in the same surface are refused, and the status bar says which it is. The curve between two curved faces cannot always be worked out, mostly when one of them is ring-shaped or they cross at a very flat angle; that is said too.

The curves belong to the model, so they have no points to drag and take no relations or dimensions. Each has a row in the panel with its two sides: click the row or the curve to pick it, and use the × on the row or {{ui:Delete}} to remove it. {{ui:Construction}} keeps it out of paths. Mirror, the patterns, {{ui:Move}} and {{ui:Turn}} do not take them, a blend cannot start at one, and a loop that holds one cannot be a loft section.

**When the part changes** the curves are made again at every rebuild, from the faces as they are just before this sketch in the history. The step shows a warning when

- a face is gone or the two sides no longer meet: the curve keeps its last shape;
- the two sides meet in more or fewer pieces than before, for example because a new hole cuts a line in two: each curve takes the nearest piece. Edit the sketch, click the face again to add the new pieces, and {{ui:Finish}}; the warning then goes.

The faces to click must come from steps before the sketch. When you edit a sketch that has later steps changing the solid, the tool asks you to roll the history back first ({{ui:Roll back to here}} on the step after the sketch), because the faces in the view are not yet those the sketch is made on.

A part whose 3D sketch holds an intersection curve needs this PartCraft or a later one: an older one says the file is newer.

## Relations and dimensions

With {{ui:Select}}, click points and lines (**Shift** adds more), then a relation:

| Relation | Picks |
|---|---|
| Coincident | two points |
| Fixed | a point |
| Along X, Y, Z | a line, or two points |
| Parallel, Perpendicular, Equal | two lines |
| Midpoint, On line | a point and a line |
| On plane | a point (the plane is the one chosen in **Draw on**) |

{{ui:Dimension}} sets the length of a line or between two points, or the angle between two lines. A perpendicular or an angle between two lines in space does not make them meet. The value box takes a number or an equation with the part's parameters.

With one arc or circle picked, a small choice beside the value box says what {{ui:Dimension}} sets: **Radius**, **Diameter** or **Length**, the length of an arc measured along the curve (a full circle has none). It starts at Radius for an arc and at Diameter for a circle, and the box shows the present size. A diameter has the sign Ø in front of the box; typing the sign as well (Ø12) does no harm. In the view a radius reads "R 5 mm"; a diameter reads "Ø 10 mm" with a line through the center; a length has an arc mark over the number and a thin arc beside the curve. Seen edge on, the number stands off on a short leader.

In the list of relations the same choice changes the kind of a dimension that is already there: a radius of 5 becomes a diameter of 10, nothing moves, and one {{ui:Undo}} puts it back. A value box also takes an equation with the part's parameters, such as d1 * 2; the dimension then follows the parameter. A change of kind between radius and diameter rewrites the equation to match; a change to or from a length leaves a plain number.

A length is held as it is when an end is dragged: the radius changes instead, and an arc over half a turn stays over half a turn. A radius and a diameter on one arc are one dimension too many, and the panel says so. While the radius or diameter is set, a length must be less than a full turn. A part whose 3D sketch holds a diameter or length dimension, or a dimension driven by an equation, needs this PartCraft or a later one.

The panel says how many free movements are left. A point drawn in blue can still move; drag it and the rest follows as far as the relations allow. Relations that cannot all be met are shown in red and counted, and the sketch stays as it was.

{{ui:Undo}} and {{ui:Redo}} (**Ctrl+Z**, **Ctrl+Y**) take back one action at a time while the panel is open. {{ui:Finish}} adds the sketch to the history as one step. **Double-click** the step to edit it again.

{{ui:Note}} pins a numbered note to a line, arc, circle, spline or point of the sketch; it stays on that item as the sketch changes. See [Notes on the part](topic:notes-on-the-part#notes-in-a-sketch).

## Mirror and patterns

Pick points and lines with {{ui:Select}} (**Shift** adds more), then choose {{ui:Mirror}}, {{ui:Linear pattern}} or {{ui:Circular pattern}} under the relations. A card shows the fields, and the copies are drawn dashed before you make them. {{ui:Make}} makes them; **Esc** or {{ui:Cancel}} leaves.

| Tool | Fields |
|---|---|
| {{ui:Mirror}} | {{ui:Plane}}: Front, Top, Right, a reference plane, or {{ui:Pick a flat face}} and click a face of the model |
| {{ui:Linear pattern}} | {{ui:Direction}} (X, Y, Z or a line of the sketch), {{ui:Number}}, {{ui:Spacing}}; tick {{ui:Second direction}} for a grid |
| {{ui:Circular pattern}} | {{ui:Axis}} (X, Y or Z through the origin or a picked point, a line of the sketch, or [picked in the view](topic:sketch-3d#an-axis-picked-in-the-view)), {{ui:Number}}, and a total angle or an angle between copies |

The number counts the original, from 2 to 200. A negative spacing or angle goes the other way. A line picked brings its two ends with it.

The copies stay tied to their originals: move or change the original and they follow, and they add nothing to the free movements. Dragging a mirrored point moves its original the mirrored way. The mirror plane follows the model when it is a reference plane or a face. A point on the mirror plane or on the axis is not doubled, so a mirrored chain that starts on the plane is one chain and can be a sweep path. The path then starts at the far end of the originals, so draw the profile there. Copies of construction lines are construction lines.

Each mirror and pattern has a row in the list of relations. Type a new {{ui:Number}}, {{ui:Spacing}} or angle there; a {{ui:Dimension}} between a point and its copy in a linear pattern sets the spacing too. The small x on the row keeps the copies as separate geometry.

- {{ui:Free this copy}} (with a copy picked) unties it, so it can be moved by itself. In a pattern the whole copy is freed; in a mirror, the picked points and lines.
- Deleting a copy removes only that one, and a later change of the number does not bring it back.
- Deleting an original deletes its copies.

A 3D sketch holds up to 2000 points, 2000 lines, 2000 arcs, 2000 circles and 200 splines. A pattern that would pass that is refused, and the message says how many copies fit. A part that holds a mirror or a pattern in a 3D sketch needs this PartCraft or a later one: an older one refuses the file and says it is newer.

## Move and turn

In the lab, {{ui:Move}} and {{ui:Turn}} stand in the same row as {{ui:Mirror}}. Pick points, lines, splines, arcs or circles with {{ui:Select}} (**Shift** adds more) and open a card. A line brings its two ends.

| Card | Fields |
|---|---|
| {{ui:Move}} | **dX (mm)**, **dY (mm)**, **dZ (mm)**: distances along the model's axes |
| {{ui:Turn}} | {{ui:Axis}} (X, Y or Z through the origin or a picked point, a line of the sketch, or [picked in the view](topic:sketch-3d#an-axis-picked-in-the-view)) and the angle in degrees, counter-clockwise looking down the axis |

The dashed lines show the result before you press {{ui:OK}}. It is one undo step, and the things stay picked, so you can turn what you just moved. Arcs and circles turn their planes with them.

Relations between what you picked and what stays are removed, and so are {{ui:Fixed}}, {{ui:On plane}}, along-axis and normal relations that the change would break. The status bar says how many. Sizes, parallels and other relations among the picked things stay. Two things are refused: a point held by the model (a corner, a reference point or the origin), and a mirror or pattern copy until you use {{ui:Free this copy}}. Moving an original moves its copies.

While a line chain, spline, arc or circle is half drawn, a right-click that does not drag shows {{ui:Finish}} and {{ui:Cancel}}. {{ui:Finish}} ends the chain, makes a spline that has at least three points, or makes a circle whose radius you have typed; an arc or circle that is not complete is dropped. {{ui:Cancel}} drops what is half drawn.

## An axis picked in the view

In {{ui:Turn}} and {{ui:Circular pattern}}, set {{ui:Axis}} to {{ui:Pick in the view}}. A straight edge of the model, a reference axis step, or one of the X, Y and Z axes at the origin lights up under the pointer; a click takes it, and the card names it. While you are picking, a click draws nothing and picks nothing in the sketch. **Esc**, or another choice in the list, lets go. A curved edge is refused.

For a picked edge the angle is counter-clockwise looking down the X, Y or Z direction the edge follows most.

{{ui:Turn}} keeps no link to the edge or axis: it moves what you picked once. A {{ui:Circular pattern}} keeps the link, so its copies follow when the part changes and the edge or axis moves. The edge must belong to steps before the 3D sketch. If the step that made it is deleted, or the edge is no longer there or no longer straight, the pattern ends, its copies stay as ordinary geometry, and the sketch shows a warning. A part whose 3D sketch holds such a pattern needs this PartCraft or a later one; using {{ui:Turn}} alone does not change that.

## Loft sections

A flat closed loop of a 3D sketch can be a section of a loft, picked in the view or from the Loft step's list: see [Sections from a 3D sketch](topic:sweep-loft-draft#sections-from-a-3d-sketch). One 3D sketch may hold several sections and the loft's centerline.

## Sweep along it

Draw the profile where the path starts, then {{ui:Sweep}}: see [Sweep, pipe, loft and draft](topic:sweep-loft-draft). Corners of the path stay sharp and are mitered; no rounds are added. Construction lines are not part of the path. When a sketch holds more than the one path (an imported drawing), use {{ui:Pick sketch curves}} in the path field to take only the curves you want ([Part of a sketch as the path](topic:sweep-loft-draft#part-of-a-sketch-as-the-path)), or mark the other pieces {{ui:Construction}}.

Arcs and circles are swept as true arcs. A chain of lines and arcs that meet tangent sweeps as one smooth body. A circle is a closed path, which needs [Exact Solids](topic:solid-kernels).

A path may mix lines and splines joined at shared points. Where a spline meets its neighbor the two have to run smoothly into each other (make the end side Along the same axis, or use {{ui:Tangent end}}); a sharp corner at a spline is refused.

With [Exact Solids](topic:solid-kernels) on, the sweep follows the true curve. Without it, {{ui:Sweep}} and {{ui:Pipe}} along a 3D sketch still build: the path is cut into short straight pieces, so the result differs very slightly. That way needs an open path with no sharp corners, and a sweep with no twist, scale, taper or guide; a pipe with no bend radius and no capped ends on a wall.

A {{ui:Pipe}} along a path that turns out of one plane needs a bend radius of more than half the outside diameter; it cannot miter those corners.

An older PartCraft does not know this step and says the file was saved by a newer version. A part whose 3D sketch holds a spline, an arc, a circle or a blend needs a PartCraft that has them: an older one says the file is newer. Flat curves are drawn in a [sketch](topic:sketch-basics).
