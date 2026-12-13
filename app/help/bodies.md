---
title: Split, combine, move, scale and remove bodies; path patterns
summary: With Exact Solids, make separate bodies, split a body in two with a plane, a flat face or a line, or into equal pieces with pegs or dowels, then join, cut or intersect them after the fact, move, turn, align or copy them, scale them, remove one from the part, export each alone, step through them one at a time and see through or click through one.
section: tasks
order: 72
keywords: equal pieces, slices, connector, connectors, peg, peg and hole, dowel, dowel holes, cut to fit the printer, frame to frame, coordinate system, align edge, align axis, hole to pin, gap, flush, touching, space evenly, equal gaps, distribute, split, split body, cut in two, slice, halves, pieces, body, bodies, multi-body, new body, combine, boolean, join, cut, intersect, subtract, union, keep tools, move body, copy body, rotate body, align, translate, scale, non-uniform scale, stretch, remove body, delete body, web, thin wall, cells, closed cells, planes, bounding body, stock, packaging, envelope, hide body, leave hidden bodies out, path pattern, pattern along curve, array along path, curve driven pattern, exact solids, step through bodies, next body, reference body, stand-in, battery, circuit board, design around, leave out of export, not printed, see-through, transparent, opacity, not pickable, unselectable, click through, triangles, mesh edges, reset display, total length, over a length, path length
---

:::note
**Bodies need the Exact Solids add-on.** Switch it on in the kernel menu of the status bar (or {{ui:Settings}} › {{ui:General}} › {{ui:Add-ons}}). The default kernel keeps one solid: with it off the tools below say "needs Exact Solids", a part that has them still builds, and those steps are left out. [What is not built yet](topic:not-built-yet) lists what Exact Solids does not build.
:::

A part can hold more than one solid. Each separate solid is a **body**. Most features add to or cut from every body they touch; the tools on this page work on whole bodies you choose. They are in the Features group's {{ui:More}} menu: {{ui:Combine}}, {{ui:Move body}}, {{ui:Scale body}}, {{ui:Split}}, {{ui:Cells}}, {{ui:Web}}, {{ui:Bounding body}} and {{ui:Remove body}} (Bodies group of the ribbon too). {{ui:Path pattern}} copies along a curve.

## Make a separate body

Set an extrude's or a revolve's **Operation** to **New body** in its right panel (sweeps and lofts have it too). The new solid stays separate even where it overlaps the others. **Intersect** keeps only the overlap of the new shape with what is there.

Bodies are named after the feature that started them: "Extrude2". A copy is named after its original and the feature that copied it: "Extrude2, copy 1 of Move1". The names stay the same when you change sizes upstream, so the features that use a body keep finding it. With two or more bodies, the part panel (click empty space) lists them with their volumes.

## Rename or hide a body

Click empty space in the view to see the part panel. Its body list (shown when the part has two or more bodies) has a name box and a {{ui:Hide}} button on each row.

- **Rename:** type a new name in the box and press {{key:Enter}} or click away. Every panel then uses it: Combine, Move body, the patterns. Clear the box to go back to the name from the feature that made the body.
- **Hide:** click {{ui:Hide}} on its row. The body leaves the view and clicks go through it, so you can pick faces behind it. {{ui:Show}} brings it back; {{ui:Show all}} brings back every hidden body.

Hiding only changes the view. A hidden body is still built, counted in the volume and the measurements, and written by the exports. Names and hidden bodies are saved in the part file, and each change is one step of {{ui:Undo}}.

**Leave hidden bodies out of exports.** Under the body list is a check box with that name. Off (the default, and how every older file behaves), STL, 3MF, STEP, GLB, OBJ and PLY write every body, hidden or not. On, those leave out the bodies you hid, and the status line says how many. Only those exports change: the screen, the volume, the list of bodies and the part's other exports stay as they are. The choice is saved in the part file (file version 8) and is one step of {{ui:Undo}}.

## Combine bodies

1. Shift+click a face of the **target** body, then a face of each **tool** body.
2. Choose {{ui:More}}, then {{ui:Combine}}.
3. In the right panel choose the **Operation**:

| Operation | Result |
|---|---|
| Join | The target and the tools become one body |
| Cut | The tools are taken away from the target |
| Intersect | Only what the target and every tool share is kept |

