---
title: Make toolpaths and G-code (Manufacture)
summary: Set up stock and a work origin, choose tools, add face, pocket, contour, drill and chamfer operations by picking faces (pocket and contour also from the shapes of a sketch or a DXF, with no solid), finish the whole model in 3D (parallel, scallop), simulate the stock against the model for gouges and cycle time, and download G-code from one of the three built-in posts or one you edit yourself.
section: tasks
order: 140
keywords: templates, save as template, operation template, setup template, acceleration, corner tolerance, junction deviation, triangular tabs, tab shape, clamp height, rapids above clamps, drilled entry, adaptive entry hole, one way facing, unidirectional, long side, hole order, drilling sequence, spot drill, chamfer diameter, countersink with a drill, fixture, fixtures, workholding, vise, vice, clamp, step clamp, block, vise around the stock, fixture library, fixture collision, tool holder, holder collision, stickout, shank, holder from part, collet chuck, pattern of the setup, pattern of toolpaths, several parts, multiple parts, vise row, parts in a row, nest of the same part, places, cut from a drawing, DXF, sketch, 2D, sheet, sign, letters, cut out, back and forth, raster, zigzag, detail bit, corner cleanup, two tools, exact step, step for the shop, work coordinates, cam handoff, parallel, scallop, 3d finishing, finishing, ball nose, tool library, edit post, custom post, post editor, adaptive, adaptive clearing, constant engagement, trochoidal, hsm, high speed machining, manufacture, CAM, toolpath, G-code, NC, CNC, mill, milling, pocket, contour, profile, facing, drill, peck, G83, G81, G73, chamfer, stock, work offset, G54, post processor, GRBL, LinuxCNC, feeds and speeds, simulation, gouge, cycle time, simulator window, simulation window, pop out, second window
---

The Manufacture workspace turns the part into toolpaths and writes them as G-code. Most operations are **2.5-axis** milling: the tool stays vertical, walls are cut straight down and floors flat. **3D rough** and **Rest** clear curved parts in 3D ([3D roughing and rest machining](topic:rough-3d)); **Parallel** and **Scallop** finish them ([3D finishing](topic:finish-3d)). On a machine with rotary axes any operation can have a tilted tool, and two operations move the rotary axes while cutting ([4- and 5-axis machining](topic:multi-axis)). There are operations for a lathe ([Turning](topic:turning)) and for a touch probe ([Probing](topic:probing)). It works on the named faces the mesh kernel gives the part (see [The mesh kernel](topic:solid-kernels)).

Lab build: check every program in your control's own simulator, and run it in the air above the stock first.

## Set up

