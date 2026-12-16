---
title: Properties of your own on a part
summary: Add your own fields to a part (text, a number, yes or no, a date, or a pick from a list of choices), reuse the same fields on other parts through a file, and show them as columns of an assembly's parts list. A wall rule holds the part's wall thickness, draft and clearance for new features to start from.
section: tasks
order: 116
keywords: custom property, properties, field, pick list, drop-down, choices, finish, part number, description, revision, metadata, attributes, parts list column, csv, field file, wall rule, follow the wall rule, wall thickness, draft angle, clearance, rib thickness
---

A part can carry fields you make up, such as **Finish** or **Coating**. A field of the kind {{ui:Pick from a list}} offers only the choices you gave it, so every part says "Anodised" the same way.

## Add fields

1. With nothing selected ({{key:Esc}}), the Properties panel shows **Properties of the part** under the material. The material can be one of your own cards: see [Your own materials](topic:own-materials).
2. Choose {{ui:Edit fields…}}. {{ui:Part number}}, {{ui:Description}} and {{ui:Revision}} are offered ready-made. For your own field type a **Name**, choose a **Kind**, and {{ui:Add field}}.
3. For a pick list, type the **Choices, one per line**.

| Kind | What it holds |
|---|---|
| {{ui:Text}} | Up to 200 characters |
| {{ui:Number}} | A plain number such as 12.5, with a point for decimals. No unit and no formula |
| {{ui:Yes or no}} | A tick |
| {{ui:Date}} | A date, kept as year-month-day |
| {{ui:Pick from a list}} | One of up to 60 choices of up to 60 characters, or empty |

A part holds up to 100 fields. Names have up to 40 characters and cannot repeat, whatever their capitals.

Fill the values in the panel. Every change is one {{ui:Undo}} step. Fields and values are saved in the part file and travel with the part into an assembly. They never change the shape.

## Change the fields

In {{ui:Edit fields…}} you can rename a field, change its kind or its choices, move it up or down, and remove it. Changing the kind clears a value that does not fit the new kind. Removing a field removes its value.

If you take away a choice that the field holds, the value stays and shows as **no longer offered**. Pick another one and the old choice cannot be picked again.

## Use the same fields on other parts

{{ui:Save fields…}} saves a small file with the field names, kinds and choices, and no values. In another part, {{ui:Load fields…}} adds the fields it does not have. A field it already has under the same name and kind keeps its value and takes the file's choices. A field with the same name but another kind is left as it is and listed. Nothing is removed. The file is saved and read on your computer.

## In the parts list

In an assembly, a part's **Part number** and **Description** fields fill those columns of the parts list when you have typed none for the part in the assembly itself ([Part properties](topic:assembly-bom-explode#part-properties)). An assembly's parts list has its own **Supplier** column, typed [in the assembly](topic:assembly-bom-explode#type-in-the-list), so you need no field for that. {{ui:Columns…}} adds any other field as a column: see [Bill of materials](topic:assembly-bom-explode#bill-of-materials). A value of a placed part can be typed straight into the list ([Type in the list](topic:assembly-bom-explode#type-in-the-list)); it is checked by the kind of the property, as in the part. A drawing's configuration table can show the properties as columns too: see [Configuration table](topic:drawing-notes).

## In a script

A script holds the fields on one line that starts with `props json`. A value that does not fit its field, such as a pick that is not one of the choices, is refused with the field's name when the script or the file is opened.

## Wall rule

With nothing selected, under your own fields, **Wall rule** holds four numbers for the part, all typed and all empty at first: **Wall thickness** (above 0 mm), **Draft angle** (0 to 30°), **Clearance between parts** (0 to 100 mm) and **Rib thickness as a share of the wall** (above 0, at most 10). PartCraft suggests none of them; a share left empty counts as 1 (a rib as thick as the wall), a figure that is not checked against any source.

Once a number is in, new features start from it and are ticked **Follow the wall rule**:

- [Shell](topic:fillet-chamfer-shell): the wall thickness.
- Draft: the draft angle.
- [Lip and groove](topic:lip-and-groove): the clearance as the gap.
- [Printed hardware](topic:printed-hardware): the wall as the least wall, the clearance as the gap of a hinge or a spline, wall × share as a standoff's rib thickness, and the draft angle as the lean of each side of a standoff's ribs.
- [Check for 3D printing](topic:print-3d): the wall thickness as the thinnest wall to allow (0.2 to 10 mm); you can still type another there.

Changing the rule changes only the features still ticked, including a number you typed into one since. Untick a feature to keep its own numbers; features made before the rule are not ticked. The rule is saved in the part file. An older PartCraft opens the part with the features' numbers as they were and leaves the rule out when it saves. A script of the part does not carry the rule.

## Not built

One field takes one pick, not several. Fields do not fill the drawing's title block, are not written to STEP or IFC, and cannot be set on an assembly as a whole. An older PartCraft opens the part without the fields and leaves them out when it saves.
