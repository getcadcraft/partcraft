---
title: Round, bevel and hollow with Fillet, Chamfer and Shell
summary: Pick edges and add constant or variable-radius fillets and equal, two-distance or distance-angle chamfers, hollow a part with Shell by picking the faces to open, change which edges or faces a feature uses, and fix the usual failures.
section: tasks
order: 85
keywords: edge profile, router bit, round-over, roundover, cove, ogee, bead, rabbet, rebate, V-groove, woodworking, moulding edge, carry on along the edge, split edge, hole near edge, notch, tangent edges, corner chamfer, cut off a corner, fillet, round, blend, fillet width, size by width, chamfer, bevel, shell, hollow, wall thickness, edges, faces, pick edges, shift click, open face, exact kernel, mesh kernel, not built, edges of a face, all edges round a face, alt click, hole rim, round rim, boss, round edge
---

:::note
**In this version** PartCraft builds fillets and chamfers with the mesh kernel, on **straight edges between two flat faces** (box edges and the straight edges of extrudes and cuts, outside or inside corners; an inside corner gets material added) and on [full round rims](topic:fillet-chamfer-shell#round-rims), such as the mouth of a hole or the foot of a boss (in the lab), and on round corners that run tangentially into their neighbours (in the lab, see [Edges in several pieces](topic:fillet-chamfer-shell#edges-in-several-pieces)). Other curved edges, and a radius that changes along the edge, are not built yet. Where two rounded edges meet at a corner the rounds are mitered (they meet in a sharp crease), not blended. **Shell** works too, built by the mesh kernel: it opens flat faces only, shells with different wall thicknesses are not built yet, and it is slow on parts with many round faces. See [What is not built yet](topic:not-built-yet).
:::

{{ui:Fillet}} rounds edges, {{ui:Chamfer}} bevels them and {{ui:Shell}} hollows the part. All three work on the solid's edges and faces and are built by the mesh kernel. Their rounds are faceted like every round face (**Curves** sets how finely); the round faces are cylinders you can pick and measure (see [The mesh kernel](topic:solid-kernels)).

## Fillet or chamfer edges

### Pick the edges first

1. Click an edge of the part. The whole edge highlights, and the right panel says **Edge**: its kind (Straight, Circle or arc, Curve), length and the faces it lies between.
2. To add more edges, {{key:Shift}}+click them. Each one is marked; {{key:Shift}}+click a marked edge to drop it. The panel heading counts them ("4 edges") and the status bar says "4 edges picked. Fillet or Chamfer rounds them; Shift+click picks more, Esc clears."
3. Choose {{ui:Fillet}} or {{ui:Chamfer}} in the toolbar, or the same buttons in the right panel.

To select faces, edges and points together (for example to point your assistant at a face and an edge), {{key:Ctrl}}+click each one (⌘+click on a Mac). {{key:Ctrl}}+click a picked one to drop it. Fillet and Chamfer then use only the edges of that selection, and Shell only the faces; the right panel counts the picks and says so. {{key:Shift}}+click still collects one kind.

The feature is added with all the picked edges: a 2 mm round, or a 1 mm chamfer. The status bar says, for example, "Fillet1 added (4 edges). Change its size on the right; Pick edges changes which."

### Or add the feature first

1. With nothing picked, choose {{ui:Fillet}} or {{ui:Chamfer}}.
2. PartCraft goes into picking: the right panel heading says "Fillet1: picking", the part shows as it was before the fillet (the panel says so), and the toolbar shows {{ui:Done}}.
3. Click each edge to add it; click it again to drop it. The status bar counts them.
4. Choose {{ui:Done}} (or {{ui:Done picking}} in the panel), or press {{key:Esc}} or {{key:Enter}}.

**All the edges of a face at once** (in the lab): while picking, hold {{key:Alt}} and click a face. Every edge round it is added, the outside and the edges of any holes, in one undo step. Or tick **Click a face for its edges** in the right panel and click faces without a key; the tick stays on until you clear it or reload. Full round rims are picked with the straight edges. Edges the feature cannot take are left out, and the status bar says how many: without Exact Solids, only straight edges between two flat faces, full round rims and tangent round corners can be rounded or beveled. Some Linux desktops use Alt+drag to move windows; use the tick there.

### Settings

| Setting | Fillet | Chamfer |
|---|---|---|
| **Size by** | **Radius** (default) or **Width** | (chamfers have **Type**, below) |
| Size | **Radius (mm)**, default 2, or **Width (mm)** | **Distance (mm)** back from the edge on both faces, default 1 |
| **Edges** | How many | How many |
| **Whole edge** | On for a new feature | On for a new feature |

The list below names each edge by the two faces it joins, such as "Edge 1: Extrude1 end face × Extrude1 side". **Remove** drops one. {{ui:Pick edges}} goes back to picking. Double-clicking the feature in the history does the same.

Edges are remembered by the two faces they join, so they stay on the right edge when you change a dimension earlier in the history.

### Edges in several pieces

In the lab. With **Whole edge** ticked (new features have it on), one pick rounds or bevels the whole edge, not only the piece you clicked. It takes:

- the other side of a notch or hole that cuts the edge in two;
- a straight edge made of several pieces in one line, between the same two flat faces, so no step is left between them;
- the pieces that run on tangentially: pick one straight side of an outline with round corners and the round goes all the way round.

It stops at a sharp corner. The **Edges** count and the list show what you picked, not the pieces it carried on into. Untick it to round only the picked piece; with Exact Solids on, pieces that touch and run tangentially can be taken either way. It never goes on into another body. A fillet with **Variable radius** does not carry on.

A part saved before this tick was added keeps it off, so its shape does not change. Tick it in the right panel to use it.

### A hole or notch beside the edge

In the lab. A chamfer or fillet may run over a hole or a notch that reaches into the strip it needs, such as a hole 1 mm from an edge with a 2 mm chamfer. The bevel or round is cut over the opening and the hole stays. The hole can be in either face of the edge. The faces themselves must still be at least as wide as the size.

With Exact Solids on, such an edge is cut as a plain section, so two picked edges that meet at a corner there are mitered and the history row says so. A concave (inside) corner beside a hole may still be refused.

### Size a round by its width

In the lab. With one radius, the round on a sharp edge looks much wider than the round on a blunt one. Add the fillet, click it in the history, then in the right panel set **Size by** to **Width** and type the distance you want straight across each round. PartCraft works out a radius for each edge from the angle between its two faces: at a square corner the radius is the width divided by 1.414. The panel lists them, one line per edge ("Edge 1: radius 2.121 mm"), and the history row reads "W 3". A parameter or equation can drive the width: type = and its name in the field, such as =wide.

Choosing **Width** starts from the width the current radius gives at a square corner, and turns off **Variable radius**; ticking **Variable radius** goes back to sizing by radius. Going back to radius drops an equation that drove the width, and the status line says so. Where rounds of different radius meet at a corner they are mitered, as with one radius.

Width takes straight edges between two flat faces, outside or inside corners, and full round rims. Faces more than 170° apart (180° is one flat face) are refused. With Exact Solids on, a part with a width fillet is built by the mesh kernel, and says so. A drawing's automatic dimensions leave a width fillet's radii out, and an exported macro leaves the feature out with a note. An older PartCraft does not open a part that has a width fillet.

### Full round

In the lab. Tick **Full round** in the Fillet panel, then click the faces to round (the tick makes clicks take faces, and the **Radius** shows the value worked out, not a field to type in). A face that lies between two parallel flat faces facing opposite ways, the top of a rib or the edge of a plate, becomes one half round: its radius is half the distance between the two neighbours, so a rib 4 mm thick gets R2, and R3 when you change it to 6 mm, with no edit of the fillet. The crown of the round stays at the old height, and the two rounds are one surface tangent to both sides.

The face may be flat, or a strip of flat faces and tangent arcs, the edge of a plate with rounded corners: the round then runs all the way round and the solid stays closed. Several flat faces that meet at sharp corners are mitred there when you click all of them. If you click one face of a plate, the round ends square against the faces at its ends. The corners of a plate must be rounded by more than the radius. The faces are kept by name like those of other features, so the round survives an edit earlier in the history. Editing the fillet shows the faces again; making it is one undo step.

A full round is never refused for the width of the face. It is refused, in words, when the two neighbours are not parallel (the message names the angle), when one is curved, when the face is an inside face (the floor of a slot between walls: round its two edges instead), when the face is under 0.1 mm wide, and when the strip ends against something that would cut the round. With Exact Solids on, a part with a full round is built by the mesh kernel, and says so. A drawing's automatic dimensions leave a full round's radius out (not built yet); dimension it by hand. An exported macro leaves the feature out with a note. A part that has one is saved as a newer file version (126), which older versions of PartCraft refuse with a message.

### A round larger than the face beside it

In the lab. A 3 mm step on a block and a 10 mm round wanted on its top edge: the round would touch the step's wall 10 mm from the edge, and the wall is 3 mm. Tick **Keep the far edge** under the radius. The round then starts tangent on the wide top, sweeps down and ends on the bottom edge of the wall; the wall is gone, the face below it is as it was, and the round is one cylinder of the radius you typed that you can click and measure. On an inside corner the material is added the same way. A radius that fits the wall builds as it always did, with the switch on or off.

The switch is refused, in words, when the round runs past both faces, when the wall is not flat, is cut into several pieces along the edge or is shared with another picked edge, and when the round would cut into the face beyond the far edge (the message names it). It is hidden for a width-sized or variable fillet and for a full round, built by the mesh kernel only, and a file with it is refused by an older PartCraft.

### Round rims

In the lab. A **rim** is a full circle where a round wall meets a flat face at right angles: the mouth of a hole, the top of a round boss, the foot of a boss, the bottom of a blind hole. Pick it like any edge (or take all the edges of the flat face) and choose {{ui:Fillet}} or {{ui:Chamfer}}. Nothing else needs to be switched on.

- At a hole's mouth and a boss's top, material is taken away. At a boss's foot and a blind hole's bottom, material is added.
- The new face can be picked like any face. It is remembered by the two faces the rim joins, so it follows when you change the diameter.
- **Curves** sets how finely the turned face is faceted.
- Chamfer's **Two distances** and **Distance and angle** work too: the first distance is measured on the edge's first face in the list, and **Flip sides** swaps the faces.

The size must fit. It is refused, with the largest size that does fit, when it is taller than the round wall, wider than the flat face beside the rim, or (where the flat face is inside the circle, as on a boss top) larger than the circle's radius. Two rounds that share a wall or a face must also fit together. An edge that is only part of a circle is built when it runs on tangentially at both ends and **Whole edge** is ticked. Any other part of a circle, or an edge on a slanted or curved face, is not built: round that corner in the sketch.

### Variable fillets and chamfer types

- **Variable radius** (fillet): not built yet in this version ("A fillet whose radius changes along the edge: not built yet (it needs an exact kernel). Give it one radius."). With an exact kernel: tick it and set **End radius (mm)**. The radius changes linearly from **Radius** at one end of each edge to **End radius** at the other; **Swap the ends** turns it round.
- **Type** (chamfer): **Equal distance**, **Two distances** (a **Second distance** on the other face), **Distance and angle** (the distance on one face, the bevel at **Angle (°)** to that face) or **Corner** (below). **Flip sides** puts the first distance on the other face.

## Cut off a corner

In the lab. The **Corner** type slices a corner off with a flat triangle face, where three edges meet.

1. With nothing picked, choose {{ui:Chamfer}}.
2. In the right panel set **Type** to **Corner**.
3. Click each corner to cut; click it again to drop it. Then choose {{ui:Done}}.

**Distance (mm)** is measured from the corner back along each of its three edges. Tick **Three distances** to give each edge its own: **Distance 1 (mm)**, **Distance 2 (mm)** and **Distance 3 (mm)**. Select the finished chamfer in the history and the view shows an arrow along each edge, marked 1, 2 and 3 (on the first four corners), which you can drag. Parameters and equations drive the distances as on the other chamfers.

A corner is remembered by the three faces that meet there, so the cut follows when the part changes. The new face can be picked and measured like any face. A corner cut is refused, with the reason, when:

- more or fewer than three edges meet there;
- an edge is curved or a face is not flat;
- the corner is an inside corner, or partly inside (such as the end of a step);
- a distance is longer than its edge, or two cuts at the ends of one edge do not fit on it;
- the corner is no longer there.

With Exact Solids on, a part with a corner cut is built by the mesh kernel, and says so. An exported macro leaves the feature out with a note. An older PartCraft does not open a part that has one.

## Shell a part

1. Click the flat face to leave open, for example the top of a box. Or {{key:Shift}}+click several faces.
2. Choose {{ui:Shell}} in the toolbar, or {{ui:Shell, opening this face}} in the face's panel.

The part becomes a 2 mm wall with the picked faces open. Settings:

| Setting | What it does | Default |
|---|---|---|
| **Wall (mm)** | The wall thickness | 2 |
| **Walls grow outward (the faces stay inside)** | Ticked: the walls are added outside, so the inside keeps the part's size | Off: the walls go inward and the outside keeps its size |
| **Open faces** | How many faces are removed | |

Inward, the walls are exactly the wall thickness: outside corners stay sharp, inside corners come out rounded (radius = the wall), and a hole through the part gets a tube of wall round it. Outward, the walls are added outside the original surface, which becomes the hollow, and the outer edges come out rounded. The inner faces are named after the faces they offset, so you can pick them.

Only flat faces can be opened: picking a curved one says "Shell: in this version it opens flat faces only (the mesh kernel builds it)." A shell is slow on parts with many round faces (several seconds per thousand triangles): use a coarser **Curves** setting while you design.

{{ui:Pick faces}} changes which faces are open, the same way as picking edges. The list names each one, such as "Face 1: Extrude1 end face". A shell with no open faces is not allowed: "Pick the faces to remove (open), then shell."

### A wall of its own for some faces

A flat face can have a wall thickness different from the rest: a floor 5 mm thick under 2 mm sides, or one side 0.8 mm thin for a window.

1. In the Shell's panel, under **Open faces**, find **Faces with their own wall** and press **Pick faces for their own wall**.
2. Click the flat faces. Each one is listed with a number box: type its wall there. Click a listed face again, or press **Remove**, to take it out of the list. A face picked into one list leaves the other.
3. The **Wall (mm)** above stays the thickness of every other wall. The handle in the 3D view drags that one only, and so does a wall rule (it drives the base **Wall**, not the faces with their own).

A thicker wall moves the inside back from that face; a thinner one lets the inside reach out towards it. The inner face keeps its name (`<face>~<feature>`), at its own distance, so holes, joints and dimensions that use it still work. Where the face is small and beside a step, a thicker wall can also make the hollow come away from other faces that look the same way, which only makes those walls thicker.

What is refused, in words: a curved face ("a thickness of its own is for flat faces in this version"), **Walls grow outward** together with a face of its own wall, a wall so thick nothing is left to hollow, and a thinner wall whose sweep would also make another face thinner than its wall (the message names that face). A face cannot be both open and in this list. In Exact Solids a Shell with this list is not built and says so; it is never built with one thickness. The SolidWorks macro leaves such a Shell out and says why. Copy and paste clears the list with the open faces. A part that uses it is saved as file version 127; a part without it opens in older builds as before.

## Edge profile: the cut of a router bit

In the lab. {{ui:Edge profile}} cuts straight edges the way a router bit would, so a board gets the edge your own bit leaves rather than a plain round.

1. Choose {{ui:Edge profile}} from the More list of the Features tools. With nothing picked, it asks for edges: click each straight edge, or hold {{key:Alt}} and click a face for all its straight edges. Edges picked before you choose the tool are used at once.
2. While you pick, the material that will be cut away is shaded on the part. Change the bit in the right panel and the shading follows.
3. Choose {{ui:Done picking}} to make the cut.

To add a foot or brim instead of cutting, tick **Outward** (see [Outward: a foot or a brim](topic:router-bit-edges#outward-a-foot-or-a-brim)); a negative radius or distance typed in Fillet or Chamfer is refused and the message points there.

**Router bit** lists the bits of your [tool library](topic:tool-library): round-over, cove, ogee, Roman ogee, bead, rabbet, chamfer and V-groove. Under it are the bit's sizes, which you can also type here. The part keeps its own copy of the bit, so changing the library later does not change the part. A small drawing shows the section across the edge.

**Profile depth (mm)** is how far the bit is lowered from the face its base rides on. At the bit's full height the profile is complete. A smaller depth raises the bit and leaves a flat on the side face; a larger one cuts a step on the base face. The base rides on the larger of the two faces at each edge; tick **Base rides on the other face** to turn it round.

Where picked edges meet at a corner the profiles meet in a miter, at outside and inside corners of a face. The profile follows when the part changes, and it can be edited, moved in the history and suppressed like a fillet.

A cut is refused, with the edge named, when the bit reaches further than the face is wide or deeper than the other face. Curved edges are not built yet, and neither is an inside corner edge such as the foot of a wall (a bit cuts outside edges). Edges shorter than the bit is wide have not been checked.

## Order matters

Features build top to bottom. A fillet before a shell is shelled with the part, so the inside gets rounded corners too. A fillet after a shell rounds only the edges you pick. Move features with {{ui:Move up}} and {{ui:Move down}} (see [Change a part through its history](topic:edit-history)).

Patterns and mirrors cannot copy a fillet, chamfer or shell: "Fillet1 changes the body's edges or walls; it cannot be copied. Copy the features that make solids (extrudes, revolves, holes, imports)." Pattern the holes or cuts first, then fillet all the copies' edges in one fillet.

## When it fails

| Message | What to do |
|---|---|
| "Edge 1: the faces are nearly in one plane (more than 170° between them), so a width cannot size this round. …" | Take that edge out with {{ui:Pick edges}}, or set **Size by** to **Radius** |
| "Width needs a straight edge between two flat faces, or a full round rim." | The picked edge is curved or on a curved face and is not a rim. Remove it with {{ui:Pick edges}} |
| "A 5 mm round does not fit here (it is too big for a face next to one of the edges, or the edges meet in a corner the kernel cannot blend)." | Use a smaller radius, or fillet fewer edges at a time (several fillet features, smallest last) |
| "A 100 mm round does not fit this corner: the face next to the edge is only 60 mm wide. The largest radius that works is 60 mm." | A round touches each face along a line as far from the edge as the radius (at a square corner, exactly the radius), so a face narrower than that cannot hold it. Type the radius the message gives or less. A round that ends exactly on the far edge of the face is allowed |
| "A 10 mm round does not fit this corner: the face next to the edge is only 3 mm wide. The largest radius that works is 3 mm, or switch on Keep the far edge." | Only one face is too narrow: tick **Keep the far edge** (see A round larger than the face beside it), or use the radius the message gives |
| "These rounds do not fit: they would take more than the 60 mm that the face between the edges has. …" | Two rounds on opposite sides of one face together need more than the face is wide. Use the smaller radius the message gives |
| "An edge it rounds is gone: the edge between Extrude1 and Cut2." | An earlier change removed that edge. Choose {{ui:Pick edges}}, remove the red edge and pick the new one |
| "The shell could not be made with this thickness (…)." | The wall is thicker than a narrow part of the model, or than a fillet's radius. Make the wall thinner, or the fillets larger than the wall |
| "That face has no name the history can follow; pick another." | Pick a face made by a feature (most faces are) |
| "Fillet: a curved edge is built only where a round wall meets a flat face at right angles. …" (also Chamfer) | The picked edge lies on a slanted or curved face. Remove it with {{ui:Pick edges}}, and round or bevel that corner in the sketch instead |
| "Fillet: this round edge is only part of a circle. …" (also Chamfer) | Only full rims, and round corners that run tangentially into their neighbours (with **Whole edge** ticked), are built. Tick it, remove the edge, or round that corner in the sketch |
| "Fillet: 6 mm does not fit this rim: the round wall is only 4 mm high. The largest size here is 4 mm." (also: the circle's radius, the flat face beside it) | Type the size the message gives or less |
| "Fillet: these sizes do not fit: together they need more than the 3 mm between the edges. Use smaller sizes." | Two rounds or bevels share a wall or a face. Make one or both smaller |
| "A fillet whose radius changes along the edge: not built yet (it needs an exact kernel). Give it one radius." | Untick **Variable radius** |
| "Fillet beside a hole or notch: where the edges meet at a corner they are mitered, not blended." (⚠ in the history; also Chamfer) | A warning, with Exact Solids: the part is built. Picked edges meet beside an opening and are cut to a sharp crease |
| "Fillet by the mesh kernel: where rounded edges meet they are mitered, not blended." (⚠ in the history) | A warning, not an error: the part is built. Picked edges meet at a corner, and the rounds meet there in a sharp crease. Fillet fewer edges, or accept the crease |
| "Full round: the faces on either side of … are 10° apart. They must be parallel and face opposite ways." | The face is between two faces that lean: use ordinary rounds on its edges |
| "Full round: … is an inside face (a floor between walls)." | A full round is built on outside faces only; round the two edges |
| "Full round: … meets a curved face", "… ends against …, which is not flat and square to it", "… a corner … tighter than the round" | Pick a face between two flat parallel faces; round the corners of a plate by more than half its thickness |
| "Shell: in this version it opens flat faces only (the mesh kernel builds it)." | An open face is curved. {{ui:Pick faces}} and remove it; open only flat faces |

## Limits

In this version fillets and chamfers work on straight edges between two flat faces, on full round rims and on tangent round corners, with one radius, and rounds that meet at a corner are mitered. Without Exact Solids, an arc that meets a neighbour at a sharp angle is not built. Shells open flat faces only. With an exact kernel, a variable fillet changes linearly along each edge (one law per feature; no radius set at points along it). Face fillets, full rounds between faces that are not parallel, and a Shell with faces of their own wall thickness is built on the mesh kernel only (flat faces, walls growing inward).
