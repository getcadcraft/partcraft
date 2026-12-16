---
title: Cut a stepped section, open a window and look square at a sloped face
summary: Make a small plate with two holes and a chamfered end, then draw one section through both holes, a rectangular window into the front view and a true-shape view of the chamfer.
section: tasks
order: 142
keywords: stepped section, offset section, section through two holes, holes not in a line, broken-out section, broken-out rectangle, local section, auxiliary view, view on a face, true shape of a sloped face, chamfer view, drawing, plate
---

One section can go through features that are not in a line, a window can show the inside of a view without a new view, and a sloped face can be drawn in its true shape. You will end up with a drawing of a 100 × 60 × 10 mm plate that has all three.

This is in the lab. You can repeat it in the lab build. The ribbon names are those of the PRO-cad1 Ribbon layout. In other layouts the view tools are in the {{ui:Add view}} menu of the drawing toolbar, where they have shorter names, such as {{ui:Stepped section}}.

## Make the plate

1. In a new part, click **Top plane** in the feature tree and choose **Sketch on it**.
2. Under **Add by coordinates** in the properties panel, set **Add** to Rectangle. Type `0, 0` for **Corner** and `100, 60` for **Opposite corner**, then press {{key:Enter}}.
3. Set **Add** to Circle. Type `20, 15` for **Center** and `4` for **Radius**, then press {{key:Enter}}. Add a second circle of radius `4` at `80, 45`.
4. Choose {{ui:Exit sketch}}, then {{ui:Extrude}} (**Features** tab). The plate is 10 mm thick, with two holes through it.
5. Click the top edge of the plate's right end, choose {{ui:Chamfer}}, and set **Distance (mm)** to `8`.
6. On the **Drawing** tab choose **Drawing sheet**.

Roll the mouse wheel over a view to look closer, and drag with the right button to move the sheet.

## Cut a stepped section through both holes

1. On the **Drawing** tab choose {{ui:Stepped section view}}.
2. On the top view, click just outside the left edge, level with the middle of the lower hole.
3. Click about halfway across the plate. A first leg that is nearly level is made exactly level.
4. Click above that point, level with the middle of the upper hole. This is the step.
5. Click just outside the right edge, then press {{key:Enter}}.

**Section C-C** appears. Both holes are cut, the hatching is only where there is material, and no line is drawn at the step.

## Open a window in the front view

1. Choose {{ui:Broken-out rectangle}}.
2. On the front view, click a little below and to the left of the left hole's dashed lines, then a little above and to the right of them.
3. In the view's panel, set **Cut down to (mm)** to `-15`. It starts at `-30`, the middle of the plate; `-15` is the middle of the left hole, 15 mm back from the front.

The window shows the hole with hatched material on both sides of it.

## Look square at the chamfer

1. Choose **Back to the model** and click the sloped face of the chamfer.
2. Choose **Drawing sheet** again, then {{ui:Auxiliary view}}. The view is made at once, named **View on face D**.
3. To check its true size, choose {{ui:Upright dimension}}. In the new view, click the two left corners of the narrow strip that is the chamfer, then click to the left of them. It reads **11.31**: an 8 mm chamfer is 8 × √2 mm across its face. The front view shows the same face only as a slanted line.

## Good to know

- All three follow the part. Move a hole and the section and the window are cut again.
- To draw only the cut shapes of the legs, without the outlines behind them, select the stepped section and set **Shows** in its panel. See [Show the cut shape alone](topic:drawing-pdf#show-the-cut-shape-alone-removed-and-revolved-sections).
- While you draw the stepped line, {{key:Backspace}} takes back the last point and {{key:Esc}} gives the tool up. {{ui:Undo}} takes back a finished view.
- Nothing warns you if a step passes through a hole, so place the steps in plain material.
- The view on a face is not lined up with another view. Drag it where you want it.
- All three are for part drawings. With the exact solid kernel, stepped sections and rectangle or outline windows are listed as not made.
- Windows of your own outline, aligned sections and the other views are in [Make a drawing](topic:drawing-pdf#add-a-stepped-section).
