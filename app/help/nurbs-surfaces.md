---
title: Freeform surfaces (NURBS)
summary: Smooth curves and surfaces beside the part — loft, sweep, curve networks, four-edge patches, blends, trims — with G0, G1 and G2 continuity measured on the exact surfaces, solids with union, subtract and intersect baked into the part, zebra and curvature views, faces fitted to a scan with the error measured, and STEP or IGES files. Kept in the part file.
section: tasks
order: 94
keywords: unroll, flat pattern, develop, flatten, nurbs, scan, reverse engineering, fit, mesh to surface, point cloud, stl, trim, trimmed, hole, cut, solid, solids, boolean, union, subtract, intersect, difference, sew, closed, bake, freeform, free-form, surface, surfaces, b-spline, bspline, curve, spline, loft, sweep, rail, network, coons, patch, blend, match, continuity, g0, g1, g2, tangent, curvature, zebra, control points, knots, degree, step, iges, class a, hull, fairing, isocurve, isoparametric curve, curve on surface, extract curve, u, v, curve from edges, edge to curve, border, boundary curve, duplicate edge, copy edge, rebuild curve, tolerance, simplify curve, fewer control points, project curve, projection, pull curve, curve onto surface, wrap curve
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

### Rebuild a curve

Start **Rebuild curve**, pick the curve and choose how in **Rebuild**:

- **By count** gives the curve the number of **Control points** you type.
- **To a tolerance** (0.14, in the lab) finds the fewest control points that stay within the **Tolerance** (mm) of the curve as it is. The two ends stay where they are and leave in the same direction, and a sharp corner stays a corner. If no smaller curve stays that close, nothing changes and the panel says so.

Either way the result line says how many control points the curve now has, how many it had, and the greatest distance from the curve as it was. The distance is measured at closely spaced places along both curves, with the worst places searched again.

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

### Pull out an isocurve

**Isocurve** (in the Surfaces group) keeps the curve of a surface at a place you type as a curve of its own. Use it as a rail or a section for another command, or to measure along the surface. Pick the surface, choose the options and press Run.

- **Direction**: **Along u** gives a curve that runs in the u direction, **Along v** one that runs in the v direction, **Both** makes the two sets.
- **Where (0 to 1)**: the share of the surface's own range in the other direction (0.5 is half way). It is used when **How many** is 1; outside 0 to 1 it is refused in words and nothing is made.
- **How many** (1 to 64): with more than one, the curves are spread evenly. **Include the edges** on puts the first and last on the two edges; off leaves the edges out.

The curves are exact (no points are fitted) and each is a free curve in the list: every curve command accepts it. The curve does not follow the surface when the surface changes later. On a trimmed surface the curve runs over the whole surface under the trim, and the panel says so. A face of a solid is allowed; the solid does not change. Undo removes all the curves of one run.

Not built: a curve tied to the surface, a click on the surface to say where, isocurves in a PartCraft sketch, a curve cut to the trim.

## Trim a surface

The **Trim** group cuts a surface without changing its shape: the surface keeps all its control points, and only the part inside the outline is shown, counted and written. **Trim to a rectangle** and **Trim with a circle** work on a share (0 to 1) of the surface in each direction, so they need no picking in the view; **Trim by a curve** takes a closed curve that lies on the surface (it is projected into the surface, and refused in words when it is open or more than the tolerance away). Tick **Cut a hole** to remove the inside of the outline; leave it off to keep only the inside. A surface can have one kept outline and any number of holes; an outline that crosses another is refused. **Remove the trim** shows the whole surface again. The panel's Undo takes a trim back like any other step.

STEP carries the trim as the face's bounds and IGES as a trimmed surface (entity 144); both read it back.

## Put a curve onto a surface