**Target body** is the one that keeps its name. Tick or untick **Tool bodies**, or use **Pick in the view** and click their faces. **Keep the tool bodies** leaves the tools in place as well (handy for a mold and its core). If a tool body was already used up by an earlier Combine, the panel says so instead of picking another body.

## Look at one body at a time, and see through or click through a body

These are in the lab build.

**Step through the bodies.** Press {{key:N}} for the next body and {{key:Shift+N}} for the previous one ({{ui:Next body}} and {{ui:Previous body}} in the {{ui:Views}} menu; on a ribbon, the {{ui:Evaluate}} tab, {{ui:Inspect}} group; you can give them other keys in the key settings). The body in focus is drawn normally, the others fade and clicks pass through them, and the status line names it: "Body 3 of 12: Cover". While stepping, {{key:H}} hides or shows the body in focus; hiding it is kept in the part and is one step of {{ui:Undo}}. {{key:Esc}}, starting another tool or changing the part ends stepping and puts the display back. Hidden bodies are skipped unless you tick **Also step through hidden bodies** under the body list (a setting of this browser, not of the part). Stepping needs two or more bodies.

**See through, click through, show triangles.** Each row of the body list has:

- **See-through:** 0 % is solid, 90 % is nearly clear. What is behind shows through; the edges stay. Clicks still pick the body.
- **Not pickable:** the body stays drawn, but clicks and hovering go through it to what is behind. Use it to pick a face under a cover without hiding the cover.
- **Triangles:** the edges of the triangles the body is drawn with. On the default kernel, **Curves** in the part panel set to a finer value gives more of them on round faces; a part built by Exact Solids sets that fineness from its own size.

**Reset display** puts every body back to solid, pickable and without triangles. Each change is one step of {{ui:Undo}} and is saved in the part file. They change only the screen: exports, volume, mass and drawings are the same as without them. When the part has no list of bodies (one body, or the default kernel), the part panel shows the same three for the whole part.

A solid imported on the default kernel that is listed with its name or color does not offer these three, as it does not offer {{ui:Hide}}: that kernel does not keep which face belongs to which body. Rendered pictures do not use them. Sketches and the parts placed in an assembly have their own Not pickable switch: see [Sketch basics](topic:sketch-basics) for sketches and [Build an assembly](topic:build-assembly) for placed parts. In a part, **Reset display** also puts the sketches that are not pickable back.

## Sections of a part with several bodies

On a part's drawing a section can hatch each body its own way and leave a body uncut: see [Look inside with a section view](topic:section-view).

## Reference bodies

A **reference body** is something you design around and do not make: the battery and the circuit board inside a case, a screw head, the cup a holder is for. It is built, shown and measured like any body, and left out of what leaves the app.

**Mark one.** Click empty space for the part panel and tick {{ui:Reference body}} on its row, or right-click the body in the view and choose {{ui:Reference body}} (when the marking menu opens on the right button, use the row). The body turns see-through in an amber tint, and its row says "Left out of exports". Clicks still pick its faces and edges, so you can measure to it, sketch from it and check for overlaps. Untick it to make it a normal body again. Each change is one step of {{ui:Undo}}.

**What leaves it out:**

- {{ui:Export}}: STL, 3MF, OBJ, GLB, PLY, FBX, STEP, BREP, IGES, IFC, USD and the files made from those. A small window first says how many reference bodies are left out and has {{ui:Include reference bodies this time}}.
- The print check, the print exports (scaled, split, one file per body), the package and the variant pack.
- {{ui:Mass properties}}, which says how many bodies are not counted, the part's weight, and the mass in an assembly's parts list.
- Drawing views. To show them in one view, select the view and tick {{ui:Reference bodies as phantom lines}}: they are drawn as thin long-short-short lines (front, top, right, isometric and added views that look straight at the part; sections and details leave them out). The view keeps the place and size it has for the part itself, so a reference body that reaches past the part can cross the next view: drag the view to make room.

{{ui:Export}} on a body's own row still writes that body, marked or not.

**Features use them as before.** In {{ui:Combine}}, choosing **Cut** or **Intersect** with a reference body as a tool ticks {{ui:Keep the tool bodies}}, so the stand-in stays; untick it to use the body up. Joining a reference body with a normal one gives a normal body, and PartCraft says so.

The mark is saved in the part file (file version 35, which an older PartCraft does not open).

