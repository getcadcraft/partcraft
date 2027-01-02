---
title: Datum flags and tolerance frames on the part
summary: Stand datum flags and tolerance frames, and size notes, on the faces of the 3D part while you model; see them in the view and in an Annotations list, and send them to a drawing view in one step.
section: tasks
order: 127
keywords: datum, flag, tolerance, frame, feature control frame, flatness, position, gd&t, gdt, size, annotation, annotations, pmi, model based, drawing, lost, ipt, prt, step, ap242, export tolerances, fit class
---

Put a **datum flag** on a face, a **tolerance frame** such as "flatness 0.05" or "position 0.1 to A" on another, and a **size note** on a face or an edge, while you model. They show in the 3D view, they are listed under **Annotations** in the history tree, and **Add annotations** puts them on a drawing view without typing them again. The symbols are the same ones the drawing sheet uses.

## Put one on

Choose {{ui:Datum}}, {{ui:Tolerance frame}} or {{ui:Size note}} in the **View** group's {{ui:Views}} menu (or find them in the command search), then click a face. A size note also takes an edge. {{key:Esc}} ends the command.

- **Datum** stands the next free letter (A, then B, and so on; I, O and Q are not used) on the face. Double-click it to choose another letter.
- **Tolerance frame** opens a small box that starts as flatness 0.05. Choose the characteristic, the tolerance zone width in millimetres, the diameter sign and the material condition where the characteristic allows them, and up to three datums. A characteristic that needs a datum starts with one. The box refuses a combination the drawing would refuse, and says why.
- **Size note** takes a text and either a plus and a minus, or an upper and a lower limit.

Each add, edit, hide, delete and move is one undo step. Annotations are not history steps of the model and never make it rebuild.

## In the view

The symbol stands at the clicked point with a leader. It always faces you and keeps one readable size while you orbit and zoom. Drag it to move it away from the point. It is dimmed when its face is behind the part. {{ui:Show annotations}} hides or shows all of them in the view; they stay in the list.

## In the tree

**Annotations** lists one row per annotation, in words ("Datum A", "Flatness 0.05"). Click a row to select it and light up its face; double-click to edit; right-click for **Edit**, **Hide** and **Delete**. A row has a warning mark when a frame names a datum letter that no flag on the part has (the hover text says which), or when two flags have the same letter.

## Check the annotations

Press {{ui:Check annotations}} (the clipboard button on the **Annotations** row) to list what is wrong with the annotations, each with its fix. A click on a line selects that annotation and turns the view to it. A line with a button is put right by that button, which is one undo step; the list is checked again after it. When nothing is wrong the list says so, with how many annotations it checked.

| What is wrong | Fix |
|---|---|
| A frame names a datum letter that no flag on the part has | **Remove the letter** from the frame (not offered when the frame needs that datum) |
| Two flags have one letter | **Next free letter** for the later flag; frames that name the old letter are listed, not changed |
| The face or edge is gone (lost) | **Pick again**, then click the face |
| The characteristic does not fit the face: flatness on a face that is not flat, cylindricity or circularity on one that is not a cylinder or cone | Change the characteristic or the face: a click on the line opens the edit box |
| A frame whose characteristic needs a datum (position, perpendicularity, parallelism, angularity, runout) has none | Add a datum: a click on the line opens the edit box |
| A tolerance is zero, negative or not a number | Enter a value above zero: a click on the line opens the edit box |
| A size note's upper limit is below its lower limit | **Swap the limits** |
| Two annotations of the same kind and values on one face | **Delete the second** |
| Some annotations are hidden (one line, with the count) | **Show all** |

The face kind is judged only when the model tells it; when it cannot be told, no problem is listed. Dimensions and ordinate series have their own checks and are not in this list. When you press {{ui:Add annotations}} on a drawing view, annotations that are lost or have a bad tolerance or the wrong face kind are named in the status line; they are carried as before.

## From an opened file (0.16, in the lab)

