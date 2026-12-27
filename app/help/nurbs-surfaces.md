---
title: Freeform surfaces (NURBS)
summary: Smooth curves and surfaces beside the part — loft, sweep, curve networks, four-edge patches, blends, trims — with G0, G1 and G2 continuity measured on the exact surfaces, solids with union, subtract and intersect baked into the part, zebra and curvature views, faces fitted to a scan with the error measured, and STEP or IGES files. Kept in the part file.
section: tasks
order: 94
keywords: unfold, unfold body, paper model, glue tabs, unroll, flat pattern, develop, flatten, nurbs, scan, reverse engineering, fit, mesh to surface, point cloud, stl, trim, trimmed, hole, cut, solid, solids, boolean, union, subtract, intersect, difference, sew, closed, bake, freeform, free-form, surface, surfaces, b-spline, bspline, curve, spline, loft, sweep, rail, network, coons, patch, blend, match, continuity, g0, g1, g2, tangent, curvature, zebra, control points, move control points, drag points, edit surface shape, pull point, knots, degree, step, iges, class a, hull, fairing, isocurve, isoparametric curve, curve on surface, extract curve, u, v, curve from edges, edge to curve, border, boundary curve, duplicate edge, copy edge, path, corner radius, filleted path, pipe path, polyline, join curves, composite curve, smooth corners, rebuild curve, tolerance, simplify curve, fewer control points, project curve, projection, pull curve, curve onto surface, wrap curve
---

The **Surfaces** workspace makes smooth curves and surfaces of the kind used for product shells, car bodies and boat hulls: NURBS, the same math other surface modelers use. Everything is measured on the exact surfaces, never on the triangles you see. Sizes are in millimeters, as in the rest of PartCraft.

Choose **Surfaces** in the **Workspace** box. The toolbar has {{ui:Curve}}, {{ui:Loft}}, {{ui:Sweep}}, {{ui:Match}} and {{ui:Zebra}}; every command is in the panel on the right. A command says what it still needs: click curves or surfaces in the view (near an edge or an end when it asks for one) or pick them in the list; type points, or click them on the part's faces (off the part they land on the ground plane), then press Enter.

The curves and surfaces are saved in the part file beside the solid. They do not change the part's features: the panel has its own **Undo** and **Redo**, one step per command.

## Curves

- **Curve through points** passes through every point you click. **Curve by control points** follows a cage of points instead.
- **Insert knot**, **Raise degree** and **Lower degree** change how a curve is described without moving it (lowering refuses when the
  curve would move more than the tolerance). **Rebuild curve** gives it fewer or more control points (below).
- **Match curve** makes one curve's end meet another's with G0 (touching), G1 (same direction) or G2 (same curvature too).
  **Blend curve** adds a new curve between two ends, G0 to G4, with its own choice for each end (the second end can say "Same as the first end"). With G3 or G4 the bulge is held between 0.4 and 1.6, because a high degree curve wiggles when it reaches far; the result is degree 7 for G3 at both ends and degree 9 for G4 at both ends, and the status line gives what each end reached, measured, with the first and second change of curvature along the arc.

Curves can also come from a drawing: [open a DXF](topic:open-dxf-sketch) that has heights and tick **Keep heights**, and each line, polyline and spline in it becomes a curve here.

### Path with corner radii

{{ui:Path with corner radii}} (0.15, in the lab) makes the path for a pipe or a sweep: straight runs through your points, with an exact arc at each corner.

1. Start **Path with corner radii** in the Curves group.
2. Give the points in order. Type them, one per line, press **Pick points in the view** and click (a click near a reference point or a sketch point takes that point exactly), or choose them in **Add a reference or sketch point**. The last two ways work for **Curve through points** too.
3. Type the **Radius** in mm and press **Make**. The result line gives the number of straight runs and arcs, the radius read off the arcs and the length.

A radius of 0 keeps the corners sharp. A path whose last point is its first point again is closed, and that corner is rounded too. When the radius does not fit, nothing is made: the message names the corner (the number of its point), the leg that is too short and the largest radius that fits every corner. The path is a plain curve: it does not follow the points when they move.

**Try it.** Type `0, 0, 0`, `20, 0, 0` and `20, 0, 20`, radius 5: two straights of 15 mm and one quarter circle of radius 5. Change the radius to 100 and it is refused at corner 2. To put a pipe along the path, make a circle across its start with **Curve from formulas** (x = `0`, y = `2*cos(t)`, z = `2*sin(t)`, t from `0` to `2*pi`), then **Sweep along one rail**: pick the circle, then the path.

### Arc through three points and Line

{{ui:Arc through three points}} and {{ui:Line between two points}} (0.16, in the lab) make a curve anywhere in space, for a rail or a path. Both sit after Path with corner radii in the Curves group, and take points the same ways: typed, clicked in the view (a click near a reference point or a sketch point takes that point exactly) or chosen in **Add a reference or sketch point**.

- **Arc through three points** starts at the first point, passes the second and ends at the third, so the second point decides which way round it goes (a long way round is made as it is, up to 359 degrees). The result line gives the radius, the center, the angle and the length. Tick **Whole circle** for the full circle through the three points, started at the first one: it is closed. Three points on one straight line, or two equal points, are refused and nothing is made.
- **Line between two points** makes a straight curve and gives its length. Equal points are refused.

Give exactly three points to the arc and exactly two to the line: more are refused in words, because the app does not guess which ones you meant (use Path for a run of points). Both are plain curves that do not follow the points when they move, and both can be picked as the rail of **Sweep along one rail**.

**Try it.** Choose the arc and type `0, 0, 0`, `10, 0, 10` and `20, 0, 0`, then Make: a half circle of radius 10 in the XZ plane, center 10, 0, 0, angle 180°, length 31.416 mm. Type `10, 0, 0`, `-10, 0, 0` and `0, -10, 0`: angle 270°, length 47.124 mm. With Line, `0, 0, 0` and `10, 20, 30` give 37.417 mm.

### Join curves

{{ui:Join curves}} makes one curve of pieces that meet end to end. Pick them in any order (0.15, in the lab: they are put in order for you, and turned where needed):