:::note
**On the default kernel.** Switch Exact Solids off and a part still has bodies when it holds an imported file that has several solids (a STEP file from an add-on that names its solids). Tick {{ui:Reference body}} on a solid's row and that solid is taken out of the part's solid: it is drawn see-through, it is listed, you can pick it, and it is left out of every export, the print check, mass and the parts list, the same as with Exact Solids. Untick it and it is part of the solid again. The part is rebuilt when you tick or untick, because the solid changes. Bodies you make yourself (New body, Split and so on) still need Exact Solids; this note is about the solids of a file.
:::

**Import a file as one.** In the import window of a mesh file (STL, OBJ, 3MF; a STEP, BREP or 3DM file that PartCraft reads as triangles has the same box), tick {{ui:Import as a reference body}} to bring in a battery or a board from its maker's file just to design around. It is shown see-through in the same tint, it is not part of the part's solid, and it is left out of exports, prints, mass and the parts list; it works with or without Exact Solids. Because it is only shown, it is for a body that is added: with {{ui:Cut}} or {{ui:Intersect}} the box is off, and a reference import cannot be cut with or joined. To change your mind later, select the imported feature in the history and use the {{ui:Import as a reference body}} box in its properties. The {{ui:Include reference bodies this time}} box of an export brings it back for that file only.

**Find it, pick it, remove it.** An imported reference body has its own row in the Bodies list with the {{ui:Reference body}} tag. Click it in the view (or press {{ui:Select}} on its row) and it is selected: it is drawn a little stronger, and its row in the Bodies list is lit. Untick {{ui:Reference body}} on the row and the file is part of the solid again; {{ui:Delete}} on the row of a whole imported file removes the import from the part. A click picks the nearest thing under the pointer, so a reference body in front of the part is picked first; the row always reaches it. While Measure is on, the part's own faces are measured and a reference body is not.

## Split a body

{{ui:Split}} cuts a body in two with a plane and keeps both pieces as bodies in the history, so you can name them, hide them and keep working on either one. It needs Exact Solids. On the default kernel the Split row says "Split needs Exact Solids", the feature is left out and the rest of the part still builds.

1. Choose {{ui:More}}, then {{ui:Split}}. Shift+click a face first and its body is the one to split.
2. **Body:** one body, or **Every body the plane crosses**. {{ui:Pick}} takes a click on the body in the view.
3. **Cutting plane:** a base plane, a reference plane from the list, a sketch with one straight line from the list, or {{ui:Pick}} then click a flat face or a plane in the view. A reference plane can be offset, angled or halfway between two planes ([Reference planes, axes and points](topic:reference-geometry)).
4. **Keep:** both pieces, only the side the plane's normal (its arrow) points to, or only the other side.

Piece 1 is on the side the normal points to and piece 2 is on the other side. They are named "Extrude1, positive side of Split1" and "Extrude1, negative side of Split1". Each piece keeps its own id when you change a size upstream or add a feature, so a fillet or a cut that you made on one piece stays on that piece. The two volumes add up to the volume of the body that was split, exactly, and a hollow body keeps its cavity on both sides. A body the plane does not cross is left as it is; a plane that crosses no body is refused in words.

**A sketch as the cutter.** A sketch that holds one straight line cuts along that line: the plane through it along the sketch's normal, piece 1 on the left of the line's direction when you look down the sketch normal. Several lines, arcs, circles or curves in one sketch are not cut by Exact Solids yet: the whole part is then built on the default kernel, the Split row says so, and the status line names the step.

**Export one piece.** With two or more bodies, each row of the body list in the part panel has an {{ui:Export…}} menu: choose STL, 3MF, OBJ, GLB, PLY or STEP and that one body is written alone, named after the part and the piece. With Exact Solids on, the STEP holds the piece's true surfaces (the status line says "as an exact solid"); if the part was built on the default kernel it is a faceted solid and the status line says that. The {{ui:Export}} commands of the whole part write every body, hidden or not, unless you ticked **Leave hidden bodies out of exports**.

### Equal pieces and connectors (0.15, in the lab)

Cut a part that is too long for the printer, or a beam, into slices of the same thickness in one step, with pegs or dowels so they go back together in line.

1. Choose {{ui:More}}, then {{ui:Split}}, and pick the **Body** and the **Cutting plane** as above. The plane now gives only the direction (its arrow). Until you type the number, the status line may say the plane does not cut the body.
2. Type 2 to 10 in {{ui:Pieces}} (1 is the single cut). The body is cut into that many slices across its length along the arrow. All pieces are kept, so {{ui:Keep}} is hidden.
3. Leave {{ui:Connector}} at **None**, or choose **Peg and hole** or **Dowel**, then set the sizes below.

