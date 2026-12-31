---
title: Drive a part with parameters
summary: Name the sizes that matter (width, thickness, bolt size), link any feature number or sketch dimension to them with =, and change the whole part from one table.
section: tasks
order: 102
keywords: parameters, picture parameter, swap logo, drawing choice, artwork, parameter groups, group, fold, main parameters, move to group, export parameters, import parameters, parameter CSV, shared parameter file, link a file, favorite parameters, build when, condition, suppress by condition, slider, drag a value, step, stops, nozzle, nozzle width, line width, where a size came from, source, measured, data sheet, guess, guesses, where used, used by, global variables, variables, equations, design intent, driving dimensions, link, expression, formula, name a dimension, linked values, create a parameter, new parameter, unknown name, parameter from a size box, measured on the part, make parameter, stop measuring, word parameter, text parameter, choice parameter, picker, text box, sketch text link, font choice, arrange groups, drag a group, Your parameters, Model sizes, parameter tabs, tab order, names carry their group, group prefix, group name in parameter name, rename parameters by group, namespace, click a dimension, use a size, one size follows another
---

A parameter is a named number, such as `width = 120` or `margin = bolt * 1.5`. Link a depth, a hole diameter, a pattern count or a sketch dimension to it, and changing the parameter changes all of them in one step. This is how you keep design intent in the part instead of in your head.

In a part set to inches (see [Show and type sizes in inches or millimeters](topic:part-units)), the value column of a length parameter reads in inches; an equation such as `2in` stays as typed.

## Add parameters

1. In the right panel, click the {{ui:Parameters}} tab. If it shows the sizes of the model, click the **Your parameters** tab at its head.
2. Under **Variables**, type a name in the "name" box, for example `width`.
3. Type its value in the next box, for example `120`, and press {{key:Enter}} (or click {{ui:Add}}).

A value can be a number or an expression of other parameters: `bolt * 1.5`, `width / 2 - 10`, `if(width > 100, 6, 4)`. The **Value** column shows what it works out to. A name starts with a letter or `_` and has only letters, digits and `_`; names of functions and units (`sin`, `mm`, `pi`) are refused, and so is a loop such as `a = b` with `b = a`.

To offer only a few values on one card, with labels and ranges, see [A parameter form](topic:param-form).

## Put parameters in groups

A long list reads better in named groups, such as **Size**, **Holes** or **Fit**. Groups are in the lab build (0.15).

1. In the {{ui:Parameters}} tab, under the table, type a name in the **New group name** box and click {{ui:Add group}}. The box is there once the part has a parameter.
2. On a parameter, pick the group in the list at the end of its **Used by** line, or drag it by the grip beside the list onto the group. To take it out again, pick {{ui:No group}} or drag it onto **Main**.

