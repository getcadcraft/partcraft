---
title: Get a part ready for 3D printing
summary: Check that a part or assembly is closed, fits your printer and stands on a base, then download it as STL or 3MF for your slicer.
section: tasks
order: 131
keywords: several copies on a plate, fill the bed, as many as fit, copies of one part, jigsaw, puzzle, interlocking tabs, split for printing, printer list, print material, printer profile, bed size list, nozzle, material, weight, cost, layer by layer, mid-air, floating island, tip over, warping, first layer, brim, weakest layer, bridge, layer height, gap ladder, print clearance, printer gap, filament, calibration, fit test piece, did it fit, test print, tolerance, clearance test, 3d print, 3d printing, printer, print, slicer, stl, 3mf, watertight, closed, manifold, bed, bed size, build plate, overhang, supports, base, millimeters, export, threads, clearance
---

A slicer needs a closed shape: no holes, every face pointing out, nothing passing through itself. Parts PartCraft builds are closed by construction, so the check mostly tells you the size, whether the part fits your printer's bed, whether it stands on a flat face, and how much of it overhangs.

## Check and download

1. Optional, once: set your printer's bed in {{ui:Settings}} › PartCraft › **3D printer**: width, depth and height in millimeters. Leave them empty to skip that check.
2. Choose {{ui:Export}}, then {{ui:Check for 3D printing (STL or 3MF)…}}.

   The dialog says "Ready to print" or "Not ready to print", lists anything wrong, and gives the size on the bed (X × Y × Z, in millimeters), the volume and the number of triangles.

3. Click {{ui:Download 3MF}} or {{ui:Download STL}}. The file is the same as {{ui:Export}} › {{ui:3MF, for 3D printing}} or {{ui:STL, for 3D printing}}. When the part has colors (a finish color, a STEP file's colors, or colors on single faces), the {{ui:3MF colors}} window asks first whether to keep them and which filament number each one is. The part keeps those numbers in its file (lab build), so save it ([Export files](topic:export-files)).

In an assembly, the check and the files take the whole assembly, every copy where it is placed.

[Reference bodies](topic:bodies) (the battery you design a case around) are not checked and not written; the dialog says how many were left out.

The part is checked standing as the export writes it: what points up in PartCraft (square to the Top plane) points up on the bed. A part sketched on the Top plane lies flat.

## What the dialog can say

**Not ready to print** (a slicer may refuse it or print it wrong): holes (edges with a face on one side only), edges shared by three or more faces, faces facing opposite ways, a body inside out, or a body passing through itself. A part built in PartCraft should never show these; if one does, see [Troubleshooting](topic:troubleshooting).

**Warnings** (it prints, but have a look first):

- **Larger than your printer's bed**, even turned 90° on it.
- **Nothing lies flat at the bottom**: turn the part in your slicer so a face rests on the bed, or it will need supports or a raft.
- **A tall print on a small foot**: standing as it prints, it tips over at less than 10°, so it may come loose from the bed or tip. The line gives the tipping angle. See [Stability](topic:measure) for how it is worked out.
- **Leans out more than 45° from upright**: those faces need support, standing as it is. Another way up may need less.
- **Separate bodies overlap** or **meet face to face**: slicers usually merge them. {{ui:Combine}} in Features › More joins them into one body. See [Bodies](topic:bodies).
- **Under 1 mm across**: check the part's sizes.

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

## Several copies on a plate

{{ui:Export}} › {{ui:Several copies on a plate…}} lays one part on the print bed as many times as you choose and saves them as one 3MF file. Open the part (a part with several bodies goes as one piece, the bodies keeping their places to each other), choose the command, and set:

- **Printer** and **Print material**, from your lists (the part's own printer is the first choice when it has one). The material is only for the weight and cost line. Without a printer, type the **Bed width** and **Bed depth**.
- **Gap between parts**, 5 mm to start with.
- **Face down**: the window picks the flattest face. {{ui:Turn 90°}}, {{ui:Flip}} and {{ui:Pick the face…}} (then click a face of the part in the view; Esc goes back) change how it lies.
- **Copies**: {{ui:As many as fit}}, or {{ui:This many}} and a number. A number larger than what fits gives all that fit and says so ("Only 31 fit"); a smaller number fills the bed from one corner, row by row.

The picture shows the plate and the line under it says how many copies and rows. For a block 40 × 30 × 10 on a 220 × 220 bed with a 5 mm gap it says 31: five rows of five as modeled, and one row of six turned a quarter turn in the strip that is left (all one way gives 30). No two copies touch, and all lie inside the bed. A copy that does not fit even turned is said to be too big and nothing is saved. On a round bed the copies fill the largest square that fits inside the circle. A part taller than the printer says is flagged; the plate is still made.

{{ui:Download}} saves `<part> x<n>.3mf` with one object for each copy, named `<part> 1` to `<part> n`. The part itself is not changed and nothing is added to the undo list; the window keeps its settings until you close the page. The 3MF is always in millimeters, while lengths on screen follow the part's unit.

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

## Not checked

Faces that cross each other inside one body and loose pieces are listed and painted by [Check geometry](topic:check-geometry); [Heal a body](topic:check-geometry#heal-a-body) removes the loose pieces and slivers.

Details smaller than your nozzle can draw, thin gaps between walls, and how the slicer will place supports. Your slicer shows those.

{{ui:Box and lid}} (Features, More) makes a box from typed sizes with a lid that fits, or a lid from the opening of any open part, in plug, cap, both-walls and flat styles with a chosen fit. The lid is a separate piece beside the box, turned the way it prints. See [Box and lid](topic:box-and-lid).

{{ui:Cutter from outline}} (Features, More) makes a cutter from a sketched outline, rim down: a thin wall with a sharp edge on a flat rim, with bridges that tie inner shapes to the outside. See [Cutter from outline](topic:cutter-from-outline).

{{ui:Standoff}}, {{ui:Snap clip}} and {{ui:Hinge}} (Features, More) make printed hardware from typed sizes: standoffs with a screw hole, a snap clip with a strain read-out, and a hinge that prints in place or with a separate pin. See [Printed hardware](topic:printed-hardware).

To test a part against a cutter and a mold before it goes to a shop, see [Check for machining and Check for molding](topic:check-for-making).

To arrange several parts in a build volume (a powder-bed printer) or a box, with a gap and a fill share, see [Pack parts in a volume](topic:pack-parts-in-a-volume).
