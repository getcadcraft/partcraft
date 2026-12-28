---
title: Configurations and design tables
summary: Keep several sizes and versions of one part as named configurations saved in the part file, with features turned on or off in each, switch between them with one click, bring them in or out as a CSV design table, or build them all from the command line.
section: tasks
order: 106
keywords: scaled size, add scaled size, scale factor, scales, keeps, scale a part, size by a factor, family of sizes, rules, allowed values, not offered, refuse, combination, design table, configurations, configuration, sizes, family of parts, csv, spreadsheet, variants, table driven, part family, suppress, suppressed, turn off a feature, options, with or without, configurator
---

A **configuration** is one size of the part: a named set of values for its parameters. The part keeps its configurations in its own file, so they travel with it. A **design table** is the same thing as a CSV file, one row per configuration.

Configurations set **parameters**, so add those first (see [Drive a part with parameters](topic:parameters)). A configuration stores the parameters that are plain numbers; parameters worked out from others (such as `area = w * d`) follow on their own.

## Save a configuration

1. On the {{ui:Parameters}} tab, set the parameters for one size of the part.
2. Under **Configurations**, type a name (for example `Large`) and press {{ui:Save current values}} or {{key:Enter}}.

The new configuration is marked **active**. Change a parameter afterwards and it says **active, changed since**, so you know the part no longer matches it.

## Switch, update, rename, delete

- {{ui:Apply}} sets the parameters to that configuration's values and rebuilds the part.
- {{ui:Update}} saves the current values into that configuration.
- To rename one, type the new name in its box and press {{key:Enter}}.
- {{ui:Delete}} removes the configuration. The parameters keep their values.

Each of these is one step: {{key:Mod+Z}} goes back. If you rename a parameter, every configuration follows the new name; if you delete one, it drops out of them.

## See what each parameter drives

In the lab build. A name such as `d` or `D1_Sketch1` does not say what it changes, so each value in the list under **Configurations** knows its feature and input.

