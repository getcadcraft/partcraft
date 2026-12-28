---
title: Get a part ready for 3D printing
summary: Check that a part or assembly is closed, fits your printer and stands on a base, then download it as STL or 3MF for your slicer.
section: tasks
order: 131
keywords: narrow gap, slot, lay it down, lay all down, each body on its own, orientation, which way up, several copies on a plate, fill the bed, as many as fit, copies of one part, jigsaw, puzzle, interlocking tabs, split for printing, printer list, print material, printer profile, bed size list, nozzle, material, weight, cost, layer by layer, mid-air, floating island, tip over, warping, first layer, brim, weakest layer, bridge, layer height, gap ladder, print clearance, printer gap, filament, calibration, fit test piece, did it fit, test print, tolerance, clearance test, 3d print, 3d printing, printer, print, slicer, stl, 3mf, watertight, closed, manifold, bed, bed size, build plate, overhang, supports, base, millimeters, export, threads, clearance, snap fins, snap fit, click together, no glue, support angle, color faces, blocking only, bed edge chamfer, elephant foot, first layer spreading
---

A slicer needs a closed shape: no holes, every face pointing out, nothing passing through itself. Parts PartCraft builds are closed by construction, so the check mostly tells you the size, whether the part fits your printer's bed, whether it stands on a flat face, and how much of it overhangs.

## Check and download

1. Optional, once: set your printer's bed in {{ui:Settings}} › PartCraft › **3D printer**: width, depth and height in millimeters. Leave them empty to skip that check.
2. Choose {{ui:Export}}, then {{ui:Check for 3D printing (STL or 3MF)…}}.

   The dialog says "Ready to print" or "Not ready to print", lists anything wrong, and gives the size on the bed (X × Y × Z, in millimeters), the volume and the number of triangles.

