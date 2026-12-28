---
title: "Script feature: a script as a step of the part (0.14, in the lab)"
summary: Put a script in the history as one step. Its values become a dialog, its shapes are ordinary bodies, and it only runs again when something it uses has changed.
section: reference
order: 64
keywords: script feature, handle, drag handle, arrow, script step, history, Python, CraftScript, Lua, input, declared values, slider, cut, add, new bodies, pcfeature, file, stamp, sealed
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

TypeScript: the same leading lines, written `// input pitch = 12 in 6..30 step 1` (handles: `// handle …`); add `declare const pitch: number;` for your editor. See [Scripts in TypeScript](topic:craftscript-typescript).

CraftScript and Lua: leading comment lines, one per value.

```
% input pitch = 12 in 6..30 step 1
% input mode = a in a|b|c
% input on = true
```

In Lua the lines start with `-- input`. `param('name')` reads a parameter of the part; an `input` belongs to the step. Show the meshes you made with `show`. `meshMove(m, dx, dy, dz)` places a copy of a mesh. Lua reaches these tools through `cs`: `cs.meshBox`, `cs.show`.

Coordinates are in millimeters in the part's own axes, Y up.

## Handles: drag a value on the part

A script can declare handles. A handle is an arrow on the part; dragging it changes one of the declared numbers. Write it as a comment:

`handle NAME at (x, y, z) along (dx, dy, dz)`

`NAME` is a number the script declares. `at` is where the arrow starts and `along` is the way it points, both in the part's axes (mm). Each of the six entries may use numbers, declared numbers, `+ - * /` and brackets; nothing else.

Python:

```
# handle width at (width, 10, 4) along (1, 0, 0)
def part(width=(40, 10, 100, 1)):
    return cs.meshBox(width, 20, 8)
```

CraftScript:

```
% input width = 40 in 10..100 step 1
% handle width at (width, 10, 4) along (1, 0, 0)
show(meshBox(width, 20, 8));
```

Lua:

```
-- input width = 40 in 10..100 step 1
-- handle width at (width, 10, 4) along (1, 0, 0)
cs.show(cs.meshBox(width, 20, 8))
```

Select the step in the history and the arrow appears. Drag it: the value changes with the movement along the arrow, on the value's steps, and stops at its smallest and largest. The body and the boxes follow while you drag, and letting go is one undo step. {{key:Esc}} during a drag puts the old value back. The box beside the arrow takes a typed value. When the arrow's place depends on the value (for example `width/2`), the value changes faster or slower so that the arrow stays under the pointer. A value tied to a part parameter by an equation has no arrow.

A handle line that cannot be read is refused and the line number is shown. A script may have up to 20 handles. Handles are comments, so an older PartCraft opens the part as before; in CraftScript and Lua, put them under the `input` lines.

## When it runs

The script runs in the same sealed sandbox as the Script workspace, never in the modeling kernel, and has a time limit. It runs again only when its text, its result, its values or a part parameter it reads with `param` has changed. Suppressing and unsuppressing the step, moving it, or adding a feature after it does not run it.

If a run fails, the step is marked, the line and the reason are shown, and the part keeps the last good shape. Undo puts the old text back.

Opening a part never runs a script. The shape stored in the part is used, and the script runs only when you edit that step.

## Save and reuse

{{ui:Save feature as a file}} writes a `.pcfeature.json` file with the language, the text, the declared values, a name and the result. {{ui:Script feature from a file}} adds it to another part. A file's values are read again from its text, never taken from the file.

{{ui:Open in Script workspace}} (in the step's panel) opens the step's text as a tab of the Script workspace, for a longer script. There, {{ui:Use as a feature in this part}} adds the tab's script to the part as a new step, back in Design.

An older PartCraft opens the part and keeps the stored shape of a script step, shown as a feature whose owner is missing.

## Live preview

While you drag a slider of the step's dialog, or step a number box with the arrow keys, the script runs again with the new value and the part shows the result at once. The run has a short time limit (400 ms) and nothing is written to the history: the stored value stays until you let go, and then the step is rebuilt in full as one undo step. If a run is over the limit, the line under the dialog says the preview was skipped and the part keeps the last shape shown; {{ui:Apply script}} and letting the value go still build it in full. Only the newest value runs. A script can read the flag `preview` (true during a preview run, false otherwise) to build coarser while a value moves, for example fewer segments on a cylinder.

## Your own feature buttons

{{ui:Save as a feature}} in the step's panel keeps the script (as it is in the editor), its language and its result mode under a name and one or two letters. Each saved feature gets a button on the toolbar, in the group {{ui:Script features}} next to Features. Pressing it adds a step with that script and shows its dialog. They are kept in this browser. In the Script block of the Parameters tab, the list {{ui:Your script features}} renames a feature, {{ui:Change}} replaces its script with the selected step's, {{ui:Remove}} takes it off the toolbar, and {{ui:Export}} and {{ui:Import}} move the list as a file. A file is read as data: its values are read from the text, nothing in it runs until you press a button and the script runs in the same sealed sandbox.

## Completion

In the step's editor, typing two letters (or Ctrl+Space) lists the values this script declares, the part tools the sandbox allows with their arguments (type `cs.mesh` in Python, `mesh` in CraftScript and Lua) and the language's keywords. Enter or Tab takes the choice.

## An assistant writes the step

A connected assistant can add a Script step and change its text or its declared values with `script_step_add`, `script_step_edit` and `script_step_get` (see [Use with AI assistants](topic:use-with-ai-assistants)). The step is the same one this workspace makes: it shows in the history, its dialog shows the declared values, and Undo takes one change back. The script runs in the same sealed runner as any other step. If the script fails, the change is undone and the assistant hears the error and its line; with `allow_failure` the step stays and shows as failing. After each change the assistant is told which of the checks kept in the part still hold. Very long scripts, and scripts that run past a call's time limit, are not tested.

## Later features on a script's bodies

A script's shapes are meshes. Features after the step, such as patterns and mirrors, work on them. Round edges (fillets and chamfers) on the faces of a script shape are not tested yet: they need the exact kernel.

See also [Scripts in Python](topic:craftscript-python), [Scripts and the command line](topic:scripts-and-cli).

## A whole sub-assembly

A script step makes one body in a part. To build several parts with joints from a few values, see [A sub-assembly from a script](topic:sub-assembly-from-a-script).
