---
title: Edit a part as text and by mouse (Code view)
summary: A short walk through the Code view in the lab: open the sample bracket, change a depth by mouse and in the text, leave a note above a step, and put a mistake right.
section: tasks
order: 201
keywords: code view, walkthrough, tutorial, text, script, edit as text, two way, comment, depth, mistake, underline
---

## What you will do

You will change one bracket in two ways, with the mouse and by typing, and watch each show up in the other. You need no file of your own. The Code view is in the lab. For every rule in one place, see [Code view](topic:code-view).

## 1. Open the text beside the part

1. On the start card, choose {{ui:Try a sample file}}.
2. Open the {{ui:View}} tab and press {{ui:Code view}}. (In the toolbar layouts the button is {{ui:Code}}, in the {{ui:View}} group.)

The panel opens at the bottom with the whole part written as text: two sketches, two extrudes and the material.

## 2. Change a depth with the mouse

1. In the history, pick {{ui:Extrude1}}.
2. In {{ui:Properties}}, set {{ui:Depth (mm)}} to `30` and press Enter.

The line `depth 30` is marked in the text, and the lines of the selected step are shaded.

## 3. Change it in the text

In the `extrude Extrude1` block, replace `30` with `40` and stop typing. After a second the bracket is rebuilt and the panel says it applied. {{ui:Undo}} would take the whole change back.

## 4. Leave a note

Put the caret at the start of the line `extrude Extrude1`, type `# the upright, do not thin` and press Enter. The note stays with that step when you change the step by mouse, and it is saved in the part file.

## 5. Make a mistake and put it right

Replace `40` with `banana(`. The line is underlined, the panel says what is wrong, and nothing is applied: the bracket stays 40 deep. Type `40` again and the text is accepted.

## Good to know

- While a sketch or a tool is open the text can be read but not typed in.
- The panel shows one part, not an assembly.
- To move the panel to a side, or to apply only when you ask, use the two lists at the top of the panel.