3. Click {{ui:Download 3MF}} or {{ui:Download STL}}. The file is the same as {{ui:Export}} › {{ui:3MF, for 3D printing}} or {{ui:STL, for 3D printing}}. When the part has colors (a finish color, a STEP file's colors, or colors on single faces), the {{ui:3MF colors}} window asks first whether to keep them and which filament number each one is. The part keeps those numbers in its file (lab build), so save it ([Export files](topic:export-files)).

In the lab build (0.16), a part's check also has {{ui:Download STEP}}: the exact solid, turned as the part lies ([Lay it down](topic:print-3d#lay-it-down)). An assembly's check does not have it.

In an assembly, the check and the files take the whole assembly, every copy where it is placed.

[Reference bodies](topic:bodies) (the battery you design a case around) are not checked and not written; the dialog says how many were left out.

The part is checked standing as the export writes it: what points up in PartCraft (square to the Top plane) points up on the bed. A part sketched on the Top plane lies flat. In the lab build (0.16) you can choose another way with **Lay it down** (below).

To lay one body of a part on the bed by itself, use {{ui:Send to 3D print}} in the body's menu (3D Print add-on). See [Bodies](topic:bodies).

## My spools

In the lab build (0.16), a 3MF color choice can be matched to the filament you own.

The color window opens when you export a 3MF of colored objects or faces.

1. Under the color list, open **My spools**. Pick a color, type a name (the maker and material are optional) and press **Add spool**. Change a spool in place or remove it with **×**. The list is kept in this browser, is the same in ModelCraft and PartCraft, and is never written into the design. **Save as CSV** and **Read a CSV…** move it to another browser; a CSV has the columns name, color (#rrggbb or r,g,b), maker and material, and reading one adds to the list.
2. Beside each color you then see the nearest spool, the two colors side by side, and **same**, **close** or **far**. The difference is measured the way people see it (CIEDE2000): under 1 is the same, under 6 is close. Screen colors are only a guide to what a filament looks like when printed.
3. **Snap close colors to my spools** changes every close color to its spool's color and puts the spool's name in the name box, unless you typed a name. Colors far from every spool stay and are listed. Two colors that land on one spool print as one, and keep the lower of their filament numbers.
4. To give one color a spool by hand, however far it is, click the color in the list and then a square under it.
5. **Undo the snap** puts the colors of the design back.

Snapping changes what is written into the 3MF only, not the design. Like the other color choices it is remembered in this browser, so it applies again the next time you open the window until you undo it.

## One object in several colors

In the lab build (0.16), a body set into a bigger one (a color inlay, a plate in a pocket) is saved in the 3MF as a part of that object, with its own color, so your slicer moves and prints the two as one.

It works when the bodies have colors (a [finish color](topic:render), [colors on faces or history steps](topic:export-files#colors-on-a-history-step), a flush [Emboss](topic:emboss) fill) and you use {{ui:Export}} › {{ui:3MF, for 3D printing}} or {{ui:Check for 3D printing}}. The color window then has a list, **Print objects**, under the colors: for a lid with a plate set into it and a peg beside it, "Lid (2 parts: Lid, Plate)" and "Peg", with a line saying why.

**When bodies are grouped.** A body goes into a bigger one (by volume) when its corners all lie inside it or on its surface, or when at least a tenth of its own surface lies flat against it with a gap of 0.05 mm or less. The biggest body that fits is the one; a part of a part joins that one too. A body that only stands beside another, or touches it along an edge or a small strip, stays on its own.

**Change it by hand.**

- **Print on its own** takes a body out of its object.
- **Put into…** makes a body a part of the object you choose.
Three choices above the list say which objects the file holds:

- {{ui:As set up}}: the grouping in the list, with your changes by hand. This is the start.
- {{ui:Each body its own object}}: every body is a separate object, also with {{ui:One color}}.
- {{ui:All bodies as one object}}: one object with a part for each body, so the slicer moves and prints them together. The bodies keep their colors.

The same choice holds for the print stage's {{ui:Save as 3MF}} (there it is about the bodies placed on the bed), packages, several files at once, the command line (`--objects setup|each|one`) and assistants. An assembly's {{ui:3MF colors}} window has its own two choices, {{ui:Each part its own object}} and {{ui:All parts as one object}}; the browser remembers the answer. The `cadcraft convert` command builds with the mesh kernel, which tells bodies apart only as separate closed shells.

The part keeps what you changed by hand (save the part), and one {{ui:Undo}} takes it back. A body you delete later is simply left out.

**What the file holds.** One object made of parts, each with its own color, so a slicer that reads 3MF parts shows one object with the parts under it. With **One color** chosen, the grouped object is still one object of two parts, without colors. See-through bodies are written with their transparency; with {{ui:One color}} no colors are written, so no transparency either.

**What is not built.** Nothing is cut: bodies that overlap are grouped as they are, so make the pocket yourself. STL has no objects or parts. [Several copies on a plate](topic:print-3d#several-copies-on-a-plate) writes each copy as one uncolored object, as before. Bodies laid [each its own way](topic:print-3d#every-body-of-a-part) are never grouped, whatever the choice. A print stage file that holds stronger regions is written as one object, whatever the choice.

## What the dialog can say

**Not ready to print** (a slicer may refuse it or print it wrong): holes (edges with a face on one side only), edges shared by three or more faces, faces facing opposite ways, a body inside out, or a body passing through itself. A part built in PartCraft should never show these; if one does, see [Troubleshooting](topic:troubleshooting).

**Warnings** (it prints, but have a look first):

- **Larger than your printer's bed**, even turned 90° on it.
- **Nothing lies flat at the bottom**: turn the part in your slicer so a face rests on the bed, or it will need supports or a raft.
- **A tall print on a small foot**: standing as it prints, it tips over at less than 10°, so it may come loose from the bed or tip. The line gives the tipping angle. See [Stability](topic:measure) for how it is worked out.
- **Leans out more than 45° from upright** (or the Support angle you set): those faces need support, standing as it is. Another way up may need less.
- **Separate bodies overlap** or **meet face to face**: slicers usually merge them. {{ui:Combine}} in Features › More joins them into one body. See [Bodies](topic:bodies).
- **Under 1 mm across**: check the part's sizes.

## Support, only the faults, and the bed edge

In the lab build (0.16), under the warnings:

**Support angle (°)** starts at 45: a face leaning out further than this from upright is counted as needing support. Type 20 to 80 (one decimal is taken) and the percentage in the warning follows. It is kept with the part when the part is saved. Tick **Color the faces that need support** to see those faces in the warning color while the window is open; the window moves to the side, and a line says how many faces are colored. Closing the check or editing the part removes the colors. The faces that need support are mostly on the undersides, and the view cannot be turned while the window is open: turn it to look at the part from below, then open the check. In an assembly the check stays at 45° and colors nothing, and there is no chamfer button.

**Blocking only** hides the warnings and says how many are not shown. What stops a print stays: everything under **Not ready to print**, and **Larger than your printer's bed**. It changes this window only: a script or an assistant asking for the print check still gets every warning. Your two ticks are remembered in this browser.

**Chamfer the bed edges** adds one ordinary {{ui:Chamfer}} step, named **Bed edge chamfer**, 0.4 mm unless you type another size from 0.1 to 2 mm, on the edges of the face that lies on the bed, the mouths of holes through it too. It keeps the first layer from spreading out past the sides. One {{ui:Undo}} removes it, and pressing the button again selects the step you have. A part with nothing flat on the bed, an imported mesh body, and a size that does not build are refused in words. Edges that the mesh kernel cannot chamfer (curves that are neither straight nor a full round) are counted on the status line and left sharp. The button does not choose a side for the bed: the part is taken as it stands.

## Threads that print

A modeled thread prints as a real thread. Give it some **Clearance** so a printed bolt goes into a printed nut: see [Threads](topic:threads).

## Smooth round faces

STL and 3MF are made of triangles. For smoother round faces, click empty space so nothing is selected and set **Curves** to **Fine (128 per turn)** or **Very fine (256 per turn)** in the right panel before you export. More triangles make bigger files.

## Bigger, smaller, or in pieces

- **Export › Scale for printing (STL or 3MF)…** saves the part scaled per axis without changing it: a **shrinkage allowance** in percent (size × (1 + s), or the exact size ÷ (1 − s)) for a casting pattern, or plain factors, about the middle, the lowest corner, the middle of the bottom or the origin.
- **Export › Split for printing (a zip of pieces)…** cuts a part too big for your printer into pieces that each fit the bed you give, joined by pegs, keys, dovetails, dowel holes, magnet pockets or jigsaw tabs (with the clearance you set; it starts at the part's **Print clearance** when it has one), each piece and joint numbered, and saves the pieces as STL or 3MF in a zip with an assembly sheet. The part itself does not change. To keep the slices as bodies in the part instead (0.15, in the lab), use {{ui:Split}} with {{ui:Pieces}} and {{ui:Connector}} ([Split a body](topic:bodies)); it needs Exact Solids.

Tick {{ui:See-through}} in the Split for printing window (0.15, in the lab) to see the part see-through behind it, with the planes it will be cut on drawn in blue; the window moves to the right side. Connectors are made when you save, so none show in the view. The tick is off until you set it, this browser remembers it, and it only changes the view: closing the window puts the normal look back and nothing is saved in the file.

**Jigsaw tabs** (0.15, in the lab), one of the choices under **Connectors** in the Split for printing window: a rounded tab (a neck and a round head) on one piece and the matching pocket in the other, cut straight through the thickness of a flat part. The pieces slide together from the face and lie locked flat. Set the **tab head diameter** (8 mm to start), the **neck width** (0.55 × the head until you type one), the **tab length** across the cut (head plus neck until you type one), the **tab depth** (0 goes all the way through; a number stops the tab that deep, sliding in from the top face) and the **tabs per joint** (2 to start). The clearance is the gap all round the tab. A joint too narrow or a piece too short for the head with a wall round it gets no tab, and the line after saving names those joints: glue them. Tabs are made for flat parts; on thick or round shapes use pegs or dowels.

**Teeth** (0.16, in the lab), another choice under **Connectors**: the cut becomes a toothed line along the whole joint, so the two pieces mesh like the fingers of a box joint. Pick the **teeth shape** (**Square fingers** or **Sawtooth**; a sawtooth tip is cut flat at 0.4 mm), the number of **teeth** (counting both pieces' teeth together; 0 works it out from the **tooth width**, 10 mm to start), the **tooth depth** (6 mm to start; half goes each side of the cut) and which way they **run along** the cut (Automatic is the long way of the joint; only axes that lie in the cut are offered). The line under the numbers says how many teeth of what width you get before you save. The clearance is the gap at every flank and tooth tip. The teeth go straight through the part in the direction the pieces slide together, so neither piece has an overhang when it lies with that direction up. A joint too short for two teeth at least a wall wide stays flat, and the line after saving names it: glue it. **See-through** draws the toothed line on each cut. When the cuts run in three directions only the first direction gets teeth.

**Snap fins** (0.16, in the lab), another choice under **Connectors**: each joint gets pairs of thin fins that click into dimples in a slot, so the halves hold without glue; push them straight together. Set the **fin length** (8 mm to start), **thickness** (1.2 mm), **width** (5 mm), the **hold** (the height of the bump, 0.4 mm), the **gap between the fins** (1.6 mm, at least twice the hold plus 0.2 mm) and the **pairs per joint** (2). The clearance is the room on every side of the fins. The line under the numbers says how far each fin bends and the strain at its root, for example "Each fin bends 0.4 mm: strain 1.5 %": an estimate for a straight cantilever bent at the bump, 150 × thickness × hold ÷ (distance from the cut to the bump)². Past the **strain limit** (2 % to start) you get a warning and the split still runs. Brittle print plastics take about 1 to 2 %, tough ones about 3 to 5 %, flexible ones far more: check the data for the material you print. A fin standing on a cut face prints across its layers and is weak there: keep it at least 1.2 mm thick, or turn the piece in your slicer so the fins lie along the layers. A face too small for the slot with a wall round it gets no fins, and the line after saving names the joint: glue it.

## Where to find gaps and ways to lay the part

Both are in the {{ui:Check for 3D printing (STL or 3MF)…}} window, under the wall check (lab build, 0.16).

## Gaps too narrow to print

**Narrowest gap (mm)** finds slots and slits that could close up in printing. It starts at the part's nozzle width when it has one, else 0.4 mm or what you typed last; type 0 to 10, and 0 turns the check off. Every face is measured straight out to the face opposite (within 60° of facing it).

- The sides of a gap under the limit are **blue** on the part while the window is open. A wall that is both too thin and at a gap shows red.
- Each side is listed, narrowest first, as "Gap 0.30 mm at (x, y, z)", in millimeters on the printer's axes (Z up). **Show** turns the view to it.
- It is a warning only: the files are still written.

Not built: a gap is found where the middle of a triangle looks across it, so faces that overlap only near their edges can be missed. A part that is not closed is not measured. On a big part only some faces are measured, and the window says how many.

## Lay it down

Open {{ui:Lay it down}} to see up to 8 ways to lay the part on the bed: the six sides and its larger flat faces. Each line says how much area **would need support** at your Support angle, the height, and the footprint. Least support comes first, then the lowest, then the smallest footprint. The way the part lies now is marked.

Point at a line (or move to it with the keyboard) to see the part turned that way on the bed. This is only a preview. {{ui:Use this}} keeps the way with the part (one {{ui:Undo}} takes it back) and runs the check again. {{ui:Back to as drawn}} forgets it.

A kept way turns the part for this check, for the STL, 3MF and STEP files saved from its window, for [several copies on a plate](topic:print-3d#several-copies-on-a-plate) and for parts for printing. The model and the files under {{ui:Export}} are not turned.

{{ui:Download STEP}} writes the exact solid (round faces stay round, not triangles) as an AP242 STEP file that lies as the STL of the same window does, with its lowest point on the bed. Face names, face colors, tolerance notes and the material go with it as in {{ui:Export}} › {{ui:STEP}}. It asks nothing: tolerance notes are included, and the bodies go in as one product. With bodies that each have a way of their own, each is turned its way and placed as in the 3MF. Reference bodies are left out, and the print is set on the bed without them. With no print face chosen the file is as drawn. The low point is taken from the triangles of the view, so a curved bottom can reach below the bed by the small amount the triangles miss it by.

Not built: the support figure is an estimate of area, not a volume or a print time; the part is not tried turned about the upright or on edges and corners; an assembly has no list here (its parts keep their own ways; turn them all with [Lay all down](topic:print-assembly-parts#lay-all-down)).

### Every body of a part

In the lab build (0.16), a part with two or more bodies also has **Each body on its own** under {{ui:Lay it down}}. It lists every body with the way it lies, its support, height and footprint, and a list to choose another of that body's ranked ways.

{{ui:Lay all down}} turns every body the best way in one step (one {{ui:Undo}} takes it back). A way you chose yourself, from a list or with {{ui:Use this}} for the whole part, is kept and marked **Set by hand**; tick **Also those I set by hand** to change those too. **Stop** ends a long run and changes nothing. A body with too many triangles to rank is listed and left as it is. **Lay the part as one again** forgets the bodies' own ways.

While a body has a way of its own, the 3MF, AMF and VRML files hold one object for each body, and these, the [zip of one file per body](topic:print-assembly-parts#one-file-for-each-body-of-a-part) and [several copies on a plate](topic:print-3d#several-copies-on-a-plate) turn each body its own way, put it on the bed and set the bodies side by side, not where they sit in the part. The STL of the whole part keeps the part's way. The ways are saved with the part; an older PartCraft does not read them.

## Walls too thin to print

Under the checks, **Wall thickness** measures every face straight through the solid to the other side. Type the **Thinnest wall to allow** (0.8 mm at the start, which is two lines of a 0.4 mm nozzle; 0.2 to 10 mm). PartCraft keeps what you type. A part with a [Wall rule](topic:part-properties) wall thickness starts the box from that number instead. Above it is the part's **Nozzle width (mm)**, the same one [nozzle stops on parameter sliders](topic:parameters) use, with a button that fills the limit with twice that width; changing the nozzle width there moves values that have nozzle stops to their nearest stop, and the window says which.

- Faces under the limit are **red** on the part while the window is open; faces under 1.5 times the limit are **orange**: they print but may come out weak. The colors go when you close the window.
- The places are listed thinnest first with the feature that made them. **Show** turns the view to one.
- On a big part only some faces are measured and the line says how many; the rest take their neighbors' thickness.
- A part that is not closed is not measured: fix what the check lists first.

This is a warning only: STL and 3MF are still written with the thin wall in place.

## Checked layer by layer

In the lab build. A worked example with pictures is in [Find print trouble layer by layer](topic:print-check-layers). Under the wall check, the part is cut into flat layers from the bed up, the way a slicer cuts it, and each layer is compared with the one below. Type the **Layer height** you will print at (0.2 mm at the start; 0.05 to 1 mm). The findings are listed from the bed up, each with its height above the bed.

| Finding | What it means | What to do |
|---|---|---|
| **Starts in mid-air** | A piece of a layer has nothing under it, so it would be printed onto air. The line gives its width and depth. | Add support in the slicer, join the piece from below, or turn the part. |
| **May tip over** | The center of mass is outside the first layer, or the part is taller than 5 times the narrowest width of its first layer. | Lay it down, give it a wider foot, or print with a brim. |
| **First layer may lift** | The first layer is longer than 100 mm (the line also counts its sharp corners), or less than 10 % of the area the part covers touches the bed. | Print with a brim; round the corners. |
| **Weakest layer** | The layer with the smallest cross-section, when it is under 0.3 times the average layer. The bottom three layers and the very tip are not judged. | Thicken the part there, or print it lying down so the layers run along it. |
| **Long bridge** | A stretch more than 10 mm long printed over empty space and held at both ends. | Add support, or shorten the span. |

- **Show** turns the view to the finding and paints its faces red while the window is open. The window moves to the right so you can see the part. In an assembly, Show turns the view only.
- The limits in the table are starting values chosen for PartCraft, not a standard. Type your own; PartCraft keeps them in this browser.
- When no warning is raised for the weakest layer, the window still says where it is and how big.
- The weakest layer is found from cross-section area alone. It is not a strength figure and takes no account of how the part is loaded.
- A very tall part at a fine layer height is checked with thicker layers, and the window says which height it used.
- A corner rounded with a radius under about 1.3 mm counts as sharp.
- At most 20 mid-air places and 20 bridges are listed. Fix some and check again to see the rest.
- A bridge that runs at a slant across the bed can be listed as longer than it is.
- An assembly is judged as one piece standing as it is shown: bodies that overlap or rest on each other count as joined.
- Tick **Keep with the part** to save the findings in the part file (parts only, not assemblies). The saved list is brought up to date each time the check runs with the tick on. An older PartCraft will not open a file that keeps findings; untick it first if you need to share the file with one.
- A part that is not closed is not checked this way: fix what the check lists first.

These are warnings only: STL and 3MF are still written.

## Warp estimate

In the lab build. **Warp estimate**, under the layer check, builds the part up in bands of layers and estimates how far it may bend and lift off the bed, and whether a corner may come loose. It is an estimate from one shrink figure, not a prediction. See [Warp estimate](topic:print-warp-estimate).

## Try the fit first

A bracket that takes six hours to print is a poor way to find out that its M4 holes are too tight. Under **Export › Check for 3D printing** the button **Fit test piece…** makes a small plate of only the places that must fit, so you can print it in minutes first.

1. Open **Export › Check for 3D printing** and press **Fit test piece…**. The list shows the places PartCraft found from the features, not from guessing on the faces: round holes and round cuts (one test hole for each size, with the count, such as *Hole 4.3 (2)*), tapped holes and threads, bosses and pins, small slots and tabs, and printed hardware such as a snap hook. To test a face, pick it in the view before you open the window and it is added as *Picked face*.
2. Tick the places to include. **Margin round each place** (3 mm at the start) is the material kept around it. **Height kept of a through hole** (4 mm) keeps only that much of its depth; a thread or a hook keeps its full height. **Bed X** and **Bed Y** are the plate's limits. The window says how big the test is: *The test is 4 % of the part*.
3. Press **Download 3MF** (each piece a named object) or **Download STL**. The pieces stand side by side with their cut face down. A small raised number is put on the top of a piece where there is a free flat place for it; where there is none, the status line says which piece is which by its position on the plate. A place that cannot be cut out as a closed piece is left off and listed.

The pieces are made for the file only; the part does not change and no piece becomes a body in it.

### The part remembers the answer

After a download the print window says **Fit: not tested**, and the same line is in the **Part** block of the properties. The next time you open **Check for 3D printing** PartCraft asks **Did it fit?**: **Fits**, **Too tight** or **Too loose** (choose the place) or **Not tried yet**. The question never stops the export; **Not tried yet** closes it and it comes back next time. The answer is saved in the file and travels in a script (as a study named fit).

When you change a feature that the test piece covered (the hole to 4.5, say) the line goes back to **not tested** and names the feature, and the old test piece is no longer the one to trust: print a new one or answer again for the piece you hold.

The Fit test piece's answer changes no clearance (to find a gap and use it, see the gap ladder below). PartCraft does not give a print time in hours: it has no slicer inside. The lab check covers the files, not a real print. Holes made by a pattern count once, and joints left by Split for printing are not listed.

## Find the gap that fits your printer: the gap ladder

In the lab build. A worked example with pictures is in [Find the gap that fits your printer](topic:gap-ladder).

A new printer or a new filament needs its own gap between a pin and its hole. Instead of guessing on each thread and joint, print one small ladder. Open **Export › Check for 3D printing** (the part needs a solid) and press **Gap ladder…**.

1. The usual settings give 8 round holes and 8 slots, with gaps from 0.05 to 0.40 mm in steps of 0.05, for an 8 mm pin in a 4 mm plate. You can change the smallest and largest gap (0 to 2 mm), the step, the pin size (4 to 40 mm) and the plate thickness (2 to 20 mm). A ladder has 12 steps at most, and one that does not fit your bed is not saved: the window says how big it would be.
2. The gap is **per side**, the same meaning as a thread's **Clearance**: with a gap of 0.20 the hole for an 8 mm pin is 8.40 mm across, and the slot for the 4 mm tab is 4.40 mm wide.
3. Press **Download 3MF** or **Download STL**. The file holds the plate with each gap in raised digits, a loose pin with a grip and a loose tab with a grip, laid side by side on the bed.
4. Print it. Push the pin and the tab into the holes and slots from the top face, and find the smallest gap where they slide in without play.

### Say which gap fitted

After a download the window asks **Which gap fitted?** (you can close it and open **Gap ladder…** again later). Choose the gap, type a name for the **Printer** and the **Material**, and press **Remember this gap**. The list keeps one gap for each printer and material (a new answer replaces the old one), up to 50, newest first. It is kept in this browser only: not in the part, not in an account and not on a server. **Remove** takes one out. **Save to a file…** and **Read from a file…** move the list to another computer or browser.

## The part's Print clearance

Under **Export › Check for 3D printing**, **Print clearance of this part** is one gap (mm per side, 0 to 2) that the part's printed fits start from. Type it, or press **Use 0.20 mm (your printer, your material)** to take a remembered gap. A remembered gap is only offered; it is never applied by itself.

Setting it changes the part (one Undo step) and is saved in the file:

- A new **Thread**, and a tapped hole when you switch **Modeled** on, start at this gap and have **Follow the part** ticked.
- Threads with **Follow the part** ticked are rebuilt when you change it.
- A number typed on a thread stays: typing it unticks **Follow the part**. A thread whose clearance an equation drives keeps the equation's value.
- Threads made before keep their numbers until you tick **Follow the part** on them.
- A new **Hole** (any type but tapped) starts with **Follow the part's Print clearance** ticked when the part has a Print clearance, and is rebuilt when you change it. Holes made before are not ticked. See [Holes](topic:holes).
- **Split for printing** starts its clearance at it, and **Fit test piece…** shows it (the pieces are cut from the part as built).
- Emptying the field puts following threads back to 0.1 mm.

Plain holes, slots and printed hardware keep the sizes you gave them: only threads and the split joints take the gap. An older PartCraft opens the part, leaves the Print clearance out and builds each thread with the number it had.

## Fit against the object

In the lab build. When the part has a [reference body](topic:bodies#reference-bodies) (a scan of the thing, or a [measured object](topic:bodies#measured-object)), **Export › Check for 3D printing** checks your part against it, so a holder can be tried before it is printed.

- **Object**: which reference body to check, when there are several. **Play wanted** is the smallest room you want round the object (it starts at the part's Print clearance, else 0.3 mm) and **Largest play** the most that still counts as holding it (1 mm).
- **The verdict**: *Does not fit* (the two overlap, with the volume and depth), *Tight* (somewhere nearer than the play wanted), *Loose* (nowhere nearer than the largest play) or *Fits*, with the smallest gap and where it is.
- **The way out**: whether the object comes out from above, and if not, after how far and where it hits, or which side it comes out.
- When the object rests on a floor of the part, that contact is not counted as tight.

**Show** opens a window with the figures: the share of the object's surface near the part, the play on each of the six sides, every way out, and the places. Pick a place and the view turns to it. In the view red is overlap, orange is too close, and the arrow is the way out. **Test piece here** takes the tightest place to the [fit test piece](topic:print-3d#try-the-fit-first), so you can print that corner first.

A scan that is not a closed mesh still works; the overlap is then an estimate and the window says so. The sizes are those of the triangles, so round surfaces can read a few hundredths of a millimeter tighter than drawn. The most the check takes is 600,000 triangles for the part and the object together. An assistant can run it with the tool `object_fit_check`, and `print_check` includes it.

## Several copies on a plate

{{ui:Export}} › {{ui:Several copies on a plate…}} lays one part on the print bed as many times as you choose and saves them as 3MF. Open the part (a part with several bodies goes as one piece, the bodies keeping their places to each other, unless a body has [a way of its own](topic:print-3d#every-body-of-a-part): then each body is turned its own way and set on the bed, and only {{ui:Turn 90°}} is offered under **Face down**), choose the command, and set:

- **Printer** and **Print material**, from your lists (the part's own printer is the first choice when it has one). The material is only for the weight and cost line. Without a printer, type the **Bed width** and **Bed depth**.
- **Gap between parts**, 5 mm to start with.
- **Face down**: the window picks the flattest face. {{ui:Turn 90°}}, {{ui:Flip}} and {{ui:Pick the face…}} (then click a face of the part in the view; Esc goes back) change how it lies.
- **Copies**: {{ui:As many as fit}}, or {{ui:This many}} and a number. A number larger than what fits on one plate goes on more plates (100 plates at most), and the window says how many; a smaller number fills the bed from one corner, row by row.

There is one picture for each plate; with a single plate the line under it says how many copies and rows. For a block 40 × 30 × 10 on a 220 × 220 bed with a 5 mm gap it says 31: five rows of five as modeled, and one row of six turned a quarter turn in the strip that is left (all one way gives 30). No two copies touch, and all lie inside the bed. A copy that does not fit even turned is said to be too big and nothing is saved. On a round bed the copies fill the largest square that fits inside the circle. A part taller than the printer says is flagged; the plate is still made.

{{ui:Download}} saves `<part> x<n>.3mf` with one object for each copy, named `<part> 1` to `<part> n`; several plates are saved as `<part> x<n> - plates.zip` with a 3MF for each. The shape is not changed. The part keeps the number of plates you downloaded (one undo step, and the part counts as changed), so that the [Documents file list](topic:documents-walkthrough#save-a-list-of-the-files) can show it; the window keeps its other settings until you close the page. The 3MF is always in millimeters, while lengths on screen follow the part's unit.

## Printers and print materials

Keep your printers and filaments as named lists in {{ui:Settings}} › PartCraft › **Printers and print materials**, then say once which ones a part is meant for.

- **Printers**: name, bed width, depth and height, a rectangle or a round bed (a round bed is its diameter), the origin, the nozzle widths with one marked as the default, and filament or resin. The bed you typed under **3D printer** is the first entry, **My printer**; typing there changes that entry, and nothing is lost. A starter list of sixteen generic bed sizes is there to add from: they come from public build volumes, so check each against your machine. Add one by hand, press **Edit** to change an entry, **Remove** to take it out.
- **Print materials**: name, kind (PLA, PETG, ABS, ASA, TPU, nylon, resin, other), density in kg/m³, price per kilogram, shrink allowance in percent and the smallest wall. A starter list holds the common kinds with textbook densities. This is a list of its own: the materials used for strength and mass in other places carry solver numbers that a printer does not need.
- **Save the lists…** writes both lists to one file, `partcraft.printers.json`, in our own format (a slicer's settings file is not written). **Read a file…** adds its entries, and an entry of the same name is replaced by the file's.

In {{ui:Check for 3D printing}}, **Printer and material** chooses the printer, its nozzle and the material. The part keeps them when you save, as copies of the values, so the file works on a computer without your lists. Then:

- the check measures the part against that printer's bed and names it: "The part (310 × 200 × 40 mm) is larger than the bed of Big one", for a round bed by the diameter;
- the gap ladder opens with the printer and material filled in, and the gaps it remembers are kept under those same names, so a gap you saved earlier under a typed name still shows;
- **Split for printing** and the **Fit test piece** take the printer's bed;
- choosing a nozzle sets the part's nozzle width, the one the Parameters tab uses (stops on nozzle widths move, as there);
- with more than one body, each body can name its own material; the table gives volume, weight and cost for each material (weight = volume × density, cost = weight × price per kilogram; a hollow print weighs less).

If the list has no printer of that name any more, or its numbers changed, the window says so and **Update from the list** copies them again. Removing a list entry never changes a part.

Nothing is sent to a printer, and no slicer file is written.

The part can also keep a set of print settings saved under a name. In the lab build:

1. Open the **Print stage** and set quality, infill, supports, brim and the rest under **Print settings**. {{ui:Save as 3MF}} there writes the bed with these settings inside the file. Open {{ui:Advanced}} there to set layer height, speeds, retraction, lift on travel, line width and temperatures yourself; an empty box follows the material and quality.
2. Type a name in **Name these settings** and press **Save settings as**. The list is kept in this browser and holds up to 100 sets.
3. Press **Keep with the part** beside the set, then save the part (or assembly).
4. When the file is opened again, the card shows the name and values. **Use these settings** applies them; nothing changes until you press it.

The file carries a copy of the values, so it works without your list. It never carries material, start, end or pause G-code, a bed or a printer link.

## Support regions, filament presets and a slicer’s own settings (in the lab)

In the **Print stage** you can say where supports go, keep the settings a slicer saved in a 3MF, and give each body its filament preset.

- **Support regions.** Press **Pick faces or areas**, click faces of the part (click again to let one go), then **Support here** or **No support here**. A closed area of a sketch can be marked too: it is projected straight along the sketch’s normal onto the faces that look towards the sketch plane, the hidden ones included. The list shows each mark, with an eye, a switch and delete; one Undo takes back one change. A mark follows its face when the part changes; a mark whose face is gone stays in the list and says so.
- The marks are written into the 3MF (Print stage and {{ui:Export}} › 3MF, where a tick leaves them out). **Supports only where marked** turns supports on and tells the slicer to add none by itself. Slicing inside PartCraft, or handing an STL to a slicer, does not see the marks.
- **A filament per body.** When the part names a print material ({{ui:Check for 3D printing}} › Printer and material), the 3MF of the Print stage lists one filament for each material and color in use, names its preset, and gives each body its filament. Filaments are numbered body by body: first each body’s own filament, then the other colors painted on its faces. A color with a filament number of its own keeps that number if it is free. The preset name is “Generic” and the material type unless you type another in {{ui:Settings}} › Printers and print materials; the names must be the ones your slicer uses.

## Use less filament

In the lab build (0.16), the print stage has **Use less filament** (3D Print add-on): fewer walls and less infill, with stronger regions that keep the holes, threads, clips and screw seats at the settings the print had. The outside shape is the same, and no strength is checked. See the 3D Print add-on's help topic **Print stage**.

## Not checked

Faces that cross each other inside one body and loose pieces are listed and painted by [Check geometry](topic:check-geometry); [Heal a body](topic:check-geometry#heal-a-body) removes the loose pieces and slivers.

Details smaller than your nozzle can draw, thin gaps between walls, and how the slicer will place supports. Your slicer shows those.

{{ui:Box and lid}} (Features, More) makes a box from typed sizes with a lid that fits, or a lid from the opening of any open part, in plug, cap, both-walls and flat styles with a chosen fit. The lid is a separate piece beside the box, turned the way it prints. See [Box and lid](topic:box-and-lid).

{{ui:Cutter from outline}} (Features, More) makes a cutter from a sketched outline, rim down: a thin wall with a sharp edge on a flat rim, with bridges that tie inner shapes to the outside. See [Cutter from outline](topic:cutter-from-outline).

{{ui:Standoff}}, {{ui:Snap clip}} and {{ui:Hinge}} (Features, More) make printed hardware from typed sizes: standoffs with a screw hole, a snap clip with a strain read-out, and a hinge that prints in place or with a separate pin. See [Printed hardware](topic:printed-hardware).

To test a part against a cutter and a mold before it goes to a shop, see [Check for machining and Check for molding](topic:check-for-making).

To arrange several parts in a build volume (a powder-bed printer) or a box, with a gap and a fill share, see [Pack parts in a volume](topic:pack-parts-in-a-volume).

## Infill where the loads are

With a solved static study of the part, **Infill from study** on the print stage places denser infill and more walls where the stress is high, and leaves the rest as it was. The study assumes solid material, so this does not show that a print is strong enough. It is on the 3D Print add-on's print stage.
