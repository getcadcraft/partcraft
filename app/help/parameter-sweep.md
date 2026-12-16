---
title: Sweep a parameter and compare the variants
summary: Try one or two parameters over a range or a list of values, and compare every variant in a table with its volume, mass, size, center of mass and a picture. Apply the one you want, or keep it as a configuration.
section: tasks
order: 108
keywords: parameter sweep, sweep parameters, try values, range of values, compare variants, lightest, mass, volume, surface area, bounding box, center of mass, what if, study sizes, wall thickness, rib count, trade study, table of variants, csv
---

## What you'll do

Find the size that suits: try twenty wall thicknesses and two rib counts, sort the table by mass and take the lightest one that still builds. This is not the {{ui:Sweep}} feature, which moves a profile along a path.

You need at least one parameter that holds a **plain number** (see [Drive a part with parameters](topic:parameters)). A parameter worked out by a formula is not offered: it follows the ones it is made from. In the lab build (0.15), a [picture parameter](topic:parameters#picture-parameters) with two or more drawings can be picked too: every drawing is built, and there is no range or list to type.

## Steps

1. Open the part. On the {{ui:Parameters}} tab, under the parameter table, click {{ui:Sweep…}}.
2. Choose a {{ui:Parameter}}. Give it a **range** ({{ui:From}}, {{ui:To}} and the number of {{ui:Steps}}, both ends included) or a **list** of values such as `2, 3, 5, 8`. A decimal takes a point; commas, semicolons or spaces separate the values of a list.
3. To step two at once, choose a {{ui:Second parameter}}: every combination is built.
4. Read the number of variants, then click {{ui:Run}}. The most in one run is **200**; with more combinations the first 200 are built, and the dialog says so before you start.
5. The lines appear as they are built. {{ui:Stop}} (or {{key:Esc}}) ends the run and keeps the finished ones.

Your part does not change while a sweep runs: each variant is built on a copy, with the part's equations and [rules](topic:design-tables) applied.

## Try it: six sizes of a plate

A plate 60 mm wide in three thicknesses and two lengths.

### Set up the part

1. Start a new part. On the {{ui:Parameters}} tab add `len` = `100` and `thick` = `4`.
2. On the {{ui:Features}} tab click {{ui:Box}} (in some layouts it is under {{ui:More}}). Type `=len` for {{ui:Length}}, `60` for {{ui:Width}} and `=thick` for {{ui:Height}}.
3. Press {{key:Esc}} so that nothing is picked, and in the part's properties choose the {{ui:Material}} **Aluminum 6061-T6**.
4. Under the parameter table click {{ui:Sweep…}}.

### Run it

1. {{ui:Parameter}}: `thick`, a range {{ui:From}} `4` {{ui:To}} `12` in `3` {{ui:Steps}}.
2. {{ui:Second parameter}}: `len`, a list: `80, 100`.
3. Click {{ui:Run}}, then the {{ui:Mass (g)}} heading.

Six lines appear. The lightest, `thick` 4 and `len` 80, has a volume of 19200 mm³ and a mass of 51.84 g. The heaviest, 12 and 100, has 72000 mm³ and 194.4 g.

### Compare two

Tick the first and the last line and click {{ui:Compare}}. The two plates stand side by side at one scale, with their mass and volume.

### Take one

Untick both, tick the line with `thick` 8 and `len` 80, click {{ui:Apply}} and close the dialog. The plate is rebuilt at 80 × 60 × 8 mm, and the two parameters show the new values. One {{ui:Undo}} brings back 100 and 4.

## Read the table

| Column | What it is |
|---|---|
| Picture | An isometric line picture of the variant. |
| The swept parameters | The values the variant was built with. |
| Volume, Area | Of the solid, in mm³ and mm². |
| Mass | In grams, from the part's material. Without a material the column shows a dash: set one in the part's properties. |
| Size X, Y, Z | The box around the solid along the part's axes, in mm. |
| Center X, Y, Z | The center of mass, in mm, for one density throughout. |
| Must stay true | Only when the part has [Expectations](topic:parameters): whether they all hold, and which do not. |

- Click a heading to sort; click it again for the other way round.
- In each column the lowest value is tinted green and the highest orange. A column in which every variant is equal is not tinted.
- A variant that could not be built is a gray line at the end that names the feature that failed and why, or the rule that refused it.
- Reference bodies are not counted.
- A number of copies (such as a pattern's count) must be whole: a value between two is built rounded, and the line says so.
- Millimeters and grams are used whatever unit the model shows.

## Use what you found

- **Compare**: tick two or more lines and click {{ui:Compare}}. Their pictures stand side by side, from the same view and at the same scale.
- **Apply**: tick one line and click {{ui:Apply}}. The part takes those values as one step; {{ui:Undo}} brings the old ones back.
- **Keep**: tick the lines worth keeping and click {{ui:Save as configuration}}. Each becomes a [configuration](topic:design-tables), named by its values, so that you can build a [variant pack](topic:variant-pack) from them.
- **Save CSV** writes every finished line, the failed ones with their reason.

## What is saved

The choice of parameters and values is saved with the part when you press {{ui:Run}}, as one undo step. The results are **not** saved: save the CSV to keep them.

A sweep does not search for a best value between the ones you give it, and it does not run a strength study on each variant.

An assistant can also offer you two to four versions of the part as tiles with a picture, size and volume, and you pick one: see [Use PartCraft with AI assistants](topic:use-with-ai-assistants).
