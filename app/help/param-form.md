---
title: A parameter form
summary: Choose the parameters that matter, give them labels, ranges, lists, tick boxes and pictures, and change them on one card, on the part or on a placed copy in an assembly.
section: tasks
order: 103
keywords: parameter form, form, options card, tick box, checkbox, switch, sections, columns, pictures, placed part, assembly form, slider, list of sizes, range, configurator, customize, labels, reset
---

## What you'll do

Put the few values a person should change on one card: a width with a slider, a hole size picked from a list, a finish picked from its choices. The form is kept with the part. In the lab build (0.16).

You need [parameters](topic:parameters) first. The form shows only the ones you choose.

For a worked example with pictures, see [One box, several sizes](topic:param-form-walkthrough).

## Set up the form

1. In the right panel, open the {{ui:Parameters}} tab and click {{ui:Form}}, then {{ui:Set up}}.
2. Pick a parameter in {{ui:Add a parameter...}}. Give it a {{ui:Label}} and, if it helps, a {{ui:Hint}}.
3. For a number, type {{ui:From}} and {{ui:To}} (and a {{ui:Step}}) to get a slider, or type {{ui:Sizes (separated by commas)}} to get a list. Sizes take the place of the range. A word or a choice parameter takes neither.
4. Order the rows with the arrows, add headings, then click {{ui:Done}}.

If the part has choices from [Save as a web page](topic:save-as-web-page), {{ui:Fill from the web page picks}} adds those parameters with their ranges.

## Try it on a block

1. Make a block 40 × 20 × 10 mm with a 5 mm hole through it.
2. In [Parameters](topic:parameters), add `width` = 40 and `hole` = 5. Type `=width` into the block's 40 mm sketch dimension and `=hole` into the hole's diameter.
3. Click {{ui:Form}}, then {{ui:Set up}}. Add `width` with the {{ui:Label}} Width, {{ui:From}} 20, {{ui:To}} 80 and {{ui:Step}} 5.
4. Add `hole` with the label Hole size and the sizes `4, 5, 6, 8`. Click {{ui:Done}}.
5. Set Width to 70 and pick a hole size of 8. The block grows and the hole opens.

## Use it

- Drag a slider and the part follows. Letting go makes one {{key:Mod+Z}} step. On a part that takes over half a second to build, it follows when you let go.
- Typing a number outside the range is refused, and the message gives the range.
- {{ui:Reset}} puts every value in the form back to what it was when the card opened, in one step.
- Renaming a parameter keeps its row. Deleting one takes its row away, and Problems says so until you set up the form again.

The form limits only what the form sets. The parameter table, formulas and configurations can still give a value outside the range. A value worked out by a formula is shown, not edited.

## Tick boxes

A tick box is a number variable that holds 1 (on) or 0 (off). In {{ui:Set up}}, click {{ui:Add tick box}} and type a {{ui:Variable name}} (a new variable starts at 0), or tick {{ui:Show as a tick box}} on a number row. To switch a feature with it, type the variable's name in the feature's {{ui:Build when}} field: at 0 the feature is left out. With a feature picked, {{ui:Use in Build when}} under the tick box opens that field. A variable holding another number shows a third state, and ticking sets 1.

## Sections, columns and pictures

- Tick {{ui:Can be folded}} on a heading: the heading then opens and closes the rows up to the next heading, and the part keeps the state.
- {{ui:Two columns}} puts the fields side by side.
- {{ui:Picture at the top…}} adds one picture above the form, and {{ui:Picture…}} on a row puts one beside its field.
- For a choice, {{ui:Picture for …}} gives each option a picture, and the options then show as tiles to click.

A form holds up to 24 pictures, 1,500,000 characters together; a picture is made smaller to fit its own limit of 90,000 characters. Over a limit, the picture is refused and nothing changes.

## The form of a placed part

In an assembly, select a placed part whose part has a form: its properties panel shows it, with the values of that copy. Changing a value changes only that copy (and copies set to the same values, which share one build); the part file does not change. Each change is one {{key:Mod+Z}} step, and {{ui:Reset}} goes back to the part's own values. The parts list shows copies with different values on separate lines, with the values in the description. {{ui:Copy as new part}} writes the values into the new part. A part linked to its file keeps the values when it is updated; a variable the file no longer has is listed and ignored. A joint on a face that is gone is reported like any broken joint.

An older version of PartCraft opens a part without the layout or the tick boxes (a tick shows as a number box), and a part saved by a version without forms no longer has one. An older version opens an assembly with form values at the sizes they were saved with, without the values themselves. See [A form on a placed part](topic:build-assembly#the-form-of-a-placed-part).
