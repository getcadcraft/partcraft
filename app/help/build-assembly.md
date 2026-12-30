---
title: Build an assembly with joints
summary: Start an assembly from a part, insert copies and other part files, join them with rigid, revolute, slider, cylindrical, planar, ball and pin-in-slot joints on flat faces, center joints on axes, a tangent joint that keeps a cylinder or a ball touching a face, edit a part in place and save the assembly.
section: tasks
order: 110
keywords: drag the joint mark, move a joint point, snap a joint, offset from a face, offset from an edge, measure offset from, joint origin, joint on a corner, joint on an edge middle, joint at a circle center, joint at a hole center, joint on a ring, torus joint, o-ring groove, ring center, move a held part, remove joints and move, held by its joints, joint offset, snap joint to a corner, new, new design, design kind, part or assembly, what are you starting, assembly cut, hole through parts, cut through assembly, drill through plates, slot through parts, match drill, frame to frame, place by frames, corner to corner, offset and turn, held part, unload part, load part, unloaded part, big assembly, large assembly, lightweight, open all unloaded, rigid group, lock parts together, group parts, move parts as one, drag only this part, joined parts follow, what dragging a part moves, nothing moves, stop parts moving when dragged, lock dragging, keep with this assembly, joint face changed, hole diameter changed, place a part, place on a face, preview, ghost, grid of positions, fill positions, hole pattern positions, baseplate, drag on a face, drag onto a face, move a part onto a face, land flush, mate by dragging, component pattern, linear pattern, circular pattern, pattern along a path, path pattern, curve pattern, mirror component, mirrored part, mirror sub-assembly, two directions, grid pattern, rows and columns, repeat on matching holes, pin in every hole, leave out copies, opposite hand, left hand, right hand, pattern components, link array, repeat a part, assembly, assembly state, states, named state, snapshot, display state, replace part, replace component, swap a part, substitute, new version of a part, needs a new place, mate, mates, joint, loop, closed loop, linkage, four-bar, mechanism, pose a mechanism, drag a part, move point, pin a joint, joint limits, robot arm, rigid, revolute, slider, cylindrical, planar, ball, ball joint, spherical, pin slot, pin in slot, insert component, grounded, fixed, concentric, coincident, tangent, tangent joint, touching, roller, ball on a plate, cam follower, pin in a bore, rolls, edit part, in context, partcraft-asm, invert hidden, show hidden parts
---

An assembly puts parts together. In PartCraft, **joints** place the parts: each joint sits on a flat face of each of two parts and puts them face to face. A revolute joint lets one part turn, a slider lets it slide, a rigid joint holds it.

## Say what you are starting

{{ui:New}} gives you an empty part at once and asks **What are you starting?**

- **Part**: one solid thing, drawn and shaped here.
- **Assembly**: parts you already have, placed and joined. PartCraft opens an empty assembly; add the first part with {{ui:Insert}}.
- **Part and assembly**: you draw the part first. When it has a solid, choose {{ui:Assembly}} to start its assembly. The part and the assembly are saved as two files, as always: one file does not hold both.

Your last choice is preselected, so {{key:Enter}} accepts it. {{key:Esc}}, or just starting to draw, leaves a part. Tick **Don't ask again** to have New use your pick from then on; **Ask what a new design is** in Settings brings the question back. Opening a file, from a link or by dropping it, never asks.

To change the kind later, choose {{ui:Design kind}} in the File buttons. Nothing is deleted: picking Assembly for a part with work in it puts that part into a new assembly, and {{ui:Close}} in the assembly buttons returns to the part. An assembly that already holds parts cannot be turned into a single part.

The recent files list and the Documents list show a small icon for each kind. A file is a part or an assembly by what it holds; **Part and assembly** is kept in the file, and its icon appears once this browser has opened or saved the file.

## Start an assembly

1. Build a part with a solid (an empty part cannot go into an assembly: "Build a solid first, then put it into an assembly.").
2. Choose {{ui:Assembly}} in the toolbar.

The status bar says "Assembly started with Part1 as the grounded part. Insert more parts (Add copy, Insert, or Edit › Duplicate), then Joint them." The left panel now lists **Parts** and **Joints**, and the toolbar shows the assembly tools. The sketch and feature tools hide.

The first part is **grounded**: it never moves, and everything else is placed relative to it.

The {{ui:Code}} button shows the assembly's placed parts and joints as text that you can edit (in the lab): see [An assembly as text](topic:code-view).

## Insert parts

- {{ui:Add copy}} inserts another copy of the selected part (or of the last one). Copies share one part: edit it and every copy changes.
- {{ui:Copy as new part}} (beside {{ui:Add copy}}, or right-click the part) makes a separate part from the selected one, so it can be changed on its own. The new part takes the features, parameters, configurations, material and colors, gets the next free name (`Bracket (2)`) and its own line in the parts list, and is placed once beside the others with no joints. It does not take over the part number (with automatic numbering it gets the next one). {{ui:Undo}} removes the part and its placement in one step. The copy of a part linked to a file is stored in this assembly and is not linked. Cuts made at assembly level belong to the placed copy they were made on and are not carried over; cuts made inside the part are. A mirrored part cannot be copied this way: copy the part it was mirrored from. Only one part is copied at a time; joints between parts are not copied.
- {{ui:Duplicate}} ({{key:Mod+D}}) in the Edit group does the same for the selected part. {{key:Mod+C}} and {{key:Mod+V}} copy a part and paste it beside the others, in this assembly or another one; {{key:Mod+Shift+V}} pastes it in the same place. See [Copy, paste and duplicate](topic:copy-paste).
- {{ui:Insert}} inserts a part from a `.partcraft.json` file on your computer. The part is copied into the assembly. Several files can be chosen at once: see **Insert several files at once** below.
- {{ui:Place}} shows a part on a face before you click: see **Place a part on a face with a preview** below.

**Insert several files at once** (in the lab build). In the file chooser, hold {{key:Mod}} and click each file, or click the first and {{key:Shift}} + click the last, then confirm. The parts go in one after another, in the order the chooser gives them (which is not always the order you clicked), each 20 mm to the right of the one before. The status line counts them, {{ui:Insert}} waits until they are all in, and the last one is left selected.

