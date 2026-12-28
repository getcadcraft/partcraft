---
title: Code view
summary: The open part or assembly as text beside the model, in step both ways: change it with the mouse and the text changes, change the text and the part is rebuilt.
section: reference
order: 61
keywords: code view, code, text, script, pcscript, parametric, edit as text, two way, comments, part as text, live code, assembly as text, joints as text
---

*In the lab, 0.16.*

The {{ui:Code}} button in the {{ui:View}} group of the toolbar ({{ui:Code view}} on the ribbon's {{ui:View}} tab) opens the Code view: the open part as its script, in a panel over the 3D view. Pointing and typing are two views of one model. The script format is described in [Scripts and the command line](topic:scripts-and-cli). To try it step by step, see [Edit a part as text and by mouse](topic:code-view-walkthrough).

## Change the part with the mouse

Whatever you change with the mouse or in {{ui:Properties}} is written into the text at once. The changed lines are marked, your caret stays where it was, and {{ui:Undo}} takes both back. While a sketch or a tool is open the text can be read but not typed in.

## Change the part in the text

Type in the text. After a short pause the part is rebuilt, and the whole change is one undo step.

- Steps are matched by their names, so a changed step stays the same step. Delete a step's lines to delete the step. Write new lines to add one.
- If the text has a mistake, the line is underlined with what is wrong and **nothing is applied** until it is put right.
- {{ui:Apply after a pause of}} sets how long the pause is. With {{ui:Only when I ask}}, press {{ui:Apply}} or Ctrl+Enter. The setting is kept in this browser.
- With nothing waiting to be applied, Ctrl+Z in the text is the app's Undo.
- If the model changes while your text has not been applied, your text is kept; {{ui:Reload from model}} drops it.

## Text and linked patterns

A sketch's text and its linked patterns are lines of the sketch: `text t1 "FRONT" sans 10 5, 20 [align center]` and `pattern n1 linear 5 20, 0 of l1 p1 p2 -> l2 p3 p4 | …`. Change the words, the font, the size or where it sits and the letters are made again when the change is applied; one {{ui:Undo}} brings the old words back. The outlines of the letters are not shown in the panel (they are data the app keeps and puts back). In a pattern you can change the step, the center, the angle or the path in the text, and the copies follow. A changed count is refused with a note: change the count in the pattern's own dialog. The line formats are in [Scripts and the command line](topic:scripts-and-cli).

## Comments

A line starting with `#` is a comment. Comments and blank lines are kept with the step they stand above (or inside), stay there when the step is changed with the mouse, and are saved in the part file.

## Selection

Put the caret on a step's lines and the step is selected in the model. Pick a step in the history or the view and its lines are marked in the text.

## Where the panel sits

Choose {{ui:Bottom}}, {{ui:Right side}} or {{ui:Left side}} in the panel's head. The panel opens at the bottom and the choice is kept in this browser. With an assembly open it shows the assembly: see the next heading.

## An assembly as text

With an assembly open, {{ui:Code}} shows its placed parts, joints, patterns, mirrored copies, hole sets and sub-assemblies as text:

```
part Plate of "Base plate" at 0, 0, 0 fixed
part Arm of Arm at 110, 0, 10 joined
joint revolute Revolute1 from Plate on Extrude1 end to Arm on Extrude1 start offset 0mm angle 0deg ox 110mm limit angle -90deg 90deg
```

- A part line is its name, the part it is a copy of, and its position: millimeters after `at`, degrees after `turn` (about X, then Y, then Z). A position that is not a plain move and turn is written whole after `matrix`. `fixed` is the part the others are placed from, `joined` is a part its joints place, `hidden` is hidden.
- A joint line is its kind, name, the two parts and the face of each, its values in mm or deg and its limits.
- A name with spaces or other marks is in quotes. A second one with the same name ends in `:2`.

You can rename a part or a joint, move or turn a part (not the fixed one, and not one its joints place), move the word `fixed` to another line, add or take away `hidden`, change a joint's values and limits, delete a joint or a part line (a part's joints go with it), add a copy of a part by writing another line with `of` and its name, and add a joint between two placed parts using faces another joint line already shows. Text cannot bring in a new part, change a joint's kind or faces, or make a tangent joint. A line that cannot be applied is underlined with the reason and nothing is changed.

