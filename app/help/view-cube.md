---
title: The view cube
summary: Click a face, edge or corner of the cube in the corner of the view to look from there, drag it to orbit, turn the compass ring, step around a face-on view, and go home.
section: tasks
order: 11
keywords: tangent edges, hide smooth edges, fillet lines, use as the view cube, body as view cube, back to the cube, own view cube, hold view, lock view, release view, level key, actual size, true size, 1:1, screen size, calibrate, home view, set as home view, reset home view, opens at, roll view, level view, upright, tilt, saved view, named view, save view, show in every open part, all open parts at once, bookmark a view, camera, Alt+1, view cube, viewcube, cube, compass, north, home view, standard views, top, front, right, iso, corner, edge, orbit, rotate view, axis icon, corner indicator, navigation
---

The view cube sits at the top right of the 3D view (not while sketching or on the drawing sheet). It turns with the view, so it always shows which way you are looking: {{ui:Top}} is the part's +Y side (the Top plane), {{ui:Front}} the +Z side (the Front plane faces you when you look at it), {{ui:Right}} the +X side. It stays see-through until you point at it.

## How the part is drawn {#display-style}

The {{ui:View}} menu (and the View tab's three dots) chooses how the part is drawn: {{ui:Shaded with edges}} (the usual picture), {{ui:Shaded, no edges}}, {{ui:Hidden line}} (the edges only, with the faces hiding the edges behind them), {{ui:Wireframe}} (every edge, nothing hidden) and {{ui:See-through}} (the faces about two thirds transparent, with their edges). Clicking and hovering work the same in every style: in a wireframe you can still click the middle of a face to pick it. The style is a view setting: it stays while you work and while the part rebuilds, it is not saved in the file, and PartCraft opens in {{ui:Shaded with edges}} again next time.

The style is one choice; the light and the background are another: see [3D look](topic:settings#3d-look). The direction and strength of each light can be set too: see [Light sources](topic:settings#light-sources).

### Tangent edges {#tangent-edges}

An edge where two faces run into each other without a corner, like each side of a fillet, is a tangent edge. {{ui:Tangent edges}} in the {{ui:View}} menu (and in Find a command, {{key:Mod+K}}) is ticked at the start; untick it and those lines are no longer drawn, on parts and on assemblies, in {{ui:Shaded with edges}}, {{ui:Hidden line}}, {{ui:Wireframe}} and {{ui:See-through}}. A tangent edge that is not drawn still lights up under the pointer and can be picked, and a picked one is drawn. In a wireframe a round part is then left with very few lines: that is expected. A body whose faces are not known (an opened mesh, or a copy changed by an assembly cut) keeps its lines. This browser remembers the choice; it is not saved in the file.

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

## Actual size {#actual-size}

{{ui:Actual size}} (beside {{ui:Fit}} in the {{ui:View}} tools, in the views menu and in the command search) zooms so that 1 mm of the part is 1 mm on your screen: hold the real thing next to it and compare. It works in the part, in an assembly and while you sketch. A part shown in inches comes out at its real size too. It is not offered on a drawing sheet, which has its own paper scale.

The first time on a screen a card asks how large the screen is. Choose one way:

- {{ui:A bank card}}: hold the card against the bar and drag the handle until the bar is as wide as the card (85.60 mm). The arrow keys move it by one pixel, with {{key:Shift}} by ten.
- {{ui:A ruler}}: measure the marked length with your ruler and type the millimeters.

Then press {{ui:Use this}}. {{ui:Not now}} assumes 96 pixels per inch, and the status line says {{ui:Actual size (screen not set)}}.

The status line shows {{ui:Actual size}} until the wheel, {{ui:Fit}} or another view changes the zoom. Turning the view keeps the zoom: lengths that face you stay true size.

The setting belongs to the screen. It stays on this computer and is never saved in the part or your account. Browser zoom and a changed display scale are allowed for: choose {{ui:Actual size}} again after changing them. A different monitor needs its own setting. See or redo it in {{ui:Settings}} › {{ui:PartCraft}} › {{ui:Screen size for Actual size}} ({{ui:Set again}}, {{ui:Forget}}).

## Home and saved views {#home}

The house button at the top left of the cube and {{key:Home}} go to the design's home view. A design that has none goes to the three-quarter view and fits the part in, as before. Home views, roll and {{ui:Level view}} are in the lab build of PartCraft.

### Set the view a design opens at

1. Turn, pan and zoom to what a person should see first.
2. Right-click the view cube (or Tab to it and press the Menu key) and choose {{ui:Set as home view}}. The same command is under the arrow of the {{ui:Orientation}} group on the {{ui:View}} tab, under {{ui:Views}} in the CadCraft classic layout, and in Find a command ({{key:Mod+K}}).
3. Save the file. It now opens at that view, and the house button and {{key:Home}} go there.

To have the home view follow a saved view, open the {{ui:Views}} menu of the CadCraft classic layout, press the {{ui:⋯}} beside the name and choose {{ui:Set as home view}}. Then {{ui:Update to what I see now}} on that view moves the home view with it; deleting the view leaves the home view where it was.

{{ui:Reset home view}} takes it away again. Setting and resetting change the file, and {{ui:Undo}} takes them back.

A home view keeps the camera only: it does not hide or show anything. An assembly has its own home view; because it is a fixed camera, moving its parts does not move the view with them. An older PartCraft opens the file without the home view, and drops it if it saves it.

## Turn one degree

{{key:Alt+Shift}} with an arrow key (Option and Shift on a Mac) turns the view one degree left, right, up or down. With the 3D view focused, {{key:Alt}} with {{key:Up}} or {{key:Down}} does the same up and down; in the feature list those keys still move the feature, and {{key:Alt+left}} and {{key:Alt+right}} still roll (below). Hold the keys and the view keeps turning at a steady 30° a second after a short pause; let go of any of them to stop. **Turning speed** does not change it. Set the size of a press with **Fine turn step** (1° at the start, from 0.1° to 5°) in {{ui:Settings}} ({{key:Mod+,}}), {{ui:PartCraft}} tab, **Moving the view**. A view held on a side does not turn, as with the mouse. The four commands, **Turn the view one degree left**, **right**, **up** and **down**, can be given other keys where the other keys are changed; some systems take these keys before the page sees them.

## Roll and level

{{key:Alt+left}} and {{key:Alt+right}} (Option on a Mac) roll the view about the line of sight, counterclockwise and clockwise. Without a keyboard, use {{ui:Roll view left}} and {{ui:Roll view right}} beside {{ui:Set as home view}} in the {{ui:Orientation}} group, or find them with Find a command. Each press is one **Roll step**: 15° at the start; change it in {{ui:Settings}} ({{key:Mod+,}}), {{ui:PartCraft}} tab, **Moving the view**. {{ui:Level view}} (right-click the cube, or the {{ui:Orientation}} group) stands the model upright again without moving your viewpoint. Looking straight down or straight up there is no upright to level to, and PartCraft says so. Rolling is in the 3D view only, not on a drawing sheet. To keep the view from being turned at all, hold it on a side (below).

While **Turning style** is **Free**, hold {{key:Shift+Alt}} (Shift and Option on a Mac) and drag to keep the view level: it levels as the drag starts and turns upright for as long as the keys are down. Let them go, still dragging, and free turning goes on from there. With **Turning style** set to **Upright** the keys do nothing of their own.

## Hold a side view {#hold}

To read or measure a flat view without the mouse tipping it, look from a side and hold it. Holding a view, and the {{key:Shift+Alt}} level key above, are in the lab build of PartCraft.

1. Look from {{ui:Front}}, {{ui:Back}}, {{ui:Top}}, {{ui:Bottom}}, {{ui:Left}} or {{ui:Right}} (click the cube's face, or use {{ui:Views}}).
2. Right-click the cube and choose {{ui:Hold this view}}. The same command is in the {{ui:View}} menu (the {{ui:Orientation}} group) and in Find a command ({{key:Mod+K}}). A small lock shows on the cube.

While the view is held, no drag, arrow key, two-finger twist or 3D mouse turns it. Moving and zooming work, and so does {{ui:Roll view left}} and {{ui:Roll view right}}. The cube's arrows, its compass letters and the standard side views go to another side, which is then held. A view that is not a side ({{ui:Isometric}}, an edge or a corner of the cube) is refused on the cube; choosing {{ui:Isometric}} from the menu, the home view or a saved view ends the hold and goes there, and so does starting a sketch.

{{ui:Release the view}} (the same places, or {{key:Esc}} when nothing else is waiting for it) turns back to the view you had when you chose {{ui:Hold this view}}, with its position and zoom.

The hold is not saved with the part. It works with one view: in the four-view layout it is refused, and choosing that layout ends a hold.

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

{{ui:Show in every open part}} (the last button on a view's row in the {{ui:Views panel}}, and in the view's ⋯ menu) turns every other part open in a tab of this browser at once. A part that has a saved view of the same name (capitals and spaces around the name do not matter) goes to its own view, as if you clicked it, with what that view hid. A part without one looks from the same direction with the same way up and fits its own shape. A part with a sketch open, a tool running or a dialog open is left as it is and counted as busy. The status line says how many did which. Only the view's name and camera are sent, nothing leaves the browser, and no part gets an undo step or a change to save.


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
| Menu key | {{ui:Go to home view}}, {{ui:Set as home view}}, {{ui:Reset home view}}, {{ui:Level view}}, {{ui:Hold this view}} or {{ui:Release the view}} |
| {{key:Esc}} | leave the cube |

In the 3D view, {{key:Esc}} releases a held view when nothing else takes it, and {{key:Shift+Alt}} with a drag keeps a freely turning view level.

Keys pressed on the cube stay with the cube: they do not start PartCraft tools.

## Put the cube where you want it

Rest the pointer on the cube: a small dotted grip shows at its top edge. Drag the grip to move the cube anywhere in the view. Near a corner, the middle of an edge or an edge (within about 24 px) it snaps there with the usual margin; anywhere else it stays free. Dragging the cube itself still turns the view, and a click still picks a side. The axis icon stays where it is; drop the cube on it and the two swap sides.

The place is kept as a fraction of the view, so it holds when the window changes size and the cube never leaves the view. Each view of a split window uses the same place, and this browser remembers it.

With the keyboard: Tab to the grip, press {{key:Enter}} to start moving, use the arrow keys ({{key:Shift}} for bigger steps), then {{key:Enter}} to drop the cube or {{key:Esc}} to cancel.

To put it back, double-click the grip or press **Reset place** (it shows while the cube is off its corner). Choosing the cube at the top or the bottom in {{ui:Settings}} also puts it in that corner and clears the free place.

## A body in place of the cube

A small, shaded copy of a body of the part can stand where the cube is. It turns with the view, so it shows at a glance which way round the part is. This is in the lab build of PartCraft.

1. In the Part panel, under the body list (or under {{ui:Display of the part}} for a part of one body), press {{ui:Use as the view cube}}. A right click on a body in the 3D view offers the same.
2. Click a side of the small body to look from the standard view nearest the way that side faces; pointing at it names the view. Drag on it to orbit. The compass ring, Home and the arrows work as with the cube.
3. To have the cube again, press {{ui:Back to the cube}}, or right-click the small body and choose it.

The choice is saved with the part. If the body is deleted, the cube comes back and the status line says so. A detailed body is drawn with fewer triangles (at most 600). Where a side is too thin to click, the other sides, the arrows and the keyboard still reach every view. An older PartCraft opens the file and shows the cube. {{ui:Undo}} takes the choice back.

- A click on the small body goes to one of the six standard views only. For an edge or a corner view, use the keyboard (below) or go back to the cube.
- It shows in a part, not in an assembly, which keeps the cube.
- It takes the cube's place, so with **Corner indicator** set to {{ui:Axis icon}} or {{ui:None}} (see below) neither is shown.

## Axis icon or nothing instead

Open {{ui:Settings}} ({{key:Mod+,}}), the {{ui:PartCraft}} tab, and set **Corner indicator** to {{ui:View cube}} (the start), {{ui:Axis icon}} (a small X, Y, Z marker at the bottom left: X red, Y green, Z blue) or {{ui:None}}. This browser remembers the choice. See [PartCraft settings](topic:settings#corner-indicator).

:::note
The cube shows the part as PartCraft builds it: Y up, so the cube's {{ui:Top}} is the Top plane. The compass letters are only for turning; a part has no north.
:::

## Perspective, floor grid, shadow and turning

The {{ui:View}} menu has these switches. They change only what you see; nothing is written to the part, and this browser remembers them.

- {{ui:Perspective}}: things farther away are drawn smaller. A sketch, and the pictures the picture tools take, stay parallel.
- {{ui:Field of view}}: right-click the view cube and type how wide the Perspective view sees, 10 to 90 degrees from top to bottom (30 to start). The part keeps its size at the point the view turns about; a wider angle shows stronger perspective. It only changes the Perspective view, and this browser remembers it. {{ui:Fit}} steps back as far as a wide angle needs.
- {{ui:Floor grid}} and {{ui:Ground shadow}}: a grid and a flat shadow at the lowest point of the part.
- {{ui:Origin axes}} and {{ui:Reference planes, axes and points}}: show or hide them.
- {{ui:Turn continuously}}: the view goes round the part until you click in the view, use the wheel or press {{key:Esc}}.

A color given to a face or a history step is also written into the STEP file you export.

## Views side by side

{{ui:View}}, {{ui:Views side by side…}} shows two, three or four views at once. The first is the one you work in. Each of the others has its own list (top, front, right and so on, or the same as the main view) and a {{ui:Linked}} switch: a linked view follows the main view's center and zoom; an unlinked one you turn by dragging, slide with the right button and zoom with the wheel. {{ui:Own window}} shows a view in a window of its own. Give a set a name and press {{ui:Save}} to use it again; sets are kept in this browser.
