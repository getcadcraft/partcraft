---
title: Corner relief: dogbone and T-bone cuts for a square fit
summary: A round router bit cannot cut a sharp inside corner, so a square tenon or panel will not go into a routed pocket. Corner relief cuts a round hole into each inside corner of a pocket or cut-out in the model (dogbone or T-bone), through the pocket's depth. For the toolpath alone, use the Corner reliefs option on a Manufacture operation.
section: tasks
order: 65
keywords: dogbone, dog-bone, dog bone, t-bone, tbone, corner relief, inside corner, router, CNC, tenon, square part, pocket, cut-out, overcut, tool radius, relief
---

A round bit leaves its own radius in every inside corner, so a square part will not seat. There are two answers, and they do different things:

| | Changes | Use it when |
|---|---|---|
| **Corner relief** (a feature in the history) | the model: the relief is cut into the part, so it is in the drawing, the STEP and the mesh | the part is the pocket, or you want the relief to show |
| **Corner reliefs** (an option on a Manufacture contour or pocket) | the toolpath only: the model is not changed | the shape is right as drawn and only the cutter needs to go further into the corners |

Use one, not both: if the relief is already in the model, the toolpath finds no sharp inside corner left and adds nothing.

## Corner relief, the feature

1. Choose {{ui:Corner relief}} in the Features group (the Dress group in the ribbon, under More).
2. {{ui:Pick faces}}: click the flat face the corners are on, the floor of a blind pocket, or the face a cut-out opens in. Then {{ui:Done picking}}. Or choose the cut under **Find in the cut**: its inside corners are found by themselves.
3. Type the **Tool diameter (mm)** or click one of the tool diameters from your Manufacture tool library. A diameter can be a parameter or an equation like any other number.
4. Choose the **Style**.

| Style | The hole's center is | Result |
|---|---|---|
| **Dogbone** | on the corner's bisector, at the tool radius from the corner, so the circle passes through the corner point | a round notch that reaches out of both walls |
| **T-bone** | on one wall, where the circle just touches the other wall's line at the corner | the relief sits in one wall only: **T-bone along** the longer wall or the shorter one |

**Extra clearance (mm)** moves the circle that far past the corner point. The hole runs through the pocket's depth: to the floor of a blind pocket, through a cut-out.

The panel says how many corners needed it ("4 of 4 corners needed a relief"). A rounded corner whose radius is already at least the tool's radius is left alone and counted: a bit of that size reaches it. A smaller rounding is relieved from the sharp corner it was cut from.

The volume taken out of a plate by four dogbone reliefs of tool radius r and depth d is 4 d r² (π/2 − 1). A T-bone takes half a circle per corner, d π r² / 2.

The feature stays in the history after the pocket it relieves and follows it when you change the pocket: edit the pocket from 40 × 20 to 50 × 20 and the reliefs move with the corners. Suppress it and the plain pocket comes back. Delete the pocket and the relief goes with it.

## A worked example

A plate 100 × 60 × 12 with a 40 × 20 pocket 6 deep: a 40 × 20 × 6 block should drop into it with a 6 mm bit.

1. Make the plate and cut the pocket. The inside corners are sharp, so the block seats; but a 6 mm bit would leave a radius of 3 in each corner and the block would not.
2. Choose {{ui:Corner relief}}, click the pocket floor, then {{ui:Done picking}}.
3. Set **Tool diameter (mm)** to 6, **Style** to Dogbone. The panel says "4 of 4 corners needed a relief" and four round notches appear in the corners.
4. Change the pocket to 50 × 20. The four reliefs move to the new corners.
5. For the toolpath instead: leave the pocket plain, open Manufacture, add a **Pocket**, choose the 6 mm tool and set **Corner reliefs (toolpath only)** to Dogbone. The simulation clears the stock right into each corner point.

Four dogbones of tool radius 3 mm and depth 6 mm take out 4 × 6 × 3² × (π/2 − 1) = 123.3 mm³ (the mesh shows about 0.4 % less, because a circle is built from flat facets).

## Limits and settings it changes

- The feature changes the model (and so the drawing, the STEP and the mesh); the toolpath option changes only the program and the simulation.
- Picking a single edge is not built: pick the pocket floor or the cut.
- It works in the lab build only for now.

## Corner reliefs on a toolpath

On a Manufacture **Contour** (inside) or **Pocket** operation, set **Corner reliefs (toolpath only)** to **Dogbone** or **T-bone** (and **T-bone along** the longer or shorter wall). At each sharp inside corner of the tool's path the tool goes out to the relief position along a straight line and comes back, on every depth pass. For a 90° corner the extra move is the tool radius × (√2 − 1); for other angles the simulation and the G-code show the exact figure. It is plain G1 moves, so every post writes it.

This setting changes the toolpath and the simulation only: the model is not changed. The default is **None**, and with None the program is exactly what it was.

- Outside corners get nothing (an outside contour of a rectangle adds no moves). Only straight-to-straight inside corners of the outline are relieved: not corners where a curve meets a wall, and not rounded corners.
- On an outside contour with tabs, a relief inside a tab is cut at the tab's height: it never cuts through a tab.
- A part saved with this option on is saved as file version 8: PartCraft 0.12 says the file is newer instead of dropping the option.

## Not tested

- Corners not square to the tool axis, 3D operations, the Laser panel and the Router carving add-on.
- The per-part DXF output with dogbone corners.
- Manufacture of a part that has the Corner relief feature in it: on the mesh kernel the arcs of the relief on the pocket floor are not always read back as exact arcs, so that floor outline is a polyline. Use the toolpath option on the plain pocket instead.

## Exact Solids

Corner relief is built by the mesh kernel. With the Exact Solids add-on on, a part that has one is built by the mesh kernel as a whole and the status line says so.

## For a router or a laser: the relief in the cutting file

{{ui:Export}} › {{ui:Flat parts as DXF…}} can add the same dog-bone reliefs to the flat parts it writes, without changing the model: tick **Add corner relief to inside corners** and type the cutter diameter. See [Flat parts as DXF, one file per part](topic:export-files#flat-parts-as-dxf-one-file-per-part).

## Files

A part with a Corner relief, or an operation with Corner reliefs on, is saved as file version 8.