Comments are saved in the assembly file, above any line. An older PartCraft opens the file and drops them when it saves. States, motion studies, exploded views, drawings, a mount’s screws and what is inside each part are not written in the text and are left as they are.

### Patterns, mirrored copies and hole sets

Each pattern, mirrored copy and hole set is one line after the joints. The copies and fasteners it places have no lines of their own: they belong to that line.

| What | Example |
| --- | --- |
| Pattern in a line | `pattern linear Row1 of Arm count 4 step 30mm along x` |
| Second direction, places left out | `pattern linear Grid of Bolt count 4 step 30mm along x and count 2 step 50mm along y skip 3, 5` |
| Circular pattern | `pattern circular Ring1 of Bolt count 6 about y through 0, 0, 0 angle 360deg` |
| Pattern along a path | `pattern path P1 of Clip count 8 along Rail on Sweep1 equal step 50mm turn` |
| Mirrored copy | `mirror "Arm (mirrored)" of Arm across Plate on Extrude1 start mode opposite` |
| Mirrored in an assembly plane | `mirror Twin of Bracket across yz offset 20mm mode copy` |
| Mirrored sub-assembly | `mirror M7 of sub Gearbox<1> across yz mode auto` |
| Hole set | `holes H1 on Plate from "Hole1.wall:p1" pattern head y with "M6 x 16"` |
| Repeated part | `holes R1 on Plate repeat Pin from "Hole1.wall:p1" pattern head y` |

- A direction is `x`, `y`, `z`, `-x`, `-y`, `-z` or three numbers. After `about` you can also type a face, as in `about Plate on Extrude1 end`: the axis through that face along its direction is kept, as numbers. `skip` counts the places from 1, the source.
- `mode copy` uses the same part (it needs a part with a mirror plane of its own), `mode opposite` makes the opposite hand. For a sub-assembly, `auto` uses the same part wherever it can. The `M7` of a mirrored sub-assembly only names the line.
- In a holes line, `from` is the first hole (in a new line the name of a hole feature is enough), `pattern` or `face` says which holes go with it, `head` is the way the screw head points, and `with` is the size and length (`auto` leaves them to PartCraft). Other choices of the Fasten window are written only when they differ: `screw "ISO 4014"`, `series inch`, `no-head-washer`, `no-nut-washer`, `past 2mm`, `engage 1`, `thread`, `clearance 0.2mm`. `skip` names holes left empty.
- Type a new line to make one, change a line to change it, delete a line to remove it with everything it placed (one Undo brings it back). A part that a line still names cannot be deleted. A joint cannot be made on a copy: the copy is placed by its pattern, mirror or hole set.
- If the hole a hole set was made from is gone from the part, a note starting `#!` is written above its line and shown in the panel. PartCraft writes and removes that note itself.

### Sub-assemblies

The parts and joints of a sub-assembly are written between `sub NAME` and `end sub`, indented. `of "file"` names the file of a linked one; an empty one has nothing between the two lines. `root` marks the part the others are measured from and `tied` a part that keeps its place beside it: PartCraft works both out.

```
sub Gearbox<1> of "gearbox.pcasm.json"
  part "Gearbox<1> / Gear<1>" of Gear at 0, 0, 200 root
  part "Gearbox<1> / Gear<2>" of Gear at 60, 0, 200 tied
end sub
sub Spare
end sub
```

Rename a sub-assembly on its `sub` line. Move a part line into, out of or between blocks, or a whole block into another; a part that cannot move says why. Delete only the `sub` and `end sub` lines to dissolve a sub-assembly, or the whole block to remove it with its parts. Write an empty block to add an empty sub-assembly. Take away `of "file"` to unlink it. In a linked sub-assembly the part and joint lines cannot be changed; in an unlinked one they can. A sub-assembly from a file cannot be typed: use Insert, which lets you choose the file.

## Generated sub-assemblies

A sub-assembly [built by a script](topic:sub-assembly-from-a-script) is one block in the Code view of an assembly. Its inside cannot be changed as text.
