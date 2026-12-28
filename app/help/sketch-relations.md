---
title: Sketch relations and dimensions
summary: Every relation and dimension a PartCraft sketch has, what to select for each, its symbol, and how it behaves when solving.
section: reference
order: 20
keywords: relations, constraints, coincident, horizontal, vertical, parallel, perpendicular, tangent, equal, concentric, midpoint, fix, distance, horizontal distance, vertical distance, radius, diameter, arc length, angle, symbols, glyphs
---

Relations fix how geometry sits relative to other geometry. Dimensions fix sizes. To add a relation, select items with the Select tool ({{key:S}}) and choose its button in the right panel; to add a dimension, use the Dimension tool ({{key:D}}) or the dimension buttons in the right panel. How to work with them: [Fully define a sketch](topic:relations-dimensions).

"Curve" below means a circle or an arc, unless a row names another kind. The origin counts as a point.

## Relations

| Button | Symbol | Select | Effect |
|---|---|---|---|
| {{ui:• Coincident}} | • (shown only when selected or in trouble) | Two points | The points meet |
| {{ui:• Coincident}} | • | A point and a line | The point lies on the line (or its extension) |
| {{ui:• Coincident}} | • | A point and a curve | The point lies on the circle or arc |
| {{ui:• Coincident}} | • | A point and an ellipse, spline or conic | The point lies on that curve and can slide along it |
| {{ui:≡ Collinear}} | ≡ | Two lines | Both lie on one straight line |
| {{ui:H Horizontal}} | H | A line or several lines; two or more points | The lines are level, or the points are at the same height |
| {{ui:V Vertical}} | V | A line or several lines; two or more points | The lines are upright, or the points are one above the other |
| {{ui:∥ Parallel}} | ∥ | Two lines | The lines run the same way |
| {{ui:⊥ Perpendicular}} | ⊥ | Two lines | The lines meet at a right angle |
| {{ui:⊥ Perpendicular}} | ⊥ | A line and a circle or arc | The line, carried on, passes through the center |
| {{ui:⊥ Perpendicular}} | ⊥ | A line and an ellipse, spline or conic | The line is square to the curve where one of its ends lies on it. If that end is only near the curve, a Coincident is added for it; if no end is near, you are told to put one on the curve first |
| {{ui:T Tangent}} | T | A line and a curve | The line touches the curve without crossing |
| {{ui:T Tangent}} | T | Two curves | They touch, outside or inside, as drawn |
| {{ui:T Tangent}} | T | A spline, conic or elliptical arc and a curve that meets one of its ends | The two leave that joint in the same direction |
| {{ui:T Tangent}} | T | A line and a whole ellipse | The line touches the ellipse |
| {{ui:T Tangent}} | T | An arc with an end lying on an ellipse, spline or conic | The arc leaves the curve smoothly at that place (0.16, in the lab) |
| {{ui:G2 Equal curvature}} | G2 | Two curves that meet end to end, one of them a spline, conic or elliptical arc | Same direction and same curvature at the joint |
| {{ui:= Equal}} | = | Two lines | Same length |
| {{ui:= Equal}} | = | Two curves | Same radius |
| {{ui:◎ Concentric}} | ◎ | Two curves | Same center |
| {{ui:◎ Concentric}} | ◎ | A point and a curve | The point sits at the curve's center |
| {{ui:M Midpoint}} | M | A point and a line or arc | The point sits at the middle of the line, or of the arc as drawn (with an arc: in the lab) |
| {{ui:M Midpoint}} | M | Two lines | Their middles meet (in the lab) |
| {{ui:M Midpoint}} | M | A line or arc and an arc | Their middles meet (in the lab). A full circle, an ellipse, a spline or a conic has no middle and is refused |
| {{ui:↔ Symmetric}} | ↔ | Two points and a line | The points are mirror images about the line (Mirror adds these) |
| {{ui:⚓ Fix}} | ⚓ | A point, a line, a curve or a spline | Holds it exactly where it is now (a spline: its points) |

Lines here include centerlines. Drawing adds some relations for you: snapping to a point makes it coincident, snapping to a curve puts the point on it, nearly level or upright lines get H or V, and a rectangle comes with its four corners joined, two H and two V.

**Fix** is a quick way to stop something moving, but the part then cannot follow a dimension change elsewhere. Prefer dimensions to the origin.

The **M** beside Midpoint is its symbol in the sketch, not a key ({{key:M}} is Mirror). Apply it from the buttons in the right panel, or with **Add the relation that fits the selection**, which proposes Midpoint when two lines' middles are already close (within 5% of the longer line) or a point is near an arc's middle. With two curves one M shows where the middles meet. A part that uses the new pairs is saved as a newer file version (136), which older versions of PartCraft refuse with a message.

**Several at once (in the lab build).** With three or more points or two or more lines picked, {{ui:H Horizontal}} or {{ui:V Vertical}} adds all the relations in one step, and one {{ui:Undo}} takes them all back. The first point picked stays where it is and the others come to it (if it has to move, because another point is fixed or held, it does). A window dragged around points has no picking order: the oldest point counts as the first. Each relation is an ordinary one that you can delete on its own, and pairs already level are left alone. If they cannot all be met, for example because a dimension holds two of the points apart in height, nothing is added and the message names what holds them. A mix of points and lines is not offered; a window that takes in whole lines also takes their ends, so pick several lines with {{key:Shift}}+click.

## Dimensions

