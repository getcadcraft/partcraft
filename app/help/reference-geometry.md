---
title: Reference planes, axes and points
summary: Make planes offset from a face, at an angle, through three points, midway, tangent to a cylinder, square to an edge or through an edge and a point; axes; points at edge middles, crossings and plane corners; sketch on them and use them as revolve axes, pattern directions and mirror planes; name a spot on the part and be warned when the surface moves away from it.
section: tasks
order: 65
keywords: datum, fitted plane, best fit plane, axis along an edge, axis of a hole, between objects, midpoint, intersection point, plane through edge and point, reference plane, work plane, construction plane, datum plane, offset plane, plane at angle, midplane, tangent plane, reference axis, construction axis, datum axis, parallel axis, axis through a point, reference point, work point, center of mass point, center of gravity, sketch on plane, named spot, label a spot, flag, mark a place on the part, surface moved, hole at a spot, points from a table, paste points, coordinates list
---

Reference geometry is the scaffolding you build features on: a **plane** to sketch on where no face is, an **axis** to revolve or pattern about, a **point** to stop an extrude at. It has no material of its own. Planes show in the view as pale squares, axes as dashed lines, points as small crosses; all three join the history and follow what they were made from when you change a size upstream.

A **reference body** is a different thing: a whole solid you design around that is left out of exports. See [Reference bodies](topic:bodies).

They are in the Features group's {{ui:More}} menu: {{ui:Plane}}, {{ui:Axis}}, {{ui:Point}}. A **Helix** is reference geometry too, a curve: see [Helix and Coil](topic:helix-and-coil).

## Make a plane

1. Click a flat face, or a base plane in the history, to start from it (optional).
2. Choose {{ui:More}}, then {{ui:Plane}}. It starts as an offset plane 20 % of the part's size away from what you picked (or from the top plane).
3. In the right panel choose the **Type** and its references:

