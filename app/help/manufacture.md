---
title: Make toolpaths and G-code (Manufacture)
summary: Set up stock and a work origin, choose tools, add face, pocket, contour, drill and chamfer operations by picking faces (pocket and contour also from the shapes of a sketch or a DXF, with no solid), finish the whole model in 3D (parallel, scallop), simulate the stock against the model for gouges and cycle time, and download G-code from one of the three built-in posts or one you edit yourself.
section: tasks
order: 140
keywords: cut from a drawing, DXF, sketch, 2D, sheet, sign, letters, cut out, back and forth, raster, zigzag, detail bit, corner cleanup, two tools, exact step, step for the shop, work coordinates, cam handoff, parallel, scallop, 3d finishing, finishing, ball nose, tool library, edit post, custom post, post editor, adaptive, adaptive clearing, constant engagement, trochoidal, hsm, high speed machining, manufacture, CAM, toolpath, G-code, NC, CNC, mill, milling, pocket, contour, profile, facing, drill, peck, G83, G81, G73, chamfer, stock, work offset, G54, post processor, GRBL, LinuxCNC, feeds and speeds, simulation, gouge, cycle time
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

## Tools

The **Tools** tab holds the library: flat, ball and bull nose end mills, drills, chamfer mills and face mills, each with a T number, diameter, flutes and flute length (plus corner radius, point or chamfer angle where they apply).

My tools can be saved in the browser and moved between computers as a file: see [The tool library](topic:tool-library).

To test a part for machinability before you start (inside corners against the cutter, depth against reach, walls, setups), see [Check for machining and Check for molding](topic:check-for-making).

Spindle speed and feed come from the material: n = 1000 × cutting speed / (π × diameter), feed = n × flutes × chip load (drills: n × feed per rev). The numbers are conservative starting values from published ranges, not tuned for your machine; type your tool maker's cutting speed, chip load, rpm or feed to override them. When the speed passes the machine's maximum it is held there and the feed follows, keeping the chip load.

## Add operations

Each toolbar button adds an operation and, where it needs geometry, starts picking: click faces or edges in the view (click again to drop one), then {{ui:Done picking}} or {{key:Esc}}.

