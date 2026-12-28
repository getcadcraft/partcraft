---
title: Copy, paste and duplicate
summary: Copy sketch geometry, features and assembly parts; paste where you click or in place; duplicate in one step; and what comes along with a copy and what does not.
section: tasks
order: 95
keywords: copy, paste, cut, duplicate, clipboard, copy to drawing, paste from drawing, dxf, cadcraft, paste in place, select all, select none, delete, ctrl c, ctrl v, ctrl d, instance, component, copy sketch, copy feature, copy part
---

The {{ui:Edit}} group in the toolbar holds {{ui:Undo}}, {{ui:Redo}}, {{ui:Copy}}, {{ui:Paste}} and a {{ui:More}} menu with {{ui:Cut}}, {{ui:Copy}}, {{ui:Paste}}, {{ui:Paste in place}}, {{ui:Duplicate}}, {{ui:Delete}}, {{ui:Select all}} and {{ui:Select none}}, each with its key. What they copy depends on where you are: geometry in an open sketch, a feature in the history, or a part in an assembly.

A grayed-out item cannot act right now. Hover over it: its tooltip says why, for example "Select sketch geometry first" or "The clipboard holds Sketch2 and Extrude2: features paste into the history, so exit the sketch first".

| Action | Key | In a sketch | In the history | In an assembly |
|---|---|---|---|---|
| Copy | {{key:Mod+C}} | The selected points and curves | The selected step, or several steps picked together | The selected part |
| Cut | {{key:Mod+X}} | Copy, then delete them | Copy, then delete the feature | Copy, then remove the part |
| Paste | {{key:Mod+V}} | The copy follows the pointer; click where it goes | Adds the copy at the end of the history | A new copy beside the other parts |
| Paste in place | {{key:Mod+Shift+V}} | At the same coordinates | Same as Paste | In the same place as the copied part |
| Duplicate | {{key:Mod+D}} | Copy and move in one go; the clipboard is left alone | A second copy right after you | A second copy beside the other parts |
| Delete | {{key:Delete}} | The selection | The feature (asks if others use it) | The part or joint |
| Select all | {{key:Mod+A}} | Everything in the sketch | Not available | Not available |
| Select none | {{key:Esc}} | Clears the selection | Clears the selection and picks | Clears the selection |

Every paste, duplicate and cut is one step in the undo list: {{key:Mod+Z}} takes it back, {{key:Mod+Y}} puts it back.

## In a sketch

1. Select what to copy: click it, {{key:Shift}}+click for more, drag a window, or press {{key:Mod+A}} for everything.
2. Press {{key:Mod+C}} or choose {{ui:Copy}}. The status bar says what was copied.
3. Press {{key:Mod+V}} or choose {{ui:Paste}}. A dashed copy follows the pointer, held by its middle. It snaps to points: put a copied circle's center on a point by clicking that point.
4. Click where it goes. The pasted geometry stays selected, so you can drag it or add relations to it straight away. {{key:Esc}} cancels the paste.

What comes along:

- A copied line, circle or arc brings its own end points and center.
- Relations and dimensions **between copied items** come along: a copied rectangle is still a rectangle, with its sizes.
- Relations **to geometry you did not copy**, and to the origin, are dropped. The status bar counts them: "2 relations to geometry outside the copy will not come along". So a pasted copy is free to move until you tie it in with relations or dimensions.
- A fixed point stays fixed, at its new position.

{{ui:Paste in place}} puts the copy exactly on the original's coordinates, in this sketch or in another one: handy to bring a profile from one sketch into another. In the same sketch the copy lies on top of the original; drag it away.

{{ui:Duplicate}} ({{key:Mod+D}}) copies the selection and starts placing it at once, without touching what is on the clipboard.

:::tip
To repeat a hole center or a slot several times, copy it once and paste it several times: every {{key:Mod+V}} starts a new copy that follows the pointer.
:::

## In the history

1. Click a step. To copy several, Shift-click another to take the steps between them, or Ctrl-click (⌘-click on a Mac) to add or remove single steps.
2. {{key:Mod+C}} copies them. An extrude, revolve or hole brings its sketch with it.
3. {{key:Mod+V}} adds the copies at the end of the history (at the rollback bar when you have rolled back), in the same order, with new names such as Sketch3 and Extrude2.

What can be copied: sketches, extrudes, revolves, holes, patterns (linear, circular, at points), mirrors, fillets, chamfers and shells. Other steps cannot yet, and imported solids cannot.

