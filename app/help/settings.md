---
title: PartCraft settings
summary: Choose how the view turns and how fast, which mouse buttons turn it, make a trackpad swipe turn and pan the part, turn automatic relations while sketching on or off, and set how many threads the simulation solvers use.
section: reference
order: 15
keywords: profiles, settings profile, save settings, export settings, import settings, switch settings, moving the view, turning style, upright, free turning, roll, arcball, turning speed, pan speed, zoom speed, sensitivity, mouse buttons, mouse preset, navigation preset, middle click center, two fingers, snap angle, step, settings, preferences, options, mouse, middle button, wheel button, orbit, rotate, turn, trackpad, touchpad, scroll, swipe, pinch, relations, constraints, auto constrain, automatic relations, snap, coincident, threads, solver threads, cores, processors, multi-threaded, faster solve, parallel, search settings, find a setting, sound, tone, chime, beep, notification, job finished
---

Open {{ui:Settings}} with the gear in the app bar or {{key:Mod+,}}. The first tab, {{ui:PartCraft}}, holds the settings that belong to this app; {{ui:General}} holds the ones every CadCraft app shares (theme, toolbar, panels). PartCraft's settings exist only in the app: you change them here, and this browser remembers them. {{ui:Reset PartCraft settings}} puts everything back to the start.

## Turning the view

- **Left button** (the start): drag with the left button to turn the part; drag with the right or middle button to pan.
- **Middle button**: press the wheel and drag to turn the part; hold {{key:Shift}} (or {{key:Ctrl}}, or ⌘) with the middle button, or drag with the right button, to pan. The left button only picks faces, edges and planes, so a click that moves a little never turns the part. Many CAD programs work this way.

The wheel zooms at the pointer either way. In a sketch, the right and middle buttons pan as before. This choice belongs to the {{ui:PartCraft}} set of mouse buttons below: it is greyed out while another set is chosen.

## Moving the view: style, speed, mouse buttons, fingers

The {{ui:Moving the view}} group is in the lab build of PartCraft. It changes the 3D view only, and this browser remembers it. {{ui:Reset moving the view}} puts the group back to the start.

### Turning style

- **Upright** (the start): the part's up direction stays up while you turn.
- **Free**: the view turns like a ball under your hand. Drag across the middle of the view to turn about the line square to your drag; drag round the rim of the view (its outer part) to roll the picture. No direction is kept up.

The [view cube](topic:view-cube) and the standard views stand the part upright again, and choosing {{ui:Upright}} levels the view at once. To look at the underside of a part and turn it level on the screen, choose {{ui:Free}}, turn to the underside, then drag round the rim.

### Speeds

**Orbit about the selection**: off at the start. When on and a face, edge or body is picked, turning goes about the middle of the pick instead of the middle of the view. The view stays where it is when you start. See [The view cube](topic:view-cube).

{{ui:Turning speed}}, {{ui:Pan speed}} and {{ui:Zoom speed}} go from 0.25× to 4× (1× at the start). With turning speed 0.5×, the same drag turns half as far. Turning and pan speed work for the mouse, the trackpad and touch; the arrow keys keep their fixed steps. Zoom speed multiplies the zoom speed of your menus and keys style.

### Sets of mouse buttons

| Set | Turn | Pan | Also |
|---|---|---|---|
| {{ui:PartCraft}} (the start) | as under **Turning the view** above, or your menus and keys style | as there | |
| {{ui:Right button turns}} | right | middle (or {{key:Shift}} with right) | the left button only picks |
| {{ui:Middle button turns, Shift pans}} | middle | right, or {{key:Shift}} with middle | the left button only picks |
| {{ui:Middle and right together turn}} | middle and right pressed together | middle, right, or left and middle together | the left button only picks |
| {{ui:Middle click centers, middle drag pans}} | right | middle | a middle click centers the view on that point |
| {{ui:My own}} | you choose what each of the three buttons does: turn, pan, zoom or nothing | | |

The line under the list says what the set in use does. The wheel zooms in every set.

