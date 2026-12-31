---
title: Several files open at once: tabs
summary: Open more than one part or assembly in one window, each in its own tab with its own undo steps, view, unsaved mark and recovery copy; how to open, switch, reorder and close, and what a tab keeps.
section: tasks
order: 109
keywords: tabs, several files open, open several files, multiple files, open many files, drop several files, many parts open, switch between parts, open two parts, tab, close tab, ctrl+tab, undo per file, recover, assembly and part open together
---

## What you'll do

Keep a part and the assembly it sits in, or two parts you are comparing, open in the same window. With one file open nothing looks different. From the second file on, a strip of tabs appears above the 3D view.

## Open, change and close

1. {{ui:File}} › {{ui:Open}} (or drop a file, or {{ui:File}} › {{ui:New}}) **adds a tab** and brings it to the front. The file that was in front waits in its own tab, with its changes.
2. Click a tab to go to it. The file is built again and shows at the view it had when you left. {{key:Mod+Z}} undoes the steps of the file in front, never another one's.
3. A dot on a tab means the file has changes that are not saved. {{ui:Save}} writes the file in front, to its own file.
4. The x on a tab closes it. When the file has unsaved changes, the question is the one {{ui:File}} › {{ui:Close}} asks: save first, discard, or cancel. {{ui:Close}} closes the tab in front. When the last tab closes, a new empty part is left, as before.

A new part that you have not touched is reused: {{ui:Open}} or {{ui:New}} replaces it instead of adding a neighbor.

## Open several at once

1. {{ui:File}} › {{ui:Open}} ({{key:Mod+O}}) lets you choose **several files** in one go. Part files, assemblies, STEP, meshes and every other kind that Open takes can be mixed. Choosing one file works as before.
2. They open one after another, each in its own tab, in the order your computer hands them over. The first of the new ones ends up in front.
3. A file that asks a question (units, up axis, how to read it) asks it in its turn, as it does alone. A file that is read into a part, such as a mesh or a STEP file, gets a part of its own, named after the file.
4. You can also **drop** several files on the 3D view. Some drops keep their own meaning: two or more STEP or zip files open [Open many STEP files](topic:open-many-step-files), and a folder or a KiCad board with its files opens as a board project. STEP files chosen with {{ui:Open}} go to tabs.
5. In the desktop app, files opened from the computer's file manager go to tabs in the same way.

**A file that is already open** is brought to the front, not opened a second time. This works when the app knows which file it is: a file chosen with {{ui:Open}} in a browser that keeps track of the file, or a file in the desktop app. A dropped file is known only by its name, so it opens again.

**The report.** When every file opened, the status line says how many. When there is more to say, a small list names the files that were already open, the files that could not be read (each with the reason; the others still open) and the files that did not fit.

**The limit.** At most 12 files can be open. When the tabs are full, the remaining files are named and not opened; nothing is closed to make room. Inside another program's window only the first file opens.

## Move around

- Drag a tab to a new place. The drag starts after 5 pixels; Esc puts the tab back.
- {{key:Ctrl+Tab}} goes to the next tab, {{key:Ctrl+Shift+Tab}} to the one before. Both are commands in {{ui:Settings}} › {{ui:Shortcuts}}, so you can give them other keys (some browsers keep Ctrl+Tab for their own tabs).
- With a tab focused, the arrow keys move between tabs; Delete closes the tab.
- Each tab keeps its own list of [steps an assistant made](topic:restore-points#steps-of-the-assistant).
- When the strip is full it scrolls sideways. Hold the pointer over a tab to see the file name.
- At most **12** files can be open at once. Close one to open another.

## An assembly and one of its parts

You can open an assembly in one tab and a part it uses in another. Each has its own undo steps. When you change the part and save it, then go back to the assembly, the assembly tells you that the file of the part changed, in the same words it uses for a linked part changed on disk.

## Recovery

Every tab with changes keeps a recovery copy of its own. If the page is closed or crashes, the next start lists them all under {{ui:Recover your work}}, and each one you recover opens in a tab of its own. Leaving the page asks when any tab has unsaved changes.

## What a tab keeps, and what it does not

A tab keeps what the file holds: features, undo and redo steps, the view, the unsaved mark and the file it is saved to. A part or an assembly opened from {{ui:Documents…}} also keeps its place in the project folder, so {{ui:Check in}} still means the right file after you open others. **A change of tab builds the file again**, so a large part takes a moment (the time is about that of opening it).

What is not in the file is not kept for each tab: a study's results, a toolpath you made in Manufacture, a measurement on screen, the open sketch (a sketch, a drawing sheet or picking is closed when you change tab, as when you open a file) and the point Revert goes back to. Run a study again when you come back.

A tab is not changed while a part is still being built: wait for the build to end. Inside another program's window (a part opened from a building or a board), one file is handed over and there are no tabs.

## With an assistant

In the lab build. While the Ask box is working on a question with your own key or local model, the part it was asked about stays in front: another tab cannot be chosen, no tab can be closed, and {{ui:Open}} and {{ui:New}} wait. The status line says *The assistant is working on this part. Stop it or wait.* Press {{ui:Stop}} in the Ask box and the tabs change at once (a change that is being made at that moment finishes first).

An assistant connected through Studio works on whichever part is in front. It can list the open parts and name the one it means, so that a change is refused when another part is in front ([Use PartCraft with AI assistants](topic:use-with-ai-assistants#several-parts-open)). No assistant can work on a part that is behind.

Suggested changes that still wait when you change tabs are closed, as when another file is opened; they are not applied to the other part.

See also [Files: open, save and export](topic:files).
