---
title: Measure distances, angles and mass
summary: Click two things in the view for the minimum distance, angle and ΔX ΔY ΔZ; measure from any spot on a face; read an edge's length, a hole's diameter, a face's area and boundary lengths, an arc in a section cut or a point's coordinates, in metric and inches; get volume, mass, center of mass and inertia of a part or an assembly; in the lab, slice a part at a height for the outlines and area of the cut.
section: tasks
order: 125
keywords: quick measure, edge length, length of an edge, length label, spot on a face, boundary length, outline length, hole perimeter, both units, metric and inches, arc in a section, section arc, point across, angle to axis, angle to x, above plate, below plate, height over the plate, how high is an edge, height of a body, above the plate, below the plate, slice, slice at a height, cross section, cross-sectional area, section area, area of a cut, outline of a cut, perimeter, heights table, sliceAt, slice_at, measure, distance, minimum distance, angle, length, radius, diameter, area, coordinates, delta, inspect, mass properties, mass, weight, center of mass, centre of mass, inertia, moment of inertia, density, material, inches, fractions, feet and inches, imperial, units, total length, several edges, add up edges, make parameter, keep a measurement, measured parameter, stop measuring
---

**Measure** works on the model in every workspace (Design, Form, Simulation, Generative, Manufacture) and in an assembly. It is in the **View** group's {{ui:Views}} menu, or press {{key:M}}. A card opens over the top left of the view.

## Metric and inches

In the lab. Every length in the card is written in both systems, for example 20 mm (0.7874 in); a part in inches or feet shows millimeters second. {{ui:Copy}} takes both. Untick {{ui:Show metric and inches}} to see one only; the choice is remembered in this browser, not in the file.

In the lab. {{ui:Units}} in the card chooses millimeters, decimal inches, fractions (with the {{ui:Nearest}} step) or feet and inches. Lengths and coordinates follow it; areas and volumes are in square and cubic inches. Mass and inertia stay in metric units. Until you choose, Measure uses the drawing's unit. The choice is kept in the part or assembly file when you save it. When a fraction is a rounding, rest the pointer on it to see the exact size.

## Measure one thing

Click a vertex, an edge or a face. The card shows:

