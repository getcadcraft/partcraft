---
title: Split, combine, move, scale and remove bodies; path patterns
summary: With Exact Solids, make separate bodies, split a body in two with a plane, a flat face, a line, a chain of lines or a curve, or into equal pieces with pegs or dowels, then join, cut or intersect them after the fact, move, turn, align or copy them, scale them, remove one from the part, export each alone, step through them one at a time and see through or click through one.
section: tasks
order: 72
keywords: offset body, offset solid, grow a body, shrink a body, make a part bigger all round, clearance, cut with gap, cut gap, fit gap, room around a pin, turn about two points, turn about a slanted edge, pivot, hinge, weld, weld bead, fillet weld, edge weld, tack weld, welding, joint, gap, copy body, paste body, save body as a part, derive part, drop history, delete history, dumb solid, fixed body, remove features, slide-in pocket, pocket for a body, pocket for a part, insert from the side, slot for a nut, split along a curve, split with a spline, split by several lines, cutting chain, cut to a depth, keep the removed material, keep the common part, offcut, equal pieces, slices, connector, connectors, peg, peg and hole, dowel, dowel holes, offset the cut, move the cut, drag the cutting plane, cutting plane arrow, cut to fit the printer, frame to frame, coordinate system, align edge, align axis, hole to pin, gap, flush, touching, space evenly, equal gaps, distribute, split, split body, cut in two, slice, halves, pieces, body, bodies, multi-body, new body, combine, boolean, join, cut, intersect, subtract, union, keep tools, move body, copy body, rotate body, align, translate, scale, non-uniform scale, stretch, remove body, delete body, web, thin wall, curved web, spline web, elliptical web, cells, closed cells, planes, bounding body, stock, packaging, envelope, hide body, invert hidden, show hidden, swap hidden and shown, leave hidden bodies out, path pattern, pattern along curve, array along path, curve driven pattern, exact solids, step through bodies, next body, reference body, stand-in, battery, circuit board, design around, leave out of export, not printed, see-through, transparent, opacity, not pickable, unselectable, click through, triangles, mesh edges, reset display, total length, over a length, path length, lock, unlock, lock the shape, locked body, protect a body, boundary fill, boundary surfaces, fill between surfaces, enclosed cell, enclosed space, enclosed volume, solid from bodies, fill a cavity
---