**Middle click centers**: click the wheel button on a corner, an edge or a face of the part without dragging. That point moves to the middle of the view, and turning is then about it. A click on empty space does nothing.

A right click without a drag still does what it did: it opens the [marking menu](topic:marking-menu) when that is on, and a component's menu in an assembly. With the right button turning, a slow right drag turns instead of panning.

### Two fingers and the step

- {{ui:Two fingers}}: {{ui:Pan}} (the start) or {{ui:Turn}}, for touch screens. A pinch zooms either way. With {{ui:Turn}}, three fingers pan.
- {{ui:Step while turning}}: 15° at the start; 5, 10, 30, 45, 90° or {{ui:Off}}. Start a turning drag, then press {{key:Shift}}: the view moves in steps until you let the key go. {{key:Shift}} held **before** the drag keeps its usual meaning (it swaps turning and panning). On a touch screen, press {{ui:Step}} on the touch keys. In upright turning the steps are of the compass direction and the height you look from; in free turning they are steps of the turn made since the drag began.

## Scrolling: mouse wheel or trackpad

- **Work it out** (the start): PartCraft watches the scrolling. Sideways or fine-grained scrolling, as a trackpad sends, turns the part; whole wheel notches zoom.
- **Mouse wheel**: scrolling always zooms toward the pointer.
- **Trackpad**: swipe with two fingers to turn the part, hold {{key:Shift}} and swipe to pan, pinch to zoom. In a sketch a two-finger swipe pans the sketch.

A pinch zooms in every choice. If "Work it out" guesses wrong for your mouse or trackpad, pick the one you have. More in [Trackpad, touch and small screens](topic:trackpad-and-touch).

## Sketching: offer Fully define

**Offer Fully define when a sketch is finished** (on at the start; in the lab): finishing a sketch that can still move shows a small offer to [fully define it](topic:relations-dimensions). Nothing is added unless you click the offer and accept the list.

## Sketching: add relations while drawing

**Add relations while drawing** (on at the start): a click that snaps to a point makes the new point coincident with it, a click on a curve puts the point on that curve, and a line drawn nearly level or upright becomes horizontal or vertical. See [Relations and dimensions](topic:relations-dimensions).

Turn it off when you want to place geometry near other geometry without tying it to it. The pointer still snaps to points and curves, but nothing is joined: lines drawn in a chain do not share their ends, so a drag can pull them apart. Add the relations you want yourself from the right panel. A closed profile still extrudes when its ends meet.

:::note
The setting changes only what new drawing adds. Relations already in a sketch stay, and the Fillet tool still makes its tangent arc and radius.
:::

## Sketching: dimension as you draw