**Project curve onto surface** throws a curve onto a surface along a direction (X, Y, Z or their opposites, the way the view looks, or three typed numbers) and keeps what lands as a new curve named "Curve on Surface". **Pull curve onto surface** moves every point of the curve to the nearest point of the surface instead, so it does not need a direction. Both leave the curve and the surface as they were.

Pick a curve, then a surface; more curves or surfaces may follow, and every curve is put onto every surface. A curve that only partly lands on the surface gives an open piece that ends on the surface's border; a curve that lands in several places (or on the near and far side of a closed surface) gives one piece for each. Without **Both senses** only the nearest hit in the chosen direction counts; with it every hit along the line counts, in both senses. A part of the surface that was cut away by a trim takes no curve. Where the direction runs along the surface the place is ill-conditioned: the piece stops there and the card says so. The card shows how many pieces were made and the greatest measured distance of the new curves from the surface; a curve that does not reach the surface adds nothing and says so. The new curves can be used like any other: **Trim by a curve**, **Loft**, **Sweep**.

Not built: projecting onto faces of a solid outside the Surfaces workspace, a projected curve that follows later changes, curves in space as sketches. Untested: surfaces with a pole, more than 100 surfaces at once, a curve that runs along the direction.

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

**Radius at points and constant width** (0.14, in the lab). Under the radius box, **Size** chooses how the round is sized: **Radius** (as before), **Radius at points** or **Constant width**. For points, a list gives rows of a place along the edge in percent (from the edge's first end) and the radius there; **Add a point** puts a new one in the widest gap and the cross removes one. The ends use the **Radius** and **Radius at the end** boxes; the round passes through every typed radius, and the points are drawn on the edge in the view. **Smooth** joins the radii with a curve that never swells past the larger of two neighbours or shrinks below the smaller, **Straight** joins them with straight runs. A radius of 0 is allowed only at 0 % or 100 %: the round then tapers out, and its stations stop a small distance short of that end (8 % of the edge) rather than build a section of no size. A radius of 0 anywhere else, points out of order and two at one place are refused. **Constant width** keeps the chord between the two touch lines at the typed width: at each station the ball radius is solved from that station's own touch points and normals (flat or curved faces), starting from the previous station; if no radius fits, the faces are named and nothing changes. The result line gives the radius measured on the built round at each point, or the smallest and largest chord for a width. Points and width exclude each other and the second distance, and are built for the circular section only. On several rounded edges they apply to every picked edge, and are refused on an edge that ends in a rounded corner. A closed edge (all the way round) is refused. The typed points are not kept with the file, only the round they made. Not checked: very short edges with a taper (the stations may then be too small to cut), faces that curve sharply across the edge, a width close to the most the faces allow.

**Fillet several edges** rounds many edges in one step: pick the two faces of the first edge, then the two faces of the next, and so on (a face may be in several pairs, for example the top face of a box in four of them); all edges get the radius you type. Each rounding is worked out on the solid as it was, then they are cut one after the other, so the order does not matter. Where two rounded edges meet at a corner whose other edges stay sharp, the two fillets run into each other along their intersection curve (a crease). Where three rounded outside edges of three flat faces square to each other meet with one radius, the corner is one **sphere patch** tangent to all three fillets (untick **Corners** to get the creased corner instead); an edge must be at least twice the radius long where both its ends are such corners. The result line says how many edges were rounded and how the corners came out. Inside edges can be rounded together as well, but a result that does not close again is only reported (the line says it), so check it.

**Thicken into a solid** gives a surface a thickness: pick it, type the **thickness**, and tick **Other side** to grow it the other way. The offset face is fitted to the surface and measured against it (the result line gives the largest difference from the thickness); walls follow every edge and every trim outline. If the surface curves tighter than the thickness on that side, or another part of it lies closer than the thickness, it is refused, naming the surface and the place, and nothing changes.

## Bake a solid into the part

**Bake** (in the Surfaces toolbar), or **Bake into the part** in the **Solids** list, makes the solid a body of the part, the way an opened STL becomes one: choose the solid, whether it is **added** to the part, **cut** from it or **intersected** with it, and the tolerance (how far the triangles may be from the exact surfaces). It is one step of the part's Undo and appears in the feature list as an import named after the solid. The part keeps the triangles, so it opens and rebuilds without the surfaces; the exact solid stays in Surfaces, so you can bake it again after a change.


## Files

Export **STEP** (AP242) or **IGES** with the curves and surfaces exactly as they are (B-spline curves and surfaces, nothing turned into
triangles). Each surface is its own face, with its trim; a solid is written as one closed shell, each edge shared by its two faces as other CAD programs expect (the status line says how many solids went out that way). In IGES the same solid is one manifold solid B-rep (entity 186 over closed shell 514, faces 510, loops 508, one edge list 504 and one vertex list 502); a solid whose faces do not pair up edge for edge is written as separate faces, and the line says so. **Import…** reads such a solid back as a solid, from STEP and from IGES.

## Fair hull lines

**Fair** (in the Surfaces toolbar) measures every curve on its exact shape — inflections (where it changes from bending one way to the other), the largest curvature, curvature jumps at its knots and its roughness — and rebuilds the ones with an inflection or a jump with the fewest control points that stay within the tolerance you give and add no inflection. Draw the stations, waterlines and buttocks as curves, fair them, then **Loft** the hull through the stations and check it with **Zebra**. Unfair curves also appear in **Problems** with a **Fair this curve** fix. A line that is meant to change direction (an S-shaped section) keeps that one inflection. The hull's displacement, centers and righting arms come from the solid part: see the hydrostatics tool.

## Surfaces from a scan (reverse engineering)

Open the part that holds the scanned mesh (an opened STL or a baked body), choose **Surfaces** in the **Workspace** box, and in the **Scan** group choose **Fit surfaces to the scan**; the part's built mesh is the scan. The tool looks for **planes**, **cylinders**, **spheres** and **cones** (the exact surfaces a machined part is made of; each row shows the radius or half-angle it found), finds **fillets** (rounded edges and corners: a small cylinder or sphere that runs tangent into two or more other faces, shown with its radius and the faces it joins), **rim fillets** (a torus: the rounded edge where a flat face meets a cylinder or cone, shown with its radius and its ring radius) and **variable fillets** (a rounded edge whose radius changes along it, shown with the radius at each end), fits **one free-form patch** to a smooth, gently curved piece, and cuts every face to the outline of the part of the scan it came from, so holes and corners stay. Options: the **tolerance** (how far, in mm, a scan point may be from a plane or cylinder and still belong to it, and the target for a free-form patch), the **smallest piece** (a share of the surface area) and the **most faces**. The same scan and options always give the same faces.

The result is a table, one row per face: its kind, how many triangles it came from, and the error **measured from the scan to the face** (rms, the largest, and the share of points within the tolerance). The points measured are the scan's vertices and the middle of each triangle. The error is not measured the other way (face to scan), so a face that reaches beyond the scan would not show. The note under the table also says how much of the area was too small to fit. In the view, the scan points are colored by their **deviation map**: blue on the face, green halfway to the tolerance, red at the tolerance or more (untick **Show the deviation map** to hide it). Pieces that fold back on themselves (a closed tube fitted with free-form patches, for example) are listed as not fitted, never forced into one surface.

**Stitch the surfaces to a solid** sews every shown surface that is not in a solid into one closed solid. Scan faces meet only to within the scan's own error, so it tries the smallest join distance that closes (never more than the **stitch distance** you set) and refuses in words when the faces do not close. It never patches over a gap. A box with rounded edges stitches when its fillets were found as faces of their own; the join distance that closed is in the result. The solid then works with Union, Subtract, Intersect and **Bake into the part**.

What it does not do: a **rim fillet** (a torus) is looked for only around the axis of a cylinder or cone already found, and a **variable fillet** only along a fairly straight edge (its sections are cut square to one direction); elsewhere they come out as free-form patches when smooth enough and are left out otherwise; spheres, cones and fillets are found by random sampling, so a very small one (a few triangles) can be missed; the deviation map shows the distance from the scan to the faces, not the other way; very large scans (over 300,000 triangles) are refused here. Faces of a full-turn cylinder are cut around holes, with the seam put where no hole is. Check every face against your scan before relying on it.

## Unroll a surface flat

**Unroll flat** lays a cylinder, a cone or any ruled surface flat at true size: the flat piece to cut, with its outline and fold lines.

1. Choose **Unroll flat**, pick the surface and, if you like, curves lying on it (they are carried to the flat piece).
2. Set **Fold line spacing** (0 draws none) and press **Make**. The flat piece appears beside the surface, on the ground plane, as curves: the outline, the fold lines and the carried curves.
3. The card says the size of the piece, the area on the flat piece and on the surface, and the largest **stretch**: how far any edge had to change length. A cylinder or cone gives 0 %.

A surface curved both ways (a sphere patch) cannot lie flat without stretching: Unroll refuses and says by how much. Tick **Flatten a doubly curved surface approximately** to flatten it anyway; the stretch is reported and the piece is marked as an approximation. A surface that closes on itself (a whole cylinder) is cut along its seam, and the card says so. A trimmed surface unrolls to its trim outline, holes included.

**Save the flat piece** writes the outline, fold lines and carried curves at 1:1 in the document unit: **DXF** (layers CUT, FOLD and MARK), **SVG** (the unit is stated in the file) or **PDF, tiled**: pages of the chosen sheet with an overlap, a cross at each corner and the page label, to print and join; the page size is chosen beside the button.

**Wrap back onto the surface** carries curves drawn on the flat piece back onto the surface: pick the surface, then the curves. The card of the result gives the largest distance of the new curve from the surface. A closed curve made this way can be used with **Trim by a curve** to cut a hole.

Not built: seam allowances and tabs, and a closed body unfolded into joined pieces. For a sheet metal part use the sheet metal tools instead.

## Control net

The **Control net** card shows the control points of a surface and the lines between them, drawn over the surface. Tick **Show the net of this surface** (or **Show all**) and it follows every edit. Lines along u and along v have two colours.

The card lists the degree along u and v, the number of control points each way and the knots. The net is that of the whole untrimmed surface, also where a trim cuts it away.

**Save as CSV** writes one line for each control point: row, column (both counted from 0), weight, x, y, z.

**Check control net** looks for three things, within the **Tolerance** you type (millimetres):

- **Doubled points**: two control points closer than the tolerance. They are ringed in the view. A whole edge row or column of the net that is one point is a pole, as at the tip of a cone: it is named but not counted as a fault.
- **Uneven creases**: a row or column whose turning angle against its two neighbours is more than 5 times the typical (lower quartile) angle of that direction and more than 2 degrees, and at least as sharp as its neighbours. It is drawn in a warning colour.
- **Spare knots**: a knot whose removal moves the surface by less than the tolerance, measured on a dense sample. Drawn as a dashed isocurve.

Click a line of a list to mark it in the view. **Remove spare knots** takes out every spare knot in one undo step and says how many went and the greatest movement, which is never above the tolerance. The surface changes by that much, so set the tolerance to what you can accept.

Not built: dragging the control points of a surface.

## Not built yet

Rounding edges that meet in a corner of curved faces or with different radii (a vertex blend), a fillet between faces that do not meet, an inside fillet that ends on a slanted or curved face, Booleans and fillets computed on the surfaces without triangles (here the solid engine works on triangles within the tolerance, and every point is then put back on the exact surfaces), a baked body that follows the surfaces when they change, trimming a surface by another surface outside a Boolean, filling holes with more than four sides, projecting curves onto surfaces.
