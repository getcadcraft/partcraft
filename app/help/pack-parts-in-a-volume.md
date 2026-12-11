---
title: Pack parts in a volume
summary: Arrange the parts of an assembly (or the bodies of a part) in three dimensions in a box, with a gap between parts and to the walls, see how full the box is, move parts by hand with the gap checked, and save a 3MF, an STL and a packing list
section: tasks
order: 133
keywords: pack, packing, nest, 3d nesting, build volume, powder bed, shipping box, box, fill, gap, layers, packing list, csv, 3mf, stl, turn, quarter turns, not fitted, fill share, selective laser sintering
---

A powder-bed printer prints in the whole build volume, not on one flat bed, and a shipping box is filled in layers. **Pack in a volume** arranges the parts in a box of the size you give, keeps a gap you choose between parts and to the walls, and tells you how full the box is.

## Pack

1. Open the assembly. Choose {{ui:Export}}, then {{ui:Pack in a volume…}}. For a part with two or more bodies the command packs the bodies.
2. The list has one row for each different part, with the copies to pack (it starts at the number placed in the assembly) and its size. Change a copy count if you want more or fewer.
3. Set the box width, depth and height in millimeters (the start is 200 × 200 × 200), the gap between parts and to the walls (2 mm), and the turning a part may take: **None**, **Quarter turns about the upright axis only**, or **Quarter turns about all axes**.
4. Press {{ui:Pack}}. The work runs in the background and shows how far it is. {{ui:Cancel}} stops it and keeps the arrangement so far. A time limit of 60 seconds does the same; the parts not placed by then are listed as not fitted. A setting you change afterwards does not move the parts: press {{ui:Pack}} again.

The line under the buttons says how many parts fitted and how many did not, the height used, and the share of the box volume that the parts fill (the true volume of the shapes, not their boxes). Parts that did not fit are listed with the reason: too big for the box, no room left, or stopped before they were placed.

Two views show the result, from above and from the front, so you can see the layers.

## How the parts are placed

The biggest parts go first. Each part is put at the lowest free corner, then the one nearest the back left, and every turning you allowed is tried there; the turning with the lowest top wins. The same input always gives the same arrangement (unless the time limit stops it). A part that is not a plain block is then slid, one small step at a time, down, back and left while a check of its real surface says the gap is still kept. So an L-shaped part can sit in the corner of another one, closer than their boxes. A part never passes through another part's wall to land in its hollow, and a part is never placed inside the closed hollow of another. The check works in small cells, so a nested pair is a little further apart than the gap you set, never closer.

## Change by hand

Click a part in a view to choose it. Drag it in the top view, or type its X, Y and Z, or press {{ui:Turn}} for the next quarter turn. The gap is checked as you go: a part that is nearer than the gap to another part, or that leaves the box, turns red and is listed under the views. Move it free and the mark goes. A part moved by hand is not pushed back; red means you have to decide.

{{ui:Fill with this part}} adds copies of the part chosen beside it, one at a time, until the next one does not fit.

## Save

- {{ui:Save 3MF}} and {{ui:Save STL}}: one file with every placed part once, in print axes (Z up, millimeters), the box corner at 0, 0, 0. The 3MF has one named object for each part.
- {{ui:Packing list (CSV)}}: one row for each placed part with its name, copy, position of its lowest corner, size and turning (the nine numbers of the turn).
- {{ui:Keep arrangement}} stores the box, the gap, the turning, the copy counts and every position in the assembly file. Open the assembly later and the window shows the same arrangement. Replacing the shape of a part clears it, because the positions were for the old shape. This setting changes the assembly file; the part files are not touched.

For laying parts flat on a printer bed in their print orientation, see [Print the parts of an assembly](topic:print-assembly-parts) and [3D printing](topic:print-3d).

## What it does not do

It packs in a box only. Not built yet: packing in a shape that is not a box, parts placed inside the hollow of another part, and an order of loading. The arrangement of bodies from one part is not kept in the part file.
