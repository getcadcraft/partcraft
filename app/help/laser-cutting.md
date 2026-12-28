---
title: Send a drawing to a laser
summary: Choose what each layer does (cut, score, engrave, fill, picture), preview the head's moves, save laser G-code (GRBL, Marlin, Smoothieware or plain M3 / M5), or send it from the browser after framing the job.
section: tasks
order: 60
keywords: variable text, serial number, name tags, rating plates, CSV, list, copies, grid, date, time, svg, outline, stencil, stencil bridges, top view, silhouette, letter, kerf offset, press fit, tabs, holding tabs, offset fill, halftone, newsprint, screen, lines per inch, burn order, cut order, drag layers, copy settings, paste settings, cut check, rule set, start from, typical values, bent part, sheet metal, STEP, flat pattern, K-factor, bend radius, flange, hole to bend line, cutting shop, smallest hole, bridge, slot, open outline, double line, check files, several files, burned through, STEP plate, kerf, bed photo, camera, offcut, place the job, offset, turn, lead-in, lead-out, pierce, overcut, perforation, start point, cut direction, laser, laser cutter, laser engraver, GRBL, G-code, engrave, fill, dither, picture engraving, score, cut, Web Serial, Linux, frame the job, power, speed, passes
---

The {{ui:Laser}} panel turns the layers of a drawing into a program for a laser that runs GRBL (most hobby and small-shop diode and CO2 controllers). In PartCraft, choose {{ui:Export}} › {{ui:Laser program…}}, then {{ui:Add outlines from a DXF…}}: the outlines and holes come in on the layer CUT. The flat patterns of sheet metal parts come in too, with their bend lines on the layer BEND (see [Sheet metal](topic:sheet-metal)). The settings are saved in the part or assembly file.

:::warning
Test every setting on scrap first, wear eye protection that fits your laser, keep the lid closed where there is one, and never leave a running laser alone. The numbers a layer starts with are placeholders, not recommendations for any material.
:::

## Cut an outline: SVG, DXF and stencil bridges

In PartCraft, if your laser's own program takes SVG or DXF, save the outline itself. No layers or G-code are needed.

1. Pick a flat face, or select a sketch in the history. For the top view nothing needs picking.
2. Choose {{ui:Export}} › {{ui:Outline for a laser (SVG, DXF)…}}. A picked face's right panel also has {{ui:Outline for a laser…}}.
3. Choose {{ui:What to save}} and the {{ui:File type}}. The line at the bottom says the size and how many outlines and bridges there are.
4. Press {{ui:Save}}. The file is named after the part and what you saved, for example `Part1 - face.svg` or `Part1 - top view.dxf`.

