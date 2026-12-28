---
title: Parts list, exploded views and moving parts
summary: Give assembly parts a number, description, supplier and material, number them all in one step, type into the parts list, read and download the bill of materials, make exploded views with steps or automatically, move parts that are not joined by hand, set joint limits, and export the whole assembly as STL, 3MF or a bill of materials.
section: tasks
order: 115
keywords: order number, order list, supplier part number, supplier csv, reorder, purchasing, pipe list, cut length, tube, mirrored part, opposite hand, bom, bill of materials, parts list, part number, part numbering, prefix, give part numbers, supplier, edit parts list, material, density, csv, exploded view, explode, collapse, trail lines, move part, drag, gizmo, translate, rotate, pivot, turn about a point, hinge, joint limits, assembly export, assembly step, assembly drawing, balloons, sort bom, filter parts list, grease, paint, consumables, unmodeled item, bulk item, harness, wires, connectors, cable length, glue, glued joint, assembly instructions
---

These tools are in the right panel of an assembly (see [Build an assembly](topic:build-assembly)).

A part placed in two of its [configurations](topic:build-assembly) is two parts here: two lines, named like `Bracket (M6)` and `Bracket (M8)`, each with its own quantity, mass and part number.

## Part properties

Select a part in the list on the left. Under **Part properties** set:

- **Part number** (up to 40 characters), **Description** (up to 200) and **Supplier** (up to 60).
- **Material**: a common material with its density, or **Custom density…** to type one in g/cm³. The panel then shows the part's mass.

Properties belong to the part, so every copy of it shares them. They are saved in the assembly file. Left empty, the part number and description come from the part's own [Part number and Description fields](topic:part-properties).

## Bill of materials

With nothing selected ({{key:Esc}}), the panel shows the **Bill of materials**: one row per part with its item number, quantity (how many copies), part number, name, description, supplier, material and mass each. Item numbers follow the order the parts first appear in the list. Masses use each part's volume (of the faceted solid the mesh kernel builds, a little low on round parts) and its material; a part with no material has no mass, and then there is no total.