Piece 1 is the lowest along the arrow. Every piece keeps its id ("Extrude1, piece 3 of Split1"), so a later feature on piece 2 stays on piece 2 when you change the count; a piece that is gone is reported by the later feature. Where the plane sits does not matter, only the way it faces. With **Every body the plane crosses**, every body is cut, each by planes of its own spaced across that body. The equal spacing uses the body's box along the arrow, so a plane at an angle gives slices of the same thickness measured along the arrow, not along the part.

**Peg and hole** puts a round peg on the piece on the side the arrow points to and a hole for it in the next piece, the hole wider than the peg by {{ui:Clearance per side}} on each side and a little deeper. **Dowel** makes a hole in both pieces and a separate round dowel as its own body ("Dowel 1", "Dowel 2"…), counted in the parts list.

| Box | What it sets |
|---|---|
| {{ui:Diameter}} | The width of the peg or dowel: 5 mm to start |
| {{ui:Length}} | The length of a peg (6 mm to start) or the whole length of a dowel (20 mm to start) |
| {{ui:Clearance per side}} | The gap round a peg or dowel in its hole: 0.2 mm to start |
| {{ui:Per cut face}} | 1 to 4 connectors where two pieces meet: 2 to start |
| {{ui:Wall around a hole}} | The least material left round a hole and between holes: 2 mm to start |

The starting sizes are the same as in Split for printing ([Print in 3D](topic:print-3d)). A cut face that cannot hold the connectors with that wall, or a piece too thin for the hole, gets none: the step still builds and the warning names the pieces that meet there. The exported file of one piece carries its pegs and holes. The connectors are added and cut after the pieces are made, so their faces are named after the Split. Look over the pieces before you print when a piece is thinner than a connector, a cut runs through a hole where a peg would sit, or a cut face has a notch.

What is not in Split: several lines or a curve of a sketch as the cutter, a curved face or another body as the cutter, dragging the plane by hand to a spacing, and splitting a face only (not a solid). Hiding a piece changes only the view. The file of a part with a Split is saved as a newer version (8), so an older PartCraft says so instead of dropping the feature; a Split into pieces or with a connector is saved as version 56, for the same reason.

## Move or copy a body

1. Choose {{ui:More}}, then {{ui:Move body}}. The newest body is ticked; tick the ones to move.
2. Choose the **Move** type:

| Move | What you set |
|---|---|
| Translate | **ΔX**, **ΔY**, **ΔZ** in millimeters |
| Point to point | **From** and **To**: click near the end of an edge, a point feature, or a spot on a face |
| Rotate about an axis | **Axis** (X, Y, Z, an axis feature, or **Pick**: a straight edge, a circle or a cylinder) and **Angle (°)** |
| Rotate about two points | Set **Turn about** to a line through two points, then pick **From** and **To**: the body turns about the line through them. An older build that does not know this choice opens the file but turns about the axis shown under **Axis** instead. |
| Align faces, edges or axes | **Align by** faces, by edges, round faces and axes, or an edge onto a face or plane (below) |
| Frame to frame | A **From frame** on the body and a **To frame**, then **Offset** and **Turn** (below) |
| Space evenly | Three or more bodies and the direction **Along** which to space them (below) |

**Copy** keeps the original and adds the moved copy as a new body (not offered by Space evenly). The body is shown in its new place as soon as the picks are complete; {{ui:Undo}} takes a change back.

### Align

**By faces.** **Face to move** (a flat face of the body), **Onto** (a flat face or a plane). The body turns so the two faces are parallel, then moves along the second face's normal only. **The faces** says how they meet: **Touching** (face to face) or **Flush** (in one plane, facing the same way). **Gap (mm)** leaves that much room between them, measured out from the face you align onto.

**By edges, round faces and axes.** **Edge or round face** is on the body: a straight edge, a circle, or the round face of a cylinder or cone (a pin, a hole). **Onto** is another of these, an X, Y or Z axis or an axis feature. The body turns as little as it can until the two lines are parallel, then moves across until they are one line: a pin lands on a hole's axis. It does not slide along that line (use a second Move for the depth). **Turn it the other way round** reverses it.