- A part with configurations asks which one, naming the file and its place in the batch. {{ui:Cancel}} leaves that file out.
- A file that cannot be read, or has no solid, is left out and the others still go in. The status line names each one with the reason.
- An assembly file among them asks its usual question and comes in as a sub-assembly.
- A sub-assembly brings the [conversation its file keeps](topic:conversation-with-the-part#in-an-assembly), read only; the assembly can keep one of its own.
- No click-to-place step starts, even for a part that remembers how it mates. Join those afterwards.
- One {{ui:Undo}} takes the whole batch out. (If you change the assembly yourself while files are still going in, each file is its own step.)
- At most 50 files go in at once. Choose more and the first 50 are taken; the status line says how many were left out.

{{ui:Insert part here}} on a line of the parts list takes one file.

New parts appear 20 mm to the right of everything already there, and stay there until a joint places them. A part with no joint can also be moved by hand: typed values or arrows you drag (see [Parts list, exploded views and moving parts](topic:assembly-bom-explode)).

## Place a part on a face with a preview

{{ui:Place}} shows the part where it will go before you click. It is in the lab build. In the PRO-cad1 Ribbon layout the button is {{ui:Place a part on a face…}} on the {{ui:Assembly}} tab. For a worked example with pictures, see [Try it: place stops on a plate and fill a grid](topic:place-parts-on-a-plate).

1. Choose {{ui:Place}} in the Assembly group. A card opens over the view.
2. Under {{ui:Part}} pick a part already in the assembly, {{ui:Standard part…}} (then the standard and the size) or {{ui:Part file…}}.
3. Move over the model. A see-through copy follows the pointer. On a flat face it sits with its base on the face, and snaps to the face center, corners, edge middles and hole centers. The card says where it is.
4. Press {{key:R}} or turn the wheel to turn it in 15° steps ({{key:Shift}} for 90°). Press {{key:F}} to flip it. While you are placing, the wheel turns the part instead of zooming: zoom with {{key:Mod}} + wheel or a pinch.
5. Click. The part is inserted there with a joint to that face. Keep clicking to place more; press {{key:Esc}} to end. Nothing goes into the assembly, or into Undo, before a click.

**Base face.** The base is the part's lowest flat face along its own up (Y) direction, or the bottom of its box when it has none that way. Pick another under {{ui:Base face}}.

**Joint.** {{ui:Planar (slides on the face)}} keeps the part on the face and lets it slide and turn there. Select the placed part and drag it in the view to slide it; the move is one Undo step. {{ui:Rigid (held where placed)}} holds it where you put it.

**Planes.** Tick {{ui:Also place on base and reference planes}} to see the first part's base planes and every part's reference planes, and to place on them where no face is under the pointer. Over empty space the part floats, and a click places it with no joint, as it does over a curved face.

**Overlap.** The preview turns red when the box around it overlaps the box around another part. This is a quick test of boxes, not of shapes: use {{ui:Clash}} to check the shapes.

**Screws, washers, nuts and other parts that know how they mate** go into a hole (or onto a shaft) that fits them by the same rule as **Fasteners and parts that snap** below; Turn, Flip and the joint choice do not apply there.

### Drag a placed part onto a face

A part that is already in the assembly can be picked up and set down on a face the same way. It is in the lab build.

1. Select the part and choose {{ui:Drag onto a face}} in its properties panel. A card opens over the view.
2. Choose the {{ui:Joint}}: planar slides on the face afterwards, rigid holds it.
3. Press on the part and drag. It turns see-through and follows the pointer. Over a flat face of another part it lies flat on it and snaps to the face center, corners, edge middles and hole centers.
4. Release. The part stays there with a joint to that face, as one Undo step. {{key:Mod+Z}} puts it back.

**Which face goes down.** The face you press on. Press {{key:F}} (before or during the drag) to use the opposite face instead: seen from above, press the top of a block and then {{key:F}} to set it down the right way up. If you press on a curved surface, the part's base goes down. {{key:R}} or the wheel turns it.

**Planes.** The card has the same {{ui:Also place on base and reference planes}} box as {{ui:Place}}. With it ticked you can also drop the part on one of those planes where no face is under the pointer.

**It stays where it was** when you press {{key:Esc}}, or release where nothing can take it: empty space or a curved face.

**Parts that are not picked up this way.** The fixed first part, a part held to it by a joint (directly or through other parts: remove that joint first; a part on a planar joint alone can still be slid on its face), a pattern, mirror or hole-set copy, and a member of a sub-assembly or rigid group. The status line says which. Parts already joined to the one you drag come along when it lands on a part that is joined to the first part. A whole sub-assembly cannot be dragged onto a face.

## A grid of positions

A grid is a set of places on a face or a plane that you fill one at a time or all at once: feet on a base, standoffs on a plate, bins on a baseboard.

1. In the Place card choose {{ui:Grid on a face…}} and click a flat face (or a plane).
2. Type {{ui:Spacing X (mm)}} and {{ui:Spacing Y (mm)}}. Cells of that size are laid from a corner of the face, with a position in the middle of each whole cell: a 200 × 120 face at 40 × 40 has 5 × 3 positions. {{ui:Origin corner…}} starts from another corner. Or choose {{ui:Read from the part}}: a regular field of equal holes or pockets on the face gives the spacing and the positions.
3. Choose {{ui:Keep grid}}. The grid is saved with the assembly and listed under **Position grids** in the tree. Click it there to use it again; the small × removes it (the parts stay).
4. With the grid in use the preview jumps from position to position. Click to fill one. A position where a joint already holds a part is marked as taken.
5. {{ui:Fill row}} puts one on each free position of the row you last pointed at, {{ui:Fill all}} on every free position. Either is one Undo step. Each is an ordinary part with its own joint, so the parts list counts them all.

A grid holds up to 2,000 positions, and an assembly keeps up to 100 grids. A PartCraft version without grids opens the assembly without them.

Grids on curved faces and positions read from a table are not built. The card does not take a part from the library or **My objects**: choose a part already in the assembly, a standard part or a part file. On a touch screen there is no preview before the tap: a tap places the part at once.

## Place a part in one of its configurations

When a part with more than one [configuration](topic:design-tables) is placed (by starting the assembly from it, {{ui:Insert}} or {{ui:Add copy}}), PartCraft asks which one, with the one the part shows first. Only that placement takes the values: the part file is not changed. A bracket placed as M6 and again as M10 shows both sizes side by side, is listed as `Bracket (M6)` and `Bracket (M10)`, and has two lines in the parts list.

To change it later, select the placed part and pick another under **Configuration** in its properties panel, or right-click it and choose {{ui:Change configuration…}}. The joints are placed again; if one no longer fits (its face or hole is gone) the status line names it. A component pattern changes as a whole. A mirrored copy, and a fastener placed on matching holes, follow what they were made from.

{{ui:Edit part}} on one of them changes the part, and its other configurations follow. If you type a different value for a size its configuration sets (without {{ui:Update}}), that placement stops being in the configuration and PartCraft says so. If the part no longer has a configuration by the stored name, the part is built as saved and a warning names it.

An assembly that holds a named configuration is saved as a newer file version: an older PartCraft says so instead of opening it. The assembly itself can have configurations too, in a table: see the section Configurations of the assembly: a table, below. For a worked example, see [Try it: one plate in three sizes](topic:plate-in-three-sizes).

## The Form of a placed part

When the part has a [parameter form](topic:param-form), a selected copy shows that form in its properties panel. Set a value and only this copy changes; copies with the same values share one build, and {{ui:Reset}} returns to the part's own values. The parts list shows each set of values on its own line.

The joints also give a build order: see [Assemble: the build order, step by step](topic:assembly-bom-explode#assemble-the-build-order-step-by-step).

## Join two parts

1. Choose {{ui:Joint}} or press {{key:J}}. The right panel says **New joint**.
2. Click a flat face on the first part. It highlights.
3. Click a flat face on the second part.

The second part jumps so its face lies against the first part's face, facing it. The joint appears under **Joints**, for example "Revolute1", and the right panel shows its settings.

- If both faces were made by revolves, the joint starts as **revolute**; otherwise **rigid**. Change it after.
- A part can carry named points to join to: instead of a face, click a [connector's](topic:connectors) mark. A connector that suggests a joint kind sets it.
- Curved faces cannot be picked: "That face is curved. Pick a flat face (to turn about a hole or a revolve's axis, choose it in the joint afterwards)."
- {{key:Esc}} cancels a joint you have started (or click a part in the list on the left).

### Joint settings

| Setting | What it does |
|---|---|
| **Type** | One of the joints in the table below |
| **Angle (°)** | Turns the second part about the joint's axis (square to the faces) |
| **Offset (mm)** | Moves the second part along the axis, away from the face (negative values push into it) |
| **Offset X (mm)**, **Offset Y (mm)** | Rigid, Revolute, Slider and Cylindrical joints: shifts the second part across the axis, along the X and Y of the first face. The part then turns or slides about the shifted axis. Leave at 0 to keep it on the axis. Like Offset, they take a formula such as `=gap` |
| **Along X**, **Along Y**, **Tilt about X**, **Tilt about Y**, **Along the slot**, **Slot direction** | The other values, shown for the joints that use them |
| **Center on** (for each side) | Where the joint's axis crosses the face: "The face's own origin", the axis of a revolve ("Axis of Revolve1") or one hole's axis ("Hole1, hole 2") |

Every value a joint lets move has a drag slider under its box; the others are set once.

| Joint | What moves | Set once |
|---|---|---|
| **Rigid** | nothing | Angle, Offset, Offset X and Y |
| **Revolute** | Angle (a hinge) | Offset, Offset X and Y |
| **Slider** | Offset (a drawer) | Angle, Offset X and Y |
| **Cylindrical** | Angle and Offset (a shaft in a plain bearing) | Offset X and Y |
| **Planar** | Along X, Along Y across the face, and Angle (a part sliding on a table) | |
| **Ball** | Angle (spin) and Tilt about X and Y, about the joint's center (a ball joint) | |
| **Pin in slot** | Along the slot and Angle (a pin in a straight slot) | Slot direction: the slot's angle from the face's X |
| **Tangent** (made with its own command: [Keep a round face touching](topic:build-assembly#keep-a-round-face-touching)) | Along X, Along Y and Roll; or Around, Along, Rise and the turns, by the two faces | Axis direction (a cylinder on a flat face) |

The X and Y of a face are those of the first part's face; the joint's center is set by **Center on**.

"The face's own origin" is the part's origin projected onto the face, which is often not where you want the parts to line up. For round parts and pins, set **Center on** to the revolve's or hole's axis on both sides: the axes then line up, like a concentric mate.

### Example: two flanges bolted face to face

1. Open the flange part (a revolve with a circular pattern of holes) and choose {{ui:Assembly}}.
2. Choose {{ui:Add copy}}.
3. Press {{key:J}}, click the flat face of the first flange's disc (the face the bolt holes start from), then the same face on the second flange. The faces were made by the revolve, so the joint is revolute.
4. Set **Center on** to "Axis of Revolve1" for both sides. The flanges now share an axis.
5. Type `22.5` in **Angle (°)** to line up the bolt holes, or drag the slider.

## Flush, Faces level and Center the faces

**Flush** brings two flat faces together without sliding the part sideways. A lid held above a box, a little off to one side and tilted, ends up resting on the box, still off to that side.

1. Choose {{ui:Joint}} or press {{key:J}}.
2. In **Joint kind** choose **Flush**.
3. Click a flat face on the first part, then a flat face on the second.

The second part turns by the smallest amount until the faces are against each other, then moves straight towards the first face until they touch. The part's middle does not move sideways. The joint made is a **Planar** joint, so you can still drag the part across the face and turn it. If the second part is the fixed part, or already held by joints and the first is not, the first part moves instead.

**Faces level** does the same with both faces pointing the same way, so both end up on one plane: two boards side by side with their tops even. An existing joint between two flat faces can be changed to Flush or Faces level in its **Type** box.

**Center the faces** (a tick on a Flush, Faces level or Planar joint) keeps the middle of one face on the middle of the other. The middle of a face is the centroid of its outline, with holes counted. It follows: when a part is edited and the face grows to one side, the other part moves to the new middle. The part can then turn but not slide. Untick it and the part stays where it is.

Without the tick, **Along X** and **Along Y** are measured from the face origin (the part's origin projected onto the face), so editing a part can shift a flush part across the face. Use Center the faces when it has to follow.

- This is not the [Center joint](topic:build-assembly#center-a-part-between-two-faces), which puts a part midway between two pairs of faces (a tab in a slot). Center the faces lines up the middles of two faces that touch.
- There is no gap value: a planar joint has no offset.
- Faces level and Center the faces are kept in the file as a newer assembly file version; an earlier PartCraft says so instead of opening it. A Flush joint without them is an ordinary Planar joint.
- A face in several separate pieces: the piece nearest the other part is used.
- The Code view writes `center` after an end and `level` at the end of the joint's line. An assistant can make these joints with `assembly_joint`.
- Not covered: curved faces, connectors, corners and edges. Not tested: joints inside a closed loop and very large assemblies.

## Keep a round face touching

A **tangent** joint keeps a cylinder or a ball touching another face while the part is free to roll and slide the ways that contact allows: a roller on a plate, a follower on a round cam, a ball on a table. It is in the lab build. For a worked example with pictures, see [Try it: keep a roller touching a plate](topic:tangent-joint-roller).

1. Choose {{ui:Tangent}} in the Assembly toolbar ({{ui:Tangent joint}} on the {{ui:Assembly}} tab of the PRO-cad1 Ribbon layout, or in the panel after pressing {{key:J}}).
2. Click the **round face** of the part that moves: a cylinder or a ball. A ball can ride on a cylinder but not the other way round, so for that pair click the ball first.
3. Click the face it stays on: a flat face, a cylinder or a ball of another part.
4. The part moves the shortest way until the two faces just touch.

Tick **Inside** when the first part sits inside the second (a pin in a bore, a ball in a tube). The first part must be the smaller one; a pin larger than the bore is refused.

| Faces | What moves |
|---|---|
| Cylinder on a flat face | Along X, Along Y and Roll. **Axis direction** turns the cylinder on the face |
| Ball on a flat face | Along X, Along Y and the three turns (Angle, Tilt about X and Y) |
| Cylinder on a cylinder | Around, Along and Roll; the two axes stay parallel |
| Ball on a cylinder | Around, Along and the three turns |
| Ball on a ball | Around, Rise and the three turns |

Type a value, drag its slider, or select the part and drag it in the view: it stays touching. The diameters are read from the parts, so a part changed to another diameter still touches after the rebuild. Limits work as on other joints. The {{ui:Clash}} check reports the two parts as touching, not as clashing. It allows for the facets of the round face, so a very shallow overlap somewhere else between the same two parts can also read as touching.

- A flat face counts as its whole plane, and a cylinder as endless: a part can be slid past the edge and stays at the same height.
- A tangent joint cannot close a loop. Two parts already held to each other through other joints are refused, and so is another joint that would close a loop over a tangent one. Where a rigid group or a sub-assembly closes one, the tangent joint is listed under the joint problems and left out until the loop is opened.
- A file with a tangent joint is saved as a newer assembly file version; an earlier PartCraft says so instead of opening it. A file without one is written as before.
- A robot description export leaves tangent joints out and says so.
- Not built: cones, tori and free-form faces, cams that are not round, and tangent between edges. Not tested: more than 200 joints, and Studio windows.

## Center a part between two faces

A tab 20 wide goes into a slot 24 wide and sits in the middle, 2 clear on each side. Change the slot to 30 and the tab stays in the middle, with no number to retype.

1. Choose {{ui:Center}} in the Assembly toolbar (or search for "center" in the command search).
2. Click the two sides of the slot on the first part. The two faces must be parallel: they may face each other or face the same way.
3. Click the two sides of the tab on the second part. Press {{key:Enter}} after one face to use that face alone, for example to center a part on one face or reference plane of the other.
4. A **planar** joint is made between the two middle planes: the part slides along and across the middle plane and turns in it, but stays centered. Change the type like any joint; Rigid holds it still.

In the joint's panel each end with two faces shows {{ui:Pick first face again}}, {{ui:Pick second face again}} and {{ui:Use one face only}}. Each change is one Undo step.

- Two faces count as parallel within 0.5°. A face that is not (a chamfer, say) is refused: "These two faces are not parallel." and nothing changes. A joint whose faces stop being parallel after a part is edited is listed under the joint problems and its part stays where it was.
- A file with a Center joint is saved as a newer assembly file version; an earlier PartCraft says so instead of placing the part on the first face. A file without one is written as before.
- Not covered: curved faces, edges or points, and more than two faces on a side. A joint inside a closed loop, Exact Solids and very large assemblies are not tested with it yet.

## A joint on a corner, the middle of an edge or the center of a circle

This is in the lab build.

While a joint is being made ({{ui:Joint}}, or {{key:J}}), move the pointer over a flat face:

- near a **corner** of the face, a mark shows on the corner;
- near the **middle of a straight edge**, the mark shows on the middle;
- on or near the **rim of a hole** or another round edge (from the face or from the hole's wall), the mark shows at its center.

Click, then do the same on the other part. The two points meet and the two faces face each other, as with any face joint. A click further inside a face picks the whole face, as before. The mark is about ten pixels wide, so zoom in on a small face. No connector is made on the part.

In the joint's panel, {{ui:Center on}} for that side says what the joint sits on, for example "the center of a circle". Choose "The face's own origin" or an axis there to drop the corner, edge or circle; {{ui:Undo}} brings it back.

In the joint's panel, {{ui:Offset X (mm)}}, {{ui:Offset Y (mm)}} and {{ui:Offset Z (mm)}} move the second part from that point, along the directions of the first part's face: X and Y lie in the face (on a face square to the part's axes, X runs along one of its edges) and Z stands square to it. Rigid, revolute, slider and cylindrical joints have X and Y.

The joint follows the corner, edge or circle when the part is edited. If it is gone (the hole removed, say), the joint is listed under the joint problems with "The corner or edge this joint sits on is gone", and the part stays where it was. An assembly with such a joint is saved as a newer file version, so an earlier PartCraft refuses it instead of moving the part to the middle of the face.

### A joint on the center of a ring

A ring face (a torus: an O-ring, the groove it sits in, a rounded collar) has no flat face and no rim at its middle. While a joint is being made, point at such a face: a mark shows at the **center of the ring**, with the ring's axis. Click it, then click the ring face on the other part: the two centers meet and the two axes line up, as a {{ui:Rigid}} joint to start with; change it to {{ui:Revolute}} or another kind in the joint's panel.

- The ring is offered when its face goes more than half way round its axis. A quarter turn, such as the rounded corner of a swept shape, offers no center.
- Very close to a rim of the face, the rim's circle center is offered instead.
- The joint follows the face when the part is edited: move the groove and the ring goes with it. If the face is gone, the joint is listed under the joint problems and the part stays where it was.
- An assembly with a joint on a ring is saved as a newer file version, so an earlier PartCraft refuses it instead of guessing.

### Drag the joint's mark

Select a joint (or, while making one, pick its first face) and a mark shows where the joint sits on the first part's face. Drag the mark to move the joint:

- it catches the face's **corners**, the **middles of straight edges**, **circle centers** and the **middle of the face**, and otherwise moves in whole **Length steps** from the joint's origin;
- what it has caught is named beside the pointer, with X and Y;
- hold {{key:Shift}} to place it freely; turn the **mouse wheel** to step it; press {{key:Esc}} to put it back;
- let go and {{ui:Offset X (mm)}} and {{ui:Offset Y (mm)}} are written, as one {{ui:Undo}} step.

Tick {{ui:Move the origin to what I catch}} if a caught corner, edge middle or circle center should become the joint's origin, with no X or Y offset. It is off at first: then only the offsets change. With a {{ui:Tangent}} joint on a cylinder the mark moves along the cylinder's axis and round it.

The mark can be dragged for rigid, revolute, slider and cylindrical joints, and for a Tangent joint on a cylinder. A sub-assembly's own joints are changed in the sub-assembly.

### Measure an offset from a face

Under {{ui:Offset X (mm)}}, {{ui:Offset Y (mm)}} and {{ui:Offset Z (mm)}} is {{ui:From…}}. Press it, then click a flat face or a straight edge of the joint's **first** part. The joint stays where it is, and the field now means the distance from that face or edge: type 12 and the joint sits 12 from it. It stays that far when the part changes size. The face or edge must be square to the direction of the offset (within half a degree), or it is refused.

If the face or edge is later removed, the joint keeps its last place and is listed with a warning that names the feature it was on. {{ui:Clear}} goes back to a plain offset with the value it has now. While an offset is measured this way it takes no formula, and an assembly state does not move it. An assembly with a measured offset is saved as a newer file version, so an earlier PartCraft refuses it.

**Example.** A pin on a plate: join the pin to a corner of the plate's top face, drag the mark until **Circle center** shows over a hole and let go. Or press {{ui:From…}} under {{ui:Offset X (mm)}}, click the plate's right side and type 12; make the plate 30 wider and the pin is still 12 from that side.

## Frame to frame between two parts

Put one part on another by picking a frame on each: an origin with X, Y and Z directions. The first part moves so its frame lands on the other with the axes matched, and it follows when either part changes. It is in the lab build.

1. Choose {{ui:Frame to frame}} in the Assembly tools.
2. Under **Pick as** choose how to pick the frames (below). Tick **Place a copy and leave the part where it is** to put a new copy of the first part in place instead.
3. Click the frame on the part that moves, then the frame on the part it lands on. {{key:Esc}} stops.
4. The part is now held. With it selected, type **Offset X, Y, Z** (along the second frame's axes) and **Turn X, Y, Z** (about them: X first, then Y, then Z) on the right.

| Pick as | Clicks on each part |
|---|---|
| A corner (two edges) | One click on a flat face, near the corner. The corner is the origin, two of the face's straight edges there give X and Y, and Z points out of the face |
| A face and an edge | One click on a flat face, near a straight edge and the end of it that is the origin |
| Three points | Three clicks on flat faces near corners: the origin, a point along X, a point on the Y side |

With the axes matched, the two picked faces look the same way, so the part that moves reaches back from the frame it lands on, into the other part when both picks are on top faces. To turn it outward, type **Turn X** or **Turn Y** 180.

**Example.** A block onto the corner of a base plate: choose the command, click the block's top face near a corner, then the plate's top face near a corner. Type **Offset X** 2 and **Turn Z** 90. Make the plate thicker: the block goes up with it.

**Held and freed.** A held part does not drag and cannot be moved by typed values or given a joint. {{ui:Remove placement}} frees it where it is. Deleting the part it sits on also frees it. Each step is one {{ui:Undo}}. If a picked edge or face no longer exists after a part changed, the problem line names the parts and the held part stays where it was.

**Refused, with the reason in the status bar.** Moving the grounded first part; a part that has joints (tick the copy box for these two); a member of a sub-assembly or rigid group; a pattern, mirror or hole-set copy; a part that already has a frame placement; and two placements that would name each other. Offsets and turns are plain numbers: named parameters are not taken here.

An assembly with a frame placement is saved as a newer file version, so an older PartCraft says so instead of opening it. A file without one is written as before.

## See, color and compare parts

In the lab.

- **Show, hide, isolate.** The eye on a part's line hides and shows it. In a part's properties {{ui:Isolate}} leaves only that copy shown, and {{ui:Show all parts}} brings the rest back (also in the assembly's own panel). Each is one {{ui:Undo}} step.
- **Color.** {{ui:Color of this copy}} in a part's properties colors that copy; {{ui:Use the part's color}} takes it off. {{ui:Color by part}} in the assembly's panel draws every different part in a color of its own to tell them apart. It changes what you see only: it is not saved and not exported.
- **Identical parts.** {{ui:Find identical parts}} in the assembly's panel lists parts that have the same shape, and says whether they were built by the same steps. Parts matched by volume, area and box size alone may be mirror images of each other: look before you merge part numbers.
- **Made or bought.** Tick {{ui:Bought, not made}} in a part's properties. The parts list marks it, and the CSV gets a Bought column. For a part that only shows where something else is, use {{ui:Leave out of the parts list}} (right-click it).

## Join parts without moving them

In the lab. Start a joint and tick {{ui:Keep the parts where they are}} before picking the faces. The joint is made with the angle and offsets that the two parts have now, so nothing moves. The two faces must already lie as that joint holds them (facing each other, their planes parallel; a joint that only turns or slides also has to allow the sideways offset): if they do not, nothing is made and the status line says so. To lock parts in any pose, use a rigid group.

## Lock parts together: rigid groups

A motor, its bracket and four screws are locked together with one command, then placed with one joint.

1. Choose {{ui:Group}} in the Assembly toolbar, or right-click a part and choose **Rigid group…**.
2. Tick two or more parts, give the group a name if you like, and choose **Make group**. The parts keep the places they have now, relative to each other.
3. The parts list shows one line, "Group 1", with its parts under it. Selecting the line shows its panel: rename it, add a part, remove a part, or **Dissolve group**.

A group is one body. A joint from another part to any member places the whole group: turn a revolute joint and all members turn about it. A part is in at most one group. Members are still separate parts in the parts list, in mass properties and in the clash and clearance checks.

- A joint between two parts of the same group is kept in the file, shown as "held by the group" and ignored when the assembly is placed. Remove one of the parts, or dissolve the group, and the joint works again.
- **Remove** takes a part out of the group; it stays where it is shown. **Dissolve group** frees every part where it is. Each command is one Undo step.
- A part placed by a pattern, a mirror or a hole set cannot join a group.
- A rigid group made inside a sub-assembly keeps its members together in every occurrence of that sub-assembly, also when its own joints move other parts of it.
- Older PartCraft versions open a file with groups without them: the parts then sit where they were last placed.

### Drag a joined set when nothing is fixed

When none of the parts of a set joined to each other is the grounded part, moving one of them by hand (the move fields or the drag handles in the part's panel) moves the whole set by the same motion, so a slider or a hinge between them keeps its value. When the set contains a part that is tied to the grounded part, nothing changes: the joints place it.

### Slide a part until it touches

Under **Move by hand**, the three boxes can also be a direction and the farthest distance: type ΔX, ΔY, ΔZ (in the assembly's unit) and press **Slide until it touches** instead of Move. The part moves along that line and stops where it first meets another part. The status line says which one and how far: "Bracket met Plate after 37.5 mm". If nothing is in the way it moves the whole typed distance and says so. One Undo puts it back. A sub-assembly's panel has the same button; it slides as one. This is in the lab build.

- **What it moves.** The same parts Move moves: the part and everything joined to it by a rigid joint, a rigid group or a sub-assembly. A part tied to the grounded part has no Move, so no Slide either.
- **What stops it.** The first part outside that set that it touches (faces within a thousandth of a millimeter). It stops just short, so the two never end up inside each other. The ratio of the three typed boxes is kept, so a slanted move slides along its own line.
- **What does not.** A part that already touches the moving one at the start does not stop it unless the move goes into it (it then does not move, and the status says it already rests on that part; a move away from it, or along its face, is free). A threaded hole and its screw, where the Clash check lists the pair as a thread, are never a stop. Parts you hid from Clash results are left out the same way.
- **Overlapping at the start.** If the part already overlaps another one, nothing moves: the status names it, so move it clear first.
- **A long search.** The search stops after two seconds with nothing moved and says so; the working card has Stop (Esc), which leaves everything as it was. A part thinner than a thousandth of a millimeter is not a case this handles.
- Nothing new is stored in the file: a slide is an ordinary move.

Not tested yet: groups inside a component pattern, and assemblies of several thousand parts.

A joint you drag can also stop where parts touch: see **Contact sets: parts that stop when they touch** in *Check an assembly for clashes and motion*.

## Fasteners and parts that snap

{{ui:Fasten}} places the screw, washers and nut for a hole, and a part can remember how it mates so that it snaps there when you drop it: see [Fasten a hole, and parts that snap into place](topic:fasten-and-snap).

To see which holes through several parts still have nothing in them, use [Find hole stacks](topic:fasten-and-snap#find-hole-stacks) (in the lab).

## Start a part inside the assembly, or save one out

In the lab. With nothing selected, {{ui:New part here}} in the assembly panel opens an empty part inside the assembly. Build it, then press {{ui:Back to the assembly}}: with a solid it goes in at the assembly's origin as one undo step; without one nothing is added. With a part selected, {{ui:Save as its own file}} writes that part as a `.partcraft.json` file of its own; the assembly does not change. To move things between parts, use {{ui:Save body as a part}} and {{ui:Copy body}} then {{ui:Paste body}} ([Bodies](topic:bodies)), and copy features or sketches with their steps ([Copy and paste](topic:copy-paste)).

### Extrude a new part from a part you are editing

In the lab. While a part of the assembly is open with {{ui:Edit part}}, an extrude's {{ui:Operation}} list ends with {{ui:New part}}. The solid is shown as a separate body, the same as {{ui:New body}} (it needs the Exact Solids add-on too). On {{ui:Back to the assembly}} it leaves the part you were editing and becomes a part of its own, standing where you drew it. No joint is made, and one Undo takes back the edit and the new part together. If the part is in the assembly more than once, the new part is placed once, at the copy you opened.

The new part keeps its sketch and extrude, so you can open it with {{ui:Edit part}} and change it. The sketch is then fixed in space: it no longer follows the face it was drawn on, and an end such as through all or up to a face becomes a depth. When the sketch cannot stand by itself, the new part holds a fixed body instead, and the status line says so. When a later step needs the body (a fillet on it, a cut through it), it stays in the part as a new body and the status line names it. In a part opened by itself, or one started with {{ui:New part here}}, the choice is off.

**Try it: a post on a plate**

1. Make a plate 100 × 60 × 10 mm, press {{ui:Assembly}}, select the plate and press {{ui:Edit part}}.
2. Sketch a 20 × 20 mm square on the top face and {{ui:Extrude}} it 30 mm.
3. In the panel set {{ui:Operation}} to {{ui:New part}}.
4. Press {{ui:Back to the assembly}}. The list now has the plate and a new part 20 × 20 × 30 mm standing on it.

## Linked parts: a part that follows its file

Linking bodies into a part is a different thing from linking a part into an assembly: see [Link bodies from another part file](topic:bodies#link-bodies-from-another-part-file). A part can be **linked** to its file. The assembly still keeps its own copy, so it opens by itself; the link only remembers the file and what it held. In the assembly panel (nothing selected) the **Linked parts** list shows each linked file with its state, how many copies use it, and the buttons:

- {{ui:Insert linked part…}}: pick a part file; it comes in linked. Inserting the same file again shares the one part, so one update changes every copy.
- States: **up to date**, **changed** (the file is not what the assembly holds), **not found** (renamed, moved or deleted) and **no access yet** (the browser has not been allowed to read it; {{ui:Check links}} asks once per session).
- {{ui:Update}}: reads the file, replaces the copy for every placed copy, keeps the joints whose faces are still there and names the ones that lost a face. One undo brings the old part back. PartCraft asks first when the part was edited in this assembly.
- {{ui:Relink…}}: pick another file for the link (a renamed file). {{ui:Break link}}: the parts stay, only the link goes. {{ui:Show in the tree}}: selects a copy.
- On a part that is a plain copy, {{ui:Replace with a link…}} picks its file and matches the joints' faces the way {{ui:Replace part}} does.

A new version that differs only in looks or names (face colors, a body's name or how it is shown, notes, saved views and the like) is taken in **without rebuilding the part**, and the status line says so. The same holds after {{ui:Edit part}} and after an undo. Anything that could change the solid, its faces or its mass (a size, a suppressed step, a parameter or configuration, a material) builds the part again. Faces a part has colored show in that color on every copy, over the copy's own color (not on a copy that an assembly cut has changed, and not while the view shows boxes during a turn of a very large assembly). A body's name is seen in the part itself, with {{ui:Edit part}}.

### Joints whose face changed

After {{ui:Update}}, {{ui:Replace with a link…}} or {{ui:Replace part…}}, PartCraft compares the face under each joint it kept with what it was. The right panel (with nothing selected) then lists **Joints whose face changed**, saying what changed:

- a round face or hole with another radius (the old and the new one), when they differ by more than 0.005 mm (or 1 part in 100,000 of the radius, if that is more);
- a face that was round and is flat now, or the other way round (a hole taken out is said this way, and that joint also needs a new place);
- a flat face or an axis turned by more than 0.05° relative to its own part.

Choose a row to select the joint. The list only reports: the joints and positions are what the update made them. It lasts until you choose {{ui:Clear this list}}, open an assembly or close the page, and it is not saved in the file; {{ui:Undo}} takes its rows away with the update. An unchanged file lists nothing. The {{ui:Replace part…}} preview shows the same before you agree.

**Nothing updates by itself and nothing watches the disk.** The files are looked at when the assembly opens (one line says how many have changed), when the window gets focus and when you press {{ui:Check links}}. In Studio the file is found again by its saved path; in a browser with file handles (Chromium) the handle is kept between sessions; in other browsers use {{ui:Relink…}} to pick the file again. Files in a cloud folder were not tried.

## Sub-assemblies: an assembly inside an assembly

In an assembly, choose {{ui:Sub-assembly}} (or {{ui:Insert}}) and pick a `.partcraft-asm.json` file. PartCraft says what the file holds and asks how to bring it in:

- {{ui:Insert a copy}}: the parts and joints become part of this assembly.
- {{ui:Insert linked}}: also a copy, so this assembly still opens by itself, but it remembers the file. After changing that file, select the sub-assembly, choose {{ui:Update from the file}} and pick the file again. **Nothing updates by itself:** a web page cannot watch a file on your disk.

The list shows a sub-assembly as one row with its parts under it, and sub-assemblies inside it (up to 12 levels) under those. Parts that are the same in several places are one part in the parts list.

- **Placing it.** A joint to any one of its parts places the whole of it. While nothing joins it, select it and use **Move by hand**: all its parts move together. A part that no joint held in its own file stays beside the others.
- **Its own joints** still move, each occurrence by itself: a gearbox turns inside a machine. Their values can be changed here; to change a joint's type or faces, or remove it, dissolve the sub-assembly or edit its file.
- **Updating a linked one** puts the file's content back: joint values and part edits made here are replaced (PartCraft asks first when a part was edited here; one undo brings them back). Joints you made to its parts stay. If the file no longer has a part, the joints to it are removed and named. Every occurrence of the same version of that file updates together. A sub-assembly inside another changes with the one around it.
- The panel also has {{ui:Insert a copy}} (another occurrence), {{ui:Save as its own file}}, {{ui:Unlink}}, {{ui:Dissolve}} (the parts and joints stay as ordinary ones) and {{ui:Remove}}.

An assembly with sub-assemblies or couplings is saved as version 7, which earlier PartCraft versions refuse to open instead of losing them. Files without either are saved as before.

Sub-assemblies, patterns, mirrored copies and hole sets can also be read and changed as text: see [An assembly as text](topic:code-view#an-assembly-as-text).

## Couplings: gears, rack and pinion, screws and cams

A **coupling** makes one joint value drive another. Select a joint that moves and choose {{ui:Couple to another joint…}}, or choose {{ui:Couple}} in the toolbar.

| Kind | What it does | You type |
|---|---|---|
| **Gear** | A turn drives a turn: the driven turns teeth on the driver ÷ teeth on the driven as far, the other way | the two tooth counts |
| **Rack and pinion** | A turn drives a slide: one turn moves π × the pitch diameter. Either side can be the one you move | the pinion's pitch diameter |
| **Screw** | A turn drives a slide: one turn moves the lead. Both can be on one cylindrical joint | the lead |
| **Cam** | The cam's angle drives a follower (a slide or a turn) by a table, repeating every turn | lines of "angle value", straight or eased between them |

- Setting or dragging either value of a gear, rack or screw moves the other. A cam's follower cannot turn the cam, so its box is off.
- Adding a gear, rack or screw keeps both joints where they are (**Driven value when the driver is 0** shows the offset). Each joint turns about its own face's direction, so tick **Reverse the direction** if the driven part goes the wrong way.
- Couplings chain (a gear driving a screw). A value can be driven by one coupling only, and couplings cannot drive each other in a circle.
- If a driven value would pass its joint's limits, the joint is held at the limit and the panel says so.

### A rest position

A joint can have a value it goes back to, such as a hinge that is shut. Open the joint and, under **Rest position**, tick the value (Angle, Offset and so on) and type the rest. Nothing is set until you tick it, so an assembly never starts moving.

- The rest must lie inside the joint's limits. A rest outside them is refused and the reason is shown. If you later move a limit past the rest, nothing moves; the problem shows under Joints until you change one of them.
- **Return to rest after a drag**: when ticked on that joint, letting go of a drag (the slider, or pulling the part in the view) puts the joint back at rest. It is off by default. A value you type is a deliberate set and stays where you put it.
- **Back to rest** moves that joint to its rest. With the joint list showing **away from rest** beside a joint, this is the way back. With nothing selected, **Everything back to rest** does it for every joint with a rest, as one Undo step.
- A value that a gear, rack, screw or cam drives is left where its driver puts it. A saved assembly state keeps values only, never the rest.
- The rest is saved in the file only when set; an older PartCraft opens the file and ignores it.
- {{ui:Check the motion for clashes}} and {{ui:Motion}} drive the **driver**; the coupled values follow.
- With the Harness in 3-D add-on, cables held on the parts follow the joints and can be checked along a motion study: see **Cables on moving parts** in the help topic *Harness in 3-D: getting started*, which appears when the add-on is on. For a worked example with pictures, see [Try it: route a cable to a sliding tool head](topic:cable-on-a-moving-arm).

A coupling is arithmetic on joint values. PartCraft does not check that your parts' shapes match the numbers, and it works out no tooth contact, backlash or forces.

## Closed loops: linkages

Parts joined in a ring (a four-bar linkage, a crank and slider, a frame braced on both sides) form a **loop**. PartCraft solves
every loop so it closes: the joints on it take the values that join the ring up, moving as little as they can from where they
were.

- **Set or drag** a value of a joint on a loop and the rest of the loop follows. For a four-bar linkage, drag the crank's
  **Angle** and the coupler and rocker move with it. The value you set is kept; the others are worked out from it.
- In the list, a joint on a loop that can still move is **blue**: another value could still be set. A loop that cannot move
  (a braced frame) stays black. A loop that cannot close is **red**.
- The **Part** box shows **Loops**: how many are closed and how many values can still move, for example "1 closed; 1 value can
  still move".
- {{ui:Check the motion for clashes}} sweeps a joint on a loop with the loop following it, step by step (see
  [Check an assembly for clashes and motion](topic:check-assembly)).

A flat linkage stacked from flat bars must agree in depth: two parts joined face to face on both sides of a ring need the same
stack height both ways. Use a joint's **Offset** to lift a part where the stack does not add up, or the loop cannot close.

## Pose a mechanism by dragging a part

Instead of setting each joint's slider in turn, pull the last part of an arm, a hinge linkage or a four-bar to where you want it.

1. Select the part in the list or the view, then press on it in the view and drag. The point you pressed on follows the pointer
   (on a plane that faces you); every free joint between that part and the grounded part turns or slides so it keeps up, and each
   value stays inside its limits. Drag farther than the mechanism reaches and it stretches out as far as it can and stops; the
   status line says how far short it is.
2. A joint held at a limit is marked **at limit** in the joint list and on the card over the view, while the others go on moving.
3. On a closed loop (a four-bar), drag the coupler: the loop stays closed.
4. Hold **Shift** to keep the part's direction while its point follows the pointer.
5. Press the pin on a joint's row in the joint list (or open the joint and tick **Pin this joint**) to leave it out: a drag
   leaves a pinned joint where it is. Press the pin again to let it move. Pins are saved with the
   assembly's view state, not in the joint's own values. If every joint on the way is pinned, the drag says so.
6. The card over the view shows the **smallest gap** between the parts that moved and the others, refreshed about three times a
   second. A gap over 25 mm reads "more than 25 mm". Parts that touch at a joint count, so a jointed arm can read **Touching or
   overlapping** instead of a distance. The readout is left out in an assembly of more than 40 parts, and the card says so.
   After the drag, {{ui:Save as state}} on the card adds the pose to the assembly's states.

One drag is one {{ui:Undo}} step. A part with no joint keeps the ordinary move and turn; a part held by one planar joint keeps
its slide along the face.

### What dragging a part moves

In the assembly panel (nothing selected), and in the panel of a jointed part, **Dragging a part moves** has three choices. The choice is kept in this browser, unless you keep it with the assembly. An assembly with no joint shows the choice only while it is **Nothing moves** or is kept with the assembly; otherwise choose it once you have made a joint.

- **Joined parts follow** (as it starts): every free joint between the part and the grounded part takes up the drag, so parts joined on the far side are carried along.
- **Only this part**: the other parts stay where they are. The part you drag moves only in the ways its joints to them allow, all at once. A hinge on each of two different lines leaves no way to move, and the card says so; two hinges on the same line let it turn while both neighbors stay. Parts in a rigid group or sub-assembly count as the one part.
- **Nothing moves**: dragging a part with the left button, or with a finger, only selects it. No part is pulled, slid or moved, the view does not turn, there is no card over the view and there is no Undo step. It holds for every part, joined or not. Drag beside the parts to turn the view; the view's other mouse buttons work as before. {{ui:Move}} and {{ui:Turn}}, their arrows, typed joint values and {{ui:Drag onto a face}} still move parts.

**Keep with this assembly**, the tick under the choice, writes the choice into the assembly file, so whoever opens it gets the same one. While it is ticked the file's choice is the one in use, and picking another in the list changes what the file keeps. A note says so. Untick it to remove the choice from the file: your browser's own choice is used again. Ticking, unticking and changing the kept choice are each one {{ui:Undo}} step; save the assembly to keep them. Only the open assembly's choice counts, not one kept in a sub-assembly inside it. An earlier PartCraft opens such a file and leaves the choice out.

With **Only this part**, a pinned joint, a value driven by a gear, rack, screw or cam (and the value that drives it) and a value typed as a formula are held as they are, limits still apply, and **Return to rest after a drag** is not applied, because it could move parts that are to stay. {{ui:Move point}} always lets joined parts follow. A part held by one planar joint and nothing else slides on its face either way.

**Stopping where parts touch.** With a contact set switched on, the drag stops where two parts of the set first touch: they are
lit, and the card names them. Drag back the other way to move on. Parts that already touch when the drag begins are left out for
that drag. With no contact set on, the drag does not look for contact (use the clash and clearance checks to see what it ran
into). {{ui:Move point}} does not stop at contact.

## Move a part that joints hold

A part that joints hold to the grounded part still shows **Move by hand**, its drag handles and {{ui:Drag onto a face}}, with a note saying how many joints hold it and their names. The first move asks one question:

- {{ui:Keep the joints}}: nothing changes.
- {{ui:Move it and remove these joints}}: the part is moved, and the joints between it and the rest of the assembly are removed. Parts joined only to it go with it, on their own joints. Nothing else moves, and one {{ui:Undo}} puts everything back.

Couplings, pinned-joint settings, saved state values and table columns that named a removed joint are removed with it. This cannot be undone later except with {{ui:Undo}}: the joints are not kept aside.

Dragging a part about a joint that lets it move never asks. If you drag a part that its joints hold completely, the status bar says so and offers {{ui:Move it and remove joints…}}; after that you can drag it.

Not moved this way: the grounded part (to move it, make another part the grounded one with {{ui:Make it the grounded part}}), a part in a rigid group, a part whose joints belong to a sub-assembly, a pattern, mirror or hole-set copy, and a part placed frame to frame. The panel says which applies.

## Move a point to coordinates

Select a jointed part and open its panel. {{ui:Pick a point}}, click a point on the part, then type the **X**, **Y** and **Z** it
should go to, in [the assembly's unit](topic:part-units#an-assembly-has-its-own-unit), and press {{ui:Move point}}. It is the same solve as the drag. When the mechanism can reach the
place, the point lands on it. When it cannot, the nearest pose is shown and the status line says "Cannot be reached: the nearest
pose is shown, off by … mm". One Undo step.

A connected AI assistant can do the same with its tool `assembly_move_point`: name the part and the coordinates. It follows the
same limits and pins, reports the distance left when the place cannot be reached, and is one Undo step.

## Work with the parts

Click a part in the view or in the list to select it. The right panel shows its part name, how many copies there are, its volume, its joints, and whether it is grounded, set by its joints, or "Not joined: stays where it was put". Buttons:

- {{ui:Edit this part}} (or {{ui:Edit part}} in the toolbar, or double-click the part in the list): opens the part for editing;
- {{ui:Insert a copy}};
- {{ui:Make it the grounded part}};
- {{ui:Remove}}: also removes its joints, after asking.

**Invert hidden** ({{ui:Views}} menu, or Find a command) swaps the parts of the open assembly: the hidden ones are shown and the shown ones hidden, the parts inside sub-assemblies included, in one step of {{ui:Undo}}. The view and the eyes in the list follow.

An assembly keeps at least one part: "An assembly keeps at least one part. Close it instead."

### Let clicks go through a part: Not pickable

This is in the lab.

A cover in front of the parts inside it can be set **Not pickable**. It stays drawn, but clicks and hovering in the 3D view go through it, so you can pick a face of a part inside, for example to add a joint, without hiding the cover.

- Select the part and tick {{ui:Not pickable}} in its properties, or right-click it in the list and choose {{ui:Not pickable}}.
- The list marks the part with a small pointer mark. You can still select it there.
- Copies made by a pattern, a mirror or a hole set take the switch from their source: switching a copy changes its source and every copy follows.
- When no part is selected, the properties say how many parts are not pickable and offer {{ui:Reset display}} to put them all back.
- Each change is one step of {{ui:Undo}}.

It changes the screen only: the joints, the parts list, the clash check and the exports are the same. It is saved in the assembly; an earlier version of PartCraft opens the file without it. A part opened for editing in place is picked as always. It is set one part at a time: a whole sub-assembly is not set at once.

### Edit a part in place

1. Select a part and choose {{ui:Edit part}}. The part opens with its history; the heading says "Bracket (in Bracket assembly)".
2. Change it like any part.
3. Choose {{ui:Back}} in the toolbar. The assembly updates: every copy of that part changes, and joints on faces made by sketch edges follow.

Bringing the change back is one step in the assembly's undo list.

To turn the whole assembly, as it stands, into one body in a part file of its own, choose {{ui:Simplified copy}} in the Assembly group, then {{ui:Work out}} and {{ui:New part}}; see the help on checking an assembly.

## Export only what a saved view shows

Save a view that hides the parts you want left out, then open {{ui:Export}} and choose it under {{ui:Parts}}. The exports hold only what that view shows, and the screen does not change. See [Export files](topic:export-files).

## Find parts by a pattern

The box above the Parts list searches each part's name, its part number, its file name, its material and its description. Type `*` for any run of characters and `?` for one character: `M6*` finds M6x16 and M6x20, `bracket-??-L` finds bracket-01-L and bracket-02-L. With a wildcard the pattern must fit the whole field; without one the text is found as a piece, as before. Capitals and accents do not matter, and several words separated by spaces must all match (each in any field). A backslash before `*` or `?` means the character itself.

Sub-assemblies open to show a match inside them, at any depth, and close again when you press {{key:Esc}} to empty the box. "Parts found: n" says how many match. {{ui:Select all matches}} (or {{key:Enter}} in the box) selects them all; {{ui:Hide}}, {{ui:Show}} and {{ui:Isolate}} then act on all of them in one undo step. Not searched: size or mass.

## Replace a part with another

A supplier changes a motor, or a bracket is redrawn as a new file: replace the part and keep the joints that still fit, instead of removing it and joining the new one again. To try it step by step, see [Replace a part in an assembly](topic:replace-a-part).

1. Right-click the part in the list or in the view and choose {{ui:Replace part…}} (the button is also in the right panel when the part is selected). A group row of several copies opens to show each copy.
2. Choose where the new part comes from: a `.partcraft.json` file, or a part already in the assembly.
3. Choose **This copy** or **Every copy**. If the part is in a component pattern, the whole pattern is replaced, because a pattern repeats one part.
4. Read the preview: how many joints hold, how many move to a new place on the part (with how far) and how many need a new place. Nothing has changed yet.
5. Choose {{ui:Replace}}. It is one undo step.

The replaced copies stay where they are and keep their place in the list, in states, exploded views and a drawing's balloons.

**Take the name of the new part.** Off (as it starts): the names stay, and so do the description, supplier, material and fastener mark typed for the part in this assembly; the typed part number stays when every copy is replaced. On: the parts take the new part's name and bring its own fields; with automatic numbering, replacing every copy gives it a new number.

### What holds, what moves, what you mend

PartCraft looks for each joint's place on the new part in this order:

1. **The same feature and face** (and the same hole of the same feature). This is what a later version of the same part has: the joint holds. If that face or hole is now somewhere else, the joint moves with it and the preview says how far.
2. **A place of the same kind close by**: a flat face turned the same way (within 1°), or an axis along the same direction, a hole also of the same diameter (within 0.01 mm). It must be within 5 % of the part's size, and there must be only one: with two to choose from, PartCraft does not guess.
3. Otherwise the joint **needs a new place**. It is kept, not removed, and shows as a problem.

Joints that hold or move but now sit on a face of another radius, shape or direction are also named: see [Joints whose face changed](topic:build-assembly#joints-whose-face-changed).

After replacing, the right panel (with nothing selected) lists **Joints that need a new place**. Choose {{ui:Pick a new place}} beside one, then click the new part:

- If only the hole is missing, click at the hole you mean, on either side of the part. The hole nearest the click is taken.
- If the face is missing too, click a flat face. For a hole joint, click beside the hole. A face that lies against another part cannot be clicked: hide the other part with its eye first, or turn the view.
- {{key:Esc}} leaves the joint as it is.

A joint can hold and still show a loop that cannot close: when two holes of the new part are not the same distance apart as before, the joints disagree, and the panel says by how much.

Not possible: replacing a part by itself or by a sub-assembly (a linked part follows its file: use {{ui:Update}} in the Linked parts list), replacing a whole sub-assembly, and replacing a part inside a **linked** sub-assembly (change its file, then {{ui:Update from the file}}). A new part of a very different shape can be put in, but expect to pick most of its places again. A contact study's chosen faces on a replaced part have to be picked again.

## States: save how the assembly looks and come back to it

A **state** is a named snapshot of the assembly: where every part is, the value of every joint (a hinge's angle, a slider's offset) and which parts are shown. Use states for "closed" and "open", "transport" and "working", or "with the cover hidden".

1. Put the assembly the way you want it: move free parts, turn or slide joints, hide parts with the eye.
2. Click empty space so nothing is selected. In the right panel, under **States**, type a name and choose {{ui:Save as new state}}. It appears under **States** in the list on the left.
3. To go back to it, click its row in the list. One click puts everything back, in one undo step ({{key:Mod+Z}} returns to what you had). The row that matches the assembly right now says "now".
4. Choose a state, then use the right panel: {{ui:Update to now}} saves the assembly as it is over that state, {{ui:Rename state}} gives it the name in the box, {{ui:Delete state}} removes it (undoable). Two states cannot have the same name.

**Keep colors.** A tick under **States**, on for a new state. A state that keeps colors stores each copy's color (or that it has none) and writes it back when you switch, in the same one undo step; the status line says how many parts changed color. Use it for "as painted", "by supplier" or "one part highlighted". Untick it and the state neither stores nor changes colors; ticking it on stores the colors as they are now. A part added after the state was saved keeps its color. States from older files have no colors and behave as unticked. Materials and textures are not part of a copy and are not kept. A file whose states keep colors says file version 17, so older PartCraft refuses it instead of dropping the colors when it saves.

States are saved in the assembly file with the parts. A file with states says file version 10, so PartCraft 0.12.1 and older refuse it with a message that it is newer, instead of opening the assembly without its states.

### States and joints: joints always win

A state never overrules a joint. A state saves the value of each joint (its angle or offset) and writes those values back, and then the assembly is placed the usual way, through its joints. So:

- A part that joints hold to the grounded part sits where its joints put it. Its saved position is not used; the joint values are what bring it back.
- A part that no joint holds ("Not joined") goes back to the position the state saved.
- A joint added after the state was saved keeps holding its parts when you switch to that state, and the state leaves that joint's values alone. A part added after the state stays where it is, and shown.
- A joint with limits, a closed loop or a coupling is solved as always. If the saved values cannot all be met, the problem shows under Joints, exactly as it would if you typed those values.
- States change only the assembly's own placement and visibility. They are not exploded views: an exploded view only moves what is drawn and works on any state.

## Configurations of the assembly: a table

An assembly can keep named configurations in a table: which parts are in, which configuration each part uses, and the value of a joint. Open it with {{ui:Configurations…}} in the assembly's panel.

- **Add a row from the assembly** takes the assembly as it is now. Give it a name first if you like ("With cover").
- **Add a column** picks a part (its **In**, or its **Configuration** when it has more than one) or a joint's value (an angle or a distance). A copy made by a pattern or a mirror has no column of its own: it follows its source.
- Type in the cells. In cells take In or Out (or yes, no). Configuration cells take one of the part's configuration names. A joint cell takes a number within the joint's limits. A cell left empty means "leave that as it is". A cell that is refused is marked and says why, and the row cannot be used until it is mended.
- **Use** puts the assembly in that row: one undo step. The row in use is marked in the table and named on the status line, and the panel names it too.
- **Copy table** puts the table on the clipboard as tab separated text, which a spreadsheet takes. **Paste table…** reads text back (tab, semicolon or comma separated; the first line names the columns) and replaces the rows. **Save as CSV** writes the file.

A part that is out is left out of the parts list, the mass and the center of mass; the copies of a pattern or a mirror of it go out with it. Its joints are held off, not deleted: they are grayed in the joints list with the reason, and come back when the part comes back in. If the fixed part (the first one) is out, the table window says so: fix another part, or what is left floats where it was.

Drawings of the assembly draw the row in use. States stay as they are: a state does not remember which row was in use. A file with a table says file version 18, so an older PartCraft says it is newer instead of opening the assembly without its table.

## Component patterns: repeat a part along a line, around an axis or along a path

A **component pattern** repeats one part (the **source**) as several copies in one step: bolts along a rail, holes' bolts around a flange, legs round a table. Copies of a pattern are real parts of the assembly, so they show in the parts list and the bill of materials with the right quantity, and exports and hiding treat them as parts.

1. Select the part in the list, and in the right panel under **Pattern** choose {{ui:Linear pattern}}, {{ui:Circular pattern}} or {{ui:Along a path}}. The list shows one row for the pattern (with its count, for example "× 4") and the source and its copies under it. The right panel now shows the pattern.
2. **Linear:** the count (the source counts as one), the spacing from one copy to the next, in the assembly's unit, and the direction as three numbers (it is made a unit length, so 0, 2, 0 is the same as 0, 1, 0). Set **Rows** above 1 to add a second direction with its own spacing and direction: a grid of feet, clips or cells is then one pattern. The places are numbered along the first direction, then the next row, and place 1 is the source. With 3 columns and 2 rows, place 5 is the second column of the second row. The two directions must not run along each other; they need not be square, so 45 degrees apart gives a slanted grid. Type place numbers in **Left out** (for example 5, 6) to leave those places empty. The source cannot be left out, and at least one copy has to stay.
3. **Circular:** the count, the angle, the axis direction and a point on the axis, all in the assembly's axes. 360 degrees puts the parts all the way round at equal steps. Less than 360 spreads them from the source through that angle, so with 4 parts and 90 degrees the last one is 90 degrees from the source. Each copy is turned as well as moved. An axis that passes through the source part's origin is refused (the copies would sit on the source).
4. **Along a path:** see below.
5. Change any number and the copies move; lower the count and the last copies go; raise it and new ones are added at the end. Each change is one undo step.

### Along a path

The **path** is a sketch in another part of the assembly, for example a curve drawn on a rail. It must be one unbroken run of lines, arcs or curves (construction lines are not counted). Choose it under **Path**; a sketch that no feature uses is listed first.

- **Even, over the whole path** puts the count you type at equal distances from one end to the other. On a closed path they go all the way round at equal steps.
- **A typed distance from the start** puts them that far apart, measured along the curve. When they do not all fit, the panel says how many do, and the rest are left out.
- **Turn with the path** turns each copy as the path turns, about the sketch's normal. Without it every copy keeps the source's direction.
- **Start at the other end** runs the pattern the other way.

Each copy is placed from where the source is placed: it moves from the source by the same amount the path moves from its start. Put the source where you want it at the start of the path. When you change the sketch, the copies follow. If the sketch is deleted, or no longer one run, the copies stay where they were and the panel says to choose another.

What follows what:

- **The source and the part.** The copies are instances of the source's part. Edit the part ({{ui:Edit part}}) and every copy changes, as with any copies.
- **The source's place.** Copies are placed from where the source is placed: by its joints, or by hand if nothing joins it. Move the source (or turn its hinge) and every copy follows, keeping the pattern's directions and spacing.
- **Mates.** A copy cannot be mated, moved by hand or removed on its own: the pattern places it. To mate a copy, choose {{ui:Break the pattern}}, which turns the copies into plain parts where they are. {{ui:Delete the pattern}} removes the copies and keeps the source. Removing the source removes its copies.
- **Where a copy has parts of its own.** Parts you mate to a copy are not supported: break the pattern first.
- **States.** A saved state keeps every part's place and visibility, copies included, and switching to it moves the source, so the copies follow. A state does not save the pattern's count or spacing: switch after you change them and copies that are new or gone are not part of the state (a new copy stays where the pattern puts it, shown if the source is shown). Because the pattern places a copy, a state's saved place for a copy is never used: the same rule as for a part held by joints.
- **Parts list and BOM.** The quantity of the part counts the source and every copy (and the grounded part and other copies of the same part). Under the table, the panel says how many of them are pattern copies. The BOM CSV and the drawing's parts list show the same quantity.
- **Limits.** One pattern per source; the source is a single part (not a member of a sub-assembly and not itself a copy); 2 to 500 parts in a pattern; 200 patterns in an assembly. No pattern of a pattern. A copy you remove by hand from a grid leaves its place empty; in a single line it closes the gap and lowers the count. A path that crosses itself has not been tried.

A pattern with rows or places left out, a part repeated on matching holes (see below) and a mirrored sub-assembly make the file version 16; older PartCraft versions refuse it by number. A file with a plain linear or circular pattern says file version 10, as one with states does, so PartCraft 0.12.1 and older refuse it by its version instead of opening the assembly without the pattern's meaning. A pattern along a path, a mirrored component or a set of fasteners on matching holes makes it version 12, which earlier versions refuse the same way.

## Repeat a joined part on matching holes

A pin, a bush or a bracket that is joined to a hole can be repeated on every other hole of the same size on the same part, as one set that follows the holes (the way fasteners already do).

1. Join the part to the part that has the holes, with the pin in one hole.
2. Select the pin. Under **Pattern** choose {{ui:Repeat on matching holes}}.

PartCraft takes the hole the pin sits in (the one whose axis runs nearest the middle of the pin) and finds the holes that go with it: the holes made with it by one feature or its pattern, or every hole of the same size and shape that opens on the same face. Each of those holes gets a copy of the pin, placed as the first pin is placed. A hole of another size is left alone. Select the part with the holes or the pin to see the set: clear a tick to leave that hole empty, choose {{ui:Break the repeat}} to get plain parts, or {{ui:Delete the repeat}}.

- The copies are parts of the assembly: the parts list counts them (the note under the table says how many were made by a rule). They have no joints of their own, and cannot be moved or mated.
- Move the first pin on its joint and the copies follow it; change the holes and copies come and go.
- Removing the first pin removes its copies. The pin must be joined to the part with the holes, must not be a copy, and must not be in a sub-assembly. A pin with two joints is placed from where it sits now and has not been tried.

## Assembly cut: a hole, slot or rectangle through placed parts

{{ui:Assembly cut}} drills or cuts through parts where they stand in the assembly, for example one hole through two stacked plates. Only the ticked copies in this assembly change. The parts and their files stay as they are, and other copies of the same part stay whole.

1. Choose {{ui:Assembly cut}} on the Assembly tab (or find it in the command search) and click the flat face where the cut goes, at the point you want as its center.
2. In the right panel set the center across the face, the {{ui:Shape}} (round hole, slot with round ends, or rectangle) and its sizes. A slot or rectangle can be turned with {{ui:Angle on face}}. {{ui:Through all}} cuts everything below the face; untick it to type a depth.
3. Under {{ui:Parts to cut}} the parts that the shape meets are ticked for you. Tick or untick any part; {{ui:Tick the parts the cut meets}} goes back to the automatic choice.
4. Click {{ui:Cut}}. Click empty space to see the assembly panel: each cut is listed under {{ui:Assembly cuts}} with {{ui:Edit}} and {{ui:Delete}}. Each change is one undo step.

The cut is worked out again when a part changes or moves. The center is kept with the face you clicked, so the cut goes with that part. A cut that would leave a part with nothing, or not a closed solid, is not made, and the part is named. A linked sub-assembly part that is not a closed solid is refused in the same way; its file is never edited. When you insert an assembly file that has cuts of its own as a sub-assembly, those cuts are not brought in: the status line says so, and you make them again here.

**Limits:** the cut starts on a flat face and has one of the three shapes above. A sketched outline and a turned (revolved) cut can't be made as an assembly cut. An assembly holds up to 500 cuts. A part you add later is not cut until you edit the cut and tick it. Deleting the part whose face you clicked also deletes the cuts placed on that face. Press Esc or choose Cancel to leave without making the cut.

**Where the cut shows:** the 3D view, assembly drawings, STL, 3MF and the other mesh exports, faceted STEP, the parts list mass and the clash check. **Where the uncut part is still used:** exact STEP (you are asked, and can save faceted STEP with the cuts instead; without the Exact Solids add-on, {{ui:Export}} STEP of an assembly with cuts writes faceted STEP straight away), Parts for printing, packing in a volume, the printing overview, clearance, contact and motion studies, and the part's own drawing and file.

This is not {{ui:Repeat on matching holes}} or a hole series, which change the parts themselves.

A file with an assembly cut needs this version of PartCraft or newer: an older one says so and does not open it, so it can't show or export the parts without their cuts.

## Mirror a component

For a worked example with pictures, see [Lay clips along a rail, mirror a part and bolt a flange](topic:repeat-mirror-bolt).

Mirroring puts a copy of one part on the other side of a plane: a left bracket from a right one, a second wheel on the other side of a frame.

1. Select the part, and in the right panel under **Mirror** choose {{ui:Mirror component…}}.
2. Choose the **Mirror plane**: one of the three assembly planes, moved by a distance if you like, or **A flat face (click it next)**.
3. Choose the **Mirrored part**:
   - **Opposite hand (a new part)** makes the mirror image as a part of its own, named after the original with "(mirrored)". It has its own line in the parts list.
   - **Same part, turned over** is offered when the part has a mirror plane of its own (a washer, a plain plate). No new part is made, and the copy is counted with the original.
4. Choose {{ui:Mirror}}.

The copy follows the original: move the original, or change its part, and the copy changes. Edit the original, not the mirrored part. The copy cannot be moved or mated on its own. Select it to choose {{ui:Select the source}}, {{ui:Break the mirror}} (the copy becomes a plain part where it is) or {{ui:Delete the mirrored copy}}. Removing the original removes the copy too. A mirrored part stays closed to editing after you break the mirror, and stops following the original.

- A part counts as symmetric when its surface matches its own mirror image within one thousandth of the diagonal of the box round it (at least 0.001 mm). A very small feature that is smaller than that can be missed: if the difference matters, choose the opposite hand.
- The opposite hand of a part built with the Exact Solids add-on is built with PartCraft's own mesh kernel.
- A part of a sub-assembly, a pattern copy and a fastener placed by a set cannot be mirrored. 

### Mirror a sub-assembly

Select a sub-assembly and choose {{ui:Mirror sub-assembly…}}. Choose the plane as above, then:

- **The same part where it is symmetric, an opposite-hand part for the rest:** each part is mirrored by the rule for a single part: a part with a mirror plane of its own comes as the same part, turned over; any other as an opposite-hand part.
- **An opposite-hand part for every part.**

Every part of the sub-assembly, those of sub-assemblies inside it too, gets a mirrored copy in the same plane, in one undo step. A part that is already mirrored, a copy or a fastener of a set is left out and named in the message. The copies follow their parts, the plane and the part's changes, as single mirrors do. Select any copy to see that it is one of a set; {{ui:Break the set}} and {{ui:Delete the set}} act on all of them. Parts added to the sub-assembly later are not mirrored: mirror it again. A sub-assembly whose parts are nested more than two levels deep has not been tried.

## Update all the parts that link one file

If placed parts link a shared parameter file (see [Drive a part with parameters](topic:parameters)), the assembly panel shows a **Shared parameters** block with each file and how many placed parts link it. Click {{ui:Update all}}: the file is read once, every part that links it takes the new values and is rebuilt, and the status line says which values changed and how many parts were rebuilt. It is one undo step. A formula in the file that names a value that is not there is left out, as in a single part.

## A parameter file linked to the assembly

The assembly can have a file of its own; this is in the lab build (0.15). Under **Shared parameters**, click {{ui:Link file…}} and pick a CSV of names and values, such as `gap,2`. A copy of the values is kept in the assembly file, so it opens and builds without the file; where the file cannot be reached, the block says so.

Then type `=` and a name or a formula in:

- a joint's **Offset** or **Angle** (`=gap`, `=gap * 2`);
- a component pattern's count or spacing (`=n`, `=pitch * 2`). A circular pattern takes a formula in its count only.

The line under the box shows what the formula gives. A name the file does not have, or a count that is not a whole number, is refused there in words. While a formula is in place:

- the joint's drag slider is off, and a drag, a state or a configuration that sets another value goes back to the formula's result;
- typing a number in the box drops the formula.

{{ui:Update all}} reads the file again and moves what follows it, as one undo step. If a name has gone from the file, the last number is kept and the status line says so. {{ui:Unlink}} keeps the numbers and drops the formulas.

**Follow the file** is a tick on each file in the block, saved with the assembly. While it is ticked and the assembly is on screen, PartCraft looks at the file every two seconds and reads it again when it has changed, then rebuilds. The status line says which values changed, and {{key:Mod+Z}} takes the re-read back; the same file is not read in again until it changes. Nothing is rebuilt while you edit a part or a sketch or type in a box. Following needs a browser that keeps access to a file (Chrome and Edge do); elsewhere use {{ui:Update all}} and pick the file. A part opened on its own has the same tick for its file: see [Follow the file in a part](topic:parameters#follow-the-file-in-a-part).

An assembly with a linked file or a formula is saved as a newer assembly version, so an older PartCraft refuses it instead of dropping them.

Not tested yet: sub-assemblies that link another file (their joints keep the numbers they have), two windows changing one file, and browsers other than Chrome.

## Undo, save and close

- The assembly has its own undo list: {{key:Mod+Z}} and {{key:Mod+Y}} work on joints, inserts and settings.
- {{ui:Save}} or {{key:Mod+S}} downloads `<assembly name>.partcraft-asm.json`, with every part inside it. Open it later with {{ui:Open}}.
- {{ui:Close}} closes the assembly and returns to the part you started from. If the assembly is unsaved it asks: {{ui:Cancel}}, {{ui:Discard the assembly}} or {{ui:Save first}}.
- To rename the assembly, click empty space so nothing is selected and change **Name** in the right panel.

## Large assemblies

An assembly can hold thousands of copies of a few parts. Copies of one part are drawn together, a joint you turn places only the parts behind it, and the part list shows its first rows with a "Show more" button under them (the selected part is always listed).

- While you turn or zoom the view, the parts stay drawn as their real shapes. PartCraft times the frames: only if your computer draws fewer than about 20 a second does it leave out the edge lines while the view moves, then draw at a lower resolution. It falls back to one box per part only if frames still take longer than a fifth of a second. A moment after you stop, everything is drawn in full again.
- {{ui:Views}} › {{ui:Lightweight display}} keeps the boxes on all the time. Picking a part and joints still use the real parts.
- **Unload and Load.** Right-click a part, a group or a sub-assembly in the list, or the box of an unloaded part in the view, and choose Unload, Load, Unload all but selection or Load all. An unloaded part is not built: it is drawn as a dashed box with its name and marked in the list, its row stays in the parts list, and it stays where it was last placed. Each is one undo step. Joints to an unloaded part stay in the file and wait; they are not solved until the part is loaded. Click a box to select the part. Starting a joint on a part, editing it, or measuring on its box loads it first and says so. A part drawn as a box needs one earlier build: a file saved before has no box for it.
- **What is left out while a part is unloaded:** its faces cannot be picked, it takes no part in clash and clearance checks, and an export (STEP, STL, drawing, parts list and the rest) first says how many parts are unloaded and asks: Load all first, or Go on without them (they are then left out of the file, and the status line says so). Motion and dragging treat an unloaded part as fixed.
- **Opening a big file.** A file with more than 200 part copies, or one saved with unloaded parts, asks: Open as saved, Open all loaded, Open all unloaded, or (when the file has sub-assemblies) Tick sub-assemblies, to open only the ticked ones loaded. An older PartCraft opens the same file with everything loaded.
- {{ui:What makes it slow?}} adds a line with what unloading the heaviest parts would save.
- How fast it turns also depends on your graphics card. The numbers PartCraft has measured are in the release notes with the machine they came from.

## Joint problems

- A part no joint reaches is listed as **free** and the panel says "Bracket2 is not joined to the grounded part, so it stays where it was put."
- A loop that cannot close (the lengths do not reach, a limit stops a joint, the faces do not agree in depth): "Revolute3 closes a loop that cannot close: it is off by 2.000 mm. Check the faces, offsets and limits of the loop's joints." Its joints turn red.
- If a connector a joint uses was deleted from its part, the joint says which one, for example: the connector "bolt A" is no longer on the part Bracket. See [Connectors](topic:connectors).
- If a face or axis a joint uses is gone after editing a part: "The face this joint uses is gone from Bracket." Remove the joint and make it again. A joint that lost its place when a part was replaced has {{ui:Pick a new place}} instead.

Next: [Check an assembly for clashes and motion](topic:check-assembly).

## Built by a script

A script can build a whole sub-assembly with its joints, a wardrobe for one, and you can change its values later: see [A sub-assembly from a script](topic:sub-assembly-from-a-script).
