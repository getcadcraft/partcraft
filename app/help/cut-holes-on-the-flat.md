---
title: Cut holes in a tube by drawing them on the flat
summary: Convert a thin tube to sheet metal, draw a hole and a slot on its flat pattern, see them cut into the tube and save the flat as a DXF.
section: tasks
order: 95
keywords: cut on the flat, tube, pipe, cylinder, cone, sheet metal, unroll, unfold, flat pattern, rolled part, holes in a tube, slot in a tube, rip, convert to sheet metal, dxf, laser cutting
---

You will make a tube 100 mm across and 150 mm long, turn it into a rolled sheet, draw a hole and a slot on it while it is flat, and get both in the formed tube and in the flat pattern. In the PRO-cad1 Ribbon layout the sheet metal commands are on the {{ui:Surfaces}} tab, {{ui:Sheet metal}} group. Some are small icon buttons: hold the pointer over one to see its name.

## Make the tube

Step 1.

1. Start a new part and make a sketch on the Front plane.
2. Draw two circles centered on the origin, 100 mm and 96 mm across.
3. Finish the sketch and {{ui:Extrude}} it 150 mm. The wall is 2 mm thick.

## Convert it to sheet metal

Step 2.

1. Click the round outer face of the tube. Click where you want the sheet to be joined: a closed tube is ripped along the straight line through that point.
2. Choose {{ui:Convert to sheet metal}}. The tube is now one rolled piece.
3. In its panel, check the wall thickness, which is read from the solid, and the K-factor. With a K-factor of 0.44 the flat is 307.122 × 150 mm.

## Draw the cuts on the flat

Step 3.

1. Choose {{ui:Cut on the flat}}. A sketch opens with the outline of the tube laid flat, drawn as reference lines. The lower left corner is 0, 0.
2. Draw a circle 20 mm across with its center near 45, 75.
3. Draw a rectangle 30 × 10 mm from about 250, 70 to 280, 80.
4. Choose {{ui:Exit the sketch}}.

## See them on the tube

Step 4. Both outlines are cut through the wall, square to its surface, so each one points at the axis of the tube. Turn the view to look at them. Change the length of the {{ui:Extrude}} to 200 mm and the cuts stay where you drew them on the flat; undo to go back.

To change the cuts, select the cut step in the feature history and choose {{ui:Edit the drawing on the flat}}.

## Save the flat pattern

Step 5.

1. With the cut step selected, press {{ui:Lay flat}}. The preview shows the blank with both cutouts.
2. Press {{ui:Save DXF}}. The circle is saved as a true circle and straight sides as lines.

## Good to know

- A loop that runs past the edge of the piece is trimmed to it and makes a notch. On a closed tube a loop may not cross the rip line: move the loop, or move the rip with {{ui:Pick the rip line}}.
- {{ui:Gap at the rip}} cuts a slot along the joint; 0 leaves the two edges meeting.
- A cone shell converts the same way and lies flat as a ring sector. {{ui:Cut on the flat}} also works on a flat wall of a sheet metal part.
- Check the K-factor with your shop before cutting: the length of the flat depends on it.
- What is refused, and why, is listed in [Sheet metal](topic:sheet-metal#a-tube-or-a-cone). See also [Cut on the flat](topic:sheet-metal#cut-on-the-flat).
