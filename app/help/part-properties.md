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
| {{ui:Worked out}} | A line of up to 200 characters with codes in braces; the value follows the part |

A part holds up to 100 fields. Names have up to 40 characters and cannot repeat, whatever their capitals.

Fill the values in the panel. Every change is one {{ui:Undo}} step. Fields and values are saved in the part file and travel with the part into an assembly. They never change the shape.

## Worked-out fields

In the lab. A {{ui:Worked out}} field takes its value from the part. Add it, then type its {{ui:Line}} in the field editor: the value shows under it, and the {{ui:Insert}} list puts a parameter's or another field's code where the cursor is. For example, a field **Cut size** with the line `{width} x {height} x {thickness}` reads `120 x 80 x 3`, and `150 x 80 x 3` once `width` is 150.

A code in braces is, in this order:

- the name of a [parameter](topic:parameters), such as `{width}` (capitals count);
- a sum over parameters, such as `{width*height/1e6}`;
- another field: `{prop:Cut size}`, or just `{Cut size}` (any capitals).

A length (a parameter on its own) is written in the part's unit with its decimal places, without the unit's name: millimeters to 4 places, inches to 4 places or as a fraction with its mark. A sum is written as a plain number to 6 significant digits, worked in millimeters and degrees, so `{width*height/1e6} m2` is the area in square meters. A parameter counts as a count or an angle, not a length, when its own line has `deg` or `rad`, when it is measured as an angle, or when it alone drives a count or angle box; another angle or count typed as a plain number is written as a length, which shows when the part is in inches.

A code that names nothing stays as typed, so a typing slip such as `{widht}` shows. Fields that use each other show **Circular** instead of a value. Renaming a field or a parameter does not rewrite the lines that name it: the old code then shows as typed.

A worked-out value is shown, not typed, in a parts list; it fills the parts list, the configuration table and, on a drawing, `{prop:Name}` ([Codes for values](topic:drawing-notes#codes-for-values)). A file with a worked-out field needs a PartCraft this new: an older one says the file is newer.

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

## In exported files

OBJ and PLY files carry each field as a header line (`# property Part number: 1042-B`), a GLB file as `asset.extras.properties`, and a 3MF file as metadata (`pc:Part_number`; a field named Description is also written as the file's Description). A field with no value is left out, and so are the lines of an assembly's files.

## Not built

One field takes one pick, not several. On a part's drawing the built-in title block takes its drawing number from the {{ui:Part number}} property and its revision from the {{ui:Revision}} property when you have typed none for the drawing and no revision is listed (in the lab); other fields fill your own border's `{prop:Name}` and drawing notes. Fields are not written to STEP or IFC, and cannot be set on an assembly as a whole. An older PartCraft opens the part without the fields and leaves them out when it saves.

## Description and creation date

*In the lab, 0.16.*

With nothing selected, {{ui:Properties}} has a **Description** box for the part, and for an assembly its own. It takes up to two thousand characters on as many lines as you like; each change is one undo step. **Created** beside it is the date and time the part or assembly was made (New, a new assembly, or an opened STEP or mesh file taken as a new part). You cannot change it, and it stays through every save and copy. A file made with an earlier version shows "Not recorded". The [Documents file list](topic:documents-walkthrough#save-a-list-of-the-files) writes both. The assistant can read them and set the description. An older PartCraft opens the file but drops both when it saves it.

## Time worked {#time-worked}

*In the lab, 0.16.*

Turn on **Keep the time worked on a part** in Settings (off at the start). With nothing selected, {{ui:Properties}} of a part or an assembly then shows **This visit**, the time worked since you opened the page, and **Total**, which is kept in the file. Time counts while that document is the one shown, the window is visible and you have used the pointer or keyboard in the last two minutes. A part edited inside an assembly counts for the assembly.

Counting does not mark the part as changed. The total is written when you save, so time after the last save is lost if you close without saving; undo, restore points and Revert never lower it. {{ui:Clear total}} asks once, sets it to zero and marks the part changed. The total travels with the file, so anyone you send the file to can see it. With the setting off nothing is counted or added, and a total already in a file stays there. An older PartCraft opens the file and drops the total when it saves.

This is not the same as a property you add with the name Description: that one is a single line, and the title block and part lists use it. The file list uses it only when the box above is empty.