- **A point** (a vertex, an edge midpoint or a circle center): its X, Y, Z.
- **A spot on a face**: click anywhere on a face away from those points. The card shows the spot's X, Y, Z and the face it lies on: flat, cylinder, cone and so on, and its area; a flat face's normal; a cylinder's radius and diameter (a hole's size, with the sign Ø). Areas are of the facets the mesh kernel builds.
- **A flat face's boundaries** (in the lab): {{ui:Outer boundary}} is the length round the outside and {{ui:Inner boundary 1}}, {{ui:Inner boundary 2}} and so on the length round each hole, shortest first. With Exact Solids they are the exact lengths of the edges. Without it a curved boundary is measured round its facets and marked approximate.
- **An edge**: straight, circle or curve, and its length; for a circle also the radius, the diameter (written with the sign, Ø 12 mm) and the center; for a straight edge the angles to the X, Y and Z axes.
- **Height over the plate** (in the lab): the plate is the floor the part stands on, the plane where Y is 0 (Y is up). A point that is not on it also shows {{ui:Above plate}} or {{ui:Below plate}}. An edge or the whole body shows the same row for its lowest point; see [Height of a selected edge or body](topic:measure#height-of-a-selected-edge-or-body).
- **The whole body**: hold {{key:Shift}} and click the part. You get its volume, area, mass and inertia (see below).

The pointer snaps to vertices, edge midpoints and circle centers within 10 pixels; a small blue dot shows the snap before you click. To pick a hole's center, point at the middle of the hole; to pick its rim (the circle), point at the rim.

## Height of a selected edge or body

In the lab. Outside Measure, a selected edge or body has a small label that says how far its lowest point is above the plate, or below it. It is in the unit Measure answers in, and it goes when you clear the selection. An edge or a body that lies on the plate has no label. The label never takes a click or a drag.

- **An edge:** click it.
- **A body:** turn on the selection filter for {{ui:Bodies}} only and click the body, or choose it from the list that {{key:Shift+L}} opens. An imported reference body and a part placed in an assembly show the label too.
- A curved edge is as low as the lowest of the points it is drawn with.

## Quick measure: the length of a selected edge

In the lab. With Quick measure on, a selected edge has a label beside it with its length. It is off until you switch it on, in any of three places, which always show the same state:

- the box {{ui:Quick measure: show the length of a selected edge}} on the Measure card;
- {{ui:Quick measure}} in the {{ui:View}} group's {{ui:Views}} menu;
- the command search ({{key:Ctrl+K}}): type "quick measure" or "edge length". You can also give the command a key in the keys list of Settings.

What a label shows:

- **A straight edge or a free curve:** its length, the true length along the curve.
- **A full circle** (the rim of a hole): the length round it and the diameter, for example 31.42 mm · Ø10 mm.
- **An arc** (the end of a fillet): its length and radius, for example 4.71 mm · R3 mm.
- **Several edges** (pick them with {{key:Shift}}+click): one label each and a total by the last one, for example 3 edges, 148.2 mm. Above 20 edges only the total is shown.

The labels follow the view as you turn it, in the part's unit (millimeters to two places unless the part keeps its own number of places). Their text can be selected and copied. They go when the selection goes or Quick measure is switched off. While the Measure card is open they label the edges picked there. A selected face or body shows no length, nothing is shown while a sketch is edited, and pictures saved from the view do not include them. The label of the height over the plate stays as it is. The choice is remembered in this browser.

## Measure between two things

**The line to the pointer** (0.16, in the lab). After a first pick that is a point (a corner, midpoint, center or a spot on a face), a line follows the pointer with its length beside it, snapping as the second pick does. Roll the mouse wheel to set the length in steps: each notch moves the end along the line to the next round multiple of the length step ({{key:Shift}} ten times, {{key:Ctrl}} a tenth) and the view does not zoom. Click or press {{key:Enter}} to take that end as a free point; it is listed like any other pick. Move the pointer more than a little and the line follows it again. {{key:Esc}} drops the line.

Click a second item. The card adds:

- With two points or spots, **the angles of the line between them** to the X, Y and Z axes (0 to 90°). The distance is from point to point. For two spots on two different faces {{ui:Between the faces}} is the least distance between those faces.

- **Minimum distance** and the two closest points, drawn in the view with a line between them.
- **ΔX, ΔY, ΔZ** from the first closest point to the second.
- **Angle** between two flat faces (between their normals, 0–180°), between two straight edges or axes (0–90°), or between an edge and a face.
- **Gap between the planes** for two parallel flat faces, **Center to center** for two circles or holes, **Axis to axis** for two parallel holes or cylinders. In the lab, two cylinder faces whose axes cross or pass each other (two bores on crossing shafts) give **Axis to axis** too: the shortest distance between the two axes.

## Nearest, center and farthest between round things

In the lab. Pick two round things whose axes are parallel: two hole walls, their rim circles, a pin and a hole, two cylinders side by side, or arcs of a section cut. The card shows one large figure and the choice {{ui:Main distance}}, and lists three rows:

- **Nearest:** the least distance between the two circles. Two holes of 10 whose centers are 40 apart are 30 apart. When one circle lies inside the other it is the gap between them; when they cross it is 0.
- **Center to center:** between the two centers or axes (40 in the example). {{ui:Axis to axis}} shows the same figure for two walls.
- **Farthest:** from the outer side of one to the outer side of the other, along the line through the two centers (50 in the example). It is not the largest distance between any two points of the two faces.

All three are worked out square to the axes, so a difference in height along the axes is not counted. When you picked two rims, {{ui:Minimum distance}} is still there; when you clicked two walls, the row {{ui:Between the picked spots}} gives the distance between the two places you clicked, which can be more than {{ui:Nearest}}. {{ui:Main distance}} chooses which of the three is the large figure and the line in the view. It starts on {{ui:Nearest}} and stays on your last choice. {{ui:Make parameter}} keeps the one that is shown.

Axes that are not parallel give the nearest distance only, with a note; two cylinder walls also list {{ui:Axis to axis}}, the shortest distance between their axes. So does a curved wall of an imported mesh, which has no axis.

## Points against a body

In the lab. Press {{ui:Points against a body}} on the Measure card to see how far points lie inside or outside a solid.

1. Choose the body in {{ui:Body}}, or click it. With one body it is chosen already.
2. Add points: click a corner, an edge middle, a circle center, a sketch point or any spot on a face; choose a sketch in {{ui:Add the points of a sketch}}; or type x, y and z under {{ui:Type a point}}.
3. Read the table. Each row has the point, its distance to the body's surface, where it is, and the nearest point on the body. A distance with a minus sign is inside the material, with a plus sign outside, and 0 lies on the surface. A point in a hole that goes through a part is outside.
4. Point at a row to see the short line from the point to the body. {{ui:Copy}} puts the table on the clipboard; {{ui:Save as CSV}} saves it as a file with plain signed numbers.

A point keeps the coordinates it had when you added it: it does not move with the sketch or the corner it came from. The distances are worked out again after a rebuild. A body that is not closed (a surface, or a mesh with holes) is refused, because it has no inside. Up to 5,000 points at a time. On curved faces the distances are measured to the facets the body is drawn with, and the table says approximate.

## Keep a measurement as a parameter

In the lab. A size you measured can stay in the [parameter table](topic:parameters) and follow the part.

1. Measure it: click an edge (its length, or a circle's diameter or radius), two faces (the distance or the angle between them), or two corners, edge middles or circle centers.
2. Press {{ui:Make parameter}} under the result. Choose what to keep in {{ui:Keep}}, give it a name such as `gap`, and press {{ui:Make parameter}}. {{key:Mod+Z}} takes it back in one step.
3. Use the name in any size box or formula: an extrude can be `gap - 0.4`.

After every rebuild PartCraft measures it again. When the part changes so that the value moves, the new number is written and the part is built once more, so what uses it follows in the same step.

- In the table it is marked {{ui:measured on the part}} and has no box to type in. {{ui:Show}} highlights what it measures; {{ui:Stop measuring}} makes it a typed parameter with its last value.
- Because it follows the part, a typed value, a slider, a configuration, a design table or a sweep cannot set it. Change what it measures.
- Two faces are kept, not the places you clicked on them. A single spot on a flat face has no size to keep. A whole body, an arc of a section cut and parts in an assembly cannot be kept.
- If a feature that the measurement depends on also uses the parameter, the value may never settle. PartCraft stops after three extra rebuilds, keeps the last number and says so in Problems.
- If what was measured is deleted, the parameter keeps its last value and Problems says so.
- Values are measured in millimeters (degrees for angles) to the nearest millionth. Without Exact Solids, a distance that involves a curved face is taken from the facets.
- Measuring happens in PartCraft as you work on the part. The command line and a parameter sweep build with the last measured number.
- A part with a measured parameter is saved as a newer file version, so an older PartCraft does not open it.
- To take a depth straight from the part, use **Length: From the part** in the [Extrude and Cut](topic:extrude-and-cut) panel: it makes this kind of parameter and sets the depth to it in one step.

## Arcs in a section cut

In the lab. Turn on [Section view](topic:section-view) ({{key:X}}), then Measure, and click an arc or circle of the outline where the part is cut. The card gives the radius, the diameter (with the sign Ø), the center, the {{ui:Point across}} (the point of the circle straight across the center from your click) and the clicked spot. The arc, its center and the line across are drawn. It works on a ring with a slit, where no whole circle is left. Where a cut arc lies on a cylinder of an Exact Solids part with its axis square to the cut, the figures are that cylinder's own; otherwise the arc is fitted to the facets and the card says so. Moving or closing the section drops the arcs picked on it.

## Example: spots and boundary lengths

In the lab.

1. On the Top plane, sketch a rectangle 40 × 30 mm with two circles inside it, 8 mm and 12 mm across. Extrude it 5 mm.
2. Press {{key:M}}. Click the top face away from its corners, edge middles and hole centers.
3. Read {{ui:Outer boundary}}: 140 mm (5.5118 in). {{ui:Inner boundary 1}} is 25.1327 mm (0.9895 in) and {{ui:Inner boundary 2}} 37.6991 mm (1.4842 in), with Exact Solids on. With it off, the two holes come out a little short and are marked approximate.
4. Click a spot on one of the side faces. The card adds the distance between the two spots, the angles of that line to the axes and {{ui:Between the faces}}.
5. Press {{ui:Copy}} to take the readout to a spreadsheet, or {{ui:Clear}} to start again.

## Total length of several edges

In the lab: pick one edge, then keep clicking edges. With two or more, the card shows **Total length (n edges)**. Click a picked edge again to take it out (with three or more the card lists one line per edge). Click along an edge, away from its ends and middle, so that the edge is picked rather than a point. A circle counts its circumference.

A third click on anything that is not an edge, or after a pick that is not an edge, starts again. {{key:Esc}} clears the picks; {{key:Esc}} again (or {{ui:Close}}) closes Measure. {{ui:Copy}} puts the results on the clipboard as tab-separated text, ready to paste into a spreadsheet.

### How exact it is

PartCraft builds the part with the mesh kernel, so distances are worked out on the facets of the mesh and the card says **approximate: of the facets**: right for flat faces and between vertices, slightly off for curved ones. A finer **Curves** setting brings them closer. Exact measuring on the true surfaces needs an exact kernel: not built yet in this version.

## Mass properties

Choose {{ui:Mass properties}} in the card or in the {{ui:Views}} menu. On a part, pick a **Material** in the card (steel, aluminum, plastics and others with their usual densities). In an assembly each part uses the material set in its properties (select the part, then **Material**), and the result is for all the parts together. A body with [a material of its own](topic:bodies) is weighed with that material.

The card shows mass, volume, area, center of mass, the inertia tensor (Ixx, Iyy, Izz and the products Ixy, Iyz, Ixz, in kg·mm², about the center of mass along the world axes) and the principal moments. Without a material it shows the same per unit density (mm⁵) and no mass.

To build on the center of mass of a part, add a reference point of type **Center of mass** (in the lab): see [Reference planes, axes and points](topic:reference-geometry#axes-and-points).

The numbers are exact for the tessellated solid the mesh kernel builds (curved faces as facets), so a round part comes out a little low, and the card says so. Material densities are typical handbook values; a real alloy or grade can differ by a few per cent.

### Stability

Under the mass rows, {{ui:Stability}} says whether the part stands on a flat floor and how far it can be tilted before it falls. In an assembly the shown parts are taken as one rigid body, each with its own material. Without a material for every part, the same density is assumed throughout, and the card says so.

Choose the side that is down after {{ui:Rests on:}}. It starts with the bottom of the model (−Y, as Y is up). Or press {{ui:Pick a face}} and click a flat face: that face goes on the floor. Press Esc to cancel.

- **Support area**: the area inside the outline of the places that touch the floor (within 0.05 mm of the lowest point). Feet that stand apart are joined by straight lines.
- **Center of mass height**: how far the center of mass is above the floor.
- **Tipping angle**: how far it can be tilted before it falls over the nearest edge of that outline. That edge is marked in red on the model, with a dot at the center of mass and a line down to the floor.

For example, a box 40 × 40 × 100 mm standing on a 40 × 40 face has a support area of 1600 mm², its center of mass is 50 mm up and 20 mm from each edge of the base, so it tips at 21.8° (the angle whose tangent is 20 / 50). Laid on a 40 × 100 face the center of mass is 20 mm up, and it tips at 45.0° about a long edge.

When the center of mass is not above the support, the card says {{ui:Falls over as it stands: the center of mass is outside the support}}. A rounded side or a single edge gives {{ui:Rests on a line: it rolls or rocks}}, and a ball or a single corner rests on a point.

This is about a part standing still. A push, an acceleration, friction and sliding are not worked out. The parts of an assembly are not checked one by one: a part lying loose on another is counted as fixed to it. If the model changes while the card is open, press {{ui:Mass properties}} again.

## Slice at a height

In the lab. Cut a part with a plane and read the outlines and area of the cut. It answers questions such as "what is the cross-section area 30 mm up?". Open Measure and press {{ui:Slice}} (a part, not an assembly). The model stays whole.

1. Choose the {{ui:Plane}}: {{ui:Top (XZ)}}, {{ui:Front (XY)}} or {{ui:Right (YZ)}}. The height is the model's coordinate along that plane: for Top it is Y. Or press {{ui:Pick a face}} and click a flat face: the figure is then the depth below that face.
2. Type the {{ui:Height}} and press {{key:Enter}}, or drag the slider under it.

The outlines of the cut are drawn on the part, and the card shows the area, the perimeter, how many separate pieces and holes there are, the size of the cut and its centroid. They follow {{ui:Units}}.

For example, a block 40 × 30 × 20 mm with a 10 mm hole down through it, cut by the Top plane at 10: one piece with one hole, an area of about 1121.5 mm² (1200 less the hole) and a perimeter of about 171.4 mm (140 around the outside and 31.4 around the hole).

- **Heights**: give {{ui:From}}, {{ui:To}} and {{ui:Step}} and press {{ui:Make table}} for one row per height, at most 500. {{ui:Copy}} puts the table on the clipboard; {{ui:Save CSV}} saves it.
- {{ui:Save DXF}} and {{ui:Save SVG}} save the outlines of the cut, in millimeters, each as a closed line. Curves are saved as straight segments, not as circles or arcs.

The figures come from the triangle mesh, also with Exact Solids on, so curves are as fine as the mesh. A plane that lies exactly in a flat face is moved a hair to one side, and the card says so. An outline that does not close (an open mesh) is counted and left out. Bodies that overlap each other are not merged first. Reference bodies are not cut. {{key:Esc}} goes back to Measure.

In a script, `sliceAt(part(), 10)` gives the same figures for the Top plane: `s.area`, `s.perimeter`, `s.pieces`, `s.holes` and `s.loops`. A third value chooses another plane (`'front'`, `'right'` or a normal such as `[1 1 0]`), and a fourth gives a point a normal passes through. A script cuts the model it is given, so `part()` includes reference bodies. An assistant asks with the `slice_at` tool.

## Measuring by an assistant

An assistant you have connected can take the same measurements in a part, by the names of faces and edges, and can test a list of points against a body: see [Use PartCraft with an AI assistant](topic:use-with-ai-assistants).

In the lab. To list volume, area, mass and size for every configuration or history step of a part file, use the command line: [Measure every configuration and step](topic:scripts-and-cli#measure-every-configuration-and-step).

## Compare two shapes

To measure the open part against another part, a STEP file or a mesh, use [Compare with a file](topic:compare-with-a-file).

## Notes

To leave a remark on a face, an edge or a corner instead of reading a number, see Notes on the part.

## Limits

- Snaps can find a point hidden behind other geometry; check the card says what you meant. An edge hidden behind a face can be picked ahead of a spot on that face.
- {{ui:Above plate}} and {{ui:Below plate}} show for a picked point, edge or whole body, not for a flat or curved face or an arc of a section cut picked by itself. Only lengths are written in both unit systems; areas, volumes and angles are not doubled.
- A ring with a slit can be built from facets even with Exact Solids on; its section arcs are then fitted and marked as such.
- Boundary lengths are for flat faces; the card lists the first 40 inner boundaries.
- {{ui:Nearest}}, {{ui:Center}} and {{ui:Farthest}} need two round things with parallel axes. In an assembly, {{ui:Points against a body}} takes one placed part as the body, and sketch points are not offered there.
- Measure is closed when you open a sketch or the drawing sheet, or switch workspace.