**Links inside the group stay inside the group.** A pasted sketch on a face of a pasted extrude sits on the new face, and a pasted pattern repeats the pasted hole. The copy is separate: changing the original does not change it. One {{key:Mod+Z}} takes the whole group back.

- **A pattern or mirror** copies only together with what it repeats. Otherwise PartCraft names the step to add to the selection. A mirror of the whole body needs every solid step before it.
- **A fillet, chamfer or shell** keeps its size but not its edges or faces: names picked on one solid could match the wrong ones on another. The pasted step is flagged in the history and waits. Select it, choose {{ui:Pick edges}} or {{ui:Pick faces}}, click them, then {{ui:Done picking}}.
- **A link to a step you did not copy** (the face a sketch sits on, the line a pattern runs along) is kept when that step is in the part you paste into: the same part, unchanged or not. In another part it is replaced by a default (the front plane, the X direction and so on) and the status bar says so; set it in the right panel.
- **Equations** that drive a copied size are not copied: the copy takes the number it has now.

A copy sits on the same plane or face as the original, so it builds on top of it and the part looks the same. Select a pasted sketch and change its plane in the right panel, or open it and drag or re-dimension the profile, to move the copy.

- Paste into **another part**: open that part and press {{key:Mod+V}}.
- {{ui:Duplicate}} does copy and paste in one step, inside the same part.
- {{ui:Cut}} copies the steps, then deletes them (asking first).

## In an assembly

1. Click a part in the view or in the list on the left.
2. Choose {{ui:Duplicate}} ({{key:Mod+D}}), or {{key:Mod+C}} then {{key:Mod+V}}.

The new copy is the **same part**: edit one and every copy changes. It appears 20 mm to the right of everything already in the assembly, turned the same way as the copy, and stays there until a joint places it. {{ui:Paste in place}} ({{key:Mod+Shift+V}}) puts it exactly where the copied part is; join it to move it (a slider joint's offset pushes it along).

Pasting a part copied from another assembly brings the part along, the same as {{ui:Insert}} from its file. {{ui:Add copy}} in the Assembly group does the same as {{ui:Duplicate}}, and works with nothing selected (it copies the last part).

## Sketch curves to and from a drawing

**Sketch to drawing.** In a sketch, select and press {{key:Mod+C}}. Besides PartCraft's own copy, the curves go on the computer's clipboard as DXF text in millimeters. In CadCraft (or another program that pastes DXF text) press {{key:Mod+V}} and click where they go: lines, arcs and circles arrive at their real size, and construction curves are on a layer named CONSTRUCTION. Relations and dimensions stay in PartCraft. A drawing set to other units, such as inches, gets the curves rescaled so they keep their real size, and it states the scale. Splines and ellipses arrive as polylines, sketch text as outlines.

If CadCraft still holds a copy of its own from before (after a reload, or copied in another tab), {{key:Mod+V}} pastes that one. Run {{cmd:PASTESPEC}} there and choose the DXF text.

**Drawing to sketch.** In CadCraft, select objects and press {{key:Mod+C}}. In an open PartCraft sketch press {{key:Mod+V}}: the curves follow the pointer, held by their middle, and a click puts them down as one undo step. Lines, arcs, circles and points come as they are; a polyline becomes lines and arcs; splines and ellipses come as splines; blocks come as their curves. Ends that meet are joined into one point. Sizes follow the drawing's units (a drawing with no units set is read as millimeters), and curves on a layer named CONSTRUCTION come in as construction geometry. Text, dimensions, hatches and other things a sketch does not take are left out, and the status bar counts them. DXF text copied from another program pastes the same way.

Whichever is newer is pasted: your own PartCraft copy, or the drawing's. {{ui:Paste in place}} and {{ui:Duplicate}} use PartCraft's own copy only.

The browser may ask to let the page read the clipboard the first time. If it refuses, copy and paste inside PartCraft work as before and the status bar says drawings could not be reached. This was checked in Chrome; other browsers may refuse or ask each time.

## The clipboard

- Apart from sketch curves (above), it is PartCraft's own clipboard, not the computer's: features and assembly parts cannot be pasted into another program, or text into PartCraft's views.
- It is kept in this browser, so another PartCraft tab can paste what you copied. It is read back and checked like an opened file; anything damaged or from another version is refused.
- A part with a large imported STEP file may be too big for the browser to keep: it then pastes only in this tab.
- In a number box or the help search, {{key:Mod+C}} and {{key:Mod+V}} copy and paste text as usual.

On the drawing sheet, copy and paste are not available yet; {{ui:Delete}} and {{ui:Select none}} work on the selected symbol. See [Not built yet](topic:not-built-yet).
