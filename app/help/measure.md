---
title: Measure distances, angles and mass
summary: Click two things in the view for the minimum distance, angle and ΔX ΔY ΔZ; read an edge's length, a hole's diameter, a face's area or a point's coordinates; get volume, mass, center of mass and inertia of a part or an assembly; in the lab, slice a part at a height for the outlines and area of the cut.
section: tasks
order: 125
keywords: slice, slice at a height, cross section, cross-sectional area, section area, area of a cut, outline of a cut, perimeter, heights table, sliceAt, slice_at, measure, distance, minimum distance, angle, length, radius, diameter, area, coordinates, delta, inspect, mass properties, mass, weight, center of mass, centre of mass, inertia, moment of inertia, density, material, inches, fractions, feet and inches, imperial, units
---

**Measure** works on the model in every workspace (Design, Form, Simulation, Generative, Manufacture) and in an assembly. It is in the **View** group's {{ui:Views}} menu, or press {{key:M}}. A card opens over the top left of the view.

## Inches

In the lab. {{ui:Units}} in the card chooses millimeters, decimal inches, fractions (with the {{ui:Nearest}} step) or feet and inches. Lengths and coordinates follow it; areas and volumes are in square and cubic inches. Mass and inertia stay in metric units. Until you choose, Measure uses the drawing's unit. The choice is kept in the part or assembly file when you save it. When a fraction is a rounding, rest the pointer on it to see the exact size.

## Measure one thing

Click a vertex, an edge or a face. The card shows:

- **A point** (a vertex, an edge midpoint or a circle center): its X, Y, Z.
- **An edge**: straight, circle or curve, and its length; for a circle also the radius, the diameter and the center.
- **A face**: flat, cylinder, cone and so on, and its area; a flat face's normal; a cylinder's radius and diameter (a hole's size). Areas are of the facets the mesh kernel builds.
- **The whole body**: hold {{key:Shift}} and click the part. You get its volume, area, mass and inertia (see below).

The pointer snaps to vertices, edge midpoints and circle centers within 10 pixels; a small blue dot shows the snap before you click. To pick a hole's center, point at the middle of the hole; to pick its rim (the circle), point at the rim.

## Measure between two things

Click a second item. The card adds:

- **Minimum distance** and the two closest points, drawn in the view with a line between them.
- **ΔX, ΔY, ΔZ** from the first closest point to the second.
- **Angle** between two flat faces (between their normals, 0–180°), between two straight edges or axes (0–90°), or between an edge and a face.
- **Gap between the planes** for two parallel flat faces, **Center to center** for two circles or holes, **Axis to axis** for two parallel holes or cylinders.

A third click starts a new pair. {{key:Esc}} clears the picks; {{key:Esc}} again (or {{ui:Close}}) closes Measure. {{ui:Copy}} puts the results on the clipboard as tab-separated text, ready to paste into a spreadsheet.

### How exact it is

PartCraft builds the part with the mesh kernel, so distances are worked out on the facets of the mesh and the card says **approximate: of the facets**: right for flat faces and between vertices, slightly off for curved ones. A finer **Curves** setting brings them closer. Exact measuring on the true surfaces needs an exact kernel: not built yet in this version.

## Mass properties

Choose {{ui:Mass properties}} in the card or in the {{ui:Views}} menu. On a part, pick a **Material** in the card (steel, aluminum, plastics and others with their usual densities). In an assembly each part uses the material set in its properties (select the part, then **Material**), and the result is for all the parts together.

The card shows mass, volume, area, center of mass, the inertia tensor (Ixx, Iyy, Izz and the products Ixy, Iyz, Ixz, in kg·mm², about the center of mass along the world axes) and the principal moments. Without a material it shows the same per unit density (mm⁵) and no mass.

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

An assistant you have connected can take the same measurements in a part, by the names of faces and edges: see [Use PartCraft with an AI assistant](topic:use-with-ai-assistants).

## Compare two shapes

To measure the open part against another part, a STEP file or a mesh, use [Compare with a file](topic:compare-with-a-file).

## Notes

To leave a remark on a face, an edge or a corner instead of reading a number, see Notes on the part.

## Limits

- Snaps can find a point hidden behind other geometry; check the card says what you meant.
- Measure is closed when you open a sketch or the drawing sheet, or switch workspace.
