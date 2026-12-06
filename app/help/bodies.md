---
title: Split, combine, move, scale and remove bodies; path patterns
summary: With Exact Solids, make separate bodies, split a body in two with a plane, a flat face or a line, then join, cut or intersect them after the fact, move, turn, align or copy them, scale them, remove one from the part, and export each alone.
section: tasks
order: 72
keywords: split, split body, cut in two, slice, halves, pieces, body, bodies, multi-body, new body, combine, boolean, join, cut, intersect, subtract, union, keep tools, move body, copy body, rotate body, align, translate, scale, non-uniform scale, stretch, remove body, delete body, web, thin wall, cells, closed cells, planes, bounding body, stock, packaging, envelope, hide body, leave hidden bodies out, path pattern, pattern along curve, array along path, curve driven pattern, exact solids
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

**Leave hidden bodies out of exports.** Under the body list is a check box with that name. Off (the default, and how every older file behaves), STL, 3MF and STEP write every body, hidden or not. On, those three leave out the bodies you hid, and the status line says how many. Only the three exports change: the screen, the volume, the list of bodies and the part's other exports stay as they are. The choice is saved in the part file (file version 8) and is one step of {{ui:Undo}}.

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

## Split a body

{{ui:Split}} cuts a body in two with a plane and keeps both pieces as bodies in the history, so you can name them, hide them and keep working on either one. It needs Exact Solids. On the default kernel the Split row says "Split needs Exact Solids", the feature is left out and the rest of the part still builds.

1. Choose {{ui:More}}, then {{ui:Split}}. Shift+click a face first and its body is the one to split.
2. **Body:** one body, or **Every body the plane crosses**. {{ui:Pick}} takes a click on the body in the view.
3. **Cutting plane:** a base plane, a reference plane from the list, a sketch with one straight line from the list, or {{ui:Pick}} then click a flat face or a plane in the view. A reference plane can be offset, angled or halfway between two planes ([Reference planes, axes and points](topic:reference-geometry)).
4. **Keep:** both pieces, only the side the plane's normal (its arrow) points to, or only the other side.

Piece 1 is on the side the normal points to and piece 2 is on the other side. They are named "Extrude1, positive side of Split1" and "Extrude1, negative side of Split1". Each piece keeps its own id when you change a size upstream or add a feature, so a fillet or a cut that you made on one piece stays on that piece. The two volumes add up to the volume of the body that was split, exactly, and a hollow body keeps its cavity on both sides. A body the plane does not cross is left as it is; a plane that crosses no body is refused in words.

**A sketch as the cutter.** A sketch that holds one straight line cuts along that line: the plane through it along the sketch's normal, piece 1 on the left of the line's direction when you look down the sketch normal. Several lines, arcs, circles or curves in one sketch are not cut by Exact Solids yet: the whole part is then built on the default kernel, the Split row says so, and the status line names the step.

**Export one piece.** With two or more bodies, each row of the body list in the part panel has an {{ui:Export…}} menu: choose STL, 3MF or STEP and that one body is written alone, named after the part and the piece. With Exact Solids on, the STEP holds the piece's true surfaces (the status line says "as an exact solid"); if the part was built on the default kernel it is a faceted solid and the status line says that. The {{ui:Export}} commands of the whole part write every body, hidden or not, unless you ticked **Leave hidden bodies out of exports**.

What is not in Split: several lines or a curve of a sketch as the cutter, a curved face or another body as the cutter, equal pieces with connectors, and splitting a face only (not a solid). Hiding a piece changes only the view. The file of a part with a Split is saved as a newer version (8), so an older PartCraft says so instead of dropping the feature.

## Move or copy a body

1. Choose {{ui:More}}, then {{ui:Move body}}. The newest body is ticked; tick the ones to move.
2. Choose the **Move** type:

| Move | What you set |
|---|---|
| Translate | **ΔX**, **ΔY**, **ΔZ** in millimeters |
| Point to point | **From** and **To**: click near the end of an edge, a point feature, or a spot on a face |
| Rotate about an axis | **Axis** (X, Y, Z, an axis feature, or **Pick**: a straight edge, a circle or a cylinder) and **Angle (°)** |
| Align a face to a face or plane | **Face to move** (a flat face of the body), **Onto** (a flat face or a plane) |

Align turns the body so its face lies on the other face, face to face, then slides it along that face's normal only. **Same way** turns it the other way round. **Copy** keeps the original and adds the moved copy as a new body.

## Scale a body

1. Choose {{ui:More}}, then {{ui:Scale body}}, and tick the bodies.
2. Type a **Scale**, or untick **Uniform** and type **Scale X**, **Scale Y** and **Scale Z** (along the world axes).
3. **About** is the point that stays put: the center of the bodies' box, or a point you pick.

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

Each chain is carried on past both ends by a tangent line and cut by the body, as a rib is: the walls are the pieces the body closes in, so a wall runs on until it meets the faces that bound it; pieces that would run out of the part are dropped. A box 100 x 60 x 20 shelled 2 mm with one line across it at x 50 and a 4 mm centered web gains 4 x 56 x 18 = 4032 mm³. A circle, ellipse, spline or conic in the sketch is not built: the whole part is built on the default kernel instead and the status line names the step. A part with several bodies is not built either. On a solid block there is no free space and the step says so. It needs Exact Solids.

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
| **Spacing** | Equal (spread to the end of an open path, or all round a closed one) or a set distance |
| **Orientation** | Follow the path (each copy turns with it) or Fixed (copies stay parallel) |
| **Reverse direction** | Go the other way along the path |

The copies start where the path passes nearest the original and are spaced by length along the curve.

Linear and circular patterns copy bodies too, with Exact Solids: tick **Copy bodies** in their panel and choose the bodies; each copy is a new body named after its source and the pattern ("Extrude1, copy 2 of LPattern1"), even where copies overlap.

## Limits

- Bodies need Exact Solids; the default kernel keeps one solid and says so.
- Exact Solids builds a New body on extrude, revolve, sweep and loft, and Combine, Move body, Scale body, Split, Cells, Web, Bounding body and Remove body. It does not build a path pattern along a spline, ellipse or conic, a Split by several lines or a curve, a Scale by different factors of a curved body, or a cut or intersect by a sweep or a loft when the part has several bodies; each of these makes the whole part fall back to the default kernel, said on the step and in the status line.
- A part with several bodies cannot be mirrored as a whole yet, and a {{ui:Rib}} needs a part with one body; mirror the features instead.
- An extrude that adds a shape which stays clear of the body (or bodies) starts a body of its own; one that touches a body joins it, and one that touches two joins them into one. Choose **New body** to keep a shape separate even where it touches.
- Combine works on solids only. Surface bodies are joined with {{ui:Stitch}}.

See also [Reference planes, axes and points](topic:reference-geometry) for points and planes "between objects", and [Pattern and mirror features](topic:patterns-mirror).
