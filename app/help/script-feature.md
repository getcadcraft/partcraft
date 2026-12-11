---
title: "Script feature: a script as a step of the part (0.14, in the lab)"
summary: Put a script in the history as one step. Its values become a dialog, its shapes are ordinary bodies, and it only runs again when something it uses has changed.
section: reference
order: 64
keywords: script feature, script step, history, Python, CraftScript, Lua, input, declared values, slider, cut, add, new bodies, pcfeature, file, stamp, sealed
---

A **script feature** is a [script](topic:craftscript) that sits in the history like any other step. Use it for a shape the feature list does not have: a row of holes, a lattice, a tooth form. You write it once, set its values in a small dialog, and keep modeling on top of it.

## Add one

Open the {{ui:Parameters}} tab, find the **Script** block and choose {{ui:Script feature}}. A Python starter script is added as one step, {{ui:Script}}, with the result set to {{ui:Cut}}. Choose {{ui:Script feature from a file}} to add one you saved before.

In the step's properties:

- {{ui:Result}} says what the shapes do: {{ui:New bodies}} and {{ui:Add}} join the model, {{ui:Cut}} removes them from it.
- The values the script declares are shown as boxes. A value with a range also gets a slider; the part is built again when you let go of it. Type `=width/10` in a number box to tie it to a part parameter, as in any other box.
- The script is edited in the editor under the values. {{ui:Apply script}} (or F5) takes the new text. A mistake in a declaration is shown under the editor with its line, before anything runs.

## Declare the values

Python: give `part` named arguments with defaults.

```
def part(count=5, hole=4.0, pitch=(12, 6, 30), side=['left', 'right'], on=True, label='a'):
    ...
```

A number, true or false, or a text is the default. `(default, min, max)` or `(default, min, max, step)` gives a range. A list of texts is a choice; the first is the default. `part` returns a mesh or a list of meshes.

CraftScript and Lua: leading comment lines, one per value.

```
% input pitch = 12 in 6..30 step 1
% input mode = a in a|b|c
% input on = true
```

In Lua the lines start with `-- input`. `param('name')` reads a parameter of the part; an `input` belongs to the step. Show the meshes you made with `show`. `meshMove(m, dx, dy, dz)` places a copy of a mesh.

Coordinates are in millimeters in the part's own axes, Y up.

## When it runs

The script runs in the same sealed sandbox as the Script workspace, never in the modeling kernel, and has a time limit. It runs again only when its text, its result, its values or a part parameter it reads with `param` has changed. Suppressing and unsuppressing the step, moving it, or adding a feature after it does not run it.

If a run fails, the step is marked, the line and the reason are shown, and the part keeps the last good shape. Undo puts the old text back.

Opening a part never runs a script. The shape stored in the part is used, and the script runs only when you edit that step.

## Save and reuse

{{ui:Save feature as a file}} writes a `.pcfeature.json` file with the language, the text, the declared values, a name and the result. {{ui:Script feature from a file}} adds it to another part. A file's values are read again from its text, never taken from the file.

{{ui:Open in Script workspace}} (in the step's panel) opens the step's text as a tab of the Script workspace, for a longer script. There, {{ui:Use as a feature in this part}} adds the tab's script to the part as a new step, back in Design.

An older PartCraft opens the part and keeps the stored shape of a script step, shown as a feature whose owner is missing.

## Later features on a script's bodies

A script's shapes are meshes. Features after the step, such as patterns and mirrors, work on them. Round edges (fillets and chamfers) on the faces of a script shape are not tested yet: they need the exact kernel.

See also [Scripts in Python](topic:craftscript-python), [Scripts and the command line](topic:scripts-and-cli).
