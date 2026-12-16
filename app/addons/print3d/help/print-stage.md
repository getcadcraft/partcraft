---
title: Print stage: put your part on the printer's bed
summary: Lay the bodies of your part on a printer bed, lay them flat, arrange them and send them to the printer without exporting.
section: tasks
order: 10
keywords: 3mf, walls, save settings, supports, tree supports, 3d print, printer, bed, stage, slicer, g-code, send to printer, orientation, lay flat, arrange, vase mode, pause, magnet, nut, stronger region
---

## Print your part from here

1. Press {{ui:Print stage}} in the toolbar, or open the {{ui:Print stage}} tab in the right panel. The part steps aside and its bodies lie on a dashed bed. In an assembly, each part lies on the bed on its own.
2. Choose a body in the list, then {{ui:Lay flat}} puts the largest flat face that can carry it on the bed, {{ui:Turn 90°}} turns it a quarter turn and {{ui:As designed}} puts it back the way the part is drawn. {{ui:Undo layout}} takes the last change back.
3. {{ui:Arrange on the bed}} spreads everything out; {{ui:Fit all on the bed}} scales down what is too big. You can also add things from the Library.
4. Choose material and quality, connect the printer once, and press {{ui:Send to 3D printer}}. A box says the time, material and temperatures first; nothing is sent until you say yes.

The layout is a copy: moving things on the bed never changes your part. If you change the part, press {{ui:Take the part again}} and the bodies follow, keeping their places.

A body that is not a closed solid (it has holes in its skin, or passes through itself) is left off the bed and named with the reason, because a slicer would print it wrongly or not at all.

New in this build, and nothing has yet been printed on a real printer from PartCraft: watch the first prints.

## Supports: columns or tree

Tick **Add supports under overhangs** under **Print settings** when part of the shape hangs in the air. Then pick the **Support style**:

- **Columns** (the usual, and what saved settings keep) fills the space under an overhang with thin straight lines, down to the bed or to the part below.
- **Tree** grows thin branches from points under the overhang. They lean by at most 40 degrees as they go down, join into thicker trunks and keep about half a millimeter clear of the part's sides, so it usually takes less material. A branch that finds no way round stands on the part.

Both stop one layer short of the overhang so they break off. {{ui:Preview layers}} draws the supports in green. With Tree, the files and settings for other slicers ask them for their own tree supports: PrusaSlicer's organic style, and the tree type in OrcaSlicer and Bambu Studio. Their branches will not look like ours. Kiri:Moto uses its own supports. Studio versions that do not know this setting yet slice with the other program's usual supports, and the card says so after {{ui:Preview layers}}.

No tree support has been tried on a real printer yet: look through the layer preview, and watch that thin branches stay stuck to the bed.

## Walls

{{ui:Quality}} sets the number of walls (the outlines printed round each layer): 2 for Draft and Normal, 3 for Fine. Type a number from 1 to 8 in {{ui:Walls (empty = as Quality says)}} to use your own; it stays when you change Quality. Empty the field to follow Quality again. Settings saved under a name do not hold this number.

## Settings saved under a name

Set up **Quality**, **Infill %**, brim, supports and the rest, type a name in **Name these settings** under **Print settings** and press **Save settings as**. The set appears in the list: press its name to put those values back. A set with the same name is replaced, and **Remove** takes one off the list after asking you. The list is kept in this browser and holds up to 100 sets; a name can be up to 60 characters.

A set holds quality, infill, supports and their style, skirt, brim, bridging and seam. It does not hold the material, the printer, the bed, the printer's address or any start, end or pause G-code, so choose those as usual.

Press **Keep with the part** beside a set, then save the part (or assembly): the file carries the name and its own copy of the values. When the file is opened, the card shows them with **Use these settings** and says whether your saved set of that name matches, has other values, or is not in this browser. The copy works either way. **Update the part's copy** takes your newer values, and **Take off the part** removes them from the file. Nothing is applied until you press **Use these settings**.

## Brim and parts that may lift

Under **Print settings**, **Brim width in mm** adds loops round the first layer that touch the part and stick it to the bed. Leave it at 0 for none; up to 20 mm. With a brim on, the skirt is not printed. The stage also checks each item: one taller than 3 times its narrower side (measured on its bounding box) gets the line “may lift off the bed” and a {{ui:Use a brim}} button that sets the brim to 5 mm. A brim that is already set silences the line.

