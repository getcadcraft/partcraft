---
title: Check for machining and Check for molding
summary: Test a part against a cutter, its reach, a least wall, the directions you can hold it in, or against a pull direction, least draft and a range of wall thickness, and see every problem marked on the part.
section: tasks
order: 132
keywords: check for machining, check for molding, machinability, moldability, inside corner, cutter radius, reach, pocket depth, wall thickness, undercut, setups, three-axis, draft, sink, rule set, csv, design for manufacturing
---

Before a part goes to a machine shop or a molder, press one button and read a list: "inside corner R1 at the pocket, your smallest cutter is Ø6", "this face cannot be reached from the directions you chose", "wall 0.6 mm here, your least is 1". Every line is **a problem with a place**: click it and the part is marked in color there.

The checks are advice on shape. They are not a quote and not a process plan, and the starting numbers are plain round defaults, not any shop's or standard's rules. Set the numbers to what your shop or mold maker tells you.

## Open it

Open {{ui:Export}} in the toolbar and choose {{ui:Check for machining…}} or {{ui:Check for molding…}}, next to {{ui:Check for 3D printing…}}. Press {{ui:Check}} to run it. The card works on the part in the Design workspace.

## Check for machining

Set these limits:

- **Smallest cutter diameter** and **Cutter reach** (the length below the holder).
- **Least wall**.
- **Deepest pocket or hole, as a multiple of its width** (4 to start).
- **Directions the part may be held in**: any of ±X, ±Y, ±Z (all six to start), or **Find the fewest**.

The list shows:

| Line | Means |
|---|---|
| Inside corner | A concave corner along a direction the tool can come from, with a radius under the cutter radius. A sharp corner counts as radius 0 |
| Depth against the reach | A pocket or hole deeper than the cutter's reach |
| Depth against the width | A pocket or hole deeper than the multiple you typed |
| Wall | A wall thinner than the least, found by rays along the inward normal; the least value and its place are given |
| Not reached | Faces that none of your chosen directions reaches, with their area; it says whether some other direction would reach them |

Flat faces lying on the outside of the part's box are the stock's own faces and are left out of the reach and the setups.

To send a part out for a price, {{ui:Save a package…}} has a choice [For a machining quote](topic:export-files) that puts this check's findings on a one-page summary with the STEP file and the drawing.

**Setups** is the fewest of your chosen directions that together reach every reachable face, worked out as the count for a three-axis machine. It is not a process plan. Tick {{ui:Color faces by setup}} to see which faces each setup covers.

## Check for molding

Set the **Pull direction** (the mold also opens the other way, so the opposite half is checked too), the **Least draft** in degrees, the **Least wall** and **Greatest wall**, and the **Least inside radius**. The list shows:

- **Draft**: faces with less draft than the limit. The angle is the one {{ui:Draft analysis}} uses (see [Check draft for molding and casting](topic:draft-analysis)).
- **Undercut**: faces that cannot leave the mold along the pull, with their area.
- **Wall** and **Thick wall**: walls outside your range. The thickest wall is given with its place, as a sink risk: a very thick wall may sink or warp when it cools.
- **Inside radius**: inside corners sharper than your limit.

To fix a draft finding, use the {{ui:Draft}} feature on those faces (see [Sweep, loft and draft](topic:sweep-loft-draft)) and check again.

## Read the list

Each line has a word (**Problem** or **Passed**), the measured value, the limit, one line on what to change and the place. Click a problem to select it, zoom to it and color it on the part. Tick {{ui:Hide passed}} to leave the lines that passed out.

Radii are read from the facets of the shape, so they are marked **estimate**; on a fine mesh they are good to a few percent, on a coarse one worse. The card also says how exact the places and angles are. On a part with very many facets the rays are thinned, and a small place may be missed.

The part must be changed and checked again for the list to follow it; the card says **The part changed** when its list is out of date.

## Rule sets

A **rule set** is a named group of limits. Two start sets, **Machining, general** and **Molding, general**, hold the plain defaults. Change the limits, type a name and press {{ui:Save set}}: the set is kept in the part and is there when you save and reopen it. {{ui:Use as my default}} keeps the limits in this app's settings on this computer, so every part starts from them.

## Save the list

{{ui:Save as CSV}} writes one line for each line of the list: the kind, whether it was a problem, the place, the value and the limit, whether it is an estimate, and the advice.

The assistant can run either check with a rule set and read the findings as data.

:::note
Not checked: parts above a few hundred thousand facets, tool holders and tool shape beyond the diameter and reach, and the parting line. The checks do not change the part.
:::
