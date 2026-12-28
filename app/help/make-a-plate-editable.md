---
title: Make a plate from an STL editable
summary: Build a plate with eight holes, save it as an STL, open it again and turn it back into a sketch, an Extrude, a Hole and a pattern you can change.
section: tasks
order: 89
keywords: editable plate, stl to sketch, mesh to sketch, mesh to solid, recover holes, hole pattern, grid of holes, step file, scan, reverse engineer a plate, plate from file
---

An STL file holds only triangles: there is no hole size to change. For a flat plate, {{ui:Mesh to solid}} reads the triangles back into steps you can edit. This walkthrough makes its own practice file, so you need nothing to start. It is in the lab build.

## Make the practice plate

1. Start a new part and choose {{ui:Box}} on the Features tab. Set the length to 100, the width to 60 and the height to 8.
2. Choose {{ui:Top}} under the view, then {{ui:Fit}}.
3. Click the top face near its upper left corner, about 12 mm in from the left edge and 15 mm down from the top edge. Choose {{ui:Hole here}}. A 6 mm hole goes through the plate.
4. Click {{ui:Hole1}} in the history and choose {{ui:Linear pattern}}.
5. Set **Count** to 4 and **Spacing (mm)** to 25.
6. Set **Second direction: copies** to 2, **Second direction** to {{ui:Z axis}} and its spacing to 30. The plate has eight holes.

## Save it as an STL and open it again

1. Press {{key:Mod+K}}, type **Export STL** and choose it. Keep the file.
2. Choose {{ui:Open}} or press {{key:Mod+O}}, and pick the file.
3. Choose {{ui:New part}}. The part now holds one body, **Imported1**, with no steps to change.

## Read the plate

1. Open the {{ui:Studies}} tab and choose {{ui:Surfaces workspace}}. In the classic layout, choose **Surfaces** in the **Workspace** box instead.
2. Choose {{ui:Mesh to solid}}. If the window offers more than one result, choose {{ui:An editable plate with holes and patterns}}.
3. Read the list: the plate is 100 × 60 mm and 8 mm thick, with eight 6 mm holes in a grid of 4 × 2 at 25 and 30 mm. The last lines say how far the rebuilt plate stands from the file.
4. Choose {{ui:Make it editable}}.

## Look at the steps

1. Go back to the design tools: on the {{ui:Studies}} tab choose {{ui:Design workspace}} (classic layout: the **Workspace** box).
2. The history now has a sketch of the outline, an Extrude, a sketch with one point, a Hole and a linear pattern.

## Change the holes

1. Click **Imported1**, the body that came from the file, and choose {{ui:Delete}} in the panel. The new steps do not depend on it. Keep it if you want something to compare with: it shows faintly in the view.
2. Click {{ui:LPattern1}}.
3. Change **Spacing (mm)** from 25 to 22. The columns of holes move closer together.

## Good to know

- The same steps work for a flat plate from a STEP, OBJ, PLY or 3MF file, or from a scan. What is read, how sizes are rounded and what is refused are listed in [A plate with holes, made editable](topic:open-meshes#a-plate-with-holes-made-editable-016-in-the-lab).
- Undo right after {{ui:Make it editable}} takes all the new steps away in one go and brings the opened body back.
- More about patterns: [Patterns and mirror](topic:patterns-mirror).
