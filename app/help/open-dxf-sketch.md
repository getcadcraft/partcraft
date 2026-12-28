---
title: Open a DXF or DWG drawing as a sketch
summary: Bring a DXF drawing into the open part as a sketch on the plane you choose, or keep its heights and get curves in space; the unit comes from the file or your own choice, and you are told what is approximated and what is left out.
section: tasks
order: 91
keywords: dxf, open dxf, import dxf, sketch from dxf, drawing, 2d, 3d, heights, z values, keep heights, keep z, 3d polyline, scanner, point cloud lines, curves in space, laser, profile, extrude, units, inches, millimeters, layers, polyline, bulge, spline, ellipse, block, insert, construction, binary dxf
---

A DXF drawing opens in PartCraft as a **sketch**: the lines, arcs, circles, polylines and splines become sketch geometry on a plane of your choice, and the curves that close into loops are ready for {{ui:Extrude}}, {{ui:Cut}} or {{ui:Revolve}}. The drawing is read by the same DXF reader CadCraft uses, so a file that opens there opens here.

## Open the file

1. Open or start a part. In the File group open the {{ui:Import}} menu and choose {{ui:Open DXF}}. Or choose {{ui:Open}} and pick a `.dxf` file, or drop one on the 3D view. A `.dwg` with only flat linework opens the same way, in the same dialog, and so does {{ui:Open DXF}} on a `.dwg`. A DWG that also holds solids goes to [Open a DWG or DXF with 3D content](topic:open-dwg-3d), where **Open as a sketch** takes its flat curves instead.
2. Choose the **Sketch plane**: Front, Top or Right. If you picked a flat face, or selected a reference plane, that is offered too.
3. Check the **Drawing unit**. The first choice is the unit the file names, for example inches. A file that names none is read as millimeters, and the dialog says so. Pick another unit if that is wrong; the **Size** line shows the result in millimeters.
4. Choose **Place**: **As drawn** keeps the coordinates the file has; **By its middle on 0, 0** puts the middle of the drawing's bounds on the sketch origin; **By its lower left corner on 0, 0** puts the smallest x and y on the origin, ready to extrude from the corner. The bounds are those of the layers you tick, after the unit, and every curve moves together, construction geometry too. When the drawing moves, the summary says "Moved by X, Y mm". Place is not offered with **Keep heights**: those curves stay where the file has them.
5. If the drawing has several layers, tick the ones to bring in. Layers that are off or frozen in the file start unticked.
6. **Join ends closer than** says how far apart two ends may be and still become one point, in millimeters. The default is 0.01. A loop closes only where its ends join.
7. Read the summary. It lists what comes in, what is left out, and whether the curves close into loops. Tick **Put curves that do not close into construction geometry** to keep stray lines (leaders, center lines) out of the way of the loops.
8. Choose {{ui:Add as a sketch}}. One Sketch feature is added to the part, one undo step. Select it and choose {{ui:Extrude}}.

Opening a DXF never replaces the part: it only adds a sketch. In an assembly or a drawing sheet, go back to a part first.

To cut the shapes on a router or mill you do not have to extrude them: see [Cut a name plate straight from a drawing](topic:cut-from-a-drawing).

## Place the drawing

A drawing often sits far from 0, 0 (a site plan at its survey coordinates, a part drawn in the middle of a sheet). **Place** moves the whole drawing as one piece before it is added. The move is worked from the bounds of the curves that come in, arcs and circles included, so a corner at 0, 0 is the drawing's real corner. Changing the unit changes the move with it. Choose **As drawn** to get exactly the file's coordinates.

## What is read