| Operation | Pick | What it does |
|---|---|---|
| {{ui:Face}} | nothing | Zig-zag passes over the whole stock, past its edges, down to the model's top |
| {{ui:Pocket}} | a flat floor face, a round hole, a closed chain of edges, or shapes of a sketch | Clears the region in offset passes inside-out (or back and forth), at each step-down; islands (faces standing up inside the floor) are left; a floor open all round (nothing higher outside it) is cleared out to the stock edge |
| {{ui:Adaptive}} | the same as Pocket | Clears the same region in passes that each cut a set width (**Engagement**, a fraction of the diameter), so the cutter never takes a full-width slot, even in corners; it goes in by a helix and finishes the walls at each level. Narrow cuts allow a deeper step-down and a higher feed |
| {{ui:Contour}} | a flat face (its outline), a round face, edges, or shapes of a sketch | Follows the outline offset by the tool radius, outside or inside (or on the line, for a sketch shape or by setting **Side**), with lead-in and lead-out arcs and optional tabs. A line of edges that does not close is cut on its left or right, or on the line: see "Open outlines, steady ramp and sides" below |
| {{ui:Drill}} | holes (click a hole's wall or its rim) | Drills each hole with a canned cycle: peck (G83), drill (G81) or chip break (G73); or give a diameter to drill every hole of that size |
| {{ui:Chamfer}} | a face's outline or edges | Runs a chamfer mill along the edge so it cuts the width you set |
| {{ui:Parallel}} | nothing (the whole model) | 3D finishing in parallel lines at any angle, following the surface with a ball, bull-nose or flat end mill. See [3D finishing](topic:finish-3d) |
| {{ui:Scallop}} | nothing (the whole model) | 3D finishing in passes a set distance apart over the surface, so the ridge between them has the height you ask for |

Select an operation in the list to change its tool, heights (clearance, retract, feed height, top, bottom), step-down, stepover, stock to leave, finishing pass, entry (helix, ramp or plunge), climb milling, tabs or cycle. {{ui:Up}} and {{ui:Down}} reorder, {{ui:Suppress}} leaves it out, {{ui:Delete}} removes it. Everything is in the undo history and saved in the part file.

A pocket's stepover is at most half the tool diameter, so every point of its floor lies within one tool radius of a pass. Inside corners keep the tool's radius.

**Corner reliefs** on a Pocket or an inside Contour (the setting is **Corner reliefs (toolpath only)**, default **None**) overcut each sharp inside corner with a dogbone or T-bone move on every depth pass, so a square part fits. It changes the toolpath and the simulation, not the model. See [Corner relief](topic:corner-relief), which also says what is not tested.

**Contour entry and tabs.** **Ramp in along the path** takes effect only when **Lead-in/out radius (× diameter)** is 0 or the shape is cut **On the line**. With a ramp and tabs together, the ramped pass still lifts over each tab: inside a tab it never goes below the tab's top, and the last loop at depth keeps the tabs. An outline too short for the number of tabs at their width gets none: check the simulated stock before you cut.

### Tabs where you want them

**Tabs** spreads the holding tabs evenly. To put them where they are easy to sand off, select the Contour and use the view: each tab is a handle on the outline (white; orange when selected). **Drag** a handle along the outline to slide it, **click** the outline to add one, **select** one and press **Delete** to remove it. The toolpath is made again after each change. A tab is **refused**, with the reason in the status line, when it sits on a corner (within half its width of a turn over 30°) or overlaps another tab. **Even spacing** in the panel forgets the placed tabs and goes back to the count. Placed tabs are saved in the part only when you use them, and then the **Tabs** count is not used.

### Open outlines, steady ramp and sides

**An open line of edges.** Pick edges that make one line without a branch or a gap (a slot edge, a trim line, one side of a part) and the Contour cuts along it. Set **Side of an open line**: **Left** or **Right** put the tool centre one tool radius (plus **Stock to leave**) off the line, seen along the direction of travel; **On the line** runs the centre along the edges. The path starts at the free end of the first edge you picked; tick **Reverse the direction of an open line** to run it the other way (left and right swap, and climb or conventional follows from the direction). Corners on the outer side are joined with an arc and on the inner side trimmed. The program refuses a line the tool does not fit beside, and says why. Edges that branch, have a gap or are separate pieces are refused with a message. An open line has no tabs. The **Lead-in/out radius** gives a quarter-circle lead-in and lead-out at the two ends, curving away from the line (none on the line itself, and none with a ramp: then the tool ramps back and forth along the line). The lead is not checked against the part: look at the preview.

**Pick a chain.** With Contour's edge pick on, **Alt-click** an edge, or press **Add the chain**, to take the edges that continue the last one tangent to it, up to a branch or a corner sharper than 20 degrees.

**Ramp all the way down.** On a Contour, this tick makes the tool descend in one steady spiral round the outline from the top to the bottom, dropping at most **Step-down** per turn (less when **Ramp angle** is shallower), then run one flat turn at the bottom. There is no retract between levels. Tabs are kept: the path lifts over each tab. The lead-in is not used with it. On an open line the tool ramps back and forth along the line, then makes one flat pass in the direction of travel.

**A side for each outline.** When a Contour holds several outlines picked on the solid, **Outlines and their sides** lists each one (closed or open line, and its length) with its own side. **Automatic** keeps the usual rule (a round hole inside, anything else outside). Parts saved earlier have no list and cut as before.

Not tested: open lines that cross themselves, and very short lines. Not built: compensation done by the control (G41, G42); the posts write ordinary moves and arcs only.

### A finish pass

**Finish pass: leave on the wall (mm)** on a Contour is 0 (off) by default. With a value, the depth passes stand that far off the wall, then one more pass at full depth runs on the true outline at **Finish pass feed** (0 = the cutting feed), with the tabs kept. This is a different thing from **Stock to leave**, which leaves material for a later operation. It works on outside and inside cuts, not on **On the line**.

**Adaptive clearing** keeps the cutter's engagement near one value. An engagement of 0.15 of the diameter is an engagement angle of about 46°: the arc of the cutter's edge in the material. An offset pocket, by contrast, cuts full width on its first pass and wraps further round in every inside corner. Between passes the tool stays down where it moves through cut air, and lifts and comes down in cut air elsewhere. The passes are worked out on a fine grid over the region (cells about a twelfth of the tool radius), so the engagement can run up to about a cell wider than set; the walls are finished exactly. A big open region makes a long program with many short moves.

## From a sketch or a DXF, with no solid

{{ui:Pocket}} and {{ui:Contour}} can cut the closed shapes of a sketch directly. Nothing has to be extruded. A DXF drawing opens as a sketch ([Open a DXF drawing as a sketch](topic:open-dxf-sketch)), so a sign or a flat part goes from the drawing to G-code like this (for a worked example with pictures, see [Cut a name plate straight from a drawing](topic:cut-from-a-drawing)):

1. Draw the shapes in a sketch, or open the DXF. In **Manufacture** press {{ui:New setup}}.
2. On the **Setup** tab type the **Sheet thickness (mm)** and the **Margin round the shapes (mm)** (6 and 10 to start). The stock is a sheet: the box round the shapes plus the margin, with the sketch on its top.
3. Add a **Pocket** or a **Contour**. Click each shape, on its outline or inside it (click again to drop it), then {{ui:Done picking}}. {{ui:All shapes}} takes them all, and {{ui:Pick with a window}} takes every shape wholly inside the rectangle you drag. {{ui:Drop all}} starts again.
4. Type the **Depth (mm)**. Left blank, the cut goes to the bottom of the sheet, and past it by the **Breakthrough**.

A shape inside a picked shape stands as an island in a pocket, so the middle of a letter is left. For a pocket, {{ui:All shapes}} and the window take outlines (and shapes inside holes), not the holes themselves.

A contour decides the side for each shape: outside an outline, inside a hole. Change it for one shape with the list beside its name (**Outside**, **Inside** or **On the line**). Shapes inside others are cut first, so a part is not cut free before its holes are made. Tabs go on the shapes cut outside, and on outlines cut on the line.

With a solid in the part, the same shape list appears for a sketch that no feature uses, and for the sketch an operation already cuts.

Only closed shapes can be picked. Curves that do not close, or that branch, are left out, and the panel says how many. The sketch must be square to the tool axis. With no solid, only Pocket and Contour work, and the simulation shows what is left of the sheet: there is no part to check for gouges. Text is not cut along its center line, and shapes are not nested on the sheet. Not tested: drawings with several thousand outlines.

## Back and forth pocket

Select a pocket and set **Pattern** to **Back and forth** (**Follow the shape** is the default). The floor is cleared in straight passes to and fro at the **Angle of the lines (°)** you type, then once round the wall and each island. The tool stays down from one line to the next where that is safe, and lifts otherwise. On the straight passes the cut alternates between climb and conventional milling.

## A detail bit for corners

A round bit leaves its own radius in every inside corner. To take most of it out with a finer bit:

1. Add the small tool on the **Tools** tab.
2. Select a Pocket or a Contour and choose it as **Detail bit**. A second operation named after the first is added right after it, and the program changes tools there.

The detail operation cuts only what the main bit could not reach: the corners, and in a pocket also slots and necks too narrow for the main bit. It takes its shapes, depth, side and stock to leave from the main operation, and has its own heights, step-down and feeds (and, for a pocket, stepover and entry). A bit that is not smaller than the main one is refused. Choose **None** to remove it, and deleting the main operation removes it too.

For shapes of a sketch, each shape's list also offers **Main and detail bit**, **Main bit only** or **Detail bit only**, so fine letters can be cut with the small bit alone.

Near a tab the detail contour goes no deeper than the top of the tab. Not tested: a detail bit after pockets picked as faces of a solid, and a detail contour near tabs.

## Simulate

Toolpaths are made again after every change (the part's too). {{ui:Simulate}} also shows the stock left after the whole program. The panel shows:

- **Cycle time**: feed moves at their feed, rapids as straight lines at the setup's rapid rate, plus the tool change time. Real machines accelerate, so they take longer.
- **Gouges**: places where the tool went more than 0.02 mm below the part's surface. Red marks show them in the view.
- **Stock left on the part**.

### See the finished part

With the playback at the end, **Show finished part** draws the part's own surface, the board's frame round the cut channel and the tab bridges as clean solids. It shows the model, not a measure of the cut. **Play**, the slider or any change brings the simulated stock back. It is shown for contours cut outside.

The stock is a height map of the top (a Z-map), so it cannot show undercuts. Drag **Playback** to move the tool along the program. In the view, feed moves are solid and rapids dashed, one color per operation.

With **Show the simulated stock** on, the stock is colored against the model, cell by cell: **green** where it is on the model (within 0.02 mm), **red** where the tool cut into the model, and where stock is left on the model **yellow** for a thin skin, **orange** for more, fading to the **gray** of uncut stock at 1 mm or more. The colors are made again with every change, from the same height map as the numbers in the panel, so green and red agree with the Gouges line. A chamfer cuts into the model on purpose and shows red along its edge.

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

Every file starts with comments for the program, stock, work offset and tools. Coordinates are in millimeters with 3 decimals. {{ui:Toolpath CSV}} and {{ui:Toolpath JSON}} export the moves themselves.

**Check the output in your machine's own simulator before cutting, and run it in the air above the stock first.** The three built-in posts are starting points that follow the controls' documented behavior; they have not been proven on any particular machine. A post you change is yours to prove. How to write one: [Post processors](topic:post-processors).

## Exact STEP for the shop

Under the G-code buttons on the **Operations** tab, {{ui:Exact STEP (work coordinates)}} downloads `<part>-work.step`: the part as an exact solid (true cylinders for holes and bosses, true circles for their edges) with its origin at this setup's work origin and Z along the tool axis. Those are the coordinates the G-code uses, so a shop's own CAM program or checker lines the model up with the program without moving it. The file holds the part only, not the stock or the toolpaths.

{{ui:Export}} › {{ui:STEP AP242 (exact solid)}} writes the same solid in the part's own position (Z up): see [Export for printing, STEP and DXF](topic:export-files#for-other-cad-programs-step).

## Limits

- Pockets, contours, drilling and chamfers are 2.5-axis. Curved parts are roughed and finished in 3D by their own operations ([3D roughing and rest machining](topic:rough-3d), [3D finishing](topic:finish-3d)). Adaptive clearing is 2D (flat floors).
- Tilted tools, 5-axis and 4th-axis finishing, turning and probing are there, each with limits of its own, and **none of them has been run on a machine**: see [4- and 5-axis machining](topic:multi-axis), [Turning](topic:turning) and [Probing](topic:probing).
- Holders and shanks are not checked for collisions; a warning appears when a cut is deeper than the flute length.
- Feeds and speeds are starting values. A post is text you can edit, but it only decides how the moves are written; it cannot change the toolpath, add axes or know your machine ([Post processors](topic:post-processors) lists what it cannot do).

## Send the program to a machine

In CadCraft Studio on the desktop, with a machine set up in Studio, **Send to a machine…** appears beside **Download G-code** and uploads the same program to the machine on your network. It is never started from PartCraft: start it at the machine when it is clear. In a browser the button is not shown (a web page cannot reach a machine on your network): download the program instead.

