---
title: Notes on the part
summary: Pin numbered notes to a face, an edge or a corner of the part; they stay with it when the model changes, are listed, searched, ticked off and saved as CSV in a Notes panel, and can ask a connected assistant to do something.
section: tasks
order: 126
keywords: note, notes, comment, review, pin, marker, annotation, remark, to do, tick off, done, open, lost, csv, assistant, answer, reply, request
---

A **note** is a short remark that stays on the part itself: "too thin for the mold" on a wall, "deburr" on a hole's edge, "datum" on a corner. It shows as a small numbered circle in the view.

## Add a note

Choose {{ui:Note}} in the **View** group's {{ui:Views}} menu, click a face, an edge or a corner, type in the small box at the pointer and press {{key:Enter}}. A click within 10 pixels of a corner pins the note to that corner; a click on an edge pins it to the edge; any other click on a face pins it to the face. {{key:Esc}} cancels the box, and {{key:Esc}} again ends the command. Double-click a marker (or a row in the panel) to change its text. A note can hold up to 2,000 characters, and a part up to 2,000 notes.

## Draw on the picture

In the model, the box of a new note has the tick {{ui:Keep a picture of the view}}. Ticking it takes a small picture of the 3D view as it stands, so turn and zoom the view first. The picture shows in the box with its tools:

- {{ui:Pen}} draws freehand. {{ui:Arrow}} is drawn from its tail to its tip. {{ui:Circle}} and {{ui:Box}} are dragged from one corner to the other; hold {{key:Shift}} for a true circle or a square.
- Four colors (red, yellow, blue, black) and two thicknesses, {{ui:Thin}} and {{ui:Thick}}.
- {{ui:Undo last stroke}} (or {{key:Mod+Z}} after a stroke, when you are not typing in the text field) removes the newest mark; {{ui:Clear}} removes them all.

Press {{ui:Keep}} (or {{key:Enter}} in the text field) to keep the note with its picture and marks; {{ui:Cancel}} or {{key:Esc}} drops it. To draw more later, or to remove marks, click the picture under the note in the {{ui:Notes panel}}. There every stroke, {{ui:Undo last stroke}} and {{ui:Clear}} is one undo step, so {{key:Mod+Z}} after closing takes back one change at a time.