The parameters in no group stay on top, under **Main**. Favorites (the star on a parameter's row) come first inside the main ones and inside each group. A part can have up to 100 groups; a group name has up to 40 characters, and two groups cannot share a name, whatever the capitals. Parameters from a linked shared file are listed above the main ones and are not put in groups.

- To change the order of the parameters, drag one by its grip onto another row of the same list, or put the keyboard on the grip and press {{key:Alt}} with the up or down arrow. Favorites stay first. Moving a row is one undo step and changes no value (in the lab).
- Click a group's name, or its caret, to fold it. A folded group stays folded when the part is opened again. Folding is not an undo step.
- The arrows on a group's line move it up or down, the pencil renames it, and × deletes it. Deleting a group keeps its parameters: they join the main ones.
- Adding, renaming, moving and deleting a group, and moving a parameter, are one step each: {{key:Mod+Z}} undoes it.
- {{ui:Favorites only}} and {{ui:Guesses only}} keep the group headings and leave out a group with nothing to show.
- Name completion, the parameter CSV, the design table and the lists in the sweep, size and web page dialogs use the same order. A [part script](topic:scripts-and-cli) does not carry groups.

## Groups inside groups

A group can sit inside another group, up to three levels, such as **Frame › Legs › Feet**. This is for order and for finding a name. A parameter's name stays unique in the part, and nesting changes no name unless [Names carry their group](topic:parameters#names-carry-their-group) is on. Nesting is in the lab build (0.16); nothing changes until you put a group inside another.

1. On a group's line, open the list **Put inside…** and pick the group it should go into. Groups that would make a loop, or go past three levels, are not listed. The groups are named by their path.
2. The groups are shown as an indented tree, and the parameters of a group under its line. To bring a group back to the top, click the **Take out** button on its line.
3. Fold a group and everything in it is hidden: the line says how many parameters it holds, those of the groups inside it too.

The arrows on a group's line move it among the groups at its level. Deleting a group moves the groups inside it up one level and keeps every parameter. Each change is one step for {{key:Mod+Z}}. An older PartCraft shows the groups of such a part in a flat list, with every parameter in its own group.

### Name completion by group

When you type a name in a number box, each parameter in a group shows the group's path in small letters after its name, and a line such as **Legs (group, 3)** follows the parameters. Move to that line and press {{key:Tab}} (or click it): nothing is written into the box, and the list shows the parameters of that group and the groups inside it. Typing narrows them, **‹ All parameters** goes back, and {{key:Esc}} ends it. Pick a parameter and its name is written, as always.

Groups are saved with the part and do not change what is built. An older PartCraft opens the part and lists the parameters ungrouped; a part it saves again no longer has the groups.

## Names carry their group

With this switch on, a parameter in a group is named for it: **width** in **frame** is **frame_width**, and in **frame › door** it is **frame_door_width**. So two groups can each have a width, and typing **frame_** lists what belongs to the frame. It is off for every part until you turn it on. It is in the lab build (0.16).

1. In the {{ui:Parameters}} tab, under the table, tick {{ui:Names carry their group}}. It is there once the part has a group.
2. The box lists every name that will change. Click {{ui:Turn on}}. Formulas, linked sizes, conditions, rules, configurations, pattern values, picture parameters, notes, drawing columns, {param:name} on drawings and worked-out properties follow. {{key:Mod+Z}} takes it all back in one step.

While it is on:

- Moving a parameter to another group, renaming a group, putting a group inside another and deleting a group rename the parameters concerned, in the same step. A parameter moved to **Main** loses the group part of its name.
- A parameter made or renamed inside a group gets the group added to the name you type.
- A change that would give two parameters one name, a name longer than 40 characters or a reserved word is refused, and nothing changes.
- A name that already starts with its group's is left as it is. In the name, each group's name keeps its capitals; accents are dropped, and spaces and other characters a name cannot have become **_**.

Turning the switch off leaves every name as it is now.

Scripts that read a parameter by name, a saved design study or sweep, other files (a shared parameter file, an assembly) and anything outside the part are not rewritten. The app names the scripts to check.

## Find a parameter

Type in the search box above the table (the one labeled **Search parameters**) to keep only the parameters whose name, formula, note, source text or group name holds every word you typed. Words are not case sensitive, and a word may be part of a name: `wal` finds `wall`. A group that holds a match is shown open, even if you folded it; its saved fold state is not changed. A line under the box says how many are shown, such as "2 of 30 shown", or "Nothing matches". Press {{key:Esc}} in the box to clear it.

The panel has two tabs at its head, **Your parameters** and **Model sizes**. The search box works on both: it filters the tab that is open, and while it holds text each tab's name carries its number of matches, such as "Model sizes (3)", so you see what the other tab has.

- The search works together with {{ui:Guesses only}} and {{ui:Favorites only}}: a row must pass all that are on.
- The text is kept in this window only. It is not saved with the part, and typing in it is no undo step.
- A group's line has a small **+** button, **Add a parameter to** the group's name: it adds a parameter in that group and puts the cursor in its name box. One {{key:Mod+Z}} takes it out.

## Every size of the part in one list

The **Model sizes** tab lists every size of every feature in the order of the history: depths, diameters, radii, counts, spacings and each sketch dimension. It is only worked out while the tab is open or a search is on.

1. Click the {{ui:Model sizes}} tab, or the {{ui:Model sizes}} button under the table of your parameters. Each feature is a heading; click its name to select it in the history. A suppressed feature, or one after the rollback bar, is grayed and says so.
2. Type a number in a size's box and press {{key:Enter}}. The part is rebuilt as one step, so {{key:Mod+Z}} puts it back. A value the feature does not allow is not made, and the status line says why. If a sketch cannot be solved with the new number, it keeps its old numbers and the status line says which.
3. Type `=wall*2` to link the size to a parameter, as in the Properties boxes. A linked box shows the **ƒ** button: click it to unlink, and the parameter's **Used by** line names the feature. A size that rests on a guessed parameter carries the guess mark.
4. The search box at the top of the tab narrows this list: `depth` keeps the depth rows under their features, and a feature's name keeps all of its sizes.

At most 300 rows are drawn; a line under them says how many more there are. Type in the search box to narrow the list. The boxes show the part's own unit, such as inches. The assembly's parameters are a separate panel and do not have this list.

To put the tabs in the other order, drag one onto the other, or go to a tab with the keyboard and press {{key:Alt+Left}} or {{key:Alt+Right}}. The arrow keys alone move between the tabs. This browser remembers the order and the tab you left open; neither is saved in the part.

## Where a size came from

A size you measured and a size you made up look the same in a table. Under each parameter, the **Source** list records which is which: **Measured**, **From a drawing**, **From a data sheet** or **Guess**. The box beside it takes a few words, such as `caliper, 3 May` or `sheet 3, rev B`. Each change is one step: {{key:Mod+Z}} undoes it.

- A **guess** is marked: its row is tinted and carries the word **guess**. The same mark appears on every feature field, equation and parameter that is worked out from it, also through other parameters; point at it to see which sizes are guessed.
- While a part has guesses, the Problems list says how many and names them. Click the line to go to the row. It is a note: the part still builds and exports.
- Tick {{ui:Guesses only}} to see just the sizes still to be measured.
- When the value of a measured, drawing or data sheet parameter changes, a line under it asks **Does the source still hold?** {{ui:Keep}} leaves the record, {{ui:Clear}} removes it. The question is not saved with the part.

A source that is not a guess also takes a **Link**, a **Page** and a **Quote** (a few hundred characters of what the document says), in a line under the Source line. A link is kept only when it is an `http` or `https` address or a plain file name; it is shown as text and never run. An address has {{ui:Open}} beside it, which opens it in a new tab. A file name is a note for you: PartCraft does not open it.

**Precise mode** is a switch at the top of the Variables list, saved with the part. While it is on, a parameter with no source, or marked a guess, cannot get a new value: typing it in the table, in its Value box or through an assistant is refused with a sentence, until you give it a source (or set the source in the same edit). A new parameter is let in and appears in Problems until it has a source. Problems lists the unsourced sizes as a warning, with a button to each row. Exports go on, and the status line says how many sizes have no source: parameters, and numbers typed straight into a feature or sketch. Those are counted, never refused. A formula takes its source from its own row, not from the sizes it refers to. Turn the switch off and values change freely again.

Sources are saved with the part, written into its script as `#@source` and `#@sourceref` comment lines (and `#@precise`) and into a [design table](topic:design-tables) as extra columns: `source`, `source note`, `source link`, `source page` and `source quote`. A table without the last three reads as before. An older PartCraft opens the part and the script but does not show the sources, and a part it saves again no longer has them.

Sources belong to parameters. A number typed straight into a feature or a sketch dimension has none: make it a parameter first.

**The Measured source and a parameter that is measured on the part are different things.** {{ui:Measured}} in the Source list is your own record that you took a size with a caliper or a rule; the number stays what you typed. A parameter [made from Measure](topic:measure) with {{ui:Make parameter}} is read off the model itself after every rebuild, is marked {{ui:measured on the part}} and cannot be typed over.

## Link a number to a parameter

1. Click a feature in the history, for example "Extrude1". Its settings show on the {{ui:Properties}} tab.
2. In a number box, such as **Depth (mm)**, type `=` and an expression: `=thick` or `=width / 4`.
3. Press {{key:Enter}}.

The box now shows the result, and an **ƒ** button appears next to its label. Point at it to see the equation. Sketch dimensions work the same way, both in the **Sketch dimensions** list of a feature and in the dimension box of an open sketch (double-click a dimension, type `=width`, press {{key:Enter}}).

Numbers you can link: extrude depth, revolve angle, hole diameter, depth and counterbore sizes, pattern count, spacing and angle, fillet radius, chamfer distance, shell wall thickness, every sketch dimension, and the sizes of the newer features (second depth, taper, the twist of an extrude or a sweep, countersink, reference plane distance, draft angle and others).

## Change a parameter

On the {{ui:Parameters}} tab, type a new value or expression in the **Expression** column and press {{key:Enter}}. Everything linked to it changes and the part rebuilds, as one step: {{key:Mod+Z}} undoes it.

To change a number from the other end, see [Equations both ways](topic:equations-two-way).

To give other people a few values to change, with tick boxes and pictures, make a [parameter form](topic:param-form).

## Drag a value: sliders, steps and nozzle stops

A parameter with a plain number can be dragged instead of typed.

1. On the {{ui:Parameters}} tab, click {{ui:Slider}} on the line under the parameter.
2. Type the {{ui:Lowest}} and {{ui:Highest}} value.
3. Under {{ui:Stops}} pick **Every step** (and type the step), **These values** (up to 50 numbers separated by spaces) or **Nozzle widths**.
4. Click {{ui:Set slider}}.

The slider appears under the parameter. Drag it and the part rebuilds as you go; let go and that is one step, so {{key:Mod+Z}} goes back to the value before the drag. With the keyboard, the arrow keys move one stop and each press is a step; {{key:Home}} and {{key:End}} go to the first and last stop. On a part that takes more than about half a second to build, it is rebuilt only when you let go, and a note under the slider says so.

**Nozzle widths** suit 3D printing: the stops are whole multiples of the nozzle width, marked **1 ×**, **2 ×** and so on, so a wall is always a whole number of printed lines. Type the **Nozzle width (mm)** under the slider (0.4 to start; 0.1 to 2). It belongs to the part. **Changing it moves every value that has nozzle stops to its nearest stop**; the status bar says which values moved, and one {{key:Mod+Z}} puts the width and the values back.

You can still type any value in the **Value** box, also one between stops or outside the range: the slider then shows the nearest stop faded. A parameter worked out by a formula has no slider; make it a plain number again and its slider is back. Click {{ui:Slider}} again to change it or {{ui:Remove slider}}.

A step has to be small enough to matter and large enough to count: one that would give more than 10,000 positions is refused. Values in a list have to lie between the lowest and the highest. These sliders are for working on the part; a page you [save as a web page with sliders](topic:save-as-web-page) has its own, set in its own window.

Sliders and the nozzle width are saved with the part and in its script (`#@slider` and `#@nozzle` comment lines). An older PartCraft opens the part without them, and a part it saves again no longer has them.

## Scale or keep a size

The **Scale** column marks each length as **Scales** or **Keeps**. It matters when you [add sizes by a factor](topic:design-tables): a parameter that scales is multiplied, one that keeps its value is copied. Angles, counts and numbers with no length unit always keep their value; point at the mark to read why.

## See where a parameter is used

Under each parameter on the {{ui:Parameters}} tab, a line says what uses it:

- the numbers it drives, such as **Extrude1 depth** or **Sketch1 D2 (distance)**. Click one to select its feature and show its properties;
- the numbers it drives **through** other parameters, such as **Hole1 diameter (through h, d)** when `d = h + 2` and `h = w / 2`;
- the **parameters** whose expressions use it, the **Build when** conditions that name it, the **configurations** that set it, and the **scripts** that read it, script steps in the history too (see [Write and run scripts](topic:craftscript));
- the **QR codes** and **braille** whose text writes it in braces, such as `{serial}`.

Also listed: how many configuration rules read or set it, how many **expectations** name it, the placed **components** given it, **a calc sheet** that reads or sets it, **a drawing** that writes it (any of the part's drawings), the worked-out **properties** and **picture parameters** that name it, the **design study** or last **parameter sweep** that steps it, and the **parameter form**, **web page** sliders or **ordering code** that keep its name.

"Not used yet." means nothing uses it: you can delete it without asking.

Where configurations are listed, the same is shown in short beside each parameter: see [See what each parameter drives](topic:design-tables#see-what-each-parameter-drives).

## Find and delete the parameters nothing uses

In the lab build, when some parameters are not used, a line above the table says how many, with two buttons:

- {{ui:Show only these}} lists only those parameters. Groups with nothing to show are left out, and the search box works inside the list. Press it again to see everything; it is off each time you open the tab.
- {{ui:Delete unused…}} asks first, and names what will be deleted. If another parameter is used only by these, the question says so: it will be listed as unused afterwards. One {{ui:Undo}} brings them all back.

A parameter that is measured on the part, is also a name in the shared parameter file, or has a note on it may be wanted although nothing uses it. It is not counted; the question lists it under its own heading with the box clear, and it is deleted only if you tick it.

## Unlink, rename, delete

- **Unlink a number:** click its **ƒ** button, or {{ui:Unlink}} in the **Equations** list. It keeps its current value and no parameter changes it any more.
- **Rename a parameter:** type a new name in its **Name** box. Every expression that uses it is rewritten.
- **Delete a parameter:** click × on its row. If something uses it, PartCraft asks whether to write its current value into those expressions first.
- **Deleting a feature** drops the equations of its numbers; the status bar says which.

:::note
Parameters are saved in the `.partcraft.json` file (as file version 3; a part with a shared file or a **Build when** condition is version 30). A part without parameters is saved exactly as before.
:::

## Save and read a list

Saving and reading a list, a shared file, favorites and **Build when** are new in 0.14 and are in the lab.

Under the table, {{ui:Export…}} saves the parameters as a CSV file a spreadsheet opens, with one header row:

`name,value or formula,unit,note,source`

Formulas are written as you typed them. A plain number with a unit is split in two (`2` and `in`). The source is `measured`, `drawing`, `datasheet` or `guess`, with your words after a colon. A formula that starts with `-` or `+` gets a leading `'` so a spreadsheet does not calculate it; PartCraft takes it off again.

{{ui:Import…}} reads the same file back; a file with only `name,value` columns works too. Before anything changes, a report lists what would be **added**, what would **change** (the old and the new value), what is the **same**, and the lines that cannot be read, with the reason for each: a bad or reserved name, a formula error, a name that is not there, or more than 500 parameters. {{ui:Apply}} makes the changes as one step, so one {{key:Mod+Z}} takes them all back. Import never deletes a parameter.

A file separated by semicolons or tabs is read too. A file may be up to 1 MB and 10,000 lines.

## A shared file

Keep the sizes of a project in one CSV file and let every part take them from there. To try it with two plates, see [Try it: one size list for two plates](topic:try-shared-parameters).

1. Make the file, for example with {{ui:Export…}} from one part.
2. In each part, click {{ui:Link a file…}} and pick it.

The file's parameters appear at the top of the table with a link mark. They are read-only here, and any formula can use them: type `=width/2` in a dimension box. A copy of the values is kept in the part, so the part opens and builds without the file. A formula in a shared file can only use names from that file; lines that name anything else are listed and left out.

If the part has its own parameter with the same name, **yours wins**, and a line above the table says so.

- {{ui:Update}} reads the file again and rebuilds, as one step. The desktop app reads it from where it was; a browser that can keep hold of a file does the same after asking you, and otherwise you pick the file again.
- When PartCraft can read the file and it differs from the copy in the part, a line says **The shared file changed**.
- {{ui:Unlink file}} turns the shared parameters into parameters of this part.

Each part updates when you click its own {{ui:Update}}, or by itself with [Follow the file](topic:parameters#follow-the-file-in-a-part). Where the file is on your computer is remembered on this device only, not in the part. In an assembly, the parts that link the same file are updated together: see [Update all the parts that link one file](topic:build-assembly). An assembly can also link a file of its own, for joint offsets, angles and pattern counts, and can follow a file as it changes: see [A parameter file linked to the assembly](topic:build-assembly#a-parameter-file-linked-to-the-assembly).

### Follow the file in a part

Follow the file is in the lab build (0.15). Tick **Follow the file** under the file's line and you do not have to click {{ui:Update}}:

- While the part is open, PartCraft looks at the file every two seconds, and again when the window comes to the front. So a change saved in a spreadsheet is picked up.
- A changed file is read and the part rebuilt, as one step. The status line names the values that changed and any lines that could not be read. {{key:Mod+Z}} takes it back, and the same version of the file is not taken again.
- It waits while you are in a sketch, picking faces or edges, typing in a box, dragging, or answering a dialog, and in the drawing.
- The tick is saved in the part. After a reload the browser may need one click on {{ui:Update}} to allow reading the file again; until then a line says the file is not at hand. A browser that cannot keep hold of a file cannot follow it: use {{ui:Update}}.
- While you edit a part from inside an assembly there is no tick there: use the one in the assembly's **Shared parameters** block.

## Favorites

Click the star on a parameter to mark it, and tick {{ui:Favorites only}} to see just the marked ones. Favorites come first in name completion. The mark is saved with the part, not in the CSV file or in a part script.

## Build a feature only when

Select a feature in the history and type a condition in {{ui:Build when}} on the {{ui:Properties}} tab, for example `holes > 0`. Empty means always.

- When the condition is false (comes to 0), the feature is skipped exactly as if it were suppressed: features that need it are not built either. Its row is dimmed and carries a mark. When the condition is true again, it comes back.
- Use `<`, `<=`, `>`, `>=`, `==`, `!=`, `and`, `or` and `not`.
- An equation driving a number of a skipped feature is left alone, so a pattern count linked to `holes` raises no error while `holes` is 0.
- If the condition cannot be worked out (a name that does not exist), the feature is built and a warning says why.
- The **Used by** line of each parameter in the condition names it.

A part script keeps conditions, and writes the parameters of a shared file as its own.

## Picture parameters

A picture parameter holds one or more named SVG drawings, one of them chosen. An Emboss, a cut or a sketch can take its artwork from it, so one choice in the table swaps the logo everywhere it is used. In the lab build (0.15).

### Add one

1. On the {{ui:Parameters}} tab, under the table, type a name such as `logo` in the **picture name** box and click {{ui:Add picture…}}. Pick an SVG file.
2. Click {{ui:Add drawing}} on its row to put another drawing in. The drawing you add becomes the one chosen.
3. Pick the drawing in the list on the row. The small picture beside it shows what is chosen. Each change is one step: {{key:Mod+Z}} undoes it.

The line under the row lists the drawings (× removes one; the last one goes with the parameter) and where the parameter is used. To rename the parameter, type a new name in its name box; the features and sketches that use it follow. × on the row deletes it, but not while something uses it. The drawings are kept inside the part file, so it opens with them on another computer.

### Use it on an Emboss or a cut

1. Draw a sketch with a closed shape where the artwork goes, usually a rectangle, and make an {{ui:Emboss}} or a cut ({{ui:Extrude}}) from it as usual.
2. In the feature's {{ui:Properties}}, set {{ui:Source}} to **Picture: logo**.

The drawing is fitted into the box around the sketch's shapes: centered, as large as fits, with its proportions kept. The rectangle itself is not built. Set **Source** back to **The sketch's own shapes** to get it back. A drawing for an Emboss or a cut needs closed shapes; a line that has no fill counts with its line width. Text in a drawing is not read, so turn it into paths first.

### Put it into a sketch

While a sketch is open, the {{ui:Properties}} tab has a **Picture parameter** block: choose the parameter, click {{ui:Insert its drawing}} and click in the sketch, as with {{ui:SVG, PDF, EPS or STEP curves}} (you can type a width, turn and mirror it). The curves stay linked: when another drawing is chosen they are replaced in the same place, fitted into the same box. Changes you made to those curves, and their relations, are replaced with them. {{ui:Keep the curves, stop following}} ends the link.

### Let a condition choose

Type a formula in the {{ui:Follows}} box that gives the number of the drawing, 1 for the first: `if(width > 60, 2, 1)`. The part then follows your number parameters, also when a configuration changes them. Empty the box to choose by hand again. A formula that does not give a whole number in range says so, and features that use the parameter are not built until it does.

### Sweep the drawings

In {{ui:Sweep…}} a picture parameter with two or more drawings can be picked like a number parameter: every drawing is built and gets its own row and picture. {{ui:Apply}} chooses that drawing. A [configuration](topic:design-tables) holds numbers only, so {{ui:Save as configuration}} is off for such rows; use a Follows formula to tie a drawing to a configuration.

A picture parameter is not a number: a formula that names it is refused. A [part script](topic:scripts-and-cli) does not carry picture parameters. A part can have up to 20 picture parameters with 30 drawings each. A drawing can be up to 2 MB and 4,000 curves, and all drawings of a part 12 MB. A part with a picture parameter needs this version or a later one.

## Words and choices

A parameter does not have to be a number. {{ui:Add parameter}} has a **Kind** list: **number**, **word** or **choice**. Words and choices are in the lab build (0.16).

- A **word** is a piece of text, up to 200 characters, such as `ACME`. Its row shows a text box instead of a formula: type the word and press {{key:Enter}} (leaving the box does the same), or press {{key:Esc}} to keep the old one.
- A **choice** is one entry picked from a list. Type the entries one per line (1 to 50, each up to 60 characters, none twice). The row shows a picker; under it, {{ui:Choices}} lets you change the list. The first entry is chosen to begin with.
- The **Kind** list on a parameter's source line is offered while nothing uses the parameter.

To use one, open a sketch, select a text, and under **Words follow** or **Font follows** pick the parameter. The text then follows it: type `BOLT 7` in the word's box and the engraving reads BOLT 7 after one rebuild, and {{key:Mod+Z}} gives `ACME` back in one step. A **Font** can follow a choice whose every entry is one of the fonts of the app (sans, serif, mono and the others in the font list, in capitals or not); another entry is refused when you link, and the message names the fonts. When you add a word or a choice, the status line says where to pick it, and names **Font follows** only for a choice of fonts. A text set in a font from your computer keeps it until you link its Font, and then asks first. The ƒ mark beside the link unlinks it; the text keeps what it says.

- Words and choices are not numbers: a formula that uses one, such as `label * 2`, or `=label` in a number box, is refused. They have no slider, are not solved backward and are left out of a sweep.
- Each configuration keeps its own words and choices; applying one changes the engraving.
- The search box finds a word by its value and a choice by its current choice or any entry.
- The part script writes a word as `param label = 0` with a `#@word` line and each link as a `#@textlink` line, so an older version opens the part with a plain 0 and the text as it was last made.
- A connected assistant can set a word or a choice by its name; a value that is not allowed is refused in words.
- Not tested: words in a language that needs shaping, a text in a part's sketch block, and a word set at the same moment from two links.

## Arrange groups by dragging

Drag a group by the grip at the left of its heading and drop it on another heading of the same level: it takes that place, the fold state of every group stays, and {{key:Mod+Z}} puts it back in one step. A line shows where it will land. The up and down arrows on the heading do the same and stay the way to do it with the keyboard; on a touch screen use them too. Dragging a parameter into a group works as before; a parameter cannot be dropped as a group. Dragging a heading onto another level does nothing: use {{ui:Inside}}.

## Expressions

| Write | Means |
|---|---|
| `120`, `12.5`, `1e3` | a number (millimeters, or degrees for an angle) |
| `2in`, `1ft`, `3"`, `1.5cm`, `0.2m` | a length in other units, turned into millimeters |
| `1 1/2in`, `width + 1/2in`, `3' 6"` | a mixed number, a fraction or feet and inches, read as one length; see [the part unit](topic:part-units#in-equations-and-parameters) |
| `30deg`, `0.5rad` | an angle, turned into degrees |
| `+ - * / %` and `^` | arithmetic; `^` is a power, `-2^2` is −4 |
| `sin cos tan asin acos atan atan2` | trigonometry in degrees |
| `sqrt pow exp ln log abs sign` | other functions |
| `ceil floor int round(x, digits) min max` | rounding and limits |
| `if(test, a, b)` with `< <= > >= == !=` | a choice: `if(bolt >= 16, 6, 8)` |
| `and`, `or`, `not` | join comparisons, each giving 1 (true) or 0: `finish == 2 and len > 1000`; used by [rules](topic:design-tables) |
| `pi` | 3.14159… |

Names are case sensitive: `Width` and `width` are two parameters.

## State what the part must meet

Under the equations, the **Expectations** list holds conditions on the built part: a size, the volume, the area, the mass, the thinnest wall, or the number of separate pieces. Pick the measurement and a comparison (`<`, `<=`, `>`, `>=`, `=` or `between`), type a number or an expression of your parameters (`width + 20`), and choose Add.

After every rebuild each line shows a tick with the measured value, or, when it is not met, what was expected and what the part gives: "Expected size x <= 120, it is 150". A part that misses an expectation still builds; the miss also shows in the Problems list, and the command line `check` reports it as an error.

- Sizes, wall and volume are in millimeters, area in square millimeters, mass in grams. Mass needs a material with a density; without one the line says "not measured", which is neither a failure nor a tick.
- Wall is the thinnest wall found by rays across the solid, so a solid block gives its smallest size. On a large part it can take a moment to measure; it is measured only when an expectation asks for it.
- `=` allows a difference of one millionth of the number unless you give a tolerance in the script (`within 0.5`).
- With the rollback bar above the end, the expectations are checked on the part as built to the bar, and the list says so.
- Expectations are saved in the part and in its script (`expect` lines, see [Scripts and the command line](topic:scripts-and-cli)).

## Name completion

Every box that takes an expression suggests names as you type: the **Expression** column and the new-parameter box, the equation boxes, the number boxes of the feature panels and the sketch dimension box. Type a few letters of a name and a list opens under the box with the parameters (and their values), functions and `pi` that match. The letters only have to appear in order: `bw` finds `bolt_width`, `cd` finds `cutDepth`. Names that start with your letters, or whose word starts match, come first.

- {{key:Down}} and {{key:Up}} move through the list (the first {{key:Down}} opens it again after {{key:Esc}}); {{key:Ctrl}}+{{key:Space}} lists all names.
- {{key:Tab}} takes the best match, or the one you moved to. {{key:Enter}} takes a match only after you moved to it with the arrows; otherwise {{key:Enter}} sets what you typed, as always.
- {{key:Esc}} closes the list and leaves the box as it is; click a name to take it. A function is inserted with its opening bracket.
- Numbers never open the list: `12.5`, `1e3` and `2in` are left alone. The parameter whose own expression you are editing is not offered, so it cannot be made to use itself.

### A name that is not a parameter yet

In a size box (a number box of a feature, or a sketch dimension) you can type a name before the parameter exists; this is in the lab build (0.15). Click an extrusion, type `height` in **Depth (mm)** and press {{key:Enter}}: under the box you read **There is no parameter called height. Create it?** Click {{ui:Create}}, or press {{key:Enter}} again while the button has the focus. PartCraft adds the parameter with the value the box had (`10mm`, or `30deg` in an angle box) and gives the box your expression. Parameter and box are one step: {{key:Mod+Z}} takes both back.

- With several new names, as in `2 * wall + gap`, you are asked about each in turn. Nothing is created until the last one is accepted; {{ui:Cancel}}, {{key:Esc}} or a click elsewhere leaves the part as it was, and the status line names what was not created.
- `width = 40` creates `width` with the value 40 and links the box to it.
- The name list under the box has **Create height** as its last entry. Click it, or move to it with the arrows and press {{key:Enter}}.
- A function, `pi`, a unit or a name the Parameters tab would refuse is never offered. New parameters get the same value in every configuration.

Completion offers the names an expression can use: parameters, functions and `pi`. An expression cannot read a feature's size or a measurement directly, so those are not listed; give the size a parameter and use that, or click its dimension (below).

## Click a dimension to use its size

This is in the lab build. While the value box of a dimension or of a feature size is open, the line under it says **Click a dimension to use its size here.** Click another dimension and a parameter name goes into the box, at the cursor, so one size follows the other. You can go on typing: `*2` after the name gives twice the size.

- **In a sketch**, double-click a dimension, then click another dimension of the same sketch.
- **In the right panel**, click into a size box of a feature, for example **Depth (mm)**. The dimensions of the feature's sketch appear in the view, whether or not **Show sizes on click** is on. Tick **Sizes of all sketches** under the box to see the other sketches of the part too.
- A box that holds only a number gives way to the name. Otherwise the name replaces what you selected.
- Nothing changes until you accept the box ({{key:Enter}} or leaving it). Then a parameter named after the sketch and the dimension, such as `Sketch1_width`, takes the size the dimension has now, and both sizes read it. It is one step: {{key:Mod+Z}} takes it all back. {{key:Esc}} makes nothing. Rename the parameter in the Parameters tab if you like.
- A dimension that already reads a parameter just gives that name. A dimension with a formula such as `w/2` hands the formula to the new parameter and reads its name.
- A reference dimension, a dimension of a linked file, the dimension the box itself sets, and an angle for a length box (or the reverse) are refused, and the status bar says why.
- Boxes that take no parameters show no line and do not take clicks this way.

To try a range of values and compare the results, see [Sweep a parameter and compare the variants](topic:parameter-sweep).

See also [Configurations and design tables](topic:design-tables) and [Scripts and the command line](topic:scripts-and-cli).
