---
title: Design a BimCraft element and save it back
summary: A part sent from BimCraft opens with the building around it, gray and read-only. Change it, then save it back so BimCraft can accept the new shape.
section: tasks
order: 91
keywords: bimcraft, solid, extrusion, csg, bim, element, send, save back, link, building, context, neighbours, support, bracket, ifc, accept, neighbors
---

## What you'll do

Work on a part that came from a BimCraft model, in its place in the building, and send the new shape home.

## Steps

1. In BimCraft pick an element and choose {{ui:Part links}} › {{ui:Send to PartCraft}}. PartCraft opens it as a new part. The status bar says it is a BIM element.
2. The elements around it (within 3 m) are drawn gray. They are there to design against. You cannot pick or change them, and they are not saved in the part file.
3. Change the part like any other: cut, add, drill, mirror. Its origin and axes are the element's own, so the part goes back to where it stood.
4. Choose {{ui:File}} › {{ui:Export}} › {{ui:Save back to BimCraft}}. The status bar says which revision you sent.
5. In BimCraft the element shows as changed until the person there accepts it.

## What you should see

- The part keeps its link in the file. Open it later and the status bar still says it is a BIM element. The gray building comes back while the browser still holds the package it was sent with.
- Saving back again sends revision 2, 3 and so on. BimCraft keeps the newest.

## Good to know

- The shape always goes back as a mesh in millimeters, in the element's own axes. When the element was a straight prism and you only added extrudes and holes, the part's history goes too, as solids: BimCraft can then keep the element as an extrusion with each feature added or cut. The status bar says which went.
- Fillets, chamfers, patterns, mirrors, revolves, tapered, twisted or thin-wall extrudes, holes with a far side and the rest stay in PartCraft, and the shape goes as a mesh only.
- {{ui:Save back to BimCraft}} does nothing for a part that did not come from BimCraft.
- A part with no solid yet has nothing to send.
- Both apps must be open in the same browser: nothing is uploaded, the two pages pass the element between them.
