---
title: The view cube
summary: Click a face, edge or corner of the cube in the corner of the view to look from there, drag it to orbit, turn the compass ring, step around a face-on view, and go home.
section: tasks
order: 11
keywords: home view, set as home view, reset home view, opens at, roll view, level view, upright, tilt, saved view, named view, save view, bookmark a view, camera, Alt+1, view cube, viewcube, cube, compass, north, home view, standard views, top, front, right, iso, corner, edge, orbit, rotate view, axis icon, corner indicator, navigation
---

The view cube sits at the top right of the 3D view (not while sketching or on the drawing sheet). It turns with the view, so it always shows which way you are looking: {{ui:Top}} is the part's +Y side (the Top plane), {{ui:Front}} the +Z side (the Front plane faces you when you look at it), {{ui:Right}} the +X side. It stays see-through until you point at it.

## How the part is drawn {#display-style}

The {{ui:View}} menu (and the View tab's three dots) chooses how the part is drawn: {{ui:Shaded with edges}} (the usual picture), {{ui:Shaded, no edges}}, {{ui:Hidden line}} (the edges only, with the faces hiding the edges behind them), {{ui:Wireframe}} (every edge, nothing hidden) and {{ui:See-through}} (the faces about two thirds transparent, with their edges). Clicking and hovering work the same in every style: in a wireframe you can still click the middle of a face to pick it. The style is a view setting: it stays while you work and while the part rebuilds, it is not saved in the file, and PartCraft opens in {{ui:Shaded with edges}} again next time.

## Look from a side, an edge or a corner

1. Point at the cube. The part under the pointer lights up: the middle of a face, an edge (it lights on both faces that share it) or a corner (on all three faces).
2. Click it. The view turns to look from there, keeping the same middle and zoom.

There are 26 places to click: 6 faces ({{ui:Top}}, {{ui:Bottom}}, {{ui:Front}}, {{ui:Back}}, {{ui:Left}}, {{ui:Right}}), 12 edges and 8 corners. A corner gives the classic three-quarter view; an edge looks halfway between two faces.

Clicking {{ui:Front}}, {{ui:Top}} or {{ui:Right}} gives the same views as {{ui:Views}} in the toolbar, without the zoom to fit.

## Orbit by dragging the cube

Drag the cube to turn the view, the same as orbiting in the view itself. A drag is never taken as a click, so you can grab the cube anywhere.

With **Turning style** set to **Free** in [PartCraft settings](topic:settings), turning in the view may leave the part tilted or upside down: click any face, edge or corner of the cube (or a standard view) to stand it upright again. Dragging the cube itself always turns upright.

## Turn the view about the selection

To work on one small part of a large model, pick a face, edge or body and turn the view round it: in {{ui:Settings}} ({{key:Mod+,}}), {{ui:PartCraft}} tab, **Moving the view**, tick **Orbit about the selection** (off at the start; it is kept for next time). Turning (mouse, trackpad, touch, the arrow keys, a 3D mouse) then goes about the middle of the picked faces, edges or body, and that point stays where it is on the screen, so the picture does not jump when you start. A small cross marks it while you turn. Nothing picked: it turns about the middle of the view, as before. Moving and zooming do not change.

## The compass ring

The ring under the cube carries N, E, S and W.

- **Drag the ring** to turn the model about the vertical axis, as if it stood on a turntable. The ring follows the pointer.
- **Click a letter** to look from that side, keeping how steeply you look down. In a view from straight above, the letter you click goes to the bottom of the screen.

## Face-on views: arrows

When you look straight at a face, small arrows appear round the cube:

- The four **triangles** bring the face on that side to the front: the triangle above the cube shows the face that was at the top, and so on.
- The two **curved arrows** at the top right turn the picture a quarter turn clockwise or counter-clockwise, without changing which face you look at. Use them to turn a plan so that a long wall runs across the screen.

## Home and saved views {#home}

The house button at the top left of the cube and {{key:Home}} go to the design's home view. A design that has none goes to the three-quarter view and fits the part in, as before. Home views, roll and {{ui:Level view}} are in the lab build of PartCraft.

### Set the view a design opens at

1. Turn, pan and zoom to what a person should see first.
2. Right-click the view cube (or Tab to it and press the Menu key) and choose {{ui:Set as home view}}. The same command is under the arrow of the {{ui:Orientation}} group on the {{ui:View}} tab, under {{ui:Views}} in the CadCraft classic layout, and in Find a command ({{key:Mod+K}}).
3. Save the file. It now opens at that view, and the house button and {{key:Home}} go there.

To have the home view follow a saved view, open the {{ui:Views}} menu of the CadCraft classic layout, press the {{ui:⋯}} beside the name and choose {{ui:Set as home view}}. Then {{ui:Update to what I see now}} on that view moves the home view with it; deleting the view leaves the home view where it was.

{{ui:Reset home view}} takes it away again. Setting and resetting change the file, and {{ui:Undo}} takes them back.

A home view keeps the camera only: it does not hide or show anything. An assembly has its own home view; because it is a fixed camera, moving its parts does not move the view with them. An older PartCraft opens the file without the home view, and drops it if it saves it.

## Roll and level

{{key:Alt+left}} and {{key:Alt+right}} (Option on a Mac) roll the view about the line of sight, counterclockwise and clockwise. Without a keyboard, use {{ui:Roll view left}} and {{ui:Roll view right}} beside {{ui:Set as home view}} in the {{ui:Orientation}} group, or find them with Find a command. Each press is one **Roll step**: 15° at the start; change it in {{ui:Settings}} ({{key:Mod+,}}), {{ui:PartCraft}} tab, **Moving the view**. {{ui:Level view}} (right-click the cube, or the {{ui:Orientation}} group) stands the model upright again without moving your viewpoint. Looking straight down or straight up there is no upright to level to, and PartCraft says so. Rolling is in the 3D view only, not on a drawing sheet.

## Save a view by name

Keep the places you come back to: the underside, a close look at one detail, the whole part from the front left. Saved views are in the lab build of PartCraft.

1. Turn, pan and zoom to what you want to keep, and hide the bodies you do not want in it.
2. Save it. In the PRO-cad1 Ribbon layout, open the {{ui:View}} tab, press the arrow of the {{ui:Orientation}} group and choose {{ui:Save view}}. In the CadCraft classic layout, choose {{ui:Views}} › {{ui:Save view…}}.
3. The name box opens with {{ui:View 1}} (then {{ui:View 2}} and so on): type your own name, or press {{key:Enter}} to keep the one offered. A name another view has gets a number after it.
4. To go back, press Find a command ({{key:Mod+K}}), type the view's name and press {{key:Enter}}. The view glides there. With reduced motion set in your system, it changes at once.

{{key:Alt+1}} to {{key:Alt+4}} (Option on a Mac) go to the first four views in the list, as do {{ui:Go to saved view 1}} to {{ui:Go to saved view 4}} under the same arrow of the {{ui:Orientation}} group. They work in the 3D view, not while you sketch or on a drawing sheet. In the CadCraft classic layout the {{ui:Views}} menu also lists every view by name: click one to go to it.

### Try it on a box and lid

1. Start a new part and choose {{ui:Box and lid}} (see [Box and lid](topic:box-and-lid)). A box and its lid appear side by side.
2. Save the view and call it **Both pieces**.
3. Click {{ui:Top}} to look down into the box, roll the wheel to come closer, and save a second view called **From above**.
4. Turn the part anywhere. Press {{key:Alt+1}} for the first view and {{key:Alt+2}} for the second.
5. Save the file. Both views are in it when you open it again.

### What a view keeps

A view keeps the camera, which bodies were hidden and whether {{ui:Base planes}} was ticked. Going to it hides and shows bodies and sets {{ui:Base planes}} to match, so that tick stays as the view left it. Looking is not a change: it adds no Undo step and does not mark the file as changed. In the other workspaces only the camera moves.

### Rename, update or delete a view

The list that changes saved views is in the {{ui:Views}} menu of the CadCraft classic layout (choose the layout under {{ui:Settings}}, {{ui:Interface style}}). Right-click a name there, or press the {{ui:⋯}} beside it, to {{ui:Rename}}, {{ui:Update to what I see now}}, {{ui:Move up}}, {{ui:Move down}} or {{ui:Delete}} it. These and {{ui:Save view…}} change the file, and {{ui:Undo}} takes them back.

Views are saved in the file, up to 100 of them, with names up to 80 characters. An assembly keeps its own list, with the parts hidden in it. A body or part that has since been deleted is passed over. An older PartCraft opens the file without the views, and drops them if it saves it. A view also keeps which **sketches** are hidden. Hide a sketch with the eye at the end of its row in the history; the eye on a folder row hides every sketch and body in that folder (it sets the same hidden mark on each, nothing else), and shows them again. Hiding is for the 3D view only: the build, exports and drawings do not change. A sketch that is open for editing is always shown. An older PartCraft shows the sketch again (it ignores the mark).

### The Views panel, views in a file and views from another part

{{ui:Views panel}} (in the {{ui:Views}} menu) opens a list in the left panel with a small picture of each view (a number until a picture has been taken: the picture is made when a view is saved or updated and is not kept in the file), its name, and the buttons Go, Rename, Update, Move up, Move down and Delete. With a row selected: the arrow keys move, Enter goes to the view, F2 renames it and Delete asks before deleting. The panel and the menu show the same list.

{{ui:Save views to a file}} writes `<part> - views.pcviews.json`. In another part, {{ui:Load views from a file}} adds them: a name that already exists gets " 2", and one Undo takes the added views away. {{ui:Copy views from…}} lists the other parts open in other tabs of this browser that have saved views and does the same without a file. The cameras and the {{ui:Base planes}} tick always come along. What the views hid comes along only when they were made in this same part (the file records a fingerprint of the part's steps); for another part it is left out, because a body number there could be a different body, and the status line says so. Hidden items the part does not have are left out and counted. A file that is damaged is refused whole, in words. A part holds at most 100 views.


:::note
Hiding a single body of a part needs a kernel that tells bodies apart (the Exact Solids add-on); hiding parts in an assembly works with every kernel.
:::

## With the keyboard

{{key:Tab}} to the cube, then:

| Key | Does |
|---|---|
| {{key:left}} / {{key:right}} | choose a side, edge or corner round the cube, in eighth-turn steps (screen readers say which) |
| {{key:up}} / {{key:down}} | choose a higher or lower one, up to {{ui:Top}} or down to {{ui:Bottom}} |
| {{key:Enter}} or {{key:Space}} | look from the one chosen |
| {{key:Shift+left}} / {{key:Shift+right}} | turn the view a quarter turn about the vertical axis |
| {{key:Home}} | the home view |
| Menu key | {{ui:Go to home view}}, {{ui:Set as home view}}, {{ui:Reset home view}}, {{ui:Level view}} |
| {{key:Esc}} | leave the cube |

Keys pressed on the cube stay with the cube: they do not start PartCraft tools.

## Put the cube where you want it

Rest the pointer on the cube: a small dotted grip shows at its top edge. Drag the grip to move the cube anywhere in the view. Near a corner, the middle of an edge or an edge (within about 24 px) it snaps there with the usual margin; anywhere else it stays free. Dragging the cube itself still turns the view, and a click still picks a side. The axis icon stays where it is; drop the cube on it and the two swap sides.

The place is kept as a fraction of the view, so it holds when the window changes size and the cube never leaves the view. Each view of a split window uses the same place, and this browser remembers it.

With the keyboard: Tab to the grip, press {{key:Enter}} to start moving, use the arrow keys ({{key:Shift}} for bigger steps), then {{key:Enter}} to drop the cube or {{key:Esc}} to cancel.

To put it back, double-click the grip or press **Reset place** (it shows while the cube is off its corner). Choosing the cube at the top or the bottom in {{ui:Settings}} also puts it in that corner and clears the free place.

## Axis icon or nothing instead

Open {{ui:Settings}} ({{key:Mod+,}}), the {{ui:PartCraft}} tab, and set **Corner indicator** to {{ui:View cube}} (the start), {{ui:Axis icon}} (a small X, Y, Z marker at the bottom left: X red, Y green, Z blue) or {{ui:None}}. This browser remembers the choice. See [PartCraft settings](topic:settings#corner-indicator).

:::note
The cube shows the part as PartCraft builds it: Y up, so the cube's {{ui:Top}} is the Top plane. The compass letters are only for turning; a part has no north.
:::
