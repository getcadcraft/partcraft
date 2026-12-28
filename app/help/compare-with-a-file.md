---
title: Compare with a file
summary: Check whether another part, a STEP file or a mesh is the same shape as the open part, with the largest and average distance, volume and size differences, a colored view and a CSV report.
section: tasks
order: 127
keywords: best fit, any angle, align scan, rotate scan, register, ply, scanned mesh, mirrored, compare with an earlier export, print from an old version, scan of a print, open as a copy, keep the design with each export, is this the file I exported, fingerprint, sha-256, exports of this part, compare, difference, differences, same shape, check export, verify step, supplier, revision, what changed, deviation, overlay, distance map, tolerance, stl check, volume difference
---

**Compare with a file** answers "is the file I sent the same shape as my part?" and "what changed since that file?" with numbers and colors.

## Run it

1. In the **View** group open {{ui:Views}} and choose {{ui:Compare with a file…}}. In the PRO-cad1 Ribbon layout it is on the **Evaluate** tab, next to **Measure**. A card opens over the view.
2. Choose {{ui:Choose a file…}}: a PartCraft part (`.json`), a STEP file, or an STL, OBJ, PLY or 3MF mesh. Nothing is added to your part.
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

## Line up the two shapes

A file exported with another origin, or a scan lying at some angle, is "not the same" where it lies. {{ui:Align}} has three choices:

- {{ui:Off}}: the other shape is compared where the file has it.
- {{ui:By size and centre}}: the other shape's bounding box is centered on yours, turned by quarter turns first when the sizes match with the axes swapped. If the box sizes do not match, nothing is moved and the report says so.
- {{ui:Best fit (any angle)}}: the other shape is turned and moved until its surface lies as close to yours as it can. Use it for a scan. It never scales or mirrors the other shape.

Choose {{ui:Compare}}. A best fit first tries many starting poses, with a count and {{ui:Stop}}. The report then says how far the other shape was turned, how far its center moved and the **fit**: the root mean square distance of the closest 85 % of the points. The other points are left out of the fit, so a local fault or a missing side does not pull it. The comparison and its colors still cover the whole surface.

- **A scan from one side** (an open mesh) can be fitted. The report adds how much of your part's surface has nothing of the scan on it. Small holes in an open mesh are not filled in.
- **"The best fit is poor"** appears when the fit is worse than ten times the tolerance, or when more than 0.5 % of the other shape stays farther than twenty times the tolerance from your part. The file may be another part, a mirrored part, or hold extra things such as a support or a table that the scanner saw: cut those away in your scanner's software.
- **A shape that looks the same several ways** (a cube, a round disc) fits in any of them; the smallest turn is taken. Such a shape cannot show which way round a small detail should be if the detail is below the 0.5 % above, so check the colors.

Set the units and up axis of a mesh first: a best fit does not correct a wrong unit.

Best fit here only compares. To move a scan into place in your design, open it in the part and use [Place a scan](topic:open-meshes).

## PLY files

Compare takes PLY meshes, text or binary of either byte order; polygons are cut into triangles and vertex colors are ignored. A PLY of points only (a point cloud with no faces) is refused: make a mesh from the points in your scanner's software first.

## For an assistant

A connected assistant can run the comparison of the file you chose on the card, with any of the three choices, and read the numbers ({{ui:Settings}} › {{ui:Assistants}}). It cannot choose a file.

## Facets

Both shapes are compared as triangles. The line **Compared on facets: mine ±… mm, other ±… mm** says about how far those triangles stand off the true round surfaces; differences smaller than that are not seen. Against a STEP file or a PartCraft part, round faces are cut finer for the comparison when needed (your part and its **Curves** setting stay as they are). Against a mesh file, your part is compared with the facets it has. At a tolerance below about 0.05 mm on rounded shapes, look at the colors and the facet line before you trust "not the same": it can come from the facets alone.

## Is this the file I exported?

A part remembers the files it exported: STL, 3MF, OBJ, GLB and STEP, each with a fingerprint (SHA-256) of its bytes, saved in the part file. Pictures, PDF, CSV and DXF are not listed. When you choose a file in **Compare with a file**, a line above {{ui:Compare}} says which of these it is:

- **Exactly the file exported on …; the part has not changed since.** It is byte for byte that export, and the part's model is as it was.
- **Exactly the file exported on …; the part has changed since.** It is that export, but you have edited the model after writing it. Choose {{ui:Compare}} to see where.
- **Not a file this part exported.** A file written by another program, another part or a copy with even one byte changed. It can still be the same shape: {{ui:Compare}} tells you.

No line is shown when the part has no exports on its list. STEP and 3MF files hold the time they were written, so exporting the same part twice gives two different fingerprints: both are remembered.

{{ui:Exports of this part}} on the same card lists each file with its date, size and the first 12 characters of the fingerprint, newest first. {{ui:Save as CSV}} saves the list with the full fingerprints. {{ui:Clear the list}} asks first; Undo does not bring the list back, and Undo never removes an export from it. The list holds the newest 200 files. A file over 500 MB is listed without a fingerprint.

Adding a line counts as a change to the part, so the app asks you to save: the list is kept when you save. This also applies to [Export on every save](topic:export-files): the files are written after the part is saved, so their lines are kept at the next save. Exports made from an assembly, and a past step saved from the history, are not listed.

## A print made from an earlier state

A print on the bench may be older than the part on screen. With each export the part also keeps the design it was made from (lab build, 0.16), so you can compare a scan or mesh of that print with the part as it was then, without having the old file.

1. Choose the scan or mesh in **Compare with a file**.
2. In {{ui:Compare with}}, pick **The part as it is now** or one of the exports, newest first, named by its date and files. Files exported from the same state of the part share one entry. If the chosen file is byte for byte one of your exports and the part has changed since, that export is already picked.
3. Choose {{ui:Compare}}. The earlier design is rebuilt in the background, with {{ui:Stop}} in the meantime. The colors, the numbers, the report and the CSV then read against the export of that date. Your open part, its history and Undo are not touched.

Taking the scan is your scanner's job: Compare takes its STL, OBJ, PLY or 3MF file. Use {{ui:Best fit (any angle)}} when the scan lies at an angle: see [Line up the two shapes](topic:compare-with-a-file#line-up-the-two-shapes).

On a line of {{ui:Exports of this part}}, {{ui:Open as a copy}} opens the design of that export as a new, unsaved part. It has the shape of that export, with the names, colors and units the steps have now; drawings, studies, notes, pictures and attached files are not in it.

Exports made before this feature, or while {{ui:Keep the design with each export}} was off, have no kept design and are not in the list. A line can also say **design too large to keep** (over 2 MB, for example a part with a large imported mesh) or **design no longer kept** (the newer designs filled the 20 MB the part may hold). See [what the part keeps](topic:export-files#the-design-kept-with-each-export).

## Check what you exported

Export the part, then compare it with the file you just wrote. An STL in the wrong unit shows at once: the sizes differ by the unit's factor (25.4 for inches read as millimeters).

## Limits

- One part at a time: assemblies are not compared, and the feature histories of two parts are not compared.
- Hidden bodies are left out when the part's exports leave them out.
- Closing the card (or {{key:Esc}}), opening a sketch, a drawing or an assembly, switching workspace, or starting Measure, Section view or a surface analysis ends the comparison.
- If the part changes while the card is open, the old result is removed: choose {{ui:Compare}} again.
- Meshes above 200,000 triangles are compared in the background, with {{ui:Stop}}.

To compare the part with an earlier version of itself, step by step, use [Restore points](topic:restore-points) › {{ui:Compare with now}}.
