---
title: Build an assembly with joints
summary: Start an assembly from a part, insert copies and other part files, join them with rigid, revolute, slider, cylindrical, planar, ball and pin-in-slot joints on flat faces, center joints on axes, edit a part in place and save the assembly.
section: tasks
order: 110
keywords: unload part, load part, unloaded part, big assembly, large assembly, lightweight, open all unloaded, rigid group, lock parts together, group parts, move parts as one, place a part, place on a face, preview, ghost, grid of positions, fill positions, hole pattern positions, baseplate, drag on a face, component pattern, linear pattern, circular pattern, pattern along a path, path pattern, curve pattern, mirror component, mirrored part, mirror sub-assembly, two directions, grid pattern, rows and columns, repeat on matching holes, pin in every hole, leave out copies, opposite hand, left hand, right hand, pattern components, link array, repeat a part, assembly, assembly state, states, named state, snapshot, display state, replace part, replace component, swap a part, substitute, new version of a part, needs a new place, mate, mates, joint, loop, closed loop, linkage, four-bar, mechanism, rigid, revolute, slider, cylindrical, planar, ball, ball joint, spherical, pin slot, pin in slot, insert component, grounded, fixed, concentric, coincident, edit part, in context, partcraft-asm
---

An assembly puts parts together. In PartCraft, **joints** place the parts: each joint sits on a flat face of each of two parts and puts them face to face. A revolute joint lets one part turn, a slider lets it slide, a rigid joint holds it.

## Start an assembly

1. Build a part with a solid (an empty part cannot go into an assembly: "Build a solid first, then put it into an assembly.").
2. Choose {{ui:Assembly}} in the toolbar.

The status bar says "Assembly started with Part1 as the grounded part. Insert more parts (Add copy, Insert, or Edit › Duplicate), then Joint them." The left panel now lists **Parts** and **Joints**, and the toolbar shows the assembly tools. The sketch and feature tools hide.

The first part is **grounded**: it never moves, and everything else is placed relative to it.

## Insert parts

- {{ui:Add copy}} inserts another copy of the selected part (or of the last one). Copies share one part: edit it and every copy changes.
- {{ui:Duplicate}} ({{key:Mod+D}}) in the Edit group does the same for the selected part. {{key:Mod+C}} and {{key:Mod+V}} copy a part and paste it beside the others, in this assembly or another one; {{key:Mod+Shift+V}} pastes it in the same place. See [Copy, paste and duplicate](topic:copy-paste).
- {{ui:Insert}} inserts a part from a `.partcraft.json` file on your computer. The part is copied into the assembly.
- {{ui:Place}} shows a part on a face before you click: see **Place a part on a face with a preview** below.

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

## Join two parts

1. Choose {{ui:Joint}} or press {{key:J}}. The right panel says **New joint**.
2. Click a flat face on the first part. It highlights.
3. Click a flat face on the second part.

The second part jumps so its face lies against the first part's face, facing it. The joint appears under **Joints**, for example "Revolute1", and the right panel shows its settings.

- If both faces were made by revolves, the joint starts as **revolute**; otherwise **rigid**. Change it after.
- Curved faces cannot be picked: "That face is curved. Pick a flat face (to turn about a hole or a revolve's axis, choose it in the joint afterwards)."
- {{key:Esc}} cancels a joint you have started (or click a part in the list on the left).

### Joint settings

| Setting | What it does |
|---|---|
| **Type** | One of the joints in the table below |
| **Angle (°)** | Turns the second part about the joint's axis (square to the faces) |
| **Offset (mm)** | Moves the second part along the axis, away from the face (negative values push into it) |
| **Along X**, **Along Y**, **Tilt about X**, **Tilt about Y**, **Along the slot**, **Slot direction** | The other values, shown for the joints that use them |
| **Center on** (for each side) | Where the joint's axis crosses the face: "The face's own origin", the axis of a revolve ("Axis of Revolve1") or one hole's axis ("Hole1, hole 2") |

Every value a joint lets move has a drag slider under its box; the others are set once.

| Joint | What moves | Set once |
|---|---|---|
| **Rigid** | nothing | Angle, Offset |
| **Revolute** | Angle (a hinge) | Offset |
| **Slider** | Offset (a drawer) | Angle |
| **Cylindrical** | Angle and Offset (a shaft in a plain bearing) | |
| **Planar** | Along X, Along Y across the face, and Angle (a part sliding on a table) | |
| **Ball** | Angle (spin) and Tilt about X and Y, about the joint's center (a ball joint) | |
| **Pin in slot** | Along the slot and Angle (a pin in a straight slot) | Slot direction: the slot's angle from the face's X |

The X and Y of a face are those of the first part's face; the joint's center is set by **Center on**.

"The face's own origin" is the part's origin projected onto the face, which is often not where you want the parts to line up. For round parts and pins, set **Center on** to the revolve's or hole's axis on both sides: the axes then line up, like a concentric mate.