The marks are kept beside the picture, not painted into it, and a picture holds up to 100 of them. A connected assistant sees them: [Use PartCraft with an AI assistant](topic:use-with-ai-assistants#keep-a-picture-of-the-view-on-a-note). An older version of PartCraft shows the picture without the marks, and a save there drops them. Drawing is made with a mouse or a pen; it has not been tried with a finger.

## Read them

Hover a marker to see its text; click it to select the note and light up what it is on. A marker behind the part is dimmed, not hidden. A done note is gray with a tick. {{ui:Show notes}} hides or shows all markers.

{{ui:Notes panel}} (also in the {{ui:Views}} menu) lists each note with its number, text, what it is on ("Face of Extrude1"), who wrote it and the day. Its title carries the number still open. Tick a row to mark it done; click a row to zoom to its marker. **Show** filters All, Open, Done or Lost; the search box looks in the text and the name. {{ui:Renumber}} makes the numbers 1, 2, 3 again after a delete; {{ui:Save as CSV}} writes number, text, on what, by, date and state.

## Ask an assistant

In the {{ui:Notes panel}}, tick {{ui:For the assistant}} under a note to leave it as a request, for example "make this an M6 thread" on a hole. An assistant you have connected (see [Use PartCraft with an AI assistant](topic:use-with-ai-assistants)) can list the open notes, do the work with its other tools, write what it did under the note and mark it done. Nothing happens by itself: you still tell your assistant to look at the notes.

Each answer shows under its note with the assistant's name and the time. Check the work, then keep the note done or press {{ui:Open again}}. A note keeps up to 20 answers of 2,000 characters. Ticking, answering, marking done and opening again are one undo step each.

The tick lets a connected assistant treat the note's words as a request, and a part file from someone else can arrive with notes already ticked. Read them before you ask an assistant to work through them. An assistant with Read permission can see every note, ticked or not.

## When the model changes

Notes are not history steps and never make the part rebuild. After each rebuild every note finds its face, edge or corner again by the same stable names the add-on references use, and moves with it: change the height and a note on the top face rides up with it. If that face, edge or corner is gone (you deleted the hole), the note is marked **Lost**: it stays where it was, with a dashed ring, and is still listed. It is found again if the feature comes back (undo, for example). Lost notes are counted apart from the open ones.

Adding, editing, ticking and deleting a note are each one undo step and mark the file changed.

## Datum flags and tolerance frames

A numbered note is plain text. To put a datum flag or a tolerance frame such as flatness 0.05 on a face, see [Datum flags and tolerance frames on the part](topic:tolerances-on-the-part).

## Files and exports

Notes are saved in the part file (and an assembly's in the assembly file), in an extra key that older versions of PartCraft ignore: they open the part without its notes, and a save there drops them. A version that has notes but not the assistant's tick and answers shows the notes without those two, and a save there drops them. **Save as script** leaves notes out. STL, 3MF, STEP and drawings carry no notes: nothing about them is exported.

## Notes in a sketch

While you edit a sketch, {{ui:Note}} also works there: click a line, an arc, a circle or a point of the sketch and type. The note stays on that sketch item. It shows while that sketch is open, and in the model view while the sketch is drawn there (a sketch that a feature uses is drawn only when you select it). If the item or the sketch step is deleted, the note is marked **Lost**, like a note on a deleted face; undo brings it back pinned.

**The note follows its item.** A note on a line, an arc, a circle or a spline keeps its place as a share of the curve's length: when the sketch changes, the marker moves with the item and stays a quarter, or half, of the way along it. A note on a point goes with the point. A note saved by an earlier version takes the place on its item nearest to where its marker was, and follows from there.

### In a 3D sketch

While a [3D sketch](topic:sketch-3d) is open, {{ui:Note}} works there too: point at a line, an arc, a circle, a spline or a point and the line under the panel says what will be noted; click and type. **Esc** ends the command. A new 3D sketch has to be finished once before notes can be pinned to it. The list names the item, for example "3D sketch 2, arc A1", and a click on the row selects the sketch. The marker shows while the sketch is drawn and hides with it (with Isolate, or when the step is suppressed). Clicking a sketch curve in the model view, outside the editor, does not pin a note. A new item drawn after one was deleted can take its code, and a Lost note on that code then holds it again. An older version of PartCraft shows a note on a 3D sketch as Lost.

## Notes on a feature, a body, a parameter or the whole part

A note does not have to sit on a face. Four more kinds have no place in the view, so they have no marker; they are listed in the {{ui:Notes panel}} with what they are about, and they have the same tick, {{ui:For the assistant}}, answers and picture as any other note.

- **Feature:** right-click a step in the feature tree and choose {{ui:Add note}}. The note reads "Feature: " and the step's name; a click on it selects that step in the tree.
- **Parameter:** in the Parameters tab, the small note button on a parameter's row. The note reads "Parameter: " and the name; a click on it opens the Parameters tab with that row marked. If you rename the parameter, the note follows the new name in the same undo step.
- **Whole part:** {{ui:Note on the whole part}} at the bottom of the Notes panel. The note reads "Whole part". It is never lost.
- **Body:** with the Exact Solids add-on and a part of two bodies or more, each body in the list of bodies has {{ui:Add note}}. The note reads "Body: " and the body's name; a click on it marks that body. A part with one body has no such button: use the whole-part note.

If the step, parameter or body is deleted, its note stays and reads Lost, as a note on a vanished face does; undo and it is found again. Adding, ticking, answering, deleting each note is one undo step, and the numbers run on with the other notes. Notes are not available in an assembly for these four kinds. A release of PartCraft older than this one drops these four kinds when it opens the file and loses them on its next save.

## Notes in an assembly

In an assembly, {{ui:Note}} pins a note to a face of a placed part. The note is kept on the assembly, not in the part, and it rides with the part: when a joint, a drag or a typed move turns or moves the part, the marker goes with it. The {{ui:Notes panel}} lists the assembly's notes, and below them the notes saved in each placed part's own file, read-only, with the part's name in front (change those in the part). The panel's search also looks at part names, and {{ui:Save as CSV}} includes both. If a placed part is deleted, or the face is gone from the part, the note is marked **Lost** and stays listed. Assembly notes are saved in the assembly file in an extra key that older versions ignore. The assistant's note tools read and write the notes of the part that is open, not the assembly's.

## Tools for an assistant

A connected assistant can list the notes (`notes_list`), add one (`note_add`, on a face, an edge or a corner it names, on the face nearest to a spot x, y, z, or on a `feature` (id or name), a `body` (id or name), a `parameter` (name) or the whole `part`; `notes_list` says what each is about), change its words (`note_update`), answer it (`note_reply`), mark it done or open (`note_done`) and delete it (`note_remove`). Each change is one undo step, the same as by hand.

## Not built yet

Notes on an edge or a corner of a placed part, on a feature, a body or a parameter in an assembly, and on sketch geometry inside an assembly are not in this version. Replies from several people, notes shared live between people, and notes in STEP or on drawings are not built either.
