---
title: Ellipses, conics, tangent arcs and splines
summary: Draw a curve freehand with a pen, a finger or the mouse; draw ellipses, elliptical arcs, conics, tangent arcs and control splines with a chosen degree and weights, and keep curves smooth with equal curvature.
section: tasks
order: 16
keywords: ellipse by two corners, ellipse from a box, freehand, draw by hand, pen, stylus, tablet, finger, touch, stroke, sketch by hand, closeness, keep as drawn, ellipse, elliptical arc, conic, parabola, hyperbola, rho, tangent arc, spline degree, weights, nurbs, rational, curvature, G2, smooth, point on spline, major radius, minor radius, flip curve, flip an arc, bulge the other way
---

These tools are under {{ui:More}} at the end of the sketch tools. Each shape is one undo step.

## Draw freehand

Freehand is in the lab. In the ribbon layout it is behind the small arrow of the group of drawing tools on the {{ui:Sketch}} tab.

{{ui:Freehand}}: hold the mouse button, a pen or a finger down, draw, and let go. The stroke is turned into ordinary sketch curves:

- A nearly straight stroke becomes a **line**, an even bend an **arc**, and a round stroke that ends where it began a **circle**.
- Any other stroke becomes a **spline** through a few points. Select those points and drag them to tidy the shape.
- A sharp turn is kept as a corner: the stroke becomes two or more curves joined end to end.
- Start or end on the end of a curve, or on the origin, and the new curve is joined to it. Two strokes, the second from the end of the first back to its start, close an outline you can {{ui:Extrude}}. With **Relations as you draw** off in Settings, no joining relation is added.

The card over the sketch has two settings. **Closeness** sets how far the curve may pass from your stroke: closer means more points. **Keep as drawn** always makes one spline, never a line, arc, circle or corner. Both also redo your last stroke, in the same undo step, until you change the sketch some other way. The card shows how many points the last stroke has.

One stroke has at most 24 points. A longer or busier stroke follows less closely to stay within that, and the status line says so. The closeness is measured on the screen, so zoom in to draw small details.

With a pen on the screen, touches are ignored, so you can rest your hand. Two fingers still pinch and pan. {{key:Esc}} drops the stroke being drawn; pressed again, it leaves the tool.

### Try it: an outline from two strokes

1. Start a sketch on the top plane and choose {{ui:Freehand}}. Draw the top of a shape from left to right in one stroke, then let go. The card says how many points it has; move **Closeness** if you want more or fewer.
2. Draw the underside in a second stroke: start on the right end of the first curve and finish on its left end. The outline is now closed.
3. Press {{key:S}} to select, then drag a point of a curve until the shape looks right.
4. Choose {{ui:Exit sketch}} ({{ui:Exit the sketch}} in the ribbon), then {{ui:Extrude}}.

## Flip a curve

Flip curve is in the lab. Use it when an arc or a spline bulges the wrong way.

1. With {{ui:Select}}, click the arc or spline.
2. In the right panel choose {{ui:Flip curve}}.

The curve now bulges to the other side. Its two ends stay where they are, so whatever joins them stays joined. An arc keeps its radius; a spline keeps its shape, mirrored. A relation or dimension that cannot hold after the flip, such as a tangent at an end or a dimension to the arc's old center, is removed, and the status bar names it. {{ui:Undo}} puts back the curve and the relations. A closed spline, a spline that is straight between its ends, a pattern copy, an ellipse and a conic cannot be flipped.

## Ellipse and elliptical arc

- {{ui:Ellipse}}: click the center, the end of the major axis, then a point that sets the minor radius.
- {{ui:Ellipse by two corners}} (in the lab): click two opposite corners of the box around the ellipse, or type them as coordinates. The ellipse fills the box, level, with the major axis along the longer side, and is sized and dragged like any other. A box with no width or no height is refused.
- {{ui:Elliptical arc}}: the same three clicks as {{ui:Ellipse}}, then where the arc starts and where it ends, going counterclockwise.

An ellipse has five freedoms: its center, the end of its major axis and its minor radius. With the {{ui:Dimension}} tool, click the ellipse and then place the number: along the major axis it measures the **major radius** (shown as `a 25`), across it the **minor radius** (`b 10`). To turn the ellipse, make its center and axis end horizontal or vertical. To resize the minor radius by dragging, take the curve near the end of the minor axis.