Opening a STEP AP242 file that stores tolerances fills this list for you: datum flags, tolerance frames, toleranced dimensions and size notes on the faces the file names. They are ordinary annotations: edit, hide, delete and check them like your own. See [Open a STEP file and build on it](topic:import-step#tolerances-stored-in-the-file-016-in-the-lab).

## Toleranced dimensions of .ipt and .prt parts (0.16, in the lab)

Opening an Inventor `.ipt` or a Creo `.prt` part also reads the dimensions that carry a tolerance: plus and minus, one value plus or minus, and upper and lower limits, in millimeters or inches (shown in millimeters). Creo tolerances come from the model's own records; Inventor ones from what its 3D annotations draw.

These two formats do not tell PartCraft which face a dimension belongs to, so **a face is found by size only**:

- a diameter or radius goes on a round face of that size, a distance on the only pair of parallel flat faces that far apart;
- when the same size carries two different tolerances, fits no face, or fits several pairs of faces, and for every angle, the dimension is **listed under From the file** with its numbers and is put on no face.

Where several faces have the same size, check that the dimension sits on the one you mean: it may be a different hole of that size than the designer marked. The status line and the [Open report](topic:open-report) say how many toleranced dimensions were read, how many are on faces, how many are only listed and how many could not be read.

All of this needs the converter to read the shape as a closed solid. Some `.ipt` and Creo parts are not read that way and are refused; a refused Creo part names its toleranced dimensions in the message, so the numbers are not lost.

**Tolerance frames and datums of an `.ipt` part** are read from what its 3D annotations draw and are **listed under From the file** in words, with values in millimeters, for example "Datum A" and "Position 0.75 | A | B | C". The datums listed are the letters of the datum flags and the letters the frames name. They are put on no face, because which face they belong to is not read. A listed line is words only: it does not go onto a drawing or into an exported STEP file. To use one there, put the [datum or frame on its face](#put-one-on) yourself with the numbers from the list. A frame of two rows, or one that holds something other than its value, a diameter sign, a material condition (M or L) and up to three datum letters, is not read; the Open report counts it under **Not read**. That number can be too low, because the file does not name a frame that sits under a hole note. A text beside a frame, such as `A<->B` for a profile between two points, is not listed. This was tried on one Inventor 2021 part, so compare the list with the original.

Tolerance frames and datums of a Creo part are not read. Assemblies are not read for tolerances.

## When the model changes

After each rebuild an annotation finds its face again and moves with it: make the block taller and a frame on the top face rides up. If the face is gone (you deleted the hole), the annotation is marked **Lost**: it stays where it was, dashed, and is still listed. It is found again if the face comes back (undo, for example). A pinned point on a round face may settle on that face's own reference point after a rebuild.

## On a drawing

Select a view on the drawing sheet and press {{ui:Add annotations}}. Each datum flag and frame whose face shows in that view becomes an ordinary drawing symbol at the projected point, which you can move like any other. A flat face counts when it faces the view (a symbol read from a file also goes onto the edge view of its face, where the face is seen as a line); a round hole counts when you look straight into it and its circle is among the view's visible edges. Size notes have no drawing symbol and are skipped. A symbol made earlier from the same annotation is not made again, so you can run it again after adding annotations. The status line says how many were added and how many were skipped. One undo step. After that the symbols on the sheet are the sheet's own: changing the annotation on the part does not change them.

## Files

Annotations are saved in the part file in an extra key that older versions of PartCraft ignore (they open the part without them, and a save there drops them). **Save as script** leaves them out. A part holds up to 2,000. STEP AP242 files carry them as data (see **In an exported STEP file** below); other exchange files do not (toleranced dimensions are also read from Inventor and Creo parts), and a part placed in an assembly does not show its annotations there.

## In an exported STEP file (0.16, in the lab)

1. Put the datum flags, tolerance frames, size notes and dimensions on the part.
2. Choose {{ui:Export}}, then {{ui:STEP AP242 (exact solid)}}. When the part has annotations, a box opens first.
3. Leave {{ui:Tolerances and dimensions as data (AP242)}} ticked and choose {{ui:Export}} in the box.
4. Read the status line: it says what was written and what was left out.

With the tick, the file carries the datums, the tolerance frames (value, diameter zone, material condition and datums in order), the dimensions with their plus and minus, limits, fit class, basic and reference marks, and size notes that are a size (such as `⌀10`, `R5` or `width 8`), each tied to its face. Each member of an ordinate series is written as a distance from the origin. Another program can read them as data. The callouts are not drawn into the file: the program that opens it lays them out itself.

- Only AP242 holds them. With AP203 or AP214 the tick is greyed.
- {{ui:Export on every save…}} writes them into its STEP file without asking. {{ui:Save a package…}}, {{ui:Several files…}} and the converted formats (such as IGES) do not carry them.
- The status line says how many datums, tolerances and dimensions were written, and names everything left out with the reason: a lost face, a note that is only words, a frame whose datum has no flag, a dimension that stands on a corner.
- A dimension or symbol on a straight edge is tied to the edge only in a file made by PartCraft's own writer, and PartCraft does not put edge-tied items back when it opens a file. A length is written as the distance between the two flat faces at the ends of the edge when the part has them, and comes back as that distance.
- The **Exact Solids** add-on writes the solid with its own writer; PartCraft then finds each face in its file by where it lies.
- An assembly file holds its parts as one product and does not carry them; export each part on its own. A file of shapes and combines has no faces and does not carry them either.

## Not built

Sizes and ordinate dimensions on the part are in [Dimensions and ordinate dimensions on the part](topic:dimensions-on-the-part). Tolerance stack-up, checks against a standard, surface finish and weld symbols on the part, saved annotation views, and tolerances typed on sketch dimensions. See [Notes on the part](topic:notes-on-the-part) for plain numbered notes and [Notes, GD&T and symbols on the drawing](topic:drawing-notes) for the sheet.
