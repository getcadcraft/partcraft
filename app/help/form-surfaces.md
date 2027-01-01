---
title: Freeform shapes with Form, and surface features
summary: Push and pull a smooth control cage in the Form workspace, crease edges, use symmetry and finish it into a solid or a surface of the part, then thicken it to one side or shell it to a wall thickness. With an exact kernel, also patch, loft, stitch, offset, extend and trim surfaces.
section: tasks
order: 92
keywords: form, from edges, close an opening, replace face, form fill, freeform, t-spline, subdivision, catmull-clark, cage, quadball, crease, symmetry, mirror plane, circular symmetry, radial, sectors, zebra, curvature, surface, patch, fill, loft surface, stitch, sew, thicken, offset surface, extend, trim
---

:::note
**A finished form is built from flat triangles.** {{ui:Finish}} adds the form to the part with the default kernel: its smooth surface as many small flat facets. {{ui:Thicken}} and {{ui:Shell}} work on it. Exact B-spline surfaces, {{ui:Check}} and the other surface features (Patch, Loft surface, Stitch, Offset surface, Extend surface, Trim surface) still need an exact geometry kernel: see [What is not built yet](topic:not-built-yet). Surfaces of the Surfaces workspace can be sewn today with [Stitch surfaces](topic:nurbs-surfaces).
:::

The **Form** workspace makes organic shapes. You edit a **cage**, a coarse mesh of corners, edges and faces. The shape is the smooth surface the cage controls (its Catmull–Clark limit surface), so moving one corner bends the surface gently around it. When it looks right, **Finish** adds it to the part history as a *Form* feature. You can then drill and cut it, join it to other features, pattern and mirror it, thicken or shell it, and export it.

Choose **Form** in the **Workspace** list at the left of the toolbar.

## Start a cage

1. Set **Size** and **Divisions** in the right panel. Divisions is how many faces each side gets.
2. Click {{ui:Box}}, {{ui:Quadball}} or {{ui:Plane}} in the toolbar. The panel also has **Cylinder**, **Torus** and **Faces by clicks**.

- A **quadball** is a box cage fitted so its corner points lie on a sphere. Between those points the surface sits a little inside the sphere: about 0.4 % less volume with 2 divisions.
- A **plane** is open, so it becomes a surface body (see "Surface features in Design" below).
- **Faces by clicks**: click 4 points on the top (ground) plane or on corners of the cage to make one face. Faces that share corners join up. Press {{key:Enter}} after 3 points for a triangle, or {{key:Esc}} to stop.

Your unfinished cage is saved with the part file, so you can close the file and carry on later.

### From an outline

Start a cage from a closed shape you already have, pulled up to a height.

1. With no cage open, click **From an outline** in the right panel, beside **Faces by clicks**.
2. Choose the outline. Click inside a closed sketch outline, or on a flat face of a body to take its rim, or click the edges of a loop one by one until it closes. A single circular edge is already a loop.
3. Set **Height** (a negative height goes the other way), **Layers** (rings of faces up the height), **Points around**, **Closed ends** and **Sharp corners**. The preview follows.
4. Click **OK** or press {{key:Enter}}. {{key:Esc}} leaves without making a cage.

- Points around becomes an even number, at least 4, at least the number of corners, and at most 128. Every corner of the outline stays a cage point.
- Smooth display rounds a cage, so the body does not follow the outline exactly: outward corners are pulled in and inner corners are filled out. A straight wall can stay on the outline between points that lie along it. **Sharp corners** creases the upright edges at the corners and both end rims, so a straight-sided outline keeps its shape.
- Ends are filled with four-sided faces where the shape allows, with a few triangles where it does not. A small round or convex outline gets one face at each end.
- Holes are ignored: only the outer outline is used. An open or self-crossing outline is refused.
- The cage is a copy: changing the sketch or the body later does not change it.
- Not built: following the sketch afterwards, holes through the cage, an open (unclosed) profile pulled into a sheet, a draft angle, and outlines that are not flat.

## A form on the part: close an opening or reshape a face

