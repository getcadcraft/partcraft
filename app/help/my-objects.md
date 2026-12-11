---
title: Your own objects in PartCraft
summary: Keep objects in a private list that only you can see, use one as a body of the open part, or save it back out as an object file.
section: tasks
order: 200
keywords: library, my objects, private objects, object file, item.json, use as a part, body, 3d shape, box, mesh, import
---

## What you'll do

My objects is your own list of Library objects. Only you (and staff, for takedowns) can see it. PartCraft lists them and keeps them for you; {{ui:Use as a part}} adds one to the open part, and {{ui:Save the file}} gives one back as an object file that another app's Library takes.

## Steps

1. Open {{ui:Edit}}, then {{ui:More}}, then {{ui:My objects}}. In the Feature tree style it is in the {{ui:Clipboard}} panel of the {{ui:View}} tab, under its arrow.
2. If it asks, choose {{ui:Sign in to the library}} and approve the sign-in in the window that opens. The sign-in lasts for this browser session.
3. To add an object, choose {{ui:Keep a file}} and pick an object file (`.json`, the file an object is saved as in the Library). Pick several at once to keep them together.
4. Search by name, maker or model, and read the object's drawing, maker, model and version on its card.
5. Choose {{ui:Use as a part}} or {{ui:Save the file}} on a card.
6. To take an object out of the list, choose {{ui:Remove}} and confirm. The number above the list shows how many you keep.

## What {{ui:Use as a part}} does

The object's 3D shape (a box, or a mesh) is added to the open part as a body, the same way a mesh or STEP file is. Object files are in millimeters, with z up, and the body keeps the place and size the file gives. A part with nothing in it takes the object's name. {{ui:Undo}} takes the body away in one step.

Two cases add nothing, and PartCraft says why: an object that is only a flat drawing has no 3D shape, and a mesh that is not a closed solid (its surface has gaps) would not be a solid. {{ui:Save the file}} still works for both. Finish a sketch, assembly or drawing you are in first.

## What {{ui:Save the file}} does

It downloads the object as `<name>.item.json`. Open that file in an app that places objects (CadCraft, BimCraft, ModelCraft) under {{ui:Files}} in its Library panel.

## Folders and keeping a folder on this computer

Sort your objects into folders (up to four levels): choose {{ui:New folder}}, then drag an object or a folder onto a folder row, or use {{ui:Move to}} on a card. {{ui:Rename}} and {{ui:Remove folder}} work on a folder; removing a folder moves its objects up one level and deletes none. Search looks through every folder. Folders are saved on your account, so they show in every app that has My objects.

On a folder, {{ui:Keep on this computer}} stores its object files in this browser, with a mark that shows the room taken. With no connection the kept folders still list and their objects can still be used. {{ui:Refresh}} brings in changes and {{ui:Stop keeping}} frees the room. If the browser has no room or refuses to store files, nothing is stored and the panel says so.

## Good to know

- Objects stay on your account, not in the part file you are working on. A body you add is an ordinary body of the part, not a link back to the object.
- {{ui:Sign out of the library}} forgets the sign-in in this browser tab.
- Objects kept in one app are there in every app that has My objects.
