---
title: Notes on the part
summary: Pin numbered notes to a face, an edge or a corner of the part; they stay with it when the model changes, and are listed, searched, ticked off and saved as CSV in a Notes panel.
section: tasks
order: 126
keywords: note, notes, comment, review, pin, marker, annotation, remark, to do, tick off, done, open, lost, csv
---

A **note** is a short remark that stays on the part itself: "too thin for the mold" on a wall, "deburr" on a hole's edge, "datum" on a corner. It shows as a small numbered circle in the view.

## Add a note

Choose {{ui:Note}} in the **View** group's {{ui:Views}} menu, click a face, an edge or a corner, type in the small box at the pointer and press {{key:Enter}}. A click within 10 pixels of a corner pins the note to that corner; a click on an edge pins it to the edge; any other click on a face pins it to the face. {{key:Esc}} cancels the box, and {{key:Esc}} again ends the command. Double-click a marker (or a row in the panel) to change its text. A note can hold up to 2,000 characters, and a part up to 2,000 notes.

## Read them

Hover a marker to see its text; click it to select the note and light up what it is on. A marker behind the part is dimmed, not hidden. A done note is gray with a tick. {{ui:Show notes}} hides or shows all markers.

{{ui:Notes panel}} (also in the {{ui:Views}} menu) lists each note with its number, text, what it is on ("Face of Extrude1"), who wrote it and the day. Its title carries the number still open. Tick a row to mark it done; click a row to zoom to its marker. **Show** filters All, Open, Done or Lost; the search box looks in the text and the name. {{ui:Renumber}} makes the numbers 1, 2, 3 again after a delete; {{ui:Save as CSV}} writes number, text, on what, by, date and state.

## When the model changes

Notes are not history steps and never make the part rebuild. After each rebuild every note finds its face, edge or corner again by the same stable names the add-on references use, and moves with it: change the height and a note on the top face rides up with it. If that face, edge or corner is gone (you deleted the hole), the note is marked **Lost**: it stays where it was, with a dashed ring, and is still listed. It is found again if the feature comes back (undo, for example). Lost notes are counted apart from the open ones.

Adding, editing, ticking and deleting a note are each one undo step and mark the file changed.

## Files and exports

Notes are saved in the part file, in an extra key that older versions of PartCraft ignore: they open the part without its notes, and a save there drops them. **Save as script** leaves notes out. STL, 3MF, STEP and drawings carry no notes.

## Not built yet

Notes on sketch geometry, notes on a part placed in an assembly, and notes read and written by assistants are not in this version. The Exact kernel, parts with more than 500 notes and Studio windows have not been tested.