**An edge onto a face or plane.** **Edge** is a straight edge of the body; **Onto** is a flat face of another body or one of the three main planes. The body turns about the middle of the edge by the smallest angle that makes the edge parallel to the face (an edge that already is parallel does not turn the body), then moves along the face's normal only, so the edge lies in the face. **Gap (mm)** leaves that much room, on the side the edge was on. An edge square to the face has no smallest turn: it is refused in words. Only straight edges work; curved edges are not built. Needs Exact Solids.

### Frame to frame

A frame is an origin with X, Y and Z directions. Choose how to pick it in **Pick as**, then press {{ui:Pick}}:

| Pick as | Clicks |
|---|---|
| A corner (two edges) | The straight edge that gives X, then the second straight edge at the same corner (the Y side). The corner is the origin |
| A face and an edge | A flat face (its normal is Z), then a straight edge of it near the end that is the origin; X runs along the edge |
| Three points | The origin, a point on X, a point on the Y side |

The body moves so the first frame lands on the second with the axes matched. Then **Offset X, Y, Z** move it along the second frame's axes, and **Turn X, Y, Z** turn it about them (X first, then Y, then Z). All six take [named parameters](topic:parameters). The move is worked out again at every rebuild, so the body follows when either corner moves. Small colored axes show the two frames (X red and longer, Y green, Z blue). Picks that lie in one line are refused.

**Example: a bracket on a boss, 2 mm off and turned a quarter.** Choose {{ui:Move body}}, tick the bracket, set **Move** to **Frame to frame**. For **From frame** click two edges of the bracket's mounting corner; for **To frame** click two edges of a corner of the boss. The bracket's corner sits on the boss. Type **Offset X** 2 and **Turn Z** 90.

### Space evenly

Tick three or more bodies and choose **Along** (an X, Y or Z axis, an axis feature, or {{ui:Pick}} a straight edge). The first and last body along that direction stay where they are; the others move so the gaps between neighbors, measured between their outermost points along it, are equal. The panel shows the gap, or by how much the bodies overlap when they do not fit.

These moves work on bodies of one part. Frames and alignment across the parts of an assembly are not built (place parts with joints). A move never changes a body's size: to make a body as big as another, use **Match size** (see Scale a body). A part that uses these moves is saved as file version 21, so an older PartCraft says so instead of leaving something out.

## Scale a body

1. Choose {{ui:More}}, then {{ui:Scale body}}, and tick the bodies.
2. Type a **Scale**, or untick **Uniform** and type **Scale X**, **Scale Y** and **Scale Z** (along the world axes).
3. **About** is the point that stays put: the center of the bodies' box, or a point you pick.

