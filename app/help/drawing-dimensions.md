---
title: Dimension a drawing, and keep it with the part
summary: Add dimensions with size tolerances to any view, bring the part's own dimensions onto the sheet, call out holes, add center marks and center lines, tidy them, and keep the drawing right when the part changes.
section: tasks
order: 141
keywords: dimension, dimensions, drawing dimension, linear, aligned, angle, angular, radius, diameter, chain dimension, baseline dimension, tolerance, plus minus, limits, deviation, fit code, reference dimension, model dimensions, hole callout, chamfer note, center mark, center line, centre mark, tidy, update drawing, check drawing, replace model, lost dimension, dangling dimension, attach again, stale view
---

On the drawing sheet the {{ui:Dimension}} menu in the toolbar holds the dimension tools. The right panel has the same automatic commands as buttons. Every change is one step of {{ui:Undo}}.

A dimension holds the corner, edge or circle of the part you clicked, not a spot on the paper. When the part changes, the dimension moves with it and shows the new size. The figure is always measured from the part, so a view at another scale, or a broken view, still prints the true size. The views come from the mesh kernel: curved edges are drawn as short straight pieces. A radius or diameter is read from the round face the circle belongs to.

## Add a dimension

1. Choose {{ui:Dimension}}, then {{ui:Dimension}} in the menu.
2. Click a corner, the center of a circle, an edge or a circle on a view.
3. For a distance between two things, click the second one.
4. Click where the figure goes.

What you get depends on what you click:

- Two points: a level, upright or aligned dimension. Put the figure above or below the points for level, to the side for upright, anywhere else for aligned.
- One straight edge, then a place: its length.
- Two edges: the distance between them when they are parallel, else the angle between them.
- A point and an edge: the distance square to the edge.
- A circle, then a place: its diameter (an arc: its radius). Click a second point instead to measure from the circle's center.
- A circle seen from the side: the distance between its two ends, marked Ø.

{{ui:Level dimension}}, {{ui:Upright dimension}} and {{ui:Aligned dimension}} fix the direction. {{ui:Angle dimension}} takes two edges, or a corner and then a point on each side; where you put the figure picks which of the angles is read. {{ui:Radius}} and {{ui:Diameter}} take a circle.

On the isometric view an aligned dimension reads the true length. On a flat pattern, on an aligned section, and on a drawn line that is no edge of the part (the outline of a round face seen from the side, for example), the dimension holds a point of the view. It is flagged if the drawn lines move.

Press {{key:Esc}} to give up a tool.

## Chain and baseline dimensions

Choose {{ui:Chain dimensions}} or {{ui:Baseline dimensions}} and click the points one after another. Then click away from the points to place the row. A chain measures from each point to the next, in one row. A baseline measures everything from the first point you clicked, the longer dimensions further out. Each one is its own dimension afterwards.

## Size tolerances and the words of a figure

Click a figure to select its dimension. In the panel:

- {{ui:Size tolerance}}: **Plus or minus** (40 ±0.02), **Two deviations** (stacked), **Limits of size** (the largest and smallest size, stacked) or **Fit code** (the code you type, such as H7). PartCraft prints a fit code as typed. It holds no fit tables, so it works out no limits from it.
- {{ui:Decimals}}, {{ui:Text before}}, {{ui:Text after}} and {{ui:Reference dimension (in brackets)}}.
- {{ui:Measured}} changes a distance between level, upright and aligned.

Drag a figure to move it. The arrow keys move the selected one 1 mm and {{key:Delete}} removes it. The sheet's own three overall sizes can be left off with {{ui:Overall dimensions drawn by the sheet}} in the Drawing panel.

## Bring the part's own dimensions onto the sheet

Choose {{ui:Dimensions from the part}}. Each sketch dimension, each extrude depth, fillet radius and chamfer is put on the first view that shows it true. The figure is the part's own number: change it in the part and the drawing follows. A driven sketch dimension comes in brackets. A fillet or chamfer needs a view that looks along its edge.

The status bar names the features whose dimensions no view on the sheet shows true. Add a view that faces them (a section or an auxiliary view) and run it again; what is already there is not added twice. Select a view first to bring dimensions onto that view only. Revolve angles, pattern spacings and the second depth of a two-way extrude are not brought.

## Hole callouts

{{ui:Callouts for all holes}} adds one callout for each Hole feature on a view that sees it end-on, for example "2× Ø6 THRU, CBORE Ø12 × 4". To place one yourself, choose {{ui:Hole callout}}, click a hole, then click where the text goes. The words and the count come from the Hole feature and follow it. For a round cut made another way, use {{ui:Diameter}}.

## Center marks and center lines

{{ui:All center marks and lines}} puts a center mark on each whole round edge seen face-on and a center line on each whole round face seen from the side. {{ui:Center mark}} adds one by clicking a circle. {{ui:Center line}} takes a round face seen from the side, or two centers. To remove one, choose {{ui:Select}} beside it in the panel's dimension list, then {{ui:Delete}}.

## Tidy dimensions

{{ui:Tidy dimensions}} puts the level and upright dimensions in rows outside their view, on the side with more room. A chain shares a row and longer dimensions go further out. Callouts and radius figures are fanned out so they do not lie on each other, inside the border. With a view selected, only that view is tidied. Tidy works with the figures and view outlines: look over the sheet afterwards, and drag what it could not clear.

## What happens when the part changes

The views are drawn from the part as it is each time, so their lines are always current. Three things keep the rest right.

**Changed views are named.** From your first dimension or symbol, the drawing remembers how its views looked. After the part changes, the panel names the views that look different and the sheet outlines them. Look them over, then choose {{ui:Update drawing}} to accept the part as it is.

**A dimension whose edge is gone is kept.** If you delete or suppress what a dimension holds, it stays where it was with its last figure marked **(?)**, outlined in red on screen. It is never moved to another edge. The PDF prints the **(?)** too and the status bar says how many there are. Bring the feature back and the dimension attaches itself again. Or select it, choose {{ui:Attach again}} and click what it should hold now. Center marks and lines, and GD&T symbols placed on a corner, an edge or a round edge, work the same way. A symbol made in an earlier version stays at its spot on the view.

PartCraft knows a face by the feature and sketch line that made it. Redrawing a sketch line (delete it and draw a new one) makes new faces, so what held the old ones is flagged.

**Check the drawing.** {{ui:Check drawing}} lists the problems on every sheet, each with {{ui:Select}}: dimensions, marks and symbols not attached; views that changed, do not fit or could not be made; cutting lines that miss the part; empty details; breaks outside the part; figures off the sheet or lying on each other; the same dimension twice; holes with no callout; and an empty drawing number or "drawn by". It checks these things only. It does not judge whether the part is fully dimensioned or whether a tolerance is right.

## Replace the model with a variant

{{ui:Replace model}} puts another part file under this drawing: for example a copy of this part that you saved and changed. The model, parameters and material come from that file; the drawing stays. Dimensions hold on where the variant has the same features, and the rest are flagged. The dialog says how many features the two share before you choose. One {{ui:Undo}} brings your part back.

## Limits

- No geometric tolerance is worked out from a size tolerance, and no fit table is built in.
- No ordinate dimensions by clicking (the sheet's **Dimension the holes** setting still draws ordinate hole positions) and no arc-length dimensions.
- The variant pack's DWG shows sheet 1's dimensions on the front, top and right views, drawn as lines and text, not as dimension objects.
- An older PartCraft opens the part but does not show the dimensions.