- curves of this panel;
- edges of the part: click them in the view;
- lines, arcs, circles, ellipses, conics and splines of a sketch: click them in the view, or choose them in **Add a sketch curve**. Construction lines and copies of sketch blocks are not offered.

Click an edge or a sketch curve again to drop it. The originals stay, and the joined curve does not follow them when they change. If two pieces are farther apart than the **Tolerance**, nothing is made and the message names them and the gap. Three ends at one place are refused: a curve cannot branch. A [Path pattern](topic:patterns-mirror#path-pattern-along-a-surfaces-curve) can take a joined curve, or any curve of this panel, as its path.

**Smooth the corners** is off to start with, so sharp corners stay sharp. (A sweep follows a sharp corner only loosely and says how far off it is; for a pipe, give the path radii or tick this.) Tick it and give how far the corners may move: each corner is cut back and replaced by a blend that keeps direction and curvature on both sides, the rest of the curve stays exactly as it was, and the result line states the greatest distance moved. A corner that folds straight back stays sharp.

### Rebuild a curve

Start **Rebuild curve**, pick the curve and choose how in **Rebuild**:

- **By count** gives the curve the number of **Control points** you type.
- **To a tolerance** (0.14, in the lab) finds the fewest control points that stay within the **Tolerance** (mm) of the curve as it is. The two ends stay where they are and leave in the same direction, and a sharp corner stays a corner. If no smaller curve stays that close, nothing changes and the panel says so.

Either way the result line says how many control points the curve now has, how many it had, and the greatest distance from the curve as it was. The distance is measured at closely spaced places along both curves, with the worst places searched again.

### Rebuild a surface

Start **Rebuild surface** and pick the surface. Choose how in **Rebuild** and, for **By count**, how you give the size in **Size as**:

- **Control points** (the way it always was) gives the surface the number of **Control points in u** and **in v** you type; each must be at least the degree plus 1, or nothing is done and the panel says so.
- **Spans** counts the pieces between knots instead: the surface gets spans plus degree control points in each direction, so 6 × 4 spans of degree 3 make 9 × 7 control points.
- **To a tolerance** finds the fewest control points of the degrees you give that stay within the **Tolerance** (mm) of the surface as it is.

**Tolerance** with By count: leave it at 0 to rebuild whatever the distance; type a value to keep the new surface only when it stays that close. When it does not, nothing changes, there is no new step in the history, and the message names the distance reached and the distance you allowed.

The result line gives the new control points, degrees and spans, the size before, and the greatest distance from the surface as it was (rounded up), with "Within the n mm allowed" when you typed a tolerance. The distance is measured, not proved: on a grid of at least 8 points in each span of both surfaces, with the worst places searched again. The result is fitted from points, so a surface with weights comes back without weights. A trimmed surface keeps its trim and the trim stays in the same place; a trimmed surface whose parameters do not run from 0 to 1 is refused, with a message that says so.

### Curve from edges

**Curve from edges** (0.14, in the lab; in the Curves group) copies edges of the part, or the border of a surface, out as curves to build the next surface on.

1. Start **Curve from edges**.
2. Click edges or faces of the part, or pick surfaces (in the view or in the list). Click an edge or face again to drop it.
3. Press **Make**. One panel **Undo** takes back every curve of that run.

- A straight edge becomes an exact line. A round edge becomes an exact circle or arc, and the panel gives its radius. Any other edge is fitted through the points it is drawn with, within the **Tolerance**.
- Edges that meet end to end become one curve.
- A face gives its border as one curve. On a flat face with holes only the outer border is copied; tick **Holes too** to copy the holes as well. On a curved face every border is copied.
- A surface gives a curve on each of its four edges, or the outline it is trimmed to (and, with **Holes too**, its holes). Where a surface closes on itself the seam is not a border and is left out.
- The curves are plain curves: they do not follow the part or the surface when it changes.

**Try it.** Make a block 40 × 30 × 20 mm with a 12 mm hole through the top (sketch the rectangle and the circle on the Top plane, extrude 20). Choose **Surfaces**, start **Curve from edges**, click the top face and press **Make**: one closed curve runs round the top, and the panel says one inner border was left out. Press **Undo**, do the same with **Holes too** ticked, and you also get the hole's rim as an exact circle of radius 6.

For a one-step surface from edges picked in the Design view (no second picking here), see [From edges you pick](topic:extrude-and-cut).

Not built: curves that follow their edge, and projecting these curves into a sketch. Not tried: edges of a body that was opened as a mesh of triangles (a STEP or STL file).

## Curve from formulas (0.14, in the lab)

**Curve from formulas** draws a 3D curve from the maths of it: type x(t), y(t) and z(t), the range of t and, if you like, named numbers, and the curve appears, ready to sweep along or loft through.

- Each box is a formula of **t**. Operators: `+ - * / ^` and brackets. Known: `pi`, `e`, your named numbers, and the functions `sin cos tan asin acos atan atan2 sqrt abs exp ln log min max`. **Angles are in radians.** Write decimals with a point; a comma separates the arguments of a function (`atan2(y, x)`). The range boxes take formulas too (`6*pi`).
- **Named numbers** are typed as `r = 30; k = 2` and may be used in all three boxes. Change one and run again: the curve is rebuilt in place.
- While you type, a preview line (after a short pause) says how many samples were checked, how many control points the curve needs and the largest distance between the curve and your formulas. The curve is refused if that distance would be over the **Tolerance** (default 0.01 mm).
- A formula that has no finite value somewhere in the range (such as `1/t` through 0), or that jumps, is refused with a message that names the value of t. Shorten the range to leave the gap out.
- A curve that ends where it starts comes out closed, with no gap.
- The curve keeps its formulas and its range, and they are saved in the file. **Double click** the curve in the list (or press **Edit formulas**) to open the boxes again.
- Example, a spring whose pitch grows: x = `20*cos(t)`, y = `20*sin(t)`, z = `2*t + 0.05*t^2`, t from `0` to `6*pi`. It starts at (20, 0, 0) and rises 55.46 mm. Draw a small circle at the start, square to the curve, and use **Sweep along one rail** to make the coil.
- A surface made earlier along the curve is **not rebuilt** when you change the curve: run the sweep again. Editing a curve's control points by hand (insert knot, raise degree and so on) turns it into an ordinary curve, and it no longer remembers its formulas.
- Not built: using a part's parameters by name inside the formulas.

## Surfaces

- **Loft** through two or more curves, **Flat surface** from closed flat curves, **Ruled surface** between two, **Extrude curve**, **Revolve curve**.
- **Sweep along one rail** carries a profile along a path without twisting it; **Sweep along two rails** keeps the profile's ends on
  both rails. Sweeps are fitted: the result says how close it stayed to the true sweep.
- **Surface from a curve network** passes through a grid of curves (each one crossing each of the others once).
  **Patch from four edges** fills four curves that meet at their corners. Each edge has its own box, **Edge 1** to **Edge 4** (in the order you picked the curves), set to **Position**, **Tangent** or **Curvature**; the box in focus draws its curve bold in the view. Where a surface lies along an edge and the box says Tangent or Curvature, the patch is matched to it (opposite edges first, then the other pair) and stays linked: if you later change that surface, **Problems** lists the edge with a **Match** fix. The result line gives, edge by edge, what was asked and what was measured (gap, angle, curvature difference); an edge with no surface along it stays at Position and the line says so, and an edge that reached less than asked says that too. Four edges only; curvature on all four at once is not yet checked.
- **Match surface** makes a surface edge meet a neighbor with G0, G1 or G2 (a patch from four edges does this for each edge as it is made); **Blend surface** adds a surface between two edges.
- **Offset surface**, **Extend surface** (the surface carries on as it was going), **Rebuild surface**.

## How a loft leaves its ends

In the lab (0.14): a loft through curves can leave its first and last curve in these ways. In the **Loft** card, **Start** and **End** each offer:

- **Free** (the default): no condition, the surface is the one you had before.
- **Square to the section**: the surface leaves straight out of the curve's plane, so a loft from a big circle to a small one becomes a bell instead of a cone. The curve must be flat; if it is not, the card says so.
- **Along a direction**: type the direction (x, y, z); the surface leaves the curve that way.
- **Tangent to a surface** or **Curvature with a surface**: the first curve must be an edge curve of a surface (use **Curve from edges** or **Isocurve** to get one). Pick that surface's edge when the card asks, and the loft runs on from the surface; with Curvature the bend matches as well. The card shows the largest angle, the gap and, for Curvature, the curvature difference, measured on the finished surfaces, and the join is listed in the continuity table.

**Strength** says how far the surface keeps its leaving direction: 1 is as far as the next curve is away, 2 twice that, 0 means Free. Not built: end conditions on the Loft feature of the PartCraft history, a loft that closes to a rounded point, conditions along the sides. Untested: closed lofts and lofts through more than 50 curves.

## A flat surface from closed curves

Draw the outline of a lid, and the holes in it, as closed curves, then choose **Flat surface**, pick the outline and every inner curve (click them in the view or in the list) and press **Make**. You get the flat face in one step: a curve inside another curve is a hole, a curve inside a hole starts a face of its own, and two curves side by side give two faces. The status line gives the area of each face.

- All the curves must be closed and must lie in one plane (any plane, not only the axis planes) within the **Tolerance** (0.01 mm to start with). If one is open or off the plane, nothing is made and the message names the curve and how far it is out.
- Curves must not cross or touch each other or themselves; the message names the two curves.
- The face is trimmed by the curves you picked and faces the way the outer curve runs (right-hand rule: counter-clockwise seen from the front). **Reverse normal** turns it over.
- It takes **Offset**, **Thicken**, **Join** and the STEP and IGES files like any other surface.
- It does not follow its curves when you change them later, and it does not fill curves that are not flat.

## Checking the quality

The **Shared edges** table lists every edge two surfaces share, with the gap (mm), the angle between them (°) and the curvature jump
(1/mm), and whether that makes it G0, G1 or G2. An edge that is worse than you asked for appears in **Problems** with a **Match** fix.
**Zebra** stripes and **curvature** colors come from the exact surface: stripes that run on unbroken across an edge mean G1; stripes
that also keep their width mean G2.

G0–G2 are measured, at 33 points per edge. G3 and G4 are measured for **Blend curve** only (the first and second change of curvature along the arc, at both ends). Surface G3 and "class A" quality are not measured and are not claimed.

### Fair a surface

**Fair surface** (in the Surfaces group) smooths a wavy surface within a tolerance you type. Pick the surface, type the largest distance it may move (Tolerance, in mm), and press Run. The inner control points move toward the average of their neighbors, pass after pass, while the surface stays within the tolerance of the one you started with; the edges do not move, so the joints with neighboring surfaces stay put. The panel then says how many passes it made, how far the surface moved at most, and the roughness before and after. Roughness here means how fast the bending changes over the surface (in 1/m²): a plane and a sphere are 0, a wavy sheet is large. It is a measured number for comparing a surface with its own faired version, not a surface quality class. It stops when the next pass would leave the tolerance, when another pass gains nothing, or at the number of passes you set (Most passes). A face of a solid is not faired. Undo gives the first surface back.

### Pull out an isocurve

**Isocurve** (in the Surfaces group) keeps the curve of a surface at a place you type as a curve of its own. Use it as a rail or a section for another command, or to measure along the surface. Pick the surface, choose the options and press Run.

- **Direction**: **Along u** gives a curve that runs in the u direction, **Along v** one that runs in the v direction, **Both** makes the two sets.
- **Where (0 to 1)**: the share of the surface's own range in the other direction (0.5 is half way). It is used when **How many** is 1; outside 0 to 1 it is refused in words and nothing is made.
- **How many** (1 to 64): with more than one, the curves are spread evenly. **Include the edges** on puts the first and last on the two edges; off leaves the edges out.

The curves are exact (no points are fitted) and each is a free curve in the list: every curve command accepts it. The curve does not follow the surface when the surface changes later. On a trimmed surface the curve runs over the whole surface under the trim, and the panel says so. A face of a solid is allowed; the solid does not change. Undo removes all the curves of one run.

To use a U or V line in a sketch, choose {{ui:Line of a surface}} under the sketch's {{ui:More}} (see [Splines, trim, offset and other sketch tools](topic:sketch-tools)); it is projected on the sketch plane once. Not built: a curve cut to the trim. To draw your own curve on a surface by clicking on it, use **Curve on surface** (below).

## Trim a surface

The **Trim** group cuts a surface without changing its shape: the surface keeps all its control points, and only the part inside the outline is shown, counted and written. **Trim to a rectangle** and **Trim with a circle** work on a share (0 to 1) of the surface in each direction, so they need no picking in the view; **Trim by a curve** takes a closed curve that lies on the surface (it is projected into the surface, and refused in words when it is open or more than the tolerance away). Tick **Cut a hole** to remove the inside of the outline; leave it off to keep only the inside. A surface can have one kept outline and any number of holes; an outline that crosses another is refused. **Remove the trim** shows the whole surface again. The panel's Undo takes a trim back like any other step.

STEP carries the trim as the face's bounds and IGES as a trimmed surface (entity 144); both read it back.

## Put a curve onto a surface

**Project curve onto surface** throws a curve onto a surface along a direction (X, Y, Z or their opposites, the way the view looks, or three typed numbers) and keeps what lands as a new curve named "Curve on Surface". **Pull curve onto surface** moves every point of the curve to the nearest point of the surface instead, so it does not need a direction. Both leave the curve and the surface as they were.

Pick a curve, then a surface; more curves or surfaces may follow, and every curve is put onto every surface. A curve that only partly lands on the surface gives an open piece that ends on the surface's border (**Carried on**, below, can take it past); a curve that lands in several places (or on the near and far side of a closed surface) gives one piece for each. Without **Both senses** only the nearest hit in the chosen direction counts (**Carried on**, below, has its own rule); with it every hit along the line counts, in both senses. With **Where the piece ends** left at **At the edge**, a part of the surface that was cut away by a trim takes no curve. Where the direction runs along the surface the place is ill-conditioned: the piece stops there and the card says so. The card shows how many pieces were made and the greatest measured distance of the new curves from the surface; a curve that does not reach the surface adds nothing and says so (with **Carried on**, reaching the part carried on counts too). The new curves can be used like any other: **Trim by a curve**, **Loft**, **Sweep**.

**Where the piece ends** says what happens to a curve that runs past the edge of the face, with Project and with Pull:

- **At the edge** stops the piece there, as the trim leaves it.
- **Whole surface** uses the parts a trim took away too, holes included, up to the surface's own border; where such a part lies in front of the face, the piece goes there.
- **Carried on** does the same and goes on past the border, onto a copy of the surface continued by **Reach past the border** (in mm). The copy follows the surface's own run, the same way **Extend surface** does: a plane stays a plane and an arc stays on its circle. The reach is measured along the middle of each border, so on a surface that fans out it is shorter at one end of a border and longer at the other. Trims are not followed. Where the curve meets the surface itself, the piece goes there and the copy takes it on from there. On a folded or rolled surface the copy can pass between the curve and another part of the surface: a piece already carried on stays on the copy there. A side where the surface closes on itself or comes to a point has no border to carry on past, and the card says so when there is none at all. A reach the surface cannot be carried by (it would turn back on itself, or go round many times) is refused: type a shorter one.

The surface itself does not change. With **Whole surface** and **Carried on** the card also says how much of the new curves lies off the face. Their distance from the surface is measured from the surface the curve was put on, carried on or not. A long reach on a freely curved surface can bend far away from the surface or back across it; look at the result.

Not built: projecting onto faces of a solid outside the Surfaces workspace, a projected curve that follows later changes, curves in space as sketches. Untested: surfaces with a pole, more than 100 surfaces at once, a curve that runs along the direction.

## Draw a curve on a surface (0.15, in the lab)

**Curve on surface** draws a curve that stays on a surface. Start it under **Curves on a surface**, then click places on a surface, or on a face of the part, in order. All points go on the one surface you click first. The orange line shows the curve as you go; drag a point to move it, press **Remove last point** to take one back, and press **Make** (or Enter).

- **Closed** brings the curve back to its first point. Clicking the first point again does the same. A closed curve is what **Trim by a curve** needs.
- **Start at** and **End at** make the curve begin or finish exactly at an end of another curve. Under **Start match** or **End match**, **Position** meets it, **Position and tangent** also leaves in its direction, **Position, tangent and curvature** also bends the same there. The other curve's end must be on the surface, and for a tangent it must run along the surface there.
- **Matching curvature:** the status line gives the curvature at the joint, its radius and how far it differs from the other curve's (within 1 %). A curve on a surface can choose only how it bends within the surface; how it bends out of the surface is set by the surface and the direction. So the match is refused, with both numbers, when the other curve bends out of the surface differently (for example a straight line along the tangent of a round wall). Dragging a point keeps the condition. If the other curve was drawn on the surface with an earlier build and the match is refused, move one of its points once and try again.
- **Tolerance** is how far, in millimetres, the finished curve may be from the surface. The status line gives the distance measured.
- **Editing:** while no command is running, the points of a curve drawn this way show as orange dots. Drag one and it slides along the surface; the curve is rebuilt, and **Undo** in the panel puts it back. One drag is one step.
- A face of the part is added to the panel as a surface (named Face 1, Face 2 …) with the curve, in one step. It does not follow later changes of the part.
- The result is an ordinary curve: use it to trim, loft, sweep or export. It is kept in the part file, with its points.

**Offset along surface** makes a second curve a set distance from the first, measured along the surface rather than through the air. Pick the curve (a curve drawn on a surface brings its surface with it; for another curve lying on a surface, pick the surface too), type the distance and press **Make**. A positive distance goes to the left of the curve's direction, seen from the front of the surface; a negative one to the right.

**Try it.** Draw two curves and **Loft** them. Start **Curve on surface**, click four places round the middle of the loft, then click the first point again: the curve closes and stays on the surface from every view. Press **Make**. Drag one of the orange points: the curve follows along the surface. Start **Offset along surface**, pick the curve, type 5 and press **Make**; then **Trim by a curve** the surface with the new curve. A step-by-step version with pictures: [Draw a curve on a surface](topic:curve-on-surface).

Curves are not drawn across the seam of a closed surface (such as the line where a full cylinder's face joins itself), nor through a pole (the tip of a ball): you are told why, and nothing is added. An offset is refused if it would run off the surface, cross a seam, or fold over itself. Not built: a curve that follows later changes of its surface, dragging the points of an offset curve, and faces whose exact shape is not available. Not tried: faces of a body that was opened as a mesh of triangles.

## Solids and Booleans

The **Solids** group turns surfaces into closed bodies and combines them. A solid here is a set of the panel's own surfaces that together close a volume; its faces stay exact NURBS surfaces with their trims.

- **Box solid**, **Cylinder solid** and **Sphere solid** make one from typed sizes (in mm): a box of six flat faces, a cylinder of a round side and two flat ends trimmed to the circle, a sphere of one revolved surface.
- **Solid from surfaces** groups surfaces you made yourself. Pick them, or pick none to use every shown surface that is not in a solid yet. They are sewn together within the tolerance: if they do not close, nothing changes and the panel says how many edges stay open and how close they must meet.
- **Union**, **Subtract** (the second solid is taken away from the first) and **Intersect** (only what both share) take two solids: click a face of each in the view, or press **Pick** in the **Solids** list. Tick **Keep the two solids** to leave them beside the result.

A Boolean keeps every face on its own exact surface and cuts it with new trim outlines along the intersection. The result line gives the measured numbers: how far the solid engine's points had to move to sit on the exact surfaces (never more than the tolerance), how close the intersection points are to both surfaces (usually a few millionths of a millimeter), the volume, and whether the new faces close again when they are sewn afresh from their exact surfaces. Volumes are measured on triangles within the tolerance (0.05 mm unless you set another), so a sphere's or cylinder's volume reads slightly under the exact one: a smaller tolerance comes closer. A Boolean that cannot be done cleanly (the solids share nothing, an outline would cross itself) is refused in words and changes nothing. One Boolean is one step of the panel's **Undo**.

In the **Solids** list, **Ungroup** keeps the faces as plain surfaces; the bin removes the solid and its faces.

## Fillets and thickening

**Fillet between faces** rounds the edge where two faces of one solid meet: pick the two faces (in the view, or with **Pick** in the list), type the **radius** and, for a radius that changes along the edge, the **radius at the end** (0 keeps one radius). A ball of that radius is rolled along the edge touching both faces; with **Section** on **Circular** (the default) the fillet is the exact circular arc it leaves at each point, joined into one surface, and the two faces are trimmed where the ball touches them. An outside edge loses material, an inside corner gains it. The result line gives what was measured: how far the fillet surface is from the rolling ball between the points it was built from (points are added until it is within a quarter of the tolerance), the largest angle between the fillet and each face along the touch lines, and the same numbers as a Union. A radius that does not fit (the ball would leave a face, or a face curves tighter than the radius) is refused, naming the face, and nothing changes.

**Section and second distance** (0.14, in the lab). **Section** chooses the shape of the round between the touch lines, which stay where the ball puts them: **Circular** is the plain arc; **Conic** is a flatter or sharper round set by **Rho** (0.05 to 0.95: 0.5 is a parabola, lower is flatter and takes more away, higher is sharper and takes less); **Curvature** is a round whose curvature at each touch line equals that of the face, so the stripes of a zebra check cross the line without a kink (a circular round has a jump of about 1 / radius there on a flat face). Type a **second distance** above 0 to let the round reach that far onto the second face while the radius box is the reach on the first face: no ball is used, the touch point on each flat face is that far from the edge in the plane square to it, and Circular is greyed (use Conic or Curvature). Two distances are refused on a curved face, and where several rounded edges meet at a corner. Other sections than Circular meet at a corner as a crease, never as a sphere patch. The result line names the section and gives the **curvature difference** across the touch lines, measured on the exact surfaces (1 / mm), next to the angle. Not checked: new sections where edges meet in a corner, inside edges with two distances, radii under 0.1 mm.

**Swap sides** (0.14, in the lab). When the long side of a round with two distances lands on the wrong face, click **Swap sides** beside the second distance (it works while the second distance is above 0). The radius box and the second distance trade numbers, and the preview follows; the picked faces keep their order. Click into the radius box to see the first face tinted with its number on it, and into the second distance to see the second face. With several edges picked, each edge is swapped on its own first and second face. Two distances on a curved face and at a rounded corner are still refused.

**Radius at points and constant width** (0.14, in the lab). Under the radius box, **Size** chooses how the round is sized: **Radius** (as before), **Radius at points** or **Constant width**. For points, a list gives rows of a place along the edge in percent (from the edge's first end) and the radius there; **Add a point** puts a new one in the widest gap and the cross removes one. The ends use the **Radius** and **Radius at the end** boxes; the round passes through every typed radius, and the points are drawn on the edge in the view. **Smooth** joins the radii with a curve that never swells past the larger of two neighbours or shrinks below the smaller, **Straight** joins them with straight runs. A radius of 0 is allowed only at 0 % or 100 %: the round then tapers out, and its stations stop a small distance short of that end (8 % of the edge) rather than build a section of no size. A radius of 0 anywhere else, points out of order and two at one place are refused. **Constant width** keeps the chord between the two touch lines at the typed width: at each station the ball radius is solved from that station's own touch points and normals (flat or curved faces), starting from the previous station; if no radius fits, the faces are named and nothing changes. The result line gives the radius measured on the built round at each point, or the smallest and largest chord for a width. Points and width exclude each other and the second distance, and are built for the circular section only. On several rounded edges they apply to every picked edge, and are refused on an edge that ends in a rounded corner. A closed edge (all the way round) takes points too (see Along a run of edges), but not two different end radii or a constant width. The typed points are not kept with the file, only the round they made. Not checked: very short edges with a taper (the stations may then be too small to cut), faces that curve sharply across the edge, a width close to the most the faces allow.

**Along a run of edges** (0.16, in the lab). Pick the faces of two or more edges that follow each other and flow into each other without a corner (the straight sides and the arc round a block's top, or the rim of a slot) and the tick **One setting along the chain** shows; it starts ticked when the edges are a run. The edges are put in order for you (the order you picked them in does not matter) and one round is made along all of them, so the radius does not jump where one edge meets the next. The rows of **Radius at points** then give places in percent of the whole run's length, the **Radius** box is the radius at the start and **Radius at the end** the radius at the end. **A radius at each joint** makes a row for each joint (for a run that closes on itself, from its start; for an open run, the joints between edges) at the radius above; type the radius of each row. A run that goes all the way round has no ends: the **Radius** is the radius where no point is set, the smooth setting leaves the start with the same value and slope on both sides, and the straight setting joins the last point to the first. The result line gives the run's length, each place with the radius typed and the radius measured on the built surface, the worst deviation from the ideal ball and the worst jump of the radius at a joint. Edges that meet at more than **1 degree** (a square corner, for example), edges that do not join end to end, three edges that meet at one point, and a run that is not all outside edges are refused, naming the faces; nothing changes. Untick the box to give each edge its own setting, as before. A radius of 0 is not allowed on a run that goes all the way round. Not built: inside (concave) runs, and a constant width or two distances along a run. Check the result line: it says when the finished solid does not close again.

**Fillet several edges** rounds many edges in one step: pick the two faces of the first edge, then the two faces of the next, and so on (a face may be in several pairs, for example the top face of a box in four of them); all edges get the radius you type. Each rounding is worked out on the solid as it was, then they are cut one after the other, so the order does not matter. Where two rounded edges meet at a corner whose other edges stay sharp, the two fillets run into each other along their intersection curve (a crease). Where three rounded outside edges of three flat faces square to each other meet with one radius, the corner is one **sphere patch** tangent to all three fillets (untick **Corners** to get the creased corner instead); an edge must be at least twice the radius long where both its ends are such corners. The result line says how many edges were rounded and how the corners came out. Inside edges can be rounded together as well, but a result that does not close again is only reported (the line says it), so check it.

**Thicken into a solid** gives a surface a thickness: pick it, type the **thickness**, and tick **Other side** to grow it the other way. To grow it both ways, type a **second thickness** for the opposite side (0 keeps one side), or tick **Symmetric** to share the thickness equally, half on each side; Symmetric does not use the second thickness or Other side, so their boxes are hidden. Each offset face is fitted to the surface and measured against it (the result line gives the largest difference from the thickness, the worse of the two sides); walls follow every edge and every trim outline. If the surface curves tighter than the thickness on a side that grows, or another part of it lies closer than the offsets reach, it is refused, naming the surface and the place, and nothing changes.

## Bake a solid into the part

**Bake** (in the Surfaces toolbar), or **Bake into the part** in the **Solids** list, makes the solid a body of the part, the way an opened STL becomes one: choose the solid, whether it is **added** to the part, **cut** from it or **intersected** with it, and the tolerance (how far the triangles may be from the exact surfaces). It is one step of the part's Undo and appears in the feature list as an import named after the solid. The part keeps the triangles, so it opens and rebuilds without the surfaces; the exact solid stays in Surfaces, so you can bake it again after a change.

A body that is added keeps the colors of the solid's faces, and a hidden solid is added as a suppressed step (0.16, in the lab): see [Open a .3dm with exact surfaces](topic:nurbs-surfaces#open-a-3dm-with-exact-surfaces).


## Files

Export **STEP** (AP242) or **IGES** with the curves and surfaces exactly as they are (B-spline curves and surfaces, nothing turned into
triangles). Each surface is its own face, with its trim; a solid is written as one closed shell, each edge shared by its two faces as other CAD programs expect (the status line says how many solids went out that way). In IGES the same solid is one manifold solid B-rep (entity 186 over closed shell 514, faces 510, loops 508, one edge list 504 and one vertex list 502); a solid whose faces do not pair up edge for edge is written as separate faces, and the line says so. **Import…** reads such a solid back as a solid, from STEP and from IGES.

## Fair hull lines

**Fair** (in the Surfaces toolbar) measures every curve on its exact shape — inflections (where it changes from bending one way to the other), the largest curvature, curvature jumps at its knots and its roughness — and rebuilds the ones with an inflection or a jump with the fewest control points that stay within the tolerance you give and add no inflection. Draw the stations, waterlines and buttocks as curves, fair them, then **Loft** the hull through the stations and check it with **Zebra**. Unfair curves also appear in **Problems** with a **Fair this curve** fix. A line that is meant to change direction (an S-shaped section) keeps that one inflection. The hull's displacement, centers and righting arms come from the solid part: see the hydrostatics tool.

## Surfaces from a scan (reverse engineering)

Open the part that holds the scanned mesh (an opened STL or a baked body), choose **Surfaces** in the **Workspace** box, and in the **Scan** group choose **Fit surfaces to the scan**; the part's built mesh is the scan. The tool looks for **planes**, **cylinders**, **spheres** and **cones** (the exact surfaces a machined part is made of; each row shows the radius or half-angle it found), finds **fillets** (rounded edges and corners: a small cylinder or sphere that runs tangent into two or more other faces, shown with its radius and the faces it joins), **rim fillets** (a torus: the rounded edge where a flat face meets a cylinder or cone, shown with its radius and its ring radius) and **variable fillets** (a rounded edge whose radius changes along it, shown with the radius at each end), finds **tori anywhere** (a bent tube or a ring, whole or a part of one, at any angle, with or without straight legs; the row shows the tube radius and the ring radius), fits **one free-form patch** to a smooth, gently curved piece, and cuts every face to the outline of the part of the scan it came from, so holes and corners stay. Options: the **tolerance** (how far, in mm, a scan point may be from a plane or cylinder and still belong to it, and the target for a free-form patch), the **smallest piece** (a share of the surface area) and the **most faces**. The same scan and options always give the same faces.

The result is a table, one row per face: its kind, how many triangles it came from, and the error **measured from the scan to the face** (rms, the largest, and the share of points within the tolerance). The points measured are the scan's vertices and the middle of each triangle. The error is not measured the other way (face to scan), so a face that reaches beyond the scan would not show. The note under the table also says how much of the area was too small to fit. In the view, the scan points are colored by their **deviation map**: blue on the face, green halfway to the tolerance, red at the tolerance or more (untick **Show the deviation map** to hide it). Pieces that fold back on themselves (a closed tube fitted with free-form patches, for example) are listed as not fitted, never forced into one surface.

**Stitch the surfaces to a solid** sews every shown surface that is not in a solid into one closed solid. Scan faces meet only to within the scan's own error, so it tries the smallest join distance that closes (never more than the **stitch distance** you set) and refuses in words when the faces do not close. It never patches over a gap. A box with rounded edges stitches when its fillets were found as faces of their own; the join distance that closed is in the result. The solid then works with Union, Subtract, Intersect and **Bake into the part**.

What it does not do: a **torus** is looked for after planes, cylinders, spheres and cones and taken only when it explains clearly more of the scan, so a short or slight bend (under 20° round the ring, or too small a share of a large scan) can be missed or come out as another surface; an open tube stays open, so **Stitch** closes it only when its ends are capped; a **variable fillet** only along a fairly straight edge (its sections are cut square to one direction); elsewhere they come out as free-form patches when smooth enough and are left out otherwise; spheres, cones and fillets are found by random sampling, so a very small one (a few triangles) can be missed; the deviation map shows the distance from the scan to the faces, not the other way; very large scans (over 300,000 triangles) are refused here. Faces of a full-turn cylinder are cut around holes, with the seam put where no hole is. Check every face against your scan before relying on it.

For a whole part from a mesh in one step (fit, stitch, report, a STEP file and a part script), use {{ui:Mesh to solid}}: see [Open an STL, OBJ, PLY or 3MF](topic:open-meshes).

## Open a .3dm with exact surfaces

{{ui:Import…}} in the Surfaces panel takes a `.3dm` file as well as STEP, IGES and `.ccnurbs`. Opening a `.3dm` in the app also offers **With exact surfaces**. Either way the file's own geometry comes in, one Undo step:

- **Curves** (lines, arcs, circles, polylines, NURBS, joined curves) as NURBS curves with the same points.
- **Surfaces** (NURBS, planes, revolutions, sums, extrusions and their flat caps) as NURBS surfaces with the same points. Each face keeps its trim: the trim loops are fine polygons drawn on the exact surface, as every trim here is.
- **Solids**: a closed polysurface or capped extrusion whose faces sew closed comes in as a solid. STEP export writes it as a closed solid with its exact surfaces.
- Blocks are placed where the file puts them, and sizes are converted to millimeters.

Objects keep their names, and (0.16, in the lab) their colors, layers and hidden states:

- **Colors**: each curve, surface and solid shows in the color it had, its own or its layer's. A color taken from a material comes in as the object's own color (checked on one sample object only).
- **Layers**: the list groups the items by layer; a layer under another is named "Parent::Child". The eye beside a layer shows or hides what is on it and on the layers under it, and each solid has its own eye. A locked layer is not kept as locked.
- **Hidden objects**, and objects on a layer that is off, come in hidden rather than being left out. An object's own eye shows a hidden object; the layer's eye shows what a layer that is off hides. The parts of a block placed on such a layer are hidden one by one. A color too dark to see is drawn dark gray.
- **Bake into the part** with **Add to the part** gives the body the colors of the solid's faces (**Show the file's colors** in the Part panel turns them off). The body takes them as the file has them: a black face comes out black, although Surfaces draws it dark gray. If the solid is hidden, its step is added suppressed: unsuppress it in the history to bring the body in. A cut or an overlap works as before, whether the solid is hidden or not. A part has no layers.
- **.3dm…** writes the layers, colors and hidden states again. A solid is written as one object, with the layer and color of its first face that shows, and is hidden only when none of its faces does.
- A surface made by a Boolean, a fillet or **Thicken into a solid** keeps the color of what it was made from, and its layer unless that layer is off. It shows even if what it was made from was hidden.
- **STEP…** and **IGES…** include hidden objects, and the status line says how many.

The status line counts what came in and what did not. Mesh objects, points, SubD and notes are left out. A body whose faces do not sew closed (seen on some small, many-faced parts) stays as separate exact surfaces. Extrusions with slanted (mitered) ends come in with square ends. Placed blocks arrive as separate surfaces and curves. A body of more than 500 faces is not sewn into a solid. The panel holds at most 5,000 curves and surfaces; from a larger file only the first part comes in, and the status line says so.

## Open an IGES or STEP file with exact surfaces

{{ui:Import…}} reads an IGES or STEP file whole, with its planes, cylinders, cones, spheres, tori and B-spline faces, each with its trim, and the closed bodies as solids. When the panel's own IGES reader finds only analytic surfaces (it used to say the file holds no B-spline curve or surface), or refuses a STEP file, the conversion engine reads the file and the panel takes the result. Opening the file in the app offers **With exact surfaces** too. The status line counts the solids and faces and what was left out; trims are fine polygons on the exact surface. See [Open IGES or other CAD files](topic:open-other-cad-files).

## Unroll a surface flat

**Unroll flat** lays a cylinder, a cone or any ruled surface flat at true size: the flat piece to cut, with its outline and fold lines.

1. Choose **Unroll flat**, pick the surface and, if you like, curves lying on it (they are carried to the flat piece).
2. Set **Fold line spacing** (0 draws none) and press **Make**. The flat piece appears beside the surface, on the ground plane, as curves: the outline, the fold lines and the carried curves.
3. The card says the size of the piece, the area on the flat piece and on the surface, and the largest **stretch**: how far any edge had to change length. A cylinder or cone gives 0 %.

A surface curved both ways (a sphere patch) cannot lie flat without stretching: Unroll refuses and says by how much. Tick **Flatten a doubly curved surface approximately** to flatten it anyway; the stretch is reported and the piece is marked as an approximation. A surface that closes on itself (a whole cylinder) is cut along its seam, and the card says so. A trimmed surface unrolls to its trim outline, holes included.

**Save the flat piece** writes the outline, fold lines and carried curves at 1:1 in the document unit: **DXF** (layers CUT, FOLD and MARK), **SVG** (the unit is stated in the file) or **PDF, tiled**: pages of the chosen sheet with an overlap, a cross at each corner and the page label, to print and join; the page size is chosen beside the button.

**Wrap back onto the surface** carries curves drawn on the flat piece back onto the surface: pick the surface, then the curves. The card of the result gives the largest distance of the new curve from the surface. A closed curve made this way can be used with **Trim by a curve** to cut a hole.

Unroll makes no tabs; to unfold a whole body with tabs use **Unfold body** below. For a sheet metal part use the sheet metal tools instead.

## Control net

The **Control net** card shows the control points of a surface and the lines between them, drawn over the surface. Tick **Show the net of this surface** (or **Show all**) and it follows every edit. Lines along u and along v have two colours.

The card lists the degree along u and v, the number of control points each way and the knots. The net is that of the whole untrimmed surface, also where a trim cuts it away.

**Save as CSV** writes one line for each control point: row, column (both counted from 0), weight, x, y, z.

**Check control net** looks for three things, within the **Tolerance** you type (millimetres):

- **Doubled points**: two control points closer than the tolerance. They are ringed in the view. A whole edge row or column of the net that is one point is a pole, as at the tip of a cone: it is named but not counted as a fault.
- **Uneven creases**: a row or column whose turning angle against its two neighbours is more than 5 times the typical (lower quartile) angle of that direction and more than 2 degrees, and at least as sharp as its neighbours. It is drawn in a warning colour.
- **Spare knots**: a knot whose removal moves the surface by less than the tolerance, measured on a dense sample. Drawn as a dashed isocurve.

Click a line of a list to mark it in the view. **Remove spare knots** takes out every spare knot in one undo step and says how many went and the greatest movement, which is never above the tolerance. The surface changes by that much, so set the tolerance to what you can accept.

### Moving control points

(0.15, in the lab) With the net of a surface shown, click a control point in the view to pick it; **Shift** and a click adds a point, or drops one already picked. The card lists the picked points (row, column, x, y, z, weight) and the view shows three arrows.

- **Drag an arrow** (U, V or N) to move the picked points along it, or choose a **Direction** (U, V, N, X, Y or Z), type a **Distance (mm)** and click **Move**. A negative distance goes the other way.
- **U** and **V** follow the net: from the neighbouring point on one side to the neighbour on the other. **N** is the surface normal where the control point acts. **X**, **Y** and **Z** are the fixed axes. With several points picked, each moves in its own direction, read before anything moves. The arrows show the average.
- Points that lie on each other, as at the tip of a cone, move together. Weights do not change. A trim stays on the surface and follows it.
- The result line says how far the surface itself moved at most.
- One drag or one **Move** is one step of the panel's **Undo**.
- A face of a solid is refused: ungroup the solid first.
- Picking waits while a surface command is collecting its picks. Curves drawn on the surface earlier and surfaces that meet it are not rebuilt: check the continuity table afterwards.

### Kept moves

(0.16, in the lab) Each **Move** and each drag of an arrow is also kept on the surface, as a list in the **Control net** card, so it can be changed later.

- Type a new distance for a move: the surface is shaped again from the net it had before the first move, with every move made again in order.
- In PartCraft the distance box takes a formula with the parameters of the part, for example `=width/10`. When a parameter changes, the surface is shaped again and the features built on it, such as a Boundary fill, are built again. Curves and surfaces made from it in this panel are not. A part with such a formula opens only in this version of PartCraft or newer; without one, older versions open it and keep the shape.
- **Delete** takes one move out. **Bake in** keeps the shape and forgets the moves.
- Any other change to the shape, such as a rebuild, a knot inserted or the surface stitched into a solid, bakes the list in. Its formulas go with it; **Undo** (or **Redo**) in this panel brings the moves and their formulas back, as long as no parameter has changed since.
- A list holds at most 200 moves; after that the oldest becomes part of the starting net.

## Unfold a whole body

**Unfold body** (in the lab; in the Surfaces group) lays the whole body flat for paper, card or sheet: joined pieces with cut lines, fold lines, glue tabs and matching numbers. It reads the built part (PartCraft) or the selected mesh, or everything shown (ModelCraft), in millimeters. Nothing in the model is changed.

1. Press **Unfold body**. The pieces are drawn: black lines are cut, blue dashed lines are mountain folds, red dash-dot lines are valley folds, thin gray lines are the gentle bends of curved sides.
2. Click a fold line to cut there, or a cut edge to join there. Shift+click a cut edge to move its tabs to the other side. **Automatic cuts** forgets these choices.
3. Choose tabs on or off, their width and shape (trapezoid, triangle or square), edge numbers, and whether the bend lines go into the files.
4. Save **DXF** (layers CUT, FOLD, and MARK for the numbers; VALLEY and BEND when used), **SVG** or **PDF, tiled**, all at true size.

The summary gives the pieces, faces, folds and tabs, the size of the drawing and the largest stretch: how much a flat straight edge differs from the curved line on the body it stands for. A body curved both ways, such as a sphere, comes out as strips side by side (gores). Flat faces keep their exact size; curved ones are the flat strips of the body's mesh. Faces that would cover each other start a new piece, and the length of edge with no room for a tab is given so you can tape it. Bodies of more than 20,000 triangles are refused. The whole body is unfolded; picking single faces is not possible. For a walkthrough with pictures, see [Make a paper model of a part](topic:paper-model).

## Not built yet

Rounding edges that meet in a corner of curved faces or with different radii (a vertex blend), a fillet between faces that do not meet, an inside fillet that ends on a slanted or curved face, Booleans and fillets computed on the surfaces without triangles (here the solid engine works on triangles within the tolerance, and every point is then put back on the exact surfaces), a baked body that follows the surfaces when they change, trimming a surface by another surface outside a Boolean, filling holes with more than four sides.