**Match size.** Tick **Match the size of another body** to make a size on the scaled body equal to a size on another body, by pointing instead of typing. Press {{ui:Pick}} for **Size on this body** and click a straight edge (its length), a round face (its diameter), or two parallel flat faces one after the other (the distance between them); then pick the same kind of size for **Make it equal to**, on another body. Tick **Along one direction only** to change just that size (the size's direction must lie along X, Y or Z); otherwise all three directions scale by the same factor. A diameter can only be matched in all three directions, because scaling one direction would make the circle an ellipse. The scale turns about the middle of the body, or keeps a **Fixed face** (a flat face) where it is. The factor is worked out again at every rebuild, so the body follows when either size changes. A size picked on the scaled body for the second field is refused in words (the two would depend on each other), and so is a factor that is not above zero. Curved edges are not matched. Needs Exact Solids; a part with this step is saved as file version 21, so an older PartCraft says so.

The same factor on all three axes is exact for every shape: a cylinder stays a cylinder, a sphere a sphere. Different factors are exact for bodies of flat faces and straight edges (a box, a prism, a wedge). A circle would become an ellipse, which Exact Solids does not build, so a curved body scaled by different factors is not approximated: the whole part is built on the default kernel instead, the Scale row says so, and the status line names the step. Scale factors must be more than zero (mirror with {{ui:Mirror}} instead).

## Bounding body

{{ui:Bounding body}} (More) makes a **new body**, a box or a cylinder, around the bodies you tick, or around the whole part when none is ticked: stock to cut from, or packaging. It is built in the part's own X, Y and Z from the exact box of those bodies (a round part is not measured by its facets), and it is rebuilt when the part changes, so it keeps wrapping it. The wrapped bodies stay as they are.

- **Shape:** Box, or Cylinder with an **axis** of X, Y or Z. A cylinder's radius is half the diagonal of the box across its axis, plus the margin.
- **Margin:** one number for every side, or tick **Different margin on each side** and type -X, +X, -Y, +Y, -Z and +Z. A cylinder takes its two axial sides from those and its radius from the first number.
- Example: a box 100 x 60 x 20 with a margin of 5 gives a box 110 x 70 x 30 = 231000 mm³; a cylinder about Z with no margin has the volume of pi (50² + 30²) x 20.

It needs Exact Solids (it makes a second body); the default kernel says "needs Exact Solids" and leaves the step out. The part's volume counts every body, the bounding body included; use {{ui:Hide}} or {{ui:Remove body}} to keep it out of what you export.

## Cells from planes

{{ui:Cells}} (More) cuts a body, or every body, with two or more planes and keeps **every cell** the planes cut out as a body of its own. It is the Split repeated plane after plane under one step, so the cells share their cut faces and their volumes add up to the body's.

1. Choose {{ui:More}}, then {{ui:Cells}}. A click on a face first picks that face's body; with none it takes every body. The planes start as the last two reference planes.
2. In **Planes** add more from the list (base planes and reference planes), or {{ui:Pick in the view}} and click flat faces or planes (the pick stays armed for more); {{ui:Remove}} drops one. Up to ten planes.

Each cell is named "Extrude1, cell 3 of Cells1". Its number is 1, plus 1 for plane 1, plus 2 for plane 2, plus 4 for plane 3 and so on, for every plane whose normal (arrow) points away from the cell. So a cell keeps its number when another cell is empty or a plane moves, and a cell that does not exist leaves its number unused. Example: a box 100 x 60 x 20 cut by its two mid planes gives four cells of 30000; cell 1 is the one on the normal side of both planes. A plane that does not cross a body adds no cell; planes that cross nothing are refused in words. It needs Exact Solids; on the default kernel the step is left out and says "needs Exact Solids".

## Web

{{ui:Web}} (More) makes thin walls from the open lines and arcs of a sketch, several at once: inside a hollow part, ribs that run from wall to wall.

1. Draw the curves in a sketch on a plane across the part (lines and arcs, each chain open; several separate chains are fine). The walls rise along the sketch's normal across the whole part, like a rib's thickness in the other direction.
2. Select the sketch and choose {{ui:More}}, then {{ui:Web}}. Set the **Thickness**, and on which side of the curve it lies: **centered**, **to the left**, **to the right**, or **on both sides** (twice the thickness). A chain is read from its lower-left end, so left and right follow the drawing. Corners between lines are mitred; an arc has to meet its neighbors tangentially.
3. **Join to the body** adds the walls to the body; with it off every wall is a body of its own.

Each chain is carried on past both ends by a tangent line and cut by the body, as a rib is: the walls are the pieces the body closes in, so a wall runs on until it meets the faces that bound it; pieces that would run out of the part are dropped. A box 100 x 60 x 20 shelled 2 mm with one line across it at x 50 and a 4 mm centered web gains 4 x 56 x 18 = 4032 mm³. A **circle** is a closed thin wall: a ring around it, up to the faces that close it in (a circle of radius 10 on the floor of a tray, 4 mm centered, makes a ring from radius 8 to 12). A thickness that leaves no inner circle is refused and the radius is named. An ellipse, spline or conic in the sketch is not built: the whole part is built on the default kernel instead and the status line names the step. A part with several bodies is not built either. On a solid block there is no free space and the step says so. It needs Exact Solids.

## Panels from a body (0.14, in the lab)

{{ui:Panels}} (More) turns a block into boards of one thickness. Model the outside block first, then peel the boards off it in the order they will be joined: each step cuts one board off what is left of the block, and the order sets the joints. It cuts with the same exact half-space cut as Split, so every board is a body of its own and the boards (and what is left) add up to the block.

1. Make the block, for example a box 600 wide (X), 400 deep (Y) and 720 high (Z).
2. Choose {{ui:More}}, then {{ui:Panels}}. The newest body is the block; choose another in **Body**, or {{ui:Pick}} it in the view. Set the **Board thickness** (18).
3. Add steps: press a side button (Left, Right, Front, Back, Bottom, Top), or {{ui:Click a face}} and click a flat face in the view (the pick stays armed for more). Each step adds its board at once.
4. In the list, drag a step (grab its heading) or use the arrows to reorder; give a step its own **Thickness**, a **Set-back** (the board starts that far in from the face; the gap is left empty), tick **Skip** to leave it out, **Remove** to delete it, or type a **Name**. Boards are called Panel 1, 2 and so on, or the name you gave.

Example, the box above with 18 boards, steps Left, Right, Top, Bottom, Back: the sides are 400 × 720, the top and bottom 564 × 400 (between the sides) and the back 564 × 684. Put Top before Left and the top becomes 600 × 400 and the sides 400 × 702: the board cut first runs the full length.

A step finds its face by the direction it looks and, when there are several, the nearest position, so changing the block's size rebuilds the boards. A step whose face is gone, or whose thickness and set-back reach past what is left, is marked broken in words and the others still build. What is left inside is removed unless you tick **Keep what is left inside as a body**. Features after this one cannot name the block any more (it has become the boards): they say so.

The **Cut list** under the steps shows each board's name, length, width (the longest side first), thickness, how many equal boards are merged, and the total area; {{ui:Save as CSV}} writes it. A sloped face makes a board whose neighbours meet at an angle; mitres are not cut for you. Joints cut into the boards (rebates, dowels, fingers) and panels from curved faces are not built yet. Needs Exact Solids.

## Remove a body

{{ui:Remove body}} is a step in the history that leaves chosen bodies out of everything after it and out of the exports, without deleting what made them. Choose {{ui:More}}, then {{ui:Remove body}} (a click on a face first picks that face's body), and tick the **Bodies to remove**. Features before the step still build the body, so you can see it by rolling the history back or by suppressing the step; deleting or suppressing the step brings it back. Remove body is saved as file version 8.

## Copy along a path

With Exact Solids the path is made of sketch lines, arcs and circles and of straight or circular edges of the part, joined end to end (or closed). A path with a spline, an ellipse or a conic is not built: the whole part is built on the default kernel instead, the Path pattern row says so, and the status line names the step. Copies of bodies are new bodies; copies of features are joined or cut like the original. A path pattern of features of a part with several bodies cuts every body and joins an added shape to the bodies it touches.

1. Select the feature to copy in the history, or leave nothing selected to copy the newest body.
2. Choose {{ui:More}}, then {{ui:Path pattern}}. The newest unused sketch is taken as the path.
3. In the right panel set:

| Setting | What it does |
|---|---|
| **Copy** | Bodies (each copy a new body) or Features (joined or cut like the original) |
| **Path** | Tick sketches, or **Pick model edges**; the pieces must join end to end |
| **Count** | Total number, including the original |
| **Spacing** | Equal (spread to the end of an open path, or all round a closed one), a set distance, or **Over a length**: type how far along the path the last copy sits and the copies between are spread evenly, measured along the curve. The length takes parameters and equations, and the panel shows the spacing in use. A length longer than the path is refused with the path length named; on a closed path the whole way round is refused too (use Equal for that) |
| **Orientation** | Follow the path (each copy turns with it) or Fixed (copies stay parallel) |
| **Reverse direction** | Go the other way along the path |

The copies start where the path passes nearest the original and are spaced by length along the curve. Over a length needs a Count of 2 or more, and a part that uses it is saved as file version 45, so an older PartCraft refuses it instead of spreading the copies to the end of the path.

Linear and circular patterns copy bodies too, with Exact Solids: tick **Copy bodies** in their panel and choose the bodies; each copy is a new body named after its source and the pattern ("Extrude1, copy 2 of LPattern1"), even where copies overlap.

## Limits

- Bodies need Exact Solids; the default kernel keeps one solid and says so.
- Exact Solids builds a New body on extrude, revolve, sweep and loft, and Combine, Move body, Scale body, Split, Cells, Panels from a body, Web, Bounding body and Remove body. It does not build a path pattern along a spline, ellipse or conic, a Split by several lines or a curve, a Scale by different factors of a curved body, or a cut or intersect by a sweep or a loft when the part has several bodies; each of these makes the whole part fall back to the default kernel, said on the step and in the status line.
- A part with several bodies cannot be mirrored as a whole yet, and a {{ui:Rib}} needs a part with one body; mirror the features instead.
- An extrude that adds a shape which stays clear of the body (or bodies) starts a body of its own; one that touches a body joins it, and one that touches two joins them into one. Choose **New body** to keep a shape separate even where it touches.
- Combine works on solids only. Surface bodies are joined with {{ui:Stitch}}.

See also [Reference planes, axes and points](topic:reference-geometry) for points and planes "between objects", and [Pattern and mirror features](topic:patterns-mirror).
