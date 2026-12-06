---
title: Print the parts of an assembly
summary: Lay every part of an assembly on the printer bed, each in its print orientation and as many copies as are placed, and download 3MF plates or a zip of STL files.
section: tasks
order: 132
keywords: 3d print, 3d printing, assembly, parts, plate, bed, print orientation, flat face, copies, slicer, 3mf, stl, zip, gap, too big, flip, turn
---

The ordinary STL and 3MF exports of an assembly keep every part where it sits in the assembly, which is not how you print it. **Parts for printing** takes each part, turns it onto a flat face, and sets the parts side by side on the bed, ready for the slicer.

## Lay the parts on the bed

1. Open the assembly. Choose {{ui:Export}}, then {{ui:Parts for printing (assembly on the bed)…}}. The command is only for an assembly.
2. The list has one row for each different part, with the number of copies placed, the size as it will lie (width × depth × height, in millimeters) and a line that says why it lies that way. A part with a hidden copy does not count that copy, and the parts of a sub-assembly are listed with the rest. The same part under two names in the file is one row.
3. Change how a part lies if you want:
   - {{ui:Turn 90°}} turns it a quarter turn about the vertical axis.
   - {{ui:Flip}} puts the opposite face down.
   - {{ui:Pick the face…}} closes the window and asks you to click a face of that part in the view: that face goes down. Press Esc to go back without a choice.
   - Untick **Print** to leave a part out.
4. Set the bed width and depth (it starts at 220 × 220 mm), the gap between parts (5 mm) and the copies: **As many as are placed**, or **One of each part**.
5. Choose the file, then {{ui:Download}}.

Each plate is drawn from above under the list. The line under it says how many parts, copies and plates there are.

## How the first guess is made

PartCraft groups the faces of the part that are flat and look the same way, and puts the largest of them down, as long as the whole part stays on one side of it. When the largest flat face would make the part stand tall, a smaller face is not tried: use {{ui:Flip}}, {{ui:Pick the face…}} or {{ui:Turn 90°}}. A part with no flat face, such as a ball, lies with its lowest side down. Every part rests with its lowest point at Z 0, so nothing floats.

## The files

- **3MF, one per plate**: one 3MF with one named object for each copy, placed on the bed. A part placed three times is three objects. With several plates the download is a zip with one 3MF for each plate.
- **Zip of STL files, one per part**: one binary STL for each part (not each copy), in its print orientation, in millimeters, Z up. The bed does not shape it, but parts that are too big for the bed stay out, as in the 3MF.

A part bigger than the bed, even turned a quarter turn, is named in the window and left out. A part that fits only when turned is placed turned.

## What is kept

The bed, the gap, the copies choice and how each part lies are saved with the assembly. A copy of the file in an older PartCraft opens as it always did: that version ignores them.

## Limits

Parts are packed by the box each one fills as it lies, not by its true outline, so the plate has some spare room. There are no supports and no slicing. Assemblies of more than 200 parts and sub-assemblies deeper than three levels are untested, and each slicer may read several objects in one 3MF in its own way. See also [Get a part ready for 3D printing](topic:print-3d).
