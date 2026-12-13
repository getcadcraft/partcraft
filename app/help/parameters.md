---
title: Drive a part with parameters
summary: Name the sizes that matter (width, thickness, bolt size), link any feature number or sketch dimension to them with =, and change the whole part from one table.
section: tasks
order: 102
keywords: parameters, export parameters, import parameters, parameter CSV, shared parameter file, link a file, favorite parameters, build when, condition, suppress by condition, slider, drag a value, step, stops, nozzle, nozzle width, line width, where a size came from, source, measured, data sheet, guess, guesses, where used, used by, global variables, variables, equations, design intent, driving dimensions, link, expression, formula, name a dimension, linked values
---

A parameter is a named number, such as `width = 120` or `margin = bolt * 1.5`. Link a depth, a hole diameter, a pattern count or a sketch dimension to it, and changing the parameter changes all of them in one step. This is how you keep design intent in the part instead of in your head.

In a part set to inches (see [Show and type sizes in inches or millimeters](topic:part-units)), the value column of a length parameter reads in inches; an equation such as `2in` stays as typed.

## Add parameters

1. In the right panel, click the {{ui:Parameters}} tab.
2. Under **Variables**, type a name in the "name" box, for example `width`.
3. Type its value in the next box, for example `120`, and press {{key:Enter}} (or click {{ui:Add}}).

A value can be a number or an expression of other parameters: `bolt * 1.5`, `width / 2 - 10`, `if(width > 100, 6, 4)`. The **Value** column shows what it works out to. A name starts with a letter or `_` and has only letters, digits and `_`; names of functions and units (`sin`, `mm`, `pi`) are refused, and so is a loop such as `a = b` with `b = a`.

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

## Link a number to a parameter

1. Click a feature in the history, for example "Extrude1". Its settings show on the {{ui:Properties}} tab.
2. In a number box, such as **Depth (mm)**, type `=` and an expression: `=thick` or `=width / 4`.
3. Press {{key:Enter}}.

The box now shows the result, and an **ƒ** button appears next to its label. Point at it to see the equation. Sketch dimensions work the same way, both in the **Sketch dimensions** list of a feature and in the dimension box of an open sketch (double-click a dimension, type `=width`, press {{key:Enter}}).

Numbers you can link: extrude depth, revolve angle, hole diameter, depth and counterbore sizes, pattern count, spacing and angle, fillet radius, chamfer distance, shell wall thickness, every sketch dimension, and the sizes of the newer features (second depth, taper, the twist of an extrude or a sweep, countersink, reference plane distance, draft angle and others).

## Change a parameter

On the {{ui:Parameters}} tab, type a new value or expression in the **Expression** column and press {{key:Enter}}. Everything linked to it changes and the part rebuilds, as one step: {{key:Mod+Z}} undoes it.

To change a number from the other end, see [Equations both ways](topic:equations-two-way).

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
- the **parameters** whose expressions use it, the **Build when** conditions that name it, the **configurations** that set it, and the **scripts** that read it (see [Write and run scripts](topic:craftscript)).

"Not used yet." means nothing uses it: you can delete it without asking.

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

Each part updates when you click its own {{ui:Update}}. Where the file is on your computer is remembered on this device only, not in the part. In an assembly, the parts that link the same file are updated together: see [Update all the parts that link one file](topic:build-assembly). Assemblies have no parameters of their own yet, so a file is linked in parts.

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

## Expressions

| Write | Means |
|---|---|
| `120`, `12.5`, `1e3` | a number (millimeters, or degrees for an angle) |
| `2in`, `1ft`, `3"`, `1.5cm`, `0.2m` | a length in other units, turned into millimeters |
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

Completion offers the names an expression can use: parameters, functions and `pi`. An expression cannot read a feature's size or a measurement, so those are not listed; give the size a parameter and use that.

To try a range of values and compare the results, see [Sweep a parameter and compare the variants](topic:parameter-sweep).

See also [Configurations and design tables](topic:design-tables) and [Scripts and the command line](topic:scripts-and-cli).
