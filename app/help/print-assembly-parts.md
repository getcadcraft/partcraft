---
title: Print the parts of an assembly
summary: Lay every part of an assembly on the printer bed, each in its print orientation and as many copies as are placed, and download 3MF plates, or a zip with one STL, 3MF, OBJ or GLB file per part.
section: tasks
order: 132
keywords: lay all down, orient all, every part at once, each body on its own, printer for each part, two printers, plates per printer, print overview, print time, filament, grams, cost, totals, csv, 3d print, 3d printing, assembly, parts, plate, bed, print orientation, flat face, copies, slicer, 3mf, stl, obj, glb, gltf, zip, one file per part, one file per body, print list, gap, too big, flip, turn
---

The ordinary STL and 3MF exports of an assembly keep every part where it sits in the assembly, which is not how you print it. **Parts for printing** takes each part, turns it onto a flat face, and sets the parts side by side on the bed, ready for the slicer.

## Lay the parts on the bed

1. Open the assembly. Choose {{ui:Export}}, then {{ui:Parts for printing (assembly on the bed)…}}. The command is for an assembly, or for a part with several bodies (see below).
2. The list has one row for each different part, with the number of copies placed, the size as it will lie (width × depth × height, in millimeters) and a line that says why it lies that way. A part with a hidden copy does not count that copy, and the parts of a sub-assembly are listed with the rest. The same part under two names in the file is one row.
3. Change how a part lies if you want:
   - {{ui:Turn 90°}} turns it a quarter turn about the vertical axis.
   - {{ui:Flip}} puts the opposite face down.
   - {{ui:Pick the face…}} closes the window and asks you to click a face of that part in the view: that face goes down. Press Esc to go back without a choice.
   - Untick **Print** to leave a part out.
4. Set the bed width and depth (it starts at 220 × 220 mm), the gap between parts (5 mm) and the copies: **As many as are placed**, or **One of each part**. To send some parts to another printer, choose it in the **Printer** column (see **A printer for each part** below).
5. Choose the {{ui:Layout}}, **Plates** or **One file per part**, and the file, then {{ui:Download}}.

With **Plates**, each plate is drawn from above under the list, and the line under it says how many parts, copies and plates there are. With **One file per part** there are no plates, so the gap and the drawing are not shown.

## Extra copies for the plate

In the lab build (0.16) you can print more of a part than the assembly holds, without placing more in the model.

- In the assembly list, right-click the part and choose **Add a copy to the print plate**. Each choice adds one, and the status line says how many will be printed.
- In Parts for printing, the count of each part shows how many are placed and has a box for the **Extra** copies. Type a number up to 999, or clear the box for none.

Placed and extra copies go on the plates, into the 3MF and into `print-list.txt`. **One of each part** still prints one. A part with every placement hidden stays in the list while it has extra copies. A part that is not ticked keeps its extra copies but prints none. The extra copies are saved with the assembly, and {{ui:Undo}} takes a change back. They do not count in the bill of materials, in Pack in a volume or in the flat-part files.

## Lay all down