| Button | Select | Measures | Shown as |
|---|---|---|---|
| {{ui:Distance}} | A line | Its length | Distance 40 |
| {{ui:Distance}} | Two points | The straight distance between them | Distance 40 |
| {{ui:Distance}} | A point and a line | The distance from the point to the line, square to it | Distance 40 |
| {{ui:Distance}} | Two parallel lines | The gap between them | Distance 40 |
| {{ui:Horizontal distance}} | Two points, or a line | The left-right distance only | Horizontal distance 40 |
| {{ui:Vertical distance}} | Two points, or a line | The up-down distance only | Vertical distance 40 |
| {{ui:Distance}} | A circle or arc with a point, a line or another circle (in the lab) | To its center, near edge or far edge | Distance to the far edge 40 |
| {{ui:Horizontal distance}}, {{ui:Vertical distance}} | A circle or arc with a point or another circle (in the lab) | The same, left-right or up-down only | Horizontal distance to the near edge 40 |
| {{ui:Radius}} | A circle or arc | Its radius | Radius R10 |
| {{ui:Diameter}} | A circle or arc | Its diameter | Diameter ⌀20 |
| {{ui:Arc length}} | An arc | Its length along the curve | Arc length 40 (on the sketch: 40 under an arc mark) |
| {{ui:Angle}} | Two lines that are not parallel | The angle between them, 0 to 180 degrees | Angle 30° |
| {{ui:Major radius}} | An ellipse | Half its long axis, from the center to the axis end | a 25 |
| {{ui:Minor radius}} | An ellipse | Its radius square to that axis | b 10 |

With the Dimension tool, PartCraft picks the kind from what you click and where you place the number:

| You click | You get |
|---|---|
| One line | Its length; for a slanted line, horizontal if the number goes above or below it, vertical if to the side |
| One circle | Diameter |
| One arc | Radius |
| Two points | Distance; horizontal or vertical as for a slanted line |
| A point and a line | Distance from the point to the line |
| Two lines | Angle, or the distance if they are parallel |
| A circle or arc with a point, a line or another circle | Distance to its near or far edge, by where the circle is clicked (in the lab): see [Sketch relations and dimensions](topic:relations-dimensions) |

**Offset** (shown as the distance) is made by the Offset tool: it holds a copied line parallel at that distance, or a copied arc or circle concentric with a radius that much bigger or smaller. The other pieces of the same offset carry an **O** relation and follow the one Offset dimension. See [Splines, trim, offset and other sketch tools](topic:sketch-tools).

An Offset dimension can be a **reference** (in the lab): right-click its number and choose **Make reference**, or use **Make reference** beside it in the list. The copied pieces stay parallel or concentric and all at one distance, but that distance is now free, so a dimension or relation elsewhere can set it (for example a distance between one source line and its copy). The reference shows the distance in brackets. While the sketch can meet a change by moving the copy alone, the source stays where it is. **Make driving** turns it back; it is refused while something else already sets the distance. An Offset dimension driven by an equation cannot become a reference until the equation is removed.

Dimension values are millimeters (or degrees), never negative. Radius and diameter must be more than zero. A value of 0 is allowed for distances: two points 0 apart are coincident.

## Arc length

Use it when you know how long a curve must be, not its angle: a curved slot, a bend allowance.

1. Select one arc with the Select tool ({{key:S}}) and choose {{ui:Arc length}} in the right panel.
2. Type the length and press {{key:Enter}}.

The dimension line is a curve around the arc, with a small arc mark over the number. Drag the number to move it, double-click it to change it. When the radius changes later, the ends move and the length stays. **Make reference** shows the length in brackets instead and lets it follow the geometry.

- A click on an arc with the Dimension tool still gives a radius. Use the panel button for the length.
- A full circle has no ends, so it is not offered.
- The length must be more than zero. If the radius is held, it must also be less than one full turn (2 × π × radius); a longer length turns the two relations red and the sketch stays as it was. If nothing holds the radius, the radius can grow to fit the length.
- A drawing does not bring this dimension onto the sheet yet.

## How solving behaves

- **Least movement.** When a value changes, the solver moves the geometry as little as possible. A line whose length changes grows equally at both ends if nothing holds either end.
- **No flipping.** Distances from a point to a line, horizontal and vertical distances, angles and tangency remember which side they were made on. Changing a value never flips the geometry to the other side.
- **Conflicts leave things alone.** If relations contradict each other, the sketch stays exactly as it was and the conflicting ones turn red.
- **Redundant relations** (implied by others) are named in the status bar ("is already implied. Delete it.") and the feature still builds, with a warning.
- **Loose and surplus at a glance.** In a sketch, *Select free points* selects every point that can still move and says how many corners are free and how many sizes are still open (or "The sketch is fully defined."). *Select surplus relations* selects every relation or dimension that is said twice or fights another, in the list and in the view; Delete removes them. Both are in the Edit › More menu and the command list, and you can give them a key in Settings. The projected edges, the origin and the copies of a pattern are never free. Very large sketches are not tested at once; a sentence says so.
- **Tangent joints.** Where a fillet arc meets its lines at a shared end point, tangency is solved in a form that stays well defined there, so sketch fillets do not read as over defined.
- **Bending by a drag.** {{key:Alt}}+drag on a curve keeps its Tangent and Equal curvature relations at the ends: the neighbor turns or reshapes. See [Bend and reshape by dragging](topic:sketch-edit#bend-and-reshape-by-dragging).

## Reference (driven) dimensions

A reference dimension shows a size and holds nothing. Its number is in brackets, and it follows the geometry.

- A dimension you add with the {{ui:Dimension}} tool that other relations already fix is added as a reference by itself, and the status bar says so.
- In the list in the right panel, **Make reference** turns a driving dimension into a reference. **Make driving** turns it back. That is refused while it would over define the sketch.
- An equation cannot drive a reference dimension.
- An [Offset dimension](topic:sketch-tools) can be a reference too: its pieces still stay together.

## Not available yet

Coradial and pierce relations; ordinate dimensions; the length of an elliptical arc, a spline or a chain of curves; arc length brought from the part onto a drawing.
