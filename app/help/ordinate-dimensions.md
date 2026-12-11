---
title: Dimension a plate from one corner with ordinate dimensions
summary: Draw a plate with four holes, then give every hole and edge one number measured from the same corner, across and up.
section: tasks
order: 142
keywords: ordinate dimensions, ordinate dimension, ordinate, datum dimensioning, dimension from one origin, from one corner, hole positions, drawing, drilling, plate, jog, add points
---

To put ordinate dimensions on the 3D part itself, without a drawing, see [Dimensions and ordinate dimensions on the part](topic:dimensions-on-the-part).

An ordinate dimension is one number beside a view: how far a point is from an origin you picked once. You will end up with a drawing of a 120 × 80 mm plate whose four holes and edges are all dimensioned from its lower left corner, without stacked dimension lines.

You can repeat this in the lab build. The ribbon names are those of the PRO-cad1 Ribbon layout. In other layouts, {{ui:Ordinate dimensions}} is in the {{ui:Dimension}} menu of the drawing toolbar.

## Make the plate

1. In a new part, click **Top plane** in the feature tree and choose **Sketch on it**.
2. In the right panel under **Add by coordinates**, set **Add** to Rectangle. Type `0, 0` for **Corner** and `120, 80` for **Opposite corner**, then press {{key:Enter}}.
3. Set **Add** to Circle. Type `15, 20` for **Center** and `2` for **Radius**, then press {{key:Enter}}.
4. Add three more circles of radius `2` at `40, 30`, at `40.8, 55` and at `100, 40`.
5. Choose {{ui:Exit sketch}}, then {{ui:Extrude}} (**Features** tab). The plate is 10 mm thick, with four holes through it.
6. On the **Drawing** tab choose **Drawing sheet**.
7. In the Drawing panel, clear {{ui:Overall dimensions drawn by the sheet}}, so the plate's size is not written twice.

Roll the mouse wheel over the top view to look closer.

## Dimension along the bottom

1. On the **Drawing** tab choose {{ui:Ordinate dimensions}}.
2. On the top view, click the lower left corner. This is the origin.
3. Move the pointer to the right and below the view. A line through the origin shows that you are measuring across. {{key:Tab}} would take the other axis.
4. Click below the view. The origin's **0** appears there.
5. Click the center of each of the four holes. Each number appears at once: 15, 40, 40.8 and 100. The 40 and the 40.8 are moved apart so both can be read.
6. Press {{key:Enter}} to end the series.

## Add the point you left out

The right edge of the plate has no number yet.

1. Click the number **100**. The panel shows the series.
2. Choose {{ui:Add points}}.
3. Click the lower right corner of the top view, then press {{key:Enter}}. The row reads 0, 15, 40, 40.8, 100, 120.

## Dimension the heights

1. Choose {{ui:Ordinate dimensions}} again and click the same lower left corner.
2. Click to the left of the view. This series measures up.
3. Click the four hole centers and the upper left corner, then press {{key:Enter}}. The numbers read 0, 20, 30, 40, 55, 80.

## Good to know

- Each point you add is one step of {{ui:Undo}}. While you are placing points, {{key:Backspace}} takes the last one away.
- Drag a number to slide it along its row. {{ui:Delete number}} removes the picked number alone.
- The numbers follow the part. Move a hole and its number changes.
- Clearing {{ui:Overall dimensions drawn by the sheet}} takes the sheet's own three overall sizes off the drawing. Tick it again to bring them back.
- A series stays on one view and has no size tolerances. All the rest is in [Dimension a drawing](topic:drawing-dimensions#ordinate-dimensions).
