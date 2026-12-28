---
title: Splines, trim, offset and other sketch tools
summary: Draw fit-point and control-point splines, trim and extend curves, offset a chain, mirror about a centerline, add polygons and slots, pattern sketch geometry, project model edges, faces, corners and references, and cut or outline the part, and bring a U or V line of a surface into the sketch.
section: tasks
order: 15
keywords: blend curve, g3, g4, continuity, spline, fit point, control point, b-spline, nurbs, curve, trim, extend, offset, mirror, symmetric, polygon, hexagon, slot, pattern, linear pattern, circular pattern, project, project edge, include, convert entities, intersect, outline, silhouette, reference, section curve, fill a length, least gap, fill a rectangle, second direction, grid of holes, isocurve, line of a surface, u line, v line, surface line, simplify spline, fewer points, drag several curves, move together, bend line, alt drag, arc bulge
---

These tools work in an open sketch. To draw a curve by hand, see [Draw freehand](topic:sketch-curves). For ellipses, conics and weighted splines see [Ellipses, conics, tangent arcs and splines](topic:sketch-curves). For rectangles from the center, at an angle or rounded, more circles, polygons and slots, sketch chamfers and endless construction lines see [More rectangles, circles, polygons, slots, chamfers and construction lines](topic:sketch-shapes). To move, rotate, scale or split what is drawn, find open ends or add relations to a DXF see [Move, rotate, scale, split and check a sketch](topic:sketch-edit). {{ui:Spline}} and {{ui:Trim}} are in the toolbar. The others are under {{ui:More}} at the end of the sketch tools. Each tool is one undo step, and {{key:Esc}} stops it. For the basic drawing tools see [Draw your first sketch](topic:sketch-basics).

## See a tool before you use it

Every sketch tool has a short moving picture: a pointer makes the clicks the tool asks for, a ring marks each click, a small keycap shows a key or a typed number, and the shapes appear as they would in your sketch. The pictures are **in the lab**, not in a released PartCraft yet.

- **On a button.** Rest the pointer on a sketch tool for a moment, in the ribbon, the toolbar, the {{ui:More}} list or the marking menu. A card shows the tool's name, its key and the picture. Moving away, pressing a key or choosing the tool closes it. With the keyboard, the same card comes after the focus rests on the button.
- **In the Tool guide.** Press {{ui:Lessons}} in the app bar and choose {{ui:Tool guide}}. The tools are grouped as in the sketch toolbar, and the search box looks at their names and at the words of their steps. Choose one to see its picture large, the steps in words and the key. {{ui:Read more}} opens its help. {{ui:Try it}} starts the tool in the sketch you have open; with no sketch open it says so and changes nothing.
- **Turn the card off** with {{ui:Show moving pictures on sketch tool buttons}} under Settings, Interface. It is on to start with. The Tool guide keeps every picture.
- **Reduced motion.** If your system asks for less motion, the pictures stand still: you see the finished shape with its clicks numbered 1, 2, 3.
- A touch screen has no hover, so use the Tool guide there.

The pictures show the clicks; they do not run the tool.

## Splines

A spline is a smooth curve. There are two kinds.

| Tool | Key | How to draw |
|---|---|---|
| {{ui:Spline}} | {{key:B}} | Click the points the curve passes through. End with {{key:Enter}}, {{key:Esc}}, a double-click, or a right-click and {{ui:Finish}} ({{ui:Cancel}} there drops it). Click the first point again to close the spline |
| {{ui:Control-point spline}} (under {{ui:More}}) | | Click the control points. The curve is pulled toward them but only touches the first and last. The dashed control polygon shows while you draw and afterwards |