A second line is about wide flat parts. The stage looks at the faces lying on the bed: when their outline has a sharp outward corner (a turn of about 60 degrees or more; a corner rounded to a radius of 5 mm or more does not count) and measures more across than 150 mm in PLA or PETG, or 80 mm in ABS, it names the part and says its corners may lift, with the same {{ui:Use a brim}} button. TPU gets no such line, and neither does a part while a brim is on. Holes and inward corners are not counted. These limits are a rule of thumb, not a calculation: whether a print lifts also depends on the bed surface, the temperatures and draughts round the printer.

## Vase mode, pauses and stronger regions

These are in the card under **Vase mode, pauses and stronger regions**, and each plate keeps its own. CadCraft basic slices them. Other slicers in the **Slicer** list leave them out of their G-code, and the card says so.

**Vase mode** prints the solid bottom layers, then the outside wall only, rising in one spiral. The walls, top layers, infill and supports under **Print settings** are not used while it is ticked. It suits one outline per layer with walls that stay within about 50 degrees of upright: the card warns after {{ui:Preview layers}} when there is more than one outline or a steeper lean.

**Pauses** stop the printer so you can drop in a magnet or a nut. When a pocket with a floor gets covered over, the card offers that height: press {{ui:Add pause}}. Or type a height under **Pause at height (mm)**, or move the layer slider in the preview and press {{ui:Pause before this layer}}. The pause goes before the first layer that reaches the height. The line sent is `M601` (`PAUSE` for the Klipper printer profile). Change it under {{ui:Start and end G-code}} › **Pause**, and check that your printer really stops on it: some ignore it.

**Stronger regions** give part of the print its own walls and infill, for example round a screw boss. Press {{ui:Add a box region}}, then drag the box in the small view from above (drag a corner to size it), or type its place and size. You can also pick a thing on the bed as the region: it then marks the region and is not printed itself. Inside a region, CadCraft basic adds walls on top of the print's own and fills with the region's infill. It does not take walls away.

Vase mode, pauses and regions act on the G-code that CadCraft basic makes and are written into the 3MF. They last while the page is open.

## Printing in several colors: what purging costs

When the plate holds two or more colors, press {{ui:Preview layers}}: under the layers the card adds a block {{ui:Printing in several colors}} with a line such as "2 colors, 50 color changes: about 6.2 g and 50 min more if printed in color", and the totals with them. Nothing is shown, and nothing changes, when the plate has one color.

How it is counted:

- The colors are the ones on the surface of what is on the bed: a color given to a face or to a whole object. A thing with no color counts as a color of its own only when other things have one. A color inside a closed body is not seen.
- Layer by layer, the plate needs one change less than the number of colors in that layer, and one more when a layer cannot begin with the color the layer before it ended on. A part wholly in one color above another is one change, not one for every layer. Two parts of different colors side by side at the same height change about once for every layer they share.
- Extra material is the number of changes times {{ui:Purge per change (mm³)}} times the density of the material. Extra time is the number of changes times {{ui:Seconds per change}}.

The two numbers start at values of our own (100 mm³ and 60 seconds) as a place to begin: replace them with the figures of the slicer and printer you use. They are kept in this browser and change only this estimate, nothing in the G-code. With several plates, the figure is for the plate you are on.

Not figured: the shape of a purge tower, flushing into infill, and a different amount for each pair of colors. {{ui:Save G-code}} and {{ui:Send to 3D printer}} still print one material; the line is an estimate and says so. In vase mode the top of a part is not printed, so a color only on its top does not count.

## Save a 3MF with the settings inside

{{ui:Save as 3MF}} writes what lies on the bed, where it lies, with the print settings in the same file: layer height, walls, top and bottom layers, infill, supports, skirt or brim, temperatures, speeds, start and end G-code, vase mode, and the pauses. The shape is written without colors.

The two families of slicers keep stronger regions differently, so when you have regions pick {{ui:Regions in the 3MF for}}: {{ui:PrusaSlicer}} or {{ui:OrcaSlicer or Bambu Studio}}. Without regions, one file does for both.

| Program | Settings | Vase mode | Pauses | Stronger regions |
| --- | --- | --- | --- | --- |
| PrusaSlicer 2.9.7 | read | read | read | read, from the PrusaSlicer file |
| OrcaSlicer 2.4.2 | read | read | read | read, from the OrcaSlicer file |
| Bambu Studio 2.9.2 | not taken | not taken | not taken | read, from the OrcaSlicer file |
| Cura and others | not written for them | no | no | no |

The table comes from slicing 3MF files of this print stage with each program's command line, not from opening them on screen. Other versions have not been tried. Look over the settings in your slicer before you print. In Bambu Studio set vase mode, the pause and the print settings by hand.
