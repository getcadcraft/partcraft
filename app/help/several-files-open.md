---
title: Several files open at once: tabs
summary: Open more than one part or assembly in one window, each in its own tab with its own undo steps, view, unsaved mark and recovery copy; how to open, switch, reorder and close, and what a tab keeps.
section: tasks
order: 109
keywords: tabs, several files open, many parts open, switch between parts, open two parts, tab, close tab, ctrl+tab, undo per file, recover, assembly and part open together
---

## What you'll do

Keep a part and the assembly it sits in, or two parts you are comparing, open in the same window. With one file open nothing looks different. From the second file on, a strip of tabs appears above the 3D view.

## Open, change and close

1. {{ui:File}} › {{ui:Open}} (or drop a file, or {{ui:File}} › {{ui:New}}) now **adds a tab** and brings it to the front. The file that was in front waits in its own tab, with its changes.
2. Click a tab to go to it. The file is built again and shows at the view it had when you left. {{key:Mod+Z}} undoes the steps of the file in front, never another one's.
3. A dot on a tab means the file has changes that are not saved. {{ui:Save}} writes the file in front, to its own file.
4. The x on a tab closes it. When the file has unsaved changes, the question is the one {{ui:File}} › {{ui:Close}} asks: save first, discard, or cancel. {{ui:Close}} closes the tab in front. When the last tab closes, a new empty part is left, as before.

A new part that you have not touched is reused: {{ui:Open}} or {{ui:New}} replaces it instead of adding a neighbor.

## Move around

- Drag a tab to a new place. The drag starts after 5 pixels; Esc puts the tab back.
- {{key:Ctrl+Tab}} goes to the next tab, {{key:Ctrl+Shift+Tab}} to the one before. Both are commands in {{ui:Settings}} › {{ui:Shortcuts}}, so you can give them other keys (some browsers keep Ctrl+Tab for their own tabs).
- With a tab focused, the arrow keys move between tabs; Delete closes the tab.
- When the strip is full it scrolls sideways. Hold the pointer over a tab to see the file name.
- At most **12** files can be open at once. Close one to open another.

## An assembly and one of its parts

You can open an assembly in one tab and a part it uses in another. Each has its own undo steps. When you change the part and save it, then go back to the assembly, the assembly tells you that the file of the part changed, in the same words it uses for a linked part changed on disk.

## Recovery

Every tab with changes keeps a recovery copy of its own. If the page is closed or crashes, the next start lists them all under {{ui:Recover your work}}, and each one you recover opens in a tab of its own. Leaving the page asks when any tab has unsaved changes.

## What a tab keeps, and what it does not

A tab keeps what the file holds: features, undo and redo steps, the view, the unsaved mark and the file it is saved to. **A change of tab builds the file again**, so a large part takes a moment (the time is about that of opening it).

What is not in the file is not kept for each tab: a study's results, a toolpath you made in Manufacture, a measurement on screen, the open sketch (a sketch, a drawing sheet or picking is closed when you change tab, as when you open a file) and the point Revert goes back to. Run a study again when you come back.

A tab is not changed while a part is still being built: wait for the build to end. Inside another program's window (a part opened from a building or a board), one file is handed over and there are no tabs.

See also [Files: open, save and export](topic:files).