| Type | References | Numbers |
|---|---|---|
| Offset from a plane or face | **From plane** | **Distance (mm)**, negative for the other side |
| At an angle, through an edge or axis | **From plane**, **Turn about** (a world axis, an axis feature, or a picked straight edge) | **Angle (°)** |
| Through three points | **Point 1**, **Point 2**, **Point 3** | — |
| Midplane between two | **First plane**, **Second plane** (parallel: half way; meeting: the plane that halves the angle) | — |
| Tangent to a face at a point | **Face** (flat or curved), **At point** (a sketch point, a point feature or a corner of the part) | — |
| Square to an edge, at a point | **Edge**, **At point** (the plane goes through the edge's point nearest it, and through the point too) | — |
| Through an edge and a point | **Straight edge** (or an axis), **Through point** | — |
| Square to an edge at its middle | **Edge** (half way along it, square to it there), or with no edge **Point 1** and **Point 2** (the plane half way between them) | — |
| Fitted to points | Three or more points (see [below](topic:reference-geometry#a-plane-fitted-to-points)) | — |

Every reference has a **Pick** button: choose it, then click in the view. A plane slot takes a base plane, a reference plane or a flat face; a point slot takes the end of an edge (click near that end), a point feature, or a spot on a face; an edge slot takes an edge. {{key:Esc}} cancels a pick. **Flip the normal** turns the plane over (which way a sketch on it faces).

## Picked faces and edges

The **Face** and **Edge** slots work with and without the Exact Solids add-on (in the lab, not in a released PartCraft yet). A plane or axis keeps the face or edge it was made from and follows it when an earlier step changes. When the face or edge is no longer there, the step says which pick is lost.

- An axis **along an edge** takes a straight edge, or a circle or arc for its axis. Other curved edges have no single axis: use a plane square to the edge.
- An axis **of a cylinder or cone** takes the face of a hole, a boss, a cone or a fillet.
- A plane **square to an edge** takes a straight edge, a circle, an arc or a free-form curve. On a free-form curve without Exact Solids the direction is read from the lines the curve is drawn with, and the panel says **Approximate**.
- Without Exact Solids a face is known by its shape only when PartCraft made it (flat, cylinder, cone, ball or ring) or an imported file named it. A plane tangent to a free-form face needs Exact Solids.

Designer is responsible for confirming values.

**To try it:** sketch a 60 by 40 rectangle with a circle of 10 across at (20, 15) and {{ui:Extrude}} it 20. Choose {{ui:More}}, then {{ui:Axis}}, set **Type** to **Axis of a cylinder or cone**, **Pick** the wall of the hole: the axis runs along Z through (20, 15).

## A plane fitted to points

Choose **Type** **Fitted to points** (in the lab, not in a released PartCraft yet). The plane is the one that lies closest to all the points together (least squares of their distances). It goes through their average. With exactly three points it is the plane through them.

- **Pick points**, then click in the view. A click near a corner adds that corner. A click along an edge adds both its ends; on a circle it adds the center. {{key:Esc}} ends picking.
- **Add a point** lists sketch points and point features.
- **Remove** takes a point out of the list.
- The plane faces the side you were looking from when you chose the type, and keeps it. **Flip the normal** turns it over.
- **Largest distance of a point** says how far the worst point is from the plane, in the part's unit.
- Fewer than three points, or points that are all in one line, make no plane.

Designer is responsible for confirming values.

**To try it:** on a block, choose {{ui:More}}, then {{ui:Plane}}, set **Type** to **Fitted to points**, {{ui:Pick points}} and click near the four top corners. The panel reads a largest distance of 0 mm.

A part with a fitted plane is saved as file version 217, which an older PartCraft does not open.

## A plane that touches a face at a point

Choose **Type** **Tangent to a face at a point**, **Pick** the **Face**, then give the **At point**: choose a sketch point or a point feature in the list, or **Pick** a corner of the part (click near the end of an edge). The plane touches the face at the place nearest your point, facing out of the solid, and follows the point and the face when they change. **Point to face** in the panel says how far away the point is.

- On a cylinder the plane is on the side of the axis where the point is, even when the point is past the cylinder's end.
- On a flat face it is the face's own plane.
- On a free-form face there can be several places near the point; the plane takes the nearest one found.
- Nothing is built when the nearest place is past the edge of the face, when the point is on the axis of a cone or ring or at the center of a sphere, or when the nearest place is the tip of a cone.

This is in the lab, not in a released PartCraft yet. It needs the Exact Solids add-on.

**To try it:** with Exact Solids on, draw a half circle of radius 20 and the line that closes it, centered on the origin of the Front plane, and {{ui:Revolve}} it about the X axis: a ball 40 across. Make a second sketch on the Front plane with one point at (30, 0). Choose {{ui:More}}, then {{ui:Plane}}, set **Type** to **Tangent to a face at a point**, **Pick** the ball and choose the point in **At point**. The plane stands at x = 20, square to the X axis, and **Point to face** reads 10 mm. Move the point to (0, 30): the plane moves to y = 20 and faces along Y.

## Sketch on a plane

Select the plane (in the history or by clicking its square in the view) and choose {{ui:Sketch}}, or **Sketch on it** in its panel. The sketch follows the plane: change the plane's distance and the sketch, and every feature on it, moves too.

## Axes and points

- {{ui:Axis}}: through two points, the axis of a cylinder or cone, where two planes meet, along a straight edge (or the axis of a circular edge), or square to a face through a point.
- **Axis**, type **Parallel through a point**: pick a **Direction** (World X, Y or Z, an axis, a plane's normal, or a straight edge with {{ui:Pick}}) and a **Through point**. The axis runs through the point that way and follows the part when it changes; a picked corner and a picked straight edge work with or without Exact Solids. A curved edge cannot give the direction. This type is in the lab, not in a released PartCraft yet.

  **To try it:** make a block, choose {{ui:More}}, then {{ui:Axis}}, set **Type** to **Parallel through a point**, **Direction** to **World Z**, and **Pick** a corner of the block as the **Through point**. Make the block wider: the axis stays on its corner.
- {{ui:Point}}: at coordinates, at a vertex or sketch point, or at the center of a circular edge, plus the points "between objects":

| Point type | References |
|---|---|
| Middle of an edge (or between two points) | **Edge** (half way along its length, also for arcs and curves), or with no edge **Point 1** and **Point 2** |
| Where an edge or axis meets a face or plane | **Edge** (straight or curved) or an axis, and **Meets plane** (a plane or flat face) or **Or a face** (a flat face or a cylinder). A circle crosses a plane twice and a line goes through a cylinder twice: **The other crossing** takes the second |
| Where three planes meet | **First**, **Second** and **Third plane** (planes or flat faces) |
| Part-way along an edge (in the lab) | An **Edge** (straight or curved), **Measured by** a share of its length (0 to 1) or a length in millimeters, and from which end |
| Where two edges meet (in the lab) | **First edge** and **Second edge**. Straight edges that cross, or a curved edge and another edge; when they cross twice, tick the other crossing |
| Center of mass | None needed. Where the part has several bodies (this needs Exact Solids), **Body**: **Whole part** or one body |

**Center of mass** is the center of volume of the solid as it stands at that step of the history, the same as the center of mass while the part is one material (bodies of different materials are not weighted). It moves when the features before it change, and anything built on it moves with it; features made after the point do not move it. Reference bodies are not counted, and before there is a solid the point fails with a message. **This is in the lab**, not in a released PartCraft yet.

**To try it:** sketch a 100 × 60 rectangle from the origin on the Front plane and extrude it 20. Choose {{ui:More}}, then {{ui:Point}}, and set **Type** to **Center of mass**: a cross marks the point and the panel reads **At** 50, 30, 10. Make the rectangle 140 long and the point goes to 70, 30, 10, taking anything built on it along.

A part with a Center of mass point is saved as file version 85, which an older PartCraft does not open.

Each one fails with a plain message when its references do not fit: a line parallel to the plane, a line that misses the cylinder, an edge that does not reach the plane, three planes that do not meet in one point, a point on the line it should fix a plane with.

## Points from a table

To put many reference points at once, choose {{ui:More}}, then {{ui:Points from a table}}. **This is in the lab**, not in a released PartCraft yet.

- Paste one point a row: x, y and z, separated by commas, tabs or semicolons (a spreadsheet's copy works as it is). With two numbers, z is 0. A header row is optional; one that names x, y and z picks those columns. Numbers are in the part's unit.
- **Measured from**: the origin, the Front, Top or Right plane, a reference plane, or a flat face (click the face before you open the box). On a plane or face, x and y run along it and z away from it. The points are placed where the plane is now and do not follow it later.
- The box says how many points will be made and which rows cannot be read (by row number); those are left out. One paste makes at most 500 points.
- {{ui:Make points}} adds them all in one step: one {{ui:Undo}} takes them all out. Each is an ordinary reference point at typed coordinates.

Use them in other features:

| Where | How |
|---|---|
| Revolve | **Axis**: pick the axis feature from the list (it must lie in the sketch's plane) |
| Circular pattern | **Axis**: the axis feature |
| Linear pattern | **Direction**: an axis feature, or a plane (its normal) |
| Mirror | **Mirror plane**: a reference plane |
| Extrude | **End**: Up to face or plane, Offset from face, Up to vertex (a point feature) |
| Draft | **Neutral plane** |

## Named spots

A **named spot** is a reference point with a name that remembers the face, edge or corner it was put on. Use it for a place that matters, such as a cable exit or a mounting point. **This is in the lab**, not in a released PartCraft yet.

1. Choose {{ui:More}}, then {{ui:Named spot}}, and click the place: a face, an edge or a corner (a click close to a corner takes the corner). Or right-click a face and choose {{ui:Name this spot}}. If you have set the marking menu to open on the right button, the right button opens that instead: use {{ui:More}}.
2. Type the name and press {{key:Enter}}. {{key:Esc}} before the click cancels.

A flag with the name stands on the spot, and the history lists it again under {{ui:Named spots}}. Click the flag or its line there to open the spot's card.

The spot rides with what it is on: make a box taller and a spot on its top face goes up with the face. On a flat face the spot keeps its place across the face; it does not stretch with the face.

After each rebuild PartCraft checks that the spot still lies on the part. When it does not, the flag and the history show a warning:

- **Surface moved**: the face is still there, but it is no longer under the spot (a pocket, a new boss, a shorter part). The card says how far the nearest surface is and which step it has been so since.
- **Face gone**: the face, edge or corner the spot was on no longer exists.

The card of a spot has:

| Control | What it does |
|---|---|
| **Tolerance (mm)** | How far the surface may be before the spot warns; 0.05 to start with |
| **Put back on the surface** | Moves the spot to the nearest point of the part and ties it to the face there. The spot moves down the history, after the step that made that face; Undo takes it back. If something made from the spot comes before that step, the spot keeps its place in the history and PartCraft says so |
| **Pick again** | Click a new place |
| **Hole here** | For a spot that is on a flat face: adds a sketch with a point that follows the spot, and a through hole at it. A hole made this way does not set off the warning |
| **Copy table** | Name, X, Y, Z and state of every spot, ready to paste into a sheet |

**To try it:** make a box 20 high, name a spot in the middle of its top face, then make the box 30 high: the flag goes up with the face. Now cut a pocket 5 deep around it: the flag warns that the surface is 5 mm away. {{ui:Put back on the surface}} sets it on the floor of the pocket.

A named spot is also a reference point: choose it where a point feature is asked for, such as a plane through three points or an extrude up to a vertex. Deleting a spot leaves a hole made at it where it is.

A part with a named spot is saved as file version 36, which an older PartCraft does not open.

Not in this version: marks for named spots on drawings, named spots in ModelCraft, and named spots in a STEP export.

## When a reference is gone

A plane made from a face that no longer exists fails with a message naming it, such as "The face it sits on is gone from Extrude1." It is never moved to another face. The sketches and features on it are marked "not built" until you pick a new reference; the rest of the part stays as it was.

:::note
Without the Exact Solids add-on PartCraft builds the part from facets. Lines, circles, flat faces and cylinders are still exact for reference geometry; a free-form curve is read from the lines it is drawn with.
:::