- Put the pointer on a value to read it, for example **Extrude1 depth**.
- Tick {{ui:Show what each drives}} above the list to write it under each name. The tick is kept on your computer.
- **Hole1 diameter +1 more** means the parameter drives one more input; the pointer shows them all. The first one named is the earliest in the history.
- **feeds w, d** means it drives nothing itself and other parameters are worked out from it. **not used** means nothing does either. **used elsewhere** means only a script, a rule, a drawing or a property names it: see [where a parameter is used](topic:parameters#see-where-a-parameter-is-used).

The same words stand beside each parameter in the preview of {{ui:Add scaled size…}} and in the parameter sweep. A renamed feature shows its new name at once, and nothing extra is saved in the part.

On a drawing, select a configuration table and tick {{ui:Second header line: what each drives}}: each parameter column gets the words under its name, in smaller text, also in the PDF and DXF. It is off to start, and the choice is saved with the table. CSV export and import of configurations are not changed.

## Turn features on and off in a configuration

A configuration also keeps which features are turned off, so one part can have versions **with** and **without** something: mounting holes, a chamfer, a boss.

1. Turn the feature off: click it in the history, then {{ui:Suppress}} in {{ui:Properties}}.
2. Save the configuration as usual, for example `No holes`. Its row lists what it turns off.
3. Turn the feature back on ({{ui:Unsuppress}}) and save another configuration, for example `With holes`.

Once any configuration turns a feature off, applying a configuration turns its features off and **every other feature on**, together with its parameter values, in one step. A configuration saved before features were turned off in any of them counts as "everything on". {{ui:Update}} saves the features as they are now, with the values.

A part whose configurations turn features off is saved as a newer file version: an older PartCraft says the file is from a newer version instead of opening it without them.

:::note
The CSV design table carries parameter values and their sources, not features. Importing a table over a configuration changes its values and keeps the features it turns off; the command line's `--table` builds the values only.
:::

The part file is saved with the configurations and with whichever one was active. The part opens with the values it was saved with.

## Paste rows from a spreadsheet

Copy cells in a spreadsheet, with `name` and parameter names in the first row and one configuration in each row under it. Then press {{ui:Paste}} under **Configurations**, or click the list of configurations and press {{key:Mod+V}}.

- A name that is already a configuration is updated, after a question; new names are added.
- An empty cell keeps what that configuration had.
- A column that is not a parameter of the part, or one worked out by a formula, is refused by name and nothing is pasted.
- Numbers use a point for decimals (`6.6`), as in a CSV design table.
- One paste is one step: {{key:Mod+Z}} goes back.

If the browser does not let the page read the clipboard, {{ui:Paste}} opens a box to paste the cells into.

### Rows are tried when they come in

Rows from a pasted table, a CSV file, {{ui:Add scaled size…}} or the Parameter sweep come in whole. A moment after, each new row is built off to the side with its own sizes and its own list of turned-off features, one after the other, while you go on working. A row that does not build gets a mark under it: "Does not build:" and the feature that fails with its reason, and the status line counts them, for example "1 of 3 rows does not build: B: Fillet 1, the radius is too large". The mark is a note, not a refusal, and it is not saved in the file. Only the first 40 new rows are tried at once; {{ui:Check all}} does the rest.

{{ui:Save}} under **Configurations** does the same for the sizes the part has now: when the part does not build at them, a question names the feature and the reason, with {{ui:Save anyway}} and {{ui:Cancel}}. {{ui:Update}} on a row asks in the same way.

### Which rows have been tried {#not-tried}

*In the lab, 0.16.*

A row marked **not tried** has not been built since something that affects it changed. A line above the table counts those rows and has a {{ui:Check all}} button that builds every row. After you open a part every row is not tried.

A row counts as tried once it has been built by any of these: rows coming in as above, {{ui:Save}}, {{ui:Update}}, {{ui:Apply}}, {{ui:Preview}}, {{ui:Check all}}, {{ui:Variant pack}}, or the assistant saving it. Applying another row and coming back leaves the marks as they are. Changing a size the rows share marks them all; changing one row's own values marks only that row. Renaming a row or the part marks nothing. A row that was tried and failed shows "Does not build" until something that affects it changes. None of this is saved in the file.

## Configurations in an assembly and on a drawing

- An assembly can place one part in several of its configurations side by side: see [Build an assembly](topic:build-assembly).
- An assembly can have a table of its own: which parts are in, which configuration each part uses, and joint values, one row each. See [Build an assembly](topic:build-assembly).
- A drawing of the part can list them: choose {{ui:Table}}, and under **Table of** pick **The part’s configurations**, then tick the parameters to show. The table has a row for each configuration; the one the sheet shows is marked with » and a heavy frame (none is marked while the part's sizes match no configuration). It follows the part, moves like any table and is in the PDF, SVG, DXF and DWG. Select it to change the columns or the text height. A table shows up to 90 configurations and 14 parameters.

For a worked example with pictures, see [Try it: one plate in three sizes](topic:plate-in-three-sizes).

## Bring a design table in or out

A design table is a CSV file with a column for each parameter and a row for each configuration:

```
name,width,thick,bolt
small,100,6,6.6
medium,140,8,8.5
large,200,12,13
```

The first column may be called `name`, `config` or `configuration`; every other column must be the name of a parameter of the part. Cells are numbers, with units if you like (`8in`). An empty cell leaves that parameter out of the row.

- {{ui:Import CSV}} adds each row as a configuration. A row with the name of an existing configuration replaces it. Importing is one step.
- {{ui:Export CSV}} writes the configurations out. With none yet, it writes one row of the current values, a starting point for a spreadsheet.

A design table holds one row per size. To save or share the parameter list itself, with formulas and notes, see [Save and read a list](topic:parameters).

For every parameter with a recorded source (see [Where a size came from](topic:parameters)), the export adds two columns, `<name> source` (`measured`, `drawing`, `datasheet` or `guess`), `<name> source note`, `<name> source link`, `<name> source page` and `<name> source quote`. They are optional on import; the first filled cell of each counts, and an empty column changes nothing. An older PartCraft refuses a table with these columns: delete them first.

A configuration name that a spreadsheet would read as a formula (starting with `=`, `+`, `-` or `@`) is written with a leading `'`.

## Rules: what may be made

A part can say which values and combinations are allowed: a shelf comes in three finishes and any length, but the black one is not made longer than a metre. Write that down once, and whoever picks sizes later is told, at the moment they pick, what is not offered and why.

For a worked example to follow step by step, see [Try it: rules for a shelf](topic:configuration-rules).

On the {{ui:Parameters}} tab, under **Rules**:

1. Write the **condition** that makes the rule apply, using parameter names: `finish == 2 and len > 1000`. Names complete as you type. See [Expressions](topic:parameters) for what may be written.
2. Choose what the rule does: {{ui:Refuse}}, {{ui:Set a parameter}} or {{ui:Turn off a feature}}.
3. Write the **reason** shown to whoever picks, and press {{ui:Add rule}}.

| What it does | When the condition is true |
|---|---|
| Refuse | The change is not made, and the reason is shown. A refusing rule needs a reason |
| Set a parameter | The parameter takes the value you gave, in the same undo step, and a line says why. Only a parameter that is a plain number can be set |
| Turn off a feature | The feature is turned off, and turned on again when the condition stops being true. A feature you turned off yourself stays off |

{{ui:Range…}} writes the condition for a value outside two ends (`len < 100 or len > 2000`), and {{ui:One of…}} for a value that is not in a list (`not (finish == 1 or finish == 2)`).

:::note
A rule that turns a feature off or on does so as soon as you save it, switch it or delete it. A value is changed or refused only when one is picked.
:::

### When rules are checked

- A parameter value is typed, on the Parameters tab or in a driven field.
- A configuration is applied, saved or updated. Values a rule refuses are neither applied nor saved.
- A design table is imported. Each row is checked on top of the current values: a rule that sets a value puts the row right; a row a rule refuses still comes in, marked.
- A [variant pack](topic:variant-pack) is built. A configuration a rule refuses is left out, and the table names it and why.
- The command line builds a design table: it prints what each row breaks and still builds it, unless you add `--strict-rules`.

The list of configurations marks every one a rule does not allow. {{ui:Check all}} lists what the current values and every configuration break.

Each rule shows its state: **OK**, **Breached now** (the current values break it), **Conflict**, **Broken** or **Switched off**. Untick {{ui:On}} to keep a rule without using it. If a rule was already broken before a change (you added it over values it does not allow), changes it does not read are still let through, so you can put things right one at a time.

### Rules that set values

The rules are read once, not round and round. A rule that sets a value must put right what made it apply: if its condition is still true afterwards, or two rules set one parameter to different values, that is a **conflict** and nothing is set.

Renaming a parameter renames it inside the rules. Deleting one leaves its rules in the list, switched off and marked broken. Rules are saved in the part file, and in a script in a `rules json …` line; an older PartCraft opens the part without them. A part holds at most 200 rules.

## A family of sizes by a factor

One part becomes a family of sizes by typing factors, and the things that must not grow, such as a screw hole, stay as they are.

**Mark each parameter.** In the **Scale** column of the Parameters tab, each length is **Scales** (the default) or **Keeps**. Click the mark to switch it, or tick several parameters and click {{ui:Scales}} or {{ui:Keeps}} above the table: one step. An angle, a count, and a number with no length unit always keep their value, and a parameter driven by a formula keeps its formula and follows the parameters it uses; point at the mark to read why it cannot be switched. The mark is saved with the parameter. A part saved without marks opens with every length scaling.

**Add the sizes.** Under **Configurations**, click {{ui:Add scaled size…}}, choose the configuration to start from, and either:

- type one or more **factors** separated by spaces or commas (`0.5 0.75 1.5 2` adds four sizes), or
- choose **One parameter and its value**: type the value that parameter should have, and the factor is worked out (80 to 100 is a factor of 1.25).

You can **round** scaled values to 0.1, 0.5, 1 or a step you type, and change the **name pattern** (`<base> x<factor>` gives `Bracket x1.5`). Every parameter that Scales is multiplied and rounded; every parameter that Keeps is copied. Your {{ui:Rules}} judge each new size: a size a rule refuses is struck out in the preview with the rule's reason and is not added, and the others are. A size whose name is already a configuration is not added either.

The preview has one column per new size, with the values that changed in bold. {{ui:Add}} puts the sizes in as one undo step; switch to each one as to any configuration and the part is rebuilt at that size.

**Only parameters scale.** A sketch dimension that is not a named parameter keeps its value in every size: link it to a parameter first, or the family will not follow it. A formula that mixes a scaling parameter and a kept one is worked out from both, as it always is. Different factors for different directions are not offered.

**In a design table.** The exported CSV has a `<name> scales` column for each parameter marked Keeps, with `no` on every row. A table with `yes` or `no` in such a column sets the mark when it is imported; a table without the column leaves the marks as they are.

## Look at a configuration without applying it

{{ui:Preview}} on a configuration's row builds it off to the side and shows a small picture of the part, its size, volume and mass, each beside what the part has now, and the features the configuration turns off. A configuration a rule refuses, or one that does not build, says why. Nothing is applied, saved or added to Undo; press {{ui:Preview}} again to close the card.

## Every size at once

To try values you have not saved yet, [sweep one or two parameters](topic:parameter-sweep) over a range and save the ones worth keeping as configurations.

{{ui:Variant pack…}} under **Configurations** builds every configuration, or a chosen few, as STEP, IFC, DWG and a preview in one zip, with a table of their parameters: see [Make a variant pack from your configurations](topic:variant-pack).

{{ui:Web page…}} beside it saves one file with the part, a slider per size or a list of the configurations, and downloads: see [Save a part as a web page](topic:save-as-web-page).

The command line tool builds one file per row of a CSV design table:

```
node tools/partcraft-cli/partcraft.mjs build bracket.pcscript --table sizes.csv --out-dir sizes --format step
```

Export the configurations as CSV first, then pass that file with `--table`. See [Scripts and the command line](topic:scripts-and-cli). A part saved as a script keeps its configurations in a `configs json …` line.