1. Choose **Manufacture** in the workspace switcher, then {{ui:New setup}}.
2. On the **Setup** tab choose:
   - **Tool axis (+Z)**: which way the tool points into the part. World +Y (PartCraft's up) is the default; machine X is then world X and machine Y is world −Z.
   - **Work origin (G54)**: a stock corner or center, top or bottom, the model's top center, or the model origin.
   - **Stock**: a box or a cylinder, either the model plus offsets (sides, top, bottom) or a fixed size.
   - **Material** (sets the starting feeds and speeds), the **post** (control), the machine's maximum spindle speed, rapid rate and tool change time, coolant and the program number.

The boxes and figures of this workspace are in the part's unit, and the unit switch on the status bar changes them. The G-code stays in millimeters. See [Manufacture follows the unit](topic:part-units#manufacture-follows-the-unit).

## Tools

The **Tools** tab holds the library: flat, ball and bull nose end mills, drills, chamfer mills, face mills and thread mills, each with a T number, diameter, flutes and flute length (plus corner radius, point or chamfer angle where they apply). For finishing drilled holes there are taps (with a pitch and, if so, **Left-hand thread**), reamers and boring bars: see [Tap, ream and bore](topic:manufacture#tap-ream-and-bore).

Router bits for [Edge profile](topic:fillet-chamfer-shell#edge-profile-the-cut-of-a-router-bit) are listed under **Router bits (profile)** on the same tab. They shape the model; no toolpath is made for them yet.

My tools can be saved in the browser and moved between computers as a file: see [The tool library](topic:tool-library).

To test a part for machinability before you start (inside corners against the cutter, depth against reach, walls, setups), see [Check for machining and Check for molding](topic:check-for-making).

Spindle speed and feed come from the material: n = 1000 × cutting speed / (π × diameter), feed = n × flutes × chip load (drills: n × feed per rev). The numbers are conservative starting values from published ranges, not tuned for your machine; type your tool maker's cutting speed, chip load, rpm or feed to override them. When the speed passes the machine's maximum it is held there and the feed follows, keeping the chip load.

## Your cutting materials

In the lab build: if your shop cuts a material faster or slower than our starting values, keep your own. On the {{ui:Setup}} tab, **Your cutting materials** keeps a list in this browser, like your machines:

- {{ui:New}} starts from the ready material you choose in **New one starts from**; {{ui:Copy}}, {{ui:Edit}} and {{ui:Delete}} work on the list. {{ui:Save to file}} and {{ui:Read file}} move the list to another computer; reading merges by name and asks before it replaces a material with the same name. A file with a value out of range or a missing name is refused entry by entry, with a message, and a file of more than 200 entries is cut at 200.
- **Cutting speed** is the speed of a carbide end mill in meters per minute (HSS tools use 0.35 of it). **Chip load per tool diameter** times the tool's diameter gives the chip load per tooth, kept between **smallest** and **largest**. **Drilling speed** is a share of the cutting speed, and **Drill feed per turn per diameter** gives the feed per revolution of a drill. The boxes use the part's unit, like the Tools tab.
- Pick it under **Material**, after the ready six. Every operation's spindle speed and feed, the Tools tab and the setup sheet follow it, and the note under the speeds says "From your cutting material". A tool's own typed rpm, cutting speed or feed still wins, and the machine's highest speed and feed still apply.
- The values are your own: we do not check them against any tool maker's chart. They drive a real spindle, so try them on scrap first.
- The part keeps a copy, so it opens and cuts the same on a colleague's computer. There the list shows "(name), from this part" and **Keep in my list** saves it. Editing a material the open part uses asks **Use the changed values in this part**: Yes changes the part in one {{ui:Undo}} step; No leaves the part as it is. An older version of the app opens the part and cuts with the ready material it started from.

This is the cutting table only; it is not the material of the part (density, strength).

## Tool holders

On the **Tools** tab a milling tool or a drill can carry a holder. {{ui:Add holder}} starts one; give it:

- a **Holder name**, so that other tools can use the same one;
- the **Stickout**: from the tool tip to the lower face of the holder;
- the **Shank diameter** above the flutes (blank = the cutting diameter);
- one to eight **segments** from the tool end up, each a cylinder or a cone: lower diameter, upper diameter and length.

A new holder starts as one cylinder 40 mm across and 40 mm long, with a stickout of three tool diameters (or the flute length, if that is more): change it to the sizes of your holder. A diameter can be up to 300 mm, and a length or stickout up to 500 mm. The boxes and the warnings are in the part's unit.

{{ui:Save holder}} keeps a named holder in this browser, and **Use a named holder…** puts a holder of this part or a saved one on another tool. Changing the shape of a named holder changes it for every tool **in this part** with that name; the stickout and shank stay with each tool. The part keeps its tools' holders, and a tool library file carries them.

{{ui:Holder from part}} reads the profile off the open part: its largest radius at every height along the setup's tool axis, about the middle of the part. The part's lowest end is taken to be the tool end; {{ui:Turn end for end}} swaps it. Where a part has more steps than eight segments can follow, neighbors are joined so that the holder is never smaller than the part.

### Try it: a deep pocket

1. Make a block 60 × 60 × 50 mm with a 12 × 12 mm pocket 40 mm deep in its top, then choose **Manufacture** and {{ui:New setup}}.
2. On the **Tools** tab pick the 6 mm end mill, choose {{ui:Add holder}} and set the **Stickout** to 15.
3. Add a {{ui:Pocket}} operation on the pocket's floor with that tool, set its step-down to 10 and choose {{ui:Simulate}}.
4. The operation warns that the holder hits, and names a stickout that clears it (about 41 mm here: the pocket depth plus the stock on top). The moves that hit are red.
5. Set the stickout to that figure and {{ui:Simulate}} again: the warning is gone.

The warning has a **Set stickout to …** button with that figure: one click sets it and makes the toolpaths again ([Fix buttons](topic:manufacture#fix-buttons)).

A real tool may not stick out that far safely. If it cannot, use a longer or thinner holder, or a longer tool.

### What is checked

Every cutting and linking move of each 3-axis milling and drilling operation (3D roughing, rest machining, parallel and scallop finishing included) is sampled, and the shank and holder are tested against the part and against the stock still left at that move. A hit gives a warning on the operation with the worst point, how high the material stands above the tool tip and the shortest stickout that clears it; the moves that hit are drawn **red** and the holder turns red in the view and in the simulation window. A wall the cutter itself touches is not a hit.

- A tool without a holder says so: holders are not checked for it.
- A tilted or 5-axis operation says **not checked**.
- Material over the tool counts as a hit. A path that runs under an overhang is never reported clear.
- A very long path is sampled more coarsely, and the warning says at what spacing.
- The check does not change the toolpath, and the holder is taken to carry on upward: the spindle and the machine are not modelled. Vises and clamps you add to the setup are checked ([Vises, clamps and blocks](topic:manufacture#vises-clamps-and-blocks)). Run the program in the air first.

## Vises, clamps and blocks

Add what holds the work to the setup, see it around the stock, and be told before posting when a toolpath would run into it. Open the {{ui:Setup}} tab; **Fixtures** is under the stock.

- {{ui:Vise around the stock}} adds a vise with its jaws touching the two Y faces of the stock. {{ui:Grip depth}} is how far below the stock top the jaws end.
- {{ui:Add vise}}, {{ui:Add clamp}} and {{ui:Add block}} add one with first sizes: a clamp on top of the stock at a corner, a block beside it. A step clamp has a length, width and height, and its bolt is a cylinder with a diameter and a height above the clamp.
- Each has a name, its middle (X, Y) and its underside (Z) measured from the work origin, an angle about Z and its sizes, in the part's unit. {{ui:Remove}} takes it away. Each change is one undo step, and fixtures are saved in the part. Choosing another work origin does not move them off the stock; the numbers shown change.
- {{ui:Save to library}} keeps a fixture by name in this browser, {{ui:Add from library}} puts it in another part and {{ui:Delete from library}} forgets it. While the library is empty it offers vises 100, 125 and 150 mm wide as starting points: they are round sizes, not any particular vise, so measure yours.
- The fixtures are listed on the [setup sheet](topic:manufacture#setup-sheet-for-the-operator).

### Keep moves above the clamps

Under **Fixtures** tick **Keep moves between cuts above the clamps** to lift the moves over tall work holding. The tallest fixture top plus **Room above the tallest** (5 mm unless you type another) is worked out and shown, and every clearance and retract height of the milling, drilling and probing operations is raised to at least that, including the lift at the end of each operation. A **Drill** operation then returns to the initial height between holes when its R plane is below it. Heights that are already higher stay as they are, and without a fixture nothing changes. Higher moves raise the program's highest point, which the check of your machine's travel uses. Turning, two-sided and rotary setups are not checked against fixtures, so the box is greyed there with the reason; a tilted operation keeps its own heights. The box and its figure are saved in the part. The switch lifts only the moves between cuts: a cutting move that runs into a fixture is still reported by the check below. Nothing has been cut on a machine with this.

### What is checked

No move may touch a fixture. The cutter, and with a [holder](topic:manufacture#tool-holders) the shank and holder, are tested along every cutting move and every fast move of each 3-axis milling, drilling and probing operation, with no allowance at the sides. The warning names the fixture, the worst place and the depth; the moves are drawn red, also in the simulation window; and posting is held ([When the check finds problems](topic:manufacture#when-the-check-finds-problems)). A fixture stands once on the table: with [a pattern of the setup](topic:manufacture#the-same-part-at-more-places) the moves at every place are checked against it.

The cutter, shank and holder are taken to carry on upward for ever, so a tool that passes under an overhang of a fixture is reported too. The spindle and the machine are not modelled. Fixtures are not stock: they do not change the simulation or the gouge count. Manual G-code lines, the control's own moves to and from a tool change, turning, two-sided setups, machines with rotary axes and tilted operations are not checked; the Setup tab says so, and the fixtures are still drawn. Fixtures are boxes and the bolt a cylinder: a shape of your own cannot be used as a fixture. A part cut from a sketch with no solid has no fixtures. A setup holds up to 24 fixtures. A very long toolpath is checked at wider spacing; where that spacing could step over a thin fixture, the operation says so and is not shown as clear.

### Try it: a contour and a vise

1. Make a block 60 × 40 × 20 mm, choose **Manufacture** and {{ui:New setup}}. On the {{ui:Setup}} tab, with {{ui:Grip depth}} at 8, choose {{ui:Vise around the stock}}. Two jaws and a base appear, the jaws against the sides of the stock.
2. Add a {{ui:Contour}} on the block's top face, set its {{ui:Bottom Z (empty: from the model)}} to -20 and choose {{ui:Simulate}}. The operation warns that the cutter runs into the vise, gives the place and the depth, and the moves that hit are red. {{ui:Post}} would be held.
3. Set {{ui:Bottom Z (empty: from the model)}} to -6, above the top of the jaws, and {{ui:Simulate}} again. The warning is gone.

The cut at -6 does not go round the whole height of the block. To finish it, you would turn the part over or hold it another way.

## Add operations

Each toolbar button adds an operation and, where it needs geometry, starts picking: click faces or edges in the view (click again to drop one), then {{ui:Done picking}} or {{key:Esc}}.

| Operation | Pick | What it does |
|---|---|---|
| {{ui:Face}} | nothing | Zig-zag passes over the whole stock, past its edges, down to the model's top. **Direction**: **Along X**, **Along Y** or **Along the long side** (X when the stock is at least as long in X as in Y, else Y; it follows a changed stock). Tick **One way** to cut every pass the same way, from the low end toward the high end (toward +X or +Y): after each pass the tool lifts to the retract height (the clearance height when the retract height is not above the stock), goes back and feeds down again outside the stock. It takes longer |
| {{ui:Pocket}} | a flat floor face, a round hole, a closed chain of edges, or shapes of a sketch | Clears the region in offset passes inside-out (or back and forth), at each step-down; islands (faces standing up inside the floor) are left; a floor open all round (nothing higher outside it) is cleared out to the stock edge. A round hole is entered by a helix; to mill a hole to a set size use {{ui:Bore mill}} |
| {{ui:Adaptive}} | the same as Pocket | Clears the same region in passes that each cut a set width (**Engagement**, a fraction of the diameter), so the cutter never takes a full-width slot, even in corners; it goes in by a helix and finishes the walls at each level. Narrow cuts allow a deeper step-down and a higher feed |
| {{ui:Contour}} | a flat face (its outline), a round face, edges, or shapes of a sketch | Follows the outline offset by the tool radius, outside or inside (or on the line, for a sketch shape or by setting **Side**), with a lead-in and lead-out (see "Lead-in, lead-out and the start point" below) and optional tabs. A line of edges that does not close is cut on its left or right, or on the line: see "Open outlines, steady ramp and sides" below |
| {{ui:Drill}} | holes (click a hole's wall or its rim) | Drills each hole with a canned cycle: peck (G83), drill (G81) or chip break (G73), or finishes drilled holes with **Tap**, **Ream** or **Bore** (see "Tap, ream and bore" below); or give a diameter, or a smallest and largest diameter, to drill every hole that fits (see "Drilling: dwell, pecks and hole sizes" below) |
| {{ui:Bore mill}} | round holes (wall or rim), or a diameter range | **Bore milling**: mills each hole to size along a helix with a flat or bull-nose end mill smaller than the hole. See [Bore milling](topic:manufacture#bore-milling) |
| {{ui:Thread mill}} | round holes or round bosses | **Thread milling**: cuts a thread inside a hole or around a boss with a thread mill. See [Thread milling](topic:manufacture#thread-milling) |
| {{ui:Chamfer}} | a face's outline or edges | Runs a chamfer mill along the edge so it cuts the width you set |
| {{ui:Deburr}} | nothing (every sharp outer edge) | Breaks every sharp outer edge of the part with a chamfer mill or a ball cutter. See **Deburr** below |
| {{ui:Parallel}} | nothing (the whole model) | 3D finishing in parallel lines at any angle, following the surface with a ball, bull-nose or flat end mill. See [3D finishing](topic:finish-3d) |
| {{ui:Scallop}} | nothing (the whole model) | 3D finishing in passes a set distance apart over the surface, so the ridge between them has the height you ask for |
| {{ui:Waterline}} | nothing (the whole model) | 3D finishing of steep walls in level lines at one height after another, in steps or as one ramp. See [3D finishing](topic:finish-3d#waterline) |
| {{ui:Radial}} | nothing (the whole model) | 3D finishing in passes like spokes from a center, for domes and bowls. See [Radial and Spiral](topic:finish-3d#radial-and-spiral) |
| {{ui:Spiral}} | nothing (the whole model) | 3D finishing in one unbroken spiral about a center |
| {{ui:Flat floors}} | nothing (every level face) | Finishes every floor, ledge and boss top with a flat or bull-nose end mill. See [Flat floors](topic:finish-3d#flat-floors) |

Select an operation in the list to change its tool, heights (clearance, retract, feed height, top, bottom), step-down, stepover, stock to leave, finishing pass, entry (helix, ramp or plunge), climb milling, tabs or cycle. {{ui:Up}} and {{ui:Down}} move it one place ({{ui:Order by tool}}, below, reorders the whole list), {{ui:Suppress}} leaves it out, {{ui:Delete}} removes it; to copy one or add one behind it, see **Copy, paste and reuse operations** below. Everything is in the undo history and saved in the part file.

### Order by tool

Under the list, **Tool changes: n** says how often the program changes tool. {{ui:Order by tool}} puts the operations of each tool together: tools in the order they are first used, and the operations of one tool in the order they already have. A box lists the new order with each tool and the saving, such as from four tool changes to one; {{ui:OK}} takes it, as one undo step, and {{ui:Cancel}} changes nothing. When no tool change would be saved, the status line says so and the list stays as it is.

It never changes a tool, a tool number or a setting. A rest pass (a detail bit) never goes before the operation it follows. Nothing is moved across a Manual G-code step (below), and it is not counted as a tool change. Suppressed operations, ones without a tool and ones whose toolpath failed keep their places and are not counted. Probing and part-off operations keep their places too, and nothing is moved across them. With two sides, each side is ordered on its own.

Read the order through before you take it: it knows about tools, not about machining, so a finishing pass may now come before roughing done with another tool. It has not been tried on turning jobs, on two-sided jobs in the app, or with machines whose tool changer holds a limited number of tools.

### Your own G-code between operations

To stop the machine and move a clamp between two operations, or to write anything else the program needs at one place, add a **Manual G-code** step: {{ui:More}} on the toolbar, then {{ui:Manual G-code}} under **Your own lines**. Give it a name, type its lines (such as `M0`, a program stop) and use {{ui:Up}} and {{ui:Down}} to put it where it belongs. {{ui:Suppress}} leaves it out and {{ui:Delete}} removes it; each change is one undo step, and the step is saved in the part.

The posted program holds, at that place, the step's name as a comment and then your lines as typed: up to 40 lines of 120 characters, with control characters taken out. The next operation then states again what it needs, as after a tool change: units and work offset, tool, spindle, coolant, positions and feed. A stop to change tools is written only when the next tool differs from the one before the step. Nothing is added around your lines, so the spindle and coolant stay as the operation before left them: put `M5` and `M9` before a stop if you reach into the machine.

**Nothing reads your lines back.** They are not in the simulation or the time estimate, and they are not checked against the stock, the fixtures or your machine's travel. When a line holds a movement, tool change or spindle word, the panel says **The simulation and the time do not read these lines.** A wrong line can crash a machine: read the posted file, and run it in the air first. A lathe (turning) program with a manual step, and these lines on a real machine, have not been tried.

A part that holds a manual step needs this version of PartCraft or newer to open.

A pocket's stepover is at most half the tool diameter, so every point of its floor lies within one tool radius of a pass. Inside corners keep the tool's radius.

**Corner reliefs** on a Pocket or an inside Contour (the setting is **Corner reliefs (toolpath only)**, default **None**) overcut each sharp inside corner with a dogbone or T-bone move on every depth pass, so a square part fits. It changes the toolpath and the simulation, not the model. See [Corner relief](topic:corner-relief), which also says what is not tested.

**Contour entry and tabs.** **Ramp in along the path** takes effect only when there is no lead-in or lead-out (both **None**, or **Lead-in/out radius (× diameter)** 0 with the arcs) or the shape is cut **On the line**. With a ramp and tabs together, the ramped pass still lifts over each tab: inside a tab it never goes below the tab's top, and the last loop at depth keeps the tabs. An outline too short for the number of tabs at their width gets none: check the simulated stock before you cut.

### Lead-in, lead-out and the start point

**Lead-in** and **Lead-out** are set apart, each to one of four kinds:

- **Arc** (the default): a quarter circle that runs into or out of the path. Its radius is **Lead-in/out radius (× diameter)**.
- **Square line**: a straight line at a right angle to the cut, **Lead-in length** or **Lead-out length** long (5 mm unless you change it).
- **Tangent line**: a straight line in line with the cut, the same length setting.
- **None**: the tool goes down, or lifts, on the path itself.

A lead stays on the air side. When you choose a kind or a start point, each lead is checked against the outline (never nearer than the tool radius plus **Stock to leave**) and against anything of the part standing higher than the cut under the tool. A lead that would cut into the part is halved up to three times and then left out, and a warning says which. The lead is not shortened for a vise, a clamp or stock left by other operations; the finished toolpath is checked against the fixtures of the setup.

**Start point.** **Pick start point**, then click on an outline in the view: the green dot shows where the tool goes down. Or type **Start point (% along the outline)**. **Automatic start** forgets the picked points. A picked start is kept as a share of the outline's length, so it stays put in proportion when the part changes size; when an outline is gone, the automatic start is used and a warning says so. A start picked in a corner may leave no room for a lead. With no start picked and a chosen kind that does not fit at the nearest point, the path starts mid-way along its longest side.

A job saved earlier, with both leads left at **Arc** and no picked start, is cut as before. The two settings have no effect with **Ramp all the way down** or on a cut **On the line**.

### Drill every hole of the part

**Drill all holes** (beside Drill in the toolbar, and at the top of the Add operation list) makes the Drill operations a part's holes call for, one per hole size, in one step.

1. Press **Drill all holes**. A box lists each size of round hole along the tool axis: how many there are, whether they go through and how deep the deepest is, the thread sizes whose tap drill that size is, and the drill that will be used.
2. Leave a size ticked to make its operation, or untick it. A size that already has a Drill operation (its diameter range holds the size, or its picked holes are all of that size) says **has an operation** and starts unticked.
3. Press **Make**. Each ticked size becomes a Drill operation named with the size ("Drill 6.8"), set to every hole of that size, after the last operation of the side that is open. The first new operation is selected. One Undo takes back the operations and the new drills together.

The drill is the first of these: a drill of that diameter (within 0.01 mm) already in this part (**from this part**), then one in your tool library (**from your library**, a copy that keeps its name and feeds), then **new**, a drill of that size with flutes long enough for the deepest hole. A line marked with a warning has a drill whose flutes are shorter than the hole; the operation is still made and shows the usual note.

It does not make center drilling, tapping or counterbores (tap a hole with a second Drill operation: see below), and a tap, ream or bore operation does not count as drilling.
The box does not list holes on other sides of the part: choose the side first. A counterbored or countersunk hole is two or more round faces on one axis, and each diameter is listed as a size of its own.

### Drilling: dwell, pecks and hole sizes

- **Dwell at the bottom (s)**: the drill waits at the bottom of each hole. 0, the default, writes the program as before. How each post writes it: the Fanuc-style post uses G82 with P in milliseconds for plain drilling and G4 P in milliseconds after a written-out hole; LinuxCNC uses G82 with P in seconds, or G4 P in seconds; GRBL writes G4 P in seconds; the conversational post puts the seconds in the cycle definition (Q211), or calls CYCL DEF 9 after a written-out hole. These follow the controls' published manuals and **have not been run on a machine**: check the unit of P on your control before you cut.
- **Each peck shorter by** and **Least peck**: with a peck depth of 6, shorter by 1 and a least peck of 2, the pecks are 6, 5, 4, 3, 2, 2 and so on, measured from the R plane. No canned cycle does this, so every peck is written out as moves. The panel lists the pecks of the deepest hole.
- **Tip through.** With **Full diameter through** ticked (the default), a through hole is drilled past the breakthrough by the length of the drill point, half the diameter divided by the tangent of half the point angle, so the full diameter comes out the far side. The panel says how far that is. A blind hole is drilled to its floor and no further; make any older program with blind holes again, since it could run deeper than the model.
- **Holes from diameter** and **Holes up to diameter** drill every round hole along the tool in that range (0 leaves that end open). Faces you picked take their place. **Hole sizes in the part** lists each diameter, how many there are, which are in range and the threads that diameter is the tap drill for (metric coarse, UNC, UNF and BSW; inch sizes by the major diameter less one pitch, within 0.1 mm).

- **Hole order.** **Shortest travel** (the default) takes the nearest hole next, starting from the stock's front-left corner. **Rows along X** and **Rows along Y** run one row (or column), then the next one the other way; holes within 0.5 mm of each other across the row count as one row. **As picked** follows the order you clicked the holes; holes chosen by a diameter or a range, and dowel holes, have no picked order, so the shortest travel is used and the panel says so. **Travel between holes** adds up the straight moves for the order chosen.
- **Chamfer diameter** (0, the default, is off) is for a spot drill or another drill with a point: each hole is cut only until the point is that wide at the hole's top, so the depth below the top is the length of the drill point times the chamfer diameter divided by the tool diameter (a 10 mm 90° spot drill and 6 mm: 3 mm deep). It is a plain cycle (G81, or G82 with a dwell): the cycle choice, pecks and **Full diameter through** are not used. Make it wider than the hole to leave a chamfer on the rim. A tool with a flat end gets a warning and drills as usual; a chamfer wider than the tool is refused. This **has not been run on a machine**.

A part that uses a lead kind, a picked start, a dwell, a shrinking peck, a diameter range, **Along the long side**, **One way**, a hole order or a chamfer diameter cannot be opened by an older PartCraft as it is: it refuses it or drops the setting.

### Tap, ream and bore

A **Drill** operation has three more choices under **Cycle**, for holes that are drilled already. Make the drilling first as its own operation, then add a Drill, pick the same holes and choose the cycle and its tool. Each cycle needs its own kind of tool from the **Tools** tab (**Tap**, **Reamer**, **Boring bar**); with another tool the operation says which it needs and makes no toolpath.

To tap two M8 holes made as tapped Hole features:

1. Drill them first: {{ui:Drill all holes}}, or a Drill operation of your own.
2. On the **Tools** tab add a **Tap** of 8 mm with a pitch of 1.25 (**Add tool**).
3. Add a second **Drill** operation, choose **Cycle: Tap**, choose the tap as its tool and click the rim of each hole. **Pitch** and **Thread depth** fill in.
4. Check the feed shown in the panel and simulate.
5. Post, and read the tapping block before it goes to the machine.

- **Tap.** **Pitch** and **Thread depth** are filled in from tapped Hole features when you pick their walls (or give their tap drill size as a diameter); type them for other holes. The pitch must be the tap's pitch. **Thread depth** is measured from the top of the hole; 0 means as deep as the hole, and on a through hole the tap then runs past the far side by the **Breakthrough** distance. A blind hole tapped to its floor gets a warning. The feed is exactly pitch × spindle speed; the panel shows it. A **Left-hand thread** tap makes a left-hand cycle.
- **Ream.** Feeds in and feeds out at the same feed, with a **Dwell** at the bottom if you set one.
- **Bore.** Feeds in; **Way out** is **At the feed**, or **Spindle stopped, rapid**, which can leave one line down the bore. The spindle is not oriented and the tool does not step aside.

In the posted program:

| Post | Tap | Ream, bore out at the feed | Bore, spindle stopped |
|---|---|---|---|
| Fanuc-style | `M29 S`, then G84 (G74 left hand) with F = pitch × rpm | G85 (G89 with a dwell) | G86; with a dwell written as moves with M5 and M3 |
| LinuxCNC | G33.1 K, one for each hole (M4 before a left-hand tap) | G85 (G89 with a dwell) | G86 P |
| Conversational, Heidenhain-style | CYCL DEF 207 | CYCL DEF 201 | CYCL DEF 202 |
| GRBL (plain moves) | refused, with the reason | moves at the feed | M5, rapid out, M3 |

A tap is never written as plain moves. A post without a tapping cycle, and a tool direction the post cannot keep the cycle for (tilted), refuse the program and say why. **These cycles were written from knowledge of the controls; they have not been checked against the makers' manuals and have not been run on a machine.** Read the program, check your control's manual, and try it in the air first.

The simulation and the time estimate show a tap going in and out at its feed; the thread itself is not cut into the simulated stock (only its core). Feeds and speeds for the three tools are starting values. **Order by tool** never moves a tap, reamer or boring bar ahead of the drilling of the same holes. A part that uses these cycles or tools needs this version of PartCraft or newer to open. My saved taps, reamers and boring bars are kept apart from the other saved tools, so an older PartCraft in the same browser does not see them and does not disturb the list.

### Bore milling

{{ui:Bore mill}} mills a round hole to size with an end mill smaller than the hole, so one cutter does many sizes. Pick the holes' walls or rims, or leave nothing picked and give **Holes from diameter** and **Holes up to diameter**.

1. **Bore diameter** is the size to finish at; 0 means each hole's own. It cannot be smaller than the hole in the part.
2. The tool goes down a helix, **Depth per turn** at a time. Where the hole is more than about twice the cutter, several helices go outward, **Stepover** (× the cutter diameter) apart, and no core is left standing.
3. **Finish allowance** is left on the wall and then cut by one full circle at full depth. **Spring pass** repeats that circle. The side of the flute cuts the whole depth on this pass, so the flute must be long enough (you are warned).
4. The tool enters and leaves by a half circle from the middle of the hole. A blind hole ends flat at the bottom; a through hole goes past it by **Breakthrough**.
5. **Climb milling** turns counter-clockwise inside a hole; off turns clockwise.

A cutter as wide as the hole or wider is refused. The feed shown is the one at the cutting edge: inside a small hole the tool's centre is fed more slowly, so that the edge still moves at that feed. The toolpath and the program use G2/G3 moves with Z; a post without helical arcs writes short lines.

### Thread milling

{{ui:Thread mill}} cuts a thread with a thread mill, inside a hole or around a boss. Which of the two follows from the face you pick.

1. In the **Tools** tab, a thread mill has a diameter, a **Tooth pitch** (0 for a single point, which cuts any pitch) and **Rows of teeth**. Its flute length is how deep it reaches.
2. Pick a face. Where the face has a tapped Hole or a Thread feature, **Thread diameter**, **Pitch**, **Thread length** and **Thread hand** are filled in from it; otherwise type them. One operation cuts one size.
3. A single point makes one turn for each pitch of length. A cutter with several rows makes one turn at each station, after an arc lead in; its pitch must be the thread's.
4. Inside a hole the cutting edge reaches the thread's major diameter; on a boss it reaches the minor diameter. The panel says which diameter the path runs on. A cutter that does not fit inside the minor diameter is refused.
5. **Passes** (1 to 4) come to depth in steps; **Spring pass** repeats the last. Inside, climb milling a right-hand thread goes from the bottom up; a left-hand thread, or conventional milling, reverses it. Outside, it is the other way round.

**Thread milling is not drawn in the stock picture**: the simulation keeps one height at each point and cannot show material cut away under an edge. Holder and fixture checks still run; for a holder with no shank diameter a thread mill's neck is taken as 0.65 of its diameter. The program has not been run on a machine: check the thread with a gauge and try it in the air first. A Thread feature shown as **Modelled** has no plain round face to pick; leave it cosmetic.

**Order by tool** never moves a bore or thread operation ahead of the drilling of the same holes. A part that uses Bore mill, Thread mill or a thread mill tool needs this version of PartCraft or newer to open. A thread mill saved to your own tools is kept apart, so an older PartCraft in the same browser does not disturb the list.

### Tabs where you want them

**Tabs** spreads the holding tabs evenly. To put them where they are easy to sand off, select the Contour and use the view: each tab is a handle on the outline (white; orange when selected). **Drag** a handle along the outline to slide it, **click** the outline to add one, **select** one and press **Delete** to remove it. The toolpath is made again after each change. A tab is **refused**, with the reason in the status line, when it sits on a corner (within half its width of a turn over 30°) or overlaps another tab. **Even spacing** in the panel forgets the placed tabs and goes back to the count. Placed tabs are saved in the part only when you use them, and then the **Tabs** count is not used.

**Tab shape.** Under the tabs of a Contour (and of a Pocket that keeps its middle), **Box** leaves a flat-topped bridge and **Triangle** leaves a ridge, so there is less to cut off afterwards. A triangle is the typed **Tab width** wide at the foot and **Tab height** high at its middle. The cutter climbs over half the width, stays up for one cutter diameter and comes down the other half; these slopes are steeper than a ramp, so they run at the plunge feed. Placed tabs, ramps and the finished-part view follow the shape, and a detail bit stays above the slopes.

### Open outlines, steady ramp and sides

**An open line of edges.** Pick edges that make one line without a branch or a gap (a slot edge, a trim line, one side of a part) and the Contour cuts along it. Set **Side of an open line**: **Left** or **Right** put the tool centre one tool radius (plus **Stock to leave**) off the line, seen along the direction of travel; **On the line** runs the centre along the edges. The path starts at the free end of the first edge you picked; tick **Reverse the direction of an open line** to run it the other way (left and right swap, and climb or conventional follows from the direction). Corners on the outer side are joined with an arc and on the inner side trimmed. The program refuses a line the tool does not fit beside, and says why. Edges that branch, have a gap or are separate pieces are refused with a message. An open line has no tabs. The **Lead-in/out radius** gives a quarter-circle lead-in and lead-out at the two ends, curving away from the line (none on the line itself, and none with a ramp: then the tool ramps back and forth along the line). Those two arcs are not checked against the part: look at the preview. A lead kind you choose for an open line is checked.

**Pick a chain.** With Contour's edge pick on, **Alt-click** an edge, or press **Add the chain**, to take the edges that continue the last one tangent to it, up to a branch or a corner sharper than 20 degrees.

**Ramp all the way down.** On a Contour, this tick makes the tool descend in one steady spiral round the outline from the top to the bottom, dropping at most **Step-down** per turn (less when **Ramp angle** is shallower), then run one flat turn at the bottom. There is no retract between levels. Tabs are kept: the path lifts over each tab. The lead-in is not used with it. On an open line the tool ramps back and forth along the line, then makes one flat pass in the direction of travel.

**A side for each outline.** When a Contour holds several outlines picked on the solid, **Outlines and their sides** lists each one (closed or open line, and its length) with its own side. **Automatic** keeps the usual rule (a round hole inside, anything else outside). Parts saved earlier have no list and cut as before.

Not tested: open lines that cross themselves, and very short lines. Not built: compensation done by the control (G41, G42); the posts write ordinary moves and arcs only.

### A finish pass

**Finish pass: leave on the wall (mm)** on a Contour is 0 (off) by default. With a value, the depth passes stand that far off the wall, then one more pass at full depth runs on the true outline at **Finish pass feed** (0 = the cutting feed), with the tabs kept. This is a different thing from **Stock to leave**, which leaves material for a later operation. It works on outside and inside cuts, not on **On the line**.

### Deburr

{{ui:Deburr}} finds the sharp outer edges of the part by itself and breaks them all in one operation, with a chamfer mill or a ball cutter.

1. Press {{ui:Deburr}} in the toolbar. The paths are made at once.
2. Set {{ui:Edge break}} (0.2 mm to start with). On a level edge it is the width the Chamfer operation would cut with that width; on a ball cutter it is how far the ball reaches into each of the two faces.
3. {{ui:Sharpness limit (°)}} is how much the two faces must turn for the edge to count: 30 to start with. Inside corners, rounded edges and smooth joins are left alone.
4. {{ui:Also edges of holes}} takes hole rims and the edges of windows and pocket mouths that lie inside a face.
5. To spare some edges, press {{ui:Leave out}} and click an edge in the view: its whole chain is left out. Click it again to put it back, or press {{ui:Put all back}}.

The panel says how many edges are broken and how many are skipped and why: on the underside, upright, not reachable by this cutter, or under an overhang. A chamfer mill cannot follow an edge steeper than 90° less half its angle, and cannot break an edge whose faces are too close to level for its angle: a 90° mill breaks the edge between a top face and a face that stands at more than 45°, not a gentler one (use a ball cutter or a wider angle). Where the tool would cut more than the break into anything else, such as a wall beside the edge, the path stops and starts again past it, and pieces shorter than the tool's radius are left out. The simulation does not report the break itself as a gouge.

The trimming tests points on the part's surface, so a very thin fin between two of them could be missed: look at the simulation. Deburring is 3-axis, from the direction of the operation's tool. Run it after the faces are finished. It has not been run on a machine. A part with a Deburr operation is saved in a newer file version, which an older PartCraft says it cannot open.

### Adaptive clearing and drilled entry

**Down a drilled hole.** Set **Entry** on an Adaptive operation to **Drilled hole** and the cutter goes down in a hole that an earlier Drill operation of the same setup and side made, at rapid to the feed height above the level and then at the plunge feed, at every level, with no helix. The hole counts only when the drill is at least 0.2 mm wider than the cutter, reaches the level, and its middle is at least the cutter's radius plus **Stock to leave** from the walls; chamfer spot drills do not count. Where none fits, the cutter goes down in a helix and a warning says so. The figures under the operation give the number of **Entries down a drilled hole**. It works from the setup's own direction on side A: a tilted or side B operation is refused. {{ui:Order by tool}} never moves such an operation ahead of its drill.

**Adaptive clearing** keeps the cutter's engagement near one value. An engagement of 0.15 of the diameter is an engagement angle of about 46°: the arc of the cutter's edge in the material. An offset pocket, by contrast, cuts full width on its first pass and wraps further round in every inside corner. Between passes the tool stays down where it moves through cut air, and lifts and comes down in cut air elsewhere. The passes are worked out on a fine grid over the region (cells about a twelfth of the tool radius), so the engagement can run up to about a cell wider than set; the walls are finished exactly. A big open region makes a long program with many short moves.

## Copy, paste and reuse operations

Under the list of operations are {{ui:Copy}}, {{ui:Paste}}, {{ui:New operation after…}}, {{ui:Copy settings from…}}, {{ui:Save as template…}} and {{ui:Templates…}}.

- **Copy and paste.** Select an operation and choose {{ui:Copy}}, or press {{key:Ctrl+C}} while the operation list has the focus. Select another and choose {{ui:Paste}} ({{key:Ctrl+V}}): the copy goes after it, as **Pocket 1 (2)** if the name is taken. Elsewhere on the screen these keys keep their usual meaning. One undo takes a paste away.
- **Into another part.** Copy in one browser window, then paste in a second window of the same site with the other part open (or open the other part in the same window). The tool comes along: a tool the part already has (same kind, diameter, flutes, lengths, holder and feed settings) is used, otherwise it is added, under the next free number if its own is taken. Your existing tools are never changed. The picked faces, edges and sketch shapes belong to the first part, so they are left behind: the status line names the operations to pick geometry for. The browser may ask to let the page read the clipboard; if you refuse, the copy made in this browser is pasted.
- **A whole setup.** On the {{ui:Setup}} tab, {{ui:Copy setup}} takes every operation with the machine, stock and work origin. On paste, tick {{ui:Use this setup's machine, stock and origin too}} to take those as well; unticked, only the operations arrive. Ticked, this part's setup is replaced (undo brings it back). Dowel pin positions are not taken into another part.
- **New operation after…** adds an operation of the kind you choose right behind the selected one instead of at the end.
- **Copy settings from…** gives the selected operation the tool, heights, step-down and every other setting that both kinds have, from the operation you choose. Its geometry, name and side stay, and so does a setting the other value does not fit; the status line says how many were taken. A tool of a kind that cannot make this cut is not taken.
- A detail bit operation copied by itself arrives as an ordinary operation on the main one's shapes. A **Manual G-code** step is copied with its lines.

### Templates for the next job

A template is one operation, several, or a whole setup, kept under a name.

- **Save.** {{ui:Save as template…}} (under the operation list and on the {{ui:Setup}} tab) offers **This operation**, **Ticked operations** or **The whole setup, with every operation**. Type a name and choose {{ui:Save}}. A name already used asks before it replaces. The tools the operations use go with them.
- **Apply.** Open the other part, choose {{ui:Templates…}} (also offered before the part has a setup), pick one and choose {{ui:Apply}}. The operations go after the selected one and tools are matched or added as in a paste. A template never holds picked faces, edges, sketch shapes, tab places or pin places: the status line names the operations to pick geometry for. Typed heights and depths are kept as saved, so check them against the new part.
- **A whole setup** replaces this part's machine, stock and work origin, and brings its fixtures, pattern of places and work position when it has them. One undo brings the old setup back.
- **Rename, delete, share.** The same box has {{ui:Rename…}}, {{ui:Delete…}}, {{ui:Export file}} and {{ui:Import file…}}. An imported template with a taken name gets a number.

Templates are kept in this browser only, not in the part, and are not copied to your other computers. Browser storage is small and clearing the site's data removes it: export the templates you want to keep. If the store is full, saving says so.

## From a sketch or a DXF, with no solid

{{ui:Pocket}} and {{ui:Contour}} can cut the closed shapes of a sketch directly. Nothing has to be extruded. A DXF drawing opens as a sketch ([Open a DXF drawing as a sketch](topic:open-dxf-sketch)), so a sign or a flat part goes from the drawing to G-code like this (for a worked example with pictures, see [Cut a name plate straight from a drawing](topic:cut-from-a-drawing)):

1. Draw the shapes in a sketch, or open the DXF. In **Manufacture** press {{ui:New setup}}.
2. On the **Setup** tab type the **Sheet thickness (mm)** and the **Margin round the shapes (mm)** (6 and 10 to start). The stock is a sheet: the box round the shapes plus the margin, with the sketch on its top.
3. Add a **Pocket** or a **Contour**. Click each shape, on its outline or inside it (click again to drop it), then {{ui:Done picking}}. {{ui:All shapes}} takes them all, and {{ui:Pick with a window}} takes every shape wholly inside the rectangle you drag. {{ui:Drop all}} starts again.
4. Type the **Depth (mm)**. Left blank, the cut goes to the bottom of the sheet, and past it by the **Breakthrough**.

A shape inside a picked shape stands as an island in a pocket, so the middle of a letter is left. For a pocket, {{ui:All shapes}} and the window take outlines (and shapes inside holes), not the holes themselves.

A contour decides the side for each shape: outside an outline, inside a hole. Change it for one shape with the list beside its name (**Outside**, **Inside** or **On the line**). Shapes inside others are cut first, so a part is not cut free before its holes are made. Tabs go on the shapes cut outside, and on outlines cut on the line.

With a solid in the part, the same shape list appears for a sketch that no feature uses, and for the sketch an operation already cuts.

A {{ui:Pocket}} takes closed shapes only; {{ui:Contour}} takes open lines too (below). Closed outlines whose curves branch are left out, and the panel says how many. The sketch must be square to the tool axis. With no solid, only Pocket and Contour work, and the simulation shows what is left of the sheet: there is no part to check for gouges. Shapes are not nested on the sheet. Not tested: drawings with several thousand outlines.

### Engrave lines and lettering

A {{ui:Contour}} can run along **open sketch curves** (lines, arcs, splines) and along [Single line](topic:sketch-text#single-line-text-for-engraving) text, so a name plate or a scale is engraved in one stroke.

1. Draw the lines, or add a Text and choose the {{ui:Single line}} font, on the face to be marked.
2. In **Manufacture** add a {{ui:Contour}} and pick the lines. A click on one stroke of a text takes the whole text. An engraving or chamfer (V) cutter, a ball or a small flat cutter works.
3. The side is **On the line**: an open line has no inside or outside, and asking for one says so.
4. {{ui:Depth}} is measured down from the face the sketch is on and is 0.2 mm until you type another. Set the setup's **stock above the part** so that the face is where the sheet really is; stock left above the face is cut through first.

The nearest end is cut next, lines that meet are run on without lifting, and each stroke is cut whole before the tool leaves it. There are no tabs and no lead-ins. If the operation also holds closed shapes and no depth is typed, the lines go to the same depth as the shapes, and the panel warns: give engraving a Contour of its own. Only lines that lie in the sketch are followed: sloped or curved edges in 3D are not.

## Back and forth pocket

Select a pocket and set **Pattern** to **Back and forth** (**Follow the shape** is the default). The floor is cleared in straight passes to and fro at the **Angle of the lines (°)** you type, then once round the wall and each island. The tool stays down from one line to the next where that is safe, and lifts otherwise. On the straight passes the cut alternates between climb and conventional milling.

## A detail bit for corners

A round bit leaves its own radius in every inside corner. To take most of it out with a finer bit:

1. Add the small tool on the **Tools** tab.
2. Select a Pocket or a Contour and choose it as **Detail bit**. A second operation named after the first is added right after it, and the program changes tools there.

The detail operation cuts only what the main bit could not reach: the corners, and in a pocket also slots and necks too narrow for the main bit. It takes its shapes, depth, side and stock to leave from the main operation, and has its own heights, step-down and feeds (and, for a pocket, stepover and entry). A bit that is not smaller than the main one is refused. Choose **None** to remove it, and deleting the main operation removes it too.

For shapes of a sketch, each shape's list also offers **Main and detail bit**, **Main bit only** or **Detail bit only**, so fine letters can be cut with the small bit alone.

Near a box tab the detail contour goes no deeper than the top of the tab; near a triangular tab it stays above the tab's slope. Not tested: a detail bit after pockets picked as faces of a solid, and a detail contour near tabs.

## Simulate

To get the shape an operation cuts as a true body, use **Groove as a body** on the operation: see [Tool groove](topic:tool-groove#groove-as-a-body).

Toolpaths are made again after every change (the part's too). {{ui:Simulate}} also shows the stock left after the whole program. The panel shows:

- **Cycle time**: feed moves at their feed, rapids as straight lines at the setup's rapid rate, plus the tool change time. Real machines speed up and slow down, so they take longer: see below to count that.
- **Gouges**: places where the tool went more than 0.02 mm below the part's surface. Red marks show them in the view.
- **Stock left on the part**.

### Count the slowing down in corners

Give the machine two values, under **Material and machine** on the {{ui:Setup}} tab or in a machine under **Your machines**:

- **Acceleration (mm/s²)**: how hard the machine speeds up and slows down. The control's settings list it (on GRBL, `$120`, `$121`, `$122`; take the smaller of X and Y).
- **Corner tolerance**: how far the control may round a sharp corner, such as 0.05 mm (on GRBL, `$11`, junction deviation).

With both filled, each move is timed speeding up, running and slowing down. A corner is taken at the speed that acceleration and tolerance allow for its angle, an arc is held to what the acceleration allows for its radius, and the tool stops at dwells, tool changes, reversals and where one toolpath section ends. Rapid moves are planned the same way at the rapid rate. Threading, tapping and lathe feeds are fed by the spindle and keep their plain time. The panel and the setup sheet then show both, such as **12 min 40 s (9 min 55 s without acceleration)**, and the times of the operations include the slowing down.

It does not change the program that is posted. Empty either field and the times are as before. It is still an estimate: jerk limits, each axis's own acceleration and the control's look-ahead are not modelled, and it has not been compared with a real machine.

### See the finished part

With the playback at the end, **Show finished part** draws the part's own surface, the board's frame round the cut channel and the tab bridges as clean solids. It shows the model, not a measure of the cut. **Play**, the slider or any change brings the simulated stock back. It is shown for contours cut outside and inside. A contour cut inside the part shows as an opening through the part, with its own tab bridges; the piece that drops out is not drawn. In a two-sided job, each pin that was accepted shows as a round hole of the pin diameter through the frame and as a dark ring down to the pin depth below the stock; a refused pin is not drawn.

The stock is a height map of the top (a Z-map), so it cannot show undercuts. Drag **Playback** to move the tool along the program. In the view, feed moves are solid and rapids dashed, one color per operation.

With **Show the simulated stock** on, the stock is colored against the model, cell by cell: **green** where it is on the model (within 0.02 mm), **red** where the tool cut into the model, and where stock is left on the model **yellow** for a thin skin, **orange** for more, fading to the **gray** of uncut stock at 1 mm or more. The colors are made again with every change, from the same height map as the numbers in the panel, so green and red agree with the Gouges line. A chamfer cuts into the model on purpose and shows red along its edge.

### Simulate in a window of its own

{{ui:Open in a window}} in the Simulate block opens a small window with its own 3D view of the simulated stock (colored against the model) and the tool, while the model stays in the main view: pick faces and change operations as before. Nothing is simulated again; the window draws the result the panel already has.

- **Play** and **Pause**, **Back one move** and **Forward one move** (one move of the program at a time), and a **Speed** list (5 to 600 moves a second).
- The position bar says which operation the move belongs to, for example "Move 12 of 340: Pocket". The cut so far is drawn as a bright line; the stock shown is the finished stock, not a stage by stage one.
- The window lists the gouges per operation and the cycle time.
- After you change an operation or the setup the window says **Changed: run again**. {{ui:Run again}} takes the new result.
- Drag the title to move it, drag the corner to resize it, drag in the view to turn it. Its place and size are kept, and it opens again where it was when you return to Manufacture.
- On a device that cannot start a second 3D view the window says so; the playback, the gouge list and the cycle time still work.

Not tested: the desktop app on a second screen.

## The same part at more places

To cut several of the same part from one plate, or a row of them in a long vise or fixture, program one and then choose {{ui:Setup}} › **Pattern of the setup** › **Places**:

- **Rows and columns**: the number of columns along X and rows along Y, and the spacing from one part to the next (not the gap between them). Up to 50 each way. A negative spacing goes the other way.
- **Typed places**: one `X, Y` per line, in the part's unit, measured from the part where it stands, with a point for decimals. The part where it stands is always the first place, whether you type `0, 0` or not.

There can be up to 200 places, each no further than 5000 mm from the first. X and Y are those of the program (the setup's work plane, square to the tool axis). Under the settings every place is listed with a switch: switch one off to leave it out of the view, the simulation and the program. Each change is one undo step.

**Order** says how the program runs:

- **Every operation at all places**: the first operation at place 1, 2, 3 …, then the next operation. Each tool is loaded once.
- **Each place finished first**: every operation at place 1, then every operation at place 2. The tools are changed again at every place.

In the G-code each copy stands under the operation's comment and one naming its place, for example `(Place 2 of 4, X60 Y0)`. The moves are the ones worked out for one part, shifted: nothing is calculated again, so tabs, rest machining and corner reliefs come along. {{ui:Order by tool}} orders the operations of one part; its count of tool changes does not include the places.

**Probing** is run once, on the part where it stands, even if that place is switched off. A **manual G-code step** is written once with every operation at all places, and once for each place with each place finished first.

When two places overlap, the warning has a **Set spacing to …** button for rows and columns: the part's box, the largest cutter of the program and 1 mm. Typed places have no button. See [Fix buttons](topic:manufacture#fix-buttons).

**Stock and work zero.** With **Offsets round the part** the stock grows to one box round every place, switched off ones too. A typed (fixed) stock keeps the size you typed and is centered on the places; if a part lies outside it, a warning names the places, and {{ui:Post}} still works. Toolpaths such as facing are worked out for one part's piece of stock (the part and the Side offset) and repeated. A work zero taken from the stock (a corner or the middle of it) is that of the whole stock, the one you can touch off on the plate; **Model origin** and **Model top, center** stay on the first part. A warning also appears when two places overlap.

**Simulation.** Every place is cut. The grid has at most about a million cells, so with many places or wide spacing it is coarser (the cell size is shown in the panel); 200 places take a few seconds. The view draws the other places' toolpaths lighter and the outline of the whole stock; the part itself is drawn once. **Show finished part** is not offered with a pattern.

The pattern is not offered with round stock, turning operations, 5-axis or rotary machines and operations, a tilted tool direction, or a part cut from two sides. Also not built: places arranged round a center or turned, a work offset (G55 …) or a subprogram for each place, and a pattern on a single operation. Not tested: a real machine, two-sided jobs, edited post files.

This is not the **Pattern** choice of a pocket, which is how its floor is cleared.

## Cut a part from both sides

For a part cut all round from one board (a mouse shape, a ball cut from a box), turn the stock over halfway through. In {{ui:Setup}} switch on **Cut from both sides (turn the stock over)** and choose the axis you turn it about, X or Y. The turning line runs along that axis through the middle of the stock, at its mid height, and the work zero stays at the same corner of the machine table for both sides.

- The operation list is headed **Side A** and **Side B**. Choose **Cut on side** in an operation's panel to move it. With a Side B operation selected, the view shows the part turned over, with that side's toolpaths on it.
- Each side cuts no deeper than the **split** plus the **overlap**. The split is the depth below the top of the part where side A stops (empty = the middle of the part's height); the overlap, 0.5 mm unless you change it, is how far each side goes past it so the two cuts meet.
- Only three-axis milling and drilling with the tool straight down can go on Side B. Turning, rotary and tilted-tool operations are refused there, with a message.
- **Post** gives two files, `<name>-side-a` and `<name>-side-b`. The Side B file starts with a program stop and a comment line telling you to turn the stock about the axis. With Two sides off, the job posts one file exactly as before.
- Order at the machine: run the Side A file, stop, turn the stock over about the line, set the same zero, run the Side B file.

### Pins to put the stock back

Switching **Two sides** on puts two dowel pins on the turning line, outside the part, when there is room for them: 10 mm in from the stock's ends, or in the middle of a narrower margin. If the tools have no drill of 8 mm or less, a 6 mm drill is added for them. With too little stock round the part, no pins are placed and the app says so: make the stock larger and press **Add pins**.

In the {{ui:Setup}} tab the pins are handled in the view:

- Drag a pin to move it. A pin taken off the turning line gets a twin mirrored across it; the two move together.
- Click on the stock to add a pin (off the line, with its twin).
- Click a pin, then press **Delete** to remove it and its twin.

A pin cannot be dragged or clicked onto the part. The list under **Pins** shows each pin's X and Y, which you can also type, and **Remove**. The pins are drawn in the view in both the side A and the turned view. Keep the dowels short enough that they stay below the split: the Side B cuts go down to there.

- Side A drills the pin holes first, as an operation of its own called Pin holes, through the stock and **Depth into the board** (6 mm unless you change it) below it. Pick the drill under **Pin drill**. The hole is the drill's diameter: if you type another **Pin diameter**, the app says so, and the dowels must match the drill.
- A pin outside the stock, or inside the part's outline grown by the pin and the largest cutter used on the other operations, is refused with the reason under its row, and the pin operation stops until you move it. Leave enough stock round the part for the pins.
- At the machine: run the Side A file (it starts with the pin holes), put dowels in the holes, turn the stock about the line so the holes in it drop onto the dowels, then run the Side B file. The Side B file contains no drilling.

### Round the side of the part, and simulating the turn

{{ui:Simulate}} cuts side A, turns the stock that is left over about the turning line, and cuts side B on it. The playback bar covers both sides and has a **turn over** mark: before it you see what side A leaves, after it the whole scene is turned over and the stock is cut from both sides. The card gives the time for Side A, Side B and the total, and the gouges of each side. The window of its own shows the same. Cuts of operations with a tilted tool are not carried over to the other side.

On a two-sided job {{ui:Parallel finishing}} runs its passes past the outline by the tool's radius. A ball cutter only clears round a rounded side if each cut goes its radius past the split, so set **Overlap past the split** to at least the ball's radius (3 mm for a 6 mm ball); the operation warns you when it is less. With less, a web of stock stays round the part and holds it to the board, which you can cut through by hand.

## Post the G-code

Choose the control under **Post** and press {{ui:Download G-code}} (or {{ui:Post}} on the toolbar):

| Control | File | Notes |
|---|---|---|
| Fanuc-style ISO | .nc | %, O number, line numbers, T M6 with G43 H, canned cycles |
| GRBL | .nc | No tool changer or canned cycles: a tool change pauses with M0, drilling is written as plain moves |
| LinuxCNC | .ngc | T M6 with G43 H, canned cycles, M2 |
| Fanuc-style lathe | .nc | For turning programs: X as a diameter, feed per revolution, G96 under a G50 limit, G32 threading |
| LinuxCNC lathe | .ngc | For turning programs: G7 diameters, G95, G96, G33 threading; writes no homing move |
| Your own | any | A post you wrote or changed: {{ui:Edit post…}}, {{ui:New post…}}, {{ui:Import post file…}} |

Every file starts with comments for the program, stock, work offset and tools. Coordinates are in millimeters with 3 decimals, whatever unit the boxes show ([the part unit](topic:part-units#manufacture-follows-the-unit)). {{ui:Toolpath CSV}} and {{ui:Toolpath JSON}} export the moves themselves.

**Check the output in your machine's own simulator before cutting, and run it in the air above the stock first.** The three built-in posts are starting points that follow the controls' documented behavior; they have not been proven on any particular machine. A post you change is yours to prove. How to write one: [Post processors](topic:post-processors).

### When the check finds problems

{{ui:Download G-code}}, {{ui:Post}} and {{ui:Send}} do not write a program that the checks found something in. A box says what was found, operation by operation:

- **Gouges**: the tool cuts into the part, with the depth and the number of cells of the stock simulation.
- **Holder hits**: the holder or the shank of the tool touches the stock or the part ([Tool holders](topic:manufacture#tool-holders)).
- **Fixtures**: the tool, shank or holder runs into a vise, clamp or block ([Vises, clamps and blocks](topic:manufacture#vises-clamps-and-blocks)).
- **Fast moves through stock**: a rapid move passes through material.
- **Beyond the machine**: with a machine chosen, a move leaves its travel or a rotary limit ([The travel check](topic:manufacture#the-travel-check)).

### Fix buttons

A few warnings name the value that clears them. Beside such a warning stands a small button with the words and the figure, shown in the part's unit. Press it and the change is made and the toolpaths are made again, the status line says what changed, and one {{ui:Undo}} brings the old value back. Nothing is changed without your click, and there is no button that fixes everything at once.

- **Set stickout to …**: the holder hits ([Tool holders](topic:manufacture#tool-holders)). The figure is the one the warning names, rounded up to 0.5 mm. The line that says a holder cannot be set that long, and the one about the shank, have no button.
- **Set flute length to …**: a hole, contour or pocket is deeper than the tool's flutes. The app asks first, with Cancel as the way out: change the length only when the real tool has flutes that long, or the toolpaths will tell you something untrue.
- **Set spacing to …**: places of a pattern overlap ([The same part at more places](topic:manufacture#the-same-part-at-more-places)). Rows and columns only.
- **Set overlap to …**: a two-sided job with a ball cutter ([Cut a part from both sides](topic:manufacture#cut-a-part-from-both-sides)).
- **Use the machine's … mm/min** and **Move to pocket …**: the travel check ([The travel check](topic:manufacture#the-travel-check)). The pocket is the lowest number that no tool of the part uses; with none free there is no button.

A tool change is made to the tool in this part only, never to your library. When other operations use the same tool, the button's tip names them. If you changed the tool or the setup after the warning was made, the button says the warning is out of date: make the toolpaths again.

A **gouge** and a **hit on a vise, clamp or block** have no button: the right change is yours to judge.

{{ui:Show}} selects the first operation with a problem. {{ui:Post anyway}} writes the program as usual, with one comment at its top saying how many findings were open. Operations with an error are left out of the program, as before, and switched off operations are not counted.

If the operations, tools, setup or part changed after the toolpaths were made and they are still being made again (or could not be), the box says the toolpaths are older than the operations, with {{ui:Make toolpaths}} and {{ui:Post anyway}}. A program the simulation did not check (cut from a sheet with no solid, for one) is not held; the message after posting says it was not checked.

The switch **Hold the G-code when the check finds problems** on the **Setup** tab is on unless you turn it off. It is saved with the part. With it off, Post and Send write the program whatever the checks found.

The check works on a grid of cells and is not a proof: a program it passes still has to be tried in the air first.

## Setup sheet for the operator

{{ui:Setup sheet}}, beside {{ui:Download G-code}} on the **Operations** tab and beside {{ui:Post}} on the toolbar, makes a page the person at the machine can read without the CAD file. It needs toolpaths: it shows the same operations Post writes, so a switched off operation or one with an error is not in it (an operation left out for an error is named at the top).

The sheet holds:

- the part's name, the date, the material, the machine, the control and the program number;
- the stock size and how far it goes beyond the part above, around and below, and the work origin in words with G54;
- two pictures of the part in its stock, from a corner and from the top, with the origin marked;
- the tools in the order they are first used: number, name, kind, diameter, corner radius, flutes, stick-out and holder, and which operations use them;
- the operations in order: tool, spindle speed, cutting and plunge feed, stepdown and stepover, the deepest Z, coolant and time, with a mark where the check found something;
- the total time, the number of tool changes, and the lowest and highest X, Y and Z the program reaches, in work coordinates.

Open findings of the check (gouges, holder hits, fast moves through stock, moves beyond the machine) are listed at the top. If the toolpaths are older than the operations or the part, a line at the top says so. Each operation's time includes the tool change before it, so the times add up to the total. Lengths and feeds are in the part's unit, rounded as in the panel.

Type **Notes for the operator** on the **Setup** tab (up to 400 characters: a clamp to watch, a face to check) and it is printed on the sheet. It is saved with the part.

With a two-sided job each side is a page of its own. Side B starts with how to turn the stock over and lists the pin holes with their positions, diameter and depth.

The sheet opens in a window of its own with {{ui:Print}} and {{ui:Save}}; Save downloads `<part> setup sheet.html`, one file that opens in any browser. In CadCraft Studio, or where the browser blocks the window, the file is downloaded at once.

## Exact STEP for the shop

Under the G-code buttons on the **Operations** tab, {{ui:Exact STEP (work coordinates)}} downloads `<part>-work.step`: the part as an exact solid (true cylinders for holes and bosses, true circles for their edges) with its origin at this setup's work origin and Z along the tool axis. Those are the coordinates the G-code uses, so a shop's own CAM program or checker lines the model up with the program without moving it. The file holds the part only, not the stock or the toolpaths.

{{ui:Export}} › {{ui:STEP AP242 (exact solid)}} writes the same solid in the part's own position (Z up): see [Export for printing, STEP and DXF](topic:export-files#for-other-cad-programs-step).

## Limits

- {{ui:Deburr}} works from one side: underside edges need another setup, and its trimming samples the surface rather than proving it.
- Thread milling is not shown in the simulated stock, and Bore milling takes holes along the tool axis only.
- Engraving follows lines on a level face only: not sloped or curved surfaces. The V cutter's tip is taken as the point of the cut; the width of the groove comes from its angle and the depth.
- Pockets, contours, drilling and chamfers are 2.5-axis. Curved parts are roughed and finished in 3D by their own operations ([3D roughing and rest machining](topic:rough-3d), [3D finishing](topic:finish-3d)). Adaptive clearing is 2D (flat floors); 3D roughing has an [Even load](topic:rough-3d#even-load) choice of its own.
- Tilted tools, 5-axis and 4th-axis finishing, turning and probing are there, each with limits of its own, and **none of them has been run on a machine**: see [4- and 5-axis machining](topic:multi-axis), [Turning](topic:turning) and [Probing](topic:probing).
- [Blend](topic:finish-3d#blend) finishing runs between lines of picked edges, not sketch curves; its stepover is measured seen from the tool, and lines one above the other are refused.
- Holders and shanks are checked for 3-axis milling and drilling with a tool that has a holder ([Tool holders](topic:manufacture#tool-holders)). Tilted, 4- and 5-axis operations, lathe holders, the spindle and the machine are not checked. A warning also appears when a cut is deeper than the flute length.
- Feeds and speeds are starting values. A post is text you can edit, but it only decides how the moves are written; it cannot change the toolpath, add axes or know your machine ([Post processors](topic:post-processors) lists what it cannot do).

## Your machines

Describe each machine once and pick it by name. On the {{ui:Setup}} tab, under the fields, **Your machines** keeps a list in this browser, like your tool library:

- {{ui:New}}, {{ui:Copy}}, {{ui:Edit}} and {{ui:Delete}} work on the list. A machine has a name, a kind (mill, router, lathe), its **travel** in X, Y and Z, the highest spindle speed, the rapid rate, the highest feed, the tool change time, the number of **tool pockets** (0 means no changer), its rotary axes with a lowest and highest angle for each, a default post, a note and, if you like, its **acceleration** and **corner tolerance** (see [Count the slowing down in corners](topic:manufacture#count-the-slowing-down-in-corners)).
- {{ui:Save to file}} writes the list as a `.json` file and {{ui:Load from file}} reads one back, so a second computer or a colleague has the same machines. A file that is not a machine library, or is from a newer version, is refused with a reason. A machine in the file with the name of one you have replaces it.
- Three **examples** (a small 3-axis router, a 3-axis mill and a mill with a 4th axis) are always in the list. They use round numbers of our own and are not any maker's machine: copy one and put in your own figures.

Choose a machine in **My machine**, above the material and post. It fills the post, the highest spindle speed, the rapid rate, the tool change time, the rotary axes and the acceleration and corner tolerance (cleared when the machine has none). A value you type over afterwards stays as you typed it, and Setup says "Changed from the machine" with the names of those fields. The part keeps the machine **by value** with its name, so it opens on a computer that does not have your list; older parts open with {{ui:No machine}}.

### The travel check

With a machine chosen, {{ui:Simulate}} also checks the program against it, under the simulation. Machine coordinates run from 0 to the travel on each axis. Say where the work origin sits on the machine in the **Work origin on the machine** fields; left blank, the stock is centred on the table in X and Y and the highest point the program reaches sits at the top of Z. The check lists:

- A line about a feed above the machine's highest has **Use the machine's … mm/min**, and a line about a tool number above the tool pockets has **Move to pocket …** ([Fix buttons](topic:manufacture#fix-buttons)).
- each operation whose moves leave the travel, with the axis and by how much (arcs are followed along their length);
- tool numbers above the number of pockets;
- spindle speeds above the machine's highest (the program already holds them at it: this adds the line) and feeds above its highest;
- rotary angles past a limit, on a machine with rotary axes.

Click a line and the playback goes to the first move that does it. With no machine chosen there is no check and no message. The posted G-code is not changed by any of this beyond what the chosen post already does.

The check looks at where the tool tip is in work coordinates. It does not model a table that turns and carries the part with it, the holder, the spindle or the machine itself, and **none of it has been run on a machine**.

### The table in the picture

With a machine chosen, the simulation also draws that machine's **table** under the stock, in the picture and in the simulation window: a gray slab, a little see-through, as big as the machine's X and Y travel and at least 20 mm thick, with a thin box above it as high as the Z travel. The table's top is at the lowest point of the stock and of any vise, clamp or block, so a vise stands on it and with no fixture the stock lies on it. The stock is put where the travel check puts it: centred on the table in X and Y unless you typed a work origin on the machine, and the picture follows what you type.

When the stock or a fixture hangs over the table edge, a line under the simulation says what, which side (X-, X+, Y- or Y+) and how far, for instance "The stock is 12 mm over the table edge at X+." It is a warning only: it does not hold back posting.

The switch **Show the machine table**, with the other simulation switches, turns the table and the box off in both views. It is on at first, it is kept in this browser and not in the part, and turning it on again needs no new simulation. With no machine chosen, or a lathe, nothing is drawn. The views still fit the stock, not the table, so a large table runs past the edge of the picture.

This is a picture, not a check. The spindle head, columns, rotary tables and the machine's enclosure are not drawn, and nothing is checked against them. A rotary table on the table side is not drawn either: the table is flat. With a two-sided setup the table is hidden while side B is shown turned over.

## Send the program to a machine

In CadCraft Studio on the desktop, with a machine set up in Studio, **Send to a machine…** appears beside **Download G-code** and uploads the same program to the machine on your network. It is never started from PartCraft: start it at the machine when it is clear. In a browser the button is not shown (a web page cannot reach a machine on your network): download the program instead.

