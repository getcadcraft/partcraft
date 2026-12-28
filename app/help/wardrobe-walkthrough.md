---
title: Build a wardrobe from a script
summary: A short walk through a generated sub-assembly in the lab: insert the wardrobe, add a drawer, open a door and a drawer, then make it wider.
section: tasks
order: 203
keywords: wardrobe, walkthrough, tutorial, generated sub-assembly, script, cabinet, furniture, doors, drawers, edit values
---

## What you will do

You will put a wardrobe into an assembly from a script, move its door and drawer, and then change its size. You need no file of your own. This is in the lab. For every rule in one place, see [A sub-assembly from a script](topic:sub-assembly-from-a-script).

## 1. Open an empty assembly

1. Choose {{ui:New}}, then {{ui:Assembly}}.
2. On the {{ui:Assembly}} tab, choose {{ui:Insert a generated sub-assembly}}. (In the toolbar layouts the button is {{ui:Generated sub-assembly}}.)

## 2. Choose the values

1. Leave {{ui:Script}} at **Wardrobe**.
2. Set **drawers** to `4`. The view follows, and the dialog counts 14 parts and 6 joints.
3. Choose {{ui:OK}}. The tree shows one line, **Wardrobe<1>**, marked **script**.

## 3. Open a door and pull a drawer

1. Click the left door to select it, then drag its free edge forward. It swings on its hinge and stops at 110 degrees.
2. Click a drawer front, then drag it forward. It slides out as far as its travel.
3. A card tells you what was pulled and which joints are at a limit. Choose {{ui:Close}}.

## 4. Change it later

1. Click the **Wardrobe<1>** line in the tree.
2. In {{ui:Properties}}, choose {{ui:Edit values}}.

## 5. Make it wider

1. Set **width** to `1200` and **drawers** to `2`. The dialog now counts 12 parts and 4 joints.
2. Choose {{ui:OK}}. One {{ui:Undo}} would bring the narrower wardrobe back.

## Good to know

- A joint you make from another part to the wardrobe stays when you change its values, as long as the part it holds still exists. If one would be removed, the dialog names it before you choose OK.
- If you change a board inside by hand, {{ui:Edit values}} asks first whether to build it again or to break the link to the script.
- The same list has a **Shelf unit** and a **Frame with a hinged lid**, and takes a script file of your own.
