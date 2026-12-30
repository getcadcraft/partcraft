---
title: A sub-assembly from a script
summary: A short script builds a whole sub-assembly, its parts and joints, from a few values. A dialog made from those values shows the result while you change them, and you can change them again later.
section: tasks
order: 112
keywords: generated sub-assembly, sub-assembly script, script assembly, wardrobe, cabinet, drawers, doors, shelf unit, hinged lid, parametric assembly, furniture, asm_part, asm_joint, asm_box, asm_copy, asm_place, edit values, edit script, break link, changed by hand
---

A **generated sub-assembly** is built by a script: it makes the parts, stands them in place and joins them. You give it a few values, such as a width and a number of drawers. It is in the lab. To try it step by step, follow [Build a wardrobe from a script](topic:wardrobe-walkthrough).

## Insert one

1. Open or start an [assembly](topic:build-assembly).
2. On the {{ui:Assembly}} tab, choose {{ui:Insert a generated sub-assembly}}, beside {{ui:Insert a sub-assembly}}. (In the toolbar layouts the button is {{ui:Generated sub-assembly}}.)
3. Pick a script: **Wardrobe**, **Shelf unit**, **Frame with a hinged lid**, or a script file of your own.
4. Change the values. The result shows in the view while you do; a small wheel turns while the script runs, and a slow script keeps showing the last result until it is ready.
5. Choose {{ui:OK}}. {{ui:Cancel}} leaves nothing.

It is one sub-assembly in the tree, marked **script**. Its doors turn and its drawers slide like any joint: select a door and drag it, or set the joint's value. Equal boards are one line in the parts list.

## Change it later

Right-click its line in the tree, or select it and use the buttons in Properties.

- {{ui:Edit values}} opens the same dialog. Parts and joints keep their identity by their **key**, so a joint you made from another part to the wardrobe's side stays. When a part no longer exists (a drawer fewer), the dialog names the joints that will be removed, before you choose OK.
- {{ui:Edit script}} opens the dialog with the script's text. {{ui:Apply script}} runs it; an error is named by its line, and the last good result stays.
- {{ui:Break link}} makes it an ordinary sub-assembly. The script is dropped.

Each change is one Undo step. If you changed parts inside by hand (edited a board or moved it), PartCraft asks first: build again and lose those changes, or break the link. The [Code view](topic:code-view) shows it as one block that cannot be edited as text.

## Write a script

Scripts are written in CraftScript, Lua, Python or TypeScript, the same as a [script step](topic:script-feature), and declare their values the same way. In Lua, Python and TypeScript the calls can be written as `cs.asm_box(…)`; CraftScript and TypeScript take the plain name. In Python the calls go inside `def part(…):`, whose named arguments are the values, for example `def part(drawers=(3, 0, 6)):`. Lengths are in millimeters; x runs across, y up, z to the front.

| Call | What it does |
| --- | --- |
| `asm_part(key, name)` | a new part; the calls below give it bodies, in the part's own coordinates |
| `asm_box(key, [x y z], [w h d])` | a box from its low corner |
| `asm_cylinder(key, [x y z], 'x', radius, length)` | a cylinder along x, y or z |
| `asm_prism(key, [x y z], points, depth)` | a flat outline pushed along z |
| `asm_mesh(key, mesh)` | a triangle mesh made by the other script calls |
| `asm_copy(source_key, key)` | the same part again: one line in the parts list |
| `asm_place(key, [x y z], [rx ry rz])` | where it stands; turns in degrees |
| `asm_joint(kind, key, a, b, 'at', P, 'axis', N, 'min', m, 'max', M)` | a joint: fixed, hinge, slider, cylindrical, planar, ball or pinslot |
| `asm_couple(type, driver_key, driven_key, …)` | a gear, rack or screw coupling between two joints |

`P` is a point of the sub-assembly, or a face or edge of the first part: `'left'`, `'right'`, `'top'`, `'bottom'`, `'front'`, `'back'`, `'center'`, or two of them for an edge, such as `'left front'`. With `'of', 'a'` (or `'b'`) a point is in that part's own coordinates, and `'atB'` gives the second part's face or point, which is then brought onto the first. A tangent joint cannot be made by a script.

**Keys are identity.** Give each part and joint a key that stays the same when values change, such as `drawer-3`. The order of the calls does not matter to what is kept.

```
% input width = 600 in 300..1200 step 10
asm_part('side', 'Side'); asm_box('side', [0 0 0], [18 700 300]);
asm_part('door', 'Door'); asm_box('door', [0 0 0], [width 700 18]);
asm_place('door', [18 0 300]);
asm_joint('hinge', 'door-hinge', 'side', 'door', 'at', [18 350 300], 'axis', [0 -1 0], 'min', 0, 'max', 110);
```

## Limits

- A generated sub-assembly that sits inside another sub-assembly is not built again there. Open that one's own file, or take it out. Up to 200 parts and 200 joints a script.
- In TypeScript, the `part` calls (sketch, extrude, hole, fillet …) made after `asm_part` are history steps of that part, so a part can have exact holes and rounds. A sketch or step of one part cannot be used in another.

## Command line and assistants

`partcraft generate wardrobe --set drawers=2 -o wardrobe.partcraft-asm.json` writes an assembly file from a script and values. A connected assistant has `assembly_generate` and `assembly_generated_set`.
