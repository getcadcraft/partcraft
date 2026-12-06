---
title: Get a part ready for 3D printing
summary: Check that a part or assembly is closed, fits your printer and stands on a base, then download it as STL or 3MF for your slicer.
section: tasks
order: 131
keywords: fit test piece, did it fit, test print, tolerance, clearance test, 3d print, 3d printing, printer, print, slicer, stl, 3mf, watertight, closed, manifold, bed, bed size, build plate, overhang, supports, base, millimeters, export, threads, clearance
---

A slicer needs a closed shape: no holes, every face pointing out, nothing passing through itself. Parts PartCraft builds are closed by construction, so the check mostly tells you the size, whether the part fits your printer's bed, whether it stands on a flat face, and how much of it overhangs.

## Check and download

1. Optional, once: set your printer's bed in {{ui:Settings}} › PartCraft › **3D printer**: width, depth and height in millimeters. Leave them empty to skip that check.
2. Choose {{ui:Export}}, then {{ui:Check for 3D printing (STL or 3MF)…}}.

   The dialog says "Ready to print" or "Not ready to print", lists anything wrong, and gives the size on the bed (X × Y × Z, in millimeters), the volume and the number of triangles.

3. Click {{ui:Download 3MF}} or {{ui:Download STL}}. The file is the same as {{ui:Export}} › {{ui:3MF, for 3D printing}} or {{ui:STL, for 3D printing}}.

In an assembly, the check and the files take the whole assembly, every copy where it is placed.

The part is checked standing as the export writes it: what points up in PartCraft (square to the Top plane) points up on the bed. A part sketched on the Top plane lies flat.

## What the dialog can say

**Not ready to print** (a slicer may refuse it or print it wrong): holes (edges with a face on one side only), edges shared by three or more faces, faces facing opposite ways, a body inside out, or a body passing through itself. A part built in PartCraft should never show these; if one does, see [Troubleshooting](topic:troubleshooting).

**Warnings** (it prints, but have a look first):

- **Larger than your printer's bed**, even turned 90° on it.
- **Nothing lies flat at the bottom**: turn the part in your slicer so a face rests on the bed, or it will need supports or a raft.
- **Leans out more than 45° from upright**: those faces need support, standing as it is. Another way up may need less.
- **Separate bodies overlap** or **meet face to face**: slicers usually merge them. {{ui:Combine}} in Features › More joins them into one body. See [Bodies](topic:bodies).
- **Under 1 mm across**: check the part's sizes.

## Threads that print

A modeled thread prints as a real thread. Give it some **Clearance** so a printed bolt goes into a printed nut: see [Threads](topic:threads).

## Smooth round faces

STL and 3MF are made of triangles. For smoother round faces, click empty space so nothing is selected and set **Curves** to **Fine (128 per turn)** or **Very fine (256 per turn)** in the right panel before you export. More triangles make bigger files.

## Bigger, smaller, or in pieces

- **Export › Scale for printing (STL or 3MF)…** saves the part scaled per axis without changing it: a **shrinkage allowance** in percent (size × (1 + s), or the exact size ÷ (1 − s)) for a casting pattern, or plain factors, about the middle, the lowest corner, the middle of the bottom or the origin.
- **Export › Split for printing (a zip of pieces)…** cuts a part too big for your printer into pieces that each fit the bed you give, joined by pegs, keys, dovetails, dowel holes or magnet pockets (with the clearance you set), each piece and joint numbered, and saves the pieces as STL or 3MF in a zip with an assembly sheet. The part itself does not change.

## Walls too thin to print

Under the checks, **Wall thickness** measures every face straight through the solid to the other side. Type the **Thinnest wall to allow** (0.8 mm at the start, which is two lines of a 0.4 mm nozzle; 0.2 to 10 mm). PartCraft keeps what you type.

- Faces under the limit are **red** on the part while the window is open; faces under 1.5 times the limit are **orange**: they print but may come out weak. The colors go when you close the window.
- The places are listed thinnest first with the feature that made them. **Show** turns the view to one.
- On a big part only some faces are measured and the line says how many; the rest take their neighbors' thickness.
- A part that is not closed is not measured: fix what the check lists first.

This is a warning only: STL and 3MF are still written with the thin wall in place.

## Try the fit first

A bracket that takes six hours to print is a poor way to find out that its M4 holes are too tight. Under **Export › Check for 3D printing** the button **Fit test piece…** makes a small plate of only the places that must fit, so you can print it in minutes first.

1. Open **Export › Check for 3D printing** and press **Fit test piece…**. The list shows the places PartCraft found from the features, not from guessing on the faces: round holes and round cuts (one test hole for each size, with the count, such as *Hole 4.3 (2)*), tapped holes and threads, bosses and pins, small slots and tabs, and printed hardware such as a snap hook. To test a face, pick it in the view before you open the window and it is added as *Picked face*.
2. Tick the places to include. **Margin round each place** (3 mm at the start) is the material kept around it. **Height kept of a through hole** (4 mm) keeps only that much of its depth; a thread or a hook keeps its full height. **Bed X** and **Bed Y** are the plate's limits. The window says how big the test is: *The test is 4 % of the part*.
3. Press **Download 3MF** (each piece a named object) or **Download STL**. The pieces stand side by side with their cut face down. A small raised number is put on the top of a piece where there is a free flat place for it; where there is none, the status line says which piece is which by its position on the plate. A place that cannot be cut out as a closed piece is left off and listed.

The pieces are made for the file only; the part does not change and no piece becomes a body in it.

### The part remembers the answer

After a download the print window says **Fit: not tested**, and the same line is in the **Part** block of the properties. The next time you open **Check for 3D printing** PartCraft asks **Did it fit?**: **Fits**, **Too tight** or **Too loose** (choose the place) or **Not tried yet**. The question never stops the export; **Not tried yet** closes it and it comes back next time. The answer is saved in the file and travels in a script (as a study named fit).

When you change a feature that the test piece covered (the hole to 4.5, say) the line goes back to **not tested** and names the feature, and the old test piece is no longer the one to trust: print a new one or answer again for the piece you hold.

PartCraft does not change any clearance from your answer, and it does not give a print time in hours: it has no slicer inside. The lab check covers the files, not a real print. Holes made by a pattern count once, and joints left by Split for printing are not listed.

## Not checked

Details smaller than your nozzle can draw, thin gaps between walls, and how the slicer will place supports. Your slicer shows those.

{{ui:Box and lid}} (Features, More) makes a box from typed sizes with a lid that fits, or a lid from the opening of any open part, in plug, cap, both-walls and flat styles with a chosen fit. The lid is a separate piece beside the box, turned the way it prints. See [Box and lid](topic:box-and-lid).

{{ui:Cutter from outline}} (Features, More) makes a cutter from a sketched outline, rim down: a thin wall with a sharp edge on a flat rim, with bridges that tie inner shapes to the outside. See [Cutter from outline](topic:cutter-from-outline).

{{ui:Standoff}}, {{ui:Snap clip}} and {{ui:Hinge}} (Features, More) make printed hardware from typed sizes: standoffs with a screw hole, a snap clip with a strain read-out, and a hinge that prints in place or with a separate pin. See [Printed hardware](topic:printed-hardware).