- **The points are sketch points.** Drag them, or give them relations and dimensions like any other point. A spline's first point can snap onto a line's end, which joins them with a coincident relation.
- **Tangent at an end.** Select a line, arc or spline that meets one end of a spline, and the spline, then choose {{ui:T Tangent}}. The spline's end direction then follows the line. A tangent away from the spline's ends is refused: "A tangent to a spline needs the line, arc or spline to meet one end of it." The exception is an arc with an end lying on the spline: it can be tangent there, part way along (0.16, in the lab; see [Tangent arc](topic:sketch-curves#tangent-arc)).
- **Ends.** Without a tangent relation, a fit-point spline's ends are natural (no curvature at the very end). The curve is cubic and passes through every point, with its spacing set by the distances between the points.
- **Closed splines** make a profile on their own. Open splines join lines and arcs into a closed loop like any other curve.
- Deleting a point inside a spline removes that point and keeps the spline, while it still has at least two points (three when closed).

Extrude and revolve build the spline with the mesh kernel from short straight pieces (true curves need an exact kernel: not built yet in this version). DXF export writes a spline as a polyline that stays within 0.01 mm of the curve, because DXF R12 has no spline entity.

## Simplify a spline

{{ui:Simplify spline}} (under {{ui:More}}, 0.16, in the lab) gives a fit-point spline fewer points. Pick one spline, choose the command and set **Tolerance**, the farthest the new curve may be from the old one (0.05 mm to start). The dashed preview shows the new curve and the points it keeps, with the count and how far it moved. {{ui:OK}} or {{key:Enter}} makes the change as one undo step; {{ui:Cancel}} or {{key:Esc}} leaves the spline as it was.

- The first and last points and the directions there stay. An open spline keeps those directions from then on, as it does after {{ui:Spline end direction}}.
- A point that carries a relation or dimension, or that another curve is built on, is never taken out. The card says how many were kept for that.
- If no point can go within the tolerance, the card says so and nothing changes.
- Not built: control-point splines, blend curves, curves taken from the part, fixed splines and splines in a linked pattern are refused, as are splines of more than 200 points. A long spline takes some seconds to work out.

## Move several curves together

Pick two or more curves ({{key:Shift}}-click adds one, or {{key:Ctrl+A}} picks everything), then press on one of the picked curves and drag. All of them move by the same amount while you drag. Geometry you did not pick follows through its relations, for example a line whose end sits on a picked circle's center. Where a relation or dimension holds one of them, it goes as far as that allows and the others carry on. One {{ui:Undo}} puts everything back. Dragging a curve that is not picked, or a single picked one, works as before. Not built: dragging the picked curves does not change radii, and a typed distance is not taken during the drag (use {{ui:Move}} for that).

## Bend a line by dragging it

With the Select tool, hold {{key:Alt}} (Option on a Mac) over a straight line: the pointer changes to the bend cursor. Drag, and the line becomes an arc through the pointer with its two end points where they were, so the joins to other geometry stay. {{key:Alt}}-drag an arc to change its bulge. Near the straight line between the ends the curve snaps back to a line. {{key:Esc}} during the drag cancels.

- A line that a relation or dimension holds straight (Horizontal, Vertical, Fix, Parallel, Collinear, a length and so on) is not bent, and the message names it. Delete that relation first. The same holds for an arc with a radius or other relation of its own.
- Regions and features built on the sketch follow the new shape.
- Some Linux desktops move the window on {{key:Alt}}-drag. Turn that off in the desktop's window settings if the bend does not start.
- Not built: bending splines, ellipses or curves taken from the part, and bending by touch.

## A tangent arc without leaving the Line tool

In the Line tool, after the first segment, you can turn the chain with an arc that leaves the last point along the line (or arc) before it. When the chain's first point lies along a line, circle, arc or other curve, the same two ways draw an arc that leaves that curve smoothly, before any segment.

- **Drag.** Press on the last point of the chain and drag. A dashed arc with its radius follows the pointer; let go to place it. Drag to the other side of the line and the arc bends the other way. A press that does not move is a plain click.
- **G.** Press G and click: the next segment is an arc ending at the click. Press G again before clicking to go back to a line. After an arc, the next click is a line.
- The arc is tangent to the segment before it (the relation is listed under Relations and holds when you drag the line), and its far end is the chain's new last point. Undo takes the arc away in one step and leaves the chain open at the end of the line. Esc while dragging drops only the arc.
- A and L already pick the Arc and Line tools in a sketch, so the key here is G.
- **Back and forth.** With a pen, move quickly back and forth while the next piece follows the pointer: it does what G does, to an arc, and again to a line. Nothing is placed by the movement. {{ui:Settings}}, **Pen** turns it off, or lets a mouse do it too; a finger never does. See [With a pen](topic:trackpad-and-touch#with-a-pen).
- A mouse, a pen and a finger all work. See also [Draw an arc by ten methods](topic:sketch-arc-methods) for the Tangent arc tool.

## Blend curve

{{ui:Blend curve}} (under {{ui:More}}, 0.14, in the lab) joins an end of one curve to an end of another with a smooth spline, so a highlight runs across the join without a kink. Click near an end of the first curve, then near an end of the second: the end nearest your click is used, and a line, an arc, a spline, a conic or an elliptical arc will do. The tool card sets the continuity at each end, G1 to G4, and the bulge, how far the blend reaches out along each end's direction. G1 matches the direction, G2 the curvature too, G3 and G4 the first and second change of curvature along the arc. A line has no curvature, so a G3 blend to a line is well defined. The blend is degree 3 for G1 at both ends, 5 for G2, 7 for G3 and 9 for G4 at both ends. With G3 or G4 the bulge is held between 0.4 and 1.6, because a high degree curve wiggles when it reaches far.

The blend stays tied to the two ends. Change a dimension that moves either curve and the blend is rebuilt from the ends; it adds no unknowns of its own, so it never changes the degrees of freedom, and its inner control points cannot be dragged. It starts and ends on the curves' own end points, so it closes a profile like any other curve. Delete either curve and the blend stays as a plain spline. The sketch saves the blend with its ends and choices; a file without one opens as before. The status line gives what each end reached, measured.

## Trim and extend

| Tool | Key | How |
|---|---|---|
| {{ui:Trim}} | {{key:T}} | Point at a curve: the piece that would go shows red, up to the nearest crossings. Click to remove it. A curve that crosses nothing is removed whole. To remove several pieces at once, hold the button down and drag across them: each piece the stroke crosses shows red, and all of them go when you let go, as one undo step |
| {{ui:Extend}} (under {{ui:More}}) | {{key:E}} | Click a line or arc near the end to extend. It grows to the next curve it meets. "There is nothing for that end to reach." when nothing is in the way |

Trim works on lines, arcs, circles, ellipses, splines and conics. Extend works on lines and arcs.

**Against other sketches** (0.16, in the lab). The curves of the other sketches you can see bound Trim and Extend too, as they look when dropped straight onto the plane you are drawing on (while Project, Trim or Extend is on they are drawn thin and dashed): a line of an earlier sketch cuts yours, and a short line extends on to its circle. Only sketches earlier in the history that are shown (not hidden or suppressed) take part; hide a sketch to take it out (switching off {{ui:Other sketches}} on the sketch bar does not: it only stops the faded view under your other tools and the catching of their points). Their curves are never changed, and nothing is tied to them, so your new end stays where it was put if that sketch changes later. A trimmed or extended curve that was following another sketch stops following it. Not built: cutting against sketches later in the history, and relations across sketches.

- A trimmed **circle** becomes an arc. Its radius or diameter dimension moves to the arc.
- A trimmed **ellipse** stays an ellipse: an elliptical arc between new ends. A trimmed **conic** becomes a control-point spline that follows it exactly.
- Trimming the middle of a line leaves two lines that stay on the same straight line. Trimming the middle of an arc leaves two arcs with the same center and an equal relation.
- A trimmed **spline** becomes a control-point spline that follows the old curve exactly. A tangent relation at an end that is kept stays.
- The new end is put on the curve that cut it, or made coincident with its end.

**Relations that no longer fit are removed**, and the status bar says how many. For example, a length dimension on a trimmed line is removed, but horizontal or parallel relations stay.

## Offset

1. Choose {{ui:Offset}} under {{ui:More}} or press {{key:O}}.
2. Click a line, arc, circle or spline. Its whole chain highlights: all the curves joined end to end, up to a point where three or more meet. To offset only part of a chain, select those curves first, then choose Offset and click one of them.
3. Move the pointer to the side where the copy goes. A dashed preview follows. Press {{key:B}} for both sides.
4. Click, type the distance, and press {{key:Enter}}.

Lines and arcs are offset exactly. Corners are extended or trimmed until they meet. The copy has one **Offset** dimension, and the other pieces follow it: double-click the dimension to change the whole copy. To let other sizes decide the distance instead, right-click the dimension and choose **Make reference** (in the lab; see [Sketch relations and dimensions](topic:sketch-relations)). A distance too big for the chain is refused, for example "That distance is too big for this chain: a side would turn inside out."

A **spline**, **ellipse** or **conic** is offset by a new fit-point spline within 0.001 mm of the true offset. This copy stands alone: it does not follow later changes, and it has no Offset dimension. A spline in a chain needs smooth (tangent) joins at its ends.

## Mirror

1. With Select, pick what to mirror.
2. Choose {{ui:Mirror}} under {{ui:More}} or press {{key:M}}.
3. Click the line or centerline to mirror about.

Each mirrored point gets a **Symmetric** relation with its original, so the copy follows when the original changes. Points that lie on the mirror line are shared, mirrored circles get an Equal relation and mirrored ellipses keep the same minor radius. If nothing was selected, click the items to mirror, press {{key:Enter}}, then click the mirror line.

## Polygons and slots

| Tool | How |
|---|---|
| {{ui:Polygon}} | Click the center, then a corner, then type the number of sides (3 to 64). The sides are equal and the corners sit on a construction circle. Dimension the circle to size the polygon |
| {{ui:Slot}} | Click one end's center, then the other end's center, then click to set the width. Two lines, tangent to two equal half circles |

## Linked sketch patterns

Select the geometry first, then choose one of these under {{ui:More}}:

| Tool | How |
|---|---|
| {{ui:Linear pattern}} | Click a start point, then where the first copy goes, then type the number of copies (including the original) |
| {{ui:Circular pattern}} | Click the center, then type the number of copies, spread evenly round a full turn. A center clicked on a point follows that point |
| {{ui:Pattern along a curve}} | Click the path (a line, arc, circle, ellipse, spline or conic), then type the number of copies |

**The copies stay linked.** Change the original, its size or its dimensions, and every copy follows. A copy has no freedom of its own: drag a copy, or put a relation or dimension on it, and the original moves to suit.

### Fill a length

With the geometry selected and {{ui:Linear pattern}} chosen, the right panel also has **Fill a length**. Type the **Length to fill**, the **Least gap between copies** and the **Direction** (degrees from the sketch's X axis), then choose **Make the pattern**. **This is in the lab**, not in a released PartCraft yet.

The size of the selection along the direction is measured (w). The number of copies, the original included, is the whole part of (length + gap) ÷ (w + gap), and the step is (length − w) ÷ (copies − 1): the first copy is the selection where it is, the last one ends exactly at the length, and no gap is smaller than the one you typed. For example, an 8 mm circle filling 100 mm with a least gap of 10 mm gives 6 copies, 18.4 mm apart. The panel shows the count and step before you make them. A length too short for two copies, or one that needs more than 200, is refused.

To fill a **rectangle**, tick **Second direction (fill a rectangle)** and type the **Second length to fill**, the **Second least gap** and the **Second direction** (degrees from the X axis; it starts at 90 degrees more than the first). The panel says both counts and both steps before you make them, and the outer copies end on the two lengths. The result is **one** linked pattern: change the original and every copy follows, one **Undo** removes it all, and the pattern's panel shows both counts and both steps. The copies, columns times rows with the original included, cannot be more than 200; a larger grid is refused and the number is named. The two directions cannot be parallel. A part with such a pattern needs this lab PartCraft or a later one: an older version refuses the file.

**Example: a field of 28 holes.** Sketch a 10 mm circle and select it. Choose {{ui:Linear pattern}}, then under **Fill a length** type `100` for the length and `5` for the least gap. Tick **Second direction (fill a rectangle)** and type `60` and `5`. The panel says 7 copies 15 mm apart one way and 4 copies about 16.67 mm apart the other. Choose **Make the pattern**: the circles span exactly 100 mm by 60 mm.

The result is an ordinary linked linear pattern: the count and step are worked out once and you can change them afterwards.

Select the original or any copy to see **Linked pattern** in the right panel:

- the number of copies;
- the step in X and Y (linear) or the total angle (circular);
- along a curve: the spacing along the curve (0 spreads the copies from where the original sits to the far end, or evenly round a closed path), **Turn the copies with the curve**, and **Run the other way along the curve**. Spacing is measured along the curve;
- **Unlink the copies**, which leaves them as ordinary geometry.

Copies along a curve are placed from the point of the path nearest the original. Put the original on the path to have the copies on it. A pattern of pattern copies is refused. Deleting an original frees its copies. Deleting the path or the center ends the link. A copy and paste does not carry the link.

## Project edges of the part

1. Choose {{ui:Project edge}} under {{ui:More}}.
2. Click what to bring in:
   - an **edge** of the part behind the sketch (straight, circular or free-form),
   - a **corner** of the part (it becomes a point),
   - a **face** (every edge of the face comes in at once),
   - a **reference plane** square to the sketch (it becomes an endless line), a **reference axis** (an endless line, or a point when it runs straight along the sketch's normal), or a **reference point**.
3. Hold {{key:Alt}} while you click to take the **outline of the whole part** seen straight onto the sketch plane (see Outline below).

An edge is copied onto the sketch plane and fixed (Fix relation). It **follows the part**: when an earlier feature changes, the copy moves with its edge at the next rebuild. PartCraft finds the edge again by the two faces that meet in it. A corner follows its edge, and a reference follows the feature it came from. If the source is gone, or has become another kind of curve, the copy stays where it was, is drawn dotted red, and the sketch is named in the problem list.

A circle or arc whose plane is tilted to the sketch projects to an exact **ellipse** or elliptical arc. A circle seen exactly edge-on is refused, as are edges that point straight out of the sketch. A **free-form edge** (a lofted or filleted curve) is sampled, projected and fitted with one spline using as few fit points as keep it within a thousandth of its size; the status line shows the largest distance between the edge and the spline. It follows the part like the others, with the same number of fit points. A reference plane that lies at an angle to the sketch is refused: only one square to it projects as a line. Press {{key:Q}} to make a copy construction geometry. To stop a copy following, delete it and draw the shape yourself. Projecting works on the mesh kernel wherever the part's faces are named.

**Curves of other sketches** (0.16, in the lab). {{ui:Project edge}} also takes a line, arc, circle, ellipse, spline or conic of an earlier sketch that is shown: it lights up under the pointer like an edge. Where a part edge or corner is also under the pointer, that comes first. With {{ui:Follow}} ticked on the sketch bar (it is to start with) the copy stays tied to that curve and is worked out again when the other sketch changes; the other sketch then has to come first in the history, and deleting it takes this sketch with it, as for any sketch that needs another. If the curve is deleted, or turns into another kind (a changed plane can turn a circle into an ellipse), the copy stays where it was and is drawn dotted red. With {{ui:Follow}} unticked you get a fixed copy with no tie; this also holds for edges and references of the part. A circle on a plane square to yours arrives as a line, and on a slanted plane as an ellipse. A fit spline seen at a slant is fitted again through its dropped points, so it is close to the exact projection rather than equal to it. Not built: copying whole sketches at once, and points of other sketches (the drawing tools catch those). To take sketches from another part file and keep them up to date, see [One layout, several parts](topic:layout-part).

## A line of a surface

A surface made in the {{ui:Surfaces}} workspace has lines that run along its two directions, **u** and **v**. You can bring one of them into a sketch, to dimension to it, draw up to it or use it as a side of a profile.

1. In an open sketch choose {{ui:Line of a surface}} under {{ui:More}}.
2. In the card choose the **Surface**, the **Direction** (**Along u** or **Along v**) and the **Place (0 to 1)**: the share of the surface's other direction (0.5 is half way). Type it or drag the slider. The line is drawn dashed in the sketch before you add it, with the surface's edges dotted.
3. Press {{ui:Add line}} (or {{key:Enter}} in the place box). The tool stays on, so you can add another; {{key:Esc}} leaves it. Each line is one undo step.

A click on a surface in the view picks that surface and the place under the click. A click on a surface with {{ui:Project edge}}, where no part is in the way, opens the same card.

The line is projected straight onto the sketch plane as an ordinary spline, fixed, with as few fit points as keep it within a thousandth of its size; the status line shows the largest distance between the line and the spline. Tick **Construction** (or press {{key:Q}} with the curve selected) to keep it out of the profile.

**It does not follow later edits of the surface.** The line is copied once. After changing the surface, delete the curve and add it again.

A line that runs straight out of the sketch plane, a line that is a single point (the pole of a round surface) and a curve that would fold back over itself seen from the plane are refused in words. On a trimmed surface the line runs over the whole surface under the trim, and the status line says so. Only surfaces of the Surfaces workspace are offered, not the faces of the part.

## Intersect and Outline

{{ui:Intersect with the part}} (under {{ui:More}}) draws where the sketch plane cuts the part: the cut is read from the part's facets, split at sharp corners, and each piece becomes a **line**, an **arc** or a full **circle** when it is one, otherwise a **spline**. Everything is fixed and follows the part at each rebuild, matched to its old place. The status line says how many curves came and the largest distance between the cut and the curves (a thousandth of the size or less). A plane that misses the part says so. If the part changes so a curve has no match any more, the curve stays where it was and is marked as lost, as for projected edges. A closed cut can be used as a profile for Extrude.

{{ui:Outline of the part}} draws the part as seen straight onto the sketch plane, the same way: a cylinder seen from the side gives a rectangle. It reads the silhouette of every solid in the part.

## Dimensions to the model

With {{ui:Dimension}} (or a relation tool) active, hover an edge of the part: it lights up. Click it and it is projected as a **reference** (construction geometry that follows the part) and used at once: a reference circle of a hole is measured to its center. References are drawn in the construction color and do not close profiles. If the hole or edge is deleted earlier in the history, the reference stays where it was, is drawn dotted red and is listed among the sketch's problems.

To keep geometry under a name and place it many times, see [Sketch blocks](topic:sketch-blocks).
