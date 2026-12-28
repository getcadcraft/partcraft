---
title: Keys and mouse
summary: Every keyboard shortcut and mouse action in PartCraft, grouped by where it works: everywhere, copy and paste, on the part, in the 3D view, in a sketch, in the history and in an assembly.
section: reference
order: 10
keywords: keyboard, shortcuts, hotkeys, keys, mouse, orbit, rotate, pan, zoom, wheel, right click, undo, redo, save, open, escape, delete, alt arrow, copy, paste, cut, duplicate, select all, middle button
---

Keys do nothing while you are typing in a box in a panel, except {{key:Mod+S}} and {{key:Mod+O}}, which always work. Letter keys work without a modifier.

General notes about keys in the browser, and on keyboards without function keys: [Keys, mice and trackpads](common:keys).

## Everywhere

| Key | Action |
|---|---|
| {{key:Mod+S}} | Save the part (in an assembly: the assembly). Closes an open sketch first |
| {{key:Mod+O}} | Open a part or assembly file (asks first if there are unsaved changes) |
| {{key:Mod+P}} | Print the drawing of the part or assembly, every sheet (see [Print the drawing](topic:drawing-pdf#print-the-drawing)) |
| {{key:Mod+Z}} | Undo |
| {{key:Mod+Y}} or {{key:Mod+Shift+Z}} | Redo |
| {{key:F1}} | Open or close this help (also {{ui:Help}} in the app bar). {{key:Esc}} closes it too. On many laptops and Mac keyboards, hold Fn |
| {{key:Ctrl+Shift+F}} | Screen mode: normal, full screen, full screen with the bars hidden. Control on a Mac too, not ⌘ |
| {{key:Esc}} | Leave full screen (when in full screen) |
| {{key:Mod+,}} | Settings, including the PartCraft tab (see [PartCraft settings](topic:settings)) |
| {{key:Alt+1}} … {{key:Alt+4}} | Go to the first four saved views of the part or assembly (Option on a Mac). See [Save a view by name](topic:view-cube#save-a-view-by-name) |

In a panel's number box, {{key:Mod+Z}} is the browser's own text undo. In the number box over a sketch dimension, it undoes in PartCraft.

The File menu (and the Help menu of the menu styles) also holds {{ui:About PartCraft}}, which shows the version and edition you are running, a link to the app's page and a {{ui:Report a problem}} button; the command palette finds it too.

## Copy, paste and duplicate

They act on what you are working in: the selected geometry in an open sketch, the selected feature in the history, or the selected part in an assembly. Details in [Copy, paste and duplicate](topic:copy-paste).

| Key | Action |
|---|---|
| {{key:Mod+C}} | Copy the selection |
| {{key:Mod+X}} | Cut: copy, then delete |
| {{key:Mod+V}} | Paste. In a sketch the copy follows the pointer: click where it goes |
| {{key:Mod+Shift+V}} | Paste in place: same coordinates (in an assembly, the same place) |
| {{key:Mod+D}} | Duplicate: copy and paste in one step, leaving the clipboard alone |
| {{key:Mod+A}} | Select all (in a sketch) |
| {{key:Esc}} | Select none (and cancel a paste that follows the pointer) |

In a number box, these keys copy and paste text as usual. Selected text in a panel is copied by the browser.

## On the part (no sketch open)

| Key | Action |
|---|---|
| {{key:S}} | Sketch on the selected plane or flat face; with nothing picked, choose where by clicking |
| {{key:F}} | Fit the part in the view |
| {{key:M}} | Measure, in every workspace and in an assembly; {{key:Esc}} clears the picks, {{key:Esc}} again closes it (see [Measure distances, angles and mass](topic:measure)). In the Design workspace with a sketch selected in the model view, {{key:M}} is [Move sketch](topic:sketch-edit#move-or-turn-a-whole-sketch) instead |
| {{key:X}} | Section view on or off, in every workspace and in an assembly; {{key:Esc}} closes it (see [Look inside with a section view](topic:section-view)) |
| {{key:[}} / {{key:]}} and `{` / `}` | While a section view is on: the cut 1 mm back / deeper, and 10 mm. {{key:Alt}} and the wheel does the same. See [Move the cut with keys or the wheel](topic:section-view#move-the-cut-with-keys-or-the-wheel). In the lab |
| {{key:Delete}} | Delete the selected feature (asks if others use it) |
| {{key:0}} … {{key:9}}, {{key:.}} | With a feature selected: type its main number (an Extrude's depth, a Hole's diameter, a pattern's count, a fillet's radius …), then {{key:Enter}}. {{key:Esc}} keeps the old one |
| {{key:Shift+Enter}} | With the Properties of a step, a Surfaces card, a Form or a sketch number box open: keep it and [start the same tool again](topic:edit-history#start-the-same-tool-again). In the lab |
| {{key:Backspace}} | Delete the selected feature, when one is selected |
| {{key:Esc}} | Stop choosing a sketch plane, or clear the selection (including edges or faces picked with {{key:Shift}}) |
| {{key:Shift+F}} | Selection filter: step through faces, edges, points, bodies, sketch items and back to everything. {{key:Shift+Alt+F}} turns it off. See [Selection filter](topic:selection-filter) |
| {{key:Shift+M}} | With the marking menu switched on in Settings: open the ring of commands at the pointer, in the 3D view and in a sketch. Arrow keys go round it, {{key:Enter}} runs, {{key:Esc}} closes. See [Marking menu](topic:marking-menu) |
| {{key:N}} / {{key:Shift+N}} | Look at one body at a time: the next or previous body; {{key:H}} hides or shows it while stepping, {{key:Esc}} ends. See [Look at one body at a time](topic:bodies#look-at-one-body-at-a-time-and-see-through-or-click-through-a-body) |
| {{key:Shift+L}} | List everything under the pointer, see through to what is hidden, and pick it (or hold the left button still for half a second). See [Pick what is hidden](topic:clarify-selection) |

## In the 3D view

Click in the view first so it has the keyboard focus.

| Key | Action |
|---|---|
| {{key:Home}} | The home view saved with the design, else isometric and fitted. See [Home and saved views](topic:view-cube#home) |
| {{key:Alt+left}} / {{key:Alt+right}} | Roll the view counterclockwise / clockwise by the roll step (Option on a Mac). {{ui:Level view}} sets it upright: see [Roll and level](topic:view-cube#roll-and-level) |
| {{key:Shift+Alt}} and drag | With Turning style Free: keep the view level while the keys are down. See [Roll and level](topic:view-cube#roll-and-level) |
| {{key:Esc}} | Release a held view, when nothing else takes Esc. See [Hold a side view](topic:view-cube#hold) |
| {{key:Left}} {{key:Right}} {{key:Up}} {{key:Down}} | Turn the view 15 degrees |
| {{key:Shift+Left}} and the other arrows | Pan |
| {{key:Plus}} or {{key:=}} | Zoom in |
| {{key:Minus}} | Zoom out |

| Mouse | Action |
|---|---|
| {{key:Shift}} + double-click a face | Open the sketch that made the face (in the lab). See [Open the sketch of a face](topic:edit-history#open-the-sketch-of-a-face) |
| Drag with the left button | Turn (orbit) the view |
| Drag with the right or middle button | Pan |
| {{key:Shift}}, {{key:Ctrl}} or ⌘ held while dragging with the left button | Pan |
| Roll the wheel | Zoom at the pointer (away from you zooms in) |
| Two-finger swipe on a trackpad | Turn the view; with {{key:Shift}}, pan. Pinch zooms. Set by **Scrolling** in [PartCraft settings](topic:settings) |

With **Turning the view: Middle button** in [PartCraft settings](topic:settings), the middle button turns the view, {{key:Shift}} with the middle button or the right button pans, and the left button only picks.
| Click | Pick a face (it highlights whole), an edge or a plane |
| {{key:Shift}}+click an edge or face | Collect several edges or faces |
| Click empty space | Clear the pick |

## While picking edges or faces for a fillet, chamfer or shell


| Key or mouse | Action |
|---|---|
| Click an edge or face | Add it, or drop it if it is already in |
| {{key:Esc}} or {{key:Enter}} | Finish picking (same as {{ui:Done}}) |
| {{key:F}} | Fit |
| Arrow keys, with the view focused | Turn; with {{key:Shift}}, pan |
| {{key:Alt+Shift}} with an arrow; {{key:Alt}} with {{key:Up}} or {{key:Down}} with the view focused | Turn the view one degree (hold to keep turning; see [View cube](topic:view-cube)) |

## On the drawing sheet

| Key | Action |
|---|---|
| {{key:F}} | Fit the sheet |
| {{key:Plus}} / {{key:Minus}} | Zoom (with the sheet focused) |
| {{key:Shift+Left}} and the other arrows | Pan (with the sheet focused) |
| {{key:Left}} {{key:Right}} {{key:Up}} {{key:Down}} | Nudge the selected GD&T symbol 1 mm |
| {{key:Delete}} or {{key:Backspace}} | Delete the selected symbol |
| {{key:Esc}} | Stop placing a symbol; else deselect; else back to the model |

| Mouse | Action |
|---|---|
| Click on a view, with Datum, Frame, Finish or Detail chosen | Place it there (snaps to the nearest line) |
| Click a symbol | Select it |
| Drag a symbol | Move it (the leader stays on its point) |
| Roll the wheel | Zoom at the pointer |
| Drag with the right or middle button | Pan |

## In a sketch

| Key | Action |
|---|---|
| {{key:L}} | Line |
| {{key:R}} | Rectangle |
| {{key:C}} | Circle |
| {{key:A}} | Arc (center, start, end) |
| {{key:P}} | Point |
| {{key:N}} | Centerline |
| {{key:F}} | Fillet a corner |
| {{key:D}} | Dimension |
| {{key:B}} | Spline (fit points) |
| {{key:T}} | Trim |
| {{key:E}} | Extend |
| {{key:O}} | Offset ({{key:B}} while offsetting: both sides) |
| {{key:M}} | Mirror |
| {{key:S}} | Select |
| {{key:Q}} | Switch the selected curves to construction and back |
| {{key:V}} | Square to the sketch, and back to the view you had (in the lab). See [Keep the view](topic:sketch-basics#keep-the-view) |
| {{key:Enter}} | End a line chain or a spline |
| {{key:Delete}} or {{key:Backspace}} | Delete the selection |
| {{key:Mod+A}} | Select everything in the sketch |
| {{key:Mod+C}} / {{key:Mod+X}} / {{key:Mod+V}} | Copy, cut, paste geometry (paste follows the pointer) |
| {{key:Mod+Shift+V}} | Paste at the same coordinates |
| {{key:Mod+D}} | Duplicate the selection and place it with a click |
| {{key:Esc}} | Step back: cancel the number box or a paste, end the line chain, back to Select, clear the selection, then close the sketch |

| Mouse | Action |
|---|---|
| Click | Place points with a drawing tool; select with Select |
| {{key:Shift}}+click | Add to or take from the selection ({{key:Ctrl}}+click on Windows and Linux, ⌘+click on a Mac, do the same) |
| Drag on empty space (Select) | Window: selects everything fully inside |
| Drag a point, line or circle edge (Select) | Move it; relations hold |
| Drag a dimension's number (Select) | Move the label |
| Double-click a dimension | Change its value |
| Double-click while drawing lines | End the chain |
| Right-click while drawing, without dragging | End the chain. In the lab: a menu with {{ui:Finish}} and {{ui:Cancel}} ([Finish or cancel](topic:sketch-basics#finish-or-cancel-what-you-are-drawing)) |
| Drag with the right or middle button | Pan |
| Roll the wheel | Zoom at the pointer |

### In the number box

| Key | Action |
|---|---|
| {{key:Enter}} | Apply the value |
| {{key:Esc}} | Close without changing |

Clicking away also applies the value.

## In the history list

| Key | Action |
|---|---|
| {{key:Tab}} | Reach the list |
| {{key:Up}} / {{key:Down}} | Move between rows, the rows inside an open row included |
| {{key:Right}} | Open a closed row; on an open row, go to the first row inside it |
| {{key:Left}} | Close an open row; on any other row, go to the row that holds it |
| {{key:Home}} / {{key:End}} | Go to the first or the last row shown |
| {{key:Enter}} or {{key:Space}} | Select the row ({{key:Enter}} does not rename it) |
| {{key:Alt+Up}} / {{key:Alt+Down}} | Move the selected feature up or down, where the history allows |
| {{key:F2}} | On a step with a main number, change the number in its row. On every other row (a folder, a sketch, a step without a number, a named spot), rename it in the row |
| {{key:Shift+F2}} | Rename any row in place, a step with a number too |

In the box, {{key:Enter}} keeps what you typed and {{key:Esc}} keeps the old value. An empty name is not taken. A rename is one undo step, and the right-click menu of a row has {{ui:Rename}} too. The arrow keys, {{key:Home}} and {{key:End}} work the same way in an assembly's parts, in the steps listed under a body and in the parts list shown as a tree. {{key:F2}} also renames a part, a sub-assembly or a rigid group of an assembly, and a body on its row in the Bodies list.

| Mouse | Action |
|---|---|
| Click | Select a plane or feature |
| Double-click a sketch | Open it |
| Double-click a feature's number | Change it in the row |

## In an assembly

| Key | Action |
|---|---|
| {{key:J}} | Start a joint: then click a flat face on each of two parts |
| {{key:F}} | Fit |
| {{key:Esc}} | Cancel the joint you started, or clear the selection |
| {{key:Delete}} | Remove the selected part or joint |
| {{key:Backspace}} | Remove the selected part or joint |
| {{key:Mod+Z}} / {{key:Mod+Y}} | Undo and redo in the assembly's own list |
| {{key:Mod+D}} | Duplicate the selected part (same part, beside the others) |
| {{key:Mod+C}}, then {{key:Mod+V}} or {{key:Mod+Shift+V}} | Copy a part, paste it beside the others or in the same place |

Mouse in the view: as in the 3D view above. Click a part to select it. Double-click a part in the list to edit it.

## In the Script workspace

| Key | Action |
|---|---|
| {{key:F5}} | Run the script (in the editor, the panel or the view) |
| {{key:Mod+Enter}} | Run the selected lines, or the line the cursor is on |
| {{key:Tab}} / {{key:Shift+Tab}} | Indent / outdent the selected lines. To leave the editor with the keyboard, press {{key:Esc}}, then {{key:Tab}} |
| {{key:Mod+/}} | Comment the selected lines out, or back in |
| {{key:Mod+F}} / {{key:Mod+H}} | Find / find and replace in the script; {{key:Enter}} or {{key:F3}} next match, {{key:Shift+Enter}} or {{key:Shift+F3}} previous, {{key:Esc}} closes |
| {{key:Mod+Shift+[}} / {{key:Mod+Shift+]}} | Fold / unfold the block the cursor is on (a function, if, for, while … end) |
| {{key:Mod+Space}} | List completions for the name you are typing (it also opens after two letters); {{key:Up}} / {{key:Down}} choose, {{key:Enter}} or {{key:Tab}} takes one, {{key:Esc}} closes |
| {{key:Enter}} in the line under the console | Run that one statement; {{key:Up}} and {{key:Down}} bring back earlier ones |
| {{key:F}} | Fit the view to what scripts show |

See [Write and run scripts](topic:craftscript).

## Shortcuts the browser may take

- {{key:Mod+Y}} in Safari may open the history: use {{key:Mod+Shift+Z}} to redo.
- {{key:Mod+D}} is the browser's bookmark key: PartCraft takes it while the app has the focus, and leaves it alone while you type in a box.
- {{key:Mod+P}} is the browser's print key: PartCraft takes it and prints the drawing, not the app page. While a dialog is open it stays the browser's.
- {{key:F11}} and {{key:Mod+Plus}} / {{key:Mod+Minus}} are the browser's full screen and page zoom, not PartCraft's. Use {{key:Ctrl+Shift+F}} for full screen and the wheel for the model.
- Function keys on many laptops and Macs need the Fn key: press Fn+{{key:F1}} for help, or use the {{ui:Help}} button.

Touch and trackpad gestures: [Trackpad, touch and small screens](topic:trackpad-and-touch).

## Where Move lives

Move lives in the Features group's {{ui:More}} menu as {{ui:Move body}}, in the {{ui:Move}} box where you type ΔX, ΔY and ΔZ, and as {{ui:Drag to move}} arrows on the part.

## When the working card is up

While the working card is on screen, {{key:Esc}} does what its Stop button does: it stops that job (the newest card, if several are up). It does nothing to a card that has no Stop button, and a text box or a dialog that has the focus keeps its own {{key:Esc}}. Work that never opens the card is not covered.

Some long jobs that run in the background, such as reading a Revit or STEP file with its add-on, also have a {{ui:Hide}} button on the card. Press it to keep working: the card becomes a small pill at the bottom right that says how many jobs run, with the newest one's name and progress. Press the pill (or reach it with {{key:Tab}} and press {{key:Enter}}) to list the jobs, each with {{ui:Stop}} where it can be stopped, and {{ui:Show}} to bring its card back. {{key:Esc}} closes the list and never stops a hidden job. When a hidden job ends, is stopped or fails, a short note says so, and the sound for long jobs plays if you turned it on in Settings. A job that needs the whole window has no {{ui:Hide}}.

## Find a command: other words, pins, typing over the view

{{key:Ctrl+K}} opens Find a command. Besides a command's own name it knows the words other programs use for it, such as "pad" or "pocket", and the line under the name says **matches: the word**. A match on the name itself always ranks first, and every word you type must still match. The word lists are a first guess from common usage and have not yet been checked with daily users of those programs.

- **Pin** a command with the star on its row: up to six, shown first when the box is empty. Drag a pinned row, or press {{key:Alt+Up}} or {{key:Alt+Down}}, to reorder them. Pins are kept in this browser, for each app.
- **Options** are behind the gear in the box. **Open by typing** (off by default): with the view focused and no box or command line waiting for typing, a letter opens the box with that letter. A single-key command of your key set always wins, so that letter still runs the command. In an open sketch the sketch's own tool letters (such as L, R, C, D and Q) keep working too. **Open at the pointer** opens the box where the pointer is, kept inside the window. **Your own words** adds a word of yours for a command, and removes it again.

Reading another program's shortcut or alias file is not built.
