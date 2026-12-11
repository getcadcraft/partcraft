---
title: Compare with a file
summary: Check whether another part, a STEP file or a mesh is the same shape as the open part, with the largest and average distance, volume and size differences, a colored view and a CSV report.
section: tasks
order: 127
keywords: compare, difference, differences, same shape, check export, verify step, supplier, revision, what changed, deviation, overlay, distance map, tolerance, stl check, volume difference
---

**Compare with a file** answers "is the file I sent the same shape as my part?" and "what changed since that file?" with numbers and colors.

## Run it

1. In the **View** group open {{ui:Views}} and choose {{ui:Compare with a file…}}. In the PRO-cad1 Ribbon layout it is on the **Evaluate** tab, next to **Measure**. A card opens over the view.
2. Choose {{ui:Choose a file…}}: a PartCraft part (`.json`), a STEP file, or an STL, OBJ or 3MF mesh. Nothing is added to your part.
3. For a mesh, check the units and which axis is up in the file, as when you open a mesh. PartCraft's own STL and 3MF are Z up in millimeters.
4. Set the {{ui:Tolerance}} (0.05 mm to start with): how far apart the two surfaces may be and still count as the same.
5. Choose {{ui:Compare}}.

## Try it on a plate

This takes a few minutes and shows both answers. Make a plate first: on the Top plane sketch a rectangle 60 × 40 mm with two circles of 6 mm diameter inside it, then extrude the sketch 6 mm (see [Sketch basics](topic:sketch-basics)). Choose {{ui:Export}}, then {{ui:STEP AP242 (exact solid)}}, and keep the file.

### Compare the plate with the file it wrote

1. Open **Compare with a file** and choose {{ui:Choose a file…}}: pick the STEP file you just saved.
2. Leave the {{ui:Tolerance}} at 0.05 mm and choose {{ui:Compare}}.
3. The verdict reads **The same within 0.05 mm** and the whole plate is one calm color. The largest distance is a few hundredths of a millimeter: that is the facets.

### Make one hole bigger and compare again

**Step 4.** Choose {{ui:Close}}. Double-click **Sketch1** in the history, press {{key:D}}, click one circle, click again to place the dimension, type 8 and press {{key:Enter}}. Exit the sketch. Open **Compare with a file** again, choose the same STEP file and choose {{ui:Compare}}. The verdict is now **Not the same within 0.05 mm**. Seen from the top, a blue ring in the changed hole is the material only the file has. The largest distance is about 1 mm, and the volumes differ by about 132 mm³ (the ring between a 6 mm and an 8 mm hole, 6 mm deep).

**Step 5.** Scroll to the bottom of the card and choose {{ui:Save as CSV}} to keep the report.

## Read the result

The verdict reads **The same within 0.05 mm** or **Not the same within 0.05 mm**. It is "the same" when no point of either surface is farther than the tolerance from the other surface, and the difference in volume is no more than the tolerance times the larger of the two surface areas. If a mesh is not closed it has no volume, and the distances alone decide.

In the view your part is colored:

- **One calm color** where it is within the tolerance of the other shape.
- **Ochre to red** where your part has material the other does not (a boss you added).
- **Magenta to violet** where your part's surface lies inside the other shape's material (a hole you made bigger).
- The other shape is drawn **see-through** over it; what only it has stands out in **blue**.

{{ui:Both}}, {{ui:Mine}} and {{ui:Other}} choose what is shown. Click either shape for the distance at that spot. While a result is shown the view is moved aside so the card does not cover the shapes; it moves back when you close it.

Under the colors: the largest distance each way, the average and root mean square distance, the share of the surface beyond the tolerance, and for both shapes the volume, area, size along X, Y and Z, center of mass and triangle count with the differences (the other minus yours). {{ui:Save as CSV}} saves all of it.

## Align by size and centre

A file exported with another origin is "not the same" where it lies. Tick {{ui:Align by size and centre (moves the other shape, never scales it)}} and compare again: the other shape's bounding box is centered on yours, turned by quarter turns first when the sizes match with the axes swapped. The report says what was moved. If the box sizes do not match, nothing is moved and the report says so. This is not a best fit: two shapes that differ in size are compared where the file has them.

## Facets

Both shapes are compared as triangles. The line **Compared on facets: mine ±… mm, other ±… mm** says about how far those triangles stand off the true round surfaces; differences smaller than that are not seen. Against a STEP file or a PartCraft part, round faces are cut finer for the comparison when needed (your part and its **Curves** setting stay as they are). Against a mesh file, your part is compared with the facets it has. At a tolerance below about 0.05 mm on rounded shapes, look at the colors and the facet line before you trust "not the same": it can come from the facets alone.

## Check what you exported

Export the part, then compare it with the file you just wrote. An STL in the wrong unit shows at once: the sizes differ by the unit's factor (25.4 for inches read as millimeters).

## Limits

- One part at a time: assemblies are not compared, and the feature histories of two parts are not compared.
- Hidden bodies are left out when the part's exports leave them out.
- Closing the card (or {{key:Esc}}), opening a sketch, a drawing or an assembly, switching workspace, or starting Measure, Section view or a surface analysis ends the comparison.
- If the part changes while the card is open, the old result is removed: choose {{ui:Compare}} again.
- Meshes above 200,000 triangles are compared in the background, with {{ui:Stop}}.