**From edges** starts a cage on a loop of a body, so the sheet fits the part exactly and follows it. Use it to close the mouth of a hole or pocket, or to give a face a free shape ([a curved face](topic:form-surfaces#from-a-curved-face) keeps its own shape as the start). For a worked example with pictures, see [A crowned top on a block](topic:form-fill-walkthrough).

1. Click **From edges** in the right panel, beside **From an outline**.
2. Pick the loop. Click the edges of one closed loop, or click a face to take its outline. A round mouth is one edge. The panel shows how many sides you have as you pick.
3. A loop needs **3 to 8 sides**. A side is one edge, or a chain of edges that meet smoothly; a smooth closed line, such as a circle, is split into four.
4. Set **Points along each side** (1 to 6 between the corners; on a curved face up to 12, see below). A four-sided loop takes one number for sides 1 and 3 and one for sides 2 and 4; any other loop takes the same number on every side.
5. Choose **Mode**:
   - **Replace the faces inside the loop**: the sheet takes their place and the part stays one closed solid. Around a pocket or a hole that means its walls and floor, so it becomes material. The faces to be taken away are highlighted. For picked edges the smaller side is chosen; click a face on the other side, or {{ui:Take the other side}}, to change it.
   - **Sheet only**: the sheet is a surface body of its own. {{ui:Thicken}} takes it.
6. Click **Make the cage**, shape the inside points, then {{ui:Finish}}. The history gets a **Form fill** step.

- **The border is held.** Its points lie on the loop. Moving, deleting or adding a border point is refused. A soft drag moves the inside points and leaves the border.
- **The rim lies on the edges.** The smooth surface of a cage passes near a curved edge, not through it; the finished sheet's rim is brought onto the edges. The step's panel shows how far off it was before. More points along a side bring the shape closer to what the cage shows.
- **It follows the part.** After a change to an earlier step, the border is laid on the new edges at the same shares of their length, and the inside points keep their offsets from the flat sheet, so a longer part carries the shape with it.
- **Edit in Form** opens the cage again with the border held. Every edit is one Undo.
- **The rim of a surface body** (an open form) can be picked instead: the panel has a button for each one. The sheet is joined to it, and the two together must close into a solid.
- A step shows red with the reason, and passes on the body unchanged, when an edge or face of the loop is gone, the loop no longer has the same number of sides, or the sheet passes through the part.
- Refused in words: fewer than 3 or more than 8 sides, edges that do not close or make more than one loop, a face with holes in it, and a loop that does not cut the skin of the body in two (the mouth of a hole that goes right through).
- A body without edges between faces, such as an opened mesh with a single face, cannot be picked.
- The border matches the edges in position. The sheet does not meet the faces around it tangentially.
- The step is built by the default kernel. With the Exact Solids add-on on, a part that was exact asks before it becomes triangles.

## From a curved face

In the lab. Click **From edges** and then click one face that is not flat, such as a fillet, a cone, a rounded cap or a half pipe. The cage starts in the face's own shape.

1. The panel says how many sides the outline has and **the largest distance left**, in millimeters, between the form and the face. The border needs 3 to 8 sides; a round rim is split into four.
2. PartCraft adds points along the sides until the distance is 0.05 mm or less, up to 12 points a side. Change **Points along sides** yourself to choose: more points follow the face more closely.
3. Click **Make the cage** and shape the inside points. The border points are held. They can lie a little off the edges, as control points do; the finished surface's rim lies on the edges.

- **It follows the face.** When a step before it changes the face, a radius for example, the form is fitted to the new face again and your shaping is carried onto it, point by point, along the surface. If the face is gone, the step shows red and keeps its shape.
- **After a large change, check the fit.** The cage keeps the same points it started with, so after a much larger radius, for example, the form can lie farther from the face than the distance shown when you made it. For a closer fit, make the cage again with more points.
- **Refused:** a face that goes all the way round, such as a whole cylinder, ball or ring, or one with a hole in it. A form sheet needs a face with one outer border.
- The distance is measured inside the rim; along the rim the sheet lies on the body's own edges.
- A file with such a form asks for this PartCraft version or newer.

## Pick and move

- Click a corner, an edge or a face of the cage. {{key:Shift}}+click adds or drops items. {{key:Esc}} clears the selection.
- A gizmo appears at the middle of the selection. Drag an arrow to move along it, or a square to move in that plane. Press {{key:W}} to move, {{key:E}} to rotate and {{key:R}} to scale, or use the buttons in the panel. {{key:T}} ({{ui:All (T)}}) shows all three at once: drag an arrow to move, a ring to turn, or a box to scale, each as one undo step. {{ui:Gizmo}} in the toolbar steps through them.
- **Soft falloff** (mm) also pulls the corners within that distance, fading smoothly to nothing at the edge of that distance.
- Every drag is one undo step: {{key:Ctrl+Z}} and {{key:Ctrl+Y}} work as usual.

## Change the cage

The **Modify** buttons in the panel work on the selection:

| Button | What it does |
|---|---|
| {{ui:Extrude}} | Picked faces move out by **Extrude distance**, along their normals, with new side faces. Picked open edges grow new faces outward. |
| {{ui:Edge loop}} / Insert edge loop | Splits the ring of four-sided faces that crosses the picked edge. Pick an edge, press the tool, then place the loop (see below). Press {{key:Enter}} at once to cut halfway. More loops give tighter curves. |
| Insert point | Adds a corner in the middle of the picked edge. |
| Subdivide | Splits each picked face into four-sided faces around its middle. |
| Bridge | Joins two picked faces, or two openings (pick one open edge on each), with a tube of faces. A panel opens first (see "Set a bridge"). |
| Fill hole | Closes the opening through the picked open edge with one face. |
| Weld | Merges the picked corners into one, at their middle. |
| Flatten | Moves the picked corners onto the plane that fits them best. |
| Delete | Removes the picked faces, edges (two faces merge) or corners. |

### Set a bridge

The tube is shown while you set it in the right panel, and nothing changes until you join it.

- **Segments**: how many rows of faces run along the tube.
- **Twist**: turns which point of one opening meets which point of the other, one point at a time. At 0 they are paired the shortest way. With symmetry on, that is the shortest way whose joins do not run in the mirror, and a Twist that would put a face of the tube in the mirror is refused.
- **Blend**: how far the tube leaves each opening straight on, square to it, before it curves across. Between two sides of a body that face well apart, such as the top of a box and its bottom or its side, it leaves inwards and runs through the body. With symmetry on it keeps to its own side of the mirror. It needs two segments or more.
- The two openings may have different numbers of edges. The tube then has triangles to make up the difference, spread evenly round it.
- With symmetry on, two openings on the mirror (a hole across it, or a face with an edge on it) are not paired the shortest way: they are joined half to half, from the mirror back to it, and the mirror makes the other half. **Twist** must then be 0. A hole across the mirror needs its partner on the mirror too.
- With **Circular** symmetry the tube is made between the two openings you picked and copied to every sector, turned over where the sectors are mirrored. Joining half to half, as above, is for a mirror plane only. A bridge is refused where the tubes of two sectors would lie against each other or touch at a point between the openings. The flat ends of two cylinders, which the sectors cut into wedges, are one example: delete the two ends first, then bridge the two openings.

Press {{ui:Bridge}} or {{key:Enter}} to join, or {{key:Esc}} to leave.

### Pull the cage onto a body

**Pull onto the part** in the panel moves cage points so that the smooth surface lies on a body of the part: start a cage around a shape (an opened mesh file, for example), then press {{ui:Pull}}.

- With nothing picked every cage point moves. With corners, edges or faces picked only their points move, and the others stay.
- Each point moves until the point of the smooth surface above it touches the nearest body. Hidden bodies are not used, and while a Form is opened again its own body is not used.
- **Gap** (mm) leaves the surface that far off the body. A negative gap puts it that far inside.
- **No farther than** (mm) leaves alone every point that starts farther than this from where it would land. An empty box means no limit.
- With symmetry on, one side is pulled and the other side follows it; points on the mirror plane stay on the plane.
- One {{key:Ctrl+Z}} takes a Pull back. The status line says how many points moved and the largest distance left.

Only the surface points above the cage points are placed on the body. Between them the surface keeps the smooth shape of the cage, so it can dip into the body or stand off it; a finer cage follows more closely. Not built here: keeping the whole surface outside a body, and pulling onto a picked face only. To match the edges of a body, start with **From edges** (the border then lies on the edges and follows them; a tangent meeting is not built).

### Interpolate: make the surface pass through the points

The smooth surface normally runs inside the cage and misses its points. **Interpolate** in the panel, beside {{ui:Pull}}, moves the cage points so that the smooth surface passes through the places where those points were. Put the points where you want the surface to go, then press **Interpolate**.

- With nothing picked every cage point moves. With corners, edges or faces picked only their points move, so that the surface passes through their old places. The points that were not picked stay, but the surface beside them shifts, because it follows the points round it.
- The status line and the panel say how far off the surface is at most. One {{key:Ctrl+Z}} takes it back.
- Expect the cage to end up well outside the surface, and to swing widely where one point stands far out from its neighbors.
- Creases, point weights and symmetry are kept. A sharp vertex and a border held by **From edges** stay where they are.
- Some cages have no exact answer, for example a box with one face on each side and one corner pulled out. The cage is then moved to the nearest fit and the message gives the distance left. To get closer, undo, add loops or subdivide, and press it again.
- Press it once. A second press takes the new cage points as the places to pass through, so the shape grows again.
- Only the places of the cage points are met. Between them the surface keeps the smooth shape of the cage.

## Sharp edges, symmetry and display

- {{ui:Crease}} makes the picked edges sharp. **Crease weight** 10 is fully sharp. A smaller weight stays sharp for that many refinement steps and then softens, which gives a tight round instead of a hard fold. **Uncrease** makes them smooth again. **Sharp vertex** pins a corner so the surface passes through it with a point.
- **Point weight** makes a cage point pull the smooth surface harder or softer. Pick one or more cage points, type a number from 0.1 to 10 and press **Set**. 1 is normal. Above 1 the surface bulges toward the point; below 1 it flattens there. A weight counts **next to the weights of the points around it**, so giving every point the same weight changes nothing. With one point picked the box shows its weight, and weighted points are drawn in their own colour. A **Sharp vertex** stays where it is; its weight still acts on the surface round it. Mirrored and circular points get the same weight, and loops, subdivide, extrude, bridge and weld keep the weights (a new point between two takes their average). One {{key:Ctrl+Z}} takes a weight back. **Finish** and **Check exact** make exact rational B-spline patches. A part with a weighted cage needs this version of PartCraft or later to open.
- **Symmetry** mirrors the cage about a plane. It cuts the cage on the plane, keeps the side the plane faces, mirrors it and joins the two halves. After that, an edit on either side happens on both. Corners on the mirror plane stay on it. **Off** leaves the cage as it is. Pick the plane in the **Symmetry** list in the right panel:
  - **Mirror across X, Y or Z = 0**.
  - **About** a reference plane of the part. Make the plane in Design first. When you move or turn it, the kept half stays where it is and the mirrored half follows. If the plane reaches into the kept half, the mirror stays where it was and the panel says so. A finished form follows the plane too. If you delete the plane, the mirror stays where it was.
  - **A flat face**: click a flat face of the body or of the cage. The plane is taken once; it does not follow the face later.
  - **Three picked cage points**: {{key:Shift}}+click three corners, then choose it.
  - **A typed point and direction**: type a point on the plane and the direction square to it, then click **Mirror about this plane**.
  - Tick **Keep the other side** before choosing, to keep the side behind the plane.
  - A face of the cage that the plane crosses is split there, so it can end up with three or five corners. A corner very close to the plane is moved onto it. A plane that does not reach the cage is refused. A cage has one mirror plane at a time.
  - A part with a form mirrored about a reference plane, or about any plane other than X, Y or Z, needs this version of PartCraft or later to open.
- **Circular symmetry** keeps the cage the same in every sector round an axis, so a knob with five lobes or a vase with ribs stays even. Choose **Circular** in the **Symmetry** list, then set:
  - **Axis**: the X, Y or Z axis, a reference axis of the part, two picked cage points ({{key:Shift}}+click them first), or a typed point and direction. A Box, Sphere, Cylinder or Torus you start here stands round the Y axis.
  - **Sectors**: 2 to 64.
  - **Mirror inside each sector**, for a shape that also reads the same both ways round.
  - Click **Make it circular**. The part of the cage in the first sector (half a sector with the mirror) is cut out, copied round and joined, so the shape can change. Without the mirror, the far side of the sector takes the points of the near side. If the copies do not meet, or nothing of the cage is in the sector, it says so and nothing changes.
  - After that, work in any sector. A point dragged, a face pulled out, a loop, a crease, a delete, a weld, a bridge or a fill happens in all of them, and one {{key:Ctrl+Z}} takes all of it back. A loop that runs over an end cap crosses into the next sector, and its copies are added too.
  - A point on the axis moves along the axis only. A point on the border between two sectors has its twin on the other border. With the mirror, a point on a mirror line stays on it.
  - An edit that cannot be the same in every sector is refused, for example one that would make a face across the axis or a sector border.
  - **Changing Sectors changes the shape**: the first sector is stretched or squeezed to the new angle and copied round again.
  - With a reference axis, the whole cage moves when that axis moves. If you delete the axis, the cage stays where it was.
  - **Off** leaves the whole cage as it is, and edits are single again.
  - A part with a circular cage needs this version of PartCraft or later to open.
- **Placing an edge loop.** With one edge picked, {{ui:Edge loop}} shows the line the loop would follow over the cage and puts a dot at the end of the edge the distance is measured from. Move the pointer along the picked edge and the line slides with it; near the middle it snaps there, and it never gets closer than 2 % to an end. The box in the panel shows the distance in the part's unit. Click to cut where the line is, or type a number and press {{key:Enter}}: a plain number is a distance from the marked end, and a number with **%** (for example `25%`) is a share of the edge. A distance as long as the edge, or longer, is refused in words. {{key:Esc}} leaves the step and nothing is cut. The loop sits at the same share of every edge it crosses, not at the same distance, so on a ring of different edge lengths only the picked edge gets the typed distance. A ring stops at a face that is not four-sided; the line is drawn only as far as the cut will go. With symmetry on, the loop is made on both sides.
- {{ui:Display}} switches between **Smooth** (the surface the feature will be) and **Box** (the cage faces themselves).
- **Analysis**: **Zebra stripes** reflect a striped light from the current view. They bend smoothly across a smooth surface and break at a crease. **Mean curvature** shades convex areas red, concave areas blue and flat areas white. It is measured on the displayed mesh with the cotangent formula, so it is a guide, not a measurement.

## Check and finish

- **Check exact** converts the cage in the exact kernel without changing your part. It reports how many B-spline patches the cage makes, how many are exact, and whether the result is a closed, valid solid and its volume.
- {{ui:Finish}} adds a *Form* feature to the history, or updates the form you were editing, and takes you back to Design. A closed cage becomes a solid. Its **Operation** in the Design panel can be New body, Join, Cut or Intersect. An open cage becomes a surface body.
- To change a form later, select it in the history and click **Edit in Form**.
- While a form is edited, new or reopened, only what is in the way is hidden: the form's own earlier faces, and every other solid that stands between you and the cage. The body the form belongs to stays. It is found again when the view stops moving. The button beside {{ui:Finish}} changes this: **Hiding what is in the way** (the start), **Showing all**, **Part hidden**. It only changes the view: nothing is saved and there is no Undo step, and finishing, cancelling or leaving the workspace shows everything again.
- **Discard** throws the cage away without touching the history. When you are editing a form that was already finished, the button reads **Cancel**: it asks only if you changed the cage, and then the part is exactly as it was (the same solid, no history step, the file not marked as changed).
- {{ui:Cancel}} on the toolbar, beside {{ui:Finish}}, does the same without opening the panel: for a form you opened again it is the panel's **Cancel**, for a new form it is **Discard**, with the same question first.
- While a form is being edited, a bar over the view says **New** or **Reopened** and gives the form's name. A new form's name is the one {{ui:Finish}} will give it.
- In a ribbon layout the form tools are also on a **Form** tab, which comes to the front in the Form workspace. The **Studies** tab keeps them too. On these tabs the two buttons read {{ui:Finish the form}} and {{ui:Cancel the form}}.
- {{key:Esc}} does not cancel a form: it only stops a tool or clears the selection.

## Open a Form again

Double-click any face a form made in Design, or select the form and click **Edit in Form**: the Form workspace opens with that cage. Change it and click {{ui:Finish}} to update the same form feature (no second one), or click **Cancel** (in the panel or on the toolbar) to leave it as it was. The bar over the view says **Reopened** and names the form you are changing. Features built on the form, such as a fillet on one of its edges, are rebuilt when you finish. A double-click on a face of any other feature does what it always did.

## What is exact and what is approximated

Each four-sided face of the cage, refined when needed, becomes one bicubic B-spline patch.

- Where every corner of a face is *regular* (four edges meet inside the surface, or three on an open edge or along a crease), the patch is **exactly** the subdivision surface. The tests check this to 1e-9 mm.
- Around an **extraordinary point** (three, five or more edges meeting, a corner of a three- or five-sided face, or the end of a crease) there is no exact polynomial patch. There the patch takes the exact point and tangent plane at that corner and the neighbors' edge curves, so the patches still meet with no gap. Tangent continuity across the edges that meet at the point is approximate. The Form panel and the feature's panel give the largest angle, typically under 2°. A higher **Level** in the feature's panel makes these patches smaller and closer.
- Sharp creases are real edges of the solid, so you can fillet them.
- Each patch is its own face, so a form has many faces and lines are drawn between them.

## The finished form

A closed cage becomes a solid body. An open cage becomes a **surface body**, drawn see-through in blue; it has no volume and is not exported until you thicken it.

- The body is the smooth surface you saw, with its creases, sharp points, point weights and symmetry. The **Level** in the feature's panel sets how fine the facets are: **Auto** is the fineness the Form workspace draws with; a higher level follows the surface more closely and makes later steps slower.
- Each face of the cage is one face of the body, so a later step that uses it finds it again after you edit the form.
- A cage whose surface passes through itself is refused: the step shows red, says where, and marks the place in the view.
- Holes, cuts, joins, patterns and mirror work on a form's solid as on any other. A {{ui:Fillet}} or {{ui:Chamfer}} on its faceted edges may be refused.
- With the Exact Solids add-on on, a part with a form is built by the default kernel, and the step says so.

## Thicken a form

Choose {{ui:Thicken}} in Design's {{ui:More}} menu. Set **Thickness** and **Side**: **Outside** (the side the cage faces look to), **Inside**, or **Both** (half each way). The wall runs straight out from the smooth surface.

- A surface body becomes one closed solid, with a side wall all round its open edge.
- A closed form becomes a hollow solid with no opening. Put this step directly after the form, before any hole, cut or join.
- Refused in words, with the place marked in the view: a thickness larger than the radius the surface bends with toward that side, a wall that would cross itself, and a thickness of zero or less.

## Shell a form

Choose {{ui:Shell}} with a closed form as the body. Click the cage faces to leave open, then finish picking; pick none for a closed hollow. **Wall thickness** is measured inward from the smooth surface.

- Put the Shell directly after the form. After a hole, cut or join it is refused: move it up in the history.
- A form's shell has one wall thickness. A surface body cannot be shelled: thicken it.
- Thicken and Shell are steps of the history: edit the form and they are built again, and each is one Undo.

## Surface features in Design

The surface commands are in Design's {{ui:More}} menu, under the features. Apart from {{ui:Thicken}} of a finished form (above), they need the exact kernel. Surface bodies are drawn see-through in blue. They are not part of the solid until you thicken or stitch them.

| Command | What it does |
|---|---|
| Patch | Fills a closed loop of edges. {{key:Shift}}+click the edges of the solid first, or select a surface body to fill its opening. **Tangent (G1)** makes the patch meet that surface smoothly. |
| Loft surface | A surface through one chain of curves per sketch (open or closed), in history order. |
| Stitch | Sews surface bodies along their shared edges. If they close up, the result is a solid, with an Operation like other features. This history step needs the exact kernel; to sew surfaces today use {{ui:Stitch surfaces}} in the Surfaces workspace: see [Stitch surfaces into a sheet](topic:nurbs-surfaces). |
| Thicken | Gives a surface body a thickness: along its normal, against it, or half each way. The result is a solid. Works on a finished form without an exact kernel. |
| Offset surface | A copy of a surface body moved along its normals. The original stays. |
| Extend surface | Grows a one-face surface past the edges you choose. |
| Trim surface | Cuts a surface body where another surface body, or the solid, crosses it. Click **Pick a point on the piece** to choose which piece to keep, or keep everything else. |

Stitch, Thicken, Extend and Trim use up the surface body they start from. Later features use the new one.

Limits today: forms with several separate closed pieces do not convert into one solid; regular areas are not merged into larger surfaces; and see [What is not built yet](topic:not-built-yet).
