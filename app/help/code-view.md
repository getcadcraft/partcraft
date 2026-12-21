---
title: Code view
summary: The open part as text beside the model, in step both ways: change it with the mouse and the text changes, change the text and the part is rebuilt.
section: reference
order: 61
keywords: code view, code, text, script, pcscript, parametric, edit as text, two way, comments, part as text, live code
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

Choose {{ui:Bottom}}, {{ui:Right side}} or {{ui:Left side}} in the panel's head. The panel opens at the bottom and the choice is kept in this browser. It shows a single part, not an assembly.
