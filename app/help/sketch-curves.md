---
title: Ellipses, conics, tangent arcs and splines
summary: Draw ellipses, elliptical arcs, conics, tangent arcs and control splines with a chosen degree and weights, and keep curves smooth with equal curvature.
section: tasks
order: 16
keywords: ellipse, elliptical arc, conic, parabola, hyperbola, rho, tangent arc, spline degree, weights, nurbs, rational, curvature, G2, smooth, point on spline, major radius, minor radius
---

These tools are under {{ui:More}} at the end of the sketch tools. Each shape is one undo step.

## Ellipse and elliptical arc

- {{ui:Ellipse}}: click the center, the end of the major axis, then a point that sets the minor radius.
- {{ui:Elliptical arc}}: the same three clicks, then where the arc starts and where it ends, going counterclockwise.

An ellipse has five freedoms: its center, the end of its major axis and its minor radius. With the {{ui:Dimension}} tool, click the ellipse and then place the number: along the major axis it measures the **major radius** (shown as `a 25`), across it the **minor radius** (`b 10`). To turn the ellipse, make its center and axis end horizontal or vertical. To resize the minor radius by dragging, take the curve near the end of the minor axis.

A line can be tangent to a whole ellipse. A point can be put on an ellipse.

## Tangent arc

{{ui:Tangent arc}}: click exactly on the end of a line, arc, spline, conic or elliptical arc, then click where the arc ends. The arc leaves that end smoothly, joined and with a Tangent relation.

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

## Which kernel builds them

All of these make profiles for Extrude, Revolve and the other sketch-based features. PartCraft's mesh kernel builds them as fine facets: a mesh result is not exact. The Exact Solids add-on does not build profiles with an ellipse, a conic or a spline yet. It says so, and builds that part on the mesh kernel.

## In files

Sketch DXF 2000 export writes ellipses as ellipses and conics and splines as splines. The R12 export writes all of them as polylines. A part with these curves cannot be opened by an older PartCraft.