In the lab build (0.16), **Lay all down** above the list works out the ways to lay every part, as [Lay it down](topic:print-3d#lay-it-down) does for one part, and turns each the best way: least support, then the lowest, then the smallest footprint. Each line then shows the way chosen with its support, height and footprint, and a list to choose another of that part's ways. The plates are laid again, and one {{ui:Undo}} after you close the window takes back every part.

A way you chose yourself (from a list, {{ui:Flip}}, {{ui:Pick the face…}} or **Use this** in the part) is kept and marked **Set by hand**. Tick **Also those I set by hand** to change those too. **Stop** ends a long run and changes nothing. A part with too many triangles to rank (more than 200,000) is listed as too large and left as it is. A part with several bodies is laid as one piece here.

## How the first guess is made

PartCraft groups the faces of the part that are flat and look the same way, and puts the largest of them down, as long as the whole part stays on one side of it. When the largest flat face would make the part stand tall, a smaller face is not tried: use {{ui:Flip}}, {{ui:Pick the face…}} or {{ui:Turn 90°}}. A part with no flat face, such as a ball, lies with its lowest side down. Every part rests with its lowest point at Z 0, so nothing floats.

## The files

- **Plates** (3MF): one 3MF with one named object for each copy, placed on the bed. A part placed three times is three objects. With several plates the download is a zip with one 3MF for each plate.
- **One file per part**: a zip with one file for each part (not each copy), named after the part, in its print orientation, and `print-list.txt` with one line per part: the file, how many to print and its size as it lies. Choose the format:
  - **STL**, binary, millimeters, Z up.
  - **3MF**, one object, millimeters.
  - **OBJ**, millimeters, Z up, shape only (no color). An OBJ file cannot say what its unit is or which way is up. Slicers take these numbers as millimeters; a program that takes OBJ as meters with Y up, such as ModelCraft's import, shows the part 1000 times as big and standing on another side. Use GLB or STL there.
  - **GLB**, the shape with the part's color. The format is in meters with Y up, so a 20 mm cube is written as 0.02 and viewers turn it back. The color is the one you gave a copy of the part, or else the tint the part has in the view on the light theme.

  The bed does not shape these files, but parts that are too big for the bed stay out, as on the plates.

A part bigger than the bed, even turned a quarter turn, is named in the window and left out. A part that fits only when turned is placed turned.

## One file for each body of a part

In a part (not an assembly) that has two or more bodies, {{ui:Export}}, then {{ui:Parts for printing (assembly on the bed)…}} saves the same kind of zip: one file for each body, named after the body, in STL, 3MF, OBJ or GLB. Each body stays where it is in the part, so the files fit together again; nothing is turned onto a flat face. In the lab build (0.16), when a body has a way of its own ([Each body on its own](topic:print-3d#every-body-of-a-part)), each body is instead turned its way and set on the bed. Hidden bodies follow the part's export setting for hidden bodies. Separate bodies need the **Exact Solids** add-on.

## Print overview: time and material of every part

{{ui:Export}}, then {{ui:Print overview (time and material)…}} lists every different part with what printing one takes, and the totals. It works on an assembly and on the bodies of a part. It needs the **3D Print** add-on; if you switched it off, the command offers to add it again.

1. Choose the {{ui:Printer}} (the bed of your design, one of your printers, or one the basic slicer knows; the bed set in Parts for printing has no height of its own, so 250 mm is taken), the {{ui:Print material}}, the {{ui:Quality}}, the {{ui:Infill (%)}} and {{ui:Supports}}. The overview works out the figures as it opens.
2. After a change press {{ui:Work out}}. The parts are sliced one at a time, with a progress bar; {{ui:Cancel slicing}} stops, and so does closing the window.
3. Each line has a picture, the quantity, the material, the size as it lies, the time, grams and cost of one copy, and the same times the quantity. The last line is the total.
4. {{ui:Save CSV}} writes the table as shown, for a spreadsheet.

Each part lies as **Parts for printing** turns it (your own Turn, Flip or picked face count; a body with [a way of its own](topic:print-3d#every-body-of-a-part) lies that way), in the middle of the bed. A part with its own print material keeps it. In a part, bodies of the same shape, facing the same way and of the same material share a line; turned or mirrored copies get their own.

A part that does not fit the bed, that is not a closed solid, that fails to slice, or that you unticked in **Parts for printing** is marked in its line and left out of the totals, and a note under the table names it. A material without a price gives no cost, and the note says how many lines the cost total leaves out. Resin materials and resin printers are not worked out.

The figures are estimates: moves only, without heating and homing, from CadCraft's basic slicer, each part by itself. Grams include the skirt and any supports. A plate of several parts, another slicer or your printer's own speeds will differ. The choices in this window are not saved in the design.

## A printer for each part

The **Printer** column says which printer each part is for. **Assembly:** and a name follows the **Printer** field above the bed (**Same as the assembly** when that field is empty). If the assembly has none and a part's own file keeps one for {{ui:Check for 3D printing}}, the part takes that one, shown as **Part's:** and its name. Choose another printer from your list for any part.

The plates are then made for each printer, and within a printer for each material. A heading over each group gives the printer, its bed and the number of plates, and every plate's file name and title say the printer. The files of **One file per part** do not name a printer. Bed width and depth are for parts with no printer of their own. A part too wide or deep for its printer is named and left out; one too high for it is named, and still laid out. A round bed is taken as a square of the same width, so look at the corners.

Add printers in {{ui:Settings}} › {{ui:PartCraft}} › {{ui:Printers and print materials}}. The part keeps a copy of the printer, so the file opens the same on another computer. These are plates to slice, not print jobs: nothing is sent to a printer, and they have not been tried on real printers.

## What is kept

The bed, the gap, the copies choice, each part's printer and how each part lies are saved with the assembly. A file saved without printers for its parts opens with the assembly's printer for all of them. A copy of the file in an older PartCraft opens as it always did: that version ignores them.

To arrange parts in the whole build volume or in a shipping box instead of on a flat bed, see [Pack parts in a volume](topic:pack-parts-in-a-volume).

In **Parts for printing**, **Printer** and **Print material** (from your lists) are kept in the assembly as copies. Choosing a printer fills in its bed. A part can have its own material in the **Material** column of the list (a flexible filament for a gasket, say): the plates are then made for each material, one set apiece, and the window shows volume, weight and cost per material. The files say the material in their names when there is more than one. See [Get a part ready for 3D printing](topic:print-3d).

## Fill one plate with one part

In **Copies**, {{ui:Fill one plate with one part}} shows a list of the assembly's parts. The chosen part is laid as many times as fit on one plate of its own printer's bed, and the other parts are left out. {{ui:Download}} saves that plate with objects named `<part> 1`, `<part> 2` and so on. This choice is for this window only: the file keeps {{ui:As many as are placed}} or {{ui:One of each part}}. To do the same for a single part outside an assembly, see [Several copies on a plate](topic:print-3d).

## Limits

Parts are packed by the box each one fills as it lies, not by its true outline, so the plate has some spare room. Parts for printing adds no supports and does not slice. OBJ and GLB files carry no textures, there is no STEP file per part, and not every slicer has been tried with a GLB. Assemblies of more than 200 parts and sub-assemblies deeper than three levels are untested, and each slicer may read several objects in one 3MF in its own way. See also [Get a part ready for 3D printing](topic:print-3d).

## The number of plates is kept

{{ui:Download}} of the plates keeps their number in the assembly (one undo step), for the Plates and Plate names columns of the [Documents file list](topic:documents-walkthrough#save-a-list-of-the-files). One file per part keeps nothing.