A [mirrored component](topic:build-assembly#mirror-a-component) made as the **opposite hand** is a different part, so it has a row of its own, named after the original with "(mirrored)". It takes the original's material, and any part number or description saved in the part itself; a number typed in the assembly's list is not copied. Give it its own number if your shop numbers left and right apart. **Same part, turned over** adds one to the original's quantity.

**List** offers **Parts only** and **Tree**, and with [sub-assemblies](topic:build-assembly) in the assembly also these three forms: **Parts only (every part)** (each part once, wherever it sits), **Top level** (the assembly's own parts, and one line for each different sub-assembly with its quantity) and **Indented** (each sub-assembly followed by what one of it holds, numbered 2.1, 2.2 …). A sub-assembly's mass is the sum of its parts and shows only when all of them have a material.

{{ui:Download CSV}} saves the list that is shown as a CSV file (also **Export › Bill of materials (CSV)**). It opens in any spreadsheet; text that starts with = or + gets a leading apostrophe so a spreadsheet does not run it as a formula.

Once a part is [marked as a fastener](topic:check-assembly#find-fasteners), two ticks appear under the list in the Parts only view: {{ui:Group fasteners}} puts the fasteners after the other parts under a heading, and {{ui:Leave out fasteners}} takes them off the list and its total. {{ui:Download CSV}} saves the list as shown. Item numbers count again from 1. These ticks are not saved with the assembly.

{{ui:Columns…}} (Parts only view) adds the parts' [own fields](topic:part-properties) as columns, also in {{ui:Download CSV}}; a part without the field has an empty cell, and a list wider than the panel scrolls sideways. These columns are not saved with the assembly. The parts list on a [drawing sheet](topic:assembly-drawing) has its own {{ui:Columns…}}, saved with the drawing.

**Sort** (Parts only view): click a column heading, such as **Name**, to sort from A to Z; click it again for Z to A, and a third time for the list's own order. Quantity and mass sort as numbers, and empty cells stay at the bottom. Item numbers do not change, so they still match the balloons on the drawing. While fasteners are grouped, each group is sorted by itself. With the keyboard, {{key:Tab}} goes to a heading and {{key:Enter}} sorts.

**Filter** (Parts only view): type words in **Filter** and only the rows holding every word stay, whatever the capitals; a row's words can be in different cells. The line under the list says how many rows are shown, and the mass total and part count are then of those rows. {{ui:Clear the filter}} (or {{key:Esc}} in the box) shows them all. The sort and the filter are not saved with the assembly. {{ui:Download CSV}} saves the rows as shown.

**Rows of your own** (Parts only view): {{ui:Add row}} adds a line for something that is not modeled, such as grease, paint or a fluid. Type its quantity (0 to 1,000,000, up to 3 decimals), unit, part number, name, description, supplier and order number in place; the button at the end of the row removes it. Each change is one Undo step, and the rows are saved in the assembly file (at most 200; an older PartCraft ignores them). They are numbered after the parts. They have no mass and are not in the mass total or the part count. The CSV has them, with a **Unit** column at the end when a row has a unit. A row with nothing typed in it yet shows whatever the filter says. The Top level, Indented and Tree forms of the list do not show them. The parts list on a [drawing sheet](topic:assembly-drawing) has its own **Add row**.

With the **Harness in 3-D** add-on on and a harness routed in the assembly, the Parts only view lists it after the parts: connectors, wires with their total lengths, clips, splices and devices, with a **Kind** and a **Length** column. {{ui:Harness rows}} under the list hides them; it is saved with the assembly. {{ui:Download CSV}} and the parts list on a drawing carry them. **Filter** applies to them too; sorting leaves them at the end, and they are not in the mass total or the part count. Bundle coverings are not listed, and a route drawn with the add-on is not a pipe (see [Pipes in the list](topic:assembly-bom-explode#pipes-in-the-list)). Press **Route** in the add-on's tab after a change, and the list follows. See the add-on's help, "In the assembly's parts list".

For one list over several assemblies and parts, see [Several files](topic:several-files).

The print stage shows this list in two parts, {{ui:To print}} and {{ui:To have ready}}, and keeps screws and bought parts off the bed: the help of the 3D print add-on describes it.

## Pipes in the list

In the lab build. A part with a **Pipe** feature that adds material is listed as a pipe.

1. In the part, with **Exact Solids** on, draw the path and add a [Pipe](topic:sweep-loft-draft#pipe) with its outside diameter, wall and bend radius.
2. [Put the part in an assembly](topic:build-assembly).
3. Press {{key:Esc}} so nothing is selected, and read the **Bill of materials** with **List** on **Parts only**.

Its **Kind** is Pipe, **Size** is the outside diameter x the wall (a pipe with no wall reads "solid") with the number of bends of one piece, and **Length** is the length of one piece, the same figure the Pipe feature shows. A part with several pipes gives the sum of their lengths and names each size. Under the list there is one total for each pipe size over all copies, such as "Pipe 20 x 2 mm: 812 mm in total". {{ui:Download CSV}} has the Kind, Length, Size and Bends columns and the totals, and the parts list on an assembly drawing has Kind, Length and Size. Change the part's path and the list follows.

The length is along the center line as drawn, before later cuts: a hole or a cut made after the pipe is not taken off, so check the cut length of a trimmed pipe. A Pipe that only cuts is not counted, and a pipe made by a pattern or mirror of the Pipe feature is not counted either. The **Tree** and **Top level** forms of the list have no pipe columns, and pipes are not routed between parts in the assembly. In an assembly the parts are built on the mesh engine, which makes no solid for a Pipe: a part that is only a pipe is listed but is not shown in the 3D view or in the drawing's views, and has no mass. The list works the length out from the part's sketches; a pipe whose path runs along model edges or a surface curve is then listed as an ordinary part.

## One bought item, parts left out, and the list as a tree

Two marks say what the list is about. Both are saved in the assembly file; a file from before them lists everything, and an older PartCraft opens a marked file and simply ignores the marks.

- **List as one item** (sub-assemblies only). Right-click the sub-assembly in the tree and pick {{ui:List as one item}}. In every form of the list it is then one row with its own name, quantity and summed mass, and its inner parts are no rows and are not counted, also under **Parts only**. Every copy of the same sub-assembly (same source, same parts) takes the mark together, so a gearbox used twice is one row with quantity 2. The same goes for the CSV, the parts list on a drawing, and the balloons: a part inside such a sub-assembly takes the sub-assembly's balloon number. The row's own button at its end (its tip says "List its parts") takes the mark off.
- **Leave out of the parts list** (a part or a sub-assembly). Right-click it in the tree, or press the small eye button at the end of its row in the list. It has no row and is not in the totals, the CSV, the drawing's list or the balloons. Under the list, "n left out of the parts list and its totals" says how many; {{ui:Show what is left out}} lists them greyed, each with {{ui:List again}}.

The list can also be read as a tree: pick **Tree** under **List**. Every sub-assembly folds and unfolds with its arrow. Click a row to pick that part (or sub-assembly) in the 3D view; pick a part in the view and its row lights up, or the row of the sub-assembly it is folded into. A sub-assembly listed as one item carries a small box icon and has nothing under it. The tree stays beside the properties of the picked part. The choice of form and the Show switch belong to this session, not to the file.

The CSV of the Tree form is the level-by-level list, like **Indented**.

**Move a part into or out of a sub-assembly.** In the Tree form, drag a part's line onto a sub-assembly's line to move it in, or onto the first line, **Top level**, to take it out. The part keeps its place in space, its joints stay, and one Undo puts it back. A line that stands for several copies moves one of them: the picked one, or the last. Because two copies of a sub-assembly then differ, they become two lines of the list.

The move is refused, with the reason, for a sub-assembly from a linked file (it carries a lock: change that file instead), for a part of a pattern, mirror or hole set, for the only part of a sub-assembly, and when the joints would then hold the part from two sides. Moving a whole sub-assembly by dragging is not in this version.

**The line menu.** In the Tree form, right-click a line (or press the Menu key on it):

- {{ui:Insert part here}} opens a part file and puts it beside that line, in the same sub-assembly. A file that is already in the assembly, unchanged, raises that line's quantity.
- {{ui:Insert part inside}} (sub-assembly lines) puts the part into that sub-assembly.
- {{ui:New sub-assembly}} adds an empty group beside the line. It shows as "empty" and is not in the parts list or the CSV until it has a part: insert one inside it, or drag a part onto it. {{ui:Remove empty sub-assembly}} takes an unused one away.
- {{ui:Hide}} greys the line and hides its parts in the 3D view; {{ui:Show}} brings them back. Hidden parts stay in the parts list and its totals.

Each of these is one Undo step. When a line stands for several copies of a sub-assembly, the part goes into the picked copy, or else the first. A sub-assembly from a linked file takes no parts here, and the menu says so: change that file, then update it. Empty sub-assemblies are saved with the assembly; an older PartCraft ignores them. The Tree form is offered in every assembly, so the first sub-assembly can be made this way.

## Give part numbers

1. With nothing selected, choose {{ui:Numbering…}} under the bill of materials.
2. Set the **Prefix** and **Suffix** (up to 20 characters each, either can be empty), the number of **Digits** (1 to 8) and the **Next number**. **Example** shows the number the next part takes, for instance PRJ-0001-A. Choose {{ui:Save}}.
3. Choose {{ui:Give part numbers}}. Every part without a number takes the next one, in the order of the list. It is one undo step, and the status line says how many were given. If the assembly has no numbering yet, this button opens the window of step 1 first.

{{ui:Numbering…}} and {{ui:Give part numbers}} show in the Parts only view.

A part that already has a number keeps it, whether you typed it in the assembly or in the part's own [Part number field](topic:part-properties). A number a part already has is never given again (capitals make no difference). When the digits run out, the numbers simply get longer. A number over 40 characters is not given.

With **Number new parts** ticked, a part added to the assembly takes the next number at once, in the same undo step. Another copy of a part ({{ui:Add copy}}) shares its number. Inserting a part file again adds a new part, which gets a number of its own. Parts that come in with a sub-assembly are not numbered by themselves: use {{ui:Give part numbers}}. Updating a linked sub-assembly puts its file's parts back, with the numbers that file has.

The numbering is saved in the assembly file. {{ui:Remove numbering}} forgets it; the parts keep their numbers.

## Type in the list

In the Parts only view, the **Part number**, **Description** and **Supplier** cells are typed straight into the list. Click a cell (or move to it with {{key:Tab}} and press {{key:Enter}}), type, then:

- {{key:Enter}} keeps what you typed.
- {{key:Tab}} keeps it and opens the next cell; {{key:Shift+Tab}} goes back.
- {{key:Esc}} leaves the part as it was.

In a narrow panel the list scrolls sideways (**Supplier** and **Order number** are to the right of **Description**), and the cell you open scrolls into view. The columns added with {{ui:Columns…}} are typed in the same way, for the parts that have that property. The cell fits the kind of property: a text box for text, a number or a date; a Yes or No list for yes or no; the property's own choices for a pick list. A value that does not fit is refused in words and the cell stays open; {{key:Esc}} leaves the part as it was. A number takes plain digits only, such as 12.5, with no unit and no formula. A part that has no such property has no box in that column.

Each changed cell is one undo step. A property you type belongs to the part placed in this assembly: another file of the same part is not changed, and two placed configurations of one part each keep their own value. Emptying a cell takes the value away; a part number or description then comes from the part's own fields again, shown in gray. A warning mark appears on every row whose number another part has too. That is allowed.

A cell you typed over on a [drawing sheet's parts list](topic:assembly-drawing) still shows your wording there. That list can also show **Supplier** and **Order number**: tick them among its columns.

## Supplier order numbers

For a worked example with pictures, see [Order the parts from one supplier](topic:order-from-a-supplier).

**Order number** is the number under which the supplier sells a part. Type it in the list like a supplier. It is kept as text, so 00017 keeps its zeros. It is saved with the assembly (an older PartCraft opens the file and drops it). {{ui:Download CSV}} has it as the last of the fixed columns.

**From a CSV file.** {{ui:Load CSV…}} under the list (Parts only view) reads your supplier's list, separated by commas, semicolons or tabs, with the column names in the first line. Say which column is the **Order number**, which one is the **Supplier** (or type one name for the whole file), and which columns to match by: **Part number**, **Name**, **Description** and **Standard size**. A line matches a row when one of those says exactly the same; capitals and extra spaces do not count. A standard part also matches its family and size, such as ISO 4017 M8 x 30. A line of another supplier than the row's own is not used. The window counts and lists what will be filled, what has more than one match (not filled; the candidates are named) and what has none. A row that already has a different number keeps it unless {{ui:Replace the order numbers that differ}} is ticked. {{ui:Apply}} fills the numbers, and the supplier of a row that had none, in one undo step.

**Kept for next time.** {{ui:Apply}} also keeps the lines in this browser, one table for each supplier, with your choice of columns. In another assembly, {{ui:Fill from my supplier tables}} fills the rows without a file and leaves rows that have a number alone. In the {{ui:Load CSV…}} window you can {{ui:Forget}} a table, {{ui:Export tables}} to a file and {{ui:Import tables…}} on another computer. The tables are not sent anywhere. Clearing the browser's data removes them.

**Order list.** {{ui:Order list…}} takes one supplier from the parts list and the number of assemblies to build. It lists that supplier's rows with the quantity times that number, rows of your own included, and adds up rows with the same order number. Rows with no order number are listed apart under their own heading. {{ui:Download CSV}} saves it and {{ui:Print page}} prints just the list with the assembly's name, the supplier, the date and the number of assemblies. It has no prices and nothing is sent to the supplier. Parts left out of the parts list are not on it; fasteners are, whatever the fastener ticks say.

**Limits.** A supplier's file may be up to 4 MB and 20,000 lines. The tables kept in the browser hold up to 2,000,000 characters together. A standard part is matched by family and size (ISO 4017 M8 x 30); the size alone, such as M8 x 30, matches nothing. A sub-assembly listed as one item has no order number. A configuration of another size does not take over the order number: give each size its own.

## Exploded views

An exploded view pulls the parts apart for pictures. It never changes the joints or where the parts really are: saving, clash checks and exports use the real positions.

1. With nothing selected, choose {{ui:New view}} under **Exploded views**.
2. Under **Add a step**, tick the parts the step moves, choose a **Direction** (+X … −Z, the normal of a face you click, or **Drag an arrow in the view**) and a **Distance**, then {{ui:Add step}}. With **Drag**, drag the arrow and let go: the step takes the direction and distance you dragged.
3. Add more steps. They play one after another.
4. Drag the slider between **Assembled** and **Exploded** to animate the view. Dashed trail lines run from each part's rest position to where it is now.

{{ui:Auto (radial)}} moves every part except the grounded one away from the assembly's middle. {{ui:Auto (joints)}} moves each joined part (with everything joined below it) out along its joint's face normal. You can keep several named views; pick one in **View**, or **Assembled** to put the parts back. Views are saved in the assembly file.

## Assemble: the build order, step by step

With nothing selected, choose {{ui:Assemble}} under **Assemble**. PartCraft works out an order from the joints and screws and lists it: the grounded part first, then each piece after the one it is joined to (of two pieces on the same one, the lower first). Equal pieces put on in a row are one step ("2 × post"). A screw, nut or washer goes in the step of the last piece it holds. A sub-assembly is one step with its own steps inside. A piece no joint reaches comes at the end with a note that its place is a guess, and fasteners whose pieces cannot be found are listed as **Loose fasteners**. The order follows the joints; it does not check that each piece has a free path to its place.

The view shows the step: earlier pieces in gray, the step's pieces in orange, its fasteners in blue, later ones hidden. Pieces slide in, then their fasteners. Use the first, previous, play, next and last buttons; with the view in focus the arrow keys go through the steps, {{key:Space}} plays one and {{key:Esc}} leaves. Leaving puts the assembly back as it was.

To change the order, drag a step up or down (or {{key:Alt}} and an arrow key on the step), use {{ui:Join with the step above}} or {{ui:Split into one step per piece}}, move a fastener to another step, and give a step a title and a note. A step placed before the piece it sits on gets a warning line. A changed order is saved with the assembly (an older PartCraft will not open such a file); parts added later go at the end, and a line says so. {{ui:Work out again}} drops your changes after asking.

{{ui:Make instructions}} opens {{ui:Illustrate}} with one saved view and one step for each step of the walk, a sub-assembly's own steps before the step that puts it on (see [Instructions documents](topic:illustrate-instructions)). {{ui:Save as PDF}} writes those pages straight to a file: a cover, a page per step with its picture and what it adds, and the parts list. Instructions take the first 200 steps.

### How each step goes together

Under each step is one line saying how the pieces join, and {{ui:Make instructions}} and {{ui:Save as PDF}} print the same line before your note, with the wrench under tools and any warning.

PartCraft reads it from the model, in this order:

1. **The step's screws** and the holes on their line: a tapped hole, a heat-set insert, a screw that cuts its own thread, a rivet nut, a nut in its pocket or on the screw, washers, and heads sitting in counterbores or countersinks. The wrench size comes from the size record of a standard hex screw or nut.
2. **Features of the two pieces where they meet**: a clip with its catch, a snap lid, a click-on hinge, a lip and its groove; a thread on both pieces on one line, or a screw-in, screw-on or bayonet lid; a pin or boss in a hole of the same size within a press fit, or a magnet in its pocket; a sliding lid; a hinge with a separate pin, or one printed in place.
3. **The joint's type**: slider, revolute, cylindrical, planar, ball, pin in slot or tangent.

When none of these applies the line says that nothing in the model holds the piece. A part read from another program has no features, so only screws and joints can be read for it. Nothing is read from a material. Glue cannot be seen in a model, so you say it on the joint.

**Glued joints (in the lab).** Click a joint and tick **Glued**. **Glue** and **Glue note** are free text, for instance the kind of glue and the clamping time. The step that puts a piece onto another through that joint then comes out as Glue and reads "Glue post to base: spread wood glue on the faces that meet. Note: clamp 30 minutes". When the step also has screws, it says both, the glue first. The front page of the PDF and of the web page lists each glue once with the number of steps that use it. A choice you make for the step under **How it goes together** still wins. Pieces that only touch, with no joint between them, have nowhere to carry the mark: choose **Glue** for that step instead. A sub-assembly's own joints are marked in the file they come from. An older PartCraft will not open an assembly with a glued joint.

To say it yourself, open a step and choose **How it goes together**: **Screws**, **Snap**, **Thread**, **Press fit**, **Slide**, **Hinge pin**, **Glue** or **Only put in place**. **Worked out** goes back to what the model says. A choice is saved with the assembly, and an older PartCraft will not open a file that holds one.

An assistant or a script can read the steps and these lines with `assembly_order`.

## Move a part by hand

A part with no joint to the grounded part moves by hand. A part that joints hold shows the same controls with a note, and the first move asks whether to remove those joints (see [Move a part that joints hold](topic:build-assembly#move-a-part-that-joints-hold)). The grounded part stays fixed. Select the part and, under **Move by hand**:

- Type **ΔX, ΔY, ΔZ** and choose {{ui:Move}}, or choose an axis and an **Angle** and {{ui:Turn}} (about the part's middle).
- Or type a direction and the farthest distance and choose **Slide until it touches**: the part stops where it first meets another part. See [Slide a part until it touches](topic:build-assembly#slide-a-part-until-it-touches).
- {{ui:Drag to move}} shows arrows on the part: drag an arrow to move along that axis, or a square to move in a plane. {{ui:Drag to turn}} shows rings to turn it. Each drag is one undo step. {{key:Esc}} hides the arrows.
- **Pivot for turning** (under the move fields of a free part): type X, Y, Z in [the assembly's unit](topic:part-units#an-assembly-has-its-own-unit) and press {{ui:Set pivot}}, or press {{ui:Pick pivot}} and click a point on a part's face. The rings and the typed {{ui:Turn}} then turn the part about that point; {{ui:Reset pivot}} puts it back at the part's center. {{ui:About a line}} (next to the pivot buttons) takes two clicks on a part's faces: the turn handle is then one ring round the line through those two points, and dragging it turns the part about that line (one undo step). {{ui:Reset line}} (or {{ui:Reset pivot}}) goes back to the three rings. The pivot is kept while the same part stays selected, and it is not saved in the file (the turn it made is). The point is the spot you click, not a snapped corner or hole center: type a hole's center for that. Parts held by joints are unchanged.

## Joint limits

Select a joint that moves and, under **Limits**, tick **Hold … between limits** for any of its values, then set its **Minimum** and **Maximum**. Each value is held inside its own limits, its slider covers just that range, and **Check the motion for clashes** sweeps only between them. A cylindrical joint can limit its angle, its offset or both. Changing the joint's type drops limits on values the new type does not have.

## Export the whole assembly

In an assembly the **Export** menu writes the whole assembly with every part where it is placed:

- **Drawing (PDF)** opens the assembly's drawing sheet and saves it: [Assembly drawings, balloons, parts list and revisions](topic:assembly-drawing). {{ui:Drawing sheet}}, in the toolbar and under the bill of materials, opens it to work on.
- **STEP AP242 / AP214 / AP203** ask **As an assembly** or **As one part**: see [An assembly as STEP](topic:export-files#an-assembly-as-step).
- **STL**: one mesh of all the parts. **3MF**: each part once, placed once per copy.
- To print the parts, each lying flat on the bed, use {{ui:Export}} › {{ui:Parts for printing (assembly on the bed)…}}: see [Print the parts of an assembly](topic:print-assembly-parts).
- **Bill of materials (CSV)**.
- **Robot description (URDF, MJCF, SDF)**: see [Export an assembly as a robot description](topic:export-robot).

## Limits

- An exploded view is a picture: on screen, and on the isometric view of the [assembly drawing](topic:assembly-drawing).