| In the DXF | In the sketch |
|---|---|
| Line, arc, circle | The same |
| Polyline (2D, with or without bulges) | Lines and arcs; a closed polyline closes |
| Ellipse | A circle if it is round; otherwise a spline through points on it, within the deviation the summary states |
| Spline | A cubic spline with a clamped knot vector is the same curve exactly (a control spline with those knots). Any other (a rational one, another degree, a closed one) becomes a spline through points on it, within the deviation the summary states. A spline given only by fit points is a spline through them |
| Point | A sketch point |
| Block copies | The copy's lines, arcs, circles and polylines, moved, turned and scaled. A copy scaled differently in x and y keeps only its lines, polylines and splines |
| Layer CONSTRUCTION | Construction geometry (the layer PartCraft's own DXF export writes) |

Not read, and counted in the summary by kind: text, dimensions, hatches, images, 3D solids and anything else that is not sketch geometry. A sketch is flat: it takes X and Y and ignores heights (z) and thicknesses, and an entity in a plane that is not parallel to the sketch is left out. To keep the heights, see the next section. Binary DXF files open the same way as text ones, from R12 on.

The sketch comes in with no relations or dimensions, so it is under defined. Add the ones you need: [Fully define a sketch with relations and dimensions](topic:relations-dimensions).

## Keep the heights

A file from a 3D scanner or a survey can have lines at many heights. When the z values in a DXF are not all the same, the dialog offers **Keep heights**. Tick it, then choose what the file becomes. The plane choice goes away: X, Y and Z are taken as they are in the file, so the Front plane is the file's X and Y and Z points out of it. The **Drawing unit** scales all three.

### See the curves before you add them

While **Keep heights** is ticked, the window draws the curves that will be added, seen from the front, the right and above. Nothing is added until you choose Add.

- The color goes from blue at the lowest height to orange at the highest. The two heights are written under the picture in the part's unit, and are the same range the summary gives.
- The thin box is the overall size. The small X, Y and Z mark in the corner shows which way is up (Z).
- Drag to turn the picture and use the wheel to zoom. Double-click to fit it again. With the picture focused, the arrow keys turn it.
- It follows the window: untick a layer, change **Join ends closer than** or switch between a 3D sketch and curves, and it is drawn again. What the summary lists as left out is not drawn.
- When there are too many curves to add, it shows the first ones and says how many.
- A browser that cannot draw a second 3D view shows a flat drawing from the same side, and says so.

### As a 3D sketch

This is the first choice. The file becomes one [3D sketch](topic:sketch-3d) step that takes relations and dimensions and can be edited. One {{ui:Undo}} removes it.

| In the file | In the sketch |
|---|---|
| Line, straight polyline | lines |
| Arc, circle, polyline bulge | arcs and circles, each in its own plane |
| Ellipse, spline | splines. A spline that is already a cubic on even knots with up to 50 control points is kept as it is. Any other is fitted within **0.01 mm**, and the summary says how many pieces it took |
| Block copy | its pieces, moved, turned, scaled and tilted. An arc in a copy that is stretched out of round is fitted as a spline |
| Point, text, dimension, hatch, image, 3D solid | left out and counted by kind |

Ends closer than **Join ends closer than** share **one point**, on any layer, so a dragged corner carries every piece that meets there. No other relations are added: the sketch comes in free, and the summary says how many free values it has. Tick **Hold everything in place** to fix every point, for example to trace over the drawing. The radius and plane of a circle stay free.

A 3D sketch holds up to 2000 points, 2000 lines and 200 splines. A larger file is refused for the sketch, with the count: untick layers, or take it as curves.

### As curves in Surfaces

1. Read the summary: what comes in, how many curves it makes, the lowest and highest height in millimeters, and what is left out.
2. Choose {{ui:Add as curves in space}}. The Surfaces workspace opens with one curve for each line, polyline, arc, circle, ellipse and spline, named after its layer (a number is added when a layer gives several). {{ui:Undo}} in the Surfaces panel removes them all in one step.

The curves are ordinary Surfaces curves: measure them, sweep along them, join or split them, and they are saved in the part. See [Surfaces: curves and surfaces](topic:nurbs-surfaces).

- A polyline is one curve. Its bulges are exact arcs in the polyline's own plane.
- An arc, circle or ellipse is exact, in the plane the file gives it. Block copies are moved, turned, scaled and tilted as in the file.
- A spline keeps its degree, knots, control points and weights. A spline given only by the points it passes through becomes a cubic spline through them, and the summary says so.
- Pieces on one layer whose ends are closer than **Join ends closer than** become one curve, so thousands of short segments give a usable list. Where three or more ends meet, they stay separate.
- Points, text, dimensions, hatches, images and 3D solids are not curves: they are left out and counted by kind.
- Up to 1000 curves and 100,000 control points can be added at once. A file with more adds nothing: untick layers, or raise the join distance.

A file whose z values are all the same is not offered **Keep heights**. If that one height is not zero, the summary says it, and the plane list also offers **Front, raised to** that height for the sketch.

## Export it back

{{ui:Export}} has {{ui:DXF of the sketch or flat face}} (version R12) and {{ui:DXF 2000}}. DXF 2000 writes true splines and polylines, and a layout and layers the way newer programs expect. See [Export for printing, STEP and DXF](topic:export-files).

## Open report

The [Open report](topic:open-report) keeps what was read and what was left out with the part, and saves it as text or JSON.
