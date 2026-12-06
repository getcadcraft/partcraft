---
title: Build an assembly with joints
summary: Start an assembly from a part, insert copies and other part files, join them with rigid, revolute, slider, cylindrical, planar, ball and pin-in-slot joints on flat faces, center joints on axes, edit a part in place and save the assembly.
section: tasks
order: 110
keywords: component pattern, linear pattern, circular pattern, pattern components, link array, repeat a part, assembly, assembly state, states, named state, snapshot, display state, mate, mates, joint, loop, closed loop, linkage, four-bar, mechanism, rigid, revolute, slider, cylindrical, planar, ball, ball joint, spherical, pin slot, pin in slot, insert component, grounded, fixed, concentric, coincident, edit part, in context, partcraft-asm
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

New parts appear 20 mm to the right of everything already there, and stay there until a joint places them. A part with no joint can also be moved by hand: typed values or arrows you drag (see [Parts list, exploded views and moving parts](topic:assembly-bom-explode)).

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

## Fasteners and parts that snap

{{ui:Fasten}} places the screw, washers and nut for a hole, and a part can remember how it mates so that it snaps there when you drop it: see [Fasten a hole, and parts that snap into place](topic:fasten-and-snap).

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

## Work with the parts

Click a part in the view or in the list to select it. The right panel shows its part name, how many copies there are, its volume, its joints, and whether it is grounded, set by its joints, or "Not joined: stays where it was put". Buttons:

- {{ui:Edit this part}} (or {{ui:Edit part}} in the toolbar, or double-click the part in the list): opens the part for editing;
- {{ui:Insert a copy}};
- {{ui:Make it the grounded part}};
- {{ui:Remove}}: also removes its joints, after asking.

An assembly keeps at least one part: "An assembly keeps at least one part. Close it instead."

### Edit a part in place

1. Select a part and choose {{ui:Edit part}}. The part opens with its history; the heading says "Bracket (in Bracket assembly)".
2. Change it like any part.
3. Choose {{ui:Back}} in the toolbar. The assembly updates: every copy of that part changes, and joints on faces made by sketch edges follow.

Bringing the change back is one step in the assembly's undo list.

## States: save how the assembly looks and come back to it

A **state** is a named snapshot of the assembly: where every part is, the value of every joint (a hinge's angle, a slider's offset) and which parts are shown. Use states for "closed" and "open", "transport" and "working", or "with the cover hidden".

1. Put the assembly the way you want it: move free parts, turn or slide joints, hide parts with the eye.
2. Click empty space so nothing is selected. In the right panel, under **States**, type a name and choose {{ui:Save as new state}}. It appears under **States** in the list on the left.
3. To go back to it, click its row in the list. One click puts everything back, in one undo step ({{key:Mod+Z}} returns to what you had). The row that matches the assembly right now says "now".
4. Choose a state, then use the right panel: {{ui:Update to now}} saves the assembly as it is over that state, {{ui:Rename state}} gives it the name in the box, {{ui:Delete state}} removes it (undoable). Two states cannot have the same name.

States are saved in the assembly file with the parts. A file with states says file version 10, so PartCraft 0.12.1 and older refuse it with a message that it is newer, instead of opening the assembly without its states.

### States and joints: joints always win

A state never overrules a joint. A state saves the value of each joint (its angle or offset) and writes those values back, and then the assembly is placed the usual way, through its joints. So:

- A part that joints hold to the grounded part sits where its joints put it. Its saved position is not used; the joint values are what bring it back.
- A part that no joint holds ("Not joined") goes back to the position the state saved.
- A joint added after the state was saved keeps holding its parts when you switch to that state, and the state leaves that joint's values alone. A part added after the state stays where it is, and shown.
- A joint with limits, a closed loop or a coupling is solved as always. If the saved values cannot all be met, the problem shows under Joints, exactly as it would if you typed those values.
- States change only the assembly's own placement and visibility. They are not exploded views: an exploded view only moves what is drawn and works on any state.

## Component patterns: repeat a part along a line or around an axis

A **component pattern** repeats one part (the **source**) as several copies in one step: bolts along a rail, holes' bolts around a flange, legs round a table. Copies of a pattern are real parts of the assembly, so they show in the parts list and the bill of materials with the right quantity, and exports and hiding treat them as parts.