A line can be tangent to a whole ellipse. A point can be put on an ellipse.

## Tangent arc

{{ui:Tangent arc}}: click where the arc starts, then click where it ends. The arc leaves the start smoothly, joined and with a Tangent relation.

- **At an end** of a line, arc, spline, conic or elliptical arc the arc carries on from that end.
- **Anywhere along a curve** (a line, circle, arc, ellipse, spline or conic, construction curves too) a new point is put on the curve and the arc starts there. Move the pointer to either side and either way along the curve: the dashed preview turns to follow, and the arc is never more than half a turn. A click on a point that is already on the curve uses that point.
- When you drag the arc's far end the start slides along the curve and the arc stays tangent. A radius dimension holds.
- With {{ui:Settings}}, {{ui:Add relations while drawing}} off, the arc is drawn tangent but no relation is added.
- An arc held tangent part way along an ellipse, spline or conic needs this build or a newer one to open (in the lab). A start on a line, circle or arc does not.

## Conic

{{ui:Conic}}: click the start, the end, then the **apex** (where the two end tangents meet), then type **rho**. Below 0.5 the curve is part of an ellipse, 0.5 is a parabola, above 0.5 part of a hyperbola. Rho runs from 0.001 to 0.999. Select the conic to change rho in the right panel. Its three points take relations and dimensions like any points.

## Splines with a degree and weights

Select a {{ui:Control-point spline}}, or one of its points, to see its settings in the right panel:

- **Degree**, 1 to 7. A spline with few points has a lower degree: it can be at most one less than its number of points.
- **Weight** of each point, from 0.0001 to 10000. A heavier point pulls the curve toward it.

## Points on curves

Draw a point on a spline or conic, or select a point and the curve and choose {{ui:• Coincident}}. The point can slide along the curve, and stays on it when either moves. A point that would only fit past the end of the curve is shown as not met.

## Tangent and equal curvature

Where two curves meet end to end, select both and choose {{ui:T Tangent}} or {{ui:G2 Equal curvature}}. Equal curvature includes tangency and also makes both curves bend by the same amount at the joint. It replaces a Tangent relation between the same two. At least one of the two must be a spline, conic or elliptical arc.

When you bend one of the two by dragging it with {{key:Alt}}, the join stays smooth. See [Bend and reshape by dragging](topic:sketch-edit#bend-and-reshape-by-dragging).

## Curvature comb

Tick **Show curvature comb** in the sketch's panel (or run {{ui:Show or hide the curvature comb}} from the command list) to see how every spline, arc, circle, ellipse and conic of the open sketch bends. A tooth stands square to the curve at each sample, on the outside of the bend, as long as the curve bends tightly there; a line joins the tips. Straight lines get none. The comb follows a point while you drag it.

- **Tightest bend**: each curve has a mark where it bends most, with its radius as text ("R 12.5") and the circle that fits the curve there, drawn thin. A radius is in millimetres of the sketch.
- **Radius limit**: type a length and every stretch that bends tighter is drawn in the warning color; the panel and the status bar say how many curves break it. Empty means no limit.
- **Tooth length** and **Density**: how long the longest tooth is compared with the longest curve (10 % is the usual picture) and how many teeth each curve gets. The same two settings apply to the comb in the Surfaces panel.

The comb is only a picture: it cannot be picked, is not snapped to, and is not in exports or drawings. The switch, the limit and the two settings are kept with the part; an older PartCraft opens the file and simply shows no comb. Not checked yet: several hundred curves in one sketch, and a comb on a drawing sheet.

## Which kernel builds them

All of these make profiles for Extrude, Revolve and the other sketch-based features. PartCraft's mesh kernel builds them as fine facets: a mesh result is not exact. The Exact Solids add-on does not build profiles with an ellipse, a conic or a spline yet. It says so, and builds that part on the mesh kernel.

## In files

Sketch DXF 2000 export writes ellipses as ellipses and conics and splines as splines. The R12 export writes all of them as polylines. A part with these curves cannot be opened by an older PartCraft.