| What to save | What goes in the file |
|---|---|
| A sketch | Its lines, arcs, circles, splines, ellipses, text outlines and [single-line text](topic:sketch-text#single-line-text-for-engraving) strokes. Construction lines are left out |
| The picked face | Its outline and holes. A flat face of the same plane standing inside a hole (the middle of a letter cut right through) comes too |
| Top view of the part | The silhouette seen from above (down onto the Top plane) and what goes right through. Steps, bosses and blind pockets are not drawn |

The **SVG** is at full size: its width and height are in millimeters. The outer outlines are in the group `outer` (red) and everything inside them in the group `inner` (blue), both hairlines of 0.1 mm with no fill, so a laser program can give them different settings. The part's name is the file's title. Whole circles are circles, arcs are arcs, and splines are cubic curves within 0.01 mm of the curve. Numbers have three decimals with a dot. The **DXF** is R12 with the same lines, arcs and circles on layer **OUTLINE**; a spline is short straight pieces within 0.01 mm.

On a face or the top view, arcs are found where the part has a round face standing square to the outline (drilled holes, slot ends, rounded corners). Other curves stay as the part's facets, so set **Curves** to Fine first if you need them smoother.

### Stencil bridges

Tick {{ui:Stencil bridges}} so that pieces inside an outline stay attached. Choose {{ui:Bridges per outline}} (2 at first) and {{ui:Bridge width (mm)}} (1 mm at first). The outer outline is never cut open.

- A plain inner outline, such as a round hole, is left uncut in that many places, each as wide as the bridge: a circle becomes arcs, and the piece inside stays in.
- A letter with a middle, such as an O, is bridged across: the bridge runs from the middle to the outline around it, both are opened there, and their ends are joined. The cut-out shapes of the letter drop out and the middle stays.
- **Every** inner outline gets bridges, round mounting holes too. Save those without bridges in a second file if they must drop out.
- Bridges are placed evenly, starting where the outline is closest to the one around it. They cannot be moved by hand. If a bridge does not fit an outline, the window says so: use fewer or narrower ones.
- You can ask for 1 to 12 bridges, each 0.1 to 100 mm wide.
- The bridges are only in the saved file. The part is not changed. The window keeps your file type and bridge choices until you close the page.

**Try it:** in a sketch on the Top plane, draw a 60 × 60 mm square with two circles at its center, 30 mm and 16 mm across, and extrude it 2 mm: a plate with an O cut through. Click the top face of the plate (not the middle of the O) and open the window. Tick {{ui:Stencil bridges}} and leave 2 and 1 mm. The line reads "60.000 × 60.000 mm. Outlines: 3, bridges: 2." Save the SVG and open it in a web browser: the cut ring is in two halves with two 1 mm tabs holding the middle.

Not written: filled areas and pictures to engrave. Outlines made of splines have had little testing with bridges, and the files have not yet been cut on a laser.

## Choose what each layer does

Every layer of the drawing is a row. {{ui:Does}} sets it to **Cut**, **Score**, **Engrave lines**, **Fill shapes**, **Offset fill**, **Engrave picture** or **Not sent**, with a {{ui:Power %}}, a {{ui:Speed mm/min}} and a number of {{ui:Passes}}.

- **Fill** burns the inside of closed shapes in lines, {{ui:Line spacing}} apart, at an {{ui:Angle}}, both directions or one, with an overscan so the head is at speed when the laser comes on; cross-hatch adds a second pass at 90°. A shape with a hole stays open at the hole.
- **Engrave picture** turns a picture into dots (Floyd–Steinberg, Atkinson, ordered, or plain black and white at a threshold) or, with *Gray levels*, into variable power.
- Order (unless you set your own, below): pictures and fills first, then line engraving, then scores, then cuts, so a cut-out part does not move while it is engraved. Within one layer the paths run **inside-first** (a hole before the plate it is in), nearest next.

## Halftone and newsprint pictures

A picture layer also offers {{ui:Halftone}} and {{ui:Newsprint}} screens under {{ui:Picture method}}. PartCraft's Laser panel has no picture layers, so this part is for CadCraft.

## The order the layers burn in

Under the layer table, {{ui:Order they burn}} lists the layers that are sent, first one first. To set your own order, drag a layer by its handle (≡), press {{ui:Move up}} or {{ui:Move down}}, or press Alt+Up or Alt+Down while one of its buttons has the keyboard. The preview, the time and the G-code follow.

- In your own order, all of a layer's operations run, in the order of their rows, before the next layer starts. Inside one operation the paths still run inside-first.
- A layer you add or switch on later comes after the ones you placed.
- When a cut runs before some marking or engraving, the panel notes that pieces may move once cut. It is a note only.
- {{ui:Reset order}} goes back to the usual order.

The order is saved with the file, as one undo step for each change.

## Copy settings from one layer to others

Each layer row has a menu (⋯, or a right-click on the row) with {{ui:Copy settings}} and {{ui:Paste settings}}. A copy takes what the layer does, its power, speed, passes, the line, picture, start-and-end and Z settings, and its extra operations. To paste on several layers at once, tick them and press {{ui:Paste settings on … ticked layer(s)}} under the table (or choose Paste in the menu of a ticked row). One Undo puts them all back.

- A layer set to {{ui:Not sent}} stays as it is: choose what it does first.
- A picture layer stays a picture and gets no extra operations. A layer with shapes never turns into a picture layer: from a picture it takes power, speed and passes, and a fill also the line settings.
- The copy is kept until you close or reload the page; nothing goes to the system clipboard.

Not tried yet: a real machine, touch screens and the PartCraft Studio windows.

## One switch for every layer, and Only this layer

Above the copy-and-paste bar, {{ui:Send every layer}} is ticked when every layer is sent, empty when none is, and dashed when some are. Click it to take every layer out of the job; click again to put back what each layer was (its mode, power, speed and extra operations). A layer you had set to {{ui:Not sent}} yourself stays off. If nothing was remembered, for example after you reopen the drawing, the click sends every layer that is off as a plain cut layer, except in a job with marks for a printed sheet, where those layers stay as they are (your marks layer is never turned on). The remembered set lives in the panel only and is not saved with the file.

For a test burn, open a layer's menu (right-click on its row) and choose {{ui:Only this layer}}: that layer is sent and every other is not. The same menu item then reads {{ui:Put the earlier layers back}}. Preview, the time estimate, Frame and the saved G-code follow, and the burn order does not change. Each click is one undo step. It works the same for a plasma job; that is not yet tested on a machine.

## Keep what worked: my settings

When you have found numbers that work, keep them under a name. On a layer's row, {{ui:Save as…}} asks for a name and a note and keeps that layer's mode, power, speed and passes (for fill and picture layers also the line spacing, angle, overscan and direction). The list {{ui:My settings}} on each row then offers it; choosing one copies its numbers into that layer, as one undo step. The entries that match the layer's kind come first.

- The app ships no values: the list is yours, and it starts empty. Test on scrap and write down what works.
- {{ui:My settings…}} under the table renames an entry, edits its note, deletes it, and exports or imports the list as a file. Importing a name that is already there asks whether to keep both (the new one gets "(2)") or replace.
- The list is kept in this browser, for every drawing and for both CadCraft and PartCraft here. It is not saved in a drawing: a drawing keeps its own layer numbers, so it opens the same on another computer. Move the list to another computer with export and import.
- Not yet tried: CadCraft Studio's windows, and a real laser.

## Find the numbers for a new material: test grids

A new sheet and no numbers? Press {{ui:Test grid…}} under the layers. The panel makes a small labeled grid of its own, to burn on scrap. Your drawing and its layers are not touched: the preview, {{ui:Save G-code…}}, {{ui:Frame the job}} and {{ui:Send job}} all work on the grid while the block is open, and {{ui:Close test grid}} brings your drawing's job back. Send stays off until the head has framed this grid, as for any job. The app ships no material values: every range starts empty and you type it. A power above 100 % or more than 20 rows or columns is limited, and the panel says so. The block shows the size the grid takes on the bed and warns when it is larger than the bed you entered under {{ui:Machine}}.

- **Power and speed**: rows step the power, columns step the speed (or the number of passes). Each square is cut, scored or filled, and the numbers beside the rows and columns are burnt as strokes at the label power and speed (they start at the lowest of your ranges). Look at the grid, pick the square that worked, then type its row and column in {{ui:Save a square as my setting}} to keep it under My settings.
- **Line spacing**: filled squares at one power and speed, from your closest to your widest spacing. Pick the widest that still fills evenly.
- **Kerf**: a strip with slots of stepped widths around a nominal width, and a strip of tabs of the nominal width, both numbered. Cut both, find the slot a tab fits snugly: the cut width is about (nominal − that slot's width) ÷ 2 for those settings. Slot 1 is the narrowest and the middle slot is the nominal width. To set the kerf without working it out, type the number of the slot that fits in {{ui:Slot that fits}}, choose the cut in {{ui:Cut to set}} (the drawing's layers set to Cut) and press {{ui:Apply}}: the kerf, (nominal − that slot's width) ÷ 2, goes into that cut's {{ui:Kerf (mm)}} and its paths are offset (below). The middle slot and wider ones give no kerf and are refused, as is a number that is no slot and a kerf over 2 mm. If the cut has one of {{ui:My settings}} in use (the one last applied or saved there, else one with the same power, speed and passes), a box offers to save the kerf into that setting too; that changes it for every drawing, and Undo does not change it back. Applying, saving or sending the grid keeps its nominal width, step and slot count with the drawing, so later (also after saving and reopening it) you can open {{ui:Test grid…}}, pick {{ui:Kerf}} and type the slot without filling in the grid again. Not tried: a real burn.
- **Focus**: numbered parallel lines at one power and speed. The head pauses before each line (`M0`): move it by hand to a new height, resume on the controller, and the thinnest, sharpest line shows the best focus. On a machine with a Z axis the grid can step the height by itself instead (see [A machine with a Z axis](topic:laser-cutting#a-machine-with-a-z-axis)).

Not tried yet: a real machine and the CadCraft Studio windows.

## Several operations on one layer

A layer can run more than one operation on its own shapes, for example fill a logo and then cut round it, without copying the shapes to a second layer. Under a layer that is Cut, Score, Engrave lines, Fill shapes or Offset fill, press {{ui:Add operation}}: an indented row appears with its own {{ui:Does}}, {{ui:Power %}}, {{ui:Speed mm/min}} and {{ui:Passes}} boxes, the settings that go with that mode, and its own {{ui:My settings}} list. A layer can have up to three extra operations (four in all). A layer that is {{ui:Not sent}} or an {{ui:Engrave picture}} layer cannot take extra operations: if you switch such a layer to one of those, its extra operations are taken off and the panel says so; {{ui:Undo}} brings them back.

- {{ui:Remove}} takes an extra operation off. {{ui:Move up}} and {{ui:Move down}} swap an operation with its neighbor (the first extra swaps with the layer's own row).
- The preview draws every operation, for instance the fill lines and the cut outline together, and the time and the burn length add up.
- The saved G-code has a comment line for each one, such as `; layer A, operation 2 of 2: cut power 80% speed 300 x1`, and the S and F words change between them.
- Order: unless you tick {{ui:Keep this layer together}}, the whole job still runs fills first, then line engraving, then scores, then cuts, across all layers. With the tick, all of that layer's operations run one after another, in the order of the rows, before the next layer's; the group stands where its earliest mode would.
- Starts and ends (below): lead-ins, pierce, overcut and perforation are set on each Cut or Score operation; a start point or direction you choose in the preview applies to every cut or score operation of that layer.
- A fill operation needs closed shapes; open lines on the layer are left to the other operations, and the panel notes it.

Not tried yet: a real machine and the CadCraft Studio windows. Not built: extra operations on a picture layer.

## Burn a picture only inside a shape

This part is for CadCraft: PartCraft's Laser dialog has no picture layers, so the mask is not in PartCraft. In CadCraft, a picture layer can be masked with shapes. Draw closed shapes (a circle for a coaster, say) on a layer of their own. On the picture's row, under {{ui:Mask layer}}, choose that layer, then pick {{ui:Inside the shapes}} or {{ui:Outside the shapes}}. Only the chosen part burns, and the preview, the time and the saved G-code follow.

- A shape inside another shape is a hole, so two circles one in the other make a ring.
- {{ui:Soft edge (mm)}} fades the burn over that distance (0 to 20 mm) instead of stopping at the line. A soft edge is applied before the picture is dithered, so the fade shows as thinning dots.
- Only closed shapes count. Open lines on the mask layer are ignored, and the panel says how many. If the mask layer has no closed shape (or is gone), the picture burns whole, with a note.
- The mask layer is not cut unless you give it an operation (for example Cut), and then it is cut after the picture is engraved.

Not tried yet: a real machine and the CadCraft Studio windows. Not built: a second picture as the mask, a picture's see-through parts as the mask.

## Engrave depth in steps

A gray picture where dark means deep (a coin, a map, a face) can be engraved as stepped passes, so the dark parts are gone over more often than the light ones. On the picture's row, under {{ui:Depth passes (0 = off)}}, type the number of steps (2 to 32). Eight steps give eight burns, each smaller than the one before: step 1 covers everything that is not white, and every later step covers only the deeper part of the one before.

- {{ui:Deep where}} chooses {{ui:Dark is deep}} or {{ui:Light is deep}}.
- {{ui:Power, first step %}} and {{ui:Power, last step %}} give the power of step 1 and of the last step, rising evenly between. Equal values burn every step at the same power.
- {{ui:Pause between steps (s)}} stops the head with the laser off for that many seconds between steps (0 to 600), for example to refocus by hand.
- With depth passes on, the picture method and power levels are not used: each step is a plain burn. The layer's {{ui:Passes}} repeat each step. A mask on the layer applies to every step.
- {{ui:Preview step}} shows all steps stacked or just one. The G-code has a comment `; depth step k of n` before each step. A step with nothing to burn is skipped, and the panel says so.

Depth passes need a picture layer, and PartCraft's Laser panel has no picture layers, so this part is for CadCraft.

The time is the sum of the steps and the pauses. Not tried yet: a real machine, the depth reached in a material, and the CadCraft Studio windows. Not built: refocusing by itself between steps, a depth picture made from a 3D model.

## Where a cut starts and ends

Under each **Cut** or **Score** layer is a row, {{ui:Starts and ends}}, empty at first:

- {{ui:Lead-in}} and {{ui:Lead-out}}: **Straight** or **Arc**, with a length in mm. A lead sits on the scrap side: outside a part, inside a hole, so the pierce mark and the end nib fall on the waste. An arc is a quarter circle that joins the outline smoothly; a straight lead meets it at 45°. A lead that would cross another line, or run into the part (an arc too big for a small hole), is left off for that shape and the panel says how many.
- {{ui:Pierce delay (s)}}: the head stops at the start of each path and the laser stays on for that time. This is written as `M3`, `G4 P` and the mode word again, because in dynamic mode (`M4`) a standing head burns at zero power. It adds the delay to the time estimate for every path.
- {{ui:Overcut (mm)}}: the path runs on past its start by this much before the lead-out, so the join is burnt through.
- {{ui:Perforation: burn (mm)}} and {{ui:skip (mm)}}: the line is burnt for the first length, skipped (laser off) for the second, and so on; the last span is shortened. It works on open and closed paths. A perforated outline has no leads and no overcut.

With several passes, the leads and the pierce delay are on the first pass only; later passes start on the outline.

To choose where one outline starts and which way it runs, right-click it in the preview: {{ui:Start here}}, {{ui:Run clockwise}}, {{ui:Run counter-clockwise}}, {{ui:As drawn}} or {{ui:Reset this shape}}. A small purple dot with an arrow shows each start and its direction; leads are drawn in a darker gray. {{ui:Reset all starts}} clears every choice. The choices are saved with the job and found again by the nearest outline: if you change the drawing so that a start is no longer on a shape, the panel says it was left out. A long press on a touch screen does not open the menu yet.

Not tried yet: a real machine, leads on open paths, the CadCraft Studio windows and touch screens.

## Kerf: parts that come out to size

The beam burns away a thin strip, so a 40 mm square cut on its outline comes out smaller, and a hole larger. Under a **Cut** layer, type that width in {{ui:Kerf (mm)}} (0 is off, 2 at most; the kerf test grid tells you the number). Closed paths are then cut half of it into the waste. {{ui:Kerf side}} is {{ui:By nesting}} at first: an outline moves outward, a hole inward, an island inside a hole outward again. {{ui:Outside}}, {{ui:Inside}} and {{ui:Not offset}} overrule that for the whole layer.

Outer corners are rounded by half the kerf, as the beam itself would. The preview shows the drawn outline dashed beside the path that is cut, starts and leads act on the cut path, and {{ui:My settings}} keep the kerf with the cut. A hole too small for the kerf is not cut, and an open path is cut as drawn; the panel says both. **Cut check** measures the drawing, not the offset paths (its own {{ui:Kerf (mm)}} is below).

## Tabs: parts that stay in the sheet

A tab is a short gap in a cut: the beam goes off, travels the length of the tab and goes on again, in every pass. Type {{ui:Tabs per outline}} (up to 20, spread evenly along each closed path) and {{ui:Tab length (mm)}} (0.5 at first). The bridge that is left is about the length less the kerf.

In the preview, a press on a cut outline adds a tab there and a press on a tab takes it away; {{ui:Reset hand-placed tabs}} undoes those choices. A tab keeps one tab length from a corner and from the start of the path (and from its overcut), so it moves along to the nearest place that allows it. A short outline gets fewer tabs and the panel says so. A perforated cut and a plasma cutter take none. The number, the length and the tabs you place by hand are saved in the part or assembly file; a hand-placed tab whose outline you have since moved away is left out.

## Offset fill: lines that follow the shape

Set {{ui:Does}} to {{ui:Offset fill}} and type the {{ui:Line spacing (mm)}}. It fills closed shapes with outlines stepped inward from the edge by the line spacing, starting half a spacing inside and burnt from the inside out. Holes stay empty, as with {{ui:Fill shapes}}. It follows thin shapes such as letters drawn as outlines. It is burnt with the fills, before scores and cuts, or at its place in your own burn order. A very large fill is not made until you press the button that appears, and nothing can be saved or sent while it is missing.

**To try it:** make a 40 mm square sheet metal part with a 10 mm hole in it (or bring in a DXF of one), and open {{ui:Export}} › {{ui:Laser program…}}. Set the layer to **Cut**, type 0.2 in {{ui:Kerf (mm)}} and 4 in {{ui:Tabs per outline}}: the outline is cut 40.2 mm across and the hole 9.8 mm, and each has four short gaps marked in the preview. In the preview, press the square's cut line away from a tab to add a fifth.

This is in the lab. Not tried yet: a real burn, and the PartCraft Studio windows. Not built: tabs of reduced power in place of gaps, a kerf offset on open paths.

## A machine with a Z axis

If your laser's head moves up and down by motor, tick {{ui:This machine has a Z axis}} under {{ui:Machine}}. Type the {{ui:Z feed (mm/min)}} and the {{ui:Lowest Z (mm)}} and {{ui:Highest Z (mm)}} the head may reach. Two fields then appear on each layer (and on each extra operation):

- {{ui:Focus offset (mm)}}: the Z the layer burns at, once, for example to focus on a thick board without shims.
- {{ui:Step down (mm)}}: the head goes down this much before each pass after the first, so a 6 mm plywood cut in three passes with a step down of 2 burns at Z 0, -2 and -4 and the beam stays in focus as the cut deepens. Under the layer the panel lists the Z of each pass.

Z 0 is where you set the work zero on the machine, and a negative Z is lower. The file never sets Z zero itself, and it moves Z only with the laser off (the controller is told `M5` first, and the feed of the next burn is written again). At the end the head goes back to Z 0 and then to X0 Y0. If a pass would go outside the lowest or highest Z you typed, the panel names the layer and the pass, and nothing is saved or sent until you change it. Framing never moves Z.

With depth steps on for a picture, the step down applies to the passes of each step. In {{ui:Test grid…}}, the focus grid offers {{ui:Step Z by itself}} with a {{ui:Z step (mm)}}: line 1 burns at Z 0, line 2 one step higher, and so on, with no pause. Try it on scrap first. Tried in the lab by reading the file; not tried on a real machine.

## A rotary attachment

A rotary attachment turns a round workpiece (a tumbler, a mug, a pen) under the laser. It is plugged in where one axis motor was, so the controller still counts travel on that axis, and the file has to ask for more or less of it. Tick {{ui:Rotary attachment (roller or chuck)}} under {{ui:Machine}} and the sizes in your drawing come out as the sizes on the surface: a name drawn 60 mm high is 60 mm high round the tumbler, not squashed or stretched.

- {{ui:Kind of attachment}}: a {{ui:Roller}} turns the workpiece by friction, so the workpiece moves as fast as the roller's surface and the {{ui:Roller diameter (mm)}} is the one that counts, whatever the workpiece is. A {{ui:Chuck}} holds the workpiece itself, so the {{ui:Workpiece diameter (mm)}} counts.
- {{ui:Replaces axis}}: the axis the attachment took over (usually Y). Only that axis is scaled.
- {{ui:Millimeters per turn (as the controller counts)}}: the travel the controller is sent on that axis for one full turn of the roller (roller) or the chuck (chuck). To find it, send a short test move on that axis, note how far you sent it and the angle the work turned, type both into {{ui:Work it out}} and press the button: the value is filled in (100 mm sent that turned 90° is 400 mm per turn).

The file writes the turning axis times the scale, and slows or speeds each move so the speed on the surface stays the speed you typed. The header of the file says what was used. A test grid goes through the same writer, so it is scaled too. The panel shows the scale, the way round the workpiece, and how many millimeters and degrees the job covers. If the job is longer than the way round, a warning says so (a full band is a wanted job, so saving and sending still work). With a roller, the workpiece diameter is optional and only used for this check.

Scan lines that run along the turning axis would swing the attachment back and forth at scan speed: the panel says so for a fill or picture layer; turn the scan angle by 90°. The bed length on the turning axis is not checked.

Setting the focus on a round surface is your job, as is checking the attachment's own settings in the controller. Try everything on scrap first. Not tried: a real rotary attachment and machine, and the CadCraft Studio windows. Not built: output as an angle on an A axis, cones, and a rotary with a plasma cutter (the tick is not offered there).

## Line up with a printed sheet

For print and cut: stickers, labels or cards are printed first, then the sheet is laid on the bed, and the cut lines have to land round the printing although the sheet lies a little crooked. Two marks do it. The job is turned and moved so that the two marks of the drawing fall on the places where the same two marks lie on the machine.

1. Put two small marks in the drawing, far apart (opposite corners of the sheet are best, and they must be at least 20 mm apart): a small cross, a dot or a small circle. Print the artwork with its marks at 100 %, with no fit-to-page.
2. Lay the sheet on the bed. Set the machine's work zero as you like and leave it there until the job is done.
3. Move the head (or its red pointer) over the first printed mark and note X and Y, counted from the work zero. Do the same for the second mark.
4. Open {{ui:Line up with a print}} in the panel. Press {{ui:Pick mark 1}} and then the mark in the preview, and the same with {{ui:Pick mark 2}}. A press takes the end or corner of a line, the center of a circle or arc, or the middle of a small closed outline or of a cross drawn with two lines. A press near nothing is refused. You can type the drawing coordinates instead, for a mark that is not part of what is sent.
5. Type the two places in the machine X and Y fields. With a machine connected, {{ui:Read from the machine}} fills them in from where the head is.
6. Check the preview, {{ui:Frame the job}} if you send from the browser, then save or send.

The line under the fields says the angle, the distance between the marks in the drawing and on the machine, and the difference in percent. That percent is what the printer (and your reading of the places) made of the size: a difference of 1 % or more is warned about. Tick {{ui:Scale to the marks}} to stretch the job by the same ratio both ways, when you trust the places and the print came out larger or smaller. Leave it off to keep the sizes as drawn: the first mark then lands exactly and the second lies on the measured line.

While a job is lined up, the {{ui:X0 Y0 is}} setting and any placing over a bed photo are not used: X0 Y0 in the file is the work zero the places were measured from, and the header of the file says the angle and the two places. Fill and picture lines of a turned job run at that angle and burn slower. The marks are saved with the job; the places are not, because they belong to one sheet. {{ui:Clear}} removes both.

:::warning
Cut a test on scrap first, and check the frame against the printed sheet before sending. Not tried on a real machine or a real printed sheet, or in the CadCraft Studio windows. There is no button that draws the two marks here, because PartCraft has no drawing: print marks from another program and pick or type them. Not built: a camera that finds them, more than two marks, correcting a print stretched in one direction only, and lining up with a rotary attachment.
:::

## A photo of the bed under the job

Put a leftover piece of plywood anywhere on the bed, take a picture of the bed from above, and move the job onto the piece you see. First type the bed's width and height under {{ui:Machine}}. The bed photo is in the lab build.

1. Take the photo with a phone or a camera held or fixed as straight above the bed as you can, with all four corners of the bed in it.
2. Under {{ui:Bed photo}} press {{ui:Choose picture}} and click the four corners of the bed in the picture, in any order. A wider window makes the clicks finer. Points that cannot be a bed's corners (three in one line) are refused.
3. The picture is straightened to the bed's size and shown under the job in the preview. **O** marks X0 Y0, the bed corner your machine counts from. It is taken to be the lower left one in the photo; if your camera is turned, press {{ui:Origin is the next corner}} until O is on the right corner. {{ui:Show under the job}} and {{ui:Strength}} change how you see it.
4. Drag the job in the preview onto the material, or type {{ui:Offset X (mm)}}, {{ui:Offset Y (mm)}} and {{ui:Turn (°, counterclockwise)}}. The job turns about its own middle. {{ui:Reset}} puts it back.
5. Save, frame or send as usual. What is saved is what you see.

:::warning
A placed job is measured from the bed's X0 Y0 corner: set the work zero there (or home the machine, if its home is that corner), not at the job's corner. Frame the job before you burn.
:::

The offset and turn are saved in the part or assembly file, as one undo step each. The photo is not: it stays in this browser, is never put in your part or assembly file and is never sent anywhere. The four corners are remembered in this browser, so the next picture of the same pixel size from a camera that has not moved is straightened with no clicks; {{ui:Click again}} marks them anew. A job placed past the edge of the bed is not saved, framed or sent. As before, the bed check counts the shapes, not overscan or lead-ins, so leave a little room at the edges. An earlier edition opens the file without the placing.

How true it is: the straightening corrects the tilt of the camera for the surface of the bed only. It does not correct the bend of the lens (a wide-angle camera bows straight edges), and the top of thick material is above the bed, so it appears a little further from the point under the camera than it is. Your corner clicks count too. Treat the photo as a way to get close, then check with {{ui:Frame the job}}.

Not tried: a real machine and camera, and the PartCraft Studio windows. Not built: a live camera picture, lens correction, finding the corners by itself. The bed photo is not offered in a test grid or with a rotary attachment.

### Worked example: a name tag on an offcut

Press {{ui:Add outlines from a DXF…}} with a DXF of a 120 by 60 mm name tag that has a 6 mm radius hole near each end, set the layer CUT to **Cut**, and enter a bed of 400 by 300 mm under {{ui:Machine}}. Then take a picture of your own bed with an offcut lying on it.

1. Press {{ui:Choose picture}} under {{ui:Bed photo}} and click the four corners of the bed.
2. Look at the preview: the offcut shows where it lies on the bed, and the job is still at the lower left. Check that **O** is on the corner your machine counts from.
3. Drag the job onto the offcut, or type its place. For an offcut whose lower left corner is about 190 mm right of and 120 mm above X0 Y0, and which is about 180 by 130 mm, {{ui:Offset X (mm)}} 215 and {{ui:Offset Y (mm)}} 150 put the tag well inside it.

Set the work zero at the bed's X0 Y0 corner and press {{ui:Frame the job}}: the head traces the box round the tag with the laser off, so you can see that it stays on the plywood before you burn.

## Check a job against a shop's limits

Before you send a bracket to a cutting shop, type the shop's limits once and let {{ui:Cut check}} look for the places that break them. Copy the numbers from the guide of the shop you use, or start from a set of typical values (below) and edit it. Nothing is fetched. Cut check is in the lab build.

1. Set the layers that are cut to {{ui:Cut}}. Only those layers are checked.
2. Under {{ui:Cut check}} press {{ui:New rule set}}, give it a name (the material and thickness is a good one) and type the {{ui:Sheet thickness (mm)}}.
3. Type the limits you want checked: {{ui:Smallest hole}}, {{ui:Narrowest slot}}, {{ui:Narrowest bridge}}, {{ui:Smallest part}}, {{ui:Sheet width}}, {{ui:Sheet height}} and {{ui:Smallest corner radius}}. Each is in millimeters, or tick {{ui:× thickness}} to type it as a multiple of the sheet thickness. A blank limit is not checked.
4. Press {{ui:Check}}. Press a line of the list to see the place close up in the panel, marked in red. {{ui:Save CSV}} saves the list.

### Start from typical values

Under {{ui:Start from}} pick a process and material (laser, waterjet, plasma or punching; mild steel, stainless steel, aluminum, and for laser and waterjet also acrylic or plywood), pick a {{ui:Thickness (mm)}} and press {{ui:Add rule set}}. The new set has a kerf, a sheet size and limits for holes, slots, bridges and parts, most of them written as multiples of the thickness.

**Typical** means a general workshop rule of thumb. It is not a standard and not any shop's or machine maker's figure. Edit every number to match the machine and the guide of the shop that will cut the job. {{ui:Save to file…}} keeps your shop's set in a small file that {{ui:Load from file…}} reads here, in the other app or on another computer, and gives the same findings.

There are also bending sets for mild steel, stainless steel and aluminum: inside radius 1 × thickness (stainless 1.5), shortest flange 4 × thickness plus the bend radius, hole and cutout to bend line 2 × thickness (stainless 2.5) plus the bend radius. These factors are the ones {{ui:Check sheet metal}} starts with. A bending set only holds bend rules; type cutting limits into it too if you want both checked at once.

### Try it

1. Bring in a DXF (millimeters) holding a 100 × 60 rectangle and, inside it, a circle 1 mm across, a circle 5 mm across, and two 20 × 3 rectangles one above the other with 0.8 between them. Set their layer to {{ui:Cut}}.
2. Make a rule set with a sheet thickness of 3, a {{ui:Smallest hole}} of 0.5 with {{ui:× thickness}} ticked (1.5 mm) and a {{ui:Narrowest bridge}} of 1.5. Leave the other limits blank.
3. Press {{ui:Check}}. The list has two lines: the 1 mm hole (limit 1.5) and the 0.8 mm bridge between the slots (limit 1.5). The 5 mm hole passes.

A closed outline counts as a hole or a slot when it lies inside another cut outline; on its own it is a part.

| Finding | What it means |
|---|---|
| Open outline | A cut line whose ends are more than 0.01 mm apart. Separate pieces that meet end to end count as one outline. |
| Line drawn twice | Cut lines on top of each other over more than 1 mm: they would be cut twice. |
| Hole too small | The largest circle that fits inside a cut-out (its diameter when it is round) is under the smallest hole. |
| Slot too narrow | Opposite sides of a cut-out that is not round come closer than the narrowest slot. |
| Bridge too narrow | Two closed cut outlines leave less material between them than the narrowest bridge. |
| Part too small | An outer outline is under the smallest part both across and up. |
| Larger than the sheet | The box round everything cut does not fit the sheet either way round. |
| Corner too tight | A sharp corner, or an arc with a smaller radius than the one you typed. This looks at every corner, outer and inner. |
| Middle falls out | A cut-out with another cut inside it, as in a letter O: the middle drops unless something holds it. |
| Cuts nested deep | For information: outlines four deep or more. |

With {{ui:Kerf (mm)}} blank, the sizes are of the lines as drawn. A narrow neck inside one outer outline, and an open line close to another cut, are not measured. A list stops at 200 of each kind and says how many more there are. Rule sets are kept in this browser, not in your file; {{ui:Save to file…}} and {{ui:Load from file…}} move one to another computer. The list is cleared when the job or a limit changes. Not tried: jobs above 20,000 outlines and the Studio windows.

### The width the beam takes: Kerf

A rule set has a {{ui:Kerf (mm)}} beside the thickness (blank = none, at most 20). With it, a drawn line is where the middle of the beam goes, so each size is counted as it comes off the machine. For a plate with a hole 3 across, a slot 2 wide and two cut-outs 0.8 apart, with a kerf of 0.2:

| Drawn | Comes off as | Limit | Listed |
|---|---|---|---|
| Hole 3 across | 3.2 | {{ui:Smallest hole}} 3.1 | no |
| Slot 2 wide | 2.2 | {{ui:Narrowest slot}} 2.1 | no |
| Cut-outs 0.8 apart | 0.6 of material | {{ui:Narrowest bridge}} 0.7 | yes, value 0.6 |
| A part 10 across | 9.8 | {{ui:Smallest part}} 10 | yes, value 9.8 |

Two cuts no further apart than the kerf are listed as **Burned through** (value: the distance drawn, limit: the kerf), even when no bridge limit is typed. The sheet size and corner radii are not changed by the kerf. Between two layers, half of each layer's kerf counts. A layer whose cut operation has its own kerf and side ([Kerf: parts that come out to size](topic:laser-cutting#kerf-parts-that-come-out-to-size)) is measured as drawn, never with both, and a line under the list names it. The kerf is saved in the rule file; an earlier version loads such a file and leaves the kerf out.

### Check files

{{ui:Check files…}} takes several DXF and STEP files and checks each against the rule set chosen. Each is read on its own: the open part and drawing are not changed, nothing is added to the job and there is no undo step. A progress line shows the file in hand, and {{ui:Stop}} stops after it. The list shows each file, what it is and the number of findings; press one for its findings and a small picture of the outline with the place marked. {{ui:Save CSV}} under that list writes one file for all of them.

Every outline in a DXF counts as cut. A DXF is read as closed outlines, as for {{ui:Add outlines from a DXF…}}: open lines are left out and named under the file. A STEP file is checked when its body is a **flat plate of one thickness**: two flat faces, parallel and the same size, the largest of the body, with every other face square to them. Round holes are measured as round. Each body of a file gets its own line. Limits written as a multiple of the thickness use the file's thickness, and when the rule set has its own and they differ, a line says both. A block with a pocket, a countersink or a rounded edge is not a flat plate. A bent part is checked as under [Bent part files](topic:laser-cutting#bent-part-files). For a part you are still designing, {{ui:Check sheet metal}} on the Sheet metal menu checks it in place and can fix some findings.

### Bent part files

{{ui:Check files…}} also reads a STEP file of a bent sheet metal part: one sheet of even thickness whose faces are flat or round. Choose a rule set first; a {{ui:Bending}} set under {{ui:Start from}} is a quick way to begin. The check finds the thickness, each bend with its inside radius and angle, the flanges, and lays the part flat with the rule set's {{ui:K-factor (0 to 0.5)}} (blank = 0.44). The cutting limits are checked on that flat pattern, and these bend rules on top, each with its own line of help in the panel:

| Rule | What is measured |
|---|---|
| {{ui:Smallest inside radius}} | The inside radius of each bend. |
| {{ui:Shortest flange}} | The straight leg past a flange's one bend, from where the curve ends to the far edge. |
| {{ui:Hole to bend line}} | From the edge of a round hole to the nearest bend line, the middle of the bend laid flat (as Check sheet metal measures). |
| {{ui:Cutout to bend line}} | The same for cutouts that are not round. |
| {{ui:Bend to bend}} | Between the bend lines of two parallel bends with one flat between them. |
| {{ui:Bend to edge}} | From a bend line to the nearest outline edge running beside it, notches included. |
| {{ui:Longest bend}} | The length of the bend line. |
| {{ui:Largest flat width}}, {{ui:Largest flat height}} | The box round the flat pattern, either way round. |

Each limit is in millimeters or a multiple of the thickness, and the flange and hole limits can add the bend's radius ({{ui:+ bend radius}}). Press a bent file to see the flat pattern with its bend lines dash-dotted, and the folded part from one corner; press a finding and both views mark the place. A part that is not one even thickness (a stepped or tapered block) says so, and a part with faces that are neither flat nor round (a countersink, a freeform surface) is not read. A fold with no inside radius is not read either.

**Try it.** In the Design workspace, make a 40 × 30 base flange 2 mm thick with a 1 mm inside radius and a 4 mm hole whose edge is 3 mm from one long side; add a 15 mm edge flange on that side; and use the {{ui:Export}} menu to save it as STEP. Open {{ui:Laser}} from the same menu, start from {{ui:Bending}}, mild steel, 2 mm, and press {{ui:Check files…}} to check the file: one 90° bend; the radius (1, limit 2) and the hole (about 4.5 from the bend line, limit 5) are listed, and the flange passes.

Limits: STEP files written by other programs, hems, jogs, flanges on curved edges, large parts with many bends and touch screens are not tried. Boxes whose flanges meet at a corner are not checked for overlap in the flat pattern. Louvers and dimples are not read. The place is shown in the panel, not in the 3D view.

No shop's guide comes with the app: the starting sets are typical values only.

## Text that changes from piece to piece

A [Single line](topic:sketch-text#single-line-text-for-engraving) text in the sketch is listed with the lines: cut or engrave it along its strokes. A layer set to Fill or Offset fill cannot fill an open line and says so.

For name tags, rating plates and numbered parts, the same job can be burned many times with a different text on each piece. The section is {{ui:Variable text and copies}} in the Laser panel.

In PartCraft the texts are those of a sketch. Draw the tag in one sketch (its closed outline and its texts), then pick that sketch under {{ui:Take the tag from}}; it goes on the layers CUT and TEXT. When there is nothing else to cut, the first sketch with text is taken by itself. A text is set in the sketch text's own font and size.

1. Set the layer of the outline to **Cut** and the layer of the text to **Engrave lines** (or **Fill shapes**).
2. Put names in braces in a text: `{serial}`, `{date}`, `{time}` or the heading of a column of your list, for example `SN {serial}`. Or choose in the text's row what it shows: {{ui:Serial number}}, {{ui:Date}}, {{ui:Time}} or {{ui:Column of the list}}. A name that is none of these is reported on the text, and nothing is saved or sent until it is put right or the text is set to {{ui:Not sent}}.
3. For a serial number, type the {{ui:Next serial number}}, the {{ui:Step}}, the number of {{ui:Digits}} (leading zeros are added) and words before or after it.
4. For a list, press {{ui:Load CSV list…}}. The first line holds the headings. Commas, semicolons and tabs are found by themselves, quoted cells work, and the file is read as UTF-8. Each row is one piece; untick a row to leave it out. Up to 5,000 rows of a file of up to 2 MB are read, and each cell is burned as letters only. The list stays in this session: it is not saved in the file, so load it again after you reopen.
5. Set {{ui:Copies across}}, {{ui:Copies down}} and the two gaps. Without a list, {{ui:Pieces (0 = one full grid)}} says how many to make. Pieces fill the grid row by row from the top left. More pieces than one grid holds become several beds in one job, with a stop (`M0`) between: change the pieces, then press resume.
6. Step through the pieces with the arrows above the preview. The line above says how many pieces and beds there are and the first and last serial number; the top of the G-code file lists them too.

Saving or sending a job moves the next serial number on, and it is kept with your file. Framing and previewing do not. To make a piece again, type its number back into {{ui:Next serial number}}, or use Undo. The date and time are those of the moment the job is saved or sent.

The zero of the job is the lower left corner of the whole grid, the same on every bed. A grid larger than the bed you entered under {{ui:Machine}} is refused. With more than one copy across or down, you cannot add a tab by clicking in the preview or drag the job there; the job's offset fields still work.

Not tried: a real machine, lists of more than a thousand rows, scripts written right to left, and the Studio windows. Not built: barcodes and QR codes as variable fields, and a counter kept in the machine. Not offered for a plasma cutter. In the lab only.

## Preview, then save

The preview draws what the head does: burning lines in color, fast moves in gray, and a green box round everything that burns. Below it are the size, the length of burn and a time estimate (without acceleration; a real machine takes longer). {{ui:Save G-code…}} writes GRBL laser-mode G-code (other controllers: see Controllers below): `$32=1`, `M4` (or `M3`) with S values, `G0` and `G1` moves, `M5` at the end. X0 Y0 is the job's lower left corner unless you choose the drawing's origin: set your machine's work zero there. A job you have placed on the bed is different: see the section above. The G-code follows GRBL's documented laser mode; it has not been tried on a real laser yet.

## Controllers (0.14, in the lab)

Under {{ui:Machine}}, {{ui:Controller}} says which form the saved program is in. The default, GRBL, is what every older file means and its output has not changed. Under the row the panel shows the highest power value the file will contain: set the range to what your machine expects, or a program can burn too hard or do nothing.

- **GRBL**: `M4` or `M3` with S values on the move lines, `$32=1` first, pauses in seconds. The range is your `$30`.
- **Marlin**: inline power (`M3 I`, or `M4 I` for dynamic power) with S on each burning move, `G0` for every travel, pauses in milliseconds. The range is 0 to 255 unless your firmware was built with another: type it.
- **Smoothieware**: the laser armed with `M3 S0`, power as a fraction from 0 to 1 (50 % is `0.5`) on each burning move, `G0` for every travel, pauses in milliseconds.
- **Plain M3 / M5**: only `M3 S<n>` to light the laser, the moves, and `M5` to put it out, written before every travel so no travel is lit. The range is 255 until you change it.

Rows a form cannot do are grayed with the reason: dynamic power outside GRBL and Marlin, the `$32=1` line outside GRBL, the low-power frame run outside GRBL. {{ui:Own start lines}} and {{ui:Own end lines}} are written as you typed them, the first after our start lines, the second before our final `M5`; for the plain form they are how you fit an unusual machine. Both are kept with the machine in the file.

{{ui:Connect}} and {{ui:Send}} work with GRBL only; for the other forms the file is saved and you send it with your machine's own program. None of these forms has been run on a real machine: test on scrap at low power first.

## Send from the browser

In Chrome and Edge, {{ui:Connect…}} asks you to choose the laser's USB port. Nothing connects or sends until you press a button. Press {{ui:Frame the job}} first: the head traces the box of the job with the laser **off** (or at the low power you set for a pointer) so you can see where it will burn. Only then does {{ui:Send job}} come on, and it goes off again if you change anything. {{ui:Pause}} holds the head, {{ui:Stop}} holds it, resets the controller (the laser goes off) and sends `M5`. Where Web Serial is missing (Firefox, Safari, and CadCraft Studio, whose web view has none yet) save the G-code and send it with your laser's own program.

A plasma cutter needs a different file (torch on and off, a pierce pause, three heights): see [Save a drawing for a plasma cutter](topic:plasma-cutting).

## Not built yet

Other controllers' formats (Ruida, vendor files), leads on open paths, material tables (the app ships none; keep your own under My settings), output as an angle on an A axis, cones, a live camera picture, lens correction.