1. Select the part in the list, and in the right panel under **Pattern** choose {{ui:Linear pattern}} or {{ui:Circular pattern}}. The list shows one row for the pattern (with its count, for example "× 4") and the source and its copies under it. The right panel now shows the pattern.
2. **Linear:** the count (the source counts as one), the spacing in mm from one copy to the next, and the direction as three numbers (it is made a unit length, so 0, 2, 0 is the same as 0, 1, 0).
3. **Circular:** the count, the angle, the axis direction and a point on the axis, all in the assembly's axes. 360 degrees puts the parts all the way round at equal steps. Less than 360 spreads them from the source through that angle, so with 4 parts and 90 degrees the last one is 90 degrees from the source. Each copy is turned as well as moved. An axis that passes through the source part's origin is refused (the copies would sit on the source).
4. Change any number and the copies move; lower the count and the last copies go; raise it and new ones are added at the end. Each change is one undo step.

What follows what:

- **The source and the part.** The copies are instances of the source's part. Edit the part ({{ui:Edit part}}) and every copy changes, as with any copies.
- **The source's place.** Copies are placed from where the source is placed: by its joints, or by hand if nothing joins it. Move the source (or turn its hinge) and every copy follows, keeping the pattern's directions and spacing.
- **Mates.** A copy cannot be mated, moved by hand or removed on its own: the pattern places it. To mate a copy, choose {{ui:Break the pattern}}, which turns the copies into plain parts where they are. {{ui:Delete the pattern}} removes the copies and keeps the source. Removing the source removes its copies.
- **Where a copy has parts of its own.** Parts you mate to a copy are not supported: break the pattern first.
- **States.** A saved state keeps every part's place and visibility, copies included, and switching to it moves the source, so the copies follow. A state does not save the pattern's count or spacing: switch after you change them and copies that are new or gone are not part of the state (a new copy stays where the pattern puts it, shown if the source is shown). Because the pattern places a copy, a state's saved place for a copy is never used: the same rule as for a part held by joints.
- **Parts list and BOM.** The quantity of the part counts the source and every copy (and the grounded part and other copies of the same part). Under the table, the panel says how many of them are pattern copies. The BOM CSV and the drawing's parts list show the same quantity.
- **Limits.** One pattern per source; the source is a single part (not a member of a sub-assembly and not itself a copy); 2 to 500 parts in a pattern; 200 patterns in an assembly. No skipping of single copies, no pattern of a pattern, and no pattern along a curve.

A file with a pattern says file version 10, as one with states does, so PartCraft 0.12.1 and older refuse it by its version instead of opening the assembly without the pattern's meaning.

## Undo, save and close

- The assembly has its own undo list: {{key:Mod+Z}} and {{key:Mod+Y}} work on joints, inserts and settings.
- {{ui:Save}} or {{key:Mod+S}} downloads `<assembly name>.partcraft-asm.json`, with every part inside it. Open it later with {{ui:Open}}.
- {{ui:Close}} closes the assembly and returns to the part you started from. If the assembly is unsaved it asks: {{ui:Cancel}}, {{ui:Discard the assembly}} or {{ui:Save first}}.
- To rename the assembly, click empty space so nothing is selected and change **Name** in the right panel.

## Large assemblies

An assembly can hold thousands of copies of a few parts. Copies of one part are drawn together, a joint you turn places only the parts behind it, and the part list shows its first rows with a "Show more" button under them (the selected part is always listed).

- While you turn or zoom the view, the parts stay drawn as their real shapes. PartCraft times the frames: only if your computer draws fewer than about 20 a second does it leave out the edge lines while the view moves, then draw at a lower resolution. It falls back to one box per part only if frames still take longer than a fifth of a second. A moment after you stop, everything is drawn in full again.
- {{ui:Views}} › {{ui:Lightweight display}} keeps the boxes on all the time. Picking a part and joints still use the real parts.
- How fast it turns also depends on your graphics card. The numbers PartCraft has measured are in the release notes with the machine they came from.

## Joint problems

- A part no joint reaches is listed as **free** and the panel says "Bracket2 is not joined to the grounded part, so it stays where it was put."
- A loop that cannot close (the lengths do not reach, a limit stops a joint, the faces do not agree in depth): "Revolute3 closes a loop that cannot close: it is off by 2.000 mm. Check the faces, offsets and limits of the loop's joints." Its joints turn red.
- If a face or axis a joint uses is gone after editing a part: "The face this joint uses is gone from Bracket." Remove the joint and make it again.

Next: [Check an assembly for clashes and motion](topic:check-assembly).
