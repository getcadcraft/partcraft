---
title: Dimensions and ordinate dimensions on the part
summary: Put sizes on the 3D part itself, and dimension a plate of holes from one corner, with no drawing; they follow the model, are listed under Annotations and come into drawing views.
section: tasks
order: 128
keywords: dimension, dimensions, ordinate, ordinate dimensions, model based definition, mbd, pmi, size, diameter, radius, length, distance, tolerance, annotation, annotations, plane, origin, hole positions, drawing, lost
---

Define a part in 3D and put its sizes on the model, without making a drawing. A **dimension** shows a distance, a length, a diameter or a radius on witness lines. An **ordinate series** gives every hole and edge one number measured from the same origin. Both follow the model, are listed under **Annotations** with datum flags and tolerance frames (see [Datum flags and tolerance frames on the part](topic:tolerances-on-the-part)), and can go onto a drawing view.

## Dimensions on the part

Choose {{ui:Dimension}} in the **View** group's {{ui:Views}} menu (or find it in the command search). It works in the model view with the exact kernel or a mesh with named faces.

- **Distance between two flat faces:** click one, then the other. The faces must be parallel; if not, the status line says so and you can pick edges or corners instead.
- **Distance between a face, an edge or a corner and another:** click the two. A flat face measures to the other pick's point; a hole edge counts at its center; an edge counts at its middle.
- **Length of one edge:** click a straight edge, then press {{key:Enter}}.
- **Diameter:** click a round face or a hole edge. The box that opens has **Shows as**: Diameter or Radius.

The value is worked out from the model, never typed. The box also takes an optional tolerance, a plus and a minus or an upper and a lower limit, as size notes do, the decimals, and **Distance from part**.

### Plane

The dimension stands in an annotation plane (square to the X, Y or Z axis) that holds its direction. A plane is chosen when you add it; press {{key:P}} with it selected (or choose **Next annotation plane** in its right-click menu) to turn it to the next one. The text keeps one readable size at any zoom while the lines stand on the part and turn with it.

## Ordinate dimensions on the part

Choose {{ui:Ordinate dimensions}} in the same menu.

1. Click the **origin**: a face, an edge or a corner.
2. Click the **direction**: an edge, or a flat face (its normal).
3. Click the features: edges, hole edges (the center is taken) or faces. Each gets a witness line and its distance from the origin along the direction, never signed; the origin reads 0. Numbers that would touch are moved apart along the row. {{key:Enter}} or {{key:Esc}} ends.

The series is one annotation with members and keeps its origin. To add more later, select the series and choose {{ui:Ordinate dimensions}} again, or right-click it and choose **Add to series**. **Add the other direction** makes a second series from the same origin, across the first. Edit the series to take a member out.

## In the Annotations list

Each dimension and series has a row ("60", "Ø6 +0.1 −0.05", "Ordinates (8)"). Click a row to select it and light up every face and edge it stands on; double-click to edit; right-click for **Edit**, the plane, **Hide** and **Delete**. Each add, edit, hide and delete is one undo step and never rebuilds the model.

## When the model changes

Values follow the model: make the plate thicker and its thickness dimension changes. A face or edge that is gone (a deleted hole) marks the dimension **Lost**, or only that member of a series: it stays where it was, dashed, with the figure ending in "(?)", and comes back if the reference does (undo).

## On a drawing

Select a view and press {{ui:Add annotations}}. Dimensions and series whose annotation plane faces that view come in too: a size as a drawing dimension, a series as a drawing ordinate series with the same origin. Others are counted in the status line as not shown in this view, as are those whose faces have no drawing reference. A distance between two flat faces becomes a dimension between two corners of the model. A symbol made earlier from the same annotation is not made again. After that the dimension on the sheet is the sheet's own.

## Fit class, basic and reference

Double click a size dimension to open its box. **Fit class** takes an ISO 286 class such as `H7` (a capital letter is a hole) or `g6` (a shaft), written after the figure. **Basic** draws a box round a theoretically exact size, and **Reference** puts the figure in brackets. A basic or reference size takes no tolerance or fit class. A distance can also run from a flat face to a round face, which stands for its axis. The marks go to the drawing with the dimension, and into STEP AP242: see [Datum flags and tolerance frames on the part](topic:tolerances-on-the-part#in-an-exported-step-file-016-in-the-lab).

## Files

They are saved in the part file in the same extra key as other annotations; an older version of PartCraft opens the part without them. **Save as script** leaves them out.

## Not built

Angle and chamfer dimensions on the part. See [Dimension a plate from one corner with ordinate dimensions](topic:ordinate-dimensions) for the drawing.
