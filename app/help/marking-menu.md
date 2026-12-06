---
title: Marking menu
summary: An optional ring of up to eight commands that opens round the pointer: move toward one and let go. Switch it on in Settings, open it with a right click or a key, and edit each ring.
section: tasks
order: 97
keywords: marking menu, ring menu, pie menu, radial menu, right click, flick, gesture, context menu, shortcut, commands at the pointer, settings
---

The **marking menu** is a ring of up to eight commands that opens round the pointer. You move toward one command and let go: with practice it becomes a flick you make without looking. It is **off by default**, so nobody's mouse habits change unasked.

## Switch it on

Open Settings ({{key:Mod+,}}), the PartCraft tab, **Marking menu**, and tick **Marking menu**. Then choose how it opens:

- **Right click (and the key)**: a right click that does not move opens the ring at the pointer, and {{key:Shift+M}} opens it too.
- **The key only**: only {{key:Shift+M}} opens it. The right button keeps its old job.

Switching it on changes what a right click does in the 3D view and in a sketch with no tool running. With it off, the pointer works exactly as before and no ring ever appears.

## Use it

1. Right-click where you are working (or press {{key:Shift+M}} with the pointer there). The ring opens round the pointer and stays inside the window, even in a corner.
2. Move toward a command: it lights. Let go (or click) to run it. A click in the middle, or well outside the ring, or {{key:Esc}}, closes it.
3. A command that cannot run just now shows grayed and does nothing.

**Flick.** Press the right button, move at least 24 pixels toward a command and let go within a fifth of a second: the command runs without the ring being drawn, and its name flashes at the pointer. The view stays where it was. A slower drag, or one shorter than that, pans as it always did: a right press that moves more than 4 pixels and is not a quick flick is a pan.

**With the keyboard.** Open the ring with {{key:Shift+M}}, go round it with the arrow keys (or {{key:Tab}}), run with {{key:Enter}}, close with {{key:Esc}}. Focus goes back where it was. The ring is a menu with menu items, so a screen reader names it and its commands.

## The four rings

Which ring opens depends on what you are working on.

| You are | The ring holds, from the top clockwise |
|---|---|
| In the 3D view with nothing picked | New sketch, Extrude, Measure, Revolve, Fit, Hole, Fillet, Section view |
| With a face picked | New sketch, Extrude, Cut, Shell, Hole, Look at, Measure, Fit |
| With an edge picked | Fillet, Chamfer, Measure, Shell, Fit, Look at, New sketch, Section view |
| In a sketch with no tool running | Line, Circle, Rectangle, Arc, Dimension, Trim, Construction, Finish sketch |

In a sketch while a tool is running, a right click still ends the tool's step (a line chain, for example) and opens nothing. {{key:Shift+M}} opens the sketch ring then too.

## Edit a ring

In Settings, **Marking menu**, pick a ring under **Edit the ring for**, then choose a command for each of the eight directions from the list of every command in the app. Choose the empty entry to leave a direction without a command, or the default entry to take the original back. **Reset to defaults** puts every ring back. The rings are stored with your other settings in this browser, not in the part file.

## Not covered

Touch and pen (a long press) do not open the ring: use the key. The other apps do not have it yet. A trackpad without a right button has no right click: use {{key:Shift+M}}. A list-style context menu, with its commands in a vertical list, is still not built.

Related: [Keys and mouse](topic:menus-keys-and-mouse), [Keyboard shortcuts](topic:keyboard).