:::note
**Bodies need the Exact Solids add-on.** Switch it on in the kernel menu of the status bar (or {{ui:Settings}} › {{ui:General}} › {{ui:Add-ons}}). The default kernel keeps one solid: with it off the tools below say "needs Exact Solids", a part that has them still builds, and those steps are left out. [What is not built yet](topic:not-built-yet) lists what Exact Solids does not build. [Boundary fill](topic:bodies#boundary-fill-015-in-the-lab) (in the lab) also works without it.
:::

A part can hold more than one solid. Each separate solid is a **body**. Most features add to or cut from every body they touch; the tools on this page work on whole bodies you choose. They are in the Features group's {{ui:More}} menu: {{ui:Combine}}, {{ui:Offset body}}, {{ui:Move body}}, {{ui:Scale body}}, {{ui:Split}}, {{ui:Separate bodies}}, {{ui:Cells}}, {{ui:Web}}, {{ui:Bounding body}} and {{ui:Remove body}} (Bodies group of the ribbon too). {{ui:Path pattern}} copies along a curve.

## Copy a body, save it as a part, or drop the history

These four work with or without Exact Solids. They are under **Body** in the part panel (click empty space), in {{ui:Find a command}}, and in the File and Edit menus. {{ui:Copy body}} is also on the menu that opens when you right-click a body of a part with several.

A body taken this way is a **fixed body**: its faces as they are now, each with its exact surface (flat, cylinder, cone, sphere or torus), with its name, color and material, and no steps behind it. You can measure it, sketch on its flat faces, join parts to it in an assembly and export it, STEP included. It has no sizes to change.

- **Copy body, then Paste body.** Choose {{ui:Copy body}} (with several bodies, pick one from the list). Open or start another part and choose {{ui:Paste body}}. The body arrives at the same size and in the same place, with its name and color. It is kept while the page stays open. It keeps its material (see below). A pasted body that touches or overlaps a body already there becomes one solid with it.
- **Save body as a part.** {{ui:Save body as a part}} writes a new part file that holds that one body, ready to insert in an assembly. The open part does not change.
- **Drop history.** {{ui:Drop history}} replaces every step with one fixed body for each body. The box that asks first lists what goes: the steps and their sketches, parameters and equations, configurations, study set-ups, and what drawing dimensions are attached to. The part keeps its name, material, properties and body names, and each body its own material. One {{ui:Undo}} brings everything back.

A body with a curved face that has no exact surface (a spline, loft or sweep side, or a modeled thread) is not taken, and the message says why. A body imported or generated from a mesh is facets already and is kept as it is. Round faces keep the facets they were built with on screen and in STL or 3MF; changing the Curves setting afterwards does not refine them. STEP writes them exact. A part that holds a fixed body is built by the default kernel, so the Exact Solids body tools are not available in it.

## A body's own material

This is in the lab build, for 0.15. A body can have a material of its own, different from the part's. A pasted body brings the material it had: copy a body from a steel part into an aluminum part and it stays steel, while the rest stays aluminum. A body pasted into an empty part, or saved as a part, gives that part its material.

In the part panel, under **Bodies**, each body in the list has a **Material** choice with its mass beside it. The first choice gives it the part's material again. Changing it is one {{ui:Undo}}, and it is saved in the file. Under the list is the mass of the whole part. That mass, the mass in [Measure](topic:measure), the parts list of an assembly, the drawing's title block and IFC and USD exports weigh each body with its own density.

- A body that is joined into another has no material of its own any more: the two are one body, with the material of the one that was there first.
- A copy of a body, or a piece it was split into, has the material of the body it came from until you choose another.
- With Exact Solids the list holds every body. With the default kernel it holds imported and pasted bodies, and once a body has a material of its own, the part's other bodies are listed under them with their material and mass.
- STEP files and cost estimates use the part's material.
- In {{ui:Print overview}} (with Exact Solids, where each body is a row), a body whose own material is one of the print materials, such as PLA or ABS, is figured in that plastic. Otherwise it follows the print material you choose.
- A part that holds a body material cannot be opened by an older PartCraft, which would weigh it wrong.

## Make a separate body

Set an extrude's or a revolve's **Operation** to **New body** in its right panel (sweeps and lofts have it too). The new solid stays separate even where it overlaps the others. **Intersect** keeps only the overlap of the new shape with what is there.

Bodies are named after the feature that started them: "Extrude2". A copy is named after its original and the feature that copied it: "Extrude2, copy 1 of Move1". The names stay the same when you change sizes upstream, so the features that use a body keep finding it. With two or more bodies, the part panel (click empty space) lists them with their volumes.

## Rename or hide a body

Click empty space in the view to see the part panel. Its body list (shown when the part has two or more bodies) has a name box and a {{ui:Hide}} button on each row.

- **Rename:** type a new name in the box and press {{key:Enter}} or click away. Every panel then uses it: Combine, Move body, the patterns. Clear the box to go back to the name from the feature that made the body.
- **Hide:** click {{ui:Hide}} on its row. The body leaves the view and clicks go through it, so you can pick faces behind it. {{ui:Show}} brings it back; {{ui:Show all}} brings back every hidden body.
- **Invert hidden:** click {{ui:Invert hidden}} under the body list (also in the {{ui:Views}} menu) to show what is hidden and hide what is shown, in one step of {{ui:Undo}}. For example, hide the housing to work inside it, then invert to see only the housing; invert again to go back. With nothing hidden, every body is hidden and {{ui:Show all}} brings them back; with one body nothing changes. A body that cannot be hidden stays shown, and the status line says how many did. It is in Find a command, so you can give it a key.

Hiding only changes the view. A hidden body is still built, counted in the volume and the measurements, and written by the exports. Names and hidden bodies are saved in the part file, and each change is one step of {{ui:Undo}}.

**Leave hidden bodies out of exports.** Under the body list is a check box with that name. Off (the default, and how every older file behaves), STL, 3MF, STEP, GLB, OBJ and PLY write every body, hidden or not. On, those leave out the bodies you hid, and the status line says how many. Only those exports change: the screen, the volume, the list of bodies and the part's other exports stay as they are. The choice is saved in the part file (file version 8) and is one step of {{ui:Undo}}.

## Show a body's steps

Right-click a body in the view or its row in the body list and choose {{ui:Show its steps}}: the history lists only the steps that made that body. See **Show only the steps of one body** in the help on editing the history.

## Lock the shape

This is in the lab build, for 0.15.

A locked body keeps its shape, so a tool cannot change it by mistake.

1. Click empty space in the view to see the part panel.
2. Press **Lock** on the body's row in the **Bodies** list. A part with one body has the button under **See-through and picking**. You can also right-click the body in the view and choose **Lock the shape** (when the marking menu opens on the right button, use the button in the panel).
3. The row shows a lock. To change the body again, press **Unlock**.

Locking and unlocking are undo steps, and the lock is saved in the part. With a locked body:

- With a face or edge of a locked body selected, Fillet, Chamfer, Shell, Hole and the other tools that would change it are greyed out, and their tip says it is locked. When every body is locked, the through cuts are greyed out too.
- Lists of bodies for Combine (the body that changes), Split, Cells, Panels, Scale and Remove do not offer it.
- Some changes reach a body without being pointed at it: a cut through several bodies, a new extrude that joins it, a pattern, an equation or parameter, or an edit of an earlier feature or sketch. If the rebuilt part would have changed a locked body, the change is taken back and the status line says why. For a sketch, that happens when you leave the sketch, and takes back the edits made in it.
- Still allowed: hide and show, color, rename, see-through, measure, moving the whole body with **Move body**, copying it, and using it as a **Combine** tool. A locked tool body is always kept after the Combine.

The lock is checked while the **Exact Solids** add-on is on; with it off the status line says the lock is not checked. An older PartCraft does not open a part with a locked body, so it cannot drop the lock. The command line tools do not check locks, and locks on bodies of parts placed in an assembly have not been tried.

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

## Preview before Combine

This is in the lab build, for 0.16. With **Preview Combine and ready shapes before applying** ticked in Settings (it is on by default), {{ui:More}}, then {{ui:Combine}} does not make a step yet. The panel opens with the Operation, Target body, Tool bodies and Keep the tool bodies, and two buttons at the foot: **Apply** and **Cancel**. The History has no new step, nothing is saved or marked as changed, and the bodies it concerns are drawn see-through with the preview over them:

- **Join:** the parts of the tool bodies that stand out of the target, in green.
- **Cut:** the part of the target that the tools take away, in red. With **Keep the tool bodies** ticked the tool stays see-through; with it off, the tool is drawn as a thin outline because it goes away.
- **Intersect:** the part that the target and every tool share, in blue, and what is cut away, in red.

The colors differ in lightness as well as hue, so they can be told apart without color. Change the Operation, the Target body or the Tools and the preview follows. **Apply** (or Enter in the panel) makes one step, with the choices shown, and one Undo removes it. **Cancel** or Escape leaves everything as it was, and the selection stays. A change to the part (Undo, opening a file) or selecting another step also ends the preview.

The preview is worked out from the bodies' triangles (facets), so it differs from the exact result by about the facet size, and a body that only touches the target by a face shows nothing for that contact. The result you get is always the exact one from Apply. If the bodies are too large to preview quickly (about 300,000 triangles in all), the panel says "Too large to preview; Apply to see the result" and the bodies are only see-through. A Cut with a **Cut gap** shows the cut without the gap; the gap is added on Apply.

Clicking an existing Combine step in the History edits it live as before, with no Apply, and without the preview colors. Combine steps made by the assistant, a script or the Code view are still made at once. Turn the setting off and Combine makes its step at once, as in earlier versions. Without the Exact Solids add-on, Combine refuses as before.

## Combine options

This is in the lab build, for 0.16. At the foot of the Combine panel, the fold **Options** is closed. Leave it alone and the step is built, and saved in the file, exactly as before. It holds three choices:

- **Merge faces of the result.** Faces of the result that lie on one surface and touch become one face and the seam line goes. Use it after a Join of two bodies that share a face, so the top is one face. The merged face keeps the name of the larger part, so a sketch on it or a later fillet still finds it.
- **Tools: All at once / One at a time.** One at a time combines the tool bodies one after another. When one of them cannot be combined, the error names that tool and the tool is painted in the view, so you can see which one to fix. All at once says what it said before.
- **Tolerance (mm).** Empty means Automatic, which is exactly as before. A number lets gaps and overlaps up to that size count as touching: two boxes 0.005 mm apart become one piece with a Tolerance of 0.01. The most you can type is one hundredth of the bodies' largest size, and the line under the fold always says the figure used, because a tolerance hides real gaps. The Exact Solids add-on, which builds the bodies, builds a combine exactly and takes no tolerance: there the box is greyed out with a tip, and a file that carries one builds without it and says so.

**Stop.** A build that runs longer than a second shows **Stop** in the status line, next to the build chip. Click it and the build ends at once: the part on screen stays as it was before the step, and the step is marked "stopped" in the history with **Retry**. The kernel is started again by the next build, which takes a few seconds. Nothing half-built is shown or saved.

In a script, a Combine takes the options by name: `tolerance auto` or a number, `merge-faces yes|no`, `tool-order all|one-at-a-time`. A wrong value is refused with the list of what can be given.

## Cut with a gap

This is in the lab build, for 0.15. Use it when the two parts have to fit together: a pin in a hole, a board in a tray.

1. Choose {{ui:More}}, then {{ui:Combine}}, set **Operation** to **Cut**, and choose the target and the tool bodies.
2. Type the clearance in **Cut gap (mm)**, up to 10 mm. 0 is a normal cut.

The cut is made with a copy of each tool grown by the gap on every side, with sharp corners. A 10 mm pin with a gap of 0.15 leaves a hole 10.3 mm across, and the pin itself stays 10 mm. With a gap the tool bodies are always kept. If a tool's shape cannot be grown, the step says so and the part stays as it was. **Cut gap** needs Exact Solids.

## Keep the common part of a Cut

This is in the lab build, for 0.15. With the **Cut** operation, tick **Keep the removed material** and what the tools take out of the target (the part they share with it) stays as one more body, named after the Combine: "Combine1, removed". It follows the Combine and goes when you untick the box. **Keep the tool bodies** is separate: it keeps the tools whole. The same tick is on [Extrude cut and Revolve cut](topic:extrude-and-cut).

## Slide-in pocket

This is in the lab build, for 0.15. A nut, a magnet, a bearing or a board often has to be pushed into a part from the side. **Slide-in pocket** cuts the pocket where the body sits and a straight slot out from it, the shape of the body seen along the way in, with a gap all round. It needs Exact Solids.

1. Make the body that goes in, where it will sit: an extrude or revolve set to **New body**.
2. Choose {{ui:More}} in the Features group, then {{ui:Slide-in pocket}}, next to Combine. To have the bodies filled in, Shift+click first a face of the body that gets the pocket, then a face of each body that goes in.
3. In the right panel check the two body fields and set **Comes in from**. The arrow in the view shows the way out.
4. Set the **Gap** and the **Pocket back**, then look through the pocket in a section view.

For example, in a block 40 × 30 × 12 mm with a 10 × 10 × 4 mm body inside it, 5 mm from one side face, choosing that side cuts a pocket round the body and a slot 10.4 × 4.4 mm out through the face.

- **Target body** gets the pocket. **Bodies that go in** can be one or several; they stay in the part.
- **Comes in from** is the side the body slides in from: X, Y, Z, a reference axis, or **Pick** a flat face, a straight edge or an axis. The arrow in the view shows the way out, and the body comes in against it. **Flip** turns it round.
- **Gap (mm)** starts at 0.2 and can be 0 to 100. It goes all round the outline, so outside corners of the slot are rounded by it.
- **Pocket back: Flat** starts the pocket a gap behind the body, so the body always goes in. It suits nuts, boards and anything that is not the same front and back.
- **Pocket back: Fitted** follows the body itself from its middle back, for a body such as a round magnet seen from its side. The gap then applies to the slot only. When the body is wider at the back than further forward, the step says to use Flat instead. It checks sections of the back half, so look at an unusual shape in a section view.

The pocket follows the bodies: change the body, or move it in a **Move body** step placed before the pocket, and it is cut again. The step refuses, in words, a body that does not touch the target, a way in that is not straight, and a cut that would take away the whole target. It adds a note when nothing was cut (try **Flip**), and when a curved outline had to be cut as straight chords. Deleting the step that made a body that goes in asks first, and takes the pocket with it.

**Not built:** the default kernel, which keeps one solid; parts of an assembly; a curved or turning way in; a lid or a catch; a check of the wall left beside the pocket. Free-form bodies and printed fit are not tested: tune the gap on a test print.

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
5. **Offset** (0.15, in the lab): how far the cut is moved from the plane, in millimeters, along its normal. 0 cuts on the plane; a minus number moves it the other way.

**Move the cut in the view** (0.15, in the lab). Click the Split step in the history: an arrow stands on the cut. Drag it and the pieces follow; let go to set it (one undo step), or press Esc to put it back. A drag moves in whole millimeters (finer on a very small part). The box beside the arrow takes a number or an equation such as =width/2; while an equation drives the offset there is no arrow, and the {{ui:Offset}} box in the panel changes it. The offset is measured from the plane you picked, so the cut still follows that plane when the part changes. If the offset takes the cutting plane outside the body, the Split step shows a warning with the body's name and the body stays whole. There is no arrow for equal pieces or for a sketched line; the {{ui:Offset}} box still moves a line's cut.

**See inside the cut** (0.15, in the lab). Tick {{ui:See-through}} in the Split panel and the bodies this Split cuts are drawn see-through while its panel is open, with the cut faces outlined in blue; dowels stay solid. It is off until you tick it and this browser remembers it. It only changes the view: nothing is saved in the file, there is no undo step, and a body you had made see-through or hidden yourself stays as you set it. Select anything else and the normal look returns. {{ui:Split for printing}} has the same tick: the part turns see-through with the planes it will be cut on, and the window moves to the right side so you can see it.

Piece 1 is on the side the normal points to and piece 2 is on the other side. They are named "Extrude1, positive side of Split1" and "Extrude1, negative side of Split1". Each piece keeps its own id when you change a size upstream or add a feature, so a fillet or a cut that you made on one piece stays on that piece. The two volumes add up to the volume of the body that was split, exactly, and a hollow body keeps its cavity on both sides. A body the plane does not cross is left as it is; a plane that crosses no body is refused in words.

**A sketch as the cutter.** A sketch that holds one straight line cuts along that line: the plane through it along the sketch's normal, piece 1 on the left of the line's direction when you look down the sketch normal.

**Cut along a chain of lines or a curve** (0.15, in the lab). The sketch may hold an open chain instead: lines, arcs, splines, ellipse arcs and conics joined end to end. The chain is carried through the body square to the sketch plane and cuts it along its own shape, so an L of two lines gives two flat cut faces and a spline gives a smooth one. Construction geometry is left out of the chain.

1. Make a sketch on a plane or face that looks at the body the way you want to cut it, and draw the chain across it. Draw both ends to the outline of the body or past it.
2. Choose {{ui:More}}, then {{ui:Split}}, and pick the sketch as the {{ui:Cutting plane}}.
3. {{ui:Depth (0 = through)}} at 0 cuts through everything. A number cuts that far from the sketch plane, toward the body; the pieces then also share a flat face at that depth.
4. {{ui:Keep}} has {{ui:Both pieces}}, {{ui:Left of the chain only}} and {{ui:Right of the chain only}}. Left and right are as you see the sketch with its normal toward you, going along the chain from its end with the smaller x (then y) to the other end.

A chain that leaves the body and comes back can make three or more pieces. All of them become bodies, numbered in order of where they sit in the sketch (x, then y), and a piece keeps its number when you change {{ui:Keep}}. The Split is refused in words when an end stops inside a body, when the chain branches, has a gap, crosses itself or closes on itself, or when it cuts nothing in two. A chain has no {{ui:Offset}}, no drag arrow and no {{ui:Pieces}}.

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

What is not in Split: a closed shape as the cutter, a curved face or another body as the cutter, and setting the spacing of equal pieces by dragging. To cut one face in two and leave the solid whole, use [Split face](topic:split-face). Hiding a piece changes only the view. The file of a part with a Split is saved as a newer version (8), so an older PartCraft says so instead of dropping the feature; a Split into pieces or with a connector is saved as version 56, a Split with an {{ui:Offset}} other than 0 as version 78 (in the lab), and a Split with a {{ui:Depth (0 = through)}} other than 0 as version 82 (in the lab), for the same reason.

## Separate bodies

A body can hold pieces that do not touch: a slot cut right through a block leaves one body in two lumps, for example. {{ui:More}}, then {{ui:Separate bodies}} (Bodies group of the ribbon too) breaks it into one body for each lump, and keeps the step in the history. It needs Exact Solids (0.16, in the lab).

1. Choose {{ui:More}}, then {{ui:Separate bodies}}. Shift+click a face first and its body is the one to separate; with nothing picked, every body that is in several pieces is separated.
2. In the panel, tick the bodies to separate, or tick none for every body in several pieces. A body in one piece is left alone, with its own name, so nothing after the step loses it. The status line says how many bodies the step made, for example "2 bodies".
3. The pieces are named after the body with a number: "Extrude1, piece 1", "Extrude1, piece 2". The largest is first; pieces of equal volume go by the x of the middle of their box, then y, then z. A body's color, material and hidden mark go to every piece.

Each piece can then be renamed, hidden, moved, used in Combine, exported alone and filleted. Change the slot and the pieces follow: names and later steps stay on the same piece. Faces keep their names; a name that two pieces share (one flat face the slot cut in two) is told apart with the step and piece number, as Split does.

**Pieces that touch.** Solids that share a face are one lump and stay one body. Exact Solids does not build solids that meet only along an edge or at a point, so there is nothing to separate there. A closed hollow stays with the solid around it; a loose block inside the hollow becomes a body of its own.

**Limits.** One body is separated into at most 200 pieces; a body in more says so and the step fails. A locked body that you tick is refused; locked bodies and weld beads are left out when nothing is ticked. If no body is in several pieces the step stays in the history with the note "Every body is already in one piece" and builds nothing. Undo takes the step away; suppress it and the one body comes back.

**On the default kernel.** The body list there already shows each loose solid as its own row, so choosing Separate bodies says so in words and adds no step. A file with the step opened on the default kernel leaves it out and builds the rest. A PartCraft from before this step refuses the file and says it is newer; the file is marked newer only when the step is used.

## Move or copy a body

1. Choose {{ui:More}}, then {{ui:Move body}}. The newest body is ticked; tick the ones to move.
2. Choose the **Move** type:

| Move | What you set |
|---|---|
| Translate | **ΔX**, **ΔY**, **ΔZ** in millimeters |
| Point to point | **From** and **To**: click near the end of an edge, a point feature, or a spot on a face |
| Rotate about an axis | **Turn about** **Axis**: then **Axis** (X, Y, Z, an axis feature, or **Pick**: a straight edge, a circle or a cylinder) and **Angle (°)** |
| Turn by dragging a ring | In the Rotate move, a ring sits round the axis (the picked axis, or the line through the two points). Drag it: the angle box follows in 15° steps ({{key:Shift}} for any angle) and letting go sets the angle as one undo step. The angle box and the ring give the same result and save the same way. |
| Rotate about an axis, through two points | **Turn about** **A line through two points**, then **From**, **To** and **Angle (°)**: the body turns about the line through the two points, such as two corners of a slanted face. An older build that does not know this choice opens the file but turns about the axis the step held before. |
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

These moves work on bodies of one part. To move a part of an assembly onto another by their frames, use [Frame to frame between two parts](topic:build-assembly#frame-to-frame-between-two-parts); aligning faces, edges or axes across parts is done with joints. A move never changes a body's size: to make a body as big as another, use **Match size** (see Scale a body). A part that uses these moves is saved as file version 21, so an older PartCraft says so instead of leaving something out.

## Scale a body

1. Choose {{ui:More}}, then {{ui:Scale body}}, and tick the bodies.
2. Type a **Scale**, or untick **Uniform** and type **Scale X**, **Scale Y** and **Scale Z** (along the world axes).
3. **About** is the point that stays put: the center of the bodies' box, or a point you pick.

**Match size.** Tick **Match the size of another body** to make a size on the scaled body equal to a size on another body, by pointing instead of typing. Press {{ui:Pick}} for **Size on this body** and click a straight edge (its length), a round face (its diameter), or two parallel flat faces one after the other (the distance between them); then pick the same kind of size for **Make it equal to**, on another body. Tick **Along one direction only** to change just that size (the size's direction must lie along X, Y or Z); otherwise all three directions scale by the same factor. A diameter can only be matched in all three directions, because scaling one direction would make the circle an ellipse. The scale turns about the middle of the body, or keeps a **Fixed face** (a flat face) where it is. The factor is worked out again at every rebuild, so the body follows when either size changes. A size picked on the scaled body for the second field is refused in words (the two would depend on each other), and so is a factor that is not above zero. Curved edges are not matched. Needs Exact Solids; a part with this step is saved as file version 21, so an older PartCraft says so.

The same factor on all three axes is exact for every shape: a cylinder stays a cylinder, a sphere a sphere. Different factors are exact for bodies of flat faces and straight edges (a box, a prism, a wedge). A circle would become an ellipse, which Exact Solids does not build, so a curved body scaled by different factors is not approximated: the whole part is built on the default kernel instead, the Scale row says so, and the status line names the step. Scale factors must be more than zero (mirror with {{ui:Mirror}} instead).

## Offset a body

This is in the lab build, for 0.15. {{ui:Offset body}} grows or shrinks whole solid bodies by a distance, as one step of the history.

1. Choose {{ui:More}} in the Features group, then {{ui:Offset body}}. With faces selected, their bodies are chosen; otherwise every solid body is offset.
2. Type the distance in **Distance (mm)**, from -10 to 10. Above 0 grows the body on every face; below 0 shrinks it, and holes get bigger.

Corners stay sharp: a 20 mm cube offset by 0.2 measures 20.4 mm each way, and offset by -0.2 it measures 19.6 mm. The body keeps its name and its face names. Change the distance in the history and the part rebuilds.

A shape that cannot be offset is refused in words and the part stays as it was: a shrink larger than half a wall, a result that would cut through itself, or faces the exact kernel cannot move and keep joined. {{ui:Offset body}} needs Exact Solids; the default kernel cannot do it. To move only the sides of an extrusion, change its sketch.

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

## Boundary fill (0.15, in the lab)

{{ui:Boundary fill}} (More) turns a space that bodies, planes and surfaces close off into a body: the inside of a hollow box with its lid on, the bore of a tube between two plates, a length of an open bore between two planes, or the box inside six flat surfaces that overrun each other.

1. Choose {{ui:More}}, then {{ui:Boundary fill}}. The built reference planes are taken along (the last ten if there are more). In **Planes** add base planes or reference planes from the list, or {{ui:Pick in the view}} and click flat faces or planes (the pick stays armed for more); {{ui:Remove}} drops those you do not want. Up to ten planes. A plane across a face cuts the space along the whole plane, not only where the face is.
2. **Surfaces** lists the surfaces drawn in the Surfaces workspace; all that are shown are ticked. Untick any that should not close a space off. A surface counts only as far as it reaches: a gap leaves the space open. Surfaces that meet edge to edge count as closed. When you change a surface, the step is built again.
3. With Exact Solids, **Bodies** chooses which bodies close off the spaces (none ticked: every body).
4. **Enclosed cells** lists each closed space with its volume and shows it see-through in the view. Tick a cell to keep it. The bodies around it stay.

A cell is a space cut out of the box around the bodies and surfaces that does not reach the outside of that box. A tube that is open at both ends encloses nothing until planes or bodies close it, and the step says "Nothing is enclosed". Example: a tube with a bore of radius 8, closed by plates at its ends 40 apart, has one cell of pi x 8² x 40 = 8042 mm³; the same tube left open, with two planes 15 apart across it, has one cell of pi x 8² x 15 = 3016 mm³.

A kept cell is remembered by a point inside it, so it follows when sizes change. If a change leaves that point outside every cell, the step names the cell and you can remove it or tick a cell again.

**Exact Solids decides what a kept cell becomes.** With it on, each kept cell is a body of its own, with exact volume. Without it the part is one solid: the whole part closes off the spaces, a kept cell is filled in and joined to the part, and curved walls are flat facets, so volumes are a little under the exact figure.

**Surfaces and Exact Solids.** With Exact Solids on, flat and cylindrical surfaces cut with their true shapes, so volumes are exact. Any other surface shape is cut from its triangles, the part is then built as without Exact Solids, and the step says so. Without Exact Solids every surface is cut from its triangles: flat ones stay exact, curved ones give volumes a little off the exact figure. Gaps narrower than 0.1 mm may count as closed.

Example: a cylinder surface of radius 10, crossed by two flat surfaces 40 apart, has one cell of pi x 10² x 40 = 12566 mm³. A part with a Boundary fill cannot be opened by an older PartCraft, which refuses the file as newer.

## Web

{{ui:Web}} (More) makes thin walls from the open lines, arcs, splines and elliptical arcs of a sketch, several at once: inside a hollow part, ribs that run from wall to wall. Webs along splines and ellipses are in the lab build (0.15).

1. Draw the curves in a sketch on a plane across the part (lines, arcs, splines and parts of ellipses, each chain open; several separate chains are fine). The walls rise along the sketch's normal across the whole part, like a rib's thickness in the other direction.
2. Select the sketch and choose {{ui:More}}, then {{ui:Web}}. Set the **Thickness**, and on which side of the curve it lies: **centered**, **to the left**, **to the right**, or **on both sides** (twice the thickness). A chain is read from its lower-left end, so left and right follow the drawing. Corners between lines are mitred; an arc, spline or ellipse has to meet its neighbors tangentially.
3. **Join to the body** adds the walls to the body; with it off every wall is a body of its own.

Each chain is carried on past both ends by a tangent line and cut by the body, as a rib is: the walls are the pieces the body closes in, so a wall runs on until it meets the faces that bound it; pieces that would run out of the part are dropped. A box 100 x 60 x 20 shelled 2 mm with one line across it at x 50 and a 4 mm centered web gains 4 x 56 x 18 = 4032 mm³. A **circle** is a closed thin wall: a ring around it, up to the faces that close it in (a circle of radius 10 on the floor of a tray, 4 mm centered, makes a ring from radius 8 to 12). A thickness that leaves no inner circle is refused and the radius is named. A **whole ellipse** or a **closed spline** makes a ring the same way. A wall along a spline or an ellipse keeps the set thickness, measured square to the curve: a side that lies on the curve is the curve itself, and an offset side is fitted to within 0.00001 mm, so the part is shown as approximate. A bend tighter than the offset is refused and its radius is named, as are a chain that crosses itself and walls that would cross. A conic in the sketch is not built: the whole part is built on the default kernel instead and the status line names the step. A part with several bodies is not built either. On a solid block there is no free space and the step says so. It needs Exact Solids.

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

## Weld beads (0.15, in the lab)

{{ui:Weld}} (Features, {{ui:More}}) makes weld beads as bodies on the joints between the bodies of a part, all joints in one step. It needs the Exact Solids add-on. Make the parts to be welded as separate bodies ({{ui:Extrude}} with {{ui:New body}}), then choose {{ui:Weld}}. In the PRO-cad1 Ribbon layout, press {{key:Ctrl+K}} and type **weld**. A worked example: [Try it: weld an upright to a base plate](topic:weld-a-plate).

- **The joints** are listed in the panel, all ticked. Untick the ones you do not want welded. {{ui:Find joints}} ticks them all again, and {{ui:Untick all}} clears them.
- **Fillet weld:** where two flat faces meet at an angle, a triangular bead with the {{ui:Fillet leg (mm)}} you type on each face.
- **Edge weld:** where two plates lie in one plane and meet edge to edge, a rounded bead of the {{ui:Edge weld width (mm)}} and {{ui:Edge weld height (mm)}} you type, along the seam on each face. The height is at most half the width.
- **{{ui:Bead}}:** {{ui:Continuous}}, or {{ui:Tacks}} of a {{ui:Tack length (mm)}} at a {{ui:Tack pitch (mm)}}, spread evenly over each joint. The panel gives the number of beads or tacks and their total length.
- **{{ui:Intermittent}}** (0.16): welds of the {{ui:Weld length (mm)}} you type, one every {{ui:Pitch (mm)}} (center to center, never less than the length), starting at the start of each joint. A joint shorter than one weld gets one weld over its whole length. Under {{ui:On both sides of a plate}}, {{ui:In line}} puts the welds on the two sides of a web opposite each other; {{ui:Staggered}} moves the welds on the second side half a pitch along, so none faces another through the web. A joint with nothing on its other side runs from its own start. Example: a 200 mm web on a plate, 50 mm welds at a 100 mm pitch, gives four welds and 200 mm in all, at 0 to 50 and 100 to 150 on one side and, when staggered, 50 to 100 and 150 to 200 on the other. The step is saved as file version 152, so an older PartCraft refuses it rather than weld it continuous.
- **{{ui:Largest gap (mm)}}:** bodies this far apart or closer are still joined. Across a gap the bead is made that much larger, so it reaches both.
- **Something in the way:** where another body covers part of a joint, only the free stretches are welded.
- With {{ui:Bodies to weld}} none ticked, every body counts. Beads are never taken as parts to weld.

A bead is its own body: it is not joined to the plates, so it has its own volume and can be hidden, or exported alone. It is worked out again at every rebuild, so it follows when the parts change. Not made: welds on round or curved joints, joints between the parts of an assembly, flare groove, seam, spot and projection welds, and welding symbols on drawings from the beads.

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
| **Spacing** | Equal (spread to the end of an open path, or all round a closed one), a set distance (measured along the path), **Straight-line distance** (in the lab: measured straight from each copy to the next; see [Path pattern](topic:patterns-mirror#path-pattern-along-a-surfaces-curve)), or **Over a length**: type how far along the path the last copy sits and the copies between are spread evenly, measured along the curve. The length takes parameters and equations, and the panel shows the spacing in use. A length longer than the path is refused with the path length named; on a closed path the whole way round is refused too (use Equal for that) |
| **Orientation** | Follow the path (each copy turns with it) or Fixed (copies stay parallel) |
| **Reverse direction** | Go the other way along the path |

The copies start where the path passes nearest the original and are spaced by length along the curve. Over a length needs a Count of 2 or more, and a part that uses it is saved as file version 45, so an older PartCraft refuses it instead of spreading the copies to the end of the path.

Linear and circular patterns copy bodies too, with Exact Solids: tick **Copy bodies** in their panel and choose the bodies; each copy is a new body named after its source and the pattern ("Extrude1, copy 2 of LPattern1"), even where copies overlap.

## Limits

- Bodies need Exact Solids; the default kernel keeps one solid and says so.
- Exact Solids builds a New body on extrude, revolve, sweep and loft, and Combine, Move body, Scale body, Split, Cells, Panels from a body, Web, Bounding body and Remove body. It does not build a path pattern along a spline, ellipse or conic, a Scale by different factors of a curved body, or a cut or intersect by a sweep or a loft when the part has several bodies; each of these makes the whole part fall back to the default kernel, said on the step and in the status line.
- A part with several bodies cannot be mirrored as a whole yet, and a {{ui:Rib}} needs a part with one body; mirror the features instead.
- An extrude that adds a shape which stays clear of the body (or bodies) starts a body of its own; one that touches a body joins it, and one that touches two joins them into one. Choose **New body** to keep a shape separate even where it touches.
- Combine works on solids only. Surface bodies are joined with {{ui:Stitch}}.

See also [Reference planes, axes and points](topic:reference-geometry) for points and planes "between objects", and [Pattern and mirror features](topic:patterns-mirror).