**Dimension as you draw** (on at the start): while a line, rectangle, circle or arc is being drawn, typing a number fills the size box beside the pointer ({{key:Tab}} goes to the next box) and {{key:Enter}} draws the shape at that size, with a driving dimension for each size you typed. Off: typing a number while you draw does nothing, and shapes are drawn by clicks only. See [Type the size as you draw](topic:sketch-basics#type-the-size-as-you-draw).

## Corner indicator

What shows in the corner of the 3D view: **View cube** (the start; top right — click a face, edge or corner to look from there, drag it to orbit, drag its compass ring to turn the model), **Axis icon** (a small X, Y, Z marker at the bottom left that turns with the view: X red, Y green, Z blue) or **None**. Neither shows while you sketch or on the drawing sheet. See [The view cube](topic:view-cube).

## Solver threads

How many threads the simulation solvers may use. **Automatic** (the start) takes one fewer than the computer's logical processors (at most 16), so the page stays responsive while a study solves; or pick a number. Large voxel studies, buckling, stress over time and flow solve faster on several threads (about 2× on 4 threads for 80,000 cubes in our timings, more on an idle computer); models under about 20,000 unknowns stay on one thread, because starting the threads costs more than they save. A threaded solve gives the same answer as one thread (to rounding: the sums are added in a different order). Each study's results list **N threads** or **1 thread** with the reason under **Solver**.

Threads need the page to be **cross-origin isolated** (the browser lets workers share memory only then). The lab page is; where it is not, the setting says so ("This page is not cross-origin isolated, so solvers run on one thread whatever is chosen here.") and every solve uses one thread. Everything else works the same, and the answers are the same.

Laminar flow studies use the threads too (about 2.5× on 4 threads for 54,000 fluid cells, the same answer to the last digit). The quadratic-tetrahedron solver and heat transfer run on one thread: threading them was measured slower on our test computer (their solvers are limited by memory speed and by a step that cannot be split).

### On your own web server

If you run PartCraft from your own server, it works as served. For the solver threads, have the server send two headers with PartCraft's page:

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

On Apache, in the folder's `.htaccess` (needs mod_headers):

```
Header set Cross-Origin-Opener-Policy "same-origin"
Header set Cross-Origin-Embedder-Policy "require-corp"
```

On nginx, in the `location` that serves PartCraft:

```
add_header Cross-Origin-Opener-Policy "same-origin" always;
add_header Cross-Origin-Embedder-Policy "require-corp" always;
```

Reload the page: Settings › Solver threads then offers **Automatic** with your computer's count. The second header makes the browser refuse anything the page loads from another site that does not allow it, which is fine for PartCraft on its own (it loads everything from its own folder).

## Sound when a long job ends

Under {{ui:Global}}, {{ui:Play a short tone when a long job ends}} (off at the start; one choice for every app in this browser) plays two rising notes when a job that showed the working card (such as comparing a part with a file or an add-on's job) finishes, and one low note when it was stopped or failed. {{ui:After at least (seconds)}} (20 at the start, 5 to 600) keeps shorter jobs silent, and {{ui:Try it}} plays the finished tone. Renders (a picture, a turntable or a frame sequence) and, in PartCraft, a simulation study play it too, once for the whole job. A browser may keep a tab you have not clicked in silent.

## Search the settings

Type in the **Search settings** box at the top of {{ui:Settings}} (or press {{key:Ctrl+F}} while Settings is open) to find a setting without knowing which tab or section it is in. The search looks at the setting's name, its help text and the name of the section it sits in, on both tabs. Each word you type narrows the list; a section whose own name matches shows everything in it. While you search, the list of sections steps aside and every match is shown one after the other, with folded parts that hold a match opened. If nothing matches, Settings says "No settings match". Press {{key:Esc}} to clear the box (press it again to close Settings), or pick a tab to go back to the normal view.

## Profiles

A profile keeps the settings of this page under a name, so you can switch between, for example, a mouse set-up for the desk and one for a laptop. Open {{ui:Settings}}, then {{ui:PartCraft}}, then {{ui:Profiles}}.

- **Save as profile**: type a name (up to 60 characters) and choose {{ui:Save as profile}}. There can be up to 30 profiles. If the name is in use, PartCraft asks whether to replace that profile's values.
- **Apply**: lists the settings that will change, by their names (for example {{ui:Orbit button}}: Left then Middle), and sets them when you confirm. Every open view follows at once, with no reload, and PartCraft in another tab follows too. {{ui:Undo apply}} puts back what the last Apply replaced.
- **Update** replaces a profile's values with the current settings. **Rename** and **Delete** do what they say; Delete asks first.
- **Export** writes one profile (or {{ui:Export all}}) to a file named like `Laptop.partcraft-settings.json`. **Import** reads such a file and adds its profiles to the list: nothing is applied until you choose Apply. A file of another kind, or from another app, is refused and says why. Settings this version does not know, and values of the wrong kind, are skipped and counted in the message. A name already in use gets " (2)".

A profile holds the settings on this page: turning the view, speeds and mouse buttons, scrolling, the corner indicator, sketching helpers, the marking menu, drawing and print-check settings, solver threads and the printer bed. It does not hold the part, the General settings, keyboard keys, or anything about an account. Profiles are kept in this browser and in the files you save; they are never sent to our servers. {{ui:Reset PartCraft settings}} does not delete them.