### Example: two flanges bolted face to face

1. Open the flange part (a revolve with a circular pattern of holes) and choose {{ui:Assembly}}.
2. Choose {{ui:Add copy}}.
3. Press {{key:J}}, click the flat face of the first flange's disc (the face the bolt holes start from), then the same face on the second flange. The faces were made by the revolve, so the joint is revolute.
4. Set **Center on** to "Axis of Revolve1" for both sides. The flanges now share an axis.
5. Type `22.5` in **Angle (°)** to line up the bolt holes, or drag the slider.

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

Not tested yet: groups inside a component pattern, and assemblies of several thousand parts.

A joint you drag can also stop where parts touch: see **Contact sets: parts that stop when they touch** in *Check an assembly for clashes and motion*.

## Fasteners and parts that snap

{{ui:Fasten}} places the screw, washers and nut for a hole, and a part can remember how it mates so that it snaps there when you drop it: see [Fasten a hole, and parts that snap into place](topic:fasten-and-snap).

## Linked parts: a part that follows its file

A part can be **linked** to its file. The assembly still keeps its own copy, so it opens by itself; the link only remembers the file and what it held. In the assembly panel (nothing selected) the **Linked parts** list shows each linked file with its state, how many copies use it, and the buttons:

- {{ui:Insert linked part…}}: pick a part file; it comes in linked. Inserting the same file again shares the one part, so one update changes every copy.
- States: **up to date**, **changed** (the file is not what the assembly holds), **not found** (renamed, moved or deleted) and **no access yet** (the browser has not been allowed to read it; {{ui:Check links}} asks once per session).
- {{ui:Update}}: reads the file, replaces the copy for every placed copy, keeps the joints whose faces are still there and names the ones that lost a face. One undo brings the old part back. PartCraft asks first when the part was edited in this assembly.
- {{ui:Relink…}}: pick another file for the link (a renamed file). {{ui:Break link}}: the parts stay, only the link goes. {{ui:Show in the tree}}: selects a copy.
- On a part that is a plain copy, {{ui:Replace with a link…}} picks its file and matches the joints' faces the way {{ui:Replace part}} does.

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
5. Open a joint and tick **Pin this joint** to leave it out: a drag leaves a pinned joint where it is. Pins are saved with the
   assembly's view state, not in the joint's own values. If every joint on the way is pinned, the drag says so.
6. The card over the view shows the **smallest gap** between the parts that moved and the others, refreshed about three times a
   second. It is left out in an assembly of more than 40 parts, and the card says so. After the drag, {{ui:Save as state}} on the
   card adds the pose to the assembly's states.

One drag is one {{ui:Undo}} step. A part with no joint keeps the ordinary move and turn; a part held by one planar joint keeps
its slide along the face. The drag does not stop at contact; it moves joints inside their limits only (use the clash and clearance checks, or
contact sets, to look at what it ran into).

## Move a point to coordinates

Select a jointed part and open its panel. {{ui:Pick a point}}, click a point on the part, then type the **X**, **Y** and **Z** it
should go to, in millimetres, and press {{ui:Move point}}. It is the same solve as the drag. When the mechanism can reach the
place, the point lands on it. When it cannot, the nearest pose is shown and the status line says "Cannot be reached: the nearest
pose is shown, off by … mm". One Undo step.

## Work with the parts

Click a part in the view or in the list to select it. The right panel shows its part name, how many copies there are, its volume, its joints, and whether it is grounded, set by its joints, or "Not joined: stays where it was put". Buttons:

- {{ui:Edit this part}} (or {{ui:Edit part}} in the toolbar, or double-click the part in the list): opens the part for editing;
- {{ui:Insert a copy}};
- {{ui:Make it the grounded part}};
- {{ui:Remove}}: also removes its joints, after asking.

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
2. **Linear:** the count (the source counts as one), the spacing in mm from one copy to the next, and the direction as three numbers (it is made a unit length, so 0, 2, 0 is the same as 0, 1, 0). Set **Rows** above 1 to add a second direction with its own spacing and direction: a grid of feet, clips or cells is then one pattern. The places are numbered along the first direction, then the next row, and place 1 is the source. With 3 columns and 2 rows, place 5 is the second column of the second row. The two directions must not run along each other; they need not be square, so 45 degrees apart gives a slanted grid. Type place numbers in **Left out** (for example 5, 6) to leave those places empty. The source cannot be left out, and at least one copy has to stay.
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

Not built yet: linking a file to the assembly itself, formulas in joint offsets and pattern counts, and Follow the file.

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
- If a face or axis a joint uses is gone after editing a part: "The face this joint uses is gone from Bracket." Remove the joint and make it again. A joint that lost its place when a part was replaced has {{ui:Pick a new place}} instead.

Next: [Check an assembly for clashes and motion](topic:check-assembly).
